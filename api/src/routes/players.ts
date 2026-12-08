import { Router, type Request } from 'express';
import { supabasePublic, supabaseForUser } from '../lib/supabase.js';
import { HttpError } from '../lib/httpError.js';
import { requireAuth } from '../middleware/requireAuth.js';
import {
  isPosition,
  parseId,
  validateFullPlayer,
  validatePartialPlayer,
} from '../validation/players.js';
import { POSITIONS, type Player } from '../types/players.js';

const SORTABLE = ['name', 'rating', 'created_at'] as const;
type SortField = (typeof SORTABLE)[number];
const SCOPES = ['all', 'presets'] as const;

export const playersRouter = Router();

// Reading is public (no login needed); every write needs a login and only touches your own rows.

// GET /api/players?scope=presets&position=MID&minRating=80&sort=rating&order=desc
// scope=presets lists only the seeded players that nobody owns (the quick-add pool).
playersRouter.get('/', async (req, res) => {
  const { scope = 'all', position, minRating, sort = 'id', order = 'asc' } = req.query;

  if (!(SCOPES as readonly unknown[]).includes(scope)) {
    throw new HttpError(400, `scope must be one of: ${SCOPES.join(', ')}`);
  }

  let query = supabasePublic.from('players').select('*');
  if (scope === 'presets') query = query.is('user_id', null);

  if (position !== undefined) {
    const value = typeof position === 'string' ? position.toUpperCase() : position;
    if (!isPosition(value)) {
      throw new HttpError(400, `position must be one of: ${POSITIONS.join(', ')}`);
    }
    query = query.eq('position', value);
  }

  if (minRating !== undefined) {
    const min = Number(minRating);
    if (typeof minRating !== 'string' || !Number.isInteger(min) || min < 1 || min > 99) {
      throw new HttpError(400, 'minRating must be a whole number from 1 to 99');
    }
    query = query.gte('rating', min);
  }

  if (sort !== 'id' && !(SORTABLE as readonly unknown[]).includes(sort)) {
    throw new HttpError(400, `sort must be one of: ${SORTABLE.join(', ')}`);
  }
  if (order !== 'asc' && order !== 'desc') {
    throw new HttpError(400, 'order must be asc or desc');
  }

  const { data, error } = await query.order(sort as SortField | 'id', { ascending: order === 'asc' });
  if (error) throw error;

  const players: Player[] = data;
  res.status(200).json(players);
});

// GET /api/players/mine — the logged-in user's own squad. Declared before /:id so
// "mine" is not read as an id.
playersRouter.get('/mine', requireAuth, async (req, res) => {
  const { data, error } = await supabaseForUser(req.accessToken!)
    .from('players')
    .select('*')
    .eq('user_id', req.user!.id)
    .order('created_at', { ascending: true });
  if (error) throw error;

  res.status(200).json(data);
});

// GET /api/players/:id
playersRouter.get('/:id', async (req, res) => {
  const id = parseId(String(req.params.id));

  const { data, error } = await supabasePublic.from('players').select('*').eq('id', id).maybeSingle();
  if (error) throw error;
  if (!data) throw new HttpError(404, `Player ${id} not found`);

  res.status(200).json(data);
});

// POST /api/players — create a player owned by the logged-in user. Returns 201 and the new row.
playersRouter.post('/', requireAuth, async (req, res) => {
  // validateFullPlayer only accepts name, position and rating; a user_id in the body is a 400.
  const newPlayer = validateFullPlayer(req.body);

  const { data, error } = await supabaseForUser(req.accessToken!)
    .from('players')
    // The owner is stamped from the verified token, never taken from the request body.
    .insert({ ...newPlayer, user_id: req.user!.id })
    .select()
    .single();
  if (error) throw error;

  res.status(201).location(`/api/players/${data.id}`).json(data);
});

// Before any change: 404 if the row does not exist, 403 if it belongs to someone else.
// The update/delete below also filters on user_id, and RLS checks it a third time.
async function assertOwner(req: Request, id: number) {
  const { data, error } = await supabasePublic
    .from('players')
    .select('user_id')
    .eq('id', id)
    .maybeSingle();
  if (error) throw error;
  if (!data) throw new HttpError(404, `Player ${id} not found`);
  if (data.user_id !== req.user!.id) {
    throw new HttpError(403, 'You can only change your own players');
  }
}

// PUT /api/players/:id — replace all editable fields of one of your players.
playersRouter.put('/:id', requireAuth, async (req, res) => {
  const id = parseId(String(req.params.id));
  const replacement = validateFullPlayer(req.body);
  await assertOwner(req, id);

  const { data, error } = await supabaseForUser(req.accessToken!)
    .from('players')
    .update(replacement)
    .eq('id', id)
    .eq('user_id', req.user!.id)
    .select()
    .maybeSingle();
  if (error) throw error;
  if (!data) throw new HttpError(404, `Player ${id} not found`);

  res.status(200).json(data);
});

// PATCH /api/players/:id — update only the fields sent, on one of your players.
playersRouter.patch('/:id', requireAuth, async (req, res) => {
  const id = parseId(String(req.params.id));
  const changes = validatePartialPlayer(req.body);
  await assertOwner(req, id);

  const { data, error } = await supabaseForUser(req.accessToken!)
    .from('players')
    .update(changes)
    .eq('id', id)
    .eq('user_id', req.user!.id)
    .select()
    .maybeSingle();
  if (error) throw error;
  if (!data) throw new HttpError(404, `Player ${id} not found`);

  res.status(200).json(data);
});

// DELETE /api/players/:id — remove one of your players and return what was deleted.
playersRouter.delete('/:id', requireAuth, async (req, res) => {
  const id = parseId(String(req.params.id));
  await assertOwner(req, id);

  const { data, error } = await supabaseForUser(req.accessToken!)
    .from('players')
    .delete()
    .eq('id', id)
    .eq('user_id', req.user!.id)
    .select()
    .maybeSingle();
  if (error) throw error;
  if (!data) throw new HttpError(404, `Player ${id} not found`);

  res.status(200).json({ message: `Player ${id} deleted`, player: data });
});

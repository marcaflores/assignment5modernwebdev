import { Router } from 'express';
import { supabaseAdmin as supabase } from '../lib/supabase.js';
import { HttpError } from '../lib/httpError.js';
import {
  isPosition,
  parseId,
  validateFullPlayer,
  validatePartialPlayer,
} from '../validation/players.js';
import { POSITIONS, type Player } from '../types/players.js';

const SORTABLE = ['name', 'rating', 'created_at'] as const;
type SortField = (typeof SORTABLE)[number];

export const playersRouter = Router();

// GET /api/players?position=MID&minRating=80&sort=rating&order=desc
playersRouter.get('/', async (req, res) => {
  const { position, minRating, sort = 'id', order = 'asc' } = req.query;

  let query = supabase.from('players').select('*');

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

// GET /api/players/:id
playersRouter.get('/:id', async (req, res) => {
  const id = parseId(req.params.id);

  const { data, error } = await supabase.from('players').select('*').eq('id', id).maybeSingle();
  if (error) throw error;
  if (!data) throw new HttpError(404, `Player ${id} not found`);

  res.status(200).json(data);
});

// POST /api/players — create a player. Returns 201 and the new row.
playersRouter.post('/', async (req, res) => {
  const newPlayer = validateFullPlayer(req.body);

  const { data, error } = await supabase.from('players').insert(newPlayer).select().single();
  if (error) throw error;

  res.status(201).location(`/api/players/${data.id}`).json(data);
});

// PUT /api/players/:id — replace all editable fields of a player.
playersRouter.put('/:id', async (req, res) => {
  const id = parseId(req.params.id);
  const replacement = validateFullPlayer(req.body);

  const { data, error } = await supabase
    .from('players')
    .update(replacement)
    .eq('id', id)
    .select()
    .maybeSingle();
  if (error) throw error;
  if (!data) throw new HttpError(404, `Player ${id} not found`);

  res.status(200).json(data);
});

// PATCH /api/players/:id — update only the fields sent.
playersRouter.patch('/:id', async (req, res) => {
  const id = parseId(req.params.id);
  const changes = validatePartialPlayer(req.body);

  const { data, error } = await supabase
    .from('players')
    .update(changes)
    .eq('id', id)
    .select()
    .maybeSingle();
  if (error) throw error;
  if (!data) throw new HttpError(404, `Player ${id} not found`);

  res.status(200).json(data);
});

// DELETE /api/players/:id — remove a player and return what was deleted.
playersRouter.delete('/:id', async (req, res) => {
  const id = parseId(req.params.id);

  const { data, error } = await supabase.from('players').delete().eq('id', id).select().maybeSingle();
  if (error) throw error;
  if (!data) throw new HttpError(404, `Player ${id} not found`);

  res.status(200).json({ message: `Player ${id} deleted`, player: data });
});

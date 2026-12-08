import { HttpError } from '../lib/httpError.js';
import { POSITIONS, type PlayerInsert, type PlayerUpdate, type Position } from '../types/players.js';

const ALLOWED_FIELDS = ['name', 'position', 'rating'] as const;

function isPlainObject(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function isPosition(value: unknown): value is Position {
  return typeof value === 'string' && (POSITIONS as readonly string[]).includes(value);
}

// Checks each field that is present and collects every problem, so the client
// sees all mistakes in one response instead of fixing them one at a time.
function checkFields(body: Record<string, unknown>, errors: string[]) {
  for (const key of Object.keys(body)) {
    if (!(ALLOWED_FIELDS as readonly string[]).includes(key)) {
      errors.push(`Unknown field "${key}". Allowed fields: ${ALLOWED_FIELDS.join(', ')}`);
    }
  }

  if ('name' in body) {
    const { name } = body;
    if (typeof name !== 'string' || name.trim().length === 0) {
      errors.push('name must be a non-empty string');
    } else if (name.trim().length > 80) {
      errors.push('name must be 80 characters or fewer');
    }
  }

  if ('position' in body && !isPosition(body.position)) {
    errors.push(`position must be one of: ${POSITIONS.join(', ')}`);
  }

  if ('rating' in body) {
    const { rating } = body;
    if (typeof rating !== 'number' || !Number.isInteger(rating) || rating < 1 || rating > 99) {
      errors.push('rating must be a whole number from 1 to 99');
    }
  }
}

// POST and PUT: every field is required.
export function validateFullPlayer(body: unknown): PlayerInsert {
  if (!isPlainObject(body)) {
    throw new HttpError(400, 'Request body must be a JSON object');
  }

  const errors: string[] = [];
  for (const field of ALLOWED_FIELDS) {
    if (!(field in body)) errors.push(`${field} is required`);
  }
  checkFields(body, errors);

  if (errors.length > 0) {
    throw new HttpError(400, 'Invalid player', errors);
  }

  return {
    name: (body.name as string).trim(),
    position: body.position as Position,
    rating: body.rating as number,
  };
}

// PATCH: any subset of fields, but at least one.
export function validatePartialPlayer(body: unknown): PlayerUpdate {
  if (!isPlainObject(body)) {
    throw new HttpError(400, 'Request body must be a JSON object');
  }

  const errors: string[] = [];
  if (Object.keys(body).length === 0) {
    errors.push(`Provide at least one of: ${ALLOWED_FIELDS.join(', ')}`);
  }
  checkFields(body, errors);

  if (errors.length > 0) {
    throw new HttpError(400, 'Invalid player update', errors);
  }

  const update: PlayerUpdate = {};
  if ('name' in body) update.name = (body.name as string).trim();
  if ('position' in body) update.position = body.position as Position;
  if ('rating' in body) update.rating = body.rating as number;
  return update;
}

// Route ids must be positive whole numbers; "abc" or "1.5" is a 400, not a 404.
export function parseId(raw: string): number {
  const id = Number(raw);
  if (!/^\d+$/.test(raw) || !Number.isSafeInteger(id) || id < 1) {
    throw new HttpError(400, `Invalid player id "${raw}". Ids are positive whole numbers.`);
  }
  return id;
}

export { isPosition };

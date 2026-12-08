import type { ErrorRequestHandler, RequestHandler } from 'express';
import { HttpError } from '../lib/httpError.js';

// Any request that didn't match a route ends up here.
export const notFound: RequestHandler = (req, _res, next) => {
  next(new HttpError(404, `Route not found: ${req.method} ${req.originalUrl}`));
};

// Central error handler: every error becomes a JSON response, never an HTML stack trace.
// Express recognizes error handlers by their four parameters, so `_next` must stay.
export const errorHandler: ErrorRequestHandler = (err, _req, res, _next) => {
  // express.json() throws this when the request body isn't valid JSON.
  if (err?.type === 'entity.parse.failed') {
    res.status(400).json({ error: 'Request body must be valid JSON' });
    return;
  }

  if (err instanceof HttpError) {
    res.status(err.status).json({
      error: err.message,
      ...(err.details ? { details: err.details } : {}),
    });
    return;
  }

  // Safety net for database errors that are the caller's fault, not a crash:
  // 42501 = a Row Level Security policy refused the write; PGRST301 = the JWT was rejected.
  if (err?.code === '42501') {
    res.status(403).json({ error: 'You can only change your own players' });
    return;
  }
  if (err?.code === 'PGRST301' || err?.code === 'PGRST303') {
    res.status(401).json({ error: 'Invalid or expired token, log in again' });
    return;
  }

  console.error(err);
  res.status(500).json({ error: 'Internal server error' });
};

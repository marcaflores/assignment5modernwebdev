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

  console.error(err);
  res.status(500).json({ error: 'Internal server error' });
};

import type { RequestHandler } from 'express';

// Logs one line per request once the response finishes, e.g.
// GET /api/players?position=MID 200 12ms
export const requestLogger: RequestHandler = (req, res, next) => {
  const start = Date.now();
  res.on('finish', () => {
    const ms = Date.now() - start;
    console.log(`${req.method} ${req.originalUrl} ${res.statusCode} ${ms}ms`);
  });
  next();
};

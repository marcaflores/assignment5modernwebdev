import cors from 'cors';

// CORS allow list, read from CORS_ORIGINS (comma-separated, e.g.
// "http://localhost:5173,https://matchday-web.vercel.app"). Trailing slashes are removed,
// because the browser's Origin header never has one and the match must be exact.
// If the variable is missing, only the local Vite dev server is allowed: never "*".
export const allowedOrigins = (process.env.CORS_ORIGINS ?? 'http://localhost:5173')
  .split(',')
  .map((origin) => origin.trim().replace(/\/+$/, ''))
  .filter(Boolean);

// An origin on the list gets Access-Control-Allow-Origin set to that exact origin.
// Any other origin gets no CORS headers, so the browser blocks the response.
// Requests with no Origin header at all (curl, REST Client, server-to-server) are not
// browser cross-origin requests, so CORS does not apply; the bouncer still guards them.
export const corsMiddleware = cors({
  origin: allowedOrigins,
  methods: ['GET', 'POST', 'PUT', 'PATCH', 'DELETE'],
  // The site sends JSON bodies and the bearer token, so preflight must allow both headers.
  allowedHeaders: ['Content-Type', 'Authorization'],
  maxAge: 600,
});

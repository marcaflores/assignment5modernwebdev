import express from 'express';
import { requestLogger } from './middleware/requestLogger.js';
import { corsMiddleware } from './middleware/corsConfig.js';
import { errorHandler, notFound } from './middleware/errorHandlers.js';
import { playersRouter } from './routes/players.js';
import { supabasePublic } from './lib/supabase.js';

const app = express();

app.use(requestLogger);
// CORS goes before the routes so preflight (OPTIONS) requests are answered here.
app.use(corsMiddleware);
app.use(express.json());

app.get('/', (_req, res) => {
  res.json({ name: 'SoccerStarsFC API', status: 'ok', health: '/api/health' });
});

// Health route: answers without touching the database or needing a login.
app.get('/api/health', (_req, res) => {
  res.json({ status: 'ok', time: new Date().toISOString() });
});

// Database health: one tiny read, so it also shows whether Supabase is reachable.
// A Vercel cron job (vercel.json) calls this once a day. Free Supabase projects pause
// after 7 days with no activity, and this daily query keeps the project awake.
app.get('/api/health/db', async (_req, res) => {
  const { error } = await supabasePublic.from('players').select('id').limit(1);
  if (error) throw error;
  res.json({ status: 'ok', database: 'reachable' });
});

app.use('/api/players', playersRouter);

// These must come after all routes.
app.use(notFound);
app.use(errorHandler);

// Vercel runs the exported app as a serverless function, so only listen locally.
if (!process.env.VERCEL) {
  const port = Number(process.env.PORT) || 3000;
  app.listen(port, () => {
    console.log(`SoccerStarsFC API listening on http://localhost:${port}`);
  });
}

export default app;

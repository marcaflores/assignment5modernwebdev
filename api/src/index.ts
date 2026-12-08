import express from 'express';
import { requestLogger } from './middleware/requestLogger.js';
import { errorHandler, notFound } from './middleware/errorHandlers.js';
import { playersRouter } from './routes/players.js';

const app = express();

app.use(requestLogger);
app.use(express.json());

app.get('/', (_req, res) => {
  res.json({ name: 'SoccerStarsFC API', status: 'ok' });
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

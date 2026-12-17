import express from 'express';
import cors from 'cors';
import helmet from 'helmet';
import morgan from 'morgan';
import { config } from './config.js';
import { requireAuth } from './middleware/auth.js';
import { errorHandler, notFound } from './middleware/errors.js';
import authRoutes from './routes/auth.js';
import bookingRoutes from './routes/bookings.js';
import crewRoutes from './routes/crew.js';
import dashboardRoutes from './routes/dashboard.js';

// Builds the Express app without starting it, so tests can call it directly.
export function createApp() {
  const app = express();

  app.use(helmet());
  app.use(cors({ origin: config.clientOrigin }));
  app.use(express.json({ limit: '100kb' }));
  if (config.env === 'development') app.use(morgan('dev'));

  app.get('/api/health', (req, res) => res.json({ ok: true }));

  app.use('/api/auth', authRoutes);
  app.use('/api/crew', requireAuth, crewRoutes);
  app.use('/api/bookings', requireAuth, bookingRoutes);
  app.use('/api/dashboard', requireAuth, dashboardRoutes);

  app.use(notFound);
  app.use(errorHandler);
  return app;
}

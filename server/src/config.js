import 'dotenv/config';

const env = process.env.NODE_ENV ?? 'development';

export const config = {
  env,
  port: Number(process.env.PORT ?? 5050),
  // MONGODB_URI is the name Vercel's MongoDB Atlas integration uses.
  mongoUri: process.env.MONGO_URI ?? process.env.MONGODB_URI ?? 'mongodb://127.0.0.1:27017/shootboard',
  // A fixed fallback is fine for local development and tests, never for production.
  jwtSecret: process.env.JWT_SECRET ?? (env === 'production' ? '' : 'dev-only-secret'),
  jwtExpiresIn: '7d',
  clientOrigin: process.env.CLIENT_ORIGIN ?? 'http://localhost:5173',
  studioTimeZone: process.env.STUDIO_TZ ?? 'Asia/Kolkata',
};

if (!config.jwtSecret) {
  throw new Error('JWT_SECRET must be set when NODE_ENV=production');
}

// On Vercel, every /api request runs this function. It reuses the Express app
// and keeps one MongoDB connection alive between requests on a warm instance.
import mongoose from 'mongoose';
import { createApp } from '../server/src/app.js';
import { config } from '../server/src/config.js';

const app = createApp();
let connection;

export default async function handler(req, res) {
  try {
    connection ??= mongoose.connect(config.mongoUri, { serverSelectionTimeoutMS: 8000 });
    await connection;
  } catch {
    connection = undefined;
    res.statusCode = 503;
    res.setHeader('Content-Type', 'application/json');
    res.end(JSON.stringify({ error: { message: 'The database is not reachable right now. Try again in a minute.' } }));
    return;
  }
  return app(req, res);
}

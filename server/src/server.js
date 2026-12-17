import mongoose from 'mongoose';
import { createApp } from './app.js';
import { config } from './config.js';

async function start() {
  await mongoose.connect(config.mongoUri);
  console.log(`Connected to MongoDB at ${mongoose.connection.host}/${mongoose.connection.name}`);

  const app = createApp();
  app.listen(config.port, () => {
    console.log(`ShootBoard API on http://localhost:${config.port}`);
  });
}

start().catch((err) => {
  console.error('Could not start the server:', err.message);
  process.exit(1);
});

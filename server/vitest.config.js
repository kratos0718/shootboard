import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    environment: 'node',
    env: { NODE_ENV: 'test' },
    // Each test file starts its own in-memory MongoDB. Running files one at a
    // time keeps that light on a laptop.
    fileParallelism: false,
    testTimeout: 20000,
    hookTimeout: 60000,
  },
});

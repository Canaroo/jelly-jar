import { defineConfig } from 'vitest/config';

// Rules tests need the Firestore emulator: run them with `npm run test:rules`.
export default defineConfig({
  test: { include: ['firebase/test/**/*.test.ts'], testTimeout: 20000, hookTimeout: 30000, fileParallelism: false },
});

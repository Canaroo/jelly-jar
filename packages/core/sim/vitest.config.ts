import { defineConfig } from 'vitest/config';

/** Simulations (slow, not part of the test run): npx vitest run --config packages/core/sim/vitest.config.ts */
export default defineConfig({
  test: { include: ['packages/core/sim/**/*.sim.ts'], testTimeout: 3_600_000 },
});

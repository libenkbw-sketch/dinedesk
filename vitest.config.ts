import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    // Two groups of tests ("projects"). Run one with --project <name>, or both together.
    projects: [
      {
        test: {
          name: 'unit',
          include: ['test/unit/**/*.test.ts'],
          environment: 'node',
        },
      },
      {
        test: {
          name: 'integration',
          include: ['test/integration/**/*.test.ts'],
          environment: 'node',
          globalSetup: ['test/integration/global-setup.ts'],
          // One test file at a time: they all share one test database.
          fileParallelism: false,
        },
      },
    ],
    coverage: {
      provider: 'v8',
      include: ['src/**/*.ts'],
      exclude: [
        'src/server.ts',
        // Tests deferred to the final testing phase. See docs/testing-backlog.md.
        // Remove a file from this list when its tests are written.
        'src/menu-repository.ts',
        'src/reservation-repository.ts',
        'src/order-repository.ts',
      ],
      reporter: ['text', 'html', 'json-summary'],
      thresholds: {
        lines: 80,
        functions: 80,
        branches: 80,
        statements: 80,
      },
    },
  },
});

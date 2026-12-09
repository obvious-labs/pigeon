import path from 'node:path';
import { defineConfig } from 'vitest/config';

export default defineConfig({
  resolve: {
    alias: {
      '@': path.resolve(import.meta.dirname, 'src'),
      '@design': path.resolve(import.meta.dirname, 'design/system'),
    },
  },
  test: {
    // Forks isolate PGlite (WASM Postgres) from the unit project's state.
    pool: 'forks',
    // Each fork's PGlite reserve peaks near 1.5 GB RSS; unbounded forks OOM
    // the 8 GB CI runner (pigeon is private, so its ubuntu-latest runners
    // are 2 vCPU / 8 GB) and local machines (observed SIGKILLs at 4+ forks).
    // Two workers keep the suite deterministic and still finish in ~1 min.
    maxWorkers: 2,
    projects: [
      {
        test: {
          name: 'unit',
          include: ['src/**/*.test.ts', 'src/**/*.test.tsx'],
          exclude: ['src/**/*.db.test.ts'],
        },
      },
      {
        test: {
          name: 'db',
          include: ['src/**/*.db.test.ts'],
        },
      },
      {
        test: {
          name: 'design',
          include: ['ds-work/**/*.test.ts'],
        },
      },
    ],
  },
});

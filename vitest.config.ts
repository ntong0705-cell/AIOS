import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    globals: true,
    environment: 'node',
    include: ['src/**/*.{test,spec}.{ts,tsx}'],
    exclude: ['node_modules', '.next', 'dist'],
    env: {
      FORCE_COLOR: '1',
    },
  },
  resolve: {
    alias: {
      '@/*': './src/*',
    },
  },
});

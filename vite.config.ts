import { defineConfig } from 'vitest/config';

export default defineConfig({
  base: './', // relative paths, so it also works in a subfolder
  test: { include: ['tests/**/*.test.ts'] },
});

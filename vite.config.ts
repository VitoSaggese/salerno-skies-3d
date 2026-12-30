import { defineConfig } from 'vitest/config';

export default defineConfig({
  base: './', // percorsi relativi, va anche in una sottocartella
  test: { include: ['tests/**/*.test.ts'] },
});

import { defineConfig } from 'astro/config';

export default defineConfig({
  site: 'https://architoools.pages.dev',
  output: 'static',
  build: {
    format: 'directory',
  },
  vite: {
    build: {
      cssMinify: true,
    },
  },
});

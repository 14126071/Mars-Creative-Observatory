import { defineConfig } from 'astro/config';
import sitemap from '@astrojs/sitemap';
import tailwindcss from '@tailwindcss/vite';

// https://astro.build/config
export default defineConfig({
  site: 'https://mars-creative-observatory.pages.dev',

  vite: {
    plugins: [tailwindcss()],
  },

  integrations: [sitemap()],
});

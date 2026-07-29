import { defineConfig } from 'astro/config';
import sitemap from '@astrojs/sitemap';
import tailwindcss from '@tailwindcss/vite';

// https://astro.build/config
export default defineConfig({
  site: 'https://14126071.github.io',
  base: '/Mars-Creative-Observatory/',

  vite: {
    plugins: [tailwindcss()],
  },

  integrations: [sitemap()],
});

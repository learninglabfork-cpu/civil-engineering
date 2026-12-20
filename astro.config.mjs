// @ts-check
import { defineConfig } from 'astro/config';
import mdx from '@astrojs/mdx';
import sitemap from '@astrojs/sitemap';
import tailwindcss from '@tailwindcss/vite';

// SITE and BASE are set by the GitHub Pages workflow; defaults suit local builds.
const site = process.env.SITE_URL ?? 'https://learninglabfork-cpu.github.io';
const base = process.env.BASE_PATH ?? '/civil-engineering';

export default defineConfig({
  site,
  base,
  trailingSlash: 'always',
  output: 'static',
  integrations: [mdx(), sitemap()],
  vite: { plugins: [tailwindcss()] },
});

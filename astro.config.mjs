import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { defineConfig } from 'astro/config';
import starlight from '@astrojs/starlight';
import starlightLinksValidator from 'starlight-links-validator';
import { guideSidebar } from './scripts/sidebar.mjs';

// ADR-115: the docs are served at https://spelaion.dev/db/docs (the latest release) and
// https://spelaion.dev/db/docs/next (dev). The two builds differ only in `base`, set with
// DOCS_BASE, or the value `scripts/sync-content.mjs --base` leaves in .docs-base.
const base =
  process.env.DOCS_BASE ||
  (existsSync('.docs-base') ? readFileSync('.docs-base', 'utf8').trim() : '/db/docs');

// The guide pages `scripts/sync-content.mjs` brought in (`index` is the guide's README).
const guideDir = 'src/content/docs/guide';
const guidePages = existsSync(guideDir)
  ? readdirSync(guideDir).filter((f) => f.endsWith('.md')).map((f) => f.slice(0, -3))
  : [];

export default defineConfig({
  site: 'https://spelaion.dev',
  base,
  trailingSlash: 'always',
  integrations: [
    starlight({
      title: 'SpelaionDB',
      logo: { src: './src/assets/logo.svg' },
      customCss: ['./src/styles/pictures.css'],
      components: { Banner: './src/components/Banner.astro' },
      favicon: '/favicon.svg',
      social: [
        { icon: 'github', label: 'GitHub', href: 'https://github.com/spelaion-dev/spelaiondb' },
      ],
      plugins: [starlightLinksValidator({ errorOnRelativeLinks: false })],
      sidebar: [
        { label: 'Guide', items: guideSidebar(guidePages) },
        { label: 'Reference', items: [{ autogenerate: { directory: 'reference' } }] },
        { label: 'Releases', items: [{ autogenerate: { directory: 'releases' } }] },
      ],
    }),
  ],
});

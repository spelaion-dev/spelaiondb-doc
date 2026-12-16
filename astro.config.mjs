import { existsSync, readFileSync } from 'node:fs';
import { defineConfig } from 'astro/config';
import starlight from '@astrojs/starlight';
import starlightLinksValidator from 'starlight-links-validator';

// ADR-115: the docs are served at https://spelaion.dev/db/docs (the latest release) and
// https://spelaion.dev/db/docs/next (dev). The two builds differ only in `base`, set with
// DOCS_BASE, or the value `scripts/sync-content.mjs --base` leaves in .docs-base.
const base =
  process.env.DOCS_BASE ||
  (existsSync('.docs-base') ? readFileSync('.docs-base', 'utf8').trim() : '/db/docs');

export default defineConfig({
  site: 'https://spelaion.dev',
  base,
  trailingSlash: 'always',
  integrations: [
    starlight({
      title: 'SpelaionDB',
      logo: { src: './src/assets/logo.svg' },
      favicon: '/favicon.svg',
      social: [
        { icon: 'github', label: 'GitHub', href: 'https://github.com/spelaion-dev/spelaiondb' },
      ],
      plugins: [starlightLinksValidator({ errorOnRelativeLinks: false })],
      sidebar: [
        { label: 'Guide', items: [{ autogenerate: { directory: 'guide' } }] },
        { label: 'Reference', items: [{ autogenerate: { directory: 'reference' } }] },
        { label: 'Releases', items: [{ autogenerate: { directory: 'releases' } }] },
      ],
    }),
  ],
});

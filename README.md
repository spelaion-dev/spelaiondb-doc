# spelaiondb-doc

The documentation site of [SpelaionDB](https://github.com/spelaion-dev/spelaiondb), built with
Astro Starlight and served at `https://spelaion.dev/db/docs/` (the latest release) and
`https://spelaion.dev/db/docs/next/` (`dev`). See ADR-114 and ADR-115 in `spelaiondb`.

This repository holds **only the site**: configuration, landing page, theme, the sync script
and the workflow. The guide, the release notes, the reference and the schemas live in
`spelaiondb` (`docs/guide`, `docs/releases`, `docs/reference`, `schema`) and are brought in at
build time. `src/content/docs/{guide,reference,releases}` are generated and git-ignored: do not
edit them here, change `spelaiondb` instead.

## Build against a local checkout

```sh
npm ci
node scripts/sync-content.mjs ../spelaiondb   # copies and rewrites the content
npm run build                                  # site in dist/, schemas in schema-out/
npm run dev                                    # live preview at http://localhost:4321/db/docs/
npm test                                       # unit tests of the link rewriting
```

The sync also writes `schema-out/`, the JSON schemas to serve at
`https://spelaion.dev/schema/db/` (not under `/db/docs`). `--ref <ref>` sets the ref that links to
code and ADRs on GitHub point at (default: the checkout's HEAD). The script fails on any link it
cannot resolve, and the build fails on a broken link or anchor (`starlight-links-validator`).

For the unreleased docs use `node scripts/sync-content.mjs ../spelaiondb --base /db/docs/next`;
it writes `.docs-base`, which the build reads.

## Branches

`main` is protected: changes go through pull requests with green CI.

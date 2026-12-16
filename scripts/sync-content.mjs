#!/usr/bin/env node
// Brings the guide, the release notes, the reference and the schemas from a spelaiondb checkout
// into the site (ADR-114, ADR-115). Usage:
//   node scripts/sync-content.mjs <spelaiondb checkout> [--ref <ref>] [--base </db/docs|/db/docs/next>]
// The source stays plain Markdown: the script adds the frontmatter Starlight needs and rewrites
// links. A link it cannot resolve fails the run.
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  LinkError, compareVersionsDesc, frontmatter, rewriteLinks, takeTitle,
} from './lib.mjs';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const args = process.argv.slice(2);
const opt = (name, fallback) => {
  const i = args.indexOf(name);
  if (i < 0) return fallback;
  const [, v] = args.splice(i, 2);
  if (!v) fail(`${name} needs a value`);
  return v;
};
function fail(msg) {
  console.error(`sync-content: ${msg}`);
  process.exit(1);
}

let ref = opt('--ref');
const base = opt('--base', '/db/docs');
const src = args[0] && path.resolve(args[0]);
if (!src || !fs.existsSync(path.join(src, 'docs/guide'))) fail('usage: sync-content.mjs <spelaiondb checkout> [--ref <ref>] [--base <path>]');
if (!/^\/[\w/.-]*[\w]$/.test(base)) fail(`--base must be a path like /db/docs, got ${base}`);
if (!ref) {
  try {
    ref = execFileSync('git', ['-C', src, 'rev-parse', 'HEAD'], { encoding: 'utf8' }).trim();
  } catch {
    ref = 'dev';
  }
}

const abs = (p) => path.join(src, p);
const adrNames = fs.readdirSync(abs('docs/adr')).filter((f) => /^\d{4}-.*\.md$/.test(f));
const images = new Map(); // repo path -> file name under src/assets/docs
const ctx = {
  base,
  ref,
  exists: (p) => {
    try {
      return fs.statSync(abs(p)).isDirectory() ? 'dir' : 'file';
    } catch {
      return null;
    }
  },
  adrFile: (n) => adrNames.find((f) => f.startsWith(n + '-')),
  image: (p) => {
    const name = p.replace(/^docs\//, '').replace(/\//g, '__');
    images.set(p, name);
    return `@@IMAGE:${name}@@`;
  },
};

const out = {
  content: path.join(root, 'src/content/docs'),
  assets: path.join(root, 'src/assets/docs'),
  schema: path.join(root, 'schema-out'),
};
for (const d of ['guide', 'reference', 'releases']) fs.rmSync(path.join(out.content, d), { recursive: true, force: true });
fs.rmSync(out.assets, { recursive: true, force: true });
fs.rmSync(out.schema, { recursive: true, force: true });

const pages = []; // { dir, slug, file(repo path), fm }
const mdFiles = (dir, re) => (fs.existsSync(abs(dir)) ? fs.readdirSync(abs(dir)).filter((f) => re.test(f)).sort() : []);
for (const f of mdFiles('docs/guide', /\.md$/)) {
  const index = f === 'README.md';
  pages.push({ dir: 'guide', name: index ? 'index' : f.slice(0, -3), file: `docs/guide/${f}`, fm: {} });
}
for (const f of mdFiles('docs/reference', /\.md$/)) {
  const index = f === 'README.md';
  pages.push({ dir: 'reference', name: index ? 'index' : f.slice(0, -3), file: `docs/reference/${f}`, fm: {} });
}
const releases = mdFiles('docs/releases', /^v\d+\.\d+\.\d+.*\.md$/).sort(compareVersionsDesc);
releases.forEach((f, i) => {
  const v = f.slice(1, -3);
  pages.push({
    dir: 'releases', name: f.slice(0, -3), file: `docs/releases/${f}`,
    fm: { fallbackTitle: `Version ${v}`, slug: `releases/${f.slice(0, -3)}`, sidebar: { order: i + 1, label: `v${v}` } },
  });
});

// The index of the release notes is the only page the script writes itself.
if (releases.length) {
  const list = releases.map((f) => `- [Version ${f.slice(1, -3)}](${base}/releases/${f.slice(0, -3)}/)`).join('\n');
  fs.mkdirSync(path.join(out.content, 'releases'), { recursive: true });
  fs.writeFileSync(
    path.join(out.content, 'releases/index.md'),
    frontmatter({ title: 'Release notes', sidebar: { order: 0, label: 'All releases' } }) +
      `What each release of SpelaionDB changed, newest first.\n\n${list}\n`,
  );
}

const errors = [];
for (const page of pages) {
  const md = fs.readFileSync(abs(page.file), 'utf8').replace(/\r\n/g, '\n');
  let rewritten;
  try {
    rewritten = rewriteLinks(md, page.file, ctx);
  } catch (e) {
    if (e instanceof LinkError) {
      errors.push(e.message);
      continue;
    }
    throw e;
  }
  const { title, body } = takeTitle(rewritten);
  const { fallbackTitle, ...fm } = page.fm;
  const dest = path.join(out.content, page.dir, `${page.name}.md`);
  const depth = path.relative(out.content, path.dirname(dest)).split(path.sep).length;
  const assetsRel = path.posix.join(...Array(depth + 1).fill('..'), 'assets/docs');
  fs.mkdirSync(path.dirname(dest), { recursive: true });
  fs.writeFileSync(
    dest,
    frontmatter({ title: title ?? fallbackTitle ?? page.name, ...fm }) + body.replace(/@@IMAGE:([^@]+)@@/g, `${assetsRel}/$1`),
  );
}
if (errors.length) fail(`${errors.length} link(s) cannot be resolved:\n  ${errors.join('\n  ')}`);

for (const [repoPath, name] of images) {
  fs.mkdirSync(out.assets, { recursive: true });
  fs.copyFileSync(abs(repoPath), path.join(out.assets, name));
}
const schemas = mdFiles('schema', /\.schema\.json$/);
if (schemas.length) fs.mkdirSync(out.schema, { recursive: true });
for (const f of schemas) fs.copyFileSync(abs(`schema/${f}`), path.join(out.schema, f));

fs.writeFileSync(path.join(root, '.docs-base'), base + '\n');
console.log(`sync-content: ${pages.length} pages, ${images.size} images, ${schemas.length} schemas from ${src} at ${ref}, base ${base}`);

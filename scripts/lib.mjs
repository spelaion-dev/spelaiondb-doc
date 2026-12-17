// Pure helpers for sync-content.mjs: nothing here touches the disk except through the
// `exists` and `adrFile` functions the caller passes in, so the link rewriting is testable.
import path from 'node:path';

const posix = path.posix;
export const GITHUB = 'https://github.com/spelaion-dev/spelaiondb';
export const SCHEMA_URL = 'https://spelaion.dev/schema/db/';

export class LinkError extends Error {}

/** The folder a guide page uses to name a picture the release carries (SDB-704); never in git. */
export const PICTURES_DIR = 'docs/release-pictures/';

/**
 * The names a release's `docs-manifest.json` lists (`{ shots: [{ name: 'query-results-light.png' }] }`),
 * or throws if it is not that. A name is a plain lowercase file name, so it cannot leave the folder.
 */
export function pictureNames(manifest) {
  if (!manifest || !Array.isArray(manifest.shots)) throw new Error('docs-manifest.json has no "shots" list');
  return manifest.shots.map((s) => {
    if (typeof s?.name !== 'string' || !/^[a-z0-9][a-z0-9-]*\.png$/.test(s.name)) {
      throw new Error(`docs-manifest.json: bad picture name ${JSON.stringify(s?.name)}`);
    }
    return s.name;
  });
}

/** Splits `text` into [{code, text}] parts: fenced blocks and inline code spans are `code`. */
export function splitCode(text) {
  const lines = text.split('\n');
  const parts = [];
  let buf = [];
  let fence = null;
  const flush = () => {
    if (!buf.length) return;
    const chunk = buf.join('\n');
    buf = [];
    // Inline code spans: a run of backticks closed by a run of the same length.
    const re = /(`+)(?!`)[\s\S]*?(?<!`)\1(?!`)/g;
    let last = 0;
    let m;
    while ((m = re.exec(chunk))) {
      if (m.index > last) parts.push({ code: false, text: chunk.slice(last, m.index) });
      parts.push({ code: true, text: m[0] });
      last = m.index + m[0].length;
    }
    if (last < chunk.length) parts.push({ code: false, text: chunk.slice(last) });
    parts.push({ code: false, text: '\n', sep: true });
  };
  for (const line of lines) {
    const open = /^\s{0,3}(`{3,}|~{3,})/.exec(line);
    if (fence) {
      buf.push(line);
      if (open && open[1][0] === fence[0] && open[1].length >= fence.length && !line.replace(/^\s*[`~]+/, '').trim()) {
        parts.push({ code: true, text: buf.join('\n') });
        parts.push({ code: false, text: '\n', sep: true });
        buf = [];
        fence = null;
      }
    } else if (open) {
      flush();
      fence = open[1];
      buf.push(line);
    } else {
      buf.push(line);
    }
  }
  if (fence) parts.push({ code: true, text: buf.join('\n') });
  else flush();
  // Every part was followed by one separator newline too many at the end.
  if (parts.length && parts[parts.length - 1].sep) parts.pop();
  return parts;
}

/** First `# Title` heading outside code: returns { title, body } (body without the heading). */
export function takeTitle(md) {
  const lines = md.split('\n');
  let fence = null;
  for (let i = 0; i < lines.length; i++) {
    const open = /^\s{0,3}(`{3,}|~{3,})/.exec(lines[i]);
    if (fence) {
      if (open && open[1][0] === fence[0] && open[1].length >= fence.length) fence = null;
      continue;
    }
    if (open) {
      fence = open[1];
      continue;
    }
    const m = /^# +(.+?)\s*#*\s*$/.exec(lines[i]);
    if (m) {
      const title = m[1].replace(/`/g, '').replace(/\[([^\]]*)\]\([^)]*\)/g, '$1').trim();
      lines.splice(i, 1);
      if (lines[i] === '') lines.splice(i, 1);
      return { title, body: lines.join('\n') };
    }
    if (lines[i].trim()) break; // the title must open the page
  }
  return { title: null, body: md };
}

/**
 * Resolves one link destination written in the page `file` (a path in the spelaiondb checkout,
 * like `docs/guide/team.md`). ctx: { base, ref, exists(repoPath) -> 'file'|'dir'|null,
 * image(repoPath) -> url, picture(name) -> url|null }.
 */
export function resolveLink(dest, file, ctx, isImage = false) {
  if (/^[a-z][a-z0-9+.-]*:/i.test(dest) || dest.startsWith('//')) return dest;
  if (dest.startsWith('#')) return dest;
  let [p, frag] = dest.split('#');
  frag = frag === undefined ? '' : '#' + frag;
  p = p.split('?')[0];
  const target = p.startsWith('/') ? posix.normalize(p.slice(1)) : posix.join(posix.dirname(file), p);
  if (target.startsWith('..')) throw new LinkError(`${file}: link "${dest}" leaves the repository`);
  const clean = target.replace(/\/$/, '');
  if (clean.startsWith(PICTURES_DIR)) {
    // A picture of the release: taken by its smoke run, attached to it, never committed.
    if (!isImage) throw new LinkError(`${file}: "${dest}" is a release picture, only an image may point to it`);
    return ctx.picture(clean.slice(PICTURES_DIR.length));
  }
  const kind = ctx.exists(clean);
  if (!kind) throw new LinkError(`${file}: link "${dest}" points to ${clean}, which does not exist`);
  if (isImage) {
    if (kind !== 'file') throw new LinkError(`${file}: image "${dest}" is not a file`);
    return ctx.image(clean);
  }
  const base = ctx.base.replace(/\/$/, '');
  let m;
  if (clean === 'docs/guide' || clean === 'docs/guide/README.md') return `${base}/guide/${frag}`;
  if (clean === 'docs/releases') return `${base}/releases/${frag}`;
  if (clean === 'docs/reference') return `${base}/reference/${frag}`;
  if ((m = /^docs\/guide\/([^/]+)\.md$/.exec(clean))) return `${base}/guide/${m[1]}/${frag}`;
  if ((m = /^docs\/releases\/(v[^/]+)\.md$/.exec(clean))) return `${base}/releases/${m[1]}/${frag}`;
  if ((m = /^docs\/reference\/([^/]+)\.md$/.exec(clean))) return `${base}/reference/${m[1]}/${frag}`;
  if ((m = /^schema\/([^/]+\.schema\.json)$/.exec(clean))) return SCHEMA_URL + m[1];
  // Anything else the site does not publish goes to GitHub at the same ref.
  return `${GITHUB}/${kind === 'dir' ? 'tree' : 'blob'}/${ctx.ref}/${clean}${frag}`;
}

const LINK = /(!?)\[((?:[^\[\]]|\[[^\]]*\])*)\]\(([^)\s]*)((?:\s+"[^"]*")?)\)/g;
const REFDEF = /^(\s{0,3}\[[^\]]+\]:\s*)(\S+)/gm;

/** Rewrites every link, image and bare ADR mention of one page. Throws LinkError. */
export function rewriteLinks(md, file, ctx) {
  const adr = (n) => {
    const name = ctx.adrFile(n);
    if (!name) throw new LinkError(`${file}: ADR-${n} has no file in docs/adr`);
    return `${GITHUB}/blob/${ctx.ref}/docs/adr/${name}`;
  };
  const mentions = (text) =>
    text.replace(/(?<![\w/-])ADR-(\d{1,4})(?![\w-])/g, (all, n) => `[${all}](${adr(n.padStart(4, '0'))})`);
  return splitCode(md)
    .map((part) => {
      if (part.code || part.sep) return part.text;
      let out = '';
      let last = 0;
      let m;
      LINK.lastIndex = 0;
      while ((m = LINK.exec(part.text))) {
        out += mentions(part.text.slice(last, m.index));
        const [all, bang, text, dest, title] = m;
        const url = resolveLink(dest, file, ctx, bang === '!');
        // null: the release has no pictures, so the image is left out rather than broken.
        if (url !== null) out += `${bang}[${text}](${url}${title})`;
        last = m.index + all.length;
      }
      out += mentions(part.text.slice(last));
      return out.replace(REFDEF, (all, pre, dest) => pre + resolveLink(dest, file, ctx));
    })
    .join('');
}

/** `v0.22.0.md` -> [0, 22, 0] for sorting. */
export function versionParts(name) {
  const m = /^v?(\d+)\.(\d+)\.(\d+)/.exec(name);
  return m ? m.slice(1).map(Number) : null;
}

export function compareVersionsDesc(a, b) {
  const x = versionParts(a);
  const y = versionParts(b);
  for (let i = 0; i < 3; i++) if (x[i] !== y[i]) return y[i] - x[i];
  return 0;
}

export function frontmatter(fields) {
  const lines = ['---'];
  for (const [k, v] of Object.entries(fields)) {
    if (v && typeof v === 'object') {
      lines.push(`${k}:`);
      for (const [k2, v2] of Object.entries(v)) lines.push(`  ${k2}: ${JSON.stringify(v2)}`);
    } else lines.push(`${k}: ${JSON.stringify(v)}`);
  }
  lines.push('---', '');
  return lines.join('\n');
}

import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
  LinkError, compareVersionsDesc, frontmatter, pictureNames, resolveLink, rewriteLinks, splitCode, takeTitle,
} from './lib.mjs';

const REF = 'abc123';
const GH = 'https://github.com/spelaion-dev/spelaiondb';
const known = new Map([
  ['docs/guide', 'dir'], ['docs/releases', 'dir'], ['docs/reference', 'dir'], ['docs/adr', 'dir'],
  ['docs/guide/README.md', 'file'], ['docs/guide/connections.md', 'file'], ['docs/guide/mcp.md', 'file'],
  ['docs/releases/v0.8.0.md', 'file'], ['docs/reference/cli.md', 'file'],
  ['docs/adr/0073-no-built-in-ai-assistant.md', 'file'], ['docs/images/app.png', 'file'],
  ['schema/connection.schema.json', 'file'], ['AGENTS.md', 'file'], ['crates', 'dir'],
]);
const ctx = (base = '/db/docs') => ({
  base, ref: REF,
  exists: (p) => known.get(p) ?? null,
  adrFile: (n) => (n === '0073' ? '0073-no-built-in-ai-assistant.md' : n === '0019' ? '0019-mcp-writes.md' : undefined),
  image: (p) => `IMG(${p})`,
  picture: (n) => (n === 'gone.png' ? null : n === 'typo.png' ? fail(n) : `PIC(${n})`),
});
function fail(n) {
  throw new LinkError(`no picture ${n}`);
}
const guide = 'docs/guide/team.md';
const rw = (md, file = guide, c = ctx()) => rewriteLinks(md, file, c);

test('page links go under the base, with the anchor', () => {
  assert.equal(rw('[x](connections.md#oracle)'), '[x](/db/docs/guide/connections/#oracle)');
  assert.equal(rw('[x](mcp.md)'), '[x](/db/docs/guide/mcp/)');
});

test('the guide README is the section index', () => {
  assert.equal(rw('[x](README.md)'), '[x](/db/docs/guide/)');
  assert.equal(rw('[x](./)'), '[x](/db/docs/guide/)');
});

test('release links and folders', () => {
  assert.equal(rw('[x](../releases/v0.8.0.md)'), '[x](/db/docs/releases/v0.8.0/)');
  assert.equal(rw('[x](../releases/)'), '[x](/db/docs/releases/)');
});

test('the next build uses its own base', () => {
  assert.equal(rw('[x](connections.md)', guide, ctx('/db/docs/next')), '[x](/db/docs/next/guide/connections/)');
});

test('links from a release note to the guide', () => {
  assert.equal(rw('[x](../guide/mcp.md#a)', 'docs/releases/v0.8.0.md'), '[x](/db/docs/guide/mcp/#a)');
});

test('same-page anchors and external links stay', () => {
  assert.equal(rw('[x](#a) [y](https://example.com/a.md) [z](mailto:a@b.c)'), '[x](#a) [y](https://example.com/a.md) [z](mailto:a@b.c)');
});

test('what the site does not publish goes to GitHub at the same ref', () => {
  assert.equal(rw('[a](../adr/0073-no-built-in-ai-assistant.md)'), `[a](${GH}/blob/${REF}/docs/adr/0073-no-built-in-ai-assistant.md)`);
  assert.equal(rw('[a](../../AGENTS.md#x)'), `[a](${GH}/blob/${REF}/AGENTS.md#x)`);
  assert.equal(rw('[a](../../crates)'), `[a](${GH}/tree/${REF}/crates)`);
});

test('schemas point to their public address', () => {
  assert.equal(rw('[a](../../schema/connection.schema.json)'), '[a](https://spelaion.dev/schema/db/connection.schema.json)');
});

test('bare ADR mentions become GitHub links', () => {
  assert.equal(rw('See ADR-19 and ADR-0073.').replace(/\(.*?\)/g, '()'), 'See [ADR-19]() and [ADR-0073]().');
  assert.match(rw('(ADR-019)'), new RegExp(`^\\(\\[ADR-019\\]\\(${GH}/blob/${REF}/docs/adr/0019-mcp-writes\\.md\\)\\)$`));
});

test('ADR mentions inside links, code and fences are left alone', () => {
  assert.equal(rw('[ADR-073](../adr/0073-no-built-in-ai-assistant.md)').startsWith('[ADR-073](https://github.com'), true);
  assert.equal(rw('`ADR-019`'), '`ADR-019`');
  assert.equal(rw('```\nADR-019 [x](nope.md)\n```'), '```\nADR-019 [x](nope.md)\n```');
  assert.equal(rw('ADR-12345 and XADR-019'), 'ADR-12345 and XADR-019');
});

test('an ADR with no file fails', () => {
  assert.throws(() => rw('ADR-0999'), LinkError);
});

test('code spans and fences are not rewritten', () => {
  assert.equal(rw('a `[len](x)` b ``[q](y)`` c'), 'a `[len](x)` b ``[q](y)`` c');
  assert.equal(rw('~~~sh\n[a](gone.md)\n~~~\n[a](mcp.md)'), '~~~sh\n[a](gone.md)\n~~~\n[a](/db/docs/guide/mcp/)');
});

test('a link to a missing file fails the run', () => {
  assert.throws(() => rw('[a](missing.md)'), /missing\.md.*does not exist/);
  assert.throws(() => rw('[a](../../../outside.md)'), /leaves the repository/);
});

test('images are handed to the copier', () => {
  assert.equal(rw('![alt](../images/app.png "t")'), '![alt](IMG(docs/images/app.png) "t")');
});

test('reference-style definitions are rewritten', () => {
  assert.equal(rw('[a]: connections.md#x\n'), '[a]: /db/docs/guide/connections/#x\n');
});

test('resolveLink keeps urls with a scheme', () => {
  assert.equal(resolveLink('https://a.b/c', guide, ctx()), 'https://a.b/c');
});

test('the title is the first heading and leaves the body', () => {
  assert.deepEqual(takeTitle('# For `AI` agents (MCP)\n\nText\n\n## Sub\n'), { title: 'For AI agents (MCP)', body: 'Text\n\n## Sub\n' });
  assert.equal(takeTitle('Intro\n\n# Later\n').title, null);
  assert.equal(takeTitle('```\n# not\n```\n').title, null);
});

test('splitCode round-trips the text', () => {
  const md = 'a `b` c\n```\nx\n```\nd\n';
  assert.equal(splitCode(md).map((p) => p.text).join(''), md);
});

test('releases sort newest first', () => {
  assert.deepEqual(['v0.9.0.md', 'v0.10.0.md', 'v0.2.1.md'].sort(compareVersionsDesc), ['v0.10.0.md', 'v0.9.0.md', 'v0.2.1.md']);
});

test('frontmatter quotes its values', () => {
  assert.equal(frontmatter({ title: 'A: "b"', sidebar: { order: 2 } }), '---\ntitle: "A: \\"b\\""\nsidebar:\n  order: 2\n---\n');
});

test('a release picture is resolved by name and never needs to exist in the checkout', () => {
  assert.equal(rw('![r](../release-pictures/query-results-light.png)'), '![r](PIC(query-results-light.png))');
});

test('an image of a release with no pictures is left out, a typo fails', () => {
  assert.equal(rw('before ![r](../release-pictures/gone.png) after'), 'before  after');
  assert.throws(() => rw('![r](../release-pictures/typo.png)'), LinkError);
});

test('only an image may point to the release pictures', () => {
  assert.throws(() => rw('[r](../release-pictures/a.png)'), /only an image/);
});

test('pictureNames reads the manifest the smoke run writes', () => {
  const m = { shots: [{ name: 'query-results-light.png', theme: 'light', width: 1400, height: 900 }] };
  assert.deepEqual(pictureNames(m), ['query-results-light.png']);
  assert.throws(() => pictureNames({}), /no "shots"/);
  assert.throws(() => pictureNames({ shots: [{ name: '../x.png' }] }), /bad picture name/);
});

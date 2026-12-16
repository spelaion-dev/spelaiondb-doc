import assert from 'node:assert/strict';
import { test } from 'node:test';
import { guideSidebar } from './sidebar.mjs';

const flat = (items) => items.flatMap((i) => (i.items ? flat(i.items) : [i.slug]));

test('every page of the guide is in the sidebar exactly once', () => {
  const names = ['index', 'connections', 'connections-oracle', 'team', 'results', 'brand-new-page'];
  const slugs = flat(guideSidebar(names));
  assert.deepEqual([...slugs].sort(), ['guide', ...names.filter((n) => n !== 'index').map((n) => `guide/${n}`)].sort());
});

test('a page nobody listed goes under More, and a listed page that is gone is skipped', () => {
  const sb = guideSidebar(['index', 'connections', 'brand-new-page']);
  assert.deepEqual(sb.at(-1), { label: 'More', items: [{ slug: 'guide/brand-new-page' }] });
  assert.ok(!flat(sb).includes('guide/team'));
});

test('a group keeps the README order, its entry page first', () => {
  const sb = guideSidebar(['index', 'connections-oracle', 'connections', 'connections-tunnels']);
  assert.deepEqual(sb[1].items.map((i) => i.slug), ['guide/connections', 'guide/connections-tunnels', 'guide/connections-oracle']);
});

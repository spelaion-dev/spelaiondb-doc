// The guide's sidebar: pages grouped by task, in the order of the guide's README table.
// A guide page that is in no group is still shown, under "More", so a new page can never
// disappear from the site because nobody listed it here.

const GROUPS = [
  { label: 'Connections', pages: ['connections', 'connections-tunnels', 'connections-import', 'connections-http-engines', 'connections-document-stores', 'connections-standard-sql', 'connections-oracle'] },
  { label: 'Sharing with a team', pages: ['team', 'team-trust', 'team-agent-rules', 'team-ssh-host-keys', 'team-check'] },
  { label: 'Schema explorer', pages: ['explorer', 'explorer-filters', 'explorer-table-data', 'explorer-search', 'explorer-editing'] },
  { label: 'Running SQL', pages: ['editor', 'editor-shortcuts', 'editor-tabs-and-files', 'editor-scripts', 'editor-confirmations', 'editor-databases'] },
  { label: 'AI agents (MCP)', pages: ['mcp', 'mcp-approving-writes', 'mcp-functions', 'mcp-function-lists', 'mcp-refusals', 'mcp-activity', 'mcp-prompts'] },
];
const SINGLE = ['results', 'server', 'saved-queries-and-history', 'tasks', 'settings'];

const slug = (name) => ({ slug: `guide/${name}` });

/** `names` are the file names (without `.md`) of the guide's pages, `index` for its README. */
export function guideSidebar(names) {
  const have = new Set(names);
  const listed = new Set(['index']);
  const keep = (list) => list.filter((n) => have.has(n)).map((n) => (listed.add(n), slug(n)));
  const items = [{ slug: 'guide' }];
  for (const g of GROUPS) {
    const pages = keep(g.pages);
    if (pages.length) items.push({ label: g.label, collapsed: true, items: pages });
  }
  items.push(...keep(SINGLE));
  const more = [...have].filter((n) => !listed.has(n)).sort();
  if (more.length) items.push({ label: 'More', items: more.map(slug) });
  return items;
}

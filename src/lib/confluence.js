export function quoteCqlValue(value) {
  return `"${String(value).replace(/\\/g, '\\\\').replace(/"/g, '\\"')}"`;
}

export function buildRelatedPagesCql({ issueKey, summary, spaceKey }) {
  const terms = [issueKey]
    .concat(String(summary ?? '').split(/[^A-Za-z0-9]+/).filter((word) => word.length >= 5).slice(0, 4))
    .filter(Boolean);
  const textClause = terms.map((term) => `text ~ ${quoteCqlValue(term)}`).join(' OR ');
  const clauses = ['type = page', `(${textClause})`];
  if (spaceKey) clauses.push(`space = ${quoteCqlValue(spaceKey)}`);
  return `${clauses.join(' AND ')} ORDER BY lastmodified DESC`;
}

export function stripHtml(value) {
  return String(value ?? '')
    .replace(/<script[\s\S]*?<\/script>/gi, ' ')
    .replace(/<style[\s\S]*?<\/style>/gi, ' ')
    .replace(/<[^>]+>/g, ' ')
    .replace(/&nbsp;/g, ' ')
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/\s+/g, ' ')
    .trim();
}

export function normalizeConfluencePage(page, siteUrl) {
  const webui = page?._links?.webui ?? page?.links?.webui ?? null;
  const body = page?.body?.view?.value ?? page?.body?.storage?.value ?? page?.excerpt ?? '';
  return {
    id: page.id,
    title: page.title ?? 'Untitled',
    spaceKey: page.space?.key ?? null,
    spaceName: page.space?.name ?? null,
    updatedAt: page.version?.when ?? page.history?.lastUpdated?.when ?? null,
    excerpt: stripHtml(body).slice(0, 600),
    url: webui && siteUrl ? `${siteUrl.replace(/\/$/, '')}/wiki${webui}` : webui,
  };
}

export function escapeHtml(value) {
  return String(value)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

/** Convert the generated markdown brief to Confluence storage-format HTML. */
export function markdownToStorage(markdown) {
  const html = [];
  let inList = false;

  const closeList = () => {
    if (!inList) return;
    html.push('</ul>');
    inList = false;
  };

  for (const rawLine of String(markdown).split('\n')) {
    const line = rawLine.trimEnd();
    const heading = line.match(/^(#{1,3})\s+(.+)$/);
    const bullet = line.match(/^[-*]\s+(.+)$/);

    if (heading) {
      closeList();
      const level = heading[1].length;
      html.push(`<h${level}>${escapeHtml(heading[2].replace(/\*\*/g, ''))}</h${level}>`);
    } else if (bullet) {
      if (!inList) {
        html.push('<ul>');
        inList = true;
      }
      html.push(`<li>${escapeHtml(bullet[1].replace(/\*\*/g, ''))}</li>`);
    } else if (line.trim()) {
      closeList();
      html.push(`<p>${escapeHtml(line.replace(/\*\*/g, ''))}</p>`);
    } else {
      closeList();
    }
  }
  closeList();
  return html.join('\n');
}

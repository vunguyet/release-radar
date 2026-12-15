const PROJECT_KEY_PATTERN = /^[A-Z][A-Z0-9_]{1,9}$/;
const ISSUE_KEY_PATTERN = /^[A-Z][A-Z0-9_]{1,9}-\d+$/;

export function assertProjectKey(value) {
  const projectKey = String(value ?? '').trim().toUpperCase();
  if (!PROJECT_KEY_PATTERN.test(projectKey)) {
    throw new Error('projectKey must be a valid Jira project key, for example REL.');
  }
  return projectKey;
}

export function assertIssueKey(value) {
  const issueKey = String(value ?? '').trim().toUpperCase();
  if (!ISSUE_KEY_PATTERN.test(issueKey)) {
    throw new Error('issueKey must be a valid Jira issue key, for example REL-123.');
  }
  return issueKey;
}

export function quoteJqlValue(value) {
  return `"${String(value).replace(/\\/g, '\\\\').replace(/"/g, '\\"')}"`;
}

export function buildReleaseJql({ projectKey, fixVersion, sprintNameOrId }) {
  const key = assertProjectKey(projectKey);
  const clauses = [`project = ${key}`];

  if (fixVersion) {
    clauses.push(`fixVersion = ${quoteJqlValue(fixVersion)}`);
  } else if (sprintNameOrId) {
    const sprint = String(sprintNameOrId).trim();
    clauses.push(/^\d+$/.test(sprint)
      ? `sprint = ${sprint}`
      : `sprint = ${quoteJqlValue(sprint)}`);
  } else {
    throw new Error('Provide fixVersion or sprintNameOrId so the release scope is explicit.');
  }

  return `${clauses.join(' AND ')} ORDER BY priority DESC, updated ASC`;
}

function linkedIssue(link, side) {
  const issue = link?.[side];
  if (!issue?.key) return null;
  return {
    key: issue.key,
    summary: issue.fields?.summary ?? '',
    status: issue.fields?.status?.name ?? 'Unknown',
    statusCategory: issue.fields?.status?.statusCategory?.key ?? null,
  };
}

export function normalizeJiraIssue(issue, siteUrl) {
  const fields = issue?.fields ?? {};
  const blockedBy = [];
  const dependsOn = [];

  for (const link of fields.issuelinks ?? []) {
    const typeName = String(link?.type?.name ?? '').toLowerCase();
    const inward = String(link?.type?.inward ?? '').toLowerCase();
    const outward = String(link?.type?.outward ?? '').toLowerCase();

    // In Jira, inwardIssue is the source issue. If this issue's link says
    // "is blocked by" inwardIssue, the inward issue blocks this issue.
    if (link.inwardIssue && (inward.includes('blocked by') || typeName === 'blocks')) {
      const normalized = linkedIssue(link, 'inwardIssue');
      if (normalized) blockedBy.push(normalized);
    }

    // Dependency links are commonly named "Depends" with inward
    // "is depended on by" and outward "depends on". Keep this conservative:
    // only the outward side is a dependency of the current issue.
    if (link.outwardIssue && (outward.includes('depends on') || typeName === 'depends')) {
      const normalized = linkedIssue(link, 'outwardIssue');
      if (normalized) dependsOn.push(normalized);
    }
  }

  return {
    key: issue.key,
    summary: fields.summary ?? '',
    status: fields.status?.name ?? 'Unknown',
    statusCategory: fields.status?.statusCategory?.key ?? null,
    priority: fields.priority?.name ?? null,
    assignee: fields.assignee?.displayName ?? null,
    assigneeAccountId: fields.assignee?.accountId ?? null,
    createdAt: fields.created ?? null,
    updatedAt: fields.updated ?? null,
    dueDate: fields.duedate ?? null,
    labels: fields.labels ?? [],
    fixVersions: (fields.fixVersions ?? []).map((version) => version.name),
    blockedBy,
    dependsOn,
    url: siteUrl ? `${siteUrl.replace(/\/$/, '')}/browse/${issue.key}` : null,
  };
}

export function extractAdfText(node) {
  if (!node) return '';
  if (typeof node === 'string') return node;
  if (node.type === 'text') return node.text ?? '';
  if (node.type === 'hardBreak') return '\n';

  const children = (node.content ?? []).map(extractAdfText).join('');
  if (['paragraph', 'heading', 'listItem', 'blockquote'].includes(node.type)) {
    return `${children}\n`;
  }
  return children;
}

export function normalizeComment(comment) {
  return {
    id: comment.id,
    author: comment.author?.displayName ?? 'Unknown',
    createdAt: comment.created ?? null,
    updatedAt: comment.updated ?? null,
    body: extractAdfText(comment.body).trim(),
  };
}

function adfText(text) {
  return { type: 'text', text: String(text) };
}

function adfParagraph(text) {
  return { type: 'paragraph', content: text ? [adfText(text)] : [] };
}

/** Small, predictable markdown-to-ADF converter for generated briefs. */
export function markdownToAdf(markdown) {
  const content = [];
  let listItems = [];

  const flushList = () => {
    if (listItems.length === 0) return;
    content.push({ type: 'bulletList', content: listItems });
    listItems = [];
  };

  for (const rawLine of String(markdown).split('\n')) {
    const line = rawLine.trimEnd();
    const heading = line.match(/^(#{1,3})\s+(.+)$/);
    const bullet = line.match(/^[-*]\s+(.+)$/);

    if (heading) {
      flushList();
      content.push({
        type: 'heading',
        attrs: { level: heading[1].length },
        content: [adfText(heading[2].replace(/\*\*/g, ''))],
      });
    } else if (bullet) {
      listItems.push({
        type: 'listItem',
        content: [adfParagraph(bullet[1].replace(/\*\*/g, ''))],
      });
    } else if (line.trim()) {
      flushList();
      content.push(adfParagraph(line.replace(/\*\*/g, '')));
    } else {
      flushList();
    }
  }
  flushList();

  return { version: 1, type: 'doc', content: content.length ? content : [adfParagraph('')] };
}

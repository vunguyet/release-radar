import { asUser, route } from '@forge/api';
import {
  assertIssueKey,
  buildReleaseJql,
  markdownToAdf,
  normalizeComment,
  normalizeJiraIssue,
} from '../lib/jira.js';
import {
  buildRelatedPagesCql,
  markdownToStorage,
  normalizeConfluencePage,
} from '../lib/confluence.js';
import { assessRelease } from '../lib/scoring.js';

const ISSUE_FIELDS = [
  'summary',
  'status',
  'assignee',
  'priority',
  'created',
  'updated',
  'duedate',
  'labels',
  'fixVersions',
  'issuelinks',
  'issuetype',
  'project',
];

async function readJson(response, label) {
  const text = await response.text();
  let data = null;
  try {
    data = text ? JSON.parse(text) : null;
  } catch {
    data = { raw: text.slice(0, 500) };
  }
  if (!response.ok) {
    const detail = data?.errorMessages?.join('; ')
      || data?.message
      || data?.errors?.[0]?.title
      || text.slice(0, 300)
      || response.statusText;
    throw new Error(`${label} failed (${response.status}): ${detail}`);
  }
  return data;
}

export function siteUrlFromContext(payload, context) {
  const candidates = [
    context?.siteUrl,
    payload?.context?.siteUrl,
    payload?.context?.jira?.url,
    payload?.context?.confluence?.url,
  ].filter(Boolean);

  for (const candidate of candidates) {
    try {
      return new URL(candidate).origin;
    } catch {
      // Continue to the next candidate.
    }
  }
  return null;
}

export async function searchReleaseIssues(input, siteUrl) {
  const jql = buildReleaseJql(input);
  const issues = [];
  let nextPageToken;

  // Bound the work: at most 5 pages / 500 issues per invocation. The action
  // result also has a 5 MB platform constraint, so returning every issue in a
  // huge release would be counterproductive; risks are ranked and truncated
  // by the caller-facing handler if needed.
  for (let page = 0; page < 5; page += 1) {
    const response = await asUser().requestJira(route`/rest/api/3/search/jql`, {
      method: 'POST',
      headers: {
        Accept: 'application/json',
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        jql,
        maxResults: 100,
        fields: ISSUE_FIELDS,
        ...(nextPageToken ? { nextPageToken } : {}),
      }),
    });
    const data = await readJson(response, 'Jira issue search');
    issues.push(...(data.issues ?? []).map((issue) => normalizeJiraIssue(issue, siteUrl)));
    nextPageToken = data.nextPageToken;
    if (!nextPageToken || data.isLast) break;
  }

  return { jql, issues, truncated: Boolean(nextPageToken) };
}

export async function analyzeRelease(input, payload, context) {
  const siteUrl = siteUrlFromContext(payload, context);
  const { jql, issues, truncated } = await searchReleaseIssues(input, siteUrl);
  const assessment = assessRelease(issues, { staleDays: input.staleDays });

  return {
    projectKey: input.projectKey,
    fixVersion: input.fixVersion ?? null,
    sprintNameOrId: input.sprintNameOrId ?? null,
    jql,
    truncated,
    ...assessment,
    // Keep agent/MCP payloads comfortably below the action data limit while
    // preserving the highest-impact evidence.
    risks: assessment.risks.slice(0, 25),
    omittedRiskCount: Math.max(0, assessment.risks.length - 25),
  };
}

export async function fetchIssue(issueKey, siteUrl) {
  const key = assertIssueKey(issueKey);
  // requestJira/requestConfluence require a Route from the `route` tag;
  // a plain string path throws at runtime ("You must create your route...").
  const response = await asUser().requestJira(
    route`/rest/api/3/issue/${key}?fields=${ISSUE_FIELDS.join(',')}`,
    { headers: { Accept: 'application/json' } },
  );
  const data = await readJson(response, `Jira issue ${key}`);
  return normalizeJiraIssue(data, siteUrl);
}

export async function fetchRecentComments(issueKey, limit = 5) {
  const key = assertIssueKey(issueKey);
  const response = await asUser().requestJira(
    route`/rest/api/3/issue/${key}/comment?maxResults=20&orderBy=-created`,
    { headers: { Accept: 'application/json' } },
  );
  const data = await readJson(response, `Jira comments for ${key}`);
  return (data.comments ?? []).slice(0, limit).map(normalizeComment);
}

export async function searchRelatedConfluencePages({ issue, spaceKey, siteUrl }) {
  const cql = buildRelatedPagesCql({
    issueKey: issue.key,
    summary: issue.summary,
    spaceKey,
  });
  const params = new URLSearchParams({
    cql,
    limit: '5',
    expand: 'body.view,space,version',
  });
  const response = await asUser().requestConfluence(
    route`/wiki/rest/api/content/search?${params}`,
    { headers: { Accept: 'application/json' } },
  );
  const data = await readJson(response, 'Confluence page search');
  return {
    cql,
    pages: (data.results ?? []).map((page) => normalizeConfluencePage(page, siteUrl)),
  };
}

export async function publishJiraComment(issueKey, markdown) {
  const key = assertIssueKey(issueKey);
  const response = await asUser().requestJira(route`/rest/api/3/issue/${key}/comment`, {
    method: 'POST',
    headers: {
      Accept: 'application/json',
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({ body: markdownToAdf(markdown) }),
  });
  const data = await readJson(response, `Publish Jira comment on ${key}`);
  return { type: 'jira-comment', issueKey: key, commentId: data.id ?? null };
}

export async function publishConfluenceDraft({ spaceKey, title, markdown, siteUrl }) {
  if (!spaceKey) throw new Error('confluenceSpaceKey is required to publish a Confluence draft page.');

  const params = new URLSearchParams({ keys: spaceKey, limit: '1' });
  const spaceResponse = await asUser().requestConfluence(
    route`/wiki/api/v2/spaces?${params}`,
    { headers: { Accept: 'application/json' } },
  );
  const spaceData = await readJson(spaceResponse, `Resolve Confluence space ${spaceKey}`);
  const space = spaceData.results?.[0];
  if (!space?.id) throw new Error(`Confluence space ${spaceKey} was not found or is not visible.`);

  const response = await asUser().requestConfluence(route`/wiki/api/v2/pages`, {
    method: 'POST',
    headers: {
      Accept: 'application/json',
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      spaceId: space.id,
      status: 'draft',
      title,
      body: {
        representation: 'storage',
        value: markdownToStorage(markdown),
      },
    }),
  });
  const data = await readJson(response, 'Create Confluence draft page');
  const webui = data._links?.webui ?? data.links?.webui ?? null;
  return {
    type: 'confluence-page',
    pageId: data.id ?? null,
    spaceKey,
    title,
    url: webui && siteUrl ? `${siteUrl.replace(/\/$/, '')}/wiki${webui}` : webui,
  };
}

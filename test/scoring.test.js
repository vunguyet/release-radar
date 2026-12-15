import assert from 'node:assert/strict';
import test from 'node:test';
import { assessRelease } from '../src/lib/scoring.js';
import { buildReleaseJql, markdownToAdf, normalizeJiraIssue } from '../src/lib/jira.js';
import { buildRelatedPagesCql, markdownToStorage } from '../src/lib/confluence.js';
import { composeGoNoGoBrief } from '../src/lib/brief.js';

const NOW = new Date('2026-12-15T00:00:00.000Z');
const daysAgo = (days) => new Date(NOW.getTime() - days * 24 * 60 * 60 * 1000).toISOString();
const done = (key) => ({
  key,
  summary: `Done ${key}`,
  status: 'Done',
  statusCategory: 'done',
  priority: 'Medium',
  assignee: 'Maya Chen',
  updatedAt: daysAgo(1),
  labels: [],
  blockedBy: [],
  dependsOn: [],
});

const sampleIssues = [
  done('REL-101'),
  done('REL-102'),
  done('REL-103'),
  done('REL-105'),
  done('REL-106'),
  done('REL-107'),
  done('REL-108'),
  {
    key: 'REL-104',
    summary: 'Payment retry can double-charge on timeout',
    status: 'In Progress',
    statusCategory: 'indeterminate',
    priority: 'Highest',
    assignee: 'Maya Chen',
    updatedAt: daysAgo(1),
    labels: [],
    blockedBy: [{ key: 'REL-121', summary: 'Idempotency key contract', status: 'In Review', statusCategory: 'indeterminate' }],
    dependsOn: [],
    url: 'https://example.atlassian.net/browse/REL-104',
  },
  {
    key: 'REL-109',
    summary: 'Migration rollback plan is not approved',
    status: 'To Do',
    statusCategory: 'new',
    priority: 'High',
    assignee: null,
    updatedAt: daysAgo(8),
    labels: ['blocker'],
    blockedBy: [],
    dependsOn: [],
  },
  {
    key: 'REL-110',
    summary: 'Checkout analytics events',
    status: 'In Progress',
    statusCategory: 'indeterminate',
    priority: 'Medium',
    assignee: null,
    updatedAt: daysAgo(6),
    labels: [],
    blockedBy: [],
    dependsOn: [
      { key: 'REL-122', summary: 'Event schema', status: 'To Do', statusCategory: 'new' },
      { key: 'REL-123', summary: 'Warehouse mapping', status: 'In Progress', statusCategory: 'indeterminate' },
    ],
  },
  {
    key: 'REL-111',
    summary: 'Accessibility pass for payment form',
    status: 'In Review',
    statusCategory: 'indeterminate',
    priority: 'High',
    assignee: 'Alex Rivera',
    updatedAt: daysAgo(2),
    labels: [],
    blockedBy: [{ key: 'REL-124', summary: 'Design tokens', status: 'To Do', statusCategory: 'new' }],
    dependsOn: [],
  },
  {
    key: 'REL-112',
    summary: 'Release notes draft',
    status: 'To Do',
    statusCategory: 'new',
    priority: 'Low',
    assignee: 'Alex Rivera',
    updatedAt: daysAgo(1),
    labels: [],
    blockedBy: [],
    dependsOn: [],
  },
  {
    key: 'REL-113',
    summary: 'Feature flag cleanup',
    status: 'In Review',
    statusCategory: 'indeterminate',
    priority: 'Medium',
    assignee: 'Maya Chen',
    updatedAt: daysAgo(9),
    labels: [],
    blockedBy: [],
    dependsOn: [],
  },
  {
    key: 'REL-114',
    summary: 'Load test checkout peak',
    status: 'To Do',
    statusCategory: 'new',
    priority: 'Medium',
    assignee: null,
    updatedAt: daysAgo(3),
    labels: [],
    blockedBy: [],
    dependsOn: [],
  },
  {
    key: 'REL-115',
    summary: 'Support runbook update',
    status: 'In Progress',
    statusCategory: 'indeterminate',
    priority: 'Low',
    assignee: 'Alex Rivera',
    updatedAt: daysAgo(4),
    labels: [],
    blockedBy: [],
    dependsOn: [],
  },
];

test('scores the demo release deterministically with capped breakdown', () => {
  const result = assessRelease(sampleIssues, { now: NOW, staleDays: 5 });

  assert.equal(result.counts.total, 15);
  assert.equal(result.counts.done, 7);
  assert.equal(result.counts.open, 8);
  assert.equal(result.counts.blockedIssues, 3);
  assert.equal(result.breakdown.blockers.deduction, 30);
  assert.equal(result.breakdown.highPriorityOpen.deduction, 15);
  assert.equal(result.breakdown.unassigned.deduction, 9);
  assert.equal(result.breakdown.stale.deduction, 9);
  assert.equal(result.breakdown.openLinkedDependencies.deduction, 4);
  assert.equal(result.breakdown.incompleteWork.deduction, 5);
  assert.equal(result.score, 28);
  assert.equal(result.recommendation, 'NO-GO');
  assert.equal(result.risks[0].severity, 'critical');
});

test('all-done release scores 100 and recommends GO', () => {
  const result = assessRelease([done('REL-1'), done('REL-2')], { now: NOW });
  assert.equal(result.score, 100);
  assert.equal(result.recommendation, 'GO');
  assert.deepEqual(result.risks, []);
});

test('empty scope is explicit and does not fabricate risks', () => {
  const result = assessRelease([], { now: NOW });
  assert.equal(result.score, 100);
  assert.equal(result.counts.total, 0);
  assert.equal(result.completionPercent, 100);
});

test('builds escaped fix-version and sprint JQL', () => {
  assert.equal(
    buildReleaseJql({ projectKey: 'rel', fixVersion: '2.4 "beta"' }),
    'project = REL AND fixVersion = "2.4 \\"beta\\"" ORDER BY priority DESC, updated ASC',
  );
  assert.equal(
    buildReleaseJql({ projectKey: 'REL', sprintNameOrId: '42' }),
    'project = REL AND sprint = 42 ORDER BY priority DESC, updated ASC',
  );
  assert.throws(() => buildReleaseJql({ projectKey: 'REL' }), /Provide fixVersion/);
});

test('normalizes Jira blocker and dependency links', () => {
  const issue = normalizeJiraIssue({
    key: 'REL-104',
    fields: {
      summary: 'Payment retry',
      status: { name: 'In Progress', statusCategory: { key: 'indeterminate' } },
      priority: { name: 'Highest' },
      assignee: { displayName: 'Maya Chen', accountId: '123' },
      updated: daysAgo(1),
      labels: [],
      fixVersions: [{ name: '2.4.0' }],
      issuelinks: [
        {
          type: { name: 'Blocks', inward: 'is blocked by', outward: 'blocks' },
          inwardIssue: {
            key: 'REL-121',
            fields: { summary: 'Idempotency', status: { name: 'In Review', statusCategory: { key: 'indeterminate' } } },
          },
        },
        {
          type: { name: 'Depends', inward: 'is depended on by', outward: 'depends on' },
          outwardIssue: {
            key: 'REL-122',
            fields: { summary: 'Schema', status: { name: 'To Do', statusCategory: { key: 'new' } } },
          },
        },
      ],
    },
  }, 'https://example.atlassian.net');

  assert.equal(issue.blockedBy[0].key, 'REL-121');
  assert.equal(issue.dependsOn[0].key, 'REL-122');
  assert.equal(issue.url, 'https://example.atlassian.net/browse/REL-104');
});

test('composes brief and converts it to ADF and Confluence storage', () => {
  const analysis = {
    ...assessRelease(sampleIssues, { now: NOW, staleDays: 5 }),
    projectKey: 'REL',
    fixVersion: '2.4.0',
    sprintNameOrId: null,
    jql: 'project = REL AND fixVersion = "2.4.0"',
    truncated: false,
    omittedRiskCount: 0,
  };
  const markdown = composeGoNoGoBrief(analysis);
  assert.match(markdown, /Recommendation: NO-GO/);
  assert.match(markdown, /REL-104/);

  const adf = markdownToAdf(markdown);
  assert.equal(adf.type, 'doc');
  assert.equal(adf.content[0].type, 'heading');

  const storage = markdownToStorage(markdown);
  assert.match(storage, /<h1>/);
  assert.match(storage, /REL-104/);
});

test('builds bounded Confluence CQL from issue evidence', () => {
  const cql = buildRelatedPagesCql({
    issueKey: 'REL-104',
    summary: 'Payment retry double charge decision',
    spaceKey: 'ENG',
  });
  assert.match(cql, /type = page/);
  assert.match(cql, /text ~ "REL-104"/);
  assert.match(cql, /space = "ENG"/);
});

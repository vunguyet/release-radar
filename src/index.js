import ResolverModule from '@forge/resolver';

// @forge/resolver is CommonJS (exports.default). Under ESM + Forge's webpack
// bundling the default import can be the module namespace object rather than
// the Resolver class, which crashed every invocation with
// "out_namespaceObject is not a constructor". Normalize both shapes.
const Resolver = ResolverModule?.default ?? ResolverModule;
import { composeGoNoGoBrief } from './lib/brief.js';
import { assertIssueKey, assertProjectKey } from './lib/jira.js';
import {
  analyzeRelease,
  fetchIssue,
  fetchRecentComments,
  publishConfluenceDraft,
  publishJiraComment,
  searchRelatedConfluencePages,
  siteUrlFromContext,
} from './services/atlassian.js';

function releaseInput(payload = {}) {
  return {
    projectKey: assertProjectKey(payload.projectKey),
    fixVersion: payload.fixVersion ? String(payload.fixVersion).trim() : undefined,
    sprintNameOrId: payload.sprintNameOrId ? String(payload.sprintNameOrId).trim() : undefined,
    staleDays: payload.staleDays === undefined ? undefined : Number(payload.staleDays),
  };
}

export async function getReleaseRisks(payload, context) {
  return analyzeRelease(releaseInput(payload), payload, context);
}

export async function explainBlocker(payload, context) {
  const issueKey = assertIssueKey(payload?.issueKey);
  const siteUrl = siteUrlFromContext(payload, context);
  const issue = await fetchIssue(issueKey, siteUrl);
  const warnings = [];

  let recentComments = [];
  try {
    recentComments = await fetchRecentComments(issueKey, 5);
  } catch (error) {
    warnings.push(`Recent comments unavailable: ${error.message}`);
  }

  let relatedConfluencePages = [];
  let confluenceCql = null;
  try {
    const result = await searchRelatedConfluencePages({
      issue,
      spaceKey: payload?.confluenceSpaceKey ? String(payload.confluenceSpaceKey).trim() : undefined,
      siteUrl,
    });
    relatedConfluencePages = result.pages;
    confluenceCql = result.cql;
  } catch (error) {
    // Confluence is optional in the compatibility model. A Jira-only install
    // should still get a useful blocker explanation.
    warnings.push(`Related Confluence pages unavailable: ${error.message}`);
  }

  const openBlockers = issue.blockedBy.filter(
    (linked) => String(linked.statusCategory ?? '').toLowerCase() !== 'done',
  );
  const openDependencies = issue.dependsOn.filter(
    (linked) => String(linked.statusCategory ?? '').toLowerCase() !== 'done',
  );

  return {
    issue,
    isBlocked: openBlockers.length > 0 || issue.labels.some((label) => String(label).toLowerCase() === 'blocker'),
    openBlockers,
    openDependencies,
    recentComments,
    relatedConfluencePages,
    confluenceCql,
    warnings,
    evidenceSummary: [
      `${issue.key} is ${issue.status}`,
      issue.assignee ? `assigned to ${issue.assignee}` : 'unassigned',
      openBlockers.length
        ? `blocked by ${openBlockers.map((item) => item.key).join(', ')}`
        : 'no open blocking link found',
      recentComments.length
        ? `${recentComments.length} recent comment(s) available`
        : 'no recent comments returned',
      relatedConfluencePages.length
        ? `${relatedConfluencePages.length} related Confluence page(s) found`
        : 'no related Confluence page found',
    ].join('; '),
  };
}

export async function draftGoNoGo(payload, context) {
  const input = releaseInput(payload);
  const analysis = await analyzeRelease(input, payload, context);
  const title = payload?.title ? String(payload.title).trim() : undefined;
  const markdown = composeGoNoGoBrief(analysis, title);
  const publish = payload?.publish === true;
  const destinationType = payload?.destinationType
    ? String(payload.destinationType).trim()
    : 'none';

  let published = null;
  if (publish) {
    if (destinationType === 'jira-comment') {
      if (!payload?.targetIssueKey) {
        throw new Error('targetIssueKey is required when publishing to a Jira comment.');
      }
      published = await publishJiraComment(payload.targetIssueKey, markdown);
    } else if (destinationType === 'confluence-page') {
      published = await publishConfluenceDraft({
        spaceKey: payload?.confluenceSpaceKey
          ? String(payload.confluenceSpaceKey).trim()
          : undefined,
        title: title || `Release Radar go/no-go: ${input.projectKey} ${input.fixVersion ?? input.sprintNameOrId ?? ''}`.trim(),
        markdown,
        siteUrl: siteUrlFromContext(payload, context),
      });
    } else {
      throw new Error('destinationType must be jira-comment or confluence-page when publish is true.');
    }
  }

  return {
    recommendation: analysis.recommendation,
    score: analysis.score,
    markdown,
    published,
    analysis,
  };
}

const resolver = new Resolver();

resolver.define('getReleaseRisksUi', async ({ payload, context }) => (
  getReleaseRisks(payload, context)
));

resolver.define('draftGoNoGoUi', async ({ payload, context }) => (
  // The project page only previews drafts. Publishing stays an explicit
  // agent/user action so opening the page can never write to Jira/Confluence.
  draftGoNoGo({ ...payload, publish: false, destinationType: 'none' }, context)
));

export const handler = resolver.getDefinitions();

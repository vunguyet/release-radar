import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';

// Regression: @forge/api requestJira/requestConfluence throw at runtime
// ("You must create your route using the 'route' export from '@forge/api'")
// when passed a plain string path. explain-blocker failed live because
// fetchIssue/fetchRecentComments/searchRelatedConfluencePages used string
// paths while the search/publish paths used the route tag. Every call site
// must pass a route`...` template as its first argument.
test('every requestJira/requestConfluence call uses the route tag', () => {
  const source = readFileSync(new URL('../src/services/atlassian.js', import.meta.url), 'utf8');
  const calls = [...source.matchAll(/request(?:Jira|Confluence)\(\s*([^\s,)]+)/g)];
  assert.ok(calls.length >= 7, `expected at least 7 API call sites, found ${calls.length}`);
  for (const [, firstArg] of calls) {
    assert.ok(
      firstArg.startsWith('route`'),
      `requestJira/requestConfluence first argument must be a route template, got: ${firstArg}`,
    );
  }
});

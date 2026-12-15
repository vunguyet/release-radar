# Release Radar — Privacy Policy

**Effective date:** 15 December 2026
**Developer:** Nguyễn Hoàng (individual developer)
**Contact:** vieclammebimsua16@gmail.com

Release Radar is an Atlassian Forge app that assesses Jira release readiness
and drafts go/no-go briefs. This policy describes what data the app accesses
and how it is handled.

## Where the app runs

Release Radar runs entirely on Atlassian Forge (Runs on Atlassian). It has
no external servers, no third-party analytics, and no advertising. The app
does not send your data to the developer or to any third party.

## Data the app accesses

When you use Release Radar, it reads data from your Atlassian site **as you**
(using your own permissions), limited to the scopes declared in the app
manifest:

- **Jira** (`read:jira-work`, `write:jira-work`): issues in the fix version
  or sprint you analyze — summaries, statuses, priorities, assignees,
  labels, links, and recent comments on issues you ask it to explain. Write
  access is used only if you explicitly ask the app to publish a go/no-go
  brief as a Jira comment.
- **Confluence** (`search:confluence`, `read:confluence-content.all`,
  `read:confluence-space.summary`, `read:space:confluence`,
  `write:confluence-content`, `write:page:confluence`): search for and read
  decision or specification pages related to a blocked issue, and — only on
  your explicit request — create a draft go/no-go page in a space you name.

This data is used solely to compute the release-readiness score, explain
blockers, and draft the brief you requested.

## Data storage and retention

Release Radar does **not** store personal data. It keeps no database, uses no
Forge storage, and retains nothing between requests. Analysis results exist
only in the response shown to you (and in Atlassian's own platform logs,
which are governed by Atlassian's privacy policy). If you explicitly publish
a brief to a Jira comment or Confluence page, that content becomes part of
your Atlassian site under your control.

## Sharing and sale of data

We do not sell, rent, or share your data with anyone. Because the app runs
on Atlassian Forge and calls no external services, your Jira and Confluence
content never leaves Atlassian's infrastructure through this app.

## Your control

- The app can only see what the user invoking it can see.
- Draft briefs are preview-only by default; publishing requires an explicit
  request naming the destination.
- Uninstalling the app from your site immediately removes its access.

## Changes

If this policy changes, the updated version will be published in this
repository with a new effective date.

## Contact

Questions about this policy: vieclammebimsua16@gmail.com

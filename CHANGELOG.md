# Changelog

## 2.0.1 (2026-12-21)

- Every wait follows the webship-js steps standard (#3): no sleeps and no hand-made poll loops. A step that looks again
  (the filter, the error box, the deep link, the computed server address, the operations counted) uses webship-js's
  `eventually` for `worldParameters.timeouts.lookup`; Execute waits web-first for the answer or the page's refusal; the
  page opens through `gotoUrl`; clicks go through `clickLocator` and fields through `fillLocator`. `apiDocs.wait`
  still wins; unset, the wait is `waitBudget(world, 'page')` (30 s) instead of 20 s written in the code. Every step
  phrase is unchanged.

## 2.0.0 (2026-12-19)

- First release: 53 step definitions for the API docs page most OpenAPI services serve: the page and its APIs, servers
  and server variables, the tags, the filter and deep links, an operation, Authorize and Logout, Try it out, Execute
  and the shown response, and the schemas of OpenAPI 3.1 and 3.0 descriptions (#1).

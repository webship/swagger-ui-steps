<p align="center"><img src="https://raw.githubusercontent.com/webship/swagger-ui-steps/2.0.x/assets/logo.svg" alt="Swagger logo" width="96"></p>

# swagger-ui-steps

[![Test](https://github.com/webship/swagger-ui-steps/actions/workflows/test.yml/badge.svg)](https://github.com/webship/swagger-ui-steps/actions/workflows/test.yml)

<!-- links:start -->
**Links:** [npm](https://www.npmjs.com/package/@webship-js/swagger-ui-steps) · [GitHub](https://github.com/webship/swagger-ui-steps) · [Issues](https://github.com/webship/swagger-ui-steps/issues) · [Releases](https://github.com/webship/swagger-ui-steps/releases) · [Docs](https://webship.co/docs/webship-js/2.0.x/swagger-ui-step-definitions) · [Webship-js](https://webship.co/docs/webship-js/2.0.x)
<!-- links:end -->

Cucumber step definitions for the API docs page most OpenAPI services serve,
[Swagger UI](https://github.com/swagger-api/swagger-ui), with [webship-js](https://webship.co/docs/webship-js/2.0.x), a
BDD browser automation harness built on Playwright and Cucumber-js.

webship-js already sends requests to an API without a browser (`I send a GET request to "..."`, `the API response code
should be 200`). This pack adds the other side: the page a person reads and tries the API on.

- **the page and its APIs**: open it, its title, version and description format, the definition menu of the top bar,
  the address box ("Explore") and the error a bad address shows;
- **servers**: the server menu, the server variables and the computed address;
- **operations**: the tags (expand, collapse), the filter, an operation listed, expanded or collapsed, deprecated, its
  summary, the lock of an operation that needs authorization, the response codes it documents, deep links;
- **Authorize**: an API key, a bearer token or a username and password (typed, or taken from an account of the users
  registry), Logout, the lock of the Authorize button;
- **Try it out**: parameters (a text box, a menu, a list), the request content type, a raw request body, form fields and
  a file, Execute (it waits for the answer, or for the page's own refusal of a request that misses a value), Clear and
  Cancel;
- **the shown response**: its code, its body (words, or a JSON value by its path), its headers, the request URL and the
  curl command the page built;
- **schemas**: a schema listed, expanded, its properties and the required ones, on both drawings of the page (the JSON
  Schema of an OpenAPI 3.1 description, the model of an OpenAPI 3.0 or 2.0 one).

No step phrase names the page or its maker, and none is shared with webship-js or any other published pack. A scenario
reads `When I authorize "ApiKeyAuth" as "editor"`, `And I try out the operation "POST /books"`, `And I execute the
operation`, `Then the shown response code should be 201`.

CI proves the pack on two lanes, on every push and pull request: a DDEV project on the runner (Node.js 24), and the demo
on the runner with Node.js alone (Node.js 26). Each lane runs the whole suite twice, then the assertions that must fail.
The page is the pack's own API docs demo (`site/server.js`): the docs page of the `swagger-ui-dist` package for two small
APIs the demo answers itself, with made-up data that a request never changes. See [The test site](#the-test-site) and
[`.github/workflows/test.yml`](.github/workflows/test.yml).

## From nothing to a green run

What the machine needs: Docker, [DDEV](https://ddev.com), git, python3, and Node.js 24 or later with npm. The demo runs
in DDEV's web container.

**1. The site.** The pack's own build script (the one CI runs) makes the site in a generic DDEV project with no
database: the API docs demo, served by the web container, and the three accounts of [Accounts](#accounts). It takes
about a minute.

```bash
git clone https://github.com/webship/swagger-ui-steps.git
SITE_DIR="$PWD/swagger-ui-site" swagger-ui-steps/.github/scripts/build-ddev-site.sh
```

The demo answers at `https://swaggeruisteps.ddev.site`.

Without containers, `swagger-ui-steps/.github/scripts/start-standalone.sh` starts the demo with Node.js on
`http://127.0.0.1:18090` (`start-standalone.sh stop` stops it).

In the [Webship Workspace](https://github.com/webship/workspace) (container-based, DDEV by default), its API docs
plugin builds the same demo instead, in a sites folder of the workspace: `dev/` here, the one `--with-needs` adds to a
new workspace; `test/`, `sandboxes/` and `demos/` work the same.

```bash
bash core/scripts/plugins.sh --require swagger-ui --with-needs
bash core/scripts/plugins.sh --activate swagger-ui --with-needs
bash core/scripts/plugins.sh --install swagger-ui
bash dev/cmd-swagger-ui-project.sh swaggeruisite --install --add-users
```

That demo answers at `https://swaggeruisite.ddev.site`. Its accounts are the plugin's: the same three.

**2. A test project.**

```bash
mkdir api-docs-tests && cd api-docs-tests
npm init -y
npm install --save-dev webship-js @webship-js/swagger-ui-steps
npx init-webship-js
```

`npx init-webship-js` writes `cucumber.js`, `playwright.config.ts`, the `tests/` folders with a first feature and the
`npm test` scripts, and installs Chromium. npm may run it already when it installs webship-js; a second run changes
nothing.

**3. `cucumber.js`.** Replace the file with the wiring of the pack:

- the step files of webship-js and of the pack;
- the tags that keep the assertions that must fail out of a normal run;
- the address of the site and the path of its docs page;
- the accounts (`I authorize "<scheme>" as "<handle>"` types their credentials).

The first lines are the starter's own: a feature named on the command line runs alone.

```javascript
// A feature file or a scenario (file:line) named on the command line runs alone:
// cucumber-js 12 would add it to the paths below, so `paths` is left empty then.
const OPTIONS_WITH_A_VALUE = new Set([
  '-c', '--config', '-f', '--format', '--format-options', '--i18n-keywords',
  '-i', '--import', '-l', '--loader', '--language', '--name', '--order',
  '-p', '--profile', '--parallel', '--plugin', '--plugin-options',
  '-r', '--require', '--require-module', '--retry', '--retry-tag-filter',
  '--shard', '-t', '--tags', '--world-parameters',
]);

function commandLinePaths() {
  if (!/cucumber(-js|\.js)?$/.test(String(process.argv[1] || ''))) return [];
  const args = process.argv.slice(2);
  const paths = [];
  for (let i = 0; i < args.length; i += 1) {
    if (args[i].startsWith('-')) {
      if (OPTIONS_WITH_A_VALUE.has(args[i])) i += 1;
    } else {
      paths.push(args[i]);
    }
  }
  return paths;
}

const launchUrl = (process.env.LAUNCH_URL || 'https://swaggeruisteps.ddev.site').replace(/\/+$/, '');
const password = process.env.API_PASSWORD || 'dD.123123ddd';

module.exports = {
  default: {
    requireModule: ['tsx/cjs'],
    require: [
      'node_modules/webship-js/tests/step-definitions/**/*.js',
      'node_modules/@webship-js/swagger-ui-steps/tests/step-definitions/**/*.js',
      'tests/step-definitions/**/*.js',
    ],
    paths: commandLinePaths().length ? [] : ['tests/features/**/*.feature'],
    // Work in progress and the assertions that must fail stay out of a normal run.
    tags: process.env.CUCUMBER_TAGS || 'not @wip and not @must-fail',
    format: ['@cucumber/pretty-formatter', 'json:tests/reports/cucumber_report.json'],
    worldParameters: {
      launchUrl,
      // The API docs page: its path on the site ("/docs", "/swagger-ui/" on many services), and how long a step waits
      // for it (seconds).
      apiDocs: { path: process.env.API_DOCS_PATH || '/', wait: 20 },
      // The ceilings of webship-js's waitBudget (milliseconds): lookup for what follows at once, page when apiDocs.wait is unset.
      timeouts: { lookup: 5000, step: 10000, page: 30000 },
      // The waits webship-js adds around each page, scenario and step (milliseconds).
      minWaitTime: { page: 3000, before_scenario: 0, after_scenario: 0, before_step: 0, after_step: 0 },
      // The accounts of the API, by handle: the demo's keys and tokens are made up.
      users: {
        administrator: { username: 'administrator', password, apiKey: 'demo-key-administrator', token: 'demo-token-administrator' },
        editor: { username: 'editor', password, apiKey: 'demo-key-editor', token: 'demo-token-editor' },
        viewer: { username: 'viewer', password, apiKey: 'demo-key-viewer', token: 'demo-token-viewer' },
      },
    },
  },
};
```

On a service of your own, set `apiDocs.path` to where it serves its docs page, and give the accounts the credentials of
its test accounts (from the environment, never written in the file).

**4. A first feature**, `tests/features/first-run.feature`:

```gherkin
Feature: First run
  Scenario: An API key signs in, and Try it out adds a book
    Given I am on the API docs
    When I authorize "ApiKeyAuth" as "editor"
    And I try out the operation "POST /books"
    And I execute the operation
    Then the shown response code should be 201
    And the shown response value "createdBy" should be "editor"

  Scenario: A query parameter narrows the list
    Given I am on the API docs
    When I try out the operation "GET /books"
    And I set the parameter "genre" to "history"
    And I execute the operation
    Then the shown response code should be 200
    And the shown request URL should contain "genre=history"
    And the shown response body should contain "Salt and Copper Roads"
```

**5. Run it.** Set `LAUNCH_URL` to the address of the site: `https://swaggeruisteps.ddev.site` for the build script's
site, `https://swaggeruisite.ddev.site` for the Workspace's, `http://127.0.0.1:18090` for the standalone demo.

```bash
LAUNCH_URL=https://swaggeruisteps.ddev.site npm test
```

A green first run prints every step, then the summary (the starter feature of `npx init-webship-js` and the two
scenarios above, passed) and the HTML report it wrote:

```
3 scenarios (3 passed)
15 steps (15 passed)
```

From there, copy the features of [`tests/features/`](tests/features/). They also ship in the package, under
`node_modules/@webship-js/swagger-ui-steps/tests/features/`, with the file they upload (`tests/fixtures/notes.txt`,
found there when the project has none of its own), and together they use every step of the pack. They run on the build
script's site, the standalone demo and the Workspace's as they are.

### What the suite tests

The features of this repository run every step of the pack against the demo, twice in a row in CI on every change, then
the assertions that must fail:

- **`authorize.feature`**: the schemes the dialog offers and the locks; an API key closes the locks and is sent with Try
  it out (its header in the curl command); Logout removes it; a bearer token and basic auth sign in as their account;
  the API answers by the role (403 for an editor's delete, 204 for an administrator's); a wrong key is refused.
- **`docs-page.feature`**: the first API of the definition menu (title, version, format, server); switching to the
  other API, and a link that opens it; loading a description by its address, and the error of a bad address; the chosen
  server is the one Try it out calls; a server variable changes the computed address and the request.
- **`operations.feature`**: the tags, the count, a summary, a deprecated operation; a tag collapsed and expanded; the
  filter; an operation expanded and collapsed with its deep link, its required parameter and documented codes; a deep
  link that opens its operation; an operation named by its deep link.
- **`try-it-out.feature`**: query parameters in the request URL and the response headers; a path parameter and a 404;
  the page's own refusals (a required value missing, a number out of range); a JSON body; a form body and the API's 422;
  a list parameter, Clear and Cancel; a file in a multipart body.
- **`schemas.feature`**: a JSON Schema of an OpenAPI 3.1 description and a model of an OpenAPI 3.0 one, their
  properties and the required ones.

The suite never creates or deletes an account, and the demo keeps nothing: an added book or a removed one is only an
answer. A scenario that asks the API for a 4xx answer carries `@js-off`: the browser logs it as "Failed to load
resource", which is not the page's fault.

Not tested:

- OAuth2 and OpenID Connect sign-in (they sign in on the provider's own page) and mutual TLS;
- callbacks, webhooks, links, XML bodies, the response media type menu and multiple examples;
- the page's settings that change its look (`docExpansion`, `defaultModelsExpandDepth`, the syntax highlighting theme)
  beyond what the demo sets, the dark mode switch and the copy buttons;
- the other look of the schemas (the unified JSON Schema view), and Swagger 2.0 descriptions (the steps read their
  models the same way as OpenAPI 3.0's, not proven in CI).

## Requirements

- Node.js 24 or later
- A webship-js 2.0 test project (webship-js 2.0.21 or later)
- A site that serves the API docs page (swagger-ui 5, proven on 5.36.0), and the browser able to reach the page and the
  API it calls

## Install

```bash
npm install --save-dev webship-js @webship-js/swagger-ui-steps
```

Then add its steps to `cucumber.js`, after those of webship-js, and the `apiDocs` setting, as in
[From nothing to a green run](#from-nothing-to-a-green-run).

In the [Webship Workspace](https://webship.co/docs/webship-workspace/1.0.x) (container-based, DDEV by default), the
[`@webship.co/workspace-swagger-ui`](https://webship.co/docs/webship-workspace/1.0.x/plugins/swagger-ui) plugin builds
the demo and wires this pack into its tests: see [its Install section](https://github.com/webship/workspace-swagger-ui#install).

## What is included

| File | Covers |
| --- | --- |
| `swagger-ui-docs.steps.js` | The page: opened (at an address too), loaded, its title, version and format, the definition menu, the address box and its error, servers and server variables, the filter and the count, tags, deep links. |
| `swagger-ui-auth.steps.js` | Authorize: the dialog opened and closed, the schemes it offers, an API key or a token, a username and password, an account of the users registry, Logout, a scheme authorized, the lock of the Authorize button. |
| `swagger-ui-operation.steps.js` | An operation: listed, expanded, collapsed, its summary, deprecated, its lock, its documented codes; Try it out, parameters and their marks, the request content type, a raw body, form fields, a file, Execute, the page's refusal, Clear and Cancel. |
| `swagger-ui-response.steps.js` | The shown response: its code, body, a JSON value, headers, the request URL, the curl command. |
| `swagger-ui-schema.steps.js` | Schemas: listed, expanded and collapsed, their properties and the required ones. |
| `swagger-ui-defaults.js` | Clears "the operation" of a scenario before it starts. It registers no step. |
| `swagger-ui-helpers.js` | Shared plumbing: the page's loading signal, finding an operation (scrolling a long description), the shown response. It registers no step. |

Requests to an API without a browser are webship-js's own steps (`I send a GET request to "..."`, `the API response
code should be 200`); text on the page and its address too (`I should see "..."`).

## How the steps find things and wait

- **The page's own signals.** A step waits until the page has drawn its description (the title, or the error box) and
  its spinner is gone; after Execute, until the shown response is there and the spinner gone, or until the page refused
  the request. No fixed sleeps.
- **Operations the way a person reads them.** `"GET /books"` (the method and the path of the summary line), its summary
  (`"List the books"`) or its deep link (`"books/listBooks"`). "The operation" of a scenario is the last one a step
  expanded or tried out; the steps of Try it out and of the shown response work on it.
- **Long descriptions.** The page draws a long description a window at a time: a step looks for an operation not drawn
  yet by scrolling the page, as a person does.
- **Deep links.** The page reads a deep link when it loads; opening the page at a link that differs only after "#" loads
  it again, as a link opened from elsewhere does.
- **Schemes by their names.** Authorize names a scheme as its dialog does (the name of the security scheme in the
  description). The steps fill API keys, bearer tokens and basic auth.
- **Failures say what was found.** `The API docs show no operation "PUT /books". Hint: … The page shows "GET /books",
  "POST /books", …`; `The shown response code is 401, not 201. Hint: The page says "Error: Unauthorized". The body: …`.

## Settings

`worldParameters.apiDocs` in `cucumber.js`:

| Key | Default | What it does |
| --- | --- | --- |
| `path` | `API_DOCS_PATH`, else `/` | Where the site serves its docs page (`/docs`, `/swagger-ui/index.html`, …). |
| `wait` | `timeouts.page` (30 s) | How long a step waits for the page, a response or a dialog (seconds). This repository's `cucumber.js` sets 20 (`API_DOCS_WAIT`). |

`worldParameters.timeouts` (webship-js's `waitBudget`, milliseconds; `WEBSHIP_WAIT_LOOKUP`, `_STEP` and `_PAGE` win):
`lookup` (5 s) is how long a step looks again for what follows at once (the filter narrowing the list, the error box,
the deep link) and how long a click or a field is looked for; `page` (30 s) is the wait when `apiDocs.wait` is unset.
No step sleeps or waits on a time written in its code.

## Accounts

`I authorize "<scheme>" as "<handle>"` takes the credentials of an account of `worldParameters.users` (by handle or
username): its `apiKey` for an API key scheme, its `token` for a bearer scheme, its `username` and `password` for basic
auth. A suite never creates or deletes an account. The demo's accounts:

| Handle | Role | What the API lets it do |
| --- | --- | --- |
| `administrator` | administrator | read, add and remove books |
| `editor` | editor | read and add books |
| `viewer` | viewer | read |

Their API keys are `demo-key-<handle>` and their tokens `demo-token-<handle>`, made up; their password is the
Workspace's shared one (`API_PASSWORD` changes it). The build script writes them to the demo's accounts file
(`site/accounts.json`); the Workspace plugin's builder does the same with `--add-users`.

## The test site

`site/server.js` is the pack's own API docs demo, a small Node.js web app whose only dependency is the docs page
(`swagger-ui-dist`, from npm, installed by `site/package.json` with its install-time analytics off:
`SCARF_ANALYTICS=false`). Its data is made up and fixed: a request never changes it.

| Address | What it is |
| --- | --- |
| `/` | The docs page with both APIs in the definition menu, deep links, the filter and the request duration on |
| `/explore` | The docs page with the address box of the top bar |
| `/openapi/library.json` | The Library API (OpenAPI 3.1): books and authors, two servers (`/api/v1`, `/api/v2`), an API key, a bearer token and basic auth, a deprecated operation |
| `/openapi/notes.json` | The Notes API (OpenAPI 3.0): notes, a server variable (`/notes-api/{version}`), a list parameter, a form body, a file upload |
| `/health` | `ok swagger-ui-dist <release>` |

The settings are environment variables: `PORT`, `HOST`, `ACCOUNTS_FILE`, `SWAGGER_UI_DIST` (a folder of the docs page
of another release).

The build script (`.github/scripts/build-ddev-site.sh`) makes a generic DDEV project with no database
(`swaggeruisteps`, in `SITE_DIR`), runs the demo as a daemon of the web container (`.ddev/config.swagger-ui.yaml`;
the first start installs the docs page), caps the web container at 512 MB (`MEMORY_LIMIT`), and writes the accounts.
`COUNTS_ONLY=1` prints the accounts and the size of the data (CI compares them before and after the runs) and
`ACCOUNTS_ONLY=1` writes the accounts again. `start-standalone.sh` takes `DIST_VERSION=<release>` to serve another
release of the docs page.

## Steps

### `swagger-ui-docs.steps.js` (19)

- `I am on the API docs`, `I go to the API docs`: opens the API docs page of the site (worldParameters.apiDocs.path on the launch URL, "/" by default) and waits until it has drawn its API description.  
- `I go to the API docs at "/explore"`, `I go to the API docs at "/#/books/getBook"`: opens the API docs page at an address of the site (a path, a query or a deep link, or a full address) and waits until it has drawn its API description.  
- `the API docs should be loaded`, `the API docs have loaded`: waits until the docs page has drawn its API description (after a step that loads another one).  
- `the API title should be "Library API"`, `the API title should be "Notes API"`: checks the title of the API the page shows (its version marks aside).  
- `the API version should be "1.4.0"`, `the API description format should be "OAS 3.1"`: checks a mark beside the API title: its version ("1.4.0") or the format of its description ("OAS 3.1", "OAS 3.0", "OAS 2.0").  
- `I choose the API definition "Notes API"`, `I choose the API definition "Library API"`: chooses an API in the definition menu of the top bar ("Select a definition"), by its name, and waits until the page shows it.  
- `the API definition "Notes API" should be chosen`, `the API definition "Library API" should be chosen`: checks the API the definition menu of the top bar shows as chosen.  
- `I load the API description from "/openapi/notes.json"`, `I explore the API description at "/openapi/library.json"`: loads an API description by its address, as a person types it in the address box of the top bar and presses "Explore", and waits until the page has drawn it (or its error).  
- `the API docs should show the error "/openapi/missing.json"`, `the API docs should show the error "Failed to load API definition"`: checks the error box the page shows when an API description could not be loaded or read.  
- `I choose the server "/api/v2"`, `I choose the server "Version 1"`: chooses a server in the server menu ("Servers"), by its address or its description, as the menu shows them.  
- `the chosen server should be "/api/v2"`, `the chosen server should be "Version 1"`: checks the server the server menu shows as chosen, by its address or its description.  
- `I set the server variable "version" to "v2"`, `I set the server variable "region" to "eu"`: sets a variable of the chosen server (the "Server variables" table under the server menu).  
- `the computed server address should be "/notes-api/v2"`, `the computed server address should be "/notes-api/v1"`: checks the address the page computes from the chosen server and its variables ("Computed URL"), or the chosen server's address when it has no variables.  
- `I filter the operations by "authors"`, `I filter the operations by "/books/{bookId}"`: types words in the operations filter ("Filter by tag or path"), as a person narrows the list; an empty text clears it. The page must be set up with the filter on.  
- `the API docs should list 2 operations`, `the API docs should list 9 operations`: checks how many operations the page lists now (all tags expanded, after the filter).  
- `the tag "books" should be listed`, `the tag "authors" should not be listed`: checks that the page shows a tag (a group of operations), or that it does not (after the filter, for example).  
- `I collapse the tag "books"`, `I expand the tag "books"`: expands or collapses a tag (its heading), as a person opens or closes a group of operations.  
- `the tag "books" should be collapsed`, `the tag "books" should be expanded`: checks whether a tag is expanded (its operations shown) or collapsed.  
- `the deep link should be "#/books/getBook"`, `the deep link should be "#/authors/listAuthors"`: checks the deep link the address bar shows: the part after "#" ("#/books/getBook" for an expanded operation, "#/books" for a tag). The page must have deep links on.  

### `swagger-ui-auth.steps.js` (8)

- `I open the authorization dialog`, `I close the authorization dialog`: opens or closes the authorization dialog (the "Authorize" button with the lock; its close button).  
- `the authorization dialog should offer "ApiKeyAuth"`, `the authorization dialog should offer "BearerAuth"`: checks that the authorization dialog offers a security scheme (the dialog is opened for the check when closed).  
- `I authorize "ApiKeyAuth" with the value "demo-key-editor"`, `I authorize "BearerAuth" with the value "demo-token-administrator"`: authorizes a scheme that takes one value: an API key, or a bearer token.  
- `I authorize "BasicAuth" with the username "editor" and the password "a-made-up-password"`, `I authorize "BasicAuth" with the username "viewer" and the password "wrong"`: authorizes a basic auth scheme with a username and a password.  
- `I authorize "ApiKeyAuth" as "editor"`, `I authorize "BearerAuth" as "administrator"`: authorizes a scheme with the credentials of an account of the site (worldParameters.users, by handle or username): its API key, its token, or its username and password, whichever the scheme takes.  
- `I log out of "ApiKeyAuth"`, `I log out of "BearerAuth"`: removes the credentials of a scheme ("Logout" in the authorization dialog).  
- `the scheme "ApiKeyAuth" should be authorized`, `the scheme "BearerAuth" should not be authorized`: checks whether a scheme is authorized (the dialog says "Authorized" and offers "Logout").  
- `the Authorize button should show a closed lock`, `the Authorize button should show an open lock`: checks the lock of the "Authorize" button: closed once any scheme is authorized, open when none is.  

### `swagger-ui-operation.steps.js` (17)

- `the operation "GET /books" should be listed`, `the operation "DELETE /books/{bookId}" should be listed`: checks that the page lists an operation, or that it does not (after the filter, or on another API definition).  
- `I expand the operation "GET /books"`, `I collapse the operation "GET /books"`: expands or collapses an operation (its summary line), as a person opens it to read it. An expanded operation becomes "the operation" of the scenario.  
- `the operation "GET /books/{bookId}" should be expanded`, `the operation "GET /books" should be collapsed`: checks whether an operation is expanded or collapsed (a deep link opens the operation it names).  
- `the operation "GET /books" should have the summary "List the books"`, `the operation "POST /books" should have the summary "Add a book"`: checks the summary line of an operation (the words beside its path).  
- `the operation "GET /books-by-year" should be deprecated`, `the operation "GET /books" should not be deprecated`: checks that an operation is marked deprecated (struck through), or that it is not.  
- `the operation "POST /books" should show a closed lock`, `the operation "DELETE /books/{bookId}" should show an open lock`: checks the lock an operation shows when it needs authorization: closed once the scenario has authorized a scheme it accepts, open before. An operation that needs none shows no lock.  
- `the operation "POST /books" should document the response code 201`, `the operation "POST /books" should document the response code 422`: checks that an expanded operation documents a response code (the "Responses" table of the description).  
- `I try out the operation "GET /books"`, `I try out the operation "POST /books"`: expands an operation and presses its "Try it out", so its parameters and request body can be edited and sent. It becomes "the operation" of the scenario.  
- `I set the parameter "limit" to "3"`, `I set the parameter "genre" to "science"`: sets a parameter of the operation of the scenario (path, query, header or cookie) in Try it out: types in its box, or chooses in its menu; a list parameter takes its values separated by commas.  
- `the parameter "bookId" should be marked as required`, `the parameter "bookId" should be marked as invalid`: checks the mark the page puts on a parameter: required (the star), or invalid (after Execute with a value it refuses or none).  
- `I choose the request content type "application/x-www-form-urlencoded"`, `I choose the request content type "application/json"`: chooses the content type of the request body of the operation of the scenario (the menu beside "Request body").  
- `I set the request body to:`, `we set the request body to:`: replaces the raw request body of the operation of the scenario (the text box of a JSON, XML or text body) with the text that follows.  
- `I set the request body field "title" to "Order new shelves"`, `I set the request body field "tags" to "shelves,planning"`: sets a field of a form request body (form-urlencoded or multipart) of the operation of the scenario.  
- `I attach the file "notes.txt" to the request body field "file"`, `I attach the file "tests/fixtures/notes.txt" to the request body field "file"`: chooses a file for a file field of a multipart request body of the operation of the scenario. A relative path is read from the project (then from this pack's tests/fixtures).  
- `I execute the operation`, `I execute the operation "GET /books"`: presses "Execute" on the operation of the scenario (or the one named), and waits until the page shows the server's answer, or refuses to send the request (a required value missing). A response shown before is cleared first, so the steps after read the new one.  
- `the request should be refused with "For 'bookId': Required field is not provided."`, `the request should be refused with "Required field is not provided"`: checks that the page refused to send the request of the operation of the scenario, with its message ("Please correct the following validation errors").  
- `I clear the response`, `I cancel trying out the operation`: clears the response the operation of the scenario shows (its "Clear" button), or turns Try it out off ("Cancel").  

### `swagger-ui-response.steps.js` (6)

- `the shown response code should be 200`, `the shown response code should be 201`: checks the code of the response the operation of the scenario shows.  
- `the shown response body should contain "The Quiet Harbour"`, `the shown response body should not contain "Glass Orchard"`: checks the words of the response body the operation of the scenario shows, or that it does not hold them.  
- `the shown response value "0.title" should be "The Quiet Harbour"`, `the shown response value "username" should be "editor"`: checks a value of the JSON response body the operation of the scenario shows, by its dotted path ("0.title", "username"); a number, true, false or null is compared as such, anything else as text.  
- `the shown response header "content-type" should contain "application/json"`, `the shown response header "X-Total-Count" should contain "8"`: checks a response header the operation of the scenario shows ("Response headers"), by its name (any letter case): that it holds some words, or that it is there at all.  
- `the shown request URL should contain "/api/v2/books"`, `the shown request URL should end with "/books?limit=3&genre=science"`: checks the request URL the page built and sent for the operation of the scenario ("Request URL"): that it holds some words (the chosen server, a parameter), or that it ends with them.  
- `the shown curl command should contain "X-API-Key: demo-key-editor"`, `the shown curl command should contain "Authorization: Bearer"`: checks the curl command the page shows for the request of the operation of the scenario: a header, the body, the address.  

### `swagger-ui-schema.steps.js` (3)

- `the schema "Book" should be listed`, `the schema "Note" should be listed`: checks that the Schemas section lists a schema by its name, or that it does not.  
- `I expand the schema "Book"`, `I collapse the schema "Book"`: expands or collapses a schema of the Schemas section, as a person opens it to read its properties.  
- `the schema "Book" should have the property "title"`, `the schema "Book" should have the required property "authorId"`: checks a property of a schema (the schema is expanded for the check): that it is there, that it is required (the star or the required mark), or that it is not there.  

## Phrases shared with other packs

None. Every example and feature step of this pack was checked against the step definitions of webship-js 2.0.21 and of
the 108 other step packs on npm (December 2026), both ways: no phrase of one matches a definition of the other. The
response steps say "the shown response" so they never meet webship-js's API steps (`the API response code should be
…`, `the response header "…" should contain "…"`).

The FastAPI pack (`@webship-js/fastapi-steps`) drives the same page on a FastAPI app with a few phrases of its own
(`I open the API docs`, `I try out "GET /…" in the API docs`); they do not overlap with this pack's, and both load in
one profile.

## The page's own tests and this pack

The page tests itself with Playwright (`test/e2e-playwright`, Apache-2.0, read at its commit of 2026-12-17, nothing
copied). Its flows and marks are the ones the steps rely on:

| The page's own tests | In this pack |
| --- | --- |
| `.try-out__btn`, `.execute`, `.responses-wrapper .request-url`, `.curl` | Try it out, Execute, the shown request URL and curl command |
| `button.authorize`, `.auth-btn-wrapper > .authorize`, `button.close-modal` (auth-bearer-flow) | Authorize, the dialog |
| `.scheme-container .schemes .servers label > select` (oas3-multiple-servers), `[data-variable]` (urls) | the server menu and its variables |
| `#operations-<tag>-<operationId>`, `.opblock-tag[data-tag][data-is-open]`, `#/<tag>/<operationId>` (deep-linking) | operations, tags, deep links |
| `.operation-filter-input` (filter-path-search), the windowed drawing (operations-virtualization) | the filter; scrolling for an operation not drawn yet |
| `.parameters[data-property-name]` (try-it-out-reset) | form body fields |
| `select > option` of the top bar (urls) | the definition menu |

## Testing this package

```bash
npm ci
npm run test:examples    # every step's JSDoc examples match it and nothing else; every feature step resolves; no platform name
npm run test:paths       # a feature named on the command line runs alone
npx cucumber-js --dry-run
SITE_DIR="$PWD/../swagger-ui-site" .github/scripts/build-ddev-site.sh
npx cucumber-js          # the whole suite
npm run test:must-fail   # the assertions that must fail, each with its message and a hint
.github/scripts/start-standalone.sh
LAUNCH_URL=http://127.0.0.1:18090 npx cucumber-js
.github/scripts/start-standalone.sh stop
```

## How the steps were written

Every step was written from a round of manual testing in the browser first: the page loaded, both APIs, the address
box and a bad address, the servers and the variable, the tags and the filter, each kind of operation expanded and tried
out, the dialog with each scheme, Logout, the schemas of both drawings. That round found what the steps must know:

- the page checks a value against the description before it sends a request (a missing required value, a number out
  of range) and shows "Please correct the following validation errors" instead;
- a deep link is read only when the page loads;
- a failed load wraps its error box in the loading container, so "loading" is the spinner itself, not its container;
- over HTTP/2 a load error says "response status is 404", over HTTP/1.1 "Not Found";
- the response body sits beside a Download button whose word is not part of it;
- an OpenAPI 3.1 description draws its schemas as JSON Schema blocks, a 3.0 one as model boxes that fill a moment after
  they open;
- a long description is drawn a window at a time.

## Sponsor

Webship-js, its step packs, Webship Workspace and its plugins are free and open source. If they help your team, please [sponsor Webship](https://webship.co/sponsor). Sponsorship keeps them working with every new release of the platforms they test.

## License

MIT, see [LICENSE](LICENSE).

## Logo

The logo in this README is the Swagger mark from [Simple Icons](https://simpleicons.org) 16.37.0 (CC0-1.0), filled with
the brand colour the set lists (`#85EA2D`). It is not part of the npm package. The Swagger name and logo belong to their
owner; this pack is not affiliated with or endorsed by them.

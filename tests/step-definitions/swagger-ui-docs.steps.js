'use strict';

// The docs page as a whole: opening it, the API it shows (title, version, description format), the definition menu
// and the address box of the top bar, the server menu and its variables, the operations filter, the tags and the
// deep links. Each step waits for the page's own marks (the title drawn, the spinner gone), never for a fixed time.

const { When, Then } = require('@cucumber/cucumber');
const {
  friendly, gotoUrl, clickLocator, fillLocator,
} = require('webship-js/tests/step-definitions/webship');
const h = require('./swagger-ui-helpers');

async function goTo(world, url) {
  const now = world.page.url();
  const strip = (u) => String(u).split('#')[0];
  // webship-js's gotoUrl: friendly errors for a site that is down or a host that is unknown.
  await gotoUrl(world.page, url);
  try {
    // A link that differs only after "#" does not load the page again in the browser; the page reads a deep link when
    // it loads, as it does when a person opens a shared link. So load it again.
    if (/^https?:/i.test(now) && strip(now) === strip(world.page.url())) await world.page.reload({ waitUntil: 'load', timeout: h.waitFor(world) });
  } catch (err) {
    throw friendly({ message: `The API docs page did not open at ${url}.`, cause: err, hint: 'Is the site up? Set LAUNCH_URL (and worldParameters.apiDocs.path when the docs are not at "/").' });
  }
  await h.ready(world);
}

/**
 * Opens the API docs page of the site (worldParameters.apiDocs.path on the launch URL, "/" by default) and waits until
 * it has drawn its API description.
 *
 * Example #1: Given I am on the API docs
 * Example #2: When I go to the API docs
 * Example #3: Given we are on the API docs
 * Example #4: When we go to the API docs
 * Example #5: And I go to the API docs
 */
When(/^(?:(?:I am|we are) on|(?:I|we) go to) the API docs$/, async function () {
  await goTo(this, h.docsUrl(this));
});

/**
 * Opens the API docs page at an address of the site (a path, a query or a deep link, or a full address) and waits
 * until it has drawn its API description.
 *
 * Example #1: When I go to the API docs at "/explore"
 * Example #2: When I go to the API docs at "/#/books/getBook"
 * Example #3: Given I am on the API docs at "/?urls.primaryName=Notes%20API"
 * Example #4: When we go to the API docs at "/docs/"
 * Example #5: Given we are on the API docs at "/#/authors"
 */
When(/^(?:(?:I am|we are) on|(?:I|we) go to) the API docs at "([^"]*)"$/, async function (where) {
  await goTo(this, h.docsUrl(this, where));
});

/**
 * Waits until the docs page has drawn its API description (after a step that loads another one).
 *
 * Example #1: Then the API docs should be loaded
 * Example #2: And the API docs should be loaded
 * Example #3: When the API docs have loaded
 * Example #4: Then the API docs have loaded
 * Example #5: Given the API docs should be loaded
 */
Then(/^the API docs (?:should be loaded|have loaded)$/, async function () {
  await h.ready(this);
  const error = (await this.page.locator('.swagger-ui .errors-wrapper').allInnerTexts())[0] || '';
  if (error && !(await this.page.locator('.swagger-ui .info .title').count())) {
    throw friendly({ message: 'The API docs page could not load its API description.', hint: `It shows: ${h.excerpt(error)}` });
  }
});

/**
 * Checks the title of the API the page shows (its version marks aside).
 *
 * Example #1: Then the API title should be "Library API"
 * Example #2: And the API title should be "Notes API"
 * Example #3: Then the API title should be "Pet Store"
 * Example #4: But the API title should be "Library API"
 * Example #5: Then the API title should be "Orders"
 */
Then(/^the API title should be "([^"]*)"$/, async function (want) {
  await h.ready(this);
  try {
    await this.page.waitForFunction((w) => {
      const t = document.querySelector('.swagger-ui .info .title');
      if (!t) return false;
      const c = t.cloneNode(true);
      c.querySelectorAll('span, small').forEach((s) => s.remove());
      return c.textContent.replace(/\s+/g, ' ').trim().toLowerCase() === w.replace(/\s+/g, ' ').trim().toLowerCase();
    }, want, { timeout: h.waitFor(this) });
  } catch (err) {
    throw friendly({ message: `The API title is "${await h.title(this)}", not "${want}".`, hint: 'Is the right API definition chosen in the top bar?' });
  }
});

/**
 * Checks a mark beside the API title: its version ("1.4.0") or the format of its description ("OAS 3.1",
 * "OAS 3.0", "OAS 2.0").
 *
 * Example #1: Then the API version should be "1.4.0"
 * Example #2: And the API description format should be "OAS 3.1"
 * Example #3: Then the API version should be "0.9.2"
 * Example #4: And the API description format should be "OAS 3.0"
 * Example #5: Then the API version should be "2.0.0"
 */
Then(/^the API (version|description format) should be "([^"]*)"$/, async function (which, want) {
  await h.ready(this);
  const marks = await this.page.locator('.swagger-ui .info .title pre.version').allTextContents().then((l) => l.map(h.clean));
  const version = marks.find((m) => !/^OAS\b/i.test(m)) || '';
  const format = marks.find((m) => /^OAS\b/i.test(m)) || '';
  const got = which === 'version' ? version : format;
  if (!h.same(got, want)) {
    throw friendly({ message: `The API ${which} is "${got}", not "${want}".`, hint: `The marks beside the title: ${h.listed(marks)}.` });
  }
});

/**
 * Chooses an API in the definition menu of the top bar ("Select a definition"), by its name, and waits until the page
 * shows it.
 *
 * Example #1: When I choose the API definition "Notes API"
 * Example #2: And I choose the API definition "Library API"
 * Example #3: When we choose the API definition "Notes API"
 * Example #4: When I switch to the API definition "Library API"
 * Example #5: And we switch to the API definition "Notes API"
 */
When(/^(?:I|we) (?:choose|switch to) the API definition "([^"]*)"$/, async function (name) {
  await h.ready(this);
  const select = this.page.locator('.swagger-ui .topbar select').first();
  if (!(await select.count())) {
    throw friendly({ message: 'The docs page has no definition menu in its top bar.', hint: 'The page shows one API only (it is set up with `url`, not `urls`).' });
  }
  const options = await select.locator('option').allTextContents().then((l) => l.map(h.clean));
  const option = options.find((o) => h.same(o, name));
  if (!option) throw friendly({ message: `The definition menu has no API "${name}".`, hint: `It offers ${h.listed(options)}.` });
  const before = (await this.page.locator('.swagger-ui .info .title').allTextContents())[0] || '';
  await select.selectOption({ label: option });
  // The page draws the other API: a new title once its spinner is gone (the same API keeps its title; h.ready follows).
  await this.page.waitForFunction((b) => {
    const t = document.querySelector('.swagger-ui .info .title');
    return !document.querySelector('.swagger-ui .loading-container > .loading') && t && t.textContent !== b;
  }, before, { timeout: h.waitFor(this) }).catch(h.timeoutIsFine);
  await h.ready(this);
  this.apiDocsOperation = null;
});

/**
 * Checks the API the definition menu of the top bar shows as chosen.
 *
 * Example #1: Then the API definition "Notes API" should be chosen
 * Example #2: And the API definition "Library API" should be chosen
 * Example #3: Then the API definition "Library API" should be chosen
 * Example #4: But the API definition "Notes API" should be chosen
 * Example #5: Then the API definition "Orders API" should be chosen
 */
Then(/^the API definition "([^"]*)" should be chosen$/, async function (name) {
  await h.ready(this);
  const chosen = (await this.page.locator('.swagger-ui .topbar select')
    .evaluateAll((els) => els.map((s) => (s.selectedOptions[0] ? s.selectedOptions[0].textContent : ''))))[0];
  if (chosen === undefined) throw friendly({ message: 'The docs page has no definition menu in its top bar.', hint: 'The page shows one API only.' });
  if (!h.same(chosen, name)) throw friendly({ message: `The definition menu shows "${h.clean(chosen)}", not "${name}".`, hint: 'Choose it: `When I choose the API definition "..."`.' });
});

/**
 * Loads an API description by its address, as a person types it in the address box of the top bar and presses
 * "Explore", and waits until the page has drawn it (or its error).
 *
 * Example #1: When I load the API description from "/openapi/notes.json"
 * Example #2: When I explore the API description at "/openapi/library.json"
 * Example #3: And we load the API description from "https://example.com/openapi.json"
 * Example #4: When we explore the API description at "/openapi/missing.json"
 * Example #5: When I load the API description from "/v3/api-docs"
 */
When(/^(?:I|we) (?:load the API description from|explore the API description at) "([^"]*)"$/, async function (address) {
  await h.ready(this);
  const input = this.page.locator('.swagger-ui .topbar .download-url-input').first();
  if (!(await input.count())) {
    throw friendly({ message: 'The docs page has no address box in its top bar.', hint: 'A page set up with a definition menu (`urls`) shows the menu instead; use `When I choose the API definition "..."`.' });
  }
  await fillLocator(this.page, input, address, 'the address box of the top bar');
  const before = (await this.page.locator('.swagger-ui .info .title').allTextContents())[0] || '';
  await clickLocator(this.page, this.page.locator('.swagger-ui .topbar .download-url-button').first(), 'Explore', { world: this });
  // The page draws the description (a new title) or its error box (the same address keeps its title; h.ready follows).
  await this.page.waitForFunction((b) => {
    if (document.querySelector('.swagger-ui .loading-container > .loading')) return false;
    const t = document.querySelector('.swagger-ui .info .title');
    return Boolean(document.querySelector('.swagger-ui .errors-wrapper')) || (t && t.textContent !== b);
  }, before, { timeout: h.waitFor(this) }).catch(h.timeoutIsFine);
  await h.ready(this);
  this.apiDocsOperation = null;
});

/**
 * Checks the error box the page shows when an API description could not be loaded or read.
 *
 * Example #1: Then the API docs should show the error "/openapi/missing.json"
 * Example #2: And the API docs should show the error "Failed to load API definition"
 * Example #3: Then the API docs should show the error "Fetch error"
 * Example #4: Then the API docs should show the error "Unable to render this definition"
 * Example #5: And the API docs should show the error "Parser error"
 */
Then(/^the API docs should show the error "([^"]*)"$/, async function (want) {
  await h.ready(this);
  const errorText = () => this.page.evaluate(() => [...document.querySelectorAll('.swagger-ui .loading-container .title, .swagger-ui .errors-wrapper, .swagger-ui .version-pragma')]
    .map((b) => b.textContent).join(' ').replace(/\s+/g, ' ').trim());
  // The error box comes with the end of loading: look again for the lookup length, not the whole wait.
  const { ok, value: text } = await h.lookAgain(this, errorText, (t) => h.holds(t, want));
  if (ok) return;
  throw friendly({ message: `The API docs show no error "${want}".`, hint: text ? `The error box says: ${h.excerpt(text)}` : 'The page shows no error box: the description loaded.' });
});

/**
 * Chooses a server in the server menu ("Servers"), by its address or its description, as the menu shows them.
 *
 * Example #1: When I choose the server "/api/v2"
 * Example #2: And I choose the server "Version 1"
 * Example #3: When we choose the server "https://staging.example.com"
 * Example #4: When I choose the server "/api/v1 - Version 1"
 * Example #5: And we choose the server "Version 2 (adds the X-Api-Version header)"
 */
When(/^(?:I|we) choose the server "([^"]*)"$/, async function (name) {
  await h.ready(this);
  const select = this.page.locator('.swagger-ui .servers select').first();
  if (!(await select.count())) throw friendly({ message: 'The docs page shows no server menu.', hint: 'The API description lists no servers (OpenAPI 3: `servers`).' });
  const options = await select.locator('option').evaluateAll((os) => os.map((o) => ({ value: o.value, text: o.textContent })));
  const pick = options.find((o) => h.same(o.value, name) || h.same(o.text, name) || h.same(o.text.replace(/^.*? - /, ''), name));
  if (!pick) throw friendly({ message: `The server menu has no server "${name}".`, hint: `It offers ${h.listed(options.map((o) => o.text))}.` });
  await select.selectOption(pick.value);
});

/**
 * Checks the server the server menu shows as chosen, by its address or its description.
 *
 * Example #1: Then the chosen server should be "/api/v2"
 * Example #2: And the chosen server should be "Version 1"
 * Example #3: Then the chosen server should be "/notes-api/{version}"
 * Example #4: Then the chosen server should be "https://api.example.com"
 * Example #5: But the chosen server should be "/api/v1"
 */
Then(/^the chosen server should be "([^"]*)"$/, async function (want) {
  await h.ready(this);
  const chosen = (await this.page.locator('.swagger-ui .servers select')
    .evaluateAll((els) => els.map((s) => ({ value: s.value, text: s.selectedOptions[0] ? s.selectedOptions[0].textContent : '' }))))[0];
  if (!chosen) throw friendly({ message: 'The docs page shows no server menu.', hint: 'The API description lists no servers.' });
  if (!(h.same(chosen.value, want) || h.same(chosen.text, want) || h.same(chosen.text.replace(/^.*? - /, ''), want))) {
    throw friendly({ message: `The chosen server is "${h.clean(chosen.text)}", not "${want}".`, hint: 'Choose it: `When I choose the server "..."`.' });
  }
});

/**
 * Sets a variable of the chosen server (the "Server variables" table under the server menu).
 *
 * Example #1: When I set the server variable "version" to "v2"
 * Example #2: And I set the server variable "region" to "eu"
 * Example #3: When we set the server variable "version" to "v1"
 * Example #4: When I set the server variable "port" to "8443"
 * Example #5: And we set the server variable "basePath" to "/v2"
 */
When(/^(?:I|we) set the server variable "([^"]*)" to "([^"]*)"$/, async function (name, value) {
  await h.ready(this);
  const field = this.page.locator(`.swagger-ui .servers [data-variable=${h.quoted(name)}]`).first();
  if (!(await field.count())) {
    const names = await this.page.locator('.swagger-ui .servers [data-variable]').evaluateAll((els) => els.map((e) => e.getAttribute('data-variable')));
    throw friendly({ message: `The chosen server has no variable "${name}".`, hint: `Its variables: ${h.listed(names)}.` });
  }
  if (await field.evaluate((e) => e.tagName === 'SELECT')) {
    const values = await field.locator('option').evaluateAll((os) => os.map((o) => o.value));
    if (!values.includes(value)) throw friendly({ message: `The server variable "${name}" cannot be "${value}".`, hint: `It offers ${h.listed(values)}.` });
    await field.selectOption(value);
  } else {
    await fillLocator(this.page, field, value, `the server variable "${name}"`);
  }
});

/**
 * Checks the address the page computes from the chosen server and its variables ("Computed URL"), or the chosen
 * server's address when it has no variables.
 *
 * Example #1: Then the computed server address should be "/notes-api/v2"
 * Example #2: And the computed server address should be "/notes-api/v1"
 * Example #3: Then the computed server address should be "https://eu.example.com:8443/v2"
 * Example #4: Then the computed server address should be "/api/v1"
 * Example #5: But the computed server address should be "/notes-api/v1"
 */
Then(/^the computed server address should be "([^"]*)"$/, async function (want) {
  await h.ready(this);
  const got = async () => {
    const computed = await this.page.locator('.swagger-ui .servers .computed-url code').allTextContents();
    if (computed.length) return h.clean(computed[0]);
    return h.clean((await this.page.locator('.swagger-ui .servers select').evaluateAll((els) => els.map((e) => e.value)))[0]);
  };
  const { ok, value: now } = await h.lookAgain(this, got, (v) => v === want);
  if (!ok) throw friendly({ message: `The computed server address is "${now}", not "${want}".`, hint: 'Choose the server and set its variables first.' });
});

/**
 * Types words in the operations filter ("Filter by tag or path"), as a person narrows the list; an empty text clears
 * it. The page must be set up with the filter on.
 *
 * Example #1: When I filter the operations by "authors"
 * Example #2: And I filter the operations by "/books/{bookId}"
 * Example #3: When we filter the operations by "account"
 * Example #4: When I filter the operations by ""
 * Example #5: And we filter the operations by "BOOKS"
 */
When(/^(?:I|we) filter the operations by "([^"]*)"$/, async function (words) {
  await h.ready(this);
  const input = this.page.locator('.swagger-ui .operation-filter-input').first();
  if (!(await input.count())) throw friendly({ message: 'The docs page has no operations filter.', hint: 'The page is set up without it (`filter: true` turns it on, or `?filter=` in the address when the page reads its settings from there).' });
  await fillLocator(this.page, input, words, 'Filter by tag or path');
  // The list narrows as the page takes the words: let it settle (webship-js's smart wait), then check it is drawn.
  await this.smartSettle();
  await h.ready(this);
});

/**
 * Checks how many operations the page lists now (all tags expanded, after the filter).
 *
 * Example #1: Then the API docs should list 2 operations
 * Example #2: And the API docs should list 9 operations
 * Example #3: Then the API docs should list 1 operation
 * Example #4: Then the API docs should list 0 operations
 * Example #5: But the API docs should list 4 operations
 */
Then(/^the API docs should list (\d+) operations?$/, async function (want) {
  await h.ready(this);
  const n = Number(want);
  const { ok, value: got } = await h.lookAgain(this, () => this.page.locator('.swagger-ui .opblock').count(), (c) => c === n);
  if (ok) return;
  const ops = (await h.drawnOperations(this)).map(h.label);
  throw friendly({ message: `The API docs list ${got} operation(s), not ${n}.`, hint: `They list ${h.listed(ops)}${await h.filterNote(this)}. A long description is drawn a window at a time: count on a short one.` });
});

/** The heading of a tag (`.opblock-tag[data-tag]`); fails with the tags the page shows. */
async function tag(world, name) {
  await h.ready(world);
  const all = await world.page.locator('.swagger-ui .opblock-tag').evaluateAll((els) => els.map((e) => e.getAttribute('data-tag') || ''));
  const found = all.find((t) => h.same(t, name));
  if (found === undefined) throw friendly({ message: `The API docs show no tag "${name}".`, hint: `They show ${h.listed(all)}${await h.filterNote(world)}.` });
  return world.page.locator(`.swagger-ui .opblock-tag[data-tag=${h.quoted(found)}]`).first();
}

/**
 * Checks that the page shows a tag (a group of operations), or that it does not (after the filter, for example).
 *
 * Example #1: Then the tag "books" should be listed
 * Example #2: And the tag "authors" should not be listed
 * Example #3: Then the tag "account" should be listed
 * Example #4: But the tag "notes" should not be listed
 * Example #5: Then the tag "attachments" should be listed
 */
Then(/^the tag "([^"]*)" should (not )?be listed$/, async function (name, not) {
  await h.ready(this);
  // The filter narrows the list a moment after typing: look again for the lookup length.
  const read = () => this.page.locator('.swagger-ui .opblock-tag').evaluateAll((els) => els.map((e) => e.getAttribute('data-tag') || ''));
  const { ok, value } = await h.lookAgain(this, read, (tags) => tags.some((t) => h.same(t, name)) !== Boolean(not));
  if (ok) return;
  const all = value || [];
  const there = all.some((t) => h.same(t, name));
  if (!not && !there) throw friendly({ message: `The API docs show no tag "${name}".`, hint: `They show ${h.listed(all)}${await h.filterNote(this)}.` });
  if (not && there) throw friendly({ message: `The API docs show the tag "${name}".`, hint: `They show ${h.listed(all)}${await h.filterNote(this)}.` });
});

/**
 * Expands or collapses a tag (its heading), as a person opens or closes a group of operations.
 *
 * Example #1: When I collapse the tag "books"
 * Example #2: And I expand the tag "books"
 * Example #3: When we collapse the tag "authors"
 * Example #4: When we expand the tag "account"
 * Example #5: And I collapse the tag "notes"
 */
When(/^(?:I|we) (expand|collapse) the tag "([^"]*)"$/, async function (how, name) {
  const heading = await tag(this, name);
  const open = (await heading.getAttribute('data-is-open')) === 'true';
  if (open !== (how === 'expand')) await clickLocator(this.page, heading, `the tag "${name}"`, { world: this });
  try {
    await this.page.locator(`.swagger-ui .opblock-tag[data-tag=${h.quoted(await heading.getAttribute('data-tag'))}][data-is-open="${how === 'expand'}"]`).first()
      .waitFor({ state: 'attached', timeout: h.waitFor(this) });
  } catch (err) {
    throw friendly({ message: `The tag "${name}" did not ${how}.`, cause: err, hint: 'Is its heading covered by another element?' });
  }
});

/**
 * Checks whether a tag is expanded (its operations shown) or collapsed.
 *
 * Example #1: Then the tag "books" should be collapsed
 * Example #2: And the tag "books" should be expanded
 * Example #3: Then the tag "authors" should be expanded
 * Example #4: But the tag "account" should be collapsed
 * Example #5: Then the tag "notes" should be expanded
 */
Then(/^the tag "([^"]*)" should be (expanded|collapsed)$/, async function (name, state) {
  const heading = await tag(this, name);
  const open = (await heading.getAttribute('data-is-open')) === 'true';
  if (open !== (state === 'expanded')) {
    throw friendly({ message: `The tag "${name}" is ${open ? 'expanded' : 'collapsed'}, not ${state}.`, hint: `\`When I ${state === 'expanded' ? 'expand' : 'collapse'} the tag "${name}"\`; the page's docExpansion setting decides how tags start.` });
  }
});

/**
 * Checks the deep link the address bar shows: the part after "#" ("#/books/getBook" for an expanded operation, "#/books"
 * for a tag). The page must have deep links on.
 *
 * Example #1: Then the deep link should be "#/books/getBook"
 * Example #2: And the deep link should be "#/authors/listAuthors"
 * Example #3: Then the deep link should be "#/books"
 * Example #4: Then the deep link should be "#/"
 * Example #5: But the deep link should be "#/notes/listNotes"
 */
Then(/^the deep link should be "([^"]*)"$/, async function (want) {
  await h.ready(this);
  const norm = (x) => decodeURIComponent(String(x || '').replace(/^#?/, '#'));
  const { ok, value: got } = await h.lookAgain(this, () => this.page.evaluate(() => window.location.hash), (hash) => norm(hash) === norm(want));
  if (ok) return;
  throw friendly({ message: `The deep link is "${norm(got) || '(none)'}", not "${norm(want)}".`, hint: 'Expanding an operation or a tag sets it only on a page with deep links on (`deepLinking: true`).' });
});

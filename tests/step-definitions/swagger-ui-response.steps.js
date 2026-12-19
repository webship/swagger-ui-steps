'use strict';

// The answer the docs page shows after Execute, read where a person reads it under "Server response": the code, the
// response body, the response headers, and above them the request URL and the curl command the page built. These are
// the page's side of a call; webship-js's own API steps send requests without a browser.

const { Then } = require('@cucumber/cucumber');
const { friendly } = require('webship-js/tests/step-definitions/webship');
const h = require('./swagger-ui-helpers');

/**
 * Checks the code of the response the operation of the scenario shows.
 *
 * Example #1: Then the shown response code should be 200
 * Example #2: And the shown response code should be 201
 * Example #3: Then the shown response code should be 401
 * Example #4: Then the shown response code should be 404
 * Example #5: But the shown response code should be 403
 */
Then(/^the shown response code should be (\d{3})$/, async function (want) {
  const r = await h.response(this);
  if (r.code !== want) {
    throw friendly({ message: `The shown response code is ${r.code || '(none)'}, not ${want}.`, hint: `${r.description ? `The page says "${r.description}". ` : ''}The body: ${h.excerpt(r.body) || '(empty)'}` });
  }
});

/**
 * Checks the words of the response body the operation of the scenario shows, or that it does not hold them.
 *
 * Example #1: Then the shown response body should contain "The Quiet Harbour"
 * Example #2: And the shown response body should not contain "Glass Orchard"
 * Example #3: Then the shown response body should contain "\"role\": \"editor\""
 * Example #4: Then the shown response body should contain "Sign in first"
 * Example #5: But the shown response body should not contain "Unauthorized"
 */
Then(/^the shown response body should (not )?contain "((?:[^"\\]|\\.)*)"$/, async function (not, raw) {
  const want = raw.replace(/\\"/g, '"');
  const r = await h.response(this);
  const there = h.holds(r.body, want);
  if (!not && !there) throw friendly({ message: `The shown response body does not contain "${want}".`, hint: `It is: ${h.excerpt(r.body, 500) || '(empty)'}` });
  if (not && there) throw friendly({ message: `The shown response body contains "${want}".`, hint: `It is: ${h.excerpt(r.body, 500)}` });
});

/**
 * Checks a value of the JSON response body the operation of the scenario shows, by its dotted path ("0.title",
 * "username"); a number, true, false or null is compared as such, anything else as text.
 *
 * Example #1: Then the shown response value "0.title" should be "The Quiet Harbour"
 * Example #2: And the shown response value "username" should be "editor"
 * Example #3: Then the shown response value "length" should be "3"
 * Example #4: Then the shown response value "available" should be "true"
 * Example #5: But the shown response value "detail" should be "No book with the id 99."
 */
Then(/^the shown response value "([^"]*)" should be "([^"]*)"$/, async function (dotted, want) {
  const r = await h.response(this);
  let doc;
  try {
    doc = JSON.parse(r.body);
  } catch (err) {
    throw friendly({ message: 'The shown response body is not JSON.', hint: `It is: ${h.excerpt(r.body) || '(empty)'}` });
  }
  const got = h.at(doc, dotted);
  if (got === undefined) throw friendly({ message: `The shown response has no value "${dotted}".`, hint: `It is: ${h.excerpt(r.body, 500)}` });
  const text = typeof got === 'object' && got !== null ? JSON.stringify(got) : String(got);
  if (text !== want) throw friendly({ message: `The shown response value "${dotted}" is "${text}", not "${want}".`, hint: `The body: ${h.excerpt(r.body, 500)}` });
});

/**
 * Checks a response header the operation of the scenario shows ("Response headers"), by its name (any letter case):
 * that it holds some words, or that it is there at all.
 *
 * Example #1: Then the shown response header "content-type" should contain "application/json"
 * Example #2: And the shown response header "X-Total-Count" should contain "8"
 * Example #3: Then the shown response header "x-api-version" should contain "2"
 * Example #4: Then the shown response header "www-authenticate" should be present
 * Example #5: But the shown response header "x-api-version" should not be present
 */
Then(/^the shown response header "([^"]*)" should (?:contain "([^"]*)"|(not )?be present)$/, async function (name, want, not) {
  const r = await h.response(this);
  const lines = r.headers.map((l) => {
    const i = l.indexOf(':');
    return { name: l.slice(0, i).trim().toLowerCase(), value: l.slice(i + 1).trim() };
  });
  const hit = lines.find((l) => l.name === name.toLowerCase());
  const names = lines.map((l) => l.name);
  if (want !== undefined) {
    if (!hit) throw friendly({ message: `The shown response has no header "${name}".`, hint: `Its headers: ${h.listed(names)}. A cross-origin server shows only the headers it exposes (Access-Control-Expose-Headers).` });
    if (!h.holds(hit.value, want)) throw friendly({ message: `The shown response header "${name}" is "${hit.value}"; it does not contain "${want}".`, hint: 'Check the chosen server and the request.' });
    return;
  }
  if (!not && !hit) throw friendly({ message: `The shown response has no header "${name}".`, hint: `Its headers: ${h.listed(names)}.` });
  if (not && hit) throw friendly({ message: `The shown response has the header "${name}" ("${hit.value}").`, hint: 'Check the chosen server.' });
});

/**
 * Checks the request URL the page built and sent for the operation of the scenario ("Request URL"): that it holds
 * some words (the chosen server, a parameter), or that it ends with them.
 *
 * Example #1: Then the shown request URL should contain "/api/v2/books"
 * Example #2: And the shown request URL should end with "/books?limit=3&genre=science"
 * Example #3: Then the shown request URL should contain "genre=science"
 * Example #4: Then the shown request URL should end with "/notes-api/v2/notes"
 * Example #5: But the shown request URL should contain "tag=club&tag=shelves"
 */
Then(/^the shown request URL should (contain|end with) "([^"]*)"$/, async function (how, want) {
  const r = await h.response(this);
  const ok = how === 'contain' ? r.url.includes(want) : r.url.endsWith(want);
  if (!ok) throw friendly({ message: `The shown request URL "${r.url}" does not ${how} "${want}".`, hint: 'The page builds it from the chosen server, the path and the parameters.' });
});

/**
 * Checks the curl command the page shows for the request of the operation of the scenario: a header, the body, the
 * address.
 *
 * Example #1: Then the shown curl command should contain "X-API-Key: demo-key-editor"
 * Example #2: And the shown curl command should contain "Authorization: Bearer"
 * Example #3: Then the shown curl command should contain "Content-Type: application/json"
 * Example #4: Then the shown curl command should contain "-X 'DELETE'"
 * Example #5: But the shown curl command should not contain "Authorization"
 */
Then(/^the shown curl command should (not )?contain "([^"]*)"$/, async function (not, want) {
  const r = await h.response(this);
  const there = h.holds(r.curl, want);
  if (!not && !there) throw friendly({ message: `The shown curl command does not contain "${want}".`, hint: `It is: ${h.excerpt(r.curl, 500) || '(none)'}` });
  if (not && there) throw friendly({ message: `The shown curl command contains "${want}".`, hint: `It is: ${h.excerpt(r.curl, 500)}` });
});

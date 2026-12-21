'use strict';

// One operation of the docs page: listed or not, expanded or collapsed, deprecated, locked (it needs authorization)
// or open, and "Try it out": its parameters, its request body (raw, form fields, a file), the content type, then
// Execute, which waits until the page shows the server's answer (or its own refusal of the request), never for a fixed
// time. An operation is named as a person reads it: "GET /books", its summary, or its deep link "books/listBooks".

const path = require('path');
const fs = require('fs');
const { When, Then } = require('@cucumber/cucumber');
const {
  friendly, isTimeout, clickLocator, fillLocator, ifShown,
} = require('webship-js/tests/step-definitions/webship');
const h = require('./swagger-ui-helpers');

/**
 * Checks that the page lists an operation, or that it does not (after the filter, or on another API definition).
 *
 * Example #1: Then the operation "GET /books" should be listed
 * Example #2: And the operation "DELETE /books/{bookId}" should be listed
 * Example #3: Then the operation "List the authors" should be listed
 * Example #4: But the operation "GET /me" should not be listed
 * Example #5: Then the operation "books/getBook" should be listed
 */
Then(/^the operation "([^"]*)" should (not )?be listed$/, async function (name, not) {
  if (!not) {
    await h.operation(this, name);
    return;
  }
  await h.ready(this);
  const { ok, value } = await h.lookAgain(this, () => h.drawnOperations(this), (all) => !all.some((op) => h.matches(op, name)));
  if (ok) return;
  const ops = value || [];
  const hit = ops.find((op) => h.matches(op, name));
  if (hit) throw friendly({ message: `The API docs list the operation "${h.label(hit)}".`, hint: `They list ${h.listed(ops.map(h.label))}${await h.filterNote(this)}.` });
});

/**
 * Expands or collapses an operation (its summary line), as a person opens it to read it. An expanded operation becomes
 * "the operation" of the scenario.
 *
 * Example #1: When I expand the operation "GET /books"
 * Example #2: And I collapse the operation "GET /books"
 * Example #3: When we expand the operation "Find a book by its id"
 * Example #4: When I expand the operation "books/addBook"
 * Example #5: And we collapse the operation "POST /books"
 */
When(/^(?:I|we) (expand|collapse) the operation "([^"]*)"$/, async function (how, name) {
  if (how === 'expand') {
    await h.expand(this, name);
    return;
  }
  const { op, info } = await h.operation(this, name);
  if (info.open) await clickLocator(this.page, op.locator('.opblock-summary-control, .opblock-summary').first(), `the summary line of ${h.label(info)}`, { world: this });
  try {
    await op.locator('.opblock-body').first().waitFor({ state: 'detached', timeout: h.waitFor(this) });
  } catch (err) {
    throw friendly({ message: `The operation "${h.label(info)}" did not collapse.`, cause: err, hint: 'Is its summary line covered by another element?' });
  }
});

/**
 * Checks whether an operation is expanded or collapsed (a deep link opens the operation it names).
 *
 * Example #1: Then the operation "GET /books/{bookId}" should be expanded
 * Example #2: And the operation "GET /books" should be collapsed
 * Example #3: Then the operation "List the authors" should be expanded
 * Example #4: But the operation "POST /books" should be collapsed
 * Example #5: Then the operation "books/getBook" should be expanded
 */
Then(/^the operation "([^"]*)" should be (expanded|collapsed)$/, async function (name, state) {
  let { info } = await h.operation(this, name);
  if (info.open !== (state === 'expanded')) {
    const { value } = await h.lookAgain(this, async () => (await h.operation(this, name)).info, (i) => i.open === (state === 'expanded'));
    if (value) info = value;
  }
  if (info.open !== (state === 'expanded')) {
    throw friendly({ message: `The operation "${h.label(info)}" is ${info.open ? 'expanded' : 'collapsed'}, not ${state}.`, hint: `\`When I ${state === 'expanded' ? 'expand' : 'collapse'} the operation "${h.label(info)}"\`.` });
  }
  if (state === 'expanded') this.apiDocsOperation = h.label(info);
});

/**
 * Checks the summary line of an operation (the words beside its path).
 *
 * Example #1: Then the operation "GET /books" should have the summary "List the books"
 * Example #2: And the operation "POST /books" should have the summary "Add a book"
 * Example #3: Then the operation "GET /me" should have the summary "Show who you are signed in as"
 * Example #4: Then the operation "DELETE /books/{bookId}" should have the summary "Remove a book"
 * Example #5: But the operation "GET /authors" should have the summary "List the authors"
 */
Then(/^the operation "([^"]*)" should have the summary "([^"]*)"$/, async function (name, want) {
  const { info } = await h.operation(this, name);
  if (!h.same(info.summary, want)) throw friendly({ message: `The summary of "${h.label(info)}" is "${info.summary}", not "${want}".`, hint: 'The summary is the `summary` of the operation in the API description.' });
});

/**
 * Checks that an operation is marked deprecated (struck through), or that it is not.
 *
 * Example #1: Then the operation "GET /books-by-year" should be deprecated
 * Example #2: And the operation "GET /books" should not be deprecated
 * Example #3: Then the operation "List the books of a year" should be deprecated
 * Example #4: But the operation "POST /books" should not be deprecated
 * Example #5: Then the operation "books/booksByYear" should be deprecated
 */
Then(/^the operation "([^"]*)" should (not )?be deprecated$/, async function (name, not) {
  const { info } = await h.operation(this, name);
  if (info.deprecated === Boolean(not)) {
    throw friendly({ message: `The operation "${h.label(info)}" is ${info.deprecated ? '' : 'not '}marked deprecated.`, hint: 'The mark comes from `deprecated: true` on the operation in the API description.' });
  }
});

/**
 * Checks the lock an operation shows when it needs authorization: closed once the scenario has authorized a scheme it
 * accepts, open before. An operation that needs none shows no lock.
 *
 * Example #1: Then the operation "POST /books" should show a closed lock
 * Example #2: And the operation "DELETE /books/{bookId}" should show an open lock
 * Example #3: Then the operation "GET /books" should show no lock
 * Example #4: Then the operation "GET /me" should show an open lock
 * Example #5: But the operation "Add a book" should show a closed lock
 */
Then(/^the operation "([^"]*)" should show (a closed|an open|no) lock$/, async function (name, want) {
  const { info } = await h.operation(this, name);
  const got = info.locked === null ? 'no' : info.locked ? 'a closed' : 'an open';
  if (got !== want) {
    throw friendly({ message: `The operation "${h.label(info)}" shows ${got} lock, not ${want} lock.`, hint: 'A closed lock means a scheme it accepts is authorized: `When I authorize "..." as "..."`; no lock means it needs no authorization (no `security`).' });
  }
});

/**
 * Checks that an expanded operation documents a response code (the "Responses" table of the description).
 *
 * Example #1: Then the operation "POST /books" should document the response code 201
 * Example #2: And the operation "POST /books" should document the response code 422
 * Example #3: Then the operation "GET /books/{bookId}" should document the response code 404
 * Example #4: Then the operation "GET /me" should document the response code 401
 * Example #5: But the operation "DELETE /books/{bookId}" should document the response code 403
 */
Then(/^the operation "([^"]*)" should document the response code (\d{3})$/, async function (name, code) {
  const { op, info } = await h.expand(this, name);
  const codes = await op.locator('.responses-table:not(.live-responses-table) tr.response[data-code]').evaluateAll((rows) => rows.map((r) => r.getAttribute('data-code')));
  if (!codes.includes(code)) throw friendly({ message: `The operation "${h.label(info)}" documents no response ${code}.`, hint: `It documents ${h.listed(codes)}.` });
});

/**
 * Expands an operation and presses its "Try it out", so its parameters and request body can be edited and sent. It
 * becomes "the operation" of the scenario.
 *
 * Example #1: When I try out the operation "GET /books"
 * Example #2: And I try out the operation "POST /books"
 * Example #3: When we try out the operation "Find a book by its id"
 * Example #4: When I try out the operation "books/deleteBook"
 * Example #5: And we try out the operation "GET /me"
 */
When(/^(?:I|we) try out the operation "([^"]*)"$/, async function (name) {
  const { op } = await h.expand(this, name);
  await h.tryOut(this, op);
});

/** The field of a parameter of the operation of the scenario, in Try it out. */
async function parameterRow(world, name) {
  const { op } = await h.current(world);
  await h.tryOut(world, op);
  const row = op.locator(`.parameters-container tr[data-param-name=${h.quoted(name)}]`).first();
  if (!(await row.count())) {
    const names = await op.locator('.parameters-container tr[data-param-name]').evaluateAll((rs) => rs.map((r) => `${r.getAttribute('data-param-name')} (${r.getAttribute('data-param-in')})`));
    throw friendly({ message: `The operation "${world.apiDocsOperation}" has no parameter "${name}".`, hint: `Its parameters: ${h.listed(names)}. A request body field is set with \`When I set the request body field "..." to "..."\`.` });
  }
  return { op, row };
}

/** Fills a field of Try it out: a text box, a menu (one value, or several separated by commas for a list), a check box. */
async function fill(world, row, value, what) {
  const field = row.locator('input:not([type=checkbox]):not([type=file]), select, textarea').first();
  if (!(await field.count())) throw friendly({ message: `The ${what} has no field to type in.`, hint: 'Is Try it out on?' });
  const kind = await field.evaluate((e) => (e.tagName === 'SELECT' ? (e.multiple ? 'multi' : 'select') : 'text'));
  if (kind === 'text') {
    await fillLocator(world.page, field, value, what);
    return;
  }
  const options = await field.locator('option').evaluateAll((os) => os.map((o) => ({ value: o.value, text: o.textContent.trim() })));
  const wanted = kind === 'multi' ? value.split(',').map((v) => v.trim()).filter(Boolean) : [value];
  const values = wanted.map((w) => {
    const o = options.find((x) => x.value === w || h.same(x.text, w) || (w === '' && x.value === ''));
    if (!o) throw friendly({ message: `The ${what} cannot be "${w}".`, hint: `It offers ${h.listed(options.map((x) => x.text))}.` });
    return o.value;
  });
  await field.selectOption(kind === 'multi' ? values : values[0]);
}

/**
 * Sets a parameter of the operation of the scenario (path, query, header or cookie) in Try it out: types in its box, or
 * chooses in its menu; a list parameter takes its values separated by commas.
 *
 * Example #1: When I set the parameter "limit" to "3"
 * Example #2: And I set the parameter "genre" to "science"
 * Example #3: When I set the parameter "bookId" to "2"
 * Example #4: And we set the parameter "tag" to "club, shelves"
 * Example #5: When we set the parameter "q" to "river"
 */
When(/^(?:I|we) set the parameter "([^"]*)" to "([^"]*)"$/, async function (name, value) {
  const { row } = await parameterRow(this, name);
  await fill(this, row, value, `parameter "${name}"`);
});

/**
 * Checks the mark the page puts on a parameter: required (the star), or invalid (after Execute with a value it refuses
 * or none).
 *
 * Example #1: Then the parameter "bookId" should be marked as required
 * Example #2: And the parameter "bookId" should be marked as invalid
 * Example #3: Then the parameter "limit" should not be marked as required
 * Example #4: But the parameter "limit" should not be marked as invalid
 * Example #5: Then the parameter "year" should be marked as required
 */
Then(/^the parameter "([^"]*)" should (not )?be marked as (required|invalid)$/, async function (name, not, mark) {
  const { row } = await parameterRow(this, name);
  const got = mark === 'required'
    ? await row.locator('.parameter__name.required').count() > 0
    : await row.locator('.invalid').count() > 0;
  if (got === Boolean(not)) {
    const title = (await row.locator('.invalid').evaluateAll((els) => els.map((e) => e.getAttribute('title') || '')))[0] || '';
    throw friendly({ message: `The parameter "${name}" is ${got ? '' : 'not '}marked as ${mark}.`, hint: mark === 'invalid' ? `The page marks a parameter invalid after Execute${title ? `; it says "${title}"` : ''}.` : 'The star comes from `required: true` on the parameter.' });
  }
});

/** The request body section of the operation of the scenario, in Try it out. */
async function bodySection(world) {
  const { op } = await h.current(world);
  await h.tryOut(world, op);
  const section = op.locator('.opblock-section-request-body').first();
  if (!(await section.count())) throw friendly({ message: `The operation "${world.apiDocsOperation}" takes no request body.`, hint: 'Its parameters are set with `When I set the parameter "..." to "..."`.' });
  return { op, section };
}

/**
 * Chooses the content type of the request body of the operation of the scenario (the menu beside "Request body").
 *
 * Example #1: When I choose the request content type "application/x-www-form-urlencoded"
 * Example #2: And I choose the request content type "application/json"
 * Example #3: When we choose the request content type "multipart/form-data"
 * Example #4: When I choose the request content type "application/xml"
 * Example #5: And we choose the request content type "text/plain"
 */
When(/^(?:I|we) choose the request content type "([^"]*)"$/, async function (type) {
  const { section } = await bodySection(this);
  const select = section.locator('select.content-type').first();
  const options = await select.locator('option').allTextContents();
  if (!options.map(h.clean).includes(type)) throw friendly({ message: `The request body cannot be sent as "${type}".`, hint: `It offers ${h.listed(options)}.` });
  await select.selectOption(type);
});

/**
 * Replaces the raw request body of the operation of the scenario (the text box of a JSON, XML or text body) with the
 * text that follows.
 *
 * Example #1: When I set the request body to:
 * Example #2: And I set the request body to:
 * Example #3: When we set the request body to:
 * Example #4: And we set the request body to:
 * Example #5: Given I set the request body to:
 */
When(/^(?:I|we) set the request body to:$/, async function (text) {
  const { section } = await bodySection(this);
  const box = section.locator('textarea.body-param__text').first();
  if (!(await box.count())) throw friendly({ message: 'The request body has no text box.', hint: 'A form body has a field each: `When I set the request body field "..." to "..."`; or choose a raw content type first.' });
  await fillLocator(this.page, box, text, 'the request body');
});

/**
 * Sets a field of a form request body (form-urlencoded or multipart) of the operation of the scenario.
 *
 * Example #1: When I set the request body field "title" to "Order new shelves"
 * Example #2: And I set the request body field "tags" to "shelves,planning"
 * Example #3: When we set the request body field "caption" to "The floor plan"
 * Example #4: And I set the request body field "body" to ""
 * Example #5: When we set the request body field "title" to "Club dates"
 */
When(/^(?:I|we) set the request body field "([^"]*)" to "([^"]*)"$/, async function (name, value) {
  const { section } = await bodySection(this);
  const row = section.locator(`tr[data-property-name=${h.quoted(name)}]`).first();
  if (!(await row.count())) {
    const names = await section.locator('tr[data-property-name]').evaluateAll((rs) => rs.map((r) => r.getAttribute('data-property-name')));
    throw friendly({ message: `The request body has no field "${name}".`, hint: names.length ? `Its fields: ${h.listed(names)}.` : 'It is a raw body: `When I set the request body to:`.' });
  }
  await fill(this, row, value, `request body field "${name}"`);
});

/**
 * Chooses a file for a file field of a multipart request body of the operation of the scenario. A relative path is
 * read from the project (then from this pack's tests/fixtures).
 *
 * Example #1: When I attach the file "notes.txt" to the request body field "file"
 * Example #2: And I attach the file "tests/fixtures/notes.txt" to the request body field "file"
 * Example #3: When we attach the file "floor-plan.pdf" to the request body field "document"
 * Example #4: When I attach the file "/tmp/report.csv" to the request body field "file"
 * Example #5: And we attach the file "notes.txt" to the request body field "upload"
 */
When(/^(?:I|we) attach the file "([^"]*)" to the request body field "([^"]*)"$/, async function (file, name) {
  const { section } = await bodySection(this);
  const candidates = path.isAbsolute(file) ? [file] : [
    path.resolve(process.cwd(), file),
    path.resolve(process.cwd(), 'tests', 'fixtures', file),
    path.resolve(__dirname, '..', 'fixtures', path.basename(file)),
  ];
  const found = candidates.find((c) => fs.existsSync(c));
  if (!found) throw friendly({ message: `There is no file "${file}".`, hint: `Looked at ${h.listed(candidates)}.` });
  const input = section.locator(`tr[data-property-name=${h.quoted(name)}] input[type=file]`).first();
  if (!(await input.count())) {
    const names = await section.locator('tr[data-property-name]:has(input[type=file])').evaluateAll((rs) => rs.map((r) => r.getAttribute('data-property-name')));
    throw friendly({ message: `The request body has no file field "${name}".`, hint: `Its file fields: ${h.listed(names)}.` });
  }
  await input.setInputFiles(found);
});

/**
 * Presses "Execute" on the operation of the scenario (or the one named), and waits until the page shows the server's
 * answer, or refuses to send the request (a required value missing). A response shown before is cleared first, so
 * the steps after read the new one.
 *
 * Example #1: When I execute the operation
 * Example #2: And I execute the operation "GET /books"
 * Example #3: When we execute the operation
 * Example #4: When I execute the operation "GET /me"
 * Example #5: And we execute the operation "List the authors"
 */
When(/^(?:I|we) execute the operation(?: "([^"]*)")?$/, async function (name) {
  if (name) {
    const { op } = await h.expand(this, name);
    await h.tryOut(this, op);
  }
  const { op } = await h.current(this);
  await h.tryOut(this, op);
  // A response shown before is there already (Try it out is drawn), so a look at once tells whether to clear it.
  const clear = op.locator('.execute-wrapper .btn-clear, .btn-group .btn-clear').first();
  if (await clear.count()) {
    await clickLocator(this.page, clear, 'Clear', { world: this });
    await op.locator('.live-responses-table').first().waitFor({ state: 'detached', timeout: h.waitFor(this) });
  }
  await clickLocator(this.page, op.locator('.execute-wrapper .execute, .btn.execute').first(), 'Execute', { world: this });
  try {
    // The server's answer (its status cell) or the page's own refusal, then the spinner gone.
    await op.locator('.live-responses-table .response-col_status, .validation-errors').first().waitFor({ state: 'attached', timeout: h.waitFor(this) });
    await op.locator('.loading-container > .loading').first().waitFor({ state: 'detached', timeout: h.waitFor(this) });
  } catch (err) {
    if (!isTimeout(err)) throw err;
    throw friendly({ message: `The operation "${this.apiDocsOperation}" showed no response after Execute.`, cause: err, hint: 'Is the API server up and reachable from the page (CORS, the chosen server)? The browser console shows the request.' });
  }
});

/**
 * Checks that the page refused to send the request of the operation of the scenario, with its message ("Please
 * correct the following validation errors").
 *
 * Example #1: Then the request should be refused with "For 'bookId': Required field is not provided."
 * Example #2: And the request should be refused with "Required field is not provided"
 * Example #3: Then the request should be refused with "Please correct the following validation errors"
 * Example #4: Then the request should be refused with "Value must be an integer"
 * Example #5: But the request should be refused with "For 'year'"
 */
Then(/^the request should be refused with "([^"]*)"$/, async function (want) {
  const { op } = await h.current(this);
  const text = (await op.locator('.validation-errors').allInnerTexts())[0] || '';
  if (!text) throw friendly({ message: `The page did not refuse the request of "${this.apiDocsOperation}".`, hint: 'It shows no validation errors: the request was sent (or Execute was not pressed).' });
  if (!h.holds(text, want)) throw friendly({ message: `The page refused the request, but not with "${want}".`, hint: `It says: ${h.excerpt(text)}` });
});

/**
 * Clears the response the operation of the scenario shows (its "Clear" button), or turns Try it out off ("Cancel").
 *
 * Example #1: When I clear the response
 * Example #2: And I cancel trying out the operation
 * Example #3: When we clear the response
 * Example #4: When we cancel trying out the operation
 * Example #5: And I clear the response
 */
When(/^(?:I|we) (clear the response|cancel trying out the operation)$/, async function (what) {
  const { op } = await h.current(this);
  if (what === 'clear the response') {
    const clear = op.locator('.btn-clear').first();
    if (!(await clear.count())) throw friendly({ message: `The operation "${this.apiDocsOperation}" shows no response to clear.`, hint: 'Execute it first.' });
    await clickLocator(this.page, clear, 'Clear', { world: this });
    await op.locator('.live-responses-table').first().waitFor({ state: 'detached', timeout: h.waitFor(this) });
    return;
  }
  const cancel = op.locator('.try-out__btn.cancel').first();
  await ifShown(cancel, this, (shown) => clickLocator(this.page, shown, 'Cancel', { world: this }));
  await op.locator('.try-out__btn:not(.cancel)').first().waitFor({ state: 'visible', timeout: h.waitFor(this) });
});

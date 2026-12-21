'use strict';

// Shared helpers of the API docs steps. Not a step file: it registers no step definitions and no hooks.
//
// The docs page is the one most OpenAPI services serve (the swagger-ui-dist package, or a framework that bundles
// it). Its own marks are what the steps rely on:
//
//   - the page has loaded its description when the title (`.info .title`) or the error box (`.errors-wrapper`) is
//     there and the loading spinner (`.loading-container`) is gone;
//   - an operation is a `.opblock` block, named here as a person reads it: "GET /books" (the method and the path of
//     its summary line, `.opblock-summary-method` and `.opblock-summary-path[data-path]`), or its summary ("List the
//     books"), or its deep-link id ("books/listBooks");
//   - long descriptions are drawn a window at a time (virtualised): an operation not drawn yet is looked for by
//     scrolling the page, as a person does;
//   - "the operation" of a scenario is the last one a step expanded or tried out.

const {
  friendly, isTimeout, waitBudget, eventually, clickLocator,
} = require('webship-js/tests/step-definitions/webship');

// ---------------------------------------------------------------------------
// Text
// ---------------------------------------------------------------------------

/** White space collapsed (zero-width spaces too), trimmed. */
function clean(text) {
  return String(text === null || text === undefined ? '' : text)
    .replace(/[​‌‍﻿]/g, '')
    .replace(/[  ]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

/** Whether a text holds another, letter case and white space aside. */
function holds(text, part) {
  return clean(text).toLowerCase().includes(clean(part).toLowerCase());
}

/** The same text for a person: letter case and white space aside. */
function same(a, b) {
  return clean(a).toLowerCase() === clean(b).toLowerCase();
}

/** A list for a failure message: "a", "b" and "c", or (none). */
function listed(list) {
  const all = (list || []).map((i) => `"${clean(i)}"`);
  if (!all.length) return '(none)';
  return all.length > 15 ? `${all.slice(0, 15).join(', ')} and ${all.length - 15} more` : all.join(', ');
}

/** A short excerpt of a long text, for a failure message. */
function excerpt(text, size = 300) {
  const t = clean(text);
  return t.length > size ? `${t.slice(0, size)}…` : t;
}

/** A CSS attribute value, quoted. */
const quoted = (v) => JSON.stringify(String(v));

// ---------------------------------------------------------------------------
// Settings
// ---------------------------------------------------------------------------

/**
 * How long a step waits for the docs page, a response or a dialog (milliseconds): worldParameters.apiDocs.wait
 * seconds when set, else webship-js's `waitBudget(world, 'page')` (`WEBSHIP_WAIT_PAGE`, then
 * `worldParameters.timeouts.page`, 30 seconds by default).
 */
function waitFor(world) {
  const s = (world.parameters && world.parameters.apiDocs) || {};
  const seconds = Number(s.wait);
  return seconds > 0 ? seconds * 1000 : waitBudget(world, 'page');
}

/**
 * How long a step looks again for something that follows at once (the filter narrowing the list, the error box, the
 * deep link): webship-js's `waitBudget(world, 'lookup')` (`WEBSHIP_WAIT_LOOKUP`, then
 * `worldParameters.timeouts.lookup`, 5 seconds by default).
 */
function lookup(world) {
  return waitBudget(world, 'lookup');
}

/**
 * Reads `read` again (webship-js's `eventually`) until `test` holds for what it gives, at most `timeout` ms (the lookup
 * length by default). Returns { ok, value }: the step then fails in its own words with the last value read. A read
 * must not wait for an element: it runs inside the wait.
 */
async function lookAgain(world, read, test, timeout) {
  let value;
  try {
    await eventually(world, async () => { value = await read(); return value; }, test, { timeout: timeout || lookup(world) });
    return { ok: true, value };
  } catch (err) {
    return { ok: false, value };
  }
}

/** A wait whose running out is not a failure (the step checks what it needs next); any other error is. */
function timeoutIsFine(err) {
  if (!isTimeout(err)) throw err;
}

/** The address of the docs page: worldParameters.apiDocs.path (default "/") on the launch URL. */
function docsUrl(world, extra = '') {
  const base = String((world.parameters && world.parameters.launchUrl) || process.env.LAUNCH_URL || '').replace(/\/+$/, '');
  const s = (world.parameters && world.parameters.apiDocs) || {};
  const p = extra || s.path || '/';
  if (/^https?:\/\//i.test(p)) return p;
  return `${base}${p.startsWith('/') || p.startsWith('#') || p.startsWith('?') ? '' : '/'}${p}`;
}

/** An account of worldParameters.users, by its handle or username; null if none. */
function account(world, name) {
  const users = (world.parameters && world.parameters.users) || {};
  if (users[name]) return users[name];
  return Object.values(users).find((u) => u && same(u.username, name)) || null;
}

// ---------------------------------------------------------------------------
// The page
// ---------------------------------------------------------------------------

/** Waits until the docs page has drawn its description (or its error box) and stopped loading. */
async function ready(world) {
  try {
    await world.page.waitForFunction(() => {
      const root = document.querySelector('.swagger-ui');
      if (!root) return false;
      if (root.querySelector('.loading-container > .loading')) return false;
      return Boolean(root.querySelector('.info .title') || root.querySelector('.errors-wrapper'));
    }, null, { timeout: waitFor(world) });
  } catch (err) {
    throw friendly({
      message: 'The API docs page did not finish loading its API description.',
      cause: err,
      hint: `The browser is at ${world.page.url()}. Is it an API docs page, and does its description load (worldParameters.apiDocs.path; the browser's network panel)?`,
    });
  }
}

/** The title of the API now shown, without its version marks. */
async function title(world) {
  const all = await world.page.locator('.swagger-ui .info .title').evaluateAll((hs) => hs.map((h) => {
    const copy = h.cloneNode(true);
    copy.querySelectorAll('span, small').forEach((s) => s.remove());
    return copy.textContent;
  }));
  return clean(all[0]);
}

/** The operations drawn now: { method, path, summary, id, open, deprecated, locked }. */
async function drawnOperations(world) {
  return world.page.locator('.swagger-ui .opblock').evaluateAll((els) => els.map((op) => {
    const text = (sel) => ((op.querySelector(sel) || {}).textContent || '').replace(/[​]/g, '').replace(/\s+/g, ' ').trim();
    const pathEl = op.querySelector('.opblock-summary-path, .opblock-summary-path__deprecated');
    const lock = op.querySelector('.opblock-summary .authorization__btn');
    const link = op.querySelector('.opblock-summary-path a[href^="#/"], .opblock-summary-path__deprecated a[href^="#/"]');
    return {
      method: text('.opblock-summary-method').toUpperCase(),
      path: pathEl ? (pathEl.getAttribute('data-path') || pathEl.textContent).replace(/[​]/g, '').trim() : '',
      summary: text('.opblock-summary-description'),
      id: op.id || '',
      link: link ? decodeURIComponent(link.getAttribute('href').slice(2)) : '',
      open: op.classList.contains('is-open'),
      deprecated: op.classList.contains('opblock-deprecated'),
      locked: lock ? /\blocked\b/.test(lock.getAttribute('aria-label') || '') && !/unlocked/.test(lock.getAttribute('aria-label') || '') : null,
    };
  }));
}

/** Whether an operation of the list is the one a step names: "GET /books", a summary, or a deep link "tag/id". */
function matches(op, name) {
  const n = clean(name);
  const m = /^([A-Za-z]+)\s+(\/\S*)$/.exec(n);
  if (m) return op.method === m[1].toUpperCase() && op.path === m[2];
  return same(op.summary, n) || (op.link && same(op.link, n.replace(/^#?\//, '')));
}

const label = (op) => `${op.method} ${op.path}`;

/**
 * The locator of the operation a step names, scrolled into view. A description drawn a window at a time is scrolled
 * through until the operation is drawn. Fails with the operations the page shows.
 */
async function operation(world, name) {
  const page = world.page;
  await ready(world);
  const find = async () => {
    const ops = await drawnOperations(world);
    const i = ops.findIndex((op) => matches(op, name));
    return { ops, i };
  };
  let { ops, i } = await find();
  const seen = new Map(ops.map((o) => [label(o), o]));
  if (i < 0) {
    // Scroll through the page, a screen at a time, for an operation not drawn yet.
    const start = await page.evaluate(() => window.scrollY);
    await page.evaluate(() => window.scrollTo(0, 0));
    for (let n = 0; n < 200 && i < 0; n += 1) {
      // A screen down, then the page's own next two frames: the window of operations it draws for that place.
      const moved = await page.evaluate(async () => {
        const before = window.scrollY;
        window.scrollBy(0, Math.max(400, window.innerHeight * 0.8));
        await new Promise((done) => requestAnimationFrame(() => requestAnimationFrame(done)));
        return window.scrollY !== before;
      });
      ({ ops, i } = await find());
      ops.forEach((o) => seen.set(label(o), o));
      if (!moved) break;
    }
    if (i < 0) await page.evaluate((y) => window.scrollTo(0, y), start);
  }
  if (i < 0) {
    const closed = await page.locator('.swagger-ui .opblock-tag[data-is-open="false"]').evaluateAll((els) => els.map((e) => e.getAttribute('data-tag')));
    throw friendly({
      message: `The API docs show no operation "${clean(name)}".`,
      hint: `Name it by its method and path ("GET /books"), its summary or its deep link ("books/listBooks"). The page shows ${listed([...seen.keys()])}${closed.length ? `; the tags ${listed(closed)} are collapsed` : ''}${await filterNote(world)}.`,
    });
  }
  const op = page.locator('.swagger-ui .opblock').nth(i);
  await op.scrollIntoViewIfNeeded();
  return { op, info: ops[i] };
}

/** ", and the filter holds "x"" when the operations filter has words in it. */
async function filterNote(world) {
  const values = await world.page.locator('.swagger-ui .operation-filter-input').evaluateAll((els) => els.map((e) => e.value));
  const value = values[0] || '';
  return value ? `, and the filter box holds "${value}"` : '';
}

/** Expands an operation (when closed) and makes it the operation of the scenario. */
async function expand(world, name) {
  const { op, info } = await operation(world, name);
  if (!info.open) {
    await clickLocator(world.page, op.locator('.opblock-summary-control, .opblock-summary').first(), `the summary line of ${label(info)}`, { world });
  }
  try {
    await op.locator('.opblock-body').first().waitFor({ state: 'visible', timeout: waitFor(world) });
  } catch (err) {
    throw friendly({ message: `The operation "${label(info)}" did not expand.`, cause: err, hint: 'Is its block drawn (not hidden by the filter or a collapsed tag)?' });
  }
  world.apiDocsOperation = label(info);
  return { op, info };
}

/** The operation of the scenario: the last one a step expanded or tried out. */
async function current(world) {
  if (!world.apiDocsOperation) {
    throw friendly({ message: 'No operation is open in this scenario.', hint: 'Open one first: `When I try out the operation "GET /books"` or `When I expand the operation "GET /books"`.' });
  }
  return expand(world, world.apiDocsOperation);
}

/** Opens Try it out on an open operation (when not on already). */
async function tryOut(world, op) {
  const button = op.locator('.try-out__btn').first();
  try {
    await button.waitFor({ state: 'visible', timeout: lookup(world) });
  } catch (err) {
    if (!isTimeout(err)) throw err;
    throw friendly({ message: `The operation "${world.apiDocsOperation}" offers no "Try it out".`, hint: 'The page may have Try it out turned off (supportedSubmitMethods), or its server may not be reachable from the page.' });
  }
  if (!(await button.evaluate((b) => b.classList.contains('cancel')))) await clickLocator(world.page, button, 'Try it out', { world });
  await op.locator('.execute-wrapper .execute, .btn.execute').first().waitFor({ state: 'visible', timeout: waitFor(world) });
}

// ---------------------------------------------------------------------------
// The answer of a try-out
// ---------------------------------------------------------------------------

/** The live response of the operation of the scenario: code, body, headers, request URL, curl; null if none. */
async function liveResponse(world) {
  const { op } = await current(world);
  return op.evaluate((el) => {
    const table = el.querySelector('.live-responses-table');
    const text = (node) => (node ? node.textContent : '');
    const validation = el.querySelector('.validation-errors');
    if (!table) return { none: true, validation: validation ? validation.innerText : '' };
    const row = table.querySelector('tbody tr.response');
    const bodyNode = row && [...row.querySelectorAll('h5')].find((h) => /Response body/i.test(h.textContent));
    const headersNode = row && [...row.querySelectorAll('h5')].find((h) => /Response headers/i.test(h.textContent));
    // The body itself (its pre), not the Copy and Download buttons beside it.
    const pick = (h) => (h && h.parentElement ? (h.parentElement.querySelector('pre') || h.parentElement.querySelector('code') || h.parentElement) : null);
    return {
      code: row ? text(row.querySelector('.response-col_status')).trim() : '',
      description: row ? text(row.querySelector('.response-col_description .renderedMarkdown')).trim() : '',
      body: bodyNode ? text(pick(bodyNode)).trim() : '',
      headers: headersNode ? [...headersNode.parentElement.querySelectorAll('.headerline')].map((s) => s.textContent.trim()) : [],
      url: text(el.querySelector('.request-url pre, .request-url .microlight')).trim(),
      curl: text(el.querySelector('.curl-command .curl, .curl-command pre')).trim(),
      duration: text(el.querySelector('.request-duration pre, .request-duration')).trim(),
      validation: validation ? validation.innerText : '',
    };
  });
}

/** The live response, or a failure that says why there is none. */
async function response(world) {
  const r = await liveResponse(world);
  if (r.none) {
    throw friendly({
      message: `The operation "${world.apiDocsOperation}" shows no response.`,
      hint: r.validation
        ? `The request was not sent: the page refused it (${excerpt(r.validation)}).`
        : 'Execute it first: `When I execute the operation`.',
    });
  }
  return r;
}

/** A value of a JSON document by a dotted path ("items.0.title"); undefined if there is none. */
function at(doc, dotted) {
  return String(dotted).split('.').filter((k) => k !== '').reduce((v, k) => (v === null || v === undefined ? undefined : v[/^\d+$/.test(k) && Array.isArray(v) ? Number(k) : k]), doc);
}

module.exports = {
  clean,
  holds,
  same,
  listed,
  excerpt,
  quoted,
  waitFor,
  lookup,
  lookAgain,
  timeoutIsFine,
  docsUrl,
  account,
  ready,
  title,
  drawnOperations,
  matches,
  label,
  operation,
  filterNote,
  expand,
  current,
  tryOut,
  liveResponse,
  response,
  at,
};

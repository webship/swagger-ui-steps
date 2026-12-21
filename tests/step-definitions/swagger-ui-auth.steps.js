'use strict';

// "Authorize": the dialog of the docs page that holds the credentials the page sends with Try it out. A scheme is
// named as the dialog names it (the name of the security scheme in the API description: "ApiKeyAuth",
// "BearerAuth", "BasicAuth"). An API key and a bearer token are typed in its "Value" box, basic auth in its "Username"
// and "Password" boxes; "Authorize" applies them, "Logout" removes them. The accounts of the site
// (worldParameters.users) carry them by handle: `apiKey`, `token`, `username` and `password`.
//
// A step that opens the dialog closes it again, unless the scenario opened it itself.

const { When, Then } = require('@cucumber/cucumber');
const { friendly, clickLocator, fillLocator } = require('webship-js/tests/step-definitions/webship');
const h = require('./swagger-ui-helpers');

const DIALOG = '.swagger-ui .dialog-ux .modal-ux';

async function dialogOpen(world) {
  return (await world.page.locator(DIALOG).count()) > 0;
}

async function openDialog(world) {
  await h.ready(world);
  if (await dialogOpen(world)) return false;
  const button = world.page.locator('.swagger-ui .auth-wrapper .authorize').first();
  if (!(await button.count())) throw friendly({ message: 'The docs page has no "Authorize" button.', hint: 'The API description declares no security schemes (components.securitySchemes), or the page is set up to hide them.' });
  await clickLocator(world.page, button, 'Authorize', { world });
  try {
    await world.page.locator(`${DIALOG} .auth-container`).first().waitFor({ state: 'visible', timeout: h.waitFor(world) });
  } catch (err) {
    throw friendly({ message: 'The authorization dialog did not open.', cause: err, hint: 'Is the Authorize button covered by another element?' });
  }
  return true;
}

async function closeDialog(world) {
  if (!(await dialogOpen(world))) return;
  await clickLocator(world.page, world.page.locator(`${DIALOG} .close-modal`).first(), 'Close', { world });
  await world.page.locator(DIALOG).first().waitFor({ state: 'detached', timeout: h.waitFor(world) });
}

/** The block of a scheme in the dialog; fails with the schemes it offers. */
async function scheme(world, name) {
  const containers = world.page.locator(`${DIALOG} .auth-container`);
  const names = await containers.evaluateAll((els) => els.map((e) => {
    const code = e.querySelector('h4 code');
    return code ? code.textContent.trim() : (e.querySelector('h4') || {}).textContent || '';
  }));
  const i = names.findIndex((n) => h.same(n, name));
  if (i < 0) throw friendly({ message: `The authorization dialog offers no scheme "${name}".`, hint: `It offers ${h.listed(names)}.` });
  const block = containers.nth(i);
  const kind = await block.evaluate((e) => {
    const t = ((e.querySelector('h4') || {}).textContent || '').toLowerCase();
    if (/basic/.test(t)) return 'basic';
    if (/bearer|http/.test(t)) return 'bearer';
    if (/apikey/.test(t)) return 'apiKey';
    if (/oauth2|openidconnect/.test(t)) return 'oauth2';
    return 'other';
  });
  const authorized = (await block.locator('h6').filter({ hasText: /^\s*Authorized\s*$/ }).count()) > 0
    || (await block.locator('button[aria-label="Remove authorization"]').count()) > 0;
  return { block, kind, authorized, label: names[i] };
}

/** Applies credentials to a scheme: { value } for an API key or a token, { username, password } for basic auth. */
async function authorize(world, name, credentials) {
  const opened = await openDialog(world);
  const s = await scheme(world, name);
  if (s.authorized) {
    await clickLocator(world.page, s.block.locator('button[aria-label="Remove authorization"], button:has-text("Logout")').first(), 'Logout', { world });
  }
  const s2 = await scheme(world, name);
  if (s2.kind === 'basic') {
    if (credentials.username === undefined) throw friendly({ message: `The scheme "${s2.label}" takes a username and a password, not one value.`, hint: `\`When I authorize "${s2.label}" with the username "..." and the password "..."\`, or \`as "<handle>"\`.` });
    await fillLocator(world.page, s2.block.locator('input[name=username], #auth-basic-username').first(), credentials.username, 'Username');
    await fillLocator(world.page, s2.block.locator('input[name=password], #auth-basic-password').first(), credentials.password, 'Password');
  } else if (s2.kind === 'apiKey' || s2.kind === 'bearer') {
    if (credentials.value === undefined) throw friendly({ message: `The scheme "${s2.label}" takes one value (${s2.kind === 'apiKey' ? 'an API key' : 'a token'}), not a username and a password.`, hint: `\`When I authorize "${s2.label}" with the value "..."\`.` });
    await fillLocator(world.page, s2.block.locator('input[type=text], input:not([type])').first(), credentials.value, 'Value');
  } else {
    throw friendly({ message: `The scheme "${s2.label}" is not one these steps fill (${s2.kind}).`, hint: 'They fill API keys, bearer tokens and basic auth; an OAuth2 flow signs in on the provider\'s own page.' });
  }
  await clickLocator(world.page, s2.block.locator('button.authorize, button[aria-label="Apply credentials"]').first(), 'Authorize', { world });
  try {
    await s2.block.locator('button[aria-label="Remove authorization"]').first().waitFor({ state: 'visible', timeout: h.waitFor(world) });
  } catch (err) {
    const errors = (await s2.block.locator('.errors').allInnerTexts()).join(' ');
    throw friendly({ message: `The scheme "${s2.label}" was not authorized.`, cause: err, hint: errors ? `The dialog says: ${h.excerpt(errors)}` : 'Was a value typed?' });
  }
  if (opened) await closeDialog(world);
}

/**
 * Opens or closes the authorization dialog (the "Authorize" button with the lock; its close button).
 *
 * Example #1: When I open the authorization dialog
 * Example #2: And I close the authorization dialog
 * Example #3: When we open the authorization dialog
 * Example #4: When we close the authorization dialog
 * Example #5: Given I open the authorization dialog
 */
When(/^(?:I|we) (open|close) the authorization dialog$/, async function (how) {
  if (how === 'open') await openDialog(this);
  else await closeDialog(this);
});

/**
 * Checks that the authorization dialog offers a security scheme (the dialog is opened for the check when closed).
 *
 * Example #1: Then the authorization dialog should offer "ApiKeyAuth"
 * Example #2: And the authorization dialog should offer "BearerAuth"
 * Example #3: Then the authorization dialog should offer "BasicAuth"
 * Example #4: Then the authorization dialog should offer "petstore_auth"
 * Example #5: But the authorization dialog should offer "api_key"
 */
Then(/^the authorization dialog should offer "([^"]*)"$/, async function (name) {
  const opened = await openDialog(this);
  try {
    await scheme(this, name);
  } finally {
    if (opened) await closeDialog(this);
  }
});

/**
 * Authorizes a scheme that takes one value: an API key, or a bearer token.
 *
 * Example #1: When I authorize "ApiKeyAuth" with the value "demo-key-editor"
 * Example #2: And I authorize "BearerAuth" with the value "demo-token-administrator"
 * Example #3: When we authorize "ApiKeyAuth" with the value "not-a-key"
 * Example #4: When I authorize "api_key" with the value "special-key"
 * Example #5: And we authorize "BearerAuth" with the value "demo-token-viewer"
 */
When(/^(?:I|we) authorize "([^"]*)" with the value "([^"]*)"$/, async function (name, value) {
  await authorize(this, name, { value });
});

/**
 * Authorizes a basic auth scheme with a username and a password.
 *
 * Example #1: When I authorize "BasicAuth" with the username "editor" and the password "a-made-up-password"
 * Example #2: And I authorize "BasicAuth" with the username "viewer" and the password "wrong"
 * Example #3: When we authorize "BasicAuth" with the username "administrator" and the password "wrong-password"
 * Example #4: When I authorize "basic" with the username "user" and the password "secret"
 * Example #5: And we authorize "BasicAuth" with the username "editor" and the password "not-it"
 */
When(/^(?:I|we) authorize "([^"]*)" with the username "([^"]*)" and the password "([^"]*)"$/, async function (name, username, password) {
  await authorize(this, name, { username, password });
});

/**
 * Authorizes a scheme with the credentials of an account of the site (worldParameters.users, by handle or
 * username): its API key, its token, or its username and password, whichever the scheme takes.
 *
 * Example #1: When I authorize "ApiKeyAuth" as "editor"
 * Example #2: And I authorize "BearerAuth" as "administrator"
 * Example #3: When we authorize "BasicAuth" as "viewer"
 * Example #4: When I authorize "BearerAuth" as "editor"
 * Example #5: And we authorize "ApiKeyAuth" as "administrator"
 */
When(/^(?:I|we) authorize "([^"]*)" as "([^"]*)"$/, async function (name, who) {
  const a = h.account(this, who);
  if (!a) throw friendly({ message: `There is no account "${who}".`, hint: `The accounts of cucumber.js (worldParameters.users): ${h.listed(Object.keys((this.parameters && this.parameters.users) || {}))}.` });
  const opened = await openDialog(this);
  const { kind, label } = await scheme(this, name);
  let credentials;
  if (kind === 'basic') credentials = { username: a.username, password: a.password };
  else if (kind === 'apiKey') credentials = { value: a.apiKey };
  else credentials = { value: a.token };
  const missing = Object.entries(credentials).filter(([, v]) => v === undefined || v === '').map(([k]) => k);
  if (missing.length) {
    if (opened) await closeDialog(this);
    throw friendly({ message: `The account "${who}" has no ${kind === 'apiKey' ? 'apiKey' : kind === 'basic' ? 'username and password' : 'token'} for "${label}".`, hint: 'Add it to the account in worldParameters.users of cucumber.js.' });
  }
  await authorize(this, name, credentials);
  if (opened) await closeDialog(this);
});

/**
 * Removes the credentials of a scheme ("Logout" in the authorization dialog).
 *
 * Example #1: When I log out of "ApiKeyAuth"
 * Example #2: And I log out of "BearerAuth"
 * Example #3: When we log out of "BasicAuth"
 * Example #4: When I log out of "api_key"
 * Example #5: And we log out of "ApiKeyAuth"
 */
When(/^(?:I|we) log out of "([^"]*)"$/, async function (name) {
  const opened = await openDialog(this);
  const s = await scheme(this, name);
  if (!s.authorized) {
    if (opened) await closeDialog(this);
    throw friendly({ message: `The scheme "${s.label}" is not authorized; there is nothing to log out of.`, hint: `Authorize it first: \`When I authorize "${s.label}" as "..."\`.` });
  }
  await clickLocator(this.page, s.block.locator('button[aria-label="Remove authorization"]').first(), 'Logout', { world: this });
  await s.block.locator('button[aria-label="Apply credentials"], button.authorize').first().waitFor({ state: 'visible', timeout: h.waitFor(this) });
  if (opened) await closeDialog(this);
});

/**
 * Checks whether a scheme is authorized (the dialog says "Authorized" and offers "Logout").
 *
 * Example #1: Then the scheme "ApiKeyAuth" should be authorized
 * Example #2: And the scheme "BearerAuth" should not be authorized
 * Example #3: Then the scheme "BasicAuth" should be authorized
 * Example #4: But the scheme "ApiKeyAuth" should not be authorized
 * Example #5: Then the scheme "api_key" should be authorized
 */
Then(/^the scheme "([^"]*)" should (not )?be authorized$/, async function (name, not) {
  const opened = await openDialog(this);
  const s = await scheme(this, name);
  if (opened) await closeDialog(this);
  if (s.authorized === Boolean(not)) {
    throw friendly({ message: `The scheme "${s.label}" is ${s.authorized ? '' : 'not '}authorized.`, hint: s.authorized ? `\`When I log out of "${s.label}"\`.` : `\`When I authorize "${s.label}" as "..."\`; the page forgets credentials on reload unless it persists them.` });
  }
});

/**
 * Checks the lock of the "Authorize" button: closed once any scheme is authorized, open when none is.
 *
 * Example #1: Then the Authorize button should show a closed lock
 * Example #2: And the Authorize button should show an open lock
 * Example #3: Then the Authorize button should show an open lock
 * Example #4: But the Authorize button should show a closed lock
 * Example #5: Then the Authorize button should show a closed lock
 */
Then(/^the Authorize button should show (a closed|an open) lock$/, async function (want) {
  await h.ready(this);
  const cls = (await this.page.locator('.swagger-ui .auth-wrapper .authorize').evaluateAll((els) => els.map((e) => e.getAttribute('class') || '')))[0];
  if (cls === undefined) throw friendly({ message: 'The docs page has no "Authorize" button.', hint: 'The API description declares no security schemes.' });
  const got = /\bunlocked\b/.test(cls) ? 'an open' : /\blocked\b/.test(cls) ? 'a closed' : 'no';
  if (got !== want) throw friendly({ message: `The Authorize button shows ${got} lock, not ${want} lock.`, hint: want === 'a closed' ? 'Authorize a scheme first.' : 'Log out of every scheme first.' });
});

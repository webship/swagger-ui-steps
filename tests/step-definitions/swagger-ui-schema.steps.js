'use strict';

// The "Schemas" section of the docs page (named "Models" on older pages): the data shapes of the API description.
// The page draws them two ways, and each step reads both: an OpenAPI 3.1 description as JSON Schema blocks
// (`.json-schema-2020-12`, a property marked `--required`), an OpenAPI 3.0 or 2.0 description as model boxes
// (`.model-container`, a property row with a star). A schema is expanded the way a person does, by its name.

const { When, Then } = require('@cucumber/cucumber');
const { friendly, clickLocator } = require('webship-js/tests/step-definitions/webship');
const h = require('./swagger-ui-helpers');

const SECTION = '.swagger-ui section.models';

/** The schemas the section lists: { name, kind ('json' | 'model'), open }. */
async function schemas(world) {
  await h.ready(world);
  const section = world.page.locator(SECTION).first();
  if (!(await section.count())) throw friendly({ message: 'The docs page shows no Schemas section.', hint: 'The API description has no components.schemas (definitions), or the page hides them (defaultModelsExpandDepth: -1).' });
  const control = section.locator('.models-control').first();
  const expanded = await section.locator('.models-control').evaluateAll((els) => els.map((e) => e.getAttribute('aria-expanded')));
  if (expanded[0] === 'false') await clickLocator(world.page, control, 'Schemas', { world });
  // A section with no schema draws none: running out of time here is not a failure, the step reads what is there.
  await section.locator('[data-json-schema-level="0"], .model-container').first().waitFor({ state: 'attached', timeout: h.waitFor(world) }).catch(h.timeoutIsFine);
  return section.evaluate((s) => [
    ...[...s.querySelectorAll('article[data-json-schema-level="0"]')].map((a) => ({
      name: (a.querySelector('.json-schema-2020-12__title') || {}).textContent || '',
      kind: 'json',
      open: (a.querySelector('.json-schema-2020-12-accordion') || { getAttribute: () => 'false' }).getAttribute('aria-expanded') === 'true',
    })),
    ...[...s.querySelectorAll('.model-container')].map((m) => ({
      name: m.getAttribute('data-name') || '',
      kind: 'model',
      open: (m.querySelector('.model-box-control') || { getAttribute: () => 'false' }).getAttribute('aria-expanded') === 'true',
    })),
  ].map((x) => ({ ...x, name: x.name.trim() })));
}

/** The block of a schema by its name, and what the section lists. */
async function schema(world, name) {
  const all = await schemas(world);
  const hit = all.find((x) => x.name === name) || all.find((x) => h.same(x.name, name));
  if (!hit) throw friendly({ message: `The Schemas section lists no schema "${name}".`, hint: `It lists ${h.listed(all.map((x) => x.name))}.` });
  const section = world.page.locator(SECTION).first();
  const block = hit.kind === 'json'
    ? section.locator('article[data-json-schema-level="0"]').filter({ has: world.page.locator(`:scope > .json-schema-2020-12-head .json-schema-2020-12__title:text-is(${h.quoted(hit.name)})`) }).first()
    : section.locator(`.model-container[data-name=${h.quoted(hit.name)}]`).first();
  return { ...hit, block };
}

async function expandSchema(world, name) {
  const s = await schema(world, name);
  if (!s.open) {
    await clickLocator(world.page, s.block.locator(s.kind === 'json' ? '.json-schema-2020-12-accordion' : '.model-box-control').first(), `the schema "${s.name}"`, { world });
  }
  const props = s.kind === 'json' ? '.json-schema-2020-12-property, .json-schema-2020-12-body' : 'tr.property-row, .inner-object, .prop-enum, .model';
  // A schema with no properties draws none: running out of time here is not a failure, the step reads what is there.
  await s.block.locator(props).first().waitFor({ state: 'attached', timeout: h.waitFor(world) }).catch(h.timeoutIsFine);
  return s;
}

/** The properties an expanded schema shows: { name, required }. */
async function properties(world, s) {
  if (s.kind === 'json') {
    return s.block.evaluate((a) => {
      const body = a.querySelector(':scope > .json-schema-2020-12-body > .json-schema-2020-12-keyword--properties');
      if (!body) return [];
      return [...body.querySelectorAll(':scope > ul > li.json-schema-2020-12-property')].map((li) => ({
        name: ((li.querySelector('.json-schema-2020-12__title') || {}).textContent || '').trim(),
        required: li.classList.contains('json-schema-2020-12-property--required'),
      }));
    });
  }
  // A model box draws its rows a moment after it opens: look again for the lookup length (none drawn: the step says so).
  await h.lookAgain(world, () => s.block.locator('tr.property-row').count(), (n) => n > 0);
  return s.block.locator(':scope > .model-box tr.property-row, :scope > span > .model-box tr.property-row').evaluateAll((rows) => rows.map((r) => {
    const td = r.querySelector('td');
    const copy = td.cloneNode(true);
    copy.querySelectorAll('.star').forEach((x) => x.remove());
    return { name: copy.textContent.trim(), required: r.classList.contains('required') || Boolean(td.querySelector('.star')) };
  }));
}

/**
 * Checks that the Schemas section lists a schema by its name, or that it does not.
 *
 * Example #1: Then the schema "Book" should be listed
 * Example #2: And the schema "Note" should be listed
 * Example #3: Then the schema "Problem" should be listed
 * Example #4: But the schema "Note" should not be listed
 * Example #5: Then the schema "Pet" should be listed
 */
Then(/^the schema "([^"]*)" should (not )?be listed$/, async function (name, not) {
  if (!not) {
    await schema(this, name);
    return;
  }
  // No Schemas section at all lists no schema either: its failure is not this step's.
  const all = await schemas(this).catch(() => []);
  if (all.some((x) => h.same(x.name, name))) throw friendly({ message: `The Schemas section lists the schema "${name}".`, hint: `It lists ${h.listed(all.map((x) => x.name))}. Is the right API definition chosen?` });
});

/**
 * Expands or collapses a schema of the Schemas section, as a person opens it to read its properties.
 *
 * Example #1: When I expand the schema "Book"
 * Example #2: And I collapse the schema "Book"
 * Example #3: When we expand the schema "Note"
 * Example #4: When I expand the schema "NewBook"
 * Example #5: And we collapse the schema "Note"
 */
When(/^(?:I|we) (expand|collapse) the schema "([^"]*)"$/, async function (how, name) {
  if (how === 'expand') {
    await expandSchema(this, name);
    return;
  }
  const s = await schema(this, name);
  if (s.open) await clickLocator(this.page, s.block.locator(s.kind === 'json' ? '.json-schema-2020-12-accordion' : '.model-box-control').first(), `the schema "${s.name}"`, { world: this });
});

/**
 * Checks a property of a schema (the schema is expanded for the check): that it is there, that it is required (the
 * star or the required mark), or that it is not there.
 *
 * Example #1: Then the schema "Book" should have the property "title"
 * Example #2: And the schema "Book" should have the required property "authorId"
 * Example #3: Then the schema "Note" should have the required property "title"
 * Example #4: But the schema "NewBook" should not have the property "id"
 * Example #5: Then the schema "Note" should have the property "tags"
 */
Then(/^the schema "([^"]*)" should (not )?have the (required )?property "([^"]*)"$/, async function (name, not, required, prop) {
  const s = await expandSchema(this, name);
  const props = await properties(this, s);
  const hit = props.find((p) => p.name === prop);
  const shown = props.map((p) => `${p.name}${p.required ? ' (required)' : ''}`);
  if (not) {
    if (hit) throw friendly({ message: `The schema "${s.name}" has the property "${prop}".`, hint: `Its properties: ${h.listed(shown)}.` });
    return;
  }
  if (!hit) throw friendly({ message: `The schema "${s.name}" has no property "${prop}".`, hint: `Its properties: ${h.listed(shown)}.` });
  if (required && !hit.required) throw friendly({ message: `The property "${prop}" of the schema "${s.name}" is not marked required.`, hint: `Its required properties: ${h.listed(props.filter((p) => p.required).map((p) => p.name))}.` });
});

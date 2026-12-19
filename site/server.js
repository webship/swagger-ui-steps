#!/usr/bin/env node
'use strict';

// The API docs demo of the pack: a small web app that serves the API docs page (the swagger-ui-dist package, as
// most OpenAPI services serve it) for two small APIs of its own, and answers their requests, so the steps have a
// real page and a real API to work with. It is the pack's own code (no dependencies besides swagger-ui-dist,
// Node.js 24 or later). All data is made up and fixed: a request never changes it, so every run starts from the same
// state.
//
//   /                  the docs page: both APIs in the definition menu of the top bar (Library API first;
//                      ?urls.primaryName=Notes%20API opens the other), deep links, the operations filter, the
//                      request duration
//   /explore           the docs page with the address box of the top bar ("Explore"), for loading a description by
//                      its address
//   /openapi/library.json   the Library API (OpenAPI 3.1): books and authors, an API key, a bearer token, basic auth
//   /openapi/notes.json     the Notes API (OpenAPI 3.0): notes, a server variable, a form and a file upload
//   /api/v1/..., /api/v2/...   the Library API (v2 adds the header X-Api-Version: 2)
//   /notes-api/{v1|v2}/...     the Notes API
//   /health            "ok"
//
// The accounts are a JSON file of { "<username>": { "password": "...", "role": "administrator|editor|viewer",
// "apiKey": "...", "token": "..." } } that the build writes; the API key goes in the X-API-Key header, the token is a
// bearer token, and basic auth takes the username and password. Writes need the editor or administrator role,
// deletes the administrator role (403 otherwise).
//
// Settings (environment): PORT (8080), HOST (0.0.0.0), ACCOUNTS_FILE (site/accounts.json), SWAGGER_UI_DIST (the
// folder of the swagger-ui-dist package; by default the one Node.js finds from this folder).

const http = require('node:http');
const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');

const PORT = Number(process.env.PORT || 8080);
const HOST = process.env.HOST || '0.0.0.0';
const ACCOUNTS_FILE = process.env.ACCOUNTS_FILE || path.join(__dirname, 'accounts.json');
const SPECS = path.join(__dirname, 'openapi');

function distFolder() {
  if (process.env.SWAGGER_UI_DIST) return process.env.SWAGGER_UI_DIST;
  try {
    return path.dirname(require.resolve('swagger-ui-dist/package.json', { paths: [__dirname, process.cwd()] }));
  } catch {
    console.error('The swagger-ui-dist package was not found: run `npm install` in the site folder, or set SWAGGER_UI_DIST.');
    process.exit(1);
  }
}
const DIST = distFolder();
const DIST_VERSION = JSON.parse(fs.readFileSync(path.join(DIST, 'package.json'), 'utf8')).version;

// ---------------------------------------------------------------- data (made up, never changed by a request)

const AUTHORS = [
  { id: 1, name: 'Mira Okafor', country: 'Nigeria' },
  { id: 2, name: 'Tomas Lind', country: 'Sweden' },
  { id: 3, name: 'Hana Sato', country: 'Japan' },
  { id: 4, name: 'Leila Haddad', country: 'Jordan' },
];

const BOOKS = [
  { id: 1, title: 'The Quiet Harbour', authorId: 1, genre: 'fiction', year: 2019, available: true },
  { id: 2, title: 'Maps of the Small Stars', authorId: 3, genre: 'science', year: 2021, available: true },
  { id: 3, title: 'Salt and Copper Roads', authorId: 4, genre: 'history', year: 2017, available: false },
  { id: 4, title: 'A Winter Kitchen', authorId: 2, genre: 'fiction', year: 2022, available: true },
  { id: 5, title: 'Counting Rivers', authorId: 3, genre: 'science', year: 2015, available: true },
  { id: 6, title: 'The Lantern Makers', authorId: 1, genre: 'history', year: 2020, available: true },
  { id: 7, title: 'Glass Orchard', authorId: 4, genre: 'fiction', year: 2023, available: false },
  { id: 8, title: 'Weather for Beginners', authorId: 2, genre: 'science', year: 2018, available: true },
];

const NOTES = [
  { id: 1, title: 'Plan the reading club', body: 'First Monday of each month.', tags: ['club', 'planning'] },
  { id: 2, title: 'Shelf labels', body: 'Print new labels for the science shelf.', tags: ['shelves'] },
  { id: 3, title: 'Late returns', body: 'Send the reminder list on Fridays.', tags: ['planning'] },
];

const book = (b) => ({ ...b, author: AUTHORS.find((a) => a.id === b.authorId).name });

// ---------------------------------------------------------------- accounts

function accounts() {
  try {
    return JSON.parse(fs.readFileSync(ACCOUNTS_FILE, 'utf8'));
  } catch {
    return {};
  }
}

const same = (a, b) => {
  const x = Buffer.from(String(a));
  const y = Buffer.from(String(b));
  return x.length === y.length && crypto.timingSafeEqual(x, y);
};

/** The account a request is signed in as: by the X-API-Key header, a bearer token or basic auth; null if none. */
function who(req, kinds = ['apiKey', 'bearer', 'basic']) {
  const all = Object.entries(accounts());
  const key = req.headers['x-api-key'];
  if (kinds.includes('apiKey') && key) {
    const hit = all.find(([, a]) => a.apiKey && same(a.apiKey, key));
    if (hit) return { username: hit[0], role: hit[1].role, by: 'apiKey' };
  }
  const auth = String(req.headers.authorization || '');
  if (kinds.includes('bearer') && /^Bearer /i.test(auth)) {
    const value = auth.slice(7).trim();
    const hit = all.find(([, a]) => a.token && same(a.token, value));
    if (hit) return { username: hit[0], role: hit[1].role, by: 'bearer' };
  }
  if (kinds.includes('basic') && /^Basic /i.test(auth)) {
    const [user, ...rest] = Buffer.from(auth.slice(6).trim(), 'base64').toString('utf8').split(':');
    const a = accounts()[user];
    if (a && a.password && same(a.password, rest.join(':'))) return { username: user, role: a.role, by: 'basic' };
  }
  return null;
}

// ---------------------------------------------------------------- answers

function send(res, status, body, headers = {}) {
  const json = body === undefined ? '' : JSON.stringify(body, null, 2);
  res.writeHead(status, {
    ...(body === undefined ? {} : { 'Content-Type': 'application/json; charset=utf-8' }),
    'Cache-Control': 'no-store',
    'X-Request-Id': crypto.randomUUID(),
    ...headers,
  });
  res.end(json);
}

const problem = (res, status, title, detail, headers) => send(res, status, { status, title, detail }, headers);

function readBody(req) {
  return new Promise((resolve, reject) => {
    const parts = [];
    let size = 0;
    req.on('data', (c) => {
      size += c.length;
      if (size > 2 * 1024 * 1024) {
        reject(new Error('too large'));
        req.destroy();
      } else parts.push(c);
    });
    req.on('end', () => resolve(Buffer.concat(parts)));
    req.on('error', reject);
  });
}

async function parsedBody(req) {
  const raw = await readBody(req);
  const type = String(req.headers['content-type'] || '').split(';')[0].trim().toLowerCase();
  if (!raw.length) return { type, data: null };
  if (type === 'application/json') {
    try {
      return { type, data: JSON.parse(raw.toString('utf8')) };
    } catch {
      return { type, data: undefined, error: 'The body is not valid JSON.' };
    }
  }
  if (type === 'application/x-www-form-urlencoded') {
    return { type, data: Object.fromEntries(new URLSearchParams(raw.toString('utf8'))) };
  }
  if (type === 'multipart/form-data') {
    const boundary = /boundary=("?)([^";]+)\1/i.exec(String(req.headers['content-type']));
    if (!boundary) return { type, data: undefined, error: 'No multipart boundary.' };
    const data = {};
    const text = raw.toString('latin1');
    for (const part of text.split(`--${boundary[2]}`).slice(1, -1)) {
      const [head, ...bodyParts] = part.replace(/^\r\n/, '').split('\r\n\r\n');
      const value = bodyParts.join('\r\n\r\n').replace(/\r\n$/, '');
      const name = /name="([^"]*)"/i.exec(head);
      const file = /filename="([^"]*)"/i.exec(head);
      if (!name) continue;
      data[name[1]] = file ? { filename: file[1], size: Buffer.byteLength(value, 'latin1') } : Buffer.from(value, 'latin1').toString('utf8');
    }
    return { type, data };
  }
  return { type, data: undefined, error: `Unsupported content type "${type}".` };
}

const unauthorized = (res, scheme) =>
  problem(res, 401, 'Unauthorized', 'Sign in first: use Authorize on the docs page.', { 'WWW-Authenticate': scheme });

// ---------------------------------------------------------------- the Library API

async function library(req, res, url, version, rest) {
  const extra = version === 'v2' ? { 'X-Api-Version': '2' } : { 'X-Api-Version': '1' };
  const reply = (status, body, headers = {}) => send(res, status, body, { ...extra, ...headers });
  let m;

  if (req.method === 'GET' && rest === '/books') {
    const limit = url.searchParams.has('limit') ? Number(url.searchParams.get('limit')) : 10;
    if (!Number.isInteger(limit) || limit < 1 || limit > 50) {
      return reply(400, { status: 400, title: 'Bad Request', detail: 'limit must be a whole number from 1 to 50.' });
    }
    const genre = url.searchParams.get('genre');
    const q = (url.searchParams.get('q') || '').toLowerCase();
    let list = BOOKS.map(book);
    if (genre) list = list.filter((b) => b.genre === genre);
    if (q) list = list.filter((b) => b.title.toLowerCase().includes(q) || b.author.toLowerCase().includes(q));
    const total = list.length;
    return reply(200, list.slice(0, limit), { 'X-Total-Count': String(total) });
  }
  if (req.method === 'GET' && (m = /^\/books\/([^/]+)$/.exec(rest))) {
    const b = BOOKS.find((x) => String(x.id) === decodeURIComponent(m[1]));
    return b ? reply(200, book(b)) : reply(404, { status: 404, title: 'Not Found', detail: `No book with the id ${decodeURIComponent(m[1])}.` });
  }
  if (req.method === 'POST' && rest === '/books') {
    const user = who(req, ['apiKey', 'bearer']);
    if (!user) return unauthorized(res, 'Bearer');
    if (user.role === 'viewer') return reply(403, { status: 403, title: 'Forbidden', detail: `${user.username} may only read.` });
    const body = await parsedBody(req);
    if (body.error) return reply(415, { status: 415, title: 'Unsupported Media Type', detail: body.error });
    const d = body.data || {};
    const missing = ['title', 'authorId'].filter((k) => d[k] === undefined || d[k] === '');
    if (missing.length) return reply(400, { status: 400, title: 'Bad Request', detail: `Missing: ${missing.join(', ')}.` });
    if (!AUTHORS.some((a) => String(a.id) === String(d.authorId))) {
      return reply(422, { status: 422, title: 'Unprocessable Content', detail: `No author with the id ${d.authorId}.` });
    }
    // Nothing is stored: the answer shows the book as it would be.
    const created = book({
      id: 100 + BOOKS.length + 1,
      title: String(d.title),
      authorId: Number(d.authorId),
      genre: d.genre || 'fiction',
      year: Number(d.year) || new Date().getFullYear(),
      available: d.available === undefined ? true : String(d.available) === 'true',
    });
    return reply(201, { ...created, createdBy: user.username }, { Location: `/api/${version}/books/${created.id}` });
  }
  if (req.method === 'DELETE' && (m = /^\/books\/([^/]+)$/.exec(rest))) {
    const user = who(req, ['apiKey', 'bearer']);
    if (!user) return unauthorized(res, 'Bearer');
    if (user.role !== 'administrator') return reply(403, { status: 403, title: 'Forbidden', detail: `${user.username} may not delete books.` });
    const b = BOOKS.find((x) => String(x.id) === decodeURIComponent(m[1]));
    // Nothing is deleted: the data is fixed.
    return b ? reply(204) : reply(404, { status: 404, title: 'Not Found', detail: `No book with the id ${decodeURIComponent(m[1])}.` });
  }
  if (req.method === 'GET' && rest === '/books-by-year') {
    const year = Number(url.searchParams.get('year'));
    return reply(200, BOOKS.filter((b) => b.year === year).map(book));
  }
  if (req.method === 'GET' && rest === '/authors') return reply(200, AUTHORS);
  if (req.method === 'GET' && (m = /^\/authors\/([^/]+)\/books$/.exec(rest))) {
    const a = AUTHORS.find((x) => String(x.id) === decodeURIComponent(m[1]));
    if (!a) return reply(404, { status: 404, title: 'Not Found', detail: `No author with the id ${decodeURIComponent(m[1])}.` });
    return reply(200, BOOKS.filter((b) => b.authorId === a.id).map(book));
  }
  if (req.method === 'GET' && rest === '/me') {
    const user = who(req, ['bearer', 'basic']);
    if (!user) return unauthorized(res, 'Bearer');
    return reply(200, { username: user.username, role: user.role, signedInWith: user.by });
  }
  return reply(404, { status: 404, title: 'Not Found', detail: `${req.method} ${rest} is not an operation of this API.` });
}

// ---------------------------------------------------------------- the Notes API

async function notes(req, res, url, version, rest) {
  let m;
  if (req.method === 'GET' && rest === '/notes') {
    const tags = url.searchParams.getAll('tag');
    const list = tags.length ? NOTES.filter((n) => tags.some((t) => n.tags.includes(t))) : NOTES;
    return send(res, 200, list, { 'X-Notes-Version': version });
  }
  if (req.method === 'GET' && (m = /^\/notes\/([^/]+)$/.exec(rest))) {
    const n = NOTES.find((x) => String(x.id) === decodeURIComponent(m[1]));
    return n ? send(res, 200, n, { 'X-Notes-Version': version }) : problem(res, 404, 'Not Found', `No note with the id ${decodeURIComponent(m[1])}.`);
  }
  if (req.method === 'POST' && rest === '/notes') {
    const body = await parsedBody(req);
    if (body.error) return problem(res, 415, 'Unsupported Media Type', body.error);
    const d = body.data || {};
    if (!d.title) return problem(res, 400, 'Bad Request', 'Missing: title.');
    return send(res, 201, { id: 100 + NOTES.length + 1, title: d.title, body: d.body || '', tags: d.tags ? String(d.tags).split(',') : [] }, { 'X-Notes-Version': version });
  }
  if (req.method === 'POST' && (m = /^\/notes\/([^/]+)\/attachments$/.exec(rest))) {
    const n = NOTES.find((x) => String(x.id) === decodeURIComponent(m[1]));
    if (!n) return problem(res, 404, 'Not Found', `No note with the id ${decodeURIComponent(m[1])}.`);
    const body = await parsedBody(req);
    if (body.error) return problem(res, 415, 'Unsupported Media Type', body.error);
    const file = body.data && body.data.file;
    if (!file || typeof file !== 'object') return problem(res, 400, 'Bad Request', 'Missing: file.');
    return send(res, 201, { noteId: n.id, filename: file.filename, size: file.size, caption: body.data.caption || '' });
  }
  return problem(res, 404, 'Not Found', `${req.method} ${rest} is not an operation of this API.`);
}

// ---------------------------------------------------------------- the docs page

function page(config, title) {
  return `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <title>${title}</title>
  <link rel="stylesheet" href="/swagger-ui/swagger-ui.css">
  <link rel="icon" type="image/png" href="/swagger-ui/favicon-32x32.png" sizes="32x32">
  <style>body { margin: 0; }</style>
</head>
<body>
  <div id="swagger-ui"></div>
  <script src="/swagger-ui/swagger-ui-bundle.js"></script>
  <script src="/swagger-ui/swagger-ui-standalone-preset.js"></script>
  <script src="/docs-config.js?page=${config}"></script>
</body>
</html>
`;
}

function configScript(which) {
  const common = {
    dom_id: '#swagger-ui',
    deepLinking: true,
    filter: true,
    displayRequestDuration: true,
    persistAuthorization: false,
    queryConfigEnabled: true,
    layout: 'StandaloneLayout',
  };
  const config = which === 'explore'
    ? { ...common, url: '/openapi/library.json' }
    : { ...common, urls: [{ name: 'Library API', url: '/openapi/library.json' }, { name: 'Notes API', url: '/openapi/notes.json' }] };
  return `window.addEventListener('load', function () {
  window.ui = SwaggerUIBundle(Object.assign(${JSON.stringify(config)}, {
    presets: [SwaggerUIBundle.presets.apis, SwaggerUIStandalonePreset],
    plugins: [SwaggerUIBundle.plugins.DownloadUrl]
  }));
});
`;
}

const TYPES = { '.js': 'text/javascript', '.css': 'text/css', '.png': 'image/png', '.html': 'text/html', '.json': 'application/json', '.map': 'application/json' };

function serveFile(res, file, cache) {
  fs.readFile(file, (err, data) => {
    if (err) return problem(res, 404, 'Not Found', 'No such file.');
    res.writeHead(200, { 'Content-Type': TYPES[path.extname(file)] || 'application/octet-stream', 'Cache-Control': cache });
    res.end(data);
  });
}

// ---------------------------------------------------------------- server

const server = http.createServer(async (req, res) => {
  const url = new URL(req.url, 'http://localhost');
  const p = url.pathname;
  let m;
  try {
    if (p === '/health') {
      res.writeHead(200, { 'Content-Type': 'text/plain' });
      return res.end(`ok swagger-ui-dist ${DIST_VERSION}\n`);
    }
    if (req.method === 'GET' && (p === '/' || p === '/index.html')) {
      res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'no-store' });
      return res.end(page('main', 'Webship API docs demo'));
    }
    if (req.method === 'GET' && p === '/explore') {
      res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'no-store' });
      return res.end(page('explore', 'Webship API docs demo: explore'));
    }
    if (req.method === 'GET' && p === '/docs-config.js') {
      res.writeHead(200, { 'Content-Type': 'text/javascript', 'Cache-Control': 'no-store' });
      return res.end(configScript(url.searchParams.get('page')));
    }
    if (req.method === 'GET' && (m = /^\/swagger-ui\/([\w.-]+)$/.exec(p))) {
      return serveFile(res, path.join(DIST, m[1]), 'public, max-age=3600');
    }
    if (req.method === 'GET' && (m = /^\/openapi\/([\w-]+\.json)$/.exec(p))) {
      return serveFile(res, path.join(SPECS, m[1]), 'no-store');
    }
    if ((m = /^\/api\/(v1|v2)(\/.*)$/.exec(p))) return await library(req, res, url, m[1], m[2]);
    if ((m = /^\/notes-api\/(v1|v2)(\/.*)$/.exec(p))) return await notes(req, res, url, m[1], m[2]);
    return problem(res, 404, 'Not Found', `Nothing at ${p}.`);
  } catch (e) {
    if (!res.headersSent) problem(res, 400, 'Bad Request', String(e.message || e));
  }
});

server.listen(PORT, HOST, () => {
  console.log(`API docs demo (swagger-ui-dist ${DIST_VERSION}) on http://${HOST}:${PORT}`);
});

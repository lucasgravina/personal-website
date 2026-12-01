import {test} from 'node:test';
import assert from 'node:assert/strict';
import {handleSite} from '../worker/site-access.js';
import {createHash} from 'node:crypto';
const digest = value => createHash('sha256').update(value).digest('hex');
const resumeToken = 'a'.repeat(64), projectsToken = 'b'.repeat(64), setupToken = 'c'.repeat(64);
class Bucket {
  data = new Map(); counter = 0;
  async get(key) { const data = this.data.get(key); return data ? {etag: data.etag, body: data.body, json: async () => JSON.parse(data.body)} : null; }
  async put(key, body, options = {}) {
    const old = this.data.get(key);
    if (options.onlyIf?.etagDoesNotMatch === '*' && old) return null;
    if (options.onlyIf?.etagMatches && old?.etag !== options.onlyIf.etagMatches) return null;
    const data = {body, etag: String(++this.counter)}; this.data.set(key, data); return data;
  }
}
const env = () => ({BUCKET: new Bucket(), SITE_RESUME_SALT: 'r', SITE_PROJECTS_SALT: 'p', SITE_RESUME_VERIFIER: digest(resumeToken), SITE_PROJECTS_VERIFIER: digest(projectsToken), SITE_SETUP_VERIFIER: digest(setupToken)});
const req = (path, token = '', method = 'GET', body, origin = 'https://lucasgravina.com') => new Request('https://service.test/v1/site/' + path, {method, headers: {Origin: origin, ...(token ? {Authorization: 'Bearer ' + token} : {})}, ...(body !== undefined ? {body: typeof body === 'string' ? body : JSON.stringify(body)} : {})});
test('resume bytes and project directory require their own credential', async () => {
  const e = env(); await e.BUCKET.put('site/content/resume.pdf', 'private pdf');
  assert.equal((await handleSite(req('content/resume.pdf'), e)).status, 401);
  assert.equal((await handleSite(req('content/resume.pdf', projectsToken), e)).status, 401);
  assert.equal((await handleSite(req('projects', resumeToken), e)).status, 401);
  const pdf = await handleSite(req('content/resume.pdf', resumeToken), e);
  assert.equal(await pdf.text(), 'private pdf'); assert.equal(pdf.headers.get('Cache-Control'), 'private, no-store');
  assert.ok((await (await handleSite(req('projects', projectsToken), e)).json()).projects.some(p => p.path === '/pittsburgh/'));
});
test('direct Pittsburgh content cannot bypass the project gate', async () => {
  const e = env(); await e.BUCKET.put('site/content/pittsburgh.html', '<h1>Private data</h1>');
  assert.equal((await handleSite(req('content/pittsburgh.html'), e)).status, 401);
  assert.equal((await handleSite(req('content/pittsburgh.html', resumeToken), e)).status, 401);
  assert.equal(await (await handleSite(req('content/pittsburgh.html', projectsToken), e)).text(), '<h1>Private data</h1>');
});
test('private imports require the setup credential and cannot overwrite existing content', async () => {
  const e = env();
  assert.equal((await handleSite(req('setup/resume.pdf', projectsToken, 'PUT', 'file'), e)).status, 401);
  assert.equal((await handleSite(req('setup/resume.pdf', setupToken, 'PUT', 'file'), e)).status, 201);
  assert.equal((await handleSite(req('setup/resume.pdf', setupToken, 'PUT', 'different'), e)).status, 409);
  assert.equal(await new Response((await e.BUCKET.get('site/content/resume.pdf')).body).text(), 'file');
});
test('favorites are publicly readable; only authenticated edits persist and stale writes fail', async () => {
  const e = env(), item = {id: 'demo', title: 'A title', kind: 'movie', note: '', poster: '', link: ''};
  assert.deepEqual(await (await handleSite(req('favorites'), e)).json(), {items: [], revision: 0});
  assert.equal((await handleSite(req('favorites', '', 'POST', {items: [item], revision: 0}), e)).status, 401);
  assert.equal((await handleSite(req('favorites', projectsToken, 'POST', {items: [item], revision: 0}), e)).status, 200);
  assert.equal((await handleSite(req('favorites', projectsToken, 'POST', {items: [], revision: 0}), e)).status, 409);
  const data = await (await handleSite(req('favorites'), e)).json(); assert.equal(data.items[0].title, 'A title'); assert.equal(data.revision, 1);
});
test('unsafe links are rejected and failed edits leave the existing list intact', async () => {
  const e = env();
  const item = {id: 'demo', title: 'A title', kind: 'movie', note: '', poster: 'javascript:alert(1)', link: ''};
  assert.equal((await handleSite(req('favorites', projectsToken, 'POST', {items: [item], revision: 0}), e)).status, 400);
  assert.equal(e.BUCKET.data.has('site/favorites.json'), false);
});
test('attempts are limited, origins are restricted, and config never exposes verifiers', async () => {
  const e = env();
  for (let i = 0; i < 20; i++) assert.equal((await handleSite(req('projects', 'bad'), e)).status, 401);
  assert.equal((await handleSite(req('projects', 'bad'), e)).status, 429);
  assert.equal((await handleSite(req('favorites', '', 'GET', undefined, 'https://other.example'), e)).status, 403);
  assert.deepEqual(await (await handleSite(req('config?scope=resume'), e)).json(), {salt: 'r', iterations: 310000});
});

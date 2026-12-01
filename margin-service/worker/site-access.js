const ORIGINS = new Set(['https://lucasgravina.com', 'https://www.lucasgravina.com']);
const encoder = new TextEncoder();
const hex = data => [...new Uint8Array(data)].map(n => n.toString(16).padStart(2, '0')).join('');
const hash = async text => hex(await crypto.subtle.digest('SHA-256', encoder.encode(text)));
const RESOURCES = {
  'resume.pdf': {scope: 'resume', type: 'application/pdf', limit: 3_000_000},
  'resume.png': {scope: 'resume', type: 'image/png', limit: 5_000_000},
  'pittsburgh.html': {scope: 'projects', type: 'text/plain; charset=utf-8', limit: 15_000_000},
};
const PROJECTS = [
  {title: 'Who Owns Pittsburgh', path: '/pittsburgh/', description: 'Explore property ownership across Pittsburgh.'},
  {title: 'Margin', path: '/margin/', description: 'Articles, highlights, and notes.'},
  {title: 'Netflix', path: '/favorites/', description: 'My favorite films and shows.'},
  {title: 'TRIBE / fMRI', path: '/fmri/', description: 'The brain and media analysis demo.'},
  {title: 'Travels', path: '/map/', description: 'Places I have been.'},
];
function equal(a, b) {
  if (typeof a !== 'string' || typeof b !== 'string' || a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return diff === 0;
}
function headers(request) {
  const result = {
    'Cache-Control': 'private, no-store', 'X-Content-Type-Options': 'nosniff',
    'Referrer-Policy': 'no-referrer', 'Vary': 'Origin', 'X-Robots-Tag': 'noindex, nofollow',
  };
  const origin = request.headers.get('Origin');
  if (ORIGINS.has(origin)) Object.assign(result, {
    'Access-Control-Allow-Origin': origin,
    'Access-Control-Allow-Methods': 'GET, POST, PUT, OPTIONS',
    'Access-Control-Allow-Headers': 'Authorization, Content-Type',
    'Access-Control-Max-Age': '600',
  });
  return result;
}
function json(request, status, value) {
  return new Response(status === 204 ? null : JSON.stringify(value), {
    status, headers: {...headers(request), 'Content-Type': 'application/json; charset=utf-8'},
  });
}
function bearer(request) { return (request.headers.get('Authorization') || '').replace(/^Bearer /, ''); }
async function authenticate(request, env, scope) {
  const prefix = scope === 'resume' ? 'SITE_RESUME' : 'SITE_PROJECTS';
  if (!env[prefix + '_VERIFIER']) return 503;
  const ip = request.headers.get('CF-Connecting-IP') || 'unknown';
  const key = 'site/auth/' + scope + '/' + await hash(ip);
  const saved = await env.BUCKET.get(key);
  const attempt = saved ? await saved.json() : null;
  const now = Date.now();
  if (attempt?.until > now && attempt.count >= 20) return 429;
  const token = bearer(request);
  if (/^[a-f0-9]{64}$/.test(token) && equal(await hash(token), env[prefix + '_VERIFIER'])) return 200;
  const next = attempt?.until > now ? {...attempt, count: attempt.count + 1} : {count: 1, until: now + 900_000};
  await env.BUCKET.put(key, JSON.stringify(next));
  return 401;
}
function authError(request, status) {
  return json(request, status, {error: status === 429 ? 'Too many attempts. Try again in 15 minutes.' : status === 503 ? 'Password access is temporarily unavailable.' : 'Incorrect password.'});
}
function safeUrl(value) {
  if (!value) return '';
  try { const url = new URL(value); return url.protocol === 'https:' && !url.username && !url.password ? url.href : null; } catch { return null; }
}
function normalizeFavorite(item) {
  if (!item || typeof item.id !== 'string' || !/^[a-zA-Z0-9_-]{1,100}$/.test(item.id) || typeof item.title !== 'string' || !item.title.trim() || item.title.length > 200) return null;
  if (!['movie', 'show'].includes(item.kind)) return null;
  const poster = safeUrl(item.poster), link = safeUrl(item.link);
  if (poster === null || link === null || typeof item.note !== 'string' || item.note.length > 2000) return null;
  return {id: item.id, title: item.title.trim(), kind: item.kind, year: String(item.year || '').slice(0, 4), genre: String(item.genre || '').slice(0, 80), poster, link, note: item.note, featured: item.featured === true, addedAt: Number(item.addedAt) || Date.now()};
}
export async function handleSite(request, env) {
  try {
    const url = new URL(request.url), path = url.pathname.slice('/v1/site/'.length);
    const origin = request.headers.get('Origin');
    if (origin && !ORIGINS.has(origin)) return json(request, 403, {error: 'Origin not allowed.'});
    if (request.method === 'OPTIONS') return json(request, 204, null);
    if (!env.BUCKET) return json(request, 503, {error: 'Storage is unavailable.'});
    if (path === 'config' && request.method === 'GET') {
      const scope = url.searchParams.get('scope');
      if (!['resume', 'projects'].includes(scope)) return json(request, 400, {error: 'Unknown access scope.'});
      const prefix = scope === 'resume' ? 'SITE_RESUME' : 'SITE_PROJECTS';
      if (!env[prefix + '_SALT'] || !env[prefix + '_VERIFIER']) return authError(request, 503);
      return json(request, 200, {salt: env[prefix + '_SALT'], iterations: 310000});
    }
    // One-time, write-once import of the exact private resources. No public source URLs remain.
    if (path.startsWith('setup/')) {
      const id = path.slice(6), resource = RESOURCES[id];
      if (!resource) return json(request, 404, {error: 'Not found.'});
      if (request.method !== 'PUT') return json(request, 405, {error: 'Method not allowed.'});
      if (!env.SITE_SETUP_VERIFIER || !equal(await hash(bearer(request)), env.SITE_SETUP_VERIFIER)) return authError(request, 401);
      if (Number(request.headers.get('Content-Length') || 0) > resource.limit) return json(request, 413, {error: 'File is too large.'});
      const data = await request.arrayBuffer();
      if (data.byteLength > resource.limit || !data.byteLength) return json(request, 400, {error: 'Invalid file.'});
      const saved = await env.BUCKET.put('site/content/' + id, data, {onlyIf: {etagDoesNotMatch: '*'}, httpMetadata: {contentType: resource.type}});
      return json(request, saved ? 201 : 409, {ok: !!saved});
    }
    if (path === 'favorites' && request.method === 'GET') {
      const object = await env.BUCKET.get('site/favorites.json');
      return json(request, 200, object ? await object.json() : {items: [], revision: 0});
    }
    if (path === 'search' && request.method === 'GET') {
      const query = (url.searchParams.get('q') || '').trim();
      if (query.length < 2 || query.length > 120) return json(request, 400, {error: 'Enter a title to search.'});
      const auth = await authenticate(request, env, 'projects');
      if (auth !== 200) return authError(request, auth);
      const term = query.toLowerCase();
      const search = 'https://v3.sg.media-imdb.com/suggestion/' + encodeURIComponent(term[0]) + '/' + encodeURIComponent(term) + '.json';
      const response = await fetch(search, {headers: {'Accept': 'application/json'}, signal: AbortSignal.timeout(8000)});
      if (!response.ok) return json(request, 502, {error: 'Title search is temporarily unavailable. You can enter a title manually.'});
      const data = await response.json();
      const items = (data.d || []).filter(item => /^tt[0-9]+$/.test(item.id) && item.qid !== 'tvEpisode').map(item => ({
        id: item.id, title: item.l, kind: ['tvSeries', 'tvMiniSeries', 'tvSpecial'].includes(item.qid) ? 'show' : 'movie',
        year: String(item.y || ''), genre: '', poster: item.i?.imageUrl || '',
        link: 'https://www.imdb.com/title/' + item.id + '/', note: '', featured: false, addedAt: Date.now(),
      }));
      return json(request, 200, {items});
    }
    const resource = path.startsWith('content/') ? RESOURCES[path.slice(8)] : null;
    if (!resource && path !== 'projects' && path !== 'favorites') return json(request, 404, {error: 'Not found.'});
    if ((resource || path === 'projects') && request.method !== 'GET') return json(request, 405, {error: 'Method not allowed.'});
    if (path === 'favorites' && request.method !== 'POST') return json(request, 405, {error: 'Method not allowed.'});
    const auth = await authenticate(request, env, resource?.scope || 'projects');
    if (auth !== 200) return authError(request, auth);
    if (path === 'projects') return json(request, 200, {projects: PROJECTS});
    if (resource) {
      const object = await env.BUCKET.get('site/content/' + path.slice(8));
      if (!object) return json(request, 503, {error: 'This file is temporarily unavailable.'});
      return new Response(object.body, {headers: {...headers(request), 'Content-Type': resource.type, ...(resource.type === 'application/pdf' ? {'Content-Disposition': 'inline; filename="Lucas_Gravina_Resume.pdf"'} : {})}});
    }
    if (Number(request.headers.get('Content-Length') || 0) > 500_000) return json(request, 413, {error: 'The list is too large.'});
    const raw = await request.text();
    if (encoder.encode(raw).byteLength > 500_000) return json(request, 413, {error: 'The list is too large.'});
    let payload;
    try { payload = JSON.parse(raw); } catch { return json(request, 400, {error: 'Invalid list.'}); }
    if (!Array.isArray(payload.items) || payload.items.length > 500 || !Number.isInteger(payload.revision)) return json(request, 400, {error: 'Invalid list.'});
    const items = payload.items.map(normalizeFavorite);
    if (items.some(item => !item) || new Set(items.map(item => item.id)).size !== items.length) return json(request, 400, {error: 'Invalid film or show.'});
    const current = await env.BUCKET.get('site/favorites.json');
    const old = current ? await current.json() : {items: [], revision: 0};
    if (payload.revision !== old.revision) return json(request, 409, {error: 'This list changed in another tab. Reload before editing.'});
    const next = {items, revision: old.revision + 1};
    if (current) await env.BUCKET.put('site/favorites-history/' + current.etag + '.json', JSON.stringify(old));
    const saved = await env.BUCKET.put('site/favorites.json', JSON.stringify(next), {onlyIf: current ? {etagMatches: current.etag} : {etagDoesNotMatch: '*'}});
    return saved ? json(request, 200, next) : json(request, 409, {error: 'This list changed in another tab. Reload before editing.'});
  } catch { return json(request, 500, {error: 'Could not connect. Please try again.'}); }
}

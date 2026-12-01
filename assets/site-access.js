(() => {
  'use strict';
  const API = location.hostname === 'localhost' || location.hostname === '127.0.0.1' ? '/__site_api' : 'https://margin-cloud-lucas.lucasgravina180.chatgpt.site/v1/site';
  const tokens = new Map();
  const cache = new Map();
  // Keep the callout aimed at the full folder column at every desktop ratio.
  function positionFolderArrow() {
    const folders = document.querySelector('.folder-column');
    if (!folders) return;
    const group = folders.getBoundingClientRect();
    document.querySelectorAll('.folders-callout svg').forEach(svg => {
      if (!svg.getBoundingClientRect().width) return;
      const matrix = svg.getScreenCTM()?.inverse();
      if (!matrix) return;
      const point = (x, y) => new DOMPoint(x, y).matrixTransform(matrix);
      const target = point(group.right + 8, group.top + group.height / 2);
      const top = point(group.right + 5, group.top), bottom = point(group.right + 5, group.bottom);
      const isSide = svg.classList.contains('folder-arrow-side');
      const start = isSide ? {x: 116, y: 30} : {x: 24, y: 18};
      const paths = svg.querySelectorAll('path');
      paths[0].setAttribute('d', `M${start.x} ${start.y} C${start.x + 45} ${start.y + 100} ${target.x + 80} ${target.y - 20} ${target.x} ${target.y}`);
      paths[1].setAttribute('d', `M${target.x + 20} ${target.y - 12} L${target.x} ${target.y} L${target.x + 23} ${target.y + 9}`);
      let bracket = svg.querySelector('[data-folder-bracket]');
      if (!bracket) {
        bracket = document.createElementNS('http://www.w3.org/2000/svg', 'path');
        bracket.dataset.folderBracket = ''; bracket.setAttribute('fill', 'none'); bracket.setAttribute('stroke', 'currentColor');
        bracket.setAttribute('stroke-width', '2'); bracket.setAttribute('opacity', '.6'); bracket.setAttribute('stroke-linecap', 'round'); svg.append(bracket);
      }
      bracket.setAttribute('d', `M${top.x - 7} ${top.y} H${top.x} V${bottom.y} H${bottom.x - 7}`);
    });
  }
  positionFolderArrow();
  window.addEventListener('resize', positionFolderArrow, {passive: true});
  document.querySelector('.folders-callout')?.addEventListener('transitionend', positionFolderArrow);
  if (document.querySelector('.folder-column')) new ResizeObserver(positionFolderArrow).observe(document.querySelector('.folder-column'));
  let pending = null, resumeReady = false, resumePdf = '';
  const keyName = scope => 'lucas:access:' + scope;
  function getToken(scope) {
    try { return sessionStorage.getItem(keyName(scope)) || ''; } catch { return tokens.get(scope) || ''; }
  }
  function setToken(scope, token) {
    token ? tokens.set(scope, token) : tokens.delete(scope);
    try { token ? sessionStorage.setItem(keyName(scope), token) : sessionStorage.removeItem(keyName(scope)); } catch {}
  }
  function lockProjects() {
    setToken('projects', '');
    document.querySelectorAll('.protected-frame').forEach(frame => frame.remove());
    const intro = document.querySelector('.protected-intro');
    if (intro) intro.hidden = false;
    document.dispatchEvent(new Event('site-access:locked'));
  }
  async function request(path, scope, options = {}) {
    const response = await fetch(API + path, {cache: 'no-store', credentials: 'omit', ...options, headers: {...(scope && getToken(scope) ? {Authorization: 'Bearer ' + getToken(scope)} : {}), ...options.headers}});
    if (!response.ok) {
      const data = await response.json().catch(() => ({}));
      const error = new Error(data.error || 'Could not connect. Please try again.');
      error.status = response.status;
      if (response.status === 401 && scope) setToken(scope, '');
      throw error;
    }
    return response;
  }
  const dialog = document.createElement('dialog');
  dialog.className = 'access-dialog';
  dialog.setAttribute('aria-labelledby', 'access-title');
  dialog.innerHTML = `<button type="button" class="access-close" aria-label="Close password dialog">×</button><h2 id="access-title"></h2><p id="access-description"></p><form id="access-form"><label for="access-password">Password</label><input id="access-password" type="password" autocomplete="current-password" required aria-describedby="access-error"><p id="access-error" class="access-error" role="alert"></p><div class="access-actions"><button type="button" data-cancel>Cancel</button><button type="submit">Unlock</button></div></form><div id="access-content" hidden></div>`;
  document.body.append(dialog);
  const form = dialog.querySelector('form'), password = dialog.querySelector('input');
  const error = dialog.querySelector('#access-error'), content = dialog.querySelector('#access-content');
  const title = dialog.querySelector('h2'), description = dialog.querySelector('#access-description');
  function close() { dialog.close(); }
  dialog.querySelector('.access-close').addEventListener('click', close);
  dialog.querySelector('[data-cancel]').addEventListener('click', close);
  dialog.addEventListener('click', event => { if (event.target === dialog) { const r = dialog.getBoundingClientRect(); if (event.clientX < r.left || event.clientX > r.right || event.clientY < r.top || event.clientY > r.bottom) close(); } });
  dialog.addEventListener('close', () => { password.value = ''; pending?.resolve(false); pending = null; });
  async function derive(scope, value) {
    if (!cache.has(scope)) cache.set(scope, await (await request('/config?scope=' + scope)).json());
    const config = cache.get(scope);
    const key = await crypto.subtle.importKey('raw', new TextEncoder().encode(value), 'PBKDF2', false, ['deriveBits']);
    const bits = await crypto.subtle.deriveBits({name: 'PBKDF2', salt: new TextEncoder().encode(config.salt), iterations: config.iterations, hash: 'SHA-256'}, key, 256);
    return [...new Uint8Array(bits)].map(n => n.toString(16).padStart(2, '0')).join('');
  }
  form.addEventListener('submit', async event => {
    event.preventDefault();
    const action = pending;
    if (!action) return;
    const submit = form.querySelector('[type=submit]');
    submit.disabled = true; submit.textContent = 'Unlocking…'; error.textContent = '';
    try {
      const credential = await derive(action.scope, password.value);
      if (pending !== action) return;
      setToken(action.scope, credential);
      password.value = '';
      const result = await action.load();
      if (pending !== action) return;
      action.resolve(result); pending = null;
      if (action.directory) showDirectory(result); else close();
    } catch (failure) {
      if (pending === action) { error.textContent = failure.message || 'Could not connect. Please try again.'; password.focus(); }
    } finally { submit.disabled = false; submit.textContent = 'Unlock'; }
  });
  function prompt(scope, load, options = {}) {
    if (dialog.open) close();
    title.textContent = options.title || (scope === 'resume' ? 'Résumé' : 'Private projects');
    description.textContent = options.description || 'Enter the password to continue.';
    form.hidden = false; content.hidden = true; error.textContent = ''; password.value = '';
    return new Promise(resolve => {
      pending = {scope, load, resolve, directory: options.directory};
      dialog.showModal(); password.focus();
    });
  }
  async function unlock(scope, load, options = {}) {
    if (getToken(scope)) {
      try { return await load(); } catch (failure) { if (failure.status !== 401) throw failure; }
    }
    return prompt(scope, load, options);
  }
  function showDirectory(data) {
    title.textContent = 'Private projects'; description.textContent = 'A few things behind the scenes.';
    form.hidden = true; content.hidden = false; content.replaceChildren();
    const list = document.createElement('nav'); list.className = 'access-projects'; list.setAttribute('aria-label', 'Internal subsites');
    for (const project of data.projects) {
      const link = document.createElement('a'); link.href = project.path;
      const name = document.createElement('strong'); name.textContent = project.title;
      const detail = document.createElement('small'); detail.textContent = project.description;
      const path = document.createElement('code'); path.textContent = project.path;
      link.append(name, detail, path); list.append(link);
    }
    const lock = document.createElement('button'); lock.textContent = 'Lock projects';
    lock.addEventListener('click', () => { lockProjects(); close(); });
    content.append(list, lock);
    if (!dialog.open) dialog.showModal();
  }
  async function openDirectory() {
    try {
      const result = await unlock('projects', async () => (await request('/projects', 'projects')).json(), {directory: true});
      if (result) showDirectory(result);
    } catch (failure) { await prompt('projects', async () => (await request('/projects', 'projects')).json(), {directory: true, description: failure.message}); }
  }
  async function loadResume() {
    const responses = await Promise.all([request('/content/resume.pdf', 'resume'), request('/content/resume.png', 'resume')]);
    const [pdf, png] = await Promise.all(responses.map(response => response.blob()));
    resumePdf = URL.createObjectURL(pdf);
    const preview = URL.createObjectURL(png);
    document.querySelectorAll('[data-private-resume]').forEach(image => { image.src = preview; });
    resumeReady = true;
    return true;
  }
  async function unlockResume() {
    if (resumeReady) return true;
    try { return await unlock('resume', loadResume); }
    catch (failure) { return prompt('resume', loadResume, {description: failure.message}); }
  }
  document.querySelectorAll('[data-resume-download]').forEach(link => link.addEventListener('click', async event => {
    event.preventDefault();
    if (!(await unlockResume())) return;
    const download = document.createElement('a'); download.href = resumePdf; download.download = 'Lucas_Gravina_Resume.pdf';
    document.body.append(download); download.click(); download.remove();
  }));
  if (!document.body.hasAttribute('data-no-private-lock')) {
    const lock = document.createElement('button'); lock.type = 'button'; lock.className = 'private-lock'; lock.setAttribute('aria-label', 'Open private projects');
    lock.innerHTML = '<svg viewBox="0 0 20 20" aria-hidden="true"><rect x="4.5" y="8.5" width="11" height="8" rx="2"/><path d="M7 8.5V6a3 3 0 0 1 6 0v2.5M10 12v1.5"/></svg>';
    lock.addEventListener('click', openDirectory); document.body.append(lock);
  }
  async function unlockProjects() {
    return unlock('projects', async () => { await request('/projects', 'projects'); return true; }, {title: 'Edit favorites', description: 'Enter your private-projects password to edit your list.'});
  }
  window.SiteAccess = {request, unlockResume, unlockProjects, openDirectory, lockProjects};
  document.dispatchEvent(new Event('site-access:ready'));
  if (document.body.dataset.protectedPage === 'pittsburgh') {
    const loadPage = async () => {
      const html = await (await request('/content/pittsburgh.html', 'projects')).text();
      const frame = document.createElement('iframe'); frame.className = 'protected-frame'; frame.title = 'Who Owns Pittsburgh';
      frame.srcdoc = '<base href="/pittsburgh/">' + html;
      document.querySelector('.protected-intro').hidden = true; document.body.append(frame);
      return true;
    };
    const open = async () => { try { await unlock('projects', loadPage, {title: 'Private project'}); } catch (failure) { await prompt('projects', loadPage, {title: 'Private project', description: failure.message}); } };
    document.querySelector('[data-unlock-project]').addEventListener('click', open);
    open();
  }
})();

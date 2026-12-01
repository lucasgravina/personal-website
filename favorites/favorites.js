(() => {
  'use strict';
  const $ = id => document.getElementById(id);
  let state = {items: [], revision: 0}, editing = false, page = 0, current = null, selected = null, saving = false, loaded = false;
  const api = (...args) => window.SiteAccess.request(...args);
  const element = (tag, className, text) => { const el = document.createElement(tag); if (className) el.className = className; if (text) el.textContent = text; return el; };
  const metadata = item => [item.year, item.kind === 'movie' ? 'Film' : 'Series', item.genre].filter(Boolean).join(' · ');
  const status = (message, error = false) => { $('status').textContent = message; $('status').hidden = !message; $('status').classList.toggle('error', error); };
  function image(url, title, className = '') {
    const img = element('img', className); img.src = url; img.alt = title; img.decoding = 'async'; img.referrerPolicy = 'no-referrer';
    img.addEventListener('error', () => { img.hidden = true; if (img.previousElementSibling) img.previousElementSibling.hidden = false; });
    return img;
  }
  function setEditing(value) {
    editing = value;
    $('edit-list').hidden = value; $('lock-list').hidden = !value; $('add-title').hidden = !value;
    $('detail-edit').hidden = !value;
  }
  function showDetails(item) {
    current = item;
    $('detail-title').textContent = item.title; $('detail-meta').textContent = metadata(item);
    $('detail-note').textContent = item.note || '';
    $('detail-poster').hidden = !item.poster;
    if (item.poster) $('detail-poster').src = item.poster;
    $('detail-poster').alt = item.title + ' poster';
    $('detail-poster').onerror = () => { $('detail-poster').hidden = true; };
    $('detail-link').hidden = !item.link;
    if (item.link) {
      $('detail-link').href = item.link;
      $('detail-link').textContent = /(^|\.)imdb\.com$/.test(new URL(item.link).hostname) ? 'View on IMDb' : 'Watch / trailer';
    }
    $('detail-edit').hidden = !editing;
    $('details').showModal();
  }
  function card(item) {
    const button = element('button', 'movie-card'); button.type = 'button'; button.setAttribute('aria-label', 'View ' + item.title);
    const poster = element('div', 'poster'), fallback = element('span', 'fallback', item.title); poster.append(fallback);
    if (item.poster) { fallback.hidden = true; poster.append(image(item.poster, item.title + ' poster')); }
    const info = element('span', 'card-info');
    info.append(element('span', 'card-title', item.title), element('span', 'card-meta', metadata(item)), element('span', 'card-more', 'More info'));
    poster.append(info); button.append(poster);
    button.addEventListener('click', () => showDetails(item));
    return button;
  }
  function render() {
    const pageCount = Math.max(1, Math.ceil(state.items.length / 4));
    page = Math.min(page, pageCount - 1);
    $('rows').replaceChildren(...state.items.slice(page * 4, page * 4 + 4).map(card));
    $('rows').hidden = !state.items.length;
    $('empty').hidden = !loaded || !!state.items.length;
    $('pages').hidden = pageCount <= 1;
    document.body.classList.toggle('has-pages', pageCount > 1);
    $('page-number').textContent = (page + 1) + ' / ' + pageCount;
    $('previous-page').disabled = page === 0;
    $('next-page').disabled = page === pageCount - 1;
  }
  async function load() {
    status('Loading my list…');
    try { state = await (await api('/favorites')).json(); loaded = true; status(''); render(); }
    catch (error) {
      status('Could not load the collection. ' + error.message, true);
      const retry = element('button', 'secondary', 'Try again'); retry.addEventListener('click', load); $('status').append(document.createTextNode(' '), retry);
    }
  }
  async function unlockEditor(add = false) {
    if (!loaded) { await load(); if (!loaded) return; }
    try { if (editing || await window.SiteAccess.unlockProjects()) { setEditing(true); if (add) openEditor(); } }
    catch (error) { status(error.message, true); }
  }
  function fillForm(item) {
    selected = {...item};
    $('favorite-title').value = item.title || ''; $('favorite-kind').value = item.kind || 'movie';
    $('favorite-year').value = item.year || ''; $('favorite-note').value = item.note || '';
    $('favorite-poster').value = item.poster || ''; $('favorite-link').value = item.link || '';
  }
  function openEditor(item) {
    if (!editing) return;
    $('details').close(); $('favorite-form').reset(); $('search-form').reset();
    $('search-results').replaceChildren(); $('search-status').textContent = ''; $('save-status').textContent = '';
    fillForm(item || {id: 'manual-' + crypto.randomUUID(), kind: 'movie', addedAt: Date.now()});
    $('editor-title').textContent = item ? 'Edit favorite' : 'Add to my list';
    $('remove-title').hidden = !item;
    $('search-form').hidden = !!item; $('favorite-form').querySelector('.manual-note').hidden = !!item;
    $('editor').showModal();
    (item ? $('favorite-title') : $('catalog-search')).focus();
  }
  async function saveItems(items) {
    if (saving) return false;
    saving = true;
    const buttons = $('editor').querySelectorAll('button'); buttons.forEach(button => { button.disabled = true; });
    $('save-status').textContent = 'Saving…';
    try {
      state = await (await api('/favorites', 'projects', {method: 'POST', headers: {'Content-Type': 'application/json'}, body: JSON.stringify({items, revision: state.revision})})).json();
      render(); $('editor').close(); status(''); return true;
    } catch (error) { $('save-status').textContent = error.message; if (error.status === 401) setEditing(false); return false; }
    finally { saving = false; buttons.forEach(button => { button.disabled = false; }); }
  }
  $('favorite-form').addEventListener('submit', async event => {
    event.preventDefault();
    const item = {...selected, title: $('favorite-title').value.trim(), kind: $('favorite-kind').value, year: $('favorite-year').value, note: $('favorite-note').value.trim(), poster: $('favorite-poster').value.trim(), link: $('favorite-link').value.trim(), featured: false};
    if (!item.title) return;
    for (const key of ['poster', 'link']) if (item[key]) {
      try { const url = new URL(item[key]); if (url.protocol !== 'https:' || url.username || url.password) throw new Error(); }
      catch { $('save-status').textContent = 'Use an https:// URL for the poster and link.'; return; }
    }
    const index = state.items.findIndex(existing => existing.id === item.id);
    const next = state.items.map(existing => ({...existing}));
    if (index >= 0) next[index] = item; else { next.push(item); page = Math.floor((next.length - 1) / 4); }
    await saveItems(next);
  });
  $('remove-title').addEventListener('click', async () => { if (selected) await saveItems(state.items.filter(item => item.id !== selected.id)); });
  $('search-form').addEventListener('submit', async event => {
    event.preventDefault(); const query = $('catalog-search').value.trim(); if (query.length < 2) return;
    const button = $('search-form').querySelector('button'); button.disabled = true;
    $('search-results').replaceChildren(); $('search-status').textContent = 'Finding titles…';
    try {
      const {items} = await (await api('/search?q=' + encodeURIComponent(query), 'projects')).json();
      $('search-status').textContent = items.length ? 'Choose a title to fill in its details.' : 'No results. You can enter the title below.';
      items.forEach(item => {
        const result = element('button', 'search-result'); result.type = 'button';
        const text = element('span', '', item.title); text.append(element('small', '', metadata(item)));
        result.append(image(item.poster, ''), text);
        result.addEventListener('click', () => {
          const existing = state.items.find(value => value.id === item.id);
          fillForm(existing || item); $('remove-title').hidden = !existing;
          $('search-results').replaceChildren(); $('search-status').textContent = existing ? 'This title is already on your list. You can update it below.' : 'Selected. Add a note, then save.';
          $('favorite-note').focus();
        });
        $('search-results').append(result);
      });
    } catch (error) { $('search-status').textContent = 'Search is unavailable. You can add the title manually below. ' + error.message; }
    finally { button.disabled = false; }
  });
  $('edit-list').addEventListener('click', () => unlockEditor());
  $('lock-list').addEventListener('click', () => { window.SiteAccess.lockProjects(); setEditing(false); status(''); });
  window.addEventListener('storage', event => { if (event.key === 'lucas:access:projects' && !event.newValue) setEditing(false); });
  document.addEventListener('site-access:locked', () => setEditing(false));
  $('add-title').addEventListener('click', () => openEditor());
  $('empty-add').addEventListener('click', () => unlockEditor(true));
  $('detail-edit').addEventListener('click', () => openEditor(current));
  $('previous-page').addEventListener('click', () => { page = Math.max(0, page - 1); render(); });
  $('next-page').addEventListener('click', () => { page++; render(); });
  document.querySelectorAll('.movie-dialog').forEach(dialog => {
    dialog.querySelector('[data-close]').addEventListener('click', () => dialog.close());
    dialog.addEventListener('click', event => { if (event.target === dialog) { const r = dialog.getBoundingClientRect(); if (event.clientX < r.left || event.clientX > r.right || event.clientY < r.top || event.clientY > r.bottom) dialog.close(); } });
  });
  if (window.SiteAccess) load(); else document.addEventListener('site-access:ready', load, {once: true});
})();

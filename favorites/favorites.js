(() => {
  'use strict';
  const $ = id => document.getElementById(id);
  let state = {items: [], revision: 0}, editing = false, filter = 'all', current = null, selected = null, saving = false, loaded = false;
  const api = (...args) => window.SiteAccess.request(...args);
  const element = (tag, className, text) => { const el = document.createElement(tag); if (className) el.className = className; if (text) el.textContent = text; return el; };
  const metadata = item => [item.year, item.kind === 'movie' ? 'Film' : 'Series', item.genre].filter(Boolean).join(' · ');
  const status = (message, error = false) => { $('status').textContent = message; $('status').classList.toggle('error', error); };
  function image(url, title, className = '') {
    const img = element('img', className); img.src = url; img.alt = title; img.loading = 'lazy'; img.referrerPolicy = 'no-referrer';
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
    poster.append(element('span', 'card-n', 'N'));
    button.append(poster, element('span', 'card-title', item.title), element('span', 'card-meta', metadata(item)));
    button.addEventListener('click', () => showDetails(item));
    return button;
  }
  function render() {
    const query = $('filter').value.trim().toLowerCase();
    const items = state.items.filter(item => (!query || [item.title, item.genre, item.note].join(' ').toLowerCase().includes(query)) && (filter === 'all' || item.kind === filter));
    $('rows').replaceChildren();
    for (const [kind, label] of [['movie', 'Films I love'], ['show', 'Series I love']]) {
      const subset = items.filter(item => item.kind === kind);
      if (!subset.length) continue;
      const shelf = element('section', 'shelf'), heading = element('h3', '', label), cards = element('div', 'cards');
      heading.append(element('span', '', String(subset.length)));
      subset.forEach(item => cards.append(card(item))); shelf.append(heading, cards); $('rows').append(shelf);
    }
    $('empty').hidden = !loaded || !!items.length;
    $('empty').querySelector('h3').textContent = state.items.length ? 'Nothing in this cut.' : 'The opening credits.';
    $('empty').querySelector('p').textContent = state.items.length ? 'Try another search or switch between films and series.' : 'No favorites here yet. A good collection starts with one great film.';
    $('empty-add').hidden = !!state.items.length;
    $('collection-title').textContent = filter === 'movie' ? 'Favorite films' : filter === 'show' ? 'Favorite series' : 'My favorites';
    const featured = state.items.find(item => item.featured) || state.items[0];
    $('hero-actions').replaceChildren();
    if (featured) {
      $('hero-title').textContent = featured.title;
      $('hero-copy').textContent = featured.note || 'One of the stories that stays with me.';
      $('hero-art').hidden = !featured.poster;
      $('hero').classList.toggle('has-art', !!featured.poster);
      if (featured.poster) { $('hero-art').src = featured.poster; $('hero-art').onerror = () => { $('hero-art').hidden = true; $('hero').classList.remove('has-art'); }; }
      const more = element('button', 'primary', 'More info'); more.addEventListener('click', () => showDetails(featured)); $('hero-actions').append(more);
    } else {
      $('hero-title').replaceChildren(document.createTextNode('My favorite'), document.createElement('br'), document.createTextNode('films & shows.'));
      $('hero-copy').textContent = 'The films and shows that stay with me.';
      $('hero-art').hidden = true; $('hero').classList.remove('has-art');
    }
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
    $('favorite-featured').checked = !!item.featured;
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
      render(); $('editor').close(); status('Saved.'); return true;
    } catch (error) { $('save-status').textContent = error.message; if (error.status === 401) setEditing(false); return false; }
    finally { saving = false; buttons.forEach(button => { button.disabled = false; }); }
  }
  $('favorite-form').addEventListener('submit', async event => {
    event.preventDefault();
    const item = {...selected, title: $('favorite-title').value.trim(), kind: $('favorite-kind').value, year: $('favorite-year').value, note: $('favorite-note').value.trim(), poster: $('favorite-poster').value.trim(), link: $('favorite-link').value.trim(), featured: $('favorite-featured').checked};
    if (!item.title) return;
    for (const key of ['poster', 'link']) if (item[key]) {
      try { const url = new URL(item[key]); if (url.protocol !== 'https:' || url.username || url.password) throw new Error(); }
      catch { $('save-status').textContent = 'Use an https:// URL for the poster and link.'; return; }
    }
    const index = state.items.findIndex(existing => existing.id === item.id);
    const next = state.items.map(existing => item.featured ? {...existing, featured: false} : {...existing});
    if (index >= 0) next[index] = item; else next.unshift(item);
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
  $('lock-list').addEventListener('click', () => { window.SiteAccess.lockProjects(); setEditing(false); status('Editing locked.'); });
  window.addEventListener('storage', event => { if (event.key === 'lucas:access:projects' && !event.newValue) setEditing(false); });
  document.addEventListener('site-access:locked', () => setEditing(false));
  $('add-title').addEventListener('click', () => openEditor());
  $('empty-add').addEventListener('click', () => unlockEditor(true));
  $('detail-edit').addEventListener('click', () => openEditor(current));
  $('filter').addEventListener('input', render);
  document.querySelectorAll('[data-filter]').forEach(button => button.addEventListener('click', () => {
    filter = button.dataset.filter;
    document.querySelectorAll('[data-filter]').forEach(item => item.classList.toggle('active', item === button)); render();
  }));
  document.querySelectorAll('.movie-dialog').forEach(dialog => {
    dialog.querySelector('[data-close]').addEventListener('click', () => dialog.close());
    dialog.addEventListener('click', event => { if (event.target === dialog) { const r = dialog.getBoundingClientRect(); if (event.clientX < r.left || event.clientX > r.right || event.clientY < r.top || event.clientY > r.bottom) dialog.close(); } });
  });
  if (window.SiteAccess) load(); else document.addEventListener('site-access:ready', load, {once: true});
})();

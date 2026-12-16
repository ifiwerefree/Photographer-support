/* Site search for Photographer Support.
 * The list of searchable posts and steps lives in search-index.js,
 * which tools/build_search_index.py builds from the pages. */
(function () {
  const index = window.SEARCH_INDEX || [];
  const toggle = document.querySelector('.search-toggle');
  const panel = document.getElementById('search-panel');
  const input = document.getElementById('search-input');
  const list = document.getElementById('search-results');
  const backdrop = document.querySelector('.search-backdrop');
  if (!toggle || !panel || !input || !list) return;

  const SUGGESTIONS = ['joystick', 'brakes', 'ping pong', 'stands', 'speed'];
  let results = [];
  let active = -1;

  const norm = s => (s || '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '')
    .replace(/centre/g, 'center').replace(/colour/g, 'color');
  const esc = s => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const reEsc = s => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

  // Pre-normalise every field once
  const docs = index.map(e => ({
    e,
    title: norm(e.title),
    meta: norm([e.label, e.section, e.post].join(' ')),
    tags: norm(e.tags),
    text: norm(e.text),
  }));

  function wordHit(field, term) {
    return new RegExp('(^|[^a-z0-9])' + reEsc(term)).test(field);
  }

  function search(q) {
    const nq = norm(q).trim();
    const terms = nq.split(/\s+/).filter(Boolean);
    if (!terms.length) return [];
    const out = [];
    for (const d of docs) {
      let score = 0;
      let ok = true;
      for (const t of terms) {
        let s = 0;
        if (wordHit(d.title, t)) s += 10;
        if (wordHit(d.meta, t)) s += 4;
        if (wordHit(d.tags, t)) s += 3;
        if (wordHit(d.text, t)) s += 2;
        else if (d.text.includes(t)) s += 1;
        if (!s) { ok = false; break; }
        score += s;
      }
      if (!ok) continue;
      if (terms.length > 1 && (d.title + ' ' + d.text).includes(nq)) score += 8;
      if (d.e.type === 'post') score += 1;
      out.push({ e: d.e, score });
    }
    return out.sort((a, b) => b.score - a.score).slice(0, 8).map(r => r.e);
  }

  // Wrap matching words in <mark>, working on the original (un-normalised) text
  function highlight(str, terms) {
    let html = esc(str);
    if (!terms.length) return html;
    const alts = terms.map(t => reEsc(esc(t)).replace(/center/g, 'cent(?:er|re)').replace(/color/g, 'colou?r'));
    return html.replace(new RegExp('(' + alts.join('|') + ')', 'gi'), '<mark>$1</mark>');
  }

  function snippet(text, terms) {
    if (!text) return '';
    const lower = norm(text);
    let at = -1;
    for (const t of terms) { at = lower.indexOf(t); if (at > -1) break; }
    if (at < 0) at = 0;
    let start = Math.max(0, at - 50);
    let end = Math.min(text.length, start + 150);
    // Snap to whole words
    if (start > 0) { const sp = text.indexOf(' ', start); if (sp > -1 && sp < at) start = sp + 1; }
    if (end < text.length) { const sp = text.lastIndexOf(' ', end); if (sp > at) end = sp; }
    return (start > 0 ? '… ' : '') + text.slice(start, end).trim() + (end < text.length ? ' …' : '');
  }

  function crumbs(e) {
    if (e.type === 'post') {
      const d = e.date ? new Date(e.date + 'T12:00:00') : null;
      return ['Post', d ? d.toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' }) : '']
        .filter(Boolean).join(' · ');
    }
    return [e.post, e.label || e.section].filter(Boolean).join(' · ');
  }

  function render(q) {
    const terms = norm(q).trim().split(/\s+/).filter(Boolean);
    results = search(q);
    active = results.length ? 0 : -1;
    if (!terms.length) {
      list.innerHTML = '<li class="search-hint">Try: ' + SUGGESTIONS.map(s =>
        `<button type="button" class="search-chip" data-q="${esc(s)}">${esc(s)}</button>`).join(' ') + '</li>';
      return;
    }
    if (!results.length) {
      list.innerHTML = `<li class="search-empty">No results for “${esc(q.trim())}”</li>`;
      return;
    }
    list.innerHTML = results.map((e, i) => `
      <li>
        <a class="search-result${i === active ? ' is-active' : ''}" href="${esc(e.url)}" data-i="${i}">
          <span class="search-crumb">${esc(crumbs(e))}</span>
          <span class="search-title">${highlight(e.title, terms)}</span>
          <span class="search-snippet">${highlight(snippet(e.text, terms), terms)}</span>
        </a>
      </li>`).join('');
  }

  function setActive(i) {
    const links = list.querySelectorAll('.search-result');
    if (!links.length) return;
    active = (i + links.length) % links.length;
    links.forEach((a, n) => a.classList.toggle('is-active', n === active));
    links[active].scrollIntoView({ block: 'nearest' });
  }

  function open() {
    // Fold the phone menu away if it's open
    document.getElementById('site-nav')?.classList.remove('open');
    const navBtn = document.querySelector('.nav-toggle');
    if (navBtn) { navBtn.classList.remove('open'); navBtn.setAttribute('aria-expanded', 'false'); }
    panel.hidden = false;
    if (backdrop) backdrop.hidden = false;
    toggle.setAttribute('aria-expanded', 'true');
    document.body.classList.add('search-open');
    render(input.value);
    input.focus();
  }

  function close() {
    panel.hidden = true;
    if (backdrop) backdrop.hidden = true;
    toggle.setAttribute('aria-expanded', 'false');
    document.body.classList.remove('search-open');
  }

  function go(url) {
    const [page, hash] = url.split('#');
    const here = location.pathname.split('/').pop() || 'index.html';
    if (page === here && hash) {
      const el = document.getElementById(hash);
      close();
      if (el) {
        history.replaceState(null, '', '#' + hash);
        el.scrollIntoView({ behavior: 'smooth', block: 'start' });
        el.classList.remove('search-flash');
        void el.offsetWidth;
        el.classList.add('search-flash');
      }
    } else {
      location.href = url;
    }
  }

  toggle.addEventListener('click', () => (panel.hidden ? open() : close()));
  if (backdrop) backdrop.addEventListener('click', close);
  input.addEventListener('input', () => render(input.value));

  input.addEventListener('keydown', ev => {
    if (ev.key === 'ArrowDown') { ev.preventDefault(); setActive(active + 1); }
    else if (ev.key === 'ArrowUp') { ev.preventDefault(); setActive(active - 1); }
    else if (ev.key === 'Enter' && active > -1 && results[active]) { ev.preventDefault(); go(results[active].url); }
  });

  list.addEventListener('click', ev => {
    const chip = ev.target.closest('.search-chip');
    if (chip) { input.value = chip.dataset.q; render(input.value); input.focus(); return; }
    const link = ev.target.closest('.search-result');
    if (link) { ev.preventDefault(); go(link.getAttribute('href')); }
  });

  document.addEventListener('keydown', ev => {
    const typing = /^(input|textarea|select)$/i.test(ev.target.tagName) || ev.target.isContentEditable;
    if (ev.key === 'Escape' && !panel.hidden) { close(); toggle.focus(); }
    else if ((ev.key === '/' && !typing) || (ev.key.toLowerCase() === 'k' && (ev.metaKey || ev.ctrlKey))) {
      ev.preventDefault();
      open();
    }
  });

  // Flash the target when arriving from a search result on another page
  if (location.hash) {
    const el = document.getElementById(location.hash.slice(1));
    if (el && el.matches('.step, .callout')) el.classList.add('search-flash');
  }
})();

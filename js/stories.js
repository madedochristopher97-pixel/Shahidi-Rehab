/**
 * Restora Centre for Recovery - the Stories page (stories.html, also served at /stories/<slug>)
 * Reading: a moving ring of paintings on wide screens, large cards to swipe on narrow ones, and a
 * full-screen reader. Writing: one question at a time in a pop-up. Stories come from /api/stories.
 */
(function () {
  'use strict';

  var CONTACT_PHONE = '+254 795 180 704';
  var reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  var preview = /[?&]preview-stories(=|&|$)/.test(window.location.search);

  function $(sel, box) { return (box || document).querySelector(sel); }
  function $$(sel, box) { return Array.prototype.slice.call((box || document).querySelectorAll(sel)); }
  function esc(s) {
    return String(s == null ? '' : s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&#39;');
  }
  function art(id, size) { return '/images/stories-' + encodeURIComponent(id) + '-' + size + '.webp'; }
  function store(key, value) { // JSON in localStorage, which can be missing or full
    try {
      if (value === undefined) return JSON.parse(localStorage.getItem(key));
      if (value === null) localStorage.removeItem(key); else localStorage.setItem(key, JSON.stringify(value));
    } catch (e) {}
    return null;
  }
  // Full-screen pop-ups: the page behind stays put while one is open
  function lock(on) {
    document.documentElement.classList.toggle('has-dialog', on);
    if (window.__lenis) window.__lenis[on ? 'stop' : 'start']();
  }

  /* ---------- What the paintings hold until there are enough stories ---------- */
  var PROMPTS = [
    { painting: 'red-boat', title: 'Where were you?', body: 'What was life like before things started to change?', cta: 'Answer this one', write: 'before' },
    { painting: 'gold-field', title: 'What was the turning point?', body: 'A moment, a person or a decision that changed something.', cta: 'Answer this one', write: 'turning' },
    { painting: 'pink-bloom', title: 'Where are you now?', body: 'What is different today, big or small?', cta: 'Answer this one', write: 'now' },
    { painting: 'shore', title: 'What would you tell someone on day one?', body: 'The thing you wish someone had told you.', cta: 'Answer this one', write: 'advice' },
    { painting: 'long-shadow', title: 'No name needed.', body: 'We do not ask who you are, and your story appears without a name.', cta: 'Start writing', write: 'sharedBy' },
    { painting: 'orange-bay', title: 'A few honest sentences are enough.', body: 'Answer one question or all four, in your own words.', cta: 'Start writing', write: 'sharedBy' },
    { painting: 'green-hill', title: 'Our team reads it first.', body: 'Nothing appears on the website until we have read and approved it, usually within a few days.', cta: 'Start writing', write: 'sharedBy' },
    { painting: 'dusk-field', title: 'You stay in control.', body: 'You get a private link that removes your story whenever you want.', cta: 'Start writing', write: 'sharedBy' },
    { painting: 'gold-field', title: 'For families and friends too.', body: 'If you stood beside someone in recovery, your side of it helps as well.', cta: 'Share what helped', write: 'sharedBy' },
    { painting: 'red-boat', title: 'Prefer to talk instead?', body: 'Call or WhatsApp ' + CONTACT_PHONE + ', any time of day or night.', cta: 'Call us', href: 'tel:+254795180704' }
  ];

  // Placeholder text only: nothing here describes a real or an invented person
  function sampleStories() {
    var ids = ['red-boat', 'gold-field', 'pink-bloom', 'long-shadow', 'orange-bay', 'green-hill', 'shore', 'dusk-field'];
    var lines = ['Sample line. A real person’s own words go here.', 'Sample line, a little longer, to show how a title of two or three rows sits on the page.', 'Sample short line.'];
    var para = 'This is placeholder text, not a real story. It is here to show how a long answer reads on this page: the size of the words, the space between the lines, and how far the eye travels before the next line begins. ';
    var labels = ['Where I was', 'The turning point', 'Where I am now', 'What I would tell someone on day one'];
    var out = [];
    for (var i = 0; i < 14; i++) {
      out.push({
        slug: 'sample-' + (i + 1), sample: true, sharedByLabel: ['Someone in recovery', 'A family member', 'A friend'][i % 3], language: 'en',
        painting: ids[i % ids.length], headline: lines[i % 3], excerpt: (para + para).slice(0, 380).replace(/\s\S*$/, '') + '...', minutes: 4,
        reactions: {}, parts: labels.map(function (l) { return { label: l, text: para + para + '\n\n' + para + '\n\n' + para + para }; })
      });
    }
    return out;
  }

  /* ---------- Reactions: one of each per visitor, no account ---------- */
  var REACTIONS = [
    { kind: 'hope', label: 'This gave me hope', icon: '<path d="M12 21v-8"/><path d="M12 13c0-4 3-6 7-6 0 4-3 6-7 6Z"/><path d="M12 15c0-3-2.5-5-6-5 0 3 2.5 5 6 5Z"/>' },
    { kind: 'metoo', label: 'Me too', icon: '<circle cx="9" cy="8" r="3.2"/><path d="M3.5 20c.6-3.4 2.8-5.4 5.5-5.4s4.9 2 5.5 5.4"/><circle cx="17" cy="9" r="2.6"/><path d="M15.6 14.8c2.4-.3 4.3 1.4 4.9 4.6"/>' },
    { kind: 'strength', label: 'Sending strength', icon: '<path d="M12 20s-7.5-4.4-7.5-10A4.5 4.5 0 0 1 12 7.3 4.5 4.5 0 0 1 19.5 10c0 5.6-7.5 10-7.5 10Z"/>' }
  ];
  var REACTED_KEY = 'restora-reacted';

  function reactionsHtml(s) {
    var mine = (store(REACTED_KEY) || {})[s.slug] || [];
    return '<div class="react" data-react="' + esc(s.slug) + '" role="group" aria-label="React to this story">' + REACTIONS.map(function (r) {
      return '<button type="button" class="react-btn" data-kind="' + r.kind + '" aria-pressed="' + (mine.indexOf(r.kind) !== -1) + '">' +
        '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' + r.icon + '</svg>' +
        '<span>' + r.label + '</span><span class="react-count">' + (s.reactions[r.kind] || 0) + '</span></button>';
    }).join('') + '</div>';
  }

  function react(btn) {
    if (btn.getAttribute('aria-pressed') === 'true') return;
    var slug = btn.closest('[data-react]').getAttribute('data-react');
    var kind = btn.getAttribute('data-kind');
    var countEl = $('.react-count', btn);
    var before = Number(countEl.textContent) || 0;
    var s = known[slug];
    function set(on, count) {
      btn.setAttribute('aria-pressed', on);
      countEl.textContent = count;
      if (s) s.reactions[kind] = count;
      var map = store(REACTED_KEY) || {};
      map[slug] = (map[slug] || []).filter(function (k) { return k !== kind; }).concat(on ? kind : []);
      store(REACTED_KEY, map);
    }
    btn.classList.add('just-reacted');
    if (s && s.sample) { btn.setAttribute('aria-pressed', 'true'); countEl.textContent = before + 1; return; }
    set(true, before + 1);
    fetch('/api/react', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ slug: slug, kind: kind }) })
      .then(function (r) { return r.ok ? r.json() : Promise.reject(r.status); })
      .then(function (d) { if (typeof d.count === 'number') set(true, d.count); })
      .catch(function () { set(false, before); });
  }

  /* ---------- Copy link ---------- */
  function copy(btn) {
    var url = btn.closest('[data-share]').getAttribute('data-url');
    var label = btn.getAttribute('data-label') || btn.textContent;
    btn.setAttribute('data-label', label);
    function done() {
      btn.textContent = 'Link copied';
      setTimeout(function () { btn.textContent = label; }, 2200);
    }
    // In-app browsers (WhatsApp, Instagram, Facebook) often block the clipboard, so fall back to showing the link
    function byHand() { window.prompt('Copy this link:', url); }
    if (navigator.clipboard && navigator.clipboard.writeText) navigator.clipboard.writeText(url).then(done, byHand); else byHand();
  }

  /* ---------- The stories, and the ring or row that holds them ---------- */
  var stories = [];        // in reading order
  var known = {};          // slug -> story; "parts" is there once the full text has been fetched
  var RING = 10;
  var DECK_STEP = 20;

  var stage = $('[data-ring]');
  var list = $('[data-ring-list]');
  var read = $('[data-ring-read]');
  var intro = $('[data-ring-intro]');
  var moreBtn = $('[data-ring-more]');
  var pauseBtn = $('[data-ring-pause]');
  var deckNav = $('[data-deck-nav]');
  var narrow = window.matchMedia('(max-width: 1023px)');
  var cards = [], active = null, first = 0, shown = 0;

  function byline(s) { return s.sharedByLabel + ', ' + s.minutes + ' min read'; }

  function cardHtml(item) {
    var isStory = !!item.slug;
    var title = isStory ? '“' + item.headline + '”' : item.title;
    var href = isStory ? (item.sample ? '#read' : '/stories/' + encodeURIComponent(item.slug)) : item.href || '#write';
    return '<li><a class="ring-card" href="' + esc(href) + '"' + (isStory ? ' data-slug="' + esc(item.slug) + '"' : '') + (item.write ? ' data-write="' + item.write + '"' : '') +
      (item.language === 'sw' ? ' lang="sw"' : '') + '>' +
      '<img src="' + art(item.painting, 320) + '" srcset="' + art(item.painting, 320) + ' 320w, ' + art(item.painting, 560) + ' 560w" sizes="(max-width: 1023px) 400px, 170px" alt="" width="320" height="569" loading="lazy" decoding="async" draggable="false">' +
      '<span class="ring-text">' + (isStory ? '<span class="ring-by">' + (item.featured ? 'Story of the week. ' : '') + esc(byline(item)) + '</span> ' : '') +
      '<span class="ring-title' + (title.length > 70 ? ' is-long' : '') + '">' + esc(title) + '</span> ' +
      '<span class="ring-body">' + esc(isStory ? item.excerpt : item.body) + '</span> ' +
      '<span class="ring-cta">' + esc(isStory ? 'Read the full story' : item.cta) + '</span></span></a></li>';
  }

  function render() {
    open(null);
    var items;
    if (stories.length < RING) {
      // The rest hold a question or a promise, starting with paintings no story here has taken
      var taken = stories.map(function (s) { return s.painting; });
      var free = PROMPTS.filter(function (p) { return taken.indexOf(p.painting) === -1; });
      items = stories.concat(free, PROMPTS.filter(function (p) { return free.indexOf(p) === -1; })).slice(0, RING);
    }
    else if (narrow.matches) items = stories.slice(0, shown = DECK_STEP);
    else { items = []; for (var i = 0; i < RING; i++) items.push(stories[(first + i) % stories.length]); }
    list.innerHTML = items.map(cardHtml).join('');
    cards = $$('.ring-card', list);
    moreBtn.hidden = stories.length <= RING;
    intro.textContent = !stories.length ? 'The first stories are not up yet. Until they are, each painting holds a question, or a promise, to help you tell yours.' :
      narrow.matches ? 'Swipe through, and tap one to read it all.' : 'Rest on a painting to stop and read. Click it for the full story.';
    if (preview) intro.textContent += ' These are samples for layout only, not real stories.';
    if (narrow.matches) { list.scrollLeft = 0; countDeck(); } else { measure(); place(); }
  }

  /* Ring: the paintings travel around an ellipse, evenly spaced, and stop while someone reads */
  var LAP = 110;                      // seconds for a full circle
  var path = [], turn = 0, speed = 0, last = 0, frame = 0;
  var spread = reduceMotion ? 1 : 0;  // 0 to 1 as the ring opens out the first time
  var paused = reduceMotion, visible = false, holding = false, holdTimer = 0;

  function measure() { // 80px at the top is kept clear for the floating menu bar (see .ring li in the CSS)
    var W = stage.clientWidth, H = stage.clientHeight - 80, ratio = 154 / 274, h = Math.min(280, H * 0.25), a, b, step;
    for (var n = 0; n < 3; n++) {
      a = Math.min(W / 2 - h * ratio / 2 - 24, 780); b = H / 2 - h / 2 - 12;
      step = Math.PI * (3 * (a + b) - Math.sqrt((3 * a + b) * (a + 3 * b))) / RING; // Ramanujan's ellipse perimeter
      h = Math.min(h, step * 0.86);   // so neighbours never touch
    }
    stage.style.setProperty('--card-h', h.toFixed(1) + 'px');
    stage.style.setProperty('--card-w', (h * ratio).toFixed(1) + 'px');
    // As many lines of the opening as fit between the paintings, under a title of up to three rows
    stage.style.setProperty('--lines', Math.max(2, Math.min(7, Math.floor((2 * b - h - 245) / 30))));
    // Equal steps along the curve, starting at the top
    var pts = [], len = 0, N = 720;
    for (var i = 0; i <= N; i++) {
      var t = i / N * Math.PI * 2 - Math.PI / 2, x = Math.cos(t) * a, y = Math.sin(t) * b;
      if (i) len += Math.hypot(x - pts[i - 1].x, y - pts[i - 1].y);
      pts.push({ x: x, y: y, at: len });
    }
    path = [];
    for (var j = 0, k = 0; j < 360; j++) { while (pts[k].at < len * j / 360) k++; path.push(pts[k]); }
  }
  function place() {
    if (!path.length) return;
    var e = 1 - Math.pow(1 - spread, 3);
    cards.forEach(function (card, i) {
      var u = (((i / RING + turn) % 1 + 1) % 1) * 360, p = path[Math.floor(u)], q = path[(Math.floor(u) + 1) % 360], f = u - Math.floor(u);
      var x = (p.x + (q.x - p.x) * f) * e, y = (p.y + (q.y - p.y) * f) * e;
      card.parentNode.style.transform = 'translate3d(' + x.toFixed(2) + 'px,' + y.toFixed(2) + 'px,0)';
      card.parentNode.style.opacity = e.toFixed(3);
    });
  }
  function moving() { return !paused && !holding && !active; }
  function tick(now) {
    var dt = Math.min(0.05, (now - last) / 1000); last = now;
    if (spread < 1) spread = Math.min(1, spread + dt / 1.4);
    speed += ((moving() ? 1 : 0) - speed) * Math.min(1, dt * (moving() ? 1.5 : 12));
    turn += speed * dt / LAP;
    place();
    frame = (moving() || speed > 0.002 || spread < 1) && running() ? requestAnimationFrame(tick) : 0;
  }
  function running() { return visible && !document.hidden && !narrow.matches && !document.documentElement.classList.contains('has-dialog'); }
  function wake() { if (!frame && running()) { last = performance.now(); frame = requestAnimationFrame(tick); } }

  // Hovering or focusing a painting opens it in the middle of the ring
  function open(card) {
    clearTimeout(holdTimer);
    if (card === active) return;
    if (active) active.classList.remove('is-active');
    active = card;
    stage.classList.toggle('has-active', !!card);
    if (!card) { wake(); return; }
    card.classList.add('is-active');
    read.innerHTML = '<div class="ring-page"' + (card.lang ? ' lang="' + card.lang + '"' : '') + '>' + $('.ring-text', card).innerHTML + '</div>';
    if (card.hasAttribute('data-slug')) full(card.getAttribute('data-slug')).catch(function () {}); // ready before the click
  }
  // Leaving a painting gives a moment to reach the text, or the next painting, before the ring moves on
  function letGo() { clearTimeout(holdTimer); holdTimer = setTimeout(function () { if (!list.contains(document.activeElement)) open(null); }, 700); }

  function wireRing() {
    var pressType = '', openAtPress = null;
    list.addEventListener('pointerover', function (e) { var c = e.target.closest('.ring-card'); if (c && e.pointerType === 'mouse' && !narrow.matches) open(c); });
    list.addEventListener('pointerout', function (e) { if (e.pointerType === 'mouse' && !narrow.matches && !list.contains(e.relatedTarget)) letGo(); });
    read.addEventListener('pointerenter', function () { clearTimeout(holdTimer); });
    read.addEventListener('pointerleave', function (e) { if (e.pointerType === 'mouse' && !narrow.matches) letGo(); });
    read.addEventListener('click', function () { if (active) active.click(); });
    list.addEventListener('focusin', function (e) { if (!narrow.matches) open(e.target.closest('.ring-card')); });
    list.addEventListener('focusout', function (e) { if (!narrow.matches && !list.contains(e.relatedTarget)) letGo(); });
    list.addEventListener('pointerdown', function (e) { pressType = e.pointerType; openAtPress = active; });
    list.addEventListener('click', function (e) {
      var card = e.target.closest('.ring-card');
      if (!card) return;
      // On a wide touch screen the first tap opens the painting in the middle, the second one the story
      if (!narrow.matches && e.detail > 0 && pressType === 'touch' && openAtPress !== card) { e.preventDefault(); e.stopPropagation(); open(card); }
    }, true);
    document.addEventListener('pointerdown', function (e) { if (!narrow.matches && active && !stage.contains(e.target)) { if (list.contains(document.activeElement)) document.activeElement.blur(); open(null); } });
    document.addEventListener('keydown', function (e) { if (e.key === 'Escape' && active && !narrow.matches) open(null); });

    function showPause() {
      pauseBtn.setAttribute('aria-label', paused ? 'Set the paintings moving' : 'Stop the paintings moving');
      pauseBtn.innerHTML = '<svg width="16" height="16" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">' + (paused ? '<path d="M7 4.5v15a1 1 0 0 0 1.5.86l12-7.5a1 1 0 0 0 0-1.72l-12-7.5A1 1 0 0 0 7 4.5z"/>' : '<rect x="6" y="5" width="4" height="14" rx="1"/><rect x="14" y="5" width="4" height="14" rx="1"/>') + '</svg>';
    }
    pauseBtn.addEventListener('click', function () { paused = !paused; showPause(); wake(); });
    showPause();
    moreBtn.addEventListener('click', function () { first = (first + RING) % stories.length; if (!reduceMotion) spread = 0.35; render(); wake(); });

    var resizeFrame = 0;
    window.addEventListener('resize', function () { cancelAnimationFrame(resizeFrame); resizeFrame = requestAnimationFrame(function () { if (!narrow.matches) { measure(); place(); } }); });
    narrow.addEventListener('change', render);
    document.addEventListener('visibilitychange', wake);
    new IntersectionObserver(function (entries) {
      visible = entries[entries.length - 1].isIntersecting;
      if (visible) { cards.forEach(function (c) { if (!narrow.matches) $('img', c).loading = 'eager'; }); wake(); }
    }, { rootMargin: '-80px 0px' }).observe(stage);

    list.addEventListener('scroll', function () { if (narrow.matches) countDeck(); }, { passive: true });
    $$('[data-deck]', deckNav).forEach(function (b) { b.addEventListener('click', function () {
      var c = cards[Math.max(0, Math.min(cards.length - 1, deckAt() + Number(b.getAttribute('data-deck'))))].parentNode;
      list.scrollTo({ left: c.offsetLeft - (list.clientWidth - c.offsetWidth) / 2, behavior: reduceMotion ? 'auto' : 'smooth' });
    }); });
  }

  /* Row of cards on phones and tablets */
  function deckAt() { return cards.length < 2 ? 0 : Math.max(0, Math.min(cards.length - 1, Math.round(list.scrollLeft / (cards[1].parentNode.offsetLeft - cards[0].parentNode.offsetLeft)))); }
  function countDeck() {
    var at = deckAt(), total = Math.max(stories.length, cards.length);
    $('[data-deck-count]').textContent = (at + 1) + ' of ' + total;
    $('[data-deck="-1"]').disabled = at === 0;
    $('[data-deck="1"]').disabled = at === total - 1;
    if (stories.length >= RING && at > cards.length - 6 && shown < stories.length) {
      list.insertAdjacentHTML('beforeend', stories.slice(shown, shown + DECK_STEP).map(cardHtml).join(''));
      shown += DECK_STEP;
      cards = $$('.ring-card', list);
    }
  }

  /* ---------- Reader ---------- */
  var reader = $('[data-reader]');
  var readerScroll = $('[data-reader-scroll]');
  var readerPage = $('[data-reader-page]');
  var progress = $('[data-reader-progress]');
  var home = '/stories' + (preview ? '?preview-stories' : '');
  var current = null, pushed = false;

  function full(slug) {
    var s = known[slug];
    if (s && s.parts) return Promise.resolve(s);
    return fetch('/api/stories?slug=' + encodeURIComponent(slug), { headers: { Accept: 'application/json' } })
      .then(function (r) { return r.ok ? r.json() : Promise.reject(r.status); })
      .then(function (d) { return (known[slug] = Object.assign(s || {}, d.story)); });
  }

  function neighbour(step) {
    var i = stories.findIndex(function (s) { return s.slug === current; });
    return i === -1 || stories.length < 2 ? null : stories[(i + step + stories.length) % stories.length];
  }

  function paint(s) {
    var next = neighbour(1);
    var url = window.location.origin + '/stories/' + encodeURIComponent(s.slug);
    var i = stories.findIndex(function (x) { return x.slug === s.slug; });
    $('[data-reader-count]').textContent = i === -1 || !next ? '' : (i + 1) + ' of ' + stories.length;
    if (!s.sample) document.title = '“' + s.headline + '” | Restora Centre for Recovery';
    $$('[data-step]', reader).forEach(function (b) { b.hidden = !next; });
    var img = $('[data-reader-art]');
    if (img.getAttribute('src') !== art(s.painting, 560)) img.src = art(s.painting, 560);
    readerPage.innerHTML =
      '<article' + (s.language === 'sw' ? ' lang="sw"' : '') + '>' +
      '<p class="reader-by">' + (s.sample ? 'Sample text, not a real story. ' : '') + esc(byline(s)) + (s.verified ? '. Checked by the Restora team' : '') + '</p>' +
      '<h2 id="readerTitle" tabindex="-1">“' + esc(s.headline) + '”</h2>' +
      (s.parts ? s.parts.map(function (p) {
        return '<section><h3>' + esc(p.label) + '</h3>' + p.text.split(/\n{2,}/).map(function (t) { return '<p>' + esc(t).replace(/\n/g, '<br>') + '</p>'; }).join('') + '</section>';
      }).join('') : '<p class="reader-wait" role="status">Opening the story...</p>') + '</article>' +
      (s.parts ? '<div class="reader-after"><p class="reader-ask">Let them know you were here.</p>' + reactionsHtml(s) +
        (s.sample ? '' : '<p class="reader-send" data-share data-url="' + esc(url) + '">Know someone who needs this? <a href="https://wa.me/?text=' + encodeURIComponent('A recovery story on Restora: ' + url) + '" target="_blank" rel="noopener">Send it on WhatsApp</a> or <button type="button" class="link-btn" data-copy>copy the link</button>.</p>') +
        (next ? '<button type="button" class="reader-next" data-step="1"><img src="' + art(next.painting, 320) + '" alt="" width="96" height="120"><span><span>Next story</span><strong>“' + esc(next.headline) + '”</strong></span></button>' : '') +
        '<p class="reader-write">Have one of your own? <button type="button" class="link-btn" data-write>Write your story</button></p>' +
        '<p class="reader-help"><strong>Struggling right now?</strong> Call or WhatsApp <a href="tel:+254795180704">' + CONTACT_PHONE + '</a>, any time of day or night.</p></div>' : '');
    showProgress();
  }

  function showProgress() {
    var room = readerScroll.scrollHeight - readerScroll.clientHeight;
    progress.style.transform = 'scaleX(' + (room > 0 ? Math.min(1, readerScroll.scrollTop / room) : 0) + ')';
  }

  // how: 'push' from the page, 'replace' when moving between stories, 'none' when the address is already right
  function openStory(slug, how) {
    current = slug;
    var s = known[slug];
    if (s) paint(s); else readerPage.innerHTML = '<p class="reader-wait" id="readerTitle" role="status">Opening the story...</p>';
    if (!reader.open) { reader.showModal(); lock(true); }
    readerScroll.scrollTop = 0;
    readerPage.classList.remove('is-in'); void readerPage.offsetWidth; readerPage.classList.add('is-in');
    if (!(s && s.sample)) {
      if (how === 'push') { history.pushState({ story: slug }, '', '/stories/' + slug); pushed = true; }
      if (how === 'replace') history.replaceState({ story: slug }, '', '/stories/' + slug);
    }
    readerScroll.focus({ preventScroll: true });
    if (s && s.parts) return;
    full(slug).then(function (got) { if (current === slug) paint(got); }).catch(function (status) {
      if (current !== slug) return;
      $('.reader-wait', readerPage).innerHTML = status === 404 ? 'This story is no longer on the site.' :
        'This story did not open. Please check your connection. <button type="button" class="link-btn" data-retry>Try again</button>';
    });
  }
  function closeStory() {
    if (!reader.open) return;
    if (pushed) history.back(); // popstate closes it, so the browser's Back button and Close do the same thing
    else { if (/^\/stories\/./.test(window.location.pathname)) history.replaceState(null, '', home); shut(); }
  }
  function shut() {
    var slug = current;
    current = null; pushed = false;
    document.title = 'Recovery stories | Restora Centre for Recovery';
    reader.close(); lock(writer.open); wake();
    var card = cards.filter(function (c) { return c.getAttribute('data-slug') === slug; })[0];
    if (card) card.focus({ preventScroll: true });
    if (narrow.matches && card) list.scrollLeft = card.parentNode.offsetLeft - (list.clientWidth - card.parentNode.offsetWidth) / 2;
    else open(null);
  }
  function step(by) { var s = neighbour(by); if (s) openStory(s.slug, 'replace'); }

  function wireReader() {
    reader.addEventListener('cancel', function (e) { e.preventDefault(); closeStory(); });
    $('[data-reader-close]').addEventListener('click', closeStory);
    readerScroll.addEventListener('scroll', showProgress, { passive: true });
    reader.addEventListener('click', function (e) {
      var b = e.target.closest('[data-step]');
      if (b) step(Number(b.getAttribute('data-step')));
      if (e.target.closest('[data-retry]')) openStory(current, 'none');
    });
    reader.addEventListener('keydown', function (e) {
      if (e.key === 'ArrowRight') step(1);
      if (e.key === 'ArrowLeft') step(-1);
    });
    // Swipe sideways for the next or previous story
    var x0 = null, y0 = 0;
    readerScroll.addEventListener('touchstart', function (e) { x0 = e.touches.length === 1 ? e.touches[0].clientX : null; y0 = e.touches[0].clientY; }, { passive: true });
    readerScroll.addEventListener('touchend', function (e) {
      if (x0 === null) return;
      var dx = e.changedTouches[0].clientX - x0, dy = e.changedTouches[0].clientY - y0;
      // Not from the very edge (that is the phone's own Back swipe), and not while selecting text
      if (Math.abs(dx) > 80 && Math.abs(dx) > 2.5 * Math.abs(dy) && x0 > 28 && x0 < window.innerWidth - 28 && !String(window.getSelection())) step(dx < 0 ? 1 : -1);
      x0 = null;
    });
    window.addEventListener('popstate', function () {
      var m = /^\/stories\/([a-z0-9-]+)$/.exec(window.location.pathname);
      if (m) { if (current !== m[1]) { openStory(m[1], 'none'); pushed = true; } } else if (reader.open) shut();
    });
  }

  /* ---------- Writer: one question at a time ---------- */
  var DRAFT_KEY = 'restora-story-draft';
  var MIN_STORY = 100;
  var QUESTIONS = ['before', 'turning', 'now', 'advice'];
  var writer = $('[data-writer]');
  var form = $('[data-write-form]');
  var steps = $$('[data-step-name]', form);
  var nextBtn = $('[data-write-next]');
  var errorBox = $('[data-write-error]');
  var at = 0, sending = false, sent = false, paintings = [];

  function radio(n) { var r = $('input[name="' + n + '"]:checked', form); return r ? r.value : ''; }
  function val(n) { return (form.elements[n].value || '').trim(); }
  function stepName() { return steps[at].getAttribute('data-step-name'); }
  function written() { return QUESTIONS.reduce(function (n, q) { return n + val(q).length; }, 0); }
  function error(text) { errorBox.className = 'form-feedback' + (text ? ' error' : ''); errorBox.textContent = text || ''; }

  function draft() {
    var d = { sharedBy: radio('sharedBy'), language: radio('language'), painting: radio('painting') };
    QUESTIONS.concat('headline', 'email').forEach(function (n) { d[n] = val(n); });
    return d;
  }
  function hasWords(d) { return QUESTIONS.concat('headline').some(function (q) { return d[q]; }); }
  function check(name, value) { var r = value && $('input[name="' + name + '"][value="' + String(value).replace(/[^a-z-]/g, '') + '"]', form); if (r) r.checked = true; }

  function refresh() {
    var others = radio('sharedBy') && radio('sharedBy') !== 'recovery';
    $$('legend[data-others]', form).forEach(function (l) {
      if (!l.hasAttribute('data-own')) l.setAttribute('data-own', l.textContent);
      l.textContent = l.getAttribute(others ? 'data-others' : 'data-own');
    });
    $$('.starters', form).forEach(function (s) { s.hidden = !!val(s.getAttribute('data-for')); });
    var line = val('headline');
    $('[data-cover-line]').textContent = line ? '“' + line + '”' : '';
    var src = art(radio('painting') || 'red-boat', 560), cover = $('[data-cover-art]');
    if (cover.getAttribute('src') !== src) cover.src = src;
    $('[data-write-kept]').hidden = sent || !hasWords(draft());
    var name = stepName(), q = QUESTIONS.indexOf(name);
    nextBtn.textContent = sending ? 'Sending...' : name === 'email' ? 'Send my story' : q !== -1 && !val(name) ? 'Skip this one' : 'Next';
    nextBtn.disabled = sending;
  }

  function show(i, focus) {
    at = i;
    steps.forEach(function (s, n) { s.hidden = n !== i; });
    var name = stepName(), q = QUESTIONS.indexOf(name);
    $('[data-write-count]').textContent = q !== -1 ? 'Question ' + (q + 1) + ' of 4' : i === 0 ? '' : name === 'headline' ? 'Nearly there' : 'Last step';
    $('[data-write-progress]').style.transform = 'scaleX(' + (i + 1) / steps.length + ')';
    $('[data-write-back]').hidden = i === 0;
    error('');
    if (name === 'email') review();
    refresh();
    $('[data-write-body]').scrollTop = 0;
    if (!focus) return;
    // On a phone, focusing the box would bring up the keyboard over the question before it is read
    var box = q !== -1 && window.matchMedia('(pointer: fine)').matches ? $('textarea', steps[i]) : $('legend', steps[i]);
    box.focus({ preventScroll: true });
  }

  function review() {
    $('[data-write-review]').innerHTML = steps.map(function (s, i) {
      var name = s.getAttribute('data-step-name');
      if (name === 'sharedBy' || name === 'email') return '';
      var text = val(name);
      return '<div><h3>' + esc(name === 'headline' ? 'Your story in one line' : $('legend', s).textContent) + '</h3>' +
        '<p' + (text ? '' : ' class="is-empty"') + '>' + esc(text || 'Skipped') + '</p>' +
        '<button type="button" class="link-btn" data-goto="' + i + '" aria-label="' + (text ? 'Change: ' : 'Answer: ') + esc(name === 'headline' ? 'your story in one line' : $('legend', s).textContent) + '">' + (text ? 'Change' : 'Answer') + '</button></div>';
    }).join('');
  }

  function fail(name, text) {
    var target = $('[name="' + name + '"]', form);
    var home = target && target.closest('[data-step-name]');
    if (home && steps.indexOf(home) !== at) show(steps.indexOf(home));
    error(text);
    if (target) { target.focus({ preventScroll: true }); target.scrollIntoView({ block: 'nearest' }); }
    return false;
  }
  function stepOk() {
    var name = stepName();
    if (name === 'sharedBy' && !radio('sharedBy')) return fail('sharedBy', 'Please choose who is telling this story.');
    if (name === 'advice' && written() < MIN_STORY) return fail('advice', 'Please write a few sentences for at least one question. Use Back to reach the others.');
    if (name === 'headline' && val('headline').length < 10) return fail('headline', 'Please write your story in one line, at least a few words.');
    if (name === 'headline' && !radio('painting')) return fail('painting', 'Please choose a painting.');
    if (name === 'email') {
      if (written() < MIN_STORY) return fail('before', 'Please write a few sentences for at least one question.');
      if (val('email') && !/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(val('email'))) return fail('email', 'Please check your email address, or leave it empty.');
      if (!form.elements.consentAge.checked) return fail('consentAge', 'Please confirm that you are 18 or older.');
      if (!form.elements.consentPublish.checked) return fail('consentPublish', 'Please tick the box to agree that we can publish your story.');
    }
    return true;
  }

  function send() {
    sending = true; error(''); refresh();
    var body = Object.assign(draft(), { consentAge: true, consentPublish: true, website: form.elements.website.value });
    fetch('/api/stories', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) })
      .then(function (r) { return r.json().catch(function () { return {}; }); })
      .then(function (d) {
        if (d.ok) return finish(d.removeUrl);
        if (d.error && d.error !== 'unavailable') return fail(d.field, d.error);
        throw new Error('unavailable');
      })
      .catch(function () { error('Sorry, your story did not send. Your words are kept on this device, so please try again in a moment, or WhatsApp us on ' + CONTACT_PHONE + '.'); })
      .then(function () { sending = false; refresh(); });
  }
  function finish(removeUrl) {
    clearTimeout(saveTimer); // a waiting save must not bring the sent story back
    store(DRAFT_KEY, null);
    form.reset(); sent = true;
    steps.forEach(function (s) { s.hidden = true; });
    var done = $('[data-write-done]');
    $('.writer-keep', done).hidden = !removeUrl;
    $('.writer-keep', done).setAttribute('data-url', removeUrl || '');
    done.hidden = false;
    writer.classList.add('is-done');
    done.focus();
  }

  var saveTimer = 0;
  function openWriter(name) {
    if (reader.open) { if (pushed) history.back(); else closeStory(); }
    if (sent) { sent = false; writer.classList.remove('is-done'); $('[data-write-done]').hidden = true; at = 0; }
    var i = steps.findIndex(function (s) { return s.getAttribute('data-step-name') === name; });
    // The first question always comes first: the wording of the others depends on it
    if (i > 0 && !radio('sharedBy')) { writer.setAttribute('data-then', i); i = 0; }
    if (!writer.open) writer.showModal();
    lock(true);
    show(i === -1 ? at : i, true);
  }

  function wireWriter() {
    var d = store(DRAFT_KEY) || {};
    QUESTIONS.concat('headline', 'email').forEach(function (n) { if (typeof d[n] === 'string') form.elements[n].value = d[n]; });
    check('sharedBy', d.sharedBy); check('language', d.language);
    fetch('/data/paintings.json').then(function (r) { return r.json(); }).then(function (l) {
      paintings = l;
      $('[data-paintings]').innerHTML = l.map(function (p) {
        return '<label class="painting"><input type="radio" name="painting" value="' + esc(p.id) + '"><img src="' + art(p.id, 320) + '" alt="' + esc(p.alt) + '" width="320" height="569" loading="lazy" decoding="async"></label>';
      }).join('');
      check('painting', d.painting || l[0].id);
      refresh();
    }).catch(function () {});

    form.addEventListener('input', function () {
      error(''); refresh();
      clearTimeout(saveTimer);
      saveTimer = setTimeout(function () { var now = draft(); store(DRAFT_KEY, hasWords(now) ? now : null); }, 400);
    });
    form.addEventListener('submit', function (e) {
      e.preventDefault();
      if (sending || sent || !stepOk()) return;
      if (stepName() === 'email') return send();
      var then = Number(writer.getAttribute('data-then'));
      writer.removeAttribute('data-then');
      show(at === 0 && then ? then : at + 1, true);
    });
    form.addEventListener('click', function (e) {
      var starter = e.target.closest('.starters button');
      if (starter) {
        var box = form.elements[starter.parentNode.getAttribute('data-for')];
        box.value = starter.textContent + ' ';
        box.focus();
        box.dispatchEvent(new Event('input', { bubbles: true }));
      }
      var go = e.target.closest('[data-goto]');
      if (go) show(Number(go.getAttribute('data-goto')), true);
    });
    $('[data-write-back]').addEventListener('click', function () { show(at - 1, true); });
    $('[data-write-close]').addEventListener('click', function () { writer.close(); });
    $('[data-write-clear]').addEventListener('click', function () {
      if (!window.confirm('Delete everything you have written here?')) return;
      clearTimeout(saveTimer); store(DRAFT_KEY, null);
      form.reset(); check('painting', paintings[0] && paintings[0].id);
      show(0, true);
    });
    writer.addEventListener('close', function () {
      lock(reader.open); wake();
      if (/^#write/.test(window.location.hash) || /[?&]write/.test(window.location.search)) history.replaceState(null, '', home);
    });
    window.addEventListener('hashchange', function () { if (window.location.hash === '#write') openWriter(); });
  }

  /* ---------- Speech bubbles beside the headline: typing dots until there are four stories to quote ---------- */
  function fillSays() {
    var says = $$('[data-says] .say');
    if (stories.length < says.length) return;
    says.forEach(function (b, i) {
      b.classList.add('is-said');
      $('.say-text', b).innerHTML = '<span>' + esc(stories[i].headline) + '</span>';
    });
  }

  /* ---------- Start ---------- */
  document.addEventListener('click', function (e) {
    var t = e.target.closest('[data-copy], .react-btn, [data-write], [data-slug]');
    if (!t || e.defaultPrevented) return;
    if (t.matches('[data-copy]')) return copy(t);
    if (t.matches('.react-btn')) return react(t);
    if (t.matches('[data-write]')) { e.preventDefault(); return openWriter(t.getAttribute('data-write')); }
    if (e.metaKey || e.ctrlKey || e.shiftKey || !known[t.getAttribute('data-slug')]) return; // new tab: a normal link
    e.preventDefault();
    openStory(t.getAttribute('data-slug'), 'push');
  });
  wireRing(); wireReader(); wireWriter();

  function fill(l) {
    stories = l.map(function (s) { return (known[s.slug] = Object.assign(s, known[s.slug])); });
    render(); fillSays();
    if (current && known[current]) paint(known[current]);
    if (window.ScrollTrigger) window.ScrollTrigger.refresh();
  }

  var opened = $('[data-story]'); // put here by api/story.js at /stories/<slug>
  if (opened) { var s = JSON.parse(opened.textContent); known[s.slug] = s; openStory(s.slug, 'none'); }
  if (/[?&]missing=1/.test(window.location.search)) $('[data-missing]').hidden = false;
  if (window.location.hash === '#write' || /[?&]write/.test(window.location.search)) openWriter();

  // /stories?preview-stories shows the layout with labelled samples. Visitors never see them.
  if (preview) fill(sampleStories());
  else {
    render();
    fetch('/api/stories', { headers: { Accept: 'application/json' } })
      .then(function (r) { return r.ok ? r.json() : null; })
      .then(function (d) { if (d && d.stories.length) fill(d.stories); })
      .catch(function () {});
  }
})();

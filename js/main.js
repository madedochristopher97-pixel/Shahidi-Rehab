/**
 * Restora Centre for Recovery - site scripts
 * Header state, mobile drawer, enquiry forms, Lenis smooth scroll, GSAP reveals.
 * Motion is progressive: with no JS, no GSAP or reduced-motion, everything shows immediately.
 */
(function () {
  'use strict';

  // Shown and linked across the site; people email the Gmail inbox directly.
  var CONTACT_EMAIL = 'restoracentreforrecovery@gmail.com';
  var CONTACT_PHONE = '+254 795 180 704';
  // Form enquiries are delivered via FormSubmit (no account): the first
  // submission sends a one-time activation email to FORM_INBOX, and nothing is delivered until it is clicked.
  var FORM_INBOX = 'restoracentreforrecovery@gmail.com';
  var FORMSPREE_ENDPOINT = 'https://formsubmit.co/ajax/' + FORM_INBOX;
  var reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  var lenis = null;

  /* ---------- Header: solid once the page has scrolled ---------- */
  function initHeader() {
    var header = document.querySelector('.site-header');
    if (!header) return;
    var update = function () {
      header.classList.toggle('is-solid', window.scrollY > 24 || !header.classList.contains('over-hero'));
    };
    window.addEventListener('scroll', update, { passive: true });
    update();
  }

  /* ---------- Mobile drawer ---------- */
  function initDrawer() {
    var toggle = document.querySelector('.menu-toggle');
    var drawer = document.querySelector('.drawer');
    var overlay = document.querySelector('.drawer-overlay');
    var close = document.querySelector('.drawer-close');
    if (!toggle || !drawer || !overlay) return;

    function setOpen(open) {
      drawer.classList.toggle('open', open);
      overlay.classList.toggle('open', open);
      toggle.setAttribute('aria-expanded', String(open));
      document.body.style.overflow = open ? 'hidden' : '';
      if (lenis) open ? lenis.stop() : lenis.start();
      if (open && close) close.focus(); else if (!open) toggle.focus({ preventScroll: true });
    }

    toggle.addEventListener('click', function () { setOpen(true); });
    if (close) close.addEventListener('click', function () { setOpen(false); });
    overlay.addEventListener('click', function () { setOpen(false); });
    drawer.querySelectorAll('a').forEach(function (a) { a.addEventListener('click', function () { if (drawer.classList.contains('open')) setOpen(false); }); });
    document.addEventListener('keydown', function (e) {
      if (e.key === 'Escape' && drawer.classList.contains('open')) setOpen(false);
    });
  }

  /* ---------- Enquiry forms (no backend: hand the message to the visitor's email app) ---------- */
  function initForms() {
    document.querySelectorAll('form[data-enquiry]').forEach(function (form) {
      var feedback = form.querySelector('.form-feedback');
      var button = form.querySelector('button[type="submit"]');
      var label = button ? button.textContent : '';

      function show(type, text) { feedback.className = 'form-feedback ' + type; feedback.textContent = text; }

      form.addEventListener('submit', function (e) {
        e.preventDefault();
        var name = (form.elements.fullName.value || '').trim();
        var contact = (form.elements.contact.value || '').trim();
        var who = form.elements.whoFor ? form.elements.whoFor.value : '';
        var message = form.elements.message ? (form.elements.message.value || '').trim() : '';

        if (form.elements._gotcha && form.elements._gotcha.value) return; // spam trap

        if (!name || !contact) {
          show('error', 'Please add your name and a phone number or email so we can reply.');
          (!name ? form.elements.fullName : form.elements.contact).focus();
          return;
        }

        var fallback = 'call ' + CONTACT_PHONE + ' or write to ' + CONTACT_EMAIL + '.';

        // No Formspree endpoint set yet: open the visitor's email app instead
        if (!FORMSPREE_ENDPOINT) {
          var body = 'Name: ' + name + '\nPhone or email: ' + contact + (who ? '\nEnquiry for: ' + who : '') + '\n\n' + message;
          show('success', 'Your email app should open with your message ready to send. If it does not, ' + fallback);
          window.location.href = 'mailto:' + CONTACT_EMAIL + '?subject=' + encodeURIComponent('Enquiry from ' + name) + '&body=' + encodeURIComponent(body);
          return;
        }

        var data = new FormData(form);
        data.append('_subject', 'Website enquiry from ' + name);
        data.append('_template', 'table');
        if (/^\S+@\S+\.\S+$/.test(contact)) data.append('email', contact);

        if (button) { button.disabled = true; button.textContent = 'Sending...'; }
        feedback.className = 'form-feedback';
        feedback.textContent = '';
        fetch(FORMSPREE_ENDPOINT, { method: 'POST', body: data, headers: { Accept: 'application/json' } })
          .then(function (res) {
            return res.json().catch(function () { return {}; }).then(function (body) { return { ok: res.ok, body: body }; });
          })
          .then(function (r) {
            // FormSubmit answers 200 even when it has not delivered the message (for example while
            // the form still needs activating), so trust its success flag, not just the status code
            if (!r.ok || String(r.body.success) !== 'true') throw new Error(r.body.message || 'not delivered');
            form.reset();
            show('success', 'Thank you, ' + name + '. We have your message and will reply privately. If it is urgent, please ' + fallback);
          })
          .catch(function () {
            show('error', 'Sorry, your message did not send. Please ' + fallback);
          })
          .then(function () { if (button) { button.disabled = false; button.textContent = label; } });
      });
    });
  }

  /* ---------- Recovery stories: shared helpers ----------
     Stories come from /api/stories (api/stories.js). Every story there has been approved by the team. */
  var REACTIONS = [
    { kind: 'hope', label: 'This gave me hope', icon: '<path d="M12 21v-8"/><path d="M12 13c0-4 3-6 7-6 0 4-3 6-7 6Z"/><path d="M12 15c0-3-2.5-5-6-5 0 3 2.5 5 6 5Z"/>' },
    { kind: 'metoo', label: 'Me too', icon: '<circle cx="9" cy="8" r="3.2"/><path d="M3.5 20c.6-3.4 2.8-5.4 5.5-5.4s4.9 2 5.5 5.4"/><circle cx="17" cy="9" r="2.6"/><path d="M15.6 14.8c2.4-.3 4.3 1.4 4.9 4.6"/>' },
    { kind: 'strength', label: 'Sending strength', icon: '<path d="M12 20s-7.5-4.4-7.5-10A4.5 4.5 0 0 1 12 7.3 4.5 4.5 0 0 1 19.5 10c0 5.6-7.5 10-7.5 10Z"/>' }
  ];
  var REACTED_KEY = 'restora-reacted';

  function esc(s) {
    return String(s == null ? '' : s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&#39;');
  }
  function storyUrl(slug) { return '/stories/' + encodeURIComponent(slug); }
  function initialsOf(name) {
    if (!name || name === 'Anonymous') return '';
    return name.replace(/\./g, '').split(/\s+/).filter(Boolean).slice(0, 2).map(function (p) { return p.charAt(0).toUpperCase(); }).join('');
  }
  function toneOf(slug) {
    var h = 0;
    for (var i = 0; i < slug.length; i++) h = (h * 31 + slug.charCodeAt(i)) >>> 0;
    return 'tone-' + (h % 4);
  }
  function monogram(s, cls) {
    var ini = initialsOf(s.name);
    return '<span class="' + cls + ' tale-mono ' + toneOf(s.slug) + '" aria-hidden="true">' +
      (ini ? '<span>' + esc(ini) + '</span>' : '<svg viewBox="0 0 24 24" width="40" height="40" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round">' + REACTIONS[0].icon + '</svg>') + '</span>';
  }
  function reactedMap() { try { return JSON.parse(localStorage.getItem(REACTED_KEY)) || {}; } catch (e) { return {}; } }
  function reactionsHtml(s, compact) {
    var mine = reactedMap()[s.slug] || [];
    return '<div class="react' + (compact ? ' react--compact' : '') + '" data-react="' + esc(s.slug) + '" role="group" aria-label="React to this story">' +
      REACTIONS.map(function (r) {
        var on = mine.indexOf(r.kind) !== -1;
        return '<button type="button" class="react-btn" data-kind="' + r.kind + '" aria-pressed="' + on + '"' + (compact ? ' aria-label="' + r.label + '"' : '') + '>' +
          '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' + r.icon + '</svg>' +
          (compact ? '' : '<span class="react-label">' + r.label + '</span>') +
          '<span class="react-count">' + ((s.reactions && s.reactions[r.kind]) || 0) + '</span></button>';
      }).join('') + '</div>';
  }

  /* ---------- Reactions (hub cards, story pages): one of each per visitor, no account ---------- */
  function initReactions() {
    // Server-rendered story pages: mark what this visitor already reacted with
    var mine = reactedMap();
    document.querySelectorAll('[data-react]').forEach(function (group) {
      (mine[group.getAttribute('data-react')] || []).forEach(function (k) {
        var b = group.querySelector('[data-kind="' + k + '"]');
        if (b) b.setAttribute('aria-pressed', 'true');
      });
    });
    document.addEventListener('click', function (e) {
      var btn = e.target.closest('.react-btn');
      if (!btn || btn.getAttribute('aria-pressed') === 'true' || btn.disabled) return;
      var group = btn.closest('[data-react]');
      var slug = group.getAttribute('data-react');
      var kind = btn.getAttribute('data-kind');
      var countEl = btn.querySelector('.react-count');
      var before = Number(countEl.textContent) || 0;
      btn.setAttribute('aria-pressed', 'true');
      btn.classList.add('just-reacted');
      countEl.textContent = before + 1;
      var map = reactedMap();
      map[slug] = (map[slug] || []).concat(kind);
      try { localStorage.setItem(REACTED_KEY, JSON.stringify(map)); } catch (err) {}
      fetch('/api/react', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ slug: slug, kind: kind }) })
        .then(function (r) { return r.ok ? r.json() : Promise.reject(r.status); })
        .then(function (d) { if (typeof d.count === 'number') countEl.textContent = d.count; })
        .catch(function () {
          btn.setAttribute('aria-pressed', 'false');
          countEl.textContent = before;
          var m = reactedMap();
          m[slug] = (m[slug] || []).filter(function (k) { return k !== kind; });
          try { localStorage.setItem(REACTED_KEY, JSON.stringify(m)); } catch (err) {}
        });
    });
  }

  /* ---------- Share buttons: copy link (WhatsApp, Facebook and X are plain links) ---------- */
  function initShare() {
    document.addEventListener('click', function (e) {
      var btn = e.target.closest('[data-copy]');
      if (!btn) return;
      var box = btn.closest('[data-share]');
      var url = (box && box.getAttribute('data-url')) || window.location.href;
      var done = function () {
        var label = btn.getAttribute('data-label') || btn.textContent;
        btn.setAttribute('data-label', label);
        btn.textContent = 'Link copied';
        setTimeout(function () { btn.textContent = label; }, 2200);
      };
      // In-app browsers (WhatsApp, Instagram, Facebook) often block the clipboard API, so fall back to
      // the older copy command, and only then show the link to copy by hand
      var legacy = function () {
        var ta = document.createElement('textarea');
        ta.value = url; ta.setAttribute('readonly', ''); ta.style.position = 'fixed'; ta.style.opacity = '0';
        document.body.appendChild(ta); ta.select();
        var ok = false;
        try { ok = document.execCommand('copy'); } catch (err) {}
        document.body.removeChild(ta);
        if (ok) done(); else { try { window.prompt('Copy this link:', url); } catch (err) {} }
      };
      if (navigator.clipboard && navigator.clipboard.writeText) navigator.clipboard.writeText(url).then(done, legacy);
      else legacy();
    });
  }

  /* ---------- Share your story: guided form, optional photo, sent to /api/stories for review ---------- */
  var DRAFT_KEY = 'restora-story-draft';
  var CARRIED_KEY = 'restora-story-carried'; // which field the stories page put the visitor's words in
  var MIN_STORY = 100;

  function initTellForm() {
    var form = document.querySelector('form[data-tell]');
    if (!form) return;
    var el = form.elements;
    var feedback = form.querySelector('.form-feedback');
    var button = form.querySelector('button[type="submit"]');
    var label = button.textContent;
    var done = document.querySelector('.tell-done');
    var parts = ['before', 'turning', 'now', 'advice'];
    var saved = ['firstName', 'lastName', 'country', 'recoveredFrom', 'milestone', 'headline', 'before', 'turning', 'now', 'advice', 'language', 'email', 'photoAlt'];
    var photoData = null;

    function show(type, text) { feedback.className = 'form-feedback ' + type; feedback.textContent = text; }
    function val(n) { return (el[n].value || '').trim(); }
    function radio(n) { var r = form.querySelector('input[name="' + n + '"]:checked'); return r ? r.value : ''; }

    // Name preview mirrors api/_lib/model.js displayName()
    var nameLine = form.querySelector('[data-name-line]');
    function cap(s) { return s ? s.charAt(0).toUpperCase() + s.slice(1) : ''; }
    function updateName() {
      var f = cap(val('firstName')), l = cap(val('lastName')), style = radio('nameStyle');
      if (style !== 'anonymous' && !f) { nameLine.textContent = 'Type your first name to see how it will appear.'; return; }
      var out = 'Anonymous';
      if (style === 'first') out = f;
      else if (style === 'initials') out = f.charAt(0).toUpperCase() + '.' + (l ? ' ' + l.charAt(0).toUpperCase() + '.' : '');
      else if (style !== 'anonymous') out = f + (l ? ' ' + l.charAt(0).toUpperCase() + '.' : '');
      nameLine.innerHTML = 'Your name will show as <strong>' + esc(out) + '</strong>' + (/\.$/.test(out) ? '' : '.');
    }

    var progress = form.querySelector('[data-progress]');
    function storyLength() { return parts.reduce(function (n, p) { return n + val(p).length; }, 0); }
    function updateProgress() {
      var n = storyLength();
      progress.textContent = n === 0 ? '' : n < MIN_STORY ? 'Keep going: a few more sentences and your story is ready to send.' : 'That is enough to send. Add more if you like.';
      progress.classList.toggle('is-ready', n >= MIN_STORY);
    }

    // Draft: text is kept in this browser until the story is sent (never the photo)
    try {
      var draft = JSON.parse(localStorage.getItem(DRAFT_KEY));
      if (draft) {
        saved.forEach(function (n) { if (draft[n] && el[n]) el[n].value = draft[n]; });
        ['nameStyle', 'sharedBy'].forEach(function (n) { var r = draft[n] && form.querySelector('input[name="' + n + '"][value="' + draft[n] + '"]'); if (r) r.checked = true; });
      }
    } catch (e) {}
    var draftTimer = null;
    form.addEventListener('input', function () {
      updateName(); updateProgress();
      clearTimeout(draftTimer);
      draftTimer = setTimeout(function () {
        var d = {};
        saved.forEach(function (n) { d[n] = el[n].value; });
        d.nameStyle = radio('nameStyle'); d.sharedBy = radio('sharedBy');
        try { localStorage.setItem(DRAFT_KEY, JSON.stringify(d)); } catch (e) {}
      }, 400);
    });
    form.addEventListener('change', updateName);
    updateName(); updateProgress();

    // Arriving from the stories page: say where the words went, or open the question that was picked
    try {
      var carried = sessionStorage.getItem(CARRIED_KEY);
      if (carried && el[carried]) {
        var kept = form.querySelector('[data-carried]');
        kept.querySelector('a').href = '#' + el[carried].id;
        kept.hidden = false;
      }
      sessionStorage.removeItem(CARRIED_KEY);
    } catch (e) {}
    var picked = window.location.hash.length > 1 && document.getElementById(window.location.hash.slice(1));
    if (picked && form.contains(picked)) {
      window.addEventListener('load', function () {
        if (/^(INPUT|TEXTAREA)$/.test(picked.tagName)) picked.focus({ preventScroll: true });
        picked.scrollIntoView({ block: picked.tagName === 'FIELDSET' ? 'start' : 'center' });
      });
    }

    // Photo: resized in the browser (max 1600px), re-encoded as JPEG, which also drops location data
    var pick = form.querySelector('[data-photo]');
    var fileInput = form.querySelector('#tPhoto');
    var previewBox = pick.querySelector('.photo-preview');
    var drop = pick.querySelector('.photo-drop');
    var extra = form.querySelector('.photo-extra');
    function clearPhoto() {
      photoData = null; fileInput.value = '';
      previewBox.hidden = true; drop.hidden = false; extra.hidden = true;
      el.consentPhoto.checked = false;
    }
    pick.querySelector('[data-photo-remove]').addEventListener('click', function () { clearPhoto(); drop.focus(); });
    fileInput.addEventListener('change', function () {
      var file = fileInput.files && fileInput.files[0];
      if (!file) return;
      if (!/^image\//.test(file.type) && !/\.(heic|heif)$/i.test(file.name)) { show('error', 'Please choose a photo file.'); return; }
      var url = URL.createObjectURL(file);
      var img = new Image();
      img.onload = function () {
        var max = 1600, scale = Math.min(1, max / Math.max(img.naturalWidth, img.naturalHeight));
        var c = document.createElement('canvas');
        c.width = Math.round(img.naturalWidth * scale); c.height = Math.round(img.naturalHeight * scale);
        c.getContext('2d').drawImage(img, 0, 0, c.width, c.height);
        URL.revokeObjectURL(url);
        var q = 0.85, data = c.toDataURL('image/jpeg', q);
        while (data.length > 3800000 && q > 0.4) { q -= 0.15; data = c.toDataURL('image/jpeg', q); }
        photoData = data;
        pick.querySelector('[data-photo-img]').src = data;
        previewBox.hidden = false; drop.hidden = true; extra.hidden = false;
        show('', '');
      };
      img.onerror = function () {
        URL.revokeObjectURL(url);
        clearPhoto();
        show('error', 'This photo could not be opened here. Please choose a JPG or PNG, or take a screenshot of it and choose that.');
      };
      img.src = url;
    });

    // Errors show under the field they are about (and again by the Send button), and clear once it changes
    var fieldErr = document.createElement('p');
    fieldErr.className = 'field-error'; fieldErr.id = 'tellFieldError';
    var errTarget = null;
    function clearFieldError() {
      if (errTarget) { errTarget.removeAttribute('aria-invalid'); errTarget.removeAttribute('aria-describedby'); }
      errTarget = null;
      if (fieldErr.parentNode) fieldErr.parentNode.removeChild(fieldErr);
    }
    form.addEventListener('input', clearFieldError);
    form.addEventListener('change', clearFieldError);
    function fail(field, text) {
      show('error', text);
      clearFieldError();
      var target = field && (form.querySelector('input[name="' + field + '"]') || el[field]);
      if (!target || !target.focus) return false;
      var box = target.closest('[role="radiogroup"], .field');
      var after = box ? null : (target.closest('.check-field') || target);
      fieldErr.textContent = text;
      if (box) box.appendChild(fieldErr); else after.parentNode.insertBefore(fieldErr, after.nextSibling);
      errTarget = target;
      target.setAttribute('aria-invalid', 'true');
      target.setAttribute('aria-describedby', 'tellFieldError');
      target.focus({ preventScroll: true });
      fieldErr.scrollIntoView({ block: 'center', behavior: reduceMotion ? 'auto' : 'smooth' });
      return false;
    }
    function check() {
      var style = radio('nameStyle');
      if (style !== 'anonymous' && !val('firstName')) return fail('firstName', 'Please add your first name, or choose Anonymous.');
      if (!val('country')) return fail('country', 'Please add the country you live in.');
      if (!radio('sharedBy')) return fail('sharedBy', 'Please choose who is sharing this story.');
      if (val('headline').length < 10) return fail('headline', 'Please write your story in one line.');
      if (storyLength() < MIN_STORY) return fail(parts.filter(function (p) { return !val(p); })[0] || 'before', 'Please tell us a little more: answer at least one of the questions in a few sentences.');
      if (photoData && !el.consentPhoto.checked) return fail('consentPhoto', 'Please confirm the photo is of you, or that you have permission to share it.');
      if (val('email') && !/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(val('email'))) return fail('email', 'Please check your email address, or leave it empty.');
      if (!el.consentAge.checked) return fail('consentAge', 'Please confirm that you are 18 or older.');
      if (!el.consentPublish.checked) return fail('consentPublish', 'Please tick the box to agree that we can publish your story.');
      return true;
    }

    form.addEventListener('submit', function (e) {
      e.preventDefault();
      if (!check()) return;
      var body = { nameStyle: radio('nameStyle'), sharedBy: radio('sharedBy'), consentAge: true, consentPublish: true, website: el.website.value };
      saved.forEach(function (n) { body[n] = val(n); });
      if (photoData) { body.photo = photoData; body.consentPhoto = true; }

      button.disabled = true; button.textContent = photoData ? 'Sending your story and photo...' : 'Sending...';
      show('', '');
      fetch('/api/stories', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) })
        .then(function (res) { return res.json().catch(function () { return {}; }).then(function (d) { return { status: res.status, body: d }; }); })
        .then(function (r) {
          if (r.status === 200 && r.body.ok) {
            clearTimeout(draftTimer); // a pending draft save must not bring the sent story back
            try { localStorage.removeItem(DRAFT_KEY); } catch (e) {}
            form.hidden = true;
            done.hidden = false;
            done.focus();
            done.scrollIntoView({ block: 'start', behavior: reduceMotion ? 'auto' : 'smooth' });
            return;
          }
          if (r.body && r.body.error && r.body.error !== 'unavailable') return fail(r.body.field, r.body.error);
          throw new Error('unavailable');
        })
        .catch(function () {
          show('error', 'Sorry, your story did not send. Your words are saved in this browser, so please try again in a moment, or WhatsApp us on ' + CONTACT_PHONE + '.');
        })
        .then(function () { button.disabled = false; button.textContent = label; });
    });
  }

  /* ---------- Stories hub (stories.html) ---------- */
  var HUB_PAGE = 12;

  function initStoriesHub() {
    var hub = document.querySelector('[data-hub]');
    if (!hub) return;
    var wall = hub.querySelector('[data-hub-wall]');
    var more = hub.querySelector('[data-hub-more]');
    var filters = hub.querySelector('[data-hub-filters]');
    var featuredBox = document.querySelector('[data-hub-featured]');
    var statsEl = document.querySelector('[data-hub-stats]');
    var section = hub.closest('[data-hub-section]');
    var ring = initRing();
    var state = { sharedBy: '', recoveredFrom: '', country: '', language: '' };
    var all = [], featured = null, shown = 0, list = [];

    if (/[?&]missing=1/.test(window.location.search)) {
      var note = document.querySelector('[data-hub-missing]');
      if (note) note.hidden = false;
    }

    function card(s) {
      var meta = [s.sharedByLabel, s.country].filter(Boolean).map(esc).join(' &middot; ');
      var by = '<p class="tale-card-by">' + (s.photoUrl ? '' : monogram(s, 'tale-card-avatar')) +
        '<span><strong>' + esc(s.name) + '</strong>' + (s.milestone ? '<span>' + esc(s.milestone) + '</span>' : '') + '</span>' +
        (s.verified ? '<span class="tale-check" title="Checked by the Restora team"><svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><polyline points="20 6 9 17 4 12"/></svg><span class="visually-hidden">Checked by the Restora team</span></span>' : '') + '</p>';
      return '<article class="tale-card ' + (s.photoUrl ? 'has-photo' : 'no-photo ' + toneOf(s.slug)) + '"' + (s.language === 'sw' ? ' lang="sw"' : '') + '>' +
        (s.photoUrl ? '<a class="tale-card-media" href="' + storyUrl(s.slug) + '" tabindex="-1" aria-hidden="true"><img src="' + esc(s.photoUrl) + '" alt="" loading="lazy" decoding="async"></a>' : '') +
        '<div class="tale-card-body"><p class="tale-card-kicker">' + meta + '</p>' +
        '<h3 class="tale-card-quote"><a href="' + storyUrl(s.slug) + '">&ldquo;' + esc(s.headline) + '&rdquo;</a></h3>' +
        '<p class="tale-card-excerpt">' + esc(s.excerpt) + '</p>' + by + (s.sample ? '' : reactionsHtml(s, true)) + '</div></article>';
    }

    function renderFeatured(s) {
      featuredBox.innerHTML = '<div class="container hub-featured-inner"' + (s.language === 'sw' ? ' lang="sw"' : '') + '>' +
        '<div class="hub-featured-media">' + (s.photoUrl ? '<img src="' + esc(s.photoUrl) + '" alt="' + esc(s.photoAlt || 'Photo shared by ' + s.name) + '" decoding="async">' : monogram(s, 'hub-featured-mono')) + '</div>' +
        '<div class="hub-featured-copy"><p class="hub-label">Story of the week</p>' +
        '<h2 class="hub-featured-quote">&ldquo;' + esc(s.headline) + '&rdquo;</h2>' +
        '<p class="hub-featured-excerpt">' + esc(s.excerpt) + '</p>' +
        '<p class="hub-featured-by"><strong>' + esc(s.name) + '</strong> &middot; ' + esc([s.sharedByLabel, s.country, s.milestone].filter(Boolean).join(' · ')) + '</p>' +
        '<a class="btn btn-navy" href="' + storyUrl(s.slug) + '">Read ' + (s.name === 'Anonymous' ? 'the full story' : esc(s.name.replace(/\.$/, '')) + '’s story') + '</a>' +
        reactionsHtml(s, false) + '</div></div>';
      featuredBox.hidden = false;
    }

    function options(select, values, allLabel) {
      select.innerHTML = '<option value="">' + allLabel + '</option>' + values.map(function (v) { return '<option value="' + esc(v[0]) + '">' + esc(v[1]) + '</option>'; }).join('');
    }

    function setupFilters() {
      var uniq = function (key, labelKey) {
        var seen = {}, out = [];
        all.forEach(function (s) { var k = s[key]; if (k && !seen[k]) { seen[k] = 1; out.push([k, labelKey ? s[labelKey] : k]); } });
        return out.sort(function (a, b) { return a[1].localeCompare(b[1]); });
      };
      var from = filters.querySelector('[data-filter="recoveredFrom"]');
      var country = filters.querySelector('[data-filter="country"]');
      var lang = filters.querySelector('[data-filter="language"]');
      options(from, uniq('recoveredFrom', 'recoveredFromLabel'), 'Any recovery');
      options(country, uniq('country'), 'All countries');
      var langs = uniq('language').map(function (l) { return [l[0], l[0] === 'sw' ? 'Kiswahili' : 'English']; });
      options(lang, langs, 'Any language');
      lang.closest('.hub-select').hidden = langs.length < 2;
      from.closest('.hub-select').hidden = uniq('recoveredFrom').length < 2;
      country.closest('.hub-select').hidden = uniq('country').length < 2;
      filters.hidden = all.length < 4;

      filters.addEventListener('change', function (e) {
        var k = e.target.getAttribute('data-filter');
        if (k) { state[k] = e.target.value; apply(); }
      });
      filters.addEventListener('click', function (e) {
        var chip = e.target.closest('[data-shared-by]');
        if (!chip) return;
        state.sharedBy = chip.getAttribute('data-shared-by');
        filters.querySelectorAll('[data-shared-by]').forEach(function (c) { c.setAttribute('aria-pressed', c === chip ? 'true' : 'false'); });
        apply();
      });
    }

    var io = ('IntersectionObserver' in window && !reduceMotion) ? new IntersectionObserver(function (entries) {
      entries.forEach(function (en) { if (en.isIntersecting) { en.target.classList.add('is-in'); io.unobserve(en.target); } });
    }, { rootMargin: '0px 0px -40px 0px' }) : null;

    // Masonry: each card goes into the shortest column, so the newest stories run across the top
    // and the columns stay even however few stories there are. Rebuilt when the column count changes.
    var cards = [], cols = [];
    function colCount() { return Math.max(1, Math.min(3, Math.floor((wall.clientWidth + 24) / 324))); }
    function place(c) {
      var target = cols[0];
      cols.forEach(function (col) { if (col.offsetHeight < target.offsetHeight) target = col; });
      target.appendChild(c);
    }
    function layout() {
      var n = colCount();
      wall.innerHTML = ''; cols = [];
      for (var i = 0; i < n; i++) { var col = document.createElement('div'); col.className = 'hub-col'; wall.appendChild(col); cols.push(col); }
      cards.forEach(place);
    }
    var lastCols = 0;
    window.addEventListener('resize', function () {
      if (!cards.length || colCount() === lastCols) return;
      lastCols = colCount(); layout();
    });

    function appendPage() {
      var next = list.slice(shown, shown + HUB_PAGE);
      var frag = document.createElement('div');
      frag.innerHTML = next.map(card).join('');
      if (!cols.length) { lastCols = colCount(); layout(); }
      Array.prototype.slice.call(frag.children).forEach(function (c) {
        if (io) { c.classList.add('will-rise'); io.observe(c); }
        cards.push(c);
        place(c);
      });
      shown += next.length;
      more.hidden = shown >= list.length;
    }

    function apply() {
      var filtering = state.sharedBy || state.recoveredFrom || state.country || state.language;
      list = all.filter(function (s) {
        if (!filtering && featured && s.slug === featured.slug) return false; // already shown above
        return (!state.sharedBy || s.sharedBy === state.sharedBy) && (!state.recoveredFrom || s.recoveredFrom === state.recoveredFrom) &&
          (!state.country || s.country === state.country) && (!state.language || s.language === state.language);
      });
      wall.innerHTML = ''; shown = 0; cards = []; cols = [];
      if (!list.length && filtering) {
        wall.innerHTML = '<p class="hub-nomatch">No stories match those choices yet. <button type="button" class="text-link" data-clear>Show all stories</button></p>';
        more.hidden = true;
        return;
      }
      appendPage();
    }

    hub.addEventListener('click', function (e) {
      if (!e.target.closest('[data-clear]')) return;
      state = { sharedBy: '', recoveredFrom: '', country: '', language: '' };
      filters.querySelectorAll('select').forEach(function (s) { s.value = ''; });
      filters.querySelectorAll('[data-shared-by]').forEach(function (c) { c.setAttribute('aria-pressed', c.getAttribute('data-shared-by') === '' ? 'true' : 'false'); });
      apply();
    });
    more.addEventListener('click', appendPage);

    function show(data) {
      hub.classList.remove('is-loading');
      all = (data && data.stories) || [];
      if (!all.length) { if (data) ring.none(); return; } // no answer from the server is not the same as no stories
      ring.fill(all);
      fillSays(all);
      section.hidden = false;
      featured = all.filter(function (s) { return s.slug === data.featured; })[0] || null;
      if (featured) renderFeatured(featured);
      var st = data.stats;
      if (statsEl && st && st.stories) {
        statsEl.textContent = st.stories + (st.stories === 1 ? ' story' : ' stories') + ' shared from ' + st.countries + (st.countries === 1 ? ' country' : ' countries') +
          (st.reactions ? ', with ' + st.reactions + (st.reactions === 1 ? ' message' : ' messages') + ' of hope and support' : '') + '.';
        statsEl.hidden = false;
      }
      setupFilters();
      apply();
      if (window.ScrollTrigger) window.ScrollTrigger.refresh();
    }

    // stories.html?preview-stories shows the layout with labelled samples. Visitors never see them.
    if (/[?&]preview-stories(=|&|$)/.test(window.location.search)) { show(sampleStories()); return; }

    fetch('/api/stories', { headers: { Accept: 'application/json' } })
      .then(function (r) { return r.ok ? r.json() : null; })
      .then(show)
      .catch(function () { hub.classList.remove('is-loading'); });
  }

  // Placeholder text only: nothing here describes a real or an invented person
  function sampleStories() {
    var lines = ['Sample line. A real person\u2019s own words go here.', 'Sample line, a little longer, to show how a headline of two or three rows sits inside the ring of paintings.', 'Sample short line.'];
    var out = [];
    for (var i = 0; i < 9; i++) {
      out.push({ slug: 'sample-' + (i + 1), sample: true, name: 'Sample name ' + (i + 1), sharedBy: ['recovery', 'family', 'friend'][i % 3], sharedByLabel: ['Person in recovery', 'Family member', 'Friend'][i % 3],
        country: 'Country', language: 'en', headline: lines[i % 3], excerpt: 'Placeholder text. The opening of an approved story appears here, in the words of the person who shared it.' });
    }
    return { stories: out, featured: null, stats: null };
  }

  /* ---------- Stories page: the ring of paintings ----------
     Each painting holds one thing to read. The page ships with the questions and promises from the
     share form; approved stories take their places, newest first, clockwise from the top.
     Wide screens: hover, focus or tap a painting and it opens in the middle of the ring.
     Narrow screens: the paintings become a row to swipe, and the middle one is open below it. */
  function initRing() {
    var stage = document.querySelector('[data-ring]');
    var list = stage.querySelector('[data-ring-list]');
    var read = stage.querySelector('[data-ring-read]');
    var intro = stage.querySelector('[data-ring-intro]');
    var cards = Array.prototype.slice.call(list.querySelectorAll('.ring-card'));
    var row = window.matchMedia('(max-width: 1023px)');
    var active = null;

    function part(card, name) { return card.querySelector('[data-ring-' + name + ']').textContent; }
    function open(card) {
      if (card === active) return;
      if (active) active.classList.remove('is-active');
      active = card;
      stage.classList.toggle('has-active', !!card);
      if (!card) return;
      card.classList.add('is-active');
      var title = part(card, 'title');
      var link = '<a class="text-link" tabindex="-1" href="' + esc(card.getAttribute('href')) + '"' + (card.target ? ' target="_blank" rel="noopener"' : '') + '>' + esc(part(card, 'cta')) + '</a>';
      read.innerHTML = '<div class="ring-page"' + (card.lang ? ' lang="' + card.lang + '"' : '') + '><p class="ring-title' + (title.length > 70 ? ' is-long' : '') + '">' + esc(title) + '</p>' +
        (card.hasAttribute('data-by') ? '<p class="ring-by">' + esc(card.getAttribute('data-by')) + '</p>' : '') +
        '<p class="ring-body">' + esc(part(card, 'body')) + '</p>' + link + '</div>';
    }

    function middle() {
      var box = list.getBoundingClientRect(), mid = box.left + box.width / 2, best = null, gap = Infinity;
      cards.forEach(function (c) {
        var r = c.getBoundingClientRect(), d = Math.abs(r.left + r.width / 2 - mid);
        if (d < gap) { gap = d; best = c; }
      });
      return best;
    }
    function centre(card) {
      var r = card.getBoundingClientRect(), box = list.getBoundingClientRect();
      list.scrollBy({ left: r.left + r.width / 2 - box.left - box.width / 2, behavior: reduceMotion ? 'auto' : 'smooth' });
    }
    var ticking = false;
    list.addEventListener('scroll', function () {
      if (!row.matches || ticking) return;
      ticking = true;
      requestAnimationFrame(function () { ticking = false; if (row.matches) open(middle()); });
    }, { passive: true });

    var openAtPress = null, pressType = '';
    cards.forEach(function (card) {
      card.addEventListener('pointerenter', function (e) { if (e.pointerType === 'mouse' && !row.matches) open(card); });
      card.addEventListener('pointerdown', function (e) { openAtPress = active; pressType = e.pointerType; });
      card.addEventListener('focus', function () { if (!row.matches) open(card); });
      // A first tap opens the painting; tapping it again follows its link
      card.addEventListener('click', function (e) {
        var pressed = e.detail > 0;
        if (!pressed || openAtPress === card || (pressType === 'mouse' && !row.matches)) return;
        e.preventDefault();
        if (row.matches) centre(card); else open(card);
      });
    });
    stage.addEventListener('pointerleave', function (e) { if (e.pointerType === 'mouse' && !row.matches && !list.contains(document.activeElement)) open(null); });
    document.addEventListener('keydown', function (e) { if (e.key === 'Escape' && !row.matches) open(null); });

    // As a row, the last three paintings go in front of the first, so there is something to swipe to on both sides
    function setMode() {
      open(null);
      cards.forEach(function (c) { list.appendChild(c.parentNode); });
      if (!row.matches) return;
      cards.slice(-3).reverse().forEach(function (c) { list.insertBefore(c.parentNode, list.firstChild); });
      var r = cards[0].getBoundingClientRect(), box = list.getBoundingClientRect();
      list.scrollLeft += r.left + r.width / 2 - box.left - box.width / 2;
      open(cards[0]);
    }
    if (row.addEventListener) row.addEventListener('change', setMode);
    setMode();

    // Depth: the layers drift a few pixels apart as the pointer moves (the 3D space in the design)
    if (!reduceMotion && window.matchMedia('(hover: hover)').matches) {
      stage.addEventListener('pointermove', function (e) {
        if (row.matches) return;
        var r = stage.getBoundingClientRect();
        stage.style.setProperty('--px', ((e.clientX - r.left) / r.width * 2 - 1).toFixed(3));
        stage.style.setProperty('--py', ((e.clientY - r.top) / r.height * 2 - 1).toFixed(3));
      });
    }

    // Fetch all the paintings together a screen ahead, so none is blank when the ring opens or is swiped
    if ('IntersectionObserver' in window) {
      var ahead = new IntersectionObserver(function (entries) {
        if (!entries.some(function (en) { return en.isIntersecting; })) return;
        ahead.disconnect();
        cards.forEach(function (c) { c.querySelector('img').loading = 'eager'; });
      }, { rootMargin: '900px 0px' });
      ahead.observe(stage);
    }

    // The ring opens out once, when it first comes into view
    if ('IntersectionObserver' in window && !reduceMotion) {
      stage.classList.add('will-open');
      var io = new IntersectionObserver(function (entries) {
        if (!entries.some(function (en) { return en.isIntersecting; })) return;
        io.disconnect();
        stage.classList.add('is-open');
      }, { threshold: 0.12 });
      io.observe(stage);
    }

    return {
      none: function () { intro.textContent = 'The first stories are not up yet. Until they are, each painting holds a question, or a promise, to help you tell yours.'; },
      fill: function (stories) {
        open(null);
        stories.slice(0, cards.length).forEach(function (s, i) {
          var card = cards[i];
          card.href = s.sample ? '#wall' : storyUrl(s.slug);
          card.removeAttribute('target'); card.removeAttribute('rel');
          if (s.language === 'sw') card.lang = 'sw';
          card.setAttribute('data-by', [s.name, s.sharedByLabel, s.country].filter(Boolean).join(', '));
          card.querySelector('[data-ring-title]').textContent = '\u201c' + s.headline + '\u201d';
          card.querySelector('[data-ring-body]').textContent = s.excerpt;
          card.querySelector('[data-ring-cta]').textContent = 'Read the full story';
        });
        intro.textContent = stories[0].sample ? 'Sample stories, for layout only. None of these are real.' :
          stories.length < cards.length ? 'Start at the top for the newest stories. The other paintings hold a question, or a promise, to help you tell yours.' :
          'Each painting holds a story, in the words of the person who lived it.';
        if (row.matches) open(middle());
      }
    };
  }

  // The four speech bubbles beside the headline: typing dots until there are four stories to quote
  function fillSays(stories) {
    var says = document.querySelectorAll('[data-says] .say');
    if (stories.length < says.length) return;
    says.forEach(function (b, i) {
      b.classList.add('is-said');
      b.querySelector('.say-text').innerHTML = '<span>' + esc(stories[i].headline) + '</span>';
    });
  }

  /* ---------- Stories page: "Write your story..." opens the share form with the words already in it ---------- */
  function initWriteBar() {
    var bar = document.querySelector('[data-write-bar]');
    if (!bar) return;
    var box = bar.querySelector('textarea');
    var note = document.querySelector('[data-write-note]');
    function grow() { box.style.height = 'auto'; box.style.height = Math.min(box.scrollHeight, 220) + 'px'; }
    box.addEventListener('input', grow);
    bar.addEventListener('submit', function (e) {
      e.preventDefault();
      var words = box.value.trim();
      var url = 'share-your-story.html' + (e.submitter && e.submitter.hasAttribute('data-write-photo') ? '#tellPhoto' : '');
      if (words) {
        // Kept in this browser only, never in the address. One short line becomes the headline;
        // anything longer goes to the first question, after whatever an earlier draft already says.
        try {
          var draft = JSON.parse(localStorage.getItem(DRAFT_KEY)) || {};
          var field = words.length <= 140 && words.indexOf('\n') === -1 && !(draft.headline || '').trim() ? 'headline' : 'before';
          draft[field] = field === 'before' && draft.before ? (draft.before.trim() + '\n\n' + words).slice(0, 2500) : words;
          localStorage.setItem(DRAFT_KEY, JSON.stringify(draft));
          sessionStorage.setItem(CARRIED_KEY, field);
          box.value = '';
        } catch (err) {
          note.textContent = 'This browser will not keep your words for the next page. Please copy them, then open Share your story from the bottom of this page.';
          return;
        }
      }
      window.location.href = url;
    });
  }

  /* ---------- Lenis smooth scroll, wired to GSAP's ticker ---------- */
  function initSmoothScroll() {
    if (reduceMotion || typeof window.Lenis === 'undefined') return;
    lenis = new window.Lenis({ duration: 1.1, easing: function (t) { return Math.min(1, 1.001 - Math.pow(2, -10 * t)); }, smoothWheel: true });
    window.__lenis = lenis;

    if (window.gsap && window.ScrollTrigger) {
      lenis.on('scroll', window.ScrollTrigger.update);
      window.gsap.ticker.add(function (time) { lenis.raf(time * 1000); });
      window.gsap.ticker.lagSmoothing(0);
    } else {
      var raf = function (t) { lenis.raf(t); requestAnimationFrame(raf); };
      requestAnimationFrame(raf);
    }

    document.querySelectorAll('a[href*="#"]').forEach(function (a) {
      a.addEventListener('click', function (e) {
        var url = new URL(a.href, window.location.href);
        if (url.pathname !== window.location.pathname || !url.hash || url.hash === '#') return;
        var target = document.querySelector(url.hash);
        if (!target) return;
        e.preventDefault();
        lenis.scrollTo(target, { offset: -(76 + 16) });
        history.pushState(null, '', url.hash);
      });
    });
  }

  /* ---------- GSAP: one gentle reveal, one slow hero drift ---------- */
  function initMotion() {
    var root = document.documentElement;
    if (reduceMotion || !window.gsap || !window.ScrollTrigger) {
      root.classList.add('reveal-off');
      return;
    }
    var gsap = window.gsap;
    gsap.registerPlugin(window.ScrollTrigger);
    window.__animReady = true;

    // Hero: staggered arrival on load
    var heroItems = gsap.utils.toArray('[data-hero]');
    if (heroItems.length) {
      gsap.to(heroItems, { opacity: 1, y: 0, duration: 1, ease: 'power3.out', stagger: 0.12, delay: 0.15 });
    }

    // Everything else: reveal once as it enters, small stagger inside a batch
    var items = gsap.utils.toArray('[data-reveal]:not([data-hero])');
    if (items.length) {
      window.ScrollTrigger.batch(items, {
        start: 'top 90%',
        once: true,
        onEnter: function (batch) {
          gsap.to(batch, { opacity: 1, y: 0, duration: 0.9, ease: 'power3.out', stagger: 0.09, overwrite: true });
        }
      });
    }

  }

  /* ---------- Home hero: meadow and butterflies rise once (timing lives in CSS, from Figma) ---------- */
  function initHeroRise() {
    var hero = document.querySelector('.hero-calm');
    if (!hero) return;
    var started = false;
    var play = function () {
      if (started) return;
      started = true;
      requestAnimationFrame(function () { hero.classList.add('is-playing'); });
    };
    // Wait for the meadow and butterflies so the rise is seen, but never hold the page for long
    var imgs = Array.prototype.slice.call(hero.querySelectorAll('.hc-rise img, img.hc-rise'));
    var ready = imgs.map(function (img) {
      if (img.complete && img.naturalWidth) return img.decode ? img.decode().catch(function () {}) : Promise.resolve();
      return new Promise(function (resolve) {
        img.addEventListener('load', resolve, { once: true });
        img.addEventListener('error', resolve, { once: true });
      });
    });
    Promise.all(ready).then(play);
    setTimeout(play, 2500);
  }

  /* ---------- Home hero depth: the hill and butterflies shift with the pointer, and with scroll on every screen ----------
     Only moves in answer to the visitor; the loop stops as soon as everything has settled. */
  function initHeroDepth() {
    var hero = document.querySelector('.hero-calm');
    if (!hero || reduceMotion) return;
    var now = { mx: 0, my: 0, sy: 0 }, goal = { mx: 0, my: 0, sy: 0 }, running = false;
    function step() {
      var moving = false;
      Object.keys(now).forEach(function (k) {
        var gap = goal[k] - now[k];
        if (Math.abs(gap) > 0.001) { now[k] += gap * 0.09; moving = true; } else now[k] = goal[k];
        hero.style.setProperty('--' + k, now[k].toFixed(4));
      });
      running = moving;
      if (moving) requestAnimationFrame(step);
    }
    function wake() { if (!running) { running = true; requestAnimationFrame(step); } }
    if (window.matchMedia('(hover: hover) and (pointer: fine)').matches) {
      hero.addEventListener('pointermove', function (e) {
        var r = hero.getBoundingClientRect();
        goal.mx = (e.clientX - r.left) / r.width * 2 - 1;
        goal.my = (e.clientY - r.top) / r.height * 2 - 1;
        wake();
      });
      hero.addEventListener('pointerleave', function () { goal.mx = 0; goal.my = 0; wake(); });
    }
    window.addEventListener('scroll', function () {
      var s = Math.min(1, Math.max(0, window.scrollY / hero.offsetHeight));
      if (s === goal.sy) return;
      goal.sy = s;
      wake();
    }, { passive: true });
  }

  /* ---------- Facility gallery: open a photo full size ---------- */
  function initGallery() {
    var tiles = document.querySelectorAll('.g-item, .gallery-lead');
    if (!tiles.length) return;

    var box = document.createElement('div');
    box.className = 'lightbox';
    box.setAttribute('aria-hidden', 'true');
    box.innerHTML = '<button class="lightbox-close" type="button" aria-label="Close photo">&times;</button><figure><img alt=""><figcaption></figcaption></figure>';
    document.body.appendChild(box);

    var img = box.querySelector('img');
    var cap = box.querySelector('figcaption');
    var closeBtn = box.querySelector('.lightbox-close');
    var lastFocus = null;

    function open(src, alt, text) {
      img.src = src; img.alt = alt;
      cap.textContent = text || '';
      cap.hidden = !text;
      box.classList.add('open');
      box.setAttribute('aria-hidden', 'false');
      document.body.style.overflow = 'hidden';
      if (lenis) lenis.stop();
      closeBtn.focus();
    }

    function close() {
      box.classList.remove('open');
      box.setAttribute('aria-hidden', 'true');
      document.body.style.overflow = '';
      if (lenis) lenis.start();
      if (lastFocus) lastFocus.focus({ preventScroll: true });
    }

    tiles.forEach(function (tile) {
      var i = tile.querySelector('img');
      if (!i) return;
      var c = tile.querySelector('figcaption');
      tile.tabIndex = 0;
      tile.setAttribute('role', 'button');
      tile.setAttribute('aria-label', 'View photo: ' + i.alt);
      function go() { lastFocus = tile; open(i.currentSrc || i.src, i.alt, c ? c.textContent : ''); }
      tile.addEventListener('click', go);
      tile.addEventListener('keydown', function (e) {
        if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); go(); }
      });
    });

    box.addEventListener('click', function (e) {
      if (e.target === box || e.target === closeBtn) close();
    });
    document.addEventListener('keydown', function (e) {
      if (e.key === 'Escape' && box.classList.contains('open')) close();
    });
  }

  /* ---------- Cookie consent: analytics only after "Accept" ----------
     The loader in each page's <head> keeps Google Tag Manager switched off until the visitor has
     accepted (window.restoraLoadAnalytics). The choice is kept for 12 months in localStorage and
     can be changed from "Cookie Settings" in the footer. */
  function initConsent() {
    var KEY = 'restora-cookie-consent';
    var YEAR = 365 * 24 * 60 * 60 * 1000;

    function readChoice() {
      try {
        var c = JSON.parse(localStorage.getItem(KEY));
        if (c && (c.choice === 'granted' || c.choice === 'denied') && Date.now() - c.at < YEAR) return c.choice;
      } catch (e) {}
      return null;
    }
    function saveChoice(choice) {
      try { localStorage.setItem(KEY, JSON.stringify({ choice: choice, at: Date.now() })); } catch (e) {}
    }
    function clearAnalyticsCookies() {
      var host = location.hostname;
      var domains = ['', host, '.' + host, '.' + host.replace(/^www\./, '')];
      document.cookie.split(';').forEach(function (part) {
        var name = part.split('=')[0].trim();
        if (!/^(_ga|_gid|_gat)/.test(name)) return;
        domains.forEach(function (d) {
          document.cookie = name + '=; Max-Age=0; path=/' + (d ? '; domain=' + d : '');
        });
      });
    }

    var bar = document.createElement('section');
    bar.className = 'cookie-bar';
    bar.setAttribute('aria-labelledby', 'cookieTitle');
    bar.hidden = true;
    bar.innerHTML =
      '<p class="cookie-title" id="cookieTitle">Cookies and analytics</p>' +
      '<p>With your permission, we use Google Analytics cookies to see how people use this website, so we can make it easier to use. ' +
      'Your self-check answers are never collected. If you decline, no analytics run.</p>' +
      '<p class="cookie-more"><a href="privacy.html#analytics">Read our privacy policy</a></p>' +
      '<div class="cookie-actions">' +
      '<button type="button" class="btn btn-navy btn-sm" data-consent="granted">Accept</button>' +
      '<button type="button" class="btn btn-outline btn-sm" data-consent="denied">Decline</button>' +
      '</div>';
    document.body.appendChild(bar);

    var returnFocus = null;
    function open(fromSettings) {
      returnFocus = fromSettings || null;
      bar.hidden = false;
      requestAnimationFrame(function () { bar.classList.add('is-open'); });
      if (fromSettings) bar.querySelector('[data-consent="granted"]').focus({ preventScroll: true });
    }
    function close() {
      bar.classList.remove('is-open');
      setTimeout(function () { bar.hidden = true; }, 300);
      if (returnFocus) returnFocus.focus({ preventScroll: true });
    }

    bar.addEventListener('click', function (e) {
      var btn = e.target.closest('[data-consent]');
      if (!btn) return;
      var choice = btn.getAttribute('data-consent');
      saveChoice(choice);
      if (choice === 'granted') {
        if (window.restoraLoadAnalytics) window.restoraLoadAnalytics();
      } else {
        var wasOn = !!window.__gtmLoaded;
        if (window.gtag) window.gtag('consent', 'update', { analytics_storage: 'denied' });
        clearAnalyticsCookies();
        // Tag Manager cannot be unloaded from a running page, so start this page again without it
        if (wasOn) { window.location.reload(); return; }
      }
      close();
    });

    document.querySelectorAll('[data-cookie-settings]').forEach(function (btn) {
      btn.addEventListener('click', function () { open(btn); });
    });

    if (!readChoice()) open();
  }

  // Recovery stories carousel (home). Each card gets its size and position from its distance to the
  // active card; CSS transitions do the motion (see "RECOVERY STORIES" in css/style.css).
  // The cards in index.html are samples. Once 3 or more stories are approved, the carousel is rebuilt
  // from /api/stories and shown; until then it stays hidden (the ?preview-stories link shows the samples).
  var HOME_MIN_STORIES = 3;

  function initStories() {
    var root = document.querySelector('[data-stories]');
    if (!root) return;
    var section = root.closest('.stories');
    if (/[?&]preview-stories(=|&|$)/.test(window.location.search) || !window.fetch) {
      if (section) section.hidden = false;
      return startCarousel(root);
    }
    fetch('/api/stories', { headers: { Accept: 'application/json' } })
      .then(function (r) { return r.ok ? r.json() : null; })
      .then(function (data) {
        var list = (data && data.stories) || [];
        if (list.length < HOME_MIN_STORIES) return;
        list = list.filter(function (s) { return s.slug === data.featured; }).concat(list.filter(function (s) { return s.slug !== data.featured; })).slice(0, 7);
        var stage = root.querySelector('.stories-stage');
        stage.innerHTML = list.map(function (s, i) {
          return '<article class="story" aria-roledescription="slide" aria-label="' + (i + 1) + ' of ' + list.length + '"' + (s.language === 'sw' ? ' lang="sw"' : '') + '>' +
            '<figure class="story-media' + (s.photoUrl ? '' : ' is-mono ' + toneOf(s.slug)) + '">' +
            (s.photoUrl ? '<img src="' + esc(s.photoUrl) + '" alt="" loading="lazy" decoding="async">' : monogram(s, 'story-mono')) +
            '<figcaption>' + esc(s.country) + '</figcaption></figure>' +
            '<div class="story-body">' + (s.milestone ? '<p class="story-stat">' + esc(s.milestone) + '</p>' : '') +
            '<blockquote><p>&ldquo;' + esc(s.headline) + '&rdquo;</p></blockquote>' +
            '<p class="story-who"><span>' + esc(s.name) + '</span><span>' + esc(s.sharedByLabel) + '</span></p>' +
            '<a class="story-read" href="' + storyUrl(s.slug) + '">Read the story</a></div></article>';
        }).join('');
        if (section) { section.hidden = false; section.removeAttribute('data-preview-only'); }
        startCarousel(root);
        if (window.ScrollTrigger) window.ScrollTrigger.refresh();
      })
      .catch(function () {});
  }

  function startCarousel(root) {
    var stage = root.querySelector('.stories-stage');
    var cards = Array.prototype.slice.call(stage.querySelectorAll('.story'));
    var dotsWrap = root.querySelector('.stories-dots');
    var pauseBtn = root.querySelector('.stories-pause');
    var n = cards.length;
    if (n < 2) return;

    var DWELL = 6500;   // ms each story stays (matches --dwell in the CSS)
    var SWAP = 240;     // ms before the incoming photo and text appear
    var reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    var active = 0, prev = [], timer = null, swapTimer = null, startedAt = 0, remaining = DWELL;
    var userPaused = reduce, hover = false, focusIn = false, visible = false;

    var dots = cards.map(function (card, i) {
      var b = document.createElement('button');
      b.type = 'button';
      b.className = 'stories-dot';
      b.setAttribute('aria-label', 'Story ' + (i + 1) + ' of ' + n);
      b.appendChild(document.createElement('span'));
      b.addEventListener('click', function () { go(i); });
      dotsWrap.appendChild(b);
      return b;
    });

    function offset(i) {
      var d = ((i - active) % n + n) % n;
      return d > Math.floor(n / 2) ? d - n : d;
    }

    function sizes() {
      var cw = stage.clientWidth;
      if (cw >= 900) return { w0: Math.min(660, cw * 0.56), h0: 420, w1: 96, h1: 280, w2: 60, h2: 168, gap: 14, r0: 22, r1: 16 };
      if (cw >= 640) return { w0: cw - 2 * (64 + 12) - 2 * (36 + 12), h0: 400, w1: 64, h1: 260, w2: 36, h2: 150, gap: 12, r0: 20, r1: 14 };
      // Phones: photo on top, story below; the card is as tall as the longest story needs
      var w0 = cw - 2 * (16 + 8), ph = Math.round(w0 * 0.66);
      stage.style.setProperty('--w0', w0 + 'px');
      stage.style.setProperty('--ph', ph + 'px');
      var body = 0;
      cards.forEach(function (c) { body = Math.max(body, c.querySelector('.story-body').offsetHeight); });
      return { w0: w0, h0: ph + body, w1: 16, h1: Math.round((ph + body) * 0.68), w2: 0, h2: 0, gap: 8, r0: 18, r1: 10 };
    }

    function layout(animate) {
      var s = sizes();
      stage.style.height = s.h0 + 'px';
      stage.style.setProperty('--w0', s.w0 + 'px');
      cards.forEach(function (card, i) {
        var d = offset(i), a = Math.abs(d), side = d < 0 ? -1 : 1;
        var inner = s.w0 / 2 + s.gap;
        var w, h, x, r = s.r1, op = 1;
        if (a === 0) { w = s.w0; h = s.h0; x = -w / 2; r = s.r0; }
        else if (a === 1) { w = s.w1; h = s.h1; x = side > 0 ? inner : -inner - w; }
        else if (a === 2 && s.w2) { w = s.w2; h = s.h2; x = side > 0 ? inner + s.w1 + s.gap : -inner - s.w1 - s.gap - w; }
        else {
          var far = inner + s.w1 + s.gap + (s.w2 ? s.w2 + s.gap : 0);
          w = (s.w2 || s.w1) * 0.6; h = (s.h2 || s.h1) * 0.6; x = side > 0 ? far : -far - w; op = 0;
        }
        // A card that changes sides off-screen (or across a multi-step jump) moves without animating
        var p = prev[i];
        if (!animate || (p !== undefined && p * d < 0 && Math.abs(p - d) > 1)) card.classList.add('no-anim');
        card.style.width = w + 'px';
        card.style.height = h + 'px';
        card.style.opacity = op;
        card.style.zIndex = 10 - a;
        card.style.setProperty('--x', x + 'px');
        card.style.setProperty('--r', r + 'px');
        card.setAttribute('aria-hidden', a === 0 ? 'false' : 'true');
        prev[i] = d;
      });
      void stage.offsetWidth;
      cards.forEach(function (card) { card.classList.remove('no-anim'); });
      dots.forEach(function (b, i) { b.setAttribute('aria-current', i === active ? 'true' : 'false'); });
    }

    function go(to) {
      to = ((to % n) + n) % n;
      if (to === active) return;
      var old = cards[active], next = cards[to];
      old.classList.remove('is-active', 'is-swapping');
      active = to;
      next.classList.add('is-active', 'is-swapping');
      clearTimeout(swapTimer);
      swapTimer = setTimeout(function () { next.classList.remove('is-swapping'); }, SWAP);
      layout(true);
      clearTimeout(timer); timer = null; remaining = DWELL;
      sync();
    }

    function running() { return !userPaused && !hover && !focusIn && visible && !document.hidden; }

    function sync() {
      var run = running();
      root.classList.toggle('is-paused', !run);
      stage.setAttribute('aria-live', run ? 'off' : 'polite');
      if (run && !timer) {
        startedAt = Date.now();
        timer = setTimeout(function () { timer = null; go(active + 1); }, remaining);
      } else if (!run && timer) {
        clearTimeout(timer); timer = null;
        remaining = Math.max(0, remaining - (Date.now() - startedAt));
      }
    }

    function setPaused(p) {
      userPaused = p;
      pauseBtn.setAttribute('aria-label', p ? 'Play stories' : 'Pause stories');
      pauseBtn.innerHTML = p
        ? '<svg width="14" height="14" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M7 4.5v15a1 1 0 0 0 1.5.86l12-7.5a1 1 0 0 0 0-1.72l-12-7.5A1 1 0 0 0 7 4.5z"/></svg>'
        : '<svg width="14" height="14" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><rect x="6" y="5" width="4" height="14" rx="1"/><rect x="14" y="5" width="4" height="14" rx="1"/></svg>';
      sync();
    }

    cards.forEach(function (card, i) {
      card.addEventListener('click', function () { if (i !== active) go(i); });
    });
    pauseBtn.addEventListener('click', function () { setPaused(!userPaused); });
    root.addEventListener('mouseenter', function () { hover = true; sync(); });
    root.addEventListener('mouseleave', function () { hover = false; sync(); });
    root.addEventListener('focusin', function () { focusIn = true; sync(); });
    root.addEventListener('focusout', function (e) { if (!root.contains(e.relatedTarget)) { focusIn = false; sync(); } });
    root.addEventListener('keydown', function (e) {
      if (e.key === 'ArrowRight') { e.preventDefault(); go(active + 1); }
      else if (e.key === 'ArrowLeft') { e.preventDefault(); go(active - 1); }
    });
    var touchX = null;
    stage.addEventListener('touchstart', function (e) { touchX = e.touches[0].clientX; }, { passive: true });
    stage.addEventListener('touchend', function (e) {
      if (touchX === null) return;
      var dx = e.changedTouches[0].clientX - touchX;
      touchX = null;
      if (Math.abs(dx) > 40) go(active + (dx < 0 ? 1 : -1));
    });
    document.addEventListener('visibilitychange', sync);
    if ('IntersectionObserver' in window) {
      new IntersectionObserver(function (entries) { visible = entries[0].isIntersecting; sync(); }, { threshold: 0.35 }).observe(stage);
    } else { visible = true; }

    var raf = 0;
    window.addEventListener('resize', function () {
      cancelAnimationFrame(raf);
      raf = requestAnimationFrame(function () { layout(false); });
    });

    cards[0].classList.add('is-active');
    layout(false);
    if (document.fonts && document.fonts.ready) document.fonts.ready.then(function () { layout(false); });
    setPaused(userPaused);
  }

  /* ---------- Footer visitor counter ----------
     Counts come from /api/visitors (api/visitors.js, which reads Google Analytics and is cached for 15 min).
     Nothing is shown until real numbers arrive: if the endpoint is not configured, fails, or the page is
     served without it (local preview), the footer looks exactly as before. */
  var VISIT_PERIODS = [
    { key: 'today', label: 'Today' },
    { key: 'week', label: 'Past 7 days' },
    { key: 'month', label: 'Past 30 days' },
    { key: 'year', label: 'Past year' }
  ];

  function initVisitorCounter() {
    var footerTop = document.querySelector('.site-footer .footer-top');
    if (!footerTop || !window.fetch) return;

    function render(data) {
      if (!data || VISIT_PERIODS.some(function (p) { return typeof data[p.key] !== 'number'; })) return;
      var box = document.createElement('div');
      box.className = 'footer-visits';
      box.setAttribute('role', 'region');
      box.setAttribute('aria-labelledby', 'footerVisitsTitle');
      box.innerHTML =
        '<p class="footer-visits-title" id="footerVisitsTitle">Visitors to this site</p>' +
        '<dl class="footer-visits-list">' +
        VISIT_PERIODS.map(function (p) {
          return '<div><dt>' + p.label + '</dt><dd>' + Math.max(0, Math.round(data[p.key])).toLocaleString('en-US') + '</dd></div>';
        }).join('') +
        '</dl>' +
        '<p class="footer-visits-note">Counted by Google Analytics, from visitors who accept cookies.</p>';
      footerTop.appendChild(box);
      requestAnimationFrame(function () { box.classList.add('is-ready'); });
    }

    function load() {
      fetch('/api/visitors', { headers: { accept: 'application/json' } })
        .then(function (r) { return r.ok ? r.json() : null; })
        .then(render)
        .catch(function () {});
    }

    // Only ask once the footer is close to view, so pages nobody scrolls to the end of make no request.
    if (!('IntersectionObserver' in window)) return load();
    var io = new IntersectionObserver(function (entries) {
      if (!entries.some(function (e) { return e.isIntersecting; })) return;
      io.disconnect();
      load();
    }, { rootMargin: '800px 0px' });
    io.observe(footerTop);
  }

  function init() {
    initConsent();
    initHeader();
    initForms();
    initTellForm();
    initReactions();
    initShare();
    initWriteBar();
    initStoriesHub();
    initSmoothScroll();
    initDrawer();
    initStories();   // before initMotion, so a previewed stories section is visible when reveals are measured
    initMotion();
    initHeroRise();
    initHeroDepth();
    initGallery();
    initVisitorCounter();
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init); else init();
})();

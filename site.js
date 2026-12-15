/* De Amsterdamse Zomer site.js v0.2: attribuutmodules. Bron: site.js in WEAREBORING/de-amsterdamse-zomer. Elke module start alleen als zijn data-d-attribuut op de pagina staat. */
(function () {
  'use strict';
  var reduce = window.matchMedia('(prefers-reduced-motion: reduce)');
  function each(sel, fn) { [].forEach.call(document.querySelectorAll(sel), fn); }
  function clamp(v, min, max) { return Math.min(max, Math.max(min, v)); }
  function num(el, attr, fallback) { var v = parseFloat(el.getAttribute(attr)); return isNaN(v) ? fallback : v; }

  /* data-d-year: zet het huidige jaar (bijvoorbeeld het copyright in de footer) */
  each('[data-d-year]', function (el) { el.textContent = new Date().getFullYear(); });

  /* data-d-form: eigen formuliernaam en redirect per instantie. Naam en redirect van een
     formulier in een component zijn niet aan props te koppelen; webflow.js leest data-name bij verzenden en
     data-redirect bij het starten, dus dit moet vóór Webflow.ready draaien (site.js staat in de footer). */
  each('[data-d-form-name], [data-d-form-redirect]', function (wrap) {
    var form = wrap.querySelector('form');
    if (!form) return;
    var name = (wrap.getAttribute('data-d-form-name') || '').trim();
    var redirect = (wrap.getAttribute('data-d-form-redirect') || '').trim();
    if (name) form.setAttribute('data-name', name);
    // Alleen paden op deze site ("/..."), geen externe of protocol-relatieve URL's ("//" of "/\", dat browsers als "//" lezen)
    if (/^\/(?![\/\\])/.test(redirect)) { form.setAttribute('data-redirect', redirect); form.setAttribute('redirect', redirect); }
  });

  /* Nieuwsbrief via Brevo: elk formulier met een action naar sibforms.com (de popup Pre-registratie, later ook de nieuwsbrief).
     Bij verzenden eerst het dataLayer-event brevo_form_submit voor de server side GTM (form_id uit data-form-name,
     user_email uit het veld EMAIL), dan op de achtergrond naar Brevo zoals Brevo's eigen script dat doet: POST met
     FormData naar action + '?isAjax=1', antwoord JSON { success }. Gelukt: naar /bedankt op dit domein, via een gewone
     interne link (zo speelt een eventuele paginaovergang mee). Mislukt: de Webflow-melding .w-form-fail. De knop staat uit zolang het
     verzoek loopt. De vaste velden van Brevo (honeypot email_address_check, locale, html_type) komen er hier bij.
     Capture-fase plus stopImmediatePropagation: webflow.js handelt het formulier niet af. De browservalidatie gaat
     vóór het submit-event. Zonder JS post het formulier gewoon naar Brevo, en Brevo stuurt door naar /bedankt.
     Staat het formulier in een popup (een <dialog>, zoals data-d-preregistratie), dan gaat die eerst dicht: een open dialog
     ligt in de top layer, boven alles. */
  document.addEventListener('submit', function (e) {
    var form = e.target;
    if (!form.matches || !form.matches('form[action*="sibforms.com"]')) return;
    e.preventDefault();
    e.stopImmediatePropagation();
    var btn = form.querySelector('[type="submit"]'), fail = form.parentNode.querySelector('.w-form-fail');
    if (btn && btn.disabled) return;
    var data = new FormData(form);
    window.dataLayer = window.dataLayer || [];
    window.dataLayer.push({ event: 'brevo_form_submit', form_id: form.getAttribute('data-form-name') || '', user_email: String(data.get('EMAIL') || '').trim() });
    data.set('email_address_check', '');
    data.set('locale', 'en');
    data.set('html_type', 'simple');
    if (btn) btn.disabled = true;
    if (fail) fail.style.display = 'none';
    fetch(form.action + '?isAjax=1', { method: 'POST', body: data })
      .then(function (r) { return r.json(); })
      .then(function (res) {
        if (!res || !res.success) throw new Error('Brevo');
        form.reset();
        var dlg = form.closest('dialog');
        if (dlg && dlg.open) { dlg.addEventListener('close', naarBedankt, { once: true }); dlg.close(); } else naarBedankt();
      })
      .catch(function () { if (fail) fail.style.display = 'block'; })
      .then(function () { if (btn) btn.disabled = false; });
  }, true);
  function naarBedankt() {
    var a = document.createElement('a');
    a.href = '/bedankt';
    document.body.appendChild(a);
    a.click();
    a.remove();
  }

  /* GSAP: gebruikt Webflow zelf al gsap (bijvoorbeeld voor de nav), dan nemen we die. Anders laden we hem van het
     Webflow-CDN; houd de versie gelijk aan die van Webflow. */
  var gsapWaiting;
  function withGsap(fn) {
    if (window.gsap) return fn(window.gsap);
    // Vragen meer modules hem tegelijk, dan maar één keer laden
    if (gsapWaiting) return gsapWaiting.push(fn);
    gsapWaiting = [fn];
    var s = document.createElement('script');
    s.src = 'https://cdn.prod.website-files.com/gsap/3.15.0/gsap.min.js';
    s.onload = function () { if (window.gsap) gsapWaiting.forEach(function (f) { f(window.gsap); }); };
    document.head.appendChild(s);
  }

  /* data-d-lenis (op body of page-wrapper): smooth scroll met Lenis, als het project dat wil. Afgesproken uitzondering op
     "alleen GSAP": Lenis vlakt alleen het scrollen met muiswiel en trackpad af en laat de gewone scroll staan, dus sticky en
     scroll-events blijven werken. Niet bij touch (standaard van Lenis) en niet bij reduced motion. Loopt op de ticker van GSAP.
     De css staat in site.css. Een element met data-lenis-prevent scrolt zelf. */
  var siteLenis = null;
  if (document.querySelector('[data-d-lenis]') && !reduce.matches) withGsap(function (gsap) {
    var s = document.createElement('script');
    s.src = 'https://cdn.jsdelivr.net/npm/lenis@1.3.26/dist/lenis.min.js';
    s.onload = function () {
      if (!window.Lenis) return;
      var lenis = siteLenis = new window.Lenis({ lerp: 0.09, wheelMultiplier: 0.9, anchors: true, autoRaf: false });
      gsap.ticker.add(function (t) { lenis.raf(t * 1000); });
      gsap.ticker.lagSmoothing(0);
    };
    document.head.appendChild(s);
  });

  /* data-d-nav (Global - Nav): dropdowns en het mobiele menu, zonder Navbar of Dropdown van Webflow.
     data-d-dropdown om elk menu met daarin -toggle (button) en -panel; data-d-nav-toggle (hamburger, onder 992px) opent
     data-d-nav-menu. Klik opent en sluit, op desktop met muis ook hover; Escape en een klik buiten de nav sluiten.
     Panelen en het mobiele menu staan in Webflow op display none: site.js zet display flex inline. */
  each('[data-d-nav]', function (nav) {
    var hover = window.matchMedia('(hover: hover) and (min-width: 992px)');
    var drops = [].slice.call(nav.querySelectorAll('[data-d-dropdown]'));
    var navToggle = nav.querySelector('[data-d-nav-toggle]');
    var menu = nav.querySelector('[data-d-nav-menu]');
    var gsap = null;
    if (drops.length) withGsap(function (g) { gsap = g; });
    function toggleOf(dd) { return dd.querySelector('[data-d-dropdown-toggle]'); }
    function isOpen(dd) { var t = toggleOf(dd); return !!t && t.getAttribute('aria-expanded') === 'true'; }
    function setDrop(dd, open) {
      var toggle = toggleOf(dd), panel = dd.querySelector('[data-d-dropdown-panel]');
      if (!toggle || !panel) return;
      var caret = toggle.querySelector('svg');
      toggle.setAttribute('aria-expanded', open);
      panel.style.display = open ? 'flex' : '';
      // Pijltje draait mee; zolang GSAP nog laadt springt hij
      if (caret && gsap) gsap.to(caret, { rotation: open ? 180 : 0, duration: reduce.matches ? 0 : 0.2, ease: 'power2.out', overwrite: true });
      else if (caret) caret.style.transform = open ? 'rotate(180deg)' : '';
    }
    function closeDrops(except) { drops.forEach(function (dd) { if (dd !== except && isOpen(dd)) setDrop(dd, false); }); }
    function setMenu(open) {
      if (!navToggle || !menu) return;
      navToggle.setAttribute('aria-expanded', open);
      menu.style.display = open ? 'flex' : '';
    }
    drops.forEach(function (dd) {
      var toggle = toggleOf(dd), timer;
      if (!toggle) return;
      toggle.addEventListener('click', function (e) {
        // Een muisklik op desktop opent alleen (de hover had hem al open); toetsenbord en touch wisselen
        var open = (e.detail > 0 && hover.matches) || !isOpen(dd);
        closeDrops(dd);
        setDrop(dd, open);
      });
      dd.addEventListener('mouseenter', function () { if (!hover.matches) return; clearTimeout(timer); closeDrops(dd); setDrop(dd, true); });
      // Vertraging: tussen knop en paneel zit een marge waar de muis even buiten de dropdown is
      dd.addEventListener('mouseleave', function () { if (hover.matches) timer = setTimeout(function () { setDrop(dd, false); }, 200); });
      dd.addEventListener('focusout', function (e) { if (e.relatedTarget && !dd.contains(e.relatedTarget)) setDrop(dd, false); });
    });
    if (navToggle && menu) navToggle.addEventListener('click', function () { setMenu(navToggle.getAttribute('aria-expanded') !== 'true'); });
    document.addEventListener('keydown', function (e) {
      if (e.key !== 'Escape') return;
      var open = drops.filter(isOpen)[0];
      if (open) { setDrop(open, false); toggleOf(open).focus(); }
      else if (navToggle && navToggle.getAttribute('aria-expanded') === 'true') { setMenu(false); navToggle.focus(); }
    });
    document.addEventListener('click', function (e) { if (!nav.contains(e.target)) { closeDrops(); setMenu(false); } });
  });

  /* data-d-preregistratie (op de native Modal van Webflow, een <dialog>; de popup Pre-registratie, component Global - Pre-registratie, met
     het Brevo-formulier pre-registratie, zie Nieuwsbrief via Brevo bovenaan). Openen: elk element met
     data-d-preregistratie-open en elke link met href="#pre-registratie" (zo werkt het ook via de prop Link van Button; zonder
     JS doet die link niets), en een bezoek met #pre-registratie in de URL (de hash gaat daarna uit de URL).
     site.js opent hem met showModal(): de rest van de pagina is inert en de browser geeft rol en aria-modal. De focus gaat
     naar het e-mailveld en Tab blijft in de popup; Escape, de sluitknop (data-d-preregistratie-sluit) en een klik op de laag
     ernaast sluiten, daarna gaat de focus terug naar wat hem opende. Zolang hij open is staat Lenis stil, zonder overflow
     hidden, en houdt touchmove op de laag de pagina erachter op telefoon stil. Een trigger in het
     open mobiele menu sluit eerst het menu. Animatie: de laag (::backdrop, opacity via de variabele
     --prereg-laag op de dialog, zie CSS - Popup) fadet in 0,3 s in, de kaart komt 2rem omhoog en schaalt van 0.96 naar 1
     (0,45 s, power3.out); sluiten 0,25 s (power2.in). Reduced motion: alleen een fade. De dialog ligt in de top layer, dus
     geen z-index. */
  each('[data-d-preregistratie]', function (dlg) {
    if (!dlg.showModal) return;
    var gsap = null, terug = null, sluiten = null, opLaag = false;
    var veld = dlg.querySelector('input[type="email"]');
    withGsap(function (g) { gsap = g; });
    function open(trigger) {
      if (dlg.open) return;
      terug = trigger || document.activeElement;
      if (siteLenis) siteLenis.stop();
      dlg.showModal();
      (veld || dlg).focus({ preventScroll: true });
      if (!gsap) return;
      var r = reduce.matches, rem = parseFloat(getComputedStyle(document.documentElement).fontSize);
      gsap.timeline()
        .fromTo(dlg, { '--prereg-laag': 0 }, { '--prereg-laag': 1, duration: 0.3, ease: 'power1.out' }, 0)
        .fromTo(dlg, { opacity: 0, y: r ? 0 : 2 * rem, scale: r ? 1 : 0.96 }, { opacity: 1, y: 0, scale: 1, duration: r ? 0.2 : 0.45, ease: r ? 'power1.out' : 'power3.out' }, 0);
    }
    function sluit() {
      if (!dlg.open || sluiten) return;
      if (!gsap) return dlg.close();
      var r = reduce.matches;
      sluiten = gsap.timeline({ onComplete: function () { dlg.close(); } })
        .to(dlg, { '--prereg-laag': 0, duration: 0.25, ease: 'power1.in' }, 0)
        .to(dlg, { opacity: 0, y: r ? 0 : 16, scale: r ? 1 : 0.98, duration: r ? 0.15 : 0.25, ease: 'power2.in' }, 0);
    }
    // Elke manier van dicht (ook Escape die de browser niet laat tegenhouden, of het formulier dat naar /bedankt gaat)
    dlg.addEventListener('close', function () {
      if (sluiten) { sluiten.kill(); sluiten = null; }
      if (gsap) { gsap.killTweensOf(dlg); gsap.set(dlg, { clearProps: 'all' }); }
      if (siteLenis) siteLenis.start();
      if (terug && terug.focus) terug.focus({ preventScroll: true });
      terug = null;
    });
    dlg.addEventListener('cancel', function (e) { e.preventDefault(); sluit(); });
    // De laag (::backdrop) hoort bij de dialog zelf; de kaart vult de dialog. Ook de muis neerzetten op de laag telt, anders
    // sluit tekst selecteren in het veld en loslaten ernaast de popup
    dlg.addEventListener('pointerdown', function (e) { opLaag = e.target === dlg; });
    dlg.addEventListener('click', function (e) {
      if ((e.target === dlg && opLaag) || e.target.closest('[data-d-preregistratie-sluit]')) sluit();
    });
    dlg.addEventListener('touchmove', function (e) { if (e.target === dlg) e.preventDefault(); }, { passive: false });
    dlg.addEventListener('keydown', function (e) {
      if (e.key !== 'Tab') return;
      var f = [].filter.call(dlg.querySelectorAll('a[href], button, input, select, textarea'), function (el) { return !el.disabled && el.getClientRects().length; });
      var i = f.indexOf(document.activeElement);
      if (e.shiftKey && i <= 0) { e.preventDefault(); f[f.length - 1].focus(); }
      else if (!e.shiftKey && i === f.length - 1) { e.preventDefault(); f[0].focus(); }
    });
    document.addEventListener('click', function (e) {
      var t = e.target.closest && e.target.closest('[data-d-preregistratie-open], a[href="#pre-registratie"]');
      if (!t) return;
      // Ook geen hashsprong en geen ankerscroll van Lenis (die doet niets zolang hij stilstaat)
      e.preventDefault();
      var toggle = t.closest('[data-d-nav-menu]') && document.querySelector('[data-d-nav-toggle][aria-expanded="true"]');
      if (toggle) toggle.click();
      open(toggle || t);
    });
    if (location.hash === '#pre-registratie') {
      history.replaceState(null, '', location.pathname + location.search);
      withGsap(function () { open(null); });
    }
  });

  /* data-d-video="<https-url van een mp4>": stille video die doorloopt over het eerste <img> in het element (de poster).
     Pauzeert buiten beeld; bij reduced motion blijft de poster staan. Een leeg attribuut laat Webflow weg: dan gebeurt niets. */
  each('[data-d-video]', function (el) {
    var src = (el.getAttribute('data-d-video') || '').trim();
    if (!/^https:\/\//.test(src) || reduce.matches) return;
    var poster = el.querySelector('img');
    var v = document.createElement('video');
    v.muted = true; v.loop = true; v.playsInline = true; v.preload = 'metadata';
    v.setAttribute('muted', 'muted'); v.setAttribute('playsinline', 'playsinline'); v.setAttribute('aria-hidden', 'true');
    if (poster) v.poster = poster.currentSrc || poster.src;
    v.src = src;
    v.style.cssText = 'position:absolute;top:0;left:0;width:100%;height:100%;object-fit:cover;pointer-events:none';
    if (getComputedStyle(el).position === 'static') el.style.position = 'relative';
    if (poster && poster.parentNode === el) el.insertBefore(v, poster.nextSibling); else el.appendChild(v);
    new IntersectionObserver(function (e) {
      if (e[0].isIntersecting) { var p = v.play(); if (p) p.catch(function () {}); } else v.pause();
    }).observe(el);
  });

  /* data-d-hover: hover-animatie met GSAP, alleen op desktop met muis.
     data-d-hover op het element waar je overheen gaat; kinderen met data-d-hover-x en/of -y (rem, px of %) en/of
     data-d-hover-scale bewegen mee. Duur in seconden: data-d-hover-duration (standaard 0.6) en -duration-out (0.4).
     Na het teruggaan neemt de class de stijl weer over (clearProps). */
  var hovers = document.querySelectorAll('[data-d-hover]');
  if (hovers.length) withGsap(function (gsap) {
    var desktop = window.matchMedia('(hover: hover) and (min-width: 992px)');
    function axis(t, name, vars) {
      var v = t.getAttribute('data-d-hover-' + name);
      if (v === null) return;
      var pct = /%$/.test(v);
      vars[name] = pct ? 0 : v;
      vars[name + 'Percent'] = pct ? parseFloat(v) : 0;
    }
    [].forEach.call(hovers, function (trigger) {
      var targets = [].filter.call(trigger.querySelectorAll('[data-d-hover-x], [data-d-hover-y], [data-d-hover-scale]'), function (t) {
        return t.closest('[data-d-hover]') === trigger;
      });
      if (!targets.length) return;
      trigger.addEventListener('mouseenter', function () {
        if (!desktop.matches || reduce.matches) return;
        targets.forEach(function (t) {
          // Ruststand uit de class (ook een translate in %) onthouden, zodat het terugkeren klopt
          if (!t._hoverRest) t._hoverRest = { x: gsap.getProperty(t, 'x'), y: gsap.getProperty(t, 'y'), xPercent: gsap.getProperty(t, 'xPercent'), yPercent: gsap.getProperty(t, 'yPercent'), scale: gsap.getProperty(t, 'scale') };
          var vars = { duration: num(t, 'data-d-hover-duration', 0.6), ease: 'expo.out', overwrite: true };
          axis(t, 'x', vars);
          axis(t, 'y', vars);
          if (t.hasAttribute('data-d-hover-scale')) vars.scale = num(t, 'data-d-hover-scale', 1);
          gsap.to(t, vars);
        });
      });
      trigger.addEventListener('mouseleave', function () {
        targets.forEach(function (t) {
          var rest = t._hoverRest;
          if (!rest) return;
          gsap.to(t, { x: rest.x, y: rest.y, xPercent: rest.xPercent, yPercent: rest.yPercent, scale: rest.scale, duration: num(t, 'data-d-hover-duration-out', 0.4), ease: 'expo.out', overwrite: true,
            onComplete: function () { gsap.set(t, { clearProps: 'transform' }); t._hoverRest = null; } });
        });
      });
    });
  });
})();

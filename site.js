/* De Amsterdamse Zomer site.js v0.4: attribuutmodules. Bron: site.js in WEAREBORING/amsterdamse-zomer-code. Elke module start alleen als zijn data-d-attribuut op de pagina staat.
   Alles wat in de pagina zelf staat, start via SiteD.start(container) en stopt via SiteD.stop(). Een paginaovergang (Barba) roept die twee aan;
   nav, Lenis, formulierverzending en de popup staan daarbuiten en draaien één keer. */
(function () {
  'use strict';
  var reduce = window.matchMedia('(prefers-reduced-motion: reduce)');
  function each(sel, fn, root) { [].forEach.call((root || document).querySelectorAll(sel), fn); }
  var modules = [], stops = [];
  // Een module krijgt elk element met de selector en geeft eventueel een functie terug die alles weer opruimt
  function module(sel, fn) { modules.push(function (root) { each(sel, function (el) { var stop = fn(el); if (stop) stops.push(stop); }, root); }); }
  function clamp(v, min, max) { return Math.min(max, Math.max(min, v)); }
  function num(el, attr, fallback) { var v = parseFloat(el.getAttribute(attr)); return isNaN(v) ? fallback : v; }

  /* data-d-year: zet het huidige jaar (bijvoorbeeld het copyright in de footer) */
  module('[data-d-year]', function (el) { el.textContent = new Date().getFullYear(); });

  /* data-d-form: eigen formuliernaam en redirect per instantie. Naam en redirect van een
     formulier in een component zijn niet aan props te koppelen; webflow.js leest data-name bij verzenden en
     data-redirect bij het starten, dus dit moet vóór Webflow.ready draaien (site.js staat in de footer). */
  module('[data-d-form-name], [data-d-form-redirect]', function (wrap) {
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
    document.addEventListener('click', function (e) { if (!nav.contains(e.target) || (menu && menu.contains(e.target) && e.target.closest('a'))) { closeDrops(); setMenu(false); } });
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
  module('[data-d-video]', function (el) {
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
    var io = new IntersectionObserver(function (e) {
      if (e[0].isIntersecting) { var p = v.play(); if (p) p.catch(function () {}); } else v.pause();
    });
    io.observe(el);
    return function () { io.disconnect(); v.pause(); v.remove(); };
  });

  /* data-d-hover: hover-animatie met GSAP, alleen op desktop met muis.
     data-d-hover op het element waar je overheen gaat; kinderen met data-d-hover-x en/of -y (rem, px of %) en/of
     data-d-hover-scale bewegen mee. Duur in seconden: data-d-hover-duration (standaard 0.6) en -duration-out (0.4).
     Na het teruggaan neemt de class de stijl weer over (clearProps). */
  module('[data-d-hover]', function (trigger) { withGsap(function (gsap) {
    var desktop = window.matchMedia('(hover: hover) and (min-width: 992px)');
    function axis(t, name, vars) {
      var v = t.getAttribute('data-d-hover-' + name);
      if (v === null) return;
      var pct = /%$/.test(v);
      vars[name] = pct ? 0 : v;
      vars[name + 'Percent'] = pct ? parseFloat(v) : 0;
    }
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
  }); });

  /* Beweging: één set tempo's en versnellingen voor de hele site. Bij reduced motion beweegt niets en staat alles er meteen. */
  var EASE = { main: 'power3.out', punch: 'power4.in', smooth: 'power2.inOut' }, DUR = { fast: 0.3, base: 0.8, slow: 1.1 };
  function rem(v) { return v * parseFloat(getComputedStyle(document.documentElement).fontSize); }
  function load(src, fn) { var s = document.createElement('script'); s.src = src; s.onload = fn; document.head.appendChild(s); return s; }
  var splitWaiting;
  function withSplit(fn) {
    if (window.SplitText) return fn(window.SplitText);
    if (splitWaiting) return splitWaiting.push(fn);
    splitWaiting = [fn];
    function go() { splitWaiting.forEach(function (f) { f(window.SplitText); }); splitWaiting = null; }
    // Lukt laden niet, dan komt de titel als één blok binnen
    load('https://cdn.prod.website-files.com/gsap/3.15.0/SplitText.min.js', go).onerror = go;
  }
  // Eén keer uitvoeren zodra het element in beeld komt (of al voorbij is)
  function onView(el, amount, fn) {
    var io = new IntersectionObserver(function (e) {
      if (!e[0].isIntersecting && e[0].boundingClientRect.top > 0) return;
      io.disconnect(); fn();
    }, { threshold: amount });
    io.observe(el);
    return function () { io.disconnect(); };
  }

  /* data-d-reveal: binnenkomen bij scrollen, één keer. Leeg: een tekstgroep, koppen komen per regel binnen, de rest erna.
     "kaarten": de kaarten (CMS-items, of anders de directe kinderen) komen na elkaar omhoog.
     De inhoud is verborgen vanaf de start van dit script; komt GSAP niet binnen 3 s, dan verschijnt alles gewoon. */
  module('[data-d-reveal]', function (el) {
    if (reduce.matches) return;
    var cards = el.getAttribute('data-d-reveal') === 'kaarten', list = [], tweens = [], splits = [], off = false;
    if (cards) {
      list = [].slice.call(el.querySelectorAll('.w-dyn-item'));
      if (!list.length) list = [].slice.call(el.children);
    } else (function add(node) {
      [].forEach.call(node.children, function (c) {
        if (/^H[1-6]$/.test(c.tagName) || !c.querySelector('h1, h2, h3, h4, h5, h6')) list.push(c); else add(c);
      });
    })(el);
    if (!list.length) return;
    function show() { list.forEach(function (t) { t.style.opacity = ''; }); }
    list.forEach(function (t) { t.style.opacity = 0; });
    var safe = setTimeout(show, 3000);
    var unsee = function () {};
    withGsap(function (gsap) { withSplit(function (SplitText) { (document.fonts ? document.fonts.ready : Promise.resolve()).then(function () {
      if (off) return;
      unsee = onView(el, cards ? 0.1 : 0.4, function () {
        clearTimeout(safe);
        var at = 0;
        list.forEach(function (t, i) {
          if (!cards && SplitText && /^H[1-6]$/.test(t.tagName)) {
            var split = new SplitText(t, { type: 'lines', aria: 'none' });
            splits.push(split);
            t.style.opacity = '';
            tweens.push(gsap.from(split.lines, { y: rem(3), rotation: 2, opacity: 0, transformOrigin: '0% 100%', duration: DUR.slow, ease: EASE.main, stagger: 0.12, delay: at,
              onComplete: function () { split.revert(); } }));
            at += 0.12 * split.lines.length + 0.1;
          } else {
            tweens.push(gsap.fromTo(t, { y: rem(cards ? 3 : 1.25), opacity: 0 }, { y: 0, opacity: 1, duration: DUR.base, ease: EASE.main, delay: cards ? Math.min(i, 6) * 0.09 : at, clearProps: 'opacity,transform' }));
            if (!cards) at += 0.12;
          }
        });
      });
      // Pas nu wacht de inhoud echt op het scrollen
      clearTimeout(safe);
    }); }); });
    return function () { off = true; clearTimeout(safe); unsee(); tweens.forEach(function (t) { t.kill(); }); splits.forEach(function (x) { x.revert(); }); show(); };
  });

  /* data-d-stamp: een stempel die op zijn plek klapt; de rij eromheen veert even mee. De draaiing komt uit de class. */
  module('[data-d-stamp]', function (el) {
    if (reduce.matches || !el.getClientRects().length) return;
    var tl, off = false, unsee = function () {}, row = el.parentElement;
    el.style.opacity = 0;
    var safe = setTimeout(function () { el.style.opacity = ''; }, 3000);
    withGsap(function (gsap) {
      clearTimeout(safe);
      if (off) return;
      unsee = onView(el, 0.6, function () {
        tl = gsap.timeline({ delay: 0.7 })
          .fromTo(el, { scale: 2.6, opacity: 0 }, { scale: 1, opacity: 1, duration: DUR.fast, ease: EASE.punch })
          .fromTo(row, { y: rem(0.375) }, { y: 0, duration: 0.6, ease: 'elastic.out(1.1, 0.35)', clearProps: 'transform' })
          .set(el, { clearProps: 'opacity,transform' });
      });
    });
    return function () { off = true; clearTimeout(safe); unsee(); if (tl) tl.kill(); el.style.opacity = ''; };
  });

  /* data-d-slider: een rij die je sleept, veegt of met pijlen en stippen bedient. De rij zelf (role="list") scrolt gewoon,
     dus zonder script werkt vegen ook. Op brede schermen begint hij met de derde kaart in het midden, zoals in het ontwerp. */
  module('[data-d-slider]', function (el) {
    var list = el.querySelector('[role="list"]'), controls = el.querySelector('[data-d-slider-controls]');
    if (!list || list.children.length < 2) return;
    var prev = el.querySelector('[data-d-slider-prev]'), next = el.querySelector('[data-d-slider-next]'), dots = el.querySelector('[data-d-slider-dots]');
    var gsap = null, tween = null, pages = [], drag = null, moved = false, width = 0, goal = 0;
    withGsap(function (g) { gsap = g; });
    function max() { return list.scrollWidth - list.clientWidth; }
    function centers() {
      var base = list.getBoundingClientRect().left - list.scrollLeft, half = list.clientWidth / 2, halfCard = list.children[0].getBoundingClientRect().width / 2;
      return [].map.call(list.children, function (c) { var r = c.getBoundingClientRect(); return clamp(r.left - base + r.width / 2 - half, 0, max()); })
        // Standen vlak bij een rand vallen weg, anders lijkt een klik op de pijl niets te doen
        .filter(function (x, i, all) { return !i || (x > all[i - 1] && x > halfCard && (x === max() || max() - x > halfCard)); });
    }
    function startAt() { var c = list.children[2].getBoundingClientRect(), l = list.getBoundingClientRect(); return c.left - l.left + list.scrollLeft + c.width / 2 - list.clientWidth / 2; }
    function nearest(arr, x) { return arr.reduce(function (b, v, i) { return Math.abs(v - x) < Math.abs(arr[b] - x) ? i : b; }, 0); }
    function go(x) {
      if (tween) tween.kill();
      x = goal = clamp(x, 0, max());
      if (!gsap || reduce.matches) { list.scrollLeft = x; return; }
      // Tijdens de tween staat vastklikken uit, anders trekt de browser aan de rij
      list.style.scrollSnapType = 'none';
      tween = gsap.to(list, { scrollLeft: x, duration: DUR.base, ease: EASE.main, onComplete: function () { list.style.scrollSnapType = ''; } });
    }
    function mark() {
      var at = nearest(pages, list.scrollLeft);
      if (dots) [].forEach.call(dots.children, function (d, i) { if (i === at) d.setAttribute('aria-current', 'true'); else d.removeAttribute('aria-current'); });
      if (prev) prev.disabled = list.scrollLeft < 2;
      if (next) next.disabled = list.scrollLeft > max() - 2;
    }
    function build() {
      if (list.clientWidth === width) return;
      var first = !width; width = list.clientWidth;
      var stops = centers(), card = list.children[0].getBoundingClientRect().width || 1;
      var count = max() > 2 ? clamp(Math.ceil(max() / (card * Math.max(1, Math.floor(width / card)))) + 1, 2, 6) : 1;
      if (first && width / card >= 3 && list.children.length > 2) { list.style.scrollSnapType = 'none'; list.scrollLeft = startAt(); list.style.scrollSnapType = ''; }
      var start = first ? list.scrollLeft : pages[0] || 0;
      pages = [];
      for (var i = 0; i < count; i++) { var p = stops[nearest(stops, start + (max() - start) * i / Math.max(1, count - 1))]; if (pages.indexOf(p) < 0) pages.push(p); }
      if (dots) {
        dots.textContent = '';
        pages.forEach(function (p, i) {
          var b = document.createElement('button');
          b.type = 'button'; b.className = 'slider_dot'; b.setAttribute('aria-label', 'Ga naar deel ' + (i + 1) + ' van ' + pages.length);
          b.addEventListener('click', function () { go(p); });
          dots.appendChild(b);
        });
      }
      if (controls) controls.classList.toggle('is-ready', count > 1);
      mark();
    }
    function step(dir) {
      var stops = centers();
      // Bij snel klikken telt de kaart waar hij naartoe onderweg is
      go(stops[clamp(nearest(stops, tween && tween.isActive() ? goal : list.scrollLeft) + dir, 0, stops.length - 1)]);
    }
    function back() { step(-1); }
    function forth() { step(1); }
    function down(e) {
      if (e.pointerType !== 'mouse' || e.button) return;
      if (tween) tween.kill();
      drag = { x: e.clientX, from: list.scrollLeft, last: e.clientX, t: e.timeStamp, v: 0 }; moved = false;
    }
    function move(e) {
      if (!drag) return;
      var d = e.clientX - drag.x;
      if (!moved && Math.abs(d) < 5) return;
      if (!moved) { moved = true; list.style.scrollSnapType = 'none'; list.classList.add('is-dragging'); }
      var dt = Math.max(1, e.timeStamp - drag.t);
      drag.v = 0.7 * (e.clientX - drag.last) / dt + 0.3 * drag.v; drag.last = e.clientX; drag.t = e.timeStamp;
      list.scrollLeft = drag.from - d;
    }
    function up(e) {
      if (!drag) return;
      var v = e.timeStamp - drag.t > 80 ? 0 : drag.v, from = drag.from; drag = null;
      if (!moved) return;
      list.classList.remove('is-dragging');
      // Op de dichtstbijzijnde kaart eindigen; een korte veeg gaat precies één kaart verder
      var stops = centers(), at = nearest(stops, list.scrollLeft);
      if (at === nearest(stops, from) && Math.abs(v) > 0.2) at = clamp(at - Math.sign(v), 0, stops.length - 1);
      go(stops[at]);
    }
    // Na slepen geen klik op een kaart, en het beeld zelf versleep je niet
    function click(e) { if (moved) { e.preventDefault(); e.stopPropagation(); moved = false; } }
    function noDrag(e) { e.preventDefault(); }
    list.classList.add('is-draggable');
    list.addEventListener('scroll', mark, { passive: true });
    list.addEventListener('pointerdown', down); window.addEventListener('pointermove', move); window.addEventListener('pointerup', up); window.addEventListener('pointercancel', up);
    list.addEventListener('click', click, true); list.addEventListener('dragstart', noDrag);
    if (prev) prev.addEventListener('click', back);
    if (next) next.addEventListener('click', forth);
    var ro = new ResizeObserver(build); ro.observe(list);
    build();
    return function () {
      ro.disconnect(); if (tween) tween.kill();
      window.removeEventListener('pointermove', move); window.removeEventListener('pointerup', up); window.removeEventListener('pointercancel', up);
    };
  });

  /* data-d-quotes: wisselt quotes af als er twee of meer zijn. Wisselt elke 7 s zelf, tot iemand een pijl gebruikt; staat stil onder
     de muis, bij toetsenbordfocus, buiten beeld en bij reduced motion. */
  module('[data-d-quotes]', function (el) {
    var list = el.querySelector('.quotes_list'), items = list ? [].slice.call(list.children) : [];
    if (items.length < 2) return;
    var at = 0, timer = null, seen = false, hold = false, used = false, gsap = null;
    withGsap(function (g) { gsap = g; });
    function set(i, on) { items[i].style.visibility = on ? 'visible' : 'hidden'; items[i].style.opacity = on ? 1 : 0; items[i].classList.toggle('is-active', on); }
    items.forEach(function (q, i) { set(i, i === 0); });
    function show(to, dir) {
      to = (to + items.length) % items.length;
      var from = at; at = to;
      items.forEach(function (q, i) { if (gsap) gsap.killTweensOf(q); if (i !== from) set(i, false); });
      if (!gsap || reduce.matches) { set(from, false); set(to, true); return; }
      items[from].classList.remove('is-active'); items[to].classList.add('is-active');
      gsap.to(items[from], { autoAlpha: 0, x: rem(-2 * dir), duration: DUR.fast, ease: EASE.smooth });
      gsap.fromTo(items[to], { autoAlpha: 0, x: rem(2 * dir) }, { autoAlpha: 1, x: 0, duration: DUR.base, delay: 0.2, ease: EASE.main });
    }
    function plan() {
      clearInterval(timer);
      if (seen && !hold && !used && !reduce.matches) timer = setInterval(function () { show(at + 1, 1); }, 7000);
    }
    each('[data-d-slider-prev], [data-d-slider-next]', function (b) {
      b.classList.add('is-ready');
      b.addEventListener('click', function () { var d = b.hasAttribute('data-d-slider-next') ? 1 : -1; used = true; list.setAttribute('aria-live', 'polite'); plan(); show(at + d, d); });
    }, el);
    el.addEventListener('mouseenter', function () { hold = true; plan(); });
    el.addEventListener('mouseleave', function () { hold = false; plan(); });
    el.addEventListener('focusin', function () { hold = true; plan(); });
    el.addEventListener('focusout', function () { hold = false; plan(); });
    var io = new IntersectionObserver(function (e) { seen = e[0].isIntersecting; plan(); }); io.observe(el);
    return function () { io.disconnect(); clearInterval(timer); if (gsap) gsap.killTweensOf(items); };
  });

  /* data-d-marquee="links" of "rechts": een rij die eindeloos doorloopt en versnelt als je scrolt. Het eerste kind is de lijst;
     die wordt gekopieerd tot het scherm vol is. Staat stil onder de muis en buiten beeld. Reduced motion: een gewone rij die je kunt vegen. */
  module('[data-d-marquee]', function (row) {
    var list = row.firstElementChild;
    if (!list || !list.children.length || reduce.matches) return;
    var dir = row.getAttribute('data-d-marquee') === 'rechts' ? 1 : -1, copies = [], w = 0, x = null, seen = false, hover = false, speed = 0, last = window.scrollY, gsap = null, off = false;
    function copy(node) { var c = node.cloneNode(true); c.setAttribute('aria-hidden', 'true'); copies.push(c); return c; }
    // Kaarten staan om en om op hun kop: bij een oneven aantal eerst de set verdubbelen, anders klopt de naad niet
    if (list.children.length % 2) [].slice.call(list.children).forEach(function (c) { list.appendChild(copy(c)); });
    row.style.display = 'flex'; list.style.flexShrink = 0;
    var sets = [];
    function build() {
      w = list.getBoundingClientRect().width;
      if (!w) return;
      while (w * sets.length < row.clientWidth) { var c = copy(list); sets.push(c); row.appendChild(c); }
      if (x === null) x = -w * 0.15;
    }
    function tick(t, dt) {
      var y = window.scrollY, push = clamp(Math.abs(y - last) / dt, 0, 4); last = y;
      if (!seen || !w) return;
      speed += ((hover ? 0 : 1) + push * 2.5 - speed) * Math.min(1, dt / 220);
      x += dir * speed * rem(2.5) * dt / 1000;
      x = -(((-x) % w + w) % w);
      var tr = 'translate3d(' + x + 'px,0,0)';
      list.style.transform = tr; sets.forEach(function (s) { s.style.transform = tr; });
    }
    function enter(e) { if (e.pointerType === 'mouse') hover = true; }
    function leave() { hover = false; }
    row.addEventListener('pointerenter', enter); row.addEventListener('pointerleave', leave);
    var io = new IntersectionObserver(function (e) { seen = e[0].isIntersecting; }); io.observe(row);
    var ro = new ResizeObserver(build); ro.observe(row); ro.observe(list);
    build();
    withGsap(function (g) { if (off) return; gsap = g; gsap.ticker.add(tick); });
    return function () { off = true; io.disconnect(); ro.disconnect(); if (gsap) gsap.ticker.remove(tick); copies.forEach(function (c) { c.remove(); }); list.style.transform = ''; };
  });

  window.SiteD = {
    start: function (root) { modules.forEach(function (m) { m(root || document); }); },
    stop: function () { stops.splice(0).forEach(function (f) { f(); }); }
  };
  window.SiteD.start(document);
})();

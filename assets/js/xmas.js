/* Christmas: falling snow and a sleigh across the top of every page.
   ---------------------------------------------------------------------------
   Only runs when the theme detector in base.njk has set data-theme="xmas" on
   <html>, which happens from the visitor's own date (22-26 Dec, themes.yml)
   or from ?theme=xmas. On any other day this file returns on its first line.

   Three rules this keeps, and why:

   1. Nothing crosses a line of text. The snow is capped at the same .34 alpha
      as the painted starfield and snow in themes.css, for the same measured
      reason: on a phone the copy runs full width and a flake lands inside a
      line box. The sleigh only flies in the empty band between the fixed
      navigation and the first piece of content; if a page has no room for it
      there, it is left out on that page rather than squeezed in.

   2. Motion can be stopped. WCAG 2.2.2 requires a pause for anything that
      moves for longer than five seconds, so there is a real button, and the
      choice is remembered (localStorage) so a visitor who paused it is not
      made to pause it again on every page.

   3. Reduced motion is respected before anything moves. A visitor whose
      system asks for reduced motion gets a still frame: flakes in place,
      sleigh parked, button offering to play it.

   The Santa is drawn for this site. Santa Claus is a public-domain figure, but
   particular depictions are not, so there is no Coca-Cola styling here, and no
   red-nosed lead reindeer: Rudolph is a protected character. */
(function () {
  var html = document.documentElement;
  if (html.getAttribute('data-theme') !== 'xmas') return;

  var main = document.querySelector('main');
  var top = main && main.querySelector(':scope > section');
  if (!top) return;

  var STORE = 'nt-xmas-motion';
  var reduce = window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches;
  var stored = null;
  try { stored = localStorage.getItem(STORE); } catch (e) {}
  var playing = stored ? stored === 'on' : !reduce;

  var dark = top.classList.contains('hero-lab') ||
             top.classList.contains('faq-page-hero') ||
             top.classList.contains('compat-section');
  top.classList.add('xmas-top');
  if (dark) top.classList.add('is-dark');
  html.classList.add('xmas-live');

  var sky = document.createElement('div');
  sky.className = 'xmas-sky';
  sky.setAttribute('aria-hidden', 'true');
  var canvas = document.createElement('canvas');
  sky.appendChild(canvas);
  top.insertBefore(sky, top.firstChild);
  var ctx = canvas.getContext('2d');

  /* Sleigh, flying left to right: sack, Santa, sleigh, harness, three
     reindeer. One colour (currentColor), set per surface in themes.css. */
  var deer =
    '<ellipse cx="20" cy="24" rx="13" ry="6.5"/>' +
    '<path d="M29 21Q33 15 36.5 10.5L40.5 12.5Q36.5 18 33.5 25Z"/>' +
    '<ellipse cx="40.5" cy="11" rx="5" ry="3" transform="rotate(18 40.5 11)"/>' +
    '<path d="M6.5 21l-4.5-3.5 1 5.5z"/>' +
    '<g fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round">' +
    '<path d="M36.5 8L33.5 1.5M34.8 4.6L30.8 3.4M38.8 7.8L40.6 1.2M39.6 4.4L43.4 3.2"/>' +
    /* Legs in two pairs, each swung from its own hip by gallop() below. */
    '<path class="leg-f" d="M30 27L39 31.5M28 28.5L35.5 36"/>' +
    '<path class="leg-b" d="M11 27L2 30.5M13 28.5L5.5 36"/>' +
    '</g>';
  var svg =
    '<svg class="xmas-sleigh" viewBox="0 0 240 58" fill="currentColor">' +
    '<path d="M70 27L216 30" fill="none" stroke="currentColor" stroke-width="1.3"/>' +
    '<circle cx="20" cy="21" r="10"/><path d="M14 13l4.5-6.5 5 6.5z"/>' +
    '<ellipse cx="38" cy="23" rx="10" ry="11"/>' +
    '<circle cx="40" cy="10.5" r="5.5"/>' +
    '<path d="M34.5 7.5C35 1 41.5-.5 45.5 6.5Z"/>' +
    '<path d="M37 2.8Q31 .2 26.8 4.6" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round"/>' +
    '<circle cx="26" cy="5.4" r="2.4"/>' +
    '<rect x="33.5" y="6" width="13" height="2.8" rx="1.4"/>' +
    '<path d="M45 21Q56 23 66 27" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round"/>' +
    '<path d="M4 30H58Q63 30 64 24L65 18Q71 18 71 24Q71 42 53 44H14Q4 44 4 34Z"/>' +
    '<path d="M2 51H61Q73 51 75 43" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round"/>' +
    '<path d="M16 44V51M50 44V51" stroke="currentColor" stroke-width="2.2"/>' +
    '<g transform="translate(92 6)">' + deer + '</g>' +
    '<g transform="translate(138 4)">' + deer + '</g>' +
    '<g transform="translate(184 6)">' + deer + '</g>' +
    '</svg>';
  sky.insertAdjacentHTML('beforeend', svg);
  var sleigh = sky.querySelector('.xmas-sleigh');
  var legsF = sleigh.querySelectorAll('.leg-f'), legsB = sleigh.querySelectorAll('.leg-b');

  /* Gallop: front and back pairs swing in opposition about their hips, about
     two strides a second, each reindeer a little out of step with the one in
     front so the team does not move like one stamped shape. Driven from the
     same frame loop as everything else, so Pause stops the legs too. */
  function gallop(t) {
    for (var i = 0; i < legsF.length; i++) {
      var a = Math.sin(t / 80 + i * 1.3) * 24;
      legsF[i].setAttribute('transform', 'rotate(' + a.toFixed(1) + ' 29 27.5)');
      legsB[i].setAttribute('transform', 'rotate(' + (-a).toFixed(1) + ' 12 27.5)');
    }
  }

  var btn = document.createElement('button');
  btn.type = 'button';
  btn.className = 'xmas-toggle';
  top.appendChild(btn);
  function label() {
    btn.textContent = playing ? 'Pause animation' : 'Play animation';
    btn.setAttribute('aria-pressed', playing ? 'false' : 'true');
  }
  label();

  var W = 0, H = 0, flakes = [], sleighW = 220, sleighH = 53, band = null;
  var flight = { x: 0, wait: 0 };
  /* Flakes are white everywhere. On a pale top they were pine first, and a
     pine flake is darker than the page, so it lowers contrast for dark text:
     under the scan page's grey label one took it to 3.6:1, and at a lower
     alpha still to 4.46. A white flake can only lighten what is behind it,
     so over dark text on a pale ground it can never cost contrast, at any
     alpha. It shows because the top of a pale section is tinted pine.
     On the dark tops the .34 cap is the measured one (see themes.css). */
  var flakeRGB = '255,255,255';
  var maxA = dark ? 0.34 : 0.9;

  function rand(a, b) { return a + Math.random() * (b - a); }

  /* Free band: from the bottom of the fixed nav to the top of the first thing
     in the section that is actually on screen. */
  function measureBand() {
    var nav = document.getElementById('navbar');
    var navH = nav ? nav.getBoundingClientRect().height : 0;
    var secTop = top.getBoundingClientRect().top + window.scrollY;
    var content = top.querySelector('.hero-content, .container');
    var first = content;
    if (content) {
      var kids = content.querySelectorAll('*');
      for (var i = 0; i < kids.length; i++) {
        var r = kids[i].getBoundingClientRect();
        if (r.height > 0 && r.width > 0) { first = kids[i]; break; }
      }
    }
    var firstTop = first ? first.getBoundingClientRect().top + window.scrollY - secTop : 0;
    var from = Math.max(navH - secTop, 0) + 6;
    var room = firstTop - from - 6;
    return { y: from + (room - sleighH) / 2, short: sleighH - room };
  }

  /* Most pages leave about 50-60px between the navigation and their first
     line, which is less than the sleigh needs. Rather than drop the sleigh on
     those pages, the section is given the missing pixels as extra top padding,
     for the five days the theme runs. Capped at 60px so a page whose content
     genuinely starts under the nav is not pushed down by a screen. */
  /* Most top sections set padding-top:9rem in their own style attribute, so
     the original inline value is kept and put back, never cleared: clearing
     it dropped the About page to the class default of 4rem on a phone and put
     its first line under the navigation. */
  var basePad = null, inlinePad = top.style.getPropertyValue('padding-top'),
      inlinePri = top.style.getPropertyPriority('padding-top');
  function makeRoom() {
    top.style.setProperty('padding-top', inlinePad, inlinePri);
    if (!inlinePad) top.style.removeProperty('padding-top');
    if (basePad === null) basePad = parseFloat(getComputedStyle(top).paddingTop) || 0;
    var b = measureBand();
    if (b.short > 0 && b.short <= 60) {
      top.style.setProperty('padding-top', (basePad + b.short + 4) + 'px', 'important');
      b = measureBand();
    }
    return b.short <= 0 ? b : null;
  }

  function size() {
    var r = top.getBoundingClientRect();
    W = r.width; H = r.height;
    var dpr = Math.min(window.devicePixelRatio || 1, 2);
    canvas.width = Math.round(W * dpr);
    canvas.height = Math.round(H * dpr);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    sleighW = W < 720 ? 140 : 190;
    sleighH = sleighW * 58 / 240;
    sky.style.setProperty('--sleigh-w', sleighW + 'px');
    band = makeRoom();
    sleigh.style.display = band ? '' : 'none';
    /* Extra padding makes the section taller; size the canvas to the result. */
    r = top.getBoundingClientRect();
    if (Math.abs(r.height - H) > 1) {
      H = r.height;
      canvas.height = Math.round(H * dpr);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    }
    var want = Math.round(Math.min(110, Math.max(30, W * H / 14000)));
    while (flakes.length < want) flakes.push(newFlake(true));
    flakes.length = want;
  }

  function newFlake(anywhere) {
    return {
      x: rand(0, W), y: anywhere ? rand(0, H) : rand(-20, -4),
      r: rand(0.8, 2.4), v: rand(0.25, 0.8), drift: rand(0, Math.PI * 2),
      a: rand(maxA * 0.45, maxA)
    };
  }

  function drawSnow(step) {
    ctx.clearRect(0, 0, W, H);
    for (var i = 0; i < flakes.length; i++) {
      var f = flakes[i];
      if (step) {
        f.drift += 0.012;
        f.y += f.v * (1 + f.r * 0.25);
        f.x += Math.sin(f.drift) * 0.35;
        if (f.y > H + 4) flakes[i] = f = newFlake(false);
      }
      ctx.beginPath();
      ctx.fillStyle = 'rgba(' + flakeRGB + ',' + f.a.toFixed(3) + ')';
      ctx.arc(f.x, f.y, f.r, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  function placeSleigh(t) {
    if (!band) return;
    gallop(t);
    var bob = Math.sin(t / 700) * 3;
    sleigh.style.transform = 'translate(' + flight.x.toFixed(1) + 'px,' + (band.y + bob).toFixed(1) + 'px) rotate(-3deg)';
  }

  /* One crossing takes about 14 seconds at desktop width, then a pause of
     about 18 seconds before the next, so it is an event and not wallpaper. */
  function stepSleigh(dt) {
    if (!band) return;
    if (flight.wait > 0) { flight.wait -= dt; sleigh.style.visibility = 'hidden'; return; }
    sleigh.style.visibility = '';
    flight.x += (W + sleighW) / 14000 * dt;
    if (flight.x > W + 10) { flight.x = -sleighW - 10; flight.wait = 18000; }
  }

  var raf = 0, last = 0, onScreen = true;
  function frame(t) {
    var dt = last ? Math.min(t - last, 64) : 16;
    last = t;
    drawSnow(true);
    stepSleigh(dt);
    placeSleigh(t);
    raf = requestAnimationFrame(frame);
  }
  function start() { if (!raf && playing && onScreen) { last = 0; raf = requestAnimationFrame(frame); } }
  function stop() { if (raf) cancelAnimationFrame(raf); raf = 0; }

  /* A still frame: snow where it lies, sleigh parked two thirds across. */
  function still() {
    drawSnow(false);
    if (band) {
      if (flight.wait > 0 || flight.x < 0 || flight.x > W - sleighW) { flight.x = W * 0.62 - sleighW / 2; flight.wait = 0; }
      sleigh.style.visibility = '';
      placeSleigh(0);
    }
  }

  btn.addEventListener('click', function () {
    playing = !playing;
    try { localStorage.setItem(STORE, playing ? 'on' : 'off'); } catch (e) {}
    label();
    if (playing) start(); else { stop(); still(); }
  });

  /* No point animating a section nobody can see. */
  if ('IntersectionObserver' in window) {
    new IntersectionObserver(function (es) {
      onScreen = es[0].isIntersecting;
      if (onScreen) start(); else stop();
    }).observe(top);
  }

  var rt = 0;
  window.addEventListener('resize', function () {
    clearTimeout(rt);
    rt = setTimeout(function () { size(); if (!raf) still(); }, 150);
  });

  size();
  flight.x = playing ? -sleighW - 10 : W * 0.62 - sleighW / 2;
  flight.wait = playing ? 1200 : 0;
  if (playing) start(); else still();
  /* Web fonts can move the first line after this runs. Measure once more. */
  if (document.fonts && document.fonts.ready) document.fonts.ready.then(function () { size(); if (!raf) still(); });
})();

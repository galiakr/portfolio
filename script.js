const esc = value => String(value ?? "").replace(/[&<>"']/g,
  c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
const format = (template, values) => template.replace(/\{(\w+)\}/g, (_, key) => values[key] ?? "");
const lookup = path => path.split('.').reduce((value, key) => value?.[key], strings);
const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)');
const wide = window.matchMedia('(min-width: 1024px)');
const finePointer = window.matchMedia('(hover: hover) and (pointer: fine)');
const httpsUrl = value => {
  try { return new URL(value).protocol === 'https:'; } catch { return false; }
};

document.documentElement.lang = strings.language;
document.querySelectorAll('[data-copy]').forEach(element => { element.textContent = lookup(element.dataset.copy); });
document.querySelectorAll('[data-copy-label]').forEach(element => { element.setAttribute('aria-label', lookup(element.dataset.copyLabel)); });
document.querySelectorAll('[data-roles]').forEach(list => { list.innerHTML = strings.intro.roles.map(role => `<li>${esc(role)}</li>`).join(''); });

/* ---------- The elevation: four shapes standing on a ground line ---------- */

/* Each composition in px at scale 1: left edge, width, height, and how far above the ground it rests. */
const compositions = {
  intro: [
    { kind: 'block', x: 0, w: 230, h: 299, lift: 0 },
    { kind: 'column', x: 170, w: 36, h: 399, lift: 0 },
    { kind: 'arc', x: 230, w: 210, h: 210, lift: 0 },
    { kind: 'sun', x: 261, w: 130, h: 130, lift: 214 }
  ],
  mobile: [
    { kind: 'block', x: 0, w: 100, h: 112, lift: 0 },
    { kind: 'column', x: 76, w: 16, h: 153, lift: 0 },
    { kind: 'arc', x: 100, w: 92, h: 92, lift: 0 },
    { kind: 'sun', x: 114, w: 58, h: 58, lift: 96 }
  ],
  mini: [
    { kind: 'block', x: 0, w: 90, h: 110, lift: 0 },
    { kind: 'column', x: 70, w: 14, h: 150, lift: 0 },
    { kind: 'arc', x: 92, w: 80, h: 80, lift: 0 },
    { kind: 'sun', x: 104, w: 50, h: 50, lift: 83 }
  ]
};
const compositionWidth = parts => Math.max(...parts.map(p => p.x + p.w));
const compositionHeight = parts => Math.max(...parts.map(p => p.h + p.lift));

function buildShapes(stage, parts, scale) {
  stage.replaceChildren();
  stage.style.setProperty('--w', `${compositionWidth(parts) * scale}px`);
  stage.style.setProperty('--h', `${compositionHeight(parts) * scale}px`);
  return parts.map(part => {
    const el = document.createElement('div');
    el.className = `shape shape-${part.kind}`;
    Object.assign(el.style, {
      left: `${part.x * scale}px`, bottom: `${part.lift * scale}px`,
      width: `${part.w * scale}px`, height: `${part.h * scale}px`
    });
    stage.append(el);
    return { el, x: 0, y: 0, vx: 0, vy: 0, rot: 0, vr: 0, mode: 'rest', lift: part.lift * scale, h: part.h * scale };
  });
}

/* A small hand-made physics loop: shapes drop in, bounce, can be grabbed and thrown, then fall and glide home. */
function physicsStage(stage, parts, scaleFor) {
  let shapes = [];
  let running = false, last = 0;
  const G = 3600;

  const paint = s => { s.el.style.transform = `translate3d(${s.x}px, ${s.y}px, 0) rotate(${s.rot}deg)`; };

  function step(now) {
    const dt = Math.min(0.033, (now - last) / 1000 || 0.016);
    last = now;
    let active = false;
    const box = stage.getBoundingClientRect();
    for (const s of shapes) {
      if (s.mode === 'rest' || s.mode === 'drag') { if (s.mode === 'drag') active = true; continue; }
      active = true;
      if (s.mode === 'wait') {
        if (now >= s.at) { s.mode = 'drop'; }
        continue;
      }
      if (s.mode === 'drop') {
        s.vy += G * dt; s.y += s.vy * dt;
        if (s.y >= 0) {
          s.y = 0;
          s.vy = -s.vy * 0.3;
          if (Math.abs(s.vy) < 90) { s.vy = 0; s.mode = 'rest'; }
        }
      } else if (s.mode === 'free') {
        s.vy += G * dt;
        s.x += s.vx * dt; s.y += s.vy * dt; s.rot += s.vr * dt;
        const floor = s.lift; /* the ground line, measured from the shape's home */
        if (s.y >= floor) {
          s.y = floor;
          s.vy = -s.vy * 0.35;
          s.vx *= 0.8; s.vr *= 0.7;
          if (Math.abs(s.vy) < 120) s.vy = 0;
        }
        const rect = s.el.getBoundingClientRect();
        if (rect.left < 0 && s.vx < 0) { s.x -= rect.left; s.vx = -s.vx * 0.5; }
        if (rect.right > innerWidth && s.vx > 0) { s.x -= rect.right - innerWidth; s.vx = -s.vx * 0.5; }
        if (s.y >= floor && s.vy === 0) { s.vx *= Math.pow(0.04, dt); s.vr *= Math.pow(0.04, dt); }
        if (now > s.until) s.mode = 'home';
      } else if (s.mode === 'home') {
        /* critically damped spring back to the stack */
        const k = 90, c = 2 * Math.sqrt(k);
        s.vx += (-k * s.x - c * s.vx) * dt; s.vy += (-k * s.y - c * s.vy) * dt; s.vr += (-k * s.rot - c * s.vr) * dt;
        s.x += s.vx * dt; s.y += s.vy * dt; s.rot += s.vr * dt;
        if (Math.abs(s.x) + Math.abs(s.y) + Math.abs(s.rot) < 0.5 && Math.abs(s.vx) + Math.abs(s.vy) < 4) {
          Object.assign(s, { x: 0, y: 0, rot: 0, vx: 0, vy: 0, vr: 0, mode: 'rest' });
        }
      }
      paint(s);
    }
    void box;
    if (active) requestAnimationFrame(step); else running = false;
  }
  const kick = () => { if (!running) { running = true; last = performance.now(); requestAnimationFrame(step); } };

  function wireDrag(s) {
    let startX, startY, originX, originY, lastX, lastY, lastT;
    s.el.addEventListener('pointerdown', event => {
      if (reducedMotion.matches) return;
      event.preventDefault();
      s.el.setPointerCapture(event.pointerId);
      s.mode = 'drag';
      s.el.classList.add('is-held');
      startX = lastX = event.clientX; startY = lastY = event.clientY; lastT = performance.now();
      originX = s.x; originY = s.y; s.vx = s.vy = 0;
      kick();
    });
    s.el.addEventListener('pointermove', event => {
      if (s.mode !== 'drag') return;
      const now = performance.now(), dt = Math.max(1, now - lastT) / 1000;
      s.vx = s.vx * 0.5 + ((event.clientX - lastX) / dt) * 0.5;
      s.vy = s.vy * 0.5 + ((event.clientY - lastY) / dt) * 0.5;
      lastX = event.clientX; lastY = event.clientY; lastT = now;
      s.x = originX + event.clientX - startX;
      s.y = originY + event.clientY - startY;
      s.rot = Math.max(-25, Math.min(25, s.vx * 0.01));
      paint(s);
    });
    const release = () => {
      if (s.mode !== 'drag') return;
      s.el.classList.remove('is-held');
      s.vx = Math.max(-3000, Math.min(3000, s.vx));
      s.vy = Math.max(-3000, Math.min(3000, s.vy));
      s.vr = s.vx * 0.15;
      s.mode = 'free';
      s.until = performance.now() + 1400;
      kick();
    };
    s.el.addEventListener('pointerup', release);
    s.el.addEventListener('pointercancel', release);
  }

  function build() {
    shapes = buildShapes(stage, parts, scaleFor());
    shapes.forEach(s => { wireDrag(s); paint(s); });
  }

  return {
    build,
    drop() {
      if (reducedMotion.matches) return;
      const top = stage.getBoundingClientRect().bottom;
      const now = performance.now();
      shapes.forEach((s, i) => {
        s.y = -(top + 40);
        s.vy = 0;
        s.mode = 'wait';
        s.at = now + 250 + i * 260;
        paint(s);
      });
      kick();
    }
  };
}

/* ---------- Intro and the Explore transition ---------- */

const root = document.documentElement;
const intro = document.getElementById('intro');
const shell = document.getElementById('shell');
const introTitle = document.getElementById('introTitle');
const introStage = document.getElementById('introStage');
const introScale = () => Math.min(innerWidth / 1440, innerHeight / 900);

const introPhysics = physicsStage(introStage, compositions.intro, introScale);
function placeIntroStage() {
  const k = introScale();
  introStage.style.right = `${91 * k}px`;
  introStage.style.bottom = `${innerHeight - introTitle.getBoundingClientRect().top}px`;
}

function setIntroOpen(open) {
  root.classList.toggle('intro-open', open);
  intro.hidden = !open;
  shell.inert = open;
}

function finishIntro() {
  try { sessionStorage.setItem('introSeen', '1'); } catch {}
  setIntroOpen(false);
  scrollTo({ top: 0, behavior: 'instant' });
}

function explore() {
  const card = document.querySelector('.side-card');
  if (reducedMotion.matches || !card) {
    finishIntro();
    document.getElementById('heroTitle').focus({ preventScroll: true });
    startWord();
    return;
  }
  const r = card.getBoundingClientRect();
  const end = `inset(${r.top}px ${innerWidth - r.right}px ${innerHeight - r.bottom}px ${r.left}px round 20px)`;
  intro.classList.add('is-leaving');
  root.classList.add('pills-waiting');
  const morph = intro.animate([
    { clipPath: 'inset(0px 0px 0px 0px round 0px)', backgroundColor: '#DCE7E2' },
    { clipPath: end, backgroundColor: '#2E5E6E' }
  ], { duration: 760, delay: 140, easing: 'cubic-bezier(.75,0,.2,1)', fill: 'forwards' });
  morph.onfinish = () => {
    finishIntro();
    morph.cancel();
    intro.classList.remove('is-leaving');
    root.classList.remove('pills-waiting');
    root.classList.add('pills-in');
    document.getElementById('heroTitle').focus({ preventScroll: true });
    startWord();
  };
}

function initIntro() {
  if (!root.classList.contains('intro-open')) { setIntroOpen(false); return false; }
  /* A reload must not leave the page scrolled down behind the intro. */
  history.scrollRestoration = 'manual';
  scrollTo({ top: 0, behavior: 'instant' });
  setIntroOpen(true);
  introPhysics.build();
  placeIntroStage();
  if (document.fonts?.ready) document.fonts.ready.then(() => { placeIntroStage(); });
  introPhysics.drop();
  document.getElementById('explore').addEventListener('click', explore);
  addEventListener('resize', () => { if (!intro.hidden) { introPhysics.build(); placeIntroStage(); } });
  wide.addEventListener('change', () => { if (!wide.matches && !intro.hidden) finishIntro(); });
  return true;
}

/* Temporary: replay the intro by clearing its flag and reloading without a section hash. */
document.getElementById('replayIntro').addEventListener('click', () => {
  try { sessionStorage.removeItem('introSeen'); } catch {}
  location.replace(location.pathname + location.search);
});

/* The skip link also closes the intro, without animation. */
document.getElementById('skip').addEventListener('click', event => {
  if (intro.hidden) return;
  event.preventDefault();
  finishIntro();
  document.getElementById('main').focus();
  startWord();
});

/* ---------- Rotating word: one pass through the verbs, then it rests on the first ---------- */

const word = document.getElementById('word');
word.textContent = strings.hero.words[0];
let wordStarted = false;
function startWord() {
  if (wordStarted || reducedMotion.matches) return;
  wordStarted = true;
  const sequence = [...strings.hero.words.slice(1), strings.hero.words[0]];
  const box = word.parentElement;
  sequence.forEach((next, i) => setTimeout(() => {
    const from = box.getBoundingClientRect().width;
    word.classList.add('is-out');
    setTimeout(() => {
      word.textContent = next;
      box.style.width = 'auto';
      const to = box.getBoundingClientRect().width;
      box.animate([{ width: `${from}px` }, { width: `${to}px` }], { duration: 260, easing: 'cubic-bezier(.3,.7,.2,1)' });
      word.classList.remove('is-out');
      word.classList.add('is-in');
      requestAnimationFrame(() => requestAnimationFrame(() => word.classList.remove('is-in')));
    }, 160);
  }, 900 + i * 900));
}

/* ---------- Cursor trail: small palette squares that fade. Desktop pointers only. ---------- */

function wireTrail() {
  const layer = document.getElementById('trail');
  const colors = ['#D9A9A0', '#E3C79B', '#7B9BA5', '#D47F6E', '#3F5961', '#E0A458', '#2E5E6E'];
  const pool = Array.from({ length: 18 }, () => { const i = document.createElement('i'); layer.append(i); return i; });
  let n = 0, lastX = -99, lastY = -99;
  addEventListener('pointermove', event => {
    if (event.pointerType !== 'mouse' || reducedMotion.matches || !finePointer.matches) return;
    const d = Math.hypot(event.clientX - lastX, event.clientY - lastY);
    if (d < 34) return;
    lastX = event.clientX; lastY = event.clientY;
    const sq = pool[n++ % pool.length];
    sq.style.background = colors[n % colors.length];
    sq.style.transform = `translate3d(${event.clientX - 5}px, ${event.clientY - 5}px, 0)`;
    sq.getAnimations().forEach(a => a.cancel());
    sq.animate([{ opacity: 0.95 }, { opacity: 0 }], { duration: 700, easing: 'ease-in', fill: 'forwards' });
  }, { passive: true });
}

/* ---------- Navigation: side card, menu sheet, scroll-spy ---------- */

function glyph(kind) { return `<span class="glyph" aria-hidden="true"><i class="g-${kind}"></i></span>`; }

function buildNav() {
  const items = strings.navigation.items.map(item => `<li data-section="${item.id}"><a href="#${item.id}"><span>${esc(item.label)}</span>${glyph(item.glyph)}</a></li>`).join('');
  document.querySelectorAll('[data-nav]').forEach(list => {
    list.innerHTML = items;
    list.querySelectorAll('li').forEach((li, i) => li.style.setProperty('--i', i));
  });
  document.querySelectorAll('[data-mini]').forEach(stage => buildShapes(stage, compositions.mini, stage.closest('.sheet') ? 0.5 : 1));
}

function wireSpy() {
  const ids = strings.navigation.items.map(item => item.id);
  const sections = ids.map(id => document.getElementById(id));
  let current, queued = false;
  const update = () => {
    queued = false;
    const probe = innerHeight * 0.35;
    let id = null;
    for (const section of sections) if (section.getBoundingClientRect().top <= probe) id = section.id;
    if (innerHeight + scrollY >= document.documentElement.scrollHeight - 4) id = ids.at(-1);
    if (id === current) return;
    current = id;
    document.querySelectorAll('[data-nav] li').forEach(li => {
      const on = li.dataset.section === id;
      li.classList.toggle('is-active', on);
      const link = li.querySelector('a');
      if (on) link.setAttribute('aria-current', 'true'); else link.removeAttribute('aria-current');
    });
  };
  const schedule = () => { if (!queued) { queued = true; requestAnimationFrame(update); } };
  addEventListener('scroll', schedule, { passive: true });
  addEventListener('resize', schedule);
  update();
}

function wireMenu() {
  const menu = document.getElementById('menu');
  const button = document.getElementById('menuBtn');
  const close = (then) => {
    if (!menu.open) return;
    const done = () => { menu.classList.remove('is-closing'); menu.close(); then?.(); };
    if (reducedMotion.matches) return done();
    menu.classList.add('is-closing');
    setTimeout(done, 220);
  };
  button.addEventListener('click', () => { menu.showModal(); });
  document.getElementById('menuClose').addEventListener('click', () => close());
  menu.addEventListener('cancel', event => { event.preventDefault(); close(); });
  menu.addEventListener('close', () => button.focus({ preventScroll: true }));
  menu.addEventListener('click', event => {
    if (event.target === menu) { close(); return; }
    const link = event.target.closest('a[href^="#"]');
    if (!link) return;
    event.preventDefault();
    const target = document.getElementById(link.hash.slice(1));
    close(() => {
      history.replaceState(null, '', link.hash);
      target.scrollIntoView({ behavior: reducedMotion.matches ? 'instant' : 'smooth' });
      (target.querySelector('h2') || target).focus({ preventScroll: true });
    });
  });
}

/* Sidebar links move focus to the section heading as well as scrolling. */
function wireSectionLinks() {
  document.querySelectorAll('.sidebar a[href^="#"], .foot a[href="#top"]').forEach(link => link.addEventListener('click', event => {
    const target = document.getElementById(link.hash.slice(1));
    if (!target) return;
    event.preventDefault();
    history.replaceState(null, '', link.hash);
    target.scrollIntoView({ behavior: reducedMotion.matches ? 'instant' : 'smooth' });
    (target.querySelector('h1, h2') || target).focus({ preventScroll: true });
  }));
}

/* ---------- Projects: rendered from projects.json, displayed as before ---------- */

function textLink(href, label) {
  return href ? `<a class="text-link" href="${esc(href)}">${esc(label)} <span aria-hidden="true">↗</span></a>` : '';
}

function links(project, openLabel = strings.project.open) {
  const items = [textLink(project.live, openLabel), textLink(project.repo, strings.project.source)].filter(Boolean);
  return items.length ? `<div class="project-links">${items.join('')}</div>` : '';
}

function stack(project) {
  if (!project.stack?.length) return '';
  return `<p class="visually-hidden">${esc(strings.project.stack)}:</p><ul class="stack">${project.stack.map(item => `<li>${esc(item)}</li>`).join('')}</ul>`;
}

function projectText(text, project) {
  const safe = esc(text);
  if (!project.collaborator || !httpsUrl(project.collaborator.url)) return safe;
  const { name, url } = project.collaborator;
  return safe.replace(esc(name), `<a class="inline-link" href="${esc(url)}">${esc(name)}</a>`);
}

function gallery(project) {
  const id = `gallery-${esc(project.id)}`;
  const total = project.screenshots.length;
  return `<div class="gallery" data-gallery>
    <div class="media media-terra"><div id="${id}" class="shots" tabindex="0" role="region" aria-label="${esc(format(strings.project.galleryLabel, project))}">${project.screenshots.map(shot => `<figure><img src="${esc(shot.src)}" alt="${esc(shot.caption)}" loading="lazy" width="2698" height="1316"></figure>`).join('')}</div></div>
    <div class="gallery-bar">
      <p class="gallery-caption" aria-hidden="true">${esc(project.screenshots[0].caption)}</p>
      <div class="gallery-buttons">
        <button type="button" class="round-btn" data-step="-1" aria-controls="${id}" disabled><span aria-hidden="true">←</span><span class="visually-hidden">${esc(strings.project.previous)}</span></button>
        <span class="gallery-position" aria-live="polite">1 / ${total}</span>
        <button type="button" class="round-btn" data-step="1" aria-controls="${id}"><span aria-hidden="true">→</span><span class="visually-hidden">${esc(strings.project.next)}</span></button>
      </div>
    </div>
  </div>`;
}

function wireGalleries() {
  document.querySelectorAll('[data-gallery]').forEach(root => {
    const track = root.querySelector('.shots');
    const slides = [...track.querySelectorAll('figure')];
    const [previous, next] = root.querySelectorAll('[data-step]');
    const position = root.querySelector('.gallery-position');
    const caption = root.querySelector('.gallery-caption');
    const width = () => slides[0].getBoundingClientRect().width + 12;
    const index = () => Math.max(0, Math.min(slides.length - 1, Math.round(track.scrollLeft / width())));
    let last = -1;
    const update = () => {
      const current = index();
      if (current === last) return;
      last = current;
      position.textContent = `${current + 1} / ${slides.length}`;
      position.setAttribute('aria-label', format(strings.project.position, { current: current + 1, total: slides.length }));
      caption.textContent = slides[current].querySelector('img').alt;
      previous.disabled = current === 0;
      next.disabled = current === slides.length - 1;
    };
    for (const button of [previous, next]) button.addEventListener('click', () => {
      const target = Math.max(0, Math.min(slides.length - 1, index() + Number(button.dataset.step)));
      track.scrollTo({ left: target * width(), behavior: reducedMotion.matches ? 'instant' : 'smooth' });
    });
    track.addEventListener('scroll', update, { passive: true });
    update();
  });
}

function featuredMedia(project) {
  if (project.previewImage) return `<div class="media media-petrol"><img class="inset-shot" src="${esc(previewSrc(project))}" alt="${esc(project.previewImage.alt)}" width="1600" height="733" loading="lazy"></div>`;
  if (project.screenshots?.length) return gallery(project);
  if (project.embed && httpsUrl(project.embed)) return `<div class="media media-ochre media-live"><p class="live-pill"><span class="live-dot" aria-hidden="true"></span>${esc(strings.project.live)}</p><iframe class="frame" src="${esc(project.embed)}" title="${esc(format(strings.project.frameTitle, project))}" referrerpolicy="strict-origin-when-cross-origin" loading="lazy" allowfullscreen></iframe></div>`;
  return '';
}

/* A lighter copy of the Lega11y screenshot sits next to the original. */
function previewSrc(project) {
  return project.id === 'lega11y' ? 'assets/screenshots/lega11y/preview.jpg' : project.previewImage.src;
}

function featured(project, index) {
  const id = `t-${esc(project.id)}`;
  return `<article class="card${index === 0 ? ' card-featured' : ''}" id="p-${esc(project.id)}" aria-labelledby="${id}">
    ${featuredMedia(project)}
    <div class="card-body">
      ${project.role ? `<p class="role-tag"><span class="role-mark" aria-hidden="true"></span>${esc(project.role)}</p>` : ''}
      <h3 id="${id}">${esc(project.name)}</h3>
      <p class="card-tagline">${esc(project.tagline)}</p>
      <p class="card-lead">${esc(project.description)}</p>
      ${(project.details || []).map(paragraph => `<p class="card-more">${projectText(paragraph, project)}</p>`).join('')}
      <div class="card-foot">${stack(project)}${links(project, project.previewImage ? strings.project.openPoc : strings.project.open)}</div>
    </div>
  </article>`;
}

/* Preview screenshots of the live apps, stored as assets/screenshots/<id>/preview.jpg. */
const previews = new Set(['ai-experience-kit', 'just-dancing', '8queens', 'world-cup-galaxy']);
const panelColors = ['petrol', 'terra', 'ochre', 'ink', 'celadon', 'petrol'];

function exploration(project, index) {
  const id = esc(project.id);
  const playable = project.embed && httpsUrl(project.embed);
  const shot = previews.has(project.id);
  return `<article class="play-card${shot ? ' has-shot' : ''}" id="x-${id}" aria-labelledby="xt-${id}">
    <div class="play-panel panel-${panelColors[index % panelColors.length]}">
      ${shot ? `<img class="play-shot" src="assets/screenshots/${id}/preview.jpg" alt="${esc(format(strings.project.previewAlt, project))}" width="1280" height="800" loading="lazy">` : `<div class="play-art" aria-hidden="true"><span class="shape-chip c1"></span><span class="shape-chip c2"></span><span class="shape-chip c3"></span></div>`}
      ${playable ? `<button type="button" class="play-btn" aria-expanded="false" aria-controls="xf-${id}" data-src="${esc(project.embed)}" data-title="${esc(format(strings.project.frameTitle, project))}"${project.requiresCamera ? ' data-camera' : ''}><span class="play-label">${esc(strings.project.play)}</span><span class="visually-hidden">: ${esc(project.name)}</span><span class="btn-badge" aria-hidden="true"><span class="play-icon"></span></span></button>` : `<span class="soon-pill">${esc(strings.project.comingSoon)}<span class="btn-badge" aria-hidden="true"><span class="soon-icon"></span></span></span>`}
      <div class="play-frame" id="xf-${id}" hidden></div>
    </div>
    <div class="card-body">
      ${project.role ? `<p class="role-tag"><span class="role-mark" aria-hidden="true"></span>${esc(project.role)}</p>` : ''}
      <h3 id="xt-${id}">${esc(project.name)}</h3>
      <p class="card-tagline">${esc(project.tagline)}</p>
      <p class="card-lead">${esc(project.description)}</p>
      ${(project.details || []).map(paragraph => `<p class="card-more">${esc(paragraph)}</p>`).join('')}
      ${project.requiresCamera ? `<p class="camera-note">${esc(strings.project.cameraNote)}</p>` : ''}
      <div class="card-foot">${stack(project)}${links(project)}</div>
    </div>
  </article>`;
}

function wireExplorations() {
  document.querySelectorAll('.play-btn').forEach(button => button.addEventListener('click', () => {
    const card = button.closest('.play-card');
    const frameBox = document.getElementById(button.getAttribute('aria-controls'));
    const open = button.getAttribute('aria-expanded') !== 'true';
    button.setAttribute('aria-expanded', String(open));
    button.querySelector('.play-label').textContent = open ? strings.project.close : strings.project.play;
    card.classList.toggle('is-live', open);
    frameBox.hidden = !open;
    if (open && !frameBox.firstChild) {
      const frame = document.createElement('iframe');
      frame.src = button.dataset.src;
      frame.title = button.dataset.title;
      frame.referrerPolicy = 'strict-origin-when-cross-origin';
      frame.allowFullscreen = true;
      if ('camera' in button.dataset) frame.allow = 'camera';
      frameBox.append(frame);
    }
    card.scrollIntoView({ block: 'nearest', behavior: reducedMotion.matches ? 'instant' : 'smooth' });
  }));
}

/* Hero cards: two projects from the page, each linking to its full entry below. */
function teasers(data) {
  const colors = ['petrol', 'terra'];
  document.getElementById('teasers').innerHTML = strings.hero.teasers.map(id => data.projects.find(p => p.id === id)).filter(Boolean).map((project, i) => {
    const src = project.previewImage ? previewSrc(project) : `assets/screenshots/${esc(project.id)}/preview.jpg`;
    const target = project.previewImage || ['lega11y', 'cfp-manager', 'math-kingdom'].includes(project.id) ? `p-${project.id}` : `x-${project.id}`;
    return `<li><a class="teaser" href="#${esc(target)}">
      <span class="teaser-media panel-${colors[i % colors.length]}"><img src="${esc(src)}" alt="" width="1280" height="800"${i ? ' loading="lazy"' : ' fetchpriority="high"'}></span>
      <span class="teaser-row"><span class="teaser-name">${esc(project.name)}</span><span class="teaser-meta">${esc(project.role)}</span></span>
    </a></li>`;
  }).join('');
}

/* About paragraphs with highlighted phrases, built from text nodes so nothing from JSON is parsed as HTML. */
function highlighted(text) {
  const p = document.createElement('p');
  const phrases = (strings.about.highlights || []).filter(Boolean).sort((a, b) => b.length - a.length);
  if (!phrases.length) { p.textContent = text; return p; }
  const pattern = new RegExp(`(${phrases.map(s => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')).join('|')})`, 'g');
  text.split(pattern).forEach((part, i) => {
    if (!part) return;
    if (i % 2) {
      const mark = document.createElement('span');
      mark.className = 'hl';
      mark.textContent = part;
      p.append(mark);
    } else p.append(part);
  });
  return p;
}

function wireSkills() {
  const chips = document.getElementById('skillChips');
  const table = document.getElementById('onTable');
  const status = document.getElementById('tableStatus');
  const tones = ['petrol', 'terra', 'ochre', 'ink'];
  chips.innerHTML = strings.skills.list.map(skill => `<li><button type="button" class="skill" aria-pressed="false">${esc(skill)}</button></li>`).join('');
  status.textContent = strings.skills.empty;
  const sync = () => {
    /* Each placed skill gets one colour, used both on the table and in its chip's square. */
    const pressed = [...chips.querySelectorAll('[aria-pressed="true"]')];
    chips.querySelectorAll('.skill').forEach(button => button.removeAttribute('data-tone'));
    pressed.forEach((button, i) => { button.dataset.tone = tones[i % tones.length]; });
    const placed = pressed.map(button => button.textContent);
    table.innerHTML = pressed.map(button => `<li class="tone-${button.dataset.tone}">${esc(button.textContent)}</li>`).join('');
    status.textContent = placed.length ? format(strings.skills.onTable, { list: placed.join(', ') }) : strings.skills.empty;
  };
  chips.addEventListener('click', event => {
    const button = event.target.closest('.skill');
    if (!button) return;
    button.setAttribute('aria-pressed', String(button.getAttribute('aria-pressed') !== 'true'));
    sync();
  });
}

function profiles(me) {
  const items = [[me.github, strings.navigation.github], [me.linkedin, strings.navigation.linkedin]].filter(([href]) => httpsUrl(href));
  document.querySelectorAll('[data-profiles]').forEach(list => {
    list.innerHTML = items.map(([href, label]) => `<li><a href="${esc(href)}">${esc(label)}</a></li>`).join('');
  });
  const hrefs = { email: me.email ? `mailto:${me.email}` : '', github: me.github, linkedin: me.linkedin };
  document.getElementById('contactRows').innerHTML = strings.contact.rows.filter(row => hrefs[row.key]).map(row => `<li><a href="${esc(hrefs[row.key])}">
    <span class="row-label">${glyph({ email: 'square', github: 'column', linkedin: 'circle' }[row.key])}${esc(row.label)}</span>
    <span class="row-action">${esc(row.action)} <span aria-hidden="true">↗</span></span>
  </a></li>`).join('');
}

/* ---------- Start ---------- */

buildNav();
wireMenu();
wireSectionLinks();
wireSkills();
wireTrail();

const mobileStage = document.getElementById('mobileStage');
const mobileScale = () => Math.min(1.25, Math.max(0.8, (Math.min(innerWidth, 720) - 40) / 350));
const mobilePhysics = physicsStage(mobileStage, compositions.mobile, mobileScale);
if (!wide.matches) { mobilePhysics.build(); mobilePhysics.drop(); }
wide.addEventListener('change', () => { if (!wide.matches) mobilePhysics.build(); });
let mobileWidth = innerWidth;
addEventListener('resize', () => { if (!wide.matches && innerWidth !== mobileWidth) { mobileWidth = innerWidth; mobilePhysics.build(); } });

if (!initIntro()) startWord();

fetch('./projects.json', { cache: 'no-cache' })
  .then(response => {
    if (!response.ok) throw new Error(`HTTP ${response.status}`);
    return response.json();
  })
  .then(data => {
    const me = data.person;
    document.title = format(strings.title, me);
    document.querySelector('meta[name="description"]').content = format(strings.description, me);
    document.getElementById('bio').textContent = me.intro;
    document.getElementById('aboutMeta').textContent = me.role;
    document.getElementById('aboutText').replaceChildren(...(me.about || []).map(highlighted));
    document.getElementById('footSmall').textContent = format(strings.contact.copyright, { year: new Date().getFullYear(), name: me.name });
    profiles(me);

    const find = id => data.projects.find(project => project.id === id);
    const featuredProjects = ['lega11y', 'cfp-manager', 'math-kingdom'].map(find).filter(Boolean);
    const exploreProjects = data.furtherExplorations.map(find).filter(Boolean);
    teasers(data);
    document.getElementById('plates').innerHTML = featuredProjects.map(featured).join('');
    document.getElementById('otherProjects').innerHTML = exploreProjects.map(exploration).join('');
    wireGalleries();
    wireExplorations();
    wireSpy();
    if (location.hash) document.getElementById(location.hash.slice(1))?.scrollIntoView();
  })
  .catch(error => {
    console.error(strings.errors.console, error);
    document.getElementById('aboutText').textContent = location.protocol === 'file:' ? strings.errors.localFile : strings.errors.load;
  });

const esc = value => String(value ?? "").replace(/[&<>"']/g,
  c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
const format = (template, values) => template.replace(/\{(\w+)\}/g, (_, key) => values[key] ?? "");
const lookup = path => path.split('.').reduce((value, key) => value?.[key], strings);
const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)');
const httpsUrl = value => {
  try { return new URL(value).protocol === 'https:'; } catch { return false; }
};

document.documentElement.lang = strings.language;
document.querySelectorAll('[data-copy]').forEach(element => { element.textContent = lookup(element.dataset.copy); });
document.querySelectorAll('[data-copy-label]').forEach(element => { element.setAttribute('aria-label', lookup(element.dataset.copyLabel)); });

/* Deterministic pixel mosaic, in the spirit of the block tiles reference: colour masses with open space between them. Purely decorative. */
function mosaic(cols, rows, palette, density, seed, clustered = false) {
  let s = seed;
  const rand = () => (s = (s * 16807) % 2147483647) / 2147483647;
  const blobs = clustered ? palette.map((_, i) => ({ x: rand() * cols, y: rand() * rows, r: 3 + rand() * 3.5, i })) : [];
  const cells = [];
  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      let color = '';
      if (clustered) {
        const hit = blobs.find(b => Math.hypot((c - b.x) * 0.8, r - b.y) < b.r);
        if (hit && rand() < 0.78) color = palette[hit.i];
        else if (rand() < density * 0.22) color = palette[Math.floor(rand() * palette.length)];
      } else {
        const zone = Math.floor((c + Math.floor(r / 3)) / 5) % palette.length;
        const x = rand();
        color = x < density ? palette[zone] : x < density * 1.3 ? palette[(zone + 1) % palette.length] : '';
      }
      cells.push(color ? `<i style="background:${color}"></i>` : '<i></i>');
    }
  }
  return cells.join('');
}
document.getElementById('pixels').innerHTML = mosaic(26, 16, ['#8e9bff', '#f3a8c8', '#f5c34b', '#8e9bff', '#f3a8c8'], 0.4, 23, true);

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
    <div class="media media-green"><div id="${id}" class="shots" tabindex="0" role="region" aria-label="${esc(format(strings.project.galleryLabel, project))}">${project.screenshots.map(shot => `<figure><img src="${esc(shot.src)}" alt="${esc(shot.caption)}" loading="lazy" width="2698" height="1316"></figure>`).join('')}</div></div>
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
    const width = () => slides[0].getBoundingClientRect().width + 16;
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
  if (project.previewImage) return `<div class="media media-dark"><img class="tilted" src="${esc(project.previewImage.src)}" alt="${esc(project.previewImage.alt)}" width="2826" height="1296" loading="lazy"></div>`;
  if (project.screenshots?.length) return gallery(project);
  if (project.embed && httpsUrl(project.embed)) return `<div class="media media-blue"><p class="live-pill"><span class="live-dot" aria-hidden="true"></span>${esc(strings.project.live)}</p><iframe class="frame" src="${esc(project.embed)}" title="${esc(format(strings.project.frameTitle, project))}" referrerpolicy="strict-origin-when-cross-origin" allowfullscreen></iframe></div>`;
  return '';
}

function featured(project, index) {
  const id = `p-${esc(project.id)}`;
  return `<article class="card${index === 2 ? ' card-wide' : ''}" aria-labelledby="${id}">
    ${featuredMedia(project)}
    <div class="card-body">
      <div class="card-title-row"><h3 id="${id}">${esc(project.name)}</h3><span class="tag">${esc(project.role)}</span></div>
      <p class="card-tagline">${esc(project.tagline)}</p>
      <p class="card-lead">${esc(project.description)}</p>
      ${(project.details || []).map(paragraph => `<p class="card-more">${projectText(paragraph, project)}</p>`).join('')}
      <div class="card-foot">${stack(project)}${links(project, project.previewImage ? strings.project.openPoc : strings.project.open)}</div>
    </div>
  </article>`;
}

/* Preview screenshots of the live apps, stored as assets/screenshots/<id>/preview.jpg. */
const previews = new Set(['ai-experience-kit', 'just-dancing', '8queens', 'world-cup-galaxy']);

const playColors = [['#3556e6', '#8e9bff'], ['#e8913c', '#ffd08a'], ['#2f8f5b', '#9fdcae'], ['#d9558f', '#ffc2da'], ['#d9a21b', '#ffe49a'], ['#20232e', '#8e9bff']];

function exploration(project, index) {
  const id = esc(project.id);
  const [base, light] = playColors[index % playColors.length];
  const playable = project.embed && httpsUrl(project.embed);
  return `<article class="play-card${previews.has(project.id) ? ' has-shot' : ''}" aria-labelledby="x-${id}" style="--panel:${base};--panel-light:${light}">
    <div class="play-panel">
      ${previews.has(project.id) ? `<img class="play-shot" src="assets/screenshots/${esc(project.id)}/preview.jpg" alt="${esc(format(strings.project.previewAlt, project))}" width="1280" height="800" loading="lazy">` : `<div class="play-art" aria-hidden="true">${mosaic(14, 6, [light, '#ffffff'], 0.3, index * 97 + 5)}</div>`}
      ${playable ? `<button type="button" class="play-btn" aria-expanded="false" aria-controls="xf-${id}" data-src="${esc(project.embed)}" data-title="${esc(format(strings.project.frameTitle, project))}"${project.requiresCamera ? ' data-camera' : ''}><span class="play-icon" aria-hidden="true"></span><span class="play-label">${esc(strings.project.play)}</span><span class="visually-hidden">: ${esc(project.name)}</span></button>` : `<span class="soon-pill">${esc(strings.project.comingSoon)}</span>`}
      <div class="play-frame" id="xf-${id}" hidden></div>
    </div>
    <div class="card-body">
      <div class="card-title-row"><h3 id="x-${id}">${esc(project.name)}</h3>${project.role ? `<span class="tag">${esc(project.role)}</span>` : ''}</div>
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
  chips.innerHTML = strings.skills.list.map(skill => `<li><button type="button" class="skill" aria-pressed="false">${esc(skill)}</button></li>`).join('');
  const sync = () => {
    const placed = [...chips.querySelectorAll('[aria-pressed="true"]')].map(button => button.textContent);
    table.innerHTML = placed.map(skill => `<li>${esc(skill)}</li>`).join('');
    status.textContent = placed.length ? format(strings.skills.onTable, { list: placed.join(', ') }) : strings.skills.empty;
  };
  chips.addEventListener('click', event => {
    const button = event.target.closest('.skill');
    if (!button) return;
    button.setAttribute('aria-pressed', String(button.getAttribute('aria-pressed') !== 'true'));
    sync();
  });
}

function sidebarDetails(me, featuredProjects, exploreProjects) {
  document.getElementById('detail-work').innerHTML = `<div class="detail-row"><div><p class="detail-title">${esc(strings.index.work.title)}</p><p>${esc(format(strings.index.work.count, { count: featuredProjects.length }))}</p></div><span class="trio" aria-hidden="true"><i></i><i></i><i></i></span></div>`;
  document.getElementById('detail-about').innerHTML = `<div class="detail-row"><p class="since"><span>${esc(strings.hero.statNumber)}</span>${esc(strings.index.about.years)}</p><ul class="detail-list">${me.role.split('·').map(part => `<li>${esc(part.trim())}</li>`).join('')}</ul></div>`;
  document.getElementById('detail-skills').innerHTML = `<p class="detail-quote">${esc(strings.index.skills.text)}</p>`;
  document.getElementById('detail-explorations').innerHTML = `<div class="detail-row"><div><p class="detail-title">${esc(strings.index.explorations.title)}</p><p>${esc(format(strings.index.explorations.count, { count: exploreProjects.length }))}</p></div><div class="mini-mosaic" aria-hidden="true">${mosaic(8, 5, ['#3556e6', '#e8913c', '#2f8f5b'], 0.45, 3)}</div></div>`;
  document.getElementById('detail-contact').innerHTML = `<p class="detail-title">${esc(strings.index.contact.title)}</p><p>${esc(strings.index.contact.text)}</p>`;
}

/* Scroll-spy: marks the nav entry for the section in view; on wide screens that card expands. */
function wireIndex() {
  const items = [...document.querySelectorAll('.index > ul > li')];
  const sections = items.map(li => document.getElementById(li.dataset.section));
  let current, queued = false;
  const update = () => {
    queued = false;
    const probe = window.innerHeight * 0.4;
    let id = null;
    for (const section of sections) if (section.getBoundingClientRect().top <= probe) id = section.id;
    if (window.innerHeight + window.scrollY >= document.documentElement.scrollHeight - 4) id = sections.at(-1).id;
    if (id === current) return;
    current = id;
    items.forEach(li => {
      const on = li.dataset.section === id;
      li.classList.toggle('is-active', on);
      const link = li.querySelector('a');
      if (on) link.setAttribute('aria-current', 'true'); else link.removeAttribute('aria-current');
    });
  };
  const schedule = () => { if (!queued) { queued = true; requestAnimationFrame(update); } };
  window.addEventListener('scroll', schedule, { passive: true });
  window.addEventListener('resize', schedule);
  update();
}

fetch('./projects.json', { cache: 'no-cache' })
  .then(response => {
    if (!response.ok) throw new Error(`HTTP ${response.status}`);
    return response.json();
  })
  .then(data => {
    const me = data.person;
    document.title = format(strings.title, me);
    document.querySelector('meta[name="description"]').content = format(strings.description, me);
    document.getElementById('barName').textContent = me.name;
    document.getElementById('role').textContent = me.role;
    document.getElementById('bio').textContent = me.intro;
    document.getElementById('footSmall').textContent = format(strings.contact.copyright, { year: new Date().getFullYear(), name: me.name });
    document.getElementById('intro').replaceChildren(...(me.about || [me.intro]).map(highlighted));
    for (const id of ['mailto', 'barMail']) document.getElementById(id).href = `mailto:${me.email}`;
    for (const id of ['barGh', 'footGh']) document.getElementById(id).href = me.github;
    for (const id of ['barLi', 'footLi']) document.getElementById(id).href = me.linkedin;

    const find = id => data.projects.find(project => project.id === id);
    const featuredProjects = ['lega11y', 'cfp-manager', 'math-kingdom'].map(find).filter(Boolean);
    const exploreProjects = data.furtherExplorations.map(find).filter(Boolean);
    document.getElementById('plates').innerHTML = featuredProjects.map(featured).join('');
    document.getElementById('otherProjects').innerHTML = exploreProjects.map(exploration).join('');
    sidebarDetails(me, featuredProjects, exploreProjects);
    wireGalleries();
    wireExplorations();
    wireIndex();
  })
  .catch(error => {
    console.error(strings.errors.console, error);
    document.getElementById('intro').textContent = location.protocol === 'file:' ? strings.errors.localFile : strings.errors.load;
  });

wireSkills();

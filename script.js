const esc = value => String(value ?? "").replace(/[&<>"']/g,
  c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
const format = (template, values) => template.replace(/\{(\w+)\}/g, (_, key) => values[key] ?? "");
const lookup = path => path.split('.').reduce((value, key) => value?.[key], strings);
const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)');
const pad = n => String(n).padStart(2, '0');
const httpsUrl = value => {
  try { return new URL(value).protocol === 'https:'; } catch { return false; }
};

document.documentElement.lang = strings.language;
document.querySelectorAll('[data-copy]').forEach(element => { element.textContent = lookup(element.dataset.copy); });
document.querySelectorAll('[data-copy-label]').forEach(element => { element.setAttribute('aria-label', lookup(element.dataset.copyLabel)); });

/* Decorative pixel mosaic (after the Rook reference). Static; CSS adds a gentle twinkle unless reduced motion is requested. */
(function pixels() {
  const host = document.getElementById('pixels');
  const palette = ['p-blue', 'p-pink', 'p-yellow', 'p-orange'];
  let seed = 7;
  const rand = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  const cells = [];
  for (let row = 0; row < 14; row++) {
    for (let col = 0; col < 40; col++) {
      const zone = Math.floor(col / 8) % palette.length;
      const r = rand();
      let cls = 'p-off';
      if (r < 0.34) cls = palette[zone];
      else if (r < 0.44) cls = palette[(zone + 1 + Math.floor(rand() * 3)) % palette.length];
      if (cls !== 'p-off' && rand() < 0.08) cls += ' p-twinkle';
      cells.push(`<i class="${cls}" style="--d:${(rand() * 6).toFixed(2)}s"></i>`);
    }
  }
  host.innerHTML = cells.join('');
})();

function links(project) {
  const items = [];
  if (project.live) items.push(`<a class="link" href="${esc(project.live)}">${esc(strings.project.open)}</a>`);
  if (project.repo) items.push(`<a class="link" href="${esc(project.repo)}">${esc(strings.project.source)}</a>`);
  return items.length ? `<div class="project-links">${items.join('')}</div>` : '';
}

function stackChips(project) {
  if (!project.stack?.length) return '';
  return `<div class="stack"><span class="visually-hidden">${esc(strings.project.stack)}: </span><ul class="chips chips-small">${project.stack.map(item => `<li>${esc(item)}</li>`).join('')}</ul></div>`;
}

function projectText(text, project) {
  const safe = esc(text);
  if (!project.collaborator || !httpsUrl(project.collaborator.url)) return safe;
  const { name, url } = project.collaborator;
  return safe.replace(esc(name), `<a class="link" href="${esc(url)}">${esc(name)}</a>`);
}

function livePreview(project) {
  if (!project.embed || !httpsUrl(project.embed)) return '';
  const url = new URL(project.embed);
  return `<div class="live-preview"><h4>${esc(format(strings.project.liveDemo, project))}</h4><p>${esc(strings.project.frameHelp)}</p>${project.requiresCamera ? `<p class="camera-note">${esc(strings.project.cameraNote)}</p>` : ''}<iframe ${project.requiresCamera ? 'allow="camera"' : ''} data-src="${esc(url.href)}" title="${esc(format(strings.project.frameTitle, project))}" loading="lazy" referrerpolicy="strict-origin-when-cross-origin" allowfullscreen></iframe></div>`;
}

function screenshotGallery(project) {
  const id = `gallery-${project.id}`;
  const total = project.screenshots.length;
  return `<div class="gallery-wrapper">
    <div id="${esc(id)}" class="screenshot-gallery" tabindex="0" role="region" aria-label="${esc(format(strings.project.galleryLabel, project))}">${project.screenshots.map(shot => `<figure><img src="${esc(shot.src)}" alt="${esc(shot.caption)}" loading="lazy" width="2698" height="1316"><figcaption>${esc(shot.caption)}</figcaption></figure>`).join('')}</div>
    <div class="gallery-controls"><span class="mono">${esc(strings.project.galleryHint)}</span><div><button type="button" class="pill-btn" data-gallery-step="-1" aria-controls="${esc(id)}" disabled>${esc(strings.project.previous)}</button><span class="gallery-position mono" aria-live="polite" data-total="${total}">1 / ${total}</span><button type="button" class="pill-btn" data-gallery-step="1" aria-controls="${esc(id)}">${esc(strings.project.next)}</button></div></div>
  </div>`;
}

function wireGalleries() {
  document.querySelectorAll('.gallery-wrapper').forEach(wrapper => {
    const gallery = wrapper.querySelector('.screenshot-gallery');
    const slides = [...gallery.querySelectorAll('figure')];
    const previous = wrapper.querySelector('[data-gallery-step="-1"]');
    const next = wrapper.querySelector('[data-gallery-step="1"]');
    const position = wrapper.querySelector('.gallery-position');
    const step = () => slides[0].getBoundingClientRect().width + 16;
    const index = () => Math.max(0, Math.min(slides.length - 1, Math.round(gallery.scrollLeft / step())));
    let last = -1;
    const update = () => {
      const current = index();
      if (current === last) return;
      last = current;
      position.textContent = `${current + 1} / ${slides.length}`;
      position.setAttribute('aria-label', format(strings.project.position, { current: current + 1, total: slides.length }));
      previous.disabled = current === 0;
      next.disabled = current === slides.length - 1;
    };
    for (const button of [previous, next]) button.addEventListener('click', () => {
      const target = Math.max(0, Math.min(slides.length - 1, index() + Number(button.dataset.galleryStep)));
      gallery.scrollTo({ left: target * step(), behavior: reducedMotion.matches ? 'instant' : 'smooth' });
    });
    gallery.addEventListener('scroll', update, { passive: true });
    update();
  });
}

function media(project) {
  if (project.previewImage) {
    return `<div class="card-media media-image"><a class="poc-preview" href="${esc(project.live)}"><img src="${esc(project.previewImage.src)}" alt="${esc(project.previewImage.alt)}" width="2826" height="1296" loading="lazy"><span class="poc-bar"><span class="mono">${esc(project.previewLabel)}</span><span>${esc(strings.project.openPoc)}</span></span></a></div>`;
  }
  if (project.screenshots?.length) return `<div class="card-media media-gallery">${screenshotGallery(project)}</div>`;
  if (project.embed && httpsUrl(project.embed)) {
    return `<div class="card-media media-live"><p class="media-label mono"><span class="live-dot" aria-hidden="true"></span>${esc(strings.project.realDemo)}</p><iframe class="featured-frame" src="${esc(project.embed)}" title="${esc(format(strings.project.frameTitle, project))}" referrerpolicy="strict-origin-when-cross-origin" allowfullscreen></iframe></div>`;
  }
  return '';
}

function featured(project, index) {
  const headingId = `p-${esc(project.id)}`;
  return `<article class="card card-${index + 1}" aria-labelledby="${headingId}">
    <header class="card-head">
      <span class="card-num mono" aria-hidden="true">${pad(index + 1)}</span>
      <div><h3 id="${headingId}">${esc(project.name)}</h3><p class="tagline">${esc(project.tagline)}</p></div>
      <span class="tag mono">${esc(project.role)}</span>
    </header>
    ${media(project)}
    <div class="card-body">
      <div class="card-text">
        <p>${esc(project.description)}</p>
        ${(project.details || []).map(paragraph => `<p>${projectText(paragraph, project)}</p>`).join('')}
        ${project.notes ? `<ul class="project-notes">${project.notes.map(note => `<li>${esc(note)}</li>`).join('')}</ul>` : ''}
      </div>
      <div class="card-aside">${stackChips(project)}${links(project)}</div>
    </div>
  </article>`;
}

function exploration(project, index) {
  const id = esc(project.id);
  const chip = project.status || '';
  return `<article class="exp" aria-labelledby="x-${id}">
    <div class="exp-head">
      <span class="card-num mono" aria-hidden="true">${pad(index + 4)}</span>
      <div class="exp-title"><h3 id="x-${id}">${esc(project.name)}</h3><p>${esc(project.tagline)}</p></div>
      ${chip ? `<span class="tag mono${project.status ? ' tag-soon' : ''}">${esc(chip)}</span>` : ''}
      <button type="button" class="exp-toggle" aria-expanded="false" aria-controls="xd-${id}"><span>${esc(strings.project.showDetails)}</span><span class="visually-hidden"> — ${esc(project.name)}</span><span class="plus" aria-hidden="true"></span></button>
    </div>
    <div class="exp-detail" id="xd-${id}" hidden>
      <div class="exp-copy">
        <p>${esc(project.description)}</p>
        ${(project.details || []).map(paragraph => `<p>${esc(paragraph)}</p>`).join('')}
        ${project.role ? `<p class="exp-role mono">${esc(project.role)}</p>` : ''}
      </div>
      <div class="card-aside">${stackChips(project)}${links(project)}</div>
      ${livePreview(project)}
    </div>
  </article>`;
}

function wireExplorations() {
  const toggles = [...document.querySelectorAll('.exp-toggle')];
  const setOpen = (button, open) => {
    const panel = document.getElementById(button.getAttribute('aria-controls'));
    button.setAttribute('aria-expanded', String(open));
    button.closest('.exp').classList.toggle('is-open', open);
    panel.hidden = !open;
    if (open) {
      const frame = panel.querySelector('iframe[data-src]');
      if (frame) { frame.src = frame.dataset.src; frame.removeAttribute('data-src'); }
    }
  };
  toggles.forEach(button => button.addEventListener('click', () => {
    const open = button.getAttribute('aria-expanded') !== 'true';
    if (open) toggles.forEach(other => other !== button && other.getAttribute('aria-expanded') === 'true' && setOpen(other, false));
    setOpen(button, open);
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

function tools(projects) {
  const seen = new Map();
  for (const project of projects) for (const raw of project.stack || []) {
    const name = raw.replace(/\s*\(.*\)$/, '').replace(/\s+\d[\d.]*$/, '').trim();
    if (!name || name.includes(':') || name.length > 22) continue;
    if (!seen.has(name.toLowerCase())) seen.set(name.toLowerCase(), name);
  }
  return [...seen.values()];
}

function sidebarDetails(data, featuredProjects, exploreProjects) {
  const me = data.person;
  const lead = featuredProjects[0];
  document.getElementById('detailWork').innerHTML = `<div class="detail-row"><div><p class="detail-title">${esc(strings.index.work.title)}</p><p>${esc(featuredProjects.map(p => p.name).join(' · '))}</p></div>${lead?.previewImage ? `<img src="${esc(lead.previewImage.src)}" alt="" width="96" height="44">` : ''}</div><p class="detail-count">${esc(format(strings.index.work.count, { count: featuredProjects.length }))}</p>`;
  document.getElementById('detailExplorations').innerHTML = `<p class="detail-title">${esc(strings.index.explorations.title)}</p><p>${esc(strings.index.explorations.text)}</p><p class="detail-count">${esc(format(strings.index.explorations.count, { count: exploreProjects.length }))}</p>`;
  document.getElementById('detailAbout').innerHTML = `<ul class="detail-list">${me.role.split('·').map(part => `<li>${esc(part.trim())}</li>`).join('')}</ul>`;
  document.getElementById('detailContact').innerHTML = `<p class="detail-title">${esc(strings.index.contact.title)}</p><p>${esc(strings.index.contact.text)}</p>`;
}

/* Scroll-spy: marks the sidebar entry for the section in view and expands its summary card. */
function wireIndex() {
  const items = [...document.querySelectorAll('.index > ol > li')];
  const sections = items.map(li => document.getElementById(li.dataset.section));
  let current, queued = false;
  const update = () => {
    queued = false;
    const probe = window.innerHeight * 0.35;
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
    document.getElementById('footSmall').textContent = format(strings.footer.copyright, { year: new Date().getFullYear(), name: me.name });
    document.getElementById('intro').replaceChildren(...(me.about || [me.intro]).map(highlighted));
    document.getElementById('mailto').href = `mailto:${me.email}`;
    for (const id of ['barGh', 'footGh']) document.getElementById(id).href = me.github;
    for (const id of ['barLi', 'footLi']) document.getElementById(id).href = me.linkedin;

    const find = id => data.projects.find(project => project.id === id);
    const featuredProjects = ['lega11y', 'cfp-manager', 'math-kingdom'].map(find).filter(Boolean);
    const exploreProjects = data.furtherExplorations.map(find).filter(Boolean);
    document.getElementById('plates').innerHTML = featuredProjects.map(featured).join('');
    document.getElementById('otherProjects').innerHTML = exploreProjects.map(exploration).join('');
    document.getElementById('tools').innerHTML = tools(data.projects).map(name => `<li>${esc(name)}</li>`).join('');
    sidebarDetails(data, featuredProjects, exploreProjects);
    wireGalleries();
    wireExplorations();
    wireIndex();
  })
  .catch(error => {
    console.error(strings.errors.console, error);
    document.getElementById('intro').textContent = location.protocol === 'file:' ? strings.errors.localFile : strings.errors.load;
  });

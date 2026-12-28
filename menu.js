addEventListener('DOMContentLoaded', () => {
  const inDay = location.pathname.includes('/days/');
  const prefix = inDay ? '../' : '';
  const destinations = [
    ['overview', 'Overview', `${prefix}archive.html#overview`, 'fa-table-cells-large'],
    ['activity', 'Activity', `${prefix}archive.html#today`, 'fa-heart-pulse'],
    ['workouts', 'Workouts', `${prefix}index.html`, 'fa-dumbbell'],
    ['nutrition', 'Nutrition', `${prefix}nutrition.html`, 'fa-apple-whole']
  ];
  const icon = name => `<i class="fa-solid ${name}" aria-hidden="true"></i>`;
  const section = () => location.pathname.endsWith('nutrition.html') ? 'nutrition' : location.pathname.endsWith('archive.html') ? (location.hash === '#overview' || !location.hash ? 'overview' : 'activity') : 'workouts';
  const navItems = () => destinations.map(([id, title, href, name]) => `<a href="${href}" data-section="${id}">${icon(name)}<span>${title}</span></a>`).join('');
  const oldHeader = document.querySelector('.site-header, .app-topbar, .health-header');
  if (oldHeader) {
    oldHeader.className = 'health-header';
    oldHeader.innerHTML = `<div class="health-header-inner"><a class="health-brand" href="${prefix}archive.html#overview"><img class="health-logo" src="${prefix}assets/health-logo.png" alt=""><strong>Health</strong></a><button class="menu-toggle" type="button" aria-label="Open menu" aria-expanded="false" aria-controls="side-menu"><i class="fa-solid fa-bars" aria-hidden="true"></i></button></div>`;
  }
  const panel = document.querySelector('.side-menu');
  const backdrop = document.querySelector('.menu-backdrop');
  if (panel && backdrop) {
    panel.innerHTML = `<div class="side-menu-head"><strong>Health</strong><button class="menu-close" type="button" aria-label="Close menu"><i class="fa-solid fa-xmark" aria-hidden="true"></i></button></div><nav aria-label="Main navigation">${navItems()}<hr><a href="${prefix}index.html#week">Weekly plan</a><a href="${prefix}archive.html#historyExplorer">Workout records</a><button class="sync-menu-button" type="button"><i class="fa-solid fa-rotate" aria-hidden="true"></i> Sync &amp; settings</button></nav>`;
    const toggle = document.querySelector('.menu-toggle');
    const closeButton = panel.querySelector('.menu-close');
    const close = (returnFocus = false) => { panel.hidden = true; backdrop.hidden = true; toggle.setAttribute('aria-expanded', 'false'); document.body.classList.remove('menu-open'); if (returnFocus) toggle.focus(); };
    const open = () => { panel.hidden = false; backdrop.hidden = false; toggle.setAttribute('aria-expanded', 'true'); document.body.classList.add('menu-open'); closeButton.focus(); };
    toggle.addEventListener('click', () => panel.hidden ? open() : close(true));
    closeButton.addEventListener('click', () => close(true));
    backdrop.addEventListener('click', () => close(true));
    panel.querySelectorAll('a').forEach(a => a.addEventListener('click', () => close()));
    panel.querySelector('.sync-menu-button').addEventListener('click', async () => {
      close();
      if (window.webkit?.messageHandlers?.activityBridge) {
        try { await window.webkit.messageHandlers.activityBridge.postMessage({ action: 'showSync' }); } catch (error) { console.error(error); }
      } else { location.href = `${prefix}archive.html#historyExplorer`; }
    });
    addEventListener('keydown', event => { if (event.key === 'Escape' && !panel.hidden) close(true); });
  }
  const bottom = document.createElement('nav');
  bottom.className = 'health-bottom-nav';
  bottom.setAttribute('aria-label', 'App sections');
  bottom.innerHTML = navItems();
  document.body.append(bottom);
  const setActive = () => document.querySelectorAll('[data-section]').forEach(link => {
    if (link.dataset.section === section()) link.setAttribute('aria-current', 'page');
    else link.removeAttribute('aria-current');
  });
  setActive();
  addEventListener('hashchange', setActive);
});

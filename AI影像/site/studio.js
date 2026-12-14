const panels = [...document.querySelectorAll('.panel')];
const tabs = [...document.querySelectorAll('.views a')];

function showPanel(moveFocus = false) {
  const active = panels.find(panel => '#' + panel.id === location.hash) ?? panels[0];
  for (const panel of panels) panel.hidden = panel !== active;
  for (const tab of tabs) {
    if (tab.hash === '#' + active.id) tab.setAttribute('aria-current', 'page');
    else tab.removeAttribute('aria-current');
  }
  const title = active.querySelector('h2');
  document.title = '指间 · ' + (active.id === 'overview' ? '创作总览' : title.textContent);
  if (moveFocus) title.focus();
}

showPanel();
window.addEventListener('hashchange', () => showPanel(true));

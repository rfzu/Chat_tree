export function mountNavigation(onChange) {
  const nav = document.querySelector('.screen-nav');
  const tabs = Array.from(nav.querySelectorAll('[data-screen]'));
  const panels = tabs.map(tab => document.getElementById(tab.getAttribute('aria-controls')));
  const skip = document.querySelector('.workspace-skip');
  let current = -1;

  function activate(index) {
    if (index === current) return;
    current = index;
    tabs.forEach((tab, i) => {
      const active = i === current;
      panels[i].hidden = !active;
      document.body.classList.toggle(tab.dataset.screen + '-active', active);
      tab.setAttribute('aria-selected', String(active));
      tab.tabIndex = active ? 0 : -1;
    });
    const panel = panels[current];
    panel.tabIndex = -1;
    skip.href = '#' + panel.id;
    onChange(tabs[current].dataset.screen, panel);
  }

  function fromHash() {
    activate(Math.max(0, tabs.findIndex(tab => tab.hash === location.hash)));
  }

  function open(index) {
    if (index === current) return;
    const hash = tabs[index].hash;
    if (location.hash !== hash) history.pushState(null, '', hash);
    activate(index);
  }

  skip.addEventListener('click', event => {
    event.preventDefault();
    panels[current].focus({ preventScroll: true });
  });
  nav.addEventListener('click', event => {
    const tab = event.target.closest('[data-screen]');
    if (!tab || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey || event.button !== 0) return;
    event.preventDefault();
    open(tabs.indexOf(tab));
  });
  nav.addEventListener('keydown', event => {
    const index = tabs.indexOf(event.target);
    if (index < 0 || event.altKey || event.ctrlKey || event.metaKey) return;
    const target = {
      ArrowLeft: (index + tabs.length - 1) % tabs.length,
      ArrowRight: (index + 1) % tabs.length,
      Home: 0,
      End: tabs.length - 1,
      ' ': index
    }[event.key];
    if (!Number.isInteger(target)) return;
    event.preventDefault();
    open(target);
    tabs[target].focus({ preventScroll: true });
  });
  window.addEventListener('hashchange', fromHash);
  fromHash();
}

(() => {
  const desktop = matchMedia('(min-width: 801px)');
  const settings = document.querySelector('[data-desktop-planner-settings]');
  const reportPanel = document.querySelector('[data-desktop-planner-report]');
  const slots = [
    [document.querySelector('[data-planner-type]'), settings],
    [document.querySelector('[data-planner-tolerance]'), settings],
    [document.querySelector('[data-planner-report]'), reportPanel]
  ].map(([node, target]) => {
    const anchor = document.createComment('Original position for narrow screens');
    node.before(anchor);
    return { node, target, anchor };
  });
  function arrange() {
    for (const { node, target, anchor } of slots) {
      if (desktop.matches) target.append(node);
      else anchor.after(node);
    }
  }
  desktop.addEventListener('change', arrange);
  arrange();

  const skip = document.querySelector('.workspace-skip');
  skip.addEventListener('click', event => {
    const active = document.querySelector('.screen-nav [aria-selected=true]');
    const panel = document.getElementById(active.getAttribute('aria-controls'));
    if (!panel) return;
    event.preventDefault();
    panel.tabIndex = -1;
    panel.focus({ preventScroll: true });
  });
})();

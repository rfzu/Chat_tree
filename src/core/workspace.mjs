// Keep a single set of controls and listeners when rotating the device.
function moveOnMobile(node, after, mobile) {
  const home = document.createComment('Desktop position');
  node.before(home);
  function arrange() {
    if (mobile.matches) after.after(node);
    else home.after(node);
  }
  mobile.addEventListener('change', arrange);
  arrange();
}

export function arrangeWorkspace(name, root) {
  const mobile = matchMedia('(max-width:800px)');
  const find = selector => root.querySelector(selector);
  if (name === 'planner') {
    const type = find('[data-planner-type]');
    const tolerance = find('[data-planner-tolerance]');
    const report = find('[data-planner-report]');
    find('[data-desktop-planner-settings]').append(type, tolerance);
    find('[data-desktop-planner-report]').append(report);
    moveOnMobile(type, find('.planner-controls h2'), mobile);
    moveOnMobile(tolerance, type, mobile);
    moveOnMobile(report, find('[data-planner-separate]'), mobile);
  }
  if (name === 'conflict') {
    const detail = find('[data-conflict-detail]');
    moveOnMobile(detail, find('.conflict-toolbar'), mobile);
    const perks = find('[data-conflict-perk-search]');
    const toggle = document.createElement('button');
    toggle.type = 'button';
    toggle.className = 'conflict-perks-jump';
    toggle.textContent = 'К перкам';
    toggle.addEventListener('click', () => {
      perks.focus({ preventScroll: true });
      perks.scrollIntoView({ block: 'center' });
    });
    find('.conflict-toolbar').append(toggle);
  }
}

(() => {
  const bridge = window.webkit?.messageHandlers?.activityBridge;
  const boxes = [...document.querySelectorAll('[data-check]')];
  if (!bridge || !boxes.length) return;
  bridge.postMessage({ action: 'loadChecks' }).then(result => {
    boxes.forEach((box, index) => { box.checked = !!result.checks?.[index]; });
  });
  const save = () => bridge.postMessage({ action: 'saveChecks', checks: boxes.map(box => box.checked) });
  boxes.forEach(box => box.addEventListener('change', save));
  document.getElementById('reset-checks')?.addEventListener('click', save);
})();

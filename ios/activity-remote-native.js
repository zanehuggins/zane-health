(() => {
  const bridge = window.webkit?.messageHandlers?.activityBridge;
  const button = document.getElementById('connectBunny');
  const status = document.getElementById('cloudStatus');
  if (!bridge || !button || !status) return;
  const localSave = saveArchive;
  download = async (name, contents, type) => {
    try {
      await bridge.postMessage({ action: 'export', name, contents, type });
      document.getElementById('message').textContent = `Share requested: ${name}`;
    } catch (error) {
      document.getElementById('message').textContent = `Export failed: ${error.message}`;
    }
  };
  button.textContent = 'iPhone sync';
  button.addEventListener('click', () => bridge.postMessage({ action: 'showSync' }));
  saveArchive = async () => {
    await localSave();
    try {
      const result = await bridge.postMessage({ action: 'save', archive });
      status.textContent = result.status;
    } catch (error) {
      status.textContent = `Saved in this browser; iPhone sync failed: ${error.message}`;
    }
  };
  Promise.resolve(window.activityLocalReady).then(async () => {
    try {
      const result = await bridge.postMessage({ action: 'load' });
      if (result.archive?.schema !== 'zane-workout-archive-v1') return;
      archive = result.archive;
      document.body.classList.remove('no-archive');
      activityOptions();
      jump('year', latestDate());
      await localSave();
      status.textContent = result.status;
    } catch (error) {
      status.textContent = `iPhone archive unavailable: ${error.message}`;
    }
  });
})();

(() => {
  const button = document.getElementById('connectBunny');
  const status = document.getElementById('cloudStatus');
  if (!button || !status) return;
  let endpoint = localStorage.getItem('activity-api-url') || '';
  let password = sessionStorage.getItem('activity-api-password') || '';
  let version = 0;
  let connected = false;
  const localSave = saveArchive;
  const setStatus = value => { status.textContent = value; };
  const request = async (method, body) => {
    const response = await fetch(endpoint.replace(/\/$/, '') + '/activity', {
      method,
      headers: { Authorization: 'Bearer ' + password, ...(body ? { 'Content-Type': 'application/json' } : {}) },
      body: body ? JSON.stringify(body) : undefined,
      cache: 'no-store'
    });
    const result = await response.json().catch(() => ({}));
    if (!response.ok) throw new Error(result.error || `Request failed (${response.status})`);
    return result;
  };
  saveArchive = async () => {
    await localSave();
    if (!connected) return;
    try {
      const result = await request('PUT', { archive, version });
      version = result.version;
      setStatus('Bunny synced · version ' + version);
    } catch (error) {
      setStatus('Bunny sync failed: ' + error.message + '. Your browser copy is saved.');
    }
  };
  async function connect(reuse = false) {
    const input = reuse ? endpoint : prompt('Bunny Edge Script HTTPS URL', endpoint);
    if (input === null) return;
    try {
      const url = new URL(input.trim());
      if (url.protocol !== 'https:') throw new Error('Use an HTTPS URL.');
      endpoint = url.origin + url.pathname.replace(/\/$/, '');
    } catch { setStatus('Enter a valid HTTPS Edge Script URL.'); return; }
    const secret = reuse ? password : prompt('Activity password (kept in this browser tab)', password);
    if (secret === null || !secret) return;
    password = secret;
    setStatus('Connecting to Bunny…');
    try {
      const result = await request('GET');
      version = result.version;
      connected = true;
      localStorage.setItem('activity-api-url', endpoint);
      sessionStorage.setItem('activity-api-password', password);
      if (result.archive?.schema === 'zane-workout-archive-v1') {
        if (archive.workouts.length && !confirm('Load the Bunny archive into this browser? Export local edits first if needed.')) { connected = false; setStatus('Connection cancelled.'); return; }
        archive = result.archive;
        document.body.classList.remove('no-archive');
        activityOptions(); jump('year', latestDate());
        await localSave();
        setStatus('Bunny connected · ' + archive.workouts.length + ' workouts');
      } else if (archive.workouts.length) {
        if (!confirm('Bunny is empty. Upload the current browser archive?')) { connected = false; setStatus('Connection cancelled.'); return; }
        await saveArchive();
      } else {
        setStatus('Bunny connected · import your JSON to add workouts');
      }
    } catch (error) {
      connected = false;
      setStatus('Bunny connection failed: ' + error.message);
    }
  }
  button.addEventListener('click', () => connect());
  if (endpoint && password) Promise.resolve(window.activityLocalReady).then(() => connect(true));
})();

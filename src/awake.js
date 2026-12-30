// Keeps this phone's screen on while wanted. Best effort: a browser without the feature, or one that refuses
// (low battery), leaves the screen as it was. Browsers drop the lock when the page is hidden, so it is asked for again.
export function keepAwake(wakeLock, page) {
  let want = false;
  let lock = null;
  let asking = false;
  async function sync() {
    if (!want) { lock?.release(); lock = null; return; }
    if (!wakeLock || lock || asking || page.hidden) return;
    asking = true;
    try {
      const got = await wakeLock.request('screen');
      lock = got;
      got.addEventListener('release', () => { if (lock === got) lock = null; });
    } catch { /* refused: tried again at the next change */ }
    asking = false;
    if (!want) sync();
  }
  page.addEventListener('visibilitychange', sync);
  return (on) => { want = on; sync(); };
}

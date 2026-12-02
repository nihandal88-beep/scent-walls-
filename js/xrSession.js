// Enter VR button and immersive-vr session lifecycle with clear failure messages.

export async function setupVRButton(button, renderer, { onStart, onEnd, onMessage }) {
  let session = null;

  const disable = (text, msg) => {
    button.disabled = true;
    button.textContent = text;
    if (msg) onMessage(msg);
  };

  if (!window.isSecureContext) {
    disable('VR needs HTTPS', 'WebXR only works on HTTPS pages. Open the github.io link, not a local file.');
    return;
  }
  if (!('xr' in navigator)) {
    disable('VR not available', 'This browser has no WebXR. Desktop webcam and keyboard controls still work. On Quest 3, open this link in Meta Quest Browser.');
    return;
  }
  let supported = false;
  try { supported = await navigator.xr.isSessionSupported('immersive-vr'); } catch { supported = false; }
  if (!supported) {
    disable('VR not supported', 'No VR headset detected. On a desktop this is normal — use the webcam or keyboard. On Quest 3, open this link in Meta Quest Browser.');
    return;
  }

  button.disabled = false;
  button.textContent = 'Enter VR';

  async function start() {
    button.disabled = true;
    onMessage('Starting VR …');
    let s;
    try {
      s = await navigator.xr.requestSession('immersive-vr', {
        optionalFeatures: ['local-floor', 'bounded-floor', 'hand-tracking']
      });
    } catch (e) {
      button.disabled = false;
      onMessage(`Could not start VR: ${e.message || e.name}. Make sure no other VR app is running and try again.`);
      return;
    }
    // Quest Browser reports granted features; if local-floor is missing we fall back
    // to 'local' and lift the rig by the reference eye height instead.
    const ef = s.enabledFeatures;
    const hasFloor = !ef || ef.includes('local-floor');
    const handTrackingGranted = !ef || ef.includes('hand-tracking');
    renderer.xr.setReferenceSpaceType(hasFloor ? 'local-floor' : 'local');
    try {
      await renderer.xr.setSession(s);
    } catch (e) {
      onMessage(`VR started but the reference space failed: ${e.message || e.name}`);
      try { await s.end(); } catch { /* already ended */ }
      button.disabled = false;
      return;
    }
    session = s;
    s.addEventListener('end', ended);
    button.textContent = 'Exit VR';
    button.disabled = false;
    onStart({ hasFloor, handTrackingGranted });
  }

  function ended() {
    if (session) session.removeEventListener('end', ended);
    session = null;
    button.textContent = 'Enter VR';
    button.disabled = false;
    onEnd();
  }

  button.addEventListener('click', () => {
    if (session) session.end().catch(() => ended());
    else start();
  });
}

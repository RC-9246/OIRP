// UI-test-only preflight and Part 2 captures. No device or permission requests.
// The sample is a quarter second of synthetic silence. Playback is real.
globalThis.captureSpeaking = async function captureSpeaking(root, snapshot) {
  // Covered WKWebViews can suspend short sleeps for many seconds. Observe
  // real UI transitions instead, including replacement by the next answer.
  const waitFor = (selector,previous) => new Promise((resolve,reject) => {
    const observer = new MutationObserver(check);
    const timeout = setTimeout(() => {
      observer.disconnect();
      reject(Error('Speaking screen did not reach ' + selector));
    },8000);
    function check() {
      const node = root.querySelector(selector);
      if (node && node !== previous) {
        observer.disconnect();clearTimeout(timeout);resolve(node);
      }
    }
    observer.observe(root,{childList:true,subtree:true,attributes:true,attributeFilter:['disabled']});
    check();
  });
  const click = async name => (await waitFor('[data-sp="' + name + '"]:not([disabled])')).click();
  function silence() {
    const bytes = new Uint8Array(8044);
    const v = new DataView(bytes.buffer);
    const text = (start, s) => bytes.set(new TextEncoder().encode(s), start);
    text(0, 'RIFF'); v.setUint32(4,8036,true); text(8,'WAVEfmt ');
    v.setUint32(16,16,true); v.setUint16(20,1,true); v.setUint16(22,1,true);
    v.setUint32(24,16000,true); v.setUint32(28,32000,true);
    v.setUint16(32,2,true); v.setUint16(34,16,true);
    text(36,'data'); v.setUint32(40,8000,true);
    return btoa(String.fromCharCode(...bytes));
  }
  const wav = silence();
  let live = false;
  const call = async op => {
    if (op === 'level') return 0.072;
    if (op === 'stopRecord') { live = false; return wav; }
    if (op === 'record') { live = true; return true; }
    if (op === 'speak' || op === 'stopSpeech' || op === 'setStrict') return true;
    throw Error('Unexpected speaking operation ' + op);
  };
  const controller = globalThis.Speaking.start({
    root, strict:false, lang:'en', call, prompts:globalThis.Speaking.paper, exit() {}, finish() {}
  });
  try {
    await waitFor('[data-stage="check"]');
    await snapshot('speaking-check');
    await click('stop-check');
    await click('listen');
    await click('start');
    let previous;
    for (const _ of globalThis.Speaking.paper.intro) {
      previous = await waitFor('[data-stage="answer"]',previous);
      await click('next');
    }
    await waitFor('[data-stage="prepare"]');
    await snapshot('speaking');
  } finally {
    await controller.destroy();
  }
  if (live) throw Error('Mock recording not closed.');
};

// SPDX-License-Identifier: GPL-3.0-only
// The Web build prepends this to the last deferred script. A first visit
// has no controlling worker. Never restore or start an attempt from just
// the modules that happened to arrive. The retry link also works without JS.
(() => {
  'use strict';
  const launch = globalThis.oirpStartWeb;
  delete globalThis.oirpStartWeb;
  const required = [
    'Core', 'Session', 'Words', 'LISTENING', 'READING', 'WRITING', 'Speaking',
    'Bellhaven', 'Questions', 'Grader', 'OIRPScript', 'browserTracks', 'oirpHost',
    'UI', 'nativeCall', 'LocalText', 'Drafts', 'PaperShelf', 'Authoring',
    'PaperMedia', 'PaperPDF', 'SourceDesk', 'PaperEditor', 'PaperLibrary',
    'ManualGrades', 'ManualReview', 'Annotations', 'Exam', 'Review'
  ];
  function usable(link) {
    // Chrome can attach an unreadable sheet even to a failed request.
    // Every stylesheet in the reviewed site is same-origin and nonempty.
    try { return link.sheet?.cssRules.length > 0; }
    catch { return false; }
  }
  // Ignore unrelated sheets inserted by translation or reading tools.
  const styles = /*OIRP_STYLES*/ [];
  const sheets = [...document.querySelectorAll('link[rel="stylesheet"][integrity]')];
  if (typeof launch !== 'function' || !window.oirpWeb ||
      required.some(name => globalThis[name] == null) ||
      !styles.length || styles.some(name => !sheets.some(link =>
        link.getAttribute('href') === name && usable(link)))) {
    document.getElementById('startup-pending')?.setAttribute('hidden', '');
    document.getElementById('startup-failed')?.removeAttribute('hidden');
    return;
  }
  launch();
})();

/* OIRP · offline scripted interview. No media leaves this controller before finish(). */
(() => {
  'use strict';
  const paper = {
    intro: [
      'Hello. My name is Morgan. For this practice interview, please use a made-up name. What should I call you?',
      'First, let’s talk about the area where you live. What do you like most about it?',
      'Where do you usually go when you want some time to yourself?',
      'Has this place changed since you first went there?',
      'Would you recommend your neighbourhood to someone your age? Why?',
      'Now let’s talk about making notes. What kinds of things do you write down in a typical week?',
      'Do you prefer keeping notes on paper or on a phone?',
      'Tell me about a time when a note helped you remember something important.',
      'Do you ever keep notes that you no longer need? Why?',
      'If you had to give someone directions, would you draw a map or write a list of instructions?'
    ],
    card: 'Describe a useful skill you learnt outside a classroom.\n\nYou should say:\n• what the skill was\n• how you came to learn it\n• what you found difficult at first\n\nand explain how you use this skill today.',
    follow: [
      'Thank you. Have you ever shown someone else how to do that?',
      'Is there anything about this skill that you would still like to improve?'
    ],
    discussion: [
      'We’ve been talking about learning a skill. Let’s consider this more generally. What kinds of skills are people best able to learn from one another?',
      'In what circumstances might an expert be less effective as a teacher than a recent learner?',
      'How has the availability of online demonstrations changed the way people develop practical skills?',
      'What could employers do to help staff learn from mistakes without putting customers at risk?',
      'Who should pay for retraining when a new technology changes a whole industry?',
      'Some people argue that qualifications will gradually become less important than evidence of practical work. How far do you agree?'
    ]
  };
  const extra = [
    'What makes you say that?', 'Could you give me a specific example?',
    'How might somebody else see that differently?', 'Was that always the case?',
    'Why do you think that is?', 'Do you expect this to change in the future?'
  ];
  const esc = s => String(s).replace(/[&<>"']/g, c =>
    ({'&':'&amp;', '<':'&lt;', '>':'&gt;', '"':'&quot;', "'":'&#39;'}[c]));
  const clock = ms => {
    const s = Math.max(0, Math.ceil(ms / 1000));
    return String(Math.floor(s / 60)).padStart(2, '0') + ':' + String(s % 60).padStart(2,'0');
  };
  const sec = s => Math.round(s * 1000);
  const icon = name => {
    const paths = {
      mic: '<rect x="9" y="2" width="6" height="13" rx="3"/><path d="M5 11a7 7 0 0 0 14 0M12 18v4M8 22h8"/>',
      volume:'<path d="M3 9v6h4l5 4V5L7 9H3zM16 8a6 6 0 0 1 0 8M19 5a10 10 0 0 1 0 14"/>',
      note: '<path d="M4 3h12v4M4 3v18h15V11M8 7h4M8 11h2M12 14l-1 3 3-1 8-8-2-2z"/>',
      check: '<path d="m5 12 5 5L20 7"/>',
      play: '<path d="M7 4v16l13-8z"/>'
    };
    return '<svg viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linejoin="round" stroke-linecap="round">' + paths[name] + '</svg>';
  };

  let nextSample = 0;
  function start({root, prompts = paper, strict = true, lang = 'en', call, finish, exit}) {
    const tr = (en, zh) => lang === 'zh' ? zh : en;
    const select = key => root.querySelector('[data-' + key + ']');
    const clips = [];
    let closed = false, active = false, isStrict = false, leaving = false;
    let state = 'opening', started = 0, waiting = null, timerEnd = 0;
    let recorded = true, mic = false, readingLevel = false, metering = false;
    let sampleId = 0, sampleEnded = false;
    let sample = '', playback = null, heard = false, speaking = false, notes = '';
    const listenHint = tr('If you can hear yourself clearly, start the interview. This test clip will be discarded.',
      '如果能清楚地听见自己的声音，即可开始面试。试录片段将被删除。');
    // Serialize host acknowledgements. A late "on" must be paired with "off"
    // before the user can enter another attempt, even if they already left.
    let modeQueue = Promise.resolve();
    const requestMode = value => (modeQueue = modeQueue.then(() => call('setStrict', {value}))
      .then(ok => ok === true, () => false));
    let inputQueue = Promise.resolve();
    const serial = action => {
      const next = inputQueue.then(action);
      inputQueue = next.catch(() => {});
      return next;
    };
    const openMic = (check = false) => serial(async () => {
      if (closed || !recorded || mic) return;
      if (!await call('record', check ? {check:true,sampleId} : {})) throw Error('mic');
      mic = true;
    });
    const closeMic = () => serial(async () => {
      if (!mic) return '';
      mic = false;
      const audio = await call('stopRecord', {});
      if (typeof audio !== 'string' || !audio.length) throw Error('mic');
      return audio;
    });

    function button(action, label, style = '', disabled = false) {
      return '<button type="button" data-sp="' + action + '" class="sp-button ' +
        style + '"' + (disabled ? ' disabled' : '') + '>' + label + '</button>';
    }
    const meter = () => '<div class="sp-level"><span>' + tr('Input level', '输入音量') +
      '</span><progress aria-label="' + tr('Input level', '输入音量') + '" max="100" value="0" data-level></progress></div>';
    const badge = type => '<span class="sp-glyph">' + icon(type) + '</span>';
    const caption = (text, symbol) => '<div class="sp-caption">' + icon(symbol) + esc(text) + '</div>';
    const footer = () => '<div class="sp-foot"><span>' +
      tr('Scripted examiner · Offline voice', '预设考官问题 · 离线语音') + '</span><span>' +
      (recorded ? tr('Audio stays on this device', '录音仅在本机处理') : tr('Without recording', '不录音')) +
      '</span></div>';
    const panel = (name, body, actions, part = 0, end = 0) => {
      if (closed) return;
      state = name; timerEnd = end;
      const steps = [tr('Interview', '个人问答'), tr('Long turn', '个人陈述'), tr('Discussion', '双向讨论')];
      root.innerHTML = '<section class="sp" data-stage="' + name + '">' +
        '<div class="sp-header"><div class="sp-title">' + icon('mic') + '<span>' +
        tr('Speaking', '口语') + '</span><small>' +
        (strict ? tr('Exam', '严格考试') : tr('Practice', '练习')) + '</small></div>' +
        (name === 'closing' ? '' : active ? button('leave',tr('End interview','结束面试'),'sp-plain') : button('exit',tr('Back','返回'),'sp-plain')) +
        '</div><div class="sp-main">' +
        (part ? '<ol class="sp-steps">' + steps.map((item,i) =>
          '<li class="' + (i+1 === part ? 'sp-current' : (i+1 < part ? 'sp-past' : '')) + '">' +
          '<b>' + (i+1 < part ? icon('check') : i+1) + '</b>' + item + '</li>').join('') + '</ol>' : '') +
        '<div class="sp-body' + ((name === 'prepare' || name === 'talk') ? ' sp-wide' : '') + '">' +
        body +
        (end ? '<div class="sp-time"><time data-timer>' + clock(end - Date.now()) + '</time></div>' : '') +
        (actions ? '<div class="sp-actions">' + actions + '</div>' : '') + '</div>' + footer() + '</div>' +
        (active ? '<div class="sp-confirm" data-confirm' + (leaving ? '' : ' hidden') +
          '><div role="alertdialog" aria-modal="true" aria-labelledby="sp-question">' +
          '<h2 id="sp-question">' + tr('Discard this interview?', '放弃本次面试？') + '</h2><p>' +
          tr('The clock is still running. If you leave, your recordings will be discarded.',
             '计时仍在继续。退出将丢弃本次面试录音。') + '</p><div class="sp-actions">' +
          button('stay',tr('Continue interview','继续面试'),'sp-primary') + button('discard',tr('Discard','放弃'),'sp-danger') +
          '</div></div></div>' : '') + '</section>';
    };

    // Wall-clock waits are also used to cap asynchronous native speech and
    // account for a suspended window. Only one interview step is active.
    function until(deadline, mode, adaptAt = Infinity) {
      return new Promise((resolve, reject) => {
        if (closed || deadline <= Date.now()) return resolve('timeout');
        waiting = {deadline, mode, adaptAt, resolve, reject, since:Date.now(), voiced:0, lastVoice:0};
      });
    }
    function advance(reason, guard = waiting) {
      if (!waiting || waiting !== guard) return;
      const step = waiting;
      waiting = null;
      step.resolve(reason);
    }
    function tick(event) {
      if (closed) return;
      const now = Date.now();
      const step = waiting;
      if (timerEnd) {
        const timer = select('timer');
        if (timer) timer.textContent = clock(timerEnd - now);
      }
      // A delayed foreground tick must not silently extend a strict attempt.
      if (strict && active && step && (now - step.deadline > sec(15) ||
          now + sec(2) < step.since || now - started > sec(840))) {
        waiting = null;
        step.reject(Error('suspended'));
        return;
      }
      // A covered desktop view may only receive one native pulse per second.
      // Ask for its next pulse at the boundary, never advance the clock here.
      if (strict && active && step && event?.detail && typeof event.detail === 'object') {
        const left = step.deadline - now;
        if (left > 0 && left < 1000) event.detail.nextIn = left / 1000;
      }
      if (step && now >= step.deadline) advance('timeout', step);
      if (!mic || !metering || readingLevel || !step || waiting !== step) return;
      readingLevel = true;
      call('level', {}).then(value => {
        if (closed || !mic || waiting !== step) return;
        const strength = Math.max(0, Math.min(1, Number(value) || 0));
        const bar = select('level');
        if (bar) bar.value = Math.min(100, Math.sqrt(strength) * 210);
        if (strength > 0.012) { step.voiced++; step.lastVoice = now; }
        // Sustained silence after actual speech, never initial hesitation.
        const silence = step.mode === 'talk' ? 5000 : 2400;
        if (step.voiced >= 4 && now >= step.adaptAt && now - step.lastVoice >= silence) {
          advance('silence', step);
        }
      }).catch(() => { /* Metering is optional. Timed capture still works. */ })
        .finally(() => { readingLevel = false; });
    }
    const timer = setInterval(tick, 125);
    const hostWindow = root.ownerDocument?.defaultView;
    if (strict) hostWindow?.addEventListener('oirp-clock', tick);
    // The host can finish the sample before the renderer sees its start.
    // Ignore completions for a previous take, including after a restart.
    const onSampleEnd = event => {
      if (closed || !sampleId || event.detail?.sampleId !== sampleId) return;
      sampleEnded = true;
      if (waiting?.mode === 'check') advance('stop');
    };
    hostWindow?.addEventListener('oirp-sample-ended', onSampleEnd);
    const checkOnReturn = () => { if (state === 'check') tick(); };
    root.ownerDocument?.addEventListener('visibilitychange', checkOnReturn);
    function releasePlayback() {
      if (playback) {
        playback.pause();
        playback.removeAttribute('src');
        playback.load();
        playback = null;
      }
    }
    async function cleanup() {
      active = false; leaving = false;
      metering = false;
      releasePlayback();
      sample = ''; notes = '';
      advance('cancel');
      if (speaking) {
        speaking = false;
        await call('stopSpeech', {}).catch(() => {});
      }
      await closeMic().catch(() => {});
      if (isStrict) {
        isStrict = false;
        await requestMode(false);
      } else {
        await modeQueue;
      }
    }
    async function destroy() {
      if (closed) return;
      closed = true;
      clearInterval(timer);
      hostWindow?.removeEventListener('oirp-clock', tick);
      hostWindow?.removeEventListener('oirp-sample-ended', onSampleEnd);
      root.ownerDocument?.removeEventListener('visibilitychange', checkOnReturn);
      root.removeEventListener('click', onClick);
      await cleanup();
      clips.length = 0;
    }
    async function leave() {
      if (closed) return;
      const pendingPermission = state === 'opening';
      leaving = false;
      panel('closing', '<h2 role="status">' + tr('Closing the interview…','正在退出面试…') + '</h2>' +
        (pendingPermission ? '<p>' + tr('If a microphone permission prompt is open, dismiss it to return. This recording will be discarded.',
          '请关闭麦克风权限提示。本次试录不会保存。') + '</p>' : ''), '');
      await destroy();
      exit();
    }
    function checkError() {
      panel('denied', badge('mic') + '<h2>' + tr('Check microphone access', '请检查麦克风权限') +
        '</h2><p>' + tr('Allow microphone access for OIRP in your system settings. Check that an input device is connected, then try again.',
        '请在系统设置中允许 OIRP 使用麦克风，确认已连接输入设备后重试。') + '</p>',
        button('retry',tr('Try again','重试'),'sp-primary') +
        (strict ? '' : button('unrecorded',tr('Practise without recording','不录音练习'))));
    }
    async function preflight() {
      heard = false; sample = '';
      sampleId = ++nextSample; sampleEnded = false;
      releasePlayback();
      panel('opening', badge('mic') + '<h2>' + tr('Connecting to your microphone…','正在连接麦克风…') + '</h2>', '');
      try {
        await openMic(true);
        if (closed) return;
        const end = Date.now() + sec(8);
        panel('check', badge('mic') + '<h2>' + tr('Check your microphone', '检查麦克风') + '</h2><p>' +
          tr('Say the sentence below in your usual speaking voice.', '请用平时说话的音量朗读下面的句子。') +
          '</p><blockquote>“I can hear the sound of the sea.”</blockquote>' + meter(),
          button('stop-check', tr('Finish test recording', '结束试录'), 'sp-primary'), 0, end);
        metering = true;
        if (!sampleEnded) await until(end,'check');
        sampleId = 0;
        metering = false;
        if (closed) return;
        sample = await closeMic();
        if (closed) { sample = ''; return; }
        panel('review', badge('volume') + '<h2>' + tr('Listen to your recording', '回放试录') + '</h2><p data-listen-status role="status">' + listenHint + '</p>',
          button('listen', icon('play') + tr('Play sample','播放试录')) +
          button('retry',tr('Record again','重新录制')) +
          button('start',tr('Start interview','开始面试'),'sp-primary',true));
      } catch { sampleId = 0; if (!closed) checkError(); }
    }
    async function listen() {
      releasePlayback();
      let clip = null;
      try {
        clip = new Audio('data:audio/wav;base64,' + sample);
        playback = clip;
        await clip.play();
        if (playback !== clip || closed) return;
        heard = true;
        select('listen-status').textContent = listenHint;
        root.querySelector('[data-sp="start"]').disabled = false;
      } catch {
        if (closed || playback !== clip || state !== 'review') return;
        select('listen-status').textContent = tr('Playback failed. Try playing the sample again or record a new one.',
          '播放失败。请重试播放或重新录制。');
      }
    }

    async function say(text, deadline) {
      if (closed) return;
      if (Date.now() >= deadline) throw Error('voice');
      speaking = true;
      const limit = Math.min(Date.now() + sec(35), deadline);
      const wait = until(limit, 'voice');
      const step = waiting;
      call('speak',{text}).then(ok => advance(ok === false ? 'error' : 'spoken', step),
        () => advance('error', step));
      const result = await wait;
      speaking = false;
      if (closed) return;
      if (result === 'timeout') await call('stopSpeech', {}).catch(() => {});
      // A question's own budget can expire before the speech watchdog. A late
      // native callback may also reach the event queue before the next tick.
      // Neither case proves the candidate heard the question in time.
      if (result !== 'spoken' || Date.now() >= limit) throw Error('voice');
    }

    function questionScreen(part, text, end, answering) {
      const message = answering ? (recorded ? tr('Your turn', '请回答') : tr('Speak now','请回答')) :
        tr('Listen to the examiner', '请听考官提问');
      panel(answering ? 'answer' : 'question', badge(answering ? 'mic' : 'volume') +
        '<h2 aria-live="polite">' + message + '</h2>' +
        (strict ? '<p>' + (answering ? tr('Speak naturally. The examiner will move on to the next question.', '请自然作答。考官会继续提问。') :
          tr('You will hear each question once.', '每个问题只播放一次。')) + '</p>' :
          '<blockquote>' + esc(text) + '</blockquote>') +
        (answering && recorded ? meter() : ''),
        !strict && answering ? button('repeat',tr('Repeat question','重听问题')) +
          button('next',tr('Finish answer','结束回答'),'sp-primary') : '', part, end);
    }

    async function answer(part, prompt, end, adaptAt, mode = 'answer', sectionEnd = end) {
      if (closed) return;
      if (end <= Date.now()) throw Error('mic');
      if (recorded && !mic) await openMic();
      if (closed) return;
      if (end <= Date.now()) throw Error('mic');
      if (mode !== 'talk') questionScreen(part,prompt,strict ? sectionEnd : end,true);
      metering = recorded;
      const result = await until(end,mode,adaptAt);
      metering = false;
      const audio = await closeMic();
      if (!closed && audio && result !== 'repeat' && result !== 'cancel') {
        clips.push({part,prompt,base64:audio});
      }
      return result;
    }
    async function section(part, list, end, minimumEnd = 0) {
      const follow = part === 2;
      const queue = follow ? list.slice(0,2) : list;
      let i = 0;
      while (!closed && Date.now() < end) {
        if (i >= queue.length && (follow || !strict || Date.now() + sec(9) > end)) break;
        const prompt = queue[i] ?? extra[(i - queue.length) % extra.length];
        const remaining = end - Date.now();
        const turns = Math.max(1,queue.length - i);
        let budget = Math.min(remaining, Math.max(sec(14), remaining / turns));
        if (!follow) budget = Math.min(budget, sec(part === 1 ? 35 : 55));
        if (remaining - budget < sec(9)) budget = remaining;
        const stop = Date.now() + Math.round(budget);
        questionScreen(part,prompt,end,false);
        await say(prompt,stop);
        if (closed) return;
        const spare = end - stop;
        const minimum = follow ? 6 : part === 1 ? 11 : 19;
        const now = Date.now();
        // After a one-minute long turn, share the outstanding Part 2 time
        // between the remaining follow-ups instead of cutting both short.
        const adapt = spare >= sec(9) || follow ?
          now + Math.max(sec(minimum), (minimumEnd - now) / turns) : Infinity;
        const result = await answer(part, prompt, stop, adapt, 'answer', end);
        if (result !== 'repeat') i++;
      }
    }
    async function longTurn() {
      const entered = Date.now(), cap = entered + sec(237);
      const minimumEnd = strict ? entered + sec(180) : 0;
      const instructions = 'Now I’ll give you a topic. You have one minute to prepare and you can make notes. Then speak for one to two minutes.';
      questionScreen(2, instructions, 0, false);
      await say(instructions, cap);
      if (closed) return;
      const card = '<div class="sp-card">' + esc(prompts.card) + '</div>';
      const prepareEnd = Date.now() + sec(60);
      panel('prepare', caption(tr('Preparation time', '准备时间'), 'note') +
        '<div class="sp-split">' + card + '<label>' + tr('Your notes', '个人笔记') +
        '<textarea data-notes spellcheck="false" autocomplete="off" autocorrect="off" autocapitalize="off" placeholder="' +
        tr('Write key words here…', '在此记录关键词…') + '"></textarea></label></div>',
        strict ? '' : button('next',tr('I’m ready','准备好了'),'sp-primary'), 2, prepareEnd);
      select('notes').focus();
      await until(prepareEnd,'prepare');
      if (closed) return;
      notes = select('notes').value;
      // Freeze and remove the editable field before the long turn.
      panel('cue', caption(tr('Listen to the examiner', '请听考官提示'),'volume') + card, '', 2);
      await say('Please begin speaking now.', cap);
      if (closed) return;
      // The long-turn timer must not charge the candidate for device startup.
      await openMic();
      if (closed) return;
      const start = Date.now(), end = Math.min(start + sec(120),cap);
      panel('talk', caption(tr('Your long turn', '个人陈述'), 'mic') +
        '<div class="sp-split">' + card + '<div class="sp-note">' +
        tr('Your notes','个人笔记') + '<div>' + (esc(notes) || '—') + '</div></div></div>' +
        (recorded ? meter() : ''),
        strict ? '' : button('next',tr('Finish answer','结束回答'),'sp-primary'), 2, end);
      await answer(2,prompts.card,end,start + sec(60),'talk');
      notes = '';
      if (!closed) await section(2, prompts.follow,
        Math.min(cap, Math.max(minimumEnd, Date.now() + sec(40))), minimumEnd);
    }

    async function interview(noAudio) {
      if (closed || active) return;
      recorded = !noAudio;
      releasePlayback(); sample = '';
      try {
        if (strict) {
          panel('starting', '<h2 role="status">' + tr('Starting the interview…','正在启动面试…') + '</h2>', '');
          isStrict = true;
          const ready = await requestMode(true);
          if (closed) return;
          if (!ready) {
            isStrict = false;
            await requestMode(false);
            if (!closed) panel('start-error', '<h2 role="alert">' +
              tr('The exam timer could not start', '无法启动考试计时') + '</h2><p>' +
              tr('The interview has not started. Try again or go back.', '面试尚未开始。请重试或返回。') + '</p>',
              button('start', tr('Try again', '重试'), 'sp-primary'));
            return;
          }
        }
        if (closed) return;
        active = true;
        started = Date.now();
        await section(1,prompts.intro,started + sec(270));
        if (closed) return;
        await longTurn();
        if (closed) return;
        await section(3,prompts.discussion,Date.now() + sec(270));
        if (closed) return;
        const closing = 'Thank you. That is the end of the speaking test.';
        questionScreen(3,closing,0,false);
        await say(closing,Date.now() + sec(8));
        if (closed) return;
        const result = {clips: clips.slice(), recorded, duration: Math.round((Date.now()-started)/1000)};
        await destroy();
        finish(result);
      } catch (error) {
        if (closed) return;
        await cleanup();
        if (closed) return;
        if (error.message === 'suspended') {
          clips.length = 0;
          panel('interrupted', badge('mic') + '<h2>' +
            tr('Interview interrupted', '面试中断') + '</h2><p>' +
            tr('The interview timer was interrupted. Start a new attempt and keep your device awake.',
               '面试计时中断。请保持设备唤醒，重新开始面试。') + '</p>', '');
          return;
        }
        const voice = error.message === 'voice';
        panel('interrupted',badge(voice ? 'volume':'mic') +
          '<h2>' + (voice ? tr('Examiner voice unavailable','考官语音不可用') : tr('Recording interrupted','录音中断')) +
          '</h2><p>' + (voice ? tr('Check that an English system voice is installed, then restart the interview.',
            '请确认已安装系统英语语音，然后重新开始。') :
            tr('Check your microphone and restart the interview. This attempt is incomplete.',
               '请检查麦克风并重新开始。本次面试未完成。')) + '</p>', '');
        clips.length = 0;
      }
    }

    function onClick(event) {
      const target = event.target.closest('[data-sp]');
      if (!target || target.disabled || closed || !root.contains(target)) return;
      const action = target.dataset.sp;
      if (leaving && action !== 'stay' && action !== 'discard') return;
      switch (action) {
        case 'exit': if (!active) void leave(); break;
        case 'retry': if (!active && ['denied','review'].includes(state)) void preflight(); break;
        case 'stop-check': if (state === 'check') advance('stop'); break;
        case 'listen': if (state === 'review' && !active) void listen(); break;
        case 'start': if ((state === 'review' || state === 'start-error') && heard) void interview(false); break;
        case 'unrecorded': if (!strict && state === 'denied') void interview(true); break;
        case 'next': if (!strict && ['prepare','talk','answer'].includes(state)) advance('next'); break;
        case 'repeat': if (!strict && state === 'answer') advance('repeat'); break;
        case 'leave': case 'stay':
          leaving = action === 'leave';
          select('confirm').hidden = !leaving;
          break;
        case 'discard': if (leaving) void leave(); break;
      }
    }
    root.addEventListener('click', onClick);
    void preflight();
    return {destroy};
  }
  globalThis.Speaking = Object.freeze({paper,start});
})();

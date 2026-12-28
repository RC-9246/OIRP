(() => {
  'use strict';
  const $=(selector,parent=document)=>parent.querySelector(selector);
  const $$=(selector,parent=document)=>[...parent.querySelectorAll(selector)];
  const h=value=>String(value??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
  const paths={
    local:'M2 4h20v13H2zM7 21h10M12 17v4M8 10l3 3 5-6',
    bell:'M4 17c4-2-1-12 8-13 9 1 4 11 8 13zM10 20q2 3 4 0M12 2v2',
    contrast:'M12 2a10 10 0 1 0 .001 0M12 2v20M15 4v16M18 6v12M20 9v6',
    chevron:'M9 5l7 7-7 7', send:'M2 4l20 8-20 8 4-8zM6 12h16',
    listening:'M3 15V11a9 9 0 0 1 18 0v4 M3 13h4v7H5a2 2 0 0 1-2-2zM21 13h-4v7h2a2 2 0 0 0 2-2z',
    reading:'M12 6C9 4 5 3 2 4v15c3-1 7 0 10 2 3-2 7-3 10-2V4c-3-1-7 0-10 2v15',
    writing:'M16 5l3 3M4 20l4-1L21 6a2.2 2.2 0 0 0-3-3L5 16zM12 20h9',
    speaking:'M9 5a3 3 0 0 1 6 0v7a3 3 0 0 1-6 0V5zM5 11v1a7 7 0 0 0 14 0v-1M12 19v3M9 22h6',
    right:'M4 12h16M13 5l7 7-7 7',left:'M20 12H4M11 5l-7 7 7 7',up:'M6 12l6-6 6 6M12 6v14',
    adjust:'M3 7h4m4 0h10M3 17h10m4 0h4M7 5h4v4H7zM13 15h4v4h-4z',
    download:'M4 15v5h16v-5M12 3v13M6 10l6 6 6-6',
    upload:'M4 15v5h16v-5M12 16V3M6 9l6-6 6 6', tick:'M4 12l5 5L20 6',close:'M5 5l14 14M19 5L5 19',
    note:'M4 3h16v12l-6 6H4zM14 21v-6h6M8 7h8M8 11h5', menu:'M3 6h18M3 12h18M3 18h18',
    flag:'M5 22V3m0 1c5-4 9 4 15 0v10c-6 4-10-4-15 0',clock:'M12 3a9 9 0 1 0 .001 0M12 7v5l4 2',
    clockback:'M3 10a9 9 0 1 1 2 8M3 4v6h6M12 7v5l4 2',
    volume:'M3 10v5h4l5 4V5L7 10H3M16 9a5 5 0 0 1 0 6M19 6a9 9 0 0 1 0 12',
    lock:'M5 10h14v11H5zM8 10V7a4 4 0 0 1 8 0v3M12 14v3',
    info:'M12 3a9 9 0 1 0 .001 0M12 11v5M12 8v.1',grid:'M3 3h7v7H3zM14 3h7v7h-7zM3 14h7v7H3zM14 14h7v7h-7z',
    spark:'M11 3c0 5-3 8-8 8 5 0 8 3 8 9 0-6 3-9 9-9-6 0-9-3-9-8zM19 2v5M16.5 4.5h5',
    replay:'M3 10a9 9 0 1 1 2 8M3 4v6h6',pause:'M8 5v14M16 5v14',play:'M6 4l14 8L6 20z',
    divider:'M2 12h20M7 7l-5 5 5 5M17 7l5 5-5 5',down:'M5 9l7 7 7-7'
  };
  const icon=(name,size=20)=>`<svg class="ico" width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-linecap="round" stroke-linejoin="round" stroke-width="1.8" aria-hidden="true"><path d="${paths[name]}"/></svg>`;
  // Compact native lettermark, used only in the practice launcher.
  const logo=`<svg width="35" height="35" viewBox="0 0 16 16" aria-hidden="true"><rect x=".2" y=".2" width="15.6" height="15.6" rx="3.5" stroke="#dededf" stroke-width=".35" fill="#ffffff"/><g fill="#c91830" fill-rule="evenodd"><path d="M4.5 1.7C6.2 1.7 7.2 2.7 7.2 4.45C7.2 6.2 6.2 7.2 4.5 7.2C2.8 7.2 1.8 6.2 1.8 4.45C1.8 2.7 2.8 1.7 4.5 1.7Z M4.5 3C3.67 3 3.35 3.53 3.35 4.45C3.35 5.38 3.67 5.9 4.5 5.9C5.33 5.9 5.65 5.38 5.65 4.45C5.65 3.53 5.33 3 4.5 3Z"/><path d="M9.25 2H13.75V3.25H12.25V5.75H13.75V7H9.25V5.75H10.75V3.25H9.25Z"/><path d="M2.1 9H4.9C6.2 9 6.95 9.62 6.95 10.7C6.95 11.5 6.6 12 5.95 12.22L7.2 14H5.4L4.36 12.45H3.6V14H2.1Z M3.6 10.17V11.32H4.75Q5.42 11.32 5.42 10.73Q5.42 10.17 4.75 10.17Z"/><path d="M9.25 9H11.9C13.3 9 14.05 9.7 14.05 10.85C14.05 12 13.3 12.7 11.9 12.7H10.75V14H9.25Z M10.75 10.17V11.55H11.75Q12.52 11.55 12.52 10.86Q12.52 10.17 11.75 10.17Z"/></g>
</svg>`;
  const clock=sec=>[Math.floor(Math.max(0,Math.ceil(sec))/60),Math.max(0,Math.ceil(sec))%60].map(n=>String(n).padStart(2,'0')).join(':');
  let timeout;
  const toast=(message,delay=4500,source='')=>{
    const el=$('#toast');clearTimeout(timeout);el.dataset.source=source;el.textContent=message;el.hidden=false;
    timeout=setTimeout(()=>el.hidden=true,delay);
  };
  const dialog=$('#dialog');
  function modal(html,cls=''){
    if(dialog.open)dialog.close();
    dialog.className=cls;
    dialog.innerHTML=html;
    dialog.oncancel=null;
    $$('[data-close]',dialog).forEach(b=>b.onclick=()=>dialog.close());
    dialog.showModal();
    dialog.dispatchEvent(new Event('oirp-dialog-open'));
    return dialog;
  }
  function ask(title,body,affirm='Continue',cancel='Cancel'){
    return new Promise(resolve=>{
      const d=modal(`<h2>${h(title)}</h2><div class="explain">${body}</div><div class="actions"><button class="light" data-close>${h(cancel)}</button><button class="primary" id="affirm">${h(affirm)}</button></div>`);
      // A preceding modal can still have a queued close event after showModal.
      // Only an explicit click confirms this particular question.
      const answer=$('#affirm',d);
      const finish=value=>{
        d.removeEventListener('close',dismiss);
        answer.onclick=null;
        resolve(value);
      };
      const dismiss=()=>{
        if(!d.open || !d.contains(answer))finish(false);
      };
      d.addEventListener('close',dismiss);
      answer.onclick=()=>{
        if(!d.open||!d.contains(answer))return;
        finish(true);
        d.close();
      };
    });
  }
  globalThis.nativeCall=async(op,params={})=>{
    if(window.oirpHost)return window.oirpHost(op,params);
    const host=window.webkit?.messageHandlers?.oirp;
    if(!host)throw Error('Open OIRP from its desktop application.');
    return host.postMessage({op,...params});
  };
  globalThis.UI={$, $$, h, icon, logo, clock, toast, modal, ask, dialog};
})();

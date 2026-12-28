/* Local paper library. A session references the exact revision it started on.
 * Only generated IDs enter the native storage namespace. Titles, paper IDs,
 * legacy aliases and imported filenames are never storage paths.
 */
(() => {
  'use strict';

  const MiB=1024*1024;
  const skills=['listening','reading','writing','speaking'];
  const isKey=value=>typeof value==='string' && /^p-[0-9a-f]{32}$/.test(value);
  const isLegacy=value=>typeof value==='string' && /^custom-[a-zA-Z0-9_-]{1,80}$/.test(value);
  const isHash=value=>typeof value==='string' && /^[0-9a-f]{64}$/.test(value);
  const copy=value=>JSON.parse(JSON.stringify(value));
  const hex=bytes=>Array.from(bytes,b=>b.toString(16).padStart(2,'0')).join('');
  const empty=()=>({version:1,entries:[],active:[],pending:[],migrated:false,
    legacyId:null,legacyKey:null,legacyHash:null});

  function bytes(text,limit) {
    if(typeof text!=='string') throw Error('Invalid local library record.');
    if(text.length<=limit) {
      const data=new TextEncoder().encode(text);
      if(data.length<=limit) return data;
    }
    throw Error('Library record exceeds '+limit/MiB+' MiB.');
  }
  async function digest(raw) {
    if(!globalThis.crypto?.subtle) throw Error('Paper storage requires a secure context.');
    return hex(new Uint8Array(await crypto.subtle.digest('SHA-256',bytes(raw,160*MiB))));
  }

  function validTitle(title) {
    return typeof title==='string' && title.length<=300 && !!title.trim() &&
      !/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F\u202A-\u202E\u2066-\u2069]/.test(title) &&
      !/<\s*(?:[!/?]\s*)?[a-z][^>]*>/i.test(title) &&
      !/(?:\b(?:https?|ftp|javascript|vbscript|blob|mailto):|\b(?:data|file):\S|(?:^|\s)\/\/[^\s/])/i.test(title);
  }

  // Reject damaged indexes before following references or attempting cleanup.
  // Each revision has exactly one parent except the initial revision.
  function checkIndex(index) {
    const check=ok=>{if(!ok) throw Error('Invalid local paper index. No papers were replaced.')};
    const shape=(obj,allowed)=>obj && typeof obj==='object' && !Array.isArray(obj) &&
      Object.keys(obj).length===allowed.length && allowed.every(k=>Object.hasOwn(obj,k));
    check(shape(index,Object.keys(empty())) && index.version===1 &&
      Array.isArray(index.entries) && Array.isArray(index.active) && Array.isArray(index.pending) &&
      typeof index.migrated==='boolean');
    const used=new Set(), latest=new Map();
    const fields='key root previous revision updated title alias track skills complete approved hash'.split(' ');
    for(const entry of index.entries) {
      check(shape(entry,fields) && isKey(entry.key) && !used.has(entry.key) && isKey(entry.root) &&
        Number.isSafeInteger(entry.updated) && entry.updated>=0 && validTitle(entry.title) &&
        typeof entry.alias==='boolean' && ['Academic','General Training'].includes(entry.track) &&
        Array.isArray(entry.skills) && entry.skills.length<=skills.length &&
        entry.skills.every((s,i)=>skills.includes(s) && entry.skills.indexOf(s)===i) &&
        typeof entry.complete==='boolean' && (!entry.complete || entry.skills.length===skills.length) &&
        typeof entry.approved==='boolean' && (!entry.approved || entry.complete) && isHash(entry.hash));
      const last=latest.get(entry.root);
      check(last ? entry.previous===last.key && entry.revision===last.revision+1 :
        entry.key===entry.root && entry.previous===null && entry.revision===1);
      used.add(entry.key);
      latest.set(entry.root,entry);
    }
    const active=new Set(index.active);
    check(active.size===index.active.length && active.size===latest.size);
    for(const entry of latest.values()) check(active.has(entry.key));
    for(const key of index.pending) {
      check(isKey(key) && !used.has(key));
      used.add(key);
    }
    check(index.legacyHash===null || (index.migrated && isHash(index.legacyHash)));
    if(index.legacyKey===null) check(index.legacyId===null);
    else check(index.migrated && latest.has(index.legacyKey) && isHash(index.legacyHash) &&
      (index.legacyId===null || isLegacy(index.legacyId)));
    return index;
  }

  function serialize(index) {
    const text=JSON.stringify(checkIndex(index));
    bytes(text,4*MiB);
    return text;
  }

  // Hosts own the cross-window profile lock. Serialize whole operations across
  // shelf instances here, including recovery, and reload before every mutation.
  let queue=Promise.resolve();
  function serial(fn) {
    const operation=queue.then(fn);
    queue=operation.catch(()=>{});
    return operation;
  }

  function create(call) {
    let index=empty();

    async function read(id) {
      if(id!=='index' && !isKey(id)) throw Error('Invalid library identifier.');
      const raw=await call('loadLibrary',{id});
      if(typeof raw!=='string') throw Error('Cannot read the local paper library.');
      return raw;
    }
    async function write(id,data) {
      if(id!=='index' && !isKey(id)) throw Error('Invalid library identifier.');
      let failed;
      try {
        if(await call('saveLibrary',{id,data})!==true) failed=Error('Could not save local paper.');
      } catch(error) {failed=error}
      // A bridge can lose its acknowledgement after an atomic write.
      if(await read(id)!==data) throw failed || Error('Could not verify local paper storage.');
    }
    async function reload() {
      const raw=await read('index');
      if(raw) bytes(raw,4*MiB);
      let parsed;
      try {parsed=raw?JSON.parse(raw):empty()} catch {throw Error('Cannot read local paper index.')}
      index=checkIndex(parsed);
    }
    async function commit(next) {
      await write('index',serialize(next));
      index=next;
    }
    function resolve(key) {
      if(isLegacy(key) && key===index.legacyId) key=index.legacyKey;
      return isKey(key) ? index.entries.find(e=>e.key===key) || null : null;
    }
    function current(key) {
      const entry=resolve(key);
      if(!entry || !index.active.includes(entry.key)) throw Error('Choose the latest paper revision.');
      return entry;
    }
    async function body(entry) {
      const raw=await read(entry.key);
      if(!raw || await digest(raw)!==entry.hash)
        throw Error('Missing or changed local paper revision. Import a verified copy.');
      return Drafts.parse(JSON.parse(raw));
    }

    // Only reclaim records explicitly detached by a verified index commit.
    // A crash at any point leaves an idempotent pending list for the next run.
    async function cleanup() {
      const pending=[];
      for(const id of index.pending) {
        try {await write(id,'')} catch {pending.push(id)}
      }
      let legacyHash=index.legacyHash;
      if(!index.legacyKey && legacyHash) {
        try {
          const old=await call('loadPaper');
          if(old!=='' && await digest(old)===legacyHash) {
            await call('savePaper',{data:''});
            if(await call('loadPaper')!=='') throw Error('Previous paper still present.');
          }
          // A different old paper belongs to another installation. Leave it alone.
          legacyHash=null;
        } catch { /* retry next time */ }
      }
      if(pending.length!==index.pending.length || legacyHash!==index.legacyHash) {
        try {await commit({...index,pending,legacyHash})} catch { /* tombstones remain valid */ }
      }
    }

    async function append(draft,previous=null,migration=null) {
      const raw=JSON.stringify(draft);
      const hash=await digest(raw);
      const {skills,complete}=Drafts.inspect(draft);
      const key='p-'+hex(crypto.getRandomValues(new Uint8Array(16)));
      if(resolve(key) || index.pending.includes(key) || await read(key)!=='')
        throw Error('Paper identifier collision. Try again.');
      const entry={
        key,root:previous?.root || key,previous:previous?.key || null,revision:(previous?.revision || 0)+1,
        updated:Date.now(),title:previous?.alias ? previous.title : draft.paper.title.trim() || 'Untitled paper',
        alias:previous?.alias || false,track:draft.paper.track,skills,complete,approved:false,hash
      };
      const next={...index,...migration,entries:[...index.entries,entry],
        active:previous ? index.active.map(k=>k===previous.key?key:k) : [...index.active,key]};
      if(migration) next.legacyKey=key;
      serialize(next); // Preflight the final index before reserving any space.
      await commit({...index,pending:[...index.pending,key]});
      try {
        await write(key,raw);
        await commit(next);
      } catch(error) {
        // Never delete a body if the final index acknowledgement was lost.
        await reload();
        if(!resolve(key)) {
          await cleanup();
          throw error;
        }
      }
      return copy(entry);
    }

    function init(legacyId) {
      return serial(async()=>{
        await reload();
        await cleanup();
        if(!index.migrated) {
          try {
            const raw=await call('loadPaper');
            if(raw!=='') {
              const legacyHash=await digest(raw);
              const draft=Drafts.parse(Core.readV1(JSON.parse(raw)));
              await append(draft,null,{migrated:true,legacyHash,
                legacyId:isLegacy(legacyId)?legacyId:null});
            }
          } catch {
            await reload();
            return {...copy(index),migrationError:'Could not migrate the previous paper. Its original copy was kept. Check storage and retry.'};
          }
        }
        return copy(index);
      });
    }

    function change(key,transform) {
      return serial(async()=>{
        await reload();
        const entry=current(key);
        const modified={...entry,...await transform(entry),updated:Date.now()};
        await commit({...index,entries:index.entries.map(e=>e===entry?modified:e)});
        return copy(modified);
      });
    }

    return Object.freeze({
      init,
      list() {
        const entries=new Map(index.entries.map(e=>[e.key,e]));
        return copy(index.active.map(k=>entries.get(k)));
      },
      find(key) {return copy(resolve(key))},
      get(key) {
        return serial(async()=>{
          await reload();
          const entry=resolve(key);
          return entry ? body(entry) : null;
        });
      },
      async add(value) {
        const draft=Drafts.parse(value);
        return serial(async()=>{await reload();return append(draft)});
      },
      async update(key,value) {
        const draft=Drafts.parse(value);
        return serial(async()=>{await reload();return append(draft,current(key))});
      },
      rename(key,title) {
        return change(key,()=>{
          if(!validTitle(title) || /[\r\n\t]/.test(title)) throw Error('Use a plain title of 1–300 characters.');
          return {title:title.trim(),alias:true};
        });
      },
      approve(key,reviewedTracks) {
        return change(key,async entry=>{
          const draft=await body(entry);
          if(!entry.complete || !Drafts.inspect(draft).complete)
            throw Error('Complete and check every section before approval.');
          const [issue]=PaperMedia.trackIssues(draft.paper.listening,reviewedTracks);
          if(issue)throw Error(PaperMedia.trackMessage(issue));
          return {approved:true};
        });
      },
      remove(key) {
        return serial(async()=>{
          await reload();
          const {root}=current(key);
          const removed=index.entries.filter(e=>e.root===root).map(e=>e.key);
          const legacy=root===index.legacyKey;
          const alias=legacy?index.legacyId:null;
          await commit({...index,entries:index.entries.filter(e=>e.root!==root),
            active:index.active.filter(k=>!removed.includes(k)),pending:[...index.pending,...removed],
            ...(legacy?{legacyId:null,legacyKey:null}:{})});
          await cleanup();
          const pending=index.pending.some(k=>removed.includes(k)) || (legacy && !!index.legacyHash);
          if(alias) removed.push(alias);
          return {removed,pending};
        });
      }
    });
  }

  globalThis.PaperShelf=Object.freeze({create});
})();

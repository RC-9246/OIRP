/*
 * OIRP • Portable exam core, paper format v1.
 *
 * Adapted from aknahin/ielts-on-computer at fe96c87483d59d69556ec94e22a7607c89cc5294
 * lib/{scoring,progress,bandTables,schema}.ts. Copyright (c) 2026 Asrafuzzaman Khan Nahin.
 * MIT license in ../licenses/ielts-on-computer-MIT.txt.
 * This port adds answer constraints, independent marks for choose-N questions,
 * single-skill practice, GT support and bounded media checks.
 */
(() => {
  'use strict';

  const kinds = new Set([
    'form','note','table','flow','summary','sentence','short','diagram','map',
    'single','multi','tfng','ynng','headings','information','features','endings','matching','select'
  ]);
  const requiresBank = new Set(['single','multi','headings','information','features','endings','matching','select']);
  const judgement = {tfng:['TRUE','FALSE','NOT GIVEN'], ynng:['YES','NO','NOT GIVEN']};
  const headings = 'i ii iii iv v vi vii viii ix x xi xii xiii xiv xv xvi xvii xviii xix xx xxi xxii xxiii xxiv xxv xxvi'.split(' ');
  const letters = Array.from('ABCDEFGHIJKLMNOPQRSTUVWXYZ');

  // The practice player's visible writing counter splits at whitespace.
  // This is a display convention, independent of objective scoring.
  function writingCount(text) {
    return String(text ?? '').match(/\S+/gu)?.length || 0;
  }

  // Approximation for answer limits and evidence. Punctuation-only runs don't
  // count. Hyphenated terms, contractions, decimal values and times count once.
  function words(text) {
    const tokens = String(text ?? '').normalize('NFKC').match(
      /\p{N}+(?:[.,:/]\p{N}+)+|[\p{L}\p{N}][\p{L}\p{N}\p{M}]*(?:['’ʼ‐‑-][\p{L}\p{N}][\p{L}\p{N}\p{M}]*)*/gu
    );
    return tokens?.length || 0;
  }

  function strict(value) {
    return typeof value === 'string' ? value.replace(/\s+/g,' ').trim() : '';
  }

  function normalise(value) {
    return strict(value).normalize('NFKC')
      .replace(/[‘’ʼ]/g,"'").replace(/[“”]/g,'"').replace(/[‐-―]/g,'-')
      .replace(/[.,;:!?]+$/,'').toLowerCase();
  }

  // Only explicit variants earn credit. No stemming, omitted articles or
  // automatic correction. Do not split a slash in an answer like 'km/h'.
  function matches(given, candidates, limit) {
    const g = strict(given);
    if (!g || (limit && words(g) > limit)) return {correct:false,lenient:false};
    if (candidates.some(c => strict(c) === g)) return {correct:true,lenient:false};
    const gn = normalise(g);
    const hit = gn !== '' && candidates.some(c => normalise(c) === gn);
    return {correct:hit, lenient:hit};
  }

  function navEntries(parts) {
    return parts.flatMap((part,i) => part.groups.flatMap(group =>
      group.items.map(({n}) => ({n,part:i+1}))))
      .sort((a,b) => a.n-b.n);
  }

  function selected(group,responses) {
    const values = responses[group.items[0].n];
    if (!Array.isArray(values) || values.length > group.pick) return [];
    const map = new Map();
    for (const value of values) {
      const code = strict(value).toUpperCase();
      if (code.length === 1 && letters.slice(0,group.options.length).includes(code)) {
        map.set(code,value);
      }
    }
    return [...map.values()];
  }

  function answeredSet(parts,responses={}) {
    const answered = new Set();
    for (const part of parts) {
      for (const group of part.groups) {
        if (group.kind === 'multi') {
          // Show progress, without comparing selections with the key.
          const count = selected(group,responses).length;
          for (const q of group.items.slice(0,count)) answered.add(q.n);
        } else {
          for (const q of group.items) if (strict(responses[q.n])) answered.add(q.n);
        }
      }
    }
    return answered;
  }

  // Thresholds for whole papers only, descending in half-band steps from 9.
  // IELTS.org publishes *average* anchor points, not a universal conversion:
  // https://ielts.org/take-a-test/your-results/ielts-scoring-in-detail
  // The original project's L/Academic tables supply the intermediate estimates.
  // GT uses the same principle and anchors 15/23/30/35 -> 4/5/6/7. Values
  // below and between public anchors are illustrative, particularly below 4.
  const listening = [39,37,35,32,30,26,23,18,16,13,10,8,6,4,3];
  const academic  = [39,37,35,33,30,27,23,19,15,13,10,8,6,4,3];
  const general   = [40,39,37,36,35,32,30,27,23,19,15,12,9,6,3];
  function toBand(raw,total,type,track='Academic') {
    if (total !== 40 || !Number.isInteger(raw) || raw < 0 || raw > total ||
        !['listening','reading'].includes(type) || !['Academic','General Training'].includes(track)) return null;
    const table = type === 'listening' ? listening : track === 'General Training' ? general : academic;
    const index = table.findIndex(min => raw >= min);
    return index >= 0 ? 9-index/2 : raw > 0 ? 1 : 0;
  }

  function score(parts,responses={},type,track='Academic') {
    const questions = [];
    for (const [index,part] of parts.entries()) {
      for (const group of part.groups) {
        let assigned;
        if (group.kind === 'multi') {
          // First pair each correct option with its corresponding explanation,
          // then place incorrect selections in the remaining slots.
          const unused = selected(group,responses);
          assigned = group.items.map(q => {
            const i = unused.findIndex(v=>strict(v).toUpperCase() === q.key[0]);
            return i < 0 ? null : unused.splice(i,1)[0];
          });
          assigned = assigned.map(v => v ?? unused.shift() ?? '');
        }
        for (const [i,q] of group.items.entries()) {
          const input = assigned ? assigned[i] : responses[q.n];
          const given = typeof input === 'string' ? input : '';
          const result = {
            n:q.n, part:index+1, groupType:group.kind, given, expected:q.key.join(' / '),
            ...matches(given,q.key,group.limit), blank:!strict(given)
          };
          if (q.explanation) result.explanation = q.explanation;
          questions.push(result);
        }
      }
    }
    questions.sort((a,b) => a.n-b.n);
    const raw = questions.filter(q=>q.correct).length;
    const total = questions.length;
    const byPart = new Map();
    for (const q of questions) {
      const entry = byPart.get(q.part) ?? {part:q.part,correct:0,total:0};
      entry.total++;
      if (q.correct) entry.correct++;
      byPart.set(q.part,entry);
    }
    return {raw,total,band:toBand(raw,total,type,track),questions,
      parts:[...byPart.values()].sort((a,b)=>a.part-b.part)};
  }

  // Import validation. No hydration, path resolution or network access.
  function check(ok,where,message) {
    if (!ok) throw new Error(where + ' — ' + message);
  }
  function shape(value,where,fields) {
    check(value !== null && typeof value === 'object' && !Array.isArray(value),where,'expected an object');
    const proto = Object.getPrototypeOf(value);
    check(!proto || Object.getPrototypeOf(proto) === null,where,'expected plain JSON data');
    const allowed = fields.split(' ');
    for (const key of Reflect.ownKeys(value)) {
      check(allowed.includes(key),where,'unsupported field ' + String(key).slice(0,60).replace(/[^\w.-]/g,'?'));
      const desc=Object.getOwnPropertyDescriptor(value,key);
      check(desc.enumerable && Object.hasOwn(desc,'value'),where+'.'+key,'expected plain JSON data');
    }
  }
  function list(value,where,min,max=min) {
    check(Array.isArray(value) && value.length >= min && value.length <= max,where,
      'expected ' + (min===max?min:min+'–'+max) + ' entries');
    check(Reflect.ownKeys(value).length===value.length+1,where,'unexpected or missing array entries');
    for (let i=0; i<value.length; i++) {
      const desc=Object.getOwnPropertyDescriptor(value,i);
      check(desc?.enumerable && Object.hasOwn(desc,'value'),where,'expected plain array entries');
    }
  }
  function text(value,where,max=2000,empty=false) {
    check(typeof value === 'string' && value.length <= max && (empty || value.trim().length > 0),
      where,'expected ' + (empty?'':'non-empty ') + 'text up to ' + max + ' characters');
    check(!/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F-\u009F\u202A-\u202E\u2066-\u2069]/.test(value) &&
      !/<\s*(?:[!/?]\s*)?[a-z][^<>]*>|<!--|<\?|<[a-z][\w:-]*(?:\s|\/|$)/i.test(value) &&
      !/(?:\b(?:https?|ftp|javascript|vbscript|blob|mailto):|\b(?:data|file):\S|:\/\/|\bwww\.|\/\/[^\s/])/i.test(value) &&
      !/(?:\\|(?:^|[\s"'(])(?:(?:[A-Za-z]:|~|\.\.?)\/|\/(?![a-z](?:\s|$|[,.;!?])|[a-z\u00c0-\u02ff\u0300-\u036fˈˌː.]+\/(?=\s|$|[,.;!?])))[^\s/]|\/\.\.(?:\/|$)|\/[^\s/]+\.[a-z][a-z0-9]{0,8}(?:$|[?&#\s"']))/i.test(value),
      where,'plain text only, without links, paths or markup');
  }
  function texts(value,where,min,max,size=2000) {
    list(value,where,min,max);
    value.forEach((v,i) => text(v,where+'['+i+']',size));
  }

  // Reject non-canonical base64 and inspect a tiny prefix, without duplicating
  // megabytes of decoded audio. Playback and duration checks belong to the player.
  const alphabet = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/';
  function base64Header(s,where,maxBytes) {
    const pad = s.endsWith('==') ? 2 : s.endsWith('=') ? 1 : 0;
    const bytes = s.length/4*3-pad;
    check(s.length%4===0 && bytes>=16 && bytes<=maxBytes,where,'invalid media length');
    const data=s.slice(0,s.length-pad);
    check(!/[^A-Za-z0-9+/]/.test(data) &&
      (!pad || (alphabet.indexOf(data[data.length-1]) & (pad===2?15:3))===0),
      where,'invalid base64 data');
    let header='', bits=0, buffer=0;
    for (const char of data.slice(0,48)) {
      buffer = (buffer << 6) | alphabet.indexOf(char);
      bits += 6;
      if (bits>=8) {
        bits -= 8;
        header += String.fromCharCode((buffer >> bits) & 255);
      }
    }
    return {header,bytes};
  }
  const MiB = 1024*1024;
  function media(value,where,budget,mode) {
    const match = typeof value === 'string' && /^data:(audio\/(?:mp4|mpeg|wav)|image\/png);base64,/.exec(value);
    check(match && match[1].startsWith(mode+'/'),where,'expected embedded '+mode+' data');
    const {header:h,bytes} = base64Header(value.slice(match[0].length),where,mode==='audio'?32*MiB:4*MiB);
    budget.left -= bytes;
    check(budget.left >= 0,where,'paper exceeds 96 MiB of media');
    const mime=match[1];
    let valid = false;
    if (mime==='audio/mp4') valid = h.slice(4,8)==='ftyp';
    if (mime==='audio/wav') valid = h.startsWith('RIFF') && h.slice(8,12)==='WAVE';
    if (mime==='audio/mpeg') valid = h.startsWith('ID3') || (h.charCodeAt(0)===255 && (h.charCodeAt(1)&224)===224);
    if (mime==='image/png' && h.startsWith('\x89PNG\r\n\x1a\n\x00\x00\x00\x0dIHDR') && h.length>=24) {
      const be32 = at => [...h.slice(at,at+4)].reduce((n,c)=>n*256+c.charCodeAt(0),0);
      const width=be32(16), height=be32(20);
      valid = width>0 && height>0 && width<=8192 && height<=8192 && width*height<=16000000;
    }
    check(valid,where,'media header or dimensions do not match '+mime);
  }
  function figure(value,where,budget) {
    if (value === undefined) return;
    if (typeof value === 'string' && value.startsWith('data:')) media(value,where,budget,'image');
    else {
      text(value,where,24000);
      check(!/^\s*image:/i.test(value),where,'attach the referenced image');
      check(!/\.(?:png|jpe?g|gif|webp|svg|bmp|tiff?|pdf)\s*$/i.test(value),where,'embed an image instead of a filename');
    }
  }
  function options(bank,where) {
    texts(bank,where,2,26,1000);
    check(new Set(bank.map(normalise)).size===bank.length,where,'option labels must be distinct');
  }

  function validateGroup(g,path,start,budget) {
    shape(g,path,'kind instruction title options items limit pick columns figure');
    check(kinds.has(g.kind),path+'.kind','unsupported question type');
    text(g.instruction,path+'.instruction');
    if (g.title !== undefined) text(g.title,path+'.title');
    figure(g.figure,path+'.figure',budget);
    list(g.items,path+'.items',1,40);
    if (g.limit !== undefined) check(Number.isInteger(g.limit) && g.limit>=1 && g.limit<=100,
      path+'.limit','expected an integer from 1 to 100');
    if (g.options !== undefined) options(g.options,path+'.options');
    if (g.columns !== undefined) {
      check(g.kind==='table',path+'.columns','only tables can have columns');
      texts(g.columns,path+'.columns',1,10,250);
    }
    const multi=g.kind==='multi', bankKeys=new Set();
    if (multi) {
      check(g.options && g.pick===g.items.length && g.pick>=2 && g.pick<=g.options.length,
        path+'.pick','must match item count and be between 2 and the number of choices');
    } else check(g.pick===undefined,path+'.pick','only multi groups can specify a pick count');
    g.items.forEach((q,i)=>{
      const at=path+'.items['+i+']';
      shape(q,at,'n prompt key options row explanation');
      check(q.n===start+i && q.n<=40,at+'.n','expected question '+(start+i)+' in sequence, at most 40');
      text(q.prompt,at+'.prompt',3000,multi);
      check(q.prompt.split('___').length<=2,at+'.prompt','at most one blank per prompt');
      if (q.explanation!==undefined) text(q.explanation,at+'.explanation',4000);
      if (g.columns) {
        texts(q.row,at+'.row',g.columns.length,g.columns.length);
        check(q.row.join('\n').split('___').length===2,at+'.row','one ___ blank required per row');
      } else check(q.row===undefined,at+'.row','requires table columns');
      if (q.options!==undefined) {
        check(!multi && !g.options,at+'.options','use only one option bank per item');
        options(q.options,at+'.options');
      }
      const bank=q.options || g.options;
      check(!requiresBank.has(g.kind) || bank,at+'.options','missing choices');
      check(!judgement[g.kind] || !bank,at+'.options','judgement choices are automatic');
      const codes=judgement[g.kind] || (bank && (g.kind==='headings'?headings:letters).slice(0,bank.length));
      texts(q.key,at+'.key',1,codes?1:32,300);
      for (const key of q.key) {
        check(codes ? codes.includes(key) : Boolean(normalise(key)), at+'.key','invalid answer for this question');
        check(!g.limit || words(key)<=g.limit,at+'.key','answer exceeds word limit');
        if (multi) {
          check(!bankKeys.has(key),at+'.key','duplicate correct choice');
          bankKeys.add(key);
        }
      }
    });
    return start+g.items.length;
  }

  function validateParts(parts,type,builtin,budget) {
    const audio = type==='listening';
    list(parts,type,audio?4:3);
    let next=1;
    parts.forEach((part,i)=>{
      const path=type+'['+i+']';
      shape(part,path,audio?'title paragraphs groups audio':'title paragraphs groups');
      text(part.title,path+'.title',300);
      if (audio) {
        const allowed = ['audio/part'+(i+1)+'.m4a','audio/part'+(i+1)+'.wav'];
        if (builtin!==true || !allowed.includes(part.audio)) media(part.audio,path+'.audio',budget,'audio');
      }
      if (!audio || part.paragraphs!==undefined) {
        list(part.paragraphs,path+'.paragraphs',1,120);
        let size=0;
        part.paragraphs.forEach((p,j)=>{
          const at=path+'.paragraphs['+j+']';
          shape(p,at,'label text');
          if (p.label!==undefined) text(p.label,at+'.label',80);
          text(p.text,at+'.text',20000);
          size+=p.text.length;
        });
        check(size<=100000,path+'.paragraphs','passage exceeds 100,000 characters');
      }
      list(part.groups,path+'.groups',1,40);
      for (const [j,g] of part.groups.entries()) next=validateGroup(g,path+'.groups['+j+']',next,budget);
      if (audio) check(next===(i+1)*10+1,path,'expected 10 questions per listening part');
    });
    check(next===41,type,'expected 40 questions');
  }

  function validateHeader(paper) {
    shape(paper,'paper','version id title track listening reading writing speaking');
    check(paper.version===1,'version','expected paper format 1');
    check(typeof paper.id==='string' && /^[A-Za-z0-9][A-Za-z0-9._-]{0,79}$/.test(paper.id) &&
      !Object.hasOwn(Object.prototype,paper.id),'id','use a short identifier with letters, numbers, dots, - or _');
    text(paper.title,'title',300);
    check(['Academic','General Training'].includes(paper.track),'track','expected Academic or General Training');
  }

  function validateWriting(tasks,budget) {
    list(tasks,'writing',2);
    tasks.forEach((task,i) => {
      const path='writing['+i+']';
      shape(task,path,'prompt figure chart min');
      text(task.prompt,path+'.prompt',10000);
      check(task.min===(i===0?150:250),path+'.min','expected '+(i===0?150:250)+' words');
      figure(task.figure,path+'.figure',budget);
      if (task.chart===undefined) return;
      const chart=task.chart,at=path+'.chart';
      shape(chart,at,'title labels series unit');
      text(chart.title,at+'.title',300);
      text(chart.unit,at+'.unit',100,true);
      texts(chart.labels,at+'.labels',1,40,120);
      list(chart.series,at+'.series',1,12);
      chart.series.forEach((series,j)=>{
        const p=at+'.series['+j+']';
        shape(series,p,'name values'); text(series.name,p+'.name',120);
        list(series.values,p+'.values',chart.labels.length);
        check(series.values.every(v=>Number.isFinite(v) && Math.abs(v)<=1e15),p+'.values','invalid chart value');
      });
    });
  }

  function validateSpeaking(interview) {
    shape(interview,'speaking','intro card follow discussion');
    text(interview.card,'speaking.card',4000);
    for (const key of ['intro','follow','discussion']) texts(interview[key],'speaking.'+key,1,40,1200);
  }

  const skills=Object.freeze(['listening','reading','writing','speaking']);
  function validateSection(paper,skill,builtin,budget) {
    check(skills.includes(skill),'skill','expected listening, reading, writing or speaking');
    if (skill==='writing') validateWriting(paper.writing,budget);
    else if (skill==='speaking') validateSpeaking(paper.speaking);
    else validateParts(paper[skill],skill,builtin,budget);
  }
  // Single-use is an explicit author instruction. Deducing it from the
  // correct answers would disclose information to a candidate.
  function singleUse(g) {
    return !!g.options && ['map','matching','select','summary','endings','headings','information'].includes(g.kind) &&
      /(?:^|[.?!]\s+)Use each (?:option|letter|word|heading|ending) once only\.?\s*$/i.test(g.instruction);
  }
  function bankIssue(paper,skill) {
    if (!['reading','listening'].includes(skill)) return;
    for (const [i,part] of (paper[skill] || []).entries()) {
      for (const [j,g] of (part.groups || []).entries()) {
        if (!singleUse(g) || !g.items) continue;
        const path = skill+'['+i+'].groups['+j+']', keys = new Set();
        if (g.options.length < g.items.length) return [path+'.options','provide enough distinct choices for all blanks'];
        for (const [k,item] of g.items.entries()) {
          const key = item.key?.[0];
          if (!key) continue;
          if (keys.has(key)) return [path+'.items['+k+'].key','single-use instruction conflicts with a repeated answer'];
          keys.add(key);
        }
      }
    }
  }
  function validateBank(paper,skill) {
    const issue=bankIssue(paper,skill);
    if (issue) check(false,...issue);
  }

  function validateSkill(paper,skill) {
    validateHeader(paper);
    validateSection(paper,skill,false,{left:96*MiB});
    validateBank(paper,skill);
    return paper;
  }
  // Read historical files without revoking access to editing, past results
  // or an existing timed sitting. New starts and exports need full validation.
  function readV1(paper,builtin=false) {
    validateHeader(paper);
    const budget={left:96*MiB};
    for (const skill of skills) validateSection(paper,skill,builtin,budget);
    return paper;
  }

  function validate(paper,builtin=false) {
    readV1(paper,builtin);
    for(const skill of ['reading','listening']) validateBank(paper,skill);
    return paper;
  }

  // Drafts use the same primitive checks. None of these accept a file path or
  // perform I/O. Only validate / validateSkill decide whether a paper can run.
  const fields=Object.freeze({shape,list,text,media,figure,skills,kinds:Object.freeze([...kinds])});
  globalThis.Core=Object.freeze({validate,validateSkill,readV1,singleUse,bankIssue,fields,score,answeredSet,navEntries,toBand,words,writingCount});
})();

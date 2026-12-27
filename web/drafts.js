// OIRP draft v1 is a data interchange format. There are no imports, URL
// fetches, file lookups, evaluation hooks or inferred answers in this reader.
(() => {
  'use strict';

  const {Core}=globalThis;
  const {shape,list,text,media,figure,skills,kinds}=Core.fields;
  const MiB=1024*1024;
  function ensure(ok,path,message) {
    if (!ok) throw new Error(path+' — '+message);
  }

  // Read a bounded, acyclic schema into fresh objects. Never walk arbitrary
  // subtrees or copy unknown fields (including stale local review flags).
  function record(fields,required=[],rootPaper=false) {
    const keys=Object.keys(fields);
    return (value,path,ctx)=>{
      shape(value,path,keys.join(' '));
      const out={};
      for (const key of keys) {
        const at=rootPaper?key:path+'.'+key;
        if (Object.hasOwn(value,key)) {
          ensure(value[key]!==undefined,at,'expected a JSON value');
          out[key]=fields[key](value[key],at,ctx);
        } else ensure(!required.includes(key),at,'missing field');
      }
      return out;
    };
  }
  function array(max,read) {
    return (value,path,ctx)=>{
      list(value,path,0,max);
      const out=[];
      for (let i=0; i<value.length; i++) out.push(read(value[i],path+'['+i+']',ctx,i));
      return out;
    };
  }
  function countText(value,path,ctx) {
    ctx.chars-=value.length;
    ensure(ctx.chars>=0,path,'draft exceeds 8 Mi characters of text');
    return value;
  }
  function string(max) {
    return (value,path,ctx)=>{
      text(value,path,max,true);
      return countText(value,path,ctx);
    };
  }
  function choice(values) {
    return (value,path)=>{
      ensure(values.includes(value),path,'expected '+values.join(' / '));
      return value;
    };
  }
  function integer(max) {
    return (value,path)=>{
      if (value===null || value==='') return null;
      ensure(Number.isInteger(value) && value>=1 && value<=max,path,'expected an integer from 1 to '+max);
      return value;
    };
  }
  function identifier(value,path,ctx) {
    string(80)(value,path,ctx);
    ensure(!value || (/^[A-Za-z0-9][A-Za-z0-9._-]*$/.test(value) && !Object.hasOwn(Object.prototype,value)),
      path,'use a short identifier with letters, numbers, dots, - or _');
    return value;
  }
  function emptyMedia(value,path) {
    if (Array.isArray(value)) list(value,path,0);
    return value===null || value==='' || Array.isArray(value);
  }
  function image(value,path,ctx) {
    if (emptyMedia(value,path)) return null;
    if (typeof value==='string' && /^image:[A-Za-z0-9_-]{1,64}$/.test(value)) return value;
    figure(value,path,ctx);
    if (!value.startsWith('data:')) countText(value,path,ctx);
    return value;
  }
  function audio(value,path,ctx) {
    if (emptyMedia(value,path)) return null;
    const slot='audio/part'+ctx.part;
    if (value!==slot+'.m4a' && value!==slot+'.wav') media(value,path,ctx,'audio');
    return value;
  }
  function keys(value,path,ctx) {
    if (value===null || value==='') return [];
    return array(32,string(300))(value,path,ctx);
  }
  const options=array(26,string(1000));
  const question=record({
    n:integer(40),prompt:string(3000),key:keys,options,row:array(10,string(2000)),explanation:string(4000)
  });
  const group=record({
    kind:choice([...kinds,'']),instruction:string(2000),title:string(2000),options,
    items:(value,path,ctx)=>{
      ensure(!Array.isArray(value) || value.length<=40-ctx.items,path,'at most 40 questions per skill');
      const out=array(40,question)(value,path,ctx);
      ctx.items+=out.length;
      return out;
    },
    limit:integer(100),pick:integer(26),columns:array(10,string(250)),figure:image
  });
  const paragraph=record({label:string(80),text:string(20000)});
  function parts(listening) {
    const fields={
      title:string(300),
      paragraphs:(value,path,ctx)=>{
        const out=array(120,paragraph)(value,path,ctx);
        ensure(out.reduce((sum,p)=>sum+(p.text?.length || 0),0)<=100000,path,'passage exceeds 100,000 characters');
        return out;
      },
      groups:array(40,group)
    };
    if (listening) fields.audio=audio;
    const part=record(fields);
    return (value,path,ctx)=>{
      ctx.items=0;
      return array(listening?4:3,(item,at,ctx,i)=>{
        ctx.part=i+1;
        return part(item,at,ctx);
      })(value,path,ctx);
    };
  }
  function chartNumber(value,path) {
    if (value===null || value==='') return null;
    ensure(Number.isFinite(value) && Math.abs(value)<=1e15,path,'invalid chart value');
    return value;
  }
  const chart=record({
    title:string(300),unit:string(100),labels:array(40,string(120)),
    series:array(12,record({name:string(120),values:array(40,chartNumber)}))
  });
  const prompts=array(40,string(1200));
  const paper=record({
    version:choice([1]),id:identifier,title:string(300),track:choice(['Academic','General Training']),
    listening:parts(true),reading:parts(false),
    writing:array(2,record({prompt:string(10000),min:integer(250),figure:image,chart})),
    speaking:record({intro:prompts,card:string(4000),follow:prompts,discussion:prompts})
  },['version','id','title','track'],true);
  const source=record({ref:string(120),page:string(80),note:string(1200)},['ref','page','note']);
  const envelope=record({
    format:choice(['oirp-draft']),version:choice([1]),paper,sources:array(512,source),missing:array(512,string(500))
  },['format','version','paper','sources','missing']);

  function blank() {
    return {format:'oirp-draft',version:1,
      paper:{version:1,id:'',title:'',track:'Academic'},sources:[],missing:[]};
  }

  function parse(value) {
    const ctx={left:96*MiB,chars:8*MiB};
    if (value!==null && typeof value==='object' && Object.hasOwn(value,'format')) {
      return envelope(value,'draft',ctx);
    }
    // Legacy papers cannot silently become partial papers. The two CLI audio
    // markers are admissible on import but never grant playback readiness.
    const draft=blank();
    draft.paper=Core.validate(paper(value,'paper',ctx),true);
    return draft;
  }

  function inspect(value) {
    const issues=[], ready=[];
    const seen=new Set();
    function issue(path,message) {
      if (seen.has(path)) return;
      seen.add(path);
      issues.push({path,message});
    }
    function failed(error) {
      const [path,message]=error.message.split(' — ');
      issue(message?path:'draft',message || 'Invalid draft');
    }
    let draft;
    try { draft=parse(value); }
    catch (error) {
      failed(error);
      return {skills:[],issues,complete:false};
    }
    const p=draft.paper;
    if (!p.id) issue('id','Add a paper identifier.');
    if (!p.title.trim()) issue('title','Add a title.');
    draft.missing.forEach((item,i)=>issue('missing['+i+']',item || 'Resolve this missing item.'));
    let present=0;
    for (const skill of skills) {
      if (!Object.hasOwn(p,skill)) continue;
      present++;
      const before=issues.length;
      checkSection(p[skill],skill,issue);
      try {
        Core.validateSkill(p,skill);
        if (issues.length===before) ready.push(skill);
      } catch (error) { failed(error); }
    }
    if (!present) issue('paper','Add at least one skill.');
    return {skills:ready,issues,complete:ready.length===skills.length && !issues.length};
  }

  // Report common omissions together. Core.validateSkill remains the final
  // check for numbering, bank semantics, chart consistency and scoring rules.
  function checkSection(section,skill,issue) {
    const missing=(value,path)=>{if (!value?.trim()) issue(path,'Add text.');};
    const needList=(value,path)=>{
      if (!value?.length) issue(path,'Add at least one entry.');
    };
    const needImage=(item,path)=>{
      if (item.figure===null || item.figure?.startsWith('image:')) issue(path+'.figure','Attach the image or remove the empty field.');
    };
    if (skill==='speaking') {
      missing(section.card,'speaking.card');
      for (const key of ['intro','follow','discussion']) {
        const at='speaking.'+key;
        needList(section[key],at);
        section[key]?.forEach((line,i)=>missing(line,at+'['+i+']'));
      }
      return;
    }
    if (skill==='writing') {
      if (section.length!==2) issue(skill,'Provide both writing tasks.');
      section.forEach((task,i)=>{
        const at='writing['+i+']', min=i===0?150:250;
        missing(task.prompt,at+'.prompt');
        if (task.min!==min) issue(at+'.min','Expected '+min+' words.');
        needImage(task,at);
        const c=task.chart;
        if (!c) return;
        const chart=at+'.chart';
        missing(c.title,chart+'.title');
        if (c.unit===undefined) issue(chart+'.unit','Add a unit or an empty string.');
        needList(c.labels,chart+'.labels');
        c.labels?.forEach((label,j)=>missing(label,chart+'.labels['+j+']'));
        needList(c.series,chart+'.series');
        c.series?.forEach((s,j)=>{
          const path=chart+'.series['+j+']';
          missing(s.name,path+'.name');
          if (!s.values?.length || s.values.length!==c.labels?.length) issue(path+'.values','Provide one value per label.');
          s.values?.forEach((n,k)=>{if (n===null) issue(path+'.values['+k+']','Add a numeric value.');});
        });
      });
      return;
    }
    const audio=skill==='listening', count=audio?4:3;
    if (section.length!==count) issue(skill,'Provide '+count+' parts.');
    let next=1;
    section.forEach((part,i)=>{
      const at=skill+'['+i+']', first=next;
      missing(part.title,at+'.title');
      if (audio && !part.audio?.startsWith('data:audio/')) issue(at+'.audio','Attach the audio for part '+(i+1)+'.');
      if (!audio || part.paragraphs) needList(part.paragraphs,at+'.paragraphs');
      part.paragraphs?.forEach((para,j)=>missing(para.text,at+'.paragraphs['+j+'].text'));
      needList(part.groups,at+'.groups');
      part.groups?.forEach((group,j)=>{
        const path=at+'.groups['+j+']';
        missing(group.kind,path+'.kind');
        missing(group.instruction,path+'.instruction');
        needImage(group,path);
        needList(group.items,path+'.items');
        group.items?.forEach((q,k)=>{
          const item=path+'.items['+k+']';
          if (q.n!==next) issue(item+'.n','Expected question '+next+'.');
          next++;
          if (group.kind!=='multi') missing(q.prompt,item+'.prompt');
          if (!q.key?.length || q.key.some(key=>!key.trim())) issue(item+'.key','Check the answer against the source.');
        });
      });
      if (audio && next-first!==10) issue(at,'Provide 10 questions per listening part.');
    });
    if (next!==41) issue(skill,'Provide 40 questions.');
  }

  globalThis.Drafts=Object.freeze({blank,parse,inspect});
})();

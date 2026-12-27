// Run through an actual browser / WebView after loading the OIRP shell, e.g.
// await page.evaluate(fs.readFileSync('tests/paper-pdf-flow.js','utf8')).
// All source documents here are generated locally and discarded.
(async()=>{
  'use strict';
  const check=(yes,message)=>{if(!yes)throw Error('PDF check failed: '+message)};
  async function rejects(promise,code) {
    try {await promise} catch(error) {check(error.code===code,code+' got '+error.code);return}
    throw Error('PDF check failed: expected '+code);
  }
  const file=(parts,name='greenhouse.pdf')=>new File(parts,name,{type:'application/pdf'});
  // An ASCII-only synthetic PDF writer, with real byte offsets and xref.
  // Page 1 has text, a coloured rectangle and an inert link. Page 2
  // contains only a two-pixel raster. No font binaries or licensed assets.
  function sample(count=2,repeats=1,blank=false) {
    const refs=Array.from({length:count},(_,i)=>(7+i)+' 0 R').join(' ');
    const text='BT /F 17 Tf 32 306 Td (1. When does the greenhouse open?) Tj ET\n'.repeat(repeats);
    const commands=['0.2 0.4 0.6 rg 40 40 200 60 re f\n'+text,
      'q 180 0 0 75 40 40 cm BI /W 2 /H 1 /BPC 8 /CS /RGB /F /AHx ID FF00000000FF> EI Q\n'];
    if (blank) commands[0]="q Q\n";
    const objects=[
      '<< /Type /Catalog /Pages 2 0 R >>',
      '<< /Type /Pages /Count '+count+' /Kids ['+refs+'] >>',
      '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>',
      ...commands.map(c=>'<< /Length '+c.length+' >>\nstream\n'+c+'endstream'),
      '<< /Type /Annot /Subtype /Link /Rect [40 40 240 100] /A << /S /URI /URI (https://example.invalid/ignored) >> >>',
      ...Array.from({length:count},(_,i)=>
        '<< /Type /Page /Parent 2 0 R /MediaBox [0 0 400 360] /Resources << /Font << /F 3 0 R >> >> '+
        (i?' /Contents 5 0 R':' /Contents 4 0 R /Annots [6 0 R]')+' >>')
    ];
    let body='%PDF-1.4\n';
    let xref='xref\n0 '+(objects.length+1)+'\n0000000000 65535 f \n';
    objects.forEach((value,i)=>{
      xref+=String(body.length).padStart(10,'0')+' 00000 n \n';
      body+=(i+1)+' 0 obj\n'+value+'\nendobj\n';
    });
    return file([body,xref,'trailer\n<< /Size '+(objects.length+1)+' /Root 1 0 R >>\nstartxref\n'+body.length+'\n%%EOF\n']);
  }
  const checkImage=async (preview,raster)=>{
    check(preview.startsWith('data:image/png;base64,'),'local PNG');
    const img=new Image();
    img.src=preview;
    await img.decode();
    check(img.width===800&&img.height===720,'natural PNG dimensions');
    const canvas=document.createElement('canvas');
    canvas.width=img.width;canvas.height=img.height;
    const ctx=canvas.getContext('2d',{willReadFrequently:true});
    ctx.drawImage(img,0,0);
    const [r,g,b]=ctx.getImageData(135,580,1,1).data;
    check(raster?r>150&&g<20&&b<100:Math.abs(r-51)<6&&Math.abs(g-102)<6&&Math.abs(b-153)<6,'expected page pixels');
    if (!raster) {
      const glyphs=ctx.getImageData(45,45,725,90).data;
      let ink=0;
      for(let i=0;i<glyphs.length;i+=4)if(glyphs[i]<160)ink++;
      check(ink>100,'rendered text glyphs');
    }
  };
  const doc=await PaperPDF.open(sample());
  try {
    check(doc.count===2,'page count');
    await rejects(doc.page(0),'PAGE');
    await rejects(doc.page(3),'PAGE');
    await rejects(doc.page(1.2),'PAGE');
    const pending=doc.page(1);
    await rejects(doc.page(2),'BUSY');
    const first=await pending;
    check(first.text==='1. When does the greenhouse open?','text extraction');
    await checkImage(first.preview,false);
    const scan=await doc.page(2);
    check(scan.text==='','no invented text for a raster-only page');
    await checkImage(scan.preview,true);
    const canceled=doc.page(1);
    doc.close();
    await rejects(canceled,'CLOSED');
    await rejects(doc.page(2),'CLOSED');
  } finally {doc.close()}
  await rejects(PaperPDF.open(file([])),'SIZE');
  await rejects(PaperPDF.open(file(['<html>'])),'FORMAT');
  await rejects(PaperPDF.open(file(['%PDF-1.7\ninvalid\n%%EOF\n'])),'FORMAT');
  await rejects(PaperPDF.open(sample(201)),'PAGES');
  const empty=await PaperPDF.open(sample(1,1,true));
  try {
    const page=await empty.page(1);
    check(!page.text&&!page.preview,'blank surfaces have no usable preview');
  } finally {empty.close()}
  const longer=await PaperPDF.open(sample(1,2100));
  try {
    await rejects(longer.page(1),'TEXT');
    await rejects(longer.page(1),'CLOSED');
  } finally {longer.close()}
  const fresh=await PaperPDF.open(sample(1));
  try {check((await fresh.page(1)).text.length>0,'new file after rejected input')} finally {fresh.close()}
  return {pages:2,text:true,png:true,negativeCases:true};
})()

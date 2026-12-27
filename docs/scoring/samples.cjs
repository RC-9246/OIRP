'use strict';
// Public synthetic examples. This script needs only Node.js and this repository.
// It never reads local OIRP results, opens a microphone or contacts a reviewer.
require('../../web/core.js');
require('../../web/grader.js');
require('../../web/manual-grades.js');

const writing={
  type:'writing',track:'Academic',
  prompts:[
    {prompt:'Summarise the weekend visits to parks in Larkford. Compare the parks where relevant.',
      chart:{title:'Weekend visits in Larkford',unit:'visits',labels:['Hill Park','River Park'],
        series:[{name:'May',values:[120,60]},{name:'June',values:[150,90]}]}},
    {prompt:'Should towns pay for more shaded seating in public spaces? Give reasons and an example.'}
  ],
  answers:[
    'In May, Hill Park had 120 visits while River Park had 60. Both parks gained 30 visits in June. Hill Park remained the more popular site.',
    'I favour more shade because a rest stop can make a longer walk possible. For example, the bench near our market allow my neighbours to stop on their way home.'
  ]
};
const speaking={
  type:'speaking',track:'Academic',
  prompts:{intro:['Do you like to walk?'],card:'Describe an outdoor place that you remember.',
    follow:['Would you return there?'],discussion:['How could towns improve their parks?']},
  transcript:'I walk on most evenings. I remember a quiet square by the river. I would definitely go back. A few benches would make parks easier to use.'
};
const options={attemptId:'sample-run',paperKey:'sample-paper',lang:'en',mode:'text'};

function pcm(seconds=11,{quiet=false,shift=0}={}) {
  const rate=8000,frames=Math.round(rate*seconds),bytes=frames*2,b=Buffer.alloc(44+bytes);
  b.write('RIFF');b.writeUInt32LE(36+bytes,4);b.write('WAVEfmt ',8);b.writeUInt32LE(16,16);
  b.writeUInt16LE(1,20);b.writeUInt16LE(1,22);b.writeUInt32LE(rate,24);b.writeUInt32LE(rate*2,28);
  b.writeUInt16LE(2,32);b.writeUInt16LE(16,34);b.write('data',36);b.writeUInt32LE(bytes,40);
  // A synthetic signal with silence in [4,6). It contains no human speech.
  if(!quiet)for(let i=0;i<frames;i++)if(i<4*rate||i>=6*rate)b.writeInt16LE((i+shift)%16<8?2000:-2000,44+2*i);
  return b.toString('base64');
}
const clips=()=>[1,2,3].map((part,i)=>({part,
  prompt:[speaking.prompts.intro[0],speaking.prompts.card,speaking.prompts.discussion[0]][i],
  base64:pcm(11,{shift:i})}));

function writingReply(packet){
  const reply=ManualGrades.example(packet);
  const fill=(i,code,band,evidence,reason,next)=>{
    reply.tasks[i].criteria[code]={band,confidence:'medium',evidence,reason,next};
  };
  fill(0,'TA',5,'Both parks gained 30 visits','The comparison is correct but omits the June totals.',
    'Report the June figures and describe the difference in proportional growth.');
  fill(0,'CC',6,'In May','The order is clear, though the comparison is brief.',
    'Group the two parks by trend, then support each comparison.');
  fill(0,'LR',6,'the more popular site','The paraphrase is appropriate but the vocabulary sample is narrow.',
    'Use precise verbs for absolute and proportional change.');
  fill(0,'GRA',6,'while River Park had 60','A contrast clause is controlled. The range of clauses is limited.',
    'Try a comparative clause that links both months.');
  fill(1,'TR',5,'I favour more shade','The position is clear but the single example leaves public funding unexplored.',
    'Explain which benefits justify spending town funds.');
  fill(1,'CC',6,'For example','The illustration follows the claim directly. There is little further development.',
    'Relate the example to a wider public benefit.');
  fill(1,'LR',6,'a rest stop','This is a natural phrase for the context. The lexical sample is small.',
    'Explain what shaded access means for different residents.');
  fill(1,'GRA',5,'the bench near our market allow','The main verb disagrees with the singular subject.',
    'Check the subject before choosing each verb ending.');
  reply.tasks[1].errors.push({original:'the bench near our market allow',
    revision:'the bench near our market allows',why:'The subject “bench” is singular.'});
  return reply;
}
function textReply(packet){
  const reply=ManualGrades.example(packet),c=reply.tasks[0].criteria;
  c.LR={band:6,confidence:'medium',evidence:'a quiet square by the river',
    reason:'The location is clear, though the description is brief.',next:'Describe what makes the square quiet.'};
  c.GRA={band:6,confidence:'medium',evidence:'A few benches would make parks easier to use',
    reason:'The modal expresses a possible improvement accurately.',next:'Add a condition explaining when that would help.'};
  return reply;
}
async function examples(){
  const w=await ManualGrades.prepare(writing,options),s=await ManualGrades.prepare(speaking,options);
  const a=await ManualGrades.prepare({...speaking,transcript:'',clips:clips()},{...options,mode:'audio'});
  const silent=ManualGrades.example(a);
  for(const c of Object.values(silent.tasks[0].criteria))c.reason='Only synthetic tones are present. There is no speech to assess.';
  return {'review-v1.schema.json':ManualGrades.schema,'writing-v1.json':writingReply(w),
    'speaking-text-v1.json':textReply(s),'speaking-audio-v1.json':silent};
}
if(require.main===module)examples().then(all=>{
  const name=process.argv[2];
  if(!Object.hasOwn(all,name))throw new Error('Choose '+Object.keys(all).join(', '));
  console.log(JSON.stringify(all[name],null,2));
});
module.exports={writing,speaking,clips,pcm,options,writingReply,textReply,examples};

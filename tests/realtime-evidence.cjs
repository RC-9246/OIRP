// Prepended to the isolated WebKit test by tools/smoke-mac.sh.
// Five seconds is our outer observation tolerance. It is not added to any deadline.
function realtimeFailures(trace){
  const problems=[];
  const near=(value,target)=>Number.isFinite(value)&&Math.abs(value-target)<=5000;
  const matching=(rows,expected)=>Array.isArray(rows)&&rows.length===expected.length&&
    expected.every((values,i)=>Array.isArray(rows[i])&&rows[i].length===values.length&&
      values.every((x,j)=>j===values.length-1?near(rows[i][j],x):rows[i][j]===x));
  if(trace.interruptions!==0)problems.push('interrupted');
  if(!Number.isFinite(trace.maxGap)||trace.maxGap<0||trace.maxGap>5000)problems.push('observation gap');
  if(!matching(trace.timeline,[
    ['audio-1',0],['audio-2',450000],['audio-3',900000],['audio-4',1350000],
    ['audio-5',1800000],['reading',1920000],['writing',5520000],['results',9120000]
  ]))problems.push('phase sequence');
  if(!matching(trace.warnings,[
    ['reading','10 minutes remaining',4920000],['reading','5 minutes remaining',5220000],
    ['writing','10 minutes remaining',8520000],['writing','5 minutes remaining',8820000]
  ]))problems.push('warnings');
  if(!Array.isArray(trace.peak)||trace.peak.length!==4||
    ![0,1,2,3].every(i=>Number.isFinite(trace.peak[i])&&trace.peak[i]>=448&&trace.peak[i]<=450.1))
    problems.push('media');
  // A seek can reach the expected peak and even leave enough total seconds
  // played. Require one continuous range per track in an uninterrupted run.
  if(!Array.isArray(trace.played)||trace.played.length!==4||
    ![0,1,2,3].every(i=>{
      const ranges=trace.played[i];
      if(!Array.isArray(ranges)||ranges.length!==1||!Array.isArray(ranges[0])||ranges[0].length!==2)return false;
      const [start,end]=ranges[0];
      // The sampling interval applies to sampled peaks, not media ranges.
      // Do not accept a continuous recording with a missing intro or tail.
      return Number.isFinite(start)&&Number.isFinite(end)&&start>=0&&start<=.01&&end>=449.99&&end<=450.1;
    }))problems.push('played ranges');
  if(!Array.isArray(trace.playEvents)||trace.playEvents.length!==4||
    ![0,1,2,3].every(i=>trace.playEvents[i]?.[0]===i+1&&trace.playEvents[i]?.[1]===1))
    problems.push('playback');
  if(!near(trace.duration,9120000))problems.push('wall time');
  return problems;
}
if(typeof module!=='undefined')module.exports=realtimeFailures;

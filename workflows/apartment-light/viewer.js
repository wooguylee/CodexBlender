'use strict';
const el=id=>document.getElementById(id);
const canvas=el('room'), gl=canvas.getContext('webgl2',{alpha:false,antialias:false});
const days=Object.keys(SKY);
let camera=0,date=3,pan=0,program,queued=false;
let tablePos=[0,0];
function init(){
  if(!gl)throw Error('WebGL 2를 지원하는 브라우저에서 열어 주세요.');
  program=gl.createProgram();
  for(const [type,code] of [
    [gl.VERTEX_SHADER,`#version 300 es
     void main(){
       vec2 p=vec2((gl_VertexID<<1)&2,gl_VertexID&2);
       gl_Position=vec4(2.*p-1.,0.,1.);
     }`],[gl.FRAGMENT_SHADER,fragmentSource]]){
    const shader=gl.createShader(type);
    gl.shaderSource(shader,code);gl.compileShader(shader);
    if(!gl.getShaderParameter(shader,gl.COMPILE_STATUS))throw Error(gl.getShaderInfoLog(shader));
    gl.attachShader(program,shader);
  }
  gl.linkProgram(program);
  if(!gl.getProgramParameter(program,gl.LINK_STATUS))throw Error(gl.getProgramInfoLog(program));
  gl.useProgram(program);
}
function showError(e){el('error').hidden=false;el('error').textContent=e.message;console.error(e)}
try{init()}catch(e){showError(e)}
function mark(group,n){
  Array.from(el(group).children).forEach((btn,i)=>btn.setAttribute('aria-pressed',String(i===n)));
}
function paint(){
  queued=false;
  const time=Number(el('time').value),facing=Number(el('facing').value);
  const rows=SKY[days[date]], [az,alt,ma,mh,pct]=rows[time];
  const sun=direction(az,alt,facing),moon=direction(ma,mh,facing);
  const blockOn=el('block').checked,lampOn=el('lamp').checked,filled=el('furnished').checked;
  const shift=Number(el('offset').value)/100;
  const timber=el('floor').selectedIndex,plaster=el('wall').selectedIndex;
  const edited=!!(timber||plaster||!filled||shift!==.9||tablePos.some(Boolean));
  const night=alt<=0, light=night?moon:sun;
  const skyAbove=light[1]>0, open=floorReach(light,false),depth=floorReach(light,blockOn);
  const name=night?'달빛':'직사광', view=['거실 입구','소파 쪽','위에서'][camera];
  const hh=String(time>>2).padStart(2,'0'), mm=String(time%4*15).padStart(2,'0');
  mark('camera',camera);mark('dates',date);
  el('mode').textContent=(edited?'가상 인테리어':'현황 예시')+'  ·  '+days[date].slice(5).replace('-','.')+'  '+hh+':'+mm;
  el('mode').classList.toggle('custom',edited);
  el('clock').textContent=hh+':'+mm;
  el('time').setAttribute('aria-valuetext',hh+'시 '+mm+'분');
  el('time').style.setProperty('--track','linear-gradient(to right,'+rows.map(row=>row[1]<-5?'#2d3b53':row[1]<0?'#c6816a':row[1]<12?'#e9a14f':'#f2d699').join(',')+')');
  el('offset').disabled=!filled;
  el('distance').textContent=filled?shift.toFixed(2)+' m':'가구 숨김';
  el('sunAlt').textContent=alt.toFixed(1)+'°';
  el('moonAlt').textContent=mh.toFixed(1)+'°';
  el('sunAz').textContent='방위각 '+az.toFixed(1)+'°';
  el('phase').textContent='달의 밝은 면 '+pct.toFixed(1)+'%';
  el('source').textContent=name+' 도달 깊이';
  el('reach').textContent=depth?depth.toFixed(2)+' m':'없음';
  const desc=!skyAbove?'태양과 달이 모두 지평선 아래에 있습니다.':
    light[2]>=0?'빛이 창의 바깥 면을 비추지 않는 방향입니다.':
    !open?'빛이 바닥에 직접 닿지 않는 각도입니다.':
    depth===0?'앞 동이 직접 들어오는 빛을 가립니다. 앞 동이 없으면 '+open.toFixed(2)+' m까지 닿습니다.':
    '창에서 최대 '+depth.toFixed(2)+' m까지 '+(night?'달빛이':'햇빛이')+' 닿습니다.'+(depth<open?' 앞 동이 없으면 '+open.toFixed(2)+' m입니다.':'');
  el('beamText').textContent=desc+(night?' 야간은 밝기를 높여 표현했습니다.':' 가구를 제외한 바닥 기준입니다.');
  canvas.setAttribute('aria-label',view+' · '+desc);
  canvas.style.touchAction=camera===2?'none':'pan-y';
  canvas.style.cursor=camera===2?(filled?'grab':'default'):'ew-resize';
  el('hint').textContent=camera===2?(filled?'탁자와 소파를 끌어 이동하세요. 소파는 벽을 따라 움직입니다.':'가구를 표시하면 탁자와 소파를 이동할 수 있습니다.'):'화면을 좌우로 끌어 둘러보세요. ‘위에서’를 누르면 가구를 옮길 수 있습니다.';
  if(!el('error').hidden)return;
  const scale=Math.min(2,Math.max(devicePixelRatio,1.4),1750/canvas.clientWidth);
  const w=Math.round(canvas.clientWidth*scale),h=Math.round(canvas.clientHeight*scale);
  if(canvas.width!==w||canvas.height!==h){canvas.width=w;canvas.height=h}
  const loc=k=>gl.getUniformLocation(program,k);
  gl.viewport(0,0,w,h);gl.uniform2f(loc('res'),w,h);
  gl.uniform2fv(loc('tablePos'),tablePos);
  gl.uniform3fv(loc('sun'),sun);gl.uniform3fv(loc('moon'),moon);
  gl.uniform1f(loc('phase'),pct/100);gl.uniform1f(loc('shift'),shift);gl.uniform1f(loc('pan'),pan);
  for(const [k,v] of Object.entries({camera,timber,plaster,blockOn,lampOn,filled}))gl.uniform1i(loc(k),Number(v));
  gl.drawArrays(gl.TRIANGLES,0,3);
}
function update(){if(!queued){queued=true;requestAnimationFrame(paint)}}
for(const group of ['camera','dates'])Array.from(el(group).children).forEach((b,i)=>{
  b.onclick=()=>{if(group==='camera'){camera=i;pan=0}else date=i;update()};
});
el('full').onclick=()=>{date=2;el('time').value='92';el('lamp').checked=false;update()};
el('reset').onclick=()=>{
  el('offset').value='90';el('furnished').checked=true;
  tablePos=[0,0];
  el('floor').selectedIndex=el('wall').selectedIndex=0;update();
};
document.querySelectorAll('input,select').forEach(e=>e.addEventListener('input',update));
let drag=null;
const cap=(v,l,r)=>Math.max(l,Math.min(v,r));
function planPoint(e){
  const b=canvas.getBoundingClientRect();
  return [(e.clientX-b.left-b.width/2)*5.76/b.height,2.6-(e.clientY-b.top-b.height/2)*5.76/b.height];
}
canvas.onpointerdown=e=>{
  if(!e.isPrimary)return;
  if(camera===2){
    if(!el('furnished').checked)return;
    const [x,z]=planPoint(e), [tx,tz]=tablePos, sofa=Number(el('offset').value)/100;
    if(x>=tx+.045&&x<=tx+1.052&&z>=tz+1.99&&z<=tz+3.34)drag={type:'table',x:x-tx,z:z-tz};
    else if(x>1.68&&x<2.70&&z>=sofa&&z<=sofa+2.8)drag={type:'sofa',z:z-sofa};
    else return;
  }else drag={type:'camera',x:e.clientX,start:pan};
  canvas.setPointerCapture(e.pointerId);
};
canvas.onpointermove=e=>{
  if(!drag||!e.isPrimary)return;
  const [x,z]=planPoint(e);
  if(drag.type==='table'){
    tablePos=[cap(Math.round((x-drag.x)*100)/100,-2.30,.60),cap(Math.round((z-drag.z)*100)/100,-1.73,1.80)];
  }else if(drag.type==='sofa')el('offset').value=String(cap(Math.round((z-drag.z)*20)*5,30,225));
  else pan=cap(drag.start+(drag.x-e.clientX)*2.4/canvas.clientWidth,-1.45,1.45);
  update();
};
canvas.onlostpointercapture=canvas.onpointercancel=canvas.onpointerup=()=>{drag=null};
window.addEventListener('resize',update);
paint();

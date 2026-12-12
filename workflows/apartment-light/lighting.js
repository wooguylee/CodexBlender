// Model metres. z points inward, x points to the right as seen from inside.
const plan = {
  half:2.8, depth:5.2, height:2.45,
  sill:.22, head:2.2, windowHalf:1.98, mullion:.72, bar:.03,
  gap:20, roof:15, obstacleHalf:18
};
function direction(az, alt, facing) {
  const a=(az-facing)*Math.PI/180, h=alt*Math.PI/180;
  return [Math.sin(a)*Math.cos(h), Math.sin(h), -Math.cos(a)*Math.cos(h)];
}
// For a strip parallel to the window, solve the set of possible x at the glass.
// Check from the far wall toward the glass at 1 cm intervals. Ignore furnishings.
function floorReach([x,y,z],blocked,p=plan) {
  if(y<=0||z>=-1e-8)return 0;
  const dx=x/-z, dy=y/-z, m=p.mullion, b=p.bar;
  const panes=[[-p.windowHalf,-m-b],[-m+b,m-b],[m+b,p.windowHalf]];
  const max=Math.min(p.depth,p.head/dy);
  for(let i=Math.floor(max*100);i>0;i--){
    const d=i/100, h=d*dy;
    if(h<p.sill)break;
    for(const [l,r] of panes){
      const a=Math.max(l,-p.half+d*dx), c=Math.min(r,p.half+d*dx);
      if(a>=c)continue;
      if(!blocked || h+p.gap*dy>p.roof ||
         a+p.gap*dx < -p.obstacleHalf || c+p.gap*dx > p.obstacleHalf)return d;
    }
  }
  return 0;
}

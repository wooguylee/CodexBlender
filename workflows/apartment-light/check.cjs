// No server, packages or network access required. Run with node check.cjs.
const fs=require('node:fs'), path=require('node:path'), vm=require('node:vm');
const assert=require('node:assert/strict');
const read=file=>fs.readFileSync(path.join(__dirname,file),'utf8');
const {SKY,plan,direction,floorReach}=vm.runInNewContext(
  read('sky.js')+'\n'+read('lighting.js')+'\n({SKY,plan,direction,floorReach})'
);
const dates=Object.keys(SKY);
assert.equal(dates.length,4);
assert.equal(floorReach(direction(180,-5,180),false),0);
assert.equal(floorReach(direction(180,45,0),false),0);
assert.equal(floorReach(direction(90,45,180),false),0);
assert.equal(floorReach(direction(180,45,180),false),2.2);
assert.equal(floorReach(direction(180,20,180),false),5.2);
assert.equal(floorReach(direction(180,20,180),true),0);
assert.equal(floorReach(direction(180,45,180),true),2.2);
let combinations=0;
for(const day of Object.values(SKY)){
  assert.equal(day.length,96);
  for(const row of day){
    assert.equal(row.length,5);
    assert.ok(row.every(Number.isFinite)&&row[4]>=0&&row[4]<=100);
    for(const facing of [0,90,135,180,225,270]){
      for(const i of [0,2]){
        const v=direction(row[i],row[i+1],facing), depth=floorReach(v,false);
        assert.ok(Math.abs(Math.hypot(...v)-1)<1e-9);
        assert.ok(depth>=0&&depth<=plan.depth&&floorReach(v,true)<=depth);
        if(v[2]>=0||v[1]<=0)assert.equal(depth,0);
        combinations++;
      }
    }
  }
}
for(const [d,i,t,open,blocked] of [[1,0,48,.54,.54],[3,0,48,4,0],[2,2,92,1.51,1.51]]){
  const row=SKY[dates[d]][t],v=direction(row[i],row[i+1],180);
  const analytical=plan.head*Math.cos((row[i]-180)*Math.PI/180)/Math.tan(row[i+1]*Math.PI/180);
  assert.ok(Math.abs(analytical-open)<.01);
  assert.equal(floorReach(v,false),open);
  assert.equal(floorReach(v,true),blocked);
}
console.log('PASS',combinations,'direction checks and all reference cases');

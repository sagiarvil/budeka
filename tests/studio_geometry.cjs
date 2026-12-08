const assert=require('node:assert/strict');const fs=require('node:fs');const vm=require('node:vm');
const ctx={console};ctx.window=ctx;vm.createContext(ctx);
for(const f of ['src/core/materials.js','src/catalog/moduleCatalog.js','src/core/cadGeometry.js','src/core/wizards.js'])vm.runInContext(fs.readFileSync(f,'utf8'),ctx,{filename:f});
const walls=ctx.ADekoWizards.buildRoomWalls('O',3000,2000,2700,150);
const rooms=ctx.ADekoGeometry.detectClosedRooms(walls);
assert.equal(rooms.length,1);assert.equal(rooms[0].netAreaM2,6);
const frac=walls.map(w=>({...w,x1:w.x1+0.4,x2:w.x2+0.4,y1:w.y1+0.3,y2:w.y2+0.3}));
assert.equal(ctx.ADekoGeometry.detectClosedRooms(frac)[0].netAreaM2,6);
const home=ctx.ADekoWizards.buildHomeDemo();assert.equal(ctx.ADekoGeometry.detectClosedRooms(home.walls).length,6);assert.equal(Object.keys(home.roomMeta).length,6);assert(home.modules.length>=6);
console.log('PASS: straight rectangular net area, translation invariance, six-room demo');

const partition={id:'partition',x1:1500,y1:-75,x2:1500,y2:2075,thickness:100,height:2700};assert.equal(ctx.ADekoGeometry.detectClosedRooms([...walls,partition]).length,2);console.log('PASS: unsplit T junction');

const empty=ctx.ADekoWizards.buildEmptyRoomProject({name:'Banyo',width:1400.5,depth:1850.5,height:2430.5,thickness:80.5});assert.equal(empty.walls.length,4);assert.equal(empty.modules.length,0);assert.equal(empty.openings.length,0);assert.equal(empty.walls[0].height,2430.5);assert.equal(empty.walls[0].thickness,80.5);const er=ctx.ADekoGeometry.detectClosedRooms(empty.walls);assert.equal(er.length,1);assert.equal(er[0].netAreaM2,2.59);assert.throws(()=>ctx.ADekoWizards.buildEmptyRoomProject({width:0,depth:1800,height:2400,thickness:100}));console.log('PASS: empty rectangular room, small bathroom, fractional dimensions and invalid input');

const quad=ctx.ADekoWizards.buildSurveyRoom({name:'Ölçülü',a:4000,b:3000,c:Math.hypot(3900,100),d:Math.hypot(100,2900),diagonal:5000,height:2600,thickness:120});const qr=ctx.ADekoGeometry.detectClosedRooms(quad.walls);assert.equal(qr.length,1);assert(qr[0].netPolygon);assert.throws(()=>ctx.ADekoWizards.buildSurveyRoom({a:3000,b:3000,c:3000,d:3000,diagonal:7000,height:2700,thickness:150}));console.log('PASS: convex surveyed quadrilateral and impossible diagonal rejection');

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

import test from 'node:test';
import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
const {constrain}=createRequire(import.meta.url)('../static/window-layout.js');
test('terminal stays inside the workspace at every edge',()=>{
 for(const x of [-100,0,250,2000])for(const y of [-100,0,250,2000])for(const width of [10,400,2000])for(const height of [10,350,2000]){
 const r=constrain({x,y,width,height},{width:800,height:600});
 assert.ok(r.x>=0 && r.y>=0 && r.x+r.width<=800 && r.y+r.height<=600);
 assert.ok(r.width>=320 && r.height>=260);
 }
});
test('small workspaces remain bounded rather than overflowing',()=>{
 assert.deepEqual(constrain({x:50,y:50,width:800,height:600},{width:250,height:200}),{x:0,y:0,width:250,height:200});
});

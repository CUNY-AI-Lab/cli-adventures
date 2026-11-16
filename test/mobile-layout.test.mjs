import test from 'node:test';
import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
const {keyboardState,budget}=createRequire(import.meta.url)('../static/mobile-layout.js');
for(const shrinksLayout of [false,true])test(`keyboard stays compact on blur when layout ${shrinksLayout?'also shrinks':'stays tall'}`,()=>{
 let state=keyboardState({}, {height:740,layoutHeight:740,width:390,focused:false});
 state=keyboardState(state,{height:740,layoutHeight:740,width:390,focused:true});
 state=keyboardState(state,{height:340,layoutHeight:shrinksLayout?340:740,width:390,focused:true});
 assert.equal(state.active,true);
 state=keyboardState(state,{height:340,layoutHeight:shrinksLayout?340:740,width:390,focused:false});
 assert.equal(state.active,true,'Kale click must not drop the challenge behind keyboard');
 state=keyboardState(state,{height:740,layoutHeight:740,width:390,focused:false});
 assert.equal(state.active,false);
});
test('long command and help reserve room for the error instead of clipping controls',()=>{
 for(let h=120;h<=600;h+=10) for(const visible of [true,false]) for(const options of [{chrome:42,helpGap:4},{chrome:52,helpGap:12}]) {
 const b=budget(h,visible,options);
 assert.ok(b.output>=32);assert.ok(b.command>=24);
 assert.ok(b.output+b.command+b.help+options.chrome+(b.help?options.helpGap:0)<=h+.001);
 }
});
test('normal browser chrome changes and desktop typing do not activate keyboard layout',()=>{
 assert.equal(keyboardState({resting:740},{height:680,layoutHeight:740,width:390,focused:true}).active,false);
 assert.equal(keyboardState({resting:900},{height:500,layoutHeight:900,width:1280,focused:true}).active,false);
});

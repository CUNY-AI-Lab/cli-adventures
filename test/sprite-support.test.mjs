import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {runInNewContext} from 'node:vm';
import {createRequire} from 'node:module';
const Coach=createRequire(import.meta.url)('../static/coach.js');
const source=readFileSync(new URL('../static/sprite.js',import.meta.url),'utf8');
function fixture(){
 const element=()=>({dataset:{},style:{setProperty(){}},classList:{add(){},remove(){},toggle(){}},addEventListener(){},dispatchEvent(){},setAttribute(){},replaceChildren(){},append(){},matches(){return false;},hidden:true,offsetHeight:80});
 const root=element(),button=element(),bubble=element(),live=element(),text=element(),coach=Coach.create();root.parentElement=element();
 root.hidden=false;
 const context=()=>({challengeId:'0:move',cwd:'~',challenge:'Move the treasure to the archive',hint:"Type 'mv source target'",now:10});
 let modelCalls=0;
 const api=runInNewContext(source+'\nBitSprite;', {document:{createElement:element},window:{matchMedia:()=>({matches:true})},Date,AbortController,Event,setTimeout(){},clearTimeout(){}});
 const sprite=api.create({root,bubble,live,text,button,closeButton:element(),canvas:element(),context,
 ask:async()=>{modelCalls++;return null;},
 ladder:{next:failure=>coach.nextHint({...context(),...failure}),onError:failure=>coach.errorHint({...context(),...failure}),leaks:(reply,level)=>coach.leaks(reply,context(),level)},
 });
 return {sprite,root,button,live,bubble,coach,context,modelCalls:()=>modelCalls};
}
test('turning Kale off leaves the shared command area visible',()=>{
 const h=fixture();
 h.sprite.setEnabled(false);
 assert.equal(h.button.hidden,true);
 assert.equal(h.bubble.hidden,true);
 assert.equal(h.root.hidden,false);
 h.sprite.setEnabled(true);
 assert.equal(h.button.hidden,false);
});
test('first and repeated path errors immediately show useful help without replacing it with model guesses',()=>{
 const h=fixture(),command='mv projects/hidden_vault/treasure.json downloads/projects/archive/relics';
 for(let i=0;i<3;i++){
  h.coach.observe({...h.context(),line:command,ok:false,completed:false});
  h.sprite.react({error:{code:'not_found'},output:'mv: cannot move source to destination: No such file or directory',completed:[],events:[]},command);
  assert.equal(h.bubble.hidden,false);
  assert.match(h.live.textContent,/source.*destination/);
  assert.doesNotMatch(h.live.textContent,/mkdir|Pick your tool|I wonder/);
 }
 assert.equal(h.modelCalls(),0);
});

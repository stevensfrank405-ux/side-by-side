const {readFileSync}=require('node:fs');
const vm=require('node:vm');
const assert=require('node:assert/strict');
const source=readFileSync('app.js','utf8');
const code=source.slice(source.indexOf('function playTone('),source.indexOf('\nsoundLabel();',source.indexOf('function playTone(')));
const notes=[], indicator={dataset:{}};
const gain={gain:{setValueAtTime(){},exponentialRampToValueAtTime(){}},connect(){},disconnect(){}};
const audio={state:'running',currentTime:10,destination:{},createGain:()=>gain,
 createOscillator:()=>({frequency:{setValueAtTime(f){notes.push(f);},exponentialRampToValueAtTime(){}},
 connect(g){return g;},disconnect(){},start(){},stop(){this.onended();}})};
const sandbox={audio,soundOn:true,performance:{now:()=>0},el:()=>indicator,unlockSound:()=>Promise.resolve(true)};
vm.createContext(sandbox);
vm.runInContext(code,sandbox);
sandbox.playTone('send');assert.deepEqual(notes,[780]);assert.equal(indicator.dataset.soundCompleted,'send');
notes.length=0;
sandbox.playTone('receive');assert.deepEqual(notes,[640,920]);assert.equal(indicator.dataset.soundCompleted,'receive');
notes.length=0;
sandbox.soundOn=false;sandbox.playTone('send');sandbox.playTone('receive');assert.deepEqual(notes,[]);
console.log('Send, receive, and mute paths verified.');

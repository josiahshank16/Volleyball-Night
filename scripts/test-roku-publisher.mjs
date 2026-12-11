import fs from 'node:fs';
import ts from 'typescript';
import assert from 'node:assert/strict';
const source=fs.readFileSync(new URL('../src/RokuDisplay.tsx',import.meta.url),'utf8');
const ast=ts.createSourceFile('RokuDisplay.tsx',source,ts.ScriptTarget.Latest,true,ts.ScriptKind.TSX);
const hook=ast.statements.find(node=>ts.isFunctionDeclaration(node)&&node.name?.text==='useRokuDisplay').getText(ast).replace('export function','function');
const js=ts.transpile(hook,{target:ts.ScriptTarget.ES2022,module:ts.ModuleKind.None});
const flush=async()=>{for(let n=0;n<4;n++)await new Promise(setImmediate)};
function fixture(connected=true){
 const refs=[],effects=[],statuses=[],writes=[],timers=new Map();let clock=1000,id=0;
 const config={databaseURL:'https://test.firebaseio.com',channel:'a'.repeat(32),publisherUid:'publisher'};
 const cleanup=[];
 const document={visibilityState:'visible',addEventListener(){},removeEventListener(){}};
 const navigator={locks:{request:(_name,_options,callback)=>callback()}};
 const args={useState:init=>[typeof init==='function'?init():init,value=>statuses.push(value)],useRef:value=>{const ref={current:value};refs.push(ref);return ref},
  useEffect:fn=>effects.push(fn),loadRokuConnection:()=>config,watchRokuConnection:()=>()=>{},document,navigator,
  Date:{now:()=>clock},setTimeout:fn=>{timers.set(++id,fn);return id},clearTimeout:id=>timers.delete(id),AbortController,AbortSignal,
  displayFrame:data=>({json:JSON.stringify(data)}),toPublicTV:state=>state,firebaseConfig:{projectId:'fixture'},
  writeRokuFrame:(_config,frame,signal)=>new Promise((resolve,reject)=>writes.push({frame,signal,resolve,reject}))};
 const run=new Function(...Object.keys(args),js+';return useRokuDisplay;')(...Object.values(args));
 run({score:0},connected?'connected':'connecting',true);
 effects.forEach(fn=>cleanup.push(fn()));
 return {refs,statuses,writes,timers,update:score=>{refs[0].current={score};refs[2].current()},
  tick:async()=>{const entry=timers.entries().next().value;assert.ok(entry,'Scheduled work exists');timers.delete(entry[0]);entry[1]();await flush()},
  advance:ms=>{clock+=ms},close:()=>cleanup.reverse().forEach(fn=>fn?.())};
}
const f=fixture();await flush();assert.equal(f.writes.length,1);
f.update(1);f.update(2);assert.equal(f.writes.length,1,'Only one write in flight');
f.writes[0].resolve();await flush();await f.tick();assert.equal(f.writes.length,2);assert.equal(JSON.parse(f.writes[1].frame.json).score,2,'Coalesce to newest score');
f.writes[1].reject(Error('Offline'));await flush();
f.update(3);assert.equal(f.writes.length,2,'Honor retry backoff');await f.tick();assert.equal(JSON.parse(f.writes[2].frame.json).score,3,'Retry the newest state');
f.writes[2].resolve();await flush();await f.tick();assert.equal(f.writes.length,3,'No duplicate unchanged-state write');
f.advance(10001);await f.tick();assert.equal(f.writes.length,4,'Heartbeat even when no points are scored');
f.close();assert.ok(f.writes[3].signal.aborted,'Unmount cancels in-flight publishing');f.writes[3].reject(Error('Aborted'));await flush();assert.equal(f.timers.size,0,'No retries after unmount');
const waiting=fixture(false);await flush();assert.equal(waiting.writes.length,0,'Never publish local-cache state before cloud connects');waiting.refs[1].current=true;waiting.refs[2].current();await flush();assert.equal(waiting.writes.length,1);waiting.writes[0].resolve();await flush();waiting.close();
console.log('PASS: publisher serializes writes, coalesces rapid scores, retries newest data, sends heartbeats, waits for cloud confirmation, and cancels cleanly.');

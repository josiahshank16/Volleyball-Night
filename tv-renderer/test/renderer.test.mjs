import {test} from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import {setTimeout as delay} from 'node:timers/promises';
import {createHash} from 'node:crypto';
import {readConfig} from '../config.mjs';
import {startRenderer} from '../server.mjs';
const key='test-display-key-0123456789abcdef0123456789';
test('configuration bounds and explicit source URL',()=>{
 const env={PAGE_URL:'https://group.web.app/?mode=tv',DISPLAY_KEY:key};
 assert.equal(readConfig(env).fps,4);
 for(const override of [{FPS:'0'},{FPS:'20'},{WIDTH:'1279'},{JPEG_QUALITY:'100'},{DISPLAY_KEY:'short'},{PAGE_URL:'file:///etc/passwd'},{PAGE_URL:'http://localhost'}])assert.throws(()=>readConfig({...env,...override}));
 assert.equal(readConfig({...env,PAGE_URL:'http://localhost',ALLOW_HTTP_SOURCE:'1'}).url,'http://localhost/');
});
test('persistent browser produces fresh JPEGs for concurrent viewers without a frame queue',{timeout:45000},async()=>{
 let navigations=0;
 const fixture=http.createServer((req,res)=>{
  navigations++;
  res.writeHead(200,{'Content-Type':'text/html'});
  res.end('<html><body style="margin:0;background:#071d42;color:white;font:120px sans-serif"><main id="scoreboard">Score <b id="number">0</b></main><script>setInterval(()=>document.getElementById("number").textContent=Date.now(),50)</script></body></html>');
 });
 await new Promise(resolve=>fixture.listen(0,'127.0.0.1',resolve));
 const config=readConfig({PAGE_URL:`http://127.0.0.1:${fixture.address().port}`,ALLOW_HTTP_SOURCE:'1',DISPLAY_KEY:key,PORT:'0',HOST:'127.0.0.1',READY_SELECTOR:'#scoreboard',CHROMIUM_PATH:process.env.CHROMIUM_PATH});
 let offset=0;
 const app=await startRenderer(config,{log:()=>{},now:()=>Date.now()+offset}),base=`http://127.0.0.1:${app.address.port}`;
 try{
  const initial=await fetch(base+'/healthz');assert.ok([200,503].includes(initial.status));
  for(let n=0;n<120&&app.stats.sequence<8;n++)await delay(100);
  assert.ok(app.stats.sequence>=8,'Capture at least eight frames in twelve seconds');
  const first=await fetch(base+`/display/${key}/frame.jpg?_frame=1`);
  assert.equal(first.status,200);assert.match(first.headers.get('cache-control'),/no-store/);assert.equal(first.headers.get('content-type'),'image/jpeg');
  const a=Buffer.from(await first.arrayBuffer());assert.deepEqual([...a.subarray(0,2)],[255,216]);
  const sequence=+first.headers.get('x-frame-sequence');
  const batches=await Promise.all(Array.from({length:8},()=>fetch(base+`/display/${key}/frame.jpg`)));
  assert.ok(batches.every(res=>res.status===200));await Promise.all(batches.map(res=>res.arrayBuffer()));
  assert.equal(app.stats.browserRestarts,1,'One browser shared by all image clients');assert.ok(navigations<=2,'Do not reload the website for each frame');
  await delay(600);
  const second=await fetch(base+`/display/${key}/frame.jpg?_frame=2`),b=Buffer.from(await second.arrayBuffer());
  assert.ok(+second.headers.get('x-frame-sequence')>sequence);
  assert.notEqual(createHash('sha256').update(a).digest('hex'),createHash('sha256').update(b).digest('hex'),'Images reflect changing webpage content');
  assert.equal((await fetch(base+'/display/wrong/frame.jpg')).status,404);
  assert.equal((await fetch(base+`/display/${key}/frame.jpg`,{method:'POST'})).status,405);
  const health=await (await fetch(base+'/healthz')).json();assert.equal(health.ready,true);assert.ok(health.measuredFPS>=2,'Sustain at least 2 captures/second in this test environment');
  assert.ok(!JSON.stringify(health).includes(key));
  offset=20000;
  assert.equal((await fetch(base+`/display/${key}/frame.jpg`)).status,503,'Do not serve an old frame as current');
  console.log('Renderer measurement:',JSON.stringify(health));
 }finally{await app.close();fixture.closeAllConnections();await new Promise(resolve=>fixture.close(resolve))}
});

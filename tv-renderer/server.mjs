import http from 'node:http';
import {setTimeout as delay} from 'node:timers/promises';
import {pathToFileURL} from 'node:url';
import {chromium} from 'playwright';
import {readConfig} from './config.mjs';

/** A single persistent browser and one latest-frame buffer, regardless of viewer count. */
export async function startRenderer(config,{log=console.log,now=Date.now}={}){
 const stats={sequence:0,lastFrame:null,lastError:'Starting browser',captures:[],browserRestarts:0};
 let stopped=false,browser=null,job;
 const stopSignal=new AbortController();
 const sleep=ms=>delay(ms,undefined,{signal:stopSignal.signal}).catch(()=>{});
 async function open(page){
  const response=await page.goto(config.url,{waitUntil:'domcontentloaded',timeout:30000});
  if(response&&!response.ok())throw Error('Source page returned an HTTP error.');
  if(config.selector)await page.waitForSelector(config.selector,{state:'visible',timeout:20000});
  await page.evaluate(async()=>{await document.fonts.ready});
 }
 async function render(){
  let failures=0;
  while(!stopped){
   try{
    stats.browserRestarts++;
    browser=await chromium.launch({headless:true,executablePath:config.executablePath,args:['--disable-dev-shm-usage']});
    if(stopped){await browser.close();break}
    const context=await browser.newContext({viewport:{width:config.width,height:config.height},deviceScaleFactor:1,locale:'en-US',timezoneId:'America/New_York',serviceWorkers:'block'});
    const page=await context.newPage();
    await open(page);let nextReload=Date.now()+config.reloadSeconds*1000;
    while(!stopped){
     if(Date.now()>=nextReload){await open(page);nextReload=Date.now()+config.reloadSeconds*1000}
     if(config.selector&&!await page.locator(config.selector).isVisible())throw Error("Display no longer visible");
     const started=performance.now();
     const jpeg=await page.screenshot({type:'jpeg',quality:config.quality,animations:'disabled',fullPage:false,timeout:10000});
     if(stopped)break;
     // Conservatively date the frame to capture start, not completion.
     const duration=performance.now()-started,capturedAt=Date.now()-duration;
     stats.lastFrame={jpeg,capturedAt,sequence:++stats.sequence};stats.lastError='';failures=0;
     stats.captures.push({at:capturedAt,ms:duration,bytes:jpeg.length});
     if(stats.captures.length>40)stats.captures.shift();
     await sleep(Math.max(1,1000/config.fps-duration));
    }
   }catch{
    if(stopped)break;
    stats.lastError='The website renderer is reconnecting';
    failures++;
    log('Website renderer restarting after an error.');
   }finally{
    if(browser)await browser.close().catch(()=>{});
    browser=null;
   }
   if(!stopped)await sleep(Math.min(15000,500*2**Math.min(failures,5)));
  }
 }
 const server=http.createServer((request,response)=>{
  response.setHeader('Cache-Control','no-store, no-cache, must-revalidate, max-age=0');
  response.setHeader('X-Content-Type-Options','nosniff');
  const path=new URL(request.url,'http://localhost').pathname;
  if(request.method!=='GET'&&request.method!=='HEAD'){response.writeHead(405,{Allow:'GET, HEAD'});response.end();return}
  if(path==='/healthz'){
   const age=stats.lastFrame?now()-stats.lastFrame.capturedAt:null;
   const healthy=!!stats.lastFrame&&!stats.lastError&&age<10000;
   response.writeHead(healthy?200:503,{'Content-Type':'application/json'});
   const recent=stats.captures,first=recent[0],last=recent.at(-1);
   response.end(request.method==='HEAD'?undefined:JSON.stringify({ready:healthy,targetFPS:config.fps,
    measuredFPS:recent.length>1?Math.round((recent.length-1)*100000/(last.at-first.at))/100:0,
    averageCaptureMs:recent.length?Math.round(recent.reduce((sum,v)=>sum+v.ms,0)/recent.length):null,
    averageFrameBytes:recent.length?Math.round(recent.reduce((sum,v)=>sum+v.bytes,0)/recent.length):null,
    frameAgeMs:age===null?null:Math.round(age),sequence:stats.sequence,browserRestarts:stats.browserRestarts}));
   return;
  }
  if(path!==`/display/${config.key}/frame.jpg`){response.writeHead(404);response.end();return}
  const frame=stats.lastFrame,age=frame?now()-frame.capturedAt:Infinity;
  if(!frame||stats.lastError||age>10000){response.writeHead(503,{'Retry-After':'1'});response.end('Display unavailable');return}
  response.writeHead(200,{'Content-Type':'image/jpeg','Content-Length':frame.jpeg.length,
   'X-Frame-Age-Ms':Math.round(age),'X-Frame-Sequence':frame.sequence,
   'X-Capture-Width':config.width,'X-Capture-Height':config.height});
  response.end(request.method==='HEAD'?undefined:frame.jpeg);
 });
 await new Promise((resolve,reject)=>{server.once('error',reject);server.listen(config.port,config.host,resolve)});
 job=render();
 log('Website renderer listening.'); // Never log the display key or a credential-bearing URL.
 return {address:server.address(),stats,async close(){
  stopped=true;stopSignal.abort();
  if(browser)await browser.close().catch(()=>{});
  server.closeAllConnections();await new Promise(resolve=>server.close(resolve));await job;
 }};
}
if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href){
 const app=await startRenderer(readConfig());
 let closing=false;
 for(const signal of ['SIGINT','SIGTERM'])process.on(signal,()=>{if(closing)return;closing=true;void app.close().then(()=>process.exit(0))});
}

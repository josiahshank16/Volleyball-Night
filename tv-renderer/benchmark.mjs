import {randomBytes} from 'node:crypto';
import {startRenderer} from './server.mjs';
import {readConfig} from './config.mjs';
const key=randomBytes(24).toString('hex');
const config=readConfig({...process.env,DISPLAY_KEY:key,HOST:'127.0.0.1',PORT:'0'});
const app=await startRenderer(config,{log:()=>{}});
try{
 for(let n=0;n<300&&app.stats.sequence<40;n++)await new Promise(resolve=>setTimeout(resolve,100));
 const metrics=await(await fetch(`http://127.0.0.1:${app.address.port}/healthz`)).json();
 console.log('Website capture benchmark:',JSON.stringify(metrics));
 if(!metrics.ready)throw Error('The TV webpage did not become ready in this environment.');
}finally{await app.close()}

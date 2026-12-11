const number=(env,key,fallback,min,max)=>{
 const value=Number(env[key]??fallback);
 if(!Number.isInteger(value)||value<min||value>max)throw Error(`${key} must be an integer from ${min} to ${max}.`);
 return value;
};
export function readConfig(env=process.env){
 const url=new URL(env.PAGE_URL??'');
 if(url.username||url.password||!['https:',...(env.ALLOW_HTTP_SOURCE==='1'?['http:']:[])].includes(url.protocol))throw Error('PAGE_URL must be an HTTPS TV page URL.');
 if(!/^[A-Za-z0-9_-]{32,128}$/.test(env.DISPLAY_KEY??''))throw Error('DISPLAY_KEY must be a random secret of 32–128 URL-safe characters.');
 const width=number(env,'WIDTH',1280,640,1920),height=number(env,'HEIGHT',720,360,1080);
 if(width%2||height%2)throw Error('Use even WIDTH and HEIGHT values.');
 return {url:url.href,key:env.DISPLAY_KEY,host:env.HOST??'0.0.0.0',port:number(env,'PORT',8080,0,65535),
  fps:number(env,'FPS',4,1,10),width,height,quality:number(env,'JPEG_QUALITY',80,40,95),
  reloadSeconds:number(env,'RELOAD_SECONDS',300,30,86400),selector:env.READY_SELECTOR??'.tv',
  executablePath:env.CHROMIUM_PATH||undefined};
}

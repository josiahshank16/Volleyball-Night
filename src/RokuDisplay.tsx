import {useEffect,useRef,useState} from 'react';
import type {AppState} from './model';
import {toPublicTV} from './publicViews';
import {displayFrame,displayRules,feedURL,type RokuConnection} from './rokuProtocol';
import {loadRokuConnection,prepareRokuConnection,saveRokuConnection,watchRokuConnection,writeRokuFrame} from './rokuPublisher';
import {firebaseConfig} from './firebase';

export function useRokuDisplay(state:AppState,cloudStatus:string,allowed:boolean){
 const [config,setConfig]=useState(loadRokuConnection);
 const [status,setStatus]=useState('Not configured');
 const [visible,setVisible]=useState(()=>document.visibilityState!=='hidden');
 useEffect(()=>{const changed=()=>setVisible(document.visibilityState!=='hidden');document.addEventListener('visibilitychange',changed);return()=>document.removeEventListener('visibilitychange',changed)},[]);
 const latest=useRef(state),connected=useRef(cloudStatus==='connected');
 latest.current=state;connected.current=cloudStatus==='connected';
 const wake=useRef<()=>void>(()=>{});
 useEffect(()=>watchRokuConnection(()=>setConfig(loadRokuConnection())),[]);
 useEffect(()=>{wake.current()},[state,cloudStatus]);
 useEffect(()=>{
  if(!config||!allowed){setStatus(config?'Publishing available in Check-in, Organizer or Scorekeeper':'Not configured');return}
  if(!visible){setStatus('Publishing paused while this tab is hidden');return}
  if(!navigator.locks){setStatus('This browser needs Web Locks support to publish. Use a current browser.');return}
  let stopped=false,timer:ReturnType<typeof setTimeout>|undefined,release:()=>void=()=>{},active=false,busy=false;
  let lastSent='',heartbeat=0,failures=0;
  const abort=new AbortController();
  async function send(){
   if(stopped||!active||busy)return;
   clearTimeout(timer);
   if(!connected.current){setStatus('Waiting for the game connection');timer=setTimeout(send,1000);return}
   const frame=displayFrame(toPublicTV({...latest.current,publicTVEnabled:true}));
   if(frame.json===lastSent&&Date.now()-heartbeat<10000){timer=setTimeout(send,1000);return}
   busy=true;
   try{
    setStatus('Publishing…');
    await writeRokuFrame(config!,frame,AbortSignal.any([abort.signal,AbortSignal.timeout(8000)]));
    if(stopped)return;
    lastSent=frame.json;heartbeat=Date.now();failures=0;setStatus('Live · keep this browser open');
   }catch(e){if(!stopped){failures++;setStatus((e as Error).message+' Retrying…')}}
   finally{busy=false;if(!stopped)timer=setTimeout(send,failures?Math.min(15000,1000*2**Math.min(failures,4)):0)}
  }
  wake.current=()=>{if(!failures)void send()};
  setStatus('Another tab may be publishing');
  void navigator.locks.request('volleyball-roku-'+firebaseConfig.projectId,{signal:abort.signal},async()=>{
   if(stopped)return;active=true;void send();
   await new Promise<void>(resolve=>{release=resolve});
  }).catch(()=>{});
  return()=>{stopped=true;active=false;abort.abort();clearTimeout(timer);wake.current=()=>{};release()};
 },[config,allowed,visible]);
 return {status,config};
}

export function RokuSetup({status}:{status:string}){
 const [input,setInput]=useState(()=>loadRokuConnection()?.databaseURL??'');
 const [config,setConfig]=useState<RokuConnection|null>(loadRokuConnection);
 const [busy,setBusy]=useState(false),[error,setError]=useState(''),[note,setNote]=useState('');
 async function prepare(){
  setBusy(true);setError('');setNote('');
  try{setConfig(await prepareRokuConnection(input))}
  catch(e){setError((e as Error).message+' Enable standard Firebase Authentication → Anonymous sign-in in this group’s project, then retry.')}
  finally{setBusy(false)}
 }
 function start(){if(!config)return;saveRokuConnection(config);setNote('Publishing enabled for this browser. Open Scorekeeper here to run the night.')}
 return <section className="panel roku-setup"><div className="eyebrow">OPTIONAL TV CONNECTION</div><h2>Roku display</h2>
 <p>Use this browser for Check-in, Organizer or Scorekeeper while the Roku displays your live game. Names, teams, game order, and scores are sent to the display.</p>
 <ol><li>In this group’s Firebase project, create a Realtime Database in locked mode. Enable standard Authentication → Anonymous sign-in.</li><li>Paste its database URL below and prepare the connection.</li><li>Copy the generated rules into that Realtime Database’s Rules tab, then publish the rules. These rules are for a dedicated display database; merge them if it already contains other data.</li><li>Start publishing, then use the display feed URL when packaging or connecting the Roku app.</li></ol>
 <a href={'https://console.firebase.google.com/project/'+firebaseConfig.projectId+'/database'} target="_blank" rel="noreferrer">Open this group’s Firebase project</a>
 <div className="field"><label htmlFor="roku-database">Realtime Database URL</label><input id="roku-database" type="url" value={input} onChange={e=>setInput(e.target.value)} placeholder="https://your-project-default-rtdb.firebaseio.com"/></div>
 <button type="button" className="btn secondary" disabled={busy} onClick={()=>void prepare()}>{busy?'Preparing…':'Prepare Roku connection'}</button>
 {config&&<><h3>Display database rules</h3><textarea readOnly rows={12} aria-label="Roku database rules" value={displayRules(config)}/><h3>Roku display feed URL</h3><input readOnly aria-label="Roku display feed URL" value={feedURL(config)}/><div className="button-group"><button type="button" className="btn primary" onClick={start}>Start publishing</button><button type="button" className="btn secondary" onClick={()=>{saveRokuConnection(null);setNote('Publishing stopped in this browser. The Roku will mark its last snapshot as stale.')}}>Stop publishing</button></div></>}
 <p role="status">{status}</p>{note&&<p>{note}</p>}{error&&<p role="alert">{error}</p>}
 <p>Keep this browser awake and connected. If it closes, the Roku keeps the last display and shows a warning. To move publishing to another device, prepare its identity and update the display rules there.</p>
 </section>;
}

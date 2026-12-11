import {initializeApp,getApps} from 'firebase/app';
import {getAuth,signInAnonymously} from 'firebase/auth';
import {firebaseConfig} from './firebase';
import {databaseOrigin,feedURL,type RokuConnection} from './rokuProtocol';

const key='volleyball-roku-publisher-'+firebaseConfig.projectId;
const changed='volleyball-roku-publisher-changed';
// A separate Auth instance keeps the anonymous publisher out of owner/leader login.
function publisherAuth(){
 const name='roku-display-publisher';
 const app=getApps().find(app=>app.name===name)??initializeApp(firebaseConfig,name);
 return getAuth(app);
}
export function loadRokuConnection():RokuConnection|null{
 try{const raw=localStorage.getItem(key);if(!raw)return null;const config=JSON.parse(raw) as RokuConnection;feedURL(config);if(!config.publisherUid)return null;return config}catch{return null}
}
export function saveRokuConnection(config:RokuConnection|null){
 if(config)localStorage.setItem(key,JSON.stringify(config));else localStorage.removeItem(key);
 window.dispatchEvent(new Event(changed));
}
export function watchRokuConnection(callback:()=>void){
 const onStorage=(e:StorageEvent)=>{if(e.key===key||e.key===null)callback()};
 window.addEventListener(changed,callback);window.addEventListener('storage',onStorage);
 return()=>{window.removeEventListener(changed,callback);window.removeEventListener('storage',onStorage)};
}
export async function prepareRokuConnection(input:string):Promise<RokuConnection>{
 const databaseURL=databaseOrigin(input),auth=publisherAuth();
 await auth.authStateReady();
 const user=auth.currentUser??(await signInAnonymously(auth)).user;
 const old=loadRokuConnection();
 return {databaseURL,channel:old?.databaseURL===databaseURL?old.channel:crypto.randomUUID().replaceAll('-',''),publisherUid:user.uid};
}
export async function writeRokuFrame(config:RokuConnection,frame:unknown,signal:AbortSignal){
 const auth=publisherAuth();await auth.authStateReady();
 if(auth.currentUser?.uid!==config.publisherUid)throw Error('Open Roku setup in this browser again to restore its publisher identity.');
 const token=await auth.currentUser.getIdToken();
 const response=await fetch(feedURL(config)+'?auth='+encodeURIComponent(token),{
  method:'PUT',headers:{'Content-Type':'application/json'},body:JSON.stringify(frame),signal
 });
 if(!response.ok)throw Error(response.status===401||response.status===403?'The display database rejected publishing. Check the generated Realtime Database rules.':'Roku publishing failed (HTTP '+response.status+').');
}

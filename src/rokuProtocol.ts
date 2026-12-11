import type {PublicTVData} from './publicViews';

export type RokuConnection={databaseURL:string;channel:string;publisherUid:string};
/** Keep the feed outside the game's document and accept Firebase HTTPS origins only. */
export function databaseOrigin(input:string):string{
 const url=new URL(input.trim());
 if(url.protocol!=='https:'||url.username||url.password||url.search||url.hash||!['','/'].includes(url.pathname)||
 !/^[a-z0-9-]+\.(?:firebaseio\.com|(?:[a-z0-9-]+\.)?firebasedatabase\.app)$/.test(url.hostname))
  throw Error('Paste the HTTPS database URL shown in Firebase Realtime Database, without a path.');
 return url.origin;
}
export function feedURL(config:RokuConnection):string{
 if(!/^[a-f0-9]{32}$/.test(config.channel))throw Error('Invalid display channel.');
 return databaseOrigin(config.databaseURL)+'/rokuDisplays/'+config.channel+'.json';
}
export function displayRules(config:RokuConnection):string{
 if(!/^[A-Za-z0-9_-]{1,128}$/.test(config.publisherUid))throw Error('Invalid publisher identity.');
 feedURL(config);
 return JSON.stringify({rules:{'.read':false,'.write':false,rokuDisplays:{[config.channel]:{
  '.read':true,'.write':`auth != null && auth.uid === '${config.publisherUid}'`,
  '.validate':"newData.hasChildren(['schemaVersion', 'json', 'sentAt']) && newData.child('schemaVersion').val() === 1 && newData.child('json').isString() && newData.child('json').val().length <= 131072 && newData.child('sentAt').isNumber()"
 }}}},null,2);
}
/** Explicit whitelist: never serialize player profiles, PINs, history, or credentials. */
export function displayFrame(data:PublicTVData){
 const safe:PublicTVData={schemaVersion:1,enabled:data.enabled===true,date:data.date,
  checkedInNames:data.checkedInNames??[],
  teams:data.teams.map(t=>({id:t.id,name:t.name,players:t.players,subs:t.subs})),
  games:data.games.map(g=>({id:g.id,a:g.a,b:g.b,scoreA:g.scoreA,scoreB:g.scoreB,target:g.target,finished:g.finished,sidesSwapped:!!g.sidesSwapped})),
  currentGame:data.currentGame,scoreTarget:data.scoreTarget};
 return {schemaVersion:1,json:JSON.stringify(safe),sentAt:{'.sv':'timestamp'}};
}

import React, {useEffect,useLayoutEffect,useRef,useMemo,useState} from 'react';
import {createRoot} from 'react-dom/client';
import {Users,UserPlus,ClipboardCheck,Shuffle,CalendarDays,Monitor,Settings,Search,Check,Plus,ArrowRight,RotateCcw,Download,Trash2, X, Cloud, Minus, Undo2, Trophy, RefreshCw, Pencil, CircleCheck, KeyRound, Volleyball} from 'lucide-react';
import {PlayerGroup,reconcileAttendance,pointStatus,formatPlayerName,AppState,Player,SKILLS,uid,ft,skill,newSession,configs,generate,buildGames,exportState,Gender,SCORE_TARGETS,winnerOf} from './model';
import {ModeHome,ModeSwitch,goMode,modeHref} from './ModeHome';
import {GroupSetup} from './GroupSetup';
import {GoogleSetupPilot} from './GoogleSetupPilot';
import {MyGroups} from './MyGroups';
import {connectedGroupName,firebaseConfig} from './firebase';
import {activeGroup,groupLinkError,isIndependentGroupSite,useOriginalGroup} from './groupConnection';
import {useCloudState} from './cloudState';
import {useProtectedCloudState} from './protectedCloudState';
import {useProtectionStatus,usePublicKiosk,usePublicTV} from './protectedPublic';
import {enterLeaderMode} from './leaderAccess';
import {firebaseAuth} from './firebase';
import {onAuthStateChanged} from 'firebase/auth';
import {leaderEmail} from './accessAdmin';
import {OwnerAccess} from './OwnerAccess';
import {ChangePin} from './ChangePin';
import {UiPinSettings} from './UiPinSettings';
import {askForUiPin} from './uiPin';
import {MainLaunchpad,AdminSettings,GroupSiteHandoff} from './MainLaunchpad';
import {HowItWorks} from './HowItWorks';
import {toPublicTV,type PublicTVData} from './publicViews';
import {DndContext,PointerSensor,KeyboardSensor,pointerWithin,rectIntersection,useSensor,useSensors,type DragEndEvent} from '@dnd-kit/core';
import {DragPlayer,DropTeam} from './DragTeams';
import {RokuSetup,useRokuDisplay} from './RokuDisplay';
import './style.css';
type Page='home'|'checkin'|'setup'|'players'|'relationships';
const organizerTitles:Record<Page,string>={home:'Organizer',checkin:'Check-in',setup:'Setup',players:'Players',relationships:'Buddies and Rivals'};
const copy=<T,>(x:T):T=>structuredClone(x);
const byName=(a:Player,b:Player)=>a.name.localeCompare(b.name);
function App({stateHook=useCloudState,protectedMode=false}:{stateHook?:typeof useCloudState;protectedMode?:boolean}){
 const {state,apply,mode:cloudMode,status:cloudStatus,error:cloudError,retryCloud,createCloud,missing}=stateHook();
 const rokuMode=new URLSearchParams(location.search).get('mode');
 const roku=useRokuDisplay(state,cloudStatus,rokuMode==='organizer'||rokuMode==='scorekeeper'||(!protectedMode&&rokuMode==='kiosk'));
 const [page,setPage]=useState<Page>('home');const [organizer]=useState(new URLSearchParams(location.search).get('mode')==='organizer');
 const [search,setSearch]=useState('');const [editing,setEditing]=useState<Player|null>(null);const [creating,setCreating]=useState(false);
 const [selectedConfig,setSelectedConfig]=useState('');const [swap,setSwap]=useState<{team:number;id:string}|null>(null);

 const [newGameA,setNewGameA]=useState(0),[newGameB,setNewGameB]=useState(1);
 const [cycles,setCycles]=useState(1);const [fullFour,setFullFour]=useState(false);const [message,setMessage]=useState('');
 const [showAllPlayers,setShowAllPlayers]=useState(false);
 const teamSensors=useSensors(useSensor(PointerSensor,{activationConstraint:{distance:6}}),useSensor(KeyboardSensor));

 const update=(fn:(draft:AppState)=>void)=>apply(fn);
 const scrollToSetup=(id:string)=>requestAnimationFrame(()=>document.getElementById(id)?.scrollIntoView({behavior:window.matchMedia('(prefers-reduced-motion: reduce)').matches?'auto':'smooth',block:'start'}));
 const players=useMemo(()=>[...state.players].sort(byName),[state.players]);
 const here=players.filter(p=>state.session.checkedIn.includes(p.id));
 const searchMatches=players.filter(p=>p.name.toLowerCase().includes(search.trim().toLowerCase()));
 const patterns=useMemo(()=>configs(here.length),[here.length]);
 const configKey=(v:number[])=>v.join('-');
 const validChoice=patterns.find(v=>configKey(v)===selectedConfig)??patterns[0];
 const roster=state.session.draft.length?state.session.draft:state.session.confirmed;
 const assigned=new Set(roster.flatMap(t=>t.playerIds));
 const available=here.filter(p=>!assigned.has(p.id));
 function flash(msg:string){setMessage(msg);window.setTimeout(()=>setMessage(''),3200)}
 function confirmReplaceGames(){
  return !state.session.games.length||window.confirm('This will replace the current game schedule and scores. Completed team lineups remain in history. Continue?');
 }
 function toggleAttendance(id:string){const saved=update(s=>{
  const a=s.session.checkedIn;
  s.session.checkedIn=a.includes(id)?a.filter(v=>v!==id):[...a,id];
  // Arrivals wait for assignment; departures leave current rosters only.
  reconcileAttendance(s);
 });if(saved&&state.session.confirmed.length)flash('Attendance updated. Existing teams and scores stay in place.');}
 function generatePreview(sizes:number[]){
  const attending=state.players.filter(p=>state.session.checkedIn.includes(p.id));
  const rules=(state.playerGroups??[]).filter(r=>!r.sessionId||r.sessionId===state.session.id);
  return generate(attending,sizes,state.history,state.session.draft,rules);
 }
 function makeTeams(){if(!validChoice||!confirmReplaceGames())return;try{
  const draft=generatePreview(validChoice),checked=[...state.session.checkedIn].sort().join(',');
  const saved=update(s=>{if([...s.session.checkedIn].sort().join(',')!==checked)throw Error('Attendance changed. Generate teams again.');s.session.draft=copy(draft);s.session.confirmed=[];s.session.games=[];s.session.currentGame=0;s.session.confirmedAt=null});if(!saved)return;flash('Teams generated. Review the lineup below.');scrollToSetup('setup-rosters');
 }catch(e){window.alert((e as Error).message)}}
 function regenerate(){const sizes=state.session.draft.map(t=>t.playerIds.length);if(!sizes.length)return;try{const draft=generatePreview(sizes),checked=[...state.session.checkedIn].sort().join(',');update(s=>{if([...s.session.checkedIn].sort().join(',')!==checked)throw Error('Attendance changed. Generate teams again.');s.session.draft=copy(draft)});flash('New team arrangement generated.')}catch(e){window.alert((e as Error).message)}}

 function confirm(){if(state.session.draft.length<2||state.session.draft.some(t=>!t.playerIds.length))return;const saved=update(s=>{const confirmed=copy(s.session.draft);s.session.confirmed=confirmed;s.session.draft=[];s.session.confirmedAt=Date.now();const round={id:uid(),at:Date.now(),rosters:copy(confirmed)};s.session.rounds.push(round);s.history.push({sessionId:s.session.id,roundId:round.id,at:round.at,teams:confirmed.map(r=>[...r.playerIds])});s.session.games=[];s.session.currentGame=0});if(!saved)return;flash('Teams confirmed. Choose your schedule settings below.');scrollToSetup('setup-schedule')}
 function adjustTeam(team:number,subChange:number){update(s=>{const list=s.session.draft.length?s.session.draft:s.session.confirmed;const t=list[team];if(t)t.subs=Math.max(0,t.subs+subChange)});}
 function pickPlayer(team:number,id:string){if(!swap){setSwap({team,id});return}if(swap.id===id){setSwap(null);return}update(s=>{const list=s.session.draft.length?s.session.draft:s.session.confirmed;const a=list[swap.team],b=list[team];if(!a||!b)return;const ai=a.playerIds.indexOf(swap.id),bi=b.playerIds.indexOf(id);if(ai!==-1&&bi!==-1)[a.playerIds[ai],b.playerIds[bi]]=[b.playerIds[bi],a.playerIds[ai]]});setSwap(null);flash('Players swapped. Live games and scores are preserved.');}
 function movePlayer(id:string,from:number,to:number){if(from===to)return false;const saved=update(s=>{
  const list=s.session.draft.length?s.session.draft:s.session.confirmed;
  if(!s.session.checkedIn.includes(id)||to< -1||to>=list.length)return;
  const dst=to>=0?list[to]:null;if(dst&&dst.playerIds.length>=8)return;
  for(const t of list)if(t.playerIds.includes(id)){t.playerIds=t.playerIds.filter(p=>p!==id);t.subs=Math.max(t.subs,6-t.playerIds.length)}
  if(dst){dst.playerIds.push(id);dst.subs=Math.max(0,dst.subs-1)}
 });if(saved)setSwap(null);return saved}
 function removeLivePlayer(id:string){update(s=>{s.session.checkedIn=s.session.checkedIn.filter(item=>item!==id);reconcileAttendance(s)});setSwap(null);flash('Player checked out. Games and scores are preserved.');}
 function createLiveTeam(){update(s=>{const list=s.session.draft.length?s.session.draft:s.session.confirmed.length?s.session.confirmed:s.session.draft;list.push({id:uid(),name:`Team ${list.length+1}`,playerIds:[],subs:6})});flash('Empty team added. Move players into it, then add its games to the schedule.');}
 function dropPlayer(e:DragEndEvent){
  const active=String(e.active.id),target=String(e.over?.id??'');
  if(!active.startsWith('player:')||!target.startsWith('team:'))return;
  const id=active.slice(7),to=Number(target.slice(5)),from=roster.findIndex(t=>t.playerIds.includes(id));
  if(!Number.isInteger(to)||to< -1||to>=roster.length||from===to)return;
  if(to>=0&&roster[to].playerIds.length>=8){flash('That team already has eight players.');return;}
  if(movePlayer(id,from,to))flash('Player moved. Games and scores are preserved.');
 }

 function createSchedule(){if(state.session.draft.length||state.session.confirmed.length<2||state.session.confirmed.some(t=>!t.playerIds.length)||!confirmReplaceGames())return;const saved=update(s=>{s.session.games=buildGames(s.session.confirmed.length,cycles,fullFour);s.session.currentGame=0});if(!saved)return;flash('Schedule created. Review your game order below.');scrollToSetup('setup-game-order')}
 function reorderGame(id:string,direction:number){update(s=>{
  const games=s.session.games,index=games.findIndex(g=>g.id===id),to=index+direction;
  if(index<=s.session.currentGame||to<=s.session.currentGame||to>=games.length)return;
  const currentId=games[s.session.currentGame]?.id;
  [games[index],games[to]]=[games[to],games[index]];
  if(currentId)s.session.currentGame=games.findIndex(g=>g.id===currentId);
 });}
 function addGame(){update(s=>{
  if(newGameA===newGameB||!s.session.confirmed[newGameA]||!s.session.confirmed[newGameB])return;
  s.session.games.push({id:uid(),a:newGameA,b:newGameB,cycle:Math.max(1,...s.session.games.map(g=>g.cycle))});
 });}
 function newNight(){if(!window.confirm('Start a new volleyball night? Attendance, teams, and tonight’s schedule will reset. Player profiles and saved team history will remain.'))return;update(s=>{s.session=newSession();s.playerGroups=(s.playerGroups??[]).filter(r=>!r.sessionId)});setPage('setup');scrollToSetup('setup-layout');flash('New night started. Check players in, then choose your teams.')}
 function upsertPlayer(p:Player){
  const saved=update(s=>{
   const idx=s.players.findIndex(q=>q.id===p.id);
   if(idx===-1){
    s.players.push(p);
    // A player registered at the check-in kiosk is here to play tonight.
    s.session.checkedIn.push(p.id);
   }else s.players[idx]=p;
  });
  if(!saved)return;
  setEditing(null);setCreating(false);setSearch('');
  flash(organizer?'Player saved.':state.session.confirmed.length?'You’re checked in! Existing teams and scores stay in place.':'You’re checked in!');
 }
 function removePlayer(id:string){if(!window.confirm('Delete this saved player profile? The player will leave tonight’s teams, but the schedule and scores will remain.'))return;update(s=>{s.players=s.players.filter(p=>p.id!==id);s.session.checkedIn=s.session.checkedIn.filter(v=>v!==id);reconcileAttendance(s)})}
 const openDisplay=()=>goMode('tv');
 const openWithPin=(mode:'organizer'|'scorekeeper',label:string)=>{
  if(protectedMode||!activeGroup){goMode(mode);return}
  void askForUiPin(label).then(ok=>{if(ok)goMode(mode)})
   .catch(err=>window.alert((err as Error)?.message||String(err)));
 };
 const openScorekeeper=()=>openWithPin('scorekeeper','open Scorekeeper');
 const viewDisplay=new URLSearchParams(location.search).get('mode')==='tv'||new URLSearchParams(location.search).has('display')||new URLSearchParams(location.search).has('publicTv');
 if(viewDisplay)return <><Display data={toPublicTV({...state,publicTVEnabled:true})}/><CloudHealth mode={cloudMode} status={cloudStatus} error={cloudError}/></>;
 if(new URLSearchParams(location.search).get('mode')==='scorekeeper'||new URLSearchParams(location.search).has('scorekeeper'))return <><ModeSwitch floating/><Scorekeeper state={state} update={update}/>{roku.config&&<p className="roku-health" role="status">Roku display: {roku.status}</p>}<CloudHealth mode={cloudMode} status={cloudStatus} error={cloudError}/></>;
 if(!organizer)return <>
  <KioskCheckin players={players} here={here} search={search} setSearch={setSearch} matches={searchMatches} showAllPlayers={showAllPlayers} setShowAllPlayers={setShowAllPlayers} message={message}
    teamsReady={state.session.confirmed.length} onToggleAttendance={toggleAttendance} onCreatePlayer={()=>{setEditing(null);setCreating(true)}} onOpenDisplay={openDisplay} onOpenScorekeeper={openScorekeeper} onEnterOrganizer={()=>openWithPin('organizer','open Organizer')} onSwitchMode={()=>goMode('home')}/>
  {(creating||editing)&&<PlayerModal player={editing} initialName={search.trim()} onClose={()=>{setCreating(false);setEditing(null)}} onSave={upsertPlayer}/>}
  <CloudHealth mode={cloudMode} status={cloudStatus} error={cloudError}/>
 </>;
 return <div className="organizer-shell">
 <header className="organizer-header"><button className="organizer-home-link" onClick={()=>{setPage('home');window.scrollTo({top:0})}}><Volleyball size={22}/><span>Volleyball Night <b>Organizer</b></span></button><div className="organizer-header-right">{page!=='home'&&<button onClick={()=>{setPage('home');window.scrollTo({top:0})}}>Organizer home</button>}<ModeSwitch/></div></header>
 <main className="organizer-content">
  {cloudMode==='cloud'&&cloudStatus!=='connected'&&cloudStatus!=='saving'&&<div className="cloud-topline cloud-error" role="status"><Cloud size={17}/><div><strong>{cloudStatus==='error'?'Connection issue':'Connecting to your group…'}</strong>{cloudError&&<p>{cloudError}</p>}</div><button className="btn secondary" onClick={retryCloud}>Retry</button>{missing&&<button className="btn secondary" onClick={()=>createCloud().catch(e=>flash(String(e)))}>Initialize session</button>}</div>}
  {message&&<div className="toast" role="status"><CircleCheck size={17}/>{message}</div>}
  {page!=='home'&&<div className="organizer-section-label">Organizer / {organizerTitles[page]}</div>}
  {page==='home'&&<><div className="organizer-launch-heading"><div className="eyebrow">{connectedGroupName}</div><h1>Run your volleyball night.</h1><p>Check players in, then use Setup to create teams and the game schedule.</p><span>{new Date(state.session.date+'T12:00:00').toLocaleDateString(undefined,{weekday:'long',month:'long',day:'numeric'})} · {here.length} checked in</span></div><div className="organizer-launch-grid">{[
   {page:'checkin' as const,title:'Check-in',description:'See who’s here and check players in or out.',detail:here.length+' players here',Icon:ClipboardCheck},
   {page:'setup' as const,title:'Setup',description:'Choose teams, review players, and build your game order in one place.',detail:state.session.games.length?state.session.games.length+' games scheduled':state.session.confirmed.length?'Teams ready for scheduling':'Teams → review → schedule',Icon:Shuffle},
   {page:'players' as const,title:'Players',description:'Add players and edit names, skill levels, and profiles.',detail:players.length+' saved players',Icon:Users},
   {page:'relationships' as const,title:'Buddies and Rivals',description:'Choose who stays together and who spreads across teams.',detail:'Organizer-managed groups',Icon:Volleyball}
  ].map(card=><button key={card.page} className={'organizer-launch-card '+((here.length<8?'checkin':'setup')===card.page?'recommended':'')} onClick={()=>{setPage(card.page);window.scrollTo({top:0})}}><card.Icon size={28}/><strong>{card.title}</strong><p>{card.description}</p><span>{card.detail}</span><ArrowRight className="organizer-card-arrow" size={22}/></button>)}</div></>}
    {page==='checkin'&&<><div className="page-heading"><div><div className="eyebrow">WELCOME TO THE COURT</div><h1>Who’s playing tonight?</h1><p>Tap your name to check in. Tap again to undo.</p></div><button className="btn primary" onClick={()=>{setCreating(true);setEditing(null)}}><UserPlus size={18}/> New player</button></div><div className="stats"><Stat label="Checked in" value={here.length} icon={<Check size={21}/>} accent/><Stat label="Saved players" value={players.length} icon={<Users size={21}/>}/><Stat label="Teams ready" value={state.session.confirmed.length} icon={<Volleyball size={21}/>}/></div><div className="panel"><div className="panel-top"><div><h2>Player check-in</h2><span>{here.length} checked in · {players.length-here.length} not checked in</span></div><div className="input-search"><Search size={18}/><input value={search} onChange={e=>setSearch(e.target.value)} placeholder="Search for your name…"/></div></div><div className="player-grid">{players.filter(p=>p.name.toLowerCase().includes(search.toLowerCase())).map(p=>{const selected=state.session.checkedIn.includes(p.id);return <button key={p.id} className={'check-tile '+(selected?'selected':'')} onClick={()=>toggleAttendance(p.id)}><span className="avatar">{p.name.trim().slice(0,1).toUpperCase()}</span><span className="tile-name">{p.name}</span><span className="tile-check">{selected?<Check size={18}/>:<Plus size={17}/>}</span></button>})}</div>{players.length===0&&<div className="empty"><Users size={36}/><b>No players yet</b><p>Add your first player to get started.</p><button className="btn primary" onClick={()=>setCreating(true)}>Add player</button></div>}{players.length>0&&players.filter(p=>p.name.toLowerCase().includes(search.toLowerCase())).length===0&&<div className="empty">No names match your search.</div>}</div>{organizer&&<div className="actions-row"><button className="btn primary" onClick={()=>setPage('setup')}>Continue to Setup <ArrowRight size={17}/></button></div>}</>}
    {page==='players'&&organizer&&<><div className="page-heading"><div><div className="eyebrow">ROSTER MANAGEMENT</div><h1>Players</h1><p>Skill levels and organizer overrides stay saved between sessions.</p></div><button className="btn primary" onClick={()=>setCreating(true)}><UserPlus size={18}/> Add player</button></div><div className="panel table-panel"><div className="table-scroll"><table><thead><tr><th>PLAYER</th><th>SKILL</th><th>GENDER</th><th>HEIGHT</th><th>CHECKED IN</th><th></th></tr></thead><tbody>{players.map(p=><tr key={p.id}><td><span className="table-avatar">{p.name[0]?.toUpperCase()}</span><b>{p.name}</b></td><td><span className="pill">{SKILLS[skill(p)-1][0]}</span>{p.overrideSkill!==null&&<small> overridden</small>}{state.showNumbers&&<small> · {skill(p)}/10</small>}</td><td>{p.gender==='unspecified'?'Not set':p.gender}</td><td>{ft(p.height)}</td><td>{state.session.checkedIn.includes(p.id)?<span className="text-green">● Yes</span>:'No'}</td><td><button className="icon-btn" title={'Edit '+p.name} onClick={()=>setEditing(p)}><Pencil size={17}/></button><button className="icon-btn red" title={'Delete '+p.name} onClick={()=>removePlayer(p.id)}><Trash2 size={17}/></button></td></tr>)}</tbody></table></div>{players.length===0&&<div className="empty">No players yet.</div>}</div><details className="panel organizer-preferences"><summary>Group preferences & backup</summary><div className="organizer-preferences-content"><label className="checkbox-label"><input type="checkbox" checked={state.showNumbers} onChange={e=>update(s=>{s.showNumbers=e.target.checked})}/> Show numerical skill ratings to organizers</label><p>Players continue to see descriptive skill levels.</p><div className="button-group"><button className="btn secondary" onClick={()=>exportState(state)}><Download size={16}/> Download player and game backup</button>{activeGroup&&<a className="btn secondary" href={modeHref(protectedMode?'change-pin':'pin-settings')}><KeyRound size={16}/> Change group PIN</a>}</div></div></details></>}
    {page==='setup'&&<div className="organizer-setup">
 <div className="page-heading"><div><div className="eyebrow">SET UP TONIGHT</div><h1>Setup</h1><p>Choose teams, review the lineup, then build your game order. Every step stays here so you can return and change it.</p></div><button className="btn secondary" onClick={newNight}><RotateCcw size={16}/> Start a new night</button></div>
 <nav className="setup-progress" aria-label="Setup steps">{[{id:'setup-layout',title:'Choose teams',status:here.length+' checked in'},{id:'setup-rosters',title:'Review teams',status:state.session.draft.length?'Draft ready':state.session.confirmed.length?'Teams confirmed':'Not created yet'},{id:'setup-schedule',title:'Build schedule',status:state.session.games.length?state.session.games.length+' games scheduled':'Not created yet'}].map((step,i)=><button key={step.id} onClick={()=>scrollToSetup(step.id)}><span>{i+1}</span><div><strong>{step.title}</strong><small>{step.status}</small></div></button>)}</nav>
 <section id="setup-layout" className="panel setup-step" aria-labelledby="setup-layout-title"><div className="panel-top"><div><div className="eyebrow">STEP 1</div><h2 id="setup-layout-title">Choose teams</h2><p>Select the team sizes for everyone checked in.</p></div></div><div className="setup-fields"><div className="field"><label>Attendance</label><output>{here.length} players checked in</output></div><div className="field"><label htmlFor="team-layout">Team layout</label><select id="team-layout" disabled={!patterns.length} value={validChoice?configKey(validChoice):''} onChange={e=>setSelectedConfig(e.target.value)}>{!patterns.length&&<option value="">Check in at least 8 players</option>}{patterns.map((pattern,i)=><option key={configKey(pattern)} value={configKey(pattern)}>{pattern.length} teams · {pattern.join(' / ')} players{!i?' · recommended':''}</option>)}</select></div></div><p className="setup-help">{validChoice?`${validChoice.reduce((n,x)=>n+Math.max(0,6-x),0)} Sub placeholders. Buddies and Rivals are applied automatically.`:'Check in at least eight players to generate teams automatically. You can also add teams manually below.'}</p>{state.session.games.length>0&&<p className="setup-warning">Generating a new lineup replaces the current teams, schedule, and scores after you confirm the warning. To adjust players during live games, use Step 2.</p>}<div className="setup-step-actions"><button className="btn primary" disabled={!validChoice} onClick={makeTeams}><Shuffle size={17}/>{roster.length?'Generate new teams':'Generate teams'} <ArrowRight size={16}/></button></div></section>
 <section id="setup-rosters" className="setup-step" aria-labelledby="setup-rosters-title"><div className="section-heading"><div><div className="eyebrow">STEP 2</div><h2 id="setup-rosters-title">Review teams</h2><p>Drag players between teams, select two to swap, or use their dropdowns. Live roster edits preserve games and scores.</p></div><button className="btn secondary" onClick={createLiveTeam}><Plus size={16}/> Add team</button></div>
       <DndContext sensors={teamSensors} collisionDetection={args=>{const hits=pointerWithin(args);return hits.length?hits:rectIntersection(args)}} onDragEnd={dropPlayer}><div className="team-grid">{roster.map((t,i)=><DropTeam index={i} full={t.playerIds.length>=8} key={t.id}><div className="team-head"><div className={'team-stripe c'+i%6}/><div><h3>{t.name}</h3><small>{t.playerIds.length} players{t.subs?` + ${t.subs} Sub${t.subs>1?'s':''}`:''}</small></div></div><div className="team-people">{t.playerIds.map(id=>{const p=state.players.find(p=>p.id===id);if(!p)return null;return <DragPlayer id={id} selected={swap?.id===id} key={id}><button onClick={()=>pickPlayer(i,id)} title="Select for swap"><span className="mini-avatar">{p.name[0]}</span><span>{p.name}</span></button>{state.showNumbers&&<small>{skill(p)}</small>}<select aria-label={`Move ${p.name} to team`} value={i} onChange={e=>movePlayer(id,i,Number(e.target.value))}><option value={-1}>Other players checked in</option>{roster.map((other,j)=><option key={other.id} value={j} disabled={j!==i&&other.playerIds.length>=8}>Team {j+1}</option>)}</select>{<button className="live-remove-player" title={`Remove ${p.name} from tonight`} aria-label={`Remove ${p.name} from tonight`} onClick={()=>removeLivePlayer(id)}><X size={16}/></button>}</DragPlayer>})}{Array.from({length:t.subs},(_,j)=><div className="sub-row" key={j}><span>SUB</span><button aria-label="Remove sub" onClick={()=>adjustTeam(i,-1)}><X size={16}/></button></div>)}</div><div className="team-footer"><button className="sub-add" onClick={()=>adjustTeam(i,1)}><Plus size={15}/> Add a Sub</button></div></DropTeam>)}<DropTeam index={-1} full={false}><div className="team-head"><div><h3>Other players checked in</h3><small>{available.length} waiting for a team · drag or choose a team</small></div></div><div className="team-people">{available.map(p=><DragPlayer id={p.id} selected={false} key={p.id}><button type="button" onClick={()=>setEditing(p)}>{p.name}</button><select aria-label={`Assign ${p.name} to team`} value={-1} onChange={e=>movePlayer(p.id,-1,+e.target.value)}><option value={-1}>Choose team</option>{roster.map((t,i)=><option key={t.id} value={i} disabled={t.playerIds.length>=8}>{t.name}</option>)}</select><button className="live-remove-player" aria-label={`Check out ${p.name}`} title={`Check out ${p.name}`} onClick={()=>removeLivePlayer(p.id)}><X size={16}/></button></DragPlayer>)}</div>{!available.length&&<p className="live-roster-hint">No unassigned players. New arrivals appear here automatically.</p>}<div className="field"><label htmlFor="quick-checkin">Check in a saved player</label><select id="quick-checkin" value="" onChange={e=>{if(e.target.value)toggleAttendance(e.target.value)}}><option value="">Choose player</option>{players.filter(p=>!state.session.checkedIn.includes(p.id)).map(p=><option key={p.id} value={p.id}>{p.name}</option>)}</select></div><button className="btn secondary" onClick={()=>setCreating(true)}><UserPlus size={16}/> New player</button></DropTeam></div></DndContext>
 <div className="setup-step-actions"><p className="setup-help">{state.session.draft.length?'Review the draft, then confirm it to save this lineup.':state.session.confirmed.length?'Your teams are confirmed. Edit players here whenever needed.':'Generate teams above or add teams manually, then assign players.'}</p><button className="btn secondary" disabled={!state.session.draft.length} onClick={regenerate}><RefreshCw size={16}/> Regenerate draft</button><button className="btn primary" disabled={roster.length<2||roster.some(t=>!t.playerIds.length)} onClick={()=>state.session.draft.length?confirm():scrollToSetup('setup-schedule')}>{state.session.draft.length?'Confirm teams & continue':'Continue to schedule'} <ArrowRight size={16}/></button></div><p className="setup-help">Sub placeholders can be filled by borrowing players from resting teams.</p></section>
 <section id="setup-schedule" className="panel setup-step" aria-labelledby="setup-schedule-title"><div className="panel-top"><div><div className="eyebrow">STEP 3</div><h2 id="setup-schedule-title">Build schedule</h2><p>Choose the number of cycles and the winning score, then generate your game order.</p></div></div><div className="setup-fields"><div className="field"><label htmlFor="schedule-cycles">Cycles</label><select id="schedule-cycles" value={cycles} onChange={e=>setCycles(+e.target.value)}>{[1,2,3,4,5,6].map(n=><option key={n} value={n}>{n}</option>)}</select></div><div className="field"><label htmlFor="schedule-target">Points to win</label><select id="schedule-target" value={state.session.scoreTarget??25} onChange={e=>update(s=>{s.session.scoreTarget=+e.target.value})}>{SCORE_TARGETS.map(n=><option key={n} value={n}>{n} · win by 2</option>)}</select></div></div><label className="checkbox-label"><input type="checkbox" disabled={roster.length!==4} checked={fullFour} onChange={e=>setFullFour(e.target.checked)}/> Full six-game round robin for four teams</label><p className="setup-help">{state.session.draft.length?'Confirm your teams in Step 2 before generating games.':state.session.confirmed.length<2?'Confirm at least two teams in Step 2 before generating games.':'You can reorder upcoming games or add matchups below without rebuilding the schedule.'}</p><div className="setup-step-actions"><button className="btn primary" disabled={!!state.session.draft.length||state.session.confirmed.length<2||state.session.confirmed.some(t=>!t.playerIds.length)} onClick={createSchedule}><CalendarDays size={17}/>{state.session.games.length?'Rebuild schedule':'Generate schedule'} <ArrowRight size={16}/></button></div>
 <div id="setup-game-order" className="setup-game-order"><h3>Game order</h3>{!state.session.games.length&&<p className="setup-placeholder">Your matchups will appear here after you generate a schedule.</p>}<div className="game-list">{state.session.currentGame>0&&<div className="previous-games"><h3>Previous games</h3>{state.session.games.slice(0,state.session.currentGame).map((g,i)=><p key={g.id}>Game {i+1}: <span className={pointStatus(g,'a',state.session.scoreTarget)==='winner'?'result-winner':''}>{state.session.confirmed[g.a]?.name} {g.scoreA??0}</span> – <span className={pointStatus(g,'b',state.session.scoreTarget)==='winner'?'result-winner':''}>{state.session.confirmed[g.b]?.name} {g.scoreB??0}</span></p>)}</div>}{state.session.games.map((g,i)=>i<state.session.currentGame?null:<div className={'game-row '+(i===state.session.currentGame?'now':'')+(i<state.session.currentGame?' finished':'')} key={g.id}><div className="game-number">{i+1}</div><div><b>{state.session.confirmed[g.a]?.name} <span>vs</span> {state.session.confirmed[g.b]?.name}</b><small>Cycle {g.cycle} · Rest: {state.session.confirmed.map((_,j)=>j).filter(j=>j!==g.a&&j!==g.b).map(j=>`Team ${j+1}`).join(', ')||'No resting teams'}</small></div><div className="button-group"><button className="btn secondary" aria-label={`Move game ${i+1} up`} disabled={i<=state.session.currentGame+1} onClick={()=>reorderGame(g.id,-1)}>↑</button><button className="btn secondary" aria-label={`Move game ${i+1} down`} disabled={i<=state.session.currentGame||i===state.session.games.length-1} onClick={()=>reorderGame(g.id,1)}>↓</button></div><span className="game-tag">{i<state.session.currentGame?'Played':i===state.session.currentGame?'Current':'Upcoming'}</span></div>)}</div></div>
 <div className="setup-add-game"><h3>Add a matchup</h3><div className="setup-fields"><div className="field"><label htmlFor="matchup-first">First team</label><select id="matchup-first" disabled={!state.session.confirmed.length||!!state.session.draft.length} value={state.session.confirmed.length?newGameA:''} onChange={e=>setNewGameA(+e.target.value)}>{!state.session.confirmed.length&&<option value="">Confirm teams first</option>}{state.session.confirmed.map((t,i)=><option key={t.id} value={i}>{t.name}</option>)}</select></div><div className="field"><label htmlFor="matchup-second">Second team</label><select id="matchup-second" disabled={!state.session.confirmed.length||!!state.session.draft.length} value={state.session.confirmed.length?newGameB:''} onChange={e=>setNewGameB(+e.target.value)}>{!state.session.confirmed.length&&<option value="">Confirm teams first</option>}{state.session.confirmed.map((t,i)=><option key={t.id} value={i}>{t.name}</option>)}</select></div></div><button className="btn secondary" disabled={!!state.session.draft.length||newGameA===newGameB||!state.session.confirmed[newGameA]||!state.session.confirmed[newGameB]} onClick={addGame}><Plus size={16}/> Add game to end</button></div></section>
 <section className="setup-ready"><div><div className="eyebrow">READY TO PLAY</div><h2>{state.session.games.length?'Your game order is ready':'Finish the steps above'}</h2><p>Use Scorekeeper to run the game and TV display to show the teams and scores.</p></div><button className="btn primary" disabled={!state.session.games.length||!!state.session.draft.length} onClick={()=>goMode('home')}>Continue to modes <ArrowRight size={17}/></button></section>
 </div>}
    {page==='setup'&&<RokuSetup status={roku.status}/>}
    {page==='relationships'&&<RelationshipSettings state={state} update={update}/>}
 </main>
 {(creating||editing)&&<PlayerModal player={editing} onClose={()=>{setCreating(false);setEditing(null)}} onSave={upsertPlayer}/>}
 </div>
}

function Stat({label,value,icon,accent}:{label:string;value:number;icon:React.ReactNode;accent?:boolean}){return <div className={'stat '+(accent?'accent':'')}><div><span>{label}</span><strong>{value}</strong></div><div className="stat-icon">{icon}</div></div>}

function KioskCheckin({players,here,search,setSearch,matches,showAllPlayers,setShowAllPlayers,teamsReady,message,onToggleAttendance,onCreatePlayer,onOpenDisplay,onOpenScorekeeper,onEnterOrganizer,onSwitchMode}:{players:Player[];here:Player[];search:string;setSearch:(v:string)=>void;matches:Player[];showAllPlayers:boolean;setShowAllPlayers:(v:boolean)=>void;teamsReady:number;message:string;onToggleAttendance:(id:string)=>void;onCreatePlayer:()=>void;onOpenDisplay:()=>void;onOpenScorekeeper:()=>void;onEnterOrganizer:()=>void;onSwitchMode:()=>void}){
 const [menuOpen,setMenuOpen]=useState(false);
 const keyboardRows=['QWERTYUIOP','ASDFGHJKL','ZXCVBNM'];
 const checked=new Set(here.map(p=>p.id));
 const list=search.trim()?matches:(showAllPlayers?players:here);
 const key=(letter:string)=>setSearch(search+letter);
 function selectPlayer(id:string){onToggleAttendance(id);setSearch('')}
 return <div className="kiosk-shell">
  <button type="button" className="kiosk-menu-btn" aria-label="More options" onClick={()=>setMenuOpen(v=>!v)}><Settings size={19}/></button>
  {menuOpen&&<div className="kiosk-menu">
   <button className="kiosk-menu-link" onClick={()=>{setMenuOpen(false);onEnterOrganizer()}}><Settings size={16}/> Organizer</button><button className="kiosk-menu-link" onClick={()=>{setMenuOpen(false);onSwitchMode()}}><ArrowRight size={16}/> All modes</button>
   <button className="kiosk-menu-link" onClick={()=>{setMenuOpen(false);onOpenDisplay()}}><Monitor size={16}/> Open TV display</button><button className="kiosk-menu-link" onClick={()=>{setMenuOpen(false);onOpenScorekeeper()}}><Trophy size={16}/> Scorekeeper</button>
   <label className="kiosk-menu-check"><input type="checkbox" checked={showAllPlayers} onChange={e=>setShowAllPlayers(e.target.checked)}/> Show all saved players</label>
   <p>Group mode controls</p>
  </div>}
  <div className="kiosk-inner">
   {message&&<div className="kiosk-flash" role="status"><CircleCheck size={18}/>{message}</div>}
   <div className="kiosk-hero">
    <div className="eyebrow">WELCOME TO THE COURT</div><h1>Who's playing tonight?</h1>
    <p>Search for your name and tap it to check in.</p>
    <div className="kiosk-meta"><span><b>{here.length}</b> checked in</span><span><b>{players.length}</b> saved players</span><span><b>{teamsReady}</b> teams ready</span></div>
   </div>
   <div className="kiosk-search-wrap"><div className="kiosk-search"><Search size={29}/><input value={search} onChange={e=>setSearch(e.target.value)} placeholder="Search for your name…" aria-label="Search for your name" autoFocus />{search&&<button className="kiosk-search-clear" aria-label="Clear search" onClick={()=>setSearch('')}><X size={21}/></button>}</div><button className="kiosk-add-inline" onClick={onCreatePlayer}><UserPlus size={15}/> New player</button></div>
   <div className="kiosk-keyboard" aria-label="On-screen keyboard">
    {keyboardRows.map((row,i)=><div className="kiosk-key-row" key={i}>{row.split('').map(letter=><button type="button" className="kiosk-key" key={letter} onClick={()=>key(letter)}>{letter}</button>)}{i===2&&<button type="button" className="kiosk-key wide" onClick={()=>setSearch(search.slice(0,-1))} aria-label="Backspace">⌫</button>}</div>)}
    <div className="kiosk-key-row"><button className="kiosk-key xl" onClick={()=>key(' ')}>Space</button><button className="kiosk-key wide" onClick={()=>setSearch('')}>Clear</button></div>
   </div>
   <section className="kiosk-results">
    <div className="kiosk-results-title"><div><h2>{search.trim()?'Search results':showAllPlayers?'All saved players':'Checked in tonight'}</h2><p>{search.trim()?list.length+' matching players':here.length+' checked in'}</p></div></div>
    {list.length>0?<div className="player-grid kiosk-grid">{list.map(p=>{const selected=checked.has(p.id);return <button key={p.id} className={'check-tile kiosk-tile '+(selected?'selected':'')} onClick={()=>selectPlayer(p.id)}><span className="avatar">{p.name.trim().slice(0,1).toUpperCase()}</span><span className="tile-name">{p.name}</span><span className="tile-check">{selected?<Check size={18}/>:<Plus size={18}/>}</span></button>})}</div>:search.trim()?<div className="empty"><Users size={34}/><b>Player not found</b><p>No player matches “{search}”. New here?</p><button className="btn primary" onClick={onCreatePlayer}><UserPlus size={17}/> Add new player</button></div>:<div className="empty"><ClipboardCheck size={34}/><b>No one checked in yet</b><p>Search above to find your name and check in.</p></div>}
   </section>
  </div>
 </div>
}

function PlayerModal({player,initialName='',onClose,onSave,error}:{player:Player|null;initialName?:string;onClose:()=>void;onSave:(p:Player)=>void;error?:string}){
 const originalName=(player?.name??initialName).trim().split(/\s+/);const [firstName,setFirstName]=useState(player?.firstName??originalName[0]??'');const [lastName,setLastName]=useState(player?.lastName??originalName.slice(1).join(' '));const [selfSkill,setSelfSkill]=useState(player?.selfSkill??5);const [overrideSkill,setOverrideSkill]=useState<number|null>(player?.overrideSkill??null);const [gender,setGender]=useState<Gender>(player?.gender??'unspecified');const [height,setHeight]=useState<number|null>(player?.height??68);
 return <div className="modal-backdrop" onMouseDown={e=>{if(e.target===e.currentTarget)onClose()}}><div className="modal large-modal"><div className="modal-head"><div><div className="eyebrow">PLAYER PROFILE</div><h2>{player?'Edit player':'Add new player'}</h2></div><button className="icon-btn" onClick={onClose}><X size={22}/></button></div><form onSubmit={e=>{e.preventDefault();if(!firstName.trim()||!lastName.trim())return;const name=formatPlayerName(firstName+' '+lastName);if(name.length>50)return;onSave({id:player?.id??uid(),name,firstName:formatPlayerName(firstName),lastName:formatPlayerName(lastName),selfSkill,overrideSkill,gender,height,createdAt:player?.createdAt??Date.now()})}}><div className="field"><label htmlFor="first-name">First Name</label><input id="first-name" autoFocus maxLength={25} required autoComplete="given-name" value={firstName} onChange={e=>setFirstName(e.target.value)} onBlur={()=>setFirstName(formatPlayerName(firstName))}/></div><div className="field"><label htmlFor="last-name">Last Name (or Last Initial)</label><input id="last-name" maxLength={24} required autoComplete="family-name" value={lastName} onChange={e=>setLastName(e.target.value)} onBlur={()=>setLastName(formatPlayerName(lastName))}/></div><div className="field"><label>Choose your indoor 6v6 volleyball skill level</label><div className="skill-list">{SKILLS.map(([level,description],i)=><button key={level} type="button" className={'skill-card '+(selfSkill===i+1?'chosen':'')} onClick={()=>setSelfSkill(i+1)} aria-pressed={selfSkill===i+1}><span className="skill-title"><strong>{level}</strong><span className="skill-indicator">{selfSkill===i+1?<Check size={17}/>:null}</span></span><span className="skill-description">{description}</span></button>)}</div></div>{player&&<div className="field"><label htmlFor="override">Organizer rating override</label><select id="override" value={overrideSkill??''} onChange={e=>setOverrideSkill(e.target.value===''?null:+e.target.value)}><option value="">Use player's original selection</option>{SKILLS.map(([name],i)=><option value={i+1} key={name}>{name}</option>)}</select></div>}<div className="field"><label htmlFor="gender">Gender (optional)</label><select id="gender" value={gender} onChange={e=>setGender(e.target.value as Gender)}><option value="unspecified">Prefer not to say / Not set</option><option value="woman">Woman</option><option value="man">Man</option><option value="other">Another gender</option></select></div><div className="field"><div className="field-title"><label htmlFor="height">Height (optional)</label><strong>{ft(height)}</strong></div><input id="height" type="range" min="36" max="84" step="1" value={height??68} disabled={height===null} onChange={e=>setHeight(+e.target.value)}/><div className="range-ends"><small>3′0″</small><small>7′0″</small></div><label className="checkbox-label small"><input type="checkbox" checked={height===null} onChange={e=>setHeight(e.target.checked?null:68)}/> Prefer not to say</label></div>{error&&<p className="fb-error" role="alert">{error}</p>}<div className="modal-actions"><button className="btn secondary" type="button" onClick={onClose}>Cancel</button><button className="btn primary" type="submit"><Check size={17}/> Save player</button></div></form></div></div>
}

function CloudHealth({mode,status,error}:{mode:'local'|'cloud';status:'local'|'connecting'|'connected'|'saving'|'error';error:string}){
 if(mode==='local')return null;
 if(status==='connected'||status==='saving')return null;
 return <div className={'cloud-health '+(status==='error'?'cloud-health-error':'')} role="status">
  <Cloud size={16}/>
  <div><b>{status==='error'?'Cloud connection issue':'Connecting to cloud…'}</b>
   {status==='error'&&<p>{error||'Open Organizer and use Retry on the connection message.'}</p>}
  </div>
 </div>;
}

function Scorekeeper({state,update}:{state:AppState;update:(fn:(draft:AppState)=>void)=>void}){
 const [notice,setNotice]=useState('');
 const session=state.session,game=session.games[session.currentGame],teams=session.confirmed;
 const target=game?.target??session.scoreTarget??25,win=game?winnerOf(game,session.scoreTarget??25):null;
 const a=game?.scoreA??0,b=game?.scoreB??0;
 const teamNames=game?[teams[game.a]?.name??'Team A',teams[game.b]?.name??'Team B']:['Team A','Team B'];
 const changeScore=(side:'a'|'b',delta:number)=>{
  if(!game||game.finishedAt)return;
  update(s=>{const g=s.session.games[s.session.currentGame];if(!g||g.finishedAt)return;
   const oldA=g.scoreA??0,oldB=g.scoreB??0;
   if(delta>0&&winnerOf(g,s.session.scoreTarget??25))return;
   g.scoreHistory=[...(g.scoreHistory??[]),{a:oldA,b:oldB,serving:g.serving??null}].slice(-250);
   g.scoreA=Math.max(0,oldA+(side==='a'?delta:0));g.scoreB=Math.max(0,oldB+(side==='b'?delta:0));
   if(delta>0)g.serving=side;
  });setNotice('');
 };
 const undo=()=>{update(s=>{const g=s.session.games[s.session.currentGame];if(!g||g.finishedAt||!g.scoreHistory?.length)return;const prior=g.scoreHistory.pop()!;g.scoreA=prior.a;g.scoreB=prior.b;g.serving=prior.serving});setNotice('Last score change undone.')};
 const reset=()=>{if(!game||!window.confirm('Reset the score for this game?'))return;update(s=>{const g=s.session.games[s.session.currentGame];g.scoreA=0;g.scoreB=0;g.serving=null;g.scoreHistory=[];g.finishedAt=undefined});setNotice('Score reset.')};
 const finish=()=>{if(!game||!win)return;if(!window.confirm(`Finish game at ${a}–${b} and advance to the next matchup?`))return;update(s=>{const g=s.session.games[s.session.currentGame];if(!winnerOf(g,s.session.scoreTarget??25))return;g.finishedAt=Date.now();s.session.currentGame=Math.min(s.session.games.length,s.session.currentGame+1)});setNotice('Game saved. Next matchup is ready.')};
 return <div className="scorekeeper-screen">
  <div className="scorekeeper-head"><div><span className="eyebrow">VOLLEYBALL NIGHT</span><h1>Scorekeeper</h1><p>Single court · one tap per point</p></div><div className="scorekeeper-target"><label htmlFor="score-target">Play to</label><select id="score-target" value={session.scoreTarget??25} onChange={e=>update(s=>{s.session.scoreTarget=+e.target.value})}>{SCORE_TARGETS.map(n=><option key={n} value={n}>{n} points</option>)}</select><small>Win by 2</small></div></div>
  {!game?<div className="scorekeeper-placeholder"><Trophy size={44}/><h2>{session.games.length?'All games complete':'No scheduled game'}</h2><p>Open Organizer → Setup to confirm teams and create a game schedule.</p></div>:<>
   <div className="scorekeeper-match">Game {session.currentGame+1} of {session.games.length}<span>Target {target} · Win by 2</span></div>
   <div className="scorekeeper-columns">{(game.sidesSwapped?['b','a'] as const:['a','b'] as const).map(side=><section className={'scorekeeper-team '+pointStatus(game,side,session.scoreTarget)} key={side}><h2>{teamNames[side==='a'?0:1]}</h2><span className="point-status">{pointStatus(game,side,session.scoreTarget)==='winner'?'Winner':pointStatus(game,side,session.scoreTarget)==='set-point'?'Set Point':'\u00a0'}</span><strong className="scorekeeper-number">{side==='a'?a:b}</strong><div className="scorekeeper-serving">{game.serving===side?'● SERVING':' '}</div><button className="scorekeeper-add" onClick={()=>changeScore(side,1)} disabled={!!win||!!game.finishedAt}><Plus size={32}/> POINT</button><button className="scorekeeper-minus" onClick={()=>changeScore(side,-1)} disabled={(side==='a'?a:b)===0||!!game.finishedAt}><Minus size={20}/> Remove point</button></section>)}</div>
   {win?<div className="scorekeeper-winner"><Trophy size={23}/>{teamNames[win==='a'?0:1]} wins, {a}–{b}! Confirm to finish this game.</div>:<p className="scorekeeper-hint">The winning team must reach {target} and lead by at least two points.</p>}
   <div className="scorekeeper-actions"><button className="btn secondary" onClick={()=>update(s=>{const g=s.session.games[s.session.currentGame];if(g)g.sidesSwapped=!g.sidesSwapped})}><Shuffle size={18}/> Switch sides</button><button className="btn secondary" onClick={undo} disabled={!game.scoreHistory?.length}><Undo2 size={18}/> Undo</button><button className="btn secondary" onClick={reset}>Reset score</button><button className="btn primary" disabled={!win} onClick={finish}><Check size={19}/> Finish game & next matchup</button></div>
  </>}
  {notice&&<p className="scorekeeper-notice">{notice}</p>}
  <p className="scorekeeper-foot">Live scores sync through Firebase across devices. Use Switch mode to return to the home screen.</p>
 </div>
}

/** Fit the actual text, including long names, to each TV panel's measured space. */
function useTVTextFit(dependency:unknown){
 const ref=useRef<HTMLDivElement>(null);
 useLayoutEffect(()=>{
  const root=ref.current;if(!root)return;
  let frame=0,active=true;
  const fit=()=>{
   for(const panel of root.querySelectorAll<HTMLElement>('[data-tv-fit]')){
    if(!panel.clientWidth||!panel.clientHeight)continue;
    // Inline text has no client box; comparing its scroll/client dimensions
    // incorrectly flags overflow even when a panel is nearly empty.
    const fits=()=>{
     const bounds=panel.getBoundingClientRect();
     // Font glyphs can overhang their line boxes into padding without
     // overflowing the panel. Test the visible panel, not the padding edge.
     const left=bounds.left+2,right=bounds.right-2;
     const top=bounds.top+2,bottom=bounds.bottom-2;
     const walker=document.createTreeWalker(panel,NodeFilter.SHOW_TEXT);const range=document.createRange();
     let node:Node|null;
     while((node=walker.nextNode())){
      if(!node.textContent?.trim())continue;
      range.selectNodeContents(node);
      for(const rect of range.getClientRects()){
       if(rect.width&&rect.height&&(rect.left<left-1||rect.right>right+1||rect.top<top-1||rect.bottom>bottom+1))return false;
      }
     }
     return true;
    };
    let low=6,high=Math.min(panel.clientWidth,panel.clientHeight);
    for(let i=0;i<12;i++){
     const mid=(low+high)/2;panel.style.setProperty('--tv-fit',mid+'px');
     if(fits())low=mid;else high=mid;
    }
    panel.style.setProperty('--tv-fit',Math.max(6,low-.5)+'px');
   }
  };
  const schedule=()=>{cancelAnimationFrame(frame);frame=requestAnimationFrame(fit)};
  const observer=new ResizeObserver(schedule);observer.observe(root);
  root.querySelectorAll<HTMLElement>('[data-tv-fit]').forEach(panel=>observer.observe(panel));
  fit();document.fonts.ready.then(()=>{if(active)schedule()});
  return()=>{active=false;observer.disconnect();cancelAnimationFrame(frame)};
 },[dependency]);
 return ref;
}

function Display({data}:{data:PublicTVData}){
 const fitRef=useTVTextFit(data);
 const teams=data.teams,games=data.games,current=games[data.currentGame];
 const waiting=teams.length===0;
 const played=games.filter((g,i)=>g.finished||i<data.currentGame);
 const upcoming=games.map((g,i)=>({g,i})).filter(({g,i})=>!g.finished&&i>=data.currentGame).slice(0,4);
 const scoreSide=(side:'a'|'b')=><div className={'tv-score-side '+pointStatus(current,side,data.scoreTarget)}><span>{teams[current[side]]?.name}</span><strong>{side==='a'?current.scoreA:current.scoreB}</strong><span className="point-status">{pointStatus(current,side,data.scoreTarget)==='winner'?'Winner':pointStatus(current,side,data.scoreTarget)==='set-point'?'Set Point':'\u00a0'}</span></div>;
 return <div ref={fitRef} className={'tv '+(waiting?'tv-waiting':'')}>
  <header className="tv-top">
   <div><div className="eyebrow">VOLLEYBALL NIGHT</div><h1>Tonight’s games</h1></div>
   <div className="tv-top-meta"><span>{new Date(data.date+'T12:00:00').toLocaleDateString(undefined,{weekday:'long',month:'long',day:'numeric'})}</span><ModeSwitch/></div>
  </header>
  {waiting?<section className="tv-checkin"><div className="tv-checkin-heading"><div><div className="eyebrow">WELCOME TO THE COURT</div><h2>Who’s playing tonight?</h2></div><strong>{data.checkedInNames?.length??0} checked in</strong></div><div className="tv-checkin-names" style={{'--checkin-rows':Math.max(1,Math.ceil((data.checkedInNames?.length??0)/4))} as React.CSSProperties}>{(data.checkedInNames??[]).map((name,i)=><div key={i}>{formatPlayerName(name)}</div>)}</div>{!data.checkedInNames?.length&&<p>Check in to see your name here. Teams are coming soon!</p>}</section>:<><main className="tv-live-grid">
   <section data-tv-fit className="tv-status-card tv-current-card">
    <small>CURRENT GAME</small>
    <h2>{current?`${teams[current.a]?.name} vs ${teams[current.b]?.name}`:games.length?'Schedule complete':'Waiting for schedule'}</h2>
    <p>{games.length?`Game ${Math.min(data.currentGame+1,games.length)} of ${games.length}`:'Create a schedule in Organizer → Setup.'}</p>
   </section>
   <section className="tv-scoreboard" aria-label="Live score">
    <div className="tv-card-label">SCORE</div>
    {current?<div className="tv-score-content">
     {scoreSide(current.sidesSwapped?'b':'a')}
     <div className="tv-score-mid"><small>GAME {data.currentGame+1}</small><b>:</b><small>TO {current.target??data.scoreTarget??25} · WIN BY 2</small></div>
     {scoreSide(current.sidesSwapped?'a':'b')}
    </div>:<div className="tv-score-wait">{games.length?'Schedule complete':'Scoreboard ready when the game starts'}</div>}
   </section>
   <section data-tv-fit className="tv-status-card tv-order-card">
    <small>GAME ORDER · {games.length} TOTAL</small>
    {played.length>0&&<div className="tv-previous"><small>PREVIOUS GAMES</small><div className="tv-previous-results">{played.map(g=><div key={g.id}><span className={pointStatus(g,'a',data.scoreTarget)==='winner'?'result-winner':''}>{teams[g.a]?.name} {g.scoreA}</span><span> – </span><span className={pointStatus(g,'b',data.scoreTarget)==='winner'?'result-winner':''}>{teams[g.b]?.name} {g.scoreB}</span></div>)}</div></div>}
    <div className="tv-schedule">{upcoming.length?upcoming.map(({g,i})=><div key={g.id} className={'tv-schedule-row '+(i===data.currentGame?'current':'')}><span>{i+1}</span><div>{teams[g.a]?.name} <b>vs</b> {teams[g.b]?.name}</div><strong>{i===data.currentGame?'Current':'Upcoming'}</strong></div>):<div className="tv-schedule-empty">{games.length?'Schedule complete':'No schedule yet'}</div>}</div>
   </section>
   {current&&current.scoreA===0&&current.scoreB===0&&!current.finished&&<div data-tv-fit className="tv-up-next"><small>UP NEXT · GAME {data.currentGame+1}</small><strong>{teams[current.sidesSwapped?current.b:current.a]?.name} <span>vs</span> {teams[current.sidesSwapped?current.a:current.b]?.name}</strong></div>}
  </main>
  <section className="tv-teams" aria-label="Tonight’s teams">
   {teams.map((team,i)=><div data-tv-fit className="tv-team" key={team.id}>
    <div className={'tv-bar c'+i%6}/><h2>{team.name}</h2>
    <div className="tv-people">{team.players.map((name,j)=><div key={j}>{formatPlayerName(name)}</div>)}{Array.from({length:team.subs},(_,j)=><div className="tv-sub" key={j}>SUB</div>)}</div>
   </div>)}
   {teams.length===0&&<div className="tv-empty">Teams will appear here once the organizer confirms them.</div>}
  </section></>}
  <div className="tv-foot">Read-only display · To go fullscreen, use your browser’s fullscreen command</div>
 </div>;
}

function ProtectedKiosk(){
 const {players,here,ready,error,toggle,register}=usePublicKiosk();
 const {data}=usePublicTV();
 const [search,setSearch]=useState(''),[showAllPlayers,setShowAllPlayers]=useState(false);
 const [creating,setCreating]=useState(false),[message,setMessage]=useState(''),[modalError,setModalError]=useState('');
 const matches=players.filter(p=>p.name.toLowerCase().includes(search.trim().toLowerCase()));
 const notice=(value:string)=>{setMessage(value);window.setTimeout(()=>setMessage(''),4000)};
 return <>
  <KioskCheckin players={players} here={here} search={search} setSearch={setSearch}
   matches={matches} showAllPlayers={showAllPlayers} setShowAllPlayers={setShowAllPlayers}
   teamsReady={data?.teams.length??0} message={message}
   onToggleAttendance={id=>{if(!ready)return;void toggle(id).then(()=>{setSearch('');notice('Check-in updated.')}).catch(e=>notice((e as Error).message))}}
   onCreatePlayer={()=>{setModalError('');setCreating(true)}} onOpenDisplay={()=>goMode('tv')}
   onOpenScorekeeper={()=>goMode('scorekeeper')} onEnterOrganizer={()=>goMode('organizer')} onSwitchMode={()=>goMode('home')}/>
  {creating&&<PlayerModal player={null} initialName={search.trim()} error={modalError} onClose={()=>setCreating(false)}
   onSave={p=>{void register(p).then(()=>{setCreating(false);setSearch('');notice('You’re checked in!')})
    .catch(e=>setModalError((e as Error).message))}}/>}
  {error&&<div className="cloud-health cloud-health-error" role="alert">{error}</div>}
 </>;
}

function ProtectedTV(){
 const {data,error}=usePublicTV();
 const {here}=usePublicKiosk();
 return <>{data?<Display data={{...data,checkedInNames:here.map(p=>p.name),teams:data.teams.map(t=>({...t,players:t.players.filter(name=>here.some(p=>p.name===name))}))}}/>:<><ModeSwitch floating/><div className="scorekeeper-placeholder"><Monitor size={44}/><h2>TV display waiting</h2><p>{error||'Connecting to your group…'}</p></div></>}</>;
}

function LeaderGate({mode}:{mode:'organizer'|'scorekeeper'}){
 const [ready,setReady]=useState(false),[signedIn,setSignedIn]=useState(false);
 const [pin,setPin]=useState(''),[busy,setBusy]=useState(false),[error,setError]=useState('');
 useEffect(()=>onAuthStateChanged(firebaseAuth,user=>{
  setSignedIn(user?.email===leaderEmail(firebaseConfig.projectId));setReady(true);
 }),[]);
 const unlock=async(e:React.FormEvent)=>{
  e.preventDefault();setBusy(true);setError('');
  try{await enterLeaderMode(pin);setPin('')}
  catch(err){setError('Incorrect PIN or sign-in unavailable. '+((err as Error)?.message||''))}
  finally{setBusy(false)}
 };
 if(!ready)return <div className="scorekeeper-placeholder">Checking leader access…</div>;
 if(signedIn)return <App stateHook={useProtectedCloudState} protectedMode/>;
 return <div className="device-pairing-screen"><div className="device-pairing-card">
  <div className="eyebrow">VOLLEYBALL NIGHT</div><h1>{mode==='organizer'?'Organizer':'Scorekeeper'} access</h1>
  <p>Enter this group’s six-digit leader PIN. The group owner sets it with their Google account.</p>
  <form onSubmit={unlock} className="device-form"><label htmlFor="leader-pin">Leader PIN</label>
   <input id="leader-pin" autoFocus type="password" inputMode="numeric" pattern="[0-9]{6}"
    autoComplete="off" maxLength={6} value={pin} onChange={e=>setPin(e.target.value.replace(/\D/g,'').slice(0,6))}/>
   <button className="btn primary" disabled={busy||pin.length!==6} type="submit">{busy?'Checking PIN…':'Enter leader mode'}</button>
  </form>
  {error&&<p className="fb-error" role="alert">{error}</p>}
  <ModeSwitch/>
 </div></div>;
}

function GroupAppRoutes(){
 const {status,error}=useProtectionStatus();
 const mode=new URLSearchParams(location.search).get('mode');
 if(!activeGroup)return mode||new URLSearchParams(location.search).has('scorekeeper')||new URLSearchParams(location.search).has('display')||new URLSearchParams(location.search).has('publicTv')?<App/>:<ModeHome/>;
 if(status==='loading')return <div className="scorekeeper-placeholder">Connecting to your group…</div>;
 if(status==='error')return <div className="scorekeeper-placeholder"><h2>Group connection issue</h2><p>{error}</p></div>;
 if(mode==='owner-settings')return status==='protected'?<OwnerAccess protectedMode/>:<UiPinSettings/>;
 if(mode==='pin-settings')return status==='protected'?<ChangePin/>:<UiPinSettings/>;
 if(mode==='change-pin')return status==='protected'?<ChangePin/>:<UiPinSettings/>;
 if(status==='legacy')return mode||new URLSearchParams(location.search).has('scorekeeper')||new URLSearchParams(location.search).has('display')||new URLSearchParams(location.search).has('publicTv')?<App/>:<ModeHome/>;
 if(mode==='organizer'||mode==='scorekeeper')return <LeaderGate mode={mode}/>;
 if(mode==='tv'||new URLSearchParams(location.search).has('display')||new URLSearchParams(location.search).has('publicTv'))return <ProtectedTV/>;
 if(mode==='kiosk')return <ProtectedKiosk/>;
 return <ModeHome protectedMode/>;
}

function HubLegacyData(){
 const {state,status,error}=useCloudState();
 return <div className="hub-legacy-data"><h3>Original project archive</h3>
  <p>The central project no longer runs game night. This read-only summary lets you keep a backup of its earlier data.</p>
  {status==='connected'?<><div className="hub-legacy-stats"><span><strong>{state.players.length}</strong> player profiles</span><span><strong>{state.history.length}</strong> confirmed lineups</span></div>
   <button className="hub-owner-button" type="button" onClick={()=>exportState(state)}><Download size={17}/> Download original data</button></>
  :<p role="status">{status==='error'?error:'Connecting to the original project…'}</p>}
 </div>;
}



function InvalidGroupLink(){
 return <div className="group-setup-shell"><main className="group-setup-main"><div className="group-setup-card">
 <h1>That group link could not be opened</h1>
 <p>{groupLinkError}</p>
 <p>The app hasn't switched databases. You can paste the group config again or return to the original Volleyball Night.</p>
 <a className="btn primary" href={modeHref('setup')}>Set up a group</a>
 <button className="btn secondary" type="button" onClick={useOriginalGroup}>Use original Volleyball Night</button>
 </div></main></div>;
}
const params=new URLSearchParams(location.search);
const setupMode=params.get('mode');
if(isIndependentGroupSite&&['setup','groups','manual-setup','owner-settings','guide','admin'].includes(setupMode??''))
 location.replace(modeHref(setupMode as 'setup'|'groups'|'manual-setup'|'owner-settings'|'guide'|'admin'));
else
createRoot(document.getElementById('root')!).render(<React.StrictMode>{
 groupLinkError&&!['setup','manual-setup'].includes(params.get('mode')??'')?<InvalidGroupLink/>:
 params.get('mode')==='setup'?<GoogleSetupPilot/>:
 params.get('mode')==='groups'?<MyGroups/>:
 params.get('mode')==='manual-setup'?<GroupSetup/>:
 params.get('mode')==='guide'?<HowItWorks/>:
 params.get('mode')==='admin'?<AdminSettings ownerTools={<HubLegacyData/>}/>:
 isIndependentGroupSite?<GroupAppRoutes/>:
 params.has('g')&&activeGroup&&params.get('mode')==='owner-settings'?<GroupAppRoutes/>:
 params.has('g')&&activeGroup?<GroupSiteHandoff projectId={activeGroup.config.projectId} mode={params.get('mode')}/>:
 <MainLaunchpad/>
}</React.StrictMode>);

function RelationshipSettings({state,update}:{state:AppState;update:(fn:(s:AppState)=>void)=>unknown}){
 const [kind,setKind]=useState<'buddy'|'rival'>('buddy'),[name,setName]=useState(''),[permanent,setPermanent]=useState(false),[ids,setIds]=useState<string[]>([]),[editing,setEditing]=useState<string|null>(null),[search,setSearch]=useState(''),[error,setError]=useState('');
 const groups=(state.playerGroups??[]).filter(r=>!r.sessionId||r.sessionId===state.session.id);
 const clear=()=>{setEditing(null);setIds([]);setName('');setSearch('');setError('');setKind('buddy');setPermanent(false)};
 function save(e:React.FormEvent){e.preventDefault();if(ids.length<2){setError('Select at least two players.');return}const group:PlayerGroup={id:editing??uid(),kind,name:name.trim(),playerIds:ids,...(permanent?{}:{sessionId:state.session.id})};update(s=>{s.playerGroups=[...(s.playerGroups??[]).filter(r=>r.id!==group.id),group]});clear()}
 return <><div className="page-heading"><div><div className="eyebrow">ORGANIZER CONTROLS</div><h1>Buddies and Rivals</h1><p>Buddies stay together. Rivals spread evenly across teams. Only checked-in members affect generation. Manual moves are unrestricted.</p></div></div>
 <div className="panel"><h2>{editing?'Edit group':'Add a group'}</h2><form onSubmit={save}><div className="relationship-fields"><div className="field"><label htmlFor="relationship-kind">Type</label><select id="relationship-kind" value={kind} onChange={e=>{const k=e.target.value as 'buddy'|'rival';setKind(k);if(!editing)setPermanent(k==='rival')}}><option value="buddy">Buddies</option><option value="rival">Rivals</option></select></div><div className="field"><label htmlFor="relationship-name">Group name (optional)</label><input id="relationship-name" value={name} maxLength={60} onChange={e=>setName(e.target.value)}/></div><div className="field"><label htmlFor="relationship-duration">Duration</label><select id="relationship-duration" value={permanent?'saved':'tonight'} onChange={e=>setPermanent(e.target.value==='saved')}><option value="tonight">Tonight only</option><option value="saved">Keep for future nights</option></select></div></div><div className="field"><label htmlFor="relationship-search">Find players</label><input id="relationship-search" placeholder="Search all saved players" value={search} onChange={e=>setSearch(e.target.value)}/></div><p>{ids.length} selected</p><div className="relationship-players">{[...state.players].sort(byName).filter(p=>p.name.toLowerCase().includes(search.toLowerCase())).map(p=><label key={p.id}><input type="checkbox" checked={ids.includes(p.id)} onChange={e=>setIds(v=>e.target.checked?[...v,p.id]:v.filter(id=>id!==p.id))}/>{p.name}{state.session.checkedIn.includes(p.id)&&<small> · here</small>}</label>)}</div>{error&&<p role="alert">{error}</p>}<div className="actions-row">{editing&&<button type="button" className="btn secondary" onClick={clear}>Cancel edit</button>}<button className="btn primary" type="submit" disabled={ids.length<2}>{editing?'Save group':'Add group'}</button></div></form></div>
 <div className="panel"><h2>Active groups</h2><p>With more Rivals than teams, the generator distributes them as evenly as possible. Conflicting groups must be adjusted before generating.</p>{!groups.length&&<p className="live-roster-hint">No groups yet.</p>}{groups.map(r=><div className="relationship-group" key={r.id}><div><h3>{r.kind==='buddy'?'Buddies':'Rivals'}{r.name?` · ${r.name}`:''}</h3><small>{r.sessionId?'Tonight only':'Keep for future nights'}</small><p>{r.playerIds.map(id=>state.players.find(p=>p.id===id)?.name).filter(Boolean).join(', ')}</p></div><button className="btn secondary" onClick={()=>{setEditing(r.id);setKind(r.kind);setName(r.name);setIds(r.playerIds.filter(id=>state.players.some(p=>p.id===id)));setPermanent(!r.sessionId);setSearch('');setError('')}}>Edit</button><button className="icon-btn red" aria-label={`Remove ${r.name||r.kind} group`} onClick={()=>{update(s=>{s.playerGroups=(s.playerGroups??[]).filter(g=>g.id!==r.id)});if(editing===r.id)clear()}}><Trash2 size={18}/></button></div>)}</div></>;
}

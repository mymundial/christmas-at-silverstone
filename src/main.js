(() => {
  const app = document.getElementById('app');
  const toastEl = document.getElementById('toast');
  const STORAGE = 'silverstone-mc-pass2-v1';
  // Test stream for ELF FM. Replace with the production HTTPS stream when available.
  const ELF_STREAM_URL = 'https://streams.radiomast.io/ref-128k-mp3-stereo';
  const OVERRIDE_STORAGE = 'silverstone-mc-gps-overrides-v1';
  const OVERRIDE_MODE_STORAGE = 'silverstone-mc-gps-overrides-enabled-v1'; // legacy; no longer controls guest coordinates
  const LOCAL_TEST_MODE_STORAGE = 'silverstone-mc-local-test-mode-v1';
  const IS_ADMIN = window.location.pathname.replace(/\/+$/, '') === '/admin';
  if(IS_ADMIN){
    document.documentElement.classList.add('admin-mode');
    document.body.classList.add('admin-mode');
  }

  const CHECKPOINTS = [
    {id:'gantry', mc:'MC-00', location:'Entrance Gantry', name:'Scan QR', type:'qr', playable:false, core:false, geofence:false, routeEnabled:false, lat:52.0735668895174, lng:-1.0234212294205571},
    {id:'entry', mc:'MC-01', location:'National Link Road', name:'Circuit Link', type:'activation', playable:true, core:false, mission:'Circuit Link', geofence:true, lat:52.07317077672548, lng:-1.0116046670979981, detectionRadius:80, activationRadius:30},
    {id:'velocity', mc:'MC-02', location:'Wellington Straight', name:"Santa's Parc Fermé", type:'diagnostics', playable:true, core:true, mission:"Santa's Parc Fermé", lat:52.0757434, lng:-1.0162136, detectionRadius:150, activationRadius:35},
    {id:'luffield', mc:'MC-03', location:'Luffield', name:'Box, Box, Ho, Ho, Ho!', type:'commsrelay', playable:true, core:false, mission:'Box, Box, Ho, Ho, Ho!', routeEnabled:true, geofence:true, lat:52.0758530, lng:-1.0210327, detectionRadius:120, activationRadius:30},
    {id:'power', mc:'MC-04', location:'National Pit Straight', name:'Pit Lane Power-Up', type:'artifacts', playable:true, core:true, mission:'Pit Lane Power-Up', lat:52.07867166248026, lng:-1.0177768332976036, detectionRadius:150, activationRadius:35},
    {id:'spirit', mc:'MC-05', location:'Copse', name:'Christmas Spirit Charging Station', type:'spirit', playable:true, core:true, mission:'Christmas Spirit Charging Station', lat:52.0788183, lng:-1.0117331, detectionRadius:120, activationRadius:30},
    {id:'escapade', mc:'MC-06', location:'Escapade', name:'Reindeer Racing Line', type:'power', playable:true, core:true, mission:'Reindeer Racing Line', lat:52.0754084, lng:-1.0102863, detectionRadius:120, activationRadius:30},
    {id:'comet', mc:'MC-07', location:'Becketts', name:"Comet's Corner", type:'comet', playable:true, core:true, mission:"Comet's Corner", lat:52.0732088, lng:-1.0095778, detectionRadius:140, activationRadius:30},
    {id:'jingle', mc:'MC-08', location:'Hangar Straight', name:'Sleigh Speed Straight', type:'jingle', playable:true, core:true, mission:'Jingle Beams', lat:52.0688332, lng:-1.0120872, detectionRadius:150, activationRadius:35},
    {id:'lando', mc:'MC-09', location:'Stowe', name:"Lando's Landing Lights", type:'lando', playable:true, core:true, mission:"Lando's Landing Lights", lat:52.0635460, lng:-1.0179503, detectionRadius:120, activationRadius:30},
    {id:'aurora', mc:'MC-10', location:'Vale', name:'Aurora Apex', type:'aurora', playable:true, core:true, mission:'Aurora Apex', lat:52.0650227, lng:-1.0199547, detectionRadius:120, activationRadius:30},
    {id:'lapland', mc:'MC-11', location:'Hamilton Straight', name:'Lights Out & Sleigh Away', type:'lapland', playable:true, core:true, mission:'Lights Out & Sleigh Away', lat:52.0680184, lng:-1.0237876, detectionRadius:150, activationRadius:35},
    {id:'northern', mc:'MC-12', location:'Farm Curve', name:'North Pole Position', type:'northern', playable:true, core:true, mission:'North Pole Position', lat:52.0713034, lng:-1.0161998, detectionRadius:120, activationRadius:30}
  ];

  const ELF_RADIO_MISSION = {id:'elf-radio', mc:'COMMS', location:'RADIO', name:'ELF FM', type:'radio', playable:true, core:false, mission:'Tune In'};

  const ROUTE_START_INDEX = 1;
  // GPS reliability thresholds. Activation is deliberately stricter than
  // detection so a weak fix can reveal a checkpoint without unlocking it.
  const ACTIVATION_ACCURACY_MAX = 25;
  const DETECTION_ACCURACY_MAX = 100;
  const PASS_ACCURACY_MAX = 40;
  const NEXT_PASS_ACCURACY_MAX = 35;
  const PASS_DWELL_MS = 1200;
  const ACTIVATION_HITS_REQUIRED = 2;
  const ACTIVATION_DWELL_MS = 1200;
  const NEXT_PASS_DWELL_MS = 1800;

  // Completely separate local test profile. These coordinates are used only when
  // Culcheth Local Test is explicitly enabled in /admin. The canonical Silverstone
  // CHECKPOINTS above remain the sole master/on-circuit coordinate source.
  //
  // The local route follows the agreed walk from 428 Warrington Road, around the
  // Village Green via Lodge Drive and back down Common Lane. It is intentionally
  // a linear rehearsal route rather than a replacement georeference.
  const LOCAL_TEST_PRESET = Object.freeze({
    id:'culcheth-loop',
    name:'Culcheth Local Test',
    detectionRadius:45,
    activationRadius:20,
    checkpointIds:Object.freeze(['entry','velocity','luffield','power','spirit','escapade','comet','jingle','lando','aurora','lapland','northern']),
    points:Object.freeze({
      entry:Object.freeze({lat:53.45296100,lng:-2.51642300,label:'428 Warrington Road'}),
      velocity:Object.freeze({lat:53.45293000,lng:-2.51830000,label:'Lower east side · Village Green'}),
      luffield:Object.freeze({lat:53.45332000,lng:-2.51800000,label:'East side · Village Green'}),
      power:Object.freeze({lat:53.45373700,lng:-2.51793800,label:'26 Lodge Drive / east end'}),
      spirit:Object.freeze({lat:53.45376100,lng:-2.51867700,label:'Mid Lodge Drive'}),
      escapade:Object.freeze({lat:53.45376700,lng:-2.51941500,label:'1 Kirkby Road / Lodge Drive'}),
      comet:Object.freeze({lat:53.45379000,lng:-2.52096000,label:'West Lodge Drive / bakery side'}),
      jingle:Object.freeze({lat:53.45345000,lng:-2.52145000,label:'Upper Jackson Avenue'}),
      lando:Object.freeze({lat:53.45303600,lng:-2.52158900,label:'31 Common Lane / Jackson Avenue'}),
      aurora:Object.freeze({lat:53.45266492,lng:-2.52089185,label:'CPS Centre'}),
      lapland:Object.freeze({lat:53.45212000,lng:-2.51977000,label:'Common Lane bend / red-pin area'}),
      northern:Object.freeze({lat:53.45253000,lng:-2.51842100,label:'Culcheth Library / cycle shop area'})
    })
  });

  function isRouteCheckpoint(cp){ return !!cp && cp.routeEnabled!==false; }
  function normaliseRouteIndex(index){
    let i=Math.max(ROUTE_START_INDEX,Number.isFinite(Number(index))?Number(index):ROUTE_START_INDEX);
    while(i<CHECKPOINTS.length&&!isRouteCheckpoint(CHECKPOINTS[i])) i++;
    return i;
  }
  function nextRouteIndex(index){ return normaliseRouteIndex(Number(index)+1); }
  function nextRouteCheckpoint(index){ const i=nextRouteIndex(index); return CHECKPOINTS[i]||null; }
  function normaliseProgressRouteIndex(index,completed=[]){
    let i=normaliseRouteIndex(index);
    const done=new Set(Array.isArray(completed)?completed:[]);
    while(i<CHECKPOINTS.length&&done.has(CHECKPOINTS[i]?.id)) i=nextRouteIndex(i);
    return i;
  }

  const OPENING_MESSAGE = {
    sender:'MISSION CONTROL',
    title:"CHRISTMAS NEEDS YOU!",
    body:"Santa's sleigh has lost its Christmas magic and he's had to make an emergency pit stop at Silverstone! We need your help to get him flying again. Ready, Pit Crew?"
  };

  const COMPLETION_MESSAGES = {
    entry:{sender:'MISSION CONTROL',title:"WE'RE CONNECTED!",body:"Great work, Pit Crew! We're connected to the circuit and ready to borrow some of Silverstone's racing magic to fix Santa's sleigh."},
    velocity:{sender:'ENGINEERING',title:"SAFETY CHECK PASSED!",body:"Every part has been scanned and signed off. On to the next stop!"},
    luffield:{sender:'COMMUNICATIONS',title:"LOUD AND CLEAR!",body:"Box, box, Santa! Ho, ho, ho, I can hear you, Pit Crew! Thank you for fixing my radio."},
    power:{sender:'ENGINEERING',title:"WE'VE GOT THE POWER!",body:"Brilliant work, Pit Crew! With a little help from our friends the Care Bears, we've got the sleigh's power working again."},
    spirit:{sender:'MISSION CONTROL',title:"FULL OF CHRISTMAS SPIRIT!",body:"You've filled the sleigh with Christmas spirit! The batteries are charged and there's enough festive magic to keep Santa going."},
    escapade:{sender:'PROPULSION SYSTEM',title:"RUDOLPH IS RARING TO GO!",body:"Ho, ho, ho! The reindeer have got their racing legs back. I think they're rather enjoying their visit to Silverstone!"},
    comet:{sender:'CONTROL SYSTEM',title:"CORNERING LIKE A CHAMPION!",body:"The sleigh's steering is working beautifully. Santa will be swooping around rooftops like a racing driver in no time!"},
    jingle:{sender:'GUIDANCE SYSTEM',title:"NOW THAT'S SLEIGH SPEED!",body:"Ho, ho, ho! You've got my sleigh flying straight and true again. I might even give the racing drivers a run for their money!"},
    lando:{sender:'RESPONSE SYSTEM',title:"READY FOR A PERFECT LANDING!",body:"Lightning-fast reactions, Pit Crew! Thanks to you, Santa's sleigh can react in time for those tricky rooftop landings."},
    aurora:{sender:'NAVIGATION',title:"NEXT STOP, THE NORTH POLE!",body:"You've found my way home! Mrs Claus will be pleased. I just hope she's kept the mince pies warm for me."},
    lapland:{sender:'MISSION CONTROL',title:"ALL SYSTEMS GO!",body:"Every check is complete and the sleigh is ready for take-off. What a fantastic job, Pit Crew! Just one last mission to go."},
    northern:{sender:'MISSION CONTROL',title:"CHRISTMAS IS SAVED!",body:"Ho, ho, ho! Every bit of my sleigh is fixed and the reindeer are raring to go. Thank you for being the best Pit Crew ever. I won't forget it!"}
  };

  const SLEIGH_STAGES = [
    {stage:1,trigger:null,name:'Grounded',asset:'./assets/sleigh-stage-1.webp',milestone:'Initial State',next:'Power Pulse',copy:'Santa-1 remains grounded while Mission Control restores the systems needed to begin the physical rebuild.'},
    {stage:2,trigger:'power',name:'Power Restored',asset:'./assets/sleigh-stage-2.webp',milestone:'Power Pulse',next:'Jingle Beams',copy:'Power Pulse has stabilised the recovered energy. Santa-1 is now visibly rebuilding as the remaining flight systems come back online.'},
    {stage:3,trigger:'jingle',name:'Guidance Restored',asset:'./assets/sleigh-stage-3.webp',milestone:'Jingle Beams',next:'Aurora Apex',copy:'Jingle Beams has restored guidance. The sleigh rebuild has advanced and Santa-1 is now waiting for a confirmed navigation route.'},
    {stage:4,trigger:'aurora',name:'Ready for Launch Clearance',asset:'./assets/sleigh-stage-4.webp',milestone:'Aurora Apex',next:'Lapland Launch',copy:'Aurora Apex has restored navigation and confirmed the route home. Santa-1 is rebuilt and ready for final launch clearance.'},
    {stage:5,trigger:'lapland',name:'Launch Cleared',asset:'./assets/sleigh-stage-5.webp',milestone:'Lapland Launch',next:'Northern Flight',copy:'Final launch verification is complete. Santa-1 is cleared for departure and awaiting the Northern Flight authorisation.'}
  ];

  const defaults = {
    onboarded:false,
    audio:true,
    mode:'live',
    nav:'radar',
    completed:[],
    available:[],
    routeIndex:ROUTE_START_INDEX,
    targetVisible:false,
    targetInRange:false,
    distance:null,
    bearing:0,
    gpsAccuracy:null,
    gpsCondition:'WAITING',
    gpsEnabled:true,
    missionOpen:null,
    missionReturnNav:'radar',
    elfUnlocked:false,
    elfAudioOn:false,
    elfPromptSeen:false,
    pitCrewConfirmed:false,
    pitCrewPlayers:1,
    missionPlayerTurn:1,
    missionPlayerTurnId:null,
    lastMessage:'SEARCHING FOR RECOVERY SIGNALS',
    bootDone:'brief',
    messages:[],
    messageSeq:0,
    messageAlert:false,
    demoRouteDistance:null,
    routeRevision:5
  };

  let state = load();
  let overrides = loadOverrides();
  let localTestEnabled = loadLocalTestMode();
  let cleanupMission = null;
  let audioCtx = null;
  let noiseNode = null;
  let noiseGain = null;
  let elfAudioEl = null;
  let elfTunerPreviewActive = false;
  let santaCommsEl = null;
  let santaTransmissionCleanup = null;
  let gpsWatchId = null;
  let adminWatchId = null;
  let lastGps = null;
  let activationHits = 0;
  let activationSince = null;
  let outsideSince = null;
  let nextPassSince = null;
  let inRangeLatched = false;
  let demoTimer = null;
  let demoInterval = null;
  let demoTrackPosition = null;
  let demoTrackDistance = null;
  let demoHoldUntil = 0;

  function load(){
    try {
      const parsed=JSON.parse(localStorage.getItem(STORAGE)||'{}');
      const oldCompleted=Array.isArray(parsed.completed)?parsed.completed:[];
      const oldAvailable=Array.isArray(parsed.available)?parsed.available:[];
      const completed=[...new Set(oldCompleted.map(id=>id==='elf'?'luffield':id))];
      const available=[...new Set(oldAvailable.map(id=>id==='elf'?'luffield':id))];
      // Strip legacy MC-03 messages from the old ELF FM checkpoint implementation,
      // then refresh persisted feed copy from the current canonical scripts.
      const messages=(Array.isArray(parsed.messages)?parsed.messages:[])
        .filter(m=>m?.checkpointId!=='elf'&&!String(m?.key||'').includes(':elf')&&!String(m?.key||'').startsWith('missed:'))
        .map(m=>{
          if(m?.key==='opening') return {...m,...OPENING_MESSAGE};
          const key=String(m?.key||'');
          if(key.startsWith('complete:')){
            const script=COMPLETION_MESSAGES[key.slice('complete:'.length)];
            if(script) return {...m,...script};
          }
          return m;
        });
      let routeIndex=normaliseProgressRouteIndex(parsed.routeIndex??ROUTE_START_INDEX,completed);
      // Restore MC-03 for older sessions that skipped the temporarily removed route slot.
      if((Number(parsed.routeRevision)||1)<2 && routeIndex>3 && !completed.includes('luffield')) routeIndex=3;
      const liveMode=parsed.mode==='live';
      return {
        ...defaults,
        ...parsed,
        // Retire the old splash/scan entry for incomplete onboarding only.
        bootDone:(!parsed.onboarded && (parsed.bootDone==='location-finding'||parsed.bootDone==='location-result'))?'location':(!parsed.onboarded && (parsed.bootDone===false || parsed.bootDone==='mc00-live' || parsed.bootDone==null))?'brief':(parsed.bootDone??defaults.bootDone),
        completed,
        available,
        messages,
        messageAlert:Boolean(parsed.messageAlert)&&messages.some(m=>!m.read),
        routeIndex,
        routeRevision:5,
        missionOpen:parsed.missionOpen==='entry'?null:(parsed.missionOpen||null),
        elfUnlocked:Boolean(parsed.elfUnlocked),
        elfAudioOn:false,
        elfPromptSeen:Boolean(parsed.elfPromptSeen),
        // Existing completed sessions stay completed; new onboarding reaches Step 4.
        pitCrewConfirmed:parsed.pitCrewConfirmed===undefined?Boolean(parsed.elfPromptSeen):Boolean(parsed.pitCrewConfirmed),
        pitCrewPlayers:Number.isInteger(parsed.pitCrewPlayers)?Math.max(1,Math.min(4,parsed.pitCrewPlayers)):1,
        missionPlayerTurn:Number.isInteger(parsed.missionPlayerTurn)?Math.max(1,Math.min(4,parsed.missionPlayerTurn)):1,
        missionPlayerTurnId:typeof parsed.missionPlayerTurnId==='string'?parsed.missionPlayerTurnId:null,
        // Never trust a persisted in-range lock after a refresh. Live GPS must
        // revalidate the checkpoint before a mission can be opened again.
        targetInRange:liveMode?false:Boolean(parsed.targetInRange),
        targetVisible:liveMode?false:Boolean(parsed.targetVisible),
        distance:liveMode?null:(Number.isFinite(parsed.distance)?parsed.distance:null),
        gpsAccuracy:liveMode?null:(Number.isFinite(parsed.gpsAccuracy)?parsed.gpsAccuracy:null),
        gpsCondition:liveMode?(parsed.gpsEnabled===false?'OFF':'WAITING'):(parsed.gpsCondition||defaults.gpsCondition),
        gpsEnabled:parsed.gpsEnabled!==undefined?Boolean(parsed.gpsEnabled):liveMode,
        demoRouteDistance:parsed.mode==='demo'&&parsed.demoRouteDistance!==null&&parsed.demoRouteDistance!==undefined&&Number.isFinite(Number(parsed.demoRouteDistance))?Number(parsed.demoRouteDistance):null
      };
    } catch { return {...defaults}; }
  }
  function save(){ localStorage.setItem(STORAGE, JSON.stringify(state)); }
  function unreadCount(){ return state.messages.filter(m=>!m.read).length; }
  function formatMessageTime(timestamp){
    try{return new Date(timestamp).toLocaleTimeString([], {hour:'2-digit',minute:'2-digit'});}catch{return '';}
  }
  function addMessage(key,sender,title,body,checkpointId=null){
    if(!key||state.messages.some(m=>m.key===key)) return false;
    const seq=(Number(state.messageSeq)||0)+1;
    const message={id:`MSG-${String(seq).padStart(3,'0')}`,seq,key,sender,title,body,checkpointId,timestamp:Date.now(),read:false};
    state.messageSeq=seq;
    state.messages=[...state.messages,message];
    state.messageAlert=true;
    save();
    if(!IS_ADMIN&&state.nav==='radar'&&!state.missionOpen) updateRadarLive();
    return true;
  }
  function ensureOpeningMessage(){
    if(!state.onboarded) return;
    addMessage('opening',OPENING_MESSAGE.sender,OPENING_MESSAGE.title,OPENING_MESSAGE.body,'MC-00');
  }
  function markAllMessagesRead(){
    if(!state.messages.some(m=>!m.read)){state.messageAlert=false;save();return;}
    state.messages=state.messages.map(m=>({...m,read:true}));
    state.messageAlert=false;save();
  }
  function dismissMessageAlert(){ state.messageAlert=false;save();updateRadarLive(); }
  function updateCommsBadge(){
    const ico=document.querySelector('[data-nav="comms"] .ico'); if(!ico) return;
    ico.querySelector('.nav-badge')?.remove();

  }
  function checkpointCompletionMessage(id){
    const script=COMPLETION_MESSAGES[id]; if(!script) return;
    addMessage(`complete:${id}`,script.sender,script.title,script.body,id);
  }
  function getElfAudio(){
    if(!ELF_STREAM_URL) return null;
    if(!elfAudioEl){
      elfAudioEl=new Audio(ELF_STREAM_URL);
      elfAudioEl.preload='none';
      elfAudioEl.addEventListener('ended',()=>{state.elfAudioOn=false;save();updateElfRadioUI();});
      elfAudioEl.addEventListener('error',()=>{state.elfAudioOn=false;save();updateElfRadioUI();toast('ELF FM stream unavailable.');});
    }
    return elfAudioEl;
  }
  function updateElfRadioUI(){
    const btn=document.getElementById('elfAudioToggle'); if(!btn) return;
    btn.classList.toggle('on',state.elfAudioOn);btn.classList.toggle('off',!state.elfAudioOn);
    btn.setAttribute('aria-pressed',state.elfAudioOn?'true':'false');
    btn.setAttribute('aria-label',`Radio ${state.elfAudioOn?'on':'off'}`);
  }
  async function toggleElfAudio(){
    if(!state.elfUnlocked) return;
    if(!ELF_STREAM_URL){toast('ELF FM live stream is not connected yet.');return;}
    const audio=getElfAudio();if(!audio)return;
    audio.volume=1;
    if(state.elfAudioOn){audio.pause();try{audio.load();}catch{}state.elfAudioOn=false;save();updateElfRadioUI();return;}
    try{await audio.play();state.elfAudioOn=true;save();updateElfRadioUI();}
    catch{state.elfAudioOn=false;save();updateElfRadioUI();toast('Tap again to enable ELF FM audio.');}
  }
  async function startElfTunerPreview(){
    const audio=getElfAudio(); if(!audio) return false;
    try{
      audio.volume=.02;
      if(audio.paused) await audio.play();
      elfTunerPreviewActive=true;
      return true;
    }catch{
      elfTunerPreviewActive=false;
      return false;
    }
  }
  function setElfTunerPreview(delta){
    if(!elfTunerPreviewActive||!elfAudioEl) return;
    const clarity=Math.max(0,Math.min(1,1-(delta/1.1)));
    elfAudioEl.volume=Math.min(.9,.02+Math.pow(clarity,1.7)*.86);
  }
  function stopElfTunerPreview(){
    if(!elfTunerPreviewActive) return;
    try{elfAudioEl?.pause();if(elfAudioEl){elfAudioEl.volume=1;elfAudioEl.load();}}catch{}
    elfTunerPreviewActive=false;
  }
  function getSantaCommsAudio(){
    if(!santaCommsEl){
      santaCommsEl=new Audio('./assets/santa-comms-radio.mp3');
      santaCommsEl.preload='auto';
    }
    return santaCommsEl;
  }
  function rampElementVolume(el,to,duration=350){
    if(!el) return ()=>{};
    const from=Number.isFinite(el.volume)?el.volume:1;
    const start=performance.now();let raf=0;
    const step=now=>{const p=Math.min(1,(now-start)/duration);el.volume=from+(to-from)*p;if(p<1)raf=requestAnimationFrame(step);};
    raf=requestAnimationFrame(step);
    return ()=>cancelAnimationFrame(raf);
  }
  let missionAudioRadioOwner=null;
  let missionAudioRadioWasPlaying=false;
  let missionAudioRadioRestoreVolume=1;
  let missionAudioRadioFadeCancel=()=>{};
  function ensureElfRadioPlayback(targetVolume=1,duration=520){
    if(!elfAudioEl||!state.elfAudioOn) return false;
    const audio=elfAudioEl;
    const target=Math.max(.01,Math.min(1,Number.isFinite(targetVolume)?targetVolume:1));
    const restore=()=>{
      missionAudioRadioFadeCancel();
      missionAudioRadioFadeCancel=()=>{};
      // Always restart the fade from silence. This makes recovery deterministic
      // if a mobile browser suspended the stream while it was at zero volume.
      audio.volume=0;
      missionAudioRadioFadeCancel=rampElementVolume(audio,target,duration);
    };
    if(audio.paused){
      try{
        const play=audio.play();
        if(play&&typeof play.then==='function'){play.then(restore).catch(()=>{});}
        else restore();
      }catch{}
    } else restore();
    return true;
  }
  function beginMissionAudioRadioOverride(owner){
    if(!owner||!state.audio) return false;
    const audio=elfAudioEl;
    if(missionAudioRadioOwner===owner) return missionAudioRadioWasPlaying;
    missionAudioRadioFadeCancel();
    missionAudioRadioFadeCancel=()=>{};
    missionAudioRadioOwner=owner;
    missionAudioRadioWasPlaying=Boolean(audio&&state.elfAudioOn&&!audio.paused);
    missionAudioRadioRestoreVolume=missionAudioRadioWasPlaying?Math.max(.01,audio.volume||1):1;
    if(missionAudioRadioWasPlaying){
      // Mission bedding always has priority over ELF FM. Keep the stream alive
      // at silence so it can fade back in seamlessly when mission audio ends.
      missionAudioRadioFadeCancel=rampElementVolume(audio,0,220);
    }
    return missionAudioRadioWasPlaying;
  }
  function endMissionAudioRadioOverride(owner){
    if(!owner||missionAudioRadioOwner!==owner) return;
    const shouldRestore=missionAudioRadioWasPlaying;
    const restoreVolume=missionAudioRadioRestoreVolume;
    missionAudioRadioFadeCancel();
    missionAudioRadioFadeCancel=()=>{};
    missionAudioRadioOwner=null;
    missionAudioRadioWasPlaying=false;
    missionAudioRadioRestoreVolume=1;
    if(!shouldRestore||!elfAudioEl||!state.elfAudioOn) return;
    ensureElfRadioPlayback(restoreVolume,520);
  }
  function stopSantaTransmission(restoreRadio=true){
    try{santaTransmissionCleanup?.();}catch{}
    santaTransmissionCleanup=null;
    if(santaCommsEl){try{stopNarrativeVoice(santaCommsEl);santaCommsEl.currentTime=0;}catch{}}
    stopStatic();
    if(restoreRadio&&elfAudioEl&&state.elfAudioOn){rampElementVolume(elfAudioEl,1,320);}
  }
  function loadOverrides(){
    try { return JSON.parse(localStorage.getItem(OVERRIDE_STORAGE)||'{}') || {}; }
    catch { return {}; }
  }
  function saveOverrides(){ localStorage.setItem(OVERRIDE_STORAGE, JSON.stringify(overrides)); }
  function loadLocalTestMode(){
    try { return localStorage.getItem(LOCAL_TEST_MODE_STORAGE)==='1'; }
    catch { return false; }
  }
  function saveLocalTestMode(){
    try { localStorage.setItem(LOCAL_TEST_MODE_STORAGE,localTestEnabled?'1':'0'); }catch{}
  }
  function set(patch, rerender=true){ state={...state,...patch}; save(); if(rerender) render(); }
  function recovery(){
    const restorationMissions=['entry','velocity','luffield','power','spirit','escapade','comet','jingle','lando','aurora'];
    const restored=restorationMissions.reduce((total,id)=>total+(state.completed.includes(id)?1:0),0);
    return Math.min(100,restored*10);
  }
  function sleighStage(){
    for(let i=SLEIGH_STAGES.length-1;i>=1;i--){
      const trigger=SLEIGH_STAGES[i].trigger;
      if(trigger&&state.completed.includes(trigger)) return SLEIGH_STAGES[i];
    }
    return SLEIGH_STAGES[0];
  }
  function current(){
    const i=normaliseProgressRouteIndex(state.routeIndex,state.completed);
    if(i!==state.routeIndex){state.routeIndex=i;save();}
    return CHECKPOINTS[i] || null;
  }
  function activeConfig(cp){
    if(!cp) return null;
    const localPoint=localTestEnabled&&(IS_ADMIN||state.mode==='live')?LOCAL_TEST_PRESET.points?.[cp.id]:null;
    if(localPoint){
      return {
        ...cp,
        lat:Number(localPoint.lat),
        lng:Number(localPoint.lng),
        detectionRadius:Number(localPoint.detectionRadius)||LOCAL_TEST_PRESET.detectionRadius,
        activationRadius:Number(localPoint.activationRadius)||LOCAL_TEST_PRESET.activationRadius,
        localLabel:localPoint.label||cp.location,
        source:'CULCHETH LOCAL TEST'
      };
    }
    return {...cp,source:'MASTER'};
  }
  function checkpointIndex(id){ return CHECKPOINTS.findIndex(c=>c.id===id); }
  function toast(msg){ if(!toastEl) return; toastEl.textContent=msg; toastEl.classList.add('show'); setTimeout(()=>toastEl.classList.remove('show'),1800); }
  function haptic(pattern=30){ try{navigator.vibrate?.(pattern)}catch{} }
  function ensureAudio(narrative=false){
    if(!state.audio&&!narrative) return null;
    if(!audioCtx){const AudioContextClass=window.AudioContext||window.webkitAudioContext;if(!AudioContextClass)return null;audioCtx=new AudioContextClass();}
    if(audioCtx.state==='suspended'||audioCtx.state==='interrupted') audioCtx.resume().catch(()=>{});
    return audioCtx;
  }
  function ping(freq=660,dur=.08,vol=.035){
    const ctx=ensureAudio(); if(!ctx) return;
    const o=ctx.createOscillator(), g=ctx.createGain();
    o.type='sine';o.frequency.value=freq;g.gain.value=vol*.3;o.connect(g).connect(ctx.destination);o.start();g.gain.exponentialRampToValueAtTime(.0001,ctx.currentTime+dur);o.stop(ctx.currentTime+dur);return ()=>{try{o.stop();}catch{}};
  }
  function startStatic(level=.08,narrative=false){
    stopStatic(); const ctx=ensureAudio(narrative); if(!ctx) return;
    const buffer=ctx.createBuffer(1,ctx.sampleRate*2,ctx.sampleRate); const data=buffer.getChannelData(0);
    for(let i=0;i<data.length;i++) data[i]=Math.random()*2-1;
    narrativeStaticActive=narrative;
    noiseNode=ctx.createBufferSource(); noiseGain=ctx.createGain(); noiseGain.gain.value=level*.3;
    const filter=ctx.createBiquadFilter(); filter.type='bandpass';filter.frequency.value=1900;filter.Q.value=.65;
    noiseNode.buffer=buffer;noiseNode.loop=true;noiseNode.connect(filter).connect(noiseGain).connect(ctx.destination);noiseNode.start();
  }
  function setStatic(level){ if(noiseGain && audioCtx) noiseGain.gain.setTargetAtTime(level*.3,audioCtx.currentTime,.05); }
  let narrativeStaticActive=false;
  function stopStatic(){ try{noiseNode?.stop()}catch{} noiseNode=null;noiseGain=null;narrativeStaticActive=false; }
  // Only the three voice clips may use this path. No muted media priming.
  const narrativeBuffers=new Map(), narrativeRuns=new WeakMap();
  function prepareNarrativeVoice(el){
    if(state.audio||!el||!audioCtx)return;
    const url=el.src;
    if(!narrativeBuffers.has(url)){
      const ctx=audioCtx;
      const job=fetch(url).then(r=>{if(!r.ok)throw Error('Voice download failed');return r.arrayBuffer();})
        .then(bytes=>ctx.decodeAudioData(bytes)).catch(()=>{narrativeBuffers.delete(url);return null;});
      narrativeBuffers.set(url,job);
    }
  }
  function stopNarrativeVoice(el){
    if(!el)return;
    const run=narrativeRuns.get(el);narrativeRuns.delete(el);
    if(run?.source){run.source.onended=null;try{run.source.stop();}catch{}try{run.source.disconnect();run.gain.disconnect();}catch{}}
    el.pause();
  }
  function playNarrativeVoice(el){
    stopNarrativeVoice(el);
    if(state.audio)return el.play();
    const ctx=ensureAudio(true);
    if(!ctx)return el.play();
    prepareNarrativeVoice(el);
    const run={source:null,gain:null};narrativeRuns.set(el,run);
    return Promise.resolve(narrativeBuffers.get(el.src)).then(buffer=>{
      if(narrativeRuns.get(el)!==run)return;
      if(!buffer||ctx.state!=='running')return el.play();
      const source=ctx.createBufferSource(),gain=ctx.createGain();
      run.source=source;run.gain=gain;source.buffer=buffer;gain.gain.value=el.volume;
      source.connect(gain).connect(ctx.destination);
      source.onended=()=>{if(narrativeRuns.get(el)!==run)return;narrativeRuns.delete(el);source.disconnect();gain.disconnect();el.onended?.();};
      source.start();
    });
  }
  // One music channel for the whole guest experience. Add approved tracks here.
  // These radii never participate in checkpoint detection or mission unlocking.
  const MUSIC_LOCAL_TEST_RADIUS=120;
  const MUSIC_ROUTE_WIDTH=25;
  const MUSIC_ROUTE_BUFFER=10;
  const MUSIC_PRELOAD_AHEAD=150; // metres along the existing route, not a gameplay radius
  const MUSIC_STATIC_SECONDS=.43;
  const MUSIC_DUCK_FACTOR=.25;
  const MUSIC_DUCK_SECONDS=.2;
  const MUSIC_RECOVERY_SECONDS=.5;
  const MUSIC_TRACKS=Object.freeze({
    background:{src:'./assets/christmas-game-loop.mp3',volume:.25},
    entry:{src:'./assets/installation-music-entry.mp3',volume:.25},
    velocity:{src:'./assets/installation-music-velocity.mp3',volume:.25},
    power:{src:'./assets/installation-music-power.mp3',volume:.25},
    spirit:{src:'./assets/installation-music-spirit.mp3',volume:.25},
    escapade:{src:'./assets/installation-music-escapade.mp3',volume:.25},
    comet:{src:'./assets/installation-music-comet.mp3',volume:.25},
    jingle:{src:'./assets/installation-music-jingle.mp3',volume:.25},
    lando:{src:'./assets/installation-music-lando.mp3',volume:.25},
    aurora:{src:'./assets/installation-music-aurora.mp3',volume:.25},
    lapland:{src:'./assets/installation-music-lapland.mp3',volume:.25}
  });
  // Surveyed installation boundaries; project onto the existing GP centreline.
  // MC-03 and MC-12 intentionally use the background soundtrack.
  const MUSIC_ROUTE_POINTS=Object.freeze([
    ['entry',[52.0731311,-1.0115753],[52.0755370,-1.0158269]],
    ['velocity',[52.0755370,-1.0158269],[52.0771049,-1.0188243]],
    ['power',[52.0786293,-1.0182244],[52.0788632,-1.0145091]],
    ['spirit',[52.0789306,-1.0121329],[52.0770991,-1.0105233]],
    ['escapade',[52.0756785,-1.0102848],[52.0749385,-1.0102484]],
    ['comet',[52.0734786,-1.0095068],[52.0707428,-1.0093524]],
    ['jingle',[52.0690933,-1.0117936],[52.0647838,-1.0155490]],
    ['lando',[52.0635055,-1.0175048],[52.0637638,-1.0187287]],
    ['aurora',[52.0648211,-1.0196611],[52.0661934,-1.0224103]],
    ['lapland',[52.0677497,-1.0240602],[52.0710038,-1.0200252]],
    ['northern',[52.0712052,-1.0166073],[52.0724566,-1.0130673]]
  ]);
  let musicRoute=null,musicRouteFix=null,musicRoutePending=null,musicRouteFinished=false;
  function installationMusicRoute(){
    if(musicRoute)return musicRoute;
    const origin=projectGeoToRoute(...MUSIC_ROUTE_POINTS[0][1]).distance;
    const zones=MUSIC_ROUTE_POINTS.map(([id,a,b])=>({id,start:forwardRouteDistance(origin,projectGeoToRoute(...a).distance),end:forwardRouteDistance(origin,projectGeoToRoute(...b).distance)}));
    return musicRoute={origin,zones,finish:zones[zones.length-1].end};
  }
  function routeMusicCandidate(fix,now){
    const route=installationMusicRoute(),p=projectGeoToRoute(fix.lat,fix.lng);
    if(!p||p.offTrackDistance>MUSIC_ROUTE_WIDTH){
      // Keep history briefly to reject jumps onto neighbouring sections.
      if(musicRouteFix&&now-musicRouteFix.time>15000){musicRouteFix=null;musicRoutePending=null;}
      return null;
    }
    let d=forwardRouteDistance(route.origin,p.distance);
    // Treat the metres immediately before Circuit Link as negative, not as a completed lap.
    if(d>SILVERSTONE_ROUTE_LENGTH-60)d-=SILVERSTONE_ROUTE_LENGTH;
    if(musicRouteFix){
      const dt=Math.max(0,(now-musicRouteFix.time)/1000);
      const delta=d-musicRouteFix.d;
      if(dt<15&&(delta < -35 || delta > Math.max(75,dt*20+35))){
        // Do not switch to a distant lap section on one GPS jump. Re-anchor only
        // after sustained consistent fixes (also supports joining/reacquisition).
        if(!musicRoutePending||Math.abs(d-musicRoutePending.d)>60){musicRoutePending={d,first:d,time:now,hits:1};return null;}
        musicRoutePending.hits++;musicRoutePending.d=d;
        // A stationary cluster on a distant section is not enough evidence to
        // switch routes. Require forward movement as well as repeated fixes.
        if(musicRoutePending.hits<3||now-musicRoutePending.time<4000||d-musicRoutePending.first<10)return null;
      }
    }
    musicRoutePending=null;musicRouteFix={d,time:now};
    if(d>=route.finish&&d<route.finish+100)musicRouteFinished=true;
    if(musicRouteFinished)return null;
    for(const z of route.zones){
      if(!MUSIC_TRACKS[z.id])continue;
      // Circuit Link begins at its surveyed start and hands directly to Parc Fermé.
      const start=z.id==='entry'||z.id==='velocity'?z.start:z.start-MUSIC_ROUTE_BUFFER;
      const end=z.id==='entry'?z.end:z.end+MUSIC_ROUTE_BUFFER;
      if(d>=start&&d<end)return z.id;
    }
    return null;
  }
  let musicCurrent=null,musicRequested=null,musicVersion=0;
  let musicZone=null;
  let musicActive=null,musicIncoming=null;
  const musicDecks=[];
  let musicStatic=null,musicSwitchTimer=0;
  let musicCandidate=null,musicCandidateSince=0,musicCandidateHits=0,musicLastFixTimestamp=null;
  let musicParty=false;
  const musicNarrativeLocks=new Set();

  function musicHasConsent(){return !IS_ADMIN&&state.audio&&(state.elfPromptSeen||state.elfUnlocked);}
  function musicTrackVolume(id){return MUSIC_TRACKS[id]?.volume??.25;}
  function musicTargetVolume(id){return musicTrackVolume(id)*(musicNarrativeLocks.size?MUSIC_DUCK_FACTOR:1);}
  function musicDesired(){
    if(!musicHasConsent())return null;
    if(state.mode!=='live'||state.gpsEnabled===false)return MUSIC_TRACKS[state.missionOpen]?state.missionOpen:'background';
    return musicZone&&MUSIC_TRACKS[musicZone]?musicZone:'background';
  }
  function updateInstallationMusicZone(fix){
    if(IS_ADMIN||state.mode!=='live'||state.gpsEnabled===false)return;
    if(!fix||!Number.isFinite(fix.lat)||!Number.isFinite(fix.lng)||!Number.isFinite(Number(fix.accuracy))||Number(fix.accuracy)>40)return;
    // A forced reprocessing of the last GPS reading is not a new fix.
    if(Number.isFinite(fix.timestamp)){if(fix.timestamp===musicLastFixTimestamp)return;musicLastFixTimestamp=fix.timestamp;}
    const now=Date.now();
    let next=null;
    if(localTestEnabled){
      // Preserve the separate Culcheth rehearsal profile.
      let nearestDistance=Infinity,insideCurrent=false;
      for(const cp of CHECKPOINTS){
        if(!MUSIC_TRACKS[cp.id])continue;
        const cfg=activeConfig(cp);if(!cfg||cfg.geofence===false||cfg.source==='MASTER')continue;
        const d=distanceMetres(fix.lat,fix.lng,cfg.lat,cfg.lng);
        if(cp.id===musicZone&&d<=MUSIC_LOCAL_TEST_RADIUS)insideCurrent=true;
        if(d<=MUSIC_LOCAL_TEST_RADIUS&&d<nearestDistance){next=cp.id;nearestDistance=d;}
      }
      if(insideCurrent)next=musicZone;
    }else next=routeMusicCandidate(fix,now);
    if(next===musicZone){musicCandidate=null;musicCandidateSince=0;musicCandidateHits=0;nextMusicPreload();return;}
    if(next!==musicCandidate||!musicCandidateSince){musicCandidate=next;musicCandidateSince=now;musicCandidateHits=1;return;}
    musicCandidateHits++;
    if(musicCandidateHits>=2&&now-musicCandidateSince>=1200){
      musicZone=next;musicCandidate=null;musicCandidateSince=0;musicCandidateHits=0;syncMissionMusic();
    }
  }
  function resetInstallationMusicZone(){musicZone=null;musicCandidate=null;musicCandidateSince=0;musicCandidateHits=0;musicLastFixTimestamp=null;musicRouteFix=null;musicRoutePending=null;musicRouteFinished=false;}
  // Retain BGM in its own deck and keep at most two installation decks.
  // Preload only the next relevant soundtrack; never play it until requested.
  function musicDeck(id){
    let deck=musicDecks.find(d=>d.id===id&&d!==musicActive&&d!==musicIncoming);
    if(deck)return deck;
    deck=musicDecks.find(d=>d!==musicActive&&d!==musicIncoming&&d.id!=='background');
    if(deck)return deck;
    if(musicDecks.length>=3)return null;
    const el=new Audio();el.preload='none';el.loop=true;
    deck={el,gain:null,id:null,playing:false};
    if(musicHasConsent())connectMusicDeck(deck);
    musicDecks.push(deck);return deck;
  }
  // Preparing an audio URL before consent must not initialise Web Audio.
  // Connect the retained element on the actual playback gesture instead.
  function connectMusicDeck(deck){
    if(!deck||deck.gain||!musicHasConsent())return;
    try{const ctx=ensureAudio();if(ctx){const source=ctx.createMediaElementSource(deck.el);deck.gain=ctx.createGain();deck.gain.gain.value=0;source.connect(deck.gain).connect(ctx.destination);deck.el.volume=1;}}catch(err){console.warn('Mission music gain unavailable',err);}
  }
  function awaitingMusicChoice(){
    return !IS_ADMIN&&state.onboarded&&state.nav==='radar'&&!state.missionOpen&&!state.elfPromptSeen&&!state.elfUnlocked;
  }
  function warmBackgroundMusic(){
    if(!musicHasConsent()&&!awaitingMusicChoice())return null;
    const retained=musicDecks.find(d=>d.id==='background');
    return (retained||prepareMusicDeck('background',musicHasConsent()?'auto':'metadata'))?.el||null;
  }
  // Removing src and resetting the media element requests cancellation of
  // outstanding native downloads. Keep the element and its Web Audio connection
  // so repeated preference changes cannot accumulate media source nodes.
  function releaseMusicDeck(deck){
    if(!deck||deck.id===null)return;
    deckGain(deck,0);deck.el.pause();deck.el.preload='none';
    deck.el.removeAttribute('src');deck.el.load();
    deck.id=null;deck.playing=false;
  }
  function deckGain(deck,value,seconds=0){
    if(!deck)return;
    if(deck.gain&&audioCtx){const g=deck.gain.gain,now=audioCtx.currentTime;let held=false;
      if(typeof g.cancelAndHoldAtTime==='function'){try{g.cancelAndHoldAtTime(now);held=true;}catch{}}
      if(!held){const previous=g.value;g.cancelScheduledValues(now);g.setValueAtTime(previous,now);}
      if(seconds>0)g.linearRampToValueAtTime(value,now+seconds);else g.setValueAtTime(value,now);
    }else{try{deck.el.volume=value;}catch{}}
  }
  function setMissionMusicGain(value,seconds=0){deckGain(musicActive,value,seconds);}
  function musicIsPlaying(){return !!musicActive&&!musicActive.el.paused;}
  function prepareMusicDeck(id,preload='auto'){
    const deck=musicDeck(id);if(!deck)return null;
    if(deck.id!==id){
      deckGain(deck,0);deck.el.pause();deck.id=id;deck.playing=false;
      deck.el.preload=preload;deck.el.loop=true;deck.el.src=MUSIC_TRACKS[id].src;
      // Assigning src initiates native loading; do not call load() again on reuse.
    }else if(deck.el.preload!==preload){deck.el.preload=preload;}
    return deck;
  }
  function nextMusicPreload(){
    if(!musicHasConsent()||musicIncoming)return;
    if(!musicDecks.some(d=>d.id==='background'))prepareMusicDeck('background');
    let id=null;
    if(state.mode==='live'&&state.gpsEnabled!==false&&!localTestEnabled){
      // No speculative installation download before a usable route fix.
      if(musicRouteFix&&!musicRouteFinished){
        const d=musicRouteFix.d;
        const zone=installationMusicRoute().zones.find(z=>MUSIC_TRACKS[z.id]&&z.id!==musicZone&&z.start>d);
        if(zone&&zone.start-d<=MUSIC_PRELOAD_AHEAD)id=zone.id;
      }
    }else{
      let i=normaliseRouteIndex(state.routeIndex);
      if(state.missionOpen===CHECKPOINTS[i]?.id)i=nextRouteIndex(i);
      // Only the next actual checkpoint, not a soundtrack beyond a BGM-only stop.
      const cp=CHECKPOINTS[i];
      if(cp&&MUSIC_TRACKS[cp.id]&&cp.id!==musicCurrent)id=cp.id;
    }
    // No background downloads for installations that are no longer relevant.
    for(const deck of musicDecks){
      if(deck!==musicActive&&deck!==musicIncoming&&deck.id!=='background'&&deck.id!==id)releaseMusicDeck(deck);
    }
    if(!id||id===musicCurrent||id===musicRequested)return;
    if(!musicDecks.some(d=>d.id===id))prepareMusicDeck(id);
  }
  function stopMusicStatic(){const n=musicStatic;musicStatic=null;if(n){try{n.stop();}catch{}try{n.disconnect();}catch{}}}
  function playMusicStatic(){
    // Same bandpass noise recipe and level as the incoming transmission cue,
    // but independent lifetime so render()/voice cleanup cannot cut it short.
    stopMusicStatic();const ctx=ensureAudio();if(!ctx||ctx.state!=='running')return false;
    try{const buffer=ctx.createBuffer(1,Math.ceil(ctx.sampleRate*MUSIC_STATIC_SECONDS),ctx.sampleRate),data=buffer.getChannelData(0);for(let i=0;i<data.length;i++)data[i]=Math.random()*2-1;
      const n=ctx.createBufferSource(),f=ctx.createBiquadFilter(),g=ctx.createGain();n.buffer=buffer;f.type='bandpass';f.frequency.value=1900;f.Q.value=.65;g.gain.value=.05*.3;n.connect(f).connect(g).connect(ctx.destination);musicStatic=n;n.onended=()=>{if(musicStatic===n)musicStatic=null;try{n.disconnect();f.disconnect();g.disconnect();}catch{}};n.start();return true;
    }catch(err){console.warn(err);return false;}
  }
  function cancelMusicIncoming(){clearTimeout(musicSwitchTimer);musicSwitchTimer=0;stopMusicStatic();if(musicIncoming){deckGain(musicIncoming,0);musicIncoming.el.pause();musicIncoming=null;}}
  function switchMissionMusic(id){
    cancelMusicIncoming();const token=++musicVersion,deck=prepareMusicDeck(id);if(!deck)return;
    musicIncoming=deck;deck.playing=false;
    connectMusicDeck(deck);
    deckGain(deck,0);
    // BGM retains its paused position and buffered data. Installation replay
    // starts from zero, but never reloads an already prepared file.
    if(id!=='background'&&deck.el.currentTime>0){try{deck.el.currentTime=0;}catch{}}
    // First playback is initiated in the ENABLE AUDIO user gesture, at full gain.
    deck.el.muted=false;
    if(!musicActive)deckGain(deck,musicTargetVolume(id));
    else if(!deck.gain){deck.el.muted=true;}
    const fail=err=>{if(token!==musicVersion||musicIncoming!==deck)return;deckGain(deck,0);deck.el.pause();musicIncoming=null;console.warn('Mission music playback blocked',err);};
    const commit=()=>{
      if(token!==musicVersion||musicIncoming!==deck||musicDesired()!==id)return;
      musicSwitchTimer=0;const previous=musicActive;
      if(previous){deckGain(previous,0);previous.el.pause();previous.playing=false;}
      musicActive=deck;musicIncoming=null;musicCurrent=id;deck.playing=true;setMissionMusicGain(musicTargetVolume(id));deck.el.muted=false;
      nextMusicPreload();
    };
    try{Promise.resolve(deck.el.play()).then(()=>{
      if(token!==musicVersion||musicIncoming!==deck||musicDesired()!==id)return;
      if(musicActive&&playMusicStatic())musicSwitchTimer=setTimeout(commit,MUSIC_STATIC_SECONDS*500);else commit();
    },fail);}catch(err){fail(err);}
  }
  function syncMissionMusic(retry=false,restartComet=false,immediate=false){
    const id=musicDesired();
    if(!id){
      musicVersion++;cancelMusicIncoming();musicActive=null;musicCurrent=null;musicRequested=null;
      for(const deck of musicDecks){
        // Preserve the metadata-only warmup during repeated onboarding renders.
        if(awaitingMusicChoice()&&deck.id==='background'&&deck.el.preload==='metadata')continue;
        releaseMusicDeck(deck);
      }
      return;
    }
    if(retry){try{ensureAudio();}catch{}}
    if(musicRequested!==id){musicRequested=id;musicVersion++;cancelMusicIncoming();}
    if(musicActive&&musicCurrent===id){
      if(musicIncoming){musicVersion++;cancelMusicIncoming();}
      if(musicActive.el.paused&&retry)musicActive.el.play().catch(()=>{});
      nextMusicPreload();return;
    }
    if(!musicIncoming)switchMissionMusic(id);
  }
  // Keep the music clock running throughout speech; overlapping owners retain ducking.
  function pauseMusicForNarrative(owner){
    const wasDucked=musicNarrativeLocks.size>0;
    musicNarrativeLocks.add(owner);
    syncMissionMusic();
    if(!wasDucked&&musicCurrent&&musicDesired())setMissionMusicGain(musicTargetVolume(musicCurrent),MUSIC_DUCK_SECONDS);
  }
  function resumeMusicAfterNarrative(owner){
    const removed=musicNarrativeLocks.delete(owner);
    syncMissionMusic();
    if(removed&&!musicNarrativeLocks.size&&musicCurrent&&musicDesired())setMissionMusicGain(musicTargetVolume(musicCurrent),MUSIC_RECOVERY_SECONDS);
  }
  function setLaplandPartyMusic(on){musicParty=on;if(musicCurrent==='lapland')setMissionMusicGain(musicTargetVolume('lapland'),MUSIC_RECOVERY_SECONDS);}
  // Retry playback only on a genuine interaction or visibility recovery, never
  // by briefly playing an unrequested voice clip. This also handles refreshes.
  document.addEventListener('click',()=>{if(musicHasConsent())syncMissionMusic(true);},true);
  document.addEventListener('pointerup',()=>{if(musicHasConsent())syncMissionMusic(true);},true);
  document.addEventListener('visibilitychange',()=>{if(!document.hidden&&musicHasConsent())syncMissionMusic(true);});

  // All bespoke gameplay cues now use the existing Circuit Link sine-tone
  // generator. This lightweight cue retains cancellation and ended callbacks
  // used by the existing gameplay code without loading any old sound file.
  const MISSION_BEEP_PATTERNS=Object.freeze({
    tap:[[0,640,.06,.025]],scan:[[0,560,.08,.025]],
    success:[[0,720,.08,.03]],error:[[0,280,.09,.025]],
    complete:[[0,720,.08,.03],[150,880,.14,.05]],
    red:[[0,560,.08,.035]],go:[[0,880,.14,.05]],
    countdown:[[0,560,.08,.035],[1000,560,.08,.035],[2000,560,.08,.035],[3000,880,.14,.05]]
  });
  function createMissionCue(kind='tap'){
    let timers=[],stops=[];
    const cue=new EventTarget();
    Object.assign(cue,{paused:true,currentTime:0,volume:1,playbackRate:1,preload:'none',onended:null,onerror:null});
    cue.pause=()=>{timers.forEach(clearTimeout);timers=[];stops.forEach(stop=>{try{stop?.();}catch{}});stops=[];cue.paused=true;};
    cue.load=()=>{};
    cue.play=()=>{
      cue.pause();
      if(!state.audio)return Promise.resolve();
      const pattern=MISSION_BEEP_PATTERNS[kind]||MISSION_BEEP_PATTERNS.tap;
      cue.paused=false;
      const sound=([,freq,dur,vol])=>{try{const stop=ping(freq,dur,vol);if(stop)stops.push(stop);}catch{}};
      for(const note of pattern){if(note[0]===0)sound(note);else timers.push(setTimeout(()=>{if(!cue.paused&&state.audio)sound(note);},note[0]));}
      const end=Math.max(...pattern.map(n=>n[0]+n[2]*1000))+20;
      timers.push(setTimeout(()=>{cue.paused=true;timers=[];stops=[];cue.dispatchEvent(new Event('ended'));cue.onended?.();},end));
      return Promise.resolve();
    };
    return cue;
  }


  function toRad(v){return v*Math.PI/180}
  function toDeg(v){return v*180/Math.PI}
  function distanceMetres(lat1,lng1,lat2,lng2){
    const R=6371000, dLat=toRad(lat2-lat1), dLng=toRad(lng2-lng1);
    const a=Math.sin(dLat/2)**2+Math.cos(toRad(lat1))*Math.cos(toRad(lat2))*Math.sin(dLng/2)**2;
    return R*2*Math.atan2(Math.sqrt(a),Math.sqrt(1-a));
  }
  function bearingDegrees(lat1,lng1,lat2,lng2){
    const p1=toRad(lat1), p2=toRad(lat2), dl=toRad(lng2-lng1);
    const y=Math.sin(dl)*Math.cos(p2), x=Math.cos(p1)*Math.sin(p2)-Math.sin(p1)*Math.cos(p2)*Math.cos(dl);
    return (toDeg(Math.atan2(y,x))+360)%360;
  }
  function gpsCondition(accuracy){
    if(!Number.isFinite(accuracy)) return 'WAITING';
    if(accuracy<=20) return 'GOOD';
    if(accuracy<=40) return 'FAIR';
    return 'POOR';
  }
  function distanceToActivation(cp,distance){
    const cfg=activeConfig(cp); if(!cfg || !Number.isFinite(distance)) return null;
    return Math.max(0,distance-(cfg.activationRadius||0));
  }

  /*
   * Silverstone GP circuit georeferencing.
   *
   * The visual circuit asset is an affine representation of the real GP circuit.
   * This calibration maps latitude/longitude into the 210 x 126 viewBox used by
   * assets/f1-circuit.svg. Checkpoint coordinates remain the single source of
   * truth: changing a checkpoint lat/lng automatically changes its circuit-SVG
   * position everywhere that geoToCircuitPoint() is used.
   *
   * Calibration source: OpenStreetMap Silverstone Circuit relation 51162,
   * matched against the centreline extracted from f1-circuit.svg.
   */
  const CIRCUIT_GEOREFERENCE = Object.freeze({
    originLat:52.0723241768421,
    originLng:-1.015653955789474,
    earthRadius:6371000,
    cosOriginLat:0.6146662830500618,
    viewBoxWidth:210,
    viewBoxHeight:126,
    // [east metres, north metres, 1] × matrix => [svgX, svgY]
    affine:Object.freeze([
      Object.freeze([0.00725814726,-0.0912500082]),
      Object.freeze([-0.0885797520,-0.00718978806]),
      Object.freeze([95.2143520,57.0416177])
    ])
  });

  // Simplified centreline of the current Silverstone GP circuit in lap order.
  // Points are [lat, lng]. The first point is repeated at the end to close the lap.
  // The simplification retains extra vertices through corners while straights use
  // fewer points. It is used for route progress and Demo Mode movement; the visual
  // SVG placement itself uses the affine calibration above.
  const SILVERSTONE_GP_ROUTE = Object.freeze([
    [52.0713853,-1.0095038],[52.0710283,-1.0092896],[52.0706261,-1.0094674],[52.0703708,-1.0099406],
    [52.0701312,-1.0105863],[52.0696242,-1.0113830],[52.0684607,-1.0124189],[52.0674961,-1.0132389],
    [52.0661730,-1.0143761],[52.0649526,-1.0154831],[52.0639144,-1.0166265],[52.0636366,-1.0170729],
    [52.0635173,-1.0178241],[52.0636829,-1.0185520],[52.0641325,-1.0190474],[52.0646522,-1.0194926],
    [52.0654181,-1.0204477],[52.0659547,-1.0212495],[52.0664893,-1.0219824],[52.0665210,-1.0223762],
    [52.0662795,-1.0227850],[52.0662756,-1.0232990],[52.0667237,-1.0239336],[52.0671113,-1.0242179],
    [52.0674523,-1.0243291],[52.0676956,-1.0241939],[52.0678435,-1.0240046],[52.0682609,-1.0234867],
    [52.0693366,-1.0221521],[52.0705464,-1.0206510],[52.0709772,-1.0201111],[52.0712576,-1.0196489],
    [52.0713301,-1.0189555],[52.0712662,-1.0180557],[52.0711802,-1.0170492],[52.0712436,-1.0163800],
    [52.0714672,-1.0157059],[52.0724757,-1.0136593],[52.0724857,-1.0131601],[52.0722297,-1.0129562],
    [52.0715511,-1.0126176],[52.0713919,-1.0123275],[52.0714576,-1.0120478],[52.0716431,-1.0118685],
    [52.0720530,-1.0116256],[52.0724390,-1.0114836],[52.0727853,-1.0114372],[52.0730095,-1.0114735],
    [52.0731445,-1.0116012],[52.0732314,-1.0117476],[52.0737199,-1.0126005],[52.0750079,-1.0148965],
    [52.0759323,-1.0165518],[52.0769957,-1.0184893],[52.0771544,-1.0191290],[52.0770866,-1.0197104],
    [52.0767966,-1.0200546],[52.0762189,-1.0201437],[52.0758331,-1.0205840],[52.0758167,-1.0211887],
    [52.0759651,-1.0215190],[52.0762608,-1.0217051],[52.0765120,-1.0216047],[52.0768042,-1.0213630],
    [52.0771545,-1.0210848],[52.0776564,-1.0206664],[52.0780531,-1.0201193],[52.0783590,-1.0194970],
    [52.0785660,-1.0187273],[52.0786532,-1.0178209],[52.0786915,-1.0171968],[52.0788052,-1.0152527],
    [52.0789308,-1.0127209],[52.0789384,-1.0122953],[52.0788330,-1.0117639],[52.0786714,-1.0114256],
    [52.0784522,-1.0111833],[52.0780046,-1.0109273],[52.0775156,-1.0107016],[52.0768832,-1.0104812],
    [52.0760817,-1.0103385],[52.0747434,-1.0102347],[52.0743517,-1.0101794],[52.0739838,-1.0099654],
    [52.0738005,-1.0097931],[52.0735288,-1.0095574],[52.0733936,-1.0095288],[52.0731811,-1.0095852],
    [52.0729402,-1.0097305],[52.0726765,-1.0098867],[52.0723941,-1.0100402],[52.0721130,-1.0100972],
    [52.0719580,-1.0100732],[52.0716805,-1.0098832],[52.0713853,-1.0095038]
  ]);

  function geoToCircuitMeters(lat,lng){
    const g=CIRCUIT_GEOREFERENCE;
    return {
      x:toRad(lng-g.originLng)*g.earthRadius*g.cosOriginLat,
      y:toRad(lat-g.originLat)*g.earthRadius
    };
  }

  function geoToCircuitPoint(lat,lng){
    if(!Number.isFinite(Number(lat))||!Number.isFinite(Number(lng))) return null;
    const metres=geoToCircuitMeters(Number(lat),Number(lng));
    const m=CIRCUIT_GEOREFERENCE.affine;
    return {
      x:metres.x*m[0][0]+metres.y*m[1][0]+m[2][0],
      y:metres.x*m[0][1]+metres.y*m[1][1]+m[2][1]
    };
  }


  // Radar uses the original filled circuit SVG as the visible road shape while
  // GPS/Demo movement still follows SILVERSTONE_GP_ROUTE. The visible SVG is
  // pulled back further so the fixed centre marker is clearly wider than the
  // circuit ribbon while still retaining useful local track context.
  const CIRCUIT_RADAR_ZOOM=1.3;

  function forwardRouteDistance(fromDistance,toDistance){
    return normaliseRouteDistance(Number(toDistance)-Number(fromDistance));
  }

  const SILVERSTONE_ROUTE_METRES = SILVERSTONE_GP_ROUTE.map(([lat,lng])=>{
    const p=geoToCircuitMeters(lat,lng);return {lat,lng,x:p.x,y:p.y};
  });
  const SILVERSTONE_ROUTE_SEGMENTS=[];
  let SILVERSTONE_ROUTE_LENGTH=0;
  for(let i=0;i<SILVERSTONE_ROUTE_METRES.length-1;i++){
    const a=SILVERSTONE_ROUTE_METRES[i],b=SILVERSTONE_ROUTE_METRES[i+1];
    const length=Math.hypot(b.x-a.x,b.y-a.y);
    SILVERSTONE_ROUTE_SEGMENTS.push({i,a,b,start:SILVERSTONE_ROUTE_LENGTH,length});
    SILVERSTONE_ROUTE_LENGTH+=length;
  }

  function normaliseRouteDistance(distance){
    const length=SILVERSTONE_ROUTE_LENGTH;
    if(!length) return 0;
    return ((Number(distance)||0)%length+length)%length;
  }

  function routePointAtDistance(distance){
    const d=normaliseRouteDistance(distance);
    let seg=SILVERSTONE_ROUTE_SEGMENTS[SILVERSTONE_ROUTE_SEGMENTS.length-1];
    for(const candidate of SILVERSTONE_ROUTE_SEGMENTS){
      if(d<=candidate.start+candidate.length){seg=candidate;break;}
    }
    const t=seg.length?Math.max(0,Math.min(1,(d-seg.start)/seg.length)):0;
    return {
      lat:seg.a.lat+(seg.b.lat-seg.a.lat)*t,
      lng:seg.a.lng+(seg.b.lng-seg.a.lng)*t,
      distance:d,
      progress:SILVERSTONE_ROUTE_LENGTH?d/SILVERSTONE_ROUTE_LENGTH:0,
      segmentIndex:seg.i
    };
  }

  function projectGeoToRoute(lat,lng){
    if(!Number.isFinite(Number(lat))||!Number.isFinite(Number(lng))) return null;
    const q=geoToCircuitMeters(Number(lat),Number(lng));
    let best=null;
    for(const seg of SILVERSTONE_ROUTE_SEGMENTS){
      const vx=seg.b.x-seg.a.x,vy=seg.b.y-seg.a.y;
      const len2=vx*vx+vy*vy;
      const raw=len2?((q.x-seg.a.x)*vx+(q.y-seg.a.y)*vy)/len2:0;
      const t=Math.max(0,Math.min(1,raw));
      const x=seg.a.x+vx*t,y=seg.a.y+vy*t;
      const off=Math.hypot(q.x-x,q.y-y);
      if(!best||off<best.offTrackDistance){
        const distance=seg.start+seg.length*t;
        best={
          lat:seg.a.lat+(seg.b.lat-seg.a.lat)*t,
          lng:seg.a.lng+(seg.b.lng-seg.a.lng)*t,
          distance,
          progress:SILVERSTONE_ROUTE_LENGTH?distance/SILVERSTONE_ROUTE_LENGTH:0,
          offTrackDistance:off,
          segmentIndex:seg.i
        };
      }
    }
    return best;
  }

  function routePointBeforeGeo(lat,lng,metresBefore=180){
    const projected=projectGeoToRoute(lat,lng);
    if(!projected) return null;
    return routePointAtDistance(projected.distance-Math.max(0,Number(metresBefore)||0));
  }

  function localTestRouteStatus(){
    const ids=LOCAL_TEST_PRESET.checkpointIds;
    const configuredIds=ids.filter(id=>{
      const point=LOCAL_TEST_PRESET.points?.[id];
      return Number.isFinite(Number(point?.lat))&&Number.isFinite(Number(point?.lng));
    });
    return {
      id:LOCAL_TEST_PRESET.id,
      name:LOCAL_TEST_PRESET.name,
      total:ids.length,
      captured:configuredIds.length,
      configured:configuredIds.length,
      capturedIds:configuredIds,
      missingIds:ids.filter(id=>!configuredIds.includes(id)),
      ready:configuredIds.length===ids.length,
      fixed:true
    };
  }

  function localTestCheckpointSequence(){
    return LOCAL_TEST_PRESET.checkpointIds
      .map(id=>{
        const cp=CHECKPOINTS.find(item=>item.id===id);
        const point=LOCAL_TEST_PRESET.points?.[id];
        return cp&&point?{cp,point}:null;
      })
      .filter(Boolean);
  }

  function localTestVirtualProjection(lat,lng){
    if(!localTestEnabled||!Number.isFinite(Number(lat))||!Number.isFinite(Number(lng))) return null;
    const status=localTestRouteStatus();
    if(!status.ready) return null;
    const checkpoints=localTestCheckpointSequence();
    if(checkpoints.length<2) return null;

    const originPoint=checkpoints[0].point;
    const originLat=Number(originPoint.lat),originLng=Number(originPoint.lng);
    const earthRadius=CIRCUIT_GEOREFERENCE.earthRadius;
    const cosOrigin=Math.cos(toRad(originLat));
    const toLocalMetres=(pointLat,pointLng)=>({
      x:toRad(Number(pointLng)-originLng)*earthRadius*cosOrigin,
      y:toRad(Number(pointLat)-originLat)*earthRadius
    });

    const points=checkpoints.map(({cp,point})=>{
      const p=toLocalMetres(point.lat,point.lng);
      return {cp,point,lat:Number(point.lat),lng:Number(point.lng),x:p.x,y:p.y};
    });
    const q=toLocalMetres(lat,lng);
    let best=null;

    // Culcheth is a linear rehearsal route from MC01 to MC12. Do not create a
    // synthetic MC12→MC01 closing segment: that could make the start/end of the
    // village walk map onto the wrong side of Silverstone.
    for(let i=0;i<points.length-1;i++){
      const a=points[i],b=points[i+1];
      const vx=b.x-a.x,vy=b.y-a.y;
      const len2=vx*vx+vy*vy;
      const raw=len2?((q.x-a.x)*vx+(q.y-a.y)*vy)/len2:0;
      const t=Math.max(0,Math.min(1,raw));
      const x=a.x+vx*t,y=a.y+vy*t;
      const off=Math.hypot(q.x-x,q.y-y);
      if(!best||off<best.localOffRouteDistance) best={segmentIndex:i,t,localOffRouteDistance:off,a,b};
    }
    if(!best) return null;

    const masterA=projectGeoToRoute(best.a.cp.lat,best.a.cp.lng);
    const masterB=projectGeoToRoute(best.b.cp.lat,best.b.cp.lng);
    if(!masterA||!masterB) return null;
    const masterSpan=forwardRouteDistance(masterA.distance,masterB.distance);
    const mapped=routePointAtDistance(masterA.distance+masterSpan*best.t);
    return {
      ...mapped,
      virtual:true,
      presetId:LOCAL_TEST_PRESET.id,
      presetName:LOCAL_TEST_PRESET.name,
      localSegmentIndex:best.segmentIndex,
      localSegmentT:best.t,
      localOffRouteDistance:best.localOffRouteDistance,
      fromId:best.a.cp.id,
      toId:best.b.cp.id
    };
  }

  const SYSTEM_STATUS_META = {
    circuitry:{label:'Circuitry',icon:'./assets/system-circuitry.svg'},
    diagnostic:{label:'Diagnostic',icon:'./assets/system-diagnostic.svg'},
    comms:{label:'Comms',icon:'./assets/system-comms.svg'},
    power:{label:'Power',icon:'./assets/system-power.svg'},
    core:{label:'Core',icon:'./assets/system-core.svg'},
    propulsion:{label:'Propulsion',icon:'./assets/system-propulsion.svg'},
    guidance:{label:'Guidance',icon:'./assets/system-guidance.svg'},
    control:{label:'Control',icon:'./assets/system-control.svg'},
    response:{label:'Response',icon:'./assets/system-response.svg'},
    navigation:{label:'Navigation',icon:'./assets/system-navigation.svg'}
  };
  function systemStatusEntry(key,status='Standby',state='standby'){
    const meta=SYSTEM_STATUS_META[key]||{label:key,icon:key};
    return {key,label:meta.label,icon:meta.icon,status,state};
  }
  function shell(content, nav=true){ return `<main class="phone ${nav?'':'no-nav'}"><div class="screen">${content}</div>${nav?navBar():''}</main>`; }
  function navPageContent(){
    if(state.nav==='missions') return renderMissions();
    if(state.nav==='sleigh') return renderSleigh();
    if(state.nav==='comms') return renderComms();
    return renderRadar();
  }
  function navShell(){
    return `<main class="phone"><div class="screen">${topBar()}<div class="nav-view" data-view="${state.nav}">${navPageContent()}</div></div>${navBar()}</main>`;
  }
  function syncNavChrome(){
    document.querySelectorAll('[data-nav]').forEach(btn=>btn.classList.toggle('active',btn.dataset.nav===state.nav));
    updateCommsBadge();
  }
  function renderNavShell(){
    const view=document.querySelector('.phone:not(.no-nav) .nav-view');
    const masthead=document.querySelector('.phone:not(.no-nav) .screen>.topbar');
    if(view&&masthead){
      view.dataset.view=state.nav;
      view.innerHTML=navPageContent();
      syncNavChrome();
      initSleighRepairScroll();
      return;
    }
    app.innerHTML=navShell();
    initSleighRepairScroll();
  }
  // A persistent visual scrollbar is needed because mobile Safari hides native
  // scrollbars even when overflow-y is set to scroll.
  function initSleighRepairScroll(){
    const list=document.querySelector('.nav-view[data-view="sleigh"] .sleigh-repair-list');
    const viewport=document.querySelector('.nav-view[data-view="sleigh"] .sleigh-repair-viewport');
    if(!list||!viewport) return;
    const thumb=viewport.querySelector('.sleigh-scroll-thumb');
    const update=()=>{
      const viewHeight=list.clientHeight;
      const fullHeight=list.scrollHeight;
      const overflowing=fullHeight>viewHeight+2;
      viewport.classList.toggle('can-scroll',overflowing);
      viewport.classList.toggle('at-bottom',!overflowing||list.scrollTop>=fullHeight-viewHeight-2);
      if(!thumb) return;
      const trackHeight=viewport.querySelector('.sleigh-scroll-track')?.clientHeight||0;
      const thumbHeight=overflowing&&fullHeight>0?Math.max(28,trackHeight*viewHeight/fullHeight):trackHeight;
      const travel=Math.max(0,trackHeight-thumbHeight);
      const progress=overflowing?(list.scrollTop/Math.max(1,fullHeight-viewHeight)):0;
      thumb.style.height=`${thumbHeight}px`;
      thumb.style.transform=`translateY(${travel*progress}px)`;
    };
    let scrollRestTimer;
    list.addEventListener('scroll',()=>{
      update();
      viewport.classList.add('is-scrolling');
      clearTimeout(scrollRestTimer);
      scrollRestTimer=setTimeout(()=>viewport.classList.remove('is-scrolling'),750);
    },{passive:true});
    if(typeof ResizeObserver!=='undefined'){
      const observer=new ResizeObserver(update);
      observer.observe(list);
      const content=list.querySelector('.sleigh-repair-rows');
      if(content) observer.observe(content);
    }
    update();
  }
  function brand(){return `<div class="brand brand-christmas"><img class="brand-lockup brand-lockup--master" src="./assets/brand/christmas-at-silverstone-master-light.svg" alt="Christmas at Silverstone"></div>`}
  function settingAudioIcon(){
    return `<svg class="mission-setting-svg audio-setting-svg" viewBox="0 0 32 32" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><path d="M14 9 10.2 12.2H7.5v7.6h2.7L14 23z"/><path d="M18 12.1a5.1 5.1 0 0 1 0 7.8"/><path d="M20.9 9.4a8.75 8.75 0 0 1 0 13.2"/></svg>`;
  }
  function navPitStopsIcon(){
    return `<svg class="nav-solid-icon" viewBox="42 0 123 126" aria-hidden="true"><path fill="currentColor" d="M103.37,5.15A46.07,46.07,0,0,0,87.87,94.6l15.5,26.25L118.88,94.6A46.07,46.07,0,0,0,103.37,5.15ZM116.14,89.7l-1,.32-11.79,20L91.58,90l-1-.32a40.53,40.53,0,1,1,25.54,0Zm19.08-34L124.31,33.06l-1.45-3-3.1,1.14a17.88,17.88,0,0,1-3.71,1,15.25,15.25,0,0,1-9.36-1.85,23.12,23.12,0,0,0-23.27.15,4.18,4.18,0,1,0-5.27,4.76L103.54,88l5.1-2.45L96.48,60.4a17.22,17.22,0,0,1,18.76-1l.15.09a20.74,20.74,0,0,0,8.8,2.67,20.38,20.38,0,0,0,9.09-1.45c.92-.37,3.47-1.57,3.47-1.57S135.65,56.61,135.22,55.72Zm-8,.74a15.17,15.17,0,0,1-9.35-1.85,23,23,0,0,0-11.46-3.07,23.5,23.5,0,0,0-2.64.15A23.12,23.12,0,0,0,94,55.12L84.9,36.19A20.16,20.16,0,0,1,106,35.57a17.44,17.44,0,0,0,13.84,1.62L129,56.11A13.61,13.61,0,0,1,127.23,56.46Z"/></svg>`;
  }
  function navSleighIcon(){
    return `<svg class="nav-solid-icon" viewBox="24 8 162 116" aria-hidden="true"><path fill="currentColor" d="M147.5,73.07a14.72,14.72,0,0,0-10.68-.19c-2-4.94-7.42-8-14.49-8H87.67c-7.08,0-12.51,3.08-14.5,8a14.72,14.72,0,0,0-10.68.19C59.32,74.4,54,78.12,54,88V98.66h3.69v18.46H70.84V103.89a13.35,13.35,0,0,1,2.45,4.88l.6,2.18H136.1l.6-2.18a13.37,13.37,0,0,1,2.46-4.88v13.24H152.3V98.67H156V88C156,78.12,150.68,74.4,147.5,73.07ZM138,82.77a5.37,5.37,0,1,1-5.37-5.37A5.38,5.38,0,0,1,138,82.77ZM77.39,77.4A5.37,5.37,0,1,1,72,82.77,5.38,5.38,0,0,1,77.39,77.4ZM131.7,105H78.29a18.64,18.64,0,0,0-1.77-3.41h57A19.28,19.28,0,0,0,131.7,105ZM97.08,96.71V85.92c0-4.17,1.7-6.28,5.06-6.28h5.71c3.36,0,5.06,2.11,5.06,6.28V96.71Zm53-3.88a23.78,23.78,0,0,0-12,4v-.15H118.49V85.92c0-7.21-4.17-11.86-10.64-11.86h-5.71c-6.46,0-10.64,4.65-10.64,11.86V96.71H72v.15a23.75,23.75,0,0,0-12-4V88c0-4.85,1.68-8.12,4.86-9.46A8.33,8.33,0,0,1,68,77.9a10.5,10.5,0,0,0-1.19,4.87A10.6,10.6,0,1,0,80.68,72.7a12,12,0,0,1,7-1.89h34.66a12,12,0,0,1,7,1.89,10.6,10.6,0,1,0,13.9,10.07A10.51,10.51,0,0,0,142,77.9a8.42,8.42,0,0,1,3.19.65c3.17,1.34,4.85,4.61,4.85,9.46ZM27.16,11.07V120.66h6V17.08h6V120.64h6V17.08H164.74V120.64h6V17.08h6V120.66h6V11.07ZM49.7,34H160.2V28H49.7Zm92.86,36.45a7.5,7.5,0,1,0-7.5-7.5A7.51,7.51,0,0,0,142.56,70.48Zm0-10.81A3.31,3.31,0,1,1,139.24,63,3.31,3.31,0,0,1,142.56,59.67Zm-9.76,3V55.85c0-7.48-5-10.83-10-10.83H87.14c-5,0-10,3.35-10,10.83v6.83a21,21,0,0,1,6-1.92V55.85c0-4,2.18-4.88,4-4.88h35.71c1.83,0,4,.85,4,4.88v4.91A20.88,20.88,0,0,1,132.8,62.68ZM74.93,63a7.5,7.5,0,1,0-7.49,7.5A7.51,7.51,0,0,0,74.93,63ZM64.12,63a3.32,3.32,0,1,1,3.32,3.31A3.32,3.32,0,0,1,64.12,63Z"/></svg>`;
  }
  function navIcon(id){
    const icons={
      radar:`<svg class="nav-line-icon" viewBox="0 0 32 24" aria-hidden="true" stroke="#ffffff" fill="none"><path d="M5 10.5a15.6 15.6 0 0 1 22 0"/><path d="M8.7 14.2a10.4 10.4 0 0 1 14.6 0"/><path d="M12.5 18a5 5 0 0 1 7 0"/><circle cx="16" cy="21" r="1.25" fill="#ffffff" stroke="none"/></svg>`,
      missions:navPitStopsIcon(),
      comms:`<svg class="nav-line-icon" viewBox="0 0 32 24" aria-hidden="true" stroke="#ffffff" fill="none"><path d="M6 13v-2a10 10 0 0 1 20 0v2"/><path d="M6 12.5h3.5v7H7.8c-1 0-1.8-.8-1.8-1.8z"/><path d="M26 12.5h-3.5v7h1.7c1 0 1.8-.8 1.8-1.8z"/><path d="M22.5 19.5c-1 1.3-2.5 2-4.5 2h-2"/></svg>`,
      sleigh:navSleighIcon()
    };
    return icons[id]||'';
  }
  function navBar(){ return `<nav class="nav" aria-label="Christmas at Silverstone">${navButton('radar','Tracker')}${navButton('missions','Pit Stops')}${navButton('sleigh','Sleigh')}${navButton('comms','COMMS')}</nav>`; }
  function navButton(id,label){
    const unread=0;
    return `<button data-nav="${id}" class="${state.nav===id?'active':''}"><span class="ico">${navIcon(id)}${unread?`<span class="nav-badge">${unread>9?'9+':unread}</span>`:''}</span><span>${label}</span></button>`;
  }
  function topBar(){
    const progress=Math.max(0,Math.min(100,Number(recovery())||0));
    return `<header class="topbar"><div class="masthead-row">${brand()}<div class="pitcrew-status"><strong>SANTA'S<br>PIT CREW</strong><span>SLEIGH ${progress}% FIXED</span></div></div><div class="masthead-progress" aria-hidden="true"><span style="width:${progress}%"></span></div></header>`;
  }
  function statusStrip(){
    const cp=current();
    const activationDistance=distanceToActivation(cp,state.distance);
    const distanceValue=!cp?'–':state.mode==='demo'?'READY':state.targetVisible&&Number.isFinite(activationDistance)?`${Math.round(activationDistance)} M`:'SCANNING';
    const condition=state.mode==='demo'?'OFF':state.gpsEnabled===false?'OFF':state.gpsCondition;
    return `<section class="telemetry-block"><div class="telemetry-heading">MISSION TELEMETRY</div><div class="status-strip panel">
      <div class="status-cell"><div class="status-label">GPS Accuracy</div><div class="status-value gps-${condition.toLowerCase()}">${condition}</div></div>
      <div class="status-cell"><div class="status-label">Sleigh Rebuild</div><div class="status-value ${recovery()>=100?'is-complete':''}">${recovery()}%</div></div>
      <div class="status-cell"><div class="status-label">Next Checkpoint</div><div class="status-value">${distanceValue}</div></div>
    </div></section>`;
  }

  function radarMessage(cp){
    if(cp&&cp.playable&&(state.targetInRange||state.mode==='demo')){
      return `<div class="mission-card message-card panel target-message compact-target${(cp.id==='power'||cp.id==='spirit')?' partner-target':''}" id="radarMessage"><div><div class="kicker">${cp.location}</div>${(cp.id==='power'||cp.id==='spirit')?'<div class="radar-partner-line">IN PARTNERSHIP WITH CARE BEARS</div>':''}<h3>${cp.id==='spirit'?'CHRISTMAS SPIRIT<br>CHARGING STATION':cp.id==='lando'?"LANDO'S<br>LANDING LIGHTS":cp.id==='lapland'?'LIGHTS OUT &amp;<br>SLEIGH AWAY':cp.name}</h3>${state.mode==='demo'?'<p class="no-gps-checkpoint-hint">TAP WHEN YOU SEE THE CHECKPOINT</p>':''}</div><button class="btn small primary" data-start-mission="${cp.id}">START</button></div>`;
    }
    if(!cp){
      return `<div class="mission-card message-card panel complete-message compact-message final-radar-message" id="radarMessage"><div><div class="kicker">Mission Complete</div><h3>MEET SANTA AT HIS GROTTO</h3></div></div>`;
    }
    const activationGap=distanceToActivation(cp,state.distance);
    const acquired=state.targetVisible&&Number.isFinite(activationGap)&&activationGap<=60;
    if(cp.type==='activation'){
      if(acquired) return `<div class="mission-card message-card panel compact-message target-acquired-message" id="radarMessage"><div><div class="kicker">${cp.location}</div><h3>Target Acquired</h3></div></div>`;
      if(state.targetVisible) return `<div class="mission-card message-card panel compact-message" id="radarMessage"><div><div class="kicker">${cp.location}</div><h3>Checkpoint Ahead</h3></div></div>`;
      return `<div class="mission-card message-card panel compact-message" id="radarMessage"><div><div class="kicker">Locating Checkpoint</div><h3>Proceed to Route</h3></div></div>`;
    }
    if(acquired){
      return `<div class="mission-card message-card panel compact-message target-acquired-message" id="radarMessage"><div><div class="kicker">${cp.location}</div><h3>Target Acquired</h3></div></div>`;
    }
    if(state.targetVisible){
      return `<div class="mission-card message-card panel compact-message" id="radarMessage"><div><div class="kicker">${cp.location}</div><h3>Checkpoint Ahead</h3></div></div>`;
    }
    return `<div class="mission-card message-card panel compact-message" id="radarMessage"><div><div class="kicker">Target Search</div><h3>Radar Searching</h3></div></div>`;
  }


  function render(){
    if(IS_ADMIN){ renderAdmin(); return; }
    refreshMissionImagePreloads();
    if(cleanupMission){ cleanupMission(); cleanupMission=null; }
    stopStatic();
    stopMc00Scan();
    syncMissionMusic();
    if(!state.onboarded){
      app.innerHTML=shell(renderLaunch(),false);
      bindGlobal();
      bindMc00Scan(state.bootDone);
      return;
    }
    if(state.missionOpen){ app.innerHTML=shell(renderMission(state.missionOpen),false); bindGlobal(); bindMission(state.missionOpen); return; }
    if(state.nav==='radar'&&!state.elfPromptSeen&&!state.elfUnlocked){ warmBackgroundMusic(); app.innerHTML=shell(renderElfOnboarding(),false); bindGlobal(); return; }
    if(state.nav==='radar'&&state.elfPromptSeen&&!state.pitCrewConfirmed){ app.innerHTML=shell(renderPitCrewOnboarding(),false); bindGlobal(); return; }
    if(state.nav==='comms') markAllMessagesRead();
    renderNavShell();
    bindGlobal();
    if(state.nav==='radar'){
      updateRadarLive();
      // In No GPS mode, checkpoints are available immediately; there are no simulated journeys.
    }
  }
  function renderLaunch(){
    // The Mission Briefing is the app entry screen; there is no splash/Start Mission gate.
    return renderOnboardStep(state.bootDone===false?'brief':state.bootDone);
  }
  function renderOnboardStep(step){
    const setupHeader=topBar();
    if(step==='location-finding'||step==='location-result'){
      const finding=step==='location-finding';
      const result=locationOnboardingOutcome;
      const connected=!finding&&result?.status==='connected';
      const failed=!finding&&!connected;
      const accuracy=connected&&Number.isFinite(result.position?.coords?.accuracy)?Math.max(1,Math.round(result.position.coords.accuracy)):null;
      const resultTitle=connected?'<span>LOCATION</span><span>CONNECTED!</span>':'<span>LOCATION</span><span>NOT CONNECTED</span>';
      const detail=connected
        ? `<span>Accurate to about ${accuracy===null?'—':`<strong>${accuracy} m</strong>`}.</span><span>We’ll tell you when a pit stop is close.</span>`
        : 'We couldn’t establish your location.<br>Check your signal and location settings,<br>then try again.';
      const controls=failed?`<button type="button" class="gps-status-demo-link" data-gps-status="demo"><span>CONTINUE WITHOUT GPS</span></button>`:'';
      const retryControl=failed?`<button type="button" class="btn primary wide gps-status-main-btn gps-retry-btn" data-gps-status="retry"><span>TRY AGAIN</span></button>`:'';
      const continueControl=connected?`<button type="button" class="btn primary wide gps-status-main-btn gps-retry-btn" data-gps-status="continue"><span>CONTINUE</span></button>`:'';
      const findingSpinner=finding?'<div class="gps-finding-spinner" aria-hidden="true"></div>':'';
      const findingTitle=finding?'<h1 class="gps-finding-title"><span>FINDING</span><span>YOU…</span></h1>':'';
      const resultVisual=!finding&&failed?'<div class="gps-error-symbol" aria-hidden="true">!</div>':connected?'<div class="gps-error-symbol gps-success-symbol" aria-hidden="true"><span class="checkmark-icon"></span></div>':'';
      const bodyTitle=!finding?`<h1 class="gps-status-compact-title">${resultTitle}</h1>`:'';
      const bodyCopy=finding
        ? '<span>Your phone may ask for permission.</span><span>Tap <strong>Allow</strong> so we can find you.</span>'
        : detail;
      return `<section class="onboard with-masthead setup-page gps-status-page ${finding?'gps-finding-page':connected?'gps-connected-page':'gps-failed-page'}">${setupHeader}
        <div class="gps-status-content">
          <p class="gps-status-kicker">STEP 2 OF 4 · LOCATION</p>
          <div class="gps-status-progress" aria-label="Onboarding step 2 of 4"><i class="complete"></i><i class="active"></i><i></i><i></i></div>
          <div class="gps-status-main" role="${finding?'status':'group'}" ${finding?'aria-live="polite"':''}>
            ${findingSpinner}${findingTitle}${resultVisual}${bodyTitle}
            <p class="${finding?'gps-finding-description':connected?'gps-connected-description':''}">${bodyCopy}</p>
            ${retryControl}${continueControl}${controls}
          </div>
        </div>
      </section>`;
    }
    if(step==='mc00-live'){
      const systems=[
        systemStatusEntry('circuitry'),
        systemStatusEntry('propulsion'),
        systemStatusEntry('diagnostic'),
        systemStatusEntry('guidance'),
        systemStatusEntry('comms'),
        systemStatusEntry('control'),
        systemStatusEntry('power'),
        systemStatusEntry('response'),
        systemStatusEntry('core'),
        systemStatusEntry('navigation')
      ];
      return `<section class="onboard with-masthead setup-page mc00-page">${setupHeader}<div class="onboard-card panel mc00-card" data-mc00-mode="${step}"><div class="mc00-copy"><h1>System Diagnostics</h1><p class="support-copy">Santa-1 Sleigh Recovery</p></div><div class="mc00-visual-wrap"><div class="mc00-sleigh-frame"><div class="sleigh-visual sleigh-stage-1 mc00-sleigh-visual" role="img" aria-label="Santa-1 sleigh system diagnostics visual"><div class="sleigh-glow" aria-hidden="true"></div><img class="sleigh-art" src="./assets/sleigh-stage-1.webp" alt="" aria-hidden="true" fetchpriority="high"><div class="mc00-scan-beam" aria-hidden="true"></div></div></div></div>${systemStatusBank(systems,'mc00-system-bank','mc00')}<div class="mc00-progress-row"><div class="mc00-progress" role="progressbar" aria-label="System diagnostics progress" aria-valuemin="0" aria-valuemax="100" aria-valuenow="0"><span id="mc00ProgressFill"></span></div><strong id="mc00ProgressValue">0%</strong></div><div class="mc00-complete-popup panel" id="mc00CompleteBlock" hidden><div class="mc00-complete-icon" aria-hidden="true"><span class="checkmark-icon checkmark-icon--large"></span></div><h2>Scan Complete</h2><button class="btn primary wide" id="mc00Continue" data-mc00-continue="${step}">Continue</button></div></div></section>`;
    }
    if(step==='brief') return `<section class="onboard with-masthead setup-page briefing-page">${setupHeader}<div class="briefing-welcome">
      <p class="briefing-welcome-kicker">CALLING ALL ELVES!</p>
      <div class="briefing-welcome-progress" aria-label="Onboarding step 1 of 4"><i class="active"></i><i></i><i></i><i></i></div>
      <div class="briefing-welcome-intro"><h1><span class="line-1">UH OH!</span><span class="line-2">SANTA'S SLEIGH</span><span class="line-3">HAS BROKEN DOWN!</span></h1></div>
      <div class="briefing-welcome-art"><img src="./assets/mission-briefing-santa.webp" alt="Santa waving with his sack of presents"></div>
      <p class="briefing-welcome-description"><span>It’s stuck at Silverstone,</span><span>and Christmas is just around the corner.</span><span>Join Santa’s pit crew,</span><span>take on 12 pit stop challenges and</span><span>help get him back to the North Pole in time!</span></p>
      <button type="button" class="btn primary wide briefing-welcome-cta" data-onboard="location"><span>JOIN THE PIT CREW</span></button>
    </div></section>`;
    return `<section class="onboard with-masthead setup-page radar-setup-page location-permission-page">${setupHeader}<div class="location-permission-content">
      <p class="location-permission-kicker">STEP 2 OF 4 · LOCATION</p>
      <div class="location-permission-progress" aria-label="Onboarding step 2 of 4"><i class="complete"></i><i class="active"></i><i></i><i></i></div>
      <h1 class="location-permission-title"><span>LET’S FIND</span><span>YOUR POSITION</span><span>ON THE CIRCUIT!</span></h1>
      <p class="location-permission-description"><span>Enable location so we can track your journey,</span><span>find your next pit stop and unlock challenges</span><span>as you travel around Silverstone.</span></p>
      <div class="location-permission-benefits" aria-label="Location benefits">
        <div class="location-permission-benefit"><span class="location-permission-icon"><img src="./assets/location-circuit-official-guide.webp" alt="" aria-hidden="true"></span><span>See how far it is to your next pit stop</span></div>
        <div class="location-permission-benefit"><span class="location-permission-icon"><img src="./assets/north-pole-flag-brand.webp" alt="" aria-hidden="true"></span><span>Challenges unlock as you drive past</span></div>
      </div>
      <div class="location-permission-actions">
        <button type="button" class="btn primary wide location-permission-cta" data-location="request"><span>ENABLE LOCATION</span></button>
      </div>
    </div></section>`;
  }
  function renderPitCrewOnboarding(){
    const players=Math.max(1,Math.min(4,Number(state.pitCrewPlayers)||1));
    return `<section class="onboard with-masthead setup-page pitcrew-onboard-page">${topBar()}
      <div class="pitcrew-onboard-content">
        <p class="pitcrew-onboard-kicker">STEP 4 OF 4 · PIT CREW</p>
        <div class="pitcrew-onboard-progress" aria-label="Onboarding step 4 of 4"><i class="complete"></i><i class="complete"></i><i class="complete"></i><i class="active"></i></div>
        <h1 class="pitcrew-onboard-title"><span>SANTA IS COUNTING</span><span>ON YOU!</span></h1>
        <div class="pitcrew-players-panel">
          <div class="pitcrew-players-label">HOW MANY ELVES ARE PLAYING?</div>
          <div class="pitcrew-players-controls">
            <button type="button" class="pitcrew-player-adjust" data-pitcrew-players="-1" aria-label="Remove a passenger" ${players<=1?'disabled':''}>−</button>
            <div class="pitcrew-player-count" aria-live="polite"><strong>${players}</strong></div>
            <button type="button" class="pitcrew-player-adjust" data-pitcrew-players="1" aria-label="Add a passenger" ${players>=4?'disabled':''}>+</button>
          </div>
        </div>
        <div class="pitcrew-driver-warning"><div><strong>PASSENGERS ONLY</strong><p>Drivers, keep your eyes on the road and enjoy the lights. Leave the phone to your Pit Crew.</p></div></div>
        <button type="button" class="btn primary wide pitcrew-onboard-cta" data-pitcrew-confirm><span>LET’S GO!</span></button>
      </div>
    </section>`;
  }
  function renderElfOnboarding(){
    return `<section class="onboard with-masthead setup-page elf-setup-page">${topBar()}
      <div class="elf-onboard-content">
        <p class="elf-onboard-kicker">STEP 3 OF 4 · AUDIO</p>
        <div class="elf-onboard-progress" aria-label="Onboarding step 3 of 4"><i class="complete"></i><i class="complete"></i><i class="active"></i><i></i></div>
        <h1 class="elf-onboard-title"><span>TURN UP THE</span><span>CHRISTMAS MAGIC!</span></h1>
        <div class="elf-onboard-art" aria-label="Christmas bell">
          <div class="elf-onboard-portrait"><img src="./assets/mission-audio-bell.webp" alt=""></div>
        </div>
        <p class="elf-onboard-description">Enable audio to hear mission transmissions, music and sound effects as you travel around Silverstone.</p>
        <button type="button" class="btn primary wide elf-onboard-primary" data-elf-onboard="enable"><span>ENABLE AUDIO</span></button>
        <button type="button" class="elf-onboard-secondary" data-elf-onboard="continue">CONTINUE WITHOUT AUDIO</button>
      </div>
    </section>`;
  }

  function renderRadar(){
    const cp=current();
    const modeClass=state.mode==='demo'?' demo-radar-page':'';
    const finalCircuitOverview=state.completed.includes('northern');
    const noGpsOverview=state.mode==='demo';
    const localVirtualCircuitMode=state.mode==='live'&&localTestEnabled&&localTestRouteStatus().ready;
    const circuitMode=noGpsOverview||circuitNavigationActive()||finalCircuitOverview||localVirtualCircuitMode;
    const circuitLayer=(finalCircuitOverview||noGpsOverview)
      ? `<div class="track-radar-map final-overview" id="trackRadarMap" aria-hidden="true"><div class="track-radar-art" id="trackRadarArt"></div></div>`
      : circuitMode
        ? `<div class="track-radar-map waiting" id="trackRadarMap" aria-hidden="true" style="--circuit-radar-zoom:${CIRCUIT_RADAR_ZOOM}"><div class="track-radar-art" id="trackRadarArt"></div><span class="track-radar-target hidden" id="trackRadarTarget"></span></div>`
        : '';
    const userMarker=(finalCircuitOverview||noGpsOverview)?'':'<div class="user-dot"></div>';
    const targetMarker=!(finalCircuitOverview||noGpsOverview)&&cp?'<div class="target-dot hidden"></div>':'';
    return `<section class="radar-page${modeClass}">${statusStrip()}<section class="radar-zone" aria-label="Live checkpoint radar"><section class="radar-wrap"><div class="radar${circuitMode?' circuit-radar':''}${(finalCircuitOverview||noGpsOverview)?' circuit-overview-radar':''}">${circuitLayer}<div class="sweep"></div>${userMarker}${targetMarker}</div></section></section>${radarMessage(cp)}</section>`;
  }
  function missionStatus(cp){
    const idx=checkpointIndex(cp.id);
    if(state.completed.includes(cp.id)) return 'COMPLETE';
    if(state.mode==='demo') return checkpointIndex(cp.id)===state.routeIndex?'AVAILABLE':'LOCKED';
    if(state.available.includes(cp.id)) return 'AVAILABLE';
    if(idx===state.routeIndex) return state.targetInRange?'IN RANGE':'NEXT';
    if(idx<state.routeIndex) return 'AVAILABLE';
    return 'LOCKED';
  }
  function renderMissions(){
    const rows=CHECKPOINTS.filter(c=>c.playable&&isRouteCheckpoint(c)).map(cp=>{
      const status=missionStatus(cp);
      const playable=status==='AVAILABLE'||status==='IN RANGE';
      const interaction=playable?` data-open-mission="${cp.id}" role="button" tabindex="0" aria-label="Open ${cp.name}"`:'';
      const isCareBearsPartner=cp.id==='power'||cp.id==='spirit';
      const partnerCopy=isCareBearsPartner?'<div class="mission-partner-line"><img class="care-bears-index-heart" src="./assets/care-bears-heart-red.webp" alt="Care Bears"><span>IN PARTNERSHIP WITH<br>CARE BEARS</span></div>':'';
      return `<div class="mission-row panel ${status==='COMPLETE'?'done':''} ${status==='AVAILABLE'?'available':''} ${playable?'interactive':''} ${isCareBearsPartner?'partner-row':''}"${interaction}><div class="mission-index">${cp.mc.replace('MC-','')}</div><div class="mission-row-copy"><div class="kicker">${cp.location}</div><h3>${cp.id==='spirit'?'CHRISTMAS SPIRIT<br>CHARGING STATION':cp.name}</h3>${partnerCopy}</div><div class="row-action"><div class="row-status">${status}</div></div></div>`;
    }).join('');
    return `<section class="missions-log"><div class="missions-feed-viewport"><div class="missions-feed-scroll"><div class="list missions-list">${rows}</div></div></div></section>`;
  }
  function renderSleigh(){
    const r=recovery();
    // The ten approved rebuild systems correspond to checkpoints 01–10.
    // Their completion state and percentage remain driven by the existing
    // canonical mission state; this screen changes presentation only.
    const items=[
      ['entry','Battery'],
      ['velocity','Safety Check'],
      ['luffield','Radio'],
      ['power','Magic Engine'],
      ['spirit','Spirit Tank'],
      ['escapade','Reindeer Power'],
      ['comet','Steering'],
      ['jingle','Turbo Boosters'],
      ['lando','Landing Lights'],
      ['aurora','Sat-Nav']
    ];
    const firstPending=items.findIndex(([id])=>!state.completed.includes(id));
    const steps=items.map(([id,label],i)=>{
      const done=state.completed.includes(id);
      const next=!done&&i===firstPending;
      const status=done?'FIXED!':next?'UP NEXT':'NEEDS HELP';
      const kind=done?'done':next?'next':'pending';
      return `<div class="sleigh-repair-row ${kind}"><span class="sleigh-repair-dot" aria-hidden="true"></span><span class="sleigh-repair-name">${label}</span><span class="sleigh-repair-status">${status}</span></div>`;
    }).join('');
    const bars=items.map(([id],i)=>`<span class="sleigh-progress-segment${state.completed.includes(id)?' filled':''}" aria-hidden="true"></span>`).join('');
    return `<section class="sleigh-card sleigh-rebuild-redesign" aria-label="Santa's sleigh rebuild">
      <header class="sleigh-rebuild-heading"><div class="kicker">IN THE GARAGE</div><h1>HOW’S THE<br>SLEIGH?</h1></header>
      <div class="sleigh-reveal-frame" role="img" aria-label="Santa's sleigh ${r}% restored, with repaired sections revealed in colour">
        <img class="sleigh-reveal-grey" src="./assets/north-pole-brand-sleigh.webp" alt="" aria-hidden="true">
        <img class="sleigh-reveal-colour" src="./assets/north-pole-brand-sleigh.webp" alt="" aria-hidden="true" style="clip-path:inset(0 ${100-r}% 0 0)">
      </div>
      <div class="sleigh-progress-row"><div class="sleigh-progress-segments" role="progressbar" aria-label="Sleigh rebuild progress" aria-valuemin="0" aria-valuemax="100" aria-valuenow="${r}">${bars}</div><strong class="sleigh-progress-number">${r}%</strong></div>
      <div class="sleigh-repair-viewport"><div class="sleigh-repair-list" role="region" aria-label="Sleigh systems" tabindex="0"><div class="sleigh-repair-rows">${steps}</div></div><div class="sleigh-scroll-track" aria-hidden="true"><div class="sleigh-scroll-thumb"></div></div></div>
    </section>`;
  }

  function systemStatusBank(systems,extraClass='',dataPrefix=''){
    return `<div class="system-status-bank ${extraClass}">${systems.map((system,i)=>{
      const stateClass=system.state?` is-${system.state}`:'';
      const dataAttr=dataPrefix?` data-${dataPrefix}-system="${system.key}"`:'';
      const iconSrc=system.icon||SYSTEM_STATUS_META[system.key]?.icon||'';
      return `<div class="system-status-item${stateClass}"${dataAttr}><div class="system-status-name"><span class="system-node" aria-hidden="true"></span><img class="system-glyph" src="${iconSrc}" alt="" aria-hidden="true"><span>${system.label}</span></div><div class="system-status-value"${dataPrefix?` data-${dataPrefix}-status="${system.key}"`:''}>${system.status}</div></div>`;
    }).join('')}</div>`;
  }
  function messageActivationLabel(message){
    if(message.key==='opening') return 'MISSION CONTROL';
    if(message.checkpointId){
      const cp=CHECKPOINTS.find(c=>c.id===message.checkpointId||c.mc===message.checkpointId);
      if(cp){
        return cp.name||cp.location||'MISSION CONTROL';
      }
    }
    return message.sender||'MISSION CONTROL';
  }
  // Set true to restore the ELF FM control in Mission Settings.
  const SHOW_ELF_FM_SETTING = false;
  function renderComms(){
    const feed=[...state.messages].sort((a,b)=>b.timestamp-a.timestamp).map(m=>`<article class="comms-message panel ${m.read?'':'unread'}"><div class="comms-message-head"><div class="kicker">${messageActivationLabel(m)}</div><time datetime="${new Date(m.timestamp).toISOString()}">${formatMessageTime(m.timestamp)}</time></div>${['power','spirit','MC-04','MC-05'].includes(m.checkpointId)||['complete:power','complete:spirit'].includes(m.key)?'<div class="comms-partner-line">IN PARTNERSHIP WITH CARE BEARS</div>':''}<h3>${m.title}</h3><p>${m.body}</p></article>`).join('');
    const gpsOn=state.mode==='live'&&state.gpsEnabled!==false;
    const streamReady=Boolean(ELF_STREAM_URL);
    const radioButton=state.elfUnlocked
      ? `<button class="mission-setting-toggle radio-setting ${state.elfAudioOn?'on':'off'}" id="elfAudioToggle" data-elf-audio aria-pressed="${state.elfAudioOn?'true':'false'}" aria-label="ELF FM ${state.elfAudioOn?'on':'off'}" ${streamReady?'':'aria-disabled="true"'}><span class="mission-setting-icon"><img src="./assets/radio-setting-icon.svg" alt=""></span><span class="mission-setting-copy"><span>ELF FM</span></span></button>`
      : `<button class="mission-setting-toggle radio-setting off" data-tune-elf aria-pressed="false" aria-label="Tune ELF FM"><span class="mission-setting-icon"><img src="./assets/radio-setting-icon.svg" alt=""></span><span class="mission-setting-copy"><span>ELF FM</span></span></button>`;
    const gpsClass=state.mode==='demo'?'off':gpsOn?'on':'off';
    const settings=`<section class="mission-settings panel"><div class="mission-settings-head"><div class="kicker">Mission Settings</div></div><div class="mission-settings-grid" style="grid-template-columns:repeat(${SHOW_ELF_FM_SETTING?3:2},minmax(0,1fr))"><div class="mission-setting-toggle mission-setting-status ${gpsClass}" aria-label="GPS Location ${state.mode==='demo'?'off':gpsOn?'active':state.gpsCondition.toLowerCase()}"><span class="mission-setting-icon"><img src="./assets/radar-setup-icon.svg" alt=""></span><span class="mission-setting-copy"><span>GPS Location</span></span></div><button class="mission-setting-toggle ${state.audio?'on':'off'}" data-mission-audio-setting aria-pressed="${state.audio?'true':'false'}" aria-label="Mission Audio ${state.audio?'on':'off'}"><span class="mission-setting-icon">${settingAudioIcon()}</span><span class="mission-setting-copy"><span>Mission Audio</span></span></button>${SHOW_ELF_FM_SETTING?radioButton:''}</div></section>`;
    const feedBody=feed||'<div class="comms-empty panel">No transmissions received.</div>';
    return `${settings}<section class="comms-feed"><div class="comms-section-title"><span>Message Feed</span></div><div class="comms-feed-viewport"><div class="comms-feed-scroll">${feedBody}</div></div></section>`;
  }


  function missionHeader(cp){
    const pitStopNumber=String(cp.mc||'').replace('MC-','').padStart(2,'0');
    const label=`PIT STOP ${pitStopNumber} / ${cp.location}`;
    if(cp.type==='commsrelay'&&cp.id==='luffield'){
      return `<div class="mission-head luffield-head"><div class="meta"><div class="kicker">${label}</div><button class="linkbtn" data-exit-mission>Exit Mission</button></div><h1><span>BOX, BOX,</span><span>HO, HO, HO!</span></h1><p class="support-copy luffield-subtitle"><span class="luffield-subtitle-first">Santa can’t hear us over the engine noise!</span><span class="luffield-subtitle-next">Connect the radio by tapping the links as the signal hits it,</span><span class="luffield-subtitle-next2">so we can call him into the pits.</span></p></div>`;
    }
    if(cp.type==='diagnostics'&&cp.id==='velocity'){
      return `<div class="mission-head diagnostics-head diagnostics-head--santa"><div class="meta"><div class="kicker">${label}</div><button class="linkbtn" data-exit-mission>Exit Mission</button></div><h1><span>SANTA’S</span><span>PARC FERMÉ</span></h1><p class="support-copy"><span>All racing cars get checked in parc fermé, and Santa’s sleigh is no different! Scan every part.</span></p></div>`;
    }
    if(cp.type==='diagnostics'){
      return `<div class="mission-head diagnostics-head"><div class="meta"><div class="kicker">${label}</div><button class="linkbtn" data-exit-mission>Exit Mission</button></div><div class="diagnostics-brand"><img src="./assets/audi-rings-2026.webp" alt="Audi"></div><h1>${cp.name}</h1><p class="support-copy">${missionInstruction(cp.type)}</p></div>`;
    }
    if(cp.type==='activation'){
      return `<div class="mission-head mc01-head"><div class="meta"><div class="kicker">${label}</div><button class="linkbtn" data-exit-mission>Exit Mission</button></div><h1>${cp.name}</h1><p class="support-copy"><span>Uh-oh, Santa's sleigh has run out of battery!</span><span>Connect to the circuit and power it back up.</span></p></div>`;
    }
    if(cp.type==='artifacts'){
      return `<div class="mission-head artifact-head powerup-head"><div class="meta"><div class="kicker">${label}</div><button class="linkbtn" data-exit-mission>Exit Mission</button></div><div class="care-bears-partner-line">IN PARTNERSHIP WITH CARE BEARS</div><h1><span>PIT LANE</span><span>POWER-UP</span></h1><p class="support-copy"><span>Sparkles of Christmas magic are zooming down the pit lane.</span><span>Catch them to power up the sleigh!</span></p></div>`;
    }
    if(cp.type==='spirit'){
      return `<div class="mission-head spirit-head spirit-head--charging"><div class="meta"><div class="kicker">${label}</div><button class="linkbtn" data-exit-mission>Exit Mission</button></div><div class="care-bears-partner-line">IN PARTNERSHIP WITH CARE BEARS</div><h1><span>CHRISTMAS SPIRIT</span><span>CHARGING STATION</span></h1><p class="support-copy spirit-subtitle"><span>The sleigh runs on Christmas spirit, and it’s running low!</span><span>Fill it back up.</span></p></div>`;
    }
    if(cp.type==='power'&&cp.id==='escapade'){
      return `<div class="mission-head raceway-head raceway-head--line"><div class="meta"><div class="kicker">${label}</div><button class="linkbtn" data-exit-mission>Exit Mission</button></div><h1><span>REINDEER</span><span>RACING LINE</span></h1><p class="support-copy">How fast can you go following the racing line?</p></div>`;
    }
    if(cp.type==='comet'&&cp.id==='comet'){
      return `<div class="mission-head comet-head comet-head--corner"><div class="meta"><div class="kicker">${label}</div><button class="linkbtn" data-exit-mission>Exit Mission</button></div><h1><span>COMET’S</span><span>CORNER</span></h1><p class="support-copy">Comet the reindeer is great at steering, but he needs your help with these twisty corners!</p></div>`;
    }
    if(cp.type==='jingle'){
      return `<div class="mission-head sleigh-speed-head"><div class="meta"><div class="kicker">${label}</div><button class="linkbtn" data-exit-mission>Exit Mission</button></div><h1><span>SLEIGH SPEED</span><span>STRAIGHT</span></h1><p class="support-copy"><span>This is the fastest part of the track!</span><span>Score to give Santa a speed boost!</span></p></div>`;
    }
    if(cp.type==='lando'){
      return `<div class="mission-head landing-lights-head"><div class="meta"><div class="kicker">${label}</div><button class="linkbtn" data-exit-mission>Exit Mission</button></div><h1><span>LANDO’S</span><span>LANDING LIGHTS</span></h1><p class="support-copy"><span>Santa needs speedy reactions to land on all those rooftops.</span><span>Are yours as quick as his?</span></p></div>`;
    }
    if(cp.type==='northern'){
      return `<div class="mission-head north-pole-head"><div class="meta"><div class="kicker">${label}</div><button class="linkbtn" data-exit-mission>Exit Mission</button></div><h1><span>NORTH POLE</span><span>POSITION</span></h1><p class="support-copy"><span>The sleigh is on the grid and ready to fly.</span><span>Give Santa the green flag!</span></p></div>`;
    }
    if(cp.type==='lapland'){
      return `<div class="mission-head lapland-head"><div class="meta"><div class="kicker">${label}</div><button class="linkbtn" data-exit-mission>Exit Mission</button></div><h1><span>LIGHTS OUT &amp;</span><span>SLEIGH AWAY</span></h1><p class="support-copy"><span>Final checks, Pit Crew!</span><span>Wake up every part you’ve fixed before the sleigh leaves the garage.</span></p></div>`;
    }
    return `<div class="mission-head"><div class="meta"><div class="kicker">${label}</div><button class="linkbtn" data-exit-mission>Exit Mission</button></div><h1>${cp.name}</h1><p class="support-copy">${missionInstruction(cp.type)}</p></div>`;
  }
  function missionInstruction(type){
    return ({
      activation:'Establish a link with the circuit and route power to Santa-1.',
      diagnostics:'Capture the racing data needed to rebuild Santa-1.',
      radio:'Tune the receiver to 87.7 ELF FM.',
      commsrelay:'Santa can’t hear us over the engine noise! Connect the radio by tapping the links as the signal hits it, so we can call him into the pits.',
      power:'Test Santa-1’s propulsion system.',
      spirit:'Store the energy signatures.',
      placeholder:'This checkpoint is reserved while the final installation game is developed.',
      artifacts:'Collect the energy signatures.',
      comet:'Calibrate Santa-1’s flight controls.',
      jingle:'Restore Santa-1’s guidance system.',
      lando:'Calibrate Santa-1’s flight response.',
      aurora:'Follow the Northern Lights to find the way home to the North Pole.',
      lapland:'Bring Santa-1’s launch systems online.',
      northern:'Authorise Santa-1 for departure.'
    })[type]||'';
  }
  function renderMission(id){
    const cp=id==='elf-radio'?ELF_RADIO_MISSION:CHECKPOINTS.find(c=>c.id===id); if(!cp) return '';
    // Only the twelve circuit activations show the shared multiplayer indicator.
    const multiplayer=cp.id!=='elf-radio'&&Math.max(1,Number(state.pitCrewPlayers)||1)>1;
    const turn=state.missionPlayerTurnId===id?Math.max(1,Math.min(Number(state.pitCrewPlayers)||1,Number(state.missionPlayerTurn)||1)):1;
    const indicator=multiplayer?`<div class="mission-player-turn" aria-label="Player ${turn}"><span class="mission-player-turn-elf" aria-hidden="true"><img src="./assets/pit-crew-santa-helmet-guide.png" alt=""></span><span>PLAYER ${turn}</span></div>`:'';
    // Insert the shared capsule as the first child of the existing game box.
    // Each game's own progress header/markers therefore follow underneath it;
    // when a completion/changeover replaces missionContent, the capsule leaves
    // with the game instead of remaining above the popup.
    const body=missionBody(cp);
    const gameBox=indicator
      ? body.replace(/^(<div\b[^>]*\bmission-instrument\b[^>]*>)/, `$1${indicator}`)
      : body;
    return `<div class="mission-shell mission-${cp.type}">${topBar()}${missionHeader(cp)}<div class="mission-content" id="missionContent">${gameBox}</div></div>`;
  }
  function missionBody(cp){
    switch(cp.type){
      case 'activation': return circuitEntryBody();
      case 'diagnostics': return diagnosticsBody();
      case 'radio': return radioBody();
      case 'commsrelay': return commsRelayBody();
      case 'power': return powerBody();
      case 'spirit': return spiritBody();
      case 'placeholder': return placeholderBody(cp);
      case 'artifacts': return artifactBody();
      case 'comet': return cometBody();
      case 'jingle': return jingleBody();
      case 'lando': return landoBody();
      case 'aurora': return auroraBody();
      case 'lapland': return laplandBody();
      case 'northern': return northernBody();
      default:return '';
    }
  }
  function circuitEntryBody(){
    // Use the radar's exact circuit asset and canonical checkpoint positions.
    const installationMarkers=CHECKPOINTS.filter(cp=>/^MC-(0[1-9]|1[0-2])$/.test(cp.mc)).map((cp,i)=>{
      const point=geoToCircuitPoint(cp.lat,cp.lng);
      if(!point) return '';
      const x=point.x.toFixed(2),y=point.y.toFixed(2);
      return `<g class="mc01-installation-marker" data-mc01-installation="${i}" aria-hidden="true" transform="translate(${x} ${y})"><circle class="mc01-installation-disc" r="3.1"></circle><circle class="mc01-installation-centre" r=".85"></circle></g>`;
    }).join('');
    return `<div class="mission-instrument panel mc01-panel mc01-brand-panel" id="mc01Activation" data-stage="detected">
      <div class="mc01-readout mc01-readout-top">
        <span class="mc01-bolt" aria-hidden="true"><img src="./assets/system-power.svg" alt=""></span>
        <div class="mc01-readout-copy"><span id="mc01StateLabel">Circuit Link</span><strong id="mc01State">Signal Detected</strong></div>
        <div class="mc01-signal-bars" aria-hidden="true"><i></i><i></i><i></i><i></i></div>
      </div>
      <div class="mc01-track-stage" aria-label="Silverstone circuit with installation markers appearing as energy transfers">
        <div class="mc01-restored-track-energy" aria-hidden="true"></div>
        <svg class="mc01-branded-circuit" viewBox="0 0 210 126" preserveAspectRatio="xMidYMid meet" aria-hidden="true">
          <image href="./assets/f1-circuit-red-keyline.svg" width="210" height="126" preserveAspectRatio="xMidYMid meet"></image>
        </svg>
        <svg class="mc01-marker-overlay" viewBox="0 0 210 126" preserveAspectRatio="xMidYMid meet" aria-hidden="true">
          ${installationMarkers}
        </svg>
      </div>
      <div class="mc01-transfer mc01-transfer-bottom" aria-label="Circuit Link energy transfer progress">
        <div class="mc01-transfer-meta"><span>Energy Transfer</span><strong id="mc01TransferValue">0%</strong></div>
        <div class="mc01-transfer-track"><i id="mc01TransferFill"></i></div>
        <button type="button" class="btn primary wide mc01-charge-cta" id="mc01ChargeButton"><span>TAP TO CHARGE</span></button>
      </div>
    </div>`;
  }

  function diagnosticsBody(){
    const sensors=[
      {name:'AERO',key:'aero',icon:'./assets/parc-ferme-aero.webp',viz:`<div class="mc02-icon mc02-icon-aero"><svg class="mc02-svg mc02-aero-svg" viewBox="0 0 210 126" aria-hidden="true"><path class="mc02-aero-frame-path" d="M27.16,11.07V120.66h6V17.08h6V120.64h6V17.08H164.74V120.64h6V17.08h6V120.66h6V11.07ZM49.7,34H160.2V28H49.7Z"/><path class="mc02-aero-ring-path" d="M105,41.51a39.27,39.27,0,1,0,39.27,39.26A39.3,39.3,0,0,0,105,41.51Zm0,72.88a33.62,33.62,0,1,1,33.62-33.62A33.66,33.66,0,0,1,105,114.39Z"/><g class="mc02-aero-fan-group"><path class="mc02-aero-blades-path" d="M105,114.39m14.35-27.73c-1.41.32-4.52.71-6.84-1.35a8.56,8.56,0,0,0,1-2.37c4.32-1.43,10.41-4.22,11.17-12,.86-8.82-8-15.09-14.52-16.73-3.49-.87-6.91.35-8.5,3.05-1.5,2.55-1,5.67,1.27,8.12,1,1.06,2.87,3.56,2.26,6.6H105a8.88,8.88,0,0,0-2.38.33c-3.4-3-8.85-6.9-16-3.68-8.07,3.67-9.09,14.46-7.23,21,1,3.45,3.76,5.8,6.89,5.83h.06c2.94,0,5.36-2,6.34-5.16.42-1.38,1.64-4.26,4.58-5.25a9.18,9.18,0,0,0,1.56,2c-.92,4.45-1.55,11.12,4.79,15.65A12.39,12.39,0,0,0,111,105c5.55,0,11.2-3.17,14.41-6.5,2.5-2.58,3.15-6.15,1.61-8.88S122.62,85.9,119.35,86.66Zm-23-7.24c-4.87,1.25-7.82,5.32-9,9.19-.08.27-.4,1.16-.94,1.16h0c-.41,0-1.15-.47-1.51-1.74-1.1-3.81-1-11.91,4.13-14.25,3.39-1.54,6.13-.29,8.85,1.91A8.6,8.6,0,0,0,96.33,79.42Zm10.19-19.27c.2-.35,1-.76,2.26-.44,3.85,1,10.82,5.09,10.27,10.7-.36,3.71-2.81,5.45-6.07,6.71a8.86,8.86,0,0,0-2.47-3.18c1.35-4.85-.7-9.43-3.46-12.39C106.85,61.34,106.24,60.62,106.52,60.15Zm-5.37,20.62A3.85,3.85,0,1,1,105,84.62,3.85,3.85,0,0,1,101.15,80.77Zm20.2,13.81c-2.76,2.85-9.82,6.82-14.41,3.54-3-2.16-3.31-5.16-2.77-8.6.27,0,.55,0,.83,0a8.71,8.71,0,0,0,3.16-.6c3.52,3.6,8.52,4.1,12.46,3.2.28-.07,1.21-.24,1.48.24S122.27,93.63,121.35,94.58Z"/></g></svg></div>`},
      {name:'STABILITY',key:'stability',icon:'./assets/parc-ferme-stability.webp',viz:`<div class="mc02-icon mc02-icon-stability"><span class="mc02-layer mc02-stability-car"></span><span class="mc02-layer mc02-stability-headlights"></span></div>`},
      {name:'POWER',key:'power',icon:'./assets/parc-ferme-power.webp',viz:`<div class="mc02-icon mc02-icon-power"><svg class="mc02-svg mc02-power-svg" viewBox="0 0 210 126" aria-hidden="true"><path class="mc02-power-gauge-path" d="M105,15.05A72.14,72.14,0,0,0,32.93,87.11a73,73,0,0,0,.77,10.57l.44,3,21.67-3.09-.84-6L39.28,93.82c-.22-2.22-.34-4.47-.34-6.71a65.69,65.69,0,0,1,13.47-39.9L64.67,57.39l3.85-4.63L56.26,42.58a65.89,65.89,0,0,1,45.86-21.44v16h6v-16a65.93,65.93,0,0,1,45.6,21.43L139.11,54.7,141.05,57a47.1,47.1,0,0,1,10.41,36.91l-.64,3.16,25,3.59.44-3a73.21,73.21,0,0,0,.77-10.58A72.15,72.15,0,0,0,105,15.05Z"/><g class="mc02-power-needle-group"><path class="mc02-power-needle-path" d="M171.32,117.08l-64-35.21.06,0-.12,0A5.77,5.77,0,0,0,99.39,89a5.89,5.89,0,0,0,3.16,3.34L170.41,119a1.08,1.08,0,0,0,.91-2Z"/></g></svg></div>`},
      {name:'CONTROL',key:'control',icon:'./assets/parc-ferme-control.webp',viz:`<div class="mc02-icon mc02-icon-control"><span class="mc02-layer mc02-control-wheel"></span><span class="mc02-layer mc02-control-ring"></span></div>`},
      {name:'TRACTION',key:'traction',icon:'./assets/parc-ferme-traction.webp',viz:`<div class="mc02-icon mc02-icon-traction"><span class="mc02-layer mc02-traction-car"></span><span class="mc02-layer mc02-traction-skids"></span><span class="mc02-layer mc02-traction-shine"></span></div>`},
      {name:'RESPONSE',key:'response',icon:'./assets/parc-ferme-response.webp',viz:`<div class="mc02-icon mc02-icon-response"><span class="mc02-layer mc02-response-cones"></span><span class="mc02-layer mc02-response-arrow"></span><span class="mc02-layer mc02-response-shine"></span></div>`}
    ];
    return `<div class="mission-instrument panel diagnostics-panel"><section class="diag-progress-card"><div class="diag-progress-copy"><div class="diag-progress-label">PARTS CHECKED</div><div class="diag-progress-value" id="diagProgressValue">0/6</div></div><div class="diag-progress-track" aria-label="Parts checked progress">${Array.from({length:6},(_,i)=>`<i data-diag-progress="${i}"></i>`).join('')}</div></section><div class="sensor-grid diagnostics-grid">${sensors.map((x,i)=>`<button class="sensor parc-scan-card sensor-${x.key}" data-sensor="${i}" data-diagnostic="${x.key}"><strong class="parc-card-title">${x.name}</strong><span class="sensor-viz-shell"><img class="parc-icon-art" src="${x.icon}" alt="" aria-hidden="true"></span><span class="state">Tap to scan</span></button>`).join('')}</div><button class="btn primary wide parc-complete-cta" id="diagComplete" disabled><span>COMPLETE SCAN</span></button></div>`;
  }

  function radioBody(){return `<div class="mission-instrument panel"><div class="wave transmission-wave" id="radioWave">${'<b></b>'.repeat(24)}</div><div class="frequency"><span id="freqVal">86.4</span> <small>FM</small></div><div class="range-wrap"><input id="freqRange" class="range" type="range" min="86" max="89" value="86.4" step="0.1"><div class="freq-marks"><span>86.0</span><span>87.0</span><span>88.0</span><span>89.0</span></div></div><div class="signal-state" id="signalState">Searching for signal</div><button class="btn primary wide" id="lockSignal" disabled><span>LOCK SIGNAL</span></button></div>`}
  function commsRelayBody(){
    return `<div class="mission-instrument panel comms-relay-panel">
      <div class="relay-progress-head"><span>RADIO LINKS</span><strong id="relayLockedCount">0/4</strong></div>
      <div class="relay-progress-track" aria-label="Radio links checked progress">${Array.from({length:4},(_,i)=>`<i data-relay-progress="${i}"></i>`).join('')}</div>
      <div class="relay-network" id="relayNetwork" aria-label="Radio signal linking North Pole to Santa">
        <svg class="relay-route" viewBox="0 0 100 150" preserveAspectRatio="none" aria-hidden="true">
          <line class="relay-hop-line" data-hop="0" x1="25" y1="25" x2="75" y2="25"></line>
          <line class="relay-hop-line" data-hop="1" x1="75" y1="25" x2="25" y2="75"></line>
          <line class="relay-hop-line" data-hop="2" x1="25" y1="75" x2="75" y2="75"></line>
          <line class="relay-hop-line" data-hop="3" x1="75" y1="75" x2="25" y2="125"></line>
          <line class="relay-hop-line" data-hop="4" x1="25" y1="125" x2="75" y2="125"></line>
        </svg>
        ${Array.from({length:5},(_,i)=>`<span class="relay-carrier-packet" data-carrier="${i}" aria-hidden="true"></span>`).join('')}
        <div class="relay-cell relay-endpoint relay-origin"><span class="relay-radio-icon"><img src="./assets/relay-transmitter-icon.svg" alt="" aria-hidden="true"><b>TX</b></span><small>NORTH POLE</small></div>
        ${[0,1,2,3].map(i=>`<div class="relay-cell relay-capture"><button class="relay-node ${i===0?'active':''}" data-relay="${i}" aria-label="Link ${i+1}"><span class="relay-target"></span><span class="relay-pulse"></span><span class="relay-core">${i+1}</span></button><small>LINK 0${i+1}</small></div>`).join('')}
        <div class="relay-cell relay-endpoint relay-destination"><span class="relay-receiver-icon"><img src="./assets/relay-receiver-hi-spec.svg" alt="" aria-hidden="true"><b>RADIO</b></span><small>SANTA</small></div>
      </div>
      <div class="visually-hidden" id="relayState" aria-live="polite">Relay 01 armed</div>
    </div>`;
  }
  function powerBody(){
    const revSegments=Array.from({length:12},()=>'<i></i>').join('');
    return `<div class="mission-instrument panel power-run-panel">
      <div class="power-arcade" id="powerArcade">
        <div class="power-scanlines" aria-hidden="true"></div>
        <div class="power-hud">
          <div class="power-time-hud"><span>Time</span><strong id="powerRunState">00:00</strong></div>
          <div class="power-speed-hud"><span>MPH</span><strong><b id="powerSpeed">0</b><small>MPH</small></strong></div>
          <div class="power-propulsion-hud"><span>POWER</span><strong id="powerOutput">0%</strong></div>
        </div>
        <div class="power-rev-wrap"><div class="power-rev" id="powerRev">${revSegments}</div></div>
        <div class="power-road-scene" id="powerRoad">
          <div class="power-road-markers" aria-hidden="true"></div>
          <div class="power-sky-sprite" aria-hidden="true"></div>
          <div class="power-ground" aria-hidden="true">
            <div class="power-grass-plane"></div>
            <div class="power-road-plane"></div>
          </div>
          <div class="power-horizon-seam" aria-hidden="true"></div>
          <div class="power-speed-lines" aria-hidden="true">${Array.from({length:12},()=>'<i></i>').join('')}</div>
          <div class="power-car" id="powerCar">
            <img class="power-car-sprite" src="./assets/reindeer-racing-line-f1-up.webp" alt="Top-down Silverstone F1 racing car facing forwards">
            <span class="power-exhaust power-exhaust-left"></span><span class="power-exhaust power-exhaust-right"></span>
          </div>
          <div class="power-burst" id="powerBurst" aria-hidden="true"><i></i><i></i><i></i></div>
        </div>
        <div class="power-max-hold"><span>SPEED LOCK</span><div><i id="powerMaxFill"></i></div><strong id="powerMaxState">STANDBY</strong></div>
      </div>
      <div class="visually-hidden" id="powerState" aria-live="polite">Ready</div>
      <button class="btn primary wide power-accelerator" id="powerAccelerator" aria-label="Press and hold to accelerate">GO, GO GO!</button>
    </div>`;
  }
  function spiritBody(){
    const tankDefs=[
      {side:'left',index:0,key:'purple',rgb:'198,92,255',color:'#c65cff',name:'Purple energy',snowflake:1},
      {side:'left',index:1,key:'green',rgb:'92,245,96',color:'#5cf560',name:'Green energy',snowflake:2},
      {side:'left',index:2,key:'red',rgb:'255,92,116',color:'#ff5c74',name:'Red energy',snowflake:3},
      {side:'left',index:3,key:'blue',rgb:'76,219,255',color:'#4cdbff',name:'Light blue energy',snowflake:4},
      {side:'right',index:0,key:'yellow',rgb:'255,224,84',color:'#ffe054',name:'Yellow energy',snowflake:4},
      {side:'right',index:1,key:'pink',rgb:'255,110,186',color:'#ff6eba',name:'Pink energy',snowflake:3},
      {side:'right',index:2,key:'white',rgb:'247,250,255',color:'#f7faff',name:'White energy',snowflake:2},
      {side:'right',index:3,key:'orange',rgb:'255,122,28',color:'#ff7a1c',name:'Orange energy',snowflake:1}
    ];
    const tankCells=side=>tankDefs.filter(tank=>tank.side===side).map(tank=>`<div class="spirit-tank-cell spirit-tank-${tank.key}" data-spirit-tank="${tank.side}-${tank.index}" data-spirit-color="${tank.key}" data-spirit-rgb="${tank.rgb}" data-spirit-hex="${tank.color}" style="--tank-rgb:${tank.rgb};--tank-color:${tank.color};" aria-label="${tank.name} storage tank">
      <span class="spirit-tank-energy"></span>
      <button type="button" class="spirit-tank-power" data-spirit-charge="${tank.side}-${tank.index}" aria-label="Charge ${tank.name} tank"><span class="spirit-power-bolt" aria-hidden="true"><img src="./assets/care-bears-snowflake-${tank.snowflake}.webp" alt="" draggable="false"></span><span class="spirit-cell-state" aria-hidden="true">TAP TO FILL!</span></button>
    </div>`).join('');
    const stageDots=Array.from({length:8},(_,i)=>`<i data-spirit-stage-dot="${i}"></i>`).join('');
    return `<div class="mission-instrument panel spirit-panel spirit-panel--charging" id="spiritRig" data-stage="0">
      <div class="spirit-score"><span>CHRISTMAS SPIRIT</span><strong><b id="spiritStageNumber">0</b>/8</strong></div>
      <div class="spirit-stage-progress" id="spiritStageProgress" aria-hidden="true">${stageDots}</div>
      <div class="spirit-apparatus" aria-label="Spirit energy storage tanks">
        <div class="spirit-meter spirit-meter-left" aria-hidden="true"><span class="spirit-meter-fill"></span><b class="spirit-meter-marker"></b></div>
        <div class="spirit-bank spirit-bank-left"><div class="spirit-tank-stack">${tankCells('left')}</div></div>
        <div class="spirit-bank spirit-bank-right"><div class="spirit-tank-stack">${tankCells('right')}</div></div>
        <div class="spirit-meter spirit-meter-right" aria-hidden="true"><span class="spirit-meter-fill"></span><b class="spirit-meter-marker"></b></div>
      </div>
    </div>`;
  }
  function placeholderBody(cp){const location=cp?.location||'Checkpoint';return `<div class="mission-instrument panel" style="text-align:center;padding:30px 18px"><div class="onboard-icon">?</div><div class="kicker">${location} / Creative Hold</div><h2 style="font-family:var(--display);text-transform:uppercase;font-size:28px;margin:8px 0">Mission TBC</h2><p class="sub">This checkpoint is reserved while the final installation game is developed. GPS activation, route progression and completion behaviour remain active for testing.</p><button class="btn primary wide" style="margin-top:16px" id="completePlaceholder">Complete Demo Step</button></div>`}
  function artifactBody(){
    return `<div class="mission-instrument panel artifact-panel pit-lane-powerup-panel">
      <div class="artifact-score"><span>SPARKLES CAUGHT</span><strong id="artifactProgress">0/8</strong></div>
      <div class="artifact-progress-track" aria-hidden="true">${Array.from({length:8},(_,i)=>`<i data-artifact-step="${i}"></i>`).join('')}</div>
      <div class="artifact-field" id="artifactField" data-intensity="1" aria-label="Pit Lane Power-Up sparkle playfield">
        <canvas class="starstream-canvas" id="starstreamCanvas" aria-hidden="true"></canvas>
        <div class="starstream-nebula" aria-hidden="true"></div>
        <div class="starstream-vignette" aria-hidden="true"></div>
        <div class="starstream-beam" id="starstreamBeam" aria-hidden="true"><i></i><i></i><i></i></div>
        <div class="artifact-layer" id="artifactLayer"></div>
        <div class="artifact-burst-layer" id="artifactBurstLayer" aria-hidden="true"></div>
      </div>
      <div class="signal-state artifact-state" id="artifactState" aria-hidden="true">Energy signatures detected</div>
    </div>`;
  }
  function cometBody(){
    const lanes=[['L','left'],['D','down'],['U','up'],['R','right']];
    const btnLabel={L:'Left',D:'Down',U:'Up',R:'Right'};
    const arrow=(dir,extra='')=>`<span class="comet-arrow-icon comet-arrow-${dir} ${extra}" aria-hidden="true"><i></i><i></i></span>`;
    return `<div class="mission-instrument panel comet-panel">
      <div class="comet-score"><span>CONTROL CALIBRATION</span><strong id="cometProgress">0 / 10</strong></div>
      <div class="comet-progress-track" aria-hidden="true">${Array.from({length:10},(_,i)=>`<i data-comet-step="${i}"></i>`).join('')}</div>
      <div class="comet-game" id="cometGame" aria-label="Directional flight control calibration game">
        <div class="comet-lanes">${lanes.map(([key])=>`<div class="comet-lane" data-comet-lane="${key}"></div>`).join('')}</div>
        <div class="comet-capture-line" aria-hidden="true"></div>
        <div class="comet-notes" id="cometNotes" aria-hidden="true"></div>
        <div class="comet-hit-flash" id="cometHitFlash"></div>
        <div class="comet-judgement" id="cometJudgement" aria-live="polite"></div>
        <div class="comet-combo" id="cometCombo" aria-live="polite"></div>
      </div>
      <div class="comet-controls">${lanes.map(([key,dir])=>`<button class="comet-btn comet-btn-${dir}" data-arrow="${key}" aria-label="${btnLabel[key]}">${arrow(dir)}</button>`).join('')}</div>
      <div class="visually-hidden" id="cometState" aria-live="polite">Flight controls armed</div>
    </div>`;
  }
  function jingleBody(){
    return `<div class="mission-instrument panel jingle-panel" id="jinglePanel">
      <div class="jingle-progress-head"><span>SPEED BOOSTS</span><strong id="jingleLockCount">0 / 3</strong></div>
      <div class="jingle-lock-track" aria-label="Speed boosts progress">${[1,2,3].map(i=>`<i class="${i===1?'is-next':''}" data-jingle-beam="${i}"></i>`).join('')}</div>
      <div class="jingle-arena is-awaiting-start" id="jingleArena" tabindex="0" role="application" aria-label="Sleigh Speed Straight game. Start the puck, then tap or slide horizontally to steer the paddle and direct the puck into each target.">
        <div class="jingle-grid" aria-hidden="true"><img class="jingle-centre-mark" src="./assets/silverstone-s-mark.webp" alt=""></div>
        <div class="jingle-energy-rail rail-left" aria-hidden="true"><i></i></div>
        <div class="jingle-energy-rail rail-right" aria-hidden="true"><i></i></div>
        <div class="jingle-receiver" id="jingleReceiver" aria-hidden="true"><span></span><i></i></div>
        <div class="jingle-goal-flare" id="jingleGoalFlare" aria-hidden="true"></div>
        <div class="jingle-puck-trail" id="jinglePuckTrail" aria-hidden="true"></div>
        <button type="button" class="jingle-puck is-ready" id="jinglePuck" aria-label="Start Sleigh Speed Straight"><i></i><img class="jingle-play-icon" src="./assets/video-play.svg" alt="" aria-hidden="true"><strong class="jingle-puck-countdown" id="jingleCountdown"></strong></button>
        <div class="jingle-paddle" id="jinglePaddle" aria-hidden="true"><i></i></div>
        <div class="jingle-drag-prompt" id="jinglePrompt"><strong>TAP TO STEER</strong></div>
      </div>
      <div class="jingle-state" id="jingleState" aria-live="polite">Beam 01 ready</div>
    </div>`;
  }
  function landoBody(){
    return `<div class="mission-instrument panel lando-panel">
      <div class="lando-round-head"><span>REACTION TESTS</span><strong id="landoRound">1 / 4</strong></div>
      <div class="lando-progress-track" aria-label="Reaction test progress">
        ${[1,2,3,4].map(i=>`<span class="lando-progress-segment ${i===1?'active':''}" data-lando-progress="${i}"></span>`).join('')}
      </div>
      <div class="lando-gantry-art" id="landoGantry" aria-label="Five column start light gantry with four stacked lamps">
        <img src="./assets/lando-gantry.webp" alt="" aria-hidden="true">
        <div class="lando-light-overlay" aria-hidden="true">
          ${[0,1,2,3,4].map(col=>[0,1,2,3].map(row=>`<span class="lando-lamp" data-col="${col}" data-row="${row}"></span>`).join('')).join('')}
        </div>
      </div>
      <div class="lando-score-grid" aria-label="Recorded reaction times">
        ${[1,2,3,4].map(i=>`<div class="lando-result ${i===1?'active':''}" data-lando-result="${i}"><span class="lando-score-label">GO ${i}</span><strong class="lando-score-placeholder">—</strong></div>`).join('')}
      </div>
      <button class="btn primary wide lando-react-btn" id="reactionBtn">Start Test</button>
    </div>`;
  }
  function auroraBody(){
    const rings=['outer','middle','inner'];
    return `<div class="mission-instrument panel aurora-panel">
      <div class="aurora-atmosphere" aria-hidden="true"></div>
      <div class="aurora-progress-head"><span>Navigation Lock</span><strong id="auroraLockCount">0 / 3</strong></div>
      <div class="aurora-lock-track" id="auroraLockTrack" aria-label="Navigation lock progress">${Array.from({length:3},()=>'<i></i>').join('')}</div>
      <div class="aurora-north" aria-hidden="true"><i></i></div>
      <div class="aurora-dial" id="auroraDial" data-active-ring="outer" role="group" aria-label="Aurora Apex navigation alignment instrument">
        <div class="aurora-field" aria-hidden="true"></div>
        <div class="aurora-target-line" aria-hidden="true"></div>
        <div class="aurora-capture-gate" aria-hidden="true"><i></i></div>
        <div class="aurora-lock-pointer" aria-hidden="true"></div>
        ${rings.map(key=>`<button type="button" class="aurora-ring aurora-ring-${key}" data-aurora-ring="${key}" aria-label="Lock ${key} navigation ring"><img src="./assets/aurora-ring-${key}.webp" alt="" aria-hidden="true"><span class="aurora-lock-notch" aria-hidden="true"></span></button>`).join('')}
        <div class="aurora-charge-pulse" aria-hidden="true"></div>
        <div class="aurora-final-wave" aria-hidden="true"></div>
        <div class="aurora-compass" aria-hidden="true"><span><img class="aurora-compass-mark" src="./assets/north-star-brand-guide.webp" alt=""></span></div>
      </div>
      <button class="btn primary wide aurora-align-btn" type="button" id="auroraAlignBtn">TAP TO ALIGN</button>
      <div class="visually-hidden" id="auroraState" aria-live="polite">Align the active navigation ring with the North Pole axis.</div>
    </div>`;
  }
  function laplandBody(){
    // Ten mission-linked systems, arranged as two balanced five-row columns.
    // Existing system names remain unchanged; MC01/MC02 add CIRCUITRY + DIAGNOSTIC.
    // Row-paired markup is interleaved so the visible columns read in mission order:
    // column 1 = 1–5, column 2 = 6–10.
    const partNames=['BATTERY','SAFETY CHECK','RADIO','MAGIC ENGINE','SPIRIT TANK',
      'REINDEER HARNESS','STEERING','TURBO BOOSTERS','LANDING LIGHTS','SAT-NAV'];
    const systems=[
      'circuitry','propulsion','diagnostic','guidance','comms',
      'control','power','response','core','navigation'
    ].map((key,i)=>({...systemStatusEntry(key),label:partNames[i]}));
    return `<div class="mission-instrument panel lapland-panel" id="laplandPanel" style="--lapland-charge:0">
      <section class="lapland-stage lapland-verification-stage" id="laplandVerificationStage">
        <div class="lapland-online-progress" id="laplandOnlineProgress">
          <div class="lapland-online-head"><span>PARTS AWAKE</span><strong id="laplandOnlineCount">0 / 10</strong></div>
          <div class="lapland-online-track" aria-label="Launch system wake progress">${Array.from({length:10},(_,i)=>`<i data-lapland-progress="${i}"></i>`).join('')}</div>
        </div>
        <div class="lapland-system-bank lapland-card-bank" aria-label="Tap each launch system to wake it for launch">
          ${systems.map(system=>`<button type="button" class="lapland-system-card is-${system.state}" data-verify-system="${system.key}" data-lapland-system="${system.key}" aria-label="Wake ${system.label}"><span class="lapland-card-name">${system.label}</span><span class="lapland-card-state" data-verify-status="${system.key}">TAP</span></button>`).join('')}
        </div>
      </section>
      <section class="lapland-stage lapland-transmission-stage" id="laplandTransmissionStage" hidden>
        <div class="incoming-transmission lapland-incoming lapland-elf-transmission" role="status" aria-label="Incoming ELF Engineering transmission">
          <div class="transmission-wave" aria-hidden="true">${'<b></b>'.repeat(24)}</div>
          <div class="kicker">INCOMING TRANSMISSION</div>
          <h2>ELF ENGINEERING</h2>
          <div class="signal-state lock">SIGNAL LOCKED</div>
        </div>
      </section>
      <section class="lapland-stage lapland-party-stage" id="laplandPartyStage" hidden aria-label="Las Vegas launch celebration">
        <div class="lapland-party-lightshow" aria-hidden="true">
          <i class="lapland-party-wash"></i>
          <i class="lapland-party-beam party-beam-a"></i><i class="lapland-party-beam party-beam-b"></i><i class="lapland-party-beam party-beam-c"></i><i class="lapland-party-reflections"></i>
        </div>
        <div class="lapland-disco-rig" aria-hidden="true"><canvas class="lapland-disco-video" id="laplandDiscoVisual" width="180" height="180"></canvas></div>
        <div class="lapland-party-message">
          <span>SANTA-1</span>
          <i class="lapland-clearance-divider" aria-hidden="true"></i>
          <strong>CLEARED FOR LAUNCH</strong>
        </div>
      </section>
    </div>`;
  }
  function northernBody(){return `<div class="mission-instrument panel northern-panel northern-brand-panel" id="northernPanel">
      <div class="northern-brand-sleigh-frame"><img src="./assets/north-pole-brand-sleigh.webp" alt="Santa's sleigh carrying presents, illustrated in the official Christmas at Silverstone brand style"></div>
      <div class="northern-conditions" aria-label="Final flight conditions">
        <div class="northern-condition" data-flight-check="0"><span>ROUTE</span><strong>WAIT</strong></div>
        <div class="northern-condition" data-flight-check="1"><span>SKIES</span><strong>WAIT</strong></div>
        <div class="northern-condition" data-flight-check="2"><span>REINDEER</span><strong>WAIT</strong></div>
      </div>
      <button class="btn primary wide northern-authorise-btn" id="authoriseFlight" disabled>
        <span class="northern-authorise-label">WAVE THE FLAG!</span>
        <span class="northern-flag-icon" aria-hidden="true"><img src="./assets/north-pole-flag-brand.webp" alt=""></span>
      </button>
      <div class="visually-hidden" id="northernHint" aria-live="polite">Final flight checks in progress.</div>
    </div>`}


  function bindGlobal(){
    document.querySelectorAll('[data-nav]').forEach(b=>{
      if(b.dataset.navBound==='1') return;
      b.dataset.navBound='1';
      b.addEventListener('click',()=>{
        if(b.dataset.nav==='comms') markAllMessagesRead();
        set({nav:b.dataset.nav});
      });
    });
    document.querySelectorAll('[data-read-messages]').forEach(b=>b.addEventListener('click',()=>{markAllMessagesRead();set({nav:'comms'});}));
    document.querySelectorAll('[data-dismiss-messages]').forEach(b=>b.addEventListener('click',dismissMessageAlert));
    document.querySelectorAll('[data-tune-elf]').forEach(b=>b.addEventListener('click',()=>openElfTuner()));
    document.querySelectorAll('[data-elf-onboard]').forEach(b=>b.addEventListener('click',()=>{
      const on=b.dataset.elfOnboard==='enable';
      state.audio=on;
      state.elfPromptSeen=true;save();
      try{ensureAudio(true);if(on)ping(660,.08,.025);}catch{}
      if(!on)stopStatic();
      syncMissionMusic(true,false,on);
      render();
    }));
    document.querySelectorAll('[data-pitcrew-players]').forEach(b=>b.addEventListener('click',()=>{
      const next=Math.max(1,Math.min(4,(Number(state.pitCrewPlayers)||1)+Number(b.dataset.pitcrewPlayers)));
      if(next!==state.pitCrewPlayers){state.pitCrewPlayers=next;save();render();}
    }));
    document.querySelectorAll('[data-pitcrew-confirm]').forEach(b=>b.addEventListener('click',()=>{
      state.pitCrewConfirmed=true;save();render();
    }));
    document.querySelectorAll('[data-elf-audio]').forEach(b=>b.addEventListener('click',toggleElfAudio));
    document.querySelectorAll('[data-mission-audio-setting]').forEach(b=>b.addEventListener('click',toggleMissionAudioSetting));
    document.querySelectorAll('[data-gps-setting]').forEach(b=>b.addEventListener('click',toggleGpsSetting));
    document.querySelectorAll('[data-demo-restart]').forEach(b=>b.addEventListener('click',()=>{
      if(state.mode!=='demo') return;
      clearDemo();
      stopGpsWatch();
      resetGeofenceRuntime();
      if(cleanupMission){ try{cleanupMission();}catch{} cleanupMission=null; }
      state={...defaults};
      resetInstallationMusicZone();
      save();
      render();
    }));
    document.querySelectorAll('[data-onboard]').forEach(b=>b.addEventListener('click',()=>{
      if(state.audio) ensureAudio();
      set({bootDone:b.dataset.onboard});
    }));
    document.querySelectorAll('[data-mc00-continue]').forEach(b=>b.addEventListener('click',()=>continueMc00Sequence(b.dataset.mc00Continue)));
    document.querySelectorAll('[data-audio]').forEach(b=>b.addEventListener('click',()=>{const on=b.dataset.audio==='on';set({audio:on,bootDone:'location'});ensureAudio(true);if(on){ping(660,.1,.03);}}));
    document.querySelectorAll('[data-location]').forEach(b=>b.addEventListener('click',()=>{
      if(b.dataset.location==='demo'){startDemoExperience();return;}
      startLiveExperience();
    }));
    document.querySelectorAll('[data-gps-status]').forEach(b=>b.addEventListener('click',()=>{
      if(b.dataset.gpsStatus==='retry'){reloadLocationOnboarding();return;}
      if(b.dataset.gpsStatus==='demo'){locationOnboardingAttempt++;startDemoExperience();return;}
      if(b.dataset.gpsStatus==='continue'){completeConnectedLocationOnboarding();return;}
    }));
    document.querySelectorAll('[data-start-mission]').forEach(b=>b.addEventListener('click',()=>openMission(b.dataset.startMission)));
    document.querySelectorAll('[data-open-mission]').forEach(row=>{
      const open=()=>openMission(row.dataset.openMission);
      row.addEventListener('click',open);
      row.addEventListener('keydown',e=>{if(e.key==='Enter'||e.key===' '){e.preventDefault();open();}});
    });
    document.querySelectorAll('[data-exit-mission]').forEach(b=>b.addEventListener('click',()=>{if(state.missionOpen==='entry') stopMc01Activation();if(state.missionOpen==='lapland') stopLaplandAudio();const nav=state.missionReturnNav||'radar';set({missionOpen:null,nav});if(nav==='radar')recheckCurrentGps();}));
  }

  function toggleMissionAudioSetting(){
    const on=!state.audio;
    state.audio=on;save();syncMissionMusic(true);if(!state.missionOpen)render();
    if(on){ensureAudio();ping(660,.08,.025);toast('Mission Audio on.');}
    else{if(!narrativeStaticActive)stopStatic();if(northernFlybyAudio&&!northernFlybyAudio.paused){try{northernFlybyAudio.pause();northernFlybyAudio.onended?.();}catch{}}toast('Mission Audio off.');}
  }

  function openElfTuner(){
    ping(780,.06,.04);haptic(25);
    set({missionOpen:'elf-radio',missionReturnNav:'comms'});
  }
  function openMission(id){
    const cp=CHECKPOINTS.find(c=>c.id===id); if(!cp||!cp.playable) return;
    const idx=checkpointIndex(id);
    const allowed=state.mode==='demo'?(idx===state.routeIndex&&!state.completed.includes(id)):(state.completed.includes(id)||state.available.includes(id)||idx<state.routeIndex||(idx===state.routeIndex&&state.targetInRange));
    if(!allowed){toast('Mission is not available yet.');return;}
    // Retain an in-progress turn if the passenger temporarily exited a mission.
    // Starting a different checkpoint begins again with Player 1.
    if(state.missionPlayerTurnId!==id){
      state.missionPlayerTurnId=id;
      state.missionPlayerTurn=1;
      save();
    }
    // MC-01 is a cinematic activation. The Circuit Entry screen begins
    // immediately when opened; there is no second Start Activation control.
    if(id==='entry'&&!state.completed.includes('entry')){
      ping(780,.06,.04);haptic(25);
      triggerCircuitEntry();
      return;
    }
    if(['luffield','lapland','northern'].includes(id)){try{ensureAudio(true);}catch{}}
    if(state.audio&&(id==='comet'||id==='lapland')) beginMissionAudioRadioOverride(id);
    ping(780,.06,.04);haptic(25);
    set({missionOpen:id,missionReturnNav:state.nav});
  }
  function showNorthernLaunchSurge(){
    const el=document.createElement('div');el.className='surge';el.innerHTML=`<div class="surge-copy"><div class="kicker">Northern Flight</div><h1>Launch Authorised</h1><p>Santa-1 is cleared for departure.</p></div>`;document.body.appendChild(el);ping(180,.25,.08);setTimeout(()=>{ping(520,.18,.05);haptic([50,40,90]);},600);setTimeout(()=>el.remove(),2200);
  }
  function showCompletion(title,copy){
    const mc=document.getElementById('missionContent'); if(!mc) return;
    // Intermediate passengers hand directly to the next player once the
    // activation's own end animation has finished. Only the last passenger
    // sees the original Mission Complete / Continue screen.
    const players=Math.max(1,Math.min(4,Number(state.pitCrewPlayers)||1));
    const currentTurn=state.missionPlayerTurnId===state.missionOpen?Math.max(1,Number(state.missionPlayerTurn)||1):1;
    if(state.missionOpen!=='elf-radio'&&currentTurn<players){
      completeCurrent();
      return;
    }
    mc.closest('.mission-shell')?.classList.add('mission-overlay-active');
    mc.innerHTML=`<div class="completion panel mission-complete-dialog"><div class="check" aria-hidden="true"><span class="checkmark-icon checkmark-icon--large"></span></div><h2>Mission Complete</h2><button class="btn primary wide mission-complete-cta" id="returnRadar"><span>CONTINUE</span></button></div>`;
    const continueBtn=document.getElementById('returnRadar');
    let continueCommitted=false;
    const commitContinue=event=>{
      if(continueCommitted)return;
      // Touch/pen commits on pointer-up so iOS cannot swallow the first tap,
      // without re-rendering the page while the finger is still held down.
      // Mouse + keyboard continue to use the normal click path.
      if(event?.type==='pointerup'&&event.pointerType==='mouse')return;
      event?.preventDefault?.();
      event?.stopPropagation?.();
      continueCommitted=true;
      if(continueBtn)continueBtn.disabled=true;
      completeCurrent();
    };
    continueBtn?.addEventListener('pointerup',commitContinue,{passive:false});
    continueBtn?.addEventListener('click',commitContinue);
    ping(880,.14,.05);haptic([30,35,70]);
  }
  function showRadioCompletion(){
    const mc=document.getElementById('missionContent'); if(!mc) return;
    const returnNav=state.missionReturnNav==='comms'?'comms':'radar';
    mc.closest('.mission-shell')?.classList.add('mission-overlay-active');
    mc.innerHTML=`<div class="completion panel mission-complete-dialog"><div class="check" aria-hidden="true"><span class="checkmark-icon checkmark-icon--large"></span></div><h2>SIGNAL LOCKED</h2><button class="btn primary wide mission-complete-cta" id="returnElf"><span>CONTINUE</span></button></div>`;
    document.getElementById('returnElf').onclick=()=>{
      state={...state,elfUnlocked:true,elfPromptSeen:true,missionOpen:null,missionReturnNav:returnNav,nav:returnNav};
      save();render();
    };
    ping(880,.14,.05);haptic([30,35,70]);
  }
  function completeCurrent(){
    const id=state.missionOpen; const idx=checkpointIndex(id); if(idx<0) return;
    const players=Math.max(1,Math.min(4,Number(state.pitCrewPlayers)||1));
    const turn=state.missionPlayerTurnId===id?Math.max(1,Math.min(players,Number(state.missionPlayerTurn)||1)):1;
    if(turn<players){
      // Show a consistent handover after the completed player's existing
      // Mission Complete screen, but do not advance checkpoints yet.
      if(id==='lapland'){
        // Keep the current music position and radio override between players.
        // The track is stopped only on mission exit/final completion.
        laplandPreserveMusicForHandover=false;
      }
      state.missionPlayerTurnId=id;
      state.missionPlayerTurn=turn+1;
      save();
      const mc=document.getElementById('missionContent');
      if(!mc)return;
      mc.closest('.mission-shell')?.classList.add('mission-overlay-active');
      mc.innerHTML=`<div class="mission-player-changeover panel" role="dialog" aria-modal="true" aria-labelledby="playerChangeTitle"><div class="mission-player-changeover-elf" aria-hidden="true"><img src="./assets/pit-crew-santa-helmet-guide.png" alt=""></div><h2 id="playerChangeTitle"><span>YOUR TURN</span><span>PLAYER ${turn+1}</span></h2><button type="button" class="btn primary wide mission-player-changeover-cta" id="playerChangeContinue"><span>CONTINUE</span></button></div>`;
      const next=document.getElementById('playerChangeContinue');
      next?.addEventListener('click',()=>{
        if(state.missionOpen!==id||state.missionPlayerTurnId!==id)return;
        next.disabled=true;
        // Re-rendering resets the ten tiles, but must not restart the music.
        if(id==='lapland')laplandPreserveMusicForHandover=true;
        render();
      },{once:true});
      next?.focus();
      return;
    }
    if(id==='lapland'){
      // Keep ELF FM suppressed through the exit sting, then restore it with a
      // fade only after all Lapland mission audio has finished.
      stopLaplandAudio(true,false);
      playLaplandExitCelebration(()=>endMissionAudioRadioOverride('lapland'));
    }
    const done=state.completed.includes(id)?state.completed:[...state.completed,id];
    const available=state.available.filter(x=>x!==id);
    let routeIndex=normaliseRouteIndex(state.routeIndex);
    if(idx===routeIndex) routeIndex=nextRouteIndex(routeIndex);
    routeIndex=normaliseProgressRouteIndex(routeIndex,done);
    const returnNav=state.missionReturnNav||'radar';
    // Live GPS may already have moved the route on while this mission was open.
    // Never erase the next target's accumulated fixes or confirmed START state.
    const preserveTarget=state.mode==='live'&&routeIndex===state.routeIndex;
    const nextEvidence=upcomingActivationEvidence;
    if(!preserveTarget) resetGeofenceRuntime();
    state={...state,completed:done,available,missionOpen:null,missionPlayerTurn:1,missionPlayerTurnId:null,routeIndex,nav:returnNav,
      ...(!preserveTarget?{targetVisible:false,targetInRange:false,distance:null,lastMessage:'SEARCHING FOR NEXT RECOVERY SIGNAL'}:{})};
    if(state.mode==='demo'){
      clearDemo();
      makeNoGpsCheckpointReady();
    }else if(!preserveTarget){
      primeCurrentCircuitTarget();
      restoreUpcomingActivationEvidence(nextEvidence);
    }
    // Reassess before rendering; cached fixes cannot count as fresh GPS evidence.
    recheckCurrentGps();
    save();checkpointCompletionMessage(id);render();
  }
  function unlockMission(id){
    if(!id||state.completed.includes(id)||state.available.includes(id)) return;
    state.available=[...state.available,id];save();
  }
  let upcomingActivationEvidence=null;
  function resetGeofenceRuntime(){activationHits=0;activationSince=null;outsideSince=null;nextPassSince=null;inRangeLatched=false;upcomingActivationEvidence=null;}
  function passCurrentCheckpoint(reason='passed'){
    const cp=current(); if(!cp) return;
    if(cp.playable&&!state.completed.includes(cp.id)) unlockMission(cp.id);
    const nextEvidence=upcomingActivationEvidence;
    state.routeIndex=nextRouteIndex(state.routeIndex);
    state.targetVisible=false;state.targetInRange=false;state.distance=null;state.lastMessage='SEARCHING FOR NEXT RECOVERY SIGNAL';
    resetGeofenceRuntime();
    // If the guest leaves an activation without completing it, immediately
    // move navigation on to the next checkpoint while keeping the skipped
    // mission stored in Missions for later.
    primeCurrentCircuitTarget();
    restoreUpcomingActivationEvidence(nextEvidence);
    save();
    // Missed checkpoints remain available in Pit Stops without a Comms message.
    updateRadarLive();
  }
  function triggerCircuitEntry(){
    const cp=CHECKPOINTS.find(checkpoint=>checkpoint.id==='entry');
    if(!cp||state.completed.includes('entry')) return;
    const entryIndex=checkpointIndex('entry');
    const retrospectivelyAvailable=state.available.includes('entry')||entryIndex<state.routeIndex;
    const isCurrentTarget=current()?.id==='entry';
    if(!isCurrentTarget&&!retrospectivelyAvailable) return;
    if(state.mode==='demo') clearDemo();
    if(state.missionOpen==='entry') return;
    if(!masterGpsRoute())resetGeofenceRuntime();
    if(state.missionPlayerTurnId!=='entry'){
      state.missionPlayerTurnId='entry';
      state.missionPlayerTurn=1;
    }
    state={...state,missionOpen:'entry',missionReturnNav:state.nav||'radar',...(!masterGpsRoute()?{targetVisible:true,targetInRange:true,lastMessage:'CIRCUIT LINK SIGNAL DETECTED'}:{})};
    save();render();
  }

  // The search animation is theatrical; the outcome is always determined by real GPS.
  // A hard 10-second deadline limits prolonged searching even if permission is stalled.
  let locationOnboardingAttempt=0;
  let locationOnboardingOutcome=null;
  const LOCATION_SEARCH_MIN_MS=2500;
  const LOCATION_SEARCH_TIMEOUT_MS=10000;
  const LOCATION_RETRY_STORAGE=STORAGE+':location-retry';
  let locationReloadPending=false;
  function reloadLocationOnboarding(){
    if(locationReloadPending||state.onboarded||state.bootDone!=='location-result')return;
    locationReloadPending=true;
    try{
      save();
      sessionStorage.setItem(LOCATION_RETRY_STORAGE,'1');
      window.location.reload();
    }catch{
      try{sessionStorage.removeItem(LOCATION_RETRY_STORAGE);}catch{}
      locationReloadPending=false;
      startLiveExperience();
    }
  }
  function resumeLocationOnboardingRetry(){
    let pending=false;
    try{
      pending=sessionStorage.getItem(LOCATION_RETRY_STORAGE)==='1';
      if(pending)sessionStorage.removeItem(LOCATION_RETRY_STORAGE);
    }catch{return false;}
    if(!pending||state.onboarded||state.bootDone!=='location')return false;
    startLiveExperience();
    return true;
  }
  function startLiveExperience(){
    const attempt=++locationOnboardingAttempt;
    locationOnboardingOutcome=null;
    const started=Date.now();
    let settled=false;
    state.bootDone='location-finding';save();render();
    const hardDeadline=setTimeout(()=>finish({status:'failed',reason:'timeout'}),LOCATION_SEARCH_TIMEOUT_MS);
    function finish(outcome){
      if(settled||attempt!==locationOnboardingAttempt)return;
      settled=true;clearTimeout(hardDeadline);
      const minWait=Math.max(0,LOCATION_SEARCH_MIN_MS-(Date.now()-started));
      setTimeout(()=>{
        if(attempt!==locationOnboardingAttempt||state.onboarded||state.bootDone!=='location-finding')return;
        locationOnboardingOutcome=outcome;
        state.bootDone='location-result';save();render();
      },minWait);
    }
    if(!navigator.geolocation){finish({status:'failed',reason:'unavailable'});return;}
    try{
      navigator.geolocation.getCurrentPosition(pos=>{
        if(!Number.isFinite(pos.coords.latitude)||!Number.isFinite(pos.coords.longitude)){
          finish({status:'failed',reason:'unavailable'});return;
        }
        finish({status:'connected',position:pos});
      },err=>{
        finish({status:'failed',reason:err.code===1?'denied':err.code===3?'timeout':'unavailable'});
      },{enableHighAccuracy:true,timeout:LOCATION_SEARCH_TIMEOUT_MS,maximumAge:0});
    }catch{finish({status:'failed',reason:'unavailable'});}
  }
  function completeConnectedLocationOnboarding(){
    const outcome=locationOnboardingOutcome;
    if(state.bootDone!=='location-result'||outcome?.status!=='connected'||!outcome.position)return;
    locationOnboardingAttempt++;
    const pos=outcome.position;
    locationOnboardingOutcome=null;
    state={...state,onboarded:true,bootDone:true,mode:'live',gpsEnabled:true,nav:'radar',routeIndex:normaliseRouteIndex(state.routeIndex||ROUTE_START_INDEX),gpsAccuracy:pos.coords.accuracy,gpsCondition:gpsCondition(pos.coords.accuracy)};
    save();ensureOpeningMessage();render();startGpsWatch();processGps(normalisePosition(pos),true);
  }
  let mc00ScanTimer = null;
  let mc00ScanStartTimer = null;
  let mc00ScanRaf = null;

  function stopMc00Scan(){
    if(mc00ScanTimer){ clearInterval(mc00ScanTimer); mc00ScanTimer = null; }
    if(mc00ScanStartTimer){ clearTimeout(mc00ScanStartTimer); mc00ScanStartTimer = null; }
    if(mc00ScanRaf){ cancelAnimationFrame(mc00ScanRaf); mc00ScanRaf = null; }
  }

  function continueMc00Sequence(mode){
    stopMc00Scan();
    set({ bootDone: 'brief' });
  }

  function bindMc00Scan(step){
    if(step!=='mc00-live') return;
    const card = document.querySelector('.mc00-card');
    const bar = document.getElementById('mc00ProgressFill');
    const value = document.getElementById('mc00ProgressValue');
    const progress = document.querySelector('.mc00-progress');
    const complete = document.getElementById('mc00CompleteBlock');
    const button = document.getElementById('mc00Continue');
    if(!card || !bar || !value || !progress || !complete || !button) return;

    stopMc00Scan();

    const scanSystems = [
      'circuitry','diagnostic','comms','power','core',
      'propulsion','guidance','control','response','navigation'
    ].map((key,index)=>({ key, start:index*9, end:(index+1)*9 }));

    let progressValue = 0;
    const lastStates = new Map();

    const setSystemState = (key,nextState)=>{
      const previous=lastStates.get(key);
      if(previous===nextState) return;
      lastStates.set(key,nextState);
      const item=document.querySelector(`[data-mc00-system="${key}"]`);
      const status=document.querySelector(`[data-mc00-status="${key}"]`);
      if(!item||!status) return;
      item.classList.remove('is-standby','is-checking','is-offline','is-online');
      item.classList.add(`is-${nextState}`);
      status.textContent=nextState==='checking'?'Checking':nextState==='offline'?'Offline':nextState==='online'?'Online':'Standby';
      // System-state changes are visual only; the scan pings are driven by the
      // fixed cadence below so the first sound cannot be lost during AudioContext resume.
    };

    const paint = ()=>{
      bar.style.transform = `scaleX(${progressValue/100})`;
      value.textContent = `${progressValue}%`;
      progress.setAttribute('aria-valuenow', String(progressValue));

      scanSystems.forEach(system=>{
        const nextState = progressValue < system.start
          ? 'standby'
          : progressValue < system.end
            ? 'checking'
            : 'offline';
        setSystemState(system.key,nextState);
      });

      if(progressValue >= 100){
        stopMc00Scan();
        card.classList.add('is-complete');
        complete.hidden = false;
      }
    };

    scanSystems.forEach(system=>setSystemState(system.key,'standby'));
    paint();
    card.classList.remove('is-complete');
    complete.hidden = true;

    // Ten diagnostic pops are locked to the ten system-complete transitions.
    // Each completed system advances the bar by 9%, taking the scan to 90%.
    // Nothing sounds at 0%: the first pop lands exactly as the first system
    // changes to Offline. The distinct completion ping lands at 100%.
    mc00ScanStartTimer = setTimeout(()=>{
      mc00ScanStartTimer = null;
      mc00ScanTimer = setInterval(()=>{
        progressValue = Math.min(100, progressValue + 1);
        paint();
        if(progressValue <= 90 && progressValue % 9 === 0){
          const scanStep = (progressValue / 9) - 1;
          // Restore the original rising diagnostic scale while keeping the
          // corrected cadence locked to each system's Offline transition.
          ping(560 + scanStep * 34,.048,.018);
        }
        if(progressValue === 100){
          ping(860,.12,.05);
          haptic([20,35,65]);
        }
      }, 45);
    }, 180);
  }
  let mc01Timers=[];
  let mc01BloomEl=null;
  let mc01BloomAudio=null;
  let mc01TransferRaf=0;
  let mc01TransferProgress=0;

  function getMc01BloomAudio(){
    if(!mc01BloomAudio){
      mc01BloomAudio=createMissionCue('complete');
      mc01BloomAudio.preload='auto';
      mc01BloomAudio.volume=.92;
    }
    return mc01BloomAudio;
  }

  function stopMc01Bloom(stopAudio=true){
    if(mc01BloomEl){mc01BloomEl.remove();mc01BloomEl=null;}
    if(stopAudio&&mc01BloomAudio){
      try{mc01BloomAudio.pause();mc01BloomAudio.currentTime=0;}catch{}
    }
  }

  function stopMc01Activation(){
    cancelAnimationFrame(mc01TransferRaf);
    mc01TransferRaf=0;
    mc01TransferProgress=0;
    mc01Timers.forEach(clearTimeout);
    mc01Timers=[];
    stopMc01Bloom(true);
  }

  function mc01Later(fn,delay){
    const timer=setTimeout(()=>{
      mc01Timers=mc01Timers.filter(id=>id!==timer);
      fn();
    },delay);
    mc01Timers.push(timer);
  }

  function showMc01EnergyBloom(){
    if(state.missionOpen!=='entry'||mc01BloomEl) return;
    const el=document.createElement('div');
    el.className='mc01-energy-bloom northern-airborne-brand mc01-circuit-brand-bloom';
    el.setAttribute('role','status');
    el.setAttribute('aria-live','polite');
    el.innerHTML=`<div class="mc01-bloom-field" aria-hidden="true"><i></i><i></i><i></i></div><div class="mc01-bloom-copy"><img class="mc01-bloom-mark" src="./assets/silverstone-s-mark.webp" alt=""><div class="kicker">Circuit Link</div><h1>Energy Transfer Complete</h1></div>`;
    document.body.appendChild(el);
    mc01BloomEl=el;
    if(state.audio){
      const audio=getMc01BloomAudio();
      try{audio.currentTime=0;audio.play().catch(()=>{});}catch{}
    }
    haptic([45,35,90]);
  }

  function finishMc01EnergyBloom(){
    if(state.missionOpen!=='entry') return;
    // Build the stable completion state while the full-screen bloom still covers
    // the mission, so there is never a frame where the completed scan reappears.
    showCompletion('Circuit Link Complete','Kinetic energy generated on track has created enough power to initiate Santa-1’s recovery.');
    const bloom=mc01BloomEl;
    if(!bloom) return;
    bloom.classList.add('is-exiting');
    mc01Later(()=>{
      if(bloom.isConnected) bloom.remove();
      if(mc01BloomEl===bloom) mc01BloomEl=null;
    },260);
  }

  function bindCircuitEntryActivation(){
    const panel=document.getElementById('mc01Activation');
    const stateLabel=document.getElementById('mc01StateLabel');
    const stateValue=document.getElementById('mc01State');
    const transferValue=document.getElementById('mc01TransferValue');
    const transferFill=document.getElementById('mc01TransferFill');
    const chargeButton=document.getElementById('mc01ChargeButton');
    const markers=[...panel?.querySelectorAll('[data-mc01-installation]')||[]];
    if(!panel||!stateLabel||!stateValue||!transferFill||!chargeButton) return;

    stopMc01Activation();
    if(state.audio) getMc01BloomAudio();

    const renderProgress=value=>{
      const progress=Math.max(0,Math.min(100,value));
      mc01TransferProgress=progress;
      transferValue.textContent=`${Math.round(progress)}%`;
      transferFill.style.transform=`scaleX(${progress/100})`;
      // Marker reveals remain tied directly to the actual progress percentage.
      // No separate connector or additional marker-activation effect.
      const visible=Math.min(markers.length,Math.floor(progress*markers.length/100+1e-8));
      markers.forEach((marker,i)=>marker.classList.toggle('is-visible',i<visible));
      panel.style.setProperty('--mc01-energy-progress',String(progress/100));
    };
    const setProgress=(value,duration=0)=>{
      cancelAnimationFrame(mc01TransferRaf);
      mc01TransferRaf=0;
      const target=Math.max(0,Math.min(100,Number(value)||0));
      if(!duration){renderProgress(target);return;}
      const from=mc01TransferProgress;
      const start=performance.now();
      const step=now=>{
        if(!panel.isConnected||state.missionOpen!=='entry'){mc01TransferRaf=0;return;}
        const fraction=Math.min(1,(now-start)/duration);
        renderProgress(from+(target-from)*fraction);
        if(fraction<1)mc01TransferRaf=requestAnimationFrame(step);
        else mc01TransferRaf=0;
      };
      mc01TransferRaf=requestAnimationFrame(step);
    };
    const setStage=(stage,label,value)=>{
      if(!panel.isConnected||state.missionOpen!=='entry') return;
      panel.dataset.stage=stage;
      stateLabel.textContent=label;
      stateValue.textContent=value;
    };

    // The first of twelve locations is already active. Each additional tap
    // reveals exactly one marker and increases the transfer bar in lockstep.
    const markerCount=markers.length;
    let activated=markerCount>0?1:0;
    let sequenceStarted=false;
    setStage('detected','Circuit Link','Signal Detected');
    setProgress(markerCount?100/markerCount:0);
    chargeButton.disabled=markerCount<2;
    if(state.audio)ping(560,.08,.025);

    const pulseCircuit=()=>{
      panel.classList.remove('mc01-tap-pulse');
      // Reflow restarts the short, purely visual circuit glow for each tap.
      void panel.offsetWidth;
      panel.classList.add('mc01-tap-pulse');
      mc01Later(()=>panel.classList.remove('mc01-tap-pulse'),420);
    };
    const startFinalSequence=()=>{
      if(sequenceStarted)return;
      sequenceStarted=true;
      chargeButton.disabled=true;
      chargeButton.hidden=true;
      setProgress(100);
      setStage('routing','Circuit Link','Connecting');
      ping(640,.06,.025);
      haptic([18,28,24]);
      // Preserve the original Circuit Link routing, recovery and energy bloom
      // payoff, but start it only after the eleventh deliberate charge tap.
      mc01Later(()=>{
        setStage('transfer','Power Transfer','Routing to Santa-1');
        ping(720,.08,.03);
      },700);
      mc01Later(()=>{
        setStage('recovery','Recovery Sequence','Initiated');
        ping(880,.14,.05);
        haptic([30,35,70]);
      },1650);
      mc01Later(()=>showMc01EnergyBloom(),2450);
      // The established full-screen energy bloom remains for three seconds.
      mc01Later(()=>finishMc01EnergyBloom(),5450);
    };
    chargeButton.addEventListener('click',()=>{
      if(!panel.isConnected||state.missionOpen!=='entry'||sequenceStarted)return;
      if(activated>=markerCount)return;
      activated++;
      setProgress(activated*100/markerCount);
      pulseCircuit();
      ping(560+activated*18,.10,.075);
      haptic(18);
      if(activated>=markerCount)startFinalSequence();
    });
  }
  function startGpsWatch(){
    if(state.gpsEnabled===false||gpsWatchId!==null||!navigator.geolocation) return;
    gpsWatchId=navigator.geolocation.watchPosition(pos=>processGps(normalisePosition(pos)),err=>{
      if(err.code===1){stopGpsWatch();state.gpsEnabled=false;resetInstallationMusicZone();syncMissionMusic();}
      state.gpsCondition=err.code===1?'DENIED':'WAITING';save();updateRadarLive();
    },{enableHighAccuracy:true,maximumAge:1000,timeout:15000});
  }
  function normalisePosition(pos){return {lat:pos.coords.latitude,lng:pos.coords.longitude,accuracy:pos.coords.accuracy,timestamp:pos.timestamp||Date.now()};}
  function stopGpsWatch(){
    if(gpsWatchId!==null&&navigator.geolocation){try{navigator.geolocation.clearWatch(gpsWatchId);}catch{}}
    gpsWatchId=null;
  }
  function disableGpsSetting(){
    stopGpsWatch();
    resetGameplayRouteEvidence();
    lastGps=null;
    resetInstallationMusicZone();
    resetGeofenceRuntime();
    state={...state,gpsEnabled:false,gpsCondition:'OFF',gpsAccuracy:null,targetVisible:false,targetInRange:false,distance:null};
    save();render();toast('GPS location off.');
  }
  function enableGpsSetting(){
    if(!navigator.geolocation){toast('Location services are unavailable on this device.');return;}
    state.gpsEnabled=true;state.gpsCondition='WAITING';save();render();
    navigator.geolocation.getCurrentPosition(pos=>{
      clearDemo();
      resetInstallationMusicZone();
      state={...state,mode:'live',gpsEnabled:true,gpsAccuracy:pos.coords.accuracy,gpsCondition:gpsCondition(pos.coords.accuracy),targetVisible:false,targetInRange:false,distance:null};
      save();render();startGpsWatch();processGps(normalisePosition(pos),true);toast('GPS location on.');
    },err=>{
      state.gpsEnabled=false;state.gpsCondition=err.code===1?'DENIED':'OFF';save();render();toast(err.code===1?'Location permission was denied.':'Unable to enable GPS location.');
    },{enableHighAccuracy:true,timeout:10000,maximumAge:0});
  }
  function toggleGpsSetting(){
    const gpsOn=state.mode==='live'&&state.gpsEnabled!==false;
    if(gpsOn) disableGpsSetting(); else enableGpsSetting();
  }
  // Accumulate the next target's GPS evidence while the current activation
  // is still open. Transfer it when normal route progression hands off.
  function trackUpcomingActivation(cp,nextCfg,fix,now,reliable){
    if(!nextCfg||nextCfg.geofence===false)return;
    if(!state.missionOpen&&upcomingActivationEvidence?.from!==cp.id)return;
    if(upcomingActivationEvidence?.from!==cp.id||upcomingActivationEvidence?.id!==nextCfg.id){
      upcomingActivationEvidence={from:cp.id,id:nextCfg.id,hits:0,since:null,confirmed:false};
    }
    const evidence=upcomingActivationEvidence;
    if(evidence.confirmed)return;
    const distance=distanceMetres(fix.lat,fix.lng,nextCfg.lat,nextCfg.lng);
    if(reliable&&distance<=nextCfg.activationRadius){
      if(evidence.since===null)evidence.since=now;
      evidence.hits++;
      evidence.confirmed=evidence.hits>=ACTIVATION_HITS_REQUIRED&&now-evidence.since>=ACTIVATION_DWELL_MS;
    }else{evidence.hits=0;evidence.since=null;}
  }
  function restoreUpcomingActivationEvidence(evidence){
    if(state.mode!=='live'||state.gpsEnabled===false||!evidence||current()?.id!==evidence.id)return;
    activationHits=evidence.hits;activationSince=evidence.since;
    if(evidence.confirmed){
      inRangeLatched=true;state.targetVisible=true;state.targetInRange=true;
      unlockMission(evidence.id);
    }
  }
  function recheckCurrentGps(){
    if(state.mode==='live'&&state.gpsEnabled!==false&&lastGps)processGps(lastGps,true,true);
  }
  // Master-route navigation is independent of audio and of mission activation.
  // The local test and No GPS profiles retain their existing progression rules.
  let gameplayRouteGeometry=null,gameplayRoutePending=null,gameplayRouteAnchor=null;
  function masterGpsRoute(){return state.mode==='live'&&!localTestEnabled;}
  function circuitNavigationActive(){return state.completed.includes('entry')||(masterGpsRoute()&&state.routeIndex>ROUTE_START_INDEX);}
  function gameplayRoute(){
    if(gameplayRouteGeometry)return gameplayRouteGeometry;
    // Reuse the surveyed start/end coordinates, not the music controller's state.
    const origin=projectGeoToRoute(...MUSIC_ROUTE_POINTS[0][1]).distance;
    const finish=forwardRouteDistance(origin,projectGeoToRoute(...MUSIC_ROUTE_POINTS[MUSIC_ROUTE_POINTS.length-1][2]).distance);
    const checkpoints=CHECKPOINTS.map(cp=>isRouteCheckpoint(cp)?forwardRouteDistance(origin,projectGeoToRoute(cp.lat,cp.lng).distance):null);
    return gameplayRouteGeometry={origin,finish,checkpoints};
  }
  function gameplayRoutePosition(fix){
    const accuracy=Number(fix.accuracy);
    if(!Number.isFinite(accuracy)||accuracy<0||accuracy>NEXT_PASS_ACCURACY_MAX)return null;
    const route=gameplayRoute(),q=geoToCircuitMeters(fix.lat,fix.lng);
    const candidates=[];
    for(const seg of SILVERSTONE_ROUTE_SEGMENTS){
      const vx=seg.b.x-seg.a.x,vy=seg.b.y-seg.a.y,len2=vx*vx+vy*vy;
      const t=len2?Math.max(0,Math.min(1,((q.x-seg.a.x)*vx+(q.y-seg.a.y)*vy)/len2)):0;
      const off=Math.hypot(q.x-seg.a.x-vx*t,q.y-seg.a.y-vy*t);
      if(off<=MUSIC_ROUTE_WIDTH+accuracy)candidates.push({off,d:forwardRouteDistance(route.origin,seg.start+seg.length*t)});
    }
    candidates.sort((a,b)=>a.off-b.off);
    const best=candidates[0];
    if(!best||best.off>MUSIC_ROUTE_WIDTH)return null;
    // Do not choose between physically close but route-distant sections when
    // both lie within the GPS uncertainty. Neighbouring segments at corners
    // are not competing lap sections.
    if(candidates.some(c=>Math.min(forwardRouteDistance(best.d,c.d),forwardRouteDistance(c.d,best.d))>100&&c.off<=best.off+accuracy))return null;
    // The section after the surveyed finish leads back towards Circuit Link.
    // A new session there is treated as approaching the start, not finishing.
    if(best.d>=route.finish&&state.routeIndex===ROUTE_START_INDEX)return {d:best.d-SILVERSTONE_ROUTE_LENGTH,index:ROUTE_START_INDEX};
    let index=ROUTE_START_INDEX;
    while(index<CHECKPOINTS.length){
      const cp=CHECKPOINTS[index];
      // Passing a centre point is not enough: retain the current activation
      // until its existing radius is clearly behind the fix (with uncertainty).
      if(best.d<=route.checkpoints[index]+cp.activationRadius+accuracy||distanceMetres(fix.lat,fix.lng,cp.lat,cp.lng)<=cp.activationRadius)break;
      index=nextRouteIndex(index);
    }
    return {d:best.d,index};
  }
  function resetGameplayRouteEvidence(){gameplayRoutePending=null;gameplayRouteAnchor=null;}
  function recoverGameplayRoute(fix,now){
    if(!masterGpsRoute()){resetGameplayRouteEvidence();return false;}
    const stamp=Number(fix.timestamp);
    if(!Number.isFinite(stamp)||stamp>now+1000||now-stamp>15000){gameplayRoutePending=null;return false;}
    if(gameplayRouteAnchor&&stamp<=gameplayRouteAnchor.stamp||gameplayRoutePending&&stamp<=gameplayRoutePending.stamp)return false;
    const pos=gameplayRoutePosition(fix);
    if(!pos){gameplayRoutePending=null;return false;}
    const anchor=gameplayRouteAnchor;
    const elapsed=anchor?(stamp-anchor.stamp)/1000:Infinity;
    const jump=anchor&&elapsed<15&&(pos.d-anchor.d < -35||pos.d-anchor.d>Math.max(75,elapsed*20+35));
    const idx=normaliseProgressRouteIndex(pos.index,state.completed);
    if(idx<=state.routeIndex){
      gameplayRoutePending=null;
      if(!jump)gameplayRouteAnchor={d:pos.d,stamp};
      return false;
    }
    const pending=gameplayRoutePending;
    if(!pending||stamp-pending.stamp>15000||pos.d-pending.d< -35||pos.d-pending.d>Math.max(75,(stamp-pending.stamp)/1000*20+35)){
      gameplayRoutePending={d:pos.d,first:pos.d,stamp,since:stamp,hits:1,index:idx};return false;
    }
    pending.d=pos.d;pending.stamp=stamp;pending.hits++;pending.index=Math.min(pending.index,idx);
    // A sudden distant jump needs sustained forward movement before accepting
    // a new section; ordinary late entry needs two fresh fixes and normal dwell.
    if(pending.hits<2||stamp-pending.since<NEXT_PASS_DWELL_MS||(jump&&(pending.hits<3||stamp-pending.since<4000||pos.d-pending.first<10)))return false;
    const target=normaliseProgressRouteIndex(pending.index,state.completed);
    gameplayRoutePending=null;gameplayRouteAnchor={d:pos.d,stamp};
    if(target<=state.routeIndex)return false;
    const available=new Set(state.available);
    for(let i=state.routeIndex;i<target;i=nextRouteIndex(i)){
      const cp=CHECKPOINTS[i];if(cp?.playable&&!state.completed.includes(cp.id))available.add(cp.id);
    }
    const nextEvidence=upcomingActivationEvidence;
    state.routeIndex=target;state.available=[...available];
    state.targetVisible=false;state.targetInRange=false;state.distance=null;
    resetGeofenceRuntime();
    restoreUpcomingActivationEvidence(nextEvidence);
    save();
    return true;
  }
  function processGps(fix,force=false,recheckOnly=false){
    if(!fix||!Number.isFinite(fix.lat)||!Number.isFinite(fix.lng)) return;
    lastGps=fix;
    state.gpsAccuracy=fix.accuracy;state.gpsCondition=gpsCondition(fix.accuracy);
    if(IS_ADMIN){updateAdminGps();return;}
    if(!recheckOnly)updateInstallationMusicZone(fix);
    if(!state.onboarded||state.mode!=='live'||state.gpsEnabled===false){save();return;}
    const routeRecovered=!recheckOnly&&recoverGameplayRoute(fix,Date.now());
    if(routeRecovered&&!state.missionOpen&&state.nav==='missions'&&document.querySelector('.missions-log')){renderNavShell();bindGlobal();}
    // Track checkpoints throughout gameplay and completion/changeover screens.
    // updateRadarLive already avoids touching the open mission DOM.
    const cp=current();
    if(!cp){state.targetVisible=false;state.targetInRange=false;state.distance=null;save();updateRadarLive();return;}
    const cfg=activeConfig(cp);
    const d=distanceMetres(fix.lat,fix.lng,cfg.lat,cfg.lng);
    const bearing=bearingDegrees(fix.lat,fix.lng,cfg.lat,cfg.lng);
    state.distance=d;state.bearing=bearing;
    const now=Date.now();
    const accuracy=Number(fix.accuracy);
    const reliable=Number.isFinite(accuracy)&&accuracy<=ACTIVATION_ACCURACY_MAX;
    const passReliable=Number.isFinite(accuracy)&&accuracy<=PASS_ACCURACY_MAX;
    const detectable=Number.isFinite(accuracy)&&accuracy<=DETECTION_ACCURACY_MAX&&d<=cfg.detectionRadius;
    const exitRadius=(cfg.activationRadius||30);
    const nextCp=nextRouteCheckpoint(state.routeIndex);
    const nextCfg=activeConfig(nextCp);
    const nextDistance=nextCfg&&nextCfg.geofence!==false?distanceMetres(fix.lat,fix.lng,nextCfg.lat,nextCfg.lng):Infinity;

    if(recheckOnly){
      // A navigation refresh is not another qualifying GPS observation. Keep
      // the confirmed latch, but never advance hit counters or dwell timers.
      const ready=state.available.includes(cp.id);
      state.targetInRange=inRangeLatched||(ready&&cp.type==='activation'&&!masterGpsRoute());
      state.targetVisible=state.targetInRange||detectable||(cp.type!=='activation'&&circuitNavigationActive());
      if(state.targetInRange&&cp.type!=='activation')inRangeLatched=true;
      save();updateRadarLive();return;
    }
    trackUpcomingActivation(cp,nextCfg,fix,now,reliable);

    // Passing because the following checkpoint is nearby is intentionally much
    // stricter than ordinary detection. This avoids overlapping detection zones
    // skipping a mission: the next checkpoint must be close to its activation
    // zone, the current checkpoint must clearly be behind us, and the evidence
    // must persist across multiple good fixes.
    const nextPassRadius=nextCfg?(nextCfg.activationRadius||30)+20:0;
    const strongNextEvidence=Boolean(
      nextCfg&&
      Number.isFinite(accuracy)&&accuracy<=NEXT_PASS_ACCURACY_MAX&&
      nextDistance<=nextPassRadius&&
      d>exitRadius+15
    );
    if(strongNextEvidence){
      if(!nextPassSince) nextPassSince=now;
    } else nextPassSince=null;
    const nextPassConfirmed=Boolean(nextPassSince&&now-nextPassSince>=NEXT_PASS_DWELL_MS);

    const registerActivationFix=()=>{
      if(reliable&&d<=cfg.activationRadius){
        if(!activationSince) activationSince=now;
        activationHits++;
        return activationHits>=ACTIVATION_HITS_REQUIRED&&now-activationSince>=ACTIVATION_DWELL_MS;
      }
      activationHits=0;activationSince=null;
      return false;
    };

    if(cp.type==='activation'&&!masterGpsRoute()){
      // Preserve the existing local test profile's entry behaviour.
      const activationConfirmed=registerActivationFix();
      const wasAvailable=state.available.includes(cp.id);
      if(activationConfirmed||nextPassConfirmed) unlockMission(cp.id);
      const ready=state.available.includes(cp.id);
      state.targetVisible=detectable||ready;state.targetInRange=ready;
      if(ready&&!wasAvailable&&!state.missionOpen){ping(700,.08,.04);haptic(30);}
      save();updateRadarLive();
      return;
    }

    if(!inRangeLatched){
      // Once Circuit Link has been completed the circuit itself becomes the
      // navigation environment, so the current/next checkpoint remains visible
      // even when it is outside the old proximity-only detection radius.
      state.targetVisible=circuitNavigationActive()?true:detectable;

      // `available` is persisted when a checkpoint has already been entered.
      // This lets a refresh recover the same leave-without-completing behaviour:
      // once a reliable fix confirms the guest is outside that activation radius,
      // navigation can hand off to the next checkpoint without forcing re-entry.
      if(state.available.includes(cp.id)&&passReliable&&d>exitRadius){
        state.targetInRange=false;
        if(!outsideSince) outsideSince=now;
        if(now-outsideSince>=PASS_DWELL_MS){passCurrentCheckpoint('left unlocked activation');recheckCurrentGps();return;}
      } else {
        outsideSince=null;
        if(registerActivationFix()){
          inRangeLatched=true;state.targetVisible=true;state.targetInRange=true;unlockMission(cp.id);
          if(!state.missionOpen){ping(700,.08,.04);haptic(30);}
        }
      }
    } else {
      state.targetVisible=true;state.targetInRange=true;
      // Do not advance a checkpoint on a weak GPS fix. The guest must remain
      // outside the exit radius with a reasonably accurate fix for the full
      // dwell period before the route moves on.
      if(passReliable&&d>exitRadius){
        if(!outsideSince) outsideSince=now;
        if(now-outsideSince>=PASS_DWELL_MS){passCurrentCheckpoint('exit radius');recheckCurrentGps();return;}
      } else outsideSince=null;
    }

    if(nextPassConfirmed&&!state.targetInRange){
      passCurrentCheckpoint('next checkpoint confirmed');
      recheckCurrentGps();
      return;
    }
    save();updateRadarLive();
  }

  function activeRadarGeoPosition(){
    if(state.mode==='demo'){
      if(demoTrackPosition&&Number.isFinite(demoTrackPosition.lat)&&Number.isFinite(demoTrackPosition.lng)) return demoTrackPosition;
      const restored=restoreDemoCircuitPosition();
      if(restored) return restored;
      return null;
    }
    if(lastGps&&Number.isFinite(lastGps.lat)&&Number.isFinite(lastGps.lng)) return lastGps;
    return null;
  }
  function activeRadarCircuitGeoPosition(){
    const fix=activeRadarGeoPosition();
    if(!fix) return null;
    if(state.mode==='live'&&localTestEnabled){
      const virtual=localTestVirtualProjection(fix.lat,fix.lng);
      if(virtual) return virtual;
    }
    return fix;
  }
  function circuitRadarTargetPoint(cp,cfg){
    if(!cp||!cfg) return null;
    if(state.mode==='live'&&localTestEnabled&&localTestRouteStatus().ready){
      // Local coordinates drive geofences, but the visible target remains at the
      // equivalent Silverstone checkpoint so the village walk rehearses the
      // actual circuit journey without feeding local lat/lng into the affine map.
      return geoToCircuitPoint(cp.lat,cp.lng);
    }
    return geoToCircuitPoint(cfg.lat,cfg.lng);
  }

  function primeCurrentCircuitTarget(){
    if(!circuitNavigationActive()) return false;
    const cp=current();
    const cfg=activeConfig(cp);
    if(!cp||!cfg) return false;
    const fix=activeRadarGeoPosition();
    if(!fix) return false;

    let distance=distanceMetres(fix.lat,fix.lng,cfg.lat,cfg.lng);
    if(state.mode==='demo'){
      const fromDistance=Number.isFinite(demoTrackDistance)
        ? normaliseRouteDistance(demoTrackDistance)
        : projectGeoToRoute(fix.lat,fix.lng)?.distance;
      const targetProjection=projectGeoToRoute(cfg.lat,cfg.lng);
      if(Number.isFinite(fromDistance)&&targetProjection) distance=forwardRouteDistance(fromDistance,targetProjection.distance);
    }

    state.targetVisible=true;
    state.targetInRange=false;
    state.distance=distance;
    state.bearing=bearingDegrees(fix.lat,fix.lng,cfg.lat,cfg.lng);
    return true;
  }
  function updateCircuitRadar(cp,cfg){
    const map=document.getElementById('trackRadarMap');
    const art=document.getElementById('trackRadarArt');
    const target=document.getElementById('trackRadarTarget');
    if(!map||!art) return;
    const fix=activeRadarCircuitGeoPosition();
    if(!fix){map.classList.add('waiting');if(target)target.classList.add('hidden');return;}
    const userPoint=geoToCircuitPoint(fix.lat,fix.lng);
    if(!userPoint){map.classList.add('waiting');if(target)target.classList.add('hidden');return;}
    // Keep the user fixed at 50/50 while the original circuit SVG moves below
    // them. Position the artwork completely before revealing the layer so a
    // refresh can never paint the SVG at its uninitialised 0/0 browser default.
    const zoom=CIRCUIT_RADAR_ZOOM;
    const unitPct=zoom*100/CIRCUIT_GEOREFERENCE.viewBoxWidth;
    art.style.left=`calc(50% - ${userPoint.x*unitPct}%)`;
    art.style.top=`calc(50% - ${userPoint.y*unitPct}%)`;
    if(target&&cp&&cfg){
      const targetPoint=circuitRadarTargetPoint(cp,cfg);
      if(targetPoint){
        target.style.left=`calc(50% + ${(targetPoint.x-userPoint.x)*unitPct}%)`;
        target.style.top=`calc(50% + ${(targetPoint.y-userPoint.y)*unitPct}%)`;
        target.classList.toggle('hidden',!state.targetVisible);
      }else target.classList.add('hidden');
    }
    map.classList.remove('waiting');
  }

  function updateRadarLive(){
    refreshMissionImagePreloads();
    if(IS_ADMIN||state.nav!=='radar'||state.missionOpen) return;
    updateCommsBadge();
    const cp=current(); const cfg=activeConfig(cp);
    const gpsValue=document.querySelector('.status-cell:first-child .status-value');
    if(gpsValue){const condition=state.mode==='demo'?'OFF':state.gpsCondition;gpsValue.textContent=condition;gpsValue.className=`status-value gps-${condition.toLowerCase()}`;}
    const sleighValue=document.querySelector('.status-cell:nth-child(2) .status-value'); if(sleighValue)sleighValue.textContent=`${recovery()}%`;
    const checkpointValue=document.querySelector('.status-cell:last-child .status-value');
    if(checkpointValue){const d=distanceToActivation(cp,state.distance);checkpointValue.textContent=!cp?'–':state.mode==='demo'?'READY':state.targetVisible&&Number.isFinite(d)?`${Math.round(d)} M`:'SCANNING';}
    const target=document.querySelector('.target-dot');
    const finalCircuitOverview=state.completed.includes('northern');
    const localVirtualCircuitMode=state.mode==='live'&&localTestEnabled&&localTestRouteStatus().ready;
    const circuitMode=state.mode==='demo'||circuitNavigationActive()||finalCircuitOverview||localVirtualCircuitMode;
    if(masterGpsRoute()&&document.querySelector('.radar-page')&&Boolean(document.getElementById('trackRadarMap'))!==circuitMode){
      renderNavShell();bindGlobal();updateRadarLive();return;
    }
    if(finalCircuitOverview||state.mode==='demo'){
      if(target) target.classList.add('hidden');
      // Final mission state is a static full-circuit overview. GPS/Demo movement
      // no longer translates the artwork, but the radar sweep remains active.
    }else if(circuitMode){
      if(target) target.classList.add('hidden');
      updateCircuitRadar(cp,cfg);
    }else if(target&&cp&&cfg){
      const radial=state.targetInRange?5:Math.max(8,Math.min(39,(Number.isFinite(state.distance)?state.distance/cfg.detectionRadius:1)*39));
      const ang=(Number.isFinite(state.bearing)?state.bearing:0)-90;
      const x=50+Math.cos(toRad(ang))*radial, y=50+Math.sin(toRad(ang))*radial;
      target.style.left=`${x}%`;target.style.top=`${y}%`;target.classList.toggle('hidden',!state.targetVisible);
    }
    const msg=document.getElementById('radarMessage'); if(!msg)return;
    const holder=document.createElement('div');holder.innerHTML=radarMessage(cp).trim();const fresh=holder.firstElementChild;
    if(!fresh)return;
    if(msg.innerHTML!==fresh.innerHTML||msg.className!==fresh.className){
      msg.className=fresh.className;msg.innerHTML=fresh.innerHTML;
      const b=msg.querySelector('[data-start-mission]');if(b)b.addEventListener('click',()=>openMission(b.dataset.startMission));
      const read=msg.querySelector('[data-read-messages]');if(read)read.addEventListener('click',()=>{markAllMessagesRead();set({nav:'comms'});});
      const dismiss=msg.querySelector('[data-dismiss-messages]');if(dismiss)dismiss.addEventListener('click',dismissMessageAlert);
    }
  }

  // Internally retain `demo` as the stored mode identifier so existing progress
  // survives upgrades. The visitor-facing experience is No GPS, not a demo.
  function makeNoGpsCheckpointReady(){
    if(state.mode!=='demo') return;
    const expectedIndex=normaliseProgressRouteIndex(state.routeIndex,state.completed);
    state.routeIndex=expectedIndex;
    state.gpsEnabled=false;
    state.gpsCondition='OFF';
    state.targetVisible=!!current();
    state.targetInRange=!!current();
    state.distance=null;
    state.demoRouteDistance=null;
    demoTrackPosition=null;
    demoTrackDistance=null;
    state.available=[]; // no out-of-order replays in the no-GPS journey
    save();
  }
  function startDemoExperience(){
    clearDemo();
    stopGpsWatch();
    lastGps=null;
    resetGeofenceRuntime();
    state={...state,onboarded:true,bootDone:true,mode:'demo',gpsEnabled:false,nav:'radar',completed:[],available:[],routeIndex:ROUTE_START_INDEX,targetVisible:true,targetInRange:true,distance:null,gpsCondition:'OFF',demoRouteDistance:null};
    makeNoGpsCheckpointReady();
    ensureOpeningMessage();
    render();
  }
  function clearDemo(){
    clearTimeout(demoTimer);clearInterval(demoInterval);
    demoTimer=null;demoInterval=null;
  }
  // Legacy entry points intentionally do not start any simulated movement.
  function rearmDemoRoute(){makeNoGpsCheckpointReady();}
  function forceDemoTarget(){makeNoGpsCheckpointReady();}
  function maybeStartDemoTarget(){makeNoGpsCheckpointReady();}
  function restoreDemoCircuitPosition(){return null;}
  const ADMIN_FIELD_STORAGE='silverstone-mc-field-test-v2';
  let adminGpsHistory=[];
  let adminRefreshTimer=null;

  function loadAdminFieldState(){
    const fallback={testTargetId:null,fieldLog:[],guestSnapshot:null,guestRouteTestActive:false,lastCapture:{}};
    try{
      const parsed=JSON.parse(localStorage.getItem(ADMIN_FIELD_STORAGE)||'{}');
      return {
        ...fallback,
        ...parsed,
        fieldLog:Array.isArray(parsed.fieldLog)?parsed.fieldLog.slice(-100):[],
        lastCapture:parsed.lastCapture&&typeof parsed.lastCapture==='object'?parsed.lastCapture:{}
      };
    }catch{return fallback;}
  }
  let adminFieldState=loadAdminFieldState();
  function saveAdminFieldState(){
    try{localStorage.setItem(ADMIN_FIELD_STORAGE,JSON.stringify({...adminFieldState,fieldLog:(adminFieldState.fieldLog||[]).slice(-100)}));}catch{}
  }
  function adminRouteCheckpoints(){return CHECKPOINTS.filter(cp=>cp.geofence!==false&&isRouteCheckpoint(cp));}
  function adminTestTarget(){
    const wanted=CHECKPOINTS.find(cp=>cp.id===adminFieldState.testTargetId&&cp.geofence!==false);
    return wanted||current()||adminRouteCheckpoints()[0]||null;
  }
  function adminSavedConfig(cp){
    // Diagnostics always follow the currently selected coordinate profile.
    // Survey candidates are stored separately and can never drive guest GPS.
    return activeConfig(cp);
  }
  function adminDistance(cp,fix=lastGps){
    if(!cp||!fix)return null;
    const cfg=activeConfig(cp);
    return cfg?distanceMetres(fix.lat,fix.lng,cfg.lat,cfg.lng):null;
  }
  function adminFormatDistance(value){
    if(!Number.isFinite(value))return '—';
    if(value>=10000)return `${(value/1000).toFixed(1)} km`;
    if(value>=1000)return `${(value/1000).toFixed(2)} km`;
    return `${Math.round(value)} m`;
  }
  function adminNearest(fix=lastGps){
    if(!fix)return null;
    let best=null;
    adminRouteCheckpoints().forEach(cp=>{
      const distance=adminDistance(cp,fix);
      if(Number.isFinite(distance)&&(!best||distance<best.distance))best={cp,distance,cfg:adminSavedConfig(cp)};
    });
    return best;
  }
  function adminGuestStatus(cp){
    if(!cp)return '—';
    const idx=checkpointIndex(cp.id);
    if(state.completed.includes(cp.id))return 'COMPLETED';
    if(state.available.includes(cp.id))return 'AVAILABLE';
    if(idx===normaliseProgressRouteIndex(state.routeIndex,state.completed))return state.targetInRange?'IN RANGE':'ROUTE TARGET';
    if(idx<state.routeIndex)return 'PASSED / PLAYABLE';
    return 'LOCKED';
  }
  function adminDiagnostic(cp,fix=lastGps){
    if(!cp)return null;
    const cfg=activeConfig(cp),distance=fix?distanceMetres(fix.lat,fix.lng,cfg.lat,cfg.lng):null;
    const accuracy=Number(fix?.accuracy);
    const detectionAccuracy=Number.isFinite(accuracy)&&accuracy<=DETECTION_ACCURACY_MAX;
    const activationAccuracy=Number.isFinite(accuracy)&&accuracy<=ACTIVATION_ACCURACY_MAX;
    const passAccuracy=Number.isFinite(accuracy)&&accuracy<=PASS_ACCURACY_MAX;
    const nextPassAccuracy=Number.isFinite(accuracy)&&accuracy<=NEXT_PASS_ACCURACY_MAX;
    const insideDetection=Number.isFinite(distance)&&distance<=cfg.detectionRadius;
    const insideActivation=Number.isFinite(distance)&&distance<=cfg.activationRadius;
    let expected='WAITING FOR GPS';
    if(fix){
      if(!detectionAccuracy)expected='POOR GPS — NO DETECTION';
      else if(!insideDetection)expected='APPROACH';
      else if(!insideActivation)expected='DETECTED';
      else if(!activationAccuracy)expected='DETECTED — WAITING FOR ACCURACY';
      else expected='ACTIVATION CONDITIONS MET';
    }
    return {cp,cfg,distance,accuracy,detectionAccuracy,activationAccuracy,passAccuracy,nextPassAccuracy,insideDetection,insideActivation,expected};
  }
  function adminCurrentFixAge(){return lastGps?Math.max(0,Date.now()-(Number(lastGps.timestamp)||Date.now())):null;}
  function adminCircuitPosition(fix=lastGps){
    if(!fix)return {point:null,projection:null,virtual:null};
    const virtual=localTestEnabled?localTestVirtualProjection(fix.lat,fix.lng):null;
    if(virtual){
      return {point:geoToCircuitPoint(virtual.lat,virtual.lng),projection:virtual,virtual};
    }
    return {point:geoToCircuitPoint(fix.lat,fix.lng),projection:projectGeoToRoute(fix.lat,fix.lng),virtual:null};
  }
  function adminRulePill(label,ok,waiting=false){return `<span class="admin-rule ${waiting?'waiting':ok?'ok':'no'}">${label}: ${waiting?'—':ok?'YES':'NO'}</span>`;}

  function renderAdmin(){
    if(adminRefreshTimer){clearInterval(adminRefreshTimer);adminRefreshTimer=null;}
    const target=adminTestTarget();
    if(target&&adminFieldState.testTargetId!==target.id){adminFieldState.testTargetId=target.id;saveAdminFieldState();}
    const routeStatus=localTestRouteStatus();
    const virtualActive=localTestEnabled&&routeStatus.ready;
    const guestTarget=current();
    app.innerHTML=`<main class="admin-shell admin-shell-simple">
      <header class="admin-head admin-head-simple"><div><div class="kicker">Silverstone Mission Control · Working V2</div><h1>Field Test</h1><p>GPS, installation positions and route testing.</p></div><div class="admin-head-actions"><a class="btn secondary" href="/">Open Mission Control</a><button class="btn danger" id="adminResetProgress">Reset Mission Progress</button></div></header>

      <section class="admin-simple-section admin-gps-simple panel">
        <div class="admin-live-head"><div><div class="kicker">1 · GPS Status</div><h2 id="adminGpsStatus">${lastGps?gpsCondition(lastGps.accuracy):'Not Started'}</h2></div><button class="btn primary" id="adminStartGps">${lastGps?'Restart GPS':'Start Live GPS'}</button></div>
        <div class="admin-gps-primary">
          <div><span>Accuracy</span><strong id="adminAccuracy">—</strong></div>
          <div class="admin-gps-coords"><span>My Position</span><strong><span id="adminLat">—</span><br><span id="adminLng">—</span></strong></div>
          <div><span>Nearest Installation</span><strong id="adminNearest">—</strong><small id="adminNearestDistance">—</small></div>
        </div>
      </section>

      <section class="admin-simple-section admin-installation-simple panel">
        <div class="admin-section-head admin-simple-head"><div><div class="kicker">2 · Test Installation</div><h2>Select & Inspect</h2></div><span class="admin-source">SAFE TEST TARGET</span></div>
        <label class="admin-main-select">Installation<select id="adminTargetSelect">${adminRouteCheckpoints().map(cp=>`<option value="${cp.id}" ${cp.id===target?.id?'selected':''}>${cp.mc} · ${cp.name} · ${cp.location}</option>`).join('')}</select></label>
        <div class="admin-local-route-progress is-ready"><span>Culcheth Local Test</span><strong>${routeStatus.total} FIXED TEST POSITIONS READY</strong><small>Preconfigured village route. No capture/setup walk required.</small></div>
        ${adminCheckpoint(target)}
        <div class="admin-coordinate-mode ${virtualActive?'local-active':'master-active'}">
          <div><span>Coordinate Mode</span><strong>${virtualActive?'CULCHETH LOCAL TEST':'SILVERSTONE MASTER'}</strong><small>${virtualActive?'Only the fixed Culcheth Live GPS profile is active. Guest Radar progress is virtually mapped onto Silverstone; master Silverstone coordinates remain untouched. Demo Mode remains separate.':'Canonical Silverstone coordinates and real circuit georeference are active. Culcheth coordinates are parked in their separate test profile.'}</small></div>
          <div class="admin-mode-actions"><button class="btn small ${virtualActive?'secondary':'success'}" id="adminUseMaster">Silverstone Master</button><button class="btn small ${virtualActive?'success':'secondary'}" id="adminUseLocal">Culcheth Local Test</button></div>
        </div>
      </section>

      <section class="admin-simple-section admin-route-simple panel ${adminFieldState.guestRouteTestActive?'test-active':''}">
        <div class="admin-section-head admin-simple-head"><div><div class="kicker">3 · Route Testing</div><h2>Guest Progress</h2></div>${adminFieldState.guestRouteTestActive?'<span class="admin-source local">TEST ROUTE ACTIVE</span>':'<span class="admin-source">PROTECTED</span>'}</div>
        <div class="admin-route-readout">
          <div><span>Guest Next Checkpoint</span><strong id="adminRouteTarget">${guestTarget?.mc||'Complete'}</strong></div>
          <div><span>Field Test Target</span><strong id="adminTestTargetMetric">${target?.mc||'—'}</strong></div>
          <div><span>Target Guest State</span><strong id="adminActualState">${adminGuestStatus(target)}</strong></div>
        </div>
        <p class="admin-hint">Choosing an installation above does not change guest progress. Use the route-test button only when you deliberately want to exercise the real guest progression engine; the current guest state is saved first.</p>
        <div class="admin-primary-actions"><button class="btn secondary" id="adminSetGuestRoute">Test This Installation In Guest Route</button><button class="btn secondary" id="adminRestoreGuest" ${adminFieldState.guestSnapshot?'':'disabled'}>Restore Guest Progress</button></div>
      </section>

      <details class="admin-advanced panel">
        <summary><span><span class="kicker">Only if needed</span><strong>Advanced Diagnostics</strong></span><span class="admin-advanced-arrow">⌄</span></summary>
        <div class="admin-advanced-body">
          <div class="admin-metrics admin-advanced-metrics">
            <div><span>Fix Age</span><strong id="adminFixAge">—</strong></div><div><span>Route Distance</span><strong id="adminRouteDistance">—</strong></div><div><span>Test Distance</span><strong id="adminTestDistance">—</strong></div><div><span>Virtual Circuit</span><strong id="adminVirtualCircuit">${virtualActive?'ACTIVE':'PARKED'}</strong></div><div><span>Circuit Progress</span><strong id="adminCircuitProgress">—</strong></div><div><span>Local Route Offset</span><strong id="adminOffTrack">—</strong></div><div><span>SVG Position</span><strong id="adminSvgPoint">—</strong></div><div><span>Route Index</span><strong>${state.routeIndex}</strong></div><div><span>Completed</span><strong>${state.completed.length}</strong></div><div><span>Available</span><strong>${state.available.length}</strong></div>
          </div>
          <div class="admin-test-state admin-advanced-state"><span>Expected GPS State</span><strong id="adminExpectedState">—</strong></div>
          <div class="admin-rules" id="adminRuleReadout"></div>
          <p class="admin-hint">Activation: ${ACTIVATION_HITS_REQUIRED} good fixes / ~${(ACTIVATION_DWELL_MS/1000).toFixed(1)} s. Pass evidence: ~${(PASS_DWELL_MS/1000).toFixed(1)} s. Next-checkpoint confirmation: ~${(NEXT_PASS_DWELL_MS/1000).toFixed(1)} s.</p>
          <div class="admin-tool-buttons"><button class="btn secondary" id="adminSnapshot">Save Diagnostic Snapshot</button><button class="btn secondary" id="adminCopySnapshot">Copy Live Diagnostics</button><button class="btn secondary" id="adminExportLog" ${adminFieldState.fieldLog?.length?'':'disabled'}>Copy Field Log (${adminFieldState.fieldLog?.length||0})</button><button class="btn secondary" id="adminClearLog" ${adminFieldState.fieldLog?.length?'':'disabled'}>Clear Field Log</button></div>
          <div class="admin-advanced-divider"></div>
          <div><div class="kicker">Data Tools</div><h3>Survey Candidates & Utilities</h3></div>
          <div class="admin-tool-buttons"><button class="btn secondary" id="adminExport">Copy Survey JSON</button><button class="btn secondary" id="adminTestMessage">Send Test Message</button><button class="btn secondary" id="adminClearMessages">Clear Comms Feed</button><button class="btn secondary" id="adminResetOverrides">Clear Survey Candidates</button></div>
          <textarea id="adminImportText" class="admin-json" placeholder='Paste survey candidate JSON here to import'></textarea><button class="btn secondary" id="adminImport">Import JSON</button>
        </div>
      </details>
    </main>`;
    bindAdmin();updateAdminGps();
    adminRefreshTimer=setInterval(updateAdminGps,1000);
  }

  function adminCheckpoint(cp){
    if(!cp)return '';
    const survey=overrides[cp.id];
    const localPoint=LOCAL_TEST_PRESET.points?.[cp.id];
    const active=activeConfig(cp);
    const editCfg=survey?{...cp,...survey}:{...cp};
    const diag=adminDiagnostic(cp);
    const capture=adminFieldState.lastCapture?.[cp.id];
    return `<div class="admin-selected-installation ${survey?'has-override':''}">
      <div class="admin-selected-head"><div><div class="kicker">${cp.mc} · ${cp.location}</div><h3>${cp.name}</h3></div><span class="admin-source ${localTestEnabled?'local':''}">${localTestEnabled?'CULCHETH LOCAL':'SILVERSTONE MASTER'}</span></div>
      <div class="admin-installation-readout">
        <div><span>Silverstone Master</span><strong>${cp.lat.toFixed(7)}<br>${cp.lng.toFixed(7)}</strong></div>
        <div><span>Culcheth Test</span><strong>${localPoint?`${Number(localPoint.lat).toFixed(7)}<br>${Number(localPoint.lng).toFixed(7)}`:'—'}</strong><small>${localPoint?.label||''}</small></div>
        <div><span>Distance From Me</span><strong data-admin-distance="${cp.id}">${adminFormatDistance(diag?.distance)}</strong></div>
        <div><span>Active Trigger</span><strong>${active.activationRadius} m</strong></div>
      </div>
      <details class="admin-installation-advanced"><summary>Survey / coordinate capture</summary><div class="admin-installation-advanced-body">
        <p class="admin-hint">For on-site surveying only. Captured/saved values below are candidates and never alter either Silverstone Master or the fixed Culcheth Local Test profile.</p>
        <div class="admin-coordinate-editor">
          <label>Candidate latitude<input data-field="lat" data-id="${cp.id}" type="number" step="0.0000001" value="${survey?.lat??cp.lat}"></label>
          <label>Candidate longitude<input data-field="lng" data-id="${cp.id}" type="number" step="0.0000001" value="${survey?.lng??cp.lng}"></label>
        </div>
        ${capture?`<div class="admin-capture-note">Last capture: ${Number(capture.lat).toFixed(7)}, ${Number(capture.lng).toFixed(7)} · accuracy ±${Math.round(capture.accuracy)} m · ${capture.samples} sample${capture.samples===1?'':'s'}</div>`:''}
        <div class="admin-primary-actions"><button class="btn primary" data-admin-current="${cp.id}">Capture My Position</button><button class="btn secondary" data-admin-save="${cp.id}">Save Survey Candidate</button><button class="btn secondary" data-admin-reset="${cp.id}" ${survey?'':'disabled'}>Clear Candidate</button></div>
        <div class="admin-fields"><label>Candidate detection radius (m)<input data-field="detectionRadius" data-id="${cp.id}" type="number" min="10" max="500" step="1" value="${survey?.detectionRadius??cp.detectionRadius}"></label><label>Candidate activation radius (m)<input data-field="activationRadius" data-id="${cp.id}" type="number" min="5" max="200" step="1" value="${survey?.activationRadius??cp.activationRadius}"></label></div>
        <button class="btn small secondary" data-admin-copycoords="${cp.id}">Copy Candidate Coordinates</button>
      </div></details>
    </div>`;
  }

  function bindAdmin(){
    document.getElementById('adminStartGps')?.addEventListener('click',startAdminGps);
    document.getElementById('adminUseMaster')?.addEventListener('click',()=>{
      localTestEnabled=false;
      saveLocalTestMode();
      resetGeofenceRuntime();
      renderAdmin();
      toast('Silverstone Master active. Culcheth test coordinates are parked.');
    });
    document.getElementById('adminUseLocal')?.addEventListener('click',()=>{
      localTestEnabled=true;
      saveLocalTestMode();
      resetGeofenceRuntime();
      renderAdmin();
      toast('Culcheth Local Test active. Silverstone master coordinates are untouched.');
    });
    document.getElementById('adminTargetSelect')?.addEventListener('change',e=>setAdminTestTarget(e.target.value));
    document.querySelectorAll('[data-admin-current]').forEach(b=>b.addEventListener('click',()=>captureAdminPosition(b.dataset.adminCurrent)));
    document.querySelectorAll('[data-admin-copycoords]').forEach(b=>b.addEventListener('click',()=>copyAdminCoords(b.dataset.adminCopycoords)));
    document.querySelectorAll('[data-admin-save]').forEach(b=>b.addEventListener('click',()=>saveAdminCheckpoint(b.dataset.adminSave)));
    document.querySelectorAll('[data-admin-reset]').forEach(b=>b.addEventListener('click',()=>{
      delete overrides[b.dataset.adminReset];
      saveOverrides();
      renderAdmin();
      toast('Survey candidate cleared. Active coordinate profiles are unchanged.');
    }));
    document.getElementById('adminSnapshot')?.addEventListener('click',captureAdminSnapshot);
    document.getElementById('adminCopySnapshot')?.addEventListener('click',copyAdminDiagnostics);
    document.getElementById('adminExportLog')?.addEventListener('click',copyAdminLog);
    document.getElementById('adminClearLog')?.addEventListener('click',()=>{adminFieldState.fieldLog=[];saveAdminFieldState();renderAdmin();toast('Field log cleared.');});
    document.getElementById('adminSetGuestRoute')?.addEventListener('click',setGuestRouteToTestTarget);
    document.getElementById('adminRestoreGuest')?.addEventListener('click',restoreGuestProgressSnapshot);
    document.getElementById('adminExport')?.addEventListener('click',async()=>{const json=JSON.stringify(overrides,null,2);await adminCopyText(json,'Survey candidate JSON copied.','JSON placed in the text box.');});
    document.getElementById('adminTestMessage')?.addEventListener('click',()=>{addMessage(`admin-test:${Date.now()}`,'MISSION CONTROL','TEST TRANSMISSION','This is a local Comms test message generated from the admin page.');toast('Test message added.');});
    document.getElementById('adminClearMessages')?.addEventListener('click',()=>{state.messages=[];state.messageSeq=0;state.messageAlert=false;save();toast('Comms feed cleared.');});
    document.getElementById('adminImport')?.addEventListener('click',()=>{
      try{
        const parsed=JSON.parse(document.getElementById('adminImportText').value||'{}');
        overrides=parsed&&typeof parsed==='object'?parsed:{};
        saveOverrides();
        renderAdmin();
        toast('Survey candidates imported. Active coordinate mode was not changed.');
      }catch{toast('Invalid JSON.');}
    });
    document.getElementById('adminResetOverrides')?.addEventListener('click',()=>{
      if(confirm('Clear all saved survey candidates on this device? Silverstone Master and Culcheth Local Test coordinates are not affected.')){
        overrides={};
        saveOverrides();
        renderAdmin();
        toast('Survey candidates cleared.');
      }
    });
    document.getElementById('adminResetProgress')?.addEventListener('click',()=>{if(confirm('Reset all Mission Control guest progress on this device?')){state={...defaults};save();resetGeofenceRuntime();adminFieldState.guestSnapshot=null;adminFieldState.guestRouteTestActive=false;saveAdminFieldState();renderAdmin();toast('Guest progress reset.');}});
  }

  function setAdminTestTarget(id){
    const cp=CHECKPOINTS.find(c=>c.id===id&&c.geofence!==false);if(!cp)return;
    adminFieldState.testTargetId=id;saveAdminFieldState();renderAdmin();toast(`${cp.mc} selected for isolated diagnostics.`);
  }

  function recordAdminFix(fix){
    if(!fix)return;
    adminGpsHistory=[...adminGpsHistory,fix].filter(item=>Date.now()-(Number(item.timestamp)||0)<=20000).slice(-30);
  }
  function averagedAdminFix(){
    const now=Date.now();
    const recent=adminGpsHistory.filter(f=>now-(Number(f.timestamp)||0)<=12000&&Number.isFinite(f.lat)&&Number.isFinite(f.lng)&&Number.isFinite(Number(f.accuracy)));
    if(!recent.length)return lastGps?{...lastGps,samples:1}:null;
    const best=Math.min(...recent.map(f=>Number(f.accuracy)));
    const usable=recent.filter(f=>Number(f.accuracy)<=Math.max(15,best*1.8));
    let weightTotal=0,latTotal=0,lngTotal=0;
    usable.forEach(f=>{const a=Math.max(1,Number(f.accuracy));const w=1/(a*a);weightTotal+=w;latTotal+=f.lat*w;lngTotal+=f.lng*w;});
    return {lat:latTotal/weightTotal,lng:lngTotal/weightTotal,accuracy:best,timestamp:now,samples:usable.length};
  }
  function captureAdminPosition(id){
    if(!lastGps){toast('Start Live GPS first.');startAdminGps();return;}
    const fix=averagedAdminFix();if(!fix)return;
    const latField=document.querySelector(`[data-field="lat"][data-id="${id}"]`),lngField=document.querySelector(`[data-field="lng"][data-id="${id}"]`);
    if(!latField||!lngField)return;
    latField.value=Number(fix.lat).toFixed(8);lngField.value=Number(fix.lng).toFixed(8);
    adminFieldState.lastCapture[id]={lat:fix.lat,lng:fix.lng,accuracy:fix.accuracy,samples:fix.samples||1,timestamp:fix.timestamp};saveAdminFieldState();
    toast(`Position captured from ${fix.samples||1} recent GPS fix${(fix.samples||1)===1?'':'es'}. Save it as a survey candidate if required.`);
  }
  async function copyAdminCoords(id){
    const lat=Number(document.querySelector(`[data-field="lat"][data-id="${id}"]`)?.value),lng=Number(document.querySelector(`[data-field="lng"][data-id="${id}"]`)?.value);
    if(!Number.isFinite(lat)||!Number.isFinite(lng)){toast('Enter valid coordinates first.');return;}
    const cp=CHECKPOINTS.find(c=>c.id===id);
    await adminCopyText(`${lat.toFixed(8)}, ${lng.toFixed(8)}`,`${cp?.mc||id} candidate coordinates copied.`);
  }

  function saveAdminCheckpoint(id){
    const cp=CHECKPOINTS.find(c=>c.id===id); if(!cp)return;
    const lat=Number(document.querySelector(`[data-field="lat"][data-id="${id}"]`).value),lng=Number(document.querySelector(`[data-field="lng"][data-id="${id}"]`).value);
    if(!Number.isFinite(lat)||!Number.isFinite(lng)){toast('Enter valid coordinates.');return;}
    const next={lat,lng};
    if(cp.geofence!==false){
      const detectionRadius=Number(document.querySelector(`[data-field="detectionRadius"][data-id="${id}"]`).value),activationRadius=Number(document.querySelector(`[data-field="activationRadius"][data-id="${id}"]`).value);
      if(!Number.isFinite(detectionRadius)||!Number.isFinite(activationRadius)||activationRadius>=detectionRadius){toast('Detection radius must be larger than activation radius.');return;}
      next.detectionRadius=detectionRadius;next.activationRadius=activationRadius;
    }
    overrides[id]=next;
    saveOverrides();
    renderAdmin();
    toast(`${cp.mc} survey candidate saved. Active Silverstone/Culcheth coordinates were not changed.`);
  }

  function startAdminGps(){
    if(!navigator.geolocation){toast('Geolocation unavailable.');return;}
    if(adminWatchId!==null)navigator.geolocation.clearWatch(adminWatchId);
    adminGpsHistory=[];
    adminWatchId=navigator.geolocation.watchPosition(pos=>{lastGps=normalisePosition(pos);recordAdminFix(lastGps);updateAdminGps();},()=>toast('Unable to read GPS. Check browser permission.'),{enableHighAccuracy:true,maximumAge:250,timeout:15000});
  }

  function updateAdminGps(){
    if(!IS_ADMIN||!document.getElementById('adminLat'))return;
    const target=adminTestTarget(),diag=adminDiagnostic(target),nearest=adminNearest(),guestTarget=current(),guestDistance=adminDistance(guestTarget,lastGps),circuit=adminCircuitPosition();
    const setText=(id,value)=>{const el=document.getElementById(id);if(el)el.textContent=value;};
    setText('adminGpsStatus',lastGps?gpsCondition(lastGps.accuracy):'Not Started');
    setText('adminLat',lastGps?lastGps.lat.toFixed(7):'—');setText('adminLng',lastGps?lastGps.lng.toFixed(7):'—');
    setText('adminAccuracy',lastGps?`±${Math.round(lastGps.accuracy)} m`:'—');setText('adminFixAge',lastGps?`${(adminCurrentFixAge()/1000).toFixed(1)} s`:'—');
    setText('adminNearest',nearest?`${nearest.cp.mc} ${nearest.cp.name}`:'—');setText('adminNearestDistance',adminFormatDistance(nearest?.distance));
    setText('adminRouteTarget',guestTarget?.mc||'Complete');setText('adminRouteDistance',adminFormatDistance(guestDistance));
    setText('adminTestTargetMetric',target?.mc||'—');setText('adminTestDistance',adminFormatDistance(diag?.distance));
    setText('adminVirtualCircuit',circuit.virtual?'ACTIVE':localTestEnabled?'WAITING FOR GPS':'PARKED');
    setText('adminCircuitProgress',circuit.virtual?`${Math.round(circuit.virtual.progress*100)}%`:'—');
    setText('adminOffTrack',circuit.virtual?adminFormatDistance(circuit.virtual.localOffRouteDistance):'—');
    setText('adminSvgPoint',circuit.point?`${circuit.point.x.toFixed(1)}, ${circuit.point.y.toFixed(1)}`:'—');
    setText('adminExpectedState',diag?.expected||'—');setText('adminActualState',adminGuestStatus(target));
    const rules=document.getElementById('adminRuleReadout');if(rules&&diag)rules.innerHTML=adminRulePill(`GPS ≤${DETECTION_ACCURACY_MAX}m`,diag.detectionAccuracy,!lastGps)+adminRulePill(`Inside detection ${diag.cfg.detectionRadius}m`,diag.insideDetection,!lastGps)+adminRulePill(`GPS ≤${ACTIVATION_ACCURACY_MAX}m`,diag.activationAccuracy,!lastGps)+adminRulePill(`Inside activation ${diag.cfg.activationRadius}m`,diag.insideActivation,!lastGps)+adminRulePill(`Pass GPS ≤${PASS_ACCURACY_MAX}m`,diag.passAccuracy,!lastGps)+adminRulePill(`Next-pass GPS ≤${NEXT_PASS_ACCURACY_MAX}m`,diag.nextPassAccuracy,!lastGps);
    document.querySelectorAll('[data-admin-distance]').forEach(el=>{const cp=CHECKPOINTS.find(c=>c.id===el.dataset.adminDistance);el.textContent=adminFormatDistance(adminDistance(cp));});
  }

  function adminSnapshotPayload(){
    const target=adminTestTarget(),diag=adminDiagnostic(target),nearest=adminNearest(),circuit=adminCircuitPosition(),guestTarget=current();
    return {
      capturedAt:new Date().toISOString(),coordinateMode:localTestEnabled?'CULCHETH_LOCAL_TEST':'MASTER',localPreset:{id:LOCAL_TEST_PRESET.id,name:LOCAL_TEST_PRESET.name,...localTestRouteStatus()},
      gps:lastGps?{lat:lastGps.lat,lng:lastGps.lng,accuracy:lastGps.accuracy,fixAgeMs:adminCurrentFixAge(),condition:gpsCondition(lastGps.accuracy)}:null,
      nearest:nearest?{id:nearest.cp.id,mc:nearest.cp.mc,name:nearest.cp.name,distanceM:nearest.distance}:null,
      testTarget:target?{id:target.id,mc:target.mc,name:target.name,source:diag?.cfg.source,lat:diag?.cfg.lat,lng:diag?.cfg.lng,distanceM:diag?.distance,detectionRadiusM:diag?.cfg.detectionRadius,activationRadiusM:diag?.cfg.activationRadius,expectedState:diag?.expected,guestState:adminGuestStatus(target),insideDetection:diag?.insideDetection,insideActivation:diag?.insideActivation,detectionAccuracyOk:diag?.detectionAccuracy,activationAccuracyOk:diag?.activationAccuracy}:null,
      guestProgress:{mode:state.mode,routeIndex:state.routeIndex,routeTarget:guestTarget?.id||null,completed:[...state.completed],available:[...state.available]},
      circuit:circuit.point?{svgX:circuit.point.x,svgY:circuit.point.y,virtual:Boolean(circuit.virtual),localRouteOffsetM:circuit.virtual?.localOffRouteDistance??null,routeProgress:circuit.virtual?.progress??circuit.projection?.progress??null,fromId:circuit.virtual?.fromId??null,toId:circuit.virtual?.toId??null}:null
    };
  }
  function captureAdminSnapshot(){
    const payload=adminSnapshotPayload();adminFieldState.fieldLog=[...(adminFieldState.fieldLog||[]),payload].slice(-100);saveAdminFieldState();renderAdmin();toast(`Diagnostic snapshot ${adminFieldState.fieldLog.length} saved.`);
  }
  async function copyAdminDiagnostics(){await adminCopyText(JSON.stringify(adminSnapshotPayload(),null,2),'Live diagnostics copied.','Diagnostics placed in the text box.');}
  async function copyAdminLog(){
    const payload={exportedAt:new Date().toISOString(),version:'2.0.0',entries:adminFieldState.fieldLog||[]};
    await adminCopyText(JSON.stringify(payload,null,2),'Field log copied.','Field log placed in the text box.');
  }
  async function adminCopyText(text,success='Copied.',fallback='Text placed in the box.'){
    try{await navigator.clipboard.writeText(text);toast(success);}
    catch{const box=document.getElementById('adminImportText');if(box)box.value=text;toast(fallback);}
  }

  function setGuestRouteToTestTarget(){
    const cp=adminTestTarget(),idx=checkpointIndex(cp?.id);if(!cp||idx<ROUTE_START_INDEX)return;
    if(!adminFieldState.guestSnapshot)adminFieldState.guestSnapshot=JSON.parse(JSON.stringify(state));
    adminFieldState.guestRouteTestActive=true;saveAdminFieldState();
    state={...state,onboarded:true,mode:'live',routeIndex:normaliseRouteIndex(idx),targetVisible:false,targetInRange:false,distance:null,missionOpen:null,nav:'radar'};resetGeofenceRuntime();save();renderAdmin();toast(`${cp.mc} set as guest route target. Original guest progress is saved for restore.`);
  }
  function restoreGuestProgressSnapshot(){
    if(!adminFieldState.guestSnapshot){toast('No guest progress snapshot saved.');return;}
    state={...defaults,...adminFieldState.guestSnapshot};save();resetGeofenceRuntime();adminFieldState.guestSnapshot=null;adminFieldState.guestRouteTestActive=false;saveAdminFieldState();renderAdmin();toast('Saved guest progress restored.');
  }
  function bindMission(id){
    const cp=id==='elf-radio'?ELF_RADIO_MISSION:CHECKPOINTS.find(c=>c.id===id); if(!cp) return;
    if(cp.type==='activation') bindCircuitEntryActivation();
    if(cp.type==='diagnostics') bindDiagnostics();
    if(cp.type==='radio') bindRadio();
    if(cp.type==='commsrelay') bindCommsRelay();
    if(cp.type==='power') bindPower();
    if(cp.type==='spirit') bindSpirit();
    if(cp.type==='placeholder') document.getElementById('completePlaceholder').onclick=()=>showCompletion('Checkpoint Reserved',`${cp.location} is reserved while the final activation game is developed.`);
    if(cp.type==='artifacts') bindArtifacts();
    if(cp.type==='comet') bindComet();
    if(cp.type==='jingle') bindJingle();
    if(cp.type==='lando') bindLando();
    if(cp.type==='aurora') bindAurora();
    if(cp.type==='lapland') bindLapland();
    if(cp.type==='northern') bindNorthern();
  }
  function bindDiagnostics(){
    const done=new Set();
    const durations=[1600,1900,1700,1200,1680,2050];
    const scanAudio=Array.from({length:6},()=>createMissionCue('scan'));
    const captureAudio=createMissionCue('success');
    captureAudio.preload='auto';
    captureAudio.volume=.82;
    const submitAudio=createMissionCue('complete');
    submitAudio.preload='auto';
    submitAudio.volume=.82;
    let busy=false;
    let activeScanAudio=null;
    let fadeTimer=null;

    function playOneShot(audio){
      if(!state.audio||!audio)return;
      try{
        audio.pause();
        audio.currentTime=0;
        const play=audio.play();
        if(play&&typeof play.catch==='function')play.catch(()=>{});
      }catch{}
    }

    function stopDiagnosticScanFx(fade=true){
      if(fadeTimer){clearInterval(fadeTimer);fadeTimer=null;}
      const audio=activeScanAudio;
      if(!audio)return;
      const finish=()=>{
        try{audio.pause();audio.currentTime=0;audio.volume=.72;}catch{}
        if(activeScanAudio===audio)activeScanAudio=null;
      };
      if(!fade||audio.paused){finish();return;}
      const from=Math.max(.01,audio.volume);
      let step=0;
      fadeTimer=setInterval(()=>{
        step+=1;
        try{audio.volume=Math.max(0,from*(1-step/6));}catch{}
        if(step>=6){
          clearInterval(fadeTimer);fadeTimer=null;finish();
        }
      },24);
    }

    function playDiagnosticScanFx(index){
      if(!state.audio)return;
      stopDiagnosticScanFx(false);
      const audio=scanAudio[index];
      if(!audio)return;
      activeScanAudio=audio;
      try{
        audio.pause();
        audio.currentTime=0;
        audio.volume=.72;
        const play=audio.play();
        if(play&&typeof play.catch==='function')play.catch(()=>{if(activeScanAudio===audio)activeScanAudio=null;});
      }catch{if(activeScanAudio===audio)activeScanAudio=null;}
    }

    scanAudio.forEach(audio=>audio.addEventListener('ended',()=>{
      if(activeScanAudio===audio){audio.volume=.72;activeScanAudio=null;}
    }));

    function updateDiagProgress(count){
      const value=document.getElementById('diagProgressValue');
      if(value)value.textContent=`${count}/6`;
      document.querySelectorAll('[data-diag-progress]').forEach((node,index)=>{
        node.classList.toggle('is-complete',index<count);
      });
    }
    updateDiagProgress(0);

    document.querySelectorAll('[data-sensor]').forEach(btn=>btn.onclick=()=>{
      const i=Number(btn.dataset.sensor);
      if(done.has(i)||busy)return;
      busy=true;
      document.querySelectorAll('[data-sensor]').forEach(other=>{ if(other!==btn&&!other.classList.contains('done')) other.classList.add('scan-locked'); });
      btn.classList.add('active');
      btn.querySelector('.state').textContent='CHECKING....';
      updateDiagProgress(done.size);
      playDiagnosticScanFx(i);
      haptic(12);
      setTimeout(()=>{
        stopDiagnosticScanFx(true);
        done.add(i);
        btn.classList.remove('active');
        btn.classList.add('done');
        btn.querySelector('.state').textContent='CHECKED!';
        updateDiagProgress(done.size);
        document.querySelectorAll('[data-sensor]').forEach(other=>other.classList.remove('scan-locked'));
        playOneShot(captureAudio);
        haptic(24);
        busy=false;
        if(done.size===6)document.getElementById('diagComplete').disabled=false;
      },durations[i]||1800);
    });
    document.getElementById('diagComplete').onclick=()=>{
      stopDiagnosticScanFx(false);
      playOneShot(submitAudio);
      showCompletion('Performance Scan Complete','The racing performance data has been captured and is ready to support Santa-1’s recovery systems.');
    };
  }
  async function completeElfTuning(){
    stopStatic();
    state.elfUnlocked=true;
    const audio=getElfAudio();
    let playing=false;
    if(audio){
      try{
        audio.volume=1;
        await audio.play();
        playing=true;
      }catch{
        playing=false;
      }
    }
    elfTunerPreviewActive=false;
    state.elfAudioOn=playing;
    save();
    showRadioCompletion();
    if(!playing) toast('Signal tuned. Use ELF FM in Comms to start the stream.');
  }
  function bindRadio(){
    const range=document.getElementById('freqRange'), val=document.getElementById('freqVal'), st=document.getElementById('signalState'), btn=document.getElementById('lockSignal'), wave=document.getElementById('radioWave');
    startStatic(.095);
    startElfTunerPreview().then(started=>{if(!started) st.textContent='Move the tuner to locate the signal';});
    let wasLocked=false;
    const update=()=>{
      const f=Number(range.value);
      val.textContent=f.toFixed(1);
      const delta=Math.abs(f-87.7);
      const distanceMix=Math.max(0,Math.min(1,delta/1.1));
      setStatic(.006+distanceMix*.089);
      setElfTunerPreview(delta);
      if(delta<.051){
        st.textContent='Signal acquired';st.classList.add('lock');btn.disabled=false;wave.classList.add('locked');
        if(!wasLocked){ping(920,.06,.02);haptic(20);wasLocked=true;}
      } else {
        wasLocked=false;
        st.textContent=delta<.15?'Signal almost clear…':delta<.4?'Signal resolving…':delta<.8?'Weak signal…':'Searching for signal';
        st.classList.remove('lock');btn.disabled=true;wave.classList.remove('locked');
      }
    };
    range.oninput=update;update();
    btn.onclick=()=>{completeElfTuning();};
    cleanupMission=()=>{stopStatic();stopElfTunerPreview();};
  }
  function bindCommsRelay(){
    const nodes=[...document.querySelectorAll('[data-relay]')];
    const hops=[...document.querySelectorAll('[data-hop]')];
    const stateEl=document.getElementById('relayState');
    const progressCount=document.getElementById('relayLockedCount');
    const progressHead=document.querySelector('.relay-progress-head');
    const progressBars=[...document.querySelectorAll('[data-relay-progress]')];
    const cycles=[1900,1650,1450,1300];
    const relayFxShort=createMissionCue('success');
    const relayFxFull=createMissionCue('complete');
    const relayFxMiss=createMissionCue('error');
    [relayFxShort,relayFxFull,relayFxMiss].forEach(a=>{a.preload='auto';try{a.load();}catch{}});
    function playRelayFx(a,volume=.9){
      if(!state.audio||!a)return;
      try{a.pause();a.currentTime=0;a.volume=volume;const p=a.play();if(p&&typeof p.catch==='function')p.catch(()=>{});}catch{}
    }
    function stopRelayFx(){[relayFxShort,relayFxFull,relayFxMiss].forEach(a=>{try{a.pause();a.currentTime=0;}catch{}});}
    let stage=0,phase=0,start=performance.now(),raf=0,locked=false,finishing=false;
    let finalHandoffRaf=0,incomingTimer=0;
    const FINAL_HANDOFF_MS=1400; // Visible carrier: LINK 04 -> RADIO.
    const santa=getSantaCommsAudio();
    try{santa.load();prepareNarrativeVoice(santa);}catch{}
    const routeSvg=document.querySelector('.relay-route');
    const relayNetwork=document.getElementById('relayNetwork');
    const carrierPackets=[...document.querySelectorAll('[data-carrier]')];
    let carrierSegments=[];
    let capturePhase=.66;
    const routePoints=[document.querySelector('.relay-origin .relay-radio-icon'),...nodes,document.querySelector('.relay-destination .relay-receiver-icon')];
    function alignRelayRoute(){
      if(!routeSvg||!relayNetwork)return;
      const sr=routeSvg.getBoundingClientRect();
      const nr=relayNetwork.getBoundingClientRect();
      if(!sr.width||!sr.height||!nr.width||!nr.height)return;
      const toSvgPoint=(el)=>{const r=el?.getBoundingClientRect();return r?{x:((r.left+r.width/2-sr.left)/sr.width)*100,y:((r.top+r.height/2-sr.top)/sr.height)*150}:null;};
      const toPixelPoint=(el)=>{const r=el?.getBoundingClientRect();return r?{x:r.left+r.width/2-nr.left,y:r.top+r.height/2-nr.top}:null;};
      const svgPts=routePoints.map(toSvgPoint);
      const pixelPts=routePoints.map(toPixelPoint);
      hops.forEach((line,i)=>{const a=svgPts[i],b=svgPts[i+1];if(!a||!b)return;line.setAttribute('x1',a.x.toFixed(3));line.setAttribute('y1',a.y.toFixed(3));line.setAttribute('x2',b.x.toFixed(3));line.setAttribute('y2',b.y.toFixed(3));});
      carrierSegments=Array.from({length:Math.max(0,pixelPts.length-1)},(_,i)=>({a:pixelPts[i],b:pixelPts[i+1]}));
      const activePulse=nodes[stage]?.querySelector('.relay-pulse');
      const activeTarget=nodes[stage]?.querySelector('.relay-target');
      if(activePulse&&activeTarget){
        const pulseDiameter=activePulse.offsetWidth;
        const targetDiameter=activeTarget.offsetWidth;
        if(pulseDiameter&&targetDiameter){
          capturePhase=Math.max(.1,Math.min(.95,((targetDiameter/pulseDiameter)-.42)/1.28));
        }
      }
    }
    const onRelayResize=()=>alignRelayRoute();
    window.addEventListener('resize',onRelayResize);
    requestAnimationFrame(alignRelayRoute);
    function draw(now){
      if(finishing)return;
      const cycle=cycles[stage]||1300;
      phase=((now-start)%cycle)/cycle;
      const pulse=nodes[stage]?.querySelector('.relay-pulse');
      if(pulse){
        const scale=.42+phase*1.28;
        pulse.style.transform=`translate(-50%,-50%) scale(${scale})`;
        pulse.style.opacity=String(Math.max(.08,1-phase*.72));
      }
      if(carrierPackets.length){
        carrierPackets.forEach((packet,i)=>{
          const isLive=i===stage||hops[i]?.classList.contains('locked');
          const segment=carrierSegments[i];
          if(!isLive||!segment?.a||!segment?.b||phase>capturePhase){packet.style.opacity='0';return;}
          const raw=Math.max(0,Math.min(1,phase/capturePhase));
          const eased=raw*raw*(3-2*raw);
          const x=segment.a.x+(segment.b.x-segment.a.x)*eased;
          const y=segment.a.y+(segment.b.y-segment.a.y)*eased;
          const angle=Math.atan2(segment.b.y-segment.a.y,segment.b.x-segment.a.x)*180/Math.PI;
          const edgeFade=Math.min(1,raw/.07,(1-raw)/.045);
          packet.style.left=`${x}px`;
          packet.style.top=`${y}px`;
          packet.style.opacity=String(Math.max(0,edgeFade));
          packet.style.transform=`translate(-100%,-50%) rotate(${angle}deg)`;
        });
      }
      raf=requestAnimationFrame(draw);
    }
    function arm(nextStage){
      stage=nextStage;phase=0;start=performance.now();locked=false;
      nodes.forEach((n,i)=>n.classList.toggle('active',i===stage));
      hops.forEach((h,i)=>h.classList.toggle('active',i===stage&&!h.classList.contains('locked')));
      carrierPackets.forEach(packet=>packet.style.opacity='0');
      requestAnimationFrame(alignRelayRoute);
      stateEl.textContent=`Relay 0${stage+1} armed`;
      if(progressCount)progressCount.textContent=`${stage}/4`;
      progressHead?.classList.remove('is-complete');
      progressBars.forEach((bar,i)=>{
        bar.classList.toggle('on',i<stage);
        bar.classList.remove('complete');
      });
    }
    // Preserve the four original tap windows. After the final successful tap,
    // let the fifth carrier segment travel from Link 04 to RADIO. Do not lock
    // the destination or play the full success effect until it has arrived.
    function beginFinalRadioHandoff(){
      finishing=true;
      cancelAnimationFrame(raf);
      carrierPackets.forEach(packet=>packet.style.opacity='0');
      alignRelayRoute();
      const finalHop=hops[4];
      finalHop?.classList.remove('locked');
      finalHop?.classList.add('active');
      const radio=document.querySelector('.relay-destination');
      radio?.classList.remove('locked');
      const packet=carrierPackets[4];
      const beganAt=performance.now();
      stateEl.textContent='Link 04 locked. Transmitting to Santa.';
      const arrive=()=>{
        if(packet)packet.style.opacity='0';
        finalHop?.classList.remove('active');
        finalHop?.classList.add('locked');
        radio?.classList.add('locked');
        const receiverIcon=radio?.querySelector('.relay-receiver-icon img');
        if(receiverIcon)receiverIcon.src='./assets/relay-receiver-hi-spec-green.svg';
        progressHead?.classList.add('is-complete');
        progressBars.forEach(bar=>bar.classList.add('complete'));
        stateEl.textContent='Radio linked. Incoming transmission.';
        playRelayFx(relayFxFull,.95);
        haptic([16,30,22]);
        // Each passenger finishes the relay, but the Santa transmission belongs
        // only to the final passenger, immediately before Mission Complete.
        const passengers=Math.max(1,Math.min(4,Number(state.pitCrewPlayers)||1));
        const turn=state.missionPlayerTurnId===state.missionOpen?Math.max(1,Number(state.missionPlayerTurn)||1):1;
        incomingTimer=setTimeout(()=>{
          if(turn<passengers){
            showCompletion('Comms Link Restored','Communications have been established and Mission Control is now connected to Santa-1.');
          }else{
            showIncomingTransmission();
          }
        },2350);
      };
      const animateFinalHop=(now)=>{
        const progress=Math.max(0,Math.min(1,(now-beganAt)/FINAL_HANDOFF_MS));
        const segment=carrierSegments[4];
        if(packet&&segment?.a&&segment?.b){
          const eased=progress*progress*(3-2*progress);
          const x=segment.a.x+(segment.b.x-segment.a.x)*eased;
          const y=segment.a.y+(segment.b.y-segment.a.y)*eased;
          const angle=Math.atan2(segment.b.y-segment.a.y,segment.b.x-segment.a.x)*180/Math.PI;
          packet.style.left=`${x}px`;
          packet.style.top=`${y}px`;
          packet.style.transform=`translate(-100%,-50%) rotate(${angle}deg)`;
          packet.style.opacity=String(Math.max(0,Math.min(1,progress/.07,(1-progress)/.03)));
        }
        if(progress<1){finalHandoffRaf=requestAnimationFrame(animateFinalHop);return;}
        finalHandoffRaf=0;
        arrive();
      };
      finalHandoffRaf=requestAnimationFrame(animateFinalHop);
    }
    function showIncomingTransmission(){
      finishing=true;cancelAnimationFrame(raf);
      const mc=document.getElementById('missionContent');if(!mc)return;
      mc.innerHTML=`<div class="mission-instrument panel incoming-transmission"><div class="transmission-wave">${'<b></b>'.repeat(24)}</div><div class="kicker">Incoming Transmission</div><h2>SANTA-1</h2><div class="signal-state lock" id="incomingState">Signal locked</div></div>`;
      const radioWasOn=Boolean(state.elfAudioOn&&elfAudioEl&&!elfAudioEl.paused);
      const previousRadioVolume=radioWasOn?elfAudioEl.volume:1;
      let stopDuck=()=>{};
      // Narrative transmissions take priority over ELF FM. Keep a trace of the
      // station underneath rather than stopping/restarting the live stream.
      if(radioWasOn) stopDuck=rampElementVolume(elfAudioEl,0,420);
      pauseMusicForNarrative('relay-santa');
      startStatic(.05,true);
      let introStatic=null,santaDelay=null,fallback=null,tailTimer=null,finished=false;
      const finish=()=>{
        if(finished)return;finished=true;
        clearTimeout(introStatic);clearTimeout(santaDelay);clearTimeout(fallback);clearTimeout(tailTimer);stopStatic();
        try{stopNarrativeVoice(santa);santa.onended=null;santa.onerror=null;}catch{}
        resumeMusicAfterNarrative('relay-santa');
        if(radioWasOn&&elfAudioEl){elfAudioEl.volume=0;rampElementVolume(elfAudioEl,previousRadioVolume,520);}
        setTimeout(()=>showCompletion('Comms Link Restored','Communications have been established and Mission Control is now connected to Santa-1.'),260);
      };
      const playSanta=()=>{
        stopStatic();
        
        try{
          santa.currentTime=0;santa.volume=1;
          const play=playNarrativeVoice(santa);
          if(play&&typeof play.catch==='function') play.catch(()=>finish());
          santa.onended=()=>{
            startStatic(.028,true);
            tailTimer=setTimeout(()=>{stopStatic();finish();},220);
          };
          santa.onerror=()=>finish();
          fallback=setTimeout(finish,14000);
        }catch{finish();}
      };
      // Give the carrier/static its own beat, then leave a clean gap before
      // Santa begins so the opening Ho Ho Ho is never masked by the noise.
      introStatic=setTimeout(()=>{stopStatic();},430);
      santaDelay=setTimeout(playSanta,900);
      santaTransmissionCleanup=()=>{
        clearTimeout(introStatic);clearTimeout(santaDelay);clearTimeout(fallback);clearTimeout(tailTimer);stopDuck();
        if(santaCommsEl){santaCommsEl.onended=null;santaCommsEl.onerror=null;try{stopNarrativeVoice(santaCommsEl);santaCommsEl.currentTime=0;}catch{}}
        if(radioWasOn&&elfAudioEl)elfAudioEl.volume=previousRadioVolume;
        stopStatic();
        resumeMusicAfterNarrative('relay-santa');
      };
      cleanupMission=()=>stopSantaTransmission(true);
    }
    nodes.forEach((node,i)=>node.onclick=()=>{
      if(i!==stage||locked||finishing)return;
      // The moving pulse intersects the fixed capture ring around 67% of the cycle.
      const hit=phase>=.53&&phase<=.80;
      if(!hit){
        node.classList.add('miss');stateEl.textContent='Signal missed · retry current relay.';haptic([16,28,16]);playRelayFx(relayFxMiss,.82);
        setTimeout(()=>node.classList.remove('miss'),280);start=performance.now();return;
      }
      locked=true;node.classList.remove('active');node.classList.add('locked');
      hops[stage]?.classList.remove('active');
      hops[stage]?.classList.add('locked');
      carrierPackets.forEach(packet=>packet.style.opacity='0');
      if(progressCount)progressCount.textContent=`${stage+1}/4`;
      progressBars.forEach((bar,i)=>bar.classList.toggle('on',i<=stage));
      stateEl.textContent=stage===3?'Link 04 captured.':'Relay locked · signal strengthened.';
      // The short tap-confirmation remains; the final sound plays at RADIO.
      playRelayFx(relayFxShort,.9);haptic([20,25,38]);
      if(stage===3){
        try{ensureAudio(true);prepareNarrativeVoice(santa);}catch{}
        // The voice file is preloaded; never play it before the final turn.
        beginFinalRadioHandoff();
      }else setTimeout(()=>arm(stage+1),460);
    });
    cleanupMission=()=>{cancelAnimationFrame(raf);cancelAnimationFrame(finalHandoffRaf);clearTimeout(incomingTimer);window.removeEventListener('resize',onRelayResize);stopRelayFx();stopSantaTransmission(true);};
    hops[0]?.classList.add('active');
    requestAnimationFrame(alignRelayRoute);
    raf=requestAnimationFrame(draw);
  }

  function bindPower(){
    const arcade=document.getElementById('powerArcade');
    const road=document.getElementById('powerRoad');
    const car=document.getElementById('powerCar');
    const button=document.getElementById('powerAccelerator');
    const speedEl=document.getElementById('powerSpeed');
    const outputEl=document.getElementById('powerOutput');
    const runState=document.getElementById('powerRunState');
    const speedValue= speedEl?.closest('strong') || speedEl;
    const stateEl=document.getElementById('powerState');
    const maxFill=document.getElementById('powerMaxFill');
    const maxState=document.getElementById('powerMaxState');
    const burst=document.getElementById('powerBurst');
    const rev=[...document.querySelectorAll('#powerRev i')];
    const speedLines=[...document.querySelectorAll('.power-speed-lines i')];
    const topSpeed=214;
    const sustainRequired=1150;
    const powerWinAudio=createMissionCue('complete');
    let speed=0,holding=false,sustain=0,last=performance.now(),roadPhase=0,grassPhase=0,streakPhase=0,raf=0,finished=false;
    let thresholdStep=0;
    let runStarted=false, elapsed=0;

    function setHolding(next){
      if(finished)return;
      holding=next;
      if(next) runStarted = true;
      button.classList.toggle('pressed',holding);
      if(holding){
        ping(640,.06,.025);
        stateEl.textContent=speed>190?'Maintain maximum velocity':'Building raceway speed…';
      }else{

        stateEl.textContent=speed>1?'Press again to build speed':'Accelerate';
      }
    }

    function accelerationRate(v){
      if(v<72)return 62;
      if(v<155)return 47;
      return 32;
    }

    function formatRunTime(ms){
      const elapsedMs=Math.max(0,ms);
      if(elapsedMs>=60000)return '--:--';
      const seconds=Math.floor(elapsedMs/1000);
      const centiseconds=Math.floor(elapsedMs/10)%100;
      return String(seconds).padStart(2,'0')+':'+String(centiseconds).padStart(2,'0');
    }

    function updateRoad(dt,norm,now){
      // Scroll the road and grass textures together so they share one ground plane
      // and meet the sky on exactly the same horizon line.
      // Slightly faster scenery scroll restores the sensation of speed lost
      // when the original perspective track was replaced with the flat road.
      const travel=(dt*.0026)*speed;
      // Keep the perspective planes geometrically fixed. Speed is communicated by
      // texture travel, speed lines and car motion instead of scaling the 3D planes,
      // which prevents iOS Safari from clipping/flickering them at high velocity.
      roadPhase=(roadPhase+travel)%470;
      grassPhase=(grassPhase+travel*.72)%270;
      road.style.setProperty('--road-scroll',`${roadPhase.toFixed(2)}px`);
      road.style.setProperty('--grass-scroll',`${grassPhase.toFixed(2)}px`);
      const jitter=Math.sin(now*.026)*(norm*1.35)+Math.sin(now*.051)*(norm*.45);
      car.style.transform=`translateX(-50%) translateX(${jitter.toFixed(2)}px) translateY(${(norm*-1.8).toFixed(2)}px) scale(${(1+norm*.025).toFixed(3)})`;
      // Visual-only speed streaks: traverse the full height of the flat road,
      // gradually appearing above cruising speed. No gameplay thresholds change.
      const streakSpan=Math.max(180,road.clientHeight+150);
      streakPhase=(streakPhase+travel*1.45)%streakSpan;
      speedLines.forEach((line,i)=>{
        const alpha=Math.min(.56,Math.max(0,(norm-.40)*1.05))*(.72+(i%4)*.09);
        line.style.opacity=alpha.toFixed(3);
        const y=(streakPhase+i*streakSpan/speedLines.length)%streakSpan;
        line.style.transform=`translateY(${y.toFixed(1)}px) scaleY(${(1.05+norm*1.3).toFixed(2)})`;
      });
    }

    function renderPower(norm){
      speedEl.textContent=String(Math.round(speed));
      const output=Math.min(100,Math.round(Math.pow(norm,.82)*100));
      outputEl.textContent=output+'%';
      arcade.style.setProperty('--power-level',norm.toFixed(3));
      road.style.setProperty('--power-level',norm.toFixed(3));
      const active=Math.round(norm*rev.length);
      rev.forEach((seg,i)=>{
        seg.classList.toggle('active',i<active);
        seg.classList.toggle('hot',i<active&&i>=8);
      });
      const nextThreshold=Math.min(4,Math.floor(norm*4));
      if(nextThreshold>thresholdStep){
        thresholdStep=nextThreshold;
        haptic(thresholdStep===4?[22,18,35]:14);
        ping(280+thresholdStep*105,.045,.018);
      }else if(nextThreshold<thresholdStep){thresholdStep=nextThreshold;}
    }

    function finishRun(){
      if(finished)return;
      finished=true;holding=false;speed=topSpeed;sustain=sustainRequired;
      renderPower(1);
      runState.textContent=formatRunTime(elapsed);
      outputEl.textContent='100%';
      maxFill.style.width='100%';
      maxState.textContent='LOCKED';
      maxState.classList.remove('is-capturing');
      maxState.classList.add('is-locked');
      stateEl.textContent='Maximum raceway speed confirmed';
      button.textContent='LOCKED';
      button.classList.add('is-locked');
      button.disabled=true;
      arcade.classList.add('captured');
      outputEl.classList.add('is-complete');
      car.classList.add('captured');
      burst.classList.add('active');
      ping(980,.16,.055);haptic([34,24,65]);
      if(state.audio)powerWinAudio.play();
      cancelAnimationFrame(raf);
      setTimeout(()=>showCompletion('Raceway Run Complete','Santa-1’s propulsion system has been tested and is ready for flight.'),1100);
    }

    function frame(now){
      const dt=Math.min(40,now-last);last=now;
      if(runStarted && !finished){
        elapsed += dt;
        runState.textContent = formatRunTime(elapsed);
      }
      if(holding){speed=Math.min(topSpeed,speed+accelerationRate(speed)*(dt/1000));}
      else{speed=Math.max(0,speed-38*(dt/1000));}
      const norm=Math.max(0,Math.min(1,speed/topSpeed));
      if(speed>=topSpeed-.75&&holding){
        sustain=Math.min(sustainRequired,sustain+dt);
        maxState.textContent='CAPTURING';
        maxState.classList.add('is-capturing');
        maxState.classList.remove('is-locked');
        stateEl.textContent='Maintain maximum velocity to confirm the run';
      }else{
        sustain=Math.max(0,sustain-dt*1.7);
        maxState.textContent='STANDBY';
        maxState.classList.remove('is-capturing','is-locked');
      }
      maxFill.style.width=(sustain/sustainRequired*100).toFixed(1)+'%';
      renderPower(norm);updateRoad(dt,norm,now);
      if(sustain>=sustainRequired){finishRun();return;}
      raf=requestAnimationFrame(frame);
    }

    const press=e=>{if(e){e.preventDefault();try{button.setPointerCapture?.(e.pointerId);}catch{}}setHolding(true);};
    const release=e=>{if(e)e.preventDefault();setHolding(false);};
    button.addEventListener('pointerdown',press);
    button.addEventListener('pointerup',release);
    button.addEventListener('pointercancel',release);
    // iOS Safari can treat a sustained press as text selection / callout even on
    // controls. Suppress those browser gestures without changing the game input.
    button.addEventListener('contextmenu',e=>e.preventDefault());
    button.addEventListener('selectstart',e=>e.preventDefault());
    button.addEventListener('dragstart',e=>e.preventDefault());
    button.addEventListener('lostpointercapture',()=>setHolding(false));
    button.addEventListener('keydown',e=>{if((e.key===' '||e.key==='Enter')&&!e.repeat){e.preventDefault();setHolding(true);}});
    button.addEventListener('keyup',e=>{if(e.key===' '||e.key==='Enter'){e.preventDefault();setHolding(false);}});
    cleanupMission=()=>{
      cancelAnimationFrame(raf);
      try{powerWinAudio.pause();powerWinAudio.currentTime=0;}catch{}
    };
    raf=requestAnimationFrame(frame);
  }
  function bindSpirit(){
    const rig=document.getElementById('spiritRig');
    const stageNumber=document.getElementById('spiritStageNumber');
    const stageDots=[...document.querySelectorAll('[data-spirit-stage-dot]')];
    const tanks=[...document.querySelectorAll('[data-spirit-tank]')];
    const buttons=[...document.querySelectorAll('[data-spirit-charge]')];
    const meterMap={
      left:document.querySelector('.spirit-meter-left'),
      right:document.querySelector('.spirit-meter-right')
    };
    if(!rig||!stageNumber||stageDots.length!==8||tanks.length!==8||buttons.length!==8) return;

    const tapsPerTank=4;
    const tankHits=new Map(tanks.map(tank=>[tank.dataset.spiritTank,0]));
    let completedTanks=0;
    let completed=false;
    let finishTimer=0;
    const reactionTimers=[];
    const payoffAudio=createMissionCue('complete');
    payoffAudio.preload='auto';
    payoffAudio.volume=.72;

    function playTankPayoff(){
      if(!state.audio)return;
      try{
        payoffAudio.currentTime=0;
        const play=payoffAudio.play();
        if(play&&typeof play.catch==='function')play.catch(()=>{});
      }catch{}
    }

    function tankFor(id){return tanks.find(tank=>tank.dataset.spiritTank===id);}

    function updateMeters(){
      ['left','right'].forEach(side=>{
        const sideTanks=tanks.filter(tank=>tank.dataset.spiritTank.startsWith(`${side}-`));
        const total=sideTanks.reduce((sum,tank)=>sum+(tankHits.get(tank.dataset.spiritTank)||0),0);
        const level=Math.max(0,Math.min(1,total/(sideTanks.length*tapsPerTank)));
        meterMap[side]?.style.setProperty('--meter-level',String(level));
      });
    }

    function renderTank(tank){
      const id=tank.dataset.spiritTank;
      const hits=tankHits.get(id)||0;
      const fill=Math.max(0,Math.min(1,hits/tapsPerTank));
      tank.style.setProperty('--tank-fill',String(fill));
      tank.classList.toggle('is-active',hits>0&&hits<tapsPerTank);
      tank.classList.toggle('is-full',hits>=tapsPerTank);
      const button=tank.querySelector('[data-spirit-charge]');
      if(button){
        const isFull=hits>=tapsPerTank;
        button.disabled=false;
        button.setAttribute('aria-disabled',String(completed||isFull));
        button.classList.toggle('is-charging',!completed&&!isFull);
        button.classList.toggle('is-full',isFull);
        const caption=button.querySelector('.spirit-cell-state');
        if(caption) caption.textContent=isFull?'FULL':hits>0?'CHARGING':'TAP TO FILL!';
      }
    }

    function updateStage(){
      rig.dataset.stage=String(completedTanks);
      stageNumber.textContent=String(completedTanks);
    }

    function registerTankComplete(tank){
      completedTanks++;
      const dot=stageDots[completedTanks-1];
      if(dot){
        const rgb=tank.dataset.spiritRgb||'76,219,255';
        const hex=tank.dataset.spiritHex||'#4cdbff';
        dot.style.setProperty('--tank-rgb',rgb);
        dot.style.setProperty('--tank-color',hex);
        dot.dataset.spiritProgressColor=tank.dataset.spiritColor||'';
        dot.classList.add('complete','on');
      }
      tank.classList.remove('is-locking');
      void tank.offsetWidth;
      tank.classList.add('is-locking');
      const timer=setTimeout(()=>tank.classList.remove('is-locking'),900);
      reactionTimers.push(timer);
      playTankPayoff();
      haptic([24,18,42]);
      updateStage();
    }

    function pulseTank(tank,button){
      [tank,button].forEach(el=>{
        if(!el)return;
        el.classList.remove('is-pumping');
        void el.offsetWidth;
        el.classList.add('is-pumping');
        const timer=setTimeout(()=>el.classList.remove('is-pumping'),220);
        reactionTimers.push(timer);
      });
    }

    function completeSpirit(){
      if(completed)return;
      completed=true;
      rig.classList.add('is-complete');
      stageNumber.textContent='8';
      buttons.forEach(button=>{button.disabled=false;button.setAttribute('aria-disabled','true');button.classList.remove('is-charging');});
      haptic([30,28,64]);
      finishTimer=setTimeout(()=>{
        if(state.missionOpen==='spirit')showCompletion('Spirit Core Charged','The positive energy signatures have been safely stored and the Spirit Core is now fully charged.');
      },950);
    }

    function onCharge(event){
      event?.preventDefault?.();
      event?.stopPropagation?.();
      if(completed)return;
      const button=event.currentTarget;
      const id=button.dataset.spiritCharge;
      const tank=tankFor(id);
      if(!tank)return;
      const hits=tankHits.get(id)||0;
      if(hits>=tapsPerTank)return;

      ping(640,.06,.025);
      const nextHits=hits+1;
      tankHits.set(id,nextHits);
      renderTank(tank);
      updateMeters();
      pulseTank(tank,button);
      haptic(10);

      if(nextHits===tapsPerTank){
        registerTankComplete(tank);
        if(completedTanks>=8)completeSpirit();
      }
    }

    function onChargeKey(event){
      if(event.key!=='Enter'&&event.key!==' ')return;
      event.preventDefault();
      onCharge(event);
    }
    const blockTankGesture=event=>{event.preventDefault();event.stopPropagation();};
    buttons.forEach(button=>{
      button.addEventListener('touchstart',blockTankGesture,{passive:false});
      button.addEventListener('pointerdown',blockTankGesture,{passive:false});
      button.addEventListener('pointerup',onCharge,{passive:false});
      button.addEventListener('touchend',blockTankGesture,{passive:false});
      button.addEventListener('dblclick',blockTankGesture,{passive:false});
      button.addEventListener('keydown',onChargeKey);
    });
    tanks.forEach(renderTank);
    updateMeters();
    updateStage();

    cleanupMission=()=>{
      clearTimeout(finishTimer);
      reactionTimers.forEach(clearTimeout);
      buttons.forEach(button=>{
        button.removeEventListener('touchstart',blockTankGesture);
        button.removeEventListener('pointerdown',blockTankGesture);
        button.removeEventListener('pointerup',onCharge);
        button.removeEventListener('touchend',blockTankGesture);
        button.removeEventListener('dblclick',blockTankGesture);
        button.removeEventListener('keydown',onChargeKey);
      });
      try{payoffAudio.pause();payoffAudio.currentTime=0;}catch{}
    };
  }
  function bindArtifacts(){
    const field=document.getElementById('artifactField');
    const layer=document.getElementById('artifactLayer');
    const burstLayer=document.getElementById('artifactBurstLayer');
    const beam=document.getElementById('starstreamBeam');
    const progress=document.getElementById('artifactProgress');
    const stateEl=document.getElementById('artifactState');
    const canvas=document.getElementById('starstreamCanvas');
    const panel=field?.closest('.artifact-panel');
    const steps=[...document.querySelectorAll('[data-artifact-step]')];
    if(!field||!layer||!burstLayer||!beam||!progress||!stateEl||!canvas) return;

    const ENERGY_SIGNATURES=[
      {id:'green',name:'Green',rgb:'92,245,96'},
      {id:'pink',name:'Pink',rgb:'255,110,186'},
      {id:'purple',name:'Purple',rgb:'198,92,255'},
      {id:'yellow',name:'Yellow',rgb:'255,224,84'},
      {id:'blue',name:'Blue',rgb:'76,219,255'},
      {id:'red',name:'Red',rgb:'255,92,116'},
      {id:'orange',name:'Orange',rgb:'255,122,28'},
      {id:'white',name:'White',rgb:'247,250,255'}
    ];

    const SNOWFLAKE_ASSETS=['./assets/care-bears-snowflake-1.webp','./assets/care-bears-snowflake-2.webp','./assets/care-bears-snowflake-3.webp','./assets/care-bears-snowflake-4.webp'];
    const TARGET_CAPTURES=8;
    let cleared=0;
    let finished=false;
    let raf=0;
    let resizeObserver=null;
    let timers=[];
    let signatureBag=[];
    let liveItems=new Set();
    let capturedSignatures=[];
    let snowflakeIndex=0;
    const energyHitAudio=Array.from({length:3},()=>createMissionCue('success'));
    const energyBoostAudio=createMissionCue('complete');
    energyBoostAudio.preload='auto';
    energyBoostAudio.volume=.92;
    let energyHitIndex=0;

    function playEnergyHit(){
      if(!state.audio)return;
      const audio=energyHitAudio[energyHitIndex++%energyHitAudio.length];
      try{
        audio.pause();
        audio.currentTime=0;
        audio.volume=.9;
        const play=audio.play();
        if(play&&typeof play.catch==='function')play.catch(()=>{});
      }catch{}
    }
    function playEnergyBoost(){
      if(!state.audio)return;
      try{
        energyBoostAudio.pause();
        energyBoostAudio.currentTime=0;
        energyBoostAudio.volume=.92;
        const play=energyBoostAudio.play();
        if(play&&typeof play.catch==='function')play.catch(()=>{});
      }catch{}
    }

    function clearTimers(){timers.forEach(clearTimeout);timers=[];}
    function later(fn,delay){const t=setTimeout(()=>{timers=timers.filter(id=>id!==t);fn();},delay);timers.push(t);return t;}
    function rand(min,max){return min+Math.random()*(max-min);}
    function intensity(){return cleared<3?1:cleared<7?2:3;}
    function stageConfig(){
      // Gradually increase difficulty with each capture. No abrupt speed-up at
      // capture 3 or easier final stage at capture 7. Retain the original
      // maximum of two concurrent sparkles once the opening stage is cleared.
      const level=Math.min(cleared,TARGET_CAPTURES-1);
      return {
        maxConcurrent:level<3?1:2,
        spawnMin:520-level*13,
        spawnMax:700-level*17,
        lifetimeMin:1000-level*30,
        lifetimeMax:1200-level*30,
        armDelay:120-level*2
      };
    }
    function refillSignatureBag(){
      signatureBag=[...ENERGY_SIGNATURES];
      for(let i=signatureBag.length-1;i>0;i--){const j=Math.floor(Math.random()*(i+1));[signatureBag[i],signatureBag[j]]=[signatureBag[j],signatureBag[i]];}
    }
    function nextSignature(){if(!signatureBag.length)refillSignatureBag();return signatureBag.pop();}
    function randomPos(){
      let best={x:18+Math.random()*64,y:18+Math.random()*62,score:-1};
      for(let attempt=0;attempt<18;attempt++){
        const candidate={x:18+Math.random()*64,y:18+Math.random()*62};
        let nearest=999;
        for(const item of liveItems){
          const dx=candidate.x-item.x;
          const dy=candidate.y-item.y;
          const d=Math.sqrt(dx*dx+dy*dy);
          nearest=Math.min(nearest,d);
        }
        if(!liveItems.size) return candidate;
        if(nearest>best.score) best={...candidate,score:nearest};
        if(nearest>=24) return candidate;
      }
      return {x:best.x,y:best.y};
    }

    function setIntensity(){
      const level=intensity();
      field.dataset.intensity=String(level);
      panel?.classList.toggle('is-live',cleared>0);
      panel?.classList.toggle('is-intense',cleared>=7);
    }

    function renderStability(){
      progress.textContent=`${cleared}/${TARGET_CAPTURES}`;
      steps.forEach((step,i)=>{
        const isOn=i<cleared;
        const rgb=capturedSignatures[i]||'98,239,157';
        step.classList.toggle('on',isOn);
        step.style.setProperty('--artifact-rgb',rgb);
      });
      setIntensity();
    }

    function startStarstream(){
      const ctx=canvas.getContext('2d',{alpha:true});
      if(!ctx) return;
      const stars=[];
      const STAR_COUNT=150;
      let width=0,height=0,dpr=1,last=performance.now();

      function seed(star,far=false){
        let x=0,y=0;
        do{x=(Math.random()*2-1)*1.22;y=(Math.random()*2-1)*.92;}while(Math.abs(x)<.035&&Math.abs(y)<.035);
        star.x=x;
        star.y=y;
        star.z=far?.96+Math.random()*.24:.08+Math.random()*1.08;
        star.blue=Math.random();
        star.weight=.55+Math.random()*1.35;
      }
      for(let i=0;i<STAR_COUNT;i++){const star={};seed(star,false);stars.push(star);}

      function resize(){
        const rect=field.getBoundingClientRect();
        dpr=Math.min(2,window.devicePixelRatio||1);
        width=Math.max(1,Math.round(rect.width));
        height=Math.max(1,Math.round(rect.height));
        canvas.width=Math.round(width*dpr);
        canvas.height=Math.round(height*dpr);
        canvas.style.width=width+'px';
        canvas.style.height=height+'px';
        ctx.setTransform(dpr,0,0,dpr,0,0);
      }
      resize();
      if(window.ResizeObserver){resizeObserver=new ResizeObserver(resize);resizeObserver.observe(field);}else window.addEventListener('resize',resize);

      function frame(now){
        if(finished&&field.classList.contains('stabilised')===false) return;
        const dt=Math.min(.038,Math.max(.001,(now-last)/1000));
        last=now;
        ctx.clearRect(0,0,width,height);

        const level=Number(field.dataset.intensity)||1;
        const stable=field.classList.contains('stabilised');
        const speed=stable?.10:(level===1?.30:level===2?.43:.58);
        const focal=Math.min(width,height)*.58;
        const cx=width*.49,cy=height*.50;

        for(const star of stars){
          const previousZ=star.z;
          star.z-=speed*dt;
          if(star.z<.055){seed(star,true);continue;}

          const sx=cx+(star.x/star.z)*focal;
          const sy=cy+(star.y/star.z)*focal;
          const prevZ=previousZ+speed*dt*(level===3?3.1:2.45);
          const px=cx+(star.x/prevZ)*focal;
          const py=cy+(star.y/prevZ)*focal;
          if(sx<-80||sx>width+80||sy<-80||sy>height+80){seed(star,true);continue;}

          const proximity=Math.max(0,Math.min(1,1-star.z));
          const alpha=Math.min(.95,.16+proximity*.92);
          const blue=190+Math.round(star.blue*55);
          ctx.beginPath();
          ctx.moveTo(px,py);
          ctx.lineTo(sx,sy);
          ctx.lineWidth=Math.max(.55,star.weight*(.55+proximity*1.25));
          ctx.lineCap='round';
          ctx.strokeStyle=`rgba(${star.blue>.76?190:105},${blue},255,${alpha})`;
          ctx.stroke();

          if(proximity>.66){
            ctx.beginPath();
            ctx.arc(sx,sy,Math.max(.45,star.weight*.62),0,Math.PI*2);
            ctx.fillStyle=`rgba(224,249,255,${Math.min(.9,alpha)})`;
            ctx.fill();
          }
        }
        raf=requestAnimationFrame(frame);
      }
      raf=requestAnimationFrame(frame);
    }

    function removeSignature(item,className='popped',delay=220){
      if(!item||item.locked) return;
      item.locked=true;
      liveItems.delete(item);
      item.el.classList.add(className);
      later(()=>item.el.remove(),delay);
    }

    function signatureCentre(item){
      const fr=field.getBoundingClientRect(),r=item.el.getBoundingClientRect();
      return {x:r.left-fr.left+r.width/2,y:r.top-fr.top+r.height/2};
    }

    function spawnBurst(x,y,rgb){
      const flare=document.createElement('span');
      flare.className='artifact-flare is-emotion';
      flare.style.left=x+'px';flare.style.top=y+'px';
      flare.style.setProperty('--emotion-rgb',rgb);
      burstLayer.appendChild(flare);
      later(()=>flare.remove(),340);

      const streakCount=cleared>=7?12:9;
      for(let i=0;i<streakCount;i++){
        const streak=document.createElement('i');
        streak.className='artifact-streak is-emotion';
        const angle=(Math.PI*2/streakCount)*i+(Math.random()*.18-.09);
        const distance=(cleared>=7?86:68)+(Math.random()*16);
        streak.style.left=x+'px';streak.style.top=y+'px';
        streak.style.setProperty('--emotion-rgb',rgb);
        streak.style.setProperty('--dx',`${Math.cos(angle)*distance}px`);
        streak.style.setProperty('--dy',`${Math.sin(angle)*distance}px`);
        streak.style.setProperty('--rot',`${(angle*180/Math.PI).toFixed(1)}deg`);
        burstLayer.appendChild(streak);
        later(()=>streak.remove(),340);
      }

      const count=cleared>=7?14:10;
      for(let i=0;i<count;i++){
        const p=document.createElement('i');
        p.className='artifact-particle is-emotion';
        p.style.left=x+'px';p.style.top=y+'px';
        p.style.setProperty('--emotion-rgb',rgb);
        p.style.setProperty('--dx',`${(Math.random()-.5)*120}px`);
        p.style.setProperty('--dy',`${(Math.random()-.5)*120}px`);
        p.style.setProperty('--rot',`${Math.round((Math.random()-.5)*260)}deg`);
        burstLayer.appendChild(p);
        later(()=>p.remove(),420);
      }

      field.classList.remove('is-hit');
      void field.offsetWidth;
      field.classList.add('is-hit');
      later(()=>field.classList.remove('is-hit'),240);
    }

    function expireSignature(item){
      if(finished||!liveItems.has(item)||item.locked) return;
      removeSignature(item,'passed',180);
      if(stateEl) stateEl.textContent=cleared>=TARGET_CAPTURES?'Power stabilised':'';
    }

    function captureSignature(item){
      if(finished||!liveItems.has(item)||item.locked||!item.armed) return;
      const c=signatureCentre(item);
      spawnBurst(c.x,c.y,'255,0,54');
      removeSignature(item,'popped',210);
      cleared=Math.min(TARGET_CAPTURES,cleared+1);
      capturedSignatures[cleared-1]=item.signature.rgb;
      renderStability();
      playEnergyHit();
      haptic(18);
      if(stateEl) stateEl.textContent=cleared===TARGET_CAPTURES?'Power stabilised':'';
      if(cleared>=TARGET_CAPTURES){finish();return;}
      later(()=>{
        const cfg=stageConfig();
        if(!finished&&liveItems.size<cfg.maxConcurrent) createSignature();
      },60);
    }

    function createSignature(){
      if(finished) return;
      const cfg=stageConfig();
      if(liveItems.size>=cfg.maxConcurrent) return;
      const signature=nextSignature();
      const pos=randomPos();
      const snowflakeSrc=SNOWFLAKE_ASSETS[snowflakeIndex++%SNOWFLAKE_ASSETS.length];
      const el=document.createElement('button');
      el.type='button';
      el.className=`starstream-signature emotion-signature energy-${signature.id} is-entering`;
      el.style.left=pos.x+'%';
      el.style.top=pos.y+'%';
      el.style.setProperty('--emotion-rgb',signature.rgb);
      el.setAttribute('aria-label','Catch Christmas sparkle');
      el.innerHTML=`
        <span class="signature-core power-pulse-energy-core" aria-hidden="true">
          <img class="powerup-snowflake-art" src="${snowflakeSrc}" alt="" draggable="false">
        </span>
        <span class="signature-scan" aria-hidden="true"></span>`;
      layer.appendChild(el);

      const item={el,signature,x:pos.x,y:pos.y,locked:false,armed:false};
      liveItems.add(item);

      later(()=>{
        if(finished||item.locked||!liveItems.has(item)) return;
        item.armed=true;
        el.classList.remove('is-entering');
      },cfg.armDelay);

      later(()=>expireSignature(item), rand(cfg.lifetimeMin,cfg.lifetimeMax));

      const tap=ev=>{
        ev.preventDefault();
        ev.stopPropagation();
        captureSignature(item);
      };
      if(window.PointerEvent) el.addEventListener('pointerdown',tap,{passive:false});
      el.addEventListener('click',tap,{passive:false});
    }

    function scheduleSpawn(){
      if(finished) return;
      const cfg=stageConfig();
      later(()=>{
        if(finished) return;
        if(liveItems.size<cfg.maxConcurrent) createSignature();
        scheduleSpawn();
      }, rand(cfg.spawnMin,cfg.spawnMax));
    }

    function finish(){
      finished=true;
      clearTimers();
      for(const item of liveItems){
        item.locked=true;
        item.el.classList.add('absorbed');
        setTimeout(()=>item.el.remove(),180);
      }
      liveItems.clear();
      panel?.classList.add('is-complete');
      field.classList.remove('is-hit');
      field.classList.add('stabilised');
      beam.classList.add('active');
      progress.textContent=`${TARGET_CAPTURES}/${TARGET_CAPTURES}`;
      haptic([28,24,58]);
      // Let the final capture hit land, then resolve into the dedicated Power Pulse boost.
      later(playEnergyBoost,140);
      setTimeout(()=>showCompletion('Power Stabilised','The positive energy signatures have been captured and stabilised, ready to be stored in the Spirit Core.'),900);
    }

    const blockFieldGesture=event=>{
      if(event.cancelable) event.preventDefault();
    };
    field.addEventListener('touchmove',blockFieldGesture,{passive:false});
    field.addEventListener('gesturestart',blockFieldGesture,{passive:false});

    renderStability();
    // The old starscape is no longer part of this game; no background canvas RAF is needed.
    if(stateEl) stateEl.textContent='';
    createSignature();
    scheduleSpawn();

    cleanupMission=()=>{
      finished=true;
      clearTimers();
      if(raf)cancelAnimationFrame(raf);
      resizeObserver?.disconnect?.();
      for(const item of liveItems){item.el.remove();}
      liveItems.clear();
      [...energyHitAudio,energyBoostAudio].forEach(audio=>{try{audio.pause();audio.currentTime=0;}catch{}});
      field.removeEventListener('touchmove',blockFieldGesture);
      field.removeEventListener('gesturestart',blockFieldGesture);
    };
  }
  function bindComet(){
    const dirClass={L:'left',D:'down',U:'up',R:'right'};
    const keys=['L','D','U','R'];
    const game=document.getElementById('cometGame');
    const panel=game?.closest('.comet-panel');
    const notesLayer=document.getElementById('cometNotes');
    const progress=document.getElementById('cometProgress');
    const stateEl=document.getElementById('cometState');
    const flash=document.getElementById('cometHitFlash');
    const judgement=document.getElementById('cometJudgement');
    const comboEl=document.getElementById('cometCombo');
    const instruction=document.getElementById('cometInstruction');
    const steps=[...document.querySelectorAll('[data-comet-step]')];
    if(!game||!notesLayer||!progress||!stateEl||!flash||!judgement||!comboEl) return;

    // Structural lane ownership: every direction gets its own fixed 25% lane
    // container. Notes are created inside their designated lane, so a LEFT
    // signal cannot ever render in DOWN/UP/RIGHT (and vice versa).
    notesLayer.innerHTML='';
    const laneHosts={};
    keys.forEach((key,index)=>{
      const host=document.createElement('div');
      host.className=`comet-note-lane comet-note-lane-${dirClass[key]}`;
      host.dataset.cometNoteLane=key;
      Object.assign(host.style,{
        position:'absolute',
        top:'0',
        bottom:'0',
        left:`${index*25}%`,
        width:'25%',
        pointerEvents:'none',
        overflow:'visible'
      });
      notesLayer.appendChild(host);
      laneHosts[key]=host;
    });

    const BPM=129.2;
    const BEAT=60/BPM;
    const BEAT_OFFSET=.62;
    const TRAVEL_BEATS=3.35;
    const TARGET_Y=.80;
    const PERFECT_WINDOW=.085;
    const GOOD_WINDOW=.21;
    const MISS_WINDOW=.31;

    let correct=0;
    let combo=0;
    let finished=false;
    let raf=0;
    let spawnTimer=0;
    let judgementTimer=0;
    let beatPulseTimer=0;
    let clockStart=performance.now();
    let lastBeat=-1;
    let lastLane='';
    let notes=[];
    let completionSfx=null;
    // Capture whether ELF FM was genuinely playing before Comet Curve took
    // audio priority. Used as a second restore path after mission teardown.
    const cometRadioWasPlaying=beginMissionAudioRadioOverride('comet');
    let signalCount=0;
    let nextSpawnAt=BEAT_OFFSET;

    function clock(){ return Math.max(0,(performance.now()-clockStart)/1000); }
    function spawnGapBeats(){ return correct<3?1.5:correct<7?1.25:1; }
    function arrowMarkup(key){
      return `<span class="comet-arrow-icon comet-arrow-${dirClass[key]}" aria-hidden="true"><i></i><i></i></span><span class="comet-tail"></span>`;
    }
    function chooseLane(){
      const pool=keys.filter(k=>k!==lastLane);
      const lane=pool[Math.floor(Math.random()*pool.length)]||keys[Math.floor(Math.random()*keys.length)];
      lastLane=lane;
      return lane;
    }
    function startMusic(){syncMissionMusic(true);}
    function ensureMusic(){syncMissionMusic(true);}
    function stopMusic(){/* The location music channel outlives gameplay. */}
    function playCompletionSound(){
      if(!state.audio){endMissionAudioRadioOverride('comet');return;}
      try{
        completionSfx=createMissionCue('complete');
        completionSfx.preload='auto';
        completionSfx.volume=.86;
        completionSfx.currentTime=0;
        let released=false;
        const releaseRadio=()=>{
          if(released)return;
          released=true;
          endMissionAudioRadioOverride('comet');
          // Some mobile browsers can leave a zero-volume stream suspended even
          // after the first restore request. Reassert the user's enabled radio
          // state after the completion sting without requiring a toggle cycle.
          if(cometRadioWasPlaying) setTimeout(()=>ensureElfRadioPlayback(1,520),180);
        };
        completionSfx.onended=releaseRadio;
        completionSfx.onerror=releaseRadio;
        const play=completionSfx.play();
        if(play&&typeof play.catch==='function') play.catch(releaseRadio);
      }catch{completionSfx=null;endMissionAudioRadioOverride('comet');}
    }
    function stopCompletionSound(){
      if(!completionSfx) return;
      try{completionSfx.pause();completionSfx.currentTime=0;}catch{}
      completionSfx=null;
    }
    function pulseBeat(){
      game.classList.remove('beat-pulse');
      void game.offsetWidth;
      game.classList.add('beat-pulse');
      clearTimeout(beatPulseTimer);
      beatPulseTimer=setTimeout(()=>game.classList.remove('beat-pulse'),105);
    }
    function showJudgement(text,type){
      clearTimeout(judgementTimer);
      judgement.textContent=text;
      judgement.className=`comet-judgement show ${type}`;
      judgementTimer=setTimeout(()=>{judgement.className='comet-judgement';},500);
    }
    function updateCombo(){
      comboEl.textContent=combo>=2?`COMBO ${String(combo).padStart(2,'0')}`:'';
      comboEl.classList.toggle('show',combo>=2);
    }
    function pulseLane(key,type){
      const lane=document.querySelector(`[data-comet-lane="${key}"]`);
      if(!lane) return;
      lane.classList.remove('hit','miss');
      void lane.offsetWidth;
      lane.classList.add(type);
      setTimeout(()=>lane.classList.remove(type),220);
    }
    function scheduleNextSpawn(){
      clearTimeout(spawnTimer);
      if(finished) return;
      const t=clock();
      if(nextSpawnAt<=t+.04) nextSpawnAt=t+.08;
      spawnTimer=setTimeout(()=>{
        if(finished) return;
        spawn(nextSpawnAt);
        nextSpawnAt+=spawnGapBeats()*BEAT;
        scheduleNextSpawn();
      },Math.max(0,(nextSpawnAt-t)*1000));
    }
    function spawn(spawnAt=clock()){
      if(finished) return;
      const laneKey=chooseLane();
      const targetTime=spawnAt+(TRAVEL_BEATS*BEAT);
      const el=document.createElement('div');
      el.className=`comet-note active ${dirClass[laneKey]}`;
      el.dataset.lane=laneKey;
      el.dataset.direction=laneKey;
      // Position only within the note's own lane container. The lane itself
      // owns the horizontal placement; the note is always centred at 50%.
      el.style.left='50%';
      el.style.top='5%';
      el.innerHTML=arrowMarkup(laneKey);
      laneHosts[laneKey].appendChild(el);
      notes.push({laneKey,dirKey:laneKey,el,spawnTime:spawnAt,targetTime,hit:false});
      signalCount++;
      if(signalCount===2&&instruction) instruction.classList.add('recede');
      if(!raf) raf=requestAnimationFrame(frame);
    }
    function removeNote(note,status='miss'){
      if(!note||!notes.includes(note)) return;
      note.hit=status==='hit';
      note.el.classList.remove('active');
      note.el.classList.add(status);
      setTimeout(()=>note.el.remove(),190);
      notes=notes.filter(n=>n!==note);
    }
    function triggerMissVisual(key){
      pulseLane(key,'miss');
      game.classList.remove('miss-shock');
      void game.offsetWidth;
      game.classList.add('miss-shock');
      setTimeout(()=>game.classList.remove('miss-shock'),260);
    }
    function registerMiss(key,message='SIGNAL MISSED',note=null){
      if(finished) return;
      triggerMissVisual(key);
      if(note) removeNote(note,'miss');
      combo=0;
      updateCombo();
      showJudgement('MISS','miss');
      stateEl.textContent=message;
      ping(180,.09,.025);
      haptic([18,20,28]);
    }
    function hitNote(note,error){
      if(finished||!note) return;
      const perfect=error<=PERFECT_WINDOW;
      pulseLane(note.laneKey,'hit');
      removeNote(note,'hit');
      flash.classList.remove('active');
      void flash.offsetWidth;
      flash.classList.add('active');
      setTimeout(()=>flash.classList.remove('active'),280);

      correct++;
      combo++;
      updateCombo();
      progress.textContent=`${correct} / 10`;
      steps[correct-1]?.classList.add('on');
      showJudgement(perfect?'PERFECT':'GOOD',perfect?'perfect':'good');
      ping(perfect?880:720,.055,perfect?.022:.016);
      haptic(perfect?[24,18,28]:20);
      stateEl.textContent=combo>=3?`SYNCED · COMBO ${combo}`:'SIGNAL LOCK';

      if(correct>=10){
        finished=true;
        cancelAnimationFrame(raf);raf=0;
        clearTimeout(spawnTimer);
        notes.forEach(n=>n.el.remove());notes=[];
        game.classList.add('complete');
        panel?.classList.add('is-complete');
        document.querySelectorAll('.comet-btn').forEach(b=>b.disabled=true);
        comboEl.classList.remove('show');
        judgement.textContent='LOCKED';
        judgement.className='comet-judgement show complete';
        stateEl.textContent='LOCKED';
        // Hard-stop the rhythm loop before starting the dedicated
        // completion payoff: the two audio sources must never overlap.
        stopMusic();
        playCompletionSound();
        haptic([30,22,60]);
        setTimeout(()=>showCompletion('Flight Controls Calibrated','Santa-1’s flight controls have been calibrated and are responding correctly.'),900);
      }
    }
    function frame(){
      if(finished){raf=0;return;}
      const t=clock();
      const beatIndex=Math.floor((t-BEAT_OFFSET)/BEAT);
      if(beatIndex>=0&&beatIndex!==lastBeat){lastBeat=beatIndex;pulseBeat();}

      notes.slice().forEach(note=>{
        let y=.05;
        if(t<=note.targetTime){
          const p=Math.max(0,Math.min(1,(t-note.spawnTime)/(note.targetTime-note.spawnTime)));
          y=.05+((TARGET_Y-.05)*p);
        }else{
          const p=Math.max(0,Math.min(1,(t-note.targetTime)/MISS_WINDOW));
          y=TARGET_Y+((.97-TARGET_Y)*p);
        }
        note.el.style.top=(y*100)+'%';
        if(t-note.targetTime>MISS_WINDOW){
          registerMiss(note.laneKey,'SIGNAL MISSED',note);
        }
      });
      raf=requestAnimationFrame(frame);
    }

    document.querySelectorAll('.comet-btn[data-arrow]').forEach(btn=>btn.onclick=()=>{
      if(finished) return;
      ensureMusic();
      const key=btn.dataset.arrow;
      const t=clock();
      const laneNotes=notes
        .filter(n=>n.laneKey===key)
        .map(n=>({note:n,error:Math.abs(t-n.targetTime),delta:t-n.targetTime}))
        .sort((a,b)=>a.error-b.error);
      const candidate=laneNotes[0];

      if(!candidate||candidate.error>MISS_WINDOW){
        const activeNear=notes.some(n=>Math.abs(t-n.targetTime)<=MISS_WINDOW);
        if(activeNear) registerMiss(key,'INPUT ERROR');
        else { stateEl.textContent='WAIT FOR THE LINE'; haptic(7); }
        return;
      }

      if(candidate.error>GOOD_WINDOW){
        registerMiss(key,'TIMING LOST',candidate.note);
        return;
      }
      hitNote(candidate.note,candidate.error);
    });

    cleanupMission=()=>{
      cancelAnimationFrame(raf);
      clearTimeout(spawnTimer);
      clearTimeout(judgementTimer);
      clearTimeout(beatPulseTimer);
      notes.forEach(n=>n.el.remove());
      notes=[];
      stopMusic();
      stopCompletionSound();
      endMissionAudioRadioOverride('comet');
      if(cometRadioWasPlaying) ensureElfRadioPlayback(1,520);
    };

    clockStart=performance.now();
    startMusic();
    nextSpawnAt=BEAT_OFFSET;
    scheduleNextSpawn();
    raf=requestAnimationFrame(frame);
  }
  function bindJingle(){
    const panel=document.getElementById('jinglePanel');
    const arena=document.getElementById('jingleArena');
    const puck=document.getElementById('jinglePuck');
    const trail=document.getElementById('jinglePuckTrail');
    const paddle=document.getElementById('jinglePaddle');
    const receiver=document.getElementById('jingleReceiver');
    const goalFlare=document.getElementById('jingleGoalFlare');
    const prompt=document.getElementById('jinglePrompt');
    const stateEl=document.getElementById('jingleState');
    const lockCount=document.getElementById('jingleLockCount');
    const countdownEl=document.getElementById('jingleCountdown');
    if(!panel||!arena||!puck||!trail||!paddle||!receiver||!stateEl) return;

    let beam=1;
    let running=false;
    let started=false;
    let dragging=false;
    let raf=0;
    let launchTimer=0;
    let finishTimer=0;
    let buzzerTimer=0;
    let countdownTimers=[];
    let last=performance.now();
    let lastStrikeAt=0;
    let lastPostAt=0;
    let bounds={w:0,h:0,paddleW:0,paddleH:0,paddleY:0,puckR:9,goalW:0,goalLeft:0,goalRight:0,apertureLeft:0,apertureRight:0,goalBottom:0};
    let paddleX=0;
    let puckX=0;
    let puckY=0;
    let vx=0;
    let vy=0;
    let previousPuck={x:0,y:0};
    const speeds=[0,0.245,0.285,0.325];
    const goalWidths=[null,'clamp(240px,78%,300px)','clamp(210px,68%,260px)','clamp(180px,58%,220px)'];

    const strikePool=Array.from({length:3},()=>{
      const a=createMissionCue('tap');
      a.preload='auto';
      return a;
    });
    const postPool=Array.from({length:2},()=>{
      const a=createMissionCue('error');
      a.preload='auto';
      return a;
    });
    const goalAudio=createMissionCue('success');
    goalAudio.preload='auto';
    const buzzerAudio=createMissionCue('complete');
    buzzerAudio.preload='auto';
    const countdownAudio=createMissionCue('countdown');
    countdownAudio.preload='auto';
    countdownAudio.volume=.86;
    let strikeIndex=0;
    let postIndex=0;

    function beamEl(n){return document.querySelector(`[data-jingle-beam="${n}"]`);}
    function clamp(v,min,max){return Math.max(min,Math.min(max,v));}
    function playAudio(el,volume=1,rate=1){
      if(!state.audio||!el) return;
      try{
        el.pause();
        el.currentTime=0;
        el.volume=clamp(volume,0,1);
        el.playbackRate=rate;
        const play=el.play();
        if(play&&typeof play.catch==='function') play.catch(()=>{});
      }catch{}
    }
    function playStrike(volume=.62,rate=1){
      if(!state.audio) return;
      const now=performance.now();
      if(now-lastStrikeAt<70) return;
      lastStrikeAt=now;
      const el=strikePool[strikeIndex++%strikePool.length];
      playAudio(el,volume,rate);
    }
    function playPost(side){
      if(!state.audio) return;
      const now=performance.now();
      if(now-lastPostAt<90) return;
      lastPostAt=now;
      const el=postPool[postIndex++%postPool.length];
      playAudio(el,.64,side==='left'?.97:1.03);
    }
    function setPaddleX(x){
      const half=bounds.paddleW/2;
      paddleX=clamp(x,half+10,bounds.w-half-10);
      paddle.style.transform=`translate3d(${paddleX-half}px,0,0)`;
    }
    function setPuckPosition(){
      const r=bounds.puckR;
      puck.style.transform=`translate3d(${puckX-r}px,${puckY-r}px,0)`;
      const dx=puckX-previousPuck.x;
      const dy=puckY-previousPuck.y;
      const length=clamp(Math.hypot(dx,dy)*10,16,58);
      const angle=Math.atan2(dy,dx)*180/Math.PI;
      trail.style.width=`${length}px`;
      trail.style.transform=`translate3d(${puckX}px,${puckY}px,0) rotate(${angle+180}deg)`;
    }
    function updateBounds(preservePaddle=true){
      const rect=arena.getBoundingClientRect();
      bounds.w=rect.width;
      bounds.h=rect.height;
      bounds.paddleW=paddle.offsetWidth;
      bounds.paddleH=paddle.offsetHeight;
      bounds.paddleY=paddle.offsetTop;
      bounds.puckR=puck.offsetWidth/2;
      bounds.goalW=receiver.offsetWidth;
      bounds.goalLeft=parseFloat(receiver.style.left||'50')/100*bounds.w-bounds.goalW/2;
      bounds.goalRight=bounds.goalLeft+bounds.goalW;
      const apertureW=bounds.goalW*.5;
      const goalCenter=bounds.goalLeft+bounds.goalW/2;
      bounds.apertureLeft=goalCenter-apertureW/2;
      bounds.apertureRight=goalCenter+apertureW/2;
      bounds.goalBottom=receiver.offsetTop+receiver.offsetHeight;
      if(!preservePaddle||!paddleX) setPaddleX(bounds.w/2);
      else setPaddleX(paddleX);
    }
    function setReceiverForBeam(n){
      receiver.style.left='50%';
      receiver.style.width=goalWidths[n]||'';
      receiver.dataset.beam=String(n);
      requestAnimationFrame(()=>requestAnimationFrame(()=>updateBounds()));
    }
    function pulseRail(side){
      const rail=arena.querySelector(`.rail-${side}`);
      if(!rail) return;
      rail.classList.remove('is-hit');
      void rail.offsetWidth;
      rail.classList.add('is-hit');
      setTimeout(()=>rail.classList.remove('is-hit'),180);
    }
    function pulsePost(){
      receiver.classList.remove('is-post-hit');
      void receiver.offsetWidth;
      receiver.classList.add('is-post-hit');
      setTimeout(()=>receiver.classList.remove('is-post-hit'),170);
    }
    function resetPuckAtReceiver(){
      updateBounds();
      const rect=receiver.getBoundingClientRect();
      const arenaRect=arena.getBoundingClientRect();
      puckX=rect.left-arenaRect.left+rect.width/2;
      puckY=Math.max(bounds.goalBottom+28,62);
      previousPuck={x:puckX,y:puckY};
      setPuckPosition();
    }
    function launchPuck(fromReceiver=false,keepPosition=false){
      clearTimeout(launchTimer);
      updateBounds();
      if(fromReceiver) resetPuckAtReceiver();
      else if(!keepPosition){
        puckX=bounds.w/2;
        puckY=Math.min(bounds.h*.35,bounds.paddleY-90);
        previousPuck={x:puckX,y:puckY};
        setPuckPosition();
      }
      const speed=speeds[beam];
      const lateral=(beam===1?.28:(beam===2?.36:.43))*(Math.random()<.5?-1:1);
      vx=speed*lateral;
      vy=Math.sqrt(Math.max(.001,speed*speed-vx*vx));
      running=true;
      // A new launch restores the live puck trail after the previous goal.
      trail.style.opacity='';
      last=performance.now();
      stateEl.textContent=`Beam 0${beam} live`;
    }
    function scheduleLaunch(fromReceiver=false,delay=420){
      running=false;
      clearTimeout(launchTimer);
      launchTimer=setTimeout(()=>launchPuck(fromReceiver),delay);
    }
    function normaliseVelocity(speed){
      const mag=Math.hypot(vx,vy)||1;
      vx=vx/mag*speed;
      vy=vy/mag*speed;
    }
    function paddleHit(){
      const half=bounds.paddleW/2;
      const offset=clamp((puckX-paddleX)/half,-1,1);
      const speed=speeds[beam];
      vx=vx*.28+offset*speed*.84;
      vy=-Math.abs(vy||speed);
      normaliseVelocity(speed);
      puckY=bounds.paddleY-bounds.puckR-1;
      paddle.classList.remove('is-hit');
      void paddle.offsetWidth;
      paddle.classList.add('is-hit');
      setTimeout(()=>paddle.classList.remove('is-hit'),170);
      playStrike(.68,1+(Math.random()-.5)*.07);
      haptic(14);
    }
    function postHit(side){
      const speed=speeds[beam];
      puckY=bounds.goalBottom+bounds.puckR+1;
      vy=Math.abs(vy||speed);
      const lateral=Math.max(Math.abs(vx),speed*.22);
      vx=side==='left'?Math.abs(lateral):-Math.abs(lateral);
      normaliseVelocity(speed);
      pulsePost();
      playPost(side);
      haptic(10);
    }
    function missedPaddle(){
      running=false;
      stateEl.textContent=`Beam 0${beam} relaunching`;
      arena.classList.add('is-missed');
      haptic([14,24,14]);
      setTimeout(()=>arena.classList.remove('is-missed'),260);
      scheduleLaunch(true,520);
    }
    function markBeamCharged(n){
      const current=beamEl(n);
      current?.classList.remove('is-next');
      current?.classList.add('is-charged');
      current?.setAttribute('aria-label',`Guidance lock ${n} complete`);
      const next=beamEl(n+1);
      next?.classList.add('is-next');
      if(lockCount)lockCount.textContent=`${n} / 3`;
    }
    function finishGame(){
      running=false;
      panel.classList.add('is-complete');
      arena.classList.add('is-complete');
      stateEl.textContent='GUIDANCE LOCKED';
      clearTimeout(buzzerTimer);
      countdownTimers.forEach(clearTimeout);countdownTimers=[];
      buzzerTimer=setTimeout(()=>{
        playAudio(buzzerAudio,.78,1);
        haptic([30,28,70]);
      },780);
      finishTimer=setTimeout(()=>showCompletion('Guidance Locked','Santa-1’s guidance system is locked and ready for flight.'),2450);
    }
    function scoreGoal(){
      if(!running) return;
      running=false;
      // Remove the last puck streak as soon as the goal is registered.
      trail.style.opacity='0';
      const scoredBeam=beam;
      markBeamCharged(scoredBeam);
      stateEl.textContent=`BEAM 0${scoredBeam} CHARGED`;
      goalFlare.classList.remove('is-active');
      void goalFlare.offsetWidth;
      goalFlare.classList.add('is-active');
      receiver.classList.add('is-charged');
      puck.classList.add('is-absorbed');
      playAudio(goalAudio,.86,1);
      haptic([22,18,42]);
      setTimeout(()=>{
        goalFlare.classList.remove('is-active');
        if(scoredBeam<3){
          puck.classList.remove('is-absorbed');
          receiver.classList.remove('is-charged');
        }
      },520);
      if(scoredBeam===3){
        finishGame();
        return;
      }
      beam++;
      setTimeout(()=>{
        setReceiverForBeam(beam);
        stateEl.textContent=`Beam 0${beam} ready`;
        scheduleLaunch(true,380);
      },620);
    }
    function tick(now){
      const dt=Math.min(26,now-last);
      last=now;
      if(running){
        previousPuck={x:puckX,y:puckY};
        puckX+=vx*dt;
        puckY+=vy*dt;
        const r=bounds.puckR;
        const minX=r+4;
        const maxX=bounds.w-r-4;
        if(puckX<minX&&vx<0){
          const overrun=minX-puckX;
          puckX=minX+overrun;
          vx=Math.abs(vx);
          pulseRail('left');playStrike(.2,.93);
        }
        if(puckX>maxX&&vx>0){
          const overrun=puckX-maxX;
          puckX=maxX-overrun;
          vx=-Math.abs(vx);
          pulseRail('right');playStrike(.2,1.05);
        }

        if(vy<0&&puckY-r<=bounds.goalBottom){
          if(puckX>=bounds.apertureLeft&&puckX<=bounds.apertureRight){
            scoreGoal();
          }else if(puckX>=bounds.goalLeft&&puckX<=bounds.goalRight){
            postHit(puckX<((bounds.goalLeft+bounds.goalRight)/2)?'left':'right');
          }else if(puckY-r<=6){
            const minY=r+6;
            const overrun=minY-puckY;
            puckY=minY+Math.max(0,overrun);
            vy=Math.abs(vy);
            playStrike(.18,.97);
          }
        }

        if(running&&vy>0&&puckY+r>=bounds.paddleY&&previousPuck.y+r<bounds.paddleY+bounds.paddleH){
          const half=bounds.paddleW/2;
          if(puckX>=paddleX-half-r*.35&&puckX<=paddleX+half+r*.35) paddleHit();
        }
        if(running&&puckY-r>bounds.h) missedPaddle();
        setPuckPosition();
      }
      raf=requestAnimationFrame(tick);
    }
    function pointerToPaddle(e){
      const rect=arena.getBoundingClientRect();
      setPaddleX(e.clientX-rect.left);
    }
    function startCountdown(){
      if(started)return;
      started=true;
      running=false;
      prompt?.classList.add('is-hidden');
      arena.classList.remove('is-awaiting-start');
      arena.classList.add('is-counting');
      puck.classList.remove('is-ready');
      puck.classList.add('is-countdown');
      puck.setAttribute('aria-label','Jingle Beams countdown');
      trail.style.opacity='0';
      // Preserve any deflector movement made before the countdown begins.
      updateBounds();
      puckX=bounds.w/2;
      puckY=bounds.h/2;
      previousPuck={x:puckX,y:puckY};
      setPuckPosition();
      if(countdownEl)countdownEl.textContent='3';
      stateEl.textContent='Guidance start sequence';
      if(state.audio){
        try{
          countdownAudio.currentTime=0;
          const play=countdownAudio.play();
          if(play&&typeof play.catch==='function')play.catch(()=>{});
        }catch{}
      }
      countdownTimers.push(setTimeout(()=>{if(countdownEl)countdownEl.textContent='2';},1000));
      countdownTimers.push(setTimeout(()=>{if(countdownEl)countdownEl.textContent='1';},2000));
      countdownTimers.push(setTimeout(()=>{
        if(countdownEl)countdownEl.textContent='';
        puck.classList.remove('is-countdown');
        puck.setAttribute('aria-label','Jingle Beams puck');
        arena.classList.remove('is-counting');
        arena.classList.add('is-live');
        // Keep the player's chosen deflector position when 3-2-1 ends.
        updateBounds();
        puckX=bounds.w/2;
        puckY=bounds.h/2;
        previousPuck={x:puckX,y:puckY};
        setPuckPosition();
        trail.style.opacity='';
        launchPuck(false,true);
      },3000));
    }
    function onPointerDown(e){
      dragging=true;
      try{arena.setPointerCapture?.(e.pointerId);}catch{}
      e.preventDefault();
      try{arena.focus({preventScroll:true});}catch{arena.focus();}
      pointerToPaddle(e);
    }
    function onPointerMove(e){
      if(!dragging) return;
      e.preventDefault();
      pointerToPaddle(e);
    }
    function onPointerUp(e){
      dragging=false;
      try{arena.releasePointerCapture?.(e.pointerId);}catch{}
    }
    function onKeyDown(e){
      if(!['ArrowLeft','ArrowRight','a','A','d','D'].includes(e.key)) return;
      e.preventDefault();
      updateBounds();
      setPaddleX(paddleX+(['ArrowLeft','a','A'].includes(e.key)?-28:28));
    }
    function onResize(){
      updateBounds();
      if(!running&&!panel.classList.contains('is-complete')&&!arena.classList.contains('is-counting')) resetPuckAtReceiver();
    }

    // Hold on a visible play control. The user's tap starts the 3-2-1 sequence
    // synchronously, keeping the attached countdown audio reliable on iOS.
    setReceiverForBeam(1);
    updateBounds(false);
    puckX=bounds.w/2;
    puckY=bounds.h/2;
    previousPuck={x:puckX,y:puckY};
    setPuckPosition();
    trail.style.opacity='0';
    const stopStartBubble=event=>event.stopPropagation();
    const startFromPuck=event=>{event.preventDefault();event.stopPropagation();startCountdown();};
    puck.addEventListener('pointerdown',stopStartBubble);
    puck.addEventListener('click',startFromPuck);
    arena.addEventListener('pointerdown',onPointerDown,{passive:false});
    arena.addEventListener('pointermove',onPointerMove,{passive:false});
    arena.addEventListener('pointerup',onPointerUp);
    arena.addEventListener('pointercancel',onPointerUp);
    arena.addEventListener('keydown',onKeyDown);
    window.addEventListener('resize',onResize);
    raf=requestAnimationFrame(tick);

    cleanupMission=()=>{
      cancelAnimationFrame(raf);
      clearTimeout(launchTimer);
      clearTimeout(finishTimer);
      clearTimeout(buzzerTimer);
      countdownTimers.forEach(clearTimeout);countdownTimers=[];
      arena.removeEventListener('pointerdown',onPointerDown);
      arena.removeEventListener('pointermove',onPointerMove);
      arena.removeEventListener('pointerup',onPointerUp);
      arena.removeEventListener('pointercancel',onPointerUp);
      arena.removeEventListener('keydown',onKeyDown);
      puck.removeEventListener('pointerdown',stopStartBubble);
      puck.removeEventListener('click',startFromPuck);
      window.removeEventListener('resize',onResize);
      [...strikePool,...postPool,goalAudio,buzzerAudio,countdownAudio].forEach(a=>{try{a.pause();a.currentTime=0;}catch{}});
    };
  }
  function bindLando(){
    let round=1,armed=false,goTime=0,timers=[],running=false,goFrame=0;
    const btn=document.getElementById('reactionBtn');
    const roundEl=document.getElementById('landoRound');
    const lamps=[...document.querySelectorAll('.lando-lamp')];
    const results=[...document.querySelectorAll('[data-lando-result]')];
    const progress=[...document.querySelectorAll('[data-lando-progress]')];
    const redLightAudio=Array.from({length:5},()=>createMissionCue('red'));
    const goAudio=createMissionCue('go');
    redLightAudio.forEach(audio=>{audio.preload='auto';audio.volume=.72;});
    goAudio.preload='auto';goAudio.volume=.82;
    let countdownAudioPrimed=false;
    const clear=()=>{timers.forEach(clearTimeout);timers=[];cancelAnimationFrame(goFrame);goFrame=0;};
    function stopCountdownAudio(reset=true){
      [...redLightAudio,goAudio].forEach(audio=>{try{audio.pause();if(reset)audio.currentTime=0;}catch{}});
    }
    function cleanupLando(){clear();stopCountdownAudio(true);}
    cleanupMission=cleanupLando;

    function primeCountdownAudio(){
      if(countdownAudioPrimed||!state.audio)return;
      countdownAudioPrimed=true;
      // Do not call play() here. iOS can leak an audible frame even at volume 0,
      // which created a stray beep on the first START TEST press. Loading is
      // sufficient; the first intended red-light cue is the first playback.
      [...redLightAudio,goAudio].forEach(audio=>{try{audio.load();}catch{}});
    }
    function playCountdownFx(audio,volume){
      if(!state.audio)return;
      try{
        audio.pause();audio.currentTime=0;audio.volume=volume;
        const play=audio.play();
        if(play&&typeof play.catch==='function')play.catch(()=>{});
      }catch{}
    }

    function activeRows(){return Math.min(round,4);}
    function setResultState(n,status,value=null){
      const el=results[n-1]; if(!el)return;
      el.className=`lando-result ${status}`;
      const segment=progress[n-1];
      if(segment){
        segment.className=`lando-progress-segment ${status}`;
      }
      if(value!==null){
        const ms=Math.max(0,Math.round(Number(value)||0));
        el.innerHTML=`<span class="lando-score-label">GO ${n}</span><span class="lando-result-value"><b>${ms}</b><small>ms</small></span>`;
      }
    }
    function resetLights(){lamps.forEach(l=>l.className='lando-lamp');}
    function lampsForColumn(col){
      const rows=activeRows();
      return lamps.filter(l=>Number(l.dataset.col)===col && Number(l.dataset.row)>=4-rows);
    }
    function start(){
      clear(); resetLights(); armed=false; running=true; goTime=0;
      primeCountdownAudio();
      roundEl.textContent=`${round} / 4`;
      roundEl.classList.remove('is-complete');
      btn.textContent='STANDBY'; btn.disabled=false; btn.classList.remove('success','is-measured'); btn.classList.add('is-standby');
      setResultState(round,'active');
      for(let col=0;col<5;col++){
        timers.push(setTimeout(()=>{
          lampsForColumn(col).forEach(l=>l.classList.add('red'));
          playCountdownFx(redLightAudio[col],.72); haptic(8);
        },380+col*250));
      }
      const builtAt=380+4*250;
      const wait=builtAt+650+Math.random()*1050;
      timers.push(setTimeout(()=>{
        lamps.forEach(l=>l.classList.remove('red'));
        goFrame=requestAnimationFrame(()=>{goFrame=requestAnimationFrame(()=>{if(!running||document.hidden)return; armed=true; goTime=performance.now();
        btn.classList.remove('is-standby');
        btn.textContent='REACT';
        playCountdownFx(goAudio,.82); haptic(18);});});
      },wait));
    }
    function capture(){
      const ms=Math.round(performance.now()-goTime);
      armed=false; running=false;
      for(let col=0;col<5;col++) lampsForColumn(col).forEach(l=>l.classList.add('green'));
      setResultState(round,'complete',ms);
      const currentResult=results[round-1]; if(currentResult) currentResult.dataset.ms=String(ms);
      btn.classList.remove('is-standby');btn.classList.add('success','is-measured');
      btn.textContent='REACTION MEASURED';btn.disabled=true;
      haptic([20,20,45]); ping(760,.075,.03);
      if(round===4){
        roundEl.classList.add('is-complete');
        const scored=results.map(el=>({el,ms:Number(el.dataset.ms)})).filter(x=>Number.isFinite(x.ms));
        const best=scored.sort((a,b)=>a.ms-b.ms)[0];
        timers.push(setTimeout(()=>{best?.el.classList.add('best');const bestSegment=progress[results.indexOf(best?.el)];bestSegment?.classList.add('best');haptic([18,20,52]);},520));
        timers.push(setTimeout(()=>showCompletion('Response Calibrated','Santa-1’s flight response has been calibrated for high-speed operation.'),1750));
      }else{
        timers.push(setTimeout(()=>{
          round++;
          roundEl.textContent=`${round} / 4`;
          setResultState(round,'active');
          resetLights();
          btn.classList.remove('success','is-measured');
          btn.textContent='START TEST';btn.disabled=false;
        },1250));
      }
    }

    function onFastReactionPress(e){
      if(!armed) return;
      e.preventDefault();
      capture();
    }
    btn.addEventListener('pointerdown',onFastReactionPress,{passive:false});
    btn.onclick=()=>{
      if(btn.textContent==='Start Test'||btn.textContent==='START TEST'){start();return;}
      if(armed){capture();return;}
      if(running){
        clear(); running=false; armed=false; resetLights();
        btn.classList.remove('is-standby');
        btn.textContent='FALSE START';
        setResultState(round,'active');
        haptic([20,30,20]);
        timers.push(setTimeout(()=>{btn.textContent='START TEST';},700));
      }
    };
    const onVisibility=()=>{if(document.hidden&&running){clear();running=false;armed=false;resetLights();stopCountdownAudio(true);btn.classList.remove('is-standby');btn.textContent='START TEST';btn.disabled=false;}};
    document.addEventListener('visibilitychange',onVisibility);
    const previousCleanup=cleanupMission;
    cleanupMission=()=>{document.removeEventListener('visibilitychange',onVisibility);btn.removeEventListener('pointerdown',onFastReactionPress);previousCleanup?.();};
  }
  function bindAurora(){
    const panel=document.querySelector('.aurora-panel');
    const dial=document.getElementById('auroraDial');
    const lockCount=document.getElementById('auroraLockCount');
    const alignBtn=document.getElementById('auroraAlignBtn');
    const lockTrack=[...document.querySelectorAll('#auroraLockTrack i')];
    const stateEl=document.getElementById('auroraState');
    const north=document.querySelector('.aurora-north');
    const pulseEl=document.querySelector('.aurora-charge-pulse');
    const finalWave=document.querySelector('.aurora-final-wave');
    if(!dial||!lockCount||lockTrack.length!==3||!stateEl||!alignBtn)return;

    const ringEls={
      outer:document.querySelector('[data-aurora-ring="outer"]'),
      middle:document.querySelector('[data-aurora-ring="middle"]'),
      inner:document.querySelector('[data-aurora-ring="inner"]')
    };
    const order=['outer','middle','inner'];
    const labels={outer:'Outer',middle:'Middle',inner:'Inner'};
    const angles={outer:132,middle:-84,inner:164};
    const baseSpeeds={outer:62,middle:-84,inner:126};
    const captureWindows={outer:38,middle:30,inner:24};
    const pulseSizes={outer:'91%',middle:'60%',inner:'34%'};
    const locked={outer:false,middle:false,inner:false};
    const desyncVelocity={outer:0,middle:0,inner:0};
    const reduced=!!(window.matchMedia&&window.matchMedia('(prefers-reduced-motion: reduce)').matches);
    const speedScale=reduced ? .72 : 1;

    // Aurora Apex: size the complete game panel, not just the CTA. The panel
    // has content below TAP TO ALIGN, and the scrollport has bottom padding;
    // omitting either creates an unnecessary internal scrollbar on screens
    // where the game otherwise fits.
    const content=panel.closest('.mission-content');
    const dialFitMinimum=210;
    let dialFitFrame=0;
    function fitAuroraDial(){
      if(!content||!panel.isConnected)return;
      const panelStyle=getComputedStyle(panel);
      const fullWidth=Math.min(520,Math.max(0,panel.clientWidth-
        parseFloat(panelStyle.paddingLeft||0)-parseFloat(panelStyle.paddingRight||0)));
      if(!fullWidth)return;
      // Start at the natural size after every resize. Shrink only when the
      // entire panel (including bottom padding) cannot fit in the viewport.
      dial.style.setProperty('width',`${fullWidth}px`,'important');
      const contentStyle=getComputedStyle(content);
      const bottomPadding=parseFloat(contentStyle.paddingBottom)||0;
      const availableBottom=content.getBoundingClientRect().bottom-bottomPadding-2;
      for(let i=0;i<3;i++){
        const extra=panel.getBoundingClientRect().bottom-availableBottom;
        const size=dial.getBoundingClientRect().width;
        if(extra<=1||size<=dialFitMinimum+1)break;
        dial.style.setProperty('width',`${Math.max(dialFitMinimum,size-extra-3)}px`,'important');
      }
      // For genuinely short viewports the 210px minimum is retained and
      // scrolling remains the fallback, rather than clipping the CTA.
    }
    function scheduleAuroraFit(){
      cancelAnimationFrame(dialFitFrame);
      dialFitFrame=requestAnimationFrame(fitAuroraDial);
    }
    window.addEventListener('resize',scheduleAuroraFit);
    scheduleAuroraFit();

    const lockAudio=createMissionCue('success');
    lockAudio.preload='auto';
    lockAudio.volume=.78;
    // Supplied incorrect-alignment cue, attenuated in the asset and at playback.
    const wrongAudio=createMissionCue('error');
    wrongAudio.preload='auto';
    wrongAudio.volume=.25;

    let activeIndex=0;
    let finished=false;
    let raf=0;
    let lastTs=0;
    let completionTimer=0;
    const feedbackTimers=[];

    const normalise=a=>((a%360)+360)%360;
    const signed=a=>{const n=normalise(a);return n>180?n-360:n;};
    const activeKey=()=>order[activeIndex]||null;
    const lockedCount=()=>order.filter(key=>locked[key]).length;

    function renderRing(key){
      ringEls[key].style.setProperty('--aurora-rotation',`${angles[key]}deg`);
    }

    function playLockAudio(){
      if(!state.audio)return;
      try{
        lockAudio.currentTime=0;
        const play=lockAudio.play();
        if(play&&typeof play.catch==='function')play.catch(()=>{});
      }catch{}
    }

    function updateProgress(){
      const count=lockedCount();
      lockCount.textContent=`${count} / 3`;
      lockTrack.forEach((segment,i)=>segment.classList.toggle('locked',i<count));
    }

    function updateStage(){
      order.forEach((key,i)=>{
        const isLocked=locked[key];
        const isActive=!isLocked&&i===activeIndex;
        ringEls[key].classList.toggle('active',isActive);
        ringEls[key].classList.toggle('tracking',!isLocked&&!isActive);
        const ringArt=ringEls[key].querySelector('img');
        if(ringArt)ringArt.src=isActive?'./assets/aurora-ring-active.webp':`./assets/aurora-ring-${key}.webp`;
      });
      const active=activeKey();
      if(active)dial.dataset.activeRing=active;
      if(active) stateEl.textContent=`Align the ${labels[active].toLowerCase()} navigation ring with the North Pole axis.`;
      updateProgress();
    }

    function fireInwardPulse(key){
      if(!pulseEl)return;
      pulseEl.style.setProperty('--pulse-size',pulseSizes[key]);
      pulseEl.classList.remove('fire');
      void pulseEl.offsetWidth;
      pulseEl.classList.add('fire');
    }

    function clearMomentClass(el,className,delay){
      if(!el)return;
      el.classList.remove(className);
      void el.offsetWidth;
      el.classList.add(className);
      feedbackTimers.push(setTimeout(()=>el.classList.remove(className),delay));
    }

    function finishSequence(){
      finished=true;
      alignBtn.disabled=true;
      alignBtn.textContent='NAVIGATION LOCKED';
      dial.dataset.activeRing='complete';
      dial.classList.remove('capture-ready','miss','desync');
      dial.classList.add('complete');
      panel?.classList.add('is-complete');
      if(north) north.classList.add('complete');
      order.forEach(key=>ringEls[key].classList.add('final-surge'));
      if(finalWave){
        finalWave.classList.remove('fire');
        void finalWave.offsetWidth;
        finalWave.classList.add('fire');
      }
      updateProgress();
      stateEl.textContent='Navigation route locked to the North Pole.';
      ping(1090,.13,.04);
      feedbackTimers.push(setTimeout(()=>ping(1370,.18,.05),260));
      haptic([32,20,68]);
      completionTimer=setTimeout(()=>showCompletion('North Pole Signal Locked','The North Pole navigation signal has been locked and Santa-1 has a route home.'),2800);
    }

    function lockRing(key){
      if(finished||locked[key]||key!==activeKey())return;
      angles[key]=0;
      renderRing(key);
      locked[key]=true;
      ringEls[key].classList.remove('near-lock','active','miss','desync');
      ringEls[key].classList.add('locked');
      clearMomentClass(ringEls[key],'lock-burst',620);
      dial.classList.remove('capture-ready','miss','desync');
      fireInwardPulse(key);
      playLockAudio();

      const charge=lockedCount();
      dial.dataset.charge=String(charge);
      updateProgress();
      haptic(charge===3?[24,18,50]:[18,15,34]);

      activeIndex++;
      if(activeIndex>=order.length){
        feedbackTimers.push(setTimeout(finishSequence,360));
      }else{
        updateStage();
        const next=activeKey();
        clearMomentClass(ringEls[next],'wake',520);
        updateReadiness();
      }
    }

    function missCapture(key){
      if(!key||finished)return;
      const direction=Math.sign(baseSpeeds[key])||1;
      desyncVelocity[key]+=direction*118;
      clearMomentClass(ringEls[key],'desync',260);
      clearMomentClass(dial,'desync',230);
      clearMomentClass(ringEls[key],'miss',250);
      stateEl.textContent='Navigation alignment missed.';
      // Use the user-supplied incorrect alignment cue; no synthesized fallback.
      if(state.audio){
        try{
          wrongAudio.pause();
          wrongAudio.currentTime=0;
          const play=wrongAudio.play();
          if(play&&typeof play.catch==='function')play.catch(()=>{});
        }catch{}
      }
      haptic([12,22,12]);
      feedbackTimers.push(setTimeout(()=>{
        if(!finished&&key===activeKey())stateEl.textContent=`Align the ${labels[key].toLowerCase()} navigation ring with the North Pole axis.`;
      },520));
    }

    function updateReadiness(){
      const key=activeKey();
      let ready=false;
      order.forEach(k=>ringEls[k].classList.remove('near-lock'));
      if(key&&!finished){
        const offset=Math.abs(signed(angles[key]));
        ready=offset<=captureWindows[key];
        ringEls[key].classList.toggle('near-lock',ready);
      }
      dial.classList.toggle('capture-ready',ready);
      if(north) north.classList.toggle('capture-ready',ready);
    }

    function frame(ts){
      if(!lastTs)lastTs=ts;
      const dt=Math.min(.05,(ts-lastTs)/1000||0);
      lastTs=ts;

      if(!finished){
        order.forEach(key=>{
          if(locked[key])return;
          let speed=baseSpeeds[key]*speedScale;
          if(key==='inner') speed*=1+.12*Math.sin(ts/620);
          speed+=desyncVelocity[key];
          angles[key]+=speed*dt;
          desyncVelocity[key]*=Math.exp(-dt*11.5);
          if(Math.abs(desyncVelocity[key])<.5)desyncVelocity[key]=0;
          renderRing(key);
        });
        updateReadiness();
      }
      if(!finished)raf=requestAnimationFrame(frame);
    }

    function captureRing(event){
      event?.preventDefault?.();
      const key=activeKey();
      if(!key||finished)return;
      const offset=Math.abs(signed(angles[key]));
      if(offset<=captureWindows[key]) lockRing(key);
      else missCapture(key);
    }
    alignBtn.addEventListener('click',captureRing);

    order.forEach(renderRing);
    updateStage();
    updateReadiness();
    raf=requestAnimationFrame(frame);

    cleanupMission=()=>{
      window.removeEventListener('resize',scheduleAuroraFit);
      cancelAnimationFrame(dialFitFrame);
      dial.style.removeProperty('width');
      cancelAnimationFrame(raf);
      clearTimeout(completionTimer);
      feedbackTimers.forEach(clearTimeout);
      alignBtn.removeEventListener('click',captureRing);
      try{lockAudio.pause();lockAudio.currentTime=0;}catch{}
      try{wrongAudio.pause();wrongAudio.currentTime=0;}catch{}
      endMissionAudioRadioOverride('aurora');
    };
  }
  let laplandVoice=null;
  let laplandExitSfx=null;
  let laplandTimers=[];
  let laplandPreserveMusicForHandover=false;

  function clearLaplandTimers(){
    laplandTimers.forEach(id=>clearTimeout(id));
    laplandTimers=[];
  }
  function laplandLater(fn,delay){
    const id=setTimeout(()=>{laplandTimers=laplandTimers.filter(x=>x!==id);fn();},delay);
    laplandTimers.push(id);
    return id;
  }
  function getLaplandVoice(){
    if(!laplandVoice){
      laplandVoice=new Audio('./assets/lapland-chief-engineer.mp3');
      laplandVoice.preload='auto';
      laplandVoice.volume=1;
      try{laplandVoice.load();}catch{}
    }
    return laplandVoice;
  }
  function primeLaplandVoiceSilently(){
    const voice=getLaplandVoice();
    prepareNarrativeVoice(voice);
    // Loading is enough. Do not call play() to prime this clip: on iOS a muted
    // media-element prime can leak/restart and sounds like the transmission has
    // already begun before the real playback starts.
    try{
      voice.pause();
      voice.currentTime=0;
      voice.volume=1;
      voice.muted=false;
      voice.load();
    }catch{}
  }
  function getLaplandExitSfx(){
    if(!laplandExitSfx){
      laplandExitSfx=createMissionCue('complete');
      laplandExitSfx.preload='auto';
      laplandExitSfx.volume=.9;
    }
    return laplandExitSfx;
  }
  function playLaplandExitCelebration(onComplete){
    if(!state.audio){onComplete?.();return;}
    const sfx=getLaplandExitSfx();
    let finished=false;
    const finish=()=>{if(finished)return;finished=true;sfx.onended=null;sfx.onerror=null;onComplete?.();};
    try{sfx.currentTime=0;}catch{}
    sfx.onended=finish;
    sfx.onerror=finish;
    try{
      const p=sfx.play();
      if(p&&typeof p.catch==='function') p.catch(finish);
    }catch{finish();}
  }
  function startLaplandMusic(){syncMissionMusic(true);}
  function stopLaplandAudio(reset=true,restoreRadio=true){
    clearLaplandTimers();
    stopStatic();
    if(laplandVoice){
      laplandVoice.onended=null;laplandVoice.onerror=null;
      try{stopNarrativeVoice(laplandVoice);if(reset)laplandVoice.currentTime=0;laplandVoice.volume=1;laplandVoice.muted=false;}catch{}
    }
    setLaplandPartyMusic(false);
    resumeMusicAfterNarrative('lapland-engineer');
    if(restoreRadio) endMissionAudioRadioOverride('lapland');
  }

  // Mirror the reliable Luffield transmission pattern: static intro, clean gap,
  // primed narrative audio, audio-end/fallback completion, and a guaranteed
  // on-screen dwell so mobile playback failure can never skip the card.
  function playLaplandClearance(onComplete){
    const shownAt=performance.now();
    const minDwell=6500;
    let introStatic=null,voiceDelay=null,fallback=null,tailTimer=null,finishTimer=null,finished=false;
    const voice=getLaplandVoice();
    const finish=()=>{
      if(finished)return;
      const remaining=Math.max(0,minDwell-(performance.now()-shownAt));
      finished=true;
      finishTimer=laplandLater(()=>{
        clearTimeout(introStatic);clearTimeout(voiceDelay);clearTimeout(fallback);clearTimeout(tailTimer);
        stopStatic();
        voice.onended=null;voice.onerror=null;
        try{stopNarrativeVoice(voice);}catch{}
        onComplete?.();
      },remaining);
    };
    startStatic(.05,true);
    introStatic=laplandLater(()=>stopStatic(),430);
    voiceDelay=laplandLater(()=>{
      stopStatic();
      
      try{
        voice.currentTime=0;voice.volume=1;voice.muted=false;
        const play=playNarrativeVoice(voice);
        if(play&&typeof play.catch==='function') play.catch(finish);
        voice.onended=()=>{
          startStatic(.028,true);
          tailTimer=laplandLater(()=>{stopStatic();finish();},220);
        };
        voice.onerror=finish;
        fallback=laplandLater(finish,14000);
      }catch{finish();}
    },900);
    return ()=>{
      clearTimeout(introStatic);clearTimeout(voiceDelay);clearTimeout(fallback);clearTimeout(tailTimer);clearTimeout(finishTimer);
      voice.onended=null;voice.onerror=null;
      try{stopNarrativeVoice(voice);voice.currentTime=0;voice.volume=1;voice.muted=false;}catch{}
      stopStatic();
    };
  }

  function bindLapland(){
    const panel=document.getElementById('laplandPanel');
    const verificationStage=document.getElementById('laplandVerificationStage');
    const transmissionStage=document.getElementById('laplandTransmissionStage');
    const partyStage=document.getElementById('laplandPartyStage');
    const discoVisual=document.getElementById('laplandDiscoVisual');
    const onlineCount=document.getElementById('laplandOnlineCount');
    const onlineSegments=[...document.querySelectorAll('[data-lapland-progress]')];
    const cards=[...document.querySelectorAll('[data-lapland-system]')];
    const head=document.querySelector('.lapland-head');
    if(!panel||!verificationStage||!transmissionStage||!partyStage||!cards.length) return;

    let discoRaf=0;
    let discoStartedAt=0;
    let discoLastFrame=-1;
    const discoSprite=new Image();
    discoSprite.decoding='async';
    discoSprite.src='./assets/disco-ball-sprite.webp';
    const drawDiscoFrame=frame=>{
      if(!(discoVisual instanceof HTMLCanvasElement)||!discoSprite.complete||!discoSprite.naturalWidth)return;
      const ctx=discoVisual.getContext('2d');
      if(!ctx)return;
      const cols=8,rows=5,total=40;
      const index=((frame%total)+total)%total;
      const sw=discoSprite.naturalWidth/cols;
      const sh=discoSprite.naturalHeight/rows;
      const sx=(index%cols)*sw;
      const sy=Math.floor(index/cols)*sh;
      ctx.clearRect(0,0,discoVisual.width,discoVisual.height);
      ctx.drawImage(discoSprite,sx,sy,sw,sh,0,0,discoVisual.width,discoVisual.height);
    };
    const stopDisco=()=>{cancelAnimationFrame(discoRaf);discoRaf=0;discoLastFrame=-1;};
    const startDisco=()=>{
      if(!(discoVisual instanceof HTMLCanvasElement))return;
      stopDisco();
      discoStartedAt=performance.now();
      const render=now=>{
        if(state.missionOpen!=='lapland'||partyStage.hidden){stopDisco();return;}
        const frame=Math.floor((now-discoStartedAt)/100)%40;
        if(frame!==discoLastFrame){discoLastFrame=frame;drawDiscoFrame(frame);}        
        discoRaf=requestAnimationFrame(render);
      };
      drawDiscoFrame(0);
      discoRaf=requestAnimationFrame(render);
    };
    discoSprite.addEventListener('load',()=>drawDiscoFrame(0),{once:true});

    // Calling play() on an already playing HTMLAudioElement does not seek it.
    // The same music instance runs throughout passenger handovers.
    startLaplandMusic();

    const setCharge=value=>panel.style.setProperty('--lapland-charge',String(Math.max(0,Math.min(1,value))));
    const setOnlineProgress=(onlineSystems,complete=false)=>{
      const ticks=Math.max(0,Math.min(10,onlineSystems));
      if(onlineCount){
        onlineCount.textContent=`${ticks} / 10`;
        onlineCount.classList.toggle('complete',complete&&ticks===10);
      }
      onlineSegments.forEach((segment,i)=>{
        segment.classList.toggle('on',i<ticks);
        segment.classList.toggle('complete',complete&&ticks===10);
      });
    };
    const setRowState=(key,nextState)=>{
      const row=document.querySelector(`[data-verify-system="${key}"]`);
      const status=document.querySelector(`[data-verify-status="${key}"]`);
      if(!row||!status) return;
      row.classList.remove('is-standby','is-online','is-offline','is-checking');
      row.classList.add(`is-${nextState}`);
      status.textContent=nextState==='online'?'AWAKE':nextState==='checking'?'WAKING…':'TAP';
      row.setAttribute('aria-pressed',nextState==='online'?'true':'false');
      if(nextState==='online') row.setAttribute('disabled','disabled');
    };
    const setLaunchComplete=()=>{
      panel.classList.add('is-complete');
      head?.classList.add('is-launch-clear');
      ping(820,.08,.026);
      laplandLater(()=>ping(1080,.12,.038),150);
      haptic([20,24,62]);
    };
    let stopTransmission=()=>{};
    const showTransmission=()=>{
      if(state.missionOpen!=='lapland') return;
      verificationStage.hidden=true;
      partyStage.hidden=true;
      transmissionStage.hidden=false;
      panel.classList.remove('is-celebrating','is-party');
      panel.classList.add('is-transmission');
      head?.classList.remove('is-celebrating');
      // Duck the music channel before starting the Chief Engineer.
      // Preserve the existing transmission lead-in.
      const musicWasPlaying=musicIsPlaying();
      pauseMusicForNarrative('lapland-engineer');
      const beginClearance=()=>{if(state.missionOpen==='lapland'&&!transmissionStage.hidden)stopTransmission=playLaplandClearance(showParty);};
      if(musicWasPlaying)laplandLater(beginClearance,380);else beginClearance();
    };
    const revealParty=()=>{
      if(state.missionOpen!=='lapland') return;
      stopTransmission();stopTransmission=()=>{};
      transmissionStage.hidden=true;
      verificationStage.hidden=true;
      partyStage.hidden=false;
      panel.classList.remove('is-transmission');
      panel.classList.add('is-party','is-celebrating');
      head?.classList.add('is-celebrating');
      startDisco();
      setLaplandPartyMusic(true);
      resumeMusicAfterNarrative('lapland-engineer');
      ping(1040,.14,.045);
      laplandLater(()=>ping(1320,.18,.045),210);
      haptic([25,28,75]);
      laplandLater(()=>{
        if(state.missionOpen==='lapland'){
          showCompletion('Launch Systems Online','Santa-1 is fully online and ready for the final flight sequence.');
        }
      },10000);
    };
    const showParty=()=>{if(state.missionOpen!=='lapland')return;revealParty();};

    primeLaplandVoiceSilently();
    setCharge(0);
    setOnlineProgress(0,false);
    let onlineSystems=0;
    const awakened=new Set();
    cards.forEach(card=>{
      const key=card.dataset.laplandSystem;
      setRowState(key,'standby');
      card.addEventListener('click',()=>{
        if(state.missionOpen!=='lapland' || verificationStage.hidden || awakened.has(key)) return;
        try{ensureAudio(true);prepareNarrativeVoice(getLaplandVoice());}catch{}
        if(state.audio){
          ensureAudio();
          startLaplandMusic();
        }
        awakened.add(key);
        card.disabled=true;
        setRowState(key,'checking');
        panel.classList.add('has-attention');
        panel.classList.remove('is-complete','is-transmission','is-party','is-celebrating');
        ping(430+(onlineSystems*18),.09,.065);
        haptic(10);
        laplandLater(()=>{
          setRowState(key,'online');
          onlineSystems++;
          setCharge(onlineSystems/10);
          setOnlineProgress(onlineSystems,onlineSystems===10);
          ping(540+(onlineSystems*20),.09,.055);
          if(onlineSystems===10){
            setCharge(1);
            setLaunchComplete();
            cards.forEach(el=>el.disabled=true);
            // Intermediate players go straight to handover: no transmission,
            // disco ball, or mission-complete celebration until the final turn.
            const passengers=Math.max(1,Math.min(4,Number(state.pitCrewPlayers)||1));
            const turn=state.missionPlayerTurnId===state.missionOpen?Math.max(1,Number(state.missionPlayerTurn)||1):1;
            laplandLater(turn<passengers?()=>showCompletion('Launch Systems Online',''):showTransmission,1550);
          }
        },120);
      });
    });

    cleanupMission=()=>{
      stopTransmission();
      stopDisco();
      if(laplandPreserveMusicForHandover){
        laplandPreserveMusicForHandover=false;
        clearLaplandTimers();
        // Preserve the active soundtrack and radio override during turn reset.
      }else stopLaplandAudio();
    };
  }
  let northernTimers=[];
  let northernFlybyAudio=null;
  let northernSantaAudio=null;
  let northernMagicAudio=null;
  let northernTakeoverEl=null;

  function northernLater(fn,delay){
    const timer=setTimeout(()=>{
      northernTimers=northernTimers.filter(id=>id!==timer);
      fn();
    },delay);
    northernTimers.push(timer);
    return timer;
  }

  function getNorthernFlybyAudio(){
    if(!northernFlybyAudio){
      northernFlybyAudio=new Audio('./assets/santa-sleigh-flyby.mp3');
      northernFlybyAudio.preload='auto';
      northernFlybyAudio.volume=.95;
    }
    return northernFlybyAudio;
  }

  function getNorthernSantaAudio(){
    if(!northernSantaAudio){
      northernSantaAudio=new Audio('./assets/northern-santa-final.mp3');
      northernSantaAudio.preload='auto';
      northernSantaAudio.volume=.92;
    }
    return northernSantaAudio;
  }

  function getNorthernMagicAudio(){
    if(!northernMagicAudio){
      northernMagicAudio=createMissionCue('complete');
      northernMagicAudio.preload='auto';
      northernMagicAudio.volume=.88;
    }
    return northernMagicAudio;
  }

  function stopNorthernSequence(){
    northernTimers.forEach(clearTimeout); northernTimers=[];
    if(northernTakeoverEl){northernTakeoverEl.remove();northernTakeoverEl=null;}
    [northernSantaAudio,northernMagicAudio].forEach(audio=>{
      if(!audio)return;
      try{stopNarrativeVoice(audio);audio.currentTime=0;audio.onended=null;audio.onerror=null;audio.muted=false;}catch{}
    });
    stopStatic();
    endMissionAudioRadioOverride('northern-transmission');
    resumeMusicAfterNarrative('northern-transmission');
  }

  function primeNorthernFinalAudio(){
    const santa=getNorthernSantaAudio();
    prepareNarrativeVoice(santa);
    [santa,...(state.audio?[getNorthernMagicAudio()]:[])].forEach(audio=>{try{audio.load();}catch{}});
  }

  function showNorthernTransmission(){
    const mc=document.getElementById('missionContent'); if(!mc)return;
    if(state.audio) beginMissionAudioRadioOverride('northern-transmission');
    pauseMusicForNarrative('northern-transmission');
    mc.innerHTML=`<div class="mission-instrument panel incoming-transmission northern-final-transmission" role="status" aria-label="Incoming SANTA-1 transmission">
      <div class="transmission-wave" aria-hidden="true">${'<b></b>'.repeat(24)}</div>
      <div class="kicker">INCOMING TRANSMISSION</div>
      <h2>SANTA-1</h2>
      <div class="signal-state lock">SIGNAL LOCKED</div>
    </div>`;

    let finished=false;
    let fallbackTimer=null;
    const opened=performance.now();
    const santa=getNorthernSantaAudio();
    startStatic(.04,true);
    northernLater(()=>stopStatic(),420);

    const finish=()=>{
      if(finished)return;finished=true;
      clearTimeout(fallbackTimer);stopStatic();
      endMissionAudioRadioOverride('northern-transmission');
      try{stopNarrativeVoice(santa);santa.onended=null;santa.onerror=null;}catch{}
      const elapsed=performance.now()-opened;
      const wait=Math.max(0,900-elapsed);
      northernLater(showNorthernMissionComplete,wait+220);
    };

    {
      try{
        santa.currentTime=0;santa.volume=.92;santa.muted=false;
        santa.onended=finish;
        santa.onerror=()=>{fallbackTimer=setTimeout(finish,6200);northernTimers.push(fallbackTimer);};
        northernLater(()=>{
          try{
            const play=playNarrativeVoice(santa);
            if(play&&typeof play.catch==='function')play.catch(()=>{fallbackTimer=setTimeout(finish,6200);northernTimers.push(fallbackTimer);});
          }catch{fallbackTimer=setTimeout(finish,6200);northernTimers.push(fallbackTimer);}
        },260);
        fallbackTimer=setTimeout(finish,17000);northernTimers.push(fallbackTimer);
      }catch{fallbackTimer=setTimeout(finish,6200);northernTimers.push(fallbackTimer);}
    }
  }

  function showNorthernMissionComplete(){
    const flyby=getNorthernFlybyAudio();
    if(state.audio){
      pauseMusicForNarrative('northern-flyby');
      let ended=false,timeout;
      const finish=()=>{if(ended)return;ended=true;clearTimeout(timeout);flyby.onended=null;flyby.onerror=null;resumeMusicAfterNarrative('northern-flyby');};
      try{
        flyby.onended=finish;flyby.onerror=finish;flyby.currentTime=0;flyby.volume=.95;
        timeout=setTimeout(()=>{try{flyby.pause();}catch{}finish();},30000);
        const play=flyby.play();
        if(play&&typeof play.catch==='function')play.catch(finish);
      }catch{finish();}
    }
    resumeMusicAfterNarrative('northern-transmission');
    showCompletion('Santa-1 Airborne','Santa-1 is airborne. Recovery complete. The Northern Flight is underway.');
  }

  function playNorthernAirborneMagic(){
    if(!state.audio)return;
    const magic=getNorthernMagicAudio();
    try{
      magic.onended=null;magic.onerror=null;magic.currentTime=0;magic.volume=.88;magic.muted=false;
      const play=magic.play();
      if(play&&typeof play.catch==='function')play.catch(()=>{});
    }catch{}
  }

  function showNorthernAirborneTakeover(){
    if(northernTakeoverEl)return;
    playNorthernAirborneMagic();
    ping(980,.18,.05);haptic([35,30,85,35,110]);
    const el=document.createElement('div');
    el.className='mc01-energy-bloom northern-airborne-brand';
    el.setAttribute('role','status');
    el.setAttribute('aria-live','polite');
    el.innerHTML=`<div class="mc01-bloom-field" aria-hidden="true"><i></i><i></i><i></i></div><div class="mc01-bloom-copy northern-airborne-copy"><img class="mc01-bloom-mark northern-airborne-mark" src="./assets/silverstone-s-mark.webp" alt=""><div class="kicker">SANTA-1</div><h1>AIRBORNE</h1></div>`;
    document.body.appendChild(el);northernTakeoverEl=el;
    // Put the transmission behind the takeover before its fade begins so
    // the authorisation screen never flashes back between states.
    const passengers=Math.max(1,Math.min(4,Number(state.pitCrewPlayers)||1));
    const turn=state.missionPlayerTurnId===state.missionOpen?Math.max(1,Number(state.missionPlayerTurn)||1):1;
    northernLater(()=>{
      if(turn<passengers){
        showCompletion('Santa-1 Airborne','Santa-1 is airborne. Recovery complete. The Northern Flight is underway.');
      }else{
        showNorthernTransmission();
      }
    },3500);
    northernLater(()=>el.classList.add('is-exiting'),3820);
    northernLater(()=>{
      if(el.isConnected)el.remove();
      if(northernTakeoverEl===el)northernTakeoverEl=null;
    },4260);
  }

  function bindNorthern(){
    const panel=document.getElementById('northernPanel');
    const button=document.getElementById('authoriseFlight');
    const label=button?.querySelector('.northern-authorise-label');
    const hint=document.getElementById('northernHint');
    const checks=[...document.querySelectorAll('[data-flight-check]')];
    if(!panel||!button||!label||!hint||checks.length!==3)return;

    stopNorthernSequence();
    cleanupMission=stopNorthernSequence;
    prepareNarrativeVoice(getNorthernSantaAudio());
    [getNorthernFlybyAudio(),getNorthernSantaAudio(),getNorthernMagicAudio()].forEach(audio=>{try{audio.load();}catch{}});

    label.textContent='WAVE THE FLAG!';
    button.disabled=true;
    button.classList.remove('success','is-authorising','is-authorised');
    panel.classList.remove('is-ready','is-authorising','is-authorised','is-airborne');

    const checkValues=['SET','CLEAR','READY'];
    checks.forEach((check,i)=>{
      check.classList.remove('ready');
      const value=check.querySelector('strong'); if(value)value.textContent='WAIT';
      northernLater(()=>{
        check.classList.add('ready');
        if(value)value.textContent=checkValues[i];
        ping(560+(i*70),.045,.018);haptic(12);
      },420+(i*580));
    });
    northernLater(()=>{
      button.disabled=false;
      panel.classList.add('is-ready');
      hint.textContent='Santa-1 ready for final authorisation.';
      haptic(18);
    },1850);

    let authorised=false;
    button.addEventListener('click',()=>{
      if(button.disabled||authorised)return;
      authorised=true;
      try{ensureAudio(true);}catch{}
      primeNorthernFinalAudio();
      button.disabled=true;
      button.classList.add('is-authorising');
      panel.classList.remove('is-ready');
      panel.classList.add('is-authorising');
      label.textContent='WAVING FLAG…';
      hint.textContent='Final flight authorisation in progress.';
      ping(690,.08,.025);haptic(22);

      northernLater(()=>{
        button.classList.remove('is-authorising');
        panel.classList.remove('is-authorising');
        button.classList.add('success','is-authorised');
        panel.classList.add('is-authorised');
        label.textContent='FLAG WAVED!';
        hint.textContent='Santa-1 cleared for departure.';
        ping(920,.16,.05);haptic([30,30,85]);
        northernLater(()=>panel.classList.add('is-airborne'),220);
        northernLater(showNorthernAirborneTakeover,620);
      },720);
    });
  }

  // Progressive guest artwork warming. Never gate rendering or change audio playback.
  // Literal URLs keep the production content-versioner aligned with rendered assets.
  const missionImageGroups = {
    'brief': [
      "./assets/brand/christmas-at-silverstone-master-light.svg",
      "./assets/mission-briefing-santa.webp",
      "./assets/location-circuit-official-guide.webp",
      "./assets/north-pole-flag-brand.webp",
      "./assets/mission-audio-bell.webp",
    ],
    'common': [
      "./assets/radar-bezel.webp",
      "./assets/f1-circuit.svg",
      "./assets/f1-circuit-red-keyline.svg",
      "./assets/pit-crew-santa-helmet-guide.png",
      "./assets/nav-sleigh.svg",
      "./assets/checkmark-icon.svg",
      "./assets/silverstone-s-mark.webp",
      "./assets/radar-setup-icon.svg",
      "./assets/radio-setting-icon.svg",
      "./assets/system-circuitry.svg",
      "./assets/system-comms.svg",
      "./assets/system-control.svg",
      "./assets/system-core.svg",
      "./assets/system-diagnostic.svg",
      "./assets/system-guidance.svg",
      "./assets/system-navigation.svg",
      "./assets/system-power.svg",
      "./assets/system-propulsion.svg",
      "./assets/system-response.svg",
      "./assets/north-pole-brand-sleigh.webp",
      "./assets/care-bears-heart-red.webp",
      "./assets/sleigh-stage-1.webp",
    ],
    'entry': [
    ],
    'velocity': [
      "./assets/audi-rings-2026.webp",
      "./assets/mc02-control-mid-ring.svg",
      "./assets/mc02-response-arrow.svg",
      "./assets/mc02-response-cones.svg",
      "./assets/mc02-stability-front-car.svg",
      "./assets/mc02-stability-headlights.svg",
      "./assets/mc02-traction-car.svg",
      "./assets/mc02-traction-skids.svg",
      "./assets/parc-ferme-aero.webp",
      "./assets/parc-ferme-control.webp",
      "./assets/parc-ferme-power.webp",
      "./assets/parc-ferme-response.webp",
      "./assets/parc-ferme-stability.webp",
      "./assets/parc-ferme-traction.webp",
    ],
    'luffield': [
      "./assets/relay-receiver-hi-spec-green.svg",
      "./assets/relay-receiver-hi-spec.svg",
      "./assets/relay-transmitter-icon.svg",
      "./assets/hi-spec-design.svg",
    ],
    'power': [
      "./assets/power-grass.webp",
      "./assets/power-road.webp",
      "./assets/power-sky.webp",
      "./assets/reindeer-racing-line-f1-up.webp",
      "./assets/sleigh-stage-2.webp",
    ],
    'spirit': [
      "./assets/care-bears-snowflake-1.webp",
      "./assets/care-bears-snowflake-2.webp",
      "./assets/care-bears-snowflake-3.webp",
      "./assets/care-bears-snowflake-4.webp",
    ],
    'escapade': [
    ],
    'comet': [
    ],
    'jingle': [
      "./assets/video-play.svg",
      "./assets/video-play-white.svg",
      "./assets/video-play-triangle-white.svg",
      "./assets/sleigh-stage-3.webp",
    ],
    'lando': [
      "./assets/lando-gantry.webp",
    ],
    'aurora': [
      "./assets/aurora-ring-active.webp",
      "./assets/aurora-ring-inner.webp",
      "./assets/aurora-ring-middle.webp",
      "./assets/aurora-ring-outer.webp",
      "./assets/aurora-sky.webp",
      "./assets/north-star-brand-guide.webp",
      "./assets/sleigh-stage-4.webp",
    ],
    'lapland': [
      "./assets/disco-ball-sprite.webp",
      "./assets/sleigh-stage-5.webp",
    ],
    'northern': [
    ],
    'elf-radio': [
      "./assets/radio-setting-icon.svg",
    ],
  };
  const imagePreloadState={desired:[],pending:new Map(),attempts:new Map(),done:new Set(),recent:[],scheduled:false,ready:false};
  function desiredMissionImages(){
    const groups=['brief'];
    // A guest who leaves on the opening screen need not load the circuit or games.
    if(!state.onboarded&&(!state.bootDone||state.bootDone==='brief')) return missionImageGroups.brief.slice();
    groups.push('common');
    if(state.missionOpen) groups.push(state.missionOpen);
    // During an open mission, count two *upcoming* route checkpoints, not the open one.
    // If GPS has advanced meanwhile, start at the new target; replays do not rewind it.
    let index=normaliseProgressRouteIndex(state.routeIndex,state.completed);
    if(CHECKPOINTS[index]?.id===state.missionOpen) index=nextRouteIndex(index);
    for(let count=0;count<2&&index<CHECKPOINTS.length;count++){
      groups.push(CHECKPOINTS[index].id);
      index=normaliseProgressRouteIndex(nextRouteIndex(index),state.completed);
    }
    return [...new Set(groups.flatMap(key=>missionImageGroups[key]||[]))];
  }
  function refreshMissionImagePreloads(){
    if(IS_ADMIN)return;
    const q=imagePreloadState;
    q.desired=desiredMissionImages();
    scheduleMissionImagePump();
  }
  function scheduleMissionImagePump(){
    const q=imagePreloadState;
    if(!q.ready||q.scheduled||q.pending.size>=2||!q.desired.some(src=>!q.done.has(src)&&!q.pending.has(src)&&(q.attempts.get(src)||0)<2))return;
    q.scheduled=true;
    const run=()=>{q.scheduled=false;pumpMissionImages();};
    if('requestIdleCallback' in window)window.requestIdleCallback(run,{timeout:1000});
    else window.setTimeout(run,50);
  }
  function pumpMissionImages(){
    const q=imagePreloadState;
    // Recompute from the latest state: queued artwork for passed checkpoints is dropped.
    // In-flight images are allowed to finish to avoid duplicate requests on rapid navigation.
    while(q.pending.size<2){
      const src=q.desired.find(src=>!q.done.has(src)&&!q.pending.has(src)&&(q.attempts.get(src)||0)<2);
      if(!src)break;
      q.attempts.set(src,(q.attempts.get(src)||0)+1);
      const img=new Image();
      q.pending.set(src,img);
      img.decoding='async';
      if('fetchPriority' in img)img.fetchPriority='low';
      let finished=false;
      const finish=ok=>{
        if(finished)return;
        finished=true;
        img.onload=img.onerror=null;
        q.pending.delete(src);
        if(ok){q.done.add(src);q.recent.push(img);if(q.recent.length>6)q.recent.shift();}
        scheduleMissionImagePump();
      };
      img.onload=()=>{
        if(typeof img.decode==='function')Promise.resolve().then(()=>img.decode()).then(()=>finish(true),()=>finish(true));
        else finish(true);
      };
      img.onerror=()=>finish(false);
      img.src=src;
    }
  }
  function warmMissionImages(backgroundAudio){
    const q=imagePreloadState;
    const start=()=>{q.ready=true;refreshMissionImagePreloads();};
    // Preserve the existing bounded initial BGM head start without changing music state.
    if(backgroundAudio&&backgroundAudio.readyState<3){
      let released=false;
      const release=()=>{
        if(released)return;
        released=true;clearTimeout(deadline);
        backgroundAudio.removeEventListener('canplay',release);
        backgroundAudio.removeEventListener('error',release);
        start();
      };
      const deadline=setTimeout(release,1500);
      backgroundAudio.addEventListener('canplay',release);
      backgroundAudio.addEventListener('error',release);
    }else start();
  }

  if(IS_ADMIN){renderAdmin();}
  else {
    const backgroundAudio=warmBackgroundMusic();
    if(state.onboarded) ensureOpeningMessage();
    if(!resumeLocationOnboardingRetry())render();
    if(state.onboarded&&state.mode==='live'&&state.gpsEnabled!==false) startGpsWatch();
    if(state.onboarded&&state.mode==='demo'){clearDemo();makeNoGpsCheckpointReady();render();}
    warmMissionImages(backgroundAudio);
  }
})();

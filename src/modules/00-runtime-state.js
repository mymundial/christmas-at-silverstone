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

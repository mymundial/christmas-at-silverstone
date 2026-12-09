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


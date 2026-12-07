  // One music channel for the whole guest experience. Add approved tracks here.
  // These radii never participate in checkpoint detection or mission unlocking.
  const MUSIC_LOCAL_TEST_RADIUS=120;
  const MUSIC_ROUTE_WIDTH=25;
  const MUSIC_ROUTE_BUFFER=10;
  const MUSIC_FADE_SECONDS=.25;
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
  let musicSource=null,musicGain=null,musicBuffer=null,musicStartedAt=0,musicOffset=0;
  let musicPausedId=null,musicPausedPosition=0;
  // Keep the background and most recently used installation decoded; avoid
  // retaining all eleven stereo PCM buffers on mobile devices.
  const musicBuffers=new Map(),musicLoads=new Map();
  // Measured decoded MP3 boundary silence (seconds). The decoder handles
  // encoder delay/padding; these bounds remove only residual silence.
  const MUSIC_LOOP_TRIM=Object.freeze({background:[.008,.010],entry:[.012,.020],velocity:[.008,0],aurora:[.029,0]});
  let musicCurrent=null,musicRequested=null,musicSwitchTimer=0,musicVersion=0;
  let musicBackgroundTime=0,musicZone=null;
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
    if(next===musicZone){musicCandidate=null;musicCandidateSince=0;musicCandidateHits=0;return;}
    if(next!==musicCandidate||!musicCandidateSince){musicCandidate=next;musicCandidateSince=now;musicCandidateHits=1;return;}
    musicCandidateHits++;
    if(musicCandidateHits>=2&&now-musicCandidateSince>=1200){
      musicZone=next;musicCandidate=null;musicCandidateSince=0;musicCandidateHits=0;syncMissionMusic();
    }
  }
  function resetInstallationMusicZone(){musicZone=null;musicCandidate=null;musicCandidateSince=0;musicCandidateHits=0;musicLastFixTimestamp=null;musicRouteFix=null;musicRoutePending=null;musicRouteFinished=false;}
  let musicPending=false,musicResumePending=null,musicRetryAfter=0,musicImmediatePending=false;
  function ensureMusicGraph(){
    const ctx=ensureAudio();if(!ctx)return null;
    if(!musicGain){musicGain=ctx.createGain();musicGain.gain.value=0;musicGain.connect(ctx.destination);
      ctx.addEventListener?.('statechange',()=>{if(ctx.state==='running'&&musicHasConsent())syncMissionMusic(true);});
    }
    return ctx;
  }
  function setMissionMusicGain(value,seconds=0){
    if(!musicGain||!audioCtx)return;
    const now=audioCtx.currentTime,g=musicGain.gain;
    let held=false;
    if(typeof g.cancelAndHoldAtTime==='function'){try{g.cancelAndHoldAtTime(now);held=true;}catch{}}
    if(!held){const previous=g.value;g.cancelScheduledValues(now);g.setValueAtTime(previous,now);}
    if(seconds>0)g.linearRampToValueAtTime(value,now+seconds);else g.setValueAtTime(value,now);
  }
  function musicIsPlaying(){return !!musicSource&&audioCtx?.state==='running';}
  function musicPosition(){
    if(!musicSource||!musicBuffer||!audioCtx)return 0;
    return (musicOffset+Math.max(0,audioCtx.currentTime-musicStartedAt))%musicBuffer.duration;
  }
  function stopMusicSource(){
    if(musicSource){try{musicSource.stop();}catch{}try{musicSource.disconnect();}catch{}musicSource=null;}
    musicBuffer=null;
  }
  function loadMissionMusicBuffer(id,ctx){
    if(musicBuffers.has(id))return Promise.resolve(musicBuffers.get(id));
    if(musicLoads.has(id))return musicLoads.get(id);
    const promise=fetch(MUSIC_TRACKS[id].src).then(response=>{
      if(!response.ok)throw new Error('Music HTTP '+response.status);
      return response.arrayBuffer();
    }).then(bytes=>ctx.decodeAudioData(bytes)).then(decoded=>{
      const trim=MUSIC_LOOP_TRIM[id]||[0,0],rate=decoded.sampleRate;
      const start=Math.round(trim[0]*rate),end=decoded.length-Math.round(trim[1]*rate);
      const buffer=ctx.createBuffer(decoded.numberOfChannels,end-start,rate);
      // A tiny endpoint correction removes waveform steps/clicks without
      // adding silence or fading the musical phrase. Preserve loop length.
      const edge=Math.min(Math.round(rate*.002),Math.floor(buffer.length/2));
      for(let channel=0;channel<buffer.numberOfChannels;channel++){
        const out=buffer.getChannelData(channel);out.set(decoded.getChannelData(channel).subarray(start,end));
        const midpoint=(out[0]+out[out.length-1])*.5;
        const first=midpoint-out[0],last=midpoint-out[out.length-1];
        for(let i=0;i<edge;i++){const weight=.5+.5*Math.cos(Math.PI*i/edge);out[i]+=first*weight;out[out.length-1-i]+=last*weight;}
      }
      musicBuffers.set(id,buffer);
      for(const key of musicBuffers.keys())if(key!=='background'&&key!==id&&key!==musicCurrent&&key!==musicRequested)musicBuffers.delete(key);
      return buffer;
    }).finally(()=>musicLoads.delete(id));
    musicLoads.set(id,promise);return promise;
  }
  function startMissionMusicBuffer(id,buffer,fadeSeconds,restart){
    const ctx=ensureMusicGraph();if(!ctx||ctx.state!=='running')throw new Error('Music context not running');
    if(musicCurrent==='background'&&musicSource)musicBackgroundTime=musicPosition();
    let position=restart?0:id===musicPausedId?musicPausedPosition:id==='background'?musicBackgroundTime:0;
    if(!restart&&musicCurrent===id&&musicSource)position=musicPosition();
    stopMusicSource();musicPausedId=null;
    musicCurrent=id;musicBuffer=buffer;musicOffset=position%buffer.duration;musicStartedAt=ctx.currentTime;
    const source=ctx.createBufferSource();source.buffer=buffer;source.loop=true;source.loopStart=0;source.loopEnd=buffer.duration;
    source.connect(musicGain);
    setMissionMusicGain(fadeSeconds===0?musicTargetVolume(id):0);
    try{source.start(0,musicOffset);}catch(err){source.disconnect();musicBuffer=null;throw err;}musicSource=source;source.onended=()=>{if(musicSource!==source)return;musicSource=null;musicBuffer=null;musicRequested=null;musicPending=false;if(musicHasConsent())syncMissionMusic(true);};setMissionMusicGain(musicTargetVolume(id),fadeSeconds);
    for(const key of musicBuffers.keys())if(key!=='background'&&key!==id)musicBuffers.delete(key);
  }
  function syncMissionMusic(retry=false,restartComet=false,immediate=false){
    const id=musicDesired();
    if(!id){
      if(musicRequested!==null||musicSource||musicSwitchTimer){
        clearTimeout(musicSwitchTimer);musicSwitchTimer=0;musicVersion++;musicRequested=null;musicPending=false;musicImmediatePending=false;
        if(musicSource){musicPausedId=musicCurrent;musicPausedPosition=musicPosition();if(musicCurrent==='background')musicBackgroundTime=musicPausedPosition;}
        stopMusicSource();setMissionMusicGain(0);
      }
      return;
    }
    if(immediate)musicImmediatePending=true;
    const ctx=ensureMusicGraph();if(!ctx)return;
    // A gesture must resume the context before async fetch/decode can start audio.
    // Do not mark a request as handled while the context is suspended.
    if(ctx.state!=='running'){
      if(!musicResumePending){
        try{const resume=ctx.resume();musicResumePending=Promise.resolve(resume).then(()=>{musicResumePending=null;if(ctx.state==='running')syncMissionMusic(true);},err=>{musicResumePending=null;console.warn('Mission music context unavailable',err);});}catch(err){musicResumePending=null;console.warn('Mission music context unavailable',err);}
      }
      return;
    }
    const restart=restartComet&&id==='comet';
    if(musicRequested===id&&!restart&&!immediate&&(musicPending||musicSwitchTimer||(musicCurrent===id&&musicIsPlaying())))return;
    if(!retry&&!immediate&&Date.now()<musicRetryAfter)return;
    const instant=musicImmediatePending||!musicSource;musicImmediatePending=false;
    clearTimeout(musicSwitchTimer);musicSwitchTimer=0;const token=++musicVersion;musicRequested=id;musicPending=true;
    if(musicCurrent===id&&musicIsPlaying()&&!restart){musicPending=false;setMissionMusicGain(musicTargetVolume(id),instant?0:MUSIC_FADE_SECONDS);return;}
    const failed=err=>{
      if(token!==musicVersion)return;
      musicPending=false;musicRequested=null;musicRetryAfter=Date.now()+1000;
      if(musicSource)setMissionMusicGain(musicTargetVolume(musicCurrent),MUSIC_FADE_SECONDS);
      console.warn('Mission music playback unavailable',err);
    };
    const ready=buffer=>{
      if(token!==musicVersion||musicDesired()!==id)return;
      const start=()=>{
        musicSwitchTimer=0;
        if(token!==musicVersion||musicDesired()!==id)return;
        try{startMissionMusicBuffer(id,buffer,instant?0:MUSIC_FADE_SECONDS,restart);musicPending=false;musicRetryAfter=0;}
        catch(err){failed(err);}
      };
      if(ctx.state!=='running'){failed(new Error('Music context suspended during loading'));return;}
      if(musicSource&&!instant){setMissionMusicGain(0,MUSIC_FADE_SECONDS);musicSwitchTimer=setTimeout(start,MUSIC_FADE_SECONDS*1000);}else start();
    };
    if(musicBuffers.has(id)){ready(musicBuffers.get(id));return;}
    loadMissionMusicBuffer(id,ctx).then(ready).catch(failed);
  }
  // Keep the music clock running throughout speech; overlapping owners retain ducking.
  function pauseMusicForNarrative(owner){
    const wasDucked=musicNarrativeLocks.size>0;
    musicNarrativeLocks.add(owner);
    syncMissionMusic();
    if(!wasDucked&&musicCurrent&&musicRequested===musicCurrent&&!musicSwitchTimer&&musicDesired())setMissionMusicGain(musicTargetVolume(musicCurrent),MUSIC_DUCK_SECONDS);
  }
  function resumeMusicAfterNarrative(owner){
    const removed=musicNarrativeLocks.delete(owner);
    syncMissionMusic();
    if(removed&&!musicNarrativeLocks.size&&musicCurrent&&musicRequested===musicCurrent&&!musicSwitchTimer&&musicDesired())setMissionMusicGain(musicTargetVolume(musicCurrent),MUSIC_RECOVERY_SECONDS);
  }
  function setLaplandPartyMusic(on){musicParty=on;if(musicCurrent==='lapland'&&musicRequested==='lapland')setMissionMusicGain(musicTargetVolume('lapland'),MUSIC_RECOVERY_SECONDS);}
  // Retry playback only on a genuine interaction or visibility recovery, never
  // by briefly playing an unrequested voice clip. This also handles refreshes.
  document.addEventListener('click',()=>{if(musicHasConsent())syncMissionMusic(true);},true);
  document.addEventListener('pointerup',()=>{if(musicHasConsent())syncMissionMusic(true);},true);
  document.addEventListener('visibilitychange',()=>{if(!document.hidden&&musicHasConsent())syncMissionMusic(true);});
  window.addEventListener('pageshow',()=>{if(musicHasConsent())syncMissionMusic(true);});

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


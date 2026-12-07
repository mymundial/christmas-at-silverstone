  // One music channel for the whole guest experience. Add approved tracks here.
  // These radii never participate in checkpoint detection or mission unlocking.
  const MUSIC_DEFAULT_RADIUS=120;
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
  // Preserve pre-Pass-1 Silverstone music centres until linear audio zones replace them.
  // Local test audio still uses its separate active GPS profile.
  const MUSIC_LEGACY_CENTRES=Object.freeze({
    velocity:Object.freeze({lat:52.07672858114103,lng:-1.0179463765923242}),
    spirit:Object.freeze({lat:52.07895798720806,lng:-1.0124059222979016}),
    escapade:Object.freeze({lat:52.07480005189975,lng:-1.0102119794664433}),
    comet:Object.freeze({lat:52.07247136741095,lng:-1.0099658493552224}),
    jingle:Object.freeze({lat:52.067475902465475,lng:-1.0132842109045421}),
    lando:Object.freeze({lat:52.06363909240851,lng:-1.017077251994755}),
    aurora:Object.freeze({lat:52.065488708771205,lng:-1.0204674536551839}),
    lapland:Object.freeze({lat:52.06828247188286,lng:-1.0234649670014986})
  });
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
    if(!musicHasConsent()||state.missionOpen==='elf-radio'||state.elfAudioOn)return null;
    if(state.mode!=='live'||state.gpsEnabled===false)return MUSIC_TRACKS[state.missionOpen]?state.missionOpen:'background';
    return musicZone&&MUSIC_TRACKS[musicZone]?musicZone:'background';
  }
  function updateInstallationMusicZone(fix){
    if(IS_ADMIN||state.mode!=='live'||state.gpsEnabled===false)return;
    if(!fix||!Number.isFinite(fix.lat)||!Number.isFinite(fix.lng)||!Number.isFinite(Number(fix.accuracy))||Number(fix.accuracy)>40)return;
    // A forced reprocessing of the last GPS reading is not a new fix.
    if(Number.isFinite(fix.timestamp)){if(fix.timestamp===musicLastFixTimestamp)return;musicLastFixTimestamp=fix.timestamp;}
    let nearest=null,nearestDistance=Infinity,insideCurrent=false;
    for(const cp of CHECKPOINTS){
      const track=MUSIC_TRACKS[cp.id];if(!track)continue;
      const cfg=activeConfig(cp);if(!cfg||cfg.geofence===false)continue;
      const centre=cfg.source==='MASTER'?(MUSIC_LEGACY_CENTRES[cp.id]||cfg):cfg;
      const d=distanceMetres(fix.lat,fix.lng,centre.lat,centre.lng);
      if(cp.id===musicZone&&d<=(track.exitRadius??MUSIC_DEFAULT_RADIUS))insideCurrent=true;
      if(d<=(track.entryRadius??MUSIC_DEFAULT_RADIUS)&&d<nearestDistance){nearest=cp.id;nearestDistance=d;}
    }
    const next=insideCurrent?musicZone:nearest;
    if(next===musicZone){musicCandidate=null;musicCandidateSince=0;musicCandidateHits=0;return;}
    const now=Date.now();
    if(next!==musicCandidate||!musicCandidateSince){musicCandidate=next;musicCandidateSince=now;musicCandidateHits=1;return;}
    musicCandidateHits++;
    if(musicCandidateHits>=2&&now-musicCandidateSince>=1200){
      musicZone=next;musicCandidate=null;musicCandidateSince=0;musicCandidateHits=0;syncMissionMusic();
    }
  }
  function resetInstallationMusicZone(){musicZone=null;musicCandidate=null;musicCandidateSince=0;musicCandidateHits=0;musicLastFixTimestamp=null;}
  function ensureMusicGraph(){
    const ctx=ensureAudio();if(!ctx)return null;
    if(!musicGain){musicGain=ctx.createGain();musicGain.gain.value=0;musicGain.connect(ctx.destination);}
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
    const ctx=ensureMusicGraph();if(!ctx)return;
    if(musicCurrent==='background'&&musicSource)musicBackgroundTime=musicPosition();
    let position=restart?0:id===musicPausedId?musicPausedPosition:id==='background'?musicBackgroundTime:0;
    if(!restart&&musicCurrent===id&&musicSource)position=musicPosition();
    stopMusicSource();musicPausedId=null;
    musicCurrent=id;musicBuffer=buffer;musicOffset=position%buffer.duration;musicStartedAt=ctx.currentTime;
    const source=ctx.createBufferSource();source.buffer=buffer;source.loop=true;source.loopStart=0;source.loopEnd=buffer.duration;
    source.connect(musicGain);musicSource=source;
    setMissionMusicGain(fadeSeconds===0?musicTargetVolume(id):0);
    source.start(0,musicOffset);setMissionMusicGain(musicTargetVolume(id),fadeSeconds);
    for(const key of musicBuffers.keys())if(key!=='background'&&key!==id)musicBuffers.delete(key);
  }
  function syncMissionMusic(retry=false,restartComet=false,immediate=false){
    const id=musicDesired();
    if(!id){
      if(musicRequested!==null||musicSource||musicSwitchTimer){
        clearTimeout(musicSwitchTimer);musicSwitchTimer=0;musicVersion++;musicRequested=null;
        if(musicSource){musicPausedId=musicCurrent;musicPausedPosition=musicPosition();if(musicCurrent==='background')musicBackgroundTime=musicPausedPosition;}
        stopMusicSource();setMissionMusicGain(0);
      }
      return;
    }
    const ctx=ensureMusicGraph();if(!ctx)return;
    const restart=restartComet&&id==='comet';
    if(musicRequested===id&&!restart&&!immediate)return;
    clearTimeout(musicSwitchTimer);musicSwitchTimer=0;const token=++musicVersion;musicRequested=id;
    if(musicCurrent===id&&musicSource&&!restart){setMissionMusicGain(musicTargetVolume(id),immediate?0:MUSIC_FADE_SECONDS);return;}
    const ready=buffer=>{
      if(token!==musicVersion||musicDesired()!==id)return;
      const start=()=>{musicSwitchTimer=0;if(token===musicVersion&&musicDesired()===id)startMissionMusicBuffer(id,buffer,immediate?0:MUSIC_FADE_SECONDS,restart);};
      // Wait for decoding before fading the outgoing track, so a network
      // delay cannot introduce a silent interval between soundtracks.
      if(musicSource&&!immediate&&ctx.state==='running'){setMissionMusicGain(0,MUSIC_FADE_SECONDS);musicSwitchTimer=setTimeout(start,MUSIC_FADE_SECONDS*1000);}else start();
    };
    if(musicBuffers.has(id)){ready(musicBuffers.get(id));return;}
    loadMissionMusicBuffer(id,ctx).then(ready).catch(err=>{
      if(token===musicVersion){musicRequested=null;if(musicSource)setMissionMusicGain(musicTargetVolume(musicCurrent),MUSIC_FADE_SECONDS);console.warn('Mission music buffer unavailable',err);}
    });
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


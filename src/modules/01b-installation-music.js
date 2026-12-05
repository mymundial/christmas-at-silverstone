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
  let musicElement=null,musicGain=null,musicGraphFailed=false;
  let musicCurrent=null,musicRequested=null,musicSwitchTimer=0,musicVersion=0;
  let musicPlayPending=false,musicBackgroundTime=0,musicZone=null;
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
      const d=distanceMetres(fix.lat,fix.lng,cfg.lat,cfg.lng);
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
  function ensureMusicElement(){
    if(!musicElement){musicElement=new Audio();musicElement.preload='auto';musicElement.loop=true;}
    if(!musicGain&&!musicGraphFailed){
      try{
        const ctx=ensureAudio();if(ctx){
          const source=ctx.createMediaElementSource(musicElement);
          musicGain=ctx.createGain();musicGain.gain.value=0;
          source.connect(musicGain).connect(ctx.destination);musicElement.volume=1;
        }
      }catch(err){musicGraphFailed=true;console.warn('Mission music gain unavailable',err);}
    }
    return musicElement;
  }
  function setMissionMusicGain(value,seconds=0){
    if(!musicElement)return;
    if(musicGain&&audioCtx){
      const now=audioCtx.currentTime,g=musicGain.gain;
      let held=false;
      if(typeof g.cancelAndHoldAtTime==='function'){try{g.cancelAndHoldAtTime(now);held=true;}catch{}}
      if(!held){const previous=g.value;g.cancelScheduledValues(now);g.setValueAtTime(previous,now);}
      if(seconds>0)g.linearRampToValueAtTime(value,now+seconds);else g.setValueAtTime(value,now);
    }else{try{musicElement.volume=value;}catch{}}
  }
  function playMissionMusicElement(fadeSeconds=MUSIC_FADE_SECONDS){
    if(!musicElement||musicPlayPending||!musicElement.paused||!musicRequested||musicCurrent!==musicRequested)return;
    const token=musicVersion;
    try{
      musicPlayPending=true;
      const play=musicElement.play();
      Promise.resolve(play).then(()=>{
        if(token!==musicVersion)return;
        musicPlayPending=false;
        if(musicRequested!==musicCurrent||!musicDesired()){musicElement.pause();return;}
        setMissionMusicGain(musicTargetVolume(musicCurrent),fadeSeconds);
      },err=>{if(token===musicVersion){musicPlayPending=false;console.warn('Mission music playback blocked',err);}});
    }catch(err){musicPlayPending=false;console.warn('Mission music playback blocked',err);}
  }
  function switchMissionMusic(id,restart=false,fadeSeconds=MUSIC_FADE_SECONDS){
    const el=ensureMusicElement();
    clearTimeout(musicSwitchTimer);musicSwitchTimer=0;musicVersion++;musicPlayPending=false;
    if(musicCurrent!==id){
      if(musicCurrent==='background'&&Number.isFinite(el.currentTime))musicBackgroundTime=el.currentTime;
      el.pause();setMissionMusicGain(0);musicCurrent=id;el.src=MUSIC_TRACKS[id].src;el.loop=true;
      const position=id==='background'?musicBackgroundTime:0;
      try{el.currentTime=position;}catch{}
    }else if(restart){try{el.currentTime=0;}catch{}}
    musicRequested=id;
    if(el.paused){setMissionMusicGain(fadeSeconds===0?musicTargetVolume(id):0);playMissionMusicElement(fadeSeconds);}
    else setMissionMusicGain(musicTargetVolume(id),fadeSeconds);
  }
  function syncMissionMusic(retry=false,restartComet=false,immediate=false){
    const id=musicDesired();
    if(!id){
      if(musicSwitchTimer||musicRequested!==null||musicElement&&!musicElement.paused){
        clearTimeout(musicSwitchTimer);musicSwitchTimer=0;musicVersion++;musicPlayPending=false;musicRequested=null;
        if(musicElement){musicElement.pause();setMissionMusicGain(0);}
      }
      return;
    }
    if(retry){try{ensureAudio();}catch{}}
    if(immediate){switchMissionMusic(id,false,0);return;}
    if(restartComet&&id==='comet'){switchMissionMusic(id,true);return;}
    if(musicRequested===id){
      if(retry&&!musicSwitchTimer)playMissionMusicElement();
      return;
    }
    clearTimeout(musicSwitchTimer);musicSwitchTimer=0;musicVersion++;musicPlayPending=false;musicRequested=id;
    if(musicCurrent===id){playMissionMusicElement();setMissionMusicGain(musicTargetVolume(id),MUSIC_FADE_SECONDS);return;}
    // One element, sequential fades (250ms out + 250ms in). If no gain
    // graph is available, switch immediately rather than rely on iOS volume.
    if(musicElement&&!musicElement.paused&&musicGain&&audioCtx?.state==='running'){
      setMissionMusicGain(0,MUSIC_FADE_SECONDS);
      const token=musicVersion;
      musicSwitchTimer=setTimeout(()=>{musicSwitchTimer=0;if(token===musicVersion&&musicDesired()===id)switchMissionMusic(id);},MUSIC_FADE_SECONDS*1000);
    }else switchMissionMusic(id);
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


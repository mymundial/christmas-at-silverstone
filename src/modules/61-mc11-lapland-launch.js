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

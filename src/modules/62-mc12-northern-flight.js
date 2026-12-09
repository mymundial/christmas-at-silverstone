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


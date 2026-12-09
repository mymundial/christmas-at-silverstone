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

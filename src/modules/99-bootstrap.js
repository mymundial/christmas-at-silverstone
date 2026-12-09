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

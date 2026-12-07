  // Warm all referenced guest artwork during onboarding, without blocking render or audio.
  // Keep the retired service worker retired; use the browser's ordinary image cache.
  const missionImagePreloads = [
    "./assets/brand/christmas-at-silverstone-master-light.svg",
    "./assets/mission-briefing-santa.webp",
    "./assets/location-circuit-official-guide.webp",
    "./assets/north-pole-flag-brand.webp",
    "./assets/mission-audio-bell.webp",
    "./assets/sleigh-stage-1.webp",
    "./assets/radar-bezel.webp",
    "./assets/f1-circuit.svg",
    "./assets/f1-circuit-red-keyline.svg",
    "./assets/pit-crew-santa-helmet-guide.png",
    "./assets/nav-sleigh.svg",
    "./assets/checkmark-icon.svg",
    "./assets/silverstone-s-mark.webp",
    "./assets/mission-briefing-icon.svg",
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
    "./assets/audi-rings-2026.webp",
    "./assets/aurora-ring-active.webp",
    "./assets/aurora-ring-inner.webp",
    "./assets/aurora-ring-middle.webp",
    "./assets/aurora-ring-outer.webp",
    "./assets/aurora-sky.webp",
    "./assets/care-bears-logo.png",
    "./assets/care-bears-snowflake-1.webp",
    "./assets/care-bears-snowflake-2.webp",
    "./assets/care-bears-snowflake-3.webp",
    "./assets/care-bears-snowflake-4.webp",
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
    "./assets/power-car.webp",
    "./assets/power-grass.webp",
    "./assets/power-road.webp",
    "./assets/power-sky.webp",
    "./assets/reindeer-racing-line-f1-up.webp",
    "./assets/relay-receiver-hi-spec-green.svg",
    "./assets/relay-receiver-hi-spec.svg",
    "./assets/relay-transmitter-icon.svg",
    "./assets/sleigh-stage-2.webp",
    "./assets/sleigh-stage-3.webp",
    "./assets/sleigh-stage-4.webp",
    "./assets/sleigh-stage-5.webp",
    "./assets/escapade-logo.png?v=1",
    "./assets/lando-gantry.webp",
    "./assets/disco-ball-sprite.webp",
    "./assets/las-vegas-logo-white.svg",
    "./assets/north-star-brand-guide.webp",
    "./assets/brand/christmas-at-silverstone-compact-dark.svg",
    "./assets/brand/christmas-at-silverstone-compact-light.svg",
    "./assets/brand/christmas-at-silverstone-master-dark.svg",
    "./assets/brand/christmas-at-silverstone-secondary-dark.svg",
    "./assets/brand/christmas-at-silverstone-secondary-light.svg",
    "./assets/hi-spec-design.svg",
    "./assets/video-play-triangle-white.svg",
    "./assets/video-play-white.svg",
    "./assets/video-play.svg",
  ];
  function warmMissionImages(backgroundAudio){
    const queue=missionImagePreloads.map(src=>({src,attempt:0}));
    const pending=new Set();
    const recent=[]; // Bound retained Image objects; decoded images can be large on mobile.
    const maxConcurrent=2;
    function schedule(){
      if('requestIdleCallback' in window) window.requestIdleCallback(pump,{timeout:1000});
      else window.setTimeout(pump,50);
    }
    function pump(){
      while(queue.length&&pending.size<maxConcurrent){
        const job=queue.shift();
        const img=new Image();
        pending.add(img);
        img.decoding='async';
        // First onboarding assets have explicit high-priority HTML preloads.
        if('fetchPriority' in img) img.fetchPriority='low';
        let finished=false;
        const finish=ok=>{
          if(finished)return;
          finished=true;
          img.onload=img.onerror=null;
          pending.delete(img);
          if(ok){
            recent.push(img);
            if(recent.length>6)recent.shift();
          }else if(job.attempt===0){
            queue.push({src:job.src,attempt:1});
          }
          if(queue.length)schedule();
        };
        img.onload=()=>{
          // Decode if available; a decode failure must not stall remaining downloads.
          if(typeof img.decode==='function'){
            Promise.resolve().then(()=>img.decode()).then(()=>finish(true),()=>finish(true));
          }else finish(true);
        };
        img.onerror=()=>finish(false);
        img.src=job.src;
      }
    }
    // Give BGM initial buffering a head start, without waiting indefinitely
    // on mobile browsers that ignore audio preload before interaction.
    if(backgroundAudio&&backgroundAudio.readyState<3){
      let released=false;
      const release=()=>{
        if(released)return;
        released=true;clearTimeout(deadline);
        backgroundAudio.removeEventListener('canplay',release);
        backgroundAudio.removeEventListener('error',release);
        schedule();
      };
      const deadline=setTimeout(release,1500);
      backgroundAudio.addEventListener('canplay',release);
      backgroundAudio.addEventListener('error',release);
    }else schedule();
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

  function startGpsWatch(){
    if(state.gpsEnabled===false||gpsWatchId!==null||!navigator.geolocation) return;
    gpsWatchId=navigator.geolocation.watchPosition(pos=>processGps(normalisePosition(pos)),err=>{
      if(err.code===1){stopGpsWatch();state.gpsEnabled=false;resetInstallationMusicZone();syncMissionMusic();}
      state.gpsCondition=err.code===1?'DENIED':'WAITING';save();updateRadarLive();
    },{enableHighAccuracy:true,maximumAge:1000,timeout:15000});
  }
  function normalisePosition(pos){return {lat:pos.coords.latitude,lng:pos.coords.longitude,accuracy:pos.coords.accuracy,timestamp:pos.timestamp||Date.now()};}
  function stopGpsWatch(){
    if(gpsWatchId!==null&&navigator.geolocation){try{navigator.geolocation.clearWatch(gpsWatchId);}catch{}}
    gpsWatchId=null;
  }
  function disableGpsSetting(){
    stopGpsWatch();
    resetGameplayRouteEvidence();
    lastGps=null;
    resetInstallationMusicZone();
    resetGeofenceRuntime();
    state={...state,gpsEnabled:false,gpsCondition:'OFF',gpsAccuracy:null,targetVisible:false,targetInRange:false,distance:null};
    save();render();toast('GPS location off.');
  }
  function enableGpsSetting(){
    if(!navigator.geolocation){toast('Location services are unavailable on this device.');return;}
    state.gpsEnabled=true;state.gpsCondition='WAITING';save();render();
    navigator.geolocation.getCurrentPosition(pos=>{
      clearDemo();
      resetInstallationMusicZone();
      state={...state,mode:'live',gpsEnabled:true,gpsAccuracy:pos.coords.accuracy,gpsCondition:gpsCondition(pos.coords.accuracy),targetVisible:false,targetInRange:false,distance:null};
      save();render();startGpsWatch();processGps(normalisePosition(pos),true);toast('GPS location on.');
    },err=>{
      state.gpsEnabled=false;state.gpsCondition=err.code===1?'DENIED':'OFF';save();render();toast(err.code===1?'Location permission was denied.':'Unable to enable GPS location.');
    },{enableHighAccuracy:true,timeout:10000,maximumAge:0});
  }
  function toggleGpsSetting(){
    const gpsOn=state.mode==='live'&&state.gpsEnabled!==false;
    if(gpsOn) disableGpsSetting(); else enableGpsSetting();
  }
  // Accumulate the next target's GPS evidence while the current activation
  // is still open. Transfer it when normal route progression hands off.
  function trackUpcomingActivation(cp,nextCfg,fix,now,reliable){
    if(!nextCfg||nextCfg.geofence===false)return;
    if(!state.missionOpen&&upcomingActivationEvidence?.from!==cp.id)return;
    if(upcomingActivationEvidence?.from!==cp.id||upcomingActivationEvidence?.id!==nextCfg.id){
      upcomingActivationEvidence={from:cp.id,id:nextCfg.id,hits:0,since:null,confirmed:false};
    }
    const evidence=upcomingActivationEvidence;
    if(evidence.confirmed)return;
    const distance=distanceMetres(fix.lat,fix.lng,nextCfg.lat,nextCfg.lng);
    if(reliable&&distance<=nextCfg.activationRadius){
      if(evidence.since===null)evidence.since=now;
      evidence.hits++;
      evidence.confirmed=evidence.hits>=ACTIVATION_HITS_REQUIRED&&now-evidence.since>=ACTIVATION_DWELL_MS;
    }else{evidence.hits=0;evidence.since=null;}
  }
  function restoreUpcomingActivationEvidence(evidence){
    if(state.mode!=='live'||state.gpsEnabled===false||!evidence||current()?.id!==evidence.id)return;
    activationHits=evidence.hits;activationSince=evidence.since;
    if(evidence.confirmed){
      inRangeLatched=true;state.targetVisible=true;state.targetInRange=true;
      unlockMission(evidence.id);
    }
  }
  function recheckCurrentGps(){
    if(state.mode==='live'&&state.gpsEnabled!==false&&lastGps)processGps(lastGps,true,true);
  }
  // Master-route navigation is independent of audio and of mission activation.
  // The local test and No GPS profiles retain their existing progression rules.
  let gameplayRouteGeometry=null,gameplayRoutePending=null,gameplayRouteAnchor=null;
  function masterGpsRoute(){return state.mode==='live'&&!localTestEnabled;}
  function circuitNavigationActive(){return state.completed.includes('entry')||(masterGpsRoute()&&state.routeIndex>ROUTE_START_INDEX);}
  function gameplayRoute(){
    if(gameplayRouteGeometry)return gameplayRouteGeometry;
    // Reuse the surveyed start/end coordinates, not the music controller's state.
    const origin=projectGeoToRoute(...MUSIC_ROUTE_POINTS[0][1]).distance;
    const finish=forwardRouteDistance(origin,projectGeoToRoute(...MUSIC_ROUTE_POINTS[MUSIC_ROUTE_POINTS.length-1][2]).distance);
    const checkpoints=CHECKPOINTS.map(cp=>isRouteCheckpoint(cp)?forwardRouteDistance(origin,projectGeoToRoute(cp.lat,cp.lng).distance):null);
    return gameplayRouteGeometry={origin,finish,checkpoints};
  }
  function gameplayRoutePosition(fix){
    const accuracy=Number(fix.accuracy);
    if(!Number.isFinite(accuracy)||accuracy<0||accuracy>NEXT_PASS_ACCURACY_MAX)return null;
    const route=gameplayRoute(),q=geoToCircuitMeters(fix.lat,fix.lng);
    const candidates=[];
    for(const seg of SILVERSTONE_ROUTE_SEGMENTS){
      const vx=seg.b.x-seg.a.x,vy=seg.b.y-seg.a.y,len2=vx*vx+vy*vy;
      const t=len2?Math.max(0,Math.min(1,((q.x-seg.a.x)*vx+(q.y-seg.a.y)*vy)/len2)):0;
      const off=Math.hypot(q.x-seg.a.x-vx*t,q.y-seg.a.y-vy*t);
      if(off<=MUSIC_ROUTE_WIDTH+accuracy)candidates.push({off,d:forwardRouteDistance(route.origin,seg.start+seg.length*t)});
    }
    candidates.sort((a,b)=>a.off-b.off);
    const best=candidates[0];
    if(!best||best.off>MUSIC_ROUTE_WIDTH)return null;
    // Do not choose between physically close but route-distant sections when
    // both lie within the GPS uncertainty. Neighbouring segments at corners
    // are not competing lap sections.
    if(candidates.some(c=>Math.min(forwardRouteDistance(best.d,c.d),forwardRouteDistance(c.d,best.d))>100&&c.off<=best.off+accuracy))return null;
    // The section after the surveyed finish leads back towards Circuit Link.
    // A new session there is treated as approaching the start, not finishing.
    if(best.d>=route.finish&&state.routeIndex===ROUTE_START_INDEX)return {d:best.d-SILVERSTONE_ROUTE_LENGTH,index:ROUTE_START_INDEX};
    let index=ROUTE_START_INDEX;
    while(index<CHECKPOINTS.length){
      const cp=CHECKPOINTS[index];
      // Passing a centre point is not enough: retain the current activation
      // until its existing radius is clearly behind the fix (with uncertainty).
      if(best.d<=route.checkpoints[index]+cp.activationRadius+accuracy||distanceMetres(fix.lat,fix.lng,cp.lat,cp.lng)<=cp.activationRadius)break;
      index=nextRouteIndex(index);
    }
    return {d:best.d,index};
  }
  function resetGameplayRouteEvidence(){gameplayRoutePending=null;gameplayRouteAnchor=null;}
  function recoverGameplayRoute(fix,now){
    if(!masterGpsRoute()){resetGameplayRouteEvidence();return false;}
    const stamp=Number(fix.timestamp);
    if(!Number.isFinite(stamp)||stamp>now+1000||now-stamp>15000){gameplayRoutePending=null;return false;}
    if(gameplayRouteAnchor&&stamp<=gameplayRouteAnchor.stamp||gameplayRoutePending&&stamp<=gameplayRoutePending.stamp)return false;
    const pos=gameplayRoutePosition(fix);
    if(!pos){gameplayRoutePending=null;return false;}
    const anchor=gameplayRouteAnchor;
    const elapsed=anchor?(stamp-anchor.stamp)/1000:Infinity;
    const jump=anchor&&elapsed<15&&(pos.d-anchor.d < -35||pos.d-anchor.d>Math.max(75,elapsed*20+35));
    const idx=normaliseProgressRouteIndex(pos.index,state.completed);
    if(idx<=state.routeIndex){
      gameplayRoutePending=null;
      if(!jump)gameplayRouteAnchor={d:pos.d,stamp};
      return false;
    }
    const pending=gameplayRoutePending;
    if(!pending||stamp-pending.stamp>15000||pos.d-pending.d< -35||pos.d-pending.d>Math.max(75,(stamp-pending.stamp)/1000*20+35)){
      gameplayRoutePending={d:pos.d,first:pos.d,stamp,since:stamp,hits:1,index:idx};return false;
    }
    pending.d=pos.d;pending.stamp=stamp;pending.hits++;pending.index=Math.min(pending.index,idx);
    // A sudden distant jump needs sustained forward movement before accepting
    // a new section; ordinary late entry needs two fresh fixes and normal dwell.
    if(pending.hits<2||stamp-pending.since<NEXT_PASS_DWELL_MS||(jump&&(pending.hits<3||stamp-pending.since<4000||pos.d-pending.first<10)))return false;
    const target=normaliseProgressRouteIndex(pending.index,state.completed);
    gameplayRoutePending=null;gameplayRouteAnchor={d:pos.d,stamp};
    if(target<=state.routeIndex)return false;
    const available=new Set(state.available);
    for(let i=state.routeIndex;i<target;i=nextRouteIndex(i)){
      const cp=CHECKPOINTS[i];if(cp?.playable&&!state.completed.includes(cp.id))available.add(cp.id);
    }
    const nextEvidence=upcomingActivationEvidence;
    state.routeIndex=target;state.available=[...available];
    state.targetVisible=false;state.targetInRange=false;state.distance=null;
    resetGeofenceRuntime();
    restoreUpcomingActivationEvidence(nextEvidence);
    save();
    return true;
  }
  function processGps(fix,force=false,recheckOnly=false){
    if(!fix||!Number.isFinite(fix.lat)||!Number.isFinite(fix.lng)) return;
    lastGps=fix;
    state.gpsAccuracy=fix.accuracy;state.gpsCondition=gpsCondition(fix.accuracy);
    if(IS_ADMIN){updateAdminGps();return;}
    if(!recheckOnly)updateInstallationMusicZone(fix);
    if(!state.onboarded||state.mode!=='live'||state.gpsEnabled===false){save();return;}
    const routeRecovered=!recheckOnly&&recoverGameplayRoute(fix,Date.now());
    if(routeRecovered&&!state.missionOpen&&state.nav==='missions'&&document.querySelector('.missions-log')){renderNavShell();bindGlobal();}
    // Track checkpoints throughout gameplay and completion/changeover screens.
    // updateRadarLive already avoids touching the open mission DOM.
    const cp=current();
    if(!cp){state.targetVisible=false;state.targetInRange=false;state.distance=null;save();updateRadarLive();return;}
    const cfg=activeConfig(cp);
    const d=distanceMetres(fix.lat,fix.lng,cfg.lat,cfg.lng);
    const bearing=bearingDegrees(fix.lat,fix.lng,cfg.lat,cfg.lng);
    state.distance=d;state.bearing=bearing;
    const now=Date.now();
    const accuracy=Number(fix.accuracy);
    const reliable=Number.isFinite(accuracy)&&accuracy<=ACTIVATION_ACCURACY_MAX;
    const passReliable=Number.isFinite(accuracy)&&accuracy<=PASS_ACCURACY_MAX;
    const detectable=Number.isFinite(accuracy)&&accuracy<=DETECTION_ACCURACY_MAX&&d<=cfg.detectionRadius;
    const exitRadius=(cfg.activationRadius||30);
    const nextCp=nextRouteCheckpoint(state.routeIndex);
    const nextCfg=activeConfig(nextCp);
    const nextDistance=nextCfg&&nextCfg.geofence!==false?distanceMetres(fix.lat,fix.lng,nextCfg.lat,nextCfg.lng):Infinity;

    if(recheckOnly){
      // A navigation refresh is not another qualifying GPS observation. Keep
      // the confirmed latch, but never advance hit counters or dwell timers.
      const ready=state.available.includes(cp.id);
      state.targetInRange=inRangeLatched||(ready&&cp.type==='activation'&&!masterGpsRoute());
      state.targetVisible=state.targetInRange||detectable||(cp.type!=='activation'&&circuitNavigationActive());
      if(state.targetInRange&&cp.type!=='activation')inRangeLatched=true;
      save();updateRadarLive();return;
    }
    trackUpcomingActivation(cp,nextCfg,fix,now,reliable);

    // Passing because the following checkpoint is nearby is intentionally much
    // stricter than ordinary detection. This avoids overlapping detection zones
    // skipping a mission: the next checkpoint must be close to its activation
    // zone, the current checkpoint must clearly be behind us, and the evidence
    // must persist across multiple good fixes.
    const nextPassRadius=nextCfg?(nextCfg.activationRadius||30)+20:0;
    const strongNextEvidence=Boolean(
      nextCfg&&
      Number.isFinite(accuracy)&&accuracy<=NEXT_PASS_ACCURACY_MAX&&
      nextDistance<=nextPassRadius&&
      d>exitRadius+15
    );
    if(strongNextEvidence){
      if(!nextPassSince) nextPassSince=now;
    } else nextPassSince=null;
    const nextPassConfirmed=Boolean(nextPassSince&&now-nextPassSince>=NEXT_PASS_DWELL_MS);

    const registerActivationFix=()=>{
      if(reliable&&d<=cfg.activationRadius){
        if(!activationSince) activationSince=now;
        activationHits++;
        return activationHits>=ACTIVATION_HITS_REQUIRED&&now-activationSince>=ACTIVATION_DWELL_MS;
      }
      activationHits=0;activationSince=null;
      return false;
    };

    if(cp.type==='activation'&&!masterGpsRoute()){
      // Preserve the existing local test profile's entry behaviour.
      const activationConfirmed=registerActivationFix();
      const wasAvailable=state.available.includes(cp.id);
      if(activationConfirmed||nextPassConfirmed) unlockMission(cp.id);
      const ready=state.available.includes(cp.id);
      state.targetVisible=detectable||ready;state.targetInRange=ready;
      if(ready&&!wasAvailable&&!state.missionOpen){ping(700,.08,.04);haptic(30);}
      save();updateRadarLive();
      return;
    }

    if(!inRangeLatched){
      // Once Circuit Link has been completed the circuit itself becomes the
      // navigation environment, so the current/next checkpoint remains visible
      // even when it is outside the old proximity-only detection radius.
      state.targetVisible=circuitNavigationActive()?true:detectable;

      // `available` is persisted when a checkpoint has already been entered.
      // This lets a refresh recover the same leave-without-completing behaviour:
      // once a reliable fix confirms the guest is outside that activation radius,
      // navigation can hand off to the next checkpoint without forcing re-entry.
      if(state.available.includes(cp.id)&&passReliable&&d>exitRadius){
        state.targetInRange=false;
        if(!outsideSince) outsideSince=now;
        if(now-outsideSince>=PASS_DWELL_MS){passCurrentCheckpoint('left unlocked activation');recheckCurrentGps();return;}
      } else {
        outsideSince=null;
        if(registerActivationFix()){
          inRangeLatched=true;state.targetVisible=true;state.targetInRange=true;unlockMission(cp.id);
          if(!state.missionOpen){ping(700,.08,.04);haptic(30);}
        }
      }
    } else {
      state.targetVisible=true;state.targetInRange=true;
      // Do not advance a checkpoint on a weak GPS fix. The guest must remain
      // outside the exit radius with a reasonably accurate fix for the full
      // dwell period before the route moves on.
      if(passReliable&&d>exitRadius){
        if(!outsideSince) outsideSince=now;
        if(now-outsideSince>=PASS_DWELL_MS){passCurrentCheckpoint('exit radius');recheckCurrentGps();return;}
      } else outsideSince=null;
    }

    if(nextPassConfirmed&&!state.targetInRange){
      passCurrentCheckpoint('next checkpoint confirmed');
      recheckCurrentGps();
      return;
    }
    save();updateRadarLive();
  }

  function activeRadarGeoPosition(){
    if(state.mode==='demo'){
      if(demoTrackPosition&&Number.isFinite(demoTrackPosition.lat)&&Number.isFinite(demoTrackPosition.lng)) return demoTrackPosition;
      const restored=restoreDemoCircuitPosition();
      if(restored) return restored;
      return null;
    }
    if(lastGps&&Number.isFinite(lastGps.lat)&&Number.isFinite(lastGps.lng)) return lastGps;
    return null;
  }
  function activeRadarCircuitGeoPosition(){
    const fix=activeRadarGeoPosition();
    if(!fix) return null;
    if(state.mode==='live'&&localTestEnabled){
      const virtual=localTestVirtualProjection(fix.lat,fix.lng);
      if(virtual) return virtual;
    }
    return fix;
  }
  function circuitRadarTargetPoint(cp,cfg){
    if(!cp||!cfg) return null;
    if(state.mode==='live'&&localTestEnabled&&localTestRouteStatus().ready){
      // Local coordinates drive geofences, but the visible target remains at the
      // equivalent Silverstone checkpoint so the village walk rehearses the
      // actual circuit journey without feeding local lat/lng into the affine map.
      return geoToCircuitPoint(cp.lat,cp.lng);
    }
    return geoToCircuitPoint(cfg.lat,cfg.lng);
  }

  function primeCurrentCircuitTarget(){
    if(!circuitNavigationActive()) return false;
    const cp=current();
    const cfg=activeConfig(cp);
    if(!cp||!cfg) return false;
    const fix=activeRadarGeoPosition();
    if(!fix) return false;

    let distance=distanceMetres(fix.lat,fix.lng,cfg.lat,cfg.lng);
    if(state.mode==='demo'){
      const fromDistance=Number.isFinite(demoTrackDistance)
        ? normaliseRouteDistance(demoTrackDistance)
        : projectGeoToRoute(fix.lat,fix.lng)?.distance;
      const targetProjection=projectGeoToRoute(cfg.lat,cfg.lng);
      if(Number.isFinite(fromDistance)&&targetProjection) distance=forwardRouteDistance(fromDistance,targetProjection.distance);
    }

    state.targetVisible=true;
    state.targetInRange=false;
    state.distance=distance;
    state.bearing=bearingDegrees(fix.lat,fix.lng,cfg.lat,cfg.lng);
    return true;
  }
  function updateCircuitRadar(cp,cfg){
    const map=document.getElementById('trackRadarMap');
    const art=document.getElementById('trackRadarArt');
    const target=document.getElementById('trackRadarTarget');
    if(!map||!art) return;
    const fix=activeRadarCircuitGeoPosition();
    if(!fix){map.classList.add('waiting');if(target)target.classList.add('hidden');return;}
    const userPoint=geoToCircuitPoint(fix.lat,fix.lng);
    if(!userPoint){map.classList.add('waiting');if(target)target.classList.add('hidden');return;}
    // Keep the user fixed at 50/50 while the original circuit SVG moves below
    // them. Position the artwork completely before revealing the layer so a
    // refresh can never paint the SVG at its uninitialised 0/0 browser default.
    const zoom=CIRCUIT_RADAR_ZOOM;
    const unitPct=zoom*100/CIRCUIT_GEOREFERENCE.viewBoxWidth;
    art.style.left=`calc(50% - ${userPoint.x*unitPct}%)`;
    art.style.top=`calc(50% - ${userPoint.y*unitPct}%)`;
    if(target&&cp&&cfg){
      const targetPoint=circuitRadarTargetPoint(cp,cfg);
      if(targetPoint){
        target.style.left=`calc(50% + ${(targetPoint.x-userPoint.x)*unitPct}%)`;
        target.style.top=`calc(50% + ${(targetPoint.y-userPoint.y)*unitPct}%)`;
        target.classList.toggle('hidden',!state.targetVisible);
      }else target.classList.add('hidden');
    }
    map.classList.remove('waiting');
  }

  function updateRadarLive(){
    refreshMissionImagePreloads();
    if(IS_ADMIN||state.nav!=='radar'||state.missionOpen) return;
    updateCommsBadge();
    const cp=current(); const cfg=activeConfig(cp);
    const gpsValue=document.querySelector('.status-cell:first-child .status-value');
    if(gpsValue){const condition=state.mode==='demo'?'OFF':state.gpsCondition;gpsValue.textContent=condition;gpsValue.className=`status-value gps-${condition.toLowerCase()}`;}
    const sleighValue=document.querySelector('.status-cell:nth-child(2) .status-value'); if(sleighValue)sleighValue.textContent=`${recovery()}%`;
    const checkpointValue=document.querySelector('.status-cell:last-child .status-value');
    if(checkpointValue){const d=distanceToActivation(cp,state.distance);checkpointValue.textContent=!cp?'–':state.mode==='demo'?'READY':state.targetVisible&&Number.isFinite(d)?`${Math.round(d)} M`:'SCANNING';}
    const target=document.querySelector('.target-dot');
    const finalCircuitOverview=state.completed.includes('northern');
    const localVirtualCircuitMode=state.mode==='live'&&localTestEnabled&&localTestRouteStatus().ready;
    const circuitMode=state.mode==='demo'||circuitNavigationActive()||finalCircuitOverview||localVirtualCircuitMode;
    if(masterGpsRoute()&&document.querySelector('.radar-page')&&Boolean(document.getElementById('trackRadarMap'))!==circuitMode){
      renderNavShell();bindGlobal();updateRadarLive();return;
    }
    if(finalCircuitOverview||state.mode==='demo'){
      if(target) target.classList.add('hidden');
      // Final mission state is a static full-circuit overview. GPS/Demo movement
      // no longer translates the artwork, but the radar sweep remains active.
    }else if(circuitMode){
      if(target) target.classList.add('hidden');
      updateCircuitRadar(cp,cfg);
    }else if(target&&cp&&cfg){
      const radial=state.targetInRange?5:Math.max(8,Math.min(39,(Number.isFinite(state.distance)?state.distance/cfg.detectionRadius:1)*39));
      const ang=(Number.isFinite(state.bearing)?state.bearing:0)-90;
      const x=50+Math.cos(toRad(ang))*radial, y=50+Math.sin(toRad(ang))*radial;
      target.style.left=`${x}%`;target.style.top=`${y}%`;target.classList.toggle('hidden',!state.targetVisible);
    }
    const msg=document.getElementById('radarMessage'); if(!msg)return;
    const holder=document.createElement('div');holder.innerHTML=radarMessage(cp).trim();const fresh=holder.firstElementChild;
    if(!fresh)return;
    if(msg.innerHTML!==fresh.innerHTML||msg.className!==fresh.className){
      msg.className=fresh.className;msg.innerHTML=fresh.innerHTML;
      const b=msg.querySelector('[data-start-mission]');if(b)b.addEventListener('click',()=>openMission(b.dataset.startMission));
      const read=msg.querySelector('[data-read-messages]');if(read)read.addEventListener('click',()=>{markAllMessagesRead();set({nav:'comms'});});
      const dismiss=msg.querySelector('[data-dismiss-messages]');if(dismiss)dismiss.addEventListener('click',dismissMessageAlert);
    }
  }


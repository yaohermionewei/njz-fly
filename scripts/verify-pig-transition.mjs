/** Independent replay of the stored input, using polygon collisions and actual
 * projectiles rather than the searcher's predicted hit frames. */
export function verifyPigTransition(l, scene, witness, hz=60, music=true) {
  const S=scene.scale,dt=1/hz,px=scene.px,V=scene.V;
  const min=l.PLAYER_MIN_Y*S,max=720-min,half=l.PLAYER_HIT*S/2;
  let q=0,y=witness.initialY,v=0,active=0,blockedUntil=-1,shotIndex=0,lastShot=-1e6;
  const pigs=scene.pigs.map(p=>{
    let offset=p.span*(p.phase*2-1),direction=p.phase>.5?-1:1;
    for(let t=p.spawn;t<0;t+=dt) {
      if(p.span<=0)break;
      offset+=direction*p.speed*dt;
      if(offset<=-p.span){offset=-p.span;direction=1;}
      else if(offset>=p.span){offset=p.span;direction=-1;}
    }
    return {...p,offset,direction,dead:false};
  });
  let bullets=[];const kills=[],positions=[];
  const overlap=(a,b)=>Math.abs(a.x-b.x)<a.hw+b.hw&&Math.abs(a.y-b.y)<a.hh+b.hh;
  const approach=(x,to,step)=>x<to?Math.min(to,x+step):Math.max(to,x-step);
  for(let frame=0;frame<Math.ceil((scene.end/V+2)*hz);frame++) {
    const now=frame*dt;
    if(now<blockedUntil)continue;
    const control=witness.controls[Math.floor((active+1e-8)/(witness.chunk*witness.dt))];
    if(!control)break;
    const [direction]=control;
    const shot=witness.shots[shotIndex];
    if(shot&&active+dt*.1>=shot.frame*witness.dt) {
      const target=pigs[shotIndex],screenX=px+target.x+target.offset-q;
      if(now-lastShot<l.PROJECTILE_COOLDOWN/1000-1e-6||screenX-target.hw>scene.width||screenX<px+.35*l.PLAYER_SIZE*S)return {ok:false,reason:'shot-window'};
      bullets.push({x:px+.35*l.PLAYER_SIZE*S,y,hw:10*S,hh:3*S});lastShot=now;shotIndex++;
    }
    v=approach(v,direction*l.PLAYER_SPEED*S,(direction===0?l.PLAYER_RELEASE_DAMPING*l.PLAYER_SPEED:l.PLAYER_ACCELERATION)*S*dt);
    y=Math.max(min,Math.min(max,y+v*dt));
    let advance=V*dt;
    // FlightGame uses audio.currentTime to gently recover the distance lost
    // during hit-stop. Bound the correction exactly as the live loop does.
    const drift=now*V-(q+advance);
    if(music&&Math.abs(drift)<V*.5)advance+=drift*Math.min(1,dt*3);
    q+=advance;
    for(const p of pigs) {
      if(p.dead||p.span<=0||q<p.spawn*V)continue;
      p.offset+=p.direction*p.speed*dt;
      if(p.offset<=-p.span){p.offset=-p.span;p.direction=1;}
      else if(p.offset>=p.span){p.offset=p.span;p.direction=-1;}
    }
    for(const b of bullets) {
      const oldX=b.x;
      b.x+=l.PROJECTILE_SPEED*S*dt;
      const from=q-advance+oldX-px-b.hw,to=q+b.x-px+b.hw;
      // The bullet corridor is continuous, not just its sampled end points.
      for(const p of scene.pipes)if(from<p.x+p.vhw&&to>p.x-p.vhw&&Math.abs(b.y-p.y)<p.vhh+b.hh)return {ok:false,reason:'shot-through-pipe'};
      for(let i=0;i<pigs.length;i++) {
        const p=pigs[i];if(p.dead)continue;
        if(overlap(b,{x:px+p.x+p.offset-q,y:p.y,hw:p.hw,hh:p.hh})) {
          if(i!==kills.length)return {ok:false,reason:'kill-order'};
          const gap=kills.length?now-kills.at(-1).time:0;
          if(gap>l.PIG_COMBO_WINDOW_MS/1000-.08)return {ok:false,reason:'combo-window'};
          kills.push({pig:i+1,time:now,gap,x:p.x+p.offset,y:p.y});
          blockedUntil=now+.05+Math.min(2,kills.length-1)*.015;
          p.dead=true;b.spent=true;break;
        }
      }
    }
    bullets=bullets.filter(b=>!b.spent&&b.x<scene.width+50);
    const player=l.rectPolygon(q-half,y-half,half*2,half*2);
    for(const p of scene.pipes)if(l.polygonsOverlap(player,l.pipePolygon(p.pipe)))return {ok:false,reason:'player-pipe',q,y};
    for(const p of pigs)if(!p.dead&&overlap({x:q,y,hw:half,hh:half},{x:p.x+p.offset,y:p.y,hw:p.hw*l.PIG_HIT_SCALE,hh:p.hh*l.PIG_HIT_SCALE}))return {ok:false,reason:'player-pig'};
    positions.push({x:q,y,v,time:now});
    active+=dt;
  }
  return {ok:kills.length===pigs.length&&q>=scene.end-20*S,kills,positions,reason:kills.length!==pigs.length?'missed-pig':q<scene.end-20*S?'exit':'verified'};
}

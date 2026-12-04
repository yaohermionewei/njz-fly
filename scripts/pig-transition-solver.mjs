import { verifyPigTransition } from './verify-pig-transition.mjs';

/** Constructive search: a failure means unverified, never a proof of impossibility.
 * Search controls every 1/15 s, integrate live physics at 60 Hz, and independently
 * replay accepted controls at 120 Hz. No damage, powerups or shots through pipes.
 */
export function transitionScene(l, a, b, width) {
  const scale=a.content.entityScale??1,offset=l.segmentWidth(a.segment,scale);
  const pipes=[...a.content.pipes,...b.content.pipes.map(p=>({...p,x:p.x+offset}))];
  const pigs=[...a.content.pigs.map(p=>({...p,origin:0})),...b.content.pigs.map(p=>({...p,pipe:p.pipe+a.content.pipes.length,origin:offset}))];
  const V=l.CRUISE_SPEED*scale,px=Math.min(300,Math.max(Math.min(200,width*.22),width*.24));
  return {scale,width,V,px,end:offset+l.segmentWidth(b.segment,scale),boundary:a.content.pigs.length,pipes:pipes.map(p=>({pipe:p,x:p.x,y:p.y,hw:(['left','right'].includes(p.facing)?p.length:l.PIPE_HIT_THICKNESS*scale)/2,hh:(['left','right'].includes(p.facing)?l.PIPE_HIT_THICKNESS*scale:p.length)/2,vhw:(['left','right'].includes(p.facing)?p.length:l.PIPE_THICKNESS*scale)/2,vhh:(['left','right'].includes(p.facing)?l.PIPE_THICKNESS*scale:p.length)/2})),pigs:pigs.map(p=>{
    const support=pipes[p.pipe];return {...p,x:support.x,y:l.pigCenterY(support),span:l.pigPatrolHalfSpan(support,p),hw:l.PIG_WIDTH*l.pigScaleFor(scale)/2,hh:l.PIG_HEIGHT*l.pigScaleFor(scale)/2,speed:p.speed*scale,spawn:(p.origin+px-width-160)/V};
  }).sort((a,b)=>a.x-b.x)};
}
function offsetAt(p,t) {
  if(!p.span)return 0;
  const start=p.span*(p.phase*2-1),sign=p.phase>.5?-1:1,period=4*p.span;
  let x=((start+p.span+sign*p.speed*Math.max(0,t-p.spawn))%period+period)%period;
  return x<=2*p.span?x-p.span:3*p.span-x;
}
const approach=(x,to,step)=>x<to?Math.min(to,x+step):Math.max(to,x-step);
function prepare(l,scene,dt) {
  const {scale:S,V,px,width,pigs,pipes}=scene,steps=Math.ceil(scene.end/V/dt)+2;
  const positions=pigs.map(p=>Float64Array.from({length:steps+180},(_,i)=>p.x+offsetAt(p,i*dt)));
  const shots=pigs.map(()=>new Int16Array(steps).fill(-1));
  // First contact of an exact live-size projectile with each moving pig.
  for(let i=0;i<pigs.length;i++)for(let frame=0;frame<steps;frame++) {
    const q=frame*dt*V,p=pigs[i],sx=positions[i][frame]-q+px;
    if(frame*dt<p.spawn||sx-p.hw>width||sx<px+l.PLAYER_SIZE*S*.35)continue;
    for(let hit=frame+1;hit<Math.min(positions[i].length,frame+150);hit++) {
      const bullet=q+l.PLAYER_SIZE*S*.35+(l.PROJECTILE_SPEED+l.CRUISE_SPEED)*S*(hit-frame)*dt;
      if(bullet-positions[i][hit]>=-10*S-p.hw){
        if(bullet-positions[i][hit]<10*S+p.hw&&px+(bullet-hit*dt*V)<width+50)shots[i][frame]=hit;
        break;
      }
    }
  }
  // Conservative vertical forbidden intervals for the player's collider.
  const half=l.PLAYER_HIT*S/2+4*S;
  const blocks=Array.from({length:steps},(_,frame)=>{
    const q=frame*dt*V;
    return pipes.filter(p=>Math.abs(q-p.x)<p.hw+half).map(p=>[p.y-p.hh-half,p.y+p.hh+half]);
  });
  return {positions,shots,blocks,steps,dt};
}
function shoot(l,scene,pre,state,frame) {
  const i=state.shots.length,p=scene.pigs[i];if(!p)return null;
  const S=scene.scale,dt=pre.dt,hit=pre.shots[i][frame];
  if(hit<0||Math.abs(state.y-p.y)>=p.hh+3*S-5*S)return null;
  const last=state.shots.at(-1);
  if(last&&(frame-last.frame)*dt<l.PROJECTILE_COOLDOWN/1000+.01)return null;
  // Full pair must form one chain; no independent internal chain reset.
  if(last&&(hit<=last.hit||(hit-last.hit)*dt>l.PIG_COMBO_WINDOW_MS/1000-.18))return null;
  const q=frame*dt*scene.V,muzzle=q+l.PLAYER_SIZE*S*.35;
  // Check the WHOLE swept projectile corridor, including its final step.
  const end=muzzle+(l.PROJECTILE_SPEED+l.CRUISE_SPEED)*S*(hit-frame)*dt;
  if(scene.pipes.some(pipe=>muzzle-10*S<pipe.x+pipe.vhw&&end+10*S>pipe.x-pipe.vhw&&Math.abs(state.y-pipe.y)<pipe.vhh+3*S+2*S))return null;
  return {...state,shots:[...state.shots,{frame,hit,y:state.y}]};
}
function advance(l,scene,pre,node,frame,count,direction,autoFire) {
  const S=scene.scale,min=l.PLAYER_MIN_Y*S,max=l.WORLD_HEIGHT-min;
  let state={...node};
  for(let sub=0;sub<count;sub++) {
    const f=frame+sub,dt=pre.dt;
    if(autoFire){const fired=shoot(l,scene,pre,state,f);if(fired)state=fired;}
    const v=approach(state.v,direction*l.PLAYER_SPEED*S,(direction===0?l.PLAYER_RELEASE_DAMPING*l.PLAYER_SPEED:l.PLAYER_ACCELERATION)*S*dt);
    const y=Math.max(min,Math.min(max,state.y+v*dt));
    const nf=f+1;
    if(pre.blocks[nf]?.some(([lo,hi])=>y>lo&&y<hi))return null;
    for(let i=0;i<scene.pigs.length;i++) {
      if(state.shots[i]?.hit<=nf)continue;
      const p=scene.pigs[i];
      if(Math.abs(nf*dt*scene.V-pre.positions[i][nf])<l.PLAYER_HIT*S/2+p.hw*l.PIG_HIT_SCALE+3*S&&Math.abs(y-p.y)<l.PLAYER_HIT*S/2+p.hh*l.PIG_HIT_SCALE+3*S)return null;
    }
    if(state.shots.length<scene.pigs.length) {
      const i=state.shots.length,p=scene.pigs[i];
      if(pre.positions[i][nf]-nf*dt*scene.V<l.PLAYER_SIZE*S*.35-p.hw)return null;
    }
    state.y=y;state.v=v;
  }
  return state;
}
function rank(l,scene,pre,state,frame) {
  const next=scene.pigs[state.shots.length];
  const target=next?Math.max(l.PLAYER_MIN_Y*scene.scale,Math.min(720-l.PLAYER_MIN_Y*scene.scale,next.y)):360;
  let score=state.shots.length*10000-Math.abs(state.y-target)*.3-Math.abs(state.v)*.02;
  const last=state.shots.at(-1);if(last)score+=last.hit*.1;
  return score;
}
export function findTransition(l,scene,{beam=600,entry,debug=false}={}) {
  const dt=1/60,pre=prepare(l,scene,dt),chunk=4,S=scene.scale;
  let nodes=[];
  for(let y=l.PLAYER_MIN_Y*S+2*S;y<720-l.PLAYER_MIN_Y*S;y+=8*S) {
    if(entry&&!entry.some((r,i)=>r&&Math.abs(l.solverRowY(i)-y)<8*S))continue;
    nodes.push({y,v:0,shots:[],initialY:y,history:[]});
  }
  for(let frame=0;frame<pre.steps-2;frame+=chunk) {
    const count=Math.min(chunk,pre.steps-2-frame),dedup=new Map();
    for(const node of nodes)for(const direction of [-1,0,1])for(const fire of [true,false]) {
      const state=advance(l,scene,pre,node,frame,count,direction,fire);if(!state)continue;
      state.history=[...node.history,[direction,fire]];
      const last=state.shots.at(-1),age=last?Math.min(6,Math.floor((frame+count-last.frame)/4)):7;
      const key=`${Math.round(state.y/(7*S))},${Math.round(state.v/(52*S))},${state.shots.length},${age},${last?Math.floor(last.hit/10):0}`;
      const prior=dedup.get(key);
      if(!prior||rank(l,scene,pre,state,frame)>rank(l,scene,pre,prior,frame))dedup.set(key,state);
    }
    nodes=[...dedup.values()].sort((a,b)=>rank(l,scene,pre,b,frame)-rank(l,scene,pre,a,frame)).slice(0,beam);
    if(debug&&frame%40===0)console.log('frame',frame,'states',nodes.length,'stages',nodes.reduce((a,n)=>(a[n.shots.length]=(a[n.shots.length]??0)+1,a),{}),'y',nodes[0]?.y,'shots',nodes[0]?.shots);
    if(!nodes.length)return {ok:false,reason:'no-certified-path',frame};
  }
  for(const node of nodes.filter(n=>n.shots.length===scene.pigs.length)) {
    const witness={initialY:node.initialY,controls:node.history,shots:node.shots,dt,chunk};
    if(replayTransition(l,scene,witness,1/60).ok&&replayTransition(l,scene,witness,1/120).ok
      && [60,120].every(hz=>[false,true].every(music=>verifyPigTransition(l,scene,witness,hz,music).ok)))return {ok:true,witness};
  }
  return {ok:false,reason:'no-certified-path'};
}
export function replayTransition(l,scene,witness,dt=1/120) {
  const pre=prepare(l,scene,dt),S=scene.scale;
  let state={y:witness.initialY,v:0,shots:[]},frame=0;
  const positions=[];
  for(const [direction,fire] of witness.controls) {
    const count=Math.min(Math.round(witness.chunk*witness.dt/dt),pre.steps-2-frame);
    if(count<=0)break;
    const advanced=advance(l,scene,pre,state,frame,count,direction,fire);
    if(!advanced)return {ok:false,frame};
    state=advanced;frame+=count;
    positions.push({frame,x:frame*dt*scene.V,y:state.y,v:state.v});
  }
  if(state.shots.length!==scene.pigs.length||state.shots.at(-1).hit>frame)return {ok:false,reason:'missed-pig'};
  const gaps=state.shots.slice(1).map((s,i)=>(s.hit-state.shots[i].hit)*dt+.08);
  // 80 ms is the maximum previous-kill hit-stop. Retain >100 ms headroom.
  if(gaps.some(g=>g>l.PIG_COMBO_WINDOW_MS/1000-.1))return {ok:false,reason:'combo-gap'};
  return {ok:true,shots:state.shots,gaps,positions,scale:S};
}

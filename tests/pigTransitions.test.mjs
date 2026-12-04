import assert from 'node:assert/strict';
import test from 'node:test';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { build } from 'esbuild';
import { transitionScene } from '../scripts/pig-transition-solver.mjs';
import { verifyPigTransition } from '../scripts/verify-pig-transition.mjs';

const root=fileURLToPath(new URL('..',import.meta.url));
const {outputFiles}=await build({stdin:{contents:"export * from './components/levelSegments'; export * from './components/displayProfile'; export * from './components/pigCombat'; export * from './components/pigTransitionRules';",resolveDir:root,loader:'ts'},bundle:true,write:false,platform:'node',format:'esm'});
const l=await import(`data:text/javascript;base64,${Buffer.from(outputFiles[0].text).toString('base64')}`);
const audit=JSON.parse(readFileSync(new URL('../components/pigTransitionAudit.json',import.meta.url)));
const fixtures=JSON.parse(readFileSync(new URL('../scripts/fixtures/pig-transition-witnesses.json',import.meta.url)));
const variants=[];
for(const scale of [1,1.5])for(const segment of l.SEGMENTS.filter(s=>s.build(()=>0).pigs.length))for(const mirrored of segment.mirror?[false,true]:[false])for(const value of [0,.5,.999999]){
  const content=l.buildSegment(segment,mirrored,()=>value,scale),key=l.pigLayoutKey(segment,content);
  if(!variants.some(v=>v.key===key))variants.push({segment,content,key,scale});
}
const byKey=new Map(variants.map(v=>[v.key,v]));

test('audit covers EVERY currently eligible directed pig layout pair, including mirrors and all height choices',()=>{
  assert.equal(audit.physicsKey,l.PIG_TRANSITION_PHYSICS_KEY,'combat or geometry changed: rerun npm run audit:pig-transitions');
  assert.equal(fixtures.physicsKey,l.PIG_TRANSITION_PHYSICS_KEY);
  assert.deepEqual(variants.map(v=>v.key).sort(),audit.variantKeys,'layout changed: rerun the audit');
  const eligible=variants.flatMap(a=>variants.filter(b=>a.scale===b.scale&&a.segment.theme!==b.segment.theme&&a.segment.id!==b.segment.id).map(b=>`${a.key}>${b.key}`)).sort();
  assert.deepEqual(fixtures.results.map(r=>r.key).sort(),eligible);
  assert.equal(audit.candidateCount,eligible.length);
  assert.deepEqual(fixtures.results.filter(r=>r.ok).map(r=>r.key).sort(),audit.allowed);
});

test('independent live-physics replays validate every accepted pair, with music on/off and real hit-stop at 60/120 Hz',()=>{
  let checks=0;
  for(const result of fixtures.results.filter(r=>r.ok)){
    const a=byKey.get(result.from),b=byKey.get(result.to);
    assert.deepEqual(result.checks.map(c=>c.width),a.scale>1?[1280,720*844/390]:[540,960,1280]);
    for(const check of result.checks)for(const hz of [60,120])for(const music of [false,true]){
      const scene=transitionScene(l,a,b,check.width);
      const replay=verifyPigTransition(l,scene,check.witness,hz,music);
      assert.ok(replay.ok,`${result.key} ${check.width}px ${hz}Hz music=${music}: ${replay.reason}`);
      assert.equal(replay.kills.length,a.content.pigs.length+b.content.pigs.length);
      assert.ok(replay.kills.slice(1).every(k=>k.gap<2.5));
      checks++;
    }
  }
  assert.ok(checks>0,'at least some feasible combinations must remain available');
});

test('rejected and unknown layouts cannot slip into the director; changing only powerups preserves certificates',()=>{
  for(const r of fixtures.results){
    const a=byKey.get(r.from),b=byKey.get(r.to);
    assert.equal(l.pigTransitionAllowed(a,b,l.PIG_TRANSITION_PHYSICS_KEY),r.ok,r.key);
    if(!r.ok)continue;
    const coins=b.content.coins.map(c=>({...c,role:'morph',member:2}));
    assert.equal(l.pigTransitionAllowed(a,{...b,content:{...b.content,coins}},l.PIG_TRANSITION_PHYSICS_KEY),true);
    const pipes=b.content.pipes.map((p,i)=>i? p:{...p,y:p.y+1});
    assert.equal(l.pigTransitionAllowed(a,{...b,content:{...b.content,pipes}},l.PIG_TRANSITION_PHYSICS_KEY),false);
    assert.equal(l.pigTransitionAllowed(a,b,'stale-physics'),false);
    assert.equal(l.pigTransitionAllowed(a,b,l.PIG_TRANSITION_PHYSICS_KEY,[]),false,'an unreachable witness start must be rejected');
  }
  assert.equal(l.pigTransitionAllowed(undefined,variants[0],l.PIG_TRANSITION_PHYSICS_KEY),true);
  assert.equal(l.pigTransitionAllowed(variants[0],{...variants[0],content:{...variants[0].content,pigs:[]}},l.PIG_TRANSITION_PHYSICS_KEY),true);
});

test('300 full songs per device and overtime never emit an uncertified pig-to-pig boundary',()=>{
  let boundaries=0;
  for(const scale of [1,1.5])for(let seed=1;seed<=300;seed++){
    const plan=l.planSong(seed,scale);
    if(seed<=12)plan.push(...l.extendPlan(plan,seed+9000));
    let entry=l.fullEntry(),previousEntry;
    for(let i=0;i<plan.length;i++){
      if(i>0){
        const starts=Array.from(previousEntry).flatMap((available,row)=>available?[l.solverRowY(row)]:[]);
        assert.ok(l.pigTransitionAllowed(plan[i-1],plan[i],l.PIG_TRANSITION_PHYSICS_KEY,starts),'the witness must be enterable from the actual prefix');
      }
      previousEntry=entry;
      entry=l.solveSegment(plan[i].content,l.segmentWidth(plan[i].segment,scale),entry).exit;
    }
    for(let i=1;i<plan.length;i++){
      assert.ok(l.pigTransitionAllowed(plan[i-1],plan[i],l.PIG_TRANSITION_PHYSICS_KEY),`seed ${seed}, scale ${scale}: ${plan[i-1].segment.id} -> ${plan[i].segment.id}`);
      if(plan[i-1].content.pigs.length&&plan[i].content.pigs.length)boundaries++;
      if(i>1)assert.ok(!(plan[i-2].content.pigs.length&&plan[i-1].content.pigs.length&&plan[i].content.pigs.length),'do not compose two independent pair certificates into an unverified triple');
    }
  }
  assert.ok(boundaries>50,'valid adjacent pig layouts must still be used');
});

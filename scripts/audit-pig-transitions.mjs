import { build } from 'esbuild';
import { readFile, writeFile, mkdir } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import path from 'node:path';
import { transitionScene, findTransition, replayTransition } from './pig-transition-solver.mjs';

const fresh=process.argv.includes('--fresh');
const root=fileURLToPath(new URL('..',import.meta.url));
const{outputFiles}=await build({stdin:{contents:"export * from './components/levelSegments'; export * from './components/pigCombat'; export * from './components/displayProfile'; export * from './components/pigTransitionRules';",resolveDir:root,loader:'ts'},bundle:true,write:false,platform:'node',format:'esm'});
const l=await import(`data:text/javascript;base64,${Buffer.from(outputFiles[0].text).toString('base64')}`);
const geometry=[l.WORLD_HEIGHT,l.CRUISE_SPEED,l.PLAYER_SPEED,l.PLAYER_SIZE,l.PLAYER_HIT,l.PLAYER_MIN_Y,l.PIPE_HIT_THICKNESS,l.PIPE_THICKNESS,l.PIG_WIDTH,l.PIG_HEIGHT,l.PIG_HIT_SCALE,l.PHONE_ENTITY_SCALE,l.PHONE_PIG_SCALE];
const physicsKey=l.pigPhysicsKey(geometry);
const variants=[];
for(const scale of [1,1.5])for(const segment of l.SEGMENTS.filter(s=>s.build(()=>0).pigs.length))for(const mirrored of segment.mirror?[false,true]:[false])for(const value of [0,.5,.999999]){
  const content=l.buildSegment(segment,mirrored,()=>value,scale),key=l.pigLayoutKey(segment,content);
  if(variants.some(v=>v.key===key))continue;
  variants.push({key,id:segment.id,name:segment.name,bars:segment.bars,theme:segment.theme,mirrored,value,scale,segment,content});
}
const results=[],allowed=[];
const candidates=variants.flatMap(a=>variants.filter(b=>a.scale===b.scale&&a.theme!==b.theme&&a.id!==b.id).map(b=>[a,b]));
const fixtureFile=path.join(root,'scripts/fixtures/pig-transition-witnesses.json');
let previous;
try{previous=JSON.parse(await readFile(fixtureFile,'utf8'));}catch{}
const resume=!fresh&&previous?.version===2&&previous?.physicsKey===physicsKey?new Map(previous.results.map(r=>[r.key,r])):new Map();
const started=Date.now();
console.log(`Auditing ${candidates.length} eligible geometry pairs from ${variants.length} variants.`);
for(const [i,[a,b]] of candidates.entries()){
  const key=`${a.key}>${b.key}`;
  let result=resume.get(key);
  if(!result){
    result={key,from:a.key,to:b.key,scale:a.scale,ok:true,checks:[]};
    for(const width of a.scale>1?[1280,720*844/390]:[540,960,1280]){
      const scene=transitionScene(l,a,b,width);
      let solved=findTransition(l,scene,{beam:500});
      if(!solved.ok)solved=findTransition(l,scene,{beam:1800});
      const check={width,ok:solved.ok};
      if(solved.ok){check.witness=solved.witness;check.gaps=replayTransition(l,scene,solved.witness).gaps;}
      result.checks.push(check);
      if(!solved.ok){result.ok=false;result.reason='no-certified-route';break;}
    }
  }
  results.push(result);if(result.ok)allowed.push(key);
  if(i%20===0||i===candidates.length-1){
    console.log(`${i+1}/${candidates.length}: ${allowed.length} certified, ${(Date.now()-started)/1000|0}s`);
    await mkdir(path.dirname(fixtureFile),{recursive:true});
    await writeFile(fixtureFile,JSON.stringify({version:2,physicsKey,geometry,variants:variants.map(({segment,content,...v})=>v),results},null,2)+'\n');
  }
}
await writeFile(path.join(root,'components/pigTransitionAudit.json'),JSON.stringify({version:2,physicsKey,variantKeys:variants.map(v=>v.key).sort(),candidateCount:candidates.length,allowed:allowed.sort(),starts:Object.fromEntries(results.filter(r=>r.ok).map(r=>[r.key,[...new Set(r.checks.map(c=>c.witness.initialY))]]))},null,2)+'\n');
const stats={variantCount:variants.length,candidateCount:candidates.length,allowed:allowed.length,excluded:candidates.length-allowed.length};
await writeFile(path.join(root,'docs/猪连杀拼接检查.md'),`# 猪连杀拼接检查\n\n2026-11-07，运行 \`npm run audit:pig-transitions\` 可重新生成。\n\n## 结果\n\n- ${variants.length} 个具体布局变体（电脑 / 手机、上下镜像、三档随机高度），覆盖全部 13 个带猪模式。\n- 同主题不相邻规则允许的 ${candidates.length} 个有向布局组合全部逐项检查。其他导演限制只会进一步减少候选。\n- ${allowed.length} 个组合找到通过复核的路线；${candidates.length-allowed.length} 个组合未认证，导演保守排除。未认证不是数学无解证明。\n- 仅限制两个直接相邻且均带猪的片段；休息段仍允许自然中断连杀，不删除片段或改变水管、猪、奖励坐标。\n\n## 路线条件与边界\n\n搜索整个前后片段内所有猪按从左到右顺序连续击杀，并从第一段起点飞到第二段终点，不只检查边界那两只。沿用游戏移动加速度、减速、尺寸、射速、冷却、巡逻与屏幕视野，禁止受伤、无敌和子弹穿管；碰撞额外留 4 倍实体比例的世界单位余量，命中间隔保留至少 180ms 余量。每条接受路线在 60Hz / 120Hz 复核。\n\n手机检验 1280×720 和 844:390 对应世界视野，电脑检验 540 / 960 / 1280×720。搜索从第一段开头的合法高度、零纵向初速度出发；运行时还会检查这些起始高度能否从实际前文到达。不保证玩家从任意高度、任意时刻开火都能连杀。\n\n搜索后另用独立回放器执行记录的输入，以真实子弹碰撞、巡逻、击杀停顿和音乐校时复核；每条路线在 60Hz / 120Hz、音乐校时开 / 关四种情况下都必须通过。仅覆盖所列视野及起始巡逻相位，不宣称所有设备和相位下的严格证明。\n\n## 运行时规则\n\n导演选择具体布局后查询 \`components/pigTransitionAudit.json\`；不在允许表里的拼接换其他候选。连续三个带猪片段不投放，避免把两条不兼容的双段路线当成一条完整路线；两段之后需要非猪片段。原通行检查继续生效，且同时约束接受路线的起始高度。几何或物理参数变化会导致签名不匹配，未知布局默认不允许和另一带猪片段相邻，需重跑审计。\n\n完整逐项结果、被排除项及接受路线的控制输入见 \`scripts/fixtures/pig-transition-witnesses.json\`。\n\n| 版本 | 检查组合 | 接受 | 排除 |\n|---|---:|---:|---:|\n${[1,1.5].map(s=>{const rs=results.filter(r=>r.scale===s);return `| ${s===1?'电脑 / Pad':'手机'} | ${rs.length} | ${rs.filter(r=>r.ok).length} | ${rs.filter(r=>!r.ok).length} |`}).join('\n')}\n`);
console.log(JSON.stringify(stats));

import React, { useEffect, useRef, useState } from "react";

/* =====================================================================
   GULOSO — A Jornada NutriHeroica (componente React)
   Núcleo do jogo idêntico à versão HTML; o React cuida da montagem,
   refs do canvas/botões e limpeza (destroy) ao desmontar.
   ===================================================================== */

function startGuloso(cv, btnL, btnR, btnJ){
"use strict";
/* ===================================================================
   GULOSO — plataforma onde o PESO é a mecânica central. 15 fases.
   Magro = ágil/passa em túneis. Gordo(70+) = quebra paredes.
   Peso 100 = infarto. 3 vidas → GAME OVER. Música chiptune ao vivo.
   Responsivo: retrato no celular, paisagem no PC.
   =================================================================== */
const ctx = cv.getContext('2d');
const TILE = 36, ROWS = 15, WORLD_H = ROWS*TILE;
let VW = 960, VH = 540, portrait = false, offY = 0;

/* ================= ÁUDIO ================= */
let AC=null, muted=false;
function audioInit(){
  if(!AC){ try{ AC=new (window.AudioContext||window.webkitAudioContext)(); }catch(e){} }
  if(AC && AC.state==='suspended') AC.resume();
}
function tone(f,d,type,vol,slide,delay){
  type=type||'square'; vol=vol===undefined?0.14:vol; slide=slide||0; delay=delay||0;
  if(!AC||muted) return;
  const t0=AC.currentTime+delay;
  const o=AC.createOscillator(), g=AC.createGain();
  o.type=type; o.frequency.setValueAtTime(Math.max(30,f),t0);
  if(slide) o.frequency.exponentialRampToValueAtTime(Math.max(30,f+slide),t0+d);
  g.gain.setValueAtTime(vol,t0);
  g.gain.exponentialRampToValueAtTime(0.0008,t0+d);
  o.connect(g); g.connect(AC.destination); o.start(t0); o.stop(t0+d+0.02);
}
function noiseBurst(d,vol){
  d=d||0.25; vol=vol||0.2;
  if(!AC||muted) return;
  const len=AC.sampleRate*d, buf=AC.createBuffer(1,len,AC.sampleRate), ch=buf.getChannelData(0);
  for(let i=0;i<len;i++) ch[i]=(Math.random()*2-1)*(1-i/len);
  const src=AC.createBufferSource(); src.buffer=buf;
  const g=AC.createGain(); g.gain.value=vol;
  src.connect(g); g.connect(AC.destination); src.start();
}
const sfx={
  jump(){ tone(280,0.14,'square',0.10,260); },
  veg(){ tone(780,0.09,'sine',0.14,200); tone(1100,0.12,'sine',0.12,260,0.07); },
  junk(){ tone(170,0.16,'sawtooth',0.16,-70); tone(110,0.18,'square',0.12,-40,0.1); },
  hurt(){ tone(240,0.28,'sawtooth',0.2,-170); },
  poison(){ tone(420,0.1,'square',0.16,-200); tone(180,0.3,'sawtooth',0.18,-120,0.08); },
  stomp(){ tone(150,0.12,'square',0.18,-90); noiseBurst(0.08,0.08); },
  smash(){ noiseBurst(0.3,0.25); tone(90,0.25,'square',0.18,-40); },
  super(){ [523,659,784,1046,1318].forEach((f,i)=>tone(f,0.13,'square',0.13,0,i*0.09)); },
  shoot(){ tone(520,0.07,'square',0.05,-150); },
  beat(v){ tone(64,0.09,'sine',v); },
  alarm(){ tone(720,0.5,'sine',0.18,0); tone(720,0.5,'sine',0.18,0,0.6); tone(620,1.4,'sine',0.14,0,1.2); },
  fall(){ tone(500,0.6,'sine',0.16,-440); },
  clear(){ [523,659,784,1046].forEach((f,i)=>tone(f,0.16,'triangle',0.16,0,i*0.13)); },
  gameover(){ [392,330,262,196,131].forEach((f,i)=>tone(f,0.32,'triangle',0.18,0,i*0.28)); },
  win(){ [523,523,523,659,784,784,1046].forEach((f,i)=>tone(f,0.18,'triangle',0.17,0,i*0.15)); }
};
/* ---- música de fundo: sequenciador chiptune ---- */
const music={ step:0, next:0 };
const MEL_HAPPY=[0,4,7,12, 7,4,0,-5, 0,4,9,12, 7,9,4,0, -1,2,7,11, 7,2,-1,-5, 0,4,7,12, 14,12,7,4];
const MEL_TENSE=[0,3,7,12, 10,7,3,0, -2,1,7,10, 8,7,3,1, 0,3,8,12, 10,8,3,0, -4,0,3,7, 10,8,7,3];
function tickMusic(){
  if(!AC||muted||game.state!=='play'){ music.next=0; return; }
  if(music.next<AC.currentTime) music.next=AC.currentTime+0.05;
  const D=LEVELS[game.level].d;
  const spb = D>=3? 0.135 : 0.165;
  const mel = D>=3? MEL_TENSE : MEL_HAPPY;
  const base = D>=3? 440 : 523;
  while(music.next < AC.currentTime+0.30){
    const i=music.step%32, dl=music.next-AC.currentTime;
    tone(base*Math.pow(2,mel[i]/12), spb*0.9, 'square', 0.040, 0, dl);
    if(i%4===0) tone(base/4*Math.pow(2,mel[i]/12), spb*3.4, 'triangle', 0.065, 0, dl);
    if(i%8===4) tone(5200, 0.03, 'square', 0.018, 0, dl);
    music.step++; music.next+=spb;
  }
}

/* ================= entrada ================= */
const keys = {};
function onKeyDown(e){
  audioInit();
  keys[e.code]=true;
  if(['ArrowUp','ArrowDown','Space'].includes(e.code)) e.preventDefault();
  if(e.code==='KeyM') muted=!muted;
  if(game.state!=='play' && (e.code==='Enter'||e.code==='Space')) advance();
}
function onKeyUp(e){ keys[e.code]=false; }
const touchHandlers=[];
function bindTouch(el,code){
  if(!el) return;
  const on=e=>{e.preventDefault();audioInit();keys[code]=true; if(game.state!=='play') advance();};
  const off=e=>{e.preventDefault();keys[code]=false;};
  el.addEventListener('pointerdown',on); el.addEventListener('pointerup',off);
  el.addEventListener('pointerleave',off); el.addEventListener('pointercancel',off);
  touchHandlers.push([el,on,off]);
}

/* ================= FASES ================= */
let COLS=60, grid, items, enemies, projectiles, particles, popups, signs;
const HLP = {
  pit(a,b){ for(let c=a;c<=b;c++){ grid[13][c]=0; grid[14][c]=0; } },
  plat(c0,c1,r){ for(let c=c0;c<=c1;c++) grid[r][c]=2; },
  tunnel(c0,c1){ for(let c=c0;c<=c1;c++){ grid[10][c]=1; grid[11][c]=1; } },
  wall(c){ grid[11][c]=3; grid[12][c]=3; },
  I(t,c,r){ r=r===undefined?12:r; items.push({type:t,x:c*TILE+TILE/2,y:r*TILE+TILE/2,taken:false,bob:Math.random()*6}); },
  E(t,c){ enemies.push({type:t,x:c*TILE,y:13*TILE,w:34,h:36,dir:-1,timer:Math.random()*60,dead:false,
           vx: t==='trash'?1.1:0}); },
  S(c,txt){ signs.push({x:c*TILE,y:12*TILE,txt}); },
  flag(c){ items.push({type:'flag',x:c*TILE+TILE/2,y:11*TILE,taken:false,bob:0}); }
};
const LEVELS=[
{ name:'Passeio no Parque', cols:62, d:0, build(h){
  h.S(3,'Coma 🥦 para ficar leve e veloz!');
  h.I('veg',6); h.I('veg',9); h.I('veg',12);
  h.S(15,'🍕 engorda e deixa lento...');
  h.I('junk',17);
  h.plat(21,24,10); h.I('veg',22,9); h.I('veg',23,9);
  h.pit(28,29);
  h.I('veg',32);
  h.E('trash',38); h.S(34,'Pule na CABEÇA dos inimigos!');
  h.I('veg',43); h.I('veg',45);
  h.plat(48,50,10); h.I('veg',49,9);
  h.flag(56);
}},
{ name:'Chuva de Latas', cols:72, d:0, build(h){
  h.plat(7,9,10); h.I('veg',8,9);
  h.pit(13,14);
  h.S(17,'Refri-Bot à frente! Desvie das latas 🥤');
  h.E('soda',22);
  h.plat(26,28,9); h.I('veg',27,8);
  h.pit(31,33);
  h.I('veg',36); h.I('junk',39);
  h.plat(42,44,10); h.plat(46,48,8); h.I('veg',47,7);
  h.E('trash',54);
  h.I('veg',57); h.I('veg',59);
  h.pit(62,63);
  h.flag(67);
}},
{ name:'O Túnel Apertado', cols:78, d:0, build(h){
  h.I('veg',5); h.I('veg',7); h.I('veg',9);
  h.S(12,'TÚNEL: só passa quem está MAGRO →');
  h.tunnel(16,22); h.I('veg',18); h.I('veg',20);
  h.pit(25,26);
  h.E('chef',32); h.S(28,'Chef Sombrio joga comida envenenada ☠');
  h.plat(36,38,9); h.I('veg',37,8);
  h.S(40,'Brilho VERDE = veneno! Não coma!');
  h.I('poison',42); h.I('veg',44);
  h.tunnel(48,54); h.I('veg',50); h.I('veg',52);
  h.pit(57,58);
  h.E('soda',63);
  h.I('veg',67);
  h.flag(72);
}},
{ name:'A Parede Rachada', cols:82, d:0, build(h){
  h.S(4,'Engorde até 70+ para QUEBRAR paredes!');
  h.I('junk',7); h.I('junk',9); h.I('junk',11);
  h.wall(15);
  h.S(17,'Agora emagreça de novo, rápido!');
  h.I('veg',19); h.I('veg',21); h.I('veg',23);
  h.E('trash',28);
  h.plat(32,34,10); h.I('veg',33,9);
  h.pit(37,38);
  h.I('junk',42); h.I('junk',44); h.I('junk',46);
  h.wall(50);
  h.I('veg',53); h.I('veg',55);
  h.E('chef',60);
  h.I('poison',62); h.I('veg',64);
  h.pit(68,70); h.plat(68,70,11);
  h.I('veg',73);
  h.flag(77);
}},
{ name:'Cozinha do Caos ☠', cols:102, d:1, build(h){
  h.S(3,'FASE DIFÍCIL! Boa sorte, Guloso...');
  h.E('soda',9);
  h.pit(13,15); h.plat(13,15,10);
  h.I('poison',17); h.I('veg',19);
  h.E('trash',23);
  h.tunnel(27,33); h.I('veg',29); h.I('veg',31);
  h.pit(35,36);
  h.E('chef',40);
  h.I('junk',44); h.I('junk',46); h.I('junk',48);
  h.wall(52);
  h.I('veg',55); h.I('veg',57);
  h.E('soda',61); h.E('trash',64);
  h.pit(67,69); h.plat(67,69,11);
  h.I('poison',72); h.I('veg',73); h.I('poison',74);
  h.I('med',78); h.S(76,'💊 Pegue e CORRA!');
  h.E('soda',82); h.E('chef',85); h.E('trash',88);
  h.pit(92,94); h.plat(92,94,10);
  h.I('veg',97);
  h.flag(98);
}},
{ name:'Maratona — Meio do Caminho 💀', cols:112, d:2, build(h){
  h.pit(7,8); h.pit(12,13);
  h.pit(17,19); h.plat(17,19,11);
  h.I('veg',21);
  h.E('soda',25);
  h.tunnel(29,35); h.I('veg',31); h.I('veg',33);
  h.pit(37,38);
  h.E('chef',43);
  h.I('poison',45); h.I('veg',46); h.I('poison',47);
  h.I('junk',51); h.I('junk',53); h.I('junk',55);
  h.wall(59); h.wall(60);
  h.I('veg',63); h.I('veg',65);
  h.E('trash',69); h.E('soda',73);
  h.pit(77,79); h.plat(77,79,10);
  h.I('med',83);
  h.E('soda',87); h.E('trash',89); h.E('chef',91); h.E('trash',93);
  h.pit(97,99);
  h.plat(101,102,11); h.I('veg',101,10);
  h.plat(104,105,9); h.I('veg',104,8);
  h.flag(108);
}}];

/* ====== GERADOR DE FASES 7–15: dificuldade D3 → D11 (impossível) ====== */
function mulberry32(a){ return function(){ a|=0; a=a+0x6D2B79F5|0;
  let t=Math.imul(a^a>>>15,1|a); t=t+Math.imul(t^t>>>7,61|t)^t;
  return ((t^t>>>14)>>>0)/4294967296; }; }
function makeGen(name,d,seed){
  const rnd=mulberry32(seed);
  const ops=[]; let c=4;
  const O=(fn,...a)=>ops.push([fn,...a]);
  const pick=arr=>arr[Math.floor(rnd()*arr.length)];
  const flatVeg=()=>{ O('I','veg',c+1); if(d<8)O('I','veg',c+3);
    if(d>=4&&rnd()<0.25+d*0.04)O('I','poison',c+2); c+=6; };
  const pits=()=>{ const k=1+(rnd()<0.5?1:0);
    for(let i=0;i<k;i++){ const w= d<5?2 : (rnd()<0.45?2:3);
      if(d<6)O('I','veg',c);
      O('pit',c+1,c+w);
      if(w===3&&d<8)O('plat',c+1,c+w,11);
      c+=w+4; } };
  const hop=()=>{ const L=9, pw=Math.max(1,3-Math.floor(d/4));
    O('pit',c,c+L-1);
    for(let p=0;p<3;p++){ const px=c+p*3; O('plat',px,px+pw-1,p%2?10:11);
      if(p===1&&d<9)O('I','veg',px,(p%2?10:11)-1); }
    c+=L+2; };
  const tunnel=()=>{ O('S',c-1,'TÚNEL: emagreça!'); O('tunnel',c,c+6);
    O('I','veg',c+2); if(d<7)O('I','veg',c+4);
    if(d>=3)O('E','chef',c+10); c+=13; };
  const wall=()=>{ O('I','junk',c); O('I','junk',c+2); O('I','junk',c+4);
    O('wall',c+7); if(d>=5)O('wall',c+8);
    O('I','veg',c+10); if(d<9)O('I','veg',c+12); c+=14; };
  const snipers=()=>{ O('E','soda',c+2);
    if(d>=4)O('E','trash',c+6);
    if(d>=6)O('E','soda',c+9); c+=13; };
  const poisonField=()=>{ for(let i=0;i<5;i++)
      O('I', rnd()<0.35+d*0.035?'poison':'veg', c+i+(i>1?1:0));
    c+=8; };
  const arena=()=>{ if(d<=9){ O('I','med',c+1); O('S',c,'💊 Pegue e CORRA!'); }
    else O('S',c,'Sem vitamina aqui. Sobreviva.');
    const n=Math.min(5,2+Math.floor(d/3));
    for(let i=0;i<n;i++) O('E',pick(['soda','trash','chef']),c+5+i*3);
    c+=5+n*3+3; };
  flatVeg();
  const pool=[pits,hop,snipers,poisonField,flatVeg,pits,hop];
  const extras=4+Math.floor(d/2);
  const seq=[tunnel,wall];
  for(let i=0;i<extras;i++)seq.push(pick(pool));
  for(let i=seq.length-1;i>0;i--){ const j=Math.floor(rnd()*(i+1)); [seq[i],seq[j]]=[seq[j],seq[i]]; }
  for(const ch of seq)ch();
  arena();
  if(d>=10){ hop(); poisonField(); }
  const flagC=c+2, cols=c+8;
  return { name, d, cols, build(h){ for(const [fn,...a] of ops)h[fn](...a); h.flag(flagC); } };
}
[ ['Avenida do Açúcar',3,701],
  ['Pântano da Gordura',4,802],
  ['Fábrica de Refri',5,903],
  ['Corredor Envenenado',6,1004],
  ['Tempestade de Lixo',7,1105],
  ['Forno Infernal',8,1206],
  ['Abismo Calórico ☠',9,1307],
  ['Pesadelo Nutricional ☠☠',10,1408],
  ['O IMPOSSÍVEL 💀💀💀',11,1509]
].forEach(([n,d,s])=>LEVELS.push(makeGen(n,d,s)));

function buildLevel(n){
  const def=LEVELS[n];
  COLS=def.cols;
  grid=Array.from({length:ROWS},()=>new Array(COLS).fill(0));
  items=[];enemies=[];projectiles=[];particles=[];popups=[];signs=[];
  for(let c=0;c<COLS;c++){ grid[13][c]=1; grid[14][c]=1; }
  for(let r=0;r<ROWS;r++){ grid[r][0]=1; grid[r][COLS-1]=1; }
  def.build(HLP);
}

/* ================= jogador ================= */
const player={};
function resetLevelState(){
  Object.assign(player,{ x:2.5*TILE, y:12*TILE, vx:0, vy:0, weight:80, hearts:3,
    onGround:false, face:1, invuln:0, super:0, slow:0, deadAnim:0, walk:0, puff:0 });
}
function resetPlayer(full){
  resetLevelState();
  if(full){ player.score=0; player.lives=3; }
}
function pSize(){
  const wob = player.puff>0? Math.sin(player.puff*0.8)*0.06 : 0;
  const s = 0.70 + player.weight/160 + wob;
  return { w: 26*s, h: 34*s, s };
}
function pSpeed(){ let v=3.0+(100-player.weight)*0.032; if(player.super>0)v*=1.5; if(player.slow>0)v*=0.55; return v; }
function pJump(){ let j=9.3+(100-player.weight)*0.054; if(player.super>0)j*=1.18; return j; }

/* ================= estado ================= */
const game={ state:'title', level:0, cause:'', camX:0, t:0, ecg:[], beatT:0, flatline:0, shake:0 };
function advance(){
  if(game.state==='title'){
    game.level=0; resetPlayer(true);
    buildLevel(0); game.state='play'; game.camX=0; game.ecg=[]; game.flatline=0;
  } else if(game.state==='dead'){          // perde vida, repete a fase
    resetLevelState();
    buildLevel(game.level); game.state='play'; game.camX=0; game.ecg=[]; game.flatline=0;
  } else if(game.state==='gameover'||game.state==='gamewin'){
    game.state='title'; game.level=0; game.flatline=0;
  } else if(game.state==='clear'){
    game.level++;
    if(game.level<12) player.hearts=Math.min(3,player.hearts+1); // fases 13+ não curam!
    Object.assign(player,{x:2.5*TILE,y:12*TILE,vx:0,vy:0,invuln:60,super:0,slow:0});
    buildLevel(game.level); game.state='play'; game.camX=0; game.flatline=0;
  }
}
function die(cause){
  player.lives--;
  game.cause=cause; player.deadAnim=0;
  if(cause==='heart'){ game.flatline=1; game.shake=14; sfx.alarm(); }
  if(cause==='fall') sfx.fall();
  if(player.lives<=0){ game.state='gameover'; sfx.gameover(); }
  else game.state='dead';
}

/* ================= colisão ================= */
function tileAt(px,py){ const c=Math.floor(px/TILE), r=Math.floor(py/TILE);
  if(c<0||c>=COLS||r<0||r>=ROWS) return 0; return grid[r][c]; }
function moveAndCollide(){
  const sz=pSize(), w=sz.w, h=sz.h;
  player.x+=player.vx;
  let L=player.x-w/2,R=player.x+w/2,T=player.y-h,B=player.y-1;
  for(const yy of [T+2,(T+B)/2,B-2]){
    if(player.vx>0){ const t=tileAt(R,yy);
      if(t===1){ player.x=Math.floor(R/TILE)*TILE-w/2-0.01; player.vx=0; }
      else if(t===3) hitCrack(Math.floor(R/TILE),Math.floor(yy/TILE)); }
    if(player.vx<0){ const t=tileAt(L,yy);
      if(t===1){ player.x=(Math.floor(L/TILE)+1)*TILE+w/2+0.01; player.vx=0; }
      else if(t===3) hitCrack(Math.floor(L/TILE),Math.floor(yy/TILE)); }
    L=player.x-w/2; R=player.x+w/2;
  }
  player.y+=player.vy;
  T=player.y-h; B=player.y;
  player.onGround=false;
  for(const xx of [player.x-w/2+3,player.x+w/2-3]){
    if(player.vy>0){ const t=tileAt(xx,B), r=Math.floor(B/TILE);
      if(t===1||t===3||(t===2&&B-player.vy<=r*TILE+1)){
        if(t===3&&(player.weight>=70||player.super>0)){ hitCrack(Math.floor(xx/TILE),r); continue; }
        player.y=r*TILE-0.01; player.vy=0; player.onGround=true; } }
    if(player.vy<0){ const t=tileAt(xx,T);
      if(t===1){ player.y=(Math.floor(T/TILE)+1)*TILE+h+0.01; player.vy=0; }
      else if(t===3) hitCrack(Math.floor(xx/TILE),Math.floor(T/TILE)); }
    T=player.y-h; B=player.y;
  }
}
function hitCrack(c,r){
  if(!grid[r]||grid[r][c]!==3) return;
  if(player.weight>=70||player.super>0){
    grid[r][c]=0; game.shake=8; sfx.smash();
    for(let i=0;i<14;i++) particles.push({x:c*TILE+18,y:r*TILE+18,vx:(Math.random()-.5)*6,vy:-Math.random()*5,t:30,col:'#a8744f'});
    popup(c*TILE+18,r*TILE,'CRASH! 💥','#a8744f');
  } else {
    if(player.vx>0)player.x-=2; if(player.vx<0)player.x+=2; player.vx=0;
    if(game.t%40===0) popup(c*TILE+18,r*TILE-10,'Muito leve! Precisa de PESO 70+','#a8744f');
  }
}

/* ================= helpers ================= */
function popup(x,y,txt,col){ popups.push({x,y,txt,col,t:70}); }
function burst(x,y,col){ for(let i=0;i<10;i++) particles.push({x,y,vx:(Math.random()-.5)*5,vy:(Math.random()-.7)*5,t:26,col}); }
function changeWeight(d,x,y){
  player.weight=Math.max(20,player.weight+d);
  player.puff=12;
  popup(x,y-30,(d>0?'+':'')+d+' peso',d>0?'#e74c3c':'#5cb85c');
  if(player.weight>=100&&player.super<=0) die('heart');
}
function hurt(x,y,label){
  if(player.invuln>0||player.super>0) return;
  player.hearts--; player.invuln=90; game.shake=10; sfx.hurt();
  popup(x,y-30,label,'#9b59b6');
  if(player.hearts<=0) die('hp');
}

/* ================= update ================= */
function update(){
  game.t++;
  if(game.state!=='play'){ if(game.state==='dead'||game.state==='gameover')player.deadAnim++; updateFx(); return; }
  const D=LEVELS[game.level].d;

  const sp=pSpeed();
  const left=keys.ArrowLeft||keys.KeyA, right=keys.ArrowRight||keys.KeyD;
  if(left){ player.vx=Math.max(player.vx-0.6,-sp); player.face=-1; }
  else if(right){ player.vx=Math.min(player.vx+0.6,sp); player.face=1; }
  else player.vx*=0.78;
  if((keys.Space||keys.ArrowUp||keys.KeyW)&&player.onGround){ player.vy=-pJump(); player.onGround=false; sfx.jump(); }
  player.vy=Math.min(player.vy+0.55,13);
  if(Math.abs(player.vx)>0.4&&player.onGround) player.walk+=Math.abs(player.vx)*0.05;

  moveAndCollide();
  if(player.invuln>0)player.invuln--;
  if(player.puff>0)player.puff--;
  if(player.super>0){ player.super--; if(player.super===0)popup(player.x,player.y-60,'Efeito acabou!','#888'); }
  if(player.slow>0)player.slow--;

  if(player.y>ROWS*TILE+60) die('fall');

  const sz=pSize(), w=sz.w, h=sz.h;
  for(const it of items){
    if(it.taken) continue;
    if(it.type==='flag'){
      if(Math.abs(it.x-player.x)<28&&Math.abs(it.y-player.y)<140){
        it.taken=true;
        if(game.level>=LEVELS.length-1){ game.state='gamewin'; sfx.win(); }
        else { game.state='clear'; sfx.clear(); }
      }
      continue;
    }
    if(Math.abs(it.x-player.x)<w/2+16&&it.y>player.y-h-16&&it.y<player.y+16){
      if(it.type==='veg'){ it.taken=true; player.score+=100; changeWeight(-8,it.x,it.y); burst(it.x,it.y,'#5cb85c'); sfx.veg(); }
      else if(it.type==='junk'){ it.taken=true; player.score+=20; changeWeight(+14,it.x,it.y); burst(it.x,it.y,'#f0a020'); sfx.junk(); }
      else if(it.type==='poison'){ it.taken=true; hurt(it.x,it.y,'ENVENENADO! ☠'); burst(it.x,it.y,'#7dce4a'); sfx.poison(); }
      else if(it.type==='med'){ it.taken=true; player.super=60*8; player.score+=300; sfx.super();
        popup(it.x,it.y-40,'💊 SUPER VITAMINA!','#3498db'); burst(it.x,it.y,'#3498db'); }
    }
  }

  const fireSoda=Math.max(36,115-D*8), fireTrash=Math.max(46,145-D*9),
        fireChef=Math.max(50,155-D*9), pv=1+D*0.055, wspd=1+D*0.09;
  for(const en of enemies){
    if(en.dead) continue;
    en.timer++;
    if(en.type==='trash'){
      en.x+=en.vx*wspd*en.dir;
      const ahead=tileAt(en.x+en.dir*22,en.y-12), below=tileAt(en.x+en.dir*22,en.y+6);
      if(ahead===1||below===0) en.dir*=-1;
      if(Math.floor(en.timer)%fireTrash===0&&Math.abs(en.x-player.x)<420){
        projectiles.push({kind:'trash',x:en.x,y:en.y-20,vx:Math.sign(player.x-en.x)*3.4*pv,vy:-3,t:0}); sfx.shoot(); }
    } else if(en.type==='soda'){
      if(Math.floor(en.timer)%fireSoda===0&&Math.abs(en.x-player.x)<460){
        const dir=Math.sign(player.x-en.x)||1;
        projectiles.push({kind:'soda',x:en.x,y:en.y-26,vx:dir*(2.4+Math.random()*1.4)*pv,vy:-7,t:0}); sfx.shoot(); }
    } else if(en.type==='chef'){
      if(Math.floor(en.timer)%fireChef===0&&Math.abs(en.x-player.x)<460){
        const dir=Math.sign(player.x-en.x)||1;
        projectiles.push({kind:'pfood',x:en.x,y:en.y-26,vx:dir*3*pv,vy:-5.5,t:0}); sfx.shoot(); }
    }
    if(Math.abs(en.x-player.x)<w/2+en.w/2-4&&player.y>en.y-en.h&&player.y-h<en.y){
      if(player.super>0){ en.dead=true; player.score+=250; burst(en.x,en.y-18,'#3498db'); popup(en.x,en.y-40,'NOCAUTE!','#3498db'); sfx.stomp(); }
      else if(player.vy>2&&player.y-h<en.y-en.h*0.5){
        en.dead=true; player.vy=-8; player.score+=200; burst(en.x,en.y-18,'#888'); popup(en.x,en.y-40,'+200','#fff'); sfx.stomp(); }
      else hurt(player.x,player.y-h, en.type==='soda'?'Refri-Bot!':'Ai!');
    }
  }

  for(const p of projectiles){
    p.t++; p.x+=p.vx; p.vy+=0.28; p.y+=p.vy;
    if(tileAt(p.x,p.y)===1){ p.t=999; burst(p.x,p.y,p.kind==='soda'?'#8e44ad':'#777'); }
    if(Math.abs(p.x-player.x)<w/2+10&&p.y>player.y-h-8&&p.y<player.y+8&&p.t<999){
      p.t=999;
      if(player.super>0){ burst(p.x,p.y,'#3498db'); continue; }
      if(p.kind==='soda'){ changeWeight(+10,p.x,p.y); player.slow=80; sfx.junk();
        popup(p.x,p.y-44,'Refrigerante! Lento + açúcar','#8e44ad'); }
      else if(p.kind==='trash') hurt(p.x,p.y,'Lixo na cara! 🗑');
      else hurt(p.x,p.y,'Comida envenenada! ☠');
    }
  }
  projectiles=projectiles.filter(p=>p.t<999&&p.y<ROWS*TILE+100);

  const target=Math.max(0,Math.min(player.x-VW*0.42,COLS*TILE-VW));
  game.camX+=(target-game.camX)*0.12;
  updateFx();

  game.beatT++;
  const interval=Math.max(10,46-player.weight*0.34);
  if(game.beatT>=interval) game.beatT=0;
  const ph=game.beatT; let v=0;
  if(ph===1)v=-4; if(ph===2){v=18; sfx.beat(Math.min(0.22,0.03+player.weight/450));}
  if(ph===3)v=-10; if(ph===4)v=3;
  if(player.weight>88)v+=(Math.random()-.5)*10;
  game.ecg.push(v); if(game.ecg.length>180)game.ecg.shift();
}
function updateFx(){
  for(const pa of particles){ pa.x+=pa.vx; pa.y+=pa.vy; pa.vy+=0.2; pa.t--; }
  particles=particles.filter(p=>p.t>0);
  for(const pp of popups){ pp.y-=0.6; pp.t--; }
  popups=popups.filter(p=>p.t>0);
  if(game.shake>0)game.shake*=0.85;
  if(game.flatline>0){ game.ecg.push(0); if(game.ecg.length>180)game.ecg.shift(); }
}

/* ================= desenho ================= */
const THEMES=(()=>{
  const t=[['#7ad7f0','#c9f3d6'],['#7ad7f0','#c9f3d6'],['#86c5e8','#d8eec4'],['#f0b87a','#f7e3c0']];
  for(let i=4;i<15;i++){ const k=(i-4)/10;
    t.push([`hsl(${260-k*40},${40+k*30}%,${55-k*38}%)`,`hsl(20,${50+k*20}%,${70-k*42}%)`]); }
  return t; })();
function draw(){
  const th=THEMES[game.level]||THEMES[0];
  const bg=ctx.createLinearGradient(0,0,0,VH);
  bg.addColorStop(0,th[0]); bg.addColorStop(1,th[1]);
  ctx.fillStyle=bg; ctx.fillRect(0,0,VW,VH);

  const shx=(Math.random()-.5)*game.shake, shy=(Math.random()-.5)*game.shake;
  ctx.save(); ctx.translate(-game.camX+shx, offY+shy);

  ctx.fillStyle='rgba(120,200,140,0.30)';
  for(let i=0;i<Math.ceil(COLS*TILE/520)+1;i++){
    ctx.beginPath(); ctx.arc(i*520+200,565,180,0,Math.PI*2); ctx.fill(); }
  ctx.fillStyle='rgba(255,255,255,0.8)';
  for(let i=0;i<12;i++){ const cx=(i*430+game.t*0.2)%(COLS*TILE+400)-200, cy=55+(i%3)*50;
    ctx.beginPath(); ctx.arc(cx,cy,22,0,7); ctx.arc(cx+24,cy+6,16,0,7); ctx.arc(cx-22,cy+8,15,0,7); ctx.fill(); }

  const c0=Math.max(0,Math.floor(game.camX/TILE)-1), c1=Math.min(COLS,c0+Math.ceil(VW/TILE)+3);
  for(let r=0;r<ROWS;r++) for(let c=c0;c<c1;c++){
    const t=grid[r][c]; if(!t) continue;
    const x=c*TILE,y=r*TILE;
    if(t===1){ ctx.fillStyle='#8a5a3b'; ctx.fillRect(x,y,TILE,TILE);
      if(r>0&&grid[r-1][c]===0){ ctx.fillStyle='#79c267'; ctx.fillRect(x,y,TILE,12);
        ctx.fillStyle='#a4e08c'; ctx.fillRect(x,y,TILE,5); } }
    else if(t===2){ ctx.fillStyle='#c98c4e'; ctx.fillRect(x,y,TILE,12);
      ctx.fillStyle='#e8b06a'; ctx.fillRect(x,y,TILE,4); }
    else if(t===3){ ctx.fillStyle='#b07a50'; ctx.fillRect(x+1,y+1,TILE-2,TILE-2);
      ctx.strokeStyle='#6e4426'; ctx.lineWidth=2;
      ctx.beginPath(); ctx.moveTo(x+6,y+4); ctx.lineTo(x+18,y+16); ctx.lineTo(x+10,y+30);
      ctx.moveTo(x+28,y+6); ctx.lineTo(x+20,y+20); ctx.stroke(); }
  }
  for(const s of signs) sign(s.x,s.y,s.txt);
  for(const it of items){ if(it.taken)continue;
    const bob=Math.sin((game.t+it.bob*10)*0.07)*4, x=it.x, y=it.y+bob;
    if(it.type==='veg')drawVeg(x,y,it.bob);
    else if(it.type==='junk')drawJunk(x,y,it.bob);
    else if(it.type==='poison')drawPoison(x,y);
    else if(it.type==='med')drawMed(x,y);
    else if(it.type==='flag')drawFlag(it.x,it.y);
  }
  for(const en of enemies){ if(!en.dead)drawEnemy(en); }
  for(const p of projectiles)drawProj(p);
  for(const pa of particles){ ctx.globalAlpha=Math.max(0,pa.t/26); ctx.fillStyle=pa.col;
    ctx.fillRect(pa.x-3,pa.y-3,6,6); ctx.globalAlpha=1; }
  drawPlayer();
  for(const pp of popups){ ctx.globalAlpha=Math.min(1,pp.t/30);
    ctx.font='bold 15px Trebuchet MS'; ctx.textAlign='center';
    ctx.fillStyle='#2b2440'; ctx.fillText(pp.txt,pp.x+1,pp.y+1);
    ctx.fillStyle=pp.col; ctx.fillText(pp.txt,pp.x,pp.y); ctx.globalAlpha=1; }
  ctx.restore();

  if(portrait){ // completa o chão abaixo do mundo no modo retrato
    ctx.fillStyle='#8a5a3b'; ctx.fillRect(0, offY+WORLD_H, VW, VH-(offY+WORLD_H));
    ctx.fillStyle='rgba(0,0,0,0.18)'; ctx.fillRect(0, offY+WORLD_H, VW, VH-(offY+WORLD_H));
  }

  drawHUD();
  if(game.state==='title')drawTitle();
  if(game.state==='dead')drawDead();
  if(game.state==='clear')drawClear();
  if(game.state==='gameover')drawGameOver();
  if(game.state==='gamewin')drawWin();
}
function sign(x,y,txt){
  ctx.fillStyle='#8a5a3b'; ctx.fillRect(x+14,y-26,6,28);
  ctx.fillStyle='#e8c98f'; ctx.fillRect(x-66,y-52,166,30);
  ctx.strokeStyle='#8a5a3b'; ctx.strokeRect(x-66,y-52,166,30);
  ctx.fillStyle='#5a3c20'; ctx.font='bold 10px Trebuchet MS'; ctx.textAlign='center';
  ctx.fillText(txt,x+17,y-33);
}
function drawVeg(x,y,seed){
  const k=Math.floor(seed*10)%3;
  if(k===0){ ctx.fillStyle='#7daf5e'; ctx.fillRect(x-3,y-2,6,12);
    ctx.fillStyle='#3e8a3e'; ctx.beginPath(); ctx.arc(x-6,y-6,7,0,7); ctx.arc(x+6,y-6,7,0,7); ctx.arc(x,y-11,8,0,7); ctx.fill();
  } else if(k===1){ ctx.fillStyle='#ef8b2c'; ctx.beginPath(); ctx.moveTo(x-7,y-8); ctx.lineTo(x+7,y-8); ctx.lineTo(x,y+12); ctx.fill();
    ctx.fillStyle='#5cb85c'; ctx.fillRect(x-5,y-14,3,8); ctx.fillRect(x+2,y-14,3,8); ctx.fillRect(x-1,y-16,3,9);
  } else { ctx.fillStyle='#e74c3c'; ctx.beginPath(); ctx.arc(x,y,10,0,7); ctx.fill();
    ctx.fillStyle='#7daf5e'; ctx.fillRect(x-1,y-14,3,7);
    ctx.fillStyle='rgba(255,255,255,.5)'; ctx.beginPath(); ctx.arc(x-4,y-4,3,0,7); ctx.fill(); }
}
function drawJunk(x,y,seed){
  if(Math.floor(seed*10)%2===0){
    ctx.fillStyle='#f0c419'; ctx.beginPath(); ctx.moveTo(x-12,y-8); ctx.lineTo(x+12,y-8); ctx.lineTo(x,y+12); ctx.fill();
    ctx.fillStyle='#e8a02c'; ctx.fillRect(x-12,y-11,24,5);
    ctx.fillStyle='#c0392b'; ctx.beginPath(); ctx.arc(x-4,y-3,3,0,7); ctx.arc(x+4,y-2,3,0,7); ctx.arc(x,y+4,2.6,0,7); ctx.fill();
  } else {
    ctx.fillStyle='#e8a02c'; ctx.beginPath(); ctx.arc(x,y-4,11,Math.PI,0); ctx.fill();
    ctx.fillStyle='#6e4426'; ctx.fillRect(x-11,y-3,22,5);
    ctx.fillStyle='#5cb85c'; ctx.fillRect(x-12,y+2,24,3);
    ctx.fillStyle='#e8a02c'; ctx.fillRect(x-11,y+5,22,5); }
}
function drawPoison(x,y){
  ctx.fillStyle='rgba(125,206,74,0.25)'; ctx.beginPath(); ctx.arc(x,y,17,0,7); ctx.fill();
  ctx.fillStyle='#c98c4e'; ctx.beginPath(); ctx.moveTo(x-9,y+8); ctx.quadraticCurveTo(x-12,y-8,x,y-12);
  ctx.quadraticCurveTo(x+12,y-8,x+9,y+8); ctx.fill();
  ctx.fillStyle='#7dce4a'; const b=game.t*0.1;
  ctx.beginPath(); ctx.arc(x-5+Math.sin(b)*2,y-2,2.5,0,7); ctx.arc(x+5,y+1+Math.cos(b)*2,2,0,7);
  ctx.arc(x,y-16-((game.t*0.5)%8),2,0,7); ctx.fill();
}
function drawMed(x,y){
  const g=Math.sin(game.t*0.15)*0.3+0.6;
  ctx.fillStyle=`rgba(80,160,255,${g*0.3})`; ctx.beginPath(); ctx.arc(x,y,20,0,7); ctx.fill();
  ctx.save(); ctx.translate(x,y); ctx.rotate(-0.6);
  ctx.fillStyle='#3498db'; ctx.beginPath(); ctx.arc(-5,0,7,Math.PI/2,Math.PI*1.5); ctx.fillRect(-5,-7,5,14); ctx.fill();
  ctx.fillStyle='#fff'; ctx.beginPath(); ctx.arc(5,0,7,-Math.PI/2,Math.PI/2); ctx.fillRect(0,-7,5,14); ctx.fill();
  ctx.restore();
}
function drawFlag(x,y){
  ctx.fillStyle='#555'; ctx.fillRect(x-3,y-110,6,146);
  const wob=Math.sin(game.t*0.1)*4;
  ctx.fillStyle='#5cb85c'; ctx.beginPath(); ctx.moveTo(x+3,y-110); ctx.lineTo(x+58+wob,y-94); ctx.lineTo(x+3,y-78); ctx.fill();
  ctx.fillStyle='#fff'; ctx.font='bold 12px Trebuchet MS'; ctx.textAlign='center'; ctx.fillText('META',x+26,y-90);
}
function drawEnemy(en){
  const x=en.x,y=en.y;
  if(en.type==='soda'){
    ctx.fillStyle='#8e44ad'; ctx.fillRect(x-17,y-40,34,40);
    ctx.fillStyle='#6c3483'; ctx.fillRect(x-17,y-40,34,10);
    ctx.fillStyle='#fff'; ctx.fillRect(x-11,y-26,9,12); ctx.fillRect(x+3,y-26,9,12);
    ctx.fillStyle='#2b2440'; const lx=Math.sign(player.x-x)*2;
    ctx.fillRect(x-9+lx,y-23,4,5); ctx.fillRect(x+5+lx,y-23,4,5);
    ctx.fillStyle='#f0c419'; ctx.fillRect(x-8,y-10,16,4);
  } else if(en.type==='trash'){
    ctx.fillStyle='#6b7770'; ctx.beginPath(); ctx.arc(x,y-16,18,0,7); ctx.fill();
    ctx.fillStyle='#525d57'; ctx.fillRect(x-20,y-38,40,8);
    ctx.fillStyle='#fff'; ctx.beginPath(); ctx.arc(x-6,y-18,5,0,7); ctx.arc(x+6,y-18,5,0,7); ctx.fill();
    ctx.fillStyle='#2b2440'; ctx.beginPath(); ctx.arc(x-6+en.dir*2,y-18,2.4,0,7); ctx.arc(x+6+en.dir*2,y-18,2.4,0,7); ctx.fill();
    ctx.strokeStyle='#3d463f'; ctx.lineWidth=3;
    ctx.beginPath(); ctx.moveTo(x-8,y-2); ctx.lineTo(x-10,y); ctx.moveTo(x+8,y-2); ctx.lineTo(x+10,y); ctx.stroke();
    ctx.fillStyle='#9b59b6'; ctx.beginPath(); ctx.arc(x+en.dir*14,y-30,4,0,7); ctx.fill();
  } else {
    ctx.fillStyle='#2b2440'; ctx.beginPath(); ctx.arc(x,y-18,16,0,7); ctx.fill();
    ctx.fillStyle='#fff'; ctx.fillRect(x-12,y-46,24,14);
    ctx.beginPath(); ctx.arc(x-10,y-46,7,0,7); ctx.arc(x,y-49,8,0,7); ctx.arc(x+10,y-46,7,0,7); ctx.fill();
    ctx.fillStyle='#e74c3c'; ctx.beginPath(); ctx.arc(x-6,y-20,3,0,7); ctx.arc(x+6,y-20,3,0,7); ctx.fill();
    ctx.strokeStyle='#7dce4a'; ctx.lineWidth=2; ctx.beginPath(); ctx.moveTo(x-8,y-8); ctx.quadraticCurveTo(x,y-4,x+8,y-8); ctx.stroke(); }
}
function drawProj(p){
  if(p.kind==='soda'){ ctx.save(); ctx.translate(p.x,p.y); ctx.rotate(p.t*0.25);
    ctx.fillStyle='#8e44ad'; ctx.fillRect(-6,-9,12,18);
    ctx.fillStyle='#ccc'; ctx.fillRect(-6,-9,12,3); ctx.fillRect(-6,6,12,3); ctx.restore();
  } else if(p.kind==='trash'){ ctx.fillStyle='#525d57'; ctx.beginPath(); ctx.arc(p.x,p.y,9,0,7); ctx.fill();
    ctx.fillStyle='#6b7770'; ctx.fillRect(p.x-3,p.y-13,6,6);
  } else { ctx.fillStyle='#c98c4e'; ctx.beginPath(); ctx.arc(p.x,p.y,8,0,7); ctx.fill();
    ctx.fillStyle='#7dce4a'; ctx.beginPath(); ctx.arc(p.x-2,p.y-2,2.5,0,7); ctx.arc(p.x+3,p.y+2,2,0,7); ctx.fill(); }
}
function drawPlayer(){
  const sz=pSize(), w=sz.w, h=sz.h, s=sz.s, x=player.x, y=player.y;
  if(player.invuln>0&&game.t%8<4&&game.state==='play')return;
  ctx.save(); ctx.translate(x,y);
  if((game.state==='dead'||game.state==='gameover')&&game.cause==='heart')
    ctx.rotate(Math.min(player.deadAnim*0.04,Math.PI/2));
  if(player.super>0){ const g=Math.sin(game.t*0.3)*0.2+0.5;
    ctx.fillStyle=`hsla(${game.t*6%360},90%,60%,${g*0.45})`;
    ctx.beginPath(); ctx.arc(0,-h/2,w*0.85,0,7); ctx.fill(); }
  const leg=player.onGround?Math.sin(player.walk*4)*5:3;
  ctx.strokeStyle='#c05a28'; ctx.lineWidth=5; ctx.lineCap='round';
  ctx.beginPath(); ctx.moveTo(-w*0.22,-6); ctx.lineTo(-w*0.22+leg*0.5,0);
  ctx.moveTo(w*0.22,-6); ctx.lineTo(w*0.22-leg*0.5,0); ctx.stroke();
  ctx.lineWidth=4;
  ctx.beginPath();
  ctx.moveTo(-w*0.46,-h*0.5); ctx.lineTo(-w*0.46-4,-h*0.5+6+leg*0.4);
  ctx.moveTo(w*0.46,-h*0.5); ctx.lineTo(w*0.46+4,-h*0.5+6-leg*0.4); ctx.stroke();
  const stress=Math.max(0,(player.weight-70)/30);
  const body=ctx.createRadialGradient(0,-h*0.6,2,0,-h*0.5,w*0.7);
  body.addColorStop(0,`rgb(255,${190-stress*60},${90-stress*40})`);
  body.addColorStop(1,`rgb(${230-stress*20},${120-stress*50},40)`);
  ctx.fillStyle=body;
  ctx.beginPath(); ctx.ellipse(0,-h/2,w/2,h/2,0,0,7); ctx.fill();
  const belly=0.26+(player.weight/100)*0.16;
  ctx.fillStyle='rgba(255,235,200,0.85)';
  ctx.beginPath(); ctx.ellipse(0,-h*0.34,w*belly,h*0.32,0,0,7); ctx.fill();
  if(player.weight>78){ ctx.fillStyle='rgba(240,160,90,0.9)';
    ctx.beginPath(); ctx.ellipse(player.face*2,-h*0.46,w*0.26,h*0.1,0,0,7); ctx.fill(); }
  ctx.strokeStyle='#c05a28'; ctx.lineWidth=3;
  ctx.beginPath(); ctx.moveTo(0,-h); ctx.quadraticCurveTo(player.face*5,-h-8,player.face*8,-h-5); ctx.stroke();
  const ex=player.face*3;
  ctx.fillStyle='#fff';
  ctx.beginPath(); ctx.arc(-7*s+ex,-h*0.72,5.5,0,7); ctx.arc(7*s+ex,-h*0.72,5.5,0,7); ctx.fill();
  ctx.fillStyle='#2b2440';
  if(game.state==='dead'||game.state==='gameover'){ ctx.font='bold 10px monospace'; ctx.textAlign='center';
    ctx.fillText('✕',-7*s+ex,-h*0.72+3); ctx.fillText('✕',7*s+ex,-h*0.72+3); }
  else { ctx.beginPath(); ctx.arc(-7*s+ex+player.face*1.5,-h*0.72,2.6,0,7); ctx.arc(7*s+ex+player.face*1.5,-h*0.72,2.6,0,7); ctx.fill(); }
  ctx.fillStyle='rgba(255,120,120,0.5)';
  ctx.beginPath(); ctx.arc(-11*s,-h*0.6,2.5+s*1.6,0,7); ctx.arc(11*s,-h*0.6,2.5+s*1.6,0,7); ctx.fill();
  ctx.strokeStyle='#2b2440'; ctx.lineWidth=2; ctx.beginPath();
  if(player.weight>85) ctx.arc(player.face*2,-h*0.55,4,0.2,Math.PI-0.2,true);
  else ctx.arc(player.face*2,-h*0.58,4,0.2,Math.PI-0.2);
  ctx.stroke();
  if(player.weight>85&&game.state==='play'){
    ctx.fillStyle='#7ad7f0'; const d=(game.t%30)/30;
    ctx.beginPath(); ctx.arc(w*0.45,-h*0.8+d*14,3,0,7); ctx.fill(); }
  ctx.restore();
}
function drawHUD(){
  const pw = portrait? VW-20 : 420;
  ctx.fillStyle='rgba(255,250,240,0.92)';
  ctx.fillRect(10,10,pw,74); ctx.strokeStyle='#2b2440'; ctx.lineWidth=2; ctx.strokeRect(10,10,pw,74);
  for(let i=0;i<3;i++){ ctx.font='22px serif'; ctx.textAlign='left';
    ctx.fillText(i<player.hearts?'❤️':'🖤',20+i*28,38); }
  ctx.fillStyle='#2b2440'; ctx.font='bold 13px Trebuchet MS';
  ctx.fillText('FASE '+(game.level+1)+'/'+LEVELS.length+' • '+player.score+' pts • 🍀×'+(player.lives||0),118,33);
  if(player.super>0){ ctx.fillStyle='#3498db'; ctx.fillText('💊 '+Math.ceil(player.super/60)+'s',pw-70,33); }
  ctx.fillStyle='#2b2440'; ctx.font='bold 11px Trebuchet MS'; ctx.fillText('PESO',20,58);
  const barW = pw-170;
  ctx.fillStyle='#ddd'; ctx.fillRect(60,48,barW,14);
  const frac=(player.weight-20)/80;
  const col=player.weight<55?'#5cb85c':player.weight<80?'#f0c419':'#e74c3c';
  ctx.fillStyle=col; ctx.fillRect(60,48,barW*frac,14);
  ctx.fillStyle='#8a5a3b'; ctx.fillRect(60+barW*(50/80)-1,46,2,18);
  ctx.fillStyle='#000'; ctx.fillRect(60+barW-2,46,3,18);
  ctx.fillStyle='#2b2440'; ctx.font='10px Trebuchet MS';
  ctx.fillText(Math.round(player.weight)+' kg',66+barW,59); ctx.fillText('💀100',66+barW,71);
  if(player.weight>=88&&game.t%30<15&&game.state==='play'){
    ctx.fillStyle='#e74c3c'; ctx.font='bold 12px Trebuchet MS';
    ctx.fillText('⚠ RISCO DE INFARTO! Coma legumes!',60,78);
  } else { ctx.fillStyle='#888'; ctx.font='10px Trebuchet MS';
    ctx.fillText('magro = ágil | 70kg+ quebra paredes | 100 = 💀 | M = som',60,78); }
  // ECG
  let ex,ey,ew,eh;
  if(portrait){ ex=10; ey=90; ew=VW-20; eh=60; }
  else { ex=440; ey=10; ew=Math.min(240,VW-450); eh=74; }
  ctx.fillStyle='#101820'; ctx.fillRect(ex,ey,ew,eh);
  ctx.strokeStyle='#2b2440'; ctx.strokeRect(ex,ey,ew,eh);
  ctx.strokeStyle=game.flatline?'#e74c3c':(player.weight>85?'#f0c419':'#39e07a');
  ctx.lineWidth=2; ctx.beginPath();
  const n=game.ecg.length;
  for(let i=0;i<n;i++){ const px=ex+6+(i/179)*(ew-12), py=ey+eh/2-game.ecg[i];
    i===0?ctx.moveTo(px,py):ctx.lineTo(px,py); }
  ctx.stroke();
  ctx.fillStyle=game.flatline?'#e74c3c':'#39e07a'; ctx.font='bold 11px monospace'; ctx.textAlign='left';
  const bpm=game.flatline?0:Math.round(60+player.weight*1.3);
  ctx.fillText('♥ '+bpm+' bpm'+(muted?' 🔇':''),ex+8,ey+14);
}
function panel(title,lines,col){
  ctx.fillStyle='rgba(20,15,40,0.78)'; ctx.fillRect(0,0,VW,VH);
  const w=Math.min(620,VW-24), x=(VW-w)/2, y=Math.max(60,(VH-360)/2), h=340;
  ctx.fillStyle='#fffaf0'; ctx.fillRect(x,y,w,h);
  ctx.strokeStyle=col; ctx.lineWidth=6; ctx.strokeRect(x,y,w,h);
  ctx.fillStyle=col; ctx.font='bold '+(portrait?28:40)+'px Trebuchet MS'; ctx.textAlign='center';
  ctx.fillText(title,VW/2,y+58);
  ctx.fillStyle='#2b2440'; ctx.font=(portrait?12:16)+'px Trebuchet MS';
  lines.forEach((l,i)=>ctx.fillText(l,VW/2,y+100+i*(portrait?24:28)));
  return y+h;
}
function drawTitle(){
  const by=panel('GULOSO 🥦',[
    'O bichinho que come para SOBREVIVER... ou morrer tentando.',
    '15 FASES: 1-4 tranquilas; da 5 em diante a dificuldade SÓ SOBE,',
    'até a fase 15: "O IMPOSSÍVEL" 💀💀💀 (fases 13+ não curam ❤)',
    '🥦 emagrece e acelera • 🍕 incha (70kg+ quebra paredes!)',
    '💀 100kg = infarto • desvie de refri, lixo e veneno (verde!)',
    '💊 Vitamina = SUPER • 🍀 3 vidas e depois... GAME OVER',
    '← → mover • ESPAÇO pular • pise nos inimigos • M = som'
  ],'#5cb85c');
  ctx.fillStyle='#5cb85c'; ctx.font='bold '+(portrait?15:20)+'px Trebuchet MS';
  if(game.t%60<40) ctx.fillText('Aperte ESPAÇO (ou toque) para começar',VW/2,by+34);
}
function drawDead(){
  const msgs={
    heart:['💔 INFARTO!','O coração do Guloso não aguentou tanta gordura.','Dica: coma legumes ANTES da barra chegar em 100.'],
    hp:['☠ NOCAUTEADO!','Lixo, veneno e inimigos venceram desta vez.','Dica: pise na cabeça deles ou use a vitamina 💊.'],
    fall:['🕳 CAIU NO BURACO!','Quanto mais magro, mais longe o Guloso pula.','Dica: coma legumes antes de pulos difíceis.']
  }[game.cause]||['FIM'];
  panel(msgs[0],['',msgs[1],msgs[2],'',
    'Vidas restantes: '+'🍀'.repeat(player.lives),
    'Fase '+(game.level+1)+' • '+player.score+' pts','',
    'ESPAÇO / toque para tentar de novo'],'#e74c3c');
}
function drawGameOver(){
  panel('💀 GAME OVER 💀',[
    'As 3 vidas do Guloso acabaram...',
    '',
    'Você chegou até a fase '+(game.level+1)+' de 15:',
    '"'+LEVELS[game.level].name+'"',
    '',
    'Pontuação final: '+player.score,
    '',
    'ESPAÇO / toque para recomeçar do início'
  ],'#e74c3c');
}
function drawClear(){
  const nx=LEVELS[game.level+1];
  const heal=game.level+1<12;
  const warn= nx.d>=11? '💀 A PRÓXIMA É "O IMPOSSÍVEL". Reze.' :
              nx.d>=9 ? '☠ Próxima: "'+nx.name+'" — brutal e SEM cura de ❤!' :
              nx.d>=3 ? '⚠ Próxima: "'+nx.name+'" (dificuldade '+nx.d+'/11)' :
                        'Próxima: "'+nx.name+'"';
  panel('✅ FASE '+(game.level+1)+'/15!',[
    '"'+LEVELS[game.level].name+'" vencida!',
    '',
    'Peso: '+Math.round(player.weight)+' kg'+(heal?' • +1 ❤ recuperado':' • SEM cura de ❤!'),
    'Pontuação: '+player.score,
    '',
    warn,
    '',
    'ESPAÇO / toque para continuar'
  ],'#5cb85c');
}
function drawWin(){
  panel('🏆 GULOSO, O IMPOSSÍVEL!',[
    'VOCÊ VENCEU AS 15 FASES — até "O Impossível"!',
    'Coração batendo forte, lenda confirmada.',
    '',
    'Peso final: '+Math.round(player.weight)+' kg',
    'Pontuação final: '+player.score,
    '',
    'Equilíbrio é tudo: nem só salada, nem só pizza.',
    'ESPAÇO / toque para voltar ao início'
  ],'#f0c419');
}

/* ================= responsividade ================= */
function fit(){
  portrait = window.innerHeight > window.innerWidth;
  if(portrait){
    VW=540;
    VH=Math.max(780,Math.min(1040,Math.round(VW*window.innerHeight/window.innerWidth)));
    offY=170;
  } else { VW=960; VH=540; offY=0; }
  cv.width=VW; cv.height=VH;
  const r=Math.min(window.innerWidth/VW, window.innerHeight/VH);
  cv.style.width=(VW*r)+'px'; cv.style.height=(VH*r)+'px';
}

/* ================= loop ================= */
buildLevel(0); resetPlayer(true);
let rafId=0;
function loop(){ update(); tickMusic(); draw(); rafId=requestAnimationFrame(loop); }
window.addEventListener('keydown',onKeyDown);
window.addEventListener('keyup',onKeyUp);
window.addEventListener('resize',fit);
bindTouch(btnL,'ArrowLeft'); bindTouch(btnR,'ArrowRight'); bindTouch(btnJ,'Space');
fit(); loop();

return function destroy(){
  cancelAnimationFrame(rafId);
  window.removeEventListener('keydown',onKeyDown);
  window.removeEventListener('keyup',onKeyUp);
  window.removeEventListener('resize',fit);
  for(const [el,on,off] of touchHandlers){
    el.removeEventListener('pointerdown',on); el.removeEventListener('pointerup',off);
    el.removeEventListener('pointerleave',off); el.removeEventListener('pointercancel',off);
  }
  if(AC){ try{AC.close();}catch(e){} }
};
}

const btnBase = {
  position: "absolute", bottom: "3vh",
  width: "17vmin", height: "17vmin", minWidth: 64, minHeight: 64,
  borderRadius: "50%", background: "rgba(255,255,255,.18)",
  border: "3px solid rgba(255,255,255,.5)", color: "#fff",
  fontSize: "7vmin", display: "flex", alignItems: "center",
  justifyContent: "center", fontWeight: "bold",
  touchAction: "none", userSelect: "none", WebkitUserSelect: "none"
};

export default function Guloso() {
  const cvRef = useRef(null);
  const bLRef = useRef(null), bRRef = useRef(null), bJRef = useRef(null);
  const [touch] = useState(() =>
    typeof window !== "undefined" &&
    window.matchMedia && window.matchMedia("(pointer: coarse)").matches
  );

  useEffect(() => {
    const destroy = startGuloso(cvRef.current, bLRef.current, bRRef.current, bJRef.current);
    return destroy;
  }, []);

  return (
    <div style={{
      position: "fixed", inset: 0, background: "#1b1530",
      display: "flex", alignItems: "center", justifyContent: "center",
      overflow: "hidden", touchAction: "none", userSelect: "none",
      fontFamily: '"Trebuchet MS","Segoe UI",sans-serif'
    }}>
      <canvas ref={cvRef} width={960} height={540}
        style={{ borderRadius: 8, boxShadow: "0 10px 40px rgba(0,0,0,.5)",
                 maxWidth: "100vw", maxHeight: "100vh" }} />
      {touch && (
        <>
          <div ref={bLRef} style={{ ...btnBase, left: "4vw" }}>◀</div>
          <div ref={bRRef} style={{ ...btnBase, left: "calc(4vw + 20vmin)" }}>▶</div>
          <div ref={bJRef} style={{ ...btnBase, right: "4vw", fontSize: "4.5vmin" }}>PULAR</div>
        </>
      )}
    </div>
  );
}

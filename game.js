(() => {
  'use strict';
  const canvas = document.getElementById('battlefield');
  const ctx = canvas.getContext('2d');
  const W = 1000, H = 700;
  const zones = [
    {name:'RIVER NORTH',x:714,y:168,people:2, rescued:0,progress:0},
    {name:'OLD TOWN',x:632,y:393,people:3,rescued:0,progress:0},
    {name:'NAVY PIER',x:800,y:478,people:2,rescued:0,progress:0}
  ];
  const units = [
    {id:0,name:'ALPHA TEAM',role:'RIFLE SQUAD',icon:'A',type:'rifle',x:210,y:343,hp:100,maxHp:100,speed:53,range:153,damage:15,rate:.72,cool:0,target:null,order:'hold',kills:0},
    {id:1,name:'MEDIC 2',role:'FIELD MEDIC',icon:'+',type:'medic',x:250,y:400,hp:100,maxHp:100,speed:58,range:112,damage:8,rate:1.15,cool:0,target:null,order:'hold',kills:0},
    {id:2,name:'IRONCLAD 6',role:'ARMORED UNIT',icon:'▰',type:'vehicle',x:176,y:423,hp:100,maxHp:100,speed:34,range:185,damage:28,rate:.95,cool:0,target:null,order:'hold',kills:0}
  ];
  const zombies=[];
  const bullets=[];
  const effects=[];
  const state={active:false,paused:false,ended:false,selected:0,order:'move',time:0,last:0,nextWave:24,wave:0,supply:480,integrity:100,kills:0,survivors:0,zoom:1,cameraX:0,cameraY:0,grid:false,toastTimer:0,sound:false,spawned:12};
  const colors={road:'#38423d',roadEdge:'#525c55',block:'#222b27',building:'#39443e',roof:'#303a35',friendly:'#c7ed6c',red:'#ec7564',mint:'#8ee0bb'};
  let pixelRatio=1, viewW=0,viewH=0;
  const buildings=[
    [53,60,98,84],[177,52,104,92],[304,58,101,84],[427,48,110,98],[548,58,88,86],[664,49,91,87],[789,48,107,91],[915,70,53,78],
    [52,190,90,86],[166,185,119,98],[312,192,96,83],[434,181,105,98],[561,188,104,90],[687,190,93,83],[810,184,97,98],[931,188,43,86],
    [48,315,93,94],[164,316,106,91],[302,310,112,100],[438,316,100,85],[567,312,94,93],[694,313,87,93],[814,312,103,98],[937,318,41,80],
    [52,451,92,93],[172,444,107,99],[308,451,92,84],[431,444,111,94],[560,445,99,88],[689,446,87,83],[814,444,99,91],[936,445,45,83],
    [56,584,99,72],[187,584,94,74],[314,580,106,77],[454,584,98,72],[583,581,89,76]
  ];
  const parks=[[720,550,250,125],[4,535,37,130],[375,560,55,95]];
  const unitCards=document.getElementById('unit-list');
  const rescueList=document.getElementById('rescue-list');
  const $=id=>document.getElementById(id);
  const clamp=(v,a,b)=>Math.max(a,Math.min(b,v));
  const dist=(a,b)=>Math.hypot(a.x-b.x,a.y-b.y);
  const seeded=(n)=>{const x=Math.sin(n*127.1+311.7)*43758.5453;return x-Math.floor(x)};
  function makeUi(){
    unitCards.innerHTML=units.map(u=>`<div class="unit-card ${u.id===state.selected?'selected':''}" data-unit="${u.id}"><div class="unit-avatar ${u.type}">${u.icon}</div><div class="unit-info"><b>${u.name}</b><small>${u.role}</small></div><div class="unit-vitals"><b>${Math.ceil(u.hp)}%</b><span class="health-track"><i style="width:${u.hp}%"></i></span></div></div>`).join('');
    unitCards.querySelectorAll('.unit-card').forEach(el=>el.addEventListener('click',()=>selectUnit(+el.dataset.unit)));
    rescueList.innerHTML=zones.map((z,i)=>`<div class="rescue-zone" data-zone="${i}"><span class="zone-symbol ${z.rescued===z.people?'rescued':''}">${z.rescued===z.people?'✓':'⌖'}</span><span class="zone-info"><b>${z.name}</b><small>${z.rescued===z.people?'ZONE CLEARED':z.rescued?`${z.rescued} / ${z.people} RESCUED`:'CIVILIANS WAITING'}</small></span><span class="zone-count ${z.rescued===z.people?'safe':''}">${z.rescued===z.people?'SAFE':`${z.people-z.rescued} ×`}</span></div>`).join('');
    rescueList.querySelectorAll('.rescue-zone').forEach(el=>el.addEventListener('click',()=>{state.order='rescue';setOrderButton();const u=units[state.selected],z=zones[+el.dataset.zone];u.target={x:z.x,y:z.y};u.order='rescue';setHint(`Moving to ${z.name}. Stay nearby to complete evacuation.`);showToast(`RESCUE ORDER // ${z.name}`)}));
  }
  function selectUnit(id){state.selected=id;document.querySelectorAll('.unit-card').forEach(c=>c.classList.toggle('selected',+c.dataset.unit===id));}
  function setHint(text){$('command-hint').innerHTML=`<span class="hint-cross">⌖</span><span>${text}</span>`}
  function showToast(text){const el=$('map-toast');el.textContent=text;el.classList.add('show');clearTimeout(state.toastTimer);state.toastTimer=setTimeout(()=>el.classList.remove('show'),1800)}
  function setOrderButton(){document.querySelectorAll('.order-btn').forEach(b=>b.classList.toggle('active',b.dataset.order===state.order));const hints={move:'Choose a destination on the map.',attack:'Select an infected target to engage.',hold:'Squad will hold position and defend nearby.',rescue:'Select a marked rescue zone on the map.'};setHint(hints[state.order]||hints.move)}
  function addZombie(x,y,hp=34){zombies.push({x,y,hp,maxHp:hp,speed:8+Math.random()*3,attack:0,stun:0,seed:Math.random()*8})}
  for(let i=0;i<12;i++){const side=i%4;let x=side===0?30:side===1?970:90+seeded(i)*820;let y=side===2?35:side===3?665:85+seeded(i+14)*500;addZombie(x,y,34)}
  function resize(){const r=canvas.getBoundingClientRect();if(!r.width||!r.height)return;pixelRatio=Math.min(devicePixelRatio||1,2);viewW=r.width;viewH=r.height;canvas.width=Math.round(r.width*pixelRatio);canvas.height=Math.round(r.height*pixelRatio);ctx.setTransform(pixelRatio,0,0,pixelRatio,0,0)}
  new ResizeObserver(resize).observe(canvas);window.addEventListener('resize',resize);resize();
  function worldPoint(e){const r=canvas.getBoundingClientRect();const nx=(e.clientX-r.left)/r.width*W,ny=(e.clientY-r.top)/r.height*H;return{x:clamp(nx/state.zoom+state.cameraX,0,W),y:clamp(ny/state.zoom+state.cameraY,0,H)}}
  function onMapClick(e){if(state.ended)return;const p=worldPoint(e);if(!state.active){showToast('DEPLOY FORCES TO BEGIN OPERATION');return}
    const hitUnit=units.find(u=>Math.hypot(u.x-p.x,u.y-p.y)<18/state.zoom);if(hitUnit){selectUnit(hitUnit.id);return}
    const z=zones.find(q=>Math.hypot(q.x-p.x,q.y-p.y)<27/state.zoom);const u=units[state.selected];
    if(state.order==='rescue'){if(z){u.target={x:z.x,y:z.y};u.order='rescue';showToast(`RESCUE ORDER // ${z.name}`)}else showToast('SELECT A MARKED RESCUE ZONE');return}
    if(state.order==='attack'){const enemy=zombies.reduce((best,enemy)=>Math.hypot(enemy.x-p.x,enemy.y-p.y)<20/state.zoom&&(!best||dist(enemy,p)<dist(best,p))?enemy:best,null);if(enemy){u.target=enemy;u.order='attack';showToast('ENGAGE HOSTILE')}else showToast('SELECT AN INFECTED TARGET');return}
    if(state.order==='hold'){u.target=null;u.order='hold';showToast(`${u.name} HOLDING POSITION`);return}
    u.target=p;u.order='move';showToast(`${u.name} MOVING TO GRID`);
  }
  canvas.addEventListener('click',onMapClick);
  canvas.addEventListener('contextmenu',e=>{e.preventDefault();if(!state.active)return;const u=units[state.selected];u.target=worldPoint(e);u.order='move';state.order='move';setOrderButton();showToast(`${u.name} MOVING TO GRID`)});
  document.querySelectorAll('.order-btn').forEach(b=>b.addEventListener('click',()=>{state.order=b.dataset.order;setOrderButton()}));
  $('deploy-btn').addEventListener('click',()=>{if(state.ended){resetGame();return}if(state.active){togglePause();return}state.active=true;state.last=performance.now();$('deploy-btn').innerHTML='<span>Ⅱ</span> OPERATION LIVE <small>CLICK TO PAUSE</small>'; $('deploy-btn').classList.add('live');$('mission-status').classList.add('active');$('mission-status').lastElementChild.textContent='Operation live · units deployed';showToast('OPERATION LAKEFRONT // GO GO GO');setHint('Orders are live. Select a unit and issue commands.');for(const u of units)u.order='hold';makeUi()});
  $('pause-btn').addEventListener('click',togglePause);
  function togglePause(){if(!state.active||state.ended)return;state.paused=!state.paused;$('pause-shade').classList.toggle('visible',state.paused);$('pause-btn').textContent=state.paused?'▶':'Ⅱ';if(!state.paused)state.last=performance.now()}
  $('sound-btn').addEventListener('click',e=>{state.sound=!state.sound;e.currentTarget.style.color=state.sound?'var(--lime)':'';showToast(state.sound?'AUDIO SIGNAL ENABLED':'AUDIO SIGNAL MUTED')});
  document.addEventListener('keydown',e=>{if(e.code==='Space'){e.preventDefault();togglePause()}if(e.key==='Escape'&&state.active)togglePause();const keys={m:'move',a:'attack',h:'hold',r:'rescue'};if(keys[e.key.toLowerCase()]){state.order=keys[e.key.toLowerCase()];setOrderButton()}});
  $('zoom-in').onclick=()=>setZoom(state.zoom+.15);$('zoom-out').onclick=()=>setZoom(state.zoom-.15);$('zoom-fit').onclick=()=>{state.zoom=1;state.cameraX=0;state.cameraY=0;$('zoom-label').textContent='100%'};
  $('grid-toggle').onclick=()=>{state.grid=!state.grid;$('grid-toggle').style.color=state.grid?'var(--lime)':''};
  function setZoom(value){state.zoom=clamp(value,1,1.6);state.cameraX=(W-W/state.zoom)/2;state.cameraY=(H-H/state.zoom)/2;$('zoom-label').textContent=`${Math.round(state.zoom*100)}%`}
  function drawMap(){
    ctx.setTransform(pixelRatio*viewW/W,0,0,pixelRatio*viewH/H,0,0);ctx.clearRect(0,0,W,H);ctx.save();ctx.scale(state.zoom,state.zoom);ctx.translate(-state.cameraX,-state.cameraY);
    ctx.fillStyle='#34413a';ctx.fillRect(0,0,W,H);
    // block terrain and green courtyards
    for(let i=0;i<parks.length;i++){let [x,y,w,h]=parks[i];ctx.fillStyle='#344c3b';ctx.fillRect(x,y,w,h);ctx.fillStyle='#455f44';ctx.fillRect(x+5,y+5,w-10,h-10);ctx.strokeStyle='#71835b55';ctx.lineWidth=1;ctx.strokeRect(x+5,y+5,w-10,h-10);for(let j=0;j<8;j++){const tx=x+12+seeded(i*40+j)*Math.max(10,w-24),ty=y+12+seeded(i*51+j+5)*Math.max(10,h-24);tree(tx,ty,3+seeded(j+3)*3)}}
    // city road lattice
    ctx.fillStyle=colors.road;for(let y of [155,282,414,550])ctx.fillRect(0,y-14,W,28);for(let x of [145,286,420,550,676,800,927])ctx.fillRect(x-14,0,28,H);
    // avenue lane markers
    ctx.strokeStyle='#a9b09a35';ctx.lineWidth=1;ctx.setLineDash([7,12]);for(let y of [155,282,414,550]){ctx.beginPath();ctx.moveTo(0,y);ctx.lineTo(W,y);ctx.stroke()}for(let x of [145,286,420,550,676,800,927]){ctx.beginPath();ctx.moveTo(x,0);ctx.lineTo(x,H);ctx.stroke()}ctx.setLineDash([]);
    // water edge / riverside
    ctx.fillStyle='#273a3a';ctx.fillRect(973,0,27,700);ctx.fillStyle='#35504e';for(let y=0;y<700;y+=21){ctx.fillRect(978,y,22,1)}ctx.strokeStyle='#739083';ctx.lineWidth=2;ctx.beginPath();ctx.moveTo(973,0);ctx.lineTo(973,700);ctx.stroke();
    // buildings
    buildings.forEach((b,i)=>drawBuilding(...b,i));
    // street markings and cars
    for(let i=0;i<23;i++){const x=26+seeded(i+99)*930,y=[155,282,414,550][i%4]+(i%2?8:-8);ctx.save();ctx.translate(x,y);ctx.rotate(i%2?0:Math.PI/2);ctx.fillStyle=i%3?'#66716a':'#8d765a';roundRect(-7,-3,14,6,1);ctx.fill();ctx.fillStyle='#aeb8a8';ctx.fillRect(-4,-2,5,4);ctx.restore()}
    // grid toggle
    if(state.grid){ctx.strokeStyle='#b6d78320';ctx.lineWidth=1;for(let x=0;x<=W;x+=50){ctx.beginPath();ctx.moveTo(x,0);ctx.lineTo(x,H);ctx.stroke()}for(let y=0;y<=H;y+=50){ctx.beginPath();ctx.moveTo(0,y);ctx.lineTo(W,y);ctx.stroke()}}
    // evacuation perimeter and location
    ctx.save();ctx.setLineDash([5,5]);ctx.strokeStyle='#c7ed6c9c';ctx.lineWidth=1.5;ctx.beginPath();ctx.arc(842,535,57,0,Math.PI*2);ctx.stroke();ctx.setLineDash([]);ctx.fillStyle='#c7ed6c13';ctx.beginPath();ctx.arc(842,535,54,0,Math.PI*2);ctx.fill();ctx.restore();drawEvac(842,535);
    zones.forEach((z,i)=>drawZone(z,i));
    // movement paths
    units.forEach(u=>{if(u.target&&u.order!=='attack'){ctx.strokeStyle='#c7ed6c66';ctx.lineWidth=1;ctx.setLineDash([3,5]);ctx.beginPath();ctx.moveTo(u.x,u.y);ctx.lineTo(u.target.x,u.target.y);ctx.stroke();ctx.setLineDash([]);ctx.beginPath();ctx.arc(u.target.x,u.target.y,5,0,Math.PI*2);ctx.strokeStyle='#d9f78d';ctx.stroke()}});
    zombies.forEach(drawZombie);bullets.forEach(drawBullet);units.forEach(drawUnit);
    effects.forEach(drawEffect);
    ctx.restore();
  }
  function roundRect(x,y,w,h,r){ctx.beginPath();ctx.roundRect(x,y,w,h,r)}
  function drawBuilding(x,y,w,h,i){ctx.fillStyle='#1d2521';ctx.fillRect(x-4,y-4,w+8,h+8);ctx.fillStyle=i%6===0?'#44514a':'#3a4540';ctx.fillRect(x,y,w,h);ctx.fillStyle=i%4===0?'#4a554d':'#303a35';ctx.fillRect(x+4,y+4,w-8,h-8);ctx.fillStyle='#657068';ctx.fillRect(x+8,y+8,w-16,3);ctx.fillStyle='#46524a';ctx.fillRect(x+9,y+16,w-18,2);
    const cols=Math.max(2,Math.floor((w-18)/18)),rows=Math.max(2,Math.floor((h-25)/18));for(let r=0;r<rows;r++)for(let c=0;c<cols;c++){const wx=x+9+c*((w-18)/cols),wy=y+25+r*((h-30)/rows);ctx.fillStyle=(i*7+c*3+r)%5===0?'#b49b675e':'#82938850';ctx.fillRect(wx,wy,5,4)}
    ctx.fillStyle='#222b27';ctx.fillRect(x+w*.48,y+h*.52,8,8);ctx.fillStyle='#4a5b4e';ctx.fillRect(x+w*.48+2,y+h*.52+2,4,4);
    // rooftop equipment and damage
    if(i%3===0){ctx.fillStyle='#687267';ctx.fillRect(x+w*.67,y+h*.38,13,9);ctx.fillStyle='#27302c';ctx.fillRect(x+w*.67+2,y+h*.38+2,9,5)}if(i%5===1){ctx.strokeStyle='#8c6458';ctx.lineWidth=2;ctx.beginPath();ctx.moveTo(x+8,y+h*.68);ctx.lineTo(x+21,y+h*.77);ctx.stroke()}
  }
  function tree(x,y,r){ctx.fillStyle='#22382c';ctx.beginPath();ctx.arc(x+2,y+3,r+1,0,Math.PI*2);ctx.fill();ctx.fillStyle='#58764b';ctx.beginPath();ctx.arc(x,y,r,0,Math.PI*2);ctx.fill();ctx.fillStyle='#7b9160';ctx.beginPath();ctx.arc(x-1,y-1,r*.4,0,Math.PI*2);ctx.fill()}
  function drawEvac(x,y){ctx.save();ctx.fillStyle='#17221a';ctx.strokeStyle='#c7ed6c';ctx.lineWidth=1.5;ctx.beginPath();ctx.arc(x,y,17,0,Math.PI*2);ctx.fill();ctx.stroke();ctx.fillStyle='#c7ed6c';ctx.beginPath();ctx.moveTo(x,y-10);ctx.lineTo(x+8,y+6);ctx.lineTo(x,y+3);ctx.lineTo(x-8,y+6);ctx.closePath();ctx.fill();ctx.fillStyle='#e9f5d2';ctx.font='7px monospace';ctx.textAlign='center';ctx.fillText('EVAC',x,y+28);ctx.restore()}
  function drawZone(z,i){const done=z.rescued===z.people;ctx.save();ctx.globalAlpha=done?.6:1;ctx.fillStyle=done?'#263622':'#163329';ctx.strokeStyle=done?'#9fc467':'#8ee0bb';ctx.lineWidth=1.5;ctx.beginPath();ctx.arc(z.x,z.y,15,0,Math.PI*2);ctx.fill();ctx.stroke();ctx.fillStyle=done?'#c7ed6c':'#8ee0bb';ctx.beginPath();ctx.arc(z.x,z.y,4,0,Math.PI*2);ctx.fill();ctx.strokeStyle='#8ee0bb7a';ctx.setLineDash([2,4]);ctx.beginPath();ctx.arc(z.x,z.y,21,0,Math.PI*2);ctx.stroke();ctx.setLineDash([]);ctx.fillStyle='#ecf1e6';ctx.font='7px monospace';ctx.textAlign='center';ctx.fillText(done?'SAFE':`${z.people-z.rescued} CIV`,z.x,z.y-21);ctx.restore()}
  function drawUnit(u){ctx.save();if(u.id===state.selected){ctx.strokeStyle='#c7ed6c';ctx.lineWidth=1;ctx.setLineDash([3,3]);ctx.beginPath();ctx.arc(u.x,u.y,17,0,Math.PI*2);ctx.stroke();ctx.setLineDash([])}ctx.shadowColor=u.type==='medic'?'#8ee0bb':'#c7ed6c';ctx.shadowBlur=7;ctx.fillStyle='#142019';ctx.strokeStyle=u.type==='medic'?'#8ee0bb':u.type==='vehicle'?'#e5b867':'#c7ed6c';ctx.lineWidth=2;
    if(u.type==='vehicle'){roundRect(u.x-11,u.y-7,22,14,3);ctx.fill();ctx.stroke();ctx.shadowBlur=0;ctx.fillStyle='#526257';ctx.fillRect(u.x-5,u.y-5,9,6);ctx.fillStyle='#c7ed6c';ctx.fillRect(u.x+4,u.y-1,9,2)}else{ctx.beginPath();ctx.arc(u.x,u.y,9,0,Math.PI*2);ctx.fill();ctx.stroke();ctx.shadowBlur=0;ctx.fillStyle=u.type==='medic'?'#8ee0bb':'#c7ed6c';ctx.font='bold 10px sans-serif';ctx.textAlign='center';ctx.textBaseline='middle';ctx.fillText(u.type==='medic'?'+':'•',u.x,u.y)}
    ctx.shadowBlur=0;ctx.fillStyle='#111a16';ctx.fillRect(u.x-12,u.y+12,24,3);ctx.fillStyle=u.hp<40?'#f16e5d':'#c7ed6c';ctx.fillRect(u.x-12,u.y+12,24*u.hp/u.maxHp,3);ctx.fillStyle='#dce5dc';ctx.font='7px monospace';ctx.textAlign='center';ctx.fillText(u.name.split(' ')[0],u.x,u.y-14);ctx.restore()}
  function drawZombie(z){ctx.save();ctx.translate(z.x,z.y);ctx.rotate(Math.sin(state.time*3+z.seed)*.1);ctx.fillStyle='#401e1c';ctx.strokeStyle='#f16e5d';ctx.lineWidth=1.5;ctx.shadowColor='#e76155';ctx.shadowBlur=6;ctx.beginPath();ctx.arc(0,0,7,0,Math.PI*2);ctx.fill();ctx.stroke();ctx.shadowBlur=0;ctx.fillStyle='#ffb095';ctx.beginPath();ctx.arc(-2,-1,1,0,Math.PI*2);ctx.arc(2,-1,1,0,Math.PI*2);ctx.fill();ctx.strokeStyle='#e87b65';ctx.lineWidth=2;ctx.beginPath();ctx.moveTo(-5,5);ctx.lineTo(-9,9);ctx.moveTo(5,5);ctx.lineTo(9,9);ctx.stroke();if(z.hp<z.maxHp){ctx.fillStyle='#351e1d';ctx.fillRect(-8,-12,16,2);ctx.fillStyle='#f16e5d';ctx.fillRect(-8,-12,16*z.hp/z.maxHp,2)}ctx.restore()}
  function drawBullet(b){ctx.save();ctx.strokeStyle=b.color;ctx.lineWidth=2;ctx.globalAlpha=b.life/.16;ctx.beginPath();ctx.moveTo(b.x,b.y);ctx.lineTo(b.tx,b.ty);ctx.stroke();ctx.restore()}
  function drawEffect(f){ctx.save();ctx.globalAlpha=f.life/f.max;ctx.strokeStyle=f.color;ctx.lineWidth=1.5;ctx.beginPath();ctx.arc(f.x,f.y,(1-f.life/f.max)*13+2,0,Math.PI*2);ctx.stroke();ctx.restore()}
  function spawnWave(){state.wave++;const count=4+Math.min(8,state.wave*2);for(let i=0;i<count;i++){const edge=i%4;addZombie(edge===0?15:edge===1?985:70+Math.random()*860,edge===2?15:edge===3?685:60+Math.random()*570,34+state.wave*2)}state.spawned+=count;state.nextWave=Math.max(17,27-state.wave);$('wave-number').textContent=String(state.wave).padStart(2,'0');$('wave-banner').classList.add('show');setTimeout(()=>$('wave-banner').classList.remove('show'),3400);$('threat-label').textContent=state.wave>=3?'CRITICAL':state.wave>=1?'SEVERE':'ELEVATED';document.querySelectorAll('.threat-bars i').forEach((b,i)=>b.style.background=i<Math.min(5,3+state.wave)?'var(--red)':'#3d4740');$('feed-text').textContent=`Wave ${state.wave} detected. Hostiles entering the sector.`;showToast(`HOSTILE WAVE ${String(state.wave).padStart(2,'0')} // INBOUND`)}
  function update(dt){if(!state.active||state.paused||state.ended)return;state.time+=dt;state.nextWave-=dt;if(state.nextWave<=0)spawnWave();
    for(const u of units){if(u.cool>0)u.cool-=dt;if(u.target&&u.order!=='attack'){const d=dist(u,u.target);if(d>7){const step=Math.min(d,u.speed*dt);u.x+=(u.target.x-u.x)/d*step;u.y+=(u.target.y-u.y)/d*step}else if(u.order==='move')u.target=null}
      if(u.type==='medic'&&u.hp<99){const hurt=units.filter(v=>v.hp<v.maxHp&&dist(u,v)<55).sort((a,b)=>a.hp-b.hp)[0];if(hurt){hurt.hp=clamp(hurt.hp+7*dt,0,100);if(u.cool<=0){effects.push({x:hurt.x,y:hurt.y,life:.5,max:.5,color:'#8ee0bb'});u.cool=1.3}}}
      let target=u.order==='attack'&&u.target&&zombies.includes(u.target)?u.target:null;if(!target||dist(u,target)>u.range)target=zombies.filter(z=>dist(u,z)<u.range).sort((a,b)=>dist(u,a)-dist(u,b))[0];
      if(target&&u.cool<=0){u.cool=u.rate;target.hp-=u.damage;bullets.push({x:u.x,y:u.y,tx:target.x,ty:target.y,life:.16,color:u.type==='vehicle'?'#e5b867':'#d8ef9b'});if(target.hp<=0){const ix=zombies.indexOf(target);if(ix>=0)zombies.splice(ix,1);state.kills++;u.kills++;state.supply+=4;effects.push({x:target.x,y:target.y,life:.38,max:.38,color:'#f16e5d'})}}
    }
    // Rescue is completed when a deployed unit is holding near a marked zone.
    zones.forEach(z=>{if(z.rescued>=z.people)return;const nearby=units.some(u=>dist(u,z)<35);if(nearby){z.progress+=dt;if(z.progress>=2.8){z.rescued++;state.survivors++;z.progress=0;showToast(`CIVILIAN EVACUATED // ${z.name}`);$('feed-text').textContent=`Civilian group evacuated from ${z.name}.`;if(z.rescued===z.people)showToast(`ZONE SECURE // ${z.name}`)}}else z.progress=Math.max(0,z.progress-dt*.45)});
    zombies.forEach(z=>{if(z.stun>0){z.stun-=dt;return}const target={x:842,y:535};const d=dist(z,target);if(d>18){z.x+=(target.x-z.x)/d*z.speed*dt;z.y+=(target.y-z.y)/d*z.speed*dt}else{state.integrity-=dt*(2.4+state.wave*.5);z.attack+=dt;if(z.attack>2){z.attack=0;effects.push({x:842+(Math.random()-.5)*20,y:535+(Math.random()-.5)*20,life:.3,max:.3,color:'#f16e5d'})}}
      const close=units.find(u=>dist(u,z)<13);if(close){close.hp-=dt*5;if(close.hp<=0){close.hp=0;close.x=clamp(close.x+Math.random()*12-6,20,970)}}});
    bullets.forEach(b=>b.life-=dt);for(let i=bullets.length-1;i>=0;i--)if(bullets[i].life<=0)bullets.splice(i,1);effects.forEach(f=>f.life-=dt);for(let i=effects.length-1;i>=0;i--)if(effects[i].life<=0)effects.splice(i,1);
    state.integrity=clamp(state.integrity,0,100);if(Math.floor(state.time)%5===0&&Math.floor(state.time)!==Math.floor(state.time-dt))makeUi();updateHud();if(state.integrity<=0)finish(false);else if(state.time>=150)finish(true);
  }
  function updateHud(){const seconds=Math.floor(state.time),mins=Math.floor(seconds/60);$('clock').textContent=`${String(mins).padStart(2,'0')}:${String(seconds%60).padStart(2,'0')}`;$('infected-count').textContent=String(zombies.length).padStart(2,'0');$('survivor-count').textContent=state.survivors;$('evac-count').textContent=String(state.survivors).padStart(2,'0');$('rescue-progress').textContent=`${state.survivors} / 7`;$('supply-count').textContent=state.supply;$('integrity-value').textContent=`${Math.ceil(state.integrity)}%`;$('integrity-bar').style.width=`${state.integrity}%`;$('integrity-bar').style.background=state.integrity<40?'var(--red)':'var(--mint)';$('next-wave').textContent=`00:${String(Math.max(0,Math.ceil(state.nextWave))).padStart(2,'0')}`;$('wave-timer-bar').style.width=`${clamp(state.nextWave/27*100,0,100)}%`;units.forEach(u=>{const card=unitCards.querySelector(`[data-unit="${u.id}"]`);if(card){card.classList.toggle('low',u.hp<45);card.querySelector('.unit-vitals b').textContent=`${Math.ceil(u.hp)}%`;card.querySelector('.health-track i').style.width=`${u.hp}%`}})}
  function finish(win){state.ended=true;state.active=false;$('result-title').textContent=win?'MISSION COMPLETE':'PERIMETER BREACHED';$('result-symbol').textContent=win?'✦':'⚠';$('result-copy').textContent=win?`The evacuation corridor held for 2:30. ${state.survivors} civilians made it out. Chicago still has a chance.`:'The infected overran the evacuation corridor. regroup, reinforce, and try again.';$('result-rescued').textContent=state.survivors;$('result-kills').textContent=state.kills;$('result-time').textContent=$('clock').textContent;$('result-modal').classList.remove('hidden');}
  function resetGame(){location.reload()}
  $('retry-btn').onclick=resetGame;
  function frame(now){const dt=state.last?Math.min((now-state.last)/1000,.05):0;state.last=now;update(dt);drawMap();requestAnimationFrame(frame)}
  makeUi();setOrderButton();updateHud();requestAnimationFrame(frame);
})();

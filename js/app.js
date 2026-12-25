{
const L=LI, $=id=>document.getElementById(id), esc=s=>String(s).replace(/[&<>"']/g,c=>'&#'+c.charCodeAt(0)+';');
const BIRDS=['Pip','Dunstan','Hesper','Gilda','Cormac'], KIND=['puffin','pelican','heron','gull','cormorant'];
const COL=['#f2604c','#7b3fa0','#ffd23f','#2458a8','#fff'], G=L.GOODS;
const store={get(k){try{return JSON.parse(localStorage.getItem('li-'+k))}catch{return null}},set(k,v){try{localStorage.setItem('li-'+k,JSON.stringify(v))}catch{}},del(k){try{localStorage.removeItem('li-'+k)}catch{}}};
const uid=store.get('uid')||(()=>{const u='m'+Math.random().toString(36).slice(2,10);store.set('uid',u);return u})();
let S=null, me=0, tut=-1, coach=store.get('coach')!==false, sh=null, timer=0, seenAuc=0, sentBid=0, net=null, room=null, db=null, mark=0;
let cfg=Object.assign({name:'',bird:0,rivals:['medium','medium'],len:'quick'},store.get('cfg'));
const good=g=>`<svg class="good" role="img" aria-label="${G[g]}"><use href="#g${g}"/></svg>`, bird=b=>`<svg class="bird" aria-hidden="true"><use href="#b${b}"/></svg>`;
const crate=c=>`<span class="cr">${good(c.g)}$${c.p}</span>`, bar=xs=>xs.map(good).join('');
const P=()=>S.players[me], myTurn=()=>S.phase==='act'&&S.turn===me&&!P().ai;
const tip=(t,b)=>coach?`<div class="tip"><b>${t}</b>${b}</div>`:'';
let toastT; const toast=t=>{$('toast').textContent=t;$('toast').hidden=false;clearTimeout(toastT);toastT=setTimeout(()=>$('toast').hidden=true,3200)};
const show=id=>{for(const x of['title','home','page','game'])$(x).hidden=x!==id;scrollTo(0,0)};
const page=h=>{$('page').innerHTML=`<div>${h}</div>`;show('page')};
const seg=(k,cur,opts)=>`<div class="seg">${opts.map(o=>`<button data-do="${k}" data-v="${o}" aria-pressed="${o===cur}">${o[0].toUpperCase()+o.slice(1)}</button>`).join('')}</div>`;
const back='<div class="row"><button data-do="home">Back</button></div>';

// ---------- Start screens ----------
function home(){ clearTimeout(timer); const sv=store.get('save'); $('b-resume').hidden=!sv; show('home') }
const whoAmI=()=>`<div class="seat"><label for="nm"><b>Your name</b></label><input id="nm" maxlength="14" value="${esc(cfg.name)}" placeholder="Captain" autocomplete="off"><div class="birds">${BIRDS.map((_,k)=>`<button data-do="bird" data-v="${k}" aria-pressed="${k===cfg.bird}" aria-label="${KIND[k]}">${bird(k)}</button>`).join('')}</div></div>`;
const lens=()=>`<div class="seat"><b>Length of the season</b>${seg('len',cfg.len,['quick','standard','long'])}<p>${{quick:'About 20 rounds. Best for a first game.',standard:'About 25 rounds.',long:'About 35 rounds, with time to pay off big investments.'}[cfg.len]}</p></div>`;
function rivalBirds(){return [0,1,2,3,4].filter(b=>b!==cfg.bird)}
function setup(){ const rb=rivalBirds();
  page(`${back}<h2>Play the computer</h2>${whoAmI()}<h3>Your rivals</h3>${cfg.rivals.map((lv,k)=>`<div class="seat"><div class="row">${bird(rb[k])}<b style="flex:1">${BIRDS[rb[k]]} the ${KIND[rb[k]]}</b>${cfg.rivals.length>2?`<button data-do="drop" data-k="${k}">Remove</button>`:''}</div>${seg('lvl-'+k,lv,L.LEVELS)}</div>`).join('')}
  ${cfg.rivals.length<4?'<button data-do="addr">Add a rival</button>':''}<p>Easy rivals price and bid loosely. Medium rivals plan a little. Hard rivals look two moves ahead and bid close to what a cargo is worth. None of them can see your contract.</p>${lens()}
  <div class="seat"><b>Coach</b>${seg('coachset',coach?'tips on':'tips off',['tips on','tips off'])}</div><button class="go" data-do="start">Set sail</button>`) }
const saveCfg=()=>{ const n=$('nm'); if(n) cfg.name=n.value.trim().slice(0,14); store.set('cfg',cfg) };
function startLocal(){ saveCfg(); const rb=rivalBirds(); S=L.create([{name:cfg.name||'Captain',bird:cfg.bird,uid},...cfg.rivals.map((ai,k)=>({name:BIRDS[rb[k]],bird:rb[k],ai}))],cfg.len); me=0; tut=-1; begin() }
function begin(){ seenAuc=S.last?S.last.id:0; sentBid=0; mark=S.log.length; closeSheet(); buildMap(); show('game'); changed() }
function resume(){ const sv=store.get('save'); if(!sv) return; if(sv.room){ connect().then(ok=>ok?openRoom(sv.room):toast('Online play is not reachable right now.')); return } S=sv.S; me=0; tut=sv.tut??-1; net=null; begin() }

// ---------- Online rooms. The merchant whose turn it is writes the game; sealed bids go in documents of their own. ----------
async function connect(){ if(db) return db; if(self.LIdb) return db=self.LIdb; if(!self.claude?.use) return null; try{ db=await Promise.race([claude.use('db'),new Promise(r=>setTimeout(()=>r(null),12000))]) }catch{ db=null } return db }
const why=e=>e?.say?e.say:e?.code==='invalid_argument'?'You can view this game but not save to it. Ask the owner to invite you as an Editor.':'The room could not be saved. Check your connection and try again.';
async function online(msg=''){ page(`${back}<h2>Play online</h2><p>Connecting…</p>`); const ok=await connect(); if($('page').hidden) return;
  page(`${back}<h2>Play online</h2>${ok?`${whoAmI()}<div class="seat"><h3>Host a game</h3><p>You get a code to share. Empty seats can be filled with computer merchants.</p><button class="go" data-do="host">Create a room</button></div><div class="seat"><h3>Join a friend</h3><label for="cd">Room code</label><input id="cd" maxlength="4" autocapitalize="characters" autocomplete="off" placeholder="ABCD"><button class="go" data-do="join">Join the room</button></div>`:'<div class="seat"><p>Online rooms need you to be signed in to Claude and connected. Games against the computer work without that.</p></div>'}<p class="err" role="alert">${esc(msg)}</p>`) }
async function host(){ saveCfg(); const code=Array.from({length:4},()=>'ABCDEFGHJKMNPQRSTUVWXYZ'[Math.random()*23|0]).join('');
  try{ await db.doc('rooms/'+code).set({host:uid,len:cfg.len,bots:[],stage:'lobby',at:Date.now()}); await sit(code); openRoom(code) }catch(e){ online(why(e)) } }
const sit=code=>db.doc(`rooms/${code}/seats/${uid}`).set({name:cfg.name||'Captain',bird:cfg.bird,t:Date.now()});
async function join(){ const code=$('cd').value.trim().toUpperCase(); saveCfg(); if(!/^[A-Z]{4}$/.test(code)) return online('A room code is four letters.');
  try{ const r=await db.doc('rooms/'+code).get(); if(!r.exists) return online('No room has that code.');
    const seats=await db.collection(`rooms/${code}/seats`).get(), mine=seats.docs.some(d=>d.id===uid);
    if(r.data().stage!=='lobby'&&!mine) return online('That game has already started.');
    if(!mine&&seats.size+r.data().bots.length>=5) return online('That room is full.');
    if(!mine) await sit(code); openRoom(code) }catch(e){ online(why(e)) } }
// Another player's device wrote this. Only names and the log may hold free text, and both are escaped when drawn.
const clean=(v,k='')=>typeof v==='string'?k==='name'||k==='log'||/^[\w-]*$/.test(v):v&&typeof v==='object'?Object.keys(v).every(x=>/^\w+$/.test(x)&&clean(v[x],Array.isArray(v)?k:x)):true;
function leave(){ if(net){ net.off.forEach(f=>f()); net=null } room=null }
function openRoom(code){ leave(); S=null; tut=-1; net={code,off:[],seats:[],bids:{},rev:0,busy:false,dirty:false}; const N=net;
  page(`${back}<h2>Joining ${esc(code)}…</h2>`);
  const bad=()=>toast('The connection to this room was lost. Reopen the game to rejoin.');
  N.off.push(db.collection(`rooms/${code}/seats`).onSnapshot(q=>{ N.seats=q.docs.map(d=>({uid:d.id,...d.data()})).sort((a,b)=>a.t-b.t); if(room&&!S) lobby() },bad));
  N.off.push(db.collection(`rooms/${code}/bids`).onSnapshot(q=>{ N.bids={}; q.docs.forEach(d=>N.bids[d.id]=d.data().b); if(S) changed(true) },bad));
  N.off.push(db.doc('rooms/'+code).onSnapshot(d=>{ if(!d.exists){ if(!d.metadata.fromCache){ leave(); store.del('save'); online('That room is gone.') } return } room=d.data();
    if(room.stage==='lobby') return lobby(); if(room.rev<=N.rev) return;
    let T; try{ T=JSON.parse(room.s) }catch{ return } if(!clean(T)) return; const k=T.players.findIndex(p=>p.uid===uid); if(k<0){ leave(); return online('That game has already started.') }
    const first=!S; N.rev=room.rev; S=T; me=k; store.set('save',{room:code}); if(first) begin(); else changed(true) },bad)) }
function lobby(){ const h=room.host===uid, n=net.seats.length+room.bots.length;
  page(`${back}<h2>Your room</h2><div class="seat"><p>Friends choose Play online, then type this code:</p><div class="code">${esc(net.code)}</div>${self.LIdb?'<button class="go" data-do="invite">Send an invite link</button>':''}</div>
  ${net.seats.map(s=>`<div class="seat"><div class="row">${bird(s.bird%5|0)}<b>${esc(s.name)}</b>${s.uid===room.host?'<span>Host</span>':''}</div></div>`).join('')}
  ${room.bots.map((lv,k)=>`<div class="seat"><div class="row"><b style="flex:1">Computer merchant</b>${h?`<button data-do="rmbot" data-k="${k}">Remove</button>`:`<span>${esc(lv)}</span>`}</div>${h?seg('bot-'+k,lv,L.LEVELS):''}</div>`).join('')}
  ${h?`${n<5?'<button data-do="addbot">Add a computer merchant</button>':''}<div class="seat"><b>Length of the season</b>${seg('rlen',room.len,['quick','standard','long'])}</div><button class="go" data-do="launch" ${n<3?'disabled':''}>${n<3?'You need at least 3 merchants':'Set sail'}</button><p>Keep your game open while you play: your device runs the computer merchants.</p>`:'<p>Waiting for the host to set sail.</p>'}`) }
const setRoom=o=>db.doc('rooms/'+net.code).update(o).catch(e=>toast(why(e)));
async function launch(){ const used=new Set(), pickB=b=>{ if(used.has(b)) b=[0,1,2,3,4].find(x=>!used.has(x)); used.add(b); return b };
  const seats=net.seats.slice(0,5).map(s=>({name:String(s.name).slice(0,14),bird:pickB(s.bird%5|0),uid:s.uid}));
  room.bots.slice(0,5-seats.length).forEach(ai=>{ const b=pickB(0); seats.push({name:BIRDS[b],bird:b,ai}) });
  const T=L.create(seats,room.len); T.host=uid; await setRoom({stage:'play',rev:1,s:JSON.stringify(T)}) }
async function push(){ const N=net; if(N.busy){ N.dirty=true; return } N.busy=true;
  do{ N.dirty=false; const body={rev:N.rev,s:JSON.stringify(S)}; let ok=false;
    for(let k=0;k<3&&!ok;k++){ try{ await db.doc('rooms/'+N.code).update(body); ok=true }catch(e){ if(e?.code==='conflict'){ N.rev=0; N.dirty=false; N.busy=false; db.refresh(); return } if(k===2) toast(why(e)); await new Promise(r=>setTimeout(r,700+Math.random()*600)) } }
  }while(N.dirty&&net===N); N.busy=false }
const iRun=k=>{ const p=S.players[k]; return p.ai?(!net||S.host===uid):k===me };
const bidKey=k=>`${S.auc.id}-${k}`;
function sendBid(k,b){ if(!net) return L.bid(S,k,b); const key=bidKey(k); net.bids[key]=b; db.doc(`rooms/${net.code}/bids/${key}`).set({b}).catch(e=>{ delete net.bids[key]; if(k===me){ sentBid=0; toast(why(e)); changed(true) } }); return null }

// ---------- Game loop ----------
function commit(){ if(net){ net.rev++; push() } else store.set('save',{S,tut}); changed() }
function changed(){ clearTimeout(timer); draw(); if(!S||$('game').hidden) return;
  if(S.last&&S.last.id!==seenAuc){ seenAuc=S.last.id; if(sh?.k!=='bid') openSheet({k:'reveal',auc:S.last}) }
  if(sh&&['craft','stock','sail','build','prices','bank'].includes(sh.k)&&!myTurn()) closeSheet();
  if(sh?.k==='bid'&&S.phase!=='auction') closeSheet(); if(sh?.k==='decide'&&S.phase!=='decide') closeSheet();
  if(S.phase==='over'){ if(sh?.k!=='reveal') finale(); return }
  if(S.phase==='auction'){
    for(const k of L.bidders(S)) if(S.players[k].ai&&iRun(k)&&!(k in S.auc.bids)&&!(net&&bidKey(k) in net.bids)) sendBid(k,L.chooseBid(S,k,S.players[k].ai));
    if(me!==S.auc.seller&&!P().ai&&sentBid!==S.auc.id&&!(net&&bidKey(me) in net.bids)&&!sh) openSheet({k:'bid',v:Math.min(P().cash,Math.max(0,Math.round(L.gain(S,me,S.auc.cargo)*.55)))});
    if(net&&iRun(S.auc.seller)&&L.bidders(S).every(k=>net.bids[bidKey(k)]!=null)){ for(const k of L.bidders(S)) L.bid(S,k,Math.max(0,Math.min(L.maxBid(S,k),Math.round(+net.bids[bidKey(k)]||0)))); commit(); return }
    if(!net&&S.phase==='decide'){ commit(); return }
    return }
  if(S.phase==='decide'){ const k=S.auc.seller; if(!iRun(k)) return;
    if(k===me&&!P().ai){ if(!sh) openSheet({k:'decide'}); return }
    if(!sh||net) timer=setTimeout(()=>{ L.decide(S,L.chooseSell(S,S.players[k].ai)); commit() },900); return }
  const p=S.players[S.turn]; if(!p.ai){ return }
  if(iRun(S.turn)&&(net||!sh)) timer=setTimeout(()=>{ const e=L.act(S,L.choose(S,p.ai)); if(e) L.act(S,{t:'end'}); commit() },S.acts===0?350:1000) }
function move(a){ if(!myTurn()) return; const e=L.act(S,a); if(e){ toast(e); return } if(a.t==='end') mark=S.log.length; closeSheet(true); commit() }

// ---------- Harbour map ----------
const SPOT={3:[[52,128],[348,128]],4:[[52,84],[348,84],[348,172]],5:[[52,84],[52,172],[348,84],[348,172]]};
const spot=k=>k===me?[200,216]:SPOT[S.n][(k-me-1+S.n)%S.n];
const hull=c=>`<path d="M-21 0h44c-3 11-8 14-14 14H-9C-16 14-20 9-21 0z" fill="#5a2c12"/><path d="M-1-3v-33C-15-30-20-15-19-3z" fill="${c}" stroke="#0b2f36"/><path d="M2-3v-37c13 8 20 22 18 37z" fill="${c}" stroke="#0b2f36"/>`;
function buildMap(){ let h=`<rect width="400" height="236" fill="url(#wat)"/><g stroke="#fff" stroke-width="2" opacity=".35" fill="none" stroke-linecap="round"><path d="M95 60q8-6 16 0t16 0M280 118q8-6 16 0t16 0M110 196q8-6 16 0t16 0M250 200q8-6 16 0t16 0M30 26q8-6 16 0t16 0M320 28q8-6 16 0t16 0"/></g><path d="M200 10L70-6v28z" fill="#fff3c4" opacity=".4"/><g class="q" data-do="go-isle"><use href="#tower" transform="translate(200 64)"/></g>`;
  S.players.forEach((p,k)=>{ const [x,y]=spot(k), L0=x<200; h+=`<g class="q" ${k===me?'':`data-do="go-quay" data-k="${k}"`}>`+(k===me?`<path d="M130 236v-14q70-14 140 0v14z" fill="#ffe0a3"/><rect x="120" y="217" width="160" height="8" rx="2" fill="#8a4b12"/>`:`<path d="${L0?`M0 ${y-24}h34q16 24 0 48H0z`:`M400 ${y-24}h-34q-16 24 0 48h34z`}" fill="#ffe0a3"/><rect x="${L0?30:310}" y="${y+6}" width="60" height="8" rx="2" fill="#8a4b12"/><use href="#b${p.bird}" x="${L0?5:357}" y="${y-20}" width="38" height="38"/>`)+`</g>` });
  S.players.forEach((p,k)=>h+=`<g class="ship" id="sp${k}">${hull(COL[p.bird])}<use href="#b${p.bird}" x="-10" y="-34" width="22" height="22"/><g id="cg${k}"></g></g>`);
  $('map').innerHTML=h }
function placeShips(){ const at={}; S.players.forEach((p,k)=>{ const a=p.ship.at, n=at[a]=(at[a]||0)+1; let x,y;
    if(a==='sea'){ x=118+k*(164/(S.n-1)); y=k%2?168:138 } else if(a==='isle'){ x=200+[-62,64,-20,30,0][n-1]; y=88 } else { const [sx,sy]=spot(a); if(a===me){ x=166+(n-1)*46; y=200 } else { x=sx<200?96+(n-1)*24:304-(n-1)*24; y=sy+(n-1)*10 } }
    $('sp'+k).style.transform=`translate(${x}px,${y}px)`; $('cg'+k).innerHTML=p.ship.cargo.map((g,j)=>`<use href="#g${g}" x="${-22+j*9}" y="-10" width="13" height="13"/>`).join('') }) }
const where=p=>p.ship.at==='sea'?'at sea':p.ship.at==='isle'?'at the isle':`at ${S.players[p.ship.at].name}’s quay`;

// ---------- Drawing the table ----------
function draw(){ if(!S||$('game').hidden) return;
  $('round').textContent=`Round ${S.round}`; $('sup').innerHTML=S.supply.map((n,g)=>`<span class="${n<3?'low':''}">${good(g)}${n}</span>`).join('');
  placeShips(); const p=P(), t=S.players[S.turn], last=S.log.slice(-1)[0]||'';
  let st; if(S.phase==='auction'){ const w=L.bidders(S).filter(k=>!(k in S.auc.bids)&&!(net&&bidKey(k) in net.bids)).map(k=>k===me?'you':S.players[k].name); st=`Sealed bids at the isle. ${w.length?'Waiting for '+w.join(', ')+'.':''}` }
  else if(S.phase==='decide') st=`${S.players[S.auc.seller].name} weighs a top bid of $${S.auc.high}.`; else if(S.phase==='over') st='The season is over.';
  else st=S.turn===me?`Your turn: ${S.acts} ${S.acts===1?'action':'actions'} left`:`${t.name} is taking a turn`;
  $('say').innerHTML=`<b>${esc(st)}</b><p>${esc(last)}</p>`;
  drawCoach(); const order=[me,...S.players.map((_,k)=>k).filter(k=>k!==me)];
  $('boards').innerHTML=order.map(board).join('');
  const on=myTurn(), a=on&&S.acts>0, hot=tut>=0?STEPS[tut]?.hot:'', B=[['craft','Craft',a&&!S.crafted],['stock','Stock up',a],['sail','Sail',a],['build','Build',a],['prices','Prices',a],['bank','Bank',on],['hint','Hint',on],['end','End turn',on]];
  $('bar').innerHTML=S.phase==='over'?'<button class="go" data-do="scores" style="grid-column:1/-1">See the final scores</button>':B.map(([k,n,ok])=>`<button data-do="${k}" id="a-${k}" class="${hot===k||(k==='end'&&on&&S.acts<1)?'hot':''}" ${ok?'':'disabled'}>${n}</button>`).join('') }
function board(k){ const p=S.players[k], mine=k===me, slots=(n,c)=>'<i class="slot"></i>'.repeat(Math.max(0,n-c));
  return `<section class="mer ${S.turn===k&&S.phase!=='over'?'on':''}"><header>${bird(p.bird)}<div><b>${esc(p.name)}${mine?' (you)':''}</b><br><small>${p.ai?p.ai[0].toUpperCase()+p.ai.slice(1)+' computer, ':''}ship ${esc(where(p))}${p.loans?`, ${p.loans} loan${p.loans>1?'s':''}`:''}</small></div><span class="cash">$${p.cash}</span></header>
  <div class="store">Makes<div>${bar(p.shops)}</div></div><div class="store">Yard<div>${p.yard.map(crate).join('')}${slots(L.yardCap(p),p.yard.length)}</div></div><div class="store">Quay<div>${p.quay.map(crate).join('')}${slots(L.quayCap(p),p.quay.length)}</div></div>
  <div class="store">Hold<div>${bar(p.ship.cargo)||'<span class="none">Empty</span>'}</div></div><div class="store">Isle<div>${p.isle.map((n,g)=>n?`<span class="cr">${good(g)}×${n}</span>`:'').join('')||'<span class="none">Nothing delivered yet</span>'}</div></div>${mine?`<div><b>Your secret contract</b>${contract(p.card)}</div>`:''}</section>` }
const contract=c=>`<div class="con">${c.map((r,g)=>`<div>${good(g)}<br>${r==='S'?'$4<small>$10 with all 5</small>':'$'+r+'<small>each</small>'}</div>`).join('')}</div>`;

// ---------- Coach ----------
function advice(){ const p=P(), pr=L.progress(S), h=p.ship.cargo.length, cheap=S.players.some((q,k)=>k!==me&&q.yard.some(c=>c.p<=3)), full=S.players.reduce((t,q,k)=>k===me?t:Math.max(t,q.quay.length),0);
  if(!myTurn()) return ['While you wait','Watch which goods each rival pays most for. High bids give away what is on their contract.'];
  if(S.acts<1) return ['Before you end the turn',p.loans&&p.cash>=14?'You have spare cash. Repaying a loan at the bank is free and stops the $1 interest.':'Nothing else to do? End your turn.'];
  if(pr>.75&&p.quay.length+h>0) return ['The season is nearly over','It ends when two goods run out. Get cargo to the isle now: goods in a hold count $3, on a quay $2 and in a yard nothing.'];
  if(h>=3&&p.ship.at==='sea') return ['Sell that cargo',`You have ${h} goods aboard and one action takes you to the isle. If bids are low, you can keep the cargo yourself.`];
  if(h&&p.ship.at!=='sea') return ['Head for open sea','Every trip passes through open sea. Leaving port now puts the isle, or a second quay, one action away.'];
  if(p.cash<4) return ['Cash is tight','A loan is $10 now for $1 a turn. It pays off when it fills a ship you can sell soon.'];
  if(S.round<=3&&p.shops.length<2) return ['Invest early','A second workshop doubles what one craft action makes, and it pays back most when bought in the first few rounds.'];
  if(!p.quay.length&&cheap) return ['Your quay is empty','Rivals can only load what you put there. Buy cheap goods from a yard and resell them for $2 or so more.'];
  if(!S.crafted&&p.yard.length<L.yardCap(p)) return ['Your yard has room','Crafting costs $1 however many workshops you run. Goods sold from your yard are nearly all profit.'];
  if(p.sheds<3&&pr<.5) return ['Think about sheds','Each shed is one more good to resell on every trip. A quay of three or four draws ships to you.'];
  if(full>=2&&!h&&p.ship.at==='sea') return ['There is cargo waiting',`A rival has ${full} goods on one quay. Loading several at once saves actions. Mixed cargoes draw higher bids.`];
  return ['Check your prices','Goods that sit for two rounds are priced too high. Match the cheapest rival, or offer a good nobody else has.'] }
const did=k=>P().did[k]||0;
const STEPS=[
 {h:'Welcome aboard',b:'Most money at the end wins. Goods travel from a yard, to a quay, to a ship, to Lantern Isle. You can never load goods from your own quay, so everyone needs everyone.'},
 {h:'Your secret contract',b:'At the bottom of your board, five prices show what each good is worth to you once it is on the isle. Only you can see them. Be careful: the good you own most of there scores nothing.'},
 {h:'1. Craft goods',b:'Tap Craft. Your workshop makes one good for $1 in wages, and you choose the price rivals will pay.',hot:'craft',ok:()=>did('craft')>0},
 {h:'2. Stock your quay',b:'Tap Stock up. Buy one good from a rival’s yard and put it on your quay for a higher price. The gap is your profit.',hot:'stock',ok:()=>did('stock')>0},
 {h:'3. End your turn',b:'You have used two actions. Tap End turn and watch your rivals trade.',hot:'end',ok:()=>S.turn!==me||S.round>1},
 {h:'4. Load your ship',b:'On your turn, tap Sail and pick a rival’s quay with goods on it. Take as many as you can afford. Docking and loading is a single action.',hot:'sail',ok:()=>did('load')>0},
 {h:'5. Out to sea',b:'Tap Sail again to reach open sea. If you are out of actions, end your turn first.',hot:'sail',ok:()=>P().ship.at==='sea'||did('isle')>0},
 {h:'6. Land at the isle',b:'Now sail to Lantern Isle. Your whole cargo goes up for sealed bids.',hot:'sail',ok:()=>did('isle')>0},
 {h:'7. Sell or keep',b:'Sell, and the bank doubles the winning bid. Keep, and you pay the bid to the bank and score the goods yourself.',ok:()=>did('sold')+did('kept')>0},
 {h:'8. Bid on a rival’s cargo',b:'Goods you win on the isle score your contract prices. Keep playing until a rival lands there, then make a bid.',ok:()=>did('bid')>0},
 {h:'You know the ropes',b:'You have now done every part of the trade. The coach stays on with tips, and Hint suggests a move when you are stuck. Finish this game or start a fresh one from the menu.'}];
function drawCoach(){ const c=$('coach');
  if(tut>=0&&S.phase!=='over'){ while(STEPS[tut]?.ok&&STEPS[tut].ok()) tut++; const s=STEPS[tut]; if(s){ c.hidden=false; c.innerHTML=`<b>${s.h}</b><p>${s.b}</p>${s.ok?'':`<button data-do="step">${tut===STEPS.length-1?'Finish lesson':'Next'}</button>`}`; return } tut=-1 }
  c.hidden=!coach||S.phase==='over'; if(coach){ const [h,b]=advice(); c.innerHTML=`<b>${h}</b><p>${b}</p>` } }
function tutorial(){ S=L.create([{name:cfg.name||'Captain',bird:cfg.bird,uid},...rivalBirds().slice(0,2).map(b=>({name:BIRDS[b],bird:b,ai:'easy'}))],'quick'); S.turn=S.first=0; S.log=['Welcome to the harbour.'];
  const q=S.players; [[1,2],[2,1]].forEach(([a,b])=>{ q[a].sheds=3; q[a].cash=14; const o=[0,1,2,3,4].filter(g=>S.supply[g]===S.stock||g===q[b].shops[0]); [0,1].forEach(j=>{ const g=o[(a+j)%o.length]; S.supply[g]--; q[a].quay.push({g,p:3+j}) }) });
  me=0; net=null; coach=true; tut=0; begin() }
function describe(a){ const r=S.players, n=k=>r[k]?.name;
  const m={craft:()=>[`Craft ${L.names(a.items.map(x=>x.g))} at ${a.items.map(x=>'$'+x.p).join(' and ')}`,'It costs $1 in all, and rivals can only buy what is in your yard.'],
  shop:()=>[`Open a ${G[a.g].toLowerCase()} workshop`,'There is enough season left for it to pay back, and few merchants make this good.'], shed:()=>['Build a shed','Another space on your quay means another resale on every trip.'],
  stock:()=>[`Buy ${L.names(a.idx.map(x=>r[a.from].yard[x].g))} from ${n(a.from)} and price at ${a.prices.map(x=>'$'+x).join(' and ')}`,'The gap between yard and quay prices is steady profit.'],
  reprice:()=>['Lower your prices','Your stores are full, and full stores earn nothing.'], loan:()=>['Take a loan','You are short of cash with plenty of season left. Working money earns more than the $1 interest.'], repay:()=>['Repay a loan','You can spare the $10, and it saves interest and the $11 penalty at the end.'],
  sail:()=>a.to==='sea'?['Sail out to open sea','From there every quay and the isle are one action away.']:a.to==='isle'?['Land at Lantern Isle',`This cargo should draw a bid of about $${Math.round(L.estBid(S,me,P().ship.cargo))}, which the bank doubles.`]:[`Sail to ${n(a.to)}${a.idx?.length?' and load '+L.names(a.idx.map(x=>r[a.to].quay[x].g)):''}`,'These goods should sell at the isle for more than they cost here.'],
  end:()=>['End your turn','Nothing on the table beats holding your money right now.']}; return m[a.t]() }

// ---------- Sheets ----------
const head=(t,x=true)=>`<header><h2>${t}</h2>${x?'<button data-do="close" aria-label="Close">Close</button>':''}</header>`;
const step=(id,v)=>`<div class="stp"><button data-do="dec" data-v="${id}" aria-label="Lower">−</button><output>$${v}</output><button data-do="inc" data-v="${id}" aria-label="Raise">+</button></div>`;
const priceRows=(list,tag,lab)=>list.map((c,j)=>`<div class="line">${good(c.g)}<span>${G[c.g]}<small>${lab}</small></span>${step(tag+j,c.p)}</div>`).join('');
function openSheet(o){ sh=o; $('veil').hidden=false; drawSheet(); $('sheet').scrollTop=0 }
function closeSheet(quiet){ if(!sh) return; const was=sh.k; sh=null; $('veil').hidden=true; if(!quiet&&S&&['reveal','menu','log','hint','bid'].includes(was)) changed() }
const VIEW={
 craft(){ const p=P(), room=L.yardCap(p)-p.yard.length, on=sh.items.filter(x=>x.on);
  return head('Craft goods')+`<p>Wages are $1, paid to ${esc(S.players[(me+S.n-1)%S.n].name)}. Your yard has room for ${room}.</p>${sh.items.map((x,j)=>`<div class="line"><button class="cr" data-do="pick" data-j="${j}" aria-pressed="${x.on}">${good(x.g)}${G[x.g]}</button><span></span>${x.on?step('n'+j,x.p):''}</div>`).join('')}${sh.old.length?`<h3>Already in your yard</h3>${priceRows(sh.old,'y','Reprice for free while you craft')}`:''}`+
  tip('Setting a yard price','$2 sells quickly. $3 works when no rival yard has the same good. At $4 or more, most merchants wait you out.')+`<button class="go" data-do="ok" ${on.length&&on.length<=room?'':'disabled'}>${on.length>room?`Choose ${room} at most`:`Craft ${on.length} for $1`}</button>` },
 stock(){ const p=P(), room=L.quayCap(p)-p.quay.length, q=S.players[sh.from], cost=sh.sel.reduce((t,x)=>t+q.yard[x.i].p,0), rev=sh.sel.reduce((t,x)=>t+x.p,0), opts=S.players.map((_,k)=>k).filter(k=>k!==me);
  return head('Stock your quay')+`<p>Buy from one rival’s yard. Your quay has room for ${room}. You have $${p.cash}.</p><div class="seg">${opts.map(k=>`<button data-do="from" data-k="${k}" aria-pressed="${k===sh.from}">${esc(S.players[k].name)} (${S.players[k].yard.length})</button>`).join('')}</div><div class="row">${q.yard.map((c,i)=>`<button class="cr" data-do="pick" data-j="${i}" aria-pressed="${sh.sel.some(x=>x.i===i)}">${good(c.g)}$${c.p}</button>`).join('')||'<p>This yard is empty.</p>'}</div>
  ${sh.sel.length?'<h3>Your resale price</h3>'+priceRows(sh.sel.map(x=>({g:q.yard[x.i].g,p:x.p})),'n','On your quay'):''}${sh.old.length?'<h3>Already on your quay</h3>'+priceRows(sh.old,'q','Reprice for free while you stock up'):''}`+
  tip('Reselling well',sh.sel.length?`You pay $${cost} and collect $${rev} if it all sells: $${rev-cost} profit. $4 is a price most ships accept, and $6 rarely sells.`:'Pick goods missing from other quays. Captains want a mixed cargo and will sail to you for the good they lack.')+`<button class="go" data-do="ok" ${sh.sel.length&&sh.sel.length<=room&&cost<=p.cash?'':'disabled'}>${sh.sel.length>room?'Not enough room on your quay':cost>p.cash?`That costs $${cost}`:`Buy ${sh.sel.length} for $${cost}`}</button>` },
 sail(){ const p=P(), at=p.ship.at, hold=p.ship.cargo;
  if(at!=='sea') return head('Set sail')+`<p>Your ship is ${esc(where(p))}. Every route goes through open sea.</p><button class="go" data-do="ok">Sail to open sea</button>`+tip('Two actions per turn','Leaving port and arriving somewhere can both happen in one turn.');
  if(sh.to==null) return head('Set sail')+`<p>Aboard: ${bar(hold)||'nothing yet'}</p><button class="line" data-do="to" data-k="isle" ${hold.length?'':'disabled'}><svg class="good" viewBox="-48 -60 96 80"><use href="#tower"/></svg><span>Lantern Isle<small>Auction your cargo of ${hold.length}</small></span></button>${S.players.map((q,k)=>k===me?'':`<button class="line" data-do="to" data-k="${k}">${bird(q.bird)}<span>${esc(q.name)}’s quay<small>${q.quay.map(c=>`${G[c.g]} $${c.p}`).join(', ')||'Empty'}</small></span></button>`).join('')}`+tip('Where to go',hold.length>=3?`A cargo like yours should draw about $${Math.round(L.estBid(S,me,hold))}, doubled by the bank.`:'Two goods rarely justify the trip. Aim for three to five, of different kinds.');
  const q=S.players[sh.to], got=sh.sel.map(i=>q.quay[i]), cost=got.reduce((t,c)=>t+c.p,0), all=hold.concat(got.map(c=>c.g)), e=Math.round(L.estBid(S,me,all));
  return head(`${esc(q.name)}’s quay`)+`<p>Choose what to load. You have $${p.cash} and ${L.HOLD-hold.length} spaces.</p><div class="row">${q.quay.map((c,i)=>`<button class="cr" data-do="pick" data-j="${i}" aria-pressed="${sh.sel.includes(i)}">${good(c.g)}$${c.p}</button>`).join('')||'<p>Nothing to load here.</p>'}</div><p>In your hold after loading: ${bar(all)||'nothing'}</p>`+
  tip('Is it worth it?',all.length?`This hold should draw a bid near $${e}. Sell it and you collect about $${2*e}. Loading here costs $${cost}.`:'Tap goods to see what the cargo might fetch.')+`<div class="row"><button data-do="to" data-k="">Other ports</button><button class="go" style="flex:1" data-do="ok" ${all.length<=L.HOLD&&cost<=p.cash?'':'disabled'}>${all.length>L.HOLD?'Your hold takes five':cost>p.cash?`That costs $${cost}`:got.length?`Dock and pay $${cost}`:'Dock without loading'}</button></div>` },
 build(){ const p=P(), sc=L.shopCost(p), dc=L.shedCost(p);
  return head('Build')+`<h3>Workshop${sc!==null?`, $${sc}`:''}</h3>${sc===null?'<p>You already run four workshops.</p>':`<p>Makes one more good each time you craft, and adds two yard spaces.</p>${G.map((n,g)=>p.shops.includes(g)?'':`<button class="line" data-do="shop" data-k="${g}" ${p.cash<sc?'disabled':''}>${good(g)}<span>${n}<small>${S.players.filter(q=>q.shops.includes(g)).length} other makers, ${S.supply[g]} left, worth ${p.card[g]==='S'?'$4 or $10':'$'+p.card[g]} to you</small></span></button>`).join('')}`}<h3>Shed${dc!==null?`, $${dc}`:''}</h3>${dc===null?'<p>You already have five sheds.</p>':`<button class="line" data-do="shed" ${p.cash<dc?'disabled':''}><span>Add a shed<small>Your quay goes from ${p.sheds} to ${p.sheds+1} spaces</small></span></button>`}`+tip('What to build','Making a good that nobody else makes lets you charge more. Avoid copying two rivals. Buildings score nothing at the end, so stop investing around the halfway point.') },
 prices(){ return head('Change prices')+(sh.y.length?'<h3>Yard</h3>'+priceRows(sh.y,'y','$1 to $5'):'')+(sh.q.length?'<h3>Quay</h3>'+priceRows(sh.q,'q','$2 to $7'):'')+(sh.y.length+sh.q.length?'':'<p>You have nothing for sale.</p>')+tip('This costs an action','Crafting and stocking up both let you reprice that store for free. Use this only when a sale depends on it.')+`<button class="go" data-do="ok" ${sh.y.length+sh.q.length?'':'disabled'}>Set prices for 1 action</button>` },
 bank(){ const p=P(); return head('The bank')+`<p>You have $${p.cash} and ${p.loans} of 2 loans. Banking uses no action.</p><button class="go" data-do="loan" ${p.loans>1?'disabled':''}>Borrow $10</button><button data-do="repay" ${p.loans&&p.cash>=10?'':'disabled'}>Repay $10</button><p>Each loan costs $1 at the start of your turn, and $11 if you still owe it at the end.</p>`+tip('When to borrow','Borrow to fill a ship or place a strong bid, not to sit on cash. A good cargo returns the loan in a turn or two.') },
 hint(){ const [a,b]=describe(sh.a); return head('A suggestion')+`<h3>${esc(a)}</h3><p>${esc(b)}</p><button class="go" data-do="take">Do this</button><p>This is what a hard computer merchant would do in your place, using only what you can see.</p>` },
 bid(){ const A=S.auc, p=P(), w=Math.round(L.gain(S,me,A.cargo)), n=p.isle.map((c,g)=>c+A.cargo.filter(x=>x===g).length), mx=L.maxBid(S,me);
  return head('Sealed bid',false)+`<p><b>${esc(S.players[A.seller].name)}</b> has landed with this cargo. Everyone bids in secret.</p><div class="row">${bar(A.cargo)}</div><div class="line"><button data-do="bid-5" style="width:44px;padding:0">−5</button><button data-do="bid-1" style="width:44px;padding:0">−1</button><span class="big" style="text-align:center">$${sh.v}</span><button data-do="bid1" style="width:44px;padding:0">+1</button><button data-do="bid5" style="width:44px;padding:0">+5</button></div><p>You have $${p.cash}${mx>p.cash?`. You can bid up to $${mx}; loans cover the rest if you win`:''}.</p>`+
  tip('What it is worth',`About $${w} to your final score, given what you already have on the isle. Bidding around $${Math.round(w*.5)} to $${Math.round(w*.7)} leaves a profit. If every bid is low, ${esc(S.players[A.seller].name)} can match the top one and keep the goods.`)+`<b>Your contract</b>${contract(p.card)}<p>On the isle if you win: ${n.map((c,g)=>c?good(g)+'×'+c:'').join(' ')}</p><button class="go" data-do="ok">Seal a bid of $${sh.v}</button>` },
 decide(){ const A=S.auc, w=Math.round(L.gain(S,me,A.cargo)), can=L.credit(P())>=A.high; return head('Your cargo is up',false)+`<div class="row">${bar(A.cargo)}</div>${bids(A)}<button class="go" data-do="sell">Sell: collect $${2*A.high}<br><small>$${A.high} from ${esc(S.players[A.win].name)}, matched by the bank</small></button><button data-do="keep" ${can?'':'disabled'} style="background:#fff">Keep it: pay the bank $${A.high}</button>`+tip('Sell or keep?',`Keeping adds about $${w} to your score, less the $${A.high} you pay: $${w-A.high} net. Selling is $${2*A.high} in cash${2*A.high>=w-A.high?', which looks better here':'. Keeping looks better here'}.`) },
 reveal(){ const A=sh.auc; return head('Auction result')+`<div class="row">${bar(A.cargo)}</div>${bids(A)}<p><b>${esc(S.players[A.seller].name)}</b> ${A.sold?`sold to <b>${esc(S.players[A.win].name)}</b> and collected $${2*A.high}.`:`turned down $${A.high}, paid it to the bank and kept the cargo.`}</p>`+tip('Read the bids','A rival who bids high on a small cargo probably has one of its goods near the top of their contract. Remember it for your next load.')+'<button class="go" data-do="close">Carry on</button>' },
 log(){ return head('Ship’s log')+`<div class="stackv">${S.log.slice().reverse().map(t=>`<p>${esc(t)}</p>`).join('')}</div>` },
 menu(){ return head('Menu')+`<button data-do="rules2">Rules and strategy</button><button data-do="coachflip">Turn coach ${coach?'off':'on'}</button>${net&&S.host===uid?S.players.map((p,k)=>p.ai||k===me?'':`<button data-do="sub" data-k="${k}">Let the computer play for ${esc(p.name)}</button>`).join(''):''}<button data-do="home">Leave to the start screen</button><p>${net?`Room ${esc(net.code)}. `:''}Your game is saved, and you can continue it from the start screen.</p>` }};
const bids=A=>`<table>${Object.keys(A.bids).map(Number).sort((a,b)=>A.bids[b]-A.bids[a]).map(k=>`<tr><td>${esc(S.players[k].name)}${k===A.win?' (top bid)':''}</td><td><b>$${A.bids[k]}</b></td></tr>`).join('')}</table>`;
function drawSheet(){ const s=$('sheet'), y=s.scrollTop; s.innerHTML=VIEW[sh.k](); s.scrollTop=y }

function finale(){ if(!S.shown){ S.shown=true; if(!net) store.del('save') } closeSheet(true);
  const r=S.players.map((p,k)=>({p,k,f:L.finalScore(S,k)})).sort((a,b)=>b.f.score-a.f.score), top=r[0], mine=r.find(x=>x.k===me), h=S.hist.length?S.hist.reduce((t,x)=>t+x[0],0)/S.hist.reduce((t,x)=>t+x[1],0):0, n=top.f.score===r[1].f.score;
  const lesson=mine.f.glut>=0&&P().isle[mine.f.glut]>2?`Your ${P().isle[mine.f.glut]} ${G[mine.f.glut].toLowerCase()} scored nothing as your biggest pile. Next time, spread your winning bids across more goods.`:!mine.f.full?'You never got all five goods to the isle. Completing the set lifts your special good from $4 to $10 each.':!(P().did.sold>2)?'You landed few cargoes for sale. The bank matches every winning bid, so auctions are where the big money comes in.':`Winning bids averaged $${h.toFixed(1)} per good. When you can load a mixed cargo for less than that each, set sail.`;
  page(`<h2>${n?'A tie at the top':top.k===me?'You win the season':esc(top.p.name)+' wins the season'}</h2>${r.map((x,j)=>{ const f=x.f; return `<div class="seat"><div class="row">${bird(x.p.bird)}<b style="flex:1">${j+1}. ${esc(x.p.name)}</b><span class="big">$${f.score}</span></div><p>Cash $${f.cash}, isle goods $${f.total}, hold $${f.hold}, quay $${f.quay}${f.debt?`, debts −$${f.debt}`:''}</p><div class="con">${x.p.isle.map((c,g)=>`<div style="${g===f.glut?'opacity:.55':''}">${good(g)}<br>${c} × $${f.val[g]}<small>${g===f.glut?'glut, $0':'$'+c*f.val[g]}</small></div>`).join('')}</div></div>`}).join('')}<div class="tip"><b>For next time</b>${lesson}</div>${net?'':'<button class="go" data-do="setup">Play again</button>'}<button data-do="home">Start screen</button>`) }

function rules(from){ page(`<div class="row"><button data-do="${from?'togame':'home'}">${from?'Back to the game':'Back'}</button></div><div id="rules" class="stackv"><h2>Rules and strategy</h2>
<section><h3>The idea</h3><p>Every good passes through several hands, and each owner names a price. Most money at the end of the season wins.</p><div class="flow"><div><b>Yard</b>You craft it, a rival buys it</div><div><b>Quay</b>You resell it, a rival’s ship loads it</div><div><b>Ship</b>Carries up to 5</div><div><b>Isle</b>Sold by sealed bid</div></div><p>You may never load from your own quay or stock from your own yard.</p></section>
<section><h3>Your turn</h3><p>Pay $1 for each loan, then take two actions. You may repeat an action, except Craft.</p><table>
<tr><th>Craft</th><td>Pay $1 to the merchant before you. Each workshop makes one good. Set each price from $1 to $5. The yard holds 2 goods per workshop.</td></tr>
<tr><th>Stock up</th><td>Buy any goods from one rival’s yard for your quay. Set each price from $2 to $7. The quay holds 1 good per shed.</td></tr>
<tr><th>Sail</th><td>Move between open sea and a port. Docking at a rival’s quay lets you load as part of the action. Landing at the isle starts an auction.</td></tr>
<tr><th>Build</th><td>Workshops cost $5, $8, then $11, each for a new good. Sheds cost $4, $5, $6, then $8.</td></tr>
<tr><th>Prices</th><td>Change any prices in your yard and quay.</td></tr>
<tr><th>Bank</th><td>Free, at any point in your turn. Borrow or repay $10, with 2 loans at most.</td></tr></table></section>
<section><h3>The auction</h3><p>Every other merchant seals a bid for the whole cargo. The highest wins, and a tie goes to whoever sits soonest after the seller. Then the seller chooses:</p><ul><li><b>Sell.</b> Take the bid, plus the same again from the bank. A $12 bid pays $24.</li><li><b>Keep.</b> Pay the top bid to the bank and place the goods in your own space on the isle.</li></ul></section>
<section><h3>End and scoring</h3><p>The season ends after the turn in which a second good runs out, or after 40 rounds. Everyone reveals their contract and adds up:</p><ul><li>Cash.</li><li>Goods on the isle at contract prices: $9, $7, $5 and $3, and one special good at $4, or $10 if you have all five kinds there.</li><li>Your biggest pile on the isle is a glut and scores nothing. If piles tie, the cheapest is dropped.</li><li>$3 for each good in your hold and $2 for each on your quay. Your yard scores nothing.</li><li>Minus $11 for each loan.</li></ul></section>
<section><h3>Strategy</h3><ul><li><b>Early:</b> a second workshop and a second shed by round 3 usually pay back several times over.</li><li><b>Mix your cargo.</b> Different goods help every bidder dodge the glut, so they draw higher bids.</li><li><b>Pick your sacrifice.</b> You will lose one pile. Let it be your $3 good, and make sure it is the tallest.</li><li><b>Keep bidding money.</b> When rivals are broke, cargoes go cheap. When you are broke, you hand them over.</li><li><b>Sell at three times.</b> Selling gains twice the bid and keeping costs one more, so keep a cargo only when it is worth over three times the top bid to you.</li><li><b>Mind the clock.</b> The numbers at the top show goods left. If you are ahead, craft the scarce ones and end the season.</li></ul></section></div>`) }

// ---------- Taps ----------
const DO={ menu0(){ home() }, home(){ closeSheet(true); if(net) leave(); saveCfg(); home() }, setup(){ leave(); setup() }, online(){ online() }, tutorial(){ leave(); tutorial() }, rules(){ rules(false) }, rules2(){ closeSheet(true); rules(true) }, togame(){ show('game'); changed() }, resume, start(){ startLocal() },
 bird(d){ saveCfg(); cfg.bird=+d.v; store.set('cfg',cfg); document.querySelectorAll('.birds button').forEach((b,k)=>b.setAttribute('aria-pressed',k===cfg.bird)); if(document.querySelector('[data-do=start]')) keep(setup) },
 len(d){ saveCfg(); cfg.len=d.v; keep(setup) }, addr(){ saveCfg(); cfg.rivals.push('medium'); keep(setup) }, drop(d){ saveCfg(); cfg.rivals.splice(+d.k,1); keep(setup) }, coachset(d){ saveCfg(); coach=d.v==='tips on'; store.set('coach',coach); keep(setup) },
 host, join, launch, async invite(){ const url=location.origin+'/#'+net.code; try{ if(navigator.share) await navigator.share({title:'Lantern Isle',text:`Join my Lantern Isle game. Room code ${net.code}.`,url}); else { await navigator.clipboard.writeText(url); toast('Invite link copied.') } }catch(e){ if(e.name!=='AbortError') toast(url) } }, addbot(){ setRoom({bots:[...room.bots,'medium']}) }, rmbot(d){ setRoom({bots:room.bots.filter((_,k)=>k!==+d.k)}) }, rlen(d){ setRoom({len:d.v}) },
 sub(d){ const p=S.players[+d.k]; p.ai='medium'; p.uid=null; S.log.push(`The computer takes over for ${p.name}.`); closeSheet(true); commit() },
 log(){ openSheet({k:'log'}) }, menu(){ openSheet({k:'menu'}) }, close(){ closeSheet() }, scores(){ finale() }, coachflip(){ coach=!coach; store.set('coach',coach); drawSheet(); draw() }, step(){ tut++; if(tut>=STEPS.length) tut=-1; if(!net) store.set('save',{S,tut}); draw() },
 craft(){ const p=P(); let room=L.yardCap(p)-p.yard.length; if(room<1) return toast('Your yard is full. Lower a price or build a workshop.'); const it=p.shops.filter(g=>S.supply[g]>0).map(g=>({g,p:L.yardPrice(S,me,g,'hard'),on:room-->0})); if(!it.length) return toast('Your goods have run out.'); openSheet({k:'craft',items:it,old:L.clone(p.yard)}) },
 stock(){ const p=P(); if(L.quayCap(p)<=p.quay.length) return toast('Your quay is full. Build a shed or lower a price.'); const o=S.players.map((q,k)=>[k===me?-1:q.yard.length,k]).sort((a,b)=>b[0]-a[0]); openSheet({k:'stock',from:o[0][1],sel:[],old:L.clone(p.quay)}) },
 sail(){ openSheet({k:'sail',to:null,sel:[]}) }, build(){ openSheet({k:'build'}) }, prices(){ openSheet({k:'prices',y:L.clone(P().yard),q:L.clone(P().quay)}) }, bank(){ openSheet({k:'bank'}) },
 hint(){ openSheet({k:'hint',a:L.choose(S,'hard')}) }, take(){ move(sh.a) }, end(){ move({t:'end'}) },
 'go-isle'(){ if(myTurn()&&S.acts&&P().ship.at==='sea') openSheet({k:'sail',to:null,sel:[]}) }, 'go-quay'(d){ if(myTurn()&&S.acts) openSheet({k:'sail',to:P().ship.at==='sea'?+d.k:null,sel:[]}) },
 to(d){ if(d.k==='isle') return move({t:'sail',to:'isle'}); sh.to=d.k===''?null:+d.k; sh.sel=[]; drawSheet() }, from(d){ sh.from=+d.k; sh.sel=[]; drawSheet() },
 pick(d){ const j=+d.j; if(sh.k==='craft') sh.items[j].on=!sh.items[j].on; else if(sh.k==='sail') sh.sel=sh.sel.includes(j)?sh.sel.filter(x=>x!==j):[...sh.sel,j]; else { const c=S.players[sh.from].yard[j]; sh.sel=sh.sel.some(x=>x.i===j)?sh.sel.filter(x=>x.i!==j):[...sh.sel,{i:j,p:L.quayPrice(S,me,c.g,'hard',c.p)}] } drawSheet() },
 inc(d){ nudge(d.v,1) }, dec(d){ nudge(d.v,-1) }, shop(d){ move({t:'shop',g:+d.k}) }, shed(){ move({t:'shed'}) }, loan(){ bank('loan') }, repay(){ bank('repay') },
 sell(){ L.decide(S,true); closeSheet(true); commit() }, keep(){ const e=L.decide(S,false); if(e) return toast(e); closeSheet(true); commit() },
 ok(){ const pr=a=>a.map(c=>c.p);
  if(sh.k==='craft') move({t:'craft',items:sh.items.filter(x=>x.on).map(x=>({g:x.g,p:x.p})),old:pr(sh.old)}); else if(sh.k==='stock') move({t:'stock',from:sh.from,idx:sh.sel.map(x=>x.i),prices:priceOrder(),old:pr(sh.old)});
  else if(sh.k==='sail') move(P().ship.at==='sea'?{t:'sail',to:sh.to,idx:sh.sel}:{t:'sail',to:'sea'}); else if(sh.k==='prices') move({t:'reprice',yard:pr(sh.y),quay:pr(sh.q)});
  else if(sh.k==='bid'){ const b=sh.v; sentBid=S.auc.id; if(net) P().did.bid=1; const e=sendBid(me,b); if(e) return toast(e); closeSheet(true); if(net) changed(); else commit() } } };
// The engine hands goods over in shelf order, so sort the chosen prices to match.
const priceOrder=()=>{ sh.sel.sort((a,b)=>a.i-b.i); return sh.sel.map(x=>x.p) };
const keep=f=>{ const y=scrollY; f(); scrollTo(0,y) };
function bank(t){ const e=L.act(S,{t}); if(e) return toast(e); drawSheet(); commit() }
function nudge(id,d){ const j=+id.slice(1), t=id[0], quay=t==='q'||(t==='n'&&sh.k==='stock'), list=t==='n'?(sh.items||sh.sel):sh.k==='prices'?sh[t]:sh.old; list[j].p=Math.max(quay?L.QMIN:1,Math.min(quay?L.QMAX:L.YMAX,list[j].p+d)); drawSheet() }
document.addEventListener('click',e=>{ if(e.target===$('veil')&&sh&&!['bid','decide'].includes(sh.k)) return closeSheet(); const b=e.target.closest('[data-do]'); if(!b||b.disabled) return; const k=b.dataset.do, m=k.match(/^(lvl|bot)-(\d)$/), v=k.match(/^bid(-?\d)$/);
  if(m){ if(m[1]==='lvl'){ saveCfg(); cfg.rivals[+m[2]]=b.dataset.v; keep(setup) } else setRoom({bots:room.bots.map((x,i)=>i===+m[2]?b.dataset.v:x)}) } else if(v){ sh.v=Math.max(0,Math.min(L.maxBid(S,me),sh.v+ +v[1])); drawSheet() } else DO[k]?.(b.dataset) });
document.addEventListener('keydown',e=>{ if(e.key==='Escape'&&sh&&!['bid','decide'].includes(sh.k)) closeSheet() });
self.LIdebug=()=>({S,me,tut,sh,net});

// A new version of the page reloads it: go back to the game that was open.
const hot=self.claude?.hot, boot=d=>{ if(d?.playing&&store.get('save')){ home(); resume() } else if(d?.menu) home(); else show('title') };
hot?.snapshot?.(()=>({menu:$('title').hidden,playing:!!S&&!$('game').hidden&&S.phase!=='over'}));
// An invite link carries the room code after the #.
const invited=()=>{ const c=location.hash.slice(1).toUpperCase(); if(!self.LIdb||!/^[A-Z]{4}$/.test(c)) return false; history.replaceState(null,'',location.pathname); online().then(()=>{ if($('cd')) $('cd').value=c }); return true };
if(self.LIdb) addEventListener('hashchange',()=>{ if(!S||S.phase==='over'||!$('home').hidden) invited() });
if(hot?.ready) hot.ready(boot); else { boot(hot?.data); invited() }
}

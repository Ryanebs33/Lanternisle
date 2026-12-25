// Lantern Isle: rules engine and computer merchants. No page code in here.
const LI = (() => {
const GOODS = ['Honey','Wool','Copper','Indigo','Cedar'];
const SHOP_COST = [0,5,8,11], SHED_COST = [0,4,5,6,8];
const HOLD = 5, LOAN = 10, MAXLOAN = 2, YMAX = 5, QMIN = 2, QMAX = 7;
const ROLES = [9,7,5,3,'S'], SHOW_FULL = 10, SHOW_PART = 4;
const LEVELS = ['easy','medium','hard'];
const clone = o => JSON.parse(JSON.stringify(o));
const shuffle = a => { for (let i=a.length-1;i>0;i--){const j=Math.random()*(i+1)|0;[a[i],a[j]]=[a[j],a[i]]} return a };
const LENGTH = {quick:n=>n*2+1, standard:n=>n*3, long:n=>n*4};

function create(seats, length='standard') {
  const n = seats.length, con = shuffle([0,1,2,3,4]), first = shuffle([0,1,2,3,4]);
  const stock = LENGTH[length](n);
  const S = {v:1, rev:1, n, length, stock, supply:Array(5).fill(stock), turn:Math.random()*n|0, acts:2, crafted:false,
    phase:'act', round:1, moves:0, aucs:0, auc:null, last:null, hist:[], log:[], players:[]};
  seats.forEach((s,i) => { const g = first[i]; S.supply[g]--;
    S.players.push({name:s.name, bird:s.bird, ai:s.ai||null, uid:s.uid||null, cash:20, loans:0, shops:[g], sheds:1,
      yard:[{g,p:2}], quay:[], ship:{at:'sea',cargo:[]}, isle:[0,0,0,0,0],
      card:GOODS.map((_,k)=>ROLES[(k*2+con[i])%5]), did:{}}) });
  S.first = S.turn;
  say(S, `${S.players[S.turn].name} takes the first turn.`);
  return S;
}
const say = (S,t) => { S.log.push(t); if (S.log.length>50) S.log.shift() };
const yardCap = p => p.shops.length*2, quayCap = p => p.sheds;
const credit = p => p.cash + LOAN*(MAXLOAN-p.loans);
const shopCost = p => p.shops.length<4 ? SHOP_COST[p.shops.length] : null;
const shedCost = p => p.sheds<5 ? SHED_COST[p.sheds] : null;
const progress = S => { const s=[...S.supply].sort((a,b)=>a-b); return Math.min(1, 1-s[1]/S.stock) };
const did = (p,k) => p.did[k]=(p.did[k]||0)+1;
const cover = (p,amt) => { while (p.cash<amt && p.loans<MAXLOAN){p.cash+=LOAN;p.loans++} p.cash-=amt };
const names = gs => { const c={}; gs.forEach(g=>c[g]=(c[g]||0)+1); return Object.keys(c).map(g=>`${c[g]} ${GOODS[g].toLowerCase()}`).join(', ') };

// Final value of delivered goods. Returns {total, glut, full}
function isleFinal(count, card) {
  const full = count.every(c=>c>0), val = card.map(r=>r==='S'?(full?SHOW_FULL:SHOW_PART):r);
  const top = Math.max(...count); let glut=-1;
  if (top>0) count.forEach((c,g)=>{ if (c===top && (glut<0 || val[g]<val[glut])) glut=g });
  return {total:count.reduce((t,c,g)=>t+(g===glut?0:c*val[g]),0), glut, full, val};
}
function finalScore(S,i) {
  const p=S.players[i], f=isleFinal(p.isle,p.card);
  const hold=p.ship.cargo.length*3, quay=p.quay.length*2, debt=p.loans*11;
  return {...f, cash:p.cash, hold, quay, debt, score:p.cash+f.total+hold+quay-debt};
}
const pick = (arr,idx) => { const s=new Set(idx); return [arr.filter((_,k)=>s.has(k)), arr.filter((_,k)=>!s.has(k))] };
const okPrice = (p,lo,hi) => Number.isInteger(p)&&p>=lo&&p<=hi;
const okIdx = (a,len) => Array.isArray(a)&&a.length>0&&new Set(a).size===a.length&&a.every(k=>Number.isInteger(k)&&k>=0&&k<len);

// Applies one move for the merchant whose turn it is. Returns an error string, or null.
// quiet: used by the computer's look-ahead, where a delivery is estimated instead of auctioned.
function act(S,a,quiet) {
  const i=S.turn, p=S.players[i];
  if (S.phase!=='act') return 'Wait for the auction to finish.';
  if (a.t==='loan') { if (p.loans>=MAXLOAN) return 'You already have two loans.'; p.loans++; p.cash+=LOAN; if(!quiet)say(S,`${p.name} borrows $10.`); return null }
  if (a.t==='repay') { if (!p.loans) return 'You have no loan.'; if (p.cash<LOAN) return 'You need $10 to repay a loan.'; p.loans--; p.cash-=LOAN; if(!quiet)say(S,`${p.name} repays a loan.`); return null }
  if (a.t==='end') { endTurn(S,quiet); return null }
  if (S.acts<1) return 'No actions left this turn.';
  let msg='';
  if (a.t==='shop') {
    const c=shopCost(p); if (c===null) return 'You already run four workshops.';
    if (p.shops.includes(a.g)) return 'Each of your workshops must make a different good.';
    if (p.cash<c) return `That costs $${c}.`;
    p.cash-=c; p.shops.push(a.g); msg=`${p.name} opens a ${GOODS[a.g].toLowerCase()} workshop for $${c}.`;
  } else if (a.t==='shed') {
    const c=shedCost(p); if (c===null) return 'You already have five sheds.';
    if (p.cash<c) return `That costs $${c}.`;
    p.cash-=c; p.sheds++; msg=`${p.name} builds a shed for $${c}.`;
  } else if (a.t==='craft') {
    if (S.crafted) return 'You can craft only once a turn.';
    if (p.cash<1) return 'You need $1 for wages.';
    const gs=a.items.map(x=>x.g);
    if (!gs.length || new Set(gs).size!==gs.length || gs.some(g=>!p.shops.includes(g)||S.supply[g]<1)) return 'Those goods cannot be crafted.';
    if (p.yard.length+gs.length>yardCap(p)) return 'Your yard is full.';
    if (a.items.some(x=>!okPrice(x.p,1,YMAX))) return 'Yard prices run from $1 to $5.';
    if (a.old && (a.old.length!==p.yard.length || a.old.some(x=>!okPrice(x,1,YMAX)))) return 'Check your prices.';
    p.cash--; S.players[(i+S.n-1)%S.n].cash++; S.crafted=true;
    if (a.old) a.old.forEach((x,k)=>p.yard[k].p=x);
    a.items.forEach(x=>{ S.supply[x.g]--; p.yard.push({g:x.g,p:x.p}) });
    msg=`${p.name} crafts ${names(gs)}.`;
  } else if (a.t==='stock') {
    const q=S.players[a.from]; if (!q||a.from===i) return 'Pick a rival’s yard.';
    if (!okIdx(a.idx,q.yard.length)) return 'Pick at least one good.';
    if (p.quay.length+a.idx.length>quayCap(p)) return 'Your quay has no room. Build a shed.';
    const [got,rest]=pick(q.yard,a.idx), cost=got.reduce((t,c)=>t+c.p,0);
    if (p.cash<cost) return `That costs $${cost}.`;
    if (a.prices.length!==got.length || a.prices.some(x=>!okPrice(x,QMIN,QMAX))) return 'Quay prices run from $2 to $7.';
    if (a.old && (a.old.length!==p.quay.length || a.old.some(x=>!okPrice(x,QMIN,QMAX)))) return 'Check your prices.';
    p.cash-=cost; q.cash+=cost; q.yard=rest;
    if (a.old) a.old.forEach((x,k)=>p.quay[k].p=x);
    got.forEach((c,k)=>p.quay.push({g:c.g,p:a.prices[k]}));
    msg=`${p.name} buys ${names(got.map(c=>c.g))} from ${q.name}’s yard for $${cost}.`;
  } else if (a.t==='reprice') {
    if (a.yard.length!==p.yard.length||a.quay.length!==p.quay.length||a.yard.some(x=>!okPrice(x,1,YMAX))||a.quay.some(x=>!okPrice(x,QMIN,QMAX))) return 'Check your prices.';
    a.yard.forEach((x,k)=>p.yard[k].p=x); a.quay.forEach((x,k)=>p.quay[k].p=x); msg=`${p.name} changes prices.`;
  } else if (a.t==='sail') {
    const at=p.ship.at;
    if (a.to==='sea') { if (at==='sea') return 'You are already at sea.'; p.ship.at='sea'; msg=`${p.name} heads out to open sea.` }
    else {
      if (at!=='sea') return 'Sail out to open sea first.';
      if (a.to==='isle') {
        if (!p.ship.cargo.length) return 'Your hold is empty.';
        p.ship.at='isle'; S.acts--; did(p,'isle');
        if (quiet) { const c=p.ship.cargo, b=estBid(S,i,c), own=gain(S,i,c); p.ship.cargo=[]; if (3*b>=own||credit(p)<b) p.cash+=2*b; else {cover(p,b); c.forEach(g=>p.isle[g]++)} return null }
        S.auc={id:++S.aucs, seller:i, cargo:p.ship.cargo.slice(), bids:{}}; S.phase='auction';
        say(S,`${p.name} lands at Lantern Isle with ${names(p.ship.cargo)}.`); S.moves++; return null;
      }
      const q=S.players[a.to]; if (!q||a.to===i) return 'You cannot load at your own quay.';
      const idx=a.idx||[]; if (idx.length&&!okIdx(idx,q.quay.length)) return 'Check your selection.';
      if (p.ship.cargo.length+idx.length>HOLD) return 'Your ship holds five goods.';
      const [got,rest]=pick(q.quay,idx), cost=got.reduce((t,c)=>t+c.p,0);
      if (p.cash<cost) return `That costs $${cost}.`;
      p.ship.at=a.to; p.cash-=cost; q.cash+=cost; q.quay=rest; p.ship.cargo.push(...got.map(c=>c.g));
      if (got.length) did(p,'load');
      msg=got.length?`${p.name} docks with ${q.name} and loads ${names(got.map(c=>c.g))} for $${cost}.`:`${p.name} docks with ${q.name}.`;
    }
  } else return 'Unknown move.';
  did(p,a.t); S.acts--; if(!quiet){ say(S,msg); S.moves++ }
  return null;
}
const bidders = S => S.players.map((_,k)=>k).filter(k=>k!==S.auc.seller);
const maxBid = (S,k) => Math.max(0,credit(S.players[k]));
function bid(S,k,amt) {
  if (S.phase!=='auction'||k===S.auc.seller) return 'There is no bid to make.';
  if (!Number.isInteger(amt)||amt<0||amt>maxBid(S,k)) return 'Check your bid.';
  S.auc.bids[k]=amt; did(S.players[k],'bid');
  if (bidders(S).every(b=>b in S.auc.bids)) reveal(S);
  return null;
}
function reveal(S) { // ties go to the bidder who sits soonest after the seller
  const A=S.auc; let best=-1;
  for (let d=1;d<S.n;d++){ const k=(A.seller+d)%S.n; if (best<0||A.bids[k]>A.bids[best]) best=k }
  A.win=best; A.high=A.bids[best]; S.phase='decide'; S.moves++;
}
function decide(S,sell) {
  if (S.phase!=='decide') return 'There is nothing to decide.';
  const A=S.auc, p=S.players[A.seller], w=S.players[A.win];
  if (!sell && credit(p)<A.high) return 'You cannot afford to match the bid.';
  if (sell) { cover(w,A.high); p.cash+=2*A.high; A.cargo.forEach(g=>w.isle[g]++); did(p,'sold');
    say(S,`${w.name} wins the cargo for $${A.high}. ${p.name} collects $${2*A.high}.`) }
  else { cover(p,A.high); A.cargo.forEach(g=>p.isle[g]++); did(p,'kept'); say(S,`${p.name} keeps the cargo, paying the bank $${A.high}.`) }
  p.ship.cargo=[]; S.hist.push([A.high,A.cargo.length]); S.last={...A,sold:!!sell}; S.auc=null; S.phase='act'; S.moves++;
  return null;
}
function endTurn(S,quiet) {
  if (quiet) { S.acts=0; return }
  if (S.supply.filter(x=>x===0).length>=2 || (S.round>=40 && (S.turn+1)%S.n===S.first)) { S.phase='over'; say(S,'The season is over.'); return }
  S.turn=(S.turn+1)%S.n; if (S.turn===S.first) S.round++;
  S.acts=2; S.crafted=false; S.moves++;
  const p=S.players[S.turn];
  for (let k=p.loans;k>0;k--) {
    if (p.cash>0) { p.cash--; continue }
    if (p.loans<MAXLOAN) { p.loans++; p.cash+=LOAN-1; say(S,`${p.name} borrows $10 to cover interest.`); continue }
    const v=isleFinal(p.isle,p.card).val, own=p.isle.map((c,g)=>c?g:-1).filter(g=>g>=0).sort((a,b)=>v[a]-v[b]);
    if (own.length) p.isle[own[0]]--; else if (p.quay.length) p.quay.pop(); else if (p.yard.length) p.yard.pop(); else continue;
    say(S,`${p.name} cannot pay interest, so the bank takes one good.`);
  }
}

// ---------- Computer merchants. They use only what a player at the table could see. ----------
function isleSoft(count,card,pr) { // expected worth of delivered goods, before the season is settled
  const kinds=count.filter(c=>c>0).length, full=kinds===5, ch=full?1:(kinds/5)*(1-pr)*.8;
  const val=card.map(r=>r==='S'?SHOW_PART+(SHOW_FULL-SHOW_PART)*ch:r), top=Math.max(...count); let loss=0;
  if (top>0) { loss=Infinity; count.forEach((c,g)=>{ if(c===top) loss=Math.min(loss,c*val[g]) }) }
  return count.reduce((t,c,g)=>t+c*val[g],0)-(.35+.65*pr)*loss;
}
const AVG=[6,6,6,6,6];
const gain=(S,k,cargo,card)=>{ const p=S.players[k],c=p.isle.slice(),pr=progress(S),C=card||p.card,b=isleSoft(c,C,pr); cargo.forEach(g=>c[g]++); return isleSoft(c,C,pr)-b };
function estBid(S,seller,cargo) {
  let top=0; if (!cargo.length) return 0;
  S.players.forEach((q,k)=>{ if(k!==seller) top=Math.max(top,Math.min(q.cash+(q.loans?0:6),gain(S,k,cargo,AVG)*.62)) });
  if (S.hist.length>1) { const h=S.hist.slice(-5), r=h.reduce((t,x)=>t+x[0],0)/h.reduce((t,x)=>t+x[1],0); top=top*.6+Math.min(top*1.4,r*cargo.length)*.4 }
  return top;
}
const YP=[0,.95,.9,.72,.4,.2], QP=[0,0,.97,.93,.85,.68,.42,.2];
function yardPrice(S,i,g,lvl) {
  if (lvl==='easy') return 1+(Math.random()*4|0);
  if (lvl==='medium') return 2;
  const same=S.players.reduce((t,q,k)=>t+(k===i?0:q.yard.filter(c=>c.g===g).length),0), room=S.players.reduce((t,q,k)=>t+(k===i?0:quayCap(q)-q.quay.length),0);
  return same===0&&room>=2?3:room===0?2:2+(S.supply[g]<3&&same<1?1:0);
}
function quayPrice(S,i,g,lvl,cost=2) {
  if (lvl==='easy') return Math.min(QMAX,Math.max(QMIN,cost+(Math.random()*4|0)));
  if (lvl==='medium') return Math.max(4,cost+1);
  const same=S.players.reduce((t,q,k)=>t+(k===i?0:q.quay.filter(c=>c.g===g).length),0);
  return Math.min(QMAX,Math.max(same?3:4,cost+1));
}
function worth(S,i) {
  const p=S.players[i], r=1-progress(S); let v=p.cash-p.loans*(11+r*5)+isleSoft(p.isle,p.card,1-r);
  p.yard.forEach(c=>v+=c.p*YP[c.p]*(.35+.65*Math.min(1,r*3))); p.quay.forEach(c=>v+=Math.max(2,c.p*QP[c.p]*(.5+.5*Math.min(1,r*3))));
  const L=p.ship.cargo;
  if (L.length) { const b=estBid(S,i,L), steps=p.ship.at==='sea'?1:2; v+=Math.max(L.length*3*(r<.12?1:0), Math.max(2*b,gain(S,i,L)-b)*(r<.1&&steps===2?.45:.93)-steps*.8) }
  else if (p.ship.at!=='sea') v-=.8;
  v+=r*[0,0,13,20,24][p.shops.length]+r*[0,0,8,14,18,20][p.sheds];
  if (p.cash<3) v-=(3-p.cash)*1.2;
  return v;
}
function options(S,i,lvl) {
  const p=S.players[i], out=[], others=S.players.map((_,k)=>k).filter(k=>k!==i);
  if (S.acts<1) return out;
  if (!S.crafted&&p.cash>=1) {
    const room=yardCap(p)-p.yard.length, gs=p.shops.filter(g=>S.supply[g]>0).sort((a,b)=>S.supply[b]-S.supply[a]).slice(0,room);
    if (gs.length) out.push({t:'craft',items:gs.map(g=>({g,p:yardPrice(S,i,g,lvl)}))});
  }
  const sc=shopCost(p); if (sc!==null&&p.cash>=sc) {
    const made=GOODS.map((_,g)=>S.players.filter(q=>q.shops.includes(g)).length*3-S.supply[g]);
    const g=[0,1,2,3,4].filter(g=>!p.shops.includes(g)&&S.supply[g]>1).sort((a,b)=>made[a]-made[b])[0];
    if (g!==undefined) out.push({t:'shop',g});
  }
  const dc=shedCost(p); if (dc!==null&&p.cash>=dc) out.push({t:'shed'});
  const room=quayCap(p)-p.quay.length;
  if (room>0) others.forEach(k=>{
    const ord=S.players[k].yard.map((c,x)=>({...c,x})).filter(c=>c.p<=4).sort((a,b)=>a.p-b.p||p.quay.filter(q=>q.g===a.g).length-p.quay.filter(q=>q.g===b.g).length);
    for (let m=1;m<=Math.min(room,ord.length);m++){ const s=ord.slice(0,m), cost=s.reduce((t,c)=>t+c.p,0); if (cost>p.cash) break;
      out.push({t:'stock',from:k,idx:s.map(c=>c.x),prices:s.map(c=>quayPrice(S,i,c.g,lvl,c.p))}) }
  });
  if (p.ship.at==='sea') {
    if (p.ship.cargo.length) out.push({t:'sail',to:'isle'});
    others.forEach(k=>{ let left=S.players[k].quay.map((c,x)=>({...c,x})), idx=[], cost=0, have=p.ship.cargo.slice();
      while (left.length&&have.length<HOLD) {
        const b0=estBid(S,i,have); left.forEach(c=>c.m=2*(estBid(S,i,have.concat(c.g))-b0)-c.p);
        left.sort((a,b)=>b.m-a.m); const c=left.shift(); if (cost+c.p>p.cash||(c.m<-1&&idx.length)) continue;
        cost+=c.p; idx.push(c.x); have.push(c.g); out.push({t:'sail',to:k,idx:idx.slice()});
      } });
  } else out.push({t:'sail',to:'sea'});
  if (lvl!=='easy'&&(p.yard.length>=yardCap(p)||p.quay.length>=quayCap(p))) {
    const yard=p.yard.map(c=>Math.max(1,c.p-1)), quay=p.quay.map(c=>Math.max(QMIN,c.p>4?c.p-1:c.p));
    if (yard.some((x,k)=>x!==p.yard[k].p)||quay.some((x,k)=>x!==p.quay[k].p)) out.push({t:'reprice',yard,quay,lazy:1});
  }
  return out;
}
const NOISE={easy:9,medium:3,hard:0};
function choose(S,lvl) { // one move for the merchant whose turn it is
  const i=S.turn, p=S.players[i], noise=()=> (Math.random()-.5)*2*NOISE[lvl];
  if (S.acts<1&&lvl!=='easy'&&p.loans&&p.cash>=(progress(S)>.75?10:19)) return {t:'repay'};
  if (S.acts<1) return {t:'end'};
  if (p.cash<4&&p.loans<(lvl==='hard'?2:1)&&progress(S)<.8&&S.acts===2) return {t:'loan'};
  const base=worth(S,i); let best={t:'end'}, bv=base+(lvl==='easy'?1:S.acts===2?-3:.05);
  for (const a of options(S,i,lvl)) {
    const A=clone(S); if (act(A,a,true)) continue;
    let v=worth(A,i);
    if (A.acts>0&&lvl!=='easy'&&!(a.t==='sail'&&a.to==='isle')) { let m=v; for (const b of options(A,i,lvl)) { const B=clone(A); if (!act(B,b,true)) m=Math.max(m,worth(B,i)) } v=m+(v-base)*.01 }
    if (a.lazy) v+=S.players[i].did.reprice>S.round*.6?-9:.6;
    v+=noise(); if (v>bv) { bv=v; best=a }
  }
  return best;
}
function chooseBid(S,k,lvl) {
  const p=S.players[k], c=S.auc.cargo, cap=maxBid(S,k);
  if (lvl==='easy') return Math.min(Math.max(0,p.cash),Math.round(c.length*(1+Math.random()*3.2)));
  const v=gain(S,k,c);
  if (lvl==='medium') return Math.max(0,Math.min(p.cash,Math.round(v*(.45+Math.random()*.25))));
  const rival=Math.max(0,...S.players.map((q,x)=>x===k||x===S.auc.seller?0:Math.min(q.cash+LOAN*(MAXLOAN-q.loans),gain(S,x,c,AVG)*.85)));
  let b=Math.min(v*.68,rival+1); b=Math.max(b,Math.min(v*.5,c.length*2));
  const reserve=progress(S)>.8?0:2; b=b>p.cash-reserve? Math.max(p.cash-reserve,Math.min(b,p.cash+6)):b;
  return Math.max(0,Math.min(cap,Math.round(b+Math.random()*1.2-.6)));
}
function chooseSell(S,lvl) {
  const A=S.auc,p=S.players[A.seller]; if (credit(p)<A.high) return true;
  if (lvl==='easy') return A.high>0;
  const v=gain(S,A.seller,A.cargo); return (lvl==='hard'?3:3.4)*A.high>=v-(p.cash<A.high+3?3:0);
}
return {GOODS,LEVELS,HOLD,MAXLOAN,YMAX,QMIN,QMAX,LENGTH,clone,create,act,bid,reveal,decide,bidders,maxBid,yardCap,quayCap,shopCost,shedCost,credit,progress,isleFinal,finalScore,gain,estBid,choose,chooseBid,chooseSell,yardPrice,quayPrice,names};
})();
if (typeof module!=='undefined') module.exports=LI;

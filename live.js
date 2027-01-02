/* ====================================================================
   LIVE ROUND
   A round's picks, scored as the real matches finish. The picks are in
   live.json, put there from the desk once the deadline has passed; the
   results come from ESPN's tennis scoreboard, read by the visitor's own
   browser once a minute, or are typed in on the desk.

   Three parts: the rules (no page needed, so they can be tested on their
   own), the page itself, and the desk's set-up panel.
   ==================================================================== */
(function(root){
"use strict";

/* ------------------------------------------------------------------
   PART ONE: THE RULES
   Numbers in brackets are the paragraphs of the game's tie-break rules.
   A match's sets are always kept from player A's side: 63 36 64.
   A pick is stored as "1 63 36 64" (A to win), "2 2-0" (only the sets
   given) or "" (no pick).
   ------------------------------------------------------------------ */
const plain = s => String(s==null?"":s).normalize("NFD").replace(/[\u0300-\u036f]/g,"")
  .toUpperCase().replace(/[^A-Z0-9]+/g," ").trim();

/* "63", "6-3", "6:3", "7-6(5)", "119" and "1210" all mean one set. */
function readSets(text){
  const t=String(text||"").replace(/\([^)]*\)/g," ").replace(/[\u2010-\u2015]/g,"-")
    .replace(/(\d)\s*[-:\/]\s*(\d)/g,"$1-$2").replace(/[,;]/g," ");
  const out=[];
  for(const w of t.split(/\s+/)){
    let m;
    if((m=/^(\d{1,2})-(\d{1,2})$/.exec(w))) out.push([+m[1],+m[2]]);
    else if((m=/^(\d)(\d)$/.exec(w)) || (m=/^(\d\d)(\d)$/.exec(w)) || (m=/^(\d\d)(\d\d)$/.exec(w))) out.push([+m[1],+m[2]]);
    else if(w) return null;
  }
  return out;
}
/* A set that was played to its end: 6-4, 7-5, 7-6, 10-8. */
const wholeSet = s => { const hi=Math.max(s[0],s[1]), lo=Math.min(s[0],s[1]);
  return (hi===6 && lo<=4) || (hi===7 && (lo===5 || lo===6)) || (hi>7 && hi-lo===2); };
const setsWon = sets => sets.reduce((n,s)=>{ n[s[0]>s[1]?0:1]++; return n; },[0,0]);
const flip = sets => sets.map(s=>[s[1],s[0]]);

/* What a manager pastes: "DICKERSON 63 46 64", "Zarate 20", "Kuhar 6-4 6-3".
   The score is from the picked player's side. */
function readPick(text, a, b){
  const raw=String(text==null?"":text).trim();
  if(!raw || /^no picks?$/i.test(raw)) return {code:""};
  const cut=raw.search(/\s\d|\d/);
  const name=(cut<0 ? raw : raw.slice(0,cut)).trim(), score=cut<0 ? "" : raw.slice(cut).trim();
  const sa=likeness(name,a), sb=likeness(name,b);
  if(!name || Math.max(sa,sb)<0.6 || sa===sb) return {code:"", warn:`can\u2019t tell who \u201c${raw}\u201d is for`};
  const w=sa>sb?0:1;
  const sets=readSets(score);
  if(!sets) return {code:String(w+1), warn:`can\u2019t read the score in \u201c${raw}\u201d`};
  if(!sets.length) return {code:String(w+1), warn:`no score in \u201c${raw}\u201d`};
  if(sets.length===1 && Math.max(...sets[0])<=3){          // sets only: 2-0, 21, 3-1
    const s=sets[0];
    if(s[0]<=s[1]) return {code:String(w+1), warn:`\u201c${raw}\u201d has its own pick losing`};
    return {code:`${w+1} ${s[0]}-${s[1]}`};
  }
  const won=setsWon(sets);
  const warn = won[0]<=won[1] ? `\u201c${raw}\u201d has its own pick losing`
    : won[0]<2 ? `\u201c${raw}\u201d is short of a set`
    : sets.some(s=>!wholeSet(s)) ? `\u201c${raw}\u201d has a set that can\u2019t end like that` : "";
  return {code:`${w+1} `+(w?flip(sets):sets).map(s=>s.join("-")).join(" "), warn};
}
function openPick(code){
  if(!code) return null;
  const [w,...rest]=String(code).split(" "), win=+w-1;
  const sets=rest.map(x=>x.split("-").map(Number)).filter(x=>x.length===2);
  if(!sets.length) return {w:win, sets:null, sr:null};
  if(sets.length===1 && Math.max(...sets[0])<=3){
    const s=sets[0]; return {w:win, sets:null, sr: win ? [s[1],s[0]] : s};
  }
  return {w:win, sets, sr:setsWon(sets)};
}

/* A result typed by hand or in the sheet: winner 1 or 2 and the score from
   the winner's side, as the sheet has it. "61 00", "61 41" and "61 41 ret"
   are all retirements: the winner is short of the sets needed. */
function readResult(w, text, bo){
  const t=String(text==null?"":text).trim();
  if(/w\s*\/?\s*o\b|walk/i.test(t)) return {w:w-1, void:true, sets:[], games:[], ret:false};
  const ret=/ret|def/i.test(t);
  const all=(readSets(t.replace(/[a-z.]+/ig," ").trim())||[]).filter(s=>s[0]||s[1]);
  return finish({w:w-1, games:w===2?flip(all):all, ret}, bo);
}
/* Fills in what follows from the games: the whole sets, and whether it ended early. */
function finish(r, bo){
  r.sets=r.games.filter(wholeSet);
  const need=bo===5?3:2;
  if(setsWon(r.sets)[r.w]<need) r.ret=true;
  if(r.ret && !r.games.some(s=>s[0]||s[1]) && !r.started){ r.void=true; }
  return r;
}

/* One player's pick against one result. */
function mark(code, r){
  const p=openPick(code);
  if(!p) return {pick:null, ok:0, sr:0, stw:0, given:0};
  const ok=p.w===r.w?1:0;
  const sr=ok && !r.ret && p.sr && r.sets.length && String(p.sr)===String(setsWon(r.sets)) ? 1 : 0;   // [4.2.1.2]
  const given=p.sr ? p.sr[r.w] : 0;
  return {pick:p, ok, sr, stw: ok?0:given, given};                                                     // [4.2.2.1]
}

/* [4.2.3.2] Each step in turn; the first that differs decides. Doubles adds the two players up. */
function ptsSteps(code, r, bo){
  const m=mark(code,r), p=m.pick, out=[m.ok, m.sr, 0, 0, 0];
  if(!p) return out;
  const setDone=r.sets.length>0;
  if(!r.ret || setDone) out[2]=m.given;
  if(bo===5 && !r.ret && m.ok && p.sr && p.sr[r.w]===3 && p.sr[1-r.w]===1) out[3]=1;
  if((!r.ret || setDone) && p.sets) out[4]=setPoints(p.sets, r.sets);
  return out;
}
function setPoints(pick, real){
  let order=0, exact=0;
  real.forEach((s,i)=>{ const q=pick[i]; if(!q) return;
    if((q[0]>q[1])===(s[0]>s[1])) order++;
    if(q[0]===s[0] && q[1]===s[1]) exact++; });
  const left=real.map(String); let same=0;
  pick.forEach(q=>{ const k=left.indexOf(String(q)); if(k>=0){ left.splice(k,1); same++; } });
  return (order?order*3-2:0) + same*3 + exact*2;
}
/* [4.2.4] Lower is better. Nothing to compare after a retirement, a wrong
   pick or a pick without games. */
const NO_GD=999;
function gdSteps(code, r){
  const p=openPick(code);
  if(!p || !p.sets || r.ret || p.w!==r.w) return [NO_GD, NO_GD];
  const sum=x=>x.reduce((n,s)=>[n[0]+s[0], n[1]+s[1]],[0,0]);
  const a=sum(p.sets), b=sum(r.sets), w=r.w, l=1-w;
  const g=Math.abs((a[w]-a[l])-(b[w]-b[l])), n=Math.abs((a[0]+a[1])-(b[0]+b[1]));
  return [g+n, g];
}
function compare(sideA, sideB, i, r, steps, lowWins){
  const tot=s=>s.k.map(k=>steps(k[i], r)).reduce((x,y)=>x.map((v,j)=>v+y[j]));
  const a=tot(sideA), b=tot(sideB);
  for(let j=0;j<a.length;j++) if(a[j]!==b[j]) return (a[j]>b[j])!==!!lowWins ? 0 : 1;
  return -1;
}

/* The matches that break ties, in order: every match in a first round and a
   final, the first three in any other round. [4.1.2.2] */
function ptsOrder(rd){
  const n=rd.matches.map((m,i)=>({i, p:+m.p||0}));
  const named=n.filter(x=>x.p).sort((x,y)=>x.p-y.p), rest=n.filter(x=>!x.p);
  const all=rd.first || (rd.round==="F" && rd.stage!=="Qualifying");
  if(all) return named.concat(rest).map(x=>x.i);
  return (named.length ? named.filter(x=>x.p<=3) : rest.slice(0,1)).map(x=>x.i);
}

function tally(side, rd, res, opt){
  const t={c:0, sr:0, stw:0};
  if(!side) return t;
  rd.matches.forEach((m,i)=>{
    const r=res[i]; if(!r || r.void || r.w==null || r.live) return;
    side.k.forEach(k=>{ const x=mark(k[i], opt&&opt.srOnRet ? Object.assign({},r,{ret:false, sets:r.sheetSets||r.sets}) : r);
      t.c+=x.ok; t.sr+=x.sr; t.stw+=x.stw; });
  });
  return t;
}
const sideKey = s => s ? s.n.map(x=>String(x).trim().toLowerCase()).join("/") : "";
const hasPicks = s => !!s && s.k.some(k=>k.some(Boolean));

/* A round's matches in play order; a missing opponent is a bye.
   prev: the rounds before it, nearest first, as {rd, res}, only when the
   chain back to the first round is complete. */
function scoreRound(rd, res, prev, opt){
  const bo=rd.bo||3, order=ptsOrder(rd);
  const done=rd.matches.map((m,i)=>!!res[i] && !res[i].live && (res[i].void || res[i].w!=null));
  const open=rd.matches.map((m,i)=>i).filter(i=>!done[i]);
  const more=rd.more||0;                                   // matches of this round not on the list yet
  const over=!open.length && !more;
  const ties=rd.ties.map((t,ti)=>{
    const [A,B]=t, a=tally(A,rd,res,opt), b=tally(B,rd,res,opt);
    const out={a, b, left:open.length+Math.max(0,more), differ:0, on:[], win:null, how:"", bye:!A||!B, early:false};
    if(!A && !B) return out;
    if(!A || !B){ out.win=A?0:1; out.how="bye"; return out; }
    if(rd.ruled && rd.ruled[ti]!=null){ out.win=+rd.ruled[ti]; out.how="manager"; return out; }
    /* whoever sent no picks loses by walkover; a round with more matches on another day may still get some */
    if(!more && hasPicks(A)!==hasPicks(B)){ out.win=hasPicks(A)?0:1; out.how="no picks"; return out; }
    if(!more && !hasPicks(A)){ out.how="nobody"; return out; }
    let lo=0, hi=0;                                        // how far the unplayed matches can move A's lead
    open.forEach(i=>{
      const by=w=>A.k.reduce((n,k)=>n+((openPick(k[i])||{}).w===w?1:0),0)-B.k.reduce((n,k)=>n+((openPick(k[i])||{}).w===w?1:0),0);
      const x=by(0), y=by(1);
      lo+=Math.min(x,y); hi+=Math.max(x,y); if(x||y){ out.differ++; out.on.push(i); }
    });
    const unknown=(more<0?99:more)*A.k.length; lo-=unknown; hi+=unknown;
    const lead=a.c-b.c;
    if(lead+lo>0){ out.win=0; out.how="score"; out.early=!over; return out; }
    if(lead+hi<0){ out.win=1; out.how="score"; out.early=!over; return out; }
    if(!over) return out;
    /* level, everything played */
    const by=(x,y,how)=>{ if(x!==y){ out.win=x>y?0:1; out.how=how; return true; } return false; };
    if(by(a.sr,b.sr,"SRs") || by(a.stw,b.stw,"sets to the winner")) return out;
    const pts=(r0,rs,p,q,i,how)=>{ const r=rs[i]; if(!r||r.void) return false;
      const w=compare(p,q,i,r,(c,x)=>ptsSteps(c,x,r0.bo||3)); if(w<0) return false; out.win=w; out.how=how; return true; };
    const gd=(r0,rs,p,q,i,how)=>{ const r=rs[i]; if(!r||r.void) return false;
      const w=compare(p,q,i,r,gdSteps,true); if(w<0) return false; out.win=w; out.how=how; return true; };
    for(let n=0;n<order.length;n++) if(pts(rd,res,A,B,order[n],"PTS"+(n+1))) return out;
    for(let n=0;n<order.length;n++) if(gd(rd,res,A,B,order[n],"GD"+(n+1))) return out;
    /* earlier rounds: only when all of them are here, for both sides */
    const back=(prev||[]).map(x=>{ const f=s=>{ for(const t2 of x.rd.ties) for(const y of t2) if(y && sideKey(y)===sideKey(s)) return y; return null; };
      const p=f(A), q=f(B); return p&&q ? {rd:x.rd,res:x.res,p,q,a:tally(p,x.rd,x.res,opt),b:tally(q,x.rd,x.res,opt),order:ptsOrder(x.rd)} : null; });
    if(back.length && back.every(Boolean)){
      const sum=(s,k)=>back.reduce((n,x)=>n+x[s][k],0);
      if(by(sum("a","c"),sum("b","c"),"tournament countback") || by(sum("a","sr"),sum("b","sr"),"SR countback")) return out;
      for(let n=0;n<back.length;n++) if(by(back[n].a.c,back[n].b.c,"CB"+(n+1))) return out;
      for(const x of back) for(const i of (x.rd.first?x.order:x.order.slice(0,1))) if(gd(x.rd,x.res,x.p,x.q,i,"an earlier round\u2019s GD")) return out;
      for(const x of back){
        if(by(x.a.sr,x.b.sr,"an earlier round\u2019s SRs") || by(x.a.stw,x.b.stw,"an earlier round\u2019s sets to the winner")) return out;
        for(const i of (x.rd.first?x.order:x.order.slice(0,1))) if(pts(x.rd,x.res,x.p,x.q,i,"an earlier round\u2019s PTS")) return out;
      }
      out.how="ranking"; return out;
    }
    /* qualifying never counts in a countback, so it goes from GD to the ranking */
    out.how = rd.first || rd.stage==="Qualifying" ? "ranking" : "countback"; return out;
  });
  return {ties, done:done.filter(Boolean).length, total:rd.matches.length, more, over, order};
}

/* The losers of a round, best score first. Level scores are split by the steps
   that split two opponents: SRs, sets to the winner, PTS, GD. level: still level
   with the one above, which leaves the ranking. */
function bestLosers(rd, res, s){
  const bo=rd.bo||3, out=[];
  rd.ties.forEach((t,i)=>{ const x=s.ties[i]; if(x.bye || x.win==null) return;
    out.push({side:t[1-x.win], t:x.win?x.a:x.b, tie:i, sent:hasPicks(t[1-x.win])}); });
  const cmp=(p,q)=>{
    const d=q.t.c-p.t.c || q.t.sr-p.t.sr || q.t.stw-p.t.stw; if(d) return d;
    for(const gd of [false,true]) for(const i of s.order){ const r=res[i]; if(!r||r.live||r.void||r.w==null) continue;
      const w=compare(p.side,q.side,i,r,gd?gdSteps:(c,x)=>ptsSteps(c,x,bo),gd); if(w>=0) return w?1:-1; }
    return 0; };
  out.sort((p,q)=>(q.sent-p.sent)||cmp(p,q));
  out.forEach((x,i)=>{ x.level=i>0 && x.sent && cmp(out[i-1],x)===0; });
  return out;
}

/* ------------------------------------------------------------------
   NAMES: "FERNANDEZ FLORES" on the order of play against ESPN's
   "Diego Fernandez Flores". 1 is a match, 0 nothing alike.
   ------------------------------------------------------------------ */
function edits(a,b){
  if(Math.abs(a.length-b.length)>2) return 9;
  let row=Array.from({length:b.length+1},(_,i)=>i);
  for(let i=1;i<=a.length;i++){ let last=row[0]; row[0]=i;
    for(let j=1;j<=b.length;j++){ const t=row[j];
      row[j]=Math.min(row[j]+1,row[j-1]+1,last+(a[i-1]===b[j-1]?0:1)); last=t; } }
  return row[b.length];
}
function likeness(short, full){
  const o=plain(short).split(" ").filter(Boolean), e=plain(full).split(" ").filter(Boolean);
  if(!o.length || !e.length) return 0;
  if(e.join("").includes(o.join("")) && o.join("").length>2) return 1;
  let got=0, all=0;
  o.forEach(w=>{
    if(w.length===1){ all+=1; if(e.some(x=>x[0]===w)) got+=1; return; }
    all+=w.length;
    if(e.includes(w)) got+=w.length;
    else if(w.length>=4 && e.some(x=>x.length>=4 && edits(w,x)<=(w.length>=8?2:1))) got+=w.length*0.9;
  });
  return got/all;
}
function sideLikeness(short, names){
  const parts=String(short||"").split("/").map(x=>x.trim()).filter(Boolean);
  if(!parts.length) return -1;                             // nobody named yet
  if(parts.length!==names.length) return parts.length===1 && names.length===1 ? likeness(parts[0],names[0]) : 0;
  if(parts.length===1) return likeness(parts[0],names[0]);
  return Math.max(Math.min(likeness(parts[0],names[0]),likeness(parts[1],names[1])),
                  Math.min(likeness(parts[0],names[1]),likeness(parts[1],names[0])));
}

/* ------------------------------------------------------------------
   ESPN: one address returns the full draws of every tour event on that
   day. It's the feed their own scores page uses, not an official service,
   so everything here expects parts to be missing.
   ------------------------------------------------------------------ */
const ESPN="https://site.api.espn.com/apis/site/v2/sports/tennis/atp/scoreboard";
function readEspn(json){
  const out=[];
  ((json&&json.events)||[]).forEach(ev=>(ev.groupings||[]).forEach(g=>{
    const slug=String((g.grouping&&(g.grouping.slug||g.grouping.displayName))||"");
    (g.competitions||[]).forEach(c=>{
      const kind=String((c.type&&(c.type.slug||c.type.text))||slug).toLowerCase();
      if(/women|mixed|girls|boys/.test(kind)) return;
      const cs=(c.competitors||[]).slice().sort((x,y)=>(x.order||0)-(y.order||0));
      if(cs.length!==2) return;
      const names=cs.map(x=>{
        const o=x.athlete||x.roster||x.team||x, many=x.athletes||(x.roster&&x.roster.athletes);
        if(Array.isArray(many) && many.length) return many.map(y=>(y.athlete||y).displayName||"");
        return String(o.displayName||o.fullName||o.shortName||"").split(/\s*[\/&]\s*/).filter(Boolean);
      });
      /* the country is only in the address of the flag: .../countries/500/aus.png */
      const land=y=>{ const k=/\/([a-z]{3})\.png/i.exec(String(((y||{}).flag||{}).href||"")); return k?k[1].toUpperCase():""; };
      const lands=cs.map(x=>{ const o=x.athlete||x.roster||x.team||x, many=x.athletes||(x.roster&&x.roster.athletes);
        return Array.isArray(many) && many.length ? many.map(y=>land(y.athlete||y)) : [land(o)]; });
      const st=(c.status&&c.status.type)||{}, note=((c.notes||[]).map(n=>n.text).join(" "));
      const words=[st.name,st.description,st.detail,st.shortDetail,note].join(" ");
      const line=cs.map(x=>(x.linescores||[]).map(l=>+l.value||0));
      const games=[]; for(let i=0;i<Math.max(line[0].length,line[1].length);i++) games.push([line[0][i]||0,line[1][i]||0]);
      const w=cs.findIndex(x=>x.winner===true);
      const m={id:String(c.id), date:c.date||c.startDate||"", event:ev.name||"", names, lands, games,
        bo:(c.format&&c.format.regulation&&c.format.regulation.periods)===5?5:3,
        round:(c.round&&c.round.displayName)||"", state:st.state||"", detail:st.shortDetail||st.detail||"",
        w:null, ret:false, void:false};
      const ended=(st.completed===true || st.state==="post") && w>=0;
      if(ended){
        m.w=w; m.ret=/retire|\bret\b|default/i.test(words);
        if(/walk\s*over|\bw\/?o\b/i.test(words)) m.void=true;
        if(m.ret) m.started=true;
      } else {
        /* ESPN counts a match stopped by rain as being played */
        const k=/suspend|delay|interrupt|postpon|cancel/i.exec([st.name,st.description,st.detail,st.shortDetail].join(" "));
        m.stopped=k ? {s:"suspended",d:"delayed",i:"interrupted",p:"postponed",c:"cancelled"}[k[0][0].toLowerCase()] : "";
        m.live=st.state==="in" && !m.stopped;
      }
      out.push(m);
    });
  }));
  return out;
}
/* Which of ESPN's matches is each one on the order of play. */
function pair(rd, feed){
  const day=Date.parse(rd.date+"T12:00Z"), near=feed.filter(f=>{ const t=Date.parse(f.date); return !t || !day || Math.abs(t-day)<5.5*864e5; });
  const tries=[], link=[];
  rd.matches.forEach((m,i)=>{
    if(m.e){ const f=feed.find(x=>x.id===String(m.e)); if(f) tries.push({i,f,s:9,turn:turned(m,f),sure:true}); return; }
    near.forEach(f=>[false,true].forEach(turn=>{
      const x=sideLikeness(m.a,f.names[turn?1:0]), y=sideLikeness(m.b,f.names[turn?0:1]);
      const named=[x,y].filter(v=>v>=0); if(!named.length) return;
      const lo=Math.min(...named), hi=Math.max(...named);
      if(named.length===1 ? lo===1 : (lo>=0.5 && hi>=0.95))
        tries.push({i,f,s:x+y-(Date.parse(f.date)?Math.abs(Date.parse(f.date)-day)/864e7:0), turn, sure:named.length===2 && lo>=0.9});
    }));
  });
  const used=new Set();
  tries.sort((p,q)=>q.s-p.s).forEach(t=>{ if(link[t.i]||used.has(t.f.id)) return; link[t.i]=t; used.add(t.f.id); });
  return link;
}
function turned(m,f){
  return sideLikeness(m.a,f.names[1])+sideLikeness(m.b,f.names[0]) > sideLikeness(m.a,f.names[0])+sideLikeness(m.b,f.names[1]);
}
/* The results of a round: typed ones first, then ESPN's. */
function results(rd, feed){
  const link=feed?pair(rd,feed):[];
  return rd.matches.map((m,i)=>{
    const h=rd.hand&&rd.hand[i];
    const L=link[i], f=L&&L.f;
    if(h){
      if(h==="x") return {void:true, w:null, sets:[], games:[], by:"hand"};
      const [w,...s]=String(h).split(" "); const r=readResult(+w, s.join(" "), rd.bo||3);
      /* the sheet reads "61 00" as two sets; kept for comparing with it */
      r.sheetSets=(readSets(s.join(" ").replace(/[a-z.]+/ig," ").trim())||[]).map(x=>x[0]===0&&x[1]===0?[7,0]:x);
      if(+w===2) r.sheetSets=flip(r.sheetSets);
      r.by="hand"; return r;
    }
    if(!f) return null;
    const games=L.turn?flip(f.games):f.games.slice();
    if(f.w==null) return {live:true, on:!!f.live, stopped:f.stopped||"", w:null, games, sets:[], detail:f.detail, date:f.date, by:"espn"};
    const r={w:L.turn?1-f.w:f.w, games, ret:f.ret, started:f.started, void:f.void, date:f.date, by:"espn", sets:[]};
    return f.void ? r : finish(r, rd.bo||f.bo||3);
  });
}
/* The two players' countries for each match: kept with the round once the desk
   has saved them, and read from ESPN until then. */
function countries(rd, feed){
  const link=feed?pair(rd,feed):[];
  return rd.matches.map((m,i)=>{ if(Array.isArray(m.c)) return m.c;
    const L=link[i]; return L&&L.f.lands ? (L.turn?L.f.lands.slice().reverse():L.f.lands).map(x=>x.join("/")) : ["",""]; });
}
/* ESPN's result in the form a typed one is stored in. */
function asHand(r){
  if(!r || r.live || r.w==null) return r&&r.void ? "x" : null;
  if(r.void) return "x";
  return `${r.w+1} `+(r.w?flip(r.games):r.games).map(s=>s.join("-")).join(" ")+(r.ret?" ret":"");
}

/* ------------------------------------------------------------------
   THE MANAGER'S SHEET
   The Tennis Tipping workbook, saved as .xlsx (from Google Sheets: File,
   Download, Microsoft Excel). An .xlsx is a zip of XML files; the browser
   can unpack it by itself. Only the Singles and Doubles tabs are read.
   ------------------------------------------------------------------ */
async function unzip(buf, want){
  const v=new DataView(buf), n=buf.byteLength; let e=n-22;
  while(e>=0 && v.getUint32(e,true)!==0x06054b50) e--;
  if(e<0) throw new Error("That isn\u2019t an .xlsx file.");
  const out={}, dec=new TextDecoder(); let at=v.getUint32(e+16,true);
  for(let k=v.getUint16(e+10,true); k>0; k--){
    if(v.getUint32(at,true)!==0x02014b50) break;
    const how=v.getUint16(at+10,true), size=v.getUint32(at+20,true), nl=v.getUint16(at+28,true),
      xl=v.getUint16(at+30,true), cl=v.getUint16(at+32,true), off=v.getUint32(at+42,true);
    const name=dec.decode(new Uint8Array(buf,at+46,nl)); at+=46+nl+xl+cl;
    if(!want(name)) continue;
    const from=off+30+v.getUint16(off+26,true)+v.getUint16(off+28,true), raw=new Uint8Array(buf,from,size);
    out[name]=how===0 ? dec.decode(raw)
      : await new Response(new Blob([raw]).stream().pipeThrough(new DecompressionStream("deflate-raw"))).text();
  }
  return out;
}
const unxml = s => s.replace(/&lt;/g,"<").replace(/&gt;/g,">").replace(/&quot;/g,'"').replace(/&apos;/g,"'")
  .replace(/&#x([0-9a-f]+);/gi,(m,h)=>String.fromCodePoint(parseInt(h,16))).replace(/&#(\d+);/g,(m,d)=>String.fromCodePoint(+d)).replace(/&amp;/g,"&");
const allText = x => [...x.replace(/<rPh[\s\S]*?<\/rPh>/g,"").matchAll(/<t(?:\s[^>]*)?>([\s\S]*?)<\/t>/g)].map(m=>unxml(m[1])).join("");
const colNo = c => [...c].reduce((n,x)=>n*26+x.charCodeAt(0)-64,0);
const colName = n => { let s=""; while(n>0){ s=String.fromCharCode(65+(n-1)%26)+s; n=Math.floor((n-1)/26); } return s; };
async function readBook(buf){
  const head=await unzip(buf, n=>/^xl\/(workbook\.xml|_rels\/workbook\.xml\.rels|sharedStrings\.xml)$/.test(n));
  if(!head["xl/workbook.xml"]) throw new Error("That isn\u2019t an .xlsx file.");
  const attr=(t,k)=>{ const m=new RegExp("\\b"+k+'="([^"]*)"').exec(t); return m?unxml(m[1]):""; };
  const rel={}; [...(head["xl/_rels/workbook.xml.rels"]||"").matchAll(/<Relationship\b[^>]*>/g)].forEach(m=>{
    rel[attr(m[0],"Id")]="xl/"+attr(m[0],"Target").replace(/^\/?(xl\/)?/,""); });
  const files={}; [...head["xl/workbook.xml"].matchAll(/<sheet\b[^>]*>/g)].forEach(m=>{
    const nm=attr(m[0],"name"); if(/^(singles|doubles)$/i.test(nm.trim())) files[nm.trim().toLowerCase()]=rel[attr(m[0],"r:id")]; });
  if(!files.singles && !files.doubles) throw new Error("No Singles or Doubles tab in that file.");
  const strings=[...(head["xl/sharedStrings.xml"]||"").matchAll(/<si>([\s\S]*?)<\/si>|<si\/>/g)].map(m=>m[1]?allText(m[1]):"");
  const parts=await unzip(buf, n=>Object.values(files).includes(n)), book={};
  Object.entries(files).forEach(([k,f])=>{
    const cells={};
    [...(parts[f]||"").matchAll(/<c\s+([^>]*?)(?:\/>|>([\s\S]*?)<\/c>)/g)].forEach(m=>{
      if(!m[2]) return; const at=attr(m[1],"r"), t=attr(m[1],"t"), v=/<v>([\s\S]*?)<\/v>/.exec(m[2]);
      let x = t==="s" ? strings[+(v&&v[1])] : t==="inlineStr" ? allText(m[2]) : v ? unxml(v[1]) : "";
      if(x!=null && x!=="" && t!=="e") cells[at]=(t===""||t==="n") && isFinite(x) ? +x : x;
    });
    book[k]=cells;
  });
  return book;
}

/* One tab of the sheet: the order of play, the draw and the picks under it. */
function readTab(cells, disc){
  const at=(c,r)=>cells[colName(c)+r], str=(c,r)=>{ const x=at(c,r); return x==null?"":String(x).trim(); };
  const find=(re,maxRow)=>{ for(const k in cells){ if(typeof cells[k]!=="string" || !re.test(cells[k])) continue;
    const m=/^([A-Z]+)(\d+)$/.exec(k); if(+m[2]<=(maxRow||999)) return {c:colNo(m[1]), r:+m[2]}; } return null; };
  const right=re=>{ const p=find(re,60); if(!p) return ""; for(let c=p.c+1;c<p.c+8;c++) if(str(c,p.r)) return str(c,p.r); return ""; };
  const D=find(/^day$/i,2), S=find(/^score\b/i,2), W=find(/^winner$/i,2);
  if(!D) return null;
  const dbl=disc==="Doubles", cB=D.c-2, cA=D.c-3, cP=D.c-4;
  const stop=(find(/^how many days/i,60)||{r:20}).r;
  const warn=[], rd={disc, first:/^y/i.test(right(/^first round/i)), matches:[], ties:[], hand:{}};
  const slot=[]; let row0=0;
  for(let r=2;r<stop;r++){
    const a=str(cA,r), b=str(cB,r);
    if(/^player a$/i.test(a) || (!a && !b)) continue;
    if(!row0) row0=r;
    const m={a, b}, p=+at(cP,r)||0, d=+at(D.c,r)||0; if(p) m.p=p; if(d) m.d=d;
    slot[r-row0]=rd.matches.length;
    const w=W?+at(W.c,r)||0:0, s=S?str(S.c,r):"";
    if(w && s) rd.hand[rd.matches.length]=w+" "+s;
    rd.matches.push(m);
  }
  if(!rd.matches.length) return null;
  const n=+right(/^number of matches in this round/i)||0;
  rd.more = n>=100 ? -1 : Math.max(0, n-rd.matches.length);
  /* the draw */
  const sides=[];
  for(let r=2;r<400;r++){
    const x=str(1,r), y=dbl?str(2,r):""; if(!x || /\?$|^first round/i.test(x)) break;
    if(/^bye$/i.test(x)){ sides.push(null); continue; }
    const s=str(dbl?4:2,r).replace(/\.0$/,"");
    sides.push({n:dbl?[x,y]:[x], s, c:dbl?[str(5,r),str(6,r)]:[str(3,r)], k:(dbl?[0,1]:[0]).map(()=>rd.matches.map(()=>""))});
  }
  if(sides.length%2) sides.push(null);
  /* the picks: blocks whose first column counts 1, 2, 3 under a row of names */
  const cols=[];
  for(let r=30;r<1200;r++) if(+at(1,r)===1 && +at(1,r+1)===2)
    for(let c=2;c<=17;c++) cols.push({name:str(c,r-1), c, r});
  const seats=sides.flatMap(s=>s ? s.n.map((nm,j)=>({s,j,nm})) : (dbl?[null,null]:[null]));
  seats.forEach((seat,q)=>{
    if(!seat) return;
    let col=cols[q];
    if(!col || plain(col.name)!==plain(seat.nm)) col=cols.find(x=>x.name && plain(x.name)===plain(seat.nm));
    if(!col){ warn.push(`${seat.nm}: no column of picks`); return; }
    let got=0;
    slot.forEach((i,k)=>{ if(i==null) return;
      const m=rd.matches[i], p=readPick(at(col.c,col.r+k), m.a, m.b||"\u2013");
      if(p.code) got++; if(p.warn) warn.push(`${seat.nm}, ${m.a} v ${m.b||"?"}: ${p.warn}`);
      seat.s.k[seat.j][i]=p.code; });
    if(got<rd.matches.length) warn.push(got ? `${seat.nm}: ${got} of ${rd.matches.length} picks` : `${seat.nm}: no picks`);
  });
  for(let i=0;i<sides.length;i+=2) rd.ties.push([sides[i],sides[i+1]]);
  rd.bo = sides.some(s=>s&&s.k.some(k=>k.some(c=>{ const p=openPick(c); return p&&p.sr&&Math.max(...p.sr)===3; }))) ? 5 : 3;
  rd.picks=sides.reduce((t,s)=>t+(s?s.k.reduce((u,k)=>u+k.filter(Boolean).length,0):0),0);
  return {rd, warn};
}

const Rules={readBook, readTab, readSets, readPick, openPick, readResult, mark, ptsSteps, gdSteps, setPoints, ptsOrder, scoreRound,
  likeness, sideLikeness, readEspn, pair, results, countries, bestLosers, asHand, tally, sideKey, hasPicks, ESPN};
root.TTLiveRules=Rules;
if(typeof module!=="undefined" && module.exports) module.exports=Rules;
})(typeof window!=="undefined"?window:globalThis);

/* ====================================================================
   PART TWO: THE PAGE
   ==================================================================== */
(function(){
"use strict";
if(typeof document==="undefined" || typeof $!=="function" || !$("liveMount")) return;
const R=window.TTLiveRules, mount=$("liveMount"), EVERY=60000;
const L={rounds:[], feeds:{}, id:"", open:new Set(), who:new Set(), me:"", drafts:false, busy:false, readAt:0, savedAt:""};
window.TTLive={open:id=>{ L.id=id||""; viewOnly("live"); draw(); check(); }, state:L};

const css=document.createElement("style");
css.textContent=`
#nav>button[hidden]{display:none !important}
#nav button.on-now::after{content:"";display:inline-block;width:7px;height:7px;border-radius:50%;background:var(--ball);margin-left:7px;vertical-align:1px;animation:lvp 1.8s infinite}
@keyframes lvp{50%{opacity:.25}}
@media(prefers-reduced-motion:reduce){#nav button.on-now::after,.lvon i{animation:none}}
.lvhead{display:flex;flex-wrap:wrap;gap:6px 14px;align-items:baseline;margin:0 0 4px}
.lvhead h2{font-family:"Barlow Condensed",sans-serif;font-weight:700;font-size:30px;line-height:1;text-transform:uppercase;margin:0}
.lvstat{color:var(--slate);font-size:13.5px;margin:0 0 12px}
.lvstat b{color:var(--line);font-weight:600}
.lvgrid{display:grid;grid-template-columns:repeat(auto-fill,minmax(310px,1fr));gap:10px;align-items:start}
.lvtie{background:var(--panel);border:1px solid var(--rule);min-width:0}
.lvtie.wide{grid-column:1/-1;border-color:var(--rule-strong)}
.lvtie>button{display:block;width:100%;background:none;border:0;color:inherit;font:inherit;text-align:left;padding:10px 12px;cursor:pointer}
.lvtie>button:focus-visible{outline-offset:-2px}
.lvs{display:flex;align-items:center;gap:8px;line-height:1.3;padding:2px 0}
.lvs .nm{flex:1;min-width:0;font-weight:500;overflow-wrap:anywhere}
.lvfl{display:inline-block;flex:none;width:20px;height:15px;margin-right:6px;vertical-align:-2px;border-radius:1px;background:url(flags.png?v=1) 0 0/240px 165px no-repeat;box-shadow:0 0 0 1px rgba(232,239,234,.22)}
.lvv{margin:0 3px 0 1px;color:var(--slate)}
#liveBody [data-slot="now"]:not(:empty){margin-bottom:20px}
.lvsl{margin:0 5px;color:var(--slate);font-weight:400}
.lvs .nm small{font-family:"IBM Plex Mono",monospace;font-size:10.5px;color:var(--slate);font-weight:400}
.lvs .pt{font-family:"IBM Plex Mono",monospace;font-size:19px;font-weight:600;min-width:28px;text-align:right}
.lvs .sr{font-family:"IBM Plex Mono",monospace;font-size:11px;color:var(--slate);min-width:46px;text-align:right}
.lvs.w .nm,.lvs.w .pt{color:var(--ball)}
.lvs.l .nm,.lvs.l .pt{color:var(--slate)}
.lvsay{font-size:12.5px;color:var(--slate);margin-top:5px;padding-top:6px;border-top:1px solid var(--rule)}
.lvsay b{color:var(--line);font-weight:600}
.lvpk{border-top:1px solid var(--rule);padding:4px 12px 10px;overflow-x:auto}
.lvpk table{font-size:12.5px}
.lvpk th{position:static;background:none;padding:7px 8px 6px 0;white-space:normal;cursor:default;text-transform:none;letter-spacing:.02em;font-size:10.5px}
.lvpk td{padding:6px 8px 6px 0;white-space:normal;vertical-align:top}
.lvpk tbody tr:hover{background:none}
.lvpk tr.df td:first-child{box-shadow:inset 3px 0 0 var(--ball);padding-left:8px}
.lvpk .mono{font-size:11.5px}
.lvset1{white-space:nowrap}
.lvok{color:var(--ball)} .lvno{color:var(--slate);text-decoration:line-through;text-decoration-color:rgba(126,152,166,.6)}
.lvm{border-bottom:1px solid var(--rule)}
.lvm>button{display:grid;grid-template-columns:minmax(0,1fr) auto;gap:3px 12px;width:100%;padding:10px 0;background:none;border:0;color:inherit;font:inherit;text-align:left;cursor:pointer}
.lvm .who{overflow-wrap:anywhere}
.lvm .who b{color:var(--ball);font-weight:600}
.lvm .sc{font-family:"IBM Plex Mono",monospace;font-size:13px;text-align:right;white-space:nowrap}
.lvm .un{font-size:12.5px;color:var(--slate)}
.lvm .un.r{text-align:right;white-space:nowrap}
.lvm .un em{font-style:normal;color:var(--line)}
.lvm .who small{font-family:"IBM Plex Mono",monospace;font-size:10.5px;color:var(--slate);font-weight:400}
.lvm .mine{grid-column:1/-1;font-size:12.5px;color:var(--slate);padding-top:1px}
.lvm .mine .mono{font-size:11.5px}
.lvtie.me{border-color:var(--ball)}
.lvjump{background:none;border:0;padding:0;margin:0;font:inherit;color:inherit;text-decoration:underline;text-decoration-color:var(--rule-strong);text-underline-offset:3px;cursor:pointer}
#liveBody{overflow-anchor:none}
.lvwho{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:4px 22px;padding:2px 0 14px}
.lvwho h4{margin:0 0 6px;padding-bottom:5px;border-bottom:1px solid var(--rule);font-size:13.5px;font-weight:600}
.lvwho h4 span{color:var(--slate);font-weight:400}
.lvwho ul{list-style:none;margin:0;padding:0;columns:190px;column-gap:18px}
.lvwho li{break-inside:avoid;padding:3px 0;font-size:13px;overflow-wrap:anywhere}
.lvwho li.me{color:var(--ball);font-weight:600}
.lvwho li .mono{display:block;font-size:11.5px;color:var(--slate);font-weight:400}
.lvwho li .mono.lvok{color:var(--ball)}
.lvll{list-style:none;margin:0 0 12px;padding:0}
.lvll li{display:flex;gap:10px;align-items:baseline;padding:8px 0;border-bottom:1px solid var(--rule)}
.lvll .no{font-family:"IBM Plex Mono",monospace;font-size:13px;color:var(--slate);min-width:22px;text-align:right}
.lvll .nm{flex:1;min-width:0;overflow-wrap:anywhere}
.lvll .un{font-size:12.5px;color:var(--slate);text-align:right}
.lvll li:first-child .nm{color:var(--ball);font-weight:600}
.lvon{color:var(--ball)}
.lvon i{display:inline-block;width:6px;height:6px;border-radius:50%;background:var(--ball);margin-right:5px;vertical-align:1px;animation:lvp 1.8s infinite}
.lvm .ed{display:flex;flex-wrap:wrap;gap:6px;align-items:center;margin:-2px 0 10px}
.lvm .ed select,.lvm .ed input{width:auto;min-width:0;flex:1 1 110px;padding:6px 8px;font-size:13px}
.lvset{margin:0 0 22px}
.lvset .row2{margin-bottom:11px}
.lvset ul{margin:6px 0 0;padding-left:18px;font-size:13px;color:var(--slate)}
.lvset .tab{border-top:1px solid var(--rule);padding:12px 0 2px}
.lvset input[type=date],.lvset input[type=file]{width:100%;background:var(--court);color:var(--line);border:1px solid var(--rule-strong);padding:7px 9px;font:inherit;font-size:14px;color-scheme:dark}
@media(max-width:700px){
  .lvgrid{grid-template-columns:minmax(0,1fr)}
  .lvpk:not(.four) table{table-layout:fixed;width:100%}
  .lvpk:not(.four) th:first-child{width:36%}
  .lvpk:not(.four) th,.lvpk:not(.four) td{padding-right:5px}
  /* a doubles match-up has four sets of picks: the match on a line of its own, the four picks under it */
  .lvpk.four table,.lvpk.four thead,.lvpk.four tbody{display:block}
  .lvpk.four tr{display:grid;grid-template-columns:repeat(4,minmax(0,1fr));column-gap:5px;border-bottom:1px solid var(--rule);padding:6px 0}
  .lvpk.four th,.lvpk.four td{display:block;border:0;padding:0;min-width:0;overflow-wrap:anywhere}
  .lvpk.four th:first-child{display:none}
  .lvpk.four td:first-child{grid-column:1/-1;padding:0 0 3px;color:var(--slate)}
  .lvpk.four td:first-child br{display:none}
  .lvpk.four td:first-child .mono{margin-left:6px}
  .lvpk.four td{font-size:12px;line-height:1.35}
  .lvpk.four td .mono{font-size:10.5px;letter-spacing:-.02em}
  .lvpk.four tr.df td:first-child{box-shadow:none;padding-left:0}
  .lvpk.four tr.df{box-shadow:inset 3px 0 0 var(--ball);padding-left:8px}
  .lvpk.four thead tr{padding-left:8px}
  .lvpk.four tbody tr:not(.df){padding-left:8px}
  .lvwho{gap:4px 14px}
  .lvwho ul{columns:auto}
  /* nearly everybody on one side: one under the other, in two columns */
  .lvwho.lop{grid-template-columns:minmax(0,1fr)}
  .lvwho.lop ul{columns:2;column-gap:14px}
}
`;
document.head.appendChild(css);

const MAIN=["R512","R256","R128","R64","R32","R16","QF","SF","F"], QUAL=["QR1","QR2","QR3","QFR"];
const two=n=>String(n).padStart(2,"0"), clock=t=>new Date(t).toLocaleTimeString([], {hour:"numeric",minute:"2-digit"});
const label=r=>r.stage==="Qualifying" ? (r.round==="QFR"?"Final qualifying round":"Qualifying round "+r.round.slice(2)) : (ROUND_LABEL[r.round]||r.round);
const small=new Set(["da","de","del","den","der","di","dos","du","la","van","von","y"]);
/* the order of play is typed in capitals */
const nice=s=>{ const t=String(s||""); if(t!==t.toUpperCase()) return t;
  return t.toLowerCase().split(/(\s+|-|\/|')/).map((w,i)=>i&&small.has(w)?w:w.charAt(0).toUpperCase()+w.slice(1)).join(""); };
const team=s=>s?s.n.join("/"):"Bye";
const ctry=s=>s?s.c.filter(Boolean).join("/"):"";
const setText2=(sets,w)=>sets.map(s=>w===1?s[1]+"\u2013"+s[0]:s[0]+"\u2013"+s[1]).join(" ");
const idOf=r=>[r.season,r.event,r.disc,r.stage,r.round].join("|");

const feedOf=r=>L.feeds[r.season+"|"+r.event];
const resOf=r=>R.results(r, feedOf(r)&&feedOf(r).list);
/* the rounds before this one, nearest first, only when every one of them is here and finished */
function chain(rd){
  if(rd.stage==="Qualifying" || rd.first) return [];
  const out=[]; let i=MAIN.indexOf(rd.round);
  while(--i>=0){
    const p=L.rounds.find(x=>x.season===rd.season&&x.event===rd.event&&x.disc===rd.disc&&x.stage===rd.stage&&x.round===MAIN[i]);
    if(!p) return [];
    const res=resOf(p); if(p.more || res.some(x=>!x||x.live)) return [];
    out.push({rd:p,res}); if(p.first) return out;
  }
  return [];
}
function scored(rd){ const res=resOf(rd); return {res, s:R.scoreRound(rd,res,chain(rd))}; }

const sorted=()=>L.rounds.slice().sort((a,b)=>b.date.localeCompare(a.date)
  || (a.stage===b.stage?0:a.stage==="Main"?-1:1) || (a.disc===b.disc?0:a.disc==="Singles"?-1:1)
  || MAIN.concat(QUAL).indexOf(b.round)-MAIN.concat(QUAL).indexOf(a.round));
function current(){ return L.rounds.find(r=>idOf(r)===L.id) || sorted()[0] || null; }
const fresh=()=>L.rounds.some(r=>Date.now()-Date.parse(r.date+"T12:00Z")<16*864e5);

function tabLook(){
  const b=document.querySelector('#nav button[data-view="live"]'); if(!b) return;
  if(!EDIT) b.hidden=!fresh();
  const live=L.rounds.some(r=>{ const age=Date.now()-Date.parse(r.date+"T00:00Z"); return age>-864e5 && age<4*864e5 && !scored(r).s.over; });
  b.classList.toggle("on-now", live);
}

/* ---------- flags: the picture the round graphics use, twelve to a row ---------- */
const flagAt=code=>FLAG_ORDER.indexOf(FLAG_SAME[code]||code);
function flag(code){
  const i=code?flagAt(code):-1;
  return i<0 ? "" : `<span class="lvfl" role="img" aria-label="${esc(code)}" title="${esc(code)}" style="background-position:${-(i%12)*20}px ${-Math.floor(i/12)*15}px"></span>`;
}
/* a code without a flag is still shown in letters */
const person=(nm,c)=>flag(c)+esc(nm)+(c&&flagAt(c)<0?` <small>${esc(c)}</small>`:"");
const side=x=>x?x.n.map((nm,j)=>person(nm,x.c[j])).join('<span class="lvsl">/</span>'):"Bye";
/* a tennis player as named on the order of play, and with the country in letters:
   flags are for the people playing the game */
const star=nm=>esc(nice(nm)||"to be decided");
const starFrom=(nm,c)=>star(nm)+(c?` <small>${esc(c)}</small>`:"");
const setHtml=(sets,w)=>sets.map(x=>`<span class="lvset1">${w===1?x[1]+"\u2013"+x[0]:x[0]+"\u2013"+x[1]}</span>`).join(" ");
const V=' <span class="lvv">v</span> ';
const sameName=(a,b)=>String(a).trim().toLowerCase()===String(b).trim().toLowerCase();
const isMe=s=>!!L.me && !!s && s.n.some(n=>sameName(n,L.me));
/* whoever somebody has chosen as themselves is remembered in their own browser */
const ME="tt-live-me";
try{ L.me=localStorage.getItem(ME)||""; }catch(e){}
function setMe(nm){ L.me=nm; try{ nm ? localStorage.setItem(ME,nm) : localStorage.removeItem(ME); }catch(e){} draw(); }
/* a match whose time has come without a score: its court may be running late, or ESPN is */
const LATE=10*60000;
const overdue=r=>!!r && r.live && !r.on && !r.stopped && Date.parse(r.date)+LATE<Date.now();
const startsAt=r=>{ const d=new Date(r.date), today=d.toDateString()===new Date().toDateString();
  return d.toLocaleString([], today?{hour:"numeric",minute:"2-digit"}:{weekday:"short",hour:"numeric",minute:"2-digit"}); };
const settled=r=>!!r && !r.live && !r.void && r.w!=null;
const listed=a=>a.length<2 ? a.join("") : a.slice(0,-1).join(", ")+" and "+a[a.length-1];

/* ---------- what a match-up's line says ---------- */
function say(t, A, B, s, rd){
  const w=t.win==null?null:(t.win?B:A);
  if(t.how==="manager") return `<b>${esc(team(w))}</b> through`;
  if(t.how==="no picks") return `<b>${esc(team(w))}</b> through: ${esc(team(t.win?A:B))} sent no picks`;
  if(t.how==="nobody") return "Neither sent picks";
  const n=t.left, plays=n===1?"1 match":n+" matches";
  /* in doubles the other partner's picks still count, but it explains the score */
  const without=s.more?[]:[A,B].flatMap(x=>x.n.filter((nm,j)=>!x.k[j].some(Boolean)));
  const alone=without.length?`<br>${listed(without.map(esc))} sent no picks`:"";
  if(w && t.early) return `<b>${esc(team(w))}</b> can\u2019t be caught, with ${plays} left${alone}`;
  if(w){
    if(t.how==="score") return `<b>${esc(team(w))}</b> through${alone}`;
    const x=t.how==="SRs"?` ${t.win?t.b.sr:t.a.sr}\u2013${t.win?t.a.sr:t.b.sr}`:t.how==="sets to the winner"?` ${t.win?t.b.stw:t.a.stw}\u2013${t.win?t.a.stw:t.b.stw}`:"";
    return `<b>${esc(team(w))}</b> through on ${esc(t.how)}${x}${alone}`;
  }
  if(t.how==="countback") return "Level after SRs, sets to the winner, PTS and GD. The countback decides.";
  if(t.how==="ranking") return "Level on every tie-break. The higher ranked goes through.";
  if(s.more<0) return "Waiting for the rest of the round";
  if(!n) return "";
  const lead=t.a.c-t.b.c, started=s.done>0;                // before the first result everybody is level
  const head=started ? (lead ? `<b>${esc(team(lead>0?A:B))}</b> ${Math.abs(lead)} ahead` : "Level")+`, ${plays} left` : "";
  if(s.more>0 || !R.hasPicks(A) || !R.hasPicks(B)) return head;
  if(!t.differ) return (!started ? "Same winners picked, so the tie-breaks decide" : head+(lead?"":", same winners picked, so the tie-breaks decide"))+alone;
  /* the matches that can still split them, by name */
  const pairs=t.on.map(i=>`<span class="lvset1">${esc(nice(rd.matches[i].a))}\u2013${esc(nice(rd.matches[i].b)||"?")}</span>`);
  return `${head?head+". ":""}Differ on ${listed(pairs.length>3 ? pairs.slice(0,2).concat(`${pairs.length-2} more`) : pairs)}${alone}`;
}

/* ---------- one pick, as text ---------- */
const pickText=p=>p.sets ? setHtml(p.sets,p.w) : p.sr ? (p.w?p.sr[1]+"\u2013"+p.sr[0]:p.sr[0]+"\u2013"+p.sr[1])+" sets" : "";
const TICK='\u00a0<span class="lvset1" title="right number of sets">\u2713</span>';
function pickCell(code, m, r){
  const p=R.openPick(code); if(!p) return '<span class="dim">no pick</span>';
  const ok=settled(r) && r.w===p.w, sr=ok && R.mark(code,r).sr;
  return `<span class="${settled(r)?(ok?"lvok":"lvno"):""}">${star(p.w?m.b:m.a)}</span><br><span class="mono${sr?" lvok":" dim"}">${pickText(p)}${sr?TICK:""}</span>`;
}
function picksTable(rd, tie, res, order){
  const [A,B]=tie, cols=[]; [A,B].forEach(s=>{ if(s) s.n.forEach((nm,j)=>cols.push({nm,k:s.k[j]})); });
  const rows=rd.matches.map((m,i)=>{
    const r=res[i], ws=s=>s?s.k.map(k=>(R.openPick(k[i])||{}).w).sort().join():"";
    const n=order.indexOf(i)+1;
    return `<tr class="${A&&B&&ws(A)!==ws(B)?"df":""}"><td>${star(m.a)}${V}${star(m.b)}<br><span class="mono dim">${n?"PTS"+n+" ":""}${settled(r)?setHtml(r.games,r.w)+(r.ret?" ret.":""):r&&r.void?"not counted":""}</span></td>`
      + cols.map(c=>`<td>${pickCell(c.k[i],m,r)}</td>`).join("")+"</tr>";
  }).join("");
  return `<div class="lvpk${cols.length>2?" four":""}"><table><thead><tr><th>Match</th>${cols.map(c=>`<th>${esc(c.nm)}</th>`).join("")}</tr></thead><tbody>${rows}</tbody></table></div>`;
}

/* ---------- who picked whom in one match ---------- */
function pickers(rd, i){
  const out=[[],[]];
  rd.ties.flat().filter(Boolean).forEach(s=>s.k.forEach((k,j)=>{ const p=R.openPick(k[i]); if(p) out[p.w].push({nm:s.n[j], code:k[i], p}); }));
  out.forEach(l=>l.sort((x,y)=>x.nm.toLowerCase().localeCompare(y.nm.toLowerCase())));
  return out;
}
function countLine(m, by){
  const [a,b]=by.map(l=>l.length), x=`<em>${esc(nice(m.a)||"?")}</em>`, y=`<em>${esc(nice(m.b)||"?")}</em>`;
  if(!a && !b) return "";
  return !b ? `All ${a} picked ${x}` : !a ? `All ${b} picked ${y}` : `${a} picked ${x}, ${b} picked ${y}`;
}
function whoTable(m, by, r){
  const few=Math.min(by[0].length,by[1].length), many=Math.max(by[0].length,by[1].length);
  return `<div class="lvwho${many>7&&few*3<=many?" lop":""}">${by.map((l,w)=>{ const won=settled(r)&&r.w===w;
    return `<div><h4 class="${won?"lvok":""}">${star(w?m.b:m.a)} <span>${l.length}</span></h4>${l.length?`<ul>${l.map(x=>{ const sr=won && R.mark(x.code,r).sr;
      return `<li${L.me&&sameName(x.nm,L.me)?' class="me"':""}>${esc(x.nm)}<span class="mono${sr?" lvok":""}">${pickText(x.p)}${sr?TICK:""}</span></li>`; }).join("")}</ul>`:'<p class="lvstat" style="margin:0">Nobody</p>'}</div>`; }).join("")}</div>`;
}

/* the chosen player's own pick, under each match */
function myPick(rd, i, r){
  const me=pickers(rd,i), w=me[0].some(x=>sameName(x.nm,L.me))?0:1, x=L.me&&me[w].find(y=>sameName(y.nm,L.me)); if(!x) return "";
  const m=rd.matches[i], ok=settled(r)&&r.w===w, sr=ok&&R.mark(x.code,r).sr;
  return `<span class="mine">Your pick: <span class="${settled(r)?(ok?"lvok":"lvno"):""}">${star(w?m.b:m.a)}</span> <span class="mono${sr?" lvok":""}">${pickText(x.p)}${sr?TICK:""}</span></span>`;
}

/* ---------- the round as a forum post, in the sheet's own style ---------- */
/* only seeds are bold there, not ALT, Q or LL */
const seeded=x=>!!x && /^\d+$/.test(x.s) && +x.s>0 && +x.s<33;
const plainSide=x=>`${x.s?`(${x.s}) `:""}${team(x)}${ctry(x)?` (${ctry(x)})`:""}`;
function post(rd, s){
  const side=(x,win,i)=>{ let t=x?plainSide(x):rd.disc==="Doubles"?"Bye/Bye":"Bye";
    if(win===i) t=`[color=Blue]${t}[/color]`; return seeded(x)?`[b]${t}[/b]`:t; };
  const lines=rd.ties.map((tie,i)=>{ const t=s.ties[i], w=t.win;
    return `${two(t.a.c)}:${two(t.b.c)} | ${side(tie[0],w,0)} vs. ${side(tie[1],w,1)} #SRs: ${t.a.sr}-${t.b.sr}, # Sets to the winner: ${t.a.stw}-${t.b.stw}`
      + (w!=null && /^(PTS|GD|CB|tourn|SR c|an e|manager)/.test(t.how) ? ", "+t.how : ""); });
  const step=lines.length>8?4:lines.length>4?lines.length/2:99, out=[];
  lines.forEach((x,i)=>{ if(i && i%step===0) out.push(""); out.push(x); });
  return [bb(`${rd.event} ${rd.season} \u2013 ${label(rd)}, ${rd.disc.toLowerCase()}`+after(s)),"",...out,"",siteLink("live/"+enc(idOf(rd)))].join("\n");
}
const after=s=>s.over?"":` (after ${s.done} of ${s.more>0?s.total+s.more:s.total} matches)`;
function loserPost(rd, s, list){
  return [bb(`${rd.event} ${rd.season} \u2013 Lucky losers, ${rd.disc.toLowerCase()}`+after(s)),"",
    ...list.map((x,i)=>`${i+1}. ${plainSide(x.side)} ${two(x.t.c)}, #SRs: ${x.t.sr}, # Sets to the winner: ${x.t.stw}${x.sent?"":", no picks"}`),"",siteLink("live/"+enc(idOf(rd)))].join("\n");
}

/* ---------- the page ----------
   Each part has its own place and is only replaced when it has changed, so a
   check every minute doesn't take the cursor out of the search box, close what
   somebody has open or lose their place. */
const SLOTS=["head","rounds","now","bar","grid","losers","done","next","tools"];
let BOX=null, WAS={};
function slot(name, node, always){
  const at=BOX.querySelector(`[data-slot="${name}"]`), html=node?node.innerHTML:"";
  if(!always && WAS[name]===html) return;
  const a=document.activeElement, key=at.contains(a) && a.dataset.k;
  WAS[name]=html; at.replaceChildren(...(node?[...node.childNodes]:[]));
  if(key){ const b=[...at.querySelectorAll("[data-k]")].find(x=>x.dataset.k===key); if(b) b.focus({preventScroll:true}); }
}
/* Keeps whatever somebody is reading where it is on the screen when a part
   higher up grows or shrinks. Holds on to the button nearest the top of the
   screen, or the first one below it, that is still in the same part. */
function holdPlace(){
  if(scrollY<120) return ()=>{};
  const all=[...BOX.querySelectorAll("[data-k]")].map(e=>({k:e.dataset.k, in:e.closest("[data-slot]").dataset.slot, y:e.getBoundingClientRect().top}));
  const above=all.filter(x=>x.y<=60).sort((a,b)=>b.y-a.y), below=all.filter(x=>x.y>60).sort((a,b)=>a.y-b.y);
  return ()=>{
    const now=new Map([...BOX.querySelectorAll("[data-k]")].map(e=>[e.dataset.k,e]));
    for(const x of above.slice(0,1).concat(below,above.slice(1))){ const e=now.get(x.k);
      if(!e || e.closest("[data-slot]").dataset.slot!==x.in) continue;
      const d=e.getBoundingClientRect().top-x.y; if(Math.abs(d)>1) scrollBy({top:d, behavior:"instant"}); return; }
  };
}
/* the site's heading names the newest season with results; a live round can be in the next one */
let BROW="";
function heading(season){
  const e=document.querySelector(".eyebrow"); if(!e) return;
  const now=e.textContent, want=season?now.replace(/^\d{4}(?= season)/i, season):"";
  if(season && want!==now && season>now.slice(0,4)){ BROW=now; e.textContent=want; }
  else if(!season && BROW){ e.textContent=BROW; BROW=""; }
}
const make=(html,cls,tag)=>{ const d=document.createElement(tag||"div"); if(cls) d.className=cls; if(html) d.innerHTML=html; return d; };
const flip2=(set,key)=>{ set.has(key)?set.delete(key):set.add(key); draw(); };

function draw(){
  tabLook();
  if(!$("v-live").classList.contains("on")){ heading(""); return; }
  const rd=current(); heading(rd?String(rd.season):"");
  if(EDIT) drawSetup();
  if(!BOX){ BOX=make("","","div"); BOX.id="liveBody"; mount.appendChild(BOX); }
  if(!rd){ WAS={}; BOX.innerHTML=`<div class="empty"><strong>No live round</strong>${EDIT?"Choose your sheet above to set one up.":"Rounds show up here on match days, once the picks are in."}</div>`; return; }
  const {res,s}=scored(rd), f=feedOf(rd), typing=document.activeElement&&document.activeElement.closest&&document.activeElement.closest(".ed");
  if(typing) return;                                       // don't redraw under someone typing a score
  if(!BOX.querySelector("[data-slot]")){ WAS={}; BOX.innerHTML=SLOTS.map(x=>`<div data-slot="${x}"></div>`).join(""); }
  const id=idOf(rd), lands=R.countries(rd, f&&f.list), keep=holdPlace();

  /* the heading, and what's known */
  const head=make(`<div class="lvhead"><h2>${esc(rd.event)} ${esc(rd.season)}</h2></div>`);
  const onNow=res.filter(r=>r&&r.live&&r.on).length, held=res.filter(r=>r&&r.live&&/^(susp|del|int)/.test(r.stopped||"")).length, all=s.more>0?s.total+s.more:s.total, late=res.filter(overdue).length;
  const known=rd.matches.every((m,i)=>rd.hand&&rd.hand[i]);
  const src=known ? "" : f&&f.err ? (f.list?`Couldn\u2019t reach ESPN at ${clock(f.tried)}. Showing results from ${clock(f.at)}.`:"ESPN\u2019s results can\u2019t be read right now, so only typed-in results count.")
    : f&&f.at ? (s.over?"":`Checked ${clock(f.at)}, and again every minute.`) : s.over||res.every(r=>r&&!r.live)?"":"Checking results\u2026";
  head.appendChild(make(`<b>${esc(label(rd))}, ${rd.disc.toLowerCase()}</b> \u00b7 ${s.done?'<button type="button" class="lvjump" data-k="jump">':""}${s.over?"all "+s.total+" matches finished":`${s.done} of ${all} matches finished`}${s.done?"</button>":""}${onNow?` \u00b7 <span class="lvon"><i></i>${onNow} on court</span>`:""}${held?` \u00b7 ${held} stopped`:""}${src?"<br>"+src:""}${late&&!(f&&f.err)?`<br>${late===1?"One match is":late+" matches are"} past the start time, but ESPN has no score yet.`:""}`,"lvstat"));
  const jump=head.querySelector(".lvjump"); if(jump) jump.addEventListener("click",()=>{ const e=BOX.querySelector('[data-slot="done"]'); scrollTo({top:e.getBoundingClientRect().top+scrollY-10, behavior:"instant"}); });
  if(EDIT && L.drafts) head.appendChild(make("These changes are only on this computer. Press <b>Publish live round</b> to put them on the site.","msg warn"));
  slot("head",head);

  /* the rounds to choose from */
  const list=sorted(), pick=make();
  if(list.length>1){
    const nav=make("","subnav"), many=new Set(list.map(x=>x.event)).size>1;
    list.slice(0,14).forEach(r=>{ const b=make("","","button"), to=idOf(r); b.type="button"; b.dataset.k=to; b.setAttribute("aria-pressed",String(r===rd));
      b.textContent=(many?r.event+" ":"")+r.disc+" "+r.round;
      b.addEventListener("click",()=>{ L.id=to; L.open.clear(); L.who.clear(); setHash("live/"+enc(L.id)); draw(); check(); }); nav.appendChild(b); });
    pick.appendChild(nav);
  }
  slot("rounds",pick);

  /* the forum post, and who's looking */
  const bar=make(), row=make("","btnrow"); row.style.margin="0 0 14px"; bar.appendChild(row);
  row.appendChild(mtfButton(()=>{ const r=current(); return post(r,scored(r).s); }));
  const names=[...new Map(L.rounds.filter(r=>r.event===rd.event&&r.season===rd.season).flatMap(r=>r.ties.flat()).filter(Boolean)
    .flatMap(x=>x.n).map(n=>[n.trim().toLowerCase(),n.trim()])).values()].sort((x,y)=>x.toLowerCase().localeCompare(y.toLowerCase()));
  const q=make(`<option value="">Choose your name\u2026</option>`+names.map(n=>`<option${L.me&&sameName(n,L.me)?" selected":""}>${esc(n)}</option>`).join(""),"","select");
  q.style.cssText="flex:1 1 170px;max-width:280px"; q.dataset.k="me"; q.setAttribute("aria-label","Your name: puts your match-up first and your pick under every match");
  q.addEventListener("change",()=>setMe(q.value)); row.appendChild(q);
  slot("bar",bar);

  /* the match-ups, byes last */
  const cards=make(), grid=make("","lvgrid"), mine=i=>rd.ties[i].some(isMe)?0:1; cards.appendChild(grid);
  rd.ties.map((t,i)=>i).sort((x,y)=>mine(x)-mine(y)||(s.ties[x].bye?1:0)-(s.ties[y].bye?1:0)||x-y).forEach(i=>{
    const tie=rd.ties[i], [A,B]=tie, t=s.ties[i]; if(!A&&!B) return;
    const key=id+i, open=L.open.has(key), c=make("","lvtie"+(open?" wide":"")+(mine(i)?"":" me"));
    const line=(x,y,j)=>`<div class="lvs ${t.win==null?"":t.win===j?"w":"l"}"><span class="nm">${side(x)}${x&&x.s?` <small>(${esc(x.s)})</small>`:""}</span>`
      + (x?`<span class="sr">${y.sr} SR</span><span class="pt">${y.c}</span>`:"")+"</div>";
    const b=make(t.bye ? line(A||B,A?t.a:t.b,A?0:1)+'<div class="lvsay" style="border:0;margin:0;padding:0">Bye</div>'
      : line(A,t.a,0)+line(B,t.b,1)+`<div class="lvsay">${say(t,A,B,s,rd)||"&nbsp;"}</div>`,"","button");
    b.type="button"; b.dataset.k=key; b.setAttribute("aria-expanded",String(open)); b.addEventListener("click",()=>flip2(L.open,key));
    c.appendChild(b);
    if(open) c.appendChild(make(picksTable(rd,tie,res,s.order)));
    if(EDIT && A && B && s.over && (t.win==null || t.how==="manager")) c.appendChild(rule(rd,i,t));
    grid.appendChild(c);
  });
  const ways=rd.bo===5?"3\u20130, 3\u20131 or 3\u20132":"2\u20130 or 2\u20131";
  const help=make(`Tap a match-up to see both sets of picks; a bar marks the matches they picked differently. The big number is right winners. SR is how often they also had the right number of sets, ${ways}; a \u2713 marks those.`,"lvstat"); help.style.marginTop="10px"; cards.appendChild(help);
  slot("grid",cards,EDIT);

  /* the last qualifying round also settles who the lucky losers are */
  let lost=null;
  if(rd.stage==="Qualifying" && rd.round==="QFR" && s.done){
    const l=R.bestLosers(rd,res,s), wait=s.ties.filter(t=>!t.bye&&t.win==null).length;
    lost=make(`<h3 class="sec">Lucky losers${s.over&&!wait?"":" so far"}</h3>`);
    lost.appendChild(make(l.length ? `Best score first. Level scores are split by SRs, sets to the winner, PTS and GD.${s.over?"":" The order can still change."}${s.over&&wait?` ${wait===1?"One match-up isn\u2019t":wait+" match-ups aren\u2019t"} decided yet.`:""}` : "Nobody is out yet.","lvstat"));
    if(l.length){
      lost.appendChild(make(l.map((x,i)=>`<li><span class="no">${i+1}.</span><span class="nm">${side(x.side)}${x.side.s?` <small class="dim">(${esc(x.side.s)})</small>`:""}</span><span class="un">${x.sent?`${x.t.c} right, ${x.t.sr} SR${x.level?"<br>level with the one above: the ranking decides":""}`:"sent no picks"}</span></li>`).join(""),"lvll","ol"));
      const r2=make("","btnrow"); r2.appendChild(mtfButton(()=>{ const r=current(), x=scored(r); return loserPost(r,x.s,R.bestLosers(r,x.res,x.s)); })); lost.appendChild(r2);
    }
  }
  slot("losers",lost,EDIT);

  /* the matches: on court at the top of the page, the rest under the match-ups */
  const link=EDIT&&f&&f.list ? R.pair(rd,f.list) : [], groups={now:[],next:[],done:[]};
  rd.matches.forEach((m,i)=>{ const r=res[i]; groups[r&&r.live&&r.on ? "now" : r&&!r.live&&(r.void||r.w!=null) ? "done" : "next"].push(i); });
  const pn=i=>s.order.indexOf(i)+1||99, when=i=>{ const r=res[i]; return r&&r.live&&r.stopped ? 0 : Date.parse(r&&r.date)||9e15; };
  groups.next.sort((x,y)=>when(x)-when(y)||pn(x)-pn(y)); groups.now.sort((x,y)=>pn(x)-pn(y)); 
  /* the latest to start first while they're playing; in tie-break order once it's over */
  groups.done.sort((x,y)=>s.over ? pn(x)-pn(y) : (Date.parse(res[y].date)||0)-(Date.parse(res[x].date)||0)||pn(x)-pn(y));
  const block=(name,title,note)=>{
    if(!groups[name].length){ slot(name,null,EDIT); return; }
    const d=make(`<h3 class="sec">${title}</h3>`); if(note) d.appendChild(make(note,"lvstat"));
    groups[name].forEach(i=>{
      const m=rd.matches[i], r=res[i], by=pickers(rd,i), key=id+"m"+i, open=L.who.has(key), over=settled(r);
      const nm=j=>{ const x=starFrom(j?m.b:m.a,lands[i][j]); return over&&r.w===j?`<b>${x}</b>`:x; };
      let sc="", st="";
      if(over){ sc=setText2(r.games,r.w)+(r.ret?" ret.":""); st=r.by==="hand"?"typed in":"final"; }
      else if(r&&r.void) st="walkover, not counted";
      else if(r&&r.live){ sc=setText2(r.games,0); st=r.on?'<span class="lvon"><i></i>on court</span>' : r.stopped ? esc(r.stopped)
        : overdue(r)?`due ${startsAt(r)}<br>no score yet`:r.date?startsAt(r):"not started"; }
      else st=f&&f.list?"not found on ESPN":"not finished";
      const n=s.order.indexOf(i)+1, c=make("","lvm"), line=countLine(m,by);
      const b=make(`<span class="who">${nm(0)}${V}${nm(1)}</span><span class="sc">${esc(sc)}</span><span class="un">${line}${n?`${line?" \u00b7 ":""}PTS${n}`:""}</span><span class="un r">${st}</span>${myPick(rd,i,r)}`,"","button");
      b.type="button"; b.dataset.k=key; b.setAttribute("aria-expanded",String(open)); b.addEventListener("click",()=>flip2(L.who,key)); c.appendChild(b);
      if(open) c.appendChild(make(whoTable(m,by,r)));
      if(EDIT) c.appendChild(editRow(rd,i,m,r,link[i],f));
      d.appendChild(c);
    });
    slot(name,d,EDIT);
  };
  const tap="Tap a match to see who picked whom.";
  block("now","On court now",tap);
  block("done","Finished",groups.now.length?"":tap);
  block("next","Still to come",groups.now.length||groups.done.length?"":tap);
  if(EDIT){ const d=make(); d.appendChild(roundTools(rd,res,s)); slot("tools",d,true); }
  keep();
}

/* ---------- reading ESPN, and live.json ---------- */
async function check(force){
  const rd=current(); if(!rd || L.busy) return;
  const key=rd.season+"|"+rd.event, f=L.feeds[key]||(L.feeds[key]={});
  if(!force){
    if(f.tried && Date.now()-f.tried<EVERY-5000) return;
    if(rd.hand && rd.matches.every((m,i)=>rd.hand[i])) return;             // everything typed in or saved
    if(f.list && scored(rd).s.over) return;
  }
  L.busy=true; f.tried=Date.now();
  try{
    const r=await fetch(R.ESPN+"?dates="+rd.date.replace(/-/g,""));
    if(!r.ok) throw new Error("ESPN answered "+r.status);
    f.list=R.readEspn(await r.json()); f.at=Date.now(); f.err="";
  }catch(e){ f.err=e.message||"no answer"; }
  L.busy=false; draw();
}
async function readFile(){
  try{
    const r=await fetch("live.json",{cache:"no-cache"}); if(!r.ok) return;
    const j=await r.json(); if(!j || !Array.isArray(j.rounds)) return;
    L.readAt=Date.now(); if(L.drafts || j.savedAt===L.savedAt) return;
    L.savedAt=j.savedAt; L.rounds=j.rounds.filter(x=>x&&x.event&&x.date&&Array.isArray(x.matches)&&Array.isArray(x.ties));
  }catch(e){}
}
const showing=()=>$("v-live").classList.contains("on") && document.visibilityState!=="hidden";
new MutationObserver(()=>{ if(showing()){ draw(); check(); } else if(!$("v-live").classList.contains("on")) heading(""); }).observe($("v-live"),{attributes:true,attributeFilter:["class"]});
document.addEventListener("visibilitychange",()=>{ if(showing()) check(); });
setInterval(()=>{ if(!showing()) return;
  if(Date.now()-L.readAt>4.5*60000) readFile().then(()=>{ draw(); check(); }); else check(); }, 15000);
readFile().then(()=>{ tabLook(); if(showing()){ const m=/^#live\/(.+)$/.exec(location.hash); if(m) L.id=decodeURIComponent(m[1]); draw(); check(); } });

if(!EDIT) return;
/* ====================================================================
   PART THREE: THE DESK
   ==================================================================== */
let SHEET=null, FILE="", NOTE=["",""];
const changed=()=>{ L.drafts=true; NOTE=["",""]; draw(); };
const say2=(t,c)=>{ NOTE=[t,c||""]; const m=$("lvMsg"); if(m){ m.className="msg"+(c?" "+c:""); m.innerHTML=t; } };

function guessRound(n, cal, disc, stage){
  if(stage==="Qualifying") return "QR1";
  return n>=128?"R256":n>=64?"R128":n>=32?"R64":n>=16?"R32":n>=8?"R16":n>=4?"QF":n>=2?"SF":"F";
}
function isFirst(rd, cal){
  if(rd.stage==="Qualifying") return rd.round==="QR1";
  const size=cal&&cal.draw&&+cal.draw[rd.disc==="Doubles"?2:0]; return size ? rd.ties.length*2>=size : !!rd.first;
}
function drawSetup(){
  let p=$("lvSetup");
  if(p){ if(p.dataset.v===String(!!SHEET)+FILE) return; p.remove(); }
  p=document.createElement("div"); p.id="lvSetup"; p.className="panel lvset"; p.dataset.v=String(!!SHEET)+FILE;
  const near=c=>Math.abs(Date.parse(c.date)-Date.now());
  const evs=CALENDAR.filter(c=>c.date && near(c)<300*864e5).sort((a,b)=>(a.challenger===b.challenger?0:a.challenger?1:-1)||near(a)-near(b)).slice(0,90);
  p.innerHTML=`<h2>Set up a live round</h2>
    <p class="lede">Choose your Tennis Tipping sheet once every pick is in and the deadline has passed. It reads the order of play, the draw and the picks from the Singles and Doubles tabs.</p>
    <div class="field"><label for="lvFile">Your sheet (.xlsx)</label><input type="file" id="lvFile" accept=".xlsx"></div>
    <div id="lvForm"></div><div class="msg" id="lvMsg"></div>
    <div class="btnrow"><button type="button" class="btn sm" id="lvTest">Test the ESPN connection</button></div>`;
  mount.insertBefore(p, mount.firstChild);
  say2(NOTE[0],NOTE[1]);
  $("lvTest").addEventListener("click",async()=>{
    say2("Asking ESPN\u2026");
    try{
      const r=await fetch(R.ESPN); if(!r.ok) throw new Error("ESPN answered "+r.status);
      const list=R.readEspn(await r.json()), names=[...new Set(list.map(x=>x.event))];
      say2(`It works. ESPN sent ${list.length} men\u2019s matches${names.length?" from "+esc(names.join(", ")):""}.`);
    }catch(e){ say2(`This page couldn\u2019t read ESPN (${esc(e.message)}). Results can still be typed in below. Tell Claude, and the results can be fetched another way.`,"err"); }
  });
  $("lvFile").addEventListener("change",async e=>{
    const file=e.target.files[0]; if(!file) return;
    try{
      const book=await R.readBook(await file.arrayBuffer()), tabs=[];
      [["singles","Singles"],["doubles","Doubles"]].forEach(([k,d])=>{ const t=book[k]&&R.readTab(book[k],d); if(t&&t.rd.ties.length&&t.rd.picks) tabs.push(t); });
      if(!tabs.length) throw new Error("No picks found in that sheet. If it came from Google Sheets, use File, Download, Microsoft Excel (.xlsx).");
      SHEET=tabs; FILE=file.name; NOTE=["",""]; p.remove(); draw();
    }catch(err){ say2(esc(err.message),"err"); }
  });
  if(!SHEET) return;
  const form=$("lvForm");
  form.innerHTML=`<p class="lvstat">From <b>${esc(FILE)}</b></p><div class="row2"><div><label for="lvEv">Tournament</label><select id="lvEv">${evs.map(c=>`<option value="${esc(c.season+"|"+c.event)}">${esc(c.event)} ${esc(c.season)}${c.challenger?" (Challenger)":""}</option>`).join("")}</select></div>
    <div><label for="lvDate">First day of these matches</label><input type="date" id="lvDate" value="${todayISO()}"></div></div>
    ${SHEET.map((t,i)=>`<div class="tab"><label class="check"><input type="checkbox" id="lvOn${i}" checked><span><b style="color:var(--line)">${t.rd.disc}</b>: ${t.rd.ties.length} match-ups, ${t.rd.matches.length} matches, ${t.rd.picks} picks${Object.keys(t.rd.hand).length?`, ${Object.keys(t.rd.hand).length} results already filled in`:""}</span></label>
      <div class="row2"><div><label for="lvSt${i}">Draw</label><select id="lvSt${i}"><option>Main</option><option>Qualifying</option></select></div><div><label for="lvRd${i}">Round</label><select id="lvRd${i}"></select></div></div>
      ${t.rd.more?`<label class="check"><input type="checkbox" id="lvMore${i}" checked><span>More matches of this round come on another day</span></label>`:""}
      ${t.warn.length?`<p class="lvstat" style="margin:4px 0 0"><b>Worth a look:</b></p><ul>${t.warn.map(w=>`<li>${esc(w)}</li>`).join("")}</ul>`:""}</div>`).join("")}
    <div class="btnrow"><button type="button" class="btn primary" id="lvAdd">Show it below</button></div>`;
  SHEET.forEach((t,i)=>{ const st=$("lvSt"+i), sel=$("lvRd"+i);
    const fill=()=>{ const q=st.value==="Qualifying"; sel.innerHTML=(q?QUAL:MAIN.slice(1)).map(r=>`<option value="${r}">${label({stage:st.value,round:r})}</option>`).join(""); sel.value=guessRound(t.rd.ties.length,null,t.rd.disc,st.value); };
    st.addEventListener("change",fill); fill(); });
  $("lvAdd").addEventListener("click",()=>{
    const [season,event]=$("lvEv").value.split("|"), date=$("lvDate").value; if(!date){ say2("Pick the day of these matches first.","err"); return; }
    const cal=CALENDAR.find(c=>c.season===season&&c.event===event); let first="";
    SHEET.forEach((t,i)=>{ if(!$("lvOn"+i).checked) return;
      const rd=Object.assign({event,season},JSON.parse(JSON.stringify(t.rd)),{stage:$("lvSt"+i).value, round:$("lvRd"+i).value, date});
      rd.first=isFirst(rd,cal); if(rd.more && !$("lvMore"+i).checked) rd.more=0;
      if(cal && /australian open|roland garros|wimbledon|u\.?s\.? open/i.test(event) && !cal.challenger && rd.stage==="Main" ) rd.bo=5;
      const at=L.rounds.findIndex(x=>idOf(x)===idOf(rd));
      if(at>=0){                                            // day two of the same round: keep typed results and links
        const old=L.rounds[at], k=m=>m.a+"|"+m.b; rd.date=old.date<rd.date?old.date:rd.date;
        rd.matches.forEach((m,j)=>{ const o=old.matches.findIndex(x=>k(x)===k(m)); if(o<0) return;
          if(old.matches[o].e) m.e=old.matches[o].e; if(old.matches[o].c) m.c=old.matches[o].c; if(!rd.hand[j] && old.hand && old.hand[o]) rd.hand[j]=old.hand[o]; });
        L.rounds[at]=rd;
      } else L.rounds.push(rd);
      first=first||idOf(rd);
    });
    if(!first){ say2("Tick Singles or Doubles first.","err"); return; }
    L.id=first; SHEET=null; FILE=""; L.drafts=true; NOTE=["Added below. Check it, then press <b>Publish live round</b>.",""]; draw(); check(true);
  });
}

/* typing a result, or pointing a match at the right one on ESPN */
function editRow(rd,i,m,r,link,f){
  const d=document.createElement("div"); d.className="ed";
  const h=rd.hand&&rd.hand[i], typed=h&&h!=="x"?String(h):"";
  d.innerHTML=`<select aria-label="Winner"><option value="">Winner\u2026</option><option value="1">${esc(nice(m.a))}</option><option value="2">${esc(nice(m.b)||"opponent")}</option><option value="x">Walkover, not counted</option></select>
    <input type="text" placeholder="64 63, or 61 41 ret" aria-label="Score, winner first" value="${esc(typed.slice(2))}"><button type="button" class="btn sm">Save</button>${h?'<button type="button" class="btn sm">Clear</button>':""}`;
  const [sel,inp]=[d.querySelector("select"),d.querySelector("input")], [save,clear]=d.querySelectorAll("button");
  sel.value=h==="x"?"x":typed.slice(0,1);
  save.addEventListener("click",()=>{
    if(!sel.value){ sel.focus(); return; }
    if(sel.value!=="x" && !(R.readSets(inp.value.replace(/[a-z.]+/ig," ").trim())||[]).length){ inp.focus(); inp.placeholder="needs a score, like 64 63"; return; }
    rd.hand=rd.hand||{}; rd.hand[i]=sel.value==="x"?"x":sel.value+" "+inp.value.trim(); save.blur(); changed(); });
  if(clear) clear.addEventListener("click",()=>{ delete rd.hand[i]; clear.blur(); changed(); });
  if(f&&f.list&&!h){
    if(link && !link.sure){ const n=document.createElement("span"); n.className="un"; n.textContent=`ESPN has this as ${link.f.names.map(x=>x.join("/")).join(" v ")}. Right one?`; d.appendChild(n); }
    if(!link || !link.sure || m.e){
      const taken=new Set(R.pair(rd,f.list).filter(Boolean).map(x=>x.f.id)), day=Date.parse(rd.date+"T12:00Z");
      const s2=document.createElement("select"); s2.setAttribute("aria-label","The match on ESPN");
      s2.innerHTML=`<option value="">Find it on ESPN\u2026</option>`+f.list.filter(x=>(!taken.has(x.id)||(link&&link.f.id===x.id))&&Math.abs(Date.parse(x.date)-day)<5.5*864e5)
        .map(x=>`<option value="${esc(x.id)}">${esc(x.names.map(y=>y.join("/")).join(" v "))} (${esc(x.event)})</option>`).join("");
      if(m.e) s2.value=m.e;
      s2.addEventListener("change",()=>{ if(s2.value) m.e=s2.value; else delete m.e; s2.blur(); changed(); }); d.appendChild(s2);
    }
  }
  return d;
}
/* a tie the tie-breaks can't settle here */
function rule(rd,i,t){
  const d=document.createElement("div"); d.className="btnrow"; d.style.cssText="margin:0;padding:0 12px 11px";
  rd.ties[i].forEach((s,j)=>{ const b=document.createElement("button"); b.type="button"; b.className="btn sm"; b.textContent=team(s)+" through";
    b.addEventListener("click",()=>{ rd.ruled=rd.ruled||{}; rd.ruled[i]=j; changed(); }); d.appendChild(b); });
  if(t.how==="manager"){ const b=document.createElement("button"); b.type="button"; b.className="btn sm"; b.textContent="Undo";
    b.addEventListener("click",()=>{ delete rd.ruled[i]; changed(); }); d.appendChild(b); }
  return d;
}
function roundTools(rd,res,s){
  const d=document.createElement("div"); d.className="btnrow"; d.style.marginTop="20px";
  const btn=(t,cls,f)=>{ const b=document.createElement("button"); b.type="button"; b.className="btn"+(cls||""); b.textContent=t; b.addEventListener("click",f); d.appendChild(b); return b; };
  btn("Publish live round"," primary",()=>{ keepCountries(); publishLive(); });
  if(res.some((r,i)=>r&&r.by==="espn"&&!r.live&&!(rd.hand&&rd.hand[i])))
    btn("Keep ESPN\u2019s results for good","",()=>{ keepCountries(); rd.hand=rd.hand||{}; res.forEach((r,i)=>{ const h=!rd.hand[i]&&r&&r.by==="espn"&&R.asHand(r); if(h) rd.hand[i]=h; }); changed(); });
  if(s.over) btn("Send to Add data","",()=>toAddData(rd,s));
  btn("Check ESPN now","",()=>check(true));
  btn("Remove this round","",()=>{ if(!confirm(`Remove ${rd.event} ${rd.disc.toLowerCase()} ${rd.round} from the live page?`)) return;
    L.rounds=L.rounds.filter(x=>x!==rd); L.id=""; changed(); });
  return d;
}
/* ESPN's countries go into the file, so the flags stay once ESPN has moved on */
function keepCountries(){
  L.rounds.forEach(rd=>{ const f=feedOf(rd); if(!f||!f.list) return;
    R.countries(rd,f.list).forEach((c,i)=>{ if(c[0]&&c[1]) rd.matches[i].c=c; }); });
}
/* The finished round, handed to Paste a draw as if it had been pasted there,
   so it goes through the same checks before it's added to the results. */
function toAddData(rd,s){
  const side=x=>x?`${x.s?`(${x.s}) `:""}${team(x)}${ctry(x)?` (${ctry(x)})`:""}`:rd.disc==="Doubles"?"Bye/Bye":"Bye";
  $("drawIn").value=`${rd.disc} ${rd.round} Results\n\n`+rd.ties.map((t,i)=>{ const x=s.ties[i];
    return `${two(x.a.c)}:${two(x.b.c)} | ${side(t[0])} vs. ${side(t[1])} #SRs: ${x.a.sr}-${x.b.sr}, # Sets to the winner: ${x.a.stw}-${x.b.stw}`; }).join("\n");
  $("tourn").value=rd.event; $("season").value=rd.season; $("stage").value=rd.stage; $("drawDisc").value=rd.disc;
  const ask=rd.ties.map((t,i)=>({t,x:s.ties[i]})).filter(({x})=>!x.bye && x.win!=null && x.a.c===x.b.c && x.a.sr===x.b.sr && x.a.stw===x.b.stw)
    .map(({t,x})=>`${team(t[x.win])} (${x.how})`);
  openView("add"); $("btnDraw").click();
  if(ask.length){ const m=$("drawMsg"); m.className="msg warn"; m.textContent="You\u2019ll be asked for the winner where the score, SRs and sets to the winner are all level. The live page has: "+ask.join(", ")+"."; }
  $("drawIn").scrollIntoView({block:"center"});
}
function fileText(){
  const newest=Math.max(...L.rounds.map(r=>Date.parse(r.date)),0);
  const keep=L.rounds.filter(r=>newest-Date.parse(r.date)<28*864e5);       // old tournaments drop off
  return JSON.stringify({format:"tt-live/1", savedAt:L.savedAt=new Date().toISOString(), rounds:keep});
}
async function publishLive(){
  if(typeof window.deskPut!=="function"){ say2("The publish panel didn\u2019t load, so this can\u2019t be put on the site from here.","err"); return; }
  $("lvSetup").scrollIntoView({block:"start"}); say2("Publishing\u2026");
  try{
    await window.deskPut("live.json", fileText(), "Live round: "+(current()?current().event+" "+current().round:"removed"));
    L.drafts=false; say2("Published. The live page picks it up in a minute or two."); draw();
  }catch(err){ say2(err.message,"err"); }
}
window.addEventListener("beforeunload",e=>{ if(L.drafts){ e.preventDefault(); e.returnValue=""; } });
})();

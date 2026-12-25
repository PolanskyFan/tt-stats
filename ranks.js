/* ==================================================================
   RANKINGS FROM RESULTS
   Works out a ranking list from the matches and the points table, and
   sets it beside a posted list. Only desk.html loads this file.

   TTRank.ledger(rows, calendar, disc)  what every player earned, event by event
   TTRank.list(ledger, date, posted)    the list for a Monday
   TTRank.compare(...)                  that list beside a posted one

   A row is {season, event, disc, stage, round, w:[keys], l:[keys], wSeed,
   lSeed, bye, dead}. Nothing in this first part touches the page, so it also
   runs in Node. What it took to match the lists of 2026, beyond the rules:

   - a Grand Slam has to count for the top 112 of two weeks before it; for
     anybody else it goes in with the other results, and one more counts
   - qualifying for a Challenger earns 5 (#1) or 3 (#2)
   - losing the first qualifying match earns nothing, nor does the LL tag
   - Challengers are graded by the star in the calendar, except GRADE
   - the Canadian Masters counts from the Monday after its first week
   ================================================================== */
const TTRank = (() => {

/* ---- the points table (rules thread, December 2025) ---- */
const TABLE = {
  GS :{name:"Grand Slam",               W:1000,F:700,SF:450,QF:250,R16:150,R32:75,R64:35,R128:5, Q3:20,Q2:13,Q1:6, first:5},
  M7 :{name:"Masters 1000, 7 rounds",   W:750, F:525,SF:350,QF:190,R16:110,R32:55,R64:25,R128:5, Q3:20,Q2:13, first:5},
  M6 :{name:"Masters 1000, 6 rounds",   W:500, F:350,SF:225,QF:125,R16:75, R32:35, Q3:20,Q2:13, first:0},
  A56:{name:"ATP 500, 6 rounds",        W:300, F:210,SF:135,QF:75, R16:40, R32:15, Q3:15,Q2:7,  first:0},
  A55:{name:"ATP 500",                  W:300, F:210,SF:135,QF:75, R16:25, Q3:15,Q2:7,  first:0},
  A26:{name:"ATP 250, 6 rounds",        W:200, F:140,SF:90, QF:50, R16:25, R32:10, Q3:10,Q2:5,  first:0},
  A25:{name:"ATP 250",                  W:200, F:140,SF:90, QF:50, R16:20, Q3:10,Q2:5,  first:0},
  C1 :{name:"Challenger #1",            W:125, F:90, SF:55, QF:30, R16:15, R32:7,  Q3:5, Q2:0, first:0},
  C2 :{name:"Challenger #2",            W:100, F:75, SF:45, QF:22, R16:10, R32:5,  Q3:3, Q2:0, first:0},
  FUT:{name:"Futures",                  W:24,  F:16, SF:8,  QF:4,  R16:1,  first:0}
};
const GROUPS = {"ATP Finals":{win:100,SF:200,F:250}, "NextGen Finals":{win:25,SF:35,F:50}};
const ROUNDS = ["F","SF","QF","R16","R32","R64","R128"];
const SLAMS = ["Australian Open","Roland Garros","Wimbledon","U.S. Open"];
const isSlam = e => SLAMS.includes(e);
const MASTERS = ["Indian Wells","Miami","Monte Carlo","Madrid","Rome","Toronto","Montreal","Canada","Cincinnati","Shanghai","Paris"];
/* 250s until 2024 */
const NEW500 = ["Dallas","Doha","Munich"];
const CANADA = ["Toronto","Montreal","Canada"];
const P500 = ["Rotterdam","Dallas","Rio de Janeiro","Doha","Dubai","Acapulco","Barcelona","Munich","Hamburg","Halle","Queen\u2019s Club",
  "Queen's Club","Queen's","Washington","Washington D.C.","Beijing","Tokyo","Basel","Vienna"];

/* Challengers graded by what the posted lists paid, where the calendar's star says otherwise */
const GRADE = {"2025|Monastir":"FUT", "2025|Agadir":"FUT", "2026|Bengaluru":"C1", "2026|Guangzhou":"C1", "2026|Santa Cruz CH*":"C2"};
("Canberra,Piracicaba,Mexico City,Busan,Aix en Provence,Skopje,Cancun,Seville,Genoa,Szczecin,Guangzhou,Rennes,Saint Tropez,Orleans,Jinan,Costa do Sauipe,Bratislava,Taipei,Montevideo,Bergamo,Maia,Temuco").split(",").forEach(e=>{ GRADE["2025|"+e]="C1"; });

function category(c){
  const e=c.event, big=(c.draw||[])[0]||0;
  if(isSlam(e)) return "GS";
  if(GROUPS[e]) return e;
  if(/\bITF\b/.test(c.name)) return "FUT";
  if(c.challenger) return GRADE[c.season+"|"+e] || (/\*\s*$/.test(c.name) ? "C1" : "C2");
  if(MASTERS.includes(e)) return big>64 ? "M7" : "M6";
  if(P500.includes(e) && !(+c.season<2025 && NEW500.includes(e))) return big>32 ? "A56" : "A55";
  return big>32 ? "A26" : "A25";
}

/* ---- dates ---- */
/* events that counted from another Monday than the one after they ended: "season|event":"2026-08-10" */
const FROM = {};
const iso = d => d.toISOString().slice(0,10);
const SHIFT = new Map();
const shift = (s,n) => { const k=s+n; let v=SHIFT.get(k); if(!v) SHIFT.set(k, v=shiftBy(s,n)); return v; };
const shiftBy = (s,n) => { const d=new Date(s+"T12:00:00Z"); d.setUTCDate(d.getUTCDate()+n); return iso(d); };
/* the Monday after an event finishes: the first list it can count on */
function countsFrom(c, cat){
  const fixed=FROM[c.season+"|"+c.event]; if(fixed) return fixed;
  /* the Canadian Masters runs into Cincinnati, but the lists have counted it from its first Monday on */
  const long = cat==="GS" || (cat==="M7" && !CANADA.includes(c.event));
  const d=new Date(shift(c.date, long?10:3)+"T12:00:00Z");
  return shift(iso(d), (7-d.getUTCDay())%7+1);
}

/* ---- what one player earned at one event ---- */
function earned(cat, es, dbl, inDraw){
  const G=GROUPS[cat];
  const main=es.filter(x=>x.stage==="Main"), q=es.filter(x=>x.stage!=="Main");
  if(G){
    const rr=q.filter(x=>x.won).length; let pts=rr*G.win; const why=[];
    if(q.length) why.push(`${rr} group win${rr===1?"":"s"}`);
    main.forEach(x=>{ if(x.won){ pts+=G[x.round]||0; why.push(x.round==="F"?"won it":"won the semifinal"); } });
    return {pts, why:why.join(", ")};
  }
  const t=TABLE[cat]; let pts=0; const why=[];
  if(main.length){
    const real=main.filter(x=>x.won && !x.bye), lost=main.filter(x=>!x.won);
    if(!real.length && lost.length){
      pts+= dbl ? (inDraw>32 ? t.first : 0) : t.first;
      why.push(main.some(x=>x.bye) ? "lost after a bye" : "first round");
    }else{
      const deep=lost.length ? Math.min(...lost.map(x=>ROUNDS.indexOf(x.round))) : null;
      const best=Math.min(...main.filter(x=>x.won).map(x=>ROUNDS.indexOf(x.round)));
      if(deep===null || best<deep){
        if(best===0){ pts+=t.W; why.push("W"); } else { pts+=t[ROUNDS[best-1]]||0; why.push("reached "+ROUNDS[best-1]); }
      }else{ pts+=t[ROUNDS[deep]]||0; why.push(ROUNDS[deep]); }
    }
  }
  if(t.Q3){
    const isQ=es.some(x=>/^Q(\/|$)/.test(x.seed));
    const real=q.filter(x=>x.won && !x.bye);
    if(q.some(x=>x.round==="QFR" && x.won)){ pts+=t.Q3; why.push("qualified"); }
    else if(q.length){
      if(real.length){
        if(q.some(x=>x.round==="QFR" && !x.won)){ pts+=t.Q2; why.push("lost the last qualifying round"); }
        else if(t.Q1 && q.some(x=>x.round==="QR2" && !x.won)){ pts+=t.Q1; why.push("lost in the second qualifying round"); }
      }else why.push("lost the first qualifying match");
    }
    else if(isQ){ pts+=t.Q3; why.push("qualified (from the tag)"); }
  }
  return {pts, why:why.join(" + ")};
}

/* ---- everything every player earned ---- */
function ledger(rows, calendar, disc){
  const cal=new Map(calendar.filter(c=>c.date).map(c=>[c.season+"|"+c.event,c]));
  const evs=new Map(), P=new Map();
  rows.forEach(r=>{
    if(r.disc!==disc) return;
    const id=r.season+"|"+r.event, c=cal.get(id); if(!c) return;
    let ev=evs.get(id);
    if(!ev){ const cat=category(c); const from=countsFrom(c,cat);
      ev={id, season:c.season, event:c.event, name:c.name, cat, date:c.date, from, main:0, first:0, final:false}; evs.set(id,ev); }
    if(r.stage==="Main"){ ev.first=Math.max(ev.first, ROUNDS.indexOf(r.round)); if(r.round==="F") ev.final=true; }
    [[r.w,1,r.wSeed],[r.l,0,r.lSeed]].forEach(([ks,won,seed])=>ks.forEach(k=>{
      if(!k) return;
      if(!P.has(k)) P.set(k,new Map());
      const mine=P.get(k); if(!mine.has(id)) mine.set(id,[]);
      mine.get(id).push({stage:r.stage, round:r.round, won:!!won && !r.dead, bye:!!r.bye, seed:String(seed||"").toUpperCase()});
    }));
  });
  const out=new Map();
  P.forEach((mine,k)=>{
    const l=[];
    mine.forEach((es,id)=>{ const ev=evs.get(id), size=2**(ev.first+1);
      if(es.every(x=>x.bye)) return;
      const g=earned(ev.cat, es, disc==="Doubles", size);
      l.push({ev, pts:g.pts, why:g.why, main:es.some(x=>x.stage==="Main")}); });
    out.set(k,l);
  });
  return {players:out, events:evs, disc};
}

/* ---- a list for one Monday ----
   rankAt(key, date) says where somebody stood on the last list before a
   Grand Slam: missing one from the top 112 is a 0 that has to be counted,
   from lower down one more other result counts instead. */
const OPT = {cut:112, lead:14};
function lastTourMonday(calendar, season){
  return calendar.filter(c=>c.season===season && c.date && !c.challenger && !GROUPS[c.event]).map(c=>countsFrom(c,category(c))).sort().pop() || "";
}
function slamsOn(calendar, date){
  return calendar.filter(c=>c.date && isSlam(c.event)).map(c=>({id:c.season+"|"+c.event, event:c.event, season:c.season, date:c.date, from:countsFrom(c,"GS")}))
    .filter(s=>s.from<=date && shift(s.from,364)>date);
}
/* the year-end Finals stay until the season after has played its last tour event */
function onList(ev, date, endOf){
  if(ev.from>date) return false;
  if(ev.event!=="ATP Finals") return shift(ev.from,364)>date;
  const y=String(+ev.season+1); if(!endOf.has(y)) return shift(ev.from,378)>date;
  return endOf.get(y)>date;
}
/* what a calendar says about a date, worked out once */
const DATES = new WeakMap();
function datesFor(calendar, date){
  let D=DATES.get(calendar);
  if(!D){ D={endOf:new Map(), slams:new Map()}; DATES.set(calendar,D);
    [...new Set(calendar.map(c=>c.season))].forEach(y=>{ const d=lastTourMonday(calendar,y); if(d && calendar.some(c=>c.season===y && c.event==="ATP Finals")) D.endOf.set(y,d); }); }
  if(!D.slams.has(date)) D.slams.set(date, slamsOn(calendar,date));
  return {endOf:D.endOf, slams:D.slams.get(date)};
}
function list(led, date, calendar, rankAt){
  const {endOf, slams}=datesFor(calendar,date), rows=[];
  led.players.forEach((all,key)=>{
    const l=all.filter(x=>onList(x.ev,date,endOf)); if(!l.length) return;
    /* who had to play: the top 112 on the last list a while before the Slam. For
       them it counts whatever happened; anybody else's result there goes in
       with the others, and one more of those counts. */
    const must=new Map(slams.map(s=>{ const r=rankAt?rankAt(key,shift(s.date,-OPT.lead)):null; return [s.id,{...s, rank:r, must:r!==null && r<=OPT.cut}]; }));
    const isMust=x=>x.ev.cat==="GS" && (must.get(x.ev.id)||{must:true}).must;
    const gs=l.filter(isMust), fin=l.filter(x=>x.ev.event==="ATP Finals"), rest=l.filter(x=>!isMust(x) && x.ev.event!=="ATP Finals").sort((a,b)=>b.pts-a.pts || (a.ev.from<b.ev.from?1:-1));
    const missed=[...must.values()].filter(s=>!l.some(x=>x.ev.id===s.id)).map(s=>({...s, zero:s.must}));
    const n=14+[...must.values()].filter(m=>!m.must).length;
    const counted=[...gs,...fin,...rest.slice(0,n)], spare=rest.slice(n), sum=a=>a.reduce((t,x)=>t+x.pts,0);
    rows.push({key, pts:sum(counted), n, must:isMust, counted, spare, missed, events:l.length+missed.filter(m=>m.zero).length,
      big:sum(l.filter(x=>x.main && (x.ev.cat==="GS"||/^M/.test(x.ev.cat)||x.ev.event==="ATP Finals"))), tops:counted.map(x=>x.pts).sort((a,b)=>b-a)});
  });
  const cmp=(a,b)=>{ if(b.pts!==a.pts) return b.pts-a.pts; if(b.big!==a.big) return b.big-a.big; if(a.events!==b.events) return a.events-b.events;
    for(let i=0;i<Math.max(a.tops.length,b.tops.length);i++){ const d=(b.tops[i]||0)-(a.tops[i]||0); if(d) return d; } return 0; };
  rows.sort((a,b)=>cmp(a,b)||(a.key<b.key?-1:1));
  rows.forEach((r,i)=>{ r.rank = i && !cmp(rows[i-1],r) ? rows[i-1].rank : i+1; });
  return rows;
}

/* ---- differences already looked into ----
   d: tour; ev: the event; say: the reason; kind: "list" (the posted list has
   it differently), "site" (missing or wrong here) or "ask" (not settled).
   pts: what the posted list gave, player by player; every: for everybody
   there; swap: [ours, theirs] for everybody with that many points. */
const EXTRA = [{id:"2026|Rio De Janeiro CH", season:"2026", event:"Rio De Janeiro CH", name:"Rio De Janeiro CH", cat:"C2", date:"2026-12-07", from:"2026-12-14"}];
const NOTES = [
  {d:"Singles", ev:"2026|Rio De Janeiro CH", kind:"site", pts:{"Gallina":100,"Chenhw":75,"Bulker95":45,"AlexandreLagazzi":45,"Crux Squall":22,"Lipsum":22}, say:"Rio De Janeiro CH (week of 7 December) counts on the posted list and isn\u2019t on the site"},
  {d:"Singles", ev:"2026|U.S. Open", kind:"site", pts:{"digor":35,"njnetswill":5}, say:"A U.S. Open first-round match isn\u2019t on the site, most likely digor beating njnetswill"},
  {d:"Singles", ev:"2026|Paris", kind:"site", pts:{"156mphserve":20,"rafagami":13}, say:"The last round of Paris qualifying, 156mphserve v rafagami, isn\u2019t on the site; the points say 156mphserve won"},
  {d:"Singles", ev:"2026|Blumenau", kind:"ask", pts:{"Phiil":22}, say:"Has quarterfinal points (22) from the week of Blumenau, Guanzete and La Paz 2; here Phiil lost in the first round at Blumenau"},
  {d:"Singles", ev:"2026|Indian Wells", kind:"list", pts:{"Taz Warrior":110}, say:"Indian Wells counts as 110, the points of 2025, not 25"},
  {d:"Singles", ev:"2026|Rio de Janeiro", kind:"list", pts:{"Kedi Preto":0}, say:"The 25 points for the R16 in Rio de Janeiro are missing"},
  {d:"Singles", ev:"2026|Rotterdam", kind:"list", pts:{"Zack-Busner":50}, say:"Rotterdam counts as 50, not 40 (R16 as a qualifier)"},
  {d:"Singles", ev:"2026|Miami", kind:"list", pts:{"Chris 84":5}, say:"Still has 5 points from Miami, where he didn\u2019t play in 2026"},
  {d:"Singles", ev:"2026|Rome", kind:"list", pts:{"vjatceslav":25,"scher":25}, say:"Rome counts as 25, not 5: a loss straight after a bye is a first-round loss"},
  {d:"Singles", ev:"2026|Madrid", kind:"list", pts:{"scher":25}, say:"Madrid counts as 25, not 5: a loss straight after a bye is a first-round loss"},
  {d:"Singles", ev:"2026|Istanbul CH", kind:"list", pts:{"Fonseca73":0,"Dupuis2006":10}, say:"Fonseca73\u2019s 10 points from Istanbul CH went to Dupuis2006, who wasn\u2019t in the draw"},
  {d:"Singles", ev:"2026|Beijing", kind:"list", pts:{"alejan_Milos":215}, say:"Beijing counts as 215, not 225 (final as a qualifier)"},
  {d:"Singles", ev:"2026|Bastad", kind:"list", pts:{"Snowwy":200,"sergiopoker6":0,"Murata-BR":0,"rodrigol_87":0}, say:"The 10 points for qualifying at Bastad are missing"},
  {d:"Singles", ev:"2026|Winston-Salem", kind:"list", pts:{"Guga_Rodrigues":25}, say:"The 5 points for reaching the last round of qualifying at Winston-Salem are missing"},
  {d:"Doubles", ev:"2026|ATP Finals", kind:"ask", pts:{"anny":750,"gux":750,"Ertl93":500,"SapfoSakellaridiFan":500}, say:"The posted list has anny/gux winning the ATP Finals; the site has Ertl93/SapfoSakellaridiFan"},
  {d:"Doubles", ev:"2026|Olbia", kind:"list", every:0, say:"The doubles at Olbia CH* doesn\u2019t count for anybody on the posted list"},
  {d:"Doubles", ev:"2026|Jinan", kind:"list", every:0, say:"The doubles at Jinan CH* doesn\u2019t count for anybody on the posted list"},
  {d:"Doubles", ev:"2026|Rio De Janeiro CH", kind:"site", pts:{"kondrashov":100,"andrepeixe":100,"Matty1":75,"Phiil":75,"chenhw":22,"bry17may":22}, say:"Rio De Janeiro CH (week of 7 December) counts on the posted list and isn\u2019t on the site"},
  {d:"Doubles", ev:"2026|Hamburg", kind:"ask", pts:{"Ertl93":135,"SapfoSakellaridiFan":135,"tommyboy0515":75,"Chilenaitor":75}, say:"Hamburg quarterfinal (4\u20134): the posted list has Ertl93/SapfoSakellaridiFan winning, the site Chilenaitor/tommyboy0515"},
  {d:"Doubles", ev:"2026|Nonthaburi CH", kind:"site", pts:{"NDee":75,"nachotuerto":75,"Rugsal25":45,"Filipe XIV":45}, say:"Nonthaburi CH semifinal: the posted list has nachotuerto/NDee winning, and so does the 7\u20130 score; the site has Filipe XIV/Rugsal25"},
  {d:"Doubles", ev:"2026|Marrakech", kind:"list", pts:{"kondrashov":0}, say:"Kondrashov\u2019s 90 points from Marrakech (with digor) went to Hidalgo, on top of the 140 he won in Bucharest that week"},
  {d:"Doubles", ev:"2026|Bucharest", kind:"list", pts:{"Hidalgo":230}, say:"Kondrashov\u2019s 90 points from Marrakech (with digor) went to Hidalgo, on top of the 140 he won in Bucharest that week"},
  {d:"Doubles", ev:"2026|Ilkley CH*", kind:"list", pts:{"Colt th Magnific":0,"vjatceslav":90}, say:"Colt th Magnific\u2019s 90 points from Ilkley CH* (with alejan_Milos) went to vjatceslav"},
  {d:"Doubles", ev:"2026|Dubai", kind:"list", swap:[75,50], say:"The Dubai quarterfinal counts as 50, as at a 250, not 75"},
  {d:"Doubles", ev:"2026|NextGen Finals", kind:"ask", pts:{"McBax":75,"NDee":75}, say:"NextGen Finals: the posted list has three group wins for McBax/NDee, the site two"},
  {d:"Doubles", ev:"2026|Quimper CH*", kind:"ask", pts:{"MIBBR":0,"Alex Baumann":0}, say:"Quimper CH*: the site has Alex Baumann/MIBBR winning a match and no quarterfinal; the posted list gives them nothing"},
  {d:"Doubles", ev:"2026|Winston-Salem", kind:"ask", pts:{"Zack-Busner":25,"danieln1":25,"Joaquin":90,"rjd":90}, say:"Tagged as qualifiers at Winston-Salem, but the posted list gives no points for qualifying (10), and the site has no qualifying win"},
];
/* somebody the posted list leaves out altogether */
const ABSENT = [{d:"Doubles", who:"Rune Rules", kind:"list", say:"Isn\u2019t on the posted list, though he has points from 2026"}];

/* what a player has with some of the notes put in the posted list's way */
function withNotes(all, notes, key, events){
  const l=all.map(x=>({...x}));
  notes.forEach(({n,v})=>{ let x=l.find(x=>x.ev.id===n.ev);
    if(!x){ const ev=events.get(n.ev)||EXTRA.find(e=>e.id===n.ev); if(!ev) return; x={ev, pts:0, why:"", main:true}; l.push(x); }
    x.pts=v; });
  return l;
}
function notesFor(disc, all, key, keyOf){
  const out=[];
  NOTES.forEach(n=>{ if(n.d!==disc) return; const x=all.find(x=>x.ev.id===n.ev);
    if(n.pts){ const name=Object.keys(n.pts).find(k=>keyOf(k)===key); if(name!==undefined) out.push({n, v:n.pts[name]}); }
    else if(x && n.swap){ if(x.pts===n.swap[0]) out.push({n, v:n.swap[1]}); }
    else if(x && x.pts!==n.every) out.push({n, v:n.every}); });
  return out;
}
/* the fewest known reasons that turn our points into the posted ones, or null */
function explain(led, key, posted, date, calendar, rankAt, keyOf){
  const all=led.players.get(key)||[], ns=notesFor(led.disc, all, key, keyOf); if(!ns.length) return null;
  let best=null;
  for(let b=1;b<(1<<ns.length);b++){
    const some=ns.filter((_,i)=>b>>i&1); if(best && some.length>=best.length) continue;
    const r=list({players:new Map([[key,withNotes(all,some,key,led.events)]]), events:led.events, disc:led.disc}, date, calendar, rankAt)[0];
    if(r && r.pts===posted) best=some;
  }
  return best && best.map(x=>x.n);
}
/* the values a result at this kind of event can have */
function values(cat){
  const g=GROUPS[cat], t=TABLE[cat], s=new Set([0]);
  if(g){ for(let k=0;k<4;k++) [0,g.SF,g.SF+g.F].forEach(x=>s.add(k*g.win+x)); return [...s]; }
  ROUNDS.concat("W").forEach(r=>{ if(t[r]) s.add(t[r]); });
  [...s].forEach(x=>{ if(t.Q3) s.add(x+t.Q3); if(t.Q2) s.add(x+t.Q2); });
  return [...s];
}
/* One result that would explain a new gap on every one of these lists
   ([{date, pts}], newest last). Events first counted on "since" come first. */
function suggest(led, key, lists, since, calendar, rankAt, base){
  const all=base||led.players.get(key)||[], out=[];
  const L=lists.slice().reverse();                 // the newest first: it rules most of them out
  const fits=l=>L.every(w=>{ const r=list({players:new Map([[key,l]]), events:led.events, disc:led.disc}, w.date, calendar, rankAt)[0]; return r && r.pts===w.pts; });
  const last=lists[lists.length-1], on=[...led.events.values()].filter(e=>e.from<=last.date && shift(e.from,364)>last.date);
  on.forEach(ev=>{ const x=all.find(x=>x.ev.id===ev.id), fresh=ev.from===since; if(!x && !fresh) return;
    values(ev.cat).forEach(v=>{ if(x ? v===x.pts : !v) return;
      const l=x ? all.map(y=>y===x?{...y,pts:v}:y) : [...all,{ev,pts:v,why:"",main:true}];
      if(fits(l)) out.push({ev, had:x?x.pts:null, v, fresh}); }); });
  return out.sort((a,b)=>b.fresh-a.fresh || (a.had===null)-(b.had===null) || (a.ev.from<b.ev.from?1:-1));
}

return {NOTES, ABSENT, EXTRA, explain, suggest, notesFor, withNotes, OPT, list, slamsOn, onList, lastTourMonday, TABLE, GRADE, FROM, GROUPS, SLAMS, isSlam, category, countsFrom, shift, earned, ledger};
})();
if(typeof module!=="undefined") module.exports=TTRank;

/* ==================================================================
   THE DESK'S TAB: "Our rankings"
   Our list for a Monday beside the posted one, the reasons they differ,
   and what anybody's points are made of. Nothing is saved or published.
   ================================================================== */
if(typeof document!=="undefined" && typeof EDIT!=="undefined" && EDIT) (()=>{
const mount=document.getElementById("oursMount"); if(!mount) return;
const st={disc:"Singles", date:"", player:"", all:false, q:""};
const FIRST="2026-01-05";                        // the first list whose 52 weeks have full results
const mk=(tag,cls,txt)=>{ const x=document.createElement(tag); if(cls) x.className=cls; if(txt!=null) x.textContent=txt; return x; };
const btn=(txt,go,cls)=>{ const b=mk("button",cls==null?"linkish":cls,txt); b.type="button"; b.addEventListener("click",go); return b; };
const day=s=>new Date(s+"T12:00:00").toLocaleDateString("en-GB",{day:"numeric",month:"long",year:"numeric"});
const plus=n=>(n>0?"+":n<0?"\u2212":"")+Math.abs(n).toLocaleString("en-US");
const num=n=>n.toLocaleString("en-US");

document.head.appendChild(mk("style",null,`
.or-bar{display:flex;flex-wrap:wrap;gap:8px;align-items:center;margin:0 0 14px}
.or-bar select,.or-bar input{width:auto;flex:0 1 260px;background:var(--panel);color:var(--line);border:1px solid var(--rule-strong);font:inherit;font-size:14px;padding:8px 10px;min-height:40px;max-width:100%}
.or-bar .subnav{margin:0}
.or-sum{font-size:15px;margin:0 0 4px}.or-sum b{color:var(--ball)}
.or-note{color:var(--slate);font-size:13px;margin:0 0 16px;max-width:76ch}
.or-h{font-family:"Barlow Condensed",sans-serif;font-weight:700;font-size:21px;text-transform:uppercase;margin:24px 0 10px}
.or-r{border-top:1px solid var(--rule);padding:11px 0}
.or-r p{margin:0 0 7px;max-width:84ch}
.or-tag{font-family:"IBM Plex Mono",monospace;font-size:10px;letter-spacing:.08em;text-transform:uppercase;border:1px solid var(--rule-strong);color:var(--slate);padding:1px 6px;margin-right:8px;white-space:nowrap}
.or-tag.site{color:var(--ball2);border-color:var(--ball2)}.or-tag.ask{color:var(--warn);border-color:var(--warn)}.or-tag.new{color:#0B1620;background:var(--warn);border-color:var(--warn)}
.or-chips{display:flex;flex-wrap:wrap;gap:6px}
.or-chips button{background:var(--panel);border:1px solid var(--rule);color:var(--line);font:inherit;font-size:13px;padding:6px 9px;cursor:pointer;min-height:34px}
.or-chips button:hover{border-color:var(--ball)}
.or-chips i{font-style:normal;font-family:"IBM Plex Mono",monospace;font-size:12px;color:var(--slate);margin-left:7px}
.or-card{background:var(--panel);border:1px solid var(--rule-strong);padding:15px 16px;margin:0 0 18px;scroll-margin-top:12px}
.or-card h3{font-family:"Barlow Condensed",sans-serif;font-size:24px;line-height:1.1;margin:0 0 4px}
.or-card .x{float:right}
.or-ev{list-style:none;margin:6px 0 20px;padding:0}
.or-ev li{display:grid;grid-template-columns:58px 1fr;gap:10px;padding:5px 0;border-top:1px solid var(--rule);font-size:13.5px}
.or-ev li>b{font-family:"IBM Plex Mono",monospace;font-weight:500;text-align:right}
.or-ev small{color:var(--slate);display:block}
.or-cols{display:grid;grid-template-columns:1fr 1fr;gap:26px}
@media(max-width:800px){.or-cols{grid-template-columns:1fr;gap:4px}}
.or-t td,.or-t th{padding:7px 8px;text-align:right}
.or-t th:nth-child(2),.or-t td:nth-child(2){text-align:left}
.or-t .gap{color:var(--warn)}
@media(max-width:560px){.or-t .opt{display:none}.or-t td,.or-t th{padding:7px 5px}}
`));

/* ---- the site's matches as the rows the calculator reads ---- */
let BUILT=null;
function build(){
  const stamp=[MATCHES.length, WEEKS.length, CALENDAR.length, ALIAS.size, MATCH_DIRTY.size].join("|");
  if(BUILT && BUILT.stamp===stamp && Date.now()-BUILT.at<4000) return BUILT;
  const keys=(s,d)=>(d==="Doubles"?String(s).split("/"):[String(s)]).filter(x=>!isByeName(x)).map(keyOf);
  const rows=MATCHES.filter(m=>+m.season>=2025).map(m=>({season:String(m.season), event:m.event, disc:m.disc, stage:m.stage, round:m.round,
    w:keys(m.winner,m.disc), l:keys(m.loser,m.disc), wSeed:m.winnerSeed, lSeed:m.loserSeed, bye:!!m.isBye, dead:m.method==="dead match"}));
  const cal=CALENDAR.filter(c=>+c.season>=2025 && c.date).map(c=>({...c, season:String(c.season), event:c.event||c.name}));
  const led={}, posted={};
  ["Singles","Doubles"].forEach(d=>{ led[d]=TTRank.ledger(rows, cal, d);
    posted[d]=tourWeeks(d).filter(w=>w.date).map(w=>({date:isoOf(w.date), w})).sort((a,b)=>a.date<b.date?-1:1); });
  const rankAt=d=>(key,date)=>{ let h=null; for(const p of posted[d]){ if(p.date>date) break; h=p.w; } const r=h && h.list.find(r=>keyOf(r.name)===key); return r?r.rank:null; };
  return BUILT={stamp, at:Date.now(), cal, led, posted, rankAt:{Singles:memo(rankAt("Singles")), Doubles:memo(rankAt("Doubles"))}};
}
function memo(f){ const M=new Map(); return (k,d)=>{ const id=k+"|"+d; if(!M.has(id)) M.set(id,f(k,d)); return M.get(id); }; }

function compare(B, disc, date){
  const p=B.posted[disc].find(x=>x.date===date), led=B.led[disc], at=B.rankAt[disc];
  const mine=TTRank.list(led, date, B.cal, at), by=new Map(mine.map(r=>[r.key,r])), rows=[], seen=new Set();
  if(p) p.w.list.forEach(r=>{ const key=keyOf(r.name), m=by.get(key), pts=m?m.pts:0; seen.add(key);
    rows.push({key, name:canonName(r.name), rank:r.rank, pts:+r.points, m, gap:+r.points-pts}); });
  const off=rows.filter(r=>r.gap).map(r=>({...r, why:TTRank.explain(led, r.key, r.pts, date, B.cal, at, keyOf)}));
  const left=p ? mine.filter(m=>m.pts && !seen.has(m.key)) : [];
  return {p, mine, by, rows, off, left};
}

/* a gap nobody has looked into: when it began, what changed then, and which single result would explain it */
function trace(B, disc, date, r){
  const L=B.posted[disc].filter(x=>x.date<=date && x.date>=FIRST), led=B.led[disc], at=B.rankAt[disc];
  const one={players:new Map([[r.key,led.players.get(r.key)||[]]]), events:led.events, disc}, get=d=>TTRank.list(one,d,B.cal,at)[0];
  /* with the known reasons that hold on that list taken out, only what's new is left */
  const gap=x=>{ const h=x.w.list.find(y=>keyOf(y.name)===r.key); if(!h) return null; const m=get(x.date), g=+h.points-(m?m.pts:0);
    return !g || TTRank.explain(led,r.key,+h.points,x.date,B.cal,at,keyOf) ? 0 : g; };
  let i=L.length-1; const now=gap(L[i]); while(i>0 && gap(L[i-1])===now) i--;
  const since=L[i].date, a=i?get(L[i-1].date):null, b=get(since), ids=x=>new Set(x?[...x.counted,...x.spare].map(e=>e.ev.id):[]);
  const A=ids(a), C=ids(b), say=e=>`${e.ev.name}${e.ev.season===since.slice(0,4)?"":" "+e.ev.season} ${e.pts}`;
  const came=b?[...b.counted,...b.spare].filter(e=>!A.has(e.ev.id)).map(say):[], went=a?[...a.counted,...a.spare].filter(e=>!C.has(e.ev.id)).map(say):[];
  const lists=L.slice(Math.max(i,L.length-8)).map(x=>({date:x.date, pts:+(x.w.list.find(y=>keyOf(y.name)===r.key)||{}).points}));
  const known=TTRank.notesFor(disc, led.players.get(r.key)||[], r.key, keyOf);
  const base=TTRank.withNotes(led.players.get(r.key)||[], [], r.key, led.events);
  let s=TTRank.suggest(led, r.key, lists, since, B.cal, at, base);
  if(!s.length && known.length) s=TTRank.suggest(led, r.key, lists, since, B.cal, at, TTRank.withNotes(led.players.get(r.key)||[], known, r.key, led.events));
  return {since, first:!i, came, went, fit:s};
}

/* ---- drawing it ---- */
function head(B){
  const bar=mk("div","or-bar"), seg=mk("div","subnav");
  ["Singles","Doubles"].forEach(d=>{ const b=btn(d,()=>{ st.disc=d; st.player=""; draw(); },""); b.setAttribute("aria-pressed",String(st.disc===d)); seg.appendChild(b); });
  const sel=mk("select"); sel.setAttribute("aria-label","List");
  dates(B).slice().reverse().forEach(d=>{ const o=mk("option",null,day(d)+(B.posted[st.disc].some(p=>p.date===d)?"":" (not posted yet)")); o.value=d; o.selected=d===st.date; sel.appendChild(o); });
  sel.addEventListener("change",()=>{ st.date=sel.value; draw(); });
  const inp=mk("input"), dl=mk("datalist"); dl.id="oursNames"; inp.setAttribute("list","oursNames"); inp.placeholder="Look up a player\u2019s points"; inp.setAttribute("aria-label",inp.placeholder);
  [...B.led[st.disc].players.keys()].map(canonName).sort((a,b)=>a.toLowerCase().localeCompare(b.toLowerCase())).forEach(n=>{ const o=mk("option"); o.value=n; dl.appendChild(o); });
  inp.addEventListener("change",()=>{ const k=keyOf(inp.value.trim()); if(B.led[st.disc].players.has(k)) open(k); });
  bar.append(seg, sel, inp, dl); return bar;
}
function dates(B){
  const l=B.posted[st.disc].map(p=>p.date).filter(d=>d>=FIRST), last=l[l.length-1]||FIRST;
  return [...l, TTRank.shift(last,7), TTRank.shift(last,14)];
}
function open(key){ st.player=key; draw(); const c=mount.querySelector(".or-card"); if(c) c.scrollIntoView({block:"start",behavior:"smooth"}); }
function chip(r, extra){ const b=btn(r.name,()=>open(r.key),""); if(r.gap!=null) b.appendChild(mk("i",null,plus(r.gap)+(extra||""))); return b; }

function card(B, C){
  const m=C.by.get(st.player), r=C.rows.find(x=>x.key===st.player), name=canonName(st.player), box=mk("div","or-card");
  box.append(btn("Close",()=>{ st.player=""; draw(); },"linkish x"), mk("h3",null,name));
  if(!m){ box.appendChild(mk("p","or-note","No results that count on this list.")); return box; }
  box.appendChild(mk("p","or-sum",`Ours: ${num(m.pts)} points, #${m.rank}.` + (r ? ` Posted: ${num(r.pts)}, #${r.rank}.`+(r.gap?` Gap ${plus(r.gap)}.`:"") : C.p ? " Not on the posted list." : "")));
  const off=C.off.find(x=>x.key===st.player); if(off && off.why) off.why.forEach(n=>box.appendChild(mk("p","or-note",n.say+".")));
  const slams=m.counted.filter(m.must), fin=m.counted.filter(x=>x.ev.event==="ATP Finals"), rest=m.counted.filter(x=>!m.must(x) && !fin.includes(x));
  const list=(title,l,none)=>{ const d=mk("div"); d.appendChild(mk("h2","blockhead",title)); const u=mk("ul","or-ev");
    l.forEach(x=>{ const li=mk("li"), t=mk("span"); t.append(btn(x.ev.name+" "+x.ev.season,()=>showEvent(x.ev.event,x.ev.season,st.disc))); const w=words(x); if(w) t.appendChild(mk("small",null,w)); li.append(mk("b",null,num(x.pts)),t); u.appendChild(li); });
    if(!l.length) d.appendChild(mk("p","or-note",none||"None.")); else d.appendChild(u); return d; };
  const cols=mk("div","or-cols"), left=mk("div"), right=mk("div");
  const zero=m.missed.filter(x=>x.zero), no=m.missed.filter(x=>!x.zero);
  left.append(list("Has to count", slams, "No Grand Slam that has to count."));
  if(zero.length) left.appendChild(mk("p","or-note",`Missed, so 0: ${zero.map(x=>`${x.event} ${x.season} (ranked #${x.rank} two weeks before)`).join(", ")}.`));
  if(fin.length) left.append(list("On top of those", fin));
  left.append(list(`Best ${m.n} others${m.n>14?` (${m.n-14} more for Grand Slams they weren\u2019t ranked high enough for)`:""}`, rest));
  right.append(list("Doesn\u2019t count", m.spare));
  cols.append(left,right); box.appendChild(cols);
  box.appendChild(btn("Player page",()=>showPlayer(name, st.disc)));
  return box;
}
/* "R16 + qualified" as the site would put it */
function words(x){ const s=String(x.why||"").split(" + ").map(w=>({W:"Won it",F:"Final",SF:"Semifinal",QF:"Quarterfinal"}[w]||w)).join(", "); return s.charAt(0).toUpperCase()+s.slice(1); }

function reasons(B, C){
  const box=mk("div"), G=new Map();
  C.off.forEach(r=>(r.why||[]).forEach(n=>{ if(!G.has(n.say)) G.set(n.say,{n,l:[]}); const g=G.get(n.say); if(!g.l.some(x=>x.key===r.key)) g.l.push(r); }));
  const fresh=C.off.filter(r=>!r.why);
  if(fresh.length){
    box.appendChild(mk("h2","or-h","Not looked into yet"));
    fresh.sort((a,b)=>Math.abs(b.gap)-Math.abs(a.gap)).forEach(r=>{
      const d=mk("div","or-r"), p=mk("p"), t=trace(B, st.disc, st.date, r); p.append(mk("span","or-tag new","new"));
      p.append(t.first ? "There on every list shown here." : `Began on the ${day(t.since)} list.`);
      /* a result from the week it began is worth naming; a long list of others isn't */
      const near=t.fit.filter(s=>s.fresh), say=(near.length?near:t.fit.length<=4?t.fit:[]).slice(0,4);
      const f=say.map(s=>`${s.ev.name} ${s.ev.season} counted as ${s.v}${s.had===null?" (not in it here)":`, not ${s.had}`}`);
      if(f.length) p.append(" It would fit with "+f.join(", or ")+".");
      const moved=[t.came.length?"In that week: "+t.came.join(", ")+".":"", t.went.length?"Out: "+t.went.join(", ")+".":""].filter(Boolean).join(" ");
      d.appendChild(p); if(moved && !t.first) d.appendChild(mk("p","or-note",moved));
      const c=mk("div","or-chips"); c.appendChild(chip(r)); d.appendChild(c); box.appendChild(d); });
  }
  if(G.size || C.left.length){
    box.appendChild(mk("h2","or-h","Known reasons"));
    const order={ask:0,site:1,list:2}, tag={ask:"To settle",site:"Missing or wrong here",list:"Posted list"};
    [...G.values()].sort((a,b)=>order[a.n.kind]-order[b.n.kind] || Math.max(...b.l.map(x=>Math.abs(x.gap)))-Math.max(...a.l.map(x=>Math.abs(x.gap)))).forEach(({n,l})=>{
      const d=mk("div","or-r"), p=mk("p"); p.append(mk("span","or-tag "+n.kind,tag[n.kind]), n.say+"."); const c=mk("div","or-chips");
      l.sort((a,b)=>Math.abs(b.gap)-Math.abs(a.gap)).forEach(r=>c.appendChild(chip(r, r.why.length>1?" *":""))); d.append(p,c); box.appendChild(d); });
    C.left.forEach(m=>{ const n=TTRank.ABSENT.find(a=>a.d===st.disc && keyOf(a.who)===m.key), d=mk("div","or-r"), p=mk("p");
      p.append(mk("span","or-tag"+(n?"":" new"),n?tag[n.kind]:"new"), (n?n.say:"Isn\u2019t on the posted list")+"."); const c=mk("div","or-chips"); c.appendChild(chip({name:canonName(m.key),key:m.key,gap:-m.pts})); d.append(p,c); box.appendChild(d); });
    if([...G.values()].some(g=>g.l.some(r=>r.why.length>1))) box.appendChild(mk("p","or-note","* More than one reason; the gap is for all of them together."));
  }
  return box;
}

function table(B, C){
  const box=mk("div"), prev=B.posted[st.disc].filter(p=>p.date<st.date).pop(), was=new Map(prev?prev.w.list.map(r=>[keyOf(r.name),r.rank]):[]), pos=new Map(C.rows.map(r=>[r.key,r]));
  const l=C.mine.filter(m=>m.pts), bar=mk("div","or-bar");
  box.appendChild(mk("h2","or-h","The list we\u2019d make"));
  const text=()=>[`${st.disc} rankings, ${day(st.date)}`,"",...l.map(m=>`${m.rank} (${was.get(m.key)||"NR"}) ${canonName(m.key)} (${canonCountry(m.key)||"XXX"}) ..... ${m.pts} ..... ${m.events}`)].join("\n");
  const cp=btn("Copy the list",()=>{ const done=copyText(text()); Promise.resolve(done).then(()=>{ cp.textContent="Copied"; setTimeout(()=>{ cp.textContent="Copy the list"; },1600); }); });
  bar.appendChild(cp); box.appendChild(bar);
  const t=mk("table","or-t"), h=mk("tr"); [["#"],["Player"],["Points"],["Events","opt"],["Before","opt"],...(C.p?[["Posted"],["Gap"]]:[])].forEach(([x,c])=>h.appendChild(mk("th",c||"",x))); const th=mk("thead"), tb=mk("tbody"); th.appendChild(h);
  (st.all?l:l.slice(0,25)).forEach(m=>{ const tr=mk("tr"), r=pos.get(m.key), n=mk("td"); n.append(btn(canonName(m.key),()=>open(m.key))," ",mk("small",null,canonCountry(m.key)||"")); n.lastChild.style.color="var(--slate)";
    tr.append(mk("td",null,m.rank),n,mk("td",null,num(m.pts)),mk("td","opt",m.events),mk("td","opt",was.get(m.key)||"NR"));
    if(C.p) tr.append(mk("td",null,r?"#"+r.rank:"\u2014"),mk("td","gap",r?(r.gap?plus(r.gap):""):plus(-m.pts))); tb.appendChild(tr); });
  t.append(th,tb); box.appendChild(t);
  if(l.length>25) box.appendChild(btn(st.all?"Show the top 25":`Show all ${l.length}`,()=>{ st.all=!st.all; draw(); }));
  return box;
}

function draw(){
  mount.textContent="";
  if(LOADING || OLDER || !MATCHES.some(m=>+m.season>=2025)){ mount.appendChild(mk("p","or-note","Loading the results\u2026")); setTimeout(()=>{ if(showing()) draw(); },700); return; }
  const B=build(), all=dates(B); if(!all.includes(st.date)) st.date=B.posted[st.disc].map(p=>p.date).filter(d=>d>=FIRST).pop()||all[0];
  const C=compare(B, st.disc, st.date), known=C.off.filter(r=>r.why).length, fresh=C.off.length-known;
  mount.appendChild(head(B));
  const s=mk("p","or-sum");
  if(C.p){ s.append(mk("b",null,`${C.rows.length-C.off.length} of ${C.rows.length}`)," have the same points. ",
    C.off.length ? `${C.off.length} differ: ${known} for a known reason, ` : "", C.off.length ? mk("b",null,`${fresh} new`) : "", C.off.length ? "." : ""); }
  else s.append("Not posted yet: this is the list as it would be with the results on the site.");
  mount.append(s, mk("p","or-note",C.p ? "The gap is the posted points minus ours. Tap a name to see what counts." : "Paste the posted list on Add data when it\u2019s out, then come back here to compare."));
  if(st.player) mount.appendChild(card(B,C));
  if(C.p) mount.appendChild(reasons(B,C));
  mount.appendChild(table(B,C));
}
const view=document.getElementById("v-ours"), showing=()=>view.classList.contains("on");
new MutationObserver(()=>{ if(showing()) draw(); }).observe(view,{attributes:true,attributeFilter:["class"]});
if(showing()) draw();
window.TTOurs={draw, st};
})();

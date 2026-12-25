
"use strict";

/* ==================================================================
   ROUNDS
   Main draw and qualifying are separate ladders. Within each, a lower
   level means closer to the end of that ladder.
   ================================================================== */
const MAIN_LEVELS = {"F":0,"FINAL":0,"FINALS":0,"SF":1,"SEMIFINAL":1,"SEMIFINALS":1,
  "QF":2,"QUARTERFINAL":2,"QUARTERFINALS":2,
  "R16":3,"R32":4,"R64":5,"R128":6,"R256":7,"R512":8};
const QUAL_LEVELS = {"QFR":0,"FQR":0,"QF R":0,"QR3":1,"QR2":2,"QR1":3};
const MAIN_LABEL = {0:"F",1:"SF",2:"QF",3:"R16",4:"R32",5:"R64",6:"R128",7:"R256",8:"R512"};
const QUAL_LABEL = {0:"QFR",1:"QR3",2:"QR2",3:"QR1"};

/* Round headers come in two shapes: the long form "Singles R32 Results" and
   the bare form "R32" used in the draw threads. The discipline is optional in
   the bare form and falls back to the one chosen on the Add data tab. */
/* Round headings are written half a dozen ways across the draw threads:
     R32                      Singles R32 Results
     Singles - QF Round[/B]   Doubles - Round 3
     Singles Qualifying Round 2 Draw
   Rather than one regex per shape, the line is peeled apart in order:
   BBCode, discipline, a qualifying marker, then the round itself. */
function parseHeaderLine(line){
  let t = String(line).replace(/\[\/?[A-Za-z]+\]/g, "").trim();
  if(!t || t.length>60) return null;

  /* The discipline leads in some threads and trails in others \u2014 "Singles - QF
     Round" against "QFR Singles" \u2014 so it's taken from wherever it appears. */
  let disc = null;
  const dm = t.match(/\b(singles|doubles)\b/i);
  if(dm){
    disc = dm[1][0].toUpperCase()+dm[1].slice(1).toLowerCase();
    t = (t.slice(0,dm.index)+" "+t.slice(dm.index+dm[0].length)).trim();
  }

  let qual = false;
  const qm = t.match(/\b(qualifying|qualifier|qualifiers|qual)\b/i);
  if(qm){ qual = true; t = (t.slice(0,qm.index)+" "+t.slice(qm.index+qm[0].length)).trim(); }

  t = t.replace(/\b(round|results?|draw)\b/gi, " ").replace(/\s+/g," ");
  t = t.replace(/^[\s\-\u2013\u2014:]+|[\s\-\u2013\u2014:]+$/g, "").trim();

  if(!t) return disc ? {disc, banner:true} : null;

  /* Rounds are sometimes spelled out rather than abbreviated. */
  const WORDS={final:"F", finals:"F", semi:"SF", semis:"SF", semifinal:"SF",
    semifinals:"SF", "semi-final":"SF", "semi-finals":"SF", quarter:"QF",
    quarters:"QF", quarterfinal:"QF", quarterfinals:"QF",
    "quarter-final":"QF", "quarter-finals":"QF"};
  let w=WORDS[t.toLowerCase()];

  /* Eighteen years of hand-typed headings means "Quaterfinals", "Semi Finals"
     and "Quarter-Final" all turn up. Anything ending in "final" is split into
     its prefix and matched loosely, so a slip of one or two letters still
     lands on the right round instead of falling through to guesswork. */
  if(!w){
    const flat = t.toLowerCase().replace(/[^a-z]/g, "");
    const fm = flat.match(/^(.*?)fin(?:al)?s?$/);
    if(fm){
      const pre = fm[1];
      const near = (a,b,tol)=>{
        if(Math.abs(a.length-b.length)>tol) return false;
        let prev=[...Array(b.length+1).keys()];
        for(let i=1;i<=a.length;i++){
          const cur=[i];
          for(let j=1;j<=b.length;j++)
            cur.push(Math.min(prev[j]+1, cur[j-1]+1, prev[j-1]+(a[i-1]!==b[j-1]?1:0)));
          prev=cur;
        }
        return prev[b.length]<=tol;
      };
      if(!pre)                        w="F";
      else if(near(pre,"semi",1))     w="SF";
      else if(near(pre,"quarter",2))  w="QF";   // quater, quartre, qarter
    }
  }

  if(w){
    /* A qualifying draw has its own final, so "Qualifying Final Round" means
       the last qualifying round, not the tournament final. */
    if(qual){
      const asQual={F:"QFR", SF:"QR2", QF:"QR1"}[w];
      return {disc, qual, label:asQual||w};
    }
    return {disc, qual, label:w};
  }

  /* "R16" and "R32" name the size of the round \u2014 the last sixteen, the last
     thirty-two \u2014 but "R1" and "R2" mean round one and round two. A draw size is
     a power of two and at least sixteen; anything smaller is a round number,
     resolved from its position like "Round 1" is. */
  const rnum = t.match(/^R(\d{1,3})$/i);
  if(rnum){
    const v=+rnum[1];
    const isDrawSize = v>=16 && (v & (v-1))===0;
    return isDrawSize ? {disc, qual, label:"R"+v} : {disc, qual, numbered:v};
  }

  if(/^(F|SF|QF|QFR|FQR|QR\d)$/i.test(t))
    return {disc, qual, label:t.toUpperCase()};

  /* "Round of 16" and "Last 32" give the size of the round rather than its
     position, which is the R-number directly. Stripping the word "round"
     earlier leaves "of 16" behind, so it's matched here. */
  const sized = t.match(/^(?:of|last)\s*(\d{1,3})$/i);
  if(sized) return {disc, qual, label:"R"+sized[1]};

  const num = t.match(/^(?:round\s*)?(\d{1,2})$/i);
  if(num) return {disc, qual, numbered:+num[1]};

  return null;
}
/* The tag is written "#SRs:" in main-draw posts and "#SR:" in some qualifying
   ones, so the "s" is optional. */
/* Eighteen years of threads have written this line several ways: "|" or a
   lowercase "l" between score and players, "vs" with or without a full stop,
   and the tiebreak as "#SRs:", "#SR:", "SR:" or bare "SR", sometimes after a
   dash, with its pair joined by "-" or ":". */
const MATCH_RE  = /^\s*(\d+)\s*:\s*(\d+)\s*[|lI\u2502]\s*(.+?)\s+vs\.?\s+(.+?)\s*[-,\u2013]?\s*#?SRs?\s*:?\s*(\d+)\s*[-:]\s*(\d+)\s*(.*)$/i;
const SETS_RE   = /Sets to the winner:\s*(\d+)-(\d+)/i;

/* ==================================================================
   PLAYER REGISTRY
   One entry per real person, keyed case-insensitively. Holds every
   spelling and country code ever seen so slips surface instead of
   silently creating a second player.
   ================================================================== */
const REG = new Map();   // key -> {key, names:Counter, countries:Counter, name, country, pinned}

/* Entry-status seeds carry a number in the source (Q1, LL1, ALT2) that says
   which qualifier or alternate slot was used. That distinction isn't wanted,
   so they all collapse to the plain status. ATL is folded into ALT as a typo.
   Ordinary numeric seeds are left exactly as they are. */
function normSeed(v){
  const t = String(v ?? "").trim();
  if(!t) return "";
  if(/^Q\s*\d*$/i.test(t))        return "Q";
  if(/^LL\s*\d*$/i.test(t))       return "LL";
  if(/^(ALT|ATL)\s*\d*$/i.test(t)) return "ALT";
  if(/^SE\s*\d*$/i.test(t))       return "SE";
  if(/^WC\s*\d*$/i.test(t))       return "WC";
  return t;
}

/* ------------------------------------------------------------------
   ALIASES
   When a player changes username, one key is pointed at another so both
   spellings feed a single record. Every identity lookup runs through
   keyOf, so aliasing here reaches matches, teams and rankings alike.
   ------------------------------------------------------------------ */
const ALIAS = new Map();          // old key -> current key

/* "lucian_iasi" and "lucian iasi" are the same person typed two ways, which
   happens constantly in these posts. Treating the underscore as a space keeps
   them as one player instead of quietly splitting a record in two. */
/* Underscores count as spaces, and the result is trimmed after that swap, not
   before. Trimming first left "_AA_" keyed as " aa ", which a saved key then
   lost on the next load, so pins and merges for such names quietly vanished. */
/* Worked out once per spelling: a full archive asks for the same few thousand
   names millions of times. */
const RAWKEYS = new Map();
function rawKey(n){
  let k=RAWKEYS.get(n);
  if(k===undefined){
    k=String(n).toLowerCase().replace(/_/g," ").replace(/\s+/g," ").trim();
    RAWKEYS.set(n,k);
  }
  return k;
}
function keyOf(n){
  let k = rawKey(n), guard = 0;
  while(ALIAS.has(k) && guard++ < 20) k = ALIAS.get(k);   // guard stops a cycle
  return k;
}
const teamKeyOf = t => String(t).split("/").map(p=>keyOf(p)).sort().join(" / ");

function bump(counter, val){ if(val!=null && val!=="") counter[val]=(counter[val]||0)+1; }
/* Most frequent value wins. On a tie, fall back to alphabetical order so the
   answer never depends on which source happened to be read first — otherwise
   saving and reloading could silently flip a name or a country code. */
function topOf(counter){
  const keys = Object.keys(counter);
  if(!keys.length) return null;
  keys.sort((a,b) => (counter[b]-counter[a]) || a.localeCompare(b));
  return keys[0];
}

/* "Bye", "BYE", "Bye (no match)" and the like are an empty line in a draw,
   not a player. A doubles side counts only when both names are byes. */
const isByeName = n => /^bye\b/i.test(String(n||"").trim());
const isByeSide = s => String(s||"").split("/").every(isByeName);
const playedCount = () => MATCHES.reduce((n,m)=>n+(m.isBye?0:1),0);

function seePlayer(name, country){
  if(!name || isByeName(name)) return null;
  const k = keyOf(name);
  let e = REG.get(k);
  if(!e){ e = {key:k, names:{}, countries:{}, name:name, country:country||"", pinned:false}; REG.set(k,e); }
  bump(e.names, name);
  bump(e.countries, country);
  if(!e.pinned){
    e.name = topOf(e.names) || name;
    e.country = topOf(e.countries) || "";
  }
  return e;
}
const canonName    = n => (REG.get(keyOf(n))||{}).name    ?? n;
const canonCountry = n => (REG.get(keyOf(n))||{}).country ?? "";

/* A team's display name uses each partner's canonical spelling,
   in a stable alphabetical order so the same pair always reads the same. */
function canonTeam(team){
  return String(team).split("/").map(p=>canonName(p.trim()))
    .sort((a,b)=>a.toLowerCase().localeCompare(b.toLowerCase())).join("/");
}

/* ==================================================================
   DRAW PARSER
   ================================================================== */
function parseSide(token){
  token = String(token).trim();
  if(/^bye(\s*\/\s*bye)*$/i.test(token)) return {bye:true, seed:"", name:"BYE", country:""};

  let seed="";
  const s = token.match(/^\(([^()]*)\)\s+/);
  if(s){ seed = normSeed(s[1]); token = token.slice(s[0].length).trim(); }

  /* Some threads write "Anny (BLR) (1)" rather than "(1) Anny (BLR)". A closing
     bracket that reads like a seed rather than a country is taken as one,
     leaving the bracket before it as the country. */
  if(!seed){
    const tail = token.match(/\(([^()]*)\)\s*$/);
    if(tail && /^(\d{1,3}|Q\d*|LL\d*|ALT\d*|ATL\d*|SE\d*|WC\d*)$/i.test(tail[1].trim())){
      seed = normSeed(tail[1]);
      token = token.slice(0, tail.index).trim();
    }
  }

  /* Doubles sides are written two ways: "A/B (X/Y)" with the countries grouped
     at the end, and "A (X)/B (Y)" with one per player. Reading only the trailing
     bracket turns the second form into a player literally called
     "alwaysfan (ESP)/^Bibi^", which then counts as a separate team. */
  if(token.includes("/")){
    const parts = token.split("/").map(x=>x.trim());
    if(parts.length>1 && parts.every(x=>/\([^()]*\)$/.test(x))){
      return {bye:false, seed,
        name: parts.map(x=>x.replace(/\s*\([^()]*\)$/,"").trim()).join("/"),
        country: parts.map(x=>x.match(/\(([^()]*)\)$/)[1].trim()).join("/")};
    }
  }

  let country="";
  const c = token.match(/\(([^()]*)\)\s*$/);
  /* "CAN /BRA" turns up often enough to be worth tidying here */
  if(c){ country = c[1].split("/").map(x=>x.trim()).join("/"); token = token.slice(0,c.index).trim(); }
  return {bye:false, seed, name:token, country};
}

/* Identity used to follow a side from one round into the next. */
function sideKey(side, isDoubles){
  if(side.bye) return null;
  return isDoubles ? teamKeyOf(side.name) : keyOf(side.name);
}

/* A banner line like "DOUBLES DRAW AND RESULTS" switches discipline partway
   through a paste. "Results" or "draw" has to appear too, so an ordinary
   sentence mentioning doubles doesn't flip it. */
const DISC_BANNER_RE = /^\W*(singles|doubles)\b(?=.*\b(draw|results?)\b)/i;

/* Round labels are unambiguous about which ladder they belong to: QR1..QR3 and
   QFR are qualifying, everything else is main draw. So a post holding all four
   sections needs no dropdowns at all. */
function roundInfo(label, forcedStage){
  const lbl=String(label).toUpperCase();
  if(forcedStage==="Qualifying"){
    const l=QUAL_LEVELS[lbl];
    return l===undefined ? null : {stage:"Qualifying", level:l, name:QUAL_LABEL[l]};
  }
  if(forcedStage==="Main"){
    const l=MAIN_LEVELS[lbl];
    return l===undefined ? null : {stage:"Main", level:l, name:MAIN_LABEL[l]};
  }
  if(QUAL_LEVELS[lbl]!==undefined)
    return {stage:"Qualifying", level:QUAL_LEVELS[lbl], name:QUAL_LABEL[QUAL_LEVELS[lbl]]};
  if(MAIN_LEVELS[lbl]!==undefined)
    return {stage:"Main", level:MAIN_LEVELS[lbl], name:MAIN_LABEL[MAIN_LEVELS[lbl]]};
  return null;
}

function parseDraw(text, forcedStage, defaultDisc){
  defaultDisc = defaultDisc || "Singles";
  const groups = [], bad = [], unknownRounds = [];
  let cur = null, disc = defaultDisc;

  const orphan=[]; let blankRun=0;
  /* Long lines wrap in the forum and leave the tiebreak stranded below. Joining
     those back on is simpler than teaching every rule about it. */
  const joined=[];
  String(text).split(/\r?\n/).forEach(l=>{
    const prev=joined[joined.length-1];
    if(prev && /^\s*[-,]?\s*#?SRs?\s*:?\s*\d/i.test(l) && /\bvs\.?\s/i.test(prev)
       && !/#?SRs?\s*:?\s*\d+\s*[-:]\s*\d/i.test(prev)){
      joined[joined.length-1] = prev + " " + l.trim();
      return;
    }
    joined.push(l);
  });

  for(const raw of joined){
    const line = raw.trim();
    if(!line){ blankRun++; continue; }

    const h = parseHeaderLine(line);
    if(h && h.banner){ disc = h.disc; cur = null; continue; }
    if(h){
      if(h.disc) disc = h.disc;
      const stage = forcedStage || (h.qual ? "Qualifying" : null);
      if(h.numbered!==undefined){
        cur = {disc, stage, numbered:h.numbered, qual:!!h.qual, matches:[]};
        groups.push(cur); continue;
      }
      const info = roundInfo(h.label, stage || (h.qual ? "Qualifying" : ""));
      if(!info){ unknownRounds.push(h.label); cur = null; continue; }
      cur = {disc, stage:info.stage, level:info.level, round:info.name, matches:[]};
      groups.push(cur); continue;
    }

    const banner = line.match(DISC_BANNER_RE);
    if(banner){ disc = banner[1][0].toUpperCase()+banner[1].slice(1).toLowerCase(); cur=null; continue; }

    if(/^(Matches|Finished|Remaining|Played)\s+(matches|counted|remaining)?\s*:?\s*\d*$/i.test(line)) continue;

    const m = line.match(MATCH_RE);
    if(m && !cur){
      /* Match lines with no heading above them still carry the structure: the
         blocks are separated by blank lines, and nobody plays twice in a round,
         so a block sharing a player with the round being built must be a later
         round. That reconstructs the ladder from the draw itself. */
      orphan.push({line, blank:blankRun});
      blankRun=0;
      continue;
    }
    if(m && cur){
      const rest = m[7] || "";
      const sets = rest.match(SETS_RE);
      cur.matches.push({
        score:[+m[1],+m[2]], sr:[+m[5],+m[6]],
        sets: sets ? [+sets[1],+sets[2]] : null,
        pts1: /PTS\d/i.test(rest),
        sides:[parseSide(m[3]), parseSide(m[4])],
        raw: line
      });
    } else if(cur && /\bvs\.?\s/i.test(line)){
      bad.push(line);
    }
  }

  if(orphan.length) groups.push(...inferGroupsFromShape(orphan, defaultDisc, forcedStage));
  resolveNumberedRounds(groups, unknownRounds);
  normaliseQualifyingLevels(groups);

  let live = groups.filter(g=>g.level!==undefined && g.stage);

  /* A slash between two names is a doubles pair. That's a property of the match
     itself, so it outranks whatever the heading or the dropdown claimed \u2014 which
     is how a doubles draw once ended up filed as singles. A heading covering
     both splits into two groups. */
  const split=[];
  live.forEach(g=>{
    const dbl=g.matches.filter(mt=>mt.sides.some(sd=>!sd.bye && /\//.test(sd.name)));
    const sgl=g.matches.filter(mt=>!mt.sides.some(sd=>!sd.bye && /\//.test(sd.name)));
    if(dbl.length && sgl.length){
      split.push({...g, disc:"Doubles", matches:dbl});
      split.push({...g, disc:"Singles", matches:sgl});
    } else if(dbl.length){
      split.push({...g, disc:"Doubles"});
    } else {
      split.push(g);
    }
  });
  live = split.filter(g=>g.matches.length);

  checkRoundSizes(live, unknownRounds);

  const members = new Map();
  const key = g => `${g.disc}|${g.stage}|${g.level}`;
  for(const g of live){
    const isD = g.disc === "Doubles";
    const set = members.get(key(g)) || new Set();
    for(const mt of g.matches) for(const sd of mt.sides){
      const k = sideKey(sd, isD); if(k) set.add(k);
    }
    members.set(key(g), set);
  }

  const mdHere = new Map();
  for(const g of live){
    if(g.stage!=="Main") continue;
    const isD = g.disc==="Doubles";
    const set = mdHere.get(g.disc) || new Set();
    for(const mt of g.matches) for(const sd of mt.sides){
      const k = sideKey(sd, isD); if(k) set.add(k);
    }
    mdHere.set(g.disc, set);
  }

  const out = [], pending = [];
  for(const g of live){
    const isD = g.disc === "Doubles";
    const next = members.get(`${g.disc}|${g.stage}|${g.level-1}`) || new Set();
    for(const mt of g.matches){
      const meta = {disc:g.disc, isDoubles:isD, level:g.level,
        round:g.round, stage:g.stage, match:mt};
      const d = decideWinner(mt, next, isD, g.level, g.disc, g.stage, mdHere.get(g.disc));
      if(d === null){ meta.noResult = noResult(mt); pending.push(meta); continue; }
      out.push(makeRow(meta, d.idx, d.method));
    }
  }
  /* Every player in a round played in the round before it. Counting those who
     didn't is the sharpest check that the rounds have been read correctly. */
  const chain=[];
  live.forEach(g=>{
    const prev = members.get(`${g.disc}|${g.stage}|${g.level+1}`);
    if(!prev || !prev.size) return;
    const isD = g.disc==="Doubles";
    let strangers=0;
    g.matches.forEach(mt=>mt.sides.forEach(sd=>{
      const k=sideKey(sd,isD);
      if(k && !prev.has(k)) strangers++;
    }));
    if(strangers) chain.push({disc:g.disc, stage:g.stage, round:g.round, strangers,
      total:g.matches.length*2});
  });

  return {rows:out, pending, bad, unknownRounds, groupCount:live.length, groups:live,
    chain, relabelled: live.some(g=>g.relabelled),
    inferred: live.some(g=>g.inferred)};
}

/* ------------------------------------------------------------------
   READING A DRAW WITH NO USABLE HEADINGS
   Blocks are split on blank lines, then merged while no player repeats:
   within a round nobody plays twice, so the first repeat marks the start
   of the next round. Sizes then give the rounds their names, which works
   the same for a 32, 64 or 128 draw.
   ------------------------------------------------------------------ */
/* The shape of a draw is fixed: the final is one match, the semis two, the
   quarters four, the last sixteen eight. A round holding more than its size
   allows has been mislabelled, and the count says what it really is. Rounds
   short of their size are left alone, since a post can simply be incomplete. */
function checkRoundSizes(live, unknownRounds){
  live.forEach(g=>{
    if(g.stage!=="Main" || g.level===undefined) return;
    const capacity = Math.pow(2, g.level);
    const got = g.matches.length;
    if(got<=capacity) return;
    const level = Math.round(Math.log2(got));
    if(MAIN_LABEL[level]===undefined) return;
    unknownRounds.push(`${g.round} held ${got} matches, too many for that round \u2014 read as ${MAIN_LABEL[level]}`);
    g.level = level;
    g.round = MAIN_LABEL[level];
    g.relabelled = true;
  });
}

function inferGroupsFromShape(orphan, defaultDisc, forcedStage){
  const parsed=orphan.map(o=>{
    const m=o.line.match(MATCH_RE);
    const rest=m[7]||"", sets=rest.match(SETS_RE);
    return {blank:o.blank, raw:o.line,
      mt:{score:[+m[1],+m[2]], sr:[+m[5],+m[6]],
          sets: sets?[+sets[1],+sets[2]]:null, pts1:/PTS\d/i.test(rest),
          sides:[parseSide(m[3]), parseSide(m[4])], raw:o.line}};
  });

  const byDisc=new Map();
  parsed.forEach(p=>{
    const d = /\//.test(p.mt.sides[0].name) || /\//.test(p.mt.sides[1].name) ? "Doubles" : defaultDisc;
    if(!byDisc.has(d)) byDisc.set(d,[]);
    byDisc.get(d).push(p);
  });

  const out=[];
  byDisc.forEach((items, disc)=>{
    const isD = disc==="Doubles";
    const rounds=[]; let curRound=null, seen=null;
    items.forEach(p=>{
      const keys=p.mt.sides.map(sd=>sideKey(sd,isD)).filter(Boolean);
      const clash = curRound && keys.some(k=>seen.has(k));
      if(!curRound || clash){
        curRound=[]; seen=new Set(); rounds.push(curRound);
      }
      keys.forEach(k=>seen.add(k));
      curRound.push(p);
    });

    /* Biggest round first means the post runs first round to final; smallest
       first means it runs final backwards. Either way the final is the end
       with one match. */
    const sizes=rounds.map(r=>r.length);
    const ascending = sizes.length<2 ? true : sizes[0] >= sizes[sizes.length-1];
    const ordered = ascending ? rounds.slice().reverse() : rounds.slice();

    ordered.forEach((r,i)=>{
      const level = i;                       // 0 is the last round in the chain
      const label = MAIN_LABEL[level];
      if(label===undefined) return;
      out.push({disc, stage: forcedStage || "Main", level, round:label,
        matches:r.map(p=>p.mt), inferred:true});
    });
  });
  return out;
}

/* Qualifying draws vary in length, so the labels alone don't give a usable
   ladder: a two-round qualifying has QR1 then the final round, and QUAL_LEVELS
   would put those three levels apart with nothing in between \u2014 the winner of
   QR1 could then never be found in the next round. Renumbering them 0,1,2\u2026
   from the final backwards makes the ladder continuous whatever its depth. */
function normaliseQualifyingLevels(groups){
  const byDisc=new Map();
  groups.forEach(g=>{
    if(g.stage!=="Qualifying" || g.level===undefined) return;
    if(!byDisc.has(g.disc)) byDisc.set(g.disc,[]);
    byDisc.get(g.disc).push(g);
  });
  byDisc.forEach(list=>{
    /* Ordered from the last qualifying round backwards: QFR, then the highest
       numbered qualifying round down to QR1, which is the earliest. QR1 used to
       score the same as QFR here, so a three-round qualifying could be laddered
       in the wrong order. */
    const depth=g=>{
      const r=String(g.round||"").toUpperCase();
      if(r==="QFR" || r==="FQR") return 1000;
      const m=r.match(/^QR(\d+)$/);
      return m ? +m[1] : 0;
    };
    list.sort((a,b)=>depth(b)-depth(a));
    list.forEach((g,i)=>{ g.level=i; });
  });
}

/* "Round 3" means R32 in a 128 draw and R16 in a 64 draw, so the number alone
   says nothing. Within a discipline the numbered rounds run consecutively up to
   the quarter-final, so the highest-numbered one sits directly before it. Where
   no QF/SF/F is named, fall back to the size of the round: a round of sixteen
   matches is the last thirty-two. */
function resolveNumberedRounds(groups, unknownRounds){
  const buckets=new Map();
  groups.forEach(g=>{
    if(g.numbered===undefined) return;
    const stage = g.stage || (g.qual ? "Qualifying" : "Main");
    g.stage = stage;
    const k=`${g.disc}|${stage}`;
    if(!buckets.has(k)) buckets.set(k,[]);
    buckets.get(k).push(g);
  });

  buckets.forEach((list,k)=>{
    const [disc,stage]=k.split("|");
    const maxN=Math.max(...list.map(g=>g.numbered));
    const named=groups.some(g=>g.disc===disc && g.stage===stage &&
      g.level!==undefined && g.level<=2);

    list.forEach(g=>{
      let level;
      if(stage==="Qualifying"){
        level = maxN - g.numbered;                       // the last one is the final round
        g.qualLabel = g.numbered===maxN ? "QFR" : `QR${g.numbered}`;
      } else if(named){
        level = 2 + (maxN - g.numbered) + 1;             // the highest sits just before the QF
      } else {
        const n=g.matches.length;
        level = n>0 ? Math.round(Math.log2(n)) : null;    // a round of 16 is R32
      }
      if(level===null || level<0 || (stage!=="Qualifying" && MAIN_LABEL[level]===undefined)){
        unknownRounds.push(`Round ${g.numbered}`);
        g.level=undefined; g.stage=null; return;
      }
      g.level=level;
      g.round = stage==="Qualifying" ? g.qualLabel : MAIN_LABEL[level];
    });
  });
}

/* Neither player sent picks, so there is no result to record. These read as a
   dead heat on every measure, which is indistinguishable from a genuine tie
   until you notice every number is zero. */
function noResult(mt){
  return mt.score[0]===0 && mt.score[1]===0 && mt.sr[0]===0 && mt.sr[1]===0
      && !mt.pts1 && (!mt.sets || (mt.sets[0]===0 && mt.sets[1]===0));
}

function decideWinner(mt, next, isD, level, disc, stage, mdInPaste){
  const [L,R] = mt.sides;
  if(L.bye && !R.bye) return {idx:1, method:"bye"};
  if(R.bye && !L.bye) return {idx:0, method:"bye"};
  if(L.bye && R.bye)  return null;

  // 1. Bracket ground truth — whoever turns up in the next round won this one.
  const lk = sideKey(L,isD), rk = sideKey(R,isD);
  let lAdv = next.has(lk), rAdv = next.has(rk);

  // 1b. A qualifying final has no next round here, but its winner walks into
  //     the main draw. If that draw is already loaded, use it.
  if(stage === "Qualifying" && level === 0 && !lAdv && !rAdv){
    const md = mdInPaste && mdInPaste.size ? mdInPaste : mainDrawEntrants(disc);
    lAdv = md.has(lk); rAdv = md.has(rk);
  }
  if(lAdv && !rAdv) return {idx:0, method:"bracket"};
  if(rAdv && !lAdv) return {idx:1, method:"bracket"};

  // 2. Fall back to the numbers.
  const [s1,s2] = mt.score;   if(s1!==s2) return {idx:s1>s2?0:1, method:"score"};
  const [a1,a2] = mt.sr;      if(a1!==a2) return {idx:a1>a2?0:1, method:"score"};
  if(mt.sets){ const [b1,b2]=mt.sets; if(b1!==b2) return {idx:b1>b2?0:1, method:"score"}; }

  // 3. Level on everything. Only a person can call it.
  return null;
}

/* Sides present in the main draw of the event currently being added. */
let PENDING_EVENT = "";
function mainDrawEntrants(disc){
  const set = new Set();
  for(const r of MATCHES){
    if(r.stage!=="Main" || r.disc!==disc || r.event!==PENDING_EVENT) continue;
    set.add(disc==="Doubles" ? teamKeyOf(r.winner) : keyOf(r.winner));
    set.add(disc==="Doubles" ? teamKeyOf(r.loser)  : keyOf(r.loser));
  }
  return set;
}

let ROW_ID = 0;
function makeRow(meta, idx, method){
  const mt = meta.match;
  const w = mt.sides[idx], l = mt.sides[1-idx];
  if(!meta.isDoubles){ seePlayer(w.name, w.country); seePlayer(l.name, l.country); }
  else {
    const wp = w.name.split("/"), wc = (w.country||"").split("/");
    const lp = l.name.split("/"), lc = (l.country||"").split("/");
    wp.forEach((p,i)=>seePlayer(p.trim(), (wc[i]||"").trim()));
    lp.forEach((p,i)=>seePlayer(p.trim(), (lc[i]||"").trim()));
  }
  return {
    id:++ROW_ID, disc:meta.disc, stage:meta.stage, event:"", season:"", week:"",
    round:meta.round, level:meta.level,
    winnerSeed:w.seed, winner:w.name, winnerCountry:w.country,
    loserSeed:l.seed,  loser:l.name,  loserCountry:l.country,
    winnerScore:mt.score[idx], loserScore:mt.score[1-idx],
    winnerSC:mt.sr[idx],       loserSC:mt.sr[1-idx],
    winnerRank:"", loserRank:"",
    method, isBye:w.bye||l.bye, tied:mt.pts1, raw:mt.raw
  };
}

/* ==================================================================
   RANKING PARSER
   1 (1) Michael!(GER).......................2795 ...45 ...30 ...25 ...140
   ================================================================== */
const RANK_RE = /^\s*(\d+)\s*\((\d+|NR|-)\)\s*(.+?)\(([A-Za-z]{2,4})\)\s*\.{2,}\s*(\d+)((?:\s*\.{2,}\s*\d+)*)/;
/* Title lines aren't consistent between years:
     "TT Singles Rankings 2026: January 5th"
     "TT Singles Rankings January 6th 2025"
   so rather than match one layout, pull the year, the date and the tour out of
   wherever they appear. Dates are normalised to "January 6th" so the same week
   written either way is recognised as one week. */
const MONTH_RE = /\b(January|February|March|April|May|June|July|August|September|October|November|December)\s+(\d{1,2})(?:st|nd|rd|th)?\b/i;
function ordinal(n){
  const v=+n, t=v%100;
  if(t>=11 && t<=13) return v+"th";
  return v + ({1:"st",2:"nd",3:"rd"}[v%10] || "th");
}
function parseTitle(line){
  const yr = (line.match(/\b(?:19|20)\d{2}\b/) || [])[0] || "";
  const dm = line.match(MONTH_RE);
  const week = dm ? dm[1][0].toUpperCase()+dm[1].slice(1).toLowerCase()+" "+ordinal(dm[2]) : "";
  const tour = /\bdoubles\b/i.test(line) ? "Doubles"
             : /\bsingles\b/i.test(line) ? "Singles" : "";
  return {season:yr, week, tour};
}

/* ------------------------------------------------------------------
   BULK PASTE
   A whole forum thread can go in at once. Each week begins at its title
   line; everything between titles that isn't a ranking row — post
   headers, reaction lines, the "Weeks at #1" tables, stray comments —
   simply never matches and is passed over. A line only counts as a title
   if a month and day can actually be read from it, so a remark like
   "rankings are going to be late this week" doesn't start a new block.
   ------------------------------------------------------------------ */
function parseRankingBlocks(text){
  const lines = String(text).split(/\r?\n/);
  const starts = [];
  lines.forEach((l,i)=>{
    if(!/rankings?/i.test(l)) return;
    const t = parseTitle(l);
    if(t.week) starts.push({i,t});
  });
  if(!starts.length) return [{text:String(text), title:null}];
  return starts.map((s,k)=>({
    text: lines.slice(s.i, k+1<starts.length ? starts[k+1].i : lines.length).join("\n"),
    title: s.t
  }));
}

function parseRankings(text){
  const lines = String(text).split(/\r?\n/);
  const list = [], bad = [];
  let week = "", season = "", tour = "";

  for(const raw of lines){
    const line = raw.trim();
    if(!line) continue;
    const m = line.match(RANK_RE);
    if(m){
      const tail = (m[6]||"").split(/\.{2,}/).map(s=>s.trim()).filter(Boolean).map(Number);
      list.push({
        rank:+m[1], prev:(m[2]==="NR"||m[2]==="-")?"":+m[2],
        name:m[3].trim(), country:m[4].toUpperCase().trim(),
        points:+m[5], events: tail.length ? tail[0] : ""
      });
      continue;
    }
    if(!week && /rankings?/i.test(line)){
      const t = parseTitle(line);
      if(t.week){ week = t.week; season = t.season; tour = t.tour; }
      continue;
    }
    if(/^\s*\d+\s*\(/.test(line)) bad.push(line);
  }
  return {list, week, season, tour, bad};
}
/* ==================================================================
   STATE
   ================================================================== */
let MATCHES = [];              // every parsed match row
let PENDING = [];              // matches awaiting a human verdict
let WEEKS   = [];              // [{name, season, list:[...], index:Map(key->rank)}]
let DUPES   = [];              // rejected duplicate rows
const SEEN  = new Set();       // duplicate detection keys

const $  = id => document.getElementById(id);
/* This one script drives two pages: the public viewer and the editor. The
   viewer simply has fewer elements, so every lookup that might be absent goes
   through these instead of assuming the element is there. */
const has = id => !!document.getElementById(id);
const on  = (id, ev, fn) => { const el=$(id); if(el) el.addEventListener(ev, fn); };
const setText = (id, v) => { const el=$(id); if(el) el.textContent = v; };
const EDIT = document.body.dataset.mode === "edit";

/* index.html, desk.html and app.js are uploaded together. Updating only some
   of them leaves a page whose markup and code disagree, which shows up as a
   blank tab rather than an error, so they carry a matching stamp. */
const APP_VERSION = "2026-11-19c";
const esc = s => String(s).replace(/[&<>"']/g, c =>
  ({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));

/* The season is part of what makes a match unique. Without it, the same two
   players meeting in the same round at the same event in two different years
   collide, and the second one is rejected as a duplicate and quietly held
   back — a real result lost to a false positive. */
function matchKey(r){
  const a = r.disc==="Doubles" ? teamKeyOf(r.winner) : keyOf(r.winner);
  const b = r.disc==="Doubles" ? teamKeyOf(r.loser)  : keyOf(r.loser);
  return [r.season||"", r.disc, r.stage, keyOf(r.event), r.round, a, b].join("|");
}

/* ==================================================================
   SHARED SORTABLE TABLE
   ================================================================== */
function makeTable(cfg){
  const state = {key:cfg.defaultSort||null, dir:cfg.defaultDir||1};
  function head(){
    const tr = $(cfg.head); tr.innerHTML = "";
    cfg.cols().forEach(c => {
      const th = document.createElement("th");
      th.innerHTML = `${esc(c.h)}<span class="arr">${state.key===c.k&&state.dir<0?"\u25B2":"\u25BC"}</span>`;
      if(c.cls==="num") th.style.textAlign = "right";
      if(state.key===c.k) th.classList.add("sorted");
      th.addEventListener("click", ()=>{ state.dir = state.key===c.k ? -state.dir : (c.desc?-1:1);
        state.key=c.k; if(cfg.touched) cfg.touched(); render(); });
      tr.appendChild(th);
    });
    if(cfg.extraHead){ const th=document.createElement("th"); th.className="nosort editcol"; tr.appendChild(th); }
  }
  function sorted(rows){
    if(!state.key) return rows;
    const col = cfg.cols().find(c=>c.k===state.key) || {};
    const k = col.sortAs || state.key;
    if(cfg.tie) rows = rows.slice().sort(cfg.tie);        // a steady order among equals
    return rows.slice().sort((a,b)=>{
      let x=a[k], y=b[k];
      /* parseFloat("2018-02-26") is 2018, so a date or a score column used to
         compare as a number and every row in the same year tied. A value only
         counts as numeric when the whole of it is a number. */
      const isNum = v => typeof v==="number" ||
        (typeof v==="string" && /^-?\d+(\.\d+)?$/.test(v.trim()) && v.trim()!=="");
      if(isNum(x) && isNum(y)) return (parseFloat(x)-parseFloat(y))*state.dir;
      x=String(x??"").toLowerCase(); y=String(y??"").toLowerCase();
      if(x==="" && y==="") return 0;
      if(x==="") return 1; if(y==="") return -1;
      return x.localeCompare(y)*state.dir;
    });
  }
  const CAP = 600;
  let all = [];
  function render(){
    /* A column can disappear (the Events filter hides some), and a sort on it
       would order the rows by a figure nobody can see. */
    if(state.key && !cfg.cols().some(c=>c.k===state.key)){
      state.key=cfg.defaultSort||null; state.dir=cfg.defaultDir||1; }
    head();
    const found = cfg.rows();
    all = sorted(cfg.screen ? cfg.screen(found, state) : found);
    /* Drawing tens of thousands of rows locks the page for the best part of a
       minute, and nobody reads past the first screen. The rest are one filter
       or one CSV away. */
    const rows = all.length>CAP ? all.slice(0,CAP) : all;
    const tb = $(cfg.body); tb.innerHTML = "";
    const cols = cfg.cols();
    const frag = document.createDocumentFragment();
    rows.forEach(r=>{
      const tr = document.createElement("tr");
      if(cfg.rowClass){ const c=cfg.rowClass(r); if(c) tr.className=c; }
      cols.forEach(c=>{
        const td = document.createElement("td");
        if(c.cls) td.className = c.cls;
        if(c.render){ const v=c.render(r); if(v instanceof Node) td.appendChild(v); else td.innerHTML=v; }
        else { const v=r[c.k]; td.textContent = (v===""||v==null) ? "\u2014" : v; }
        tr.appendChild(td);
      });
      if(cfg.extraCell){ const td=document.createElement("td"); td.className="editcol";
        const n=cfg.extraCell(r); if(n) td.appendChild(n); tr.appendChild(td); }
      frag.appendChild(tr);
    });
    tb.appendChild(frag);
    const host=tb.parentNode.parentNode || tb.parentNode;
    const prev=host.querySelector(":scope > .rowcap");
    if(prev) prev.remove();
    if(all.length>CAP){
      const p=document.createElement("p"); p.className="hint rowcap";
      p.textContent=`Showing the first ${CAP.toLocaleString()} of ${all.length.toLocaleString()} rows \u2014 `
        + `narrow the filters above, or use Download CSV for all of them.`;
      host.appendChild(p);
    }
    if(cfg.empty){
      const e=$(cfg.empty); e.style.display = rows.length ? "none" : "block";
      if(!rows.length) e.innerHTML = MATCHES.length ? "<strong>Nothing matches these filters</strong>Try fewer of them."
        : LOADING ? "<strong>Loading\u2026</strong>" : `<strong>Nothing loaded yet</strong>${EDIT?"Add a draw on the first tab.":""}`;
    }
    cfg.last = rows;
    if(cfg.after) cfg.after(state, all, found);
  }
  return {render, cols:cfg.cols, current:()=>cfg.last||[], all:()=>all, state,
    sortBy:(k,dir)=>{ state.key=k; state.dir=dir; }};
}

function wlBar(w,l){
  const t=w+l, pct = t ? Math.round(w/t*100) : 0;
  const d=document.createElement("div"); d.className="wl";
  const b=document.createElement("div"); b.className="wlbar";
  const i=document.createElement("i"); i.style.width=pct+"%"; b.appendChild(i);
  const s=document.createElement("span"); s.className="wlpct"; s.textContent = t ? pct+"%" : "\u2014";
  d.appendChild(b); d.appendChild(s); return d;
}

/* ==================================================================
   DERIVED STATISTICS
   Everything below is recomputed from MATCHES — nothing is stored twice.
   ================================================================== */
/* The calendar knows each tournament's surface, so every match inherits one.
   Anything not in the calendar counts as unknown rather than being guessed. */
const SURFACES=["H","CL","G","IH"];
function surfaceOf(m){
  const c=calFor(m.event, m.season);
  return c && c.surface ? c.surface : "";
}

const isQ  = s => /^Q\d*$/i.test(String(s||"").trim());
const isLL = s => /^LL\d*$/i.test(String(s||"").trim());
const rankNum = v => { const n=parseInt(v,10); return isNaN(n)?null:n; };

/* The Events filter on the Players and Doubles tabs. Each match counts as
   main draw ("main"), as qualifying alongside it ("qual"), as the record
   itself in a qualifying view ("q"), or not at all (null).
   Challengers are whatever the calendar marks as one (CH, FUT, ITF, the
   NextGen and Challenger Finals). The year-end Finals and the team events
   file their round robins as qualifying, but those are main-draw matches
   and count as such. Hopman Cup, WTC Dusseldorf, ATP Cup and the exhibitions (Australian
   Open Mixed) only count under All. */
const EVENT_LEVELS = [
  ["atp","ATP main draw"], ["gs","Grand Slams"], ["atpq","ATP qualifying"],
  ["ch","Challenger main draw"], ["chq","Challenger qualifying"], ["all","All events"]];
const LEVEL_NOTE = {
  all:"Every event, Challengers included. W\u2013L and Tournaments are main draws; qualifying has its own columns.",
  atp:"Main draws at tour level: Grand Slams, Masters, the year-end Finals and the rest of the ATP calendar. Challengers, Futures, team events and exhibitions are left out.",
  gs:"Grand Slam main draws only.",
  atpq:"Qualifying at tour-level events, Grand Slams included. W\u2013L is the qualifying record.",
  ch:"Main draws at Challenger, Futures and ITF events, the NextGen and Challenger Finals included.",
  chq:"Qualifying at Challenger, Futures and ITF events. W\u2013L is the qualifying record."};
const isQualLevel = lv => lv==="atpq" || lv==="chq";
/* A season filter is one year ("2021") or a span of whole years
   (["2021","2026"]); either end of a span may be left open with "". */
function inSeasons(season, want){
  if(!want) return true;
  if(!Array.isArray(want)) return season===want;
  const [a,b]=want;
  return (!a || season>=a) && (!b || season<=b);
}
function matchBucket(m, level){
  const c=calFor(m.event, m.season);
  const rr = isTeamEvent(m.event) || !!(c && /Finals$/i.test(c.name||""));
  const main = m.stage==="Main" || rr;
  if(!level || level==="all") return main ? "main" : "qual";
  if(allOnly(m.event)) return null;
  const ch = !!(c && c.challenger);
  switch(level){
    case "atp":  return main && !ch ? "main" : null;
    case "gs":   return main && REC_SLAMS[m.event] ? "main" : null;
    case "ch":   return main && ch ? "main" : null;
    case "atpq": return !main && !ch ? "q" : null;
    case "chq":  return !main && ch ? "q" : null;
  }
  return null;
}
/* the knockout rounds, and the round robins that are filed as qualifying */
const isMainDraw = m => matchBucket(m)==="main";
const roundOf = m => m.stage!=="Main" && isMainDraw(m) ? "RR" : m.round;

/* ==================================================================
   PICK ACCURACY
   A score is the number of right picks, and everyone in a round picks the
   same matches, so a score can be held against the rest of its round,
   whoever managed the event. Set scores the same way: how many of a player's
   right picks also had the right set score, against the rest of the round.

   Left out, because the score doesn't say how anyone picked or there's
   nobody to hold it against:
   - 1-0, whoever the manager was: finals and semifinals settled that way, and
     matches put back without their real score. Also anything marked "no score".
   - scores too far from the rest of the round to be the same picks: 0 (none
     sent), a handful (only some sent), or far above everyone (a typing slip, or
     a match picked on other days).
   - rounds with fewer than four matches left (so every final and semifinal),
     or averaging under three right picks.
   - team events, exhibitions and round robins, where one round's matches are
     spread over several days' picks; and the odd round whose two halves
     plainly had different matches to pick.
   ================================================================== */
const PICK_MIN=50, NO_PICK_SCORE=new Set(["no score","no picks","no winner","dead match"]);
let PICK_INDEX=null;
function pickIndex(){
  if(PICK_INDEX && PICK_INDEX.n===MATCHES.length && (!EDIT || Date.now()-PICK_INDEX.at<2000)) return PICK_INDEX.map;
  const rounds=new Map(), map=new Map(), num=v=>v===""||v==null?NaN:Number(v);
  const skip=new Map(), out=m=>{ const k=m.event+"|"+m.season+"|"+m.stage;
    if(!skip.has(k)) skip.set(k, allOnly(m.event) || (m.stage!=="Main" && /Finals$/i.test((calFor(m.event,m.season)||{}).name||"")));
    return skip.get(k); };
  for(const m of MATCHES){
    if(m.isBye || NO_PICK_SCORE.has(m.method) || out(m)) continue;
    const a=num(m.winnerScore), b=num(m.loserScore);
    if(!(a>=0) || !(b>=0) || (a===1 && b===0) || (!a && !b)) continue;
    const k=m.season+"|"+m.event+"|"+m.disc+"|"+m.stage+"|"+m.round;
    let r=rounds.get(k); if(!r) rounds.set(k, r=[]);
    const s=num(m.winnerSC), t=num(m.loserSC), sr=s+t>0 && s<=a && t<=b;
    r.push({m, x:[a,b], s:sr?[s,t]:null});
  }
  const mean=l=>l.reduce((n,v)=>n+v,0)/l.length;
  rounds.forEach(r=>{
    if(r.length<4) return;
    let all=r.flatMap(q=>q.x).filter(Boolean).sort((p,q)=>p-q);
    if(all.length<8) return;
    const avg=(all[(all.length-1)>>1]+all[all.length>>1])/2;      // the middle score, so one slip can't move it
    if(avg<3) return;
    if(r.length>=8){                               // two halves with different orders of play?
      const t=r.map(q=>(q.x[0]+q.x[1])/2), h=t.length>>1, A=t.slice(0,h), B=t.slice(h), ma=mean(A), mb=mean(B);
      const v=(mean(A.map(z=>(z-ma)**2))+mean(B.map(z=>(z-mb)**2)))/2, gap=Math.abs(ma-mb);
      if(gap/avg>0.2 && gap>4*Math.sqrt((v||0.25)*(1/A.length+1/B.length))) return;
    }
    /* Everyone's picks are much alike, so scores bunch: their variance is
       usually about a tenth of the average, a fifth for a pair's total. */
    const far=4*Math.sqrt(avg*(r[0].m.disc==="Doubles"?0.3:0.15)), good=x=>x>0 && Math.abs(x-avg)<=far;
    all=all.filter(good); const T=all.reduce((n,v)=>n+v,0), N=all.length; if(N<8) return;
    let sx=0, ss=0, sn=0;                          // set scores: right picks and SRs of those who have them
    r.forEach(q=>{ if(q.s) q.x.forEach((x,i)=>{ if(good(x)){ sx+=x; ss+=q.s[i]; sn++; } }); });
    const sets=sn>=N*0.8 && ss>0;
    r.forEach(q=>{
      const side=i=>{ const x=q.x[i]; if(!good(x)) return null;
        const p={x, e:(T-x)/(N-1), s:0, se:0};
        if(sets && q.s && sx>x){ p.s=q.s[i]; p.se=x*(ss-q.s[i])/(sx-x); }
        return p; };
      map.set(q.m, [side(0), side(1)]);
    });
  });
  PICK_INDEX={map, n:MATCHES.length, at:Date.now()};
  return map;
}
/* Running totals for one player or pair, and the figures they come to. */
const newPicks = () => ({n:0, x:0, e:0, sn:0, s:0, se:0, unlucky:0, lucky:0});
function addPicks(t, p, won){
  if(!p) return;
  t.n++; t.x+=p.x; t.e+=p.e;
  if(p.se){ t.sn++; t.s+=p.s; t.se+=p.se; }
  if(!won && p.x>p.e) t.unlucky++;
  if(won && p.x<p.e) t.lucky++;
}
const pct1 = (got, due) => Math.round(1000*(got/due-1))/10;
const pickPct = (t, min) => t && t.n>=(min||PICK_MIN) ? pct1(t.x, t.e) : "";
const setsPct = (t, min) => t && t.sn>=(min||PICK_MIN) ? pct1(t.s, t.se) : "";
const signed = v => v==="" || v==null ? "\u2014" : (v>0?"+":v<0?"\u2212":"")+Math.abs(v).toFixed(1)+"%";
const PICK_COLS = [
  {k:"picks",h:"Picks vs avg",cls:"num",desc:true,
    render:r=>`<span title="${r.picks===""?`Shown from ${PICK_MIN} rounds; ${r.pk.n} so far`:`Over ${r.pk.n.toLocaleString()} rounds`}">${signed(r.picks)}</span>`,
    csv:r=>r.picks===""?"":r.picks+"%"},
  {k:"sets",h:"Set scores vs avg",cls:"num",desc:true,
    render:r=>`<span title="${r.sets===""?`Shown from ${PICK_MIN} rounds; ${r.pk.sn} so far`:`Over ${r.pk.sn.toLocaleString()} rounds`}">${signed(r.sets)}</span>`,
    csv:r=>r.sets===""?"":r.sets+"%"}];

function blankRec(){
  const r={pk:newPicks(),w:0,l:0,titles:0,finals:0,sfs:0,t10w:0,t10l:0,
           qw:0,ql:0,qualified:0,mdQw:0,mdQl:0,mdLLw:0,mdLLl:0,lastTitle:"",lastTitleOn:"",
           slams:0,masters:0,evs:new Set(),y0:"",y1:""};
  SURFACES.forEach(s=>{ r["s_"+s]=0; r["l_"+s]=0; });
  return r;
}
/* the tournaments and seasons behind a record */
function notePlayed(rec, m, ev){
  rec.evs.add(ev);
  if(m.season){ if(!rec.y0 || m.season<rec.y0) rec.y0=m.season; if(m.season>rec.y1) rec.y1=m.season; }
}
/* Finals of the Slams and the Masters, picked out the way the Records page
   does it, so the two pages can't disagree. */
let BIG_FINALS=null;
function bigFinals(){
  const key=[MATCHES.length, CALENDAR.length, REG.size, ALIAS.size].join("|");
  if(BIG_FINALS && BIG_FINALS.key===key) return BIG_FINALS.by;
  const tier=recContext("all").tierOf, by=new Map();
  MATCHES.forEach(m=>{ if(m.round==="F" && m.stage==="Main" && !m.isBye){ const t=tier(m); if(t==="gs"||t==="ms") by.set(m,t); } });
  BIG_FINALS={key, by};
  return by;
}
const noteBig = (rec, t) => { if(t==="gs") rec.slams++; else if(t==="ms") rec.masters++; };
const playedCols = v => ({played:v.evs.size, slams:v.slams, masters:v.masters, y0:v.y0, y1:v.y1,
  active:v.y0===v.y1 ? v.y0 : v.y0+"\u2013"+v.y1});
const SURFACE_FILTER={players:"", teams:""};

/* One figure per surface for the table, plus whichever surface they win on
   most often \u2014 only counted where they've played enough for it to mean
   anything. */
function surfaceCols(v){
  const o={};
  let best="", bestPct=-1;
  SURFACES.forEach(s=>{
    const w=v["s_"+s], l=v["l_"+s], t=w+l;
    o["surf_"+s]=t ? `${w}\u2013${l}` : "";
    o["surfw_"+s]=w;
    if(t>=10 && w/t>bestPct){ bestPct=w/t; best=s; }
  });
  o.bestSurface = best ? `${SURFACE_NAME[best]} ${Math.round(bestPct*100)}%` : "";
  o.bestSurfacePct = bestPct<0 ? -1 : bestPct;
  return o;
}

/* The most recent title goes by the tournament's calendar date. The season
   files arrive in a different order on every visit, so "the last one seen"
   named an old title about as often as the latest one. */
function noteTitle(rec, m){
  const on=whenOf(m.event, m.season);
  if(!rec.lastTitle || on>=rec.lastTitleOn){
    rec.lastTitle=m.event+(m.season?" "+m.season:""); rec.lastTitleOn=on; }
}

/* The public page's data never changes once it has loaded, so the same table
   isn't worked out twice: kept until the next reindex. The editor always
   works it out afresh. */
const DERIVED = new Map();
function kept(key, make){
  if(EDIT) return make();
  if(!DERIVED.has(key)){
    if(DERIVED.size>=24) DERIVED.clear();
    DERIVED.set(key, make());
  }
  return DERIVED.get(key);
}
const derivePlayers = (surface, season, level) =>
  kept(["P",surface||"",season||"",level||""].join("|"), ()=>derivePlayersNow(surface, season, level));
const deriveTeams = (surface, season, level, byPlayer) =>
  kept(["T",surface||"",season||"",level||"",byPlayer?1:0].join("|"), ()=>deriveTeamsNow(surface, season, level, byPlayer));

function derivePlayersNow(surface, season, level){
  const rec = new Map(), picks = pickIndex(), big = bigFinals();
  const get = n => { const k=keyOf(n); if(!rec.has(k)) rec.set(k,blankRec()); return rec.get(k); };

  for(const r of MATCHES){
    if(r.disc!=="Singles" || r.isBye) continue;
    if(!inSeasons(r.season, season)) continue;
    const b=matchBucket(r, level);
    if(!b) continue;
    const surf=surfaceOf(r);
    if(surface && surf!==surface) continue;
    const W=get(r.winner), L=get(r.loser), pk=picks.get(r);
    if(pk){ addPicks(W.pk, pk[0], true); addPicks(L.pk, pk[1], false); }
    if(b!=="qual"){ const ev=r.event+"|"+r.season; notePlayed(W, r, ev); notePlayed(L, r, ev); }
    if(surf){ W["s_"+surf]++; L["l_"+surf]++; }
    if(b==="q"){
      W.w++; L.l++;
      if(r.round==="QFR") W.qualified++;
    } else if(b==="main"){
      W.w++; L.l++;
      const lr=rankNum(r.loserRank), wr=rankNum(r.winnerRank);
      if(lr!==null && lr<=10) W.t10w++;
      if(wr!==null && wr<=10) L.t10l++;
      if(titleFinal(r)){ W.titles++; L.finals++; noteTitle(W, r); noteBig(W, big.get(r)); }
      if(r.round==="SF"){ L.sfs++; }
      if(isQ(r.winnerSeed))  W.mdQw++;
      if(isQ(r.loserSeed))   L.mdQl++;
      if(isLL(r.winnerSeed)) W.mdLLw++;
      if(isLL(r.loserSeed))  L.mdLLl++;
    } else {
      W.qw++; L.ql++;
      if(r.round==="QFR") W.qualified++;
    }
  }

  const out=[];
  for(const [k,v] of rec){
    const e = REG.get(k) || {name:k, country:""};
    out.push({key:k, player:e.name, country:e.country,
      w:v.w,l:v.l, pct:(v.w+v.l)?v.w/(v.w+v.l):-1,
      pk:v.pk, picks:pickPct(v.pk), sets:setsPct(v.pk),
      titles:v.titles, finals:v.finals, sfs:v.sfs,
      t10w:v.t10w, t10l:v.t10l,
      qw:v.qw, ql:v.ql, qualified:v.qualified,
      mdQw:v.mdQw, mdQl:v.mdQl, mdLLw:v.mdLLw, mdLLl:v.mdLLl,
      lastTitle:v.lastTitle, lastTitleOn:v.lastTitleOn, ...playedCols(v), ...surfaceCols(v)});
  }
  /* Best win and longest run used to be worked out per player, each scanning
     every match \u2014 fine for one season, ten seconds across eighteen. One pass
     in date order does both for everybody. */
  const bestR=new Map(), bestRun=new Map(), run=new Map(), lastYr=new Map();
  inOrder(MATCHES.filter(m=>m.disc==="Singles" && !m.isBye && matchBucket(m, level))).forEach(m=>{
    if(surface && surfaceOf(m)!==surface) return;
    if(!inSeasons(m.season, season)) return;
    const w=keyOf(m.winner), l=keyOf(m.loser);
    const yr=parseInt(m.season,10);
    [w,l].forEach(k=>{ if(seasonGap(lastYr.get(k), yr)) run.set(k,0); if(!isNaN(yr)) lastYr.set(k,yr); });
    const r=parseInt(m.loserRank,10);
    if(!isNaN(r) && (!bestR.has(w) || r<bestR.get(w))) bestR.set(w,r);
    const k=(run.get(w)||0)+1;
    run.set(w,k);
    if(k>(bestRun.get(w)||0)) bestRun.set(w,k);
    run.set(l,0);
  });
  out.forEach(p=>{
    const r=bestR.get(p.key);
    p.best = r!==undefined ? "#"+r : "";
    p.bestNum = r!==undefined ? r : 9999;
    p.streak = bestRun.get(p.key) || 0;
  });
  return out;
}

function deriveTeamsNow(surface, season, level, byPlayer){
  const rec = new Map(), disp = new Map(), mates = new Map(), picks = pickIndex(), big = bigFinals();
  const get1 = (k, shown) => {
    if(!rec.has(k)){ rec.set(k,blankRec()); disp.set(k,shown); }
    return rec.get(k); };
  /* "byPlayer" counts each doubles player on their own, whoever the partner
     was, so a player's whole doubles record is one row. */
  const sides = t => byPlayer
    ? String(t).split("/").map(p=>p.trim()).filter(p=>p && !isByeName(p)).map(p=>get1(keyOf(p), canonName(p)))
    : [get1(teamKeyOf(t), canonTeam(t))];
  const each = (list, f) => list.forEach(f);
  const last = new Map();                       // a pair's latest tournament, whatever the filters say

  for(const r of MATCHES){
    if(r.disc!=="Doubles" || r.isBye) continue;
    if(!byPlayer){
      const on=(calFor(r.event, r.season)||{}).date || "";
      if(on) [r.winner, r.loser].forEach(t=>{ const k=teamKeyOf(t); if(!(last.get(k)>=on)) last.set(k,on); });
    }
    if(!inSeasons(r.season, season)) continue;
    const b=matchBucket(r, level);
    if(!b) continue;
    const surf=surfaceOf(r);
    if(surface && surf!==surface) continue;
    const Ws=sides(r.winner), Ls=sides(r.loser), pk=picks.get(r);
    if(pk){ each(Ws,W=>addPicks(W.pk, pk[0], true)); each(Ls,L=>addPicks(L.pk, pk[1], false)); }
    if(b!=="qual"){ const ev=r.event+"|"+r.season; each(Ws,W=>notePlayed(W, r, ev)); each(Ls,L=>notePlayed(L, r, ev)); }
    if(byPlayer) [r.winner, r.loser].forEach(t=>{
      const ks=String(t).split("/").map(p=>p.trim()).filter(p=>p && !isByeName(p)).map(p=>keyOf(p));
      ks.forEach(k=>{ let s=mates.get(k); if(!s){ s=new Set(); mates.set(k,s); } ks.forEach(o=>{ if(o!==k) s.add(o); }); });
    });
    if(surf){ each(Ws,W=>W["s_"+surf]++); each(Ls,L=>L["l_"+surf]++); }
    if(b==="q"){
      each(Ws,W=>W.w++); each(Ls,L=>L.l++);
      if(r.round==="QFR") each(Ws,W=>W.qualified++);
    } else if(b==="main"){
      each(Ws,W=>W.w++); each(Ls,L=>L.l++);
      if(titleFinal(r)){ each(Ws,W=>{ W.titles++; noteTitle(W, r); noteBig(W, big.get(r)); }); each(Ls,L=>L.finals++); }
      if(r.round==="SF"){ each(Ls,L=>L.sfs++); }
      if(isQ(r.winnerSeed)) each(Ws,W=>W.mdQw++);
      if(isQ(r.loserSeed))  each(Ls,L=>L.mdQl++);
      if(isLL(r.winnerSeed)) each(Ws,W=>W.mdLLw++);
      if(isLL(r.loserSeed))  each(Ls,L=>L.mdLLl++);
    } else {
      each(Ws,W=>W.qw++); each(Ls,L=>L.ql++);
      if(r.round==="QFR") each(Ws,W=>W.qualified++);
    }
  }
  const out=[];
  for(const [k,v] of rec){
    out.push({key:k, team:disp.get(k), player:disp.get(k),
      country: byPlayer ? ((REG.get(k)||{}).country||"") : "",
      partners: byPlayer ? (mates.get(k)||new Set()).size : 0, lastOn:last.get(k)||"", w:v.w, l:v.l,
      pct:(v.w+v.l)?v.w/(v.w+v.l):-1, pk:v.pk, picks:pickPct(v.pk), sets:setsPct(v.pk),
      titles:v.titles, finals:v.finals, sfs:v.sfs,
      qw:v.qw, ql:v.ql, qualified:v.qualified, mdQw:v.mdQw, mdQl:v.mdQl, mdLLw:v.mdLLw, mdLLl:v.mdLLl,
      lastTitle:v.lastTitle, lastTitleOn:v.lastTitleOn, ...playedCols(v), ...surfaceCols(v)});
  }
  return out;
}

function deriveTitles(){
  const ev = new Map();
  const nameOf = r => r.disc==="Doubles" ? canonTeam(r.winner) : canonName(r.winner);
  const loseOf = r => r.disc==="Doubles" ? canonTeam(r.loser)  : canonName(r.loser);

  for(const r of MATCHES){
    if(r.stage!=="Main" || r.isBye || allOnly(r.event)) continue;
    if(r.round!=="F" && r.round!=="SF") continue;
    const k = r.event+"||"+r.season;
    if(!ev.has(k)) ev.set(k,{event:r.event, season:r.season,
      sW:"",sF:"",sS:[], dW:"",dF:"",dS:[]});
    const e = ev.get(k), s = r.disc==="Doubles" ? "d" : "s";
    if(r.round==="F"){ e[s+"W"]=nameOf(r); e[s+"F"]=loseOf(r); }
    else e[s+"S"].push(loseOf(r));
  }
  teamTitles().forEach(t=>ev.set(t.event+"||"+t.season,{event:t.event, season:t.season,
    sW:teamTitleText(t), sF:(t.beatTeam?t.beatTeam+": ":"")+t.beat.join(", "), sS:[], dW:"", dF:"", dS:[]}));
  return [...ev.values()].map(e=>({
    event:e.event, season:e.season,
    surface:(calFor(e.event, e.season)||{}).surface||"",
    sWinner:e.sW, sFinalist:e.sF, sSF1:e.sS[0]||"", sSF2:e.sS[1]||"",
    dWinner:e.dW, dFinalist:e.dF, dSF1:e.dS[0]||"", dSF2:e.dS[1]||""
  }));
}

/* ==================================================================
   ISSUES
   ================================================================== */
/* A conflict counts as settled once you've pinned a choice for that field, and
   settled ones drop off the list. Without that, every spelling you'd already
   decided on came back on every load and buried whatever was actually new. */
/* Scanning for issues costs a couple of seconds across a full archive, and it
   was running on every refresh just to put a number on the tab. The answer only
   changes when the data does, so it's worked out once and kept. */
let ISSUE_CACHE=null;
function invalidateIssues(){ ISSUE_CACHE=null; }

function deriveIssues(){
  if(ISSUE_CACHE) return ISSUE_CACHE;
  return (ISSUE_CACHE = deriveIssuesNow());
}

/* Players with no country at all — every row they're in left it blank and
   no ranking list gives one. They don't conflict with anything, so they'd
   never show up under "Conflicting countries"; this lists them so a code can
   be typed in. Saving pins it, the same as choosing a code for a conflict. */
function deriveNoCountry(){
  const want=new Map();
  for(const e of REG.values()) if(!e.country) want.set(e.key,{e, n:0, seasons:new Set(), events:new Set()});
  if(!want.size) return [];
  const see=(name,r)=>{ const it=want.get(keyOf(String(name).trim())); if(!it) return;
    it.n++; it.seasons.add(r.season||"?"); it.events.add(r.event); };
  for(const r of MATCHES){
    if(r.isBye) continue;
    for(const side of [r.winner, r.loser]){
      if(r.disc==="Doubles") String(side).split("/").forEach(p=>see(p,r)); else see(side,r);
    }
  }
  return [...want.values()].sort((a,b)=>b.n-a.n || a.e.name.toLowerCase().localeCompare(b.e.name.toLowerCase()));
}

function deriveCountryChecks(){
  const out=[];
  for(const c of CHECKS){
    const k=keyOf(c.key), e=REG.get(k);
    if(!e || !c.code || e.country===c.code) continue;
    if(CHECK_NO.has(k+"|"+c.code) || acceptedCountries(k).has(c.code)) continue;
    out.push({e, code:c.code, why:c.why||""});
  }
  return out.sort((a,b)=>a.e.name.toLowerCase().localeCompare(b.e.name.toLowerCase()) || a.code.localeCompare(b.code));
}

function deriveIssuesNow(){
  const countryConflicts=[], nameVariants=[], resolved=[];
  for(const e of REG.values()){
    const p = PINS.get(e.key) || {};
    const cs = Object.keys(e.countries).filter(Boolean);
    if(cs.length>1){
      const ok=acceptedCountries(e.key);
      const item={e, field:"country", accepted:ok,
        options:cs.map(c=>({c,n:e.countries[c]})).sort((a,b)=>b.n-a.n)};
      if(p.country || (ok.size>1 && cs.every(c=>ok.has(c)))) resolved.push(item);
      else countryConflicts.push(item);
    }
    const ns = Object.keys(e.names);
    if(ns.length>1){
      const item={e, field:"name", options:ns.map(n=>({n,c:e.names[n]})).sort((a,b)=>b.c-a.c)};
      (p.name ? resolved : nameVariants).push(item);
    }
  }
  return {countryConflicts, nameVariants, resolved, noCountry:deriveNoCountry(), countryChecks:deriveCountryChecks(),
          tourGaps:deriveTourGaps(), eventProblems:deriveEventProblems(),
          dateProblems:deriveDateProblems(), renames:deriveRenameCandidates(),
          unknowns:deriveUnknownPlayers(), missing:deriveMissing(),
          dupes:DUPES, pending:PENDING};
}

/* Both tours run the same calendar, so a week that exists on one and not the
   other is nearly always a post that didn't get pasted. Only checked once a
   season has some of each, so a season part-way through entry stays quiet. */
/* Every match at one event should sit on the same ranking week. More than one
   means a paste was tagged with the wrong week. Events do repeat year on year,
   so this compares within an event *and* season rather than by name alone. */
function deriveEventProblems(){
  const out=[];
  for(const g of matchGroups()){
    if(!g.season) out.push({kind:"no season", g,
      text:`${g.event} \u2014 ${g.disc} ${g.stage.toLowerCase()}, ${g.rows.length} matches, no season set`});
  }
  const byEvent=new Map();
  for(const r of MATCHES){
    const k=[r.event, r.season||"", r.disc].join("|");
    if(!byEvent.has(k)) byEvent.set(k,{event:r.event, season:r.season||"", disc:r.disc, weeks:new Map()});
    const e=byEvent.get(k);
    const w=r.week||"(none)";
    e.weeks.set(w,(e.weeks.get(w)||0)+1);
  }
  for(const e of byEvent.values()){
    if(e.weeks.size>1) out.push({kind:"mixed weeks", e,
      text:`${e.event} ${e.season} \u2014 ${e.disc} uses ${e.weeks.size} different ranking weeks: `
        + [...e.weeks].map(([w,c])=>`${w} (${c})`).join(", ")});
  }

  /* A tournament has one final. Two means two draws have been filed under one
     name — the Event box keeps whatever was typed last, so pasting a second
     event's draws without changing it merges them silently. Semis and quarters
     are capped the same way, so a doubled draw still shows up when the second
     event hasn't reached its final yet. Byes don't count: they're rows, not
     played matches. */
  const ROUND_CAP={F:1, SF:2, QF:4};
  const byRound=new Map();
  for(const r of MATCHES){
    if(r.stage!=="Main" || r.isBye || ROUND_CAP[r.round]===undefined || isTeamEvent(r.event)) continue;
    const k=[r.event, r.season||"", r.disc, r.round].join("|");
    if(!byRound.has(k)) byRound.set(k,
      {event:r.event, season:r.season||"", disc:r.disc, round:r.round, n:0});
    byRound.get(k).n++;
  }
  for(const e of byRound.values()){
    const cap=ROUND_CAP[e.round];
    if(e.n>cap) out.push({kind:"doubled draw", e,
      text:`${e.event} ${e.season} \u2014 ${e.disc} has ${e.n} ${e.round==="F"?"finals":e.round+" matches"}, `
        + `expected ${cap}. Two tournaments are probably filed under this one name.`});
  }
  return out;
}

/* Ranking posts land on a Monday. A date that isn't one is nearly always a typo
   or a post that slipped a day, and it also stops singles and doubles for the
   same week lining up. The suggestion is the nearest Monday. */
function nearestMonday(date){
  const d=new Date(date.getTime());
  const day=d.getDay();                    // 0 Sun, 1 Mon
  let shift=(1-day);
  if(shift<-3) shift+=7;
  if(shift>3)  shift-=7;
  d.setDate(d.getDate()+shift);
  return d;
}
const MONTH_NAMES=["January","February","March","April","May","June","July",
  "August","September","October","November","December"];
const dateToWeekName = d => `${MONTH_NAMES[d.getMonth()]} ${ordinal(d.getDate())}`;

const DAYS_IN={0:31,1:29,2:31,3:30,4:31,5:30,6:31,7:31,8:30,9:31,10:30,11:31};
function impossibleDate(name){
  const m=String(name||"").match(MONTH_RE);
  if(!m) return false;
  const mo=MONTHS[m[1].toLowerCase()], day=+m[2];
  return mo!==undefined && (day<1 || day>DAYS_IN[mo]);
}

function deriveDateProblems(){
  const out=[];
  for(const w of WEEKS){
    if(DATE_OK.has(weekTag(w))) continue;
    if(impossibleDate(w.name)){
      out.push({w, kind:"impossible date", suggest:null,
        text:`${w.name} ${w.season||""} (${w.tour||"Singles"}) \u2014 that day doesn't exist in that month, `
          + `so the week has been placed at ${w.date?dateToWeekName(w.date):"an unknown date"}. `
          + `Check the post and rename it by hand.`});
      continue;
    }
    if(!w.date){ out.push({w, kind:"no date", suggest:null,
      text:`${w.name} ${w.season||""} (${w.tour||"Singles"}) \u2014 no date could be read from the name`});
      continue; }
    if(DATE_OK.has(weekTag(w))) continue;
    if(w.date.getDay()!==1){
      const m=nearestMonday(w.date), name=dateToWeekName(m);
      const days=Math.round((m-w.date)/86400000);
      out.push({w, kind:"not a Monday", suggest:name,
        text:`${w.name} ${w.season||""} (${w.tour||"Singles"}) falls on a `
          + `${["Sunday","Monday","Tuesday","Wednesday","Thursday","Friday","Saturday"][w.date.getDay()]}`
          + ` \u2014 ${days>0?"+":""}${days} day${Math.abs(days)===1?"":"s"} to ${name}`});
    }
  }
  /* Singles and doubles for the same week, a day or two apart. */
  const byTour={Singles:[],Doubles:[]};
  WEEKS.forEach(w=>{ if(w.date) byTour[(w.tour||"Singles")==="Doubles"?"Doubles":"Singles"].push(w); });
  byTour.Singles.forEach(sw=>{
    if(byTour.Doubles.some(dw=>dw.season===sw.season && dw.name===sw.name)) return;
    const near=byTour.Doubles.find(dw=>dw.season===sw.season &&
      Math.abs(dw.date-sw.date)>0 && Math.abs(dw.date-sw.date)<=3*86400000);
    if(near) out.push({w:near, kind:"a day out", suggest:sw.name,
      text:`Doubles "${near.name}" and singles "${sw.name}" ${sw.season||""} are `
        + `${Math.round(Math.abs(near.date-sw.date)/86400000)} day(s) apart \u2014 probably the same week`});
  });
  return out;
}

/* Weeks you've confirmed are correct even though they aren't a Monday. */
const DATE_OK = new Set();
/* Weeks you've confirmed really do exist on one tour only \u2014 sometimes a
   doubles list simply was never posted, and there's nothing to add. */
const GAP_OK = new Set();
const gapTag = g => [g.season, g.week, g.missing].join("|");
const weekTag = w => [(w.tour||"Singles"), (w.season||""), w.name].join("|");

/* A free-text rename, for the dates no rule can guess \u2014 February 31st and
   the like. Used from the Issues list and from the week manager. */
function otherButton(w){
  const b=document.createElement("button"); b.className="btn sm";
  b.textContent="Other\u2026";
  b.title="Type the correct week name yourself";
  b.addEventListener("click",()=>{
    const v=prompt(`Correct name for "${w.name}" ${w.season||""} (${w.tour||"Singles"}).\n`
      + `Write it as a date, for example "March 2nd".`, w.name);
    if(v===null) return;
    const name=v.trim(); if(!name || name===w.name) return;
    if(!weekDate(name, w.season) &&
       !confirm(`"${name}" doesn't read as a date, so the week won't sort by calendar. Use it anyway?`)) return;
    try{ snapshot("week rename"); renameWeek(w, name); markDirty(); refreshAll(); }
    catch(err){ alert(err.message); }
  });
  return b;
}

function renameWeek(w, newName){
  const clash=WEEKS.find(x=>x!==w && x.name===newName &&
    (x.season||"")===(w.season||"") && (x.tour||"Singles")===(w.tour||"Singles"));
  if(clash) throw new Error(`There's already a ${(w.tour||"Singles").toLowerCase()} week called "${newName}" in ${w.season||"that season"}.`);
  const old=w.name;
  w.name=newName; w.date=weekDate(newName, w.season);
  /* matches point at a week by name, so they have to follow it */
  for(const r of MATCHES)
    if(r.week===old && (r.season||"")===(w.season||"")){ r.week=newName; MATCH_DIRTY.add(r.season||"unknown"); }
  SEASON_DIRTY.add(w.season||"unknown");
  sortWeeks();
}

/* ------------------------------------------------------------------
   COUNTRY CHANGES
   A player genuinely moving country looks exactly like a typo until you
   say otherwise. Accepting one records where the switch happened, so the
   pair stops being flagged while a third code still would.
   ------------------------------------------------------------------ */
/* A player can legitimately hold several countries over a career, and a code
   like XXX isn't wrong either. So rather than "which one is right", each code
   can be marked as genuine. The conflict settles once every code seen has been
   accepted; a new one appearing later still raises a fresh issue. */
const COUNTRY_OK = new Map();          // key -> Set of accepted codes
/* Country questions saved in data.json for the issues page: codes from posted
   draws, codes that disagree with a pinned choice, and old codes. Each is
   {key, name, code, why}. A question goes away once the player shows that code,
   both codes are accepted, or it's marked "keep" (CHECK_NO, key|code). */
let CHECKS = [];
const CHECK_NO = new Set();

function firstWeekWithCountry(key, code){
  for(const w of WEEKS){
    const hit=(w.list||[]).find(r=>keyOf(r.name)===key && r.country===code);
    if(hit) return w;
  }
  return null;
}
/* Every player's latest listed country, found in one pass back through the
   weeks instead of one search per player. Cleared by reindex. */
let LATEST_COUNTRY=null;
function latestCountryFor(key){
  if(!LATEST_COUNTRY){
    LATEST_COUNTRY=new Map();
    for(let i=WEEKS.length-1;i>=0;i--)
      (WEEKS[i].list||[]).forEach(r=>{
        if(!r.country) return;
        const k=keyOf(r.name);
        if(!LATEST_COUNTRY.has(k)) LATEST_COUNTRY.set(k, r.country);
      });
  }
  return LATEST_COUNTRY.get(key) || "";
}
function acceptCountry(key, code){
  if(!COUNTRY_OK.has(key)) COUNTRY_OK.set(key, new Set());
  COUNTRY_OK.get(key).add(code);
  applyAcceptedCountry(key);
}
function unacceptCountry(key, code){
  const set=COUNTRY_OK.get(key); if(!set) return;
  set.delete(code);
  if(!set.size) COUNTRY_OK.delete(key);
  const e=REG.get(key); if(e && !(PINS.get(key)||{}).country) e.country=topOf(e.countries)||e.country;
  else applyAcceptedCountry(key);
}
function applyAcceptedCountry(key){
  const e=REG.get(key); if(!e) return;
  if((PINS.get(key)||{}).country) return;         // an explicit pin still wins
  const set=COUNTRY_OK.get(key);
  if(!set || !set.size) return;
  const latest=latestCountryFor(key);
  e.country = set.has(latest) ? latest : [...set][set.size-1];
}
const acceptedCountries = key => COUNTRY_OK.get(key) || new Set();

/* Accepting a code says "this is genuine". The other answer is "this one is
   simply wrong" \u2014 a placeholder like XXX, or a mistyped code \u2014 which needs the
   data corrected rather than another exception recorded. This rewrites that
   player's country wherever it appears, in matches and in ranking rows alike,
   so the conflict goes away because the cause has gone. */
function replaceCountry(key, from, to){
  if(!from || !to || from===to) return 0;
  let hits=0;

  const fixSide=(nameStr, countryStr, isD)=>{
    if(!isD){
      if(keyOf(nameStr)===key && countryStr===from){ hits++; return to; }
      return countryStr;
    }
    const names=String(nameStr).split("/");
    const codes=String(countryStr||"").split("/");
    names.forEach((nm,i)=>{
      if(keyOf(nm.trim())===key && (codes[i]||"").trim()===from){ codes[i]=to; hits++; }
    });
    return codes.join("/");
  };

  for(const r of MATCHES){
    const isD = r.disc==="Doubles", was=hits;
    r.winnerCountry = fixSide(r.winner, r.winnerCountry, isD);
    r.loserCountry  = fixSide(r.loser,  r.loserCountry,  isD);
    if(hits>was) MATCH_DIRTY.add(r.season||"unknown");       // so the season file is saved with it
  }
  for(const w of WEEKS)
    for(const row of (w.list||[]))
      if(keyOf(row.name)===key && row.country===from){
        if(UNDO) UNDO.rows.push([row,from]);
        row.country=to; hits++; SEASON_DIRTY.add(w.season||"unknown"); }

  const set=COUNTRY_OK.get(key);
  if(set){ set.delete(from); if(!set.size) COUNTRY_OK.delete(key); }
  reindex();
  return hits;
}

/* Pairs you've said aren't the same person, so they stop coming back. */
const RENAME_NO = new Set();
const renameKey = r => [r.tour, keyOf(r.from), keyOf(r.to)].join("|");

function deriveRenameCandidates(){
  const out=[];
  ["Singles","Doubles"].forEach(tour=>{
    const ws=tourWeeks(tour);
    if(ws.length<2) return;

    const seenBefore=new Map();          // key -> first week index
    const lastSeen=new Map();            // key -> last week index
    ws.forEach((w,i)=>(w.list||[]).forEach(r=>{
      const k=keyOf(r.name);
      if(!seenBefore.has(k)) seenBefore.set(k,i);
      lastSeen.set(k,i);
    }));

    for(let i=1;i<ws.length;i++){
      const prev=new Map((ws[i-1].list||[]).map(r=>[keyOf(r.name),r]));
      const now =new Map((ws[i].list||[]).map(r=>[keyOf(r.name),r]));

      const gone=[...prev.keys()].filter(k=>!now.has(k) && lastSeen.get(k)===i-1);
      const fresh=[...now.keys()].filter(k=>seenBefore.get(k)===i &&
        Number(now.get(k).events)>1);          // already has history, so not a debutant

      if(!gone.length || !fresh.length) continue;

      /* Score every departure against every arrival, then take the best pairs
         one at a time so nobody is proposed twice. A player with only a couple
         of tournaments behind them is too thin to call either way. */
      const pairs=[];
      fresh.forEach(nk=>{
        const nr=now.get(nk);
        if(ALIAS.has(nk) || Number(nr.events||0)<3) return;
        gone.forEach(ok=>{
          const or=prev.get(ok);
          if(ALIAS.has(ok) || Number(or.events||0)<3) return;
          const dEv=Math.abs(Number(or.events||0)-Number(nr.events||0));
          if(dEv>1) return;                       // tournaments played carry over
          const op=Number(or.points||0), np=Number(nr.points||0);
          const dPts=Math.abs(op-np);
          if(op>0 && dPts/op > 0.25) return;      // and so, roughly, do points
          pairs.push({cost:dEv*10000+dPts, ok, nk, or, nr});
        });
      });
      pairs.sort((a,b)=>a.cost-b.cost);
      const usedOld=new Set(), usedNew=new Set();
      pairs.forEach(p=>{
        if(usedOld.has(p.ok) || usedNew.has(p.nk)) return;
        const cand={tour, week:ws[i].name, season:ws[i].season,
          from:p.or.name, to:p.nr.name,
          fromEvents:p.or.events, toEvents:p.nr.events,
          fromPoints:p.or.points, toPoints:p.nr.points};
        if(RENAME_NO.has(renameKey(cand))) return;
        usedOld.add(p.ok); usedNew.add(p.nk);
        out.push(cand);
      });
    }
  });
  return out;
}

/* ------------------------------------------------------------------
   WHAT A DRAW IS MISSING
   The tree a draw sheet is drawn from also shows where it breaks: somebody
   playing a round with no result from the round before, or winning a round
   and never being heard of again. Each break is one of a few things, and
   the commonest can be put right without knowing anything more.
   ------------------------------------------------------------------ */
const MISSING_OK = new Set();       // breaks you've said aren't missing matches

/* Near enough to be one player typed two ways. */
function nearName(a, b){
  const n=s=>String(s).toLowerCase().replace(/\([a-z]{3}\)/g,"")
    .replace(/^\s*(ll|q|wc|alt|se|pr)\d*\s+/,"").replace(/[^a-z0-9]/g,"");
  const x=n(a), y=n(b);
  if(!x || !y) return false;
  if(x===y) return true;
  const sh=x.length<y.length?x:y, lg=x.length<y.length?y:x;
  if(sh.length>=5 && lg.length-sh.length<=3 && (lg.startsWith(sh)||lg.endsWith(sh))) return true;
  return editDistance(x,y) <= (sh.length>=8 ? 2 : sh.length>=5 ? 1 : 0);
}

/* A seed's bye is expected; an unseeded player's isn't. Byes go to the top
   seeds, so a seed counts as having one only if every seed above them has
   one too. */
function expectedByes(inferred){
  const seeded=inferred.filter(n=>seedNum(n.seed)!==null).length;
  return nd=>{ const s=seedNum(nd.seed); return s!==null && s<=seeded+1; };
}

/* Everybody who is in two matches in the same round. In a knockout that
   can't happen, so one of the two rows has the wrong name on it. */
function repeatsIn(shown){
  const once=new Map(), disc=shown[0].disc, out=[];
  for(const m of shown){
    if(m.isBye) continue;
    for(const s of ["winner","loser"]){
      const k=m.round+"|"+idOf(m[s],disc);
      if(once.has(k)) out.push({round:m.round, who:m[s], first:once.get(k), second:m});
      else once.set(k,m);
    }
  }
  return out;
}
/* Team events: each tie is two singles and a doubles, so the final has two
   singles matches (both count as finals) and teams can change their doubles
   pair between rounds. The group stage is filed as qualifying QFR, like the
   year-end Finals' round robin. */
const TEAM_EVENTS = new Set(["Hopman Cup","WTC Dusseldorf","ATP Cup","Laver Cup"]);
const isTeamEvent = ev => TEAM_EVENTS.has(ev);
/* Exhibitions: a normal knockout draw that is shown, but counts like the team
   events — only under "All events", and its final is not a title. */
const EXHIBITIONS = new Set(["Australian Open Mixed","USA F35","Dominican Republic F3","Pakistan F3","Hong Kong F3"]);
const isExhibition = ev => EXHIBITIONS.has(ev);
/* Team events and exhibitions: left out of every view but "All", never a title. */
const allOnly = ev => isTeamEvent(ev) || isExhibition(ev);
/* A final that counts as a singles or doubles title. A team event's final
   matches don't: the cup goes to the country that wins the final tie. */
const titleFinal = m => m.round==="F" && !allOnly(m.event);
/* Team-event champions, from data.json (teamTitles): the country that won the
   final tie and everybody who played the final for it. A team title is kept
   apart from singles and doubles titles. */
let TEAM_TITLES=[];
function teamTitles(){
  return TEAM_TITLES.map(t=>({event:t.event, season:String(t.season||""),
    players:(t.players||[]).map(canonName), beat:(t.beat||[]).map(canonName),
    team:t.team||"", beatTeam:t.runnerUp||"", score:String(t.score||"").replace("-","\u2013")}));
}
const teamTitleText = t => (t.team ? t.team+": " : "")+t.players.join(", ");

/* When it happens all over the draw it isn't a mistake: the event is a round
   robin or a team tie, and a draw sheet makes no sense of it. */
function playsTwice(shown){
  const n=repeatsIn(shown).length;
  return n>=3 && n*5>=shown.filter(m=>!m.isBye).length;
}

/* Results round by round, for events that aren't a knockout. */
function roundList(shown){
  const rounds=[...new Set(shown.map(m=>m.round))]
    .sort((a,b)=>DRAW_ORDER.indexOf(a)-DRAW_ORDER.indexOf(b));
  const board=document.createElement("div"); board.className="bracket";
  rounds.forEach(r=>{
    const col=document.createElement("div"); col.className="bcol";
    const h=document.createElement("h4"); h.textContent=ROUND_LABEL[r]||r; col.appendChild(h);
    shown.filter(m=>m.round===r && !m.isBye).forEach(m=>{
      const d=document.createElement("div"); d.className="bm";
      const w=document.createElement("div"); w.className="w";
      w.appendChild(nameLinks(m.winner,m.disc));
      const sc=document.createElement("span"); sc.className="sc";
      sc.textContent=`${m.winnerScore}\u2013${m.loserScore}`; w.appendChild(sc);
      const l=document.createElement("div"); l.className="l"; l.appendChild(nameLinks(m.loser,m.disc));
      d.appendChild(w); d.appendChild(l); col.appendChild(d);
    });
    board.appendChild(col);
  });
  return board;
}

/* ------------------------------------------------------------------
   ROUND ROBINS. Team events (Hopman Cup, WTC Dusseldorf, ATP Cup) and the year-end
   Finals file their group stage as qualifying QFR. The event page shows the
   groups, standings and matches before the knockout. Team rosters come from
   data.json (teamGroups); without one, a team event keeps its plain list.
   ------------------------------------------------------------------ */
let TEAM_GROUPS=[];
function teamGroupsFor(event, season){
  return TEAM_GROUPS.find(t=>t.event===event && String(t.season)===String(season)) || null;
}
function rrScore(m){
  return `${m.winnerScore}–${m.loserScore}` + ((m.winnerSC||m.loserSC) && m.winnerScore===m.loserScore ? ` (SRs ${m.winnerSC}–${m.loserSC})` : "");
}
function rrMatchLine(m){
  const d=document.createElement("div"); d.className="rrm";
  const sc=document.createElement("span"); sc.className="sc";
  if(m.isBye){ sc.textContent="no winner"; d.append(nameLinks(m.winner,m.disc), document.createTextNode(" v "), nameLinks(m.loser,m.disc), sc); }
  else { sc.textContent=rrScore(m); d.append(nameLinks(m.winner,m.disc), document.createTextNode(" d. "), nameLinks(m.loser,m.disc), sc); }
  return d;
}
function rrHead(text, tag){ const h=document.createElement(tag||"h4"); h.className=tag==="h3"?"sec":"rrg"; h.textContent=text; return h; }

/* groups of a round robin: players (or teams) joined by the matches they played */
function rrGroups(rows, disc){
  const up=new Map(), f=x=>{ while(up.get(x)!==x){ up.set(x, up.get(up.get(x))); x=up.get(x); } return x; };
  const add=x=>{ if(!up.has(x)) up.set(x,x); };
  rows.forEach(m=>{ const a=idOf(m.winner,disc), b=idOf(m.loser,disc); add(a); add(b); up.set(f(a), f(b)); });
  const groups=new Map();
  rows.forEach(m=>{ const g=f(idOf(m.winner,disc)); if(!groups.has(g)) groups.set(g,[]); groups.get(g).push(m); });
  return [...groups.values()];
}
/* qualifying that is really a round robin: one round, and most players play more than once */
function isRoundRobinQual(rows){
  if(rows.length<3 || rows.some(m=>m.round!=="QFR")) return false;
  const c=new Map();
  rows.forEach(m=>[m.winner,m.loser].forEach(n=>{ if(isByeSide(n)) return; const k=idOf(n,m.disc); c.set(k,(c.get(k)||0)+1); }));
  return [...c.values()].filter(v=>v>=2).length*2 >= c.size;
}
/* In the order of the rules: wins; two level, the match between them; three
   level, right picks and then right SRs, and the match between two still level.
   Old groups level on all of it (no SRs saved) go by who reached the semifinals. */
function rrStandings(g, disc){
  const st=new Map(), beat=new Set(), went=rrWent(g, disc);
  g.forEach(m=>[["winner",true],["loser",false]].forEach(([s,won])=>{
    const k=idOf(m[s],disc);
    if(!st.has(k)) st.set(k,{key:k, raw:m[s], w:0, l:0, pf:0, pa:0, sr:0, through:went.has(k)});
    const o=st.get(k);
    if(!m.isBye){ if(won){ o.w++; beat.add(k+"|"+idOf(m.loser,disc)); } else o.l++; }
    o.pf += s==="winner" ? m.winnerScore : m.loserScore;
    o.pa += s==="winner" ? m.loserScore : m.winnerScore;
    o.sr += +(s==="winner" ? m.winnerSC : m.loserSC) || 0;
  }));
  const rest=(a,b)=>b.through-a.through || (b.pf-b.pa)-(a.pf-a.pa) || b.pf-a.pf;
  const met=(a,b)=>{ const x=beat.has(a.key+"|"+b.key), y=beat.has(b.key+"|"+a.key); return x===y ? [a,b].sort(rest) : x ? [a,b] : [b,a]; };
  const parts=(l,f)=>[...new Set(l.map(f))].sort((x,y)=>y-x).map(v=>l.filter(x=>f(x)===v));
  const order=(l,by)=>{
    if(l.length<2) return l;
    if(l.length===2) return met(l[0],l[1]);
    if(!by.length) return l.sort(rest);
    return parts(l,by[0]).flatMap(p=>order(p, by.slice(1)));
  };
  return parts([...st.values()], x=>x.w).flatMap(p=>order(p, [x=>x.pf, x=>x.sr]));
}
/* who came out of the groups */
function rrWent(g, disc){
  const a=g[0], out=new Set();
  if(a) MATCHES.forEach(m=>{ if(m.stage==="Main" && m.round==="SF" && m.disc===disc && m.event===a.event && m.season===a.season) out.add(idOf(m.winner,disc)).add(idOf(m.loser,disc)); });
  return out;
}

function rrIndividualView(qrows, disc){
  const box=document.createElement("div");
  box.appendChild(rrHead("Round robin","h3"));
  const grid=document.createElement("div"); grid.className="rrgrid";
  const groups=rrGroups(qrows, disc);
  groups.forEach((g,i)=>{
    const col=document.createElement("div");
    if(groups.length>1) col.appendChild(rrHead(`Group ${i+1}`));
    const rows=rrStandings(g, disc);
    col.appendChild(tableOf([
      {k:"p", h:disc==="Doubles"?"Team":"Player", render:r=>{ const w=nameLinks(r.raw,disc); if(r.through) w.append(rkEl("span","evthru","to the semifinals")); return w; }},
      {k:"wl", h:"Won–lost", cls:"num", render:r=>`${r.w}–${r.l}`},
      {k:"pts", h:"Right picks", cls:"num", render:r=>`${r.pf}–${r.pa}`}
    ], rows));
    const ml=document.createElement("div"); ml.className="rrtie";
    g.forEach(m=>ml.appendChild(rrMatchLine(m)));
    col.appendChild(ml);
    grid.appendChild(col);
  });
  box.appendChild(grid);
  box.appendChild(rrHead("Knockout","h3"));
  return box;
}
/* team events: teams, ties and standings for each group, then the knockout ties */
function teamEventView(mount, ms, tg){
  const teams=[], of=new Map();
  tg.groups.forEach(g=>(g.teams||[]).forEach(t=>{
    const o={group:g.name, code:t.team||"", label:t.name||t.team||"", players:(t.players||[]).map(canonName), w:0, l:0, rw:0, rl:0, pts:0};
    teams.push(o); (t.players||[]).forEach(p=>of.set(keyOf(p), o));
  }));
  const teamOf=(m,side)=>{ for(const p of String(m[side]).split("/")){ const t=of.get(keyOf(p.trim())); if(t) return t; } return null; };
  const label=t=>t.label ? t.label+(t.code&&t.label!==t.code?` (${t.code})`:"") : t.players.join(", ");
  const ties=[], byKey=new Map();
  ms.filter(m=>(m.stage==="Qualifying" && m.round==="QFR") || m.stage==="Main").forEach(m=>{
    const a=teamOf(m,"winner"), b=teamOf(m,"loser");
    if(!a || !b || a===b) return;
    const ph=m.stage==="Main" ? m.round : "G";
    const k=ph+"|"+[teams.indexOf(a), teams.indexOf(b)].sort((x,y)=>x-y).join("-");
    if(!byKey.has(k)){ const t={ph, a, b, rows:[]}; byKey.set(k,t); ties.push(t); }
    byKey.get(k).rows.push(m);
  });
  ties.forEach(t=>{
    t.ra=0; t.rb=0;
    t.rows.forEach(m=>{ if(m.isBye) return; if(teamOf(m,"winner")===t.a) t.ra++; else t.rb++; });
    t.rows.sort((x,y)=>(x.disc==="Doubles")-(y.disc==="Doubles"));
    if(t.rb>t.ra){ [t.a,t.b]=[t.b,t.a]; [t.ra,t.rb]=[t.rb,t.ra]; }
    if(t.ph==="G"){
      t.rows.forEach(m=>{ const w=teamOf(m,"winner"), l=teamOf(m,"loser"); if(w) w.pts+=m.winnerScore; if(l) l.pts+=m.loserScore; });
      t.a.rw+=t.ra; t.a.rl+=t.rb; t.b.rw+=t.rb; t.b.rl+=t.ra;
      if(t.ra>t.rb){ t.a.w++; t.b.l++; }
    }
  });
  const tieBox=t=>{
    const box=document.createElement("div"); box.className="rrtie";
    const h=document.createElement("h5");
    h.innerHTML=`<b>${esc(label(t.a))}</b> ${t.ra}–${t.rb} ${esc(label(t.b))}`;
    box.appendChild(h);
    t.rows.forEach(m=>box.appendChild(rrMatchLine(m)));
    return box;
  };
  mount.appendChild(rrHead("Groups","h3"));
  const grid=document.createElement("div"); grid.className="rrgrid";
  tg.groups.forEach(g=>{
    const col=document.createElement("div");
    col.appendChild(rrHead(g.name||"Group"));
    const gt=teams.filter(t=>t.group===g.name).sort((a,b)=>b.w-a.w || b.rw-a.rw || b.pts-a.pts);
    col.appendChild(tableOf([
      {k:"t", h:"Team", render:r=>{ const s=document.createElement("span");
        if(r.label){ const b=document.createElement("b"); b.textContent=label(r); s.appendChild(b); s.appendChild(document.createElement("br")); }
        r.players.forEach((p,i)=>{ if(i) s.appendChild(document.createTextNode(", ")); s.appendChild(nameLinks(p,"Singles")); });
        return s; }},
      {k:"ties", h:"Ties", cls:"num", render:r=>`${r.w}–${r.l}`},
      {k:"rub", h:"Matches", cls:"num", render:r=>`${r.rw}–${r.rl}`},
      ...(EV_PHONE.matches ? [] : [{k:"pts", h:"Right picks", cls:"num", render:r=>String(r.pts)}])
    ], gt));
    ties.filter(t=>t.ph==="G" && t.a.group===g.name).forEach(t=>col.appendChild(tieBox(t)));
    grid.appendChild(col);
  });
  mount.appendChild(grid);
  const ko=ties.filter(t=>t.ph!=="G").sort((x,y)=>DRAW_ORDER.indexOf(x.ph)-DRAW_ORDER.indexOf(y.ph));
  if(ko.length){
    mount.appendChild(rrHead("Knockout","h3"));
    const kg=document.createElement("div"); kg.className="rrgrid";
    ko.forEach(t=>{ const col=document.createElement("div"); col.appendChild(rrHead(ROUND_LABEL[t.ph]||t.ph)); col.appendChild(tieBox(t)); kg.appendChild(col); });
    mount.appendChild(kg);
  }
  const note=document.createElement("p"); note.className="hint";
  if(ms.length && ms[0].event==="Laver Cup"){
    note.textContent="Team Europe v Team World over three days: a match is worth 1 point on day 1, 2 on day 2 and 3 on day 3, so the match count above isn't the score; the final score is on the Champions card. "
      + "Everyone who played for the winning team gets a team title (kept apart from singles and doubles titles).";
    mount.appendChild(note); return;
  }
  note.textContent=(ms.length && ms[0].event==="ATP Cup" && tg.season==="2020"
      ? "A team event: countries play round robins in groups, each tie four singles matches and a doubles; the group winners and best runners-up play the quarterfinals, semifinals and final. "
      : "A team event: countries play round robins in groups, each tie two singles matches and a doubles; the group winners play the semifinals and final. ")
    + "The country that wins the final tie takes the cup, and everyone who played the final for it gets a team title (kept apart from singles and doubles titles). "
    + "Groups are ranked by ties won, then matches won, then points."
    + (tg.source && /worked out/.test(tg.source) ? " The teams were worked out from the ties, so their country names may be missing." : "");
  mount.appendChild(note);
}

function drawFindings(shown){
  const out={variants:[], items:[], doubled:false};
  const first=shown[0], disc=first.disc, stage=first.stage;
  if(isTeamEvent(first.event)) return out;
  if(stage==="Main" && shown.filter(m=>m.round==="F" && !m.isBye).length>1){ out.doubled=true; return out; }
  const id=n=>idOf(n,disc);
  if(playsTwice(shown)){ out.roundRobin=true; return out; }
  const twice=repeatsIn(shown);
  if(twice.length){
    /* with a wrong name in the draw nothing else about it can be trusted */
    const seenTag=new Set();
    twice.forEach(r=>{
      const tag=[first.season||"", first.event, disc, stage, r.round, "twice-"+id(r.who)].join("|");
      if(MISSING_OK.has(tag) || seenTag.has(tag)) return;
      seenTag.add(tag);
      out.items.push({season:first.season||"", event:first.event, disc, stage, kind:"twice",
        round:r.round, player:r.who, first:r.first, second:r.second, tag});
    });
    return out;
  }
  const d=buildDraw(shown), top=d.rounds.length, last=d.rounds[top-1];
  const leaves=[], inferred=[], orphans=[], tops=[];
  const walk=nd=>{
    if(nd.viaLoose && id(nd.viaLoose)!==id(nd.raw)) out.variants.push([nd.viaLoose, nd.raw]);
    if(nd.byePair) inferred.push(nd);
    if(!nd.kids){ if(nd.gap && !nd.bye && !nd.blank) leaves.push(nd); return; }
    nd.kids.forEach(walk); };
  d.roots.forEach(function each(r){
    if(r.blank){ r.kids.forEach(each); return; }
    (r.col<top ? orphans : tops).push(r); walk(r); });
  const used=new Set();

  /* the same player under two spellings: no result the round before, and a
     winner of that round with a near-identical name who goes no further */
  const parts=s=>String(s).split("/").map(x=>x.trim());
  const pairUp=(a,b)=>{
    if(disc!=="Doubles") return nearName(a,b) ? [[a,b]] : null;
    const pa=parts(a), pb=parts(b);
    if(pa.length!==2 || pb.length!==2) return null;
    for(const j of [0,1]){
      const s1=keyOf(pa[0])===keyOf(pb[j]), s2=keyOf(pa[1])===keyOf(pb[1-j]);
      if((s1||nearName(pa[0],pb[j])) && (s2||nearName(pa[1],pb[1-j]))){
        const v=[]; if(!s1) v.push([pa[0],pb[j]]); if(!s2) v.push([pa[1],pb[1-j]]);
        if(v.length) return v;
      }
    }
    return null; };
  [...leaves, ...inferred].forEach(P=>{
    const Q=orphans.find(o=>!used.has(o) && o.col===P.col && pairUp(P.raw,o.raw));
    if(!Q) return;
    pairUp(P.raw,Q.raw).forEach(v=>out.variants.push(v));
    used.add(P); used.add(Q);
  });

  const base={season:first.season||"", event:first.event, disc, stage};
  const tag=(round, who)=>[base.season, base.event, disc, stage, round, id(who)].join("|");
  const push=it=>{ it.tag=tag(it.round, it.winner||it.player||it.a);
    if(!MISSING_OK.has(it.tag)) out.items.push({...base, ...it}); };

  /* a result the wrong way round: they lost, yet they're the one who plays on,
     and the player credited with the win is never seen again */
  [...leaves, ...inferred].forEach(P=>{
    if(used.has(P)) return;
    const m=shown.find(x=>x.round===d.rounds[P.col-1] && !x.isBye && id(x.loser)===id(P.raw));
    if(!m) return;
    const X=orphans.find(o=>!used.has(o) && o.match===m);
    if(!X) return;
    used.add(P); used.add(X);
    push({kind:"wrongway", round:m.round, winner:P.raw, loser:m.winner, next:d.rounds[P.col],
      level:m.winnerScore===m.loserScore, match:m});
  });

  /* a result missing from the middle of the draw */
  const L=leaves.filter(p=>!used.has(p));
  const ownOf=new Map();
  L.forEach(P=>{ const o=orphans.find(x=>!used.has(x) && x.col===P.col-1 && id(x.raw)===id(P.raw));
    if(o) ownOf.set(P,o); });
  const taken=new Set(ownOf.values());
  L.forEach(P=>{
    const c=P.col, own=ownOf.get(P);
    const cands=orphans.filter(o=>!used.has(o) && !taken.has(o) && o.col===c-1);
    const alone=L.filter(x=>x.col===c && !used.has(x)).length===1;
    /* The opponent is whoever won the match next to theirs the round before.
       Byes aren't stored, so "next to" can be either side: it only counts
       when just one neighbour is still unaccounted for. Without that, the
       opponent is certain only if this is the single result the round lacks. */
    let B=null;
    const oneShort = d.counts[c-1]===2*d.counts[c]-1;
    const room = d.counts[c-1] < 2*d.counts[c];      // the round has a result to spare
    if(!room){ /* every match of that round is there, so it's a name that's wrong */ }
    else if(own){
      const near=cands.filter(o=>Math.abs(o.idx-own.idx)===1);
      B = near.length===1 ? near[0] : (alone && cands.length===1 ? cands[0] : null);
    }
    else if(alone && cands.length===1 && (c-1===1 || oneShort)) B=cands[0];
    used.add(P); if(own) used.add(own);
    if(B){ used.add(B); push({kind:"restore", round:d.rounds[c-1], winner:P.raw, loser:B.raw}); }
    else push({kind:"opponent", round:d.rounds[c-1], winner:P.raw, next:d.rounds[c]});
  });

  /* first round: no result, and not the sort of player who gets a bye */
  const isBye=expectedByes(inferred);
  inferred.filter(p=>!used.has(p) && !isBye(p)).forEach(P=>
    push({kind:"first", round:d.rounds[0], winner:P.raw, next:d.rounds[1]}));

  /* won a round and then nothing: pair off neighbours, list the rest */
  const finished = stage!=="Main" || last==="F";
  const loose=orphans.filter(o=>!used.has(o)).concat(finished ? [] : tops);
  loose.forEach(A=>{
    if(used.has(A)) return;
    const B=loose.find(o=>o!==A && !used.has(o) && o.col===A.col && Math.abs(o.idx-A.idx)===1);
    const nextRound = A.col<top ? d.rounds[A.col] : DRAW_ORDER[DRAW_ORDER.indexOf(last)+1];
    used.add(A);
    if(B){ used.add(B);
      const [a,b] = A.idx<B.idx ? [A,B] : [B,A];
      push({kind:"open", round:nextRound, a:a.raw, b:b.raw}); }
    else push({kind:"stranded", round:nextRound, player:A.raw, won:d.rounds[A.col-1]});
  });

  /* Challenger best-loser rule: a player who doesn't send picks for their first
     match against a real opponent is replaced by the best loser of the first
     round, who comes back into the draw as an LL. So a first-round loser who
     turns up again in round two isn't a lost result, and nor is the player
     they replaced (whose first-round bye leads nowhere), up to one per comeback. */
  bestLoserRule(first, stage, d, shown, id, out);

  /* One or two of these in a draw is a lost result. A whole batch in the same
     round is how the draw was built — byes nobody marked, or a round filed
     under the wrong label — so it's said once, or not at all for byes. */
  const tally=new Map();
  out.items.forEach(it=>{ const k=it.kind+"|"+it.round; tally.set(k,(tally.get(k)||0)+1); });
  const said=new Set();
  out.items=out.items.filter(it=>{
    const k=it.kind+"|"+it.round, n=tally.get(k);
    if(it.kind==="first") return n<=2;
    if((it.kind==="opponent" || it.kind==="stranded") && n>3){
      if(said.has(k)) return false;
      said.add(k);
      it.what=it.kind; it.kind="many"; it.n=n;
      it.tag=[base.season, base.event, disc, stage, it.round, "many-"+it.what].join("|");
      return !MISSING_OK.has(it.tag);
    }
    return true;
  });
  return out;
}

/* The best-loser rule: a player with a first-round bye who doesn't send
   picks for round 2 is replaced by the best first-round loser, who comes back
   into the draw. It is used in Challenger main draws and in qualifying draws
   of any event (Brisbane 2017 and 2024 qualifying), though not every time.
   BEST_LOSER_FROM is the first season it is known in: move it back once the
   start is known. */
const BEST_LOSER_FROM = 2017;
function bestLoserRule(first, stage, d, shown, id, out){
  if(d.rounds.length<2 || !(+(first.season||0) >= BEST_LOSER_FROM)) return;
  if(stage!=="Qualifying"){
    if(stage!=="Main") return;
    const cal=calFor(first.event, first.season);
    if(!cal || !cal.challenger) return;
  }
  const r0=d.rounds[0], r1=d.rounds[1];
  const inR1=new Set();
  shown.forEach(m=>{ if(m.round!==r1) return; inR1.add(id(m.winner)); if(!m.isBye) inR1.add(id(m.loser)); });
  const back=new Set(shown.filter(m=>m.round===r0 && !m.isBye && inR1.has(id(m.loser))).map(m=>id(m.loser)));
  if(!back.size) return;
  const byeOnly=new Set(shown.filter(m=>m.round===r0 && m.isBye).map(m=>id(m.winner)));
  let room=back.size;
  out.items=out.items.filter(it=>{
    if(it.kind==="first" && it.round===r0 && back.has(id(it.winner))) return false;
    if(it.round!==r1) return true;
    if(it.kind==="stranded" && byeOnly.has(id(it.player)) && room>0){ room--; return false; }
    if(it.kind==="open" && byeOnly.has(id(it.a)) && byeOnly.has(id(it.b)) && room>1){ room-=2; return false; }
    return true;
  });
}

/* Every draw in the archive. An event from the last fortnight or so is left
   alone: its later rounds haven't been played yet. */
function deriveMissing(){
  const cut=new Date(Date.now()-16*864e5).toISOString().slice(0,10);
  const items=[], variants=new Map();
  const over=new Set();                  // draws whose final has been played
  for(const m of MATCHES) if(m.stage==="Main" && m.round==="F" && !m.isBye)
    over.add((m.season||"")+"|"+m.event+"|"+m.disc);
  for(const g of matchGroups()){
    if(!g.rows.length) continue;
    const c=calFor(g.event, g.season);
    if(c && c.date && c.date>cut && !over.has((g.season||"")+"|"+g.event+"|"+g.disc)) continue;
    let f;
    try{ f=drawFindings(g.rows); }catch(e){ continue; }
    f.items.forEach(it=>items.push(it));
    f.variants.forEach(([a,b])=>{
      if(keyOf(a)===keyOf(b)) return;
      const k=[keyOf(a),keyOf(b)].sort().join("|");
      if(!variants.has(k)) variants.set(k,{a,b,event:g.event,season:g.season,where:`${g.event} ${g.season}`}); });
  }
  const order={restore:0, wrongway:1, open:2, twice:3, opponent:4, first:5, stranded:6, many:7};
  items.sort((x,y)=>order[x.kind]-order[y.kind] || y.season.localeCompare(x.season)
    || x.event.localeCompare(y.event));
  return {items, variants:[...variants.values()]};
}

/* Put a result back. The score isn't known, so it goes in as 1–0 and is
   marked as restored; seeds, countries and rankings are copied from the
   same players' other matches at the event. */
function restoreMatch(it, winner, loser){
  const group=MATCHES.filter(m=>m.event===it.event && (m.season||"")===it.season
    && m.disc===it.disc && m.stage===it.stage);
  if(!group.length) throw new Error("That draw is no longer loaded.");
  const id=n=>idOf(n,it.disc);
  if(group.some(m=>m.round===it.round &&
      [id(m.winner),id(m.loser)].some(k=>k===id(winner)||k===id(loser))))
    throw new Error("One of those players already has a result in that round.");
  const seen=nm=>{
    for(const m of group) for(const s of ["winner","loser"])
      if(id(m[s])===id(nm)) return {seed:m[s+"Seed"], country:m[s+"Country"], rank:m[s+"Rank"]};
    return {seed:"", country:it.disc==="Doubles"
      ? String(nm).split("/").map(p=>canonCountry(p.trim())).join("/") : canonCountry(nm), rank:""}; };
  const w=seen(winner), l=seen(loser);
  const row={id:++ROW_ID, season:it.season, event:it.event, round:it.round, disc:it.disc, stage:it.stage,
    week:group[0].week||"", winnerSeed:w.seed||"", winner, winnerCountry:w.country||"",
    loserSeed:l.seed||"", loser, loserCountry:l.country||"",
    winnerScore:1, loserScore:0, winnerSC:0, loserSC:0, winnerRank:w.rank??"", loserRank:l.rank??"",
    method:"restored", isBye:false, tied:false};
  row.level = MAIN_LEVELS[row.round]!==undefined ? MAIN_LEVELS[row.round]
            : (QUAL_LEVELS[row.round]!==undefined ? QUAL_LEVELS[row.round] : 0);

  /* Matches are kept in draw order, so the row goes where the draw puts it:
     ahead of the first match in its round fed from further down. */
  const rounds=[...new Set(group.map(m=>m.round).concat(row.round))]
    .sort((a,b)=>DRAW_ORDER.indexOf(a)-DRAW_ORDER.indexOf(b));
  const ri=rounds.indexOf(row.round);
  const same=group.filter(m=>m.round===row.round);
  const prev=ri>0 ? group.filter(m=>m.round===rounds[ri-1]) : [];
  const next=ri<rounds.length-1 ? group.filter(m=>m.round===rounds[ri+1]) : [];
  const fedFrom=m=>{ let k=Infinity;
    prev.forEach((p,i)=>{ if(id(p.winner)===id(m.winner) || id(p.winner)===id(m.loser)) k=Math.min(k,i); });
    return k; };
  const goesTo=m=>next.findIndex(n=>id(n.winner)===id(m.winner) || id(n.loser)===id(m.winner));
  let before=null, after=null;
  const mine=fedFrom(row);
  if(mine<Infinity) before=same.find(m=>fedFrom(m)>mine) || null;
  else { const to=goesTo(row);
    if(to>=0) before=same.find(m=>goesTo(m)>to) || null; }
  if(!before) after=same[same.length-1] || null;
  let at;
  if(before) at=MATCHES.indexOf(before);
  else if(after) at=MATCHES.indexOf(after)+1;
  else {
    const pf=prev.length ? MATCHES.indexOf(prev[0]) : -1, pl=prev.length ? MATCHES.indexOf(prev[prev.length-1]) : -1;
    const nl=next.length ? MATCHES.indexOf(next[next.length-1]) : -1;
    at = pf<0 ? (nl<0 ? MATCHES.length : nl+1) : (nl>=0 && nl<pf ? pf : pl+1);
  }
  MATCHES.splice(at,0,row);
  MATCH_DIRTY.add(it.season||"unknown");
  reindex();
  return row;
}

/* ------------------------------------------------------------------
   NAMES THAT NEVER APPEAR IN A RANKING
   Everyone in a draw is ranked at some point, so a name that turns up in
   matches and never in a ranking list is almost always a typo. The nearest
   ranked spellings are offered, closest first.
   ------------------------------------------------------------------ */
const UNKNOWN_OK = new Set();       // names you've confirmed are fine as they are

function editDistance(a,b){
  a=String(a); b=String(b);
  if(a===b) return 0;
  if(Math.abs(a.length-b.length)>4) return 99;
  const prev=new Array(b.length+1);
  for(let j=0;j<=b.length;j++) prev[j]=j;
  for(let i=1;i<=a.length;i++){
    let last=prev[0]; prev[0]=i;
    for(let j=1;j<=b.length;j++){
      const tmp=prev[j];
      prev[j]=Math.min(prev[j]+1, prev[j-1]+1, last+(a[i-1]===b[j-1]?0:1));
      last=tmp;
    }
  }
  return prev[b.length];
}

function rankedKeys(){
  const set=new Set();
  for(const w of WEEKS) for(const r of (w.list||[])) set.add(keyOf(r.name));
  return set;
}

function deriveUnknownPlayers(){
  const ranked=rankedKeys();
  if(!ranked.size) return [];                 // no rankings loaded, so nothing to check against

  const seen=new Map();                       // key -> {matches, events}
  const note=(nm, r)=>{
    const k=keyOf(nm);
    if(!k || isByeName(k) || ranked.has(k) || UNKNOWN_OK.has(k)) return;
    if(!seen.has(k)) seen.set(k,{key:k, name:canonName(nm), matches:0, events:new Set()});
    const e=seen.get(k); e.matches++; e.events.add(`${r.event} ${r.season||""}`.trim());
  };
  for(const r of MATCHES){
    if(r.disc==="Doubles"){
      r.winner.split("/").forEach(x=>note(x.trim(), r));
      r.loser .split("/").forEach(x=>note(x.trim(), r));
    } else { note(r.winner, r); note(r.loser, r); }
  }
  if(!seen.size) return [];

  /* Candidates are every ranked name, but the ones already in this player's own
     events come first \u2014 a misspelling usually sits beside its correct form in
     the same draw. */
  const rankedList=[...ranked].map(k=>({key:k, name:canonName(k)}));
  const inEvent=new Map();
  for(const r of MATCHES){
    const ev=`${r.event} ${r.season||""}`.trim();
    const add=nm=>{ const k=keyOf(nm);
      if(!ranked.has(k)) return;
      if(!inEvent.has(ev)) inEvent.set(ev,new Set());
      inEvent.get(ev).add(k); };
    if(r.disc==="Doubles"){ r.winner.split("/").forEach(x=>add(x.trim())); r.loser.split("/").forEach(x=>add(x.trim())); }
    else { add(r.winner); add(r.loser); }
  }

  return [...seen.values()].map(e=>{
    const near=new Set();
    e.events.forEach(ev=>(inEvent.get(ev)||new Set()).forEach(k=>near.add(k)));
    const score=c=>{
      const d=editDistance(e.key, c.key);
      return d + (near.has(c.key) ? -0.5 : 0);      // same event breaks a tie
    };
    const picks=rankedList
      .map(c=>({...c, d:editDistance(e.key,c.key), s:score(c)}))
      .filter(c=>c.d<=Math.max(2, Math.round(e.key.length*0.34)))
      .sort((a,b)=>a.s-b.s)
      .slice(0,3);
    return {...e, events:[...e.events], suggestions:picks};
  }).sort((a,b)=>b.matches-a.matches);
}

function deriveTourGaps(){
  const by=new Map();
  for(const w of WEEKS){
    const s=w.season||"";
    if(!by.has(s)) by.set(s,{S:new Map(), D:new Map()});
    by.get(s)[(w.tour||"Singles")==="Doubles"?"D":"S"].set(w.name, w);
  }
  const out=[];
  for(const [season,{S,D}] of by){
    if(!S.size || !D.size) continue;
    for(const [name,w] of S) if(!D.has(name)) out.push({season, week:name, has:"Singles", missing:"Doubles", date:w.date});
    for(const [name,w] of D) if(!S.has(name)) out.push({season, week:name, has:"Doubles", missing:"Singles", date:w.date});
  }
  return out.filter(g=>!GAP_OK.has(gapTag(g)))
    .sort((a,b)=> (b.season||"").localeCompare(a.season||"") ||
      ((a.date&&b.date) ? a.date-b.date : String(a.week).localeCompare(String(b.week))));
}
function unpin(key, field){
  const p=PINS.get(key); if(!p) return;
  delete p[field];
  if(!p.name && !p.country) PINS.delete(key);
  const e=REG.get(key);
  if(e){ e.pinned = PINS.has(key);
    if(!p.name)    e.name    = topOf(e.names)    || e.name;
    if(!p.country) e.country = topOf(e.countries) || e.country; }
}

function issueCount(){
  const i = deriveIssues();
  return i.countryConflicts.length + i.nameVariants.length + i.tourGaps.length
       + i.eventProblems.length + i.dateProblems.length + i.renames.length
       + i.unknowns.length + i.dupes.length + i.pending.length
       + i.missing.items.length + i.missing.variants.length;
}

/* ==================================================================
   CSV
   ================================================================== */
function csvCell(v){ const s=String(v??""); return /[",\n]/.test(s)?'"'+s.replace(/"/g,'""')+'"':s; }
function downloadCsv(cols, rows, filename){
  if(!rows.length){ alert("Nothing to download \u2014 that table is empty."); return; }
  const lines=[cols.map(c=>csvCell(c.h)).join(",")];
  rows.forEach(r=>lines.push(cols.map(c=>csvCell(c.csv?c.csv(r):r[c.k])).join(",")));
  const blob=new Blob(["\uFEFF"+lines.join("\r\n")],{type:"text/csv;charset=utf-8"});
  const url=URL.createObjectURL(blob), a=document.createElement("a");
  a.href=url; a.download=filename; document.body.appendChild(a); a.click(); a.remove();
  setTimeout(()=>URL.revokeObjectURL(url),1000);
}
/* ==================================================================
   TABLE DEFINITIONS
   ================================================================== */
function renderLuck(){
  if(!viewOn("v-luck")) return;
  const mount=$("luckMount"); if(!mount) return;
  mount.innerHTML="";
  const allSeasons=[...new Set(MATCHES.map(m=>m.season).filter(Boolean))].sort((a,b)=>b.localeCompare(a));
  if(LUCK_UI.season===null) LUCK_UI.season = allSeasons[0] || "";
  const rows=luckTable(LUCK_UI.season);
  if(!rows.length){
    mount.innerHTML=`<div class="empty"><strong>Nothing to measure</strong>Draw luck needs completed draws.</div>`;
    return;
  }
  const p=document.createElement("p"); p.className="lede";
  p.textContent="Each champion is moved to every other slot in turn, swapping with whoever was there, and the "
    +"whole draw is replayed from the recorded scores. A low figure means the draw opened up for them; a high "
    +"one means they would have won it from almost anywhere.";
  mount.appendChild(p);

  const seasons=allSeasons;
  const bar=document.createElement("div"); bar.className="controls";
  if(seasons.length>1)
    bar.appendChild(field("Season", selectOf([["","All seasons"]].concat(seasons.map(x=>[x,x])),
      LUCK_UI.season, v=>{LUCK_UI.season=v; renderLuck();}), "sm"));
  bar.appendChild(field("Discipline", selectOf([["","Both"],["Singles","Singles"],["Doubles","Doubles"]],
    LUCK_UI.disc, v=>{LUCK_UI.disc=v; renderLuck();}), "sm"));
  const dl=document.createElement("button"); dl.className="btn"; dl.textContent="Download CSV";
  bar.appendChild(field("", dl));
  mount.appendChild(bar);

  const shown=rows.filter(r=>!LUCK_UI.disc || r.disc===LUCK_UI.disc);
  const COLS=[
    {k:"pct",h:"Would have won from",render:r=>{
      const d=document.createElement("div"); d.className="wl";
      const b=document.createElement("div"); b.className="wlbar";
      const i2=document.createElement("i"); i2.style.width=r.pct+"%"; b.appendChild(i2);
      const s2=document.createElement("span"); s2.className="wlpct"; s2.textContent=r.pct+"%";
      d.appendChild(b); d.appendChild(s2); return d;}, csv:r=>r.pct+"%"},
    {k:"wins",h:"Slots",cls:"num"},{k:"slots",h:"of",cls:"num"},
    {k:"champion",h:"Champion",render:r=>nameLinks(r.champion,r.disc), csv:r=>r.champion},
    {k:"event",h:"Tournament",render:r=>{
      const b=document.createElement("button"); b.className="linkish"; b.textContent=r.event;
      b.addEventListener("click",()=>showEvent(r.event, r.season)); return b;}, csv:r=>r.event},
    {k:"disc",h:"Draw"},{k:"season",h:"Season",cls:"mono"}];
  dl.addEventListener("click",()=>downloadCsv(COLS, shown, "draw-luck.csv"));
  mount.appendChild(tableOf(COLS, shown));
  const hint=document.createElement("p"); hint.className="hint";
  hint.textContent="Nobody can go further than they actually did, since no figures exist for rounds they "
    +"never reached \u2014 so these read a little kindly toward champions.";
  mount.appendChild(hint);

  const sh=document.createElement("h3"); sh.className="sec"; sh.textContent="How seeds fare";
  mount.appendChild(sh);
  const sp=document.createElement("p"); sp.className="lede";
  sp.textContent="Main-draw record by seeding band, which is as much a question about the seeding as about "
    +"the players. Every match counts both sides, so the columns add up across the table.";
  mount.appendChild(sp);
  const seedRowsNow=seedRows(LUCK_UI.season, LUCK_UI.disc);
  mount.appendChild(tableOf([{k:"band",h:"Seeding"},{k:"played",h:"Matches",cls:"num"},
    {k:"w",h:"W",cls:"num"},{k:"l",h:"L",cls:"num"},{k:"pct",h:"Win rate",cls:"num"},
    {k:"titles",h:"Titles",cls:"num"},{k:"finals",h:"Finals lost",cls:"num"}], seedRowsNow));
}
/* Replaying every draw in the archive takes a few seconds, so the tab opens on
   the newest season and All is a click away. */
const LUCK_UI={season:null, disc:""};

/* Manager names come from the calendar rather than the match data, so the
   player merge doesn't reach them. Renaming rewrites every row, which merges
   two spellings when the new name already exists. */
function renameManager(from, to){
  CAL_INDEX=null;
  let n=0;
  CALENDAR.forEach(c=>{ if(c.manager===from){ c.manager=to; n++; } });
  return n;
}

function renderManagerMerge(mount){
  if(!EDIT) return;
  const names=[...new Set(CALENDAR.map(c=>c.manager).filter(Boolean))].sort(
    (a,b)=>a.toLowerCase().localeCompare(b.toLowerCase()));
  if(names.length<2) return;

  const box=document.createElement("details");
  box.className="panel"; box.style.margin="0 0 18px";
  const sum=document.createElement("summary");
  sum.style.cssText="cursor:pointer;font-family:'IBM Plex Mono',monospace;font-size:10.5px;"
    +"letter-spacing:.16em;text-transform:uppercase;color:var(--slate)";
  sum.textContent="Rename or merge a manager";
  box.appendChild(sum);

  const p=document.createElement("p"); p.className="lede"; p.style.margin="12px 0 8px";
  p.textContent="Pick the name to change and type what it should be. If that name already exists "
    +"the two are merged. This rewrites the calendar, so save afterwards.";
  box.appendChild(p);

  const bar=document.createElement("div"); bar.className="controls";
  const from=selectOf(names.map(x=>[x,`${x} (${CALENDAR.filter(c=>c.manager===x).length})`]),
    names[0], ()=>{});
  const to=document.createElement("input");
  to.type="text"; to.placeholder="Correct name\u2026"; to.setAttribute("list","mgrNames");
  const dl=document.createElement("datalist"); dl.id="mgrNames";
  names.forEach(x=>{ const o=document.createElement("option"); o.value=x; dl.appendChild(o); });
  box.appendChild(dl);
  const go=document.createElement("button"); go.className="btn primary"; go.textContent="Apply";
  go.addEventListener("click",()=>{
    const a=from.value, b=to.value.trim();
    if(!b || a===b) return;
    const exists=names.includes(b);
    const count=CALENDAR.filter(c=>c.manager===a).length;
    if(!confirm(exists
      ? `Merge ${a} into ${b}? ${count} tournaments will move across, and ${a} will no longer exist.`
      : `Rename ${a} to ${b} across ${count} tournaments?`)) return;
    snapshot("manager rename");
    const moved=renameManager(a,b);
    markDirty(); refreshAll();
    saveMsg(`${exists?"Merged":"Renamed"} ${a} \u2192 ${b} across ${moved} tournaments.`);
  });
  bar.appendChild(field("Change", from, "md"));
  bar.appendChild(field("To", to, "md"));
  bar.appendChild(field("", go));
  box.appendChild(bar);
  mount.appendChild(box);
}

function renderManagers(){
  if(!viewOn("v-managers")) return;
  const mount=$("mgrMount"); if(!mount) return;
  mount.innerHTML="";
  const seasons=calSeasons();
  if(!seasons.length){
    mount.innerHTML=`<div class="empty"><strong>No calendar loaded</strong>Manager credits come from the calendar.</div>`;
    return;
  }
  /* "" means every season and is a valid choice, so it mustn't be treated as
     an unknown one and snapped back to the newest year. */
  if(CAL_UI.mgrSeason===undefined) CAL_UI.mgrSeason=currentSeason(seasons);
  if(CAL_UI.mgrSeason && !seasons.includes(CAL_UI.mgrSeason)) CAL_UI.mgrSeason=currentSeason(seasons);
  renderManagerMerge(mount);
  const bar=document.createElement("div"); bar.className="controls";
  bar.appendChild(field("Season", selectOf([["","All seasons"]].concat(seasons.map(s=>[s,s])),
    CAL_UI.mgrSeason, v=>{CAL_UI.mgrSeason=v; renderManagers();}), "sm"));
  const dl=document.createElement("button"); dl.className="btn"; dl.textContent="Download CSV";
  bar.appendChild(field("", dl));
  mount.appendChild(bar);
  mgrCss();
  const sea=CAL_UI.mgrSeason, rows=managerRows(sea);
  /* All seasons is a long table, so there the charts come first */
  if(!sea) managerCharts(mount);
  const COLS=[{k:"manager",h:"Manager",render:r=>{
      const b=document.createElement("button"); b.className="linkish"; b.textContent=r.manager;
      b.addEventListener("click",()=>showManager(r.manager)); return b;
    }, csv:r=>r.manager},
    {k:"events",h:"Tournaments",cls:"num",desc:true},
    {k:"slam",h:"Slams",cls:"num",desc:true}, {k:"masters",h:"Masters",cls:"num",desc:true},
    {k:"atp",h:"Other ATP",cls:"num",desc:true}, {k:"ch",h:"Challengers",cls:"num",desc:true},
    ...(rows.some(r=>r.awards) ? [{k:"awards",h:"Awards",cls:"num",desc:true,
      render:r=>`<span title="${esc(r.awardList.join("\n"))}">${r.awards}</span>`, csv:r=>r.awards}] : []),
    ...(sea ? [
      {k:"ran",h:"Ran",sortAs:"lastOn",cls:"mgrran",render:r=>{
        const s=document.createElement("span");
        r.runs.forEach((c,i)=>{ const one=document.createElement("span"); one.className="one"; one.append(runLink(c), i<r.runs.length-1?",":""); s.append(one, " "); }); return s;
      }, csv:r=>r.runs.map(c=>c.name).join(", ")}]
    : [
      {k:"most",h:"Ran most",sortAs:"mostN",desc:true,render:r=>{
        if(!r.most) return "\u2014";
        const s=document.createElement("span"), b=document.createElement("button"); b.className="linkish"; b.textContent=r.most.id;
        b.addEventListener("click",()=>showTourney(r.most.id)); s.append(b, ` \u00d7${r.most.n}`); return s;
      }, csv:r=>r.most?`${r.most.id} x${r.most.n}`:""},
      {k:"lastOn",h:"Last run",desc:true,render:r=>nowMark(r.lastOn>=yearAgo(),
        new Date(r.lastOn+"T12:00Z").toLocaleDateString("en-CA",{month:"short",year:"numeric",timeZone:"UTC"}), r.lastRun.name), csv:r=>r.lastOn},
      {k:"seasons",h:"Seasons",cls:"num",desc:true},
      {k:"span",h:"Active",cls:"mono",sortAs:"first"},
      {k:"perSeason",h:"Per season",cls:"num",desc:true}])];
  /* Only the table is redrawn when it is sorted, so the page stays where it is */
  const holder=document.createElement("div"); mount.appendChild(holder);
  const draw=()=>{
    let st=CAL_UI.mgrSort||{k:"events",dir:-1};
    if(!COLS.some(c=>c.k===st.k)) st={k:"events",dir:-1};
    const by=(COLS.find(c=>c.k===st.k).sortAs)||st.k, text=typeof (rows[0]||{})[by]==="string";
    rows.sort((a,b)=>(text ? String(a[by]).toLowerCase().localeCompare(String(b[by]).toLowerCase()) : a[by]-b[by])*st.dir
      || b.events-a.events || a.manager.localeCompare(b.manager));
    const x=holder.firstChild ? holder.firstChild.scrollLeft : 0;      // a phone has scrolled to get to this heading
    const table=tableOf(COLS, rows, {sort:st, onSort:c=>{ CAL_UI.mgrSort={k:c.k, dir: st.k===c.k ? -st.dir : (c.desc?-1:1)}; draw(); }});
    table.classList.add("mgrtable"); holder.replaceChildren(table); table.scrollLeft=x;
  };
  draw();
  dl.addEventListener("click",()=>downloadCsv(COLS, rows, "managers.csv"));
  const p=document.createElement("p"); p.className="hint";
  const noName=CALENDAR.filter(c=>(!sea||c.season===sea) && !c.manager && !toCome(c)).length;
  const next=sea ? CALENDAR.filter(c=>c.season===sea && toCome(c)) : [], open=next.filter(c=>!c.manager).length;
  const oneYear=sea ? 0 : rows.filter(r=>r.seasons===1).length, team=rows.reduce((n,r)=>n+r.team,0), count=(n,one,many)=>`${n} ${n===1?one:many}`;
  p.textContent=`${count(rows.length,"manager","managers")} \u00b7 ${count(rows.reduce((n,r)=>n+r.events,0),"tournament","tournaments")}`
    + (oneYear?` \u00b7 ${oneYear} ran tournaments in a single season`:"")
    + (noName?` \u00b7 ${noName} more ${noName===1?"has":"have"} no manager on record`:"")
    + (next.length?` \u00b7 ${next.length} not played yet`:"")
    + (open?` \u00b7 ${open} still without a manager`:"") + "."
    + " Other ATP is the 250s, the 500s, the Olympics and the ATP Finals."
    + (team?` ${count(team,"team event or exhibition counts","team events and exhibitions count")} only under Tournaments.`:"");
  mount.appendChild(p);
  if(sea) managerCharts(mount);
}

function runLink(c){
  if(!eventMatchCount(c.event, c.season)){ const s=document.createElement("span"); s.className="dim"; s.textContent=c.name; return s; }
  const b=document.createElement("button"); b.className="linkish"; b.textContent=c.name;
  b.addEventListener("click",()=>showEvent(c.event,c.season)); return b;
}
/* How many people it takes, season by season. A year only just under way says
   nothing yet, so it waits until it has some tournaments behind it. */
function managerCharts(mount){
  gameCss();
  const by=new Map();
  CALENDAR.forEach(c=>{ if(!c.manager || toCome(c)) return;
    if(!by.has(c.season)) by.set(c.season,new Map()); const m=by.get(c.season), k=keyOf(c.manager); m.set(k,(m.get(k)||0)+1); });
  const now=todayISO().slice(0,4);
  const pts=[...by].map(([season,m])=>{ const n=[...m.values()].sort((a,b)=>b-a), all=n.reduce((a,b)=>a+b,0);
    return {season, managers:m.size, all, top:Math.round(100*n.slice(0,5).reduce((a,b)=>a+b,0)/all)}; })
    .filter(p=>p.season<now || p.all>=40).sort((a,b)=>a.season.localeCompare(b.season));
  if(pts.length<2) return;
  const grid=document.createElement("div"); grid.className="gbgrid2 mgrcharts";
  const go=p=>{ CAL_UI.mgrSeason=p.x; renderManagers(); window.scrollTo(0,0); };
  grid.appendChild(gameCard("Managers each season", seasonBars(pts.map(p=>({x:p.season, y:p.managers, tip:`${p.season}: ${p.managers} managers, ${p.all} tournaments.`})),
    {label:"Managers each season", onClick:go, go:p=>`Show ${p.x}`}), "People who ran at least one tournament."));
  grid.appendChild(gameCard("Run by the five busiest (%)", seasonBars(pts.map(p=>({x:p.season, y:p.top, tip:`${p.season}: ${p.top}% of ${p.all} tournaments.`})),
    {label:"Share of tournaments run by the five busiest managers", onClick:go, go:p=>`Show ${p.x}`}), "The share of the season\u2019s tournaments run by its five busiest managers."));
  mount.appendChild(grid);
}
function mgrCss(){
  if($("mgrCss")) return;
  const st=document.createElement("style"); st.id="mgrCss";
  st.textContent=`
.mgrcharts{margin:4px 0 22px}
.hint + .mgrcharts{margin-top:26px}
.mgrtable .one{white-space:nowrap}
.mgrtable td.mgrran{white-space:normal;min-width:300px;line-height:1.7}
.mgrtable td{vertical-align:top}
.mgrtable .nowmark{white-space:nowrap}
@media(max-width:700px){
  .mgrtable th:first-child,.mgrtable td:first-child{position:sticky;left:0;z-index:1;background:var(--court)}
  .mgrtable thead th:first-child{z-index:3}
  .mgrtable td.mgrran{white-space:nowrap;min-width:0}
  .gbgrid2.mgrcharts{display:flex;gap:12px;overflow-x:auto;scroll-snap-type:x mandatory}
  .mgrcharts .gbcard{flex:0 0 90%;scroll-snap-align:start}
}
`;
  document.head.appendChild(st);
}

/* Still around? A player is if they're on the newest ranking list, a pair if
   they've played a match together in the past year. Neither depends on the
   filters above the table. */
const yearAgo = () => { const t=todayISO(); return (t.slice(0,4)-1)+t.slice(4); };
const nowMark = (on, text, tip) =>
  `<span class="nowmark${on?" on":""}" title="${esc(tip)}">${esc(text)}</span>`;
const RANK_COL = {k:"rankNow",h:"Ranking",render:r=>r.rankNow
    ? nowMark(true, "#"+r.rankNow, "On the newest ranking list") : nowMark(false, "NR", "Not on the newest ranking list"),
  csv:r=>r.rankNow||"NR"};
const LAST_COL = {k:"lastOn",h:"Last played",desc:true,render:r=>r.lastOn
    ? nowMark(r.lastOn>=yearAgo(), new Date(r.lastOn+"T12:00Z").toLocaleDateString("en-CA",{month:"short",year:"numeric",timeZone:"UTC"}),
        r.lastOn>=yearAgo() ? "Played together in the past year" : "Not together in the past year")
    : "\u2014", csv:r=>r.lastOn};
const HIGH_COL = {k:"high",h:"Career high",cls:"num",
  render:r=>r.high===""?"\u2014":`<span title="First reached: ${esc(weekLabel(r.highW))}">#${r.high}</span>`, csv:r=>r.high};
/* A won-lost record in one column. A spreadsheet still gets the two numbers. */
const joinCol = (k, h, w, l) => ({k, h, cls:"num", sortAs:w, desc:true,
  render:r=>r[w]||r[l] ? `${r[w]}\u2013${r[l]}` : "\u2014", csv:r=>`${r[w]}\u2013${r[l]}`,
  split:[{h:h+" W",csv:r=>r[w]},{h:h+" L",csv:r=>r[l]}]});
const forSheet = cols => cols.flatMap(c=>c.split||[c]);
const RECORD_COLS = [
  {k:"w",h:"W",cls:"num",desc:true}, {k:"l",h:"L",cls:"num",desc:true},
  {k:"pct",h:"Win %",render:r=>wlBar(r.w,r.l),
    csv:r=>(r.w+r.l)?Math.round(r.w/(r.w+r.l)*100)+"%":"",desc:true},
  {k:"titles",h:"Titles",cls:"num",desc:true},
  {k:"slams",h:"Slams",cls:"num",desc:true}, {k:"masters",h:"Masters",cls:"num",desc:true},
  {k:"finals",h:"Finals lost",cls:"num",desc:true}, {k:"sfs",h:"Semis lost",cls:"num",desc:true},
  {k:"played",h:"Tournaments",cls:"num",desc:true},
  {k:"active",h:"Active",cls:"mono",sortAs:"y0"}];
const SURFACE_COLS = [
  {k:"surf_H",h:"Hard",cls:"mono",sortAs:"surfw_H",desc:true},
  {k:"surf_CL",h:"Clay",cls:"mono",sortAs:"surfw_CL",desc:true},
  {k:"surf_G",h:"Grass",cls:"mono",sortAs:"surfw_G",desc:true},
  {k:"surf_IH",h:"Indoor",cls:"mono",sortAs:"surfw_IH",desc:true},
  {k:"bestSurface",h:"Best surface",sortAs:"bestSurfacePct",desc:true}];
const QUALIFYING_COLS = [
  joinCol("asQ","As qualifier","mdQw","mdQl"), joinCol("asLL","As lucky loser","mdLLw","mdLLl"),
  joinCol("qual","Qualifying","qw","ql"), {k:"qualified",h:"Times qualified",cls:"num",desc:true}];
const LAST_TITLE_COL = {k:"lastTitle",h:"Latest title",sortAs:"lastTitleOn",desc:true};
/* Puts the current ranking on each row; "" for a player who isn't ranked. */
function withRank(rows, tour){
  const w=latestWeek(tour), by=new Map();
  ((w&&w.list)||[]).forEach(r=>{ const k=keyOf(r.name); if(!by.has(k)) by.set(k,r.rank); });
  const ever=rankCareers(tour);
  rows.forEach(r=>{ const c=ever.get(r.key); r.rankNow=by.get(r.key)||""; r.high=c?c.high:""; r.highW=c?c.highW:null; });
  return rows;
}
/* The All / yes / no filter beside those columns. */
const nowPick = (want, on) => !want || (want==="1")===!!on;

const PLAYER_COLS = [
  {k:"player",h:"Player",render:r=>{
      const b=document.createElement("button"); b.className="linkish"; b.textContent=r.player;
      b.addEventListener("click",()=>showPlayer(r.player,"Singles")); return b;
    }, csv:r=>r.player},
  {k:"country",h:"Country",cls:"ctry"},
  RANK_COL, ...RECORD_COLS, HIGH_COL, ...PICK_COLS,
  joinCol("top10","vs Top 10","t10w","t10l"),
  ...QUALIFYING_COLS, ...SURFACE_COLS,
  {k:"streak",h:"Longest run",cls:"num",desc:true},
  LAST_TITLE_COL
];

const TEAM_COLS = [
  {k:"team",h:"Team",render:r=>nameLinks(r.team,"Doubles"), csv:r=>r.team},
  LAST_COL,
  ...RECORD_COLS, ...PICK_COLS, ...QUALIFYING_COLS, ...SURFACE_COLS,
  LAST_TITLE_COL
];

/* The Doubles tab's "Players" view: each player's doubles record, whoever
   the partner was. Same figures as the team view, plus how many partners. */
const DPLAYER_COLS = [
  {k:"player",h:"Player",render:r=>{
      const b=document.createElement("button"); b.className="linkish"; b.textContent=r.player;
      b.addEventListener("click",()=>showPlayer(r.player,"Doubles")); return b;
    }, csv:r=>r.player},
  {k:"country",h:"Country",cls:"ctry"},
  RANK_COL]
  .concat(RECORD_COLS, {k:"partners",h:"Partners",cls:"num",desc:true}, HIGH_COL,
    TEAM_COLS.filter(c=>c.k!=="team" && c!==LAST_COL && !RECORD_COLS.includes(c)));

/* The columns follow the Events filter: the main-draw views drop the
   qualifying columns, and a qualifying view keeps only what means something
   there (its W\u2013L is the qualifying record, "Times Qualified" its titles). */
const QUAL_VIEW_COLS = new Set(["player","team","country","rankNow","high","lastOn","partners","active","played",
  "w","l","pct","qualified","surf_H","surf_CL","surf_G","surf_IH","bestSurface","streak","picks","sets"]);
const QUAL_ONLY_COLS = new Set(["qual","qualified"]);
function colsFor(cols, level, surface, span){
  const drop=new Set();
  if(level && level!=="all" && !isQualLevel(level)) QUAL_ONLY_COLS.forEach(k=>drop.add(k));
  if(level==="gs" || level==="ch"){ drop.add("slams"); drop.add("masters"); }       // every title, or none
  if(surface) SURFACE_COLS.forEach(c=>drop.add(c.k));                               // the record is that surface's already
  if(Array.isArray(span) && span[0] && span[0]===span[1]) drop.add("active");
  return cols.filter(c=>!drop.has(c.k) && (!isQualLevel(level) || QUAL_VIEW_COLS.has(c.k)));
}
const playerLevel = () => val("pLevel") || "atp";
const teamLevel   = () => val("tLevel") || "atp";
const teamView    = () => val("tView") || "teams";
const playerCols  = () => colsFor(PLAYER_COLS, playerLevel(), val("pSurf"), yearSpan("pFrom","pTo"));
const teamCols    = () => colsFor(teamView()==="players" ? DPLAYER_COLS : TEAM_COLS, teamLevel(), val("tSurf"), yearSpan("tFrom","tTo"));

const TITLE_COLS = [
  {k:"event",h:"Event",render:r=>{
      const b=document.createElement("button"); b.className="linkish"; b.textContent=r.event;
      b.addEventListener("click",()=>showEvent(r.event, r.season)); return b;
    }, csv:r=>r.event},
  {k:"season",h:"Season",cls:"mono"},
  {k:"surface",h:"Surface",render:r=>r.surface
    ? `<span class="surf ${esc(r.surface)}">${esc(r.surface)}</span> ${esc(SURFACE_NAME[r.surface]||"")}`
    : "\u2014", csv:r=>SURFACE_NAME[r.surface]||""},
  {k:"sWinner",h:"Singles Winner",cls:"win",
    render:r=>r.sWinner?nameLinks(r.sWinner,"Singles"):"\u2014", csv:r=>r.sWinner}, {k:"sFinalist",h:"Singles Finalist"},
  {k:"sSF1",h:"Singles SF",cls:"dim"}, {k:"sSF2",h:"Singles SF",cls:"dim"},
  {k:"dWinner",h:"Doubles Winner",cls:"win",
    render:r=>r.dWinner?nameLinks(r.dWinner,"Doubles"):"\u2014", csv:r=>r.dWinner}, {k:"dFinalist",h:"Doubles Finalist"},
  {k:"dSF1",h:"Doubles SF",cls:"dim"}, {k:"dSF2",h:"Doubles SF",cls:"dim"}
];


/* ==================================================================
   RANKINGS
   Two parallel tours, singles and doubles, sharing one implementation.
   A week is identified by tour + season + name, so "January 5th" in one
   year never collides with "January 5th" in another.
   ================================================================== */

const MONTHS = {january:0,february:1,march:2,april:3,may:4,june:5,july:6,
  august:7,september:8,october:9,november:10,december:11};

/* Week names read like "August 3rd". Turning them into real dates keeps the
   list, the charts and "most recent" in true chronological order instead of
   whatever order they happened to be pasted in. */
function weekDate(name, season){
  const m = String(name||"").match(/([A-Za-z]+)\s+(\d{1,2})\s*(st|nd|rd|th)?/i);
  if(!m) return null;
  const mo = MONTHS[m[1].toLowerCase()];
  if(mo === undefined) return null;
  const yr = parseInt(season,10);
  return new Date(isNaN(yr)?2000:yr, mo, parseInt(m[2],10));
}

const tourWeeks   = tour => WEEKS.filter(w => (w.tour||"Singles") === tour);
const weekLabel   = w => w ? w.name + (w.season ? ` ${w.season}` : "") + (w.est ? " (est.)" : "") : "";
const EST_NOTE = "Estimated ranking. The original lists from 2007 to 2010 are lost, so these are rebuilt from the results and the points of the time.";
const EST_NOTE_2006 = "Estimated ranking. The lists before 6 March 2006 are lost, so this one is rebuilt from the draws, with round points that fit the later lists.";
const estNote = w => (w && String(w.season)==="2006") ? EST_NOTE_2006 : EST_NOTE;
/* A history entry keeps its week under .week, not .name, so it needs its own
   label helper — using weekLabel on one silently produced "undefined 2026". */
const histLabel   = h => h ? h.week + (h.season ? ` ${h.season}` : "") + (h.est ? " (est.)" : "") : "";
const weekId      = w => `${w.tour||"Singles"}|${w.season||""}|${w.name}`;
const tourSeasons = tour => [...new Set(tourWeeks(tour).map(w=>w.season).filter(Boolean))]
                              .sort((a,b)=>b.localeCompare(a));   // newest first
/* Weeks are held in date order, so the newest on a tour is simply the last. */
function latestWeek(tour){
  const t=tourWeeks(tour);
  return t.length ? t[t.length-1] : null;
}

/* How many calendar weeks each posted list stood for. Lists aren't posted
   every week (fortnightly stretches, the off-season), so a list counts for
   every week until the next one appears. The 2020 ranking freeze
   (16 March to 24 August 2020) is not counted at all, so the last list
   before it counts for one week only. The newest list counts for one. */
const FREEZE_FROM = new Date(2020,2,16), FREEZE_TO = new Date(2020,7,24);
const WEEK_MS = 7*864e5;
function weekSpans(ws){
  return ws.map((w,i)=>{
    const n=ws[i+1];
    if(!n || !(w.date instanceof Date) || !(n.date instanceof Date)) return 1;
    let wk=Math.round((n.date-w.date)/WEEK_MS);
    if(w.date<FREEZE_TO && n.date>FREEZE_FROM){
      const lo=Math.max(w.date,FREEZE_FROM), hi=Math.min(n.date,FREEZE_TO);
      if(hi>lo) wk-=Math.round((hi-lo)/WEEK_MS);
    }
    return Math.max(wk,0);
  });
}

function sortWeeks(){
  WEEKS.forEach((w,i)=>{ w._i = i; if(w.date===undefined) w.date = weekDate(w.name, w.season); });
  WEEKS.sort((a,b)=>{
    if(a.date && b.date) return a.date - b.date;
    if(a.date) return -1;
    if(b.date) return 1;
    return a._i - b._i;
  });
}

/* One player's whole ranking record on a tour, oldest first. */
function playerHistory(tour, name){
  const k = keyOf(name), out = [];
  let prev = null;
  const ws = tourWeeks(tour), span = weekSpans(ws);
  ws.forEach((w,i)=>{
    const hit = (w.list||[]).find(r => keyOf(r.name) === k);
    if(!hit){ prev = null; return; }
    out.push({week:w.name, season:w.season, date:w.date, i, est:!!w.est, rank:hit.rank, span:span[i],
      points:hit.points, move: prev===null ? null : prev-hit.rank});
    prev = hit.rank;
  });
  return out;
}

const sumSpan = a => a.reduce((t,h)=>t+(h.span==null?1:h.span),0);
function historyStats(hist, season){
  if(!hist.length) return null;
  const seasons = [...new Set(hist.map(h=>h.season).filter(Boolean))].sort((a,b)=>b.localeCompare(a));
  const current = hist[hist.length-1];
  const sel = season || current.season || seasons[0] || "";
  const inSeason = hist.filter(h => h.season === sel);
  const best  = a => a.reduce((m,h)=> h.rank < m.rank ? h : m, a[0]);
  const worst = a => a.reduce((m,h)=> h.rank > m.rank ? h : m, a[0]);
  return {
    current, debut: hist[0],
    active: null,          // filled in by the caller, which knows the tour
    careerHigh: best(hist),
    seasonHigh: inSeason.length ? best(inSeason)  : null,
    seasonLow:  inSeason.length ? worst(inSeason) : null,
    /* calendar weeks, not posted lists: see weekSpans */
    weeks: sumSpan(hist),
    atNo1:  sumSpan(hist.filter(h=>h.rank===1)),
    inTop10: sumSpan(hist.filter(h=>h.rank<=10)),
    seasonWeeks: sumSpan(inSeason),
    season: sel, seasons
  };
}

/* The final week of each season, which is what "year-end" means here. */
function yearEndWeeks(tour){
  const by = new Map();
  for(const w of tourWeeks(tour)) if(w.season) by.set(w.season, w);   // sorted, so last wins
  return [...by.entries()].sort((a,b)=>b[0].localeCompare(a[0])).map(e=>e[1]);
}

/* ------------------------------------------------------------------
   CHARTS
   One plan for the page and for the pictures: where each list falls, round
   numbers up the side, and a line that breaks where somebody wasn't ranked.
   Rank runs downward so number 1 sits at the top; points run upward.
   ------------------------------------------------------------------ */
const SVGNS = "http://www.w3.org/2000/svg";
const SERIES_COLOURS = ["var(--ball)", "var(--ball2)", "#E8743B", "#A98BF0"];
const SERIES_INK     = ["#DDF247", "#5FD3E8", "#E8743B", "#A98BF0"];      // the same four, for a canvas

function chartPlan(series, metric, W, H, pad){
  const isRank=metric==="rank", live=series.filter(s=>s.data.some(d=>d.date));
  const all=live.flatMap(s=>s.data.filter(d=>d.date)), vals=all.map(d=>Number(d[metric]));
  if(all.length<2) return null;
  const min=Math.min(...vals), max=Math.max(...vals), nice=(room,n)=>[1,2,5,10,20,25,50,100,200,250,500,1000,2000,5000].find(s=>room/s<=n)||10000;
  const step=nice(Math.max(1,max-min), H<200?3:5);
  let lo=Math.floor(min/step)*step, hi=Math.ceil(max/step)*step; if(hi===lo) hi=lo+step; if(isRank) lo=Math.max(1,lo);
  const ticks=[]; if(isRank && lo===1) ticks.push(1); for(let v=Math.ceil(lo/step)*step; v<=hi; v+=step) if(v>0 || !isRank) if(!(isRank && v<=1)) ticks.push(v);
  if(isRank && ticks[0]===1 && ticks[1]-1<step*.6 && ticks.length>2) ticks.splice(1,1);
  const t0=Math.min(...all.map(d=>+d.date)), t1=Math.max(...all.map(d=>+d.date)), wide=W-pad.l-pad.r, tall=H-pad.t-pad.b;
  const x=d=>pad.l+wide*((+d-t0)/((t1-t0)||1)), y=v=>isRank ? pad.t+tall*((v-lo)/(hi-lo)) : pad.t+tall*(1-(v-lo)/(hi-lo));
  /* years along the foot, or months when it is all one season or so */
  const days=(t1-t0)/864e5, foot=[], a=new Date(t0), b=new Date(t1);
  if(days>550){ for(let yr=a.getFullYear()+1; yr<=b.getFullYear(); yr++) foot.push([x(new Date(yr,0,1)), String(yr)]); }
  else for(let m=new Date(a.getFullYear(),a.getMonth()+1,1); m<=b; m=new Date(m.getFullYear(),m.getMonth()+1,1)) foot.push([x(m), MONTH_NAMES[m.getMonth()].slice(0,3)]);
  return {isRank, live, ticks, foot, x, y, t0, t1,
    /* runs of consecutive lists; a list missed starts a new one */
    runs:s=>{ const out=[]; let last=null; s.data.forEach(d=>{ if(!d.date) return; if(!last || (d.i!==undefined && last.i!==undefined && d.i>last.i+1)) out.push([]); out[out.length-1].push(d); last=d; }); return out; },
    best:s=>s.data.reduce((m,d)=>isRank ? (d.rank<m.rank?d:m) : (Number(d.points)>Number(m.points)?d:m), s.data[0])};
}
/* labels no closer than gap, the last one kept */
const chartThin = (list, gap) => { const out=[]; for(let i=list.length-1;i>=0;i--) if(!out.length || out[0][0]-list[i][0]>=gap) out.unshift(list[i]); return out; };

/* series: [{name, data}] from playerHistory. metric: "rank" or "points" */
function lineChart(series, metric){
  const phone=matchMedia("(max-width:700px)").matches, W=phone?360:900, H=phone?230:290, fs=phone?11.5:10.5, many=series.length>1;
  const box=document.createElement("div"); box.className="rkchart";
  const mk=(tag,attrs,cls)=>{ const e=document.createElementNS(SVGNS,tag); for(const k in attrs) e.setAttribute(k,attrs[k]); if(cls) e.setAttribute("class",cls); return e; };
  const P=chartPlan(series, metric, W, H, {l:metric==="rank"?38:44, r:many&&!phone?128:12, t:28, b:26});
  const svg=mk("svg",{viewBox:`0 0 ${W} ${H}`,role:"img","aria-label":`${series.map(s=>s.name).join(", ")}: ${metric==="rank"?"ranking":"points"} over time`},"chart");
  const text=(x,y,t,at,cls)=>{ const e=mk("text",{x,y,"text-anchor":at,style:`font-size:${fs}px`},cls||"cLabel"); e.textContent=t; svg.appendChild(e); return e; };
  if(!P){ text(W/2,H/2,series.some(s=>s.data.length)?"Only one list so far":"Nothing to plot yet","middle"); box.appendChild(svg); return box; }
  const colour=s=>SERIES_COLOURS[series.indexOf(s)%SERIES_COLOURS.length], say=v=>P.isRank?"#"+v:Number(v).toLocaleString();
  if(many){ const lg=document.createElement("div"); lg.className="rkleg"; P.live.forEach(s=>{ const i=document.createElement("span"), d=document.createElement("i"); d.style.background=colour(s); i.append(d,s.name); lg.appendChild(i); }); box.appendChild(lg); }
  const right=W-(many&&!phone?128:12);
  P.ticks.forEach(v=>{ svg.appendChild(mk("line",{x1:P.isRank?38:44,x2:right,y1:P.y(v),y2:P.y(v)},"cGrid")); text((P.isRank?38:44)-7,P.y(v)+4,P.isRank?"#"+v:v>=10000?v/1000+"K":v.toLocaleString(),"end"); });
  chartThin(P.foot, phone?44:52).forEach(([x,t])=>text(x,H-8,t,x>W-18?"end":"middle"));
  P.live.forEach(s=>{
    P.runs(s).forEach(run=>{
      if(run.length===1){ const c=mk("circle",{cx:P.x(run[0].date),cy:P.y(run[0][metric]),r:2}); c.style.fill=colour(s); svg.appendChild(c); return; }
      const p=mk("path",{d:run.map((d,i)=>(i?"L":"M")+P.x(d.date).toFixed(1)+" "+P.y(d[metric]).toFixed(1)).join(" "),fill:"none"},"cLine"); p.style.stroke=colour(s); svg.appendChild(p); });
    if(many) return;
    const b=P.best(s), bx=P.x(b.date), by=P.y(b[metric]), c=mk("circle",{cx:bx,cy:by,r:4.5}); c.style.cssText=`fill:var(--court);stroke:${colour(s)};stroke-width:2.5`; svg.appendChild(c);
    const t=text(bx,by-10,say(b[metric]),bx>right-30?"end":bx<70?"start":"middle","cLabel cBest"); t.style.fontWeight="600"; });
  /* each line named at its end, pushed apart where two finish close together */
  if(many && !phone){ const ends=P.live.map(s=>{ const d=s.data[s.data.length-1]; return {s,x:P.x(d.date),y:P.y(d[metric])}; }).sort((a,b)=>a.y-b.y);
    ends.forEach((e,i)=>{ e.at=Math.max(e.y, i?ends[i-1].at+14:18); }); for(let i=ends.length-1, cap=H-30;i>=0;i--){ ends[i].at=Math.min(ends[i].at,cap); cap=ends[i].at-14; }
    ends.forEach(e=>{ const c=mk("circle",{cx:e.x,cy:e.y,r:4}); c.style.cssText=`fill:${colour(e.s)};stroke:var(--panel);stroke-width:2`; svg.appendChild(c);
      const t=text(right+8,e.at+4,e.s.name.length>17?e.s.name.slice(0,16)+"\u2026":e.s.name,"start","cLabel cBest"); t.setAttribute("data-of",e.s.name); }); }
  /* the list under the finger or pointer */
  const rule=mk("line",{y1:28,y2:H-26,x1:0,x2:0,visibility:"hidden"},"cRule"), dots=P.live.map(s=>{ const c=mk("circle",{r:4,visibility:"hidden"}); c.style.cssText=`fill:${colour(s)};stroke:var(--panel);stroke-width:2`; return c; });
  svg.append(rule,...dots);
  const tip=document.createElement("div"); tip.className="rktip"; tip.hidden=true;
  const stamps=[...new Set(P.live.flatMap(s=>s.data.filter(d=>d.date).map(d=>+d.date)))].sort((a,b)=>a-b), by=P.live.map(s=>new Map(s.data.map(d=>[+d.date,d])));
  const show=e=>{ const r=svg.getBoundingClientRect(), px=(e.clientX-r.left)*W/r.width, t=stamps.reduce((m,v)=>Math.abs(P.x(v)-px)<Math.abs(P.x(m)-px)?v:m, stamps[0]), x=P.x(t);
    rule.setAttribute("x1",x); rule.setAttribute("x2",x); rule.setAttribute("visibility","visible"); let head="";
    const lines=P.live.map((s,i)=>{ const d=by[i].get(t); dots[i].setAttribute("visibility",d?"visible":"hidden"); if(d){ head=histLabel(d); dots[i].setAttribute("cx",x); dots[i].setAttribute("cy",P.y(d[metric])); }
      return `<div>${many?`<i style="background:${colour(s)}"></i>${esc(s.name)} `:""}${d?`<b>#${esc(d.rank)}</b> ${esc(Number(d.points).toLocaleString())} pts`:"not ranked"}</div>`; });
    tip.innerHTML=`<span>${esc(head)}</span>${lines.join("")}`; tip.hidden=false; const at=x/W*r.width; tip.style.left=Math.max(0,Math.min(r.width-tip.offsetWidth, at+(at>r.width/2?-tip.offsetWidth-12:12)))+"px"; };
  const hide=()=>{ tip.hidden=true; rule.setAttribute("visibility","hidden"); dots.forEach(c=>c.setAttribute("visibility","hidden")); };
  svg.addEventListener("pointermove",show); svg.addEventListener("pointerdown",show); svg.addEventListener("pointerleave",hide);
  const plot=document.createElement("div"); plot.className="rkplot"; plot.append(svg,tip); box.appendChild(plot);
  rankCss(); return box;
}
/* the same chart as a picture */
function chartPicture(o){
  const H=520, many=o.series.length>1, F=PIC.mono(22);
  return picSheet({eyebrow:o.eyebrow, title:o.title, sub:o.sub, titleSize:92, height:H+(many?56:0), body:(c,x,top,inner)=>{
    if(many){ let at=x; o.series.forEach((s,i)=>{ c.fillStyle=SERIES_INK[i%4]; c.fillRect(at,top+6,28,8); at+=40+picText(c,s.name,at+40,top+19,{font:PIC.sans(27)})+40; }); top+=56; }
    const P=chartPlan(o.series,o.metric,inner,H,{l:86,r:14,t:48,b:52}); if(!P) return;
    P.ticks.forEach(v=>{ picLine(c,x+86,top+P.y(v),x+inner-14,top+P.y(v),PIC.rule); picText(c,P.isRank?"#"+v:v.toLocaleString(),x+72,top+P.y(v)+8,{font:F,color:PIC.slate,align:"right"}); });
    chartThin(P.foot,92).forEach(([fx,t])=>picText(c,t,x+fx,top+H-8,{font:F,color:PIC.slate,align:"center"}));
    P.live.forEach(s=>{ const ink=SERIES_INK[o.series.indexOf(s)%4]; c.strokeStyle=ink; c.lineWidth=4; c.lineJoin=c.lineCap="round";
      P.runs(s).forEach(run=>{ c.beginPath(); run.forEach((d,i)=>{ const X=x+P.x(d.date), Y=top+P.y(d[o.metric]); i?c.lineTo(X,Y):c.moveTo(X,Y); }); if(run.length===1) c.lineTo(x+P.x(run[0].date)+.1,top+P.y(run[0][o.metric])); c.stroke(); });
      if(!many){ const b=P.best(s), X=x+P.x(b.date), Y=top+P.y(b[o.metric]); c.beginPath(); c.arc(X,Y,9,0,7); c.fillStyle=PIC.court; c.fill(); c.lineWidth=5; c.stroke();
        picText(c,P.isRank?"#"+b.rank:Number(b.points).toLocaleString(),X,Y-20,{font:PIC.mono(26,600),align:X>x+inner-60?"right":X<x+150?"left":"center"}); } });
  }});
}

/* helper: a labelled control block */
function field(label, node, cls){
  const d=document.createElement("div"); d.className="field "+(cls||"");
  const l=document.createElement("label"); l.innerHTML=label||"&nbsp;";
  d.appendChild(l); d.appendChild(node); return d;
}
function selectOf(options, value, onChange){
  const s=document.createElement("select");
  options.forEach(([v,t])=>{ const o=document.createElement("option"); o.value=v; o.textContent=t; s.appendChild(o); });
  if(value!=null) s.value=value;
  s.addEventListener("change",()=>onChange(s.value));
  return s;
}
function tableOf(cols, rows, opts){
  const o = opts||{};
  const wrap=document.createElement("div"); wrap.className="tablescroll";
  const tbl=document.createElement("table");
  const thead=document.createElement("thead"), htr=document.createElement("tr");
  cols.forEach(c=>{
    const th=document.createElement("th");
    if(o.sort){
      th.innerHTML=`${esc(c.h)}<span class="arr">${o.sort.k===c.k&&o.sort.dir<0?"\u25B2":"\u25BC"}</span>`;
      if(o.sort.k===c.k) th.classList.add("sorted");
      th.addEventListener("click",()=>o.onSort(c));
    } else { th.className="nosort"; th.textContent=c.h; }
    if(/\bnum\b/.test(c.cls||"")) th.style.textAlign="right";
    if(/\bwide\b/.test(c.cls||"")) th.classList.add("wide");
    htr.appendChild(th);
  });
  thead.appendChild(htr); tbl.appendChild(thead);
  const tb=document.createElement("tbody");
  rows.forEach(r=>{
    const tr=document.createElement("tr");
    cols.forEach(c=>{
      const td=document.createElement("td");
      if(c.cls) td.className=c.cls;
      if(c.k==="name" && o.onPlayer){
        const b=document.createElement("button"); b.className="linkish";
        b.textContent=canonName(r.name);
        b.addEventListener("click",()=>o.onPlayer(canonName(r.name)));
        td.appendChild(b);
      } else if(c.render){
        const v=c.render(r);
        if(v instanceof Node) td.appendChild(v); else td.innerHTML=v;
      }
      else { const v=r[c.k]; td.textContent=(v===""||v==null)?"\u2014":v; }
      tr.appendChild(td);
    });
    tb.appendChild(tr);
  });
  tbl.appendChild(tb); wrap.appendChild(tbl);
  return wrap;
}

/* ------------------------------------------------------------------
   THE RANKINGS PAGES
   Singles and Doubles are the same page twice. Four views (a list, the
   no. 1s and top 10, year-end, compare) and one player's history, each
   with its own address:
     #rankings, #rankings/2026-03-30, #rankings/no1, #rankings/year-end/2015,
     #rankings/compare/Snowwy/Jaker, #rank/Singles/Snowwy   (#drankings for doubles)
   ------------------------------------------------------------------ */
const RANK_START = () => ({sub:"list", season:"", week:null, q:"", player:null, metric:"rank", pSeason:"", cmp:[], ye:"", want:"", sort:{k:"rank",dir:1}, all:false, open:new Set()});
const RANK_UI = {
  Singles:{mount:"rankMount",  view:"rankings",  ...RANK_START()},
  Doubles:{mount:"drankMount", view:"drankings", ...RANK_START()}
};
const RANK_VIEWS = [["list","Rankings"],["records","No. 1s & top 10"],["yearend","Year-end"],["compare","Compare"]];
const RANK_ADDR = {records:"no1", yearend:"year-end", compare:"compare"};
const rankTourOf = view => view==="drankings" ? "Doubles" : "Singles";

/* One tour's lists: where everybody stood in each, and the first and last list
   they were in. Worked out once and kept until the data changes. */
let RK_IX = {};
function rankIx(tour){
  const was=RK_IX[tour]; if(was && was.n===WEEKS.length) return was;
  const ws=tourWeeks(tour), first=new Map(), last=new Map(), at=new Map(), pos=ws.map((w,i)=>{ at.set(weekId(w),i); const m=new Map();
    (w.list||[]).forEach(r=>{ const k=keyOf(r.name); if(m.has(k)) return; m.set(k,r); if(!first.has(k)) first.set(k,i); last.set(k,i); }); return m; });
  return (RK_IX[tour]={n:WEEKS.length, ws, span:weekSpans(ws), pos, at, first, last, follow:new Map(), best:{i:-1}, tally:null});
}
const rankBlank = v => v==="" || v==null;
/* Does this list's own "previous" column agree with the list before it here?
   Where it doesn't, a list between the two isn't on the site. */
function rankFollows(ix, i){
  if(i<1) return false;
  if(!ix.follow.has(i)){ let n=0, ok=0; ix.pos[i].forEach((r,k)=>{ if(rankBlank(r.prev)) return; n++; const p=ix.pos[i-1].get(k); if(p && Number(p.rank)===Number(r.prev)) ok++; }); ix.follow.set(i, n>0 && ok/n>=.6); }
  return ix.follow.get(i);
}
/* everybody's best rank in the lists before this one */
function rankBestBefore(ix, i){
  if(ix.best.i!==i){ const m=new Map(); for(let j=0;j<i;j++) ix.pos[j].forEach((r,k)=>{ if(!(m.get(k)<=r.rank)) m.set(k,r.rank); }); ix.best={i,m}; }
  return ix.best.m;
}
/* The rankings' own year is over once a list has come out after its last
   tournament, or the next season has one. */
function rankYearOver(tour, season){
  const ws=rankIx(tour).ws, newest=ws.length ? ws[ws.length-1] : null; if(!newest || newest.season>season) return true;
  const ends=CALENDAR.filter(c=>c.season===season && c.date).map(eventEnds).sort(), end=ends[ends.length-1];
  return !!(end && newest.date && isoOf(newest.date)>=end);
}

/* ---- addresses ---- */
function rankHash(tour, full){
  const st=RANK_UI[tour], ws=rankIx(tour).ws;
  if(st.player) return `rank/${tour}/${enc(st.player)}`;
  if(st.sub==="list"){ if(st.want) return `${st.view}/${st.want}${st.q.trim()?"/"+enc(st.q.trim()):""}`; const i=rankIx(tour).at.get(st.week), w=ws[i]; if(!w || (!full && i===ws.length-1 && !st.q.trim())) return st.view;
    return `${st.view}/${w.date?isoOf(w.date):enc(w.name+" "+w.season)}${st.q.trim()?"/"+enc(st.q.trim()):""}`; }
  const more=st.sub==="yearend" && st.ye ? [st.ye] : st.sub==="compare" ? st.cmp.map(enc) : [];
  return [st.view, RANK_ADDR[st.sub], ...more].join("/");
}
function rankFromHash(tour, parts){
  const st=RANK_UI[tour], [a,b]=parts; Object.assign(st, {player:null, pSeason:"", q:"", week:null, season:"", sub:"list", all:false, want:""});
  if(!a) return;
  const sub=Object.keys(RANK_ADDR).find(k=>RANK_ADDR[k]===a);
  if(sub){ st.sub=sub; if(sub==="yearend") st.ye=b||""; if(sub==="compare") st.cmp=parts.slice(1).filter(Boolean).slice(0,4).map(canonName); return; }
  if(/^\d{4}-\d\d-\d\d$/.test(a)) st.want=a;                 // found when the list is drawn: older ones load last
  st.q=b||"";
}
/* a step the browser's Back button can take back */
function rankGo(tour, to, other){
  const from=RANK_UI[tour], st=RANK_UI[other||tour]; Object.assign(st, to);
  setHash(rankHash(other||tour));
  if(other){ openView(st.view); return; }
  renderTour(tour); const m=$(from.mount); if(m && m.getBoundingClientRect().top<0) scrollTo(0, m.getBoundingClientRect().top+scrollY-8);
}

function rankCss(){
  if($("rankCss")) return;
  const st=document.createElement("style"); st.id="rankCss";
  st.textContent=`
.rkgrid{display:grid;grid-template-columns:minmax(0,1.75fr) minmax(270px,1fr);gap:26px 38px;align-items:start}
.rkgrid table{font-size:13.5px}
.rkgrid tbody td{padding:7px 10px}
.rkgrid thead th{padding:9px 10px 7px}
.rkside h4{margin:0 0 2px;font-family:"Barlow Condensed",sans-serif;font-weight:600;font-size:19px;text-transform:uppercase;letter-spacing:.03em}
.rkside .hint{margin:0}
.rkhigh{margin-left:8px;font-family:"IBM Plex Mono",monospace;font-size:9.5px;letter-spacing:.06em;text-transform:uppercase;color:var(--ball);white-space:nowrap}
.rkup{color:var(--ball)} .rkdn{color:var(--warn)}
.rklist td.rkno{font-weight:600}
.rklist small{display:none}
.rkstep{display:flex;gap:8px}
.rkstep .btn{padding-left:11px;padding-right:11px}
.rkfoot{display:flex;flex-wrap:wrap;gap:10px 16px;align-items:center;margin:14px 0 0;font-size:12px;color:var(--slate)}
.rkhead{display:flex;flex-wrap:wrap;align-items:baseline;gap:6px 14px;margin:2px 0 2px}
.rkhead h3{margin:0 !important}
.rkhead .btn{margin-left:4px}
.rkctl{display:flex;flex-wrap:wrap;gap:10px 14px;align-items:center;margin:20px 0 10px}
.rkctl .subnav{margin:0}
.rkctl select{width:auto;background:var(--panel);color:var(--line);border:1px solid var(--rule-strong);padding:6px 9px;font-family:"IBM Plex Mono",monospace;font-size:12px}
.rkplot{position:relative;touch-action:pan-y}
.rkleg{display:flex;flex-wrap:wrap;gap:4px 18px;margin:0 0 8px 4px;font-size:12.5px;color:var(--line)}
.rkleg i,.rktip i,.rkkey{display:inline-block;width:14px;height:4px;border-radius:2px;margin-right:7px;vertical-align:middle}
.rktip{position:absolute;top:6px;pointer-events:none;background:var(--court);border:1px solid var(--rule-strong);padding:7px 10px;font-size:12px;line-height:1.55;white-space:nowrap;z-index:2}
.rktip span{display:block;color:var(--slate);font-size:11px}
.cRule{stroke:var(--rule-strong);stroke-width:1}
.cLabel.cBest{fill:var(--line)}
.rktime{margin:6px 0 4px}
.rkyr{display:grid;grid-template-columns:44px minmax(0,1fr);align-items:center;gap:8px;margin:0 0 3px}
.rkyr>span{font-family:"IBM Plex Mono",monospace;font-size:11.5px;color:var(--slate)}
.rkbar{position:relative;height:24px;background:rgba(232,239,234,.03)}
.rkseg{position:absolute;top:0;bottom:0;border:0;padding:0 5px;margin:0;font:500 11.5px "IBM Plex Sans",system-ui,sans-serif;line-height:24px;text-align:left;white-space:nowrap;overflow:hidden;
  color:var(--line);background:#24394A;cursor:pointer;border-right:2px solid var(--court);box-sizing:border-box}
.rkseg.alt{background:#1B2D3B}
.rkseg.top{color:#0B1620;font-weight:600}
.rkseg:hover,.rkseg[aria-pressed=true]{outline:2px solid var(--line);outline-offset:-2px;z-index:2}
.rkseg:focus-visible{outline:2px solid var(--ball);z-index:3}
.rksay{min-height:20px;margin:8px 0 0;font-size:13px;color:var(--slate)}
.rkmon{display:flex;justify-content:space-between;margin:0 0 6px 52px;font-family:"IBM Plex Mono",monospace;font-size:10px;color:var(--slate)}
.rkse td{vertical-align:middle}
.rkse button.rkopen{background:none;border:0;padding:0;font:inherit;color:var(--line);cursor:pointer}
.rkse button.rkopen::before{content:"\\25B8";display:inline-block;width:16px;color:var(--slate)}
.rkse button.rkopen[aria-expanded=true]::before{content:"\\25BE";color:var(--ball)}
.rkse tr.rkdet>td{padding:0 0 14px 24px;background:rgba(232,239,234,.02)}
.rkse tr.rkdet thead th{position:static}
.rkchips{display:flex;flex-wrap:wrap;gap:8px;align-items:center;margin:0 0 14px}
.rkchip{display:inline-flex;align-items:center;gap:4px;border:1px solid var(--rule-strong);padding:5px 6px 5px 10px;font-size:13px}
.rkchip button{background:none;border:0;color:var(--slate);font-size:16px;line-height:1;padding:2px 6px;cursor:pointer}
.rkchip button:hover{color:var(--ball)}
.rkye3 td{white-space:normal}
.rkshow{display:none}
@media(max-width:1000px){ .rkgrid{grid-template-columns:minmax(0,1fr)} .rkside{order:-1}
  .rkside:not(.open) .rkrest{display:none} .rkshow{display:inline-block;margin-top:12px} .rkside.open .rkshow{display:none} }
@media(max-width:700px){
  .rkp{display:none !important}
  .rklist small{display:block;font-family:"IBM Plex Mono",monospace;font-size:11px;color:var(--slate);line-height:1.5;white-space:nowrap}
  .rkgrid tbody td,.rkgrid thead th{padding-left:0;padding-right:12px}
  .rkgrid tbody td:last-child,.rkgrid thead th:last-child{padding-right:0}
  .rklist td{vertical-align:top}
  .rklist td.rknm{width:99%;white-space:normal;overflow-wrap:anywhere}
  .rkhigh{display:block;margin:2px 0 0}
  .rkweek .xs{width:88px}
  .rkweek .md{flex:1;min-width:0;width:auto}
  .rkweek .grow{flex:1 1 100%}
  .rkwrap{white-space:normal !important}
  .rkse td,.rkse th{padding-left:0 !important;padding-right:10px !important}
  .rkse tr.rkdet>td{padding-left:16px}
  .rkbar,.rkseg{height:22px} .rkseg{line-height:22px;font-size:10.5px;padding:0 4px}
  .rktip{font-size:11.5px}
  .rkye3 table{table-layout:fixed} .rkye3 th:first-child{width:46px}
  .rkye3 td,.rkye3 th{padding-left:0 !important;padding-right:6px !important;vertical-align:top;overflow-wrap:anywhere}
  .rkye3 td{font-size:11.5px} .rkye3 .sskind{display:block;margin-left:0}
  .rkye3 .linkish{text-align:left}
  .rkcmp td,.rkcmp th{padding-left:0;padding-right:9px}
  #rankMount .reccard td,#rankMount .reccard th,#drankMount .reccard td,#drankMount .reccard th{padding-left:4px;padding-right:5px}
}
`;
  document.head.appendChild(st);
}

/* ---- the page ---- */
function renderRankings(){ ["Singles","Doubles"].forEach(renderTour); }

function renderTour(tour){
  const st=RANK_UI[tour], mount=$(st.mount); if(!mount || !viewOn("v-"+st.view)) return;
  const weeks=tourWeeks(tour);
  if(!weeks.length){
    mount.innerHTML=`<div class="empty"><strong>${LOADING?"Loading\u2026":`No ${tour.toLowerCase()} rankings yet`}</strong>
      ${LOADING?"":EDIT?`Paste a ranking list on the Add data tab and set its tour to ${tour}.`:"Nothing has been published here yet."}</div>`;
    return;
  }
  recCss(); tabCss(); seasonCss(); rankCss();
  const typing=document.activeElement && mount.contains(document.activeElement) && document.activeElement.id ? [document.activeElement.id, document.activeElement.selectionStart] : null;
  mount.innerHTML="";
  const top=document.createElement("div"); top.className="rectop";
  const nav=document.createElement("div"); nav.className="subnav";
  /* the other tour, at the same view, list, season or player */
  ["Singles","Doubles"].forEach(t=>{ const b=document.createElement("button"); b.type="button"; b.textContent=t; b.setAttribute("aria-pressed",String(t===tour));
    b.addEventListener("click",()=>{ if(t===tour) return; const w=rankIx(tour).ws[rankIx(tour).at.get(st.week)], same=w && w.date && w!==latestWeek(tour) ? tourWeeks(t).filter(x=>x.date && x.date<=w.date).pop() : null;
      rankGo(tour, {sub:st.sub, player:st.player, week:same?weekId(same):null, want:"", season:"", q:st.q, ye:st.ye, cmp:st.cmp.slice(), metric:st.metric, pSeason:"", all:false}, t); }); nav.appendChild(b); });
  const tools=document.createElement("div"); tools.className="ttools"; top.append(nav,tools); mount.appendChild(top);
  const bar=document.createElement("div"); bar.className="recbar"; bar.setAttribute("role","group"); bar.setAttribute("aria-label","Parts of the rankings");
  RANK_VIEWS.forEach(([k,label])=>{ const b=document.createElement("button"); b.type="button"; b.textContent=label; b.setAttribute("aria-pressed",String(!st.player && st.sub===k));
    b.addEventListener("click",()=>rankGo(tour,{sub:k, player:null, pSeason:"", ...(k==="list"?{week:null,want:"",season:"",q:"",all:false}:{})})); bar.appendChild(b); });
  mount.appendChild(bar);
  const body=document.createElement("div"); mount.appendChild(body); if(OLDER && (st.player || st.sub!=="list")) rkNote(body,"Loading the older lists\u2026");
  const page=st.player ? rankPlayer(tour,body) : st.sub==="records" ? rankTop(tour,body) : st.sub==="yearend" ? rankYears(tour,body) : st.sub==="compare" ? rankCompare(tour,body) : rankList(tour,body);

  const link=document.createElement("button"); link.type="button"; link.className="btn sm"; link.textContent="Copy link";
  link.addEventListener("click",()=>copyText(siteLink(rankHash(tour,true))).then(()=>{ link.textContent="Copied"; },()=>{ link.textContent="Couldn\u2019t copy"; }).then(()=>setTimeout(()=>{ link.textContent="Copy link"; },1800)));
  tools.append(link);
  if(page.post) tools.append(mtfButton(page.post));
  if(page.pic) tools.append(pictureButton(page.pic));
  if(page.csv){ const b=document.createElement("button"); b.type="button"; b.className="btn sm"; b.textContent="Download CSV"; b.addEventListener("click",page.csv); tools.append(b); }
  const how=document.createElement("p"); how.className="hint"; how.style.marginTop="22px"; how.append("How points and lists work: "); const hb=document.createElement("button"); hb.type="button"; hb.className="linkish"; hb.textContent="the ranking rules"; hb.addEventListener("click",()=>showGame("rules","rankings")); how.append(hb,"."); mount.appendChild(how);
  if(typing){ const e=$(typing[0]); if(e){ e.focus(); try{ e.setSelectionRange(typing[1],typing[1]); }catch(x){} } }
  rankAddress(tour);
}
function rankAddress(tour){
  if(EDIT || !["rankings","drankings","rank"].includes(location.hash.slice(1).split("/")[0])) return;
  const h="#"+rankHash(tour); if(location.hash!==h) try{ history.replaceState(history.state,"",h); }catch(e){}      // no extra step for the back button
}

/* ---- small parts ---- */
const rkEl = (tag,cls,...kids) => { const e=document.createElement(tag); if(cls) e.className=cls; e.append(...kids.filter(k=>k!=null)); return e; };
function rkWho(tour, name, label){ const b=rkEl("button","linkish",label||canonName(name)); b.type="button"; b.addEventListener("click",()=>rankGo(tour,{player:canonName(name),pSeason:""})); return b; }
const rkSigned = n => n>0 ? "+"+n.toLocaleString() : n<0 ? "\u2212"+(-n).toLocaleString() : "0";
const rkWeeks = n => `${n.toLocaleString()} week${n===1?"":"s"}`;
function rkTiles(mount, list){ const g=rkEl("div","statgrid"); list.filter(Boolean).forEach(([k,v,note])=>{ const c=rkEl("div","stat"); c.innerHTML=`<span class="k">${esc(k)}</span><span class="v">${esc(v)}</span><span class="note">${esc(note||"")}</span>`; g.appendChild(c); }); mount.appendChild(g); return g; }
const rkNote = (mount, text) => { const p=rkEl("p","hint",text); p.style.margin="0 0 12px"; mount.appendChild(p); return p; };

/* A table in a card with its own ways to pass it on, cut to the first ten. */
function rkCard(tour, grid, o){
  if(!o.rows.length) return;
  const st=RANK_UI[tour], id=o.title, top=o.top||10, card=rkEl("div","reccard"), head=rkEl("div","rh"), h=rkEl("h4","",o.title), body=rkEl("div",""); let rows=o.rows, cols=o.cols;
  if(o.by){ const rk=recRanks({by:o.by, rows}); rows=rows.map((r,i)=>({...r,_rk:rk[i]})); cols=[{k:"_rk",h:"#",cls:"num rk"}, ...cols.map(c=>c.k===o.by[0]?{...c,cls:(c.cls||"")+" rv"}:c)]; }
  const n=()=>st.open.has(id)?rows.length:Math.min(top,rows.length);
  const draw=()=>{ const shown=rows.slice(0,n()), t=tableOf(cols,shown); if(cols[0].h==="#") t.querySelector("th").classList.add("rkh"); cols.forEach((c,i)=>{ if(/\brkp\b/.test(c.cls||"")) t.querySelectorAll("th")[i].classList.add("rkp"); });
    [...t.querySelectorAll("tbody tr")].forEach((tr,i)=>{ if(shown[i]._rk===1) tr.classList.add("rec1"); }); body.replaceChildren(t); };
  head.appendChild(h); const btn=(t,go)=>{ const b=rkEl("button","",t); b.type="button"; b.addEventListener("click",()=>go(b)); head.appendChild(b); return b; };
  if(rows.length>top){ const say=()=>st.open.has(id)?"First "+top:"All "+rows.length.toLocaleString(); btn(say(),b=>{ st.open.has(id)?st.open.delete(id):st.open.add(id); b.textContent=say(); draw(); }); }
  const what=`${o.title} (${tour.toLowerCase()} rankings)`;
  head.appendChild(mtfButton(()=>mtfTable(what, cols, rows.slice(0,Math.min(n(),50)), siteLink(rankHash(tour))),"Copy for MTF",""));
  head.appendChild(pictureButton(()=>({title:o.title, file:[tour,"rankings",o.title], make:()=>tablePicture(`${tour} rankings`, o.title, o.hint||"", body.querySelector("table"))}),"Picture",""));
  btn("CSV",()=>downloadCsv([...cols.map(c=>c.k==="_rk"?{...c,h:"Rank"}:c), ...(o.extra||[])], rows, recSlug(`${tour} ${o.title}`)+".csv"));
  card.appendChild(head); if(o.hint) card.appendChild(rkEl("p","rnote",o.hint)); draw(); card.appendChild(body); grid.appendChild(card);
}

/* ---------------- one list, and what changed in it ---------------- */
function rankRows(tour, i){
  const ix=rankIx(tour), w=ix.ws[i], best=rankBestBefore(ix,i), ok=rankFollows(ix,i), old=i?ix.pos[i-1]:null;
  return (w.list||[]).map(r=>{ const k=keyOf(r.name), was=best.get(k), p=ok?old.get(k):null, none=rankBlank(r.prev);
    return {k, raw:r.name, rank:Number(r.rank), prev:none?null:Number(r.prev), move:none?null:r.prev-r.rank, fresh:none && i>0 ? (ix.first.get(k)===i?"new":"back") : "", name:canonName(r.name), country:r.country||canonCountry(r.name)||"",
      points:Number(r.points), gain:p?r.points-p.points:null, events:r.events, best:Math.min(was||9999,r.rank), was:was||null, high:!!was && r.rank<was}; });
}
const rkMove = r => r.move==null ? `<span class="dim">${r.fresh||"\u2014"}</span>` : r.move>0 ? `<span class="rkup">\u25B2 ${r.move}</span>` : r.move<0 ? `<span class="rkdn">\u25BC ${-r.move}</span>` : '<span class="dim">\u2014</span>';

function rankStory(tour, i, rows){
  if(!i) return [];
  const ix=rankIx(tour), ok=rankFollows(ix,i), old=ix.pos[i-1], out=[], add=(k,list,say)=>{ if(list.length) out.push({k, lines:list.map(r=>({name:r.name, say:say(r)}))}); };
  const seen=new Set(), uniq=rows.filter(r=>!seen.has(r.k) && seen.add(r.k)), by=f=>(a,b)=>f(b)-f(a) || a.rank-b.rank;
  /* how long each no. 1 has been there, this list's week included */
  const since=k=>{ let n=1; for(let j=i-1;j>=0 && (ix.pos[j].get(k)||{}).rank===1;j--) n+=ix.span[j]; return n; };
  const ones=uniq.filter(r=>r.rank===1), before=[...old.entries()].filter(([,r])=>r.rank===1).map(([k])=>k);
  add("No. 1", ones, r=>before.includes(r.k) ? `stays, ${ordinal(since(r.k))} week` : before.length ? `takes over from ${before.filter(k=>!ones.some(o=>o.k===k)).map(canonName).join(" and ")||"nobody: now level"}` : "");
  add("Into the top 10", uniq.filter(r=>r.rank<=10 && (r.prev==null||r.prev>10)), r=>`#${r.rank}${r.prev?`, from #${r.prev}`:""}`);
  if(ok) add("Out of the top 10", [...old.entries()].filter(([k,r])=>r.rank<=10 && !((ix.pos[i].get(k)||{rank:999}).rank<=10)).map(([k,r])=>({name:canonName(k), k, rank:r.rank})), r=>{ const n=ix.pos[i].get(r.k); return n?`now #${n.rank}`:"no longer ranked"; });
  add("Career highs", uniq.filter(r=>r.high).sort((a,b)=>a.rank-b.rank), r=>`#${r.rank}, best was #${r.was}`);
  if(ok) add("Most points gained", uniq.filter(r=>r.gain>0).sort(by(r=>r.gain)).slice(0,15), r=>`${rkSigned(r.gain)}, #${r.rank}`);
  add("Biggest climbs", uniq.filter(r=>r.move>0).sort(by(r=>r.move)).slice(0,15), r=>`\u25B2 ${r.move} to #${r.rank}`);
  add("Biggest falls", uniq.filter(r=>r.move<0).sort(by(r=>-r.move)).slice(0,15), r=>`\u25BC ${-r.move} to #${r.rank}`);
  add("New to the rankings", uniq.filter(r=>r.fresh==="new"), r=>`#${r.rank}`);
  add("Back in the rankings", uniq.filter(r=>r.fresh==="back"), r=>{ let j=i-1; while(j>=0 && !ix.pos[j].has(r.k)) j--; return `#${r.rank}${j>=0?`, last ranked ${weekLabel(ix.ws[j])}`:""}`; });
  if(ok) add("No longer ranked", [...old.entries()].filter(([k])=>!ix.pos[i].has(k)).map(([k,r])=>({name:canonName(k), rank:r.rank})), r=>`was #${r.rank}`);
  return out;
}
function rankSide(tour, i, story){
  const ix=rankIx(tour), side=rkEl("div","rkside"); if(!i) return side;
  side.append(rkEl("h4","","What changed"), rkEl("p","hint", rankFollows(ix,i) ? `Since the list of ${weekLabel(ix.ws[i-1])}.` : "The list posted just before this one isn\u2019t on the site, so the moves are the ones posted with it, and points gained is left out."));
  const dl=rkEl("dl","ssstory");
  story.forEach((it,at)=>{ const dd=rkEl("dd",at>2?"rkrest":""), show=n=>{ dd.replaceChildren(); it.lines.slice(0,n).forEach(l=>dd.append(rkEl("div","",rkWho(tour,l.name)," ",rkEl("span","dim",l.say)))); const left=it.lines.length-n;
      if(left>0){ const b=rkEl("button","ssmore",`and ${left} more`); b.type="button"; b.addEventListener("click",()=>show(it.lines.length)); dd.append(b); } };
    show(it.lines.length>5?4:it.lines.length); dl.append(rkEl("dt",at>2?"rkrest":"",it.k), dd); });
  side.appendChild(dl);
  if(story.length>3){ const b=rkEl("button","btn sm rkshow","More changes: "+story.slice(3).map(x=>x.k.toLowerCase()).slice(0,2).join(", ")+(story.length>5?"\u2026":"")); b.type="button"; b.addEventListener("click",()=>side.classList.add("open")); side.appendChild(b); }
  return side;
}

/* names old and new, the country's code and name, in any order and without accents */
function rankFinds(q){
  const words=mFold(q).split(" ").filter(Boolean);
  if(!RK_IX.was){ RK_IX.was=new Map(); ALIAS.forEach((to,from)=>{ const k=keyOf(from); RK_IX.was.set(k,(RK_IX.was.get(k)||"")+" "+mFold(from)); }); }
  return r=>{ if(!words.length) return true;
    const t=" "+[r.raw,r.name,r.country].map(x=>mFold(x||"")).join(" ")+(RK_IX.was.get(keyOf(r.raw||r.name))||""), land=CAL_LAND[r.country]||[]; return words.every(w=>t.includes(w.length<3?" "+w:w) || (w.length>3 && land.some(l=>l.startsWith(w)))); };
}

function rankList(tour, mount){
  const st=RANK_UI[tour], ix=rankIx(tour), ws=ix.ws; let i=ix.at.get(st.week);
  /* a date with no list of its own opens the one that counted that week */
  if(st.want){ let j=ws.length-1; while(j>=0 && !(ws[j].date && isoOf(ws[j].date)<=st.want)) j--; if(j<0 && OLDER){ rkNote(mount,"Loading the older lists\u2026"); return {}; } i=Math.max(0,j); st.want=""; }
  if(i===undefined){ i=ws.length-1; if(st.season) for(let j=ws.length-1;j>=0;j--) if(ws[j].season===st.season){ i=j; break; } }
  const w=ws[i]; st.week=weekId(w); st.season="";
  const rows=rankRows(tour,i), story=rankStory(tour,i,rows), ok=rankFollows(ix,i), id=s=>`rk${tour[0]}${s}`;
  /* which list */
  const go=j=>{ st.week=weekId(ws[j]); st.want=""; st.all=false; renderTour(tour); };
  const bar=rkEl("div","controls rkweek"), older=rkEl("button","btn","\u2190"), newer=rkEl("button","btn","\u2192"); older.type=newer.type="button";
  older.setAttribute("aria-label","The list before"); newer.setAttribute("aria-label","The next list"); older.disabled=!i; newer.disabled=i===ws.length-1; [older,newer].forEach(b=>{ if(b.disabled) b.style.opacity=".35"; });
  older.addEventListener("click",()=>go(i-1)); newer.addEventListener("click",()=>go(i+1));
  const seasons=tourSeasons(tour), lists=ws.map((x,j)=>[x,j]).filter(([x])=>x.season===w.season).reverse();
  bar.append(field("Season", selectOf(seasons.map(s=>[s,s]), w.season, v=>{ let j=ws.length-1; while(j>0 && ws[j].season!==v) j--; go(j); }), "xs"),
    field("List", selectOf(lists.map(([x,j])=>[String(j), x.name+(x.est?" (est.)":"")]), String(i), v=>go(+v)), "md"), field("", rkEl("div","rkstep",older,newer), "rkarr"));
  const inp=document.createElement("input"); inp.type="text"; inp.id=id("Q"); inp.autocomplete="off"; inp.spellcheck=false; inp.placeholder="Player or country\u2026"; inp.value=st.q; const f=field("Search",inp,"grow"); f.querySelector("label").htmlFor=inp.id; bar.appendChild(f); mount.appendChild(bar);
  if(w.est) rkNote(mount, estNote(w)).style.marginTop="12px";

  const grid=rkEl("div","rkgrid"), left=rkEl("div",""); grid.style.marginTop="18px"; grid.append(left, rankSide(tour,i,story)); mount.appendChild(grid);
  const cols=[{k:"rank",h:"#",cls:"num rkno"}, {k:"move",h:"Move",cls:"rkp",render:rkMove,csv:r=>r.move==null?r.fresh:r.move,desc:true},
    {k:"name",h:"Player",cls:"rknm",render:r=>{ const s=rkEl("span","",rkWho(tour,r.name)); if(r.high) s.append(rkEl("span","rkhigh","career high")); const m=rkEl("small","",r.country); m.insertAdjacentHTML("beforeend",` &nbsp;${rkMove(r)}`); s.append(m); return s; },csv:r=>r.name},
    {k:"country",h:"Country",cls:"ctry rkp"}, {k:"points",h:"Points",cls:"num",desc:true,render:r=>{ const s=rkEl("span","",r.points.toLocaleString()); if(r.gain) s.append(rkEl("small","",rkSigned(r.gain))); return s; },csv:r=>r.points},
    ...(ok ? [{k:"gain",h:"Gained",cls:"num rkp",desc:true,render:r=>r.gain==null?'<span class="dim">\u2014</span>':r.gain?`<span class="${r.gain>0?"rkup":"dim"}">${rkSigned(r.gain)}</span>`:'<span class="dim">0</span>',csv:r=>r.gain??""}] : []),
    {k:"events",h:"Trn",cls:"num rkp",desc:true}, {k:"best",h:"Career high",cls:"num rkp",render:r=>"#"+r.best,csv:r=>r.best}];
  const pick=()=>{ const {k,dir}=st.sort, fits=rankFinds(st.q); return rows.filter(fits).sort((a,b)=>{ const x=a[k], y=b[k]; if(x==null||y==null) return (x==null)-(y==null) || a.rank-b.rank;
    return (typeof x==="number" ? x-y : String(x).localeCompare(String(y)))*dir || a.rank-b.rank; }); };
  const draw=()=>{
    const found=pick(), cut=!st.q.trim() && !st.all && found.length>60 ? 50 : found.length, t=tableOf(cols, found.slice(0,cut), {sort:st.sort, onSort:c=>{ st.sort={k:c.k, dir:st.sort.k===c.k?-st.sort.dir:c.desc?-1:1}; draw(); }});
    t.classList.add("rklist"); cols.forEach((c,n)=>{ if(/\brkp\b/.test(c.cls||"")) t.querySelectorAll("th")[n].classList.add("rkp"); }); const kids=[t], foot=rkEl("div","rkfoot");
    if(!found.length){ kids.length=0; const e=rkEl("div","empty"); e.innerHTML=`<strong>Nobody in this list for \u201c${esc(st.q.trim())}\u201d</strong>`;
      const fits=rankFinds(st.q), ever=[...ix.last.entries()].map(([k,j])=>({k,name:canonName(k),country:canonCountry(k)||"",j})).filter(fits).sort((a,b)=>b.j-a.j).slice(0,6);
      if(ever.length){ e.append("Ranked at another time: "); ever.forEach((r,n)=>e.append(n?", ":"", rkWho(tour,r.name), ` (last ${weekLabel(ws[r.j])})`)); } else e.append(`Nobody by that name has been ranked in ${tour.toLowerCase()}.`); kids.push(e); }
    if(cut<found.length){ const b=rkEl("button","btn",`Show all ${found.length}`); b.type="button"; b.addEventListener("click",()=>{ st.all=true; draw(); }); foot.append(b, rkEl("span","",`${cut} shown`)); }
    else if(found.length) foot.append(rkEl("span","",st.q.trim()?`${found.length} of ${rows.length} players`:`${rows.length} players`));
    if(found.length) foot.append(rkEl("span","","Pick a player for their ranking history.")); kids.push(foot); left.replaceChildren(...kids); };
  inp.addEventListener("input",()=>{ st.q=inp.value; draw(); rankAddress(tour); }); draw();

  const label=weekLabel(w), post=()=>{ const top=rows.slice().sort((a,b)=>a.rank-b.rank).filter(r=>r.rank<=10);
    return [bb(`${tour} rankings, ${label}`), ...top.map(r=>`${r.rank} (${r.prev||(r.fresh?"NR":"\u2013")}) ${r.name} (${r.country}) ${r.points.toLocaleString()}`), ...(story.length ? ["", bb("What changed"), ...story.map(it=>`${it.k}: ${it.lines.slice(0,5).map(l=>`${l.name}${l.say?` (${l.say})`:""}`).join(", ")}${it.lines.length>5?` and ${it.lines.length-5} more`:""}`)] : []), "", siteLink(rankHash(tour,true))].join("\n"); };
  const pic=()=>({title:`${tour} rankings`, file:[tour,"rankings",w.date?isoOf(w.date):label], cut:"10", cuts:[["Top 10","10"],["Top 20","20"],["Top 30","30"]], cutName:c=>"top "+c, make:c=>{
    const pc=[{k:"rank",h:"#",cls:"num rk"},{k:"move",h:"Move",cls:"mono",render:rkMove},{k:"name",h:"Player"},{k:"country",h:"",cls:"mono rk"},{k:"points",h:"Points",cls:"num",render:r=>r.points.toLocaleString()},...(ok?[{k:"gain",h:"Gained",cls:"num",render:r=>r.gain==null?"\u2014":rkSigned(r.gain)}]:[])];
    return tablePicture("Tennis Tipping rankings", `${tour} rankings`, label, tableOf(pc, rows.slice().sort((a,b)=>a.rank-b.rank).filter(r=>r.rank<=+(c||10)))); }});
  return {post, pic, csv:()=>downloadCsv([{k:"rank",h:"Rank"},{h:"Previous",csv:r=>r.prev??""},...cols.slice(1).map(c=>c.k==="best"?{...c,h:"Career high so far"}:c)], pick(), `${tour.toLowerCase()}-rankings-${w.date?isoOf(w.date):recSlug(label)}.csv`)};
}

/* ------------------------------------------------------------------
   RANKING RECORDS
   Weeks spent at the top and in the top ten, and the run of number ones
   week by week. Doubles partners share a rank, so a list can have more
   than one no. 1; every one of them is counted, each for their own time.
   The Records page reads the same figures.
   ------------------------------------------------------------------ */
function rankTallies(tour){
  const ix=rankIx(tour); if(ix.tally) return ix.tally;
  const {ws,span}=ix, no1=new Map(), top10=new Map(), firstAt=new Map(), lastAt=new Map(), bestPts=new Map(), bestStreak=new Map(), run=new Map(), climbs=[], said=new Set(), timeline=[];
  ix.pos.forEach((m,i)=>{
    const w=ws[i], wk=span[i], holders=[];
    m.forEach((r,k)=>{
      const pts=Number(r.points), bp=bestPts.get(k); if(!bp || pts>bp.points) bestPts.set(k,{points:pts, week:w, rank:r.rank});
      /* a run in the top 10 goes on only from one list to the next */
      if(r.rank<=10){ top10.set(k,(top10.get(k)||0)+wk); const was=run.get(k), now=was && was.i===i-1 ? {i,weeks:was.weeks+wk} : {i,weeks:wk}; run.set(k,now); if(now.weeks>((bestStreak.get(k)||{}).weeks||0)) bestStreak.set(k,{weeks:now.weeks,to:w}); }
      if(r.rank===1){ no1.set(k,(no1.get(k)||0)+wk); if(!firstAt.has(k)) firstAt.set(k,w); lastAt.set(k,w); holders.push(k); }
      /* one list repeats the "previous" column of another, so a climb counts once */
      const gain=rankBlank(r.prev)?0:Number(r.prev)-Number(r.rank), id=[k,r.prev,r.rank].join("|"); if(gain>0 && !(gain>40 && said.has(id))){ climbs.push({key:k, gain, from:Number(r.prev), to:Number(r.rank), week:w}); if(gain>40) said.add(id); }
    });
    timeline.push({w, i, holders, wk});
  });
  return (ix.tally={no1, top10, firstAt, lastAt, firstSeen:new Map([...ix.first].map(([k,i])=>[k,ws[i]])), lastSeen:new Map([...ix.last].map(([k,i])=>[k,ws[i]])), bestPts, bestStreak, climbs, timeline});
}

/* Each player's own time at the top: it doesn't end because somebody joined or
   left them there. Partners who came and went together share one line. */
function no1Reigns(tour, tallies){
  const {timeline}=tallies||rankTallies(tour), on=new Map(), done=[];
  timeline.forEach(({w,holders,wk})=>{
    [...on.keys()].forEach(k=>{ if(!holders.includes(k)){ done.push(on.get(k)); on.delete(k); } });
    holders.forEach(k=>{ const r=on.get(k); if(r){ r.weeks+=wk; r.to=w; } else on.set(k,{keys:[k], from:w, to:w, weeks:wk}); });
  });
  done.push(...on.values());
  const by=new Map(); done.forEach(r=>{ const id=weekId(r.from)+weekId(r.to), e=by.get(id); if(e) e.keys.push(...r.keys); else by.set(id,r); });
  return [...by.values()].sort((a,b)=>b.from.date-a.from.date || b.to.date-a.to.date);
}

function recordRows(tour){
  const t=rankTallies(tour), reigns=no1Reigns(tour,t), last=latestWeek(tour), runsFor=new Map(), longest=new Map();
  reigns.forEach(r=>r.keys.forEach(k=>{ runsFor.set(k,(runsFor.get(k)||0)+1); longest.set(k,Math.max(longest.get(k)||0,r.weeks)); }));
  const yearEnd=new Map(); yearEndWeeks(tour).filter(w=>rankYearOver(tour,w.season)).forEach(w=>{ const seen=new Set(); (w.list||[]).forEach(r=>{ const k=keyOf(r.name); if(r.rank===1 && !seen.has(k)){ seen.add(k); yearEnd.set(k,(yearEnd.get(k)||0)+1); } }); });
  const who=k=>({key:k, name:canonName(k), player:canonName(k), country:canonCountry(k)}), order=(a,b)=>b.weeks-a.weeks || a.player.localeCompare(b.player);
  const one=[...t.no1].map(([k,v])=>({...who(k), weeks:v, reigns:runsFor.get(k)||0, longest:longest.get(k)||0, yearEnd:yearEnd.get(k)||0, first:weekLabel(t.firstAt.get(k)), last:weekLabel(t.lastAt.get(k))})).sort(order);
  const ten=[...t.top10].map(([k,v])=>({...who(k), weeks:v, streak:(t.bestStreak.get(k)||{}).weeks||0, streakEnd:weekLabel((t.bestStreak.get(k)||{}).to), atNo1:t.no1.get(k)||0})).sort(order);
  const points=[...t.bestPts].map(([k,v])=>({...who(k), points:v.points, rank:v.rank, week:weekLabel(v.week)})).sort((a,b)=>b.points-a.points).slice(0,40);
  const climbs=t.climbs.slice().sort((a,b)=>b.gain-a.gain).slice(0,25).map(c=>({...who(c.key), gain:c.gain, from:c.from, to:c.to, week:weekLabel(c.week)}));
  /* a week counts once for a country, however many of its players share the top */
  const land=new Map(); t.timeline.forEach(({holders,wk})=>new Set(holders.map(k=>canonCountry(k)||"\u2014")).forEach(c=>{ if(!land.has(c)) land.set(c,{country:c,weeks:0,players:new Set()}); const e=land.get(c); e.weeks+=wk; holders.forEach(k=>{ if((canonCountry(k)||"\u2014")===c) e.players.add(k); }); }));
  const countries=[...land.values()].map(e=>({country:e.country, weeks:e.weeks, count:e.players.size, who:[...e.players].sort((a,b)=>t.no1.get(b)-t.no1.get(a)).map(canonName).join(", ")})).sort((a,b)=>b.weeks-a.weeks);
  const debuts=[...t.firstSeen].map(([k,w])=>({...who(k), debut:weekLabel(w), date:w.date, lastSeen:weekLabel(t.lastSeen.get(k)), status:t.lastSeen.get(k)===last?"active":"left"})).sort((a,b)=>(b.date&&a.date)?b.date-a.date:0).slice(0,40);
  return {one, ten, points, climbs, countries, debuts, reigns, tallies:t};
}

/* The no. 1s as a picture of the years: one bar a season, a block for whoever
   was on top, the players with the most weeks in colour. */
function rankSpells(tour, R){
  const day=864e5, out=[]; R.tallies.timeline.forEach(({w,i,holders})=>{ if(!w.date || !holders.length) return; const ws=rankIx(tour).ws, n=ws[i+1]; let to=n && n.date ? +n.date : +w.date+7*day;
    if(w.date<FREEZE_TO && to>+FREEZE_FROM) to=Math.max(+w.date+7*day, +FREEZE_FROM);      // the ranking stood still in 2020
    const id=holders.slice().sort().join("|"), last=out[out.length-1]; if(last && last.id===id && last.to>=+w.date) last.to=to; else out.push({id, keys:holders, from:+w.date, to, w, end:w}); out[out.length-1].end=w; });
  return out;
}
function rankTimeline(tour, R){
  const spells=rankSpells(tour,R), tops=R.one.slice(0,4).map(r=>r.key), box=rkEl("div","rktime"), leg=rkEl("div","rkleg"), say=rkEl("p","rksay","Pick a block to see who and how long.");
  tops.forEach((k,n)=>{ const i=document.createElement("i"); i.style.background=SERIES_COLOURS[n]; leg.append(rkEl("span","",i,`${canonName(k)}, ${rkWeeks(R.one[n].weeks)}`)); }); box.append(leg);
  box.append(rkEl("div","rkmon",...["Jan","Apr","Jul","Oct","Dec"].map(m=>rkEl("span","",m))));
  const years=[...new Set(spells.flatMap(s=>[new Date(s.from).getFullYear(), new Date(s.to-1).getFullYear()]))].sort((a,b)=>b-a);
  years.forEach(y=>{ const a=+new Date(y,0,1), b=+new Date(y+1,0,1), bar=rkEl("div","rkbar"); let alt=0;
    spells.filter(s=>s.to>a && s.from<b).forEach(s=>{ const l=Math.max(a,s.from), r=Math.min(b,s.to), seg=rkEl("button","rkseg"+(alt++%2?" alt":"")), top=tops.findIndex(k=>s.keys.includes(k)), names=s.keys.map(canonName).join(" / "), weeks=Math.round((s.to-s.from)/6048e5);
      seg.type="button"; seg.style.left=(l-a)/(b-a)*100+"%"; seg.style.width=(r-l)/(b-a)*100+"%"; seg.dataset.name=names; const tip=`${names}: ${weekLabel(s.w)}${s.end===s.w?"":` to ${weekLabel(s.end)}`}, ${rkWeeks(weeks)}`; seg.title=tip; seg.setAttribute("aria-label",tip); seg.setAttribute("aria-pressed","false");
      if(top>=0){ seg.classList.add("top"); seg.style.background=SERIES_COLOURS[top]; }
      seg.addEventListener("click",()=>{ box.querySelectorAll(".rkseg[aria-pressed=true]").forEach(x=>x.setAttribute("aria-pressed","false")); seg.setAttribute("aria-pressed","true");
        say.replaceChildren(); s.keys.forEach((k,n)=>say.append(n?" / ":"", rkWho(tour,k))); say.append(tip.slice(names.length)); });
      bar.appendChild(seg); });
    box.append(rkEl("div","rkyr",rkEl("span","",String(y)),bar)); });
  box.append(say);
  /* a name goes in a block only where all of it fits */
  requestAnimationFrame(()=>{ const c=document.createElement("canvas").getContext("2d"); box.querySelectorAll(".rkseg").forEach(s=>{ const f=getComputedStyle(s); c.font=`${f.fontWeight} ${f.fontSize} ${f.fontFamily}`; const room=s.clientWidth-parseFloat(f.paddingLeft)*2+1, n=s.dataset.name; if(c.measureText(n).width<=room) s.textContent=n; }); });
  return {box, pic:()=>({title:`${tour} no. 1s`, file:[tour,"no 1s"], make:()=>picSheet({eyebrow:"Tennis Tipping rankings", title:`${tour} no. 1s`, sub:`${tops.map((k,n)=>`${canonName(k)} ${R.one[n].weeks} weeks`).join(" \u00b7 ")}`, titleSize:92, height:years.length*48+34, body:(c,x,at,inner)=>{
    const L=x+86, wide=inner-86; ["Jan","Apr","Jul","Oct"].forEach((m,n)=>picText(c,m,L+wide*n/4,at+18,{font:PIC.mono(20),color:PIC.slate}));
    years.forEach((y,n)=>{ const a=+new Date(y,0,1), b=+new Date(y+1,0,1), Y=at+32+n*48; let alt=0; picText(c,String(y),x,Y+29,{font:PIC.mono(25),color:PIC.slate});
      spells.filter(s=>s.to>a && s.from<b).forEach(s=>{ const l=L+wide*(Math.max(a,s.from)-a)/(b-a), r=L+wide*(Math.min(b,s.to)-a)/(b-a), top=tops.findIndex(k=>s.keys.includes(k)); c.fillStyle=top>=0?SERIES_INK[top]:alt%2?"#1B2D3B":"#24394A"; alt++; c.fillRect(l,Y,Math.max(1,r-l-3),40);
        const nm=s.keys.map(canonName).join(" / "), F=PIC.sans(22,top>=0?600:500); if(picWidth(nm,F)<=r-l-16) picText(c,nm,l+7,Y+28,{font:F,color:top>=0?"#0B1620":PIC.line}); }); }); }})})};
}

function rankTop(tour, mount){
  const R=recordRows(tour), ws=rankIx(tour).ws; if(!R.one.length){ mount.innerHTML=`<div class="empty"><strong>Nothing to show yet</strong></div>`; return {}; }
  if(ws.some(w=>w.est)) rkNote(mount,"Weeks from 2007 to 2010 (and February 2006) come from estimated rankings, rebuilt from the results.");
  const one=R.one.reduce((m,o)=>o.longest>m.longest?o:m,R.one[0]), ten=R.ten.reduce((m,o)=>o.streak>m.streak?o:m,R.ten[0]), tie=(l,k,v)=>l.filter(r=>r[k]===v).map(r=>r.player).slice(0,3).join(", ");
  rkTiles(mount,[["Weeks covered",rankIx(tour).span.reduce((a,b)=>a+b,0).toLocaleString(),`${ws.length} lists since ${weekLabel(ws[0])}`],["Players at no. 1",String(R.one.length),"all time"],["Most weeks at no. 1",String(R.one[0].weeks),tie(R.one,"weeks",R.one[0].weeks)],
    ["Longest reign",rkWeeks(one.longest),tie(R.one,"longest",one.longest)],["Longest run in the top 10",rkWeeks(ten.streak),tie(R.ten,"streak",ten.streak)],["Most points held",R.points[0].points.toLocaleString(),`${R.points[0].player}, ${R.points[0].week}`]]);
  const h=rkEl("h3","sec",`${tour} no. 1s by year`); mount.appendChild(h); const T=rankTimeline(tour,R); mount.appendChild(T.box);
  const g=rkEl("div","recgrid"); g.style.marginTop="26px"; mount.appendChild(g);
  const who={k:"name",h:"Player",render:r=>rkWho(tour,r.player),csv:r=>r.player}, num=(k,h,c)=>({k,h,cls:"num"+(c?" "+c:"")}), land={h:"Country",csv:r=>r.country};
  rkCard(tour,g,{title:"Weeks at no. 1", by:["weeks"], hint:"A list counts for every week until the next one. The 2020 freeze (16 March to 24 August) isn\u2019t counted.", cols:[who,num("weeks","Weeks"),num("reigns","Reigns"),num("longest","Longest"),num("yearEnd","Year-ends","rkp")], rows:R.one, extra:[land,{k:"first",h:"First list at no. 1"},{k:"last",h:"Latest list at no. 1"}]});
  rkCard(tour,g,{title:"Weeks in the top 10", by:["weeks"], hint:"Missing one list ends a run.", cols:[who,num("weeks","Weeks"),num("streak","Longest run"),num("atNo1","At no. 1")], rows:R.ten, extra:[land,{k:"streakEnd",h:"Run ended"}]});
  const reigns=R.reigns.map(r=>({keys:r.keys, weeks:r.weeks, from:weekLabel(r.from), to:weekLabel(r.to), when:r.from===r.to?weekLabel(r.from):`${weekLabel(r.from)} \u2013 ${weekLabel(r.to)}`}));
  rkCard(tour,g,{title:"Every reign, newest first", hint:tour==="Doubles"?"Each player\u2019s own time at the top. Partners who came and went together share a line.":"", cols:[{k:"name",h:"No. 1",render:r=>{ const s=rkEl("span",""); r.keys.forEach((k,n)=>s.append(n?" / ":"",rkWho(tour,k))); return s; },csv:r=>r.keys.map(canonName).join(" / ")},{k:"when",h:"Held",cls:"rkwrap",render:r=>esc(r.when),csv:r=>r.when},num("weeks","Weeks")], rows:reigns});
  rkCard(tour,g,{title:"Most points ever held", by:["points"], hint:"Each player\u2019s best total.", cols:[who,{...num("points","Points"),render:r=>r.points.toLocaleString(),csv:r=>r.points},num("rank","Rank then"),{k:"week",h:"List",cls:"rkp"}], rows:R.points, extra:[land]});
  rkCard(tour,g,{title:"Biggest climbs", by:["gain"], hint:"From one list to the next. No list comes out during a Grand Slam, so those climbs cover two weeks.", cols:[who,num("gain","Places"),{k:"to",h:"From, to",cls:"mono",render:r=>`#${r.from} \u2192 #${r.to}`,csv:r=>`${r.from} to ${r.to}`},{k:"week",h:"List",cls:"rkp"}], rows:R.climbs, extra:[land]});
  rkCard(tour,g,{title:"Weeks at no. 1 by country", by:["weeks"], hint:tour==="Doubles"?"A week counts once for a country, even when both partners are from there.":"", cols:[{k:"country",h:"Country",cls:"mono"},num("weeks","Weeks"),num("count","Players"),{k:"who",h:"Who",cls:"rkp",render:r=>{ const l=r.who.split(", "); return esc(l.slice(0,3).join(", "))+(l.length>3?` <span class="dim">+${l.length-3}</span>`:""); },csv:r=>r.who}], rows:R.countries});
  rkCard(tour,g,{title:"Newest names", hint:"The first list each player was in.", cols:[who,{k:"debut",h:"First ranked"},{k:"status",h:"Now",render:r=>r.status==="active"?'<span class="rkup">ranked</span>':'<span class="dim">not ranked</span>',csv:r=>r.status}], rows:R.debuts, extra:[land,{k:"lastSeen",h:"Last ranked"}]});
  return {pic:T.pic, post:()=>[bb(`${tour}: most weeks at no. 1`), ...R.one.slice(0,10).map((r,n)=>`${n+1}. ${r.player}: ${r.weeks} (longest reign ${r.longest})`), "", bb("Most weeks in the top 10"), ...R.ten.slice(0,10).map((r,n)=>`${n+1}. ${r.player}: ${r.weeks}`), "", siteLink(rankHash(tour))].join("\n")};
}

/* ---------------- year-end ---------------- */
function rankYears(tour, mount){
  const st=RANK_UI[tour], ix=rankIx(tour), ends=yearEndWeeks(tour), over=ends.map(w=>rankYearOver(tour,w.season));
  let n=ends.findIndex(w=>w.season===st.ye); if(n<0){ if(st.ye && OLDER) return {}; n=0; st.ye=""; }
  const w=ends[n], done=over[n], before=ends[n+1], was=before?ix.pos[ix.at.get(weekId(before))]:null, seen=new Set();
  const rows=(w.list||[]).slice().sort((a,b)=>a.rank-b.rank).filter(r=>{ const k=keyOf(r.name); return !seen.has(k) && seen.add(k); }).map(r=>{ const k=keyOf(r.name), p=was&&was.get(k); return {k, rank:Number(r.rank), name:canonName(r.name), country:r.country||canonCountry(r.name)||"", points:Number(r.points), events:r.events, last:p?p.rank:null, move:p?p.rank-r.rank:null}; });
  const go=i=>rankGo(tour,{ye:i?ends[i].season:"", all:false}), top=rkEl("div","sstop"), step=(t,i,say)=>{ const b=rkEl("button","btn sm",t); b.type="button"; b.setAttribute("aria-label",say); if(!ends[i]){ b.disabled=true; b.style.opacity=".4"; } else b.addEventListener("click",()=>go(i)); return b; };
  const pick=selectOf(ends.map((e,i)=>[String(i),e.season]), String(n), v=>go(+v)); pick.setAttribute("aria-label","Season");
  top.append(rkEl("h3","sec",`${w.season} ${done?"year-end":"so far"}`), rkEl("div","ssctl",step(`\u2190 ${(ends[n+1]||{}).season||""}`.trim(),n+1,"Season before"),pick,step(`${(ends[n-1]||{}).season||""} \u2192`.trim(),n-1,"Season after"))); mount.appendChild(top);
  rkNote(mount,`${done?"The last list of the season":"The newest list"}: ${weekLabel(w)}.${w.est?" "+estNote(w):""}`).style.marginTop="6px";
  const grid=rkEl("div","rkgrid"), left=rkEl("div",""), side=rkEl("div",""); mount.appendChild(grid); grid.append(left,side);
  const ysay=r=>was ? r.last==null?'<span class="dim">\u2014</span>':`#${r.last}` : "", cols=[{k:"rank",h:"#",cls:"num rkno"},{k:"name",h:"Player",cls:"rknm",render:r=>{ const s=rkEl("span","",rkWho(tour,r.name)); s.append(rkEl("small","",`${r.country}${was?` \u00b7 ${before.season}: ${r.last?"#"+r.last:"\u2013"}`:""}`)); return s; },csv:r=>r.name},
    {k:"country",h:"Country",cls:"ctry rkp"},{k:"points",h:"Points",cls:"num",render:r=>r.points.toLocaleString(),csv:r=>r.points},{k:"events",h:"Trn",cls:"num rkp"},...(was?[{k:"last",h:`End of ${before.season}`,cls:"num rkp",render:ysay,csv:r=>r.last??""}]:[])];
  const draw=()=>{ const t=tableOf(cols, st.all?rows:rows.slice(0,20)); t.classList.add("rklist"); cols.forEach((c,i)=>{ if(/\brkp\b/.test(c.cls||"")) t.querySelectorAll("th")[i].classList.add("rkp"); }); const foot=rkEl("div","rkfoot"); if(!st.all && rows.length>20){ const b=rkEl("button","btn",`Show all ${rows.length}`); b.type="button"; b.addEventListener("click",()=>{ st.all=true; draw(); }); foot.append(b); } left.replaceChildren(t,foot); }; draw();

  /* every season's top three, and who has been there most */
  const third=(e,rk)=>{ const s=new Set(), l=(e.list||[]).filter(r=>r.rank===rk).filter(r=>!s.has(keyOf(r.name)) && s.add(keyOf(r.name))).map(r=>canonName(r.name)); return l; };
  const three=ends.map((e,i)=>({season:e.season, i, est:e.est, so:!over[i], a:third(e,1), b:third(e,2), c:third(e,3)})), cell=k=>r=>{ const s=rkEl("span",""); if(!r[k].length){ s.className="dim"; s.textContent="\u2014"; } r[k].forEach((nm,j)=>s.append(j?" / ":"",rkWho(tour,nm))); return s; };
  const g=rkEl("div",""); side.appendChild(g);
  rkCard(tour,g,{title:"Top three every year", top:30, hint:tour==="Doubles"?"Partners often share a place, and the next one is then skipped.":"", cols:[{k:"season",h:"Season",cls:"mono",render:r=>{ const b=rkEl("button","linkish",r.season); b.type="button"; b.addEventListener("click",()=>go(r.i)); return rkEl("span","",b,r.est?rkEl("span","sskind","est."):null,r.so?rkEl("span","sskind","so far"):null); },csv:r=>r.season+(r.est?" (est.)":"")},
    ...[["a","No. 1"],["b","No. 2"],["c","No. 3"]].map(([k,h])=>({k,h,render:cell(k),csv:r=>r[k].join(" / ")}))], rows:three}); g.querySelector(".reccard").classList.add("rkye3");
  const count=new Map(); ends.forEach((e,i)=>{ if(!over[i]) return; const s=new Set(); (e.list||[]).forEach(r=>{ const k=keyOf(r.name); if(s.has(k)||r.rank>10) return; s.add(k); const c=count.get(k)||{key:k,player:canonName(k),n:0,one:0,best:99,years:[]}; c.n++; if(r.rank===1) c.one++; c.best=Math.min(c.best,r.rank); c.years.push(e.season); count.set(k,c); }); });
  const g2=rkEl("div","recgrid"); g2.style.marginTop="28px"; mount.appendChild(g2);
  rkCard(tour,g2,{title:"Most year-end top 10s", by:["n","one"], cols:[{k:"name",h:"Player",render:r=>rkWho(tour,r.player),csv:r=>r.player},{k:"n",h:"Seasons",cls:"num"},{k:"one",h:"At no. 1",cls:"num"},{k:"best",h:"Best",cls:"num",render:r=>"#"+r.best,csv:r=>r.best}], rows:[...count.values()].sort((a,b)=>b.n-a.n||b.one-a.one||a.best-b.best||a.player.localeCompare(b.player)), extra:[{h:"Which",csv:r=>r.years.slice().reverse().join(", ")}]});
  const title=`${tour} ${done?"year-end":"rankings, "}${done?" rankings":"so far"} ${w.season}`.replace("rankings, so far","rankings so far,");
  return {post:()=>[bb(`${title}${w.est?" (est.)":""}`), ...rows.slice(0,st.all?50:20).map(r=>`${r.rank}. ${r.name} (${r.country}) ${r.points.toLocaleString()}`), "", siteLink(rankHash(tour)+(st.ye?"":"/"+w.season))].join("\n"),
    pic:()=>({title, file:[tour,done?"year end":"so far",w.season], cut:"10", cuts:[["Top 10","10"],["Top 20","20"]], cutName:c=>"top "+c, make:c=>tablePicture("Tennis Tipping rankings", title, weekLabel(w), tableOf([{k:"rank",h:"#",cls:"num rk"},{k:"name",h:"Player"},{k:"country",h:"",cls:"mono rk"},{k:"points",h:"Points",cls:"num",render:r=>r.points.toLocaleString()},...(was?[{k:"last",h:"End of "+before.season,cls:"num",render:r=>r.last?"#"+r.last:"\u2014"}]:[])], rows.filter(r=>r.rank<=+(c||10))))}),
    csv:()=>downloadCsv(cols.map(c=>c.k==="rank"?{...c,h:"Rank"}:c), rows, `${tour.toLowerCase()}-year-end-${w.season}.csv`)};
}

/* ---------------- compare ---------------- */
function rankCompare(tour, mount){
  const st=RANK_UI[tour], ix=rankIx(tour), last=ix.ws.length-1, id=`rk${tour[0]}C`; st.cmp=[...new Map(st.cmp.map(n=>[keyOf(n),canonName(n)])).values()].slice(0,4);
  const chips=rkEl("div","rkchips"), set=l=>{ st.cmp=l; rankAddress(tour); renderTour(tour); };
  st.cmp.forEach((n,i)=>{ const d=document.createElement("i"), x=rkEl("button","","\u00d7"); d.className="rkkey"; d.style.background=SERIES_COLOURS[i]; x.type="button"; x.setAttribute("aria-label","Remove "+n); x.addEventListener("click",()=>set(st.cmp.filter(m=>m!==n))); chips.append(rkEl("span","rkchip",rkEl("span","",d,n),x)); });
  const msg=rkEl("p","hint"); msg.style.margin="0 0 12px";
  if(st.cmp.length<4){
    const inp=document.createElement("input"), dl=document.createElement("datalist"), bar=rkEl("div","controls"); inp.type="text"; inp.id=id; inp.autocomplete="off"; inp.placeholder=st.cmp.length?"Add another player\u2026":"Add a player\u2026"; dl.id=id+"L"; inp.setAttribute("list",dl.id);
    [...ix.last.keys()].map(canonName).sort((a,b)=>a.localeCompare(b)).forEach(n=>{ const o=document.createElement("option"); o.value=n; dl.appendChild(o); });
    const add=()=>{ const v=inp.value.trim(); if(!v) return; const near=rkResolve(ix,v);
      if(near.length===1){ inp.value=""; set([...st.cmp, near[0]]); }
      else { msg.replaceChildren(); if(!near.length) msg.append(`Nobody called \u201c${v}\u201d has been ranked in ${tour.toLowerCase()}.`); else { msg.append("Did you mean "); near.slice(0,5).forEach((n,i,a)=>{ const b=rkEl("button","linkish",n); b.type="button"; b.addEventListener("click",()=>set([...st.cmp,n])); msg.append(i?(i===a.length-1?" or ":", "):"",b); }); msg.append("?"); } } };
    inp.addEventListener("change",add); inp.addEventListener("keydown",e=>{ if(e.key==="Enter") add(); }); const f=field(`Up to four players`,inp,"grow"); f.querySelector("label").htmlFor=id; bar.append(f,dl); bar.style.marginBottom="12px"; mount.append(bar); }
  mount.append(chips,msg);
  if(!st.cmp.length){ const e=rkEl("div","empty"); e.innerHTML="<strong>Pick players to compare</strong>Their rankings go on one chart. Or start with "; const quick=(t,l)=>{ const b=rkEl("button","btn sm",t); b.type="button"; b.style.margin="3px"; b.addEventListener("click",()=>set(l)); return b; };
    const R=recordRows(tour); e.append(document.createElement("br"),quick("The top four now",ix.ws[last].list.slice().sort((a,b)=>a.rank-b.rank).slice(0,4).map(r=>canonName(r.name))),quick("Most weeks at no. 1",R.one.slice(0,4).map(r=>r.player)),quick("Most weeks in the top 10",R.ten.slice(0,4).map(r=>r.player))); mount.appendChild(e); return {}; }
  const series=st.cmp.map(n=>({name:n, data:playerHistory(tour,n)})), none=series.filter(s=>!s.data.length); if(none.length && !OLDER) rkNote(mount,`${none.map(s=>s.name).join(" and ")}: never ranked in ${tour.toLowerCase()}.`);
  const some=series.filter(s=>s.data.length); if(!some.length) return {};
  rankChart(tour, mount, series, [...new Set(some.flatMap(s=>s.data.map(d=>d.season)))].sort().reverse());
  const rows=series.map((s,i)=>{ if(!s.data.length) return null; const x=historyStats(s.data), on=ix.last.get(keyOf(s.name))===last; return {name:s.name, i, now:on?x.current.rank:null, points:on?Number(x.current.points):null, high:x.careerHigh.rank, when:histLabel(x.careerHigh), weeks:x.weeks, top10:x.inTop10, no1:x.atNo1, most:Math.max(...s.data.map(d=>Number(d.points)))}; }).filter(Boolean);
  const cols=[{k:"name",h:"Player",render:r=>{ const d=document.createElement("i"); d.className="rkkey"; d.style.background=SERIES_COLOURS[r.i]; return rkEl("span","",d,rkWho(tour,r.name)); },csv:r=>r.name},{k:"now",h:"Now",cls:"num",render:r=>r.now?"#"+r.now:'<span class="dim">NR</span>',csv:r=>r.now?"#"+r.now:"NR"},{k:"high",h:"High",cls:"num",render:r=>`<span title="First reached: ${esc(r.when)}">#${r.high}</span>`,csv:r=>"#"+r.high},{k:"most",h:"Most points",cls:"num rkp",render:r=>r.most.toLocaleString(),csv:r=>r.most},{k:"weeks",h:"Weeks ranked",cls:"num rkp"},{k:"top10",h:"In top 10",cls:"num"},{k:"no1",h:"At no. 1",cls:"num"}];
  const t=tableOf(cols,rows); t.classList.add("rkcmp"); cols.forEach((c,i)=>{ if(/\brkp\b/.test(c.cls||"")) t.querySelectorAll("th")[i].classList.add("rkp"); }); mount.appendChild(t);
  let ahead="";
  if(some.length===2){ const [a,b]=some.map(s=>keyOf(s.name)); let n=0,x=0,y=0; ix.pos.forEach(m=>{ const p=m.get(a), q=m.get(b); if(!p||!q) return; n++; if(p.rank<q.rank) x++; else if(q.rank<p.rank) y++; });
    if(n) ahead=`${some[0].name} was ranked higher in ${x.toLocaleString()} of the ${n.toLocaleString()} lists they were both in, ${some[1].name} in ${y.toLocaleString()}${n-x-y?`, level in ${n-x-y}`:""}.`;
    const p=rkEl("p","rksay",ahead+" "), go=rkEl("button","linkish","Their head to head"); go.type="button"; go.addEventListener("click",()=>openH2H(some[0].name,some[1].name,tour)); p.append(go); mount.appendChild(p); }
  const names=some.map(s=>s.name), title=names.join(", ");
  return {post:()=>[bb(`${tour} rankings: ${title}`), ...rows.map(r=>`${r.name}: ${r.now?"#"+r.now+" now":"not ranked now"}, career high #${r.high} (${r.when}), ${rkWeeks(r.top10)} in the top 10, ${r.no1} at no. 1`), ...(ahead?[ahead]:[]), "", siteLink(rankHash(tour))].join("\n"),
    pic:()=>({title, file:[tour,"compare",...names], make:()=>chartPicture({eyebrow:`${tour} ${st.metric==="rank"?"rankings":"ranking points"}${st.pSeason?" \u00b7 "+st.pSeason:""}`, title:names.join(" v "), sub:"", metric:st.metric, series:rankCut(series,st.pSeason)})}), csv:()=>downloadCsv(cols, rows, `${tour.toLowerCase()}-compare.csv`)};
}
/* a typed name: itself, an old name, or those it could be the start of */
function rkResolve(ix, text){
  if(ix.last.has(keyOf(text))) return [canonName(text)];
  const f=mFold(text), all=[...ix.last.entries()].sort((a,b)=>b[1]-a[1]).map(([k])=>k), same=all.filter(k=>mFold(canonName(k))===f || mFold(k)===f); if(same.length) return same.map(canonName);
  return f ? all.filter(k=>mFold(canonName(k)).includes(f)).map(canonName) : [];
}
const rankCut = (series, season) => season ? series.map(s=>({...s, data:s.data.filter(d=>d.season===season)})) : series;
/* the chart, with ranking or points and the years to show */
function rankChart(tour, mount, series, seasons){
  const st=RANK_UI[tour], ctl=rkEl("div","rkctl"), nav=rkEl("div","subnav"), box=rkEl("div","chartbox"); if(st.pSeason && !seasons.includes(st.pSeason)) st.pSeason="";
  const draw=()=>{ box.replaceChildren(lineChart(rankCut(series,st.pSeason), st.metric)); [...nav.children].forEach(b=>b.setAttribute("aria-pressed",String(b.dataset.k===st.metric))); };
  [["rank","Ranking"],["points","Points"]].forEach(([k,t])=>{ const b=rkEl("button","",t); b.type="button"; b.dataset.k=k; b.addEventListener("click",()=>{ st.metric=k; draw(); }); nav.appendChild(b); });
  const s=selectOf([["","Whole career"],...seasons.map(x=>[x,x])], st.pSeason, v=>{ st.pSeason=v; draw(); }); s.setAttribute("aria-label","Years on the chart"); ctl.append(nav,s); mount.append(ctl,box); draw();
}

/* ---------------- one player's history ---------------- */
function rankPlayer(tour, mount){
  const st=RANK_UI[tour], ix=rankIx(tour), name=canonName(st.player), k=keyOf(name), hist=playerHistory(tour,name), s=historyStats(hist), last=ix.ws.length-1, on=ix.last.get(k)===last;
  const back=rkEl("button","btn sm",`\u2190 ${tour} rankings`), page=rkEl("button","btn sm","Player page \u2192"); back.type=page.type="button"; back.addEventListener("click",()=>rankGo(tour,{player:null,pSeason:"",sub:"list"})); page.addEventListener("click",()=>showPlayer(name,tour)); back.style.marginBottom="12px"; mount.appendChild(back);
  const h=rkEl("h3","sec",name); h.append(" ",rkEl("span","ctry",canonCountry(name)||"")); mount.appendChild(rkEl("div","rkhead",h,page));
  if(!s && OLDER) return {};
  if(!s){ const e=rkEl("div","empty"); e.innerHTML=`<strong>Never ranked in ${tour.toLowerCase()}</strong>${esc(name)} isn\u2019t in any ${tour.toLowerCase()} list.`; mount.appendChild(e); return {}; }
  rkNote(mount,`${tour} ranking history${on?"":`: not ranked now, last in the list of ${histLabel(s.current)}`}.`);
  const now=ix.pos[last].get(k), hi=s.careerHigh.rank, atHigh=sumSpan(hist.filter(d=>d.rank===hi)), ends=yearEndWeeks(tour).filter(w=>rankYearOver(tour,w.season)).map(w=>({season:w.season, r:ix.pos[ix.at.get(weekId(w))].get(k)})).filter(x=>x.r), be=ends.length?ends.reduce((m,x)=>x.r.rank<m.r.rank?x:m,ends[0]):null, most=hist.reduce((m,d)=>Number(d.points)>Number(m.points)?d:m,hist[0]);
  rkTiles(mount,[["Now",on?"#"+now.rank:"NR",on?`${Number(now.points).toLocaleString()} points`:`last ranked #${s.current.rank}`],["Career high","#"+hi,`${histLabel(s.careerHigh)}, ${rkWeeks(atHigh)} there`],be&&["Best year-end","#"+be.r.rank,ends.filter(x=>x.r.rank===be.r.rank).map(x=>x.season).join(", ")],
    s.atNo1?["Weeks at no. 1",s.atNo1.toLocaleString(),""]:null,["Weeks in the top 10",s.inTop10.toLocaleString(),""],["Weeks ranked",s.weeks.toLocaleString(),`since ${histLabel(s.debut)}`],["Most points",Number(most.points).toLocaleString(),histLabel(most)]]);
  rankChart(tour, mount, [{name, data:hist}], s.seasons);

  /* a line a season, each opening to its lists */
  const rows=s.seasons.map(y=>{ const l=hist.filter(d=>d.season===y), e=ends.find(x=>x.season===y), b=l.reduce((m,d)=>d.rank<m.rank?d:m,l[0]), w=l.reduce((m,d)=>d.rank>m.rank?d:m,l[0]); return {season:y, list:l, est:l.some(d=>d.est), end:e?e.r.rank:null, so:!rankYearOver(tour,y), high:b.rank, low:w.rank, points:Math.max(...l.map(d=>Number(d.points))), weeks:sumSpan(l), top10:sumSpan(l.filter(d=>d.rank<=10)), no1:sumSpan(l.filter(d=>d.rank===1))}; });
  const cols=[{k:"season",h:"Season",cls:"mono",render:r=>{ const b=rkEl("button","rkopen",r.season); b.type="button"; b.setAttribute("aria-expanded","false"); return rkEl("span","",b,r.est?rkEl("span","sskind","est."):null); },csv:r=>r.season+(r.est?" (est.)":"")},{k:"end",h:"Year-end",cls:"num",render:r=>r.end?"#"+r.end:`<span class="dim">${r.so?"so far":"NR"}</span>`,csv:r=>r.end?"#"+r.end:r.so?"":"NR"},{k:"high",h:"High",cls:"num",render:r=>"#"+r.high,csv:r=>"#"+r.high},{k:"low",h:"Low",cls:"num",render:r=>"#"+r.low,csv:r=>"#"+r.low},{k:"points",h:"Most points",cls:"num rkp",render:r=>r.points.toLocaleString(),csv:r=>r.points},{k:"weeks",h:"Weeks",cls:"num"},...(s.inTop10?[{k:"top10",h:"Top 10",cls:"num"}]:[]),...(s.atNo1?[{k:"no1",h:"No. 1",cls:"num rkp"}]:[])];
  mount.appendChild(rkEl("h3","sec","Season by season")); const t=tableOf(cols,rows); t.classList.add("rkse"); cols.forEach((c,i)=>{ if(/\brkp\b/.test(c.cls||"")) t.querySelectorAll("th")[i].classList.add("rkp"); });
  const HC=[{k:"week",h:"List",render:d=>esc(d.week+(d.est?" (est.)":""))},{k:"rank",h:"Rank",cls:"num",render:d=>"#"+d.rank},{k:"points",h:"Points",cls:"num",render:d=>Number(d.points).toLocaleString()},{k:"move",h:"Change",render:d=>rkMove({move:d.move,fresh:d.i&&d.move==null?(ix.first.get(k)===d.i?"new":"back"):""})}];
  [...t.querySelectorAll("tbody tr")].forEach((tr,i)=>{ const b=tr.querySelector(".rkopen"); b.addEventListener("click",()=>{ const open=b.getAttribute("aria-expanded")==="true"; b.setAttribute("aria-expanded",String(!open)); if(open){ tr.nextSibling.remove(); return; } const x=rkEl("tr","rkdet"), td=rkEl("td","",tableOf(HC,rows[i].list.slice().reverse())); td.colSpan=cols.length; x.appendChild(td); tr.after(x); }); });
  mount.appendChild(t);
  const head=`${on?"#"+now.rank+" now":"Not ranked now"}, career high #${hi} (${histLabel(s.careerHigh)}), ${rkWeeks(s.inTop10)} in the top 10${s.atNo1?`, ${s.atNo1} at no. 1`:""}`;
  return {post:()=>[bb(`${name}: ${tour.toLowerCase()} ranking`), head+".", "", ...rows.map(r=>`${r.season}: ${r.end?"year-end #"+r.end+", ":""}high #${r.high}, low #${r.low}`), "", siteLink(rankHash(tour))].join("\n"),
    pic:()=>({title:`${name}: ${tour.toLowerCase()} ranking`, file:[name,tour,"ranking"], make:()=>chartPicture({eyebrow:`${tour} ${st.metric==="rank"?"ranking":"ranking points"}${st.pSeason?" \u00b7 "+st.pSeason:""}`, title:name, sub:head, metric:st.metric, series:rankCut([{name,data:hist}],st.pSeason)})}),
    csv:()=>downloadCsv([{k:"season",h:"Season"},{k:"week",h:"List"},{h:"Date",csv:d=>d.date?isoOf(d.date):""},{k:"rank",h:"Rank"},{k:"points",h:"Points"},{h:"Change",csv:d=>d.move??""},{h:"Estimated",csv:d=>d.est?"yes":""}], hist, `${recSlug(name)||"player"}-${tour.toLowerCase()}-ranking.csv`)};
}

/* Jump straight to a player's ranking history from anywhere. */
function showRanking(tour, name){ rankGo(tour, {player:canonName(name), pSeason:"", sub:"list"}, tour); }

/* ==================================================================
   CALENDAR AND TOURNAMENT PAGES
   The calendar is the season's index: every tournament by month and week,
   with who won it, or while it's to come its draw and whether it still
   needs a manager. Each one opens the tournament's own page.
   ================================================================== */
let CALENDAR = [];
const SURFACE_NAME = {H:"Hard", CL:"Clay", G:"Grass", IH:"Indoor hard"};
const CAL_START = {season:"", events:"atp", surface:"", month:"", manager:"", open:"", q:""};      // open: still without a manager
const CAL_UI = {...CAL_START};

/* This is called once per match by surfaceOf and the date ordering, so a linear
   scan of three thousand calendar rows each time turned into hundreds of
   millions of comparisons across a full archive. */
let CAL_INDEX = null;
function calIndex(){
  if(CAL_INDEX) return CAL_INDEX;
  CAL_INDEX = new Map();
  CALENDAR.forEach(c=>{
    const k=c.event+"|"+(c.season||"");
    if(!CAL_INDEX.has(k)) CAL_INDEX.set(k, c);
    if(!CAL_INDEX.has(c.event)) CAL_INDEX.set(c.event, c);
  });
  return CAL_INDEX;
}
/* A manager under the name they go by now. The calendar keeps the username each
   tournament was posted under; the name merges say who that is today. */
const mgrName = m => m ? canonName(m) : "";
const mgrNames = rows => [...new Set(rows.map(c=>mgrName(c.manager)).filter(Boolean))];

const calFor = (event, season) => {
  const ix=calIndex();
  return ix.get(event+"|"+(season||"")) || (season ? null : ix.get(event)) || null;
};

/* A new season's calendar goes up before its first tournament. Until a
   tournament's start date it's "to come": it shows on the calendar, but isn't
   counted among the tournaments held or run. The current season is the newest
   one with a ranking list or results. */
const todayISO = () => { const d=new Date(), z=n=>String(n).padStart(2,"0");
  return `${d.getFullYear()}-${z(d.getMonth()+1)}-${z(d.getDate())}`; };
const toCome = c => (c.date||"") > todayISO();
const begun  = s => MATCH_SEASONS.has(s) || KNOWN_SEASONS.has(s) || MATCHES.some(m=>m.season===s)
  || WEEKS.some(w=>w.season===s);
const currentSeason = list => list.find(begun) || list[0];
/* The year in the line above the heading follows it. */
function seasonHeading(){
  const s=currentSeason(seasonList()), e=document.querySelector(".eyebrow");
  if(!s) return;
  if(e) e.textContent=e.textContent.replace(/^\d{4}(?= season)/, s);
}

function calSeasons(){
  return [...new Set(CALENDAR.map(c=>c.season))].sort((a,b)=>b.localeCompare(a));
}

/* How many matches each tournament has and its finals, worked out once and kept
   until the data changes. Counting afresh for every row of the calendar went
   through the whole archive each time, twice a row. */
let CAL_MEMO = null;
function calMemo(){
  if(CAL_MEMO && CAL_MEMO.n===MATCHES.length && CAL_MEMO.cal===CALENDAR) return CAL_MEMO;
  const count=new Map(), won=new Map(), add=k=>count.set(k,(count.get(k)||0)+1);
  MATCHES.forEach(m=>{
    if(m.isBye) return;
    const k=m.event+"|"+m.season; add(m.event); add(k);
    if(m.round==="F" && m.stage==="Main" && !isTeamEvent(m.event)){ if(!won.has(k)) won.set(k,[]); won.get(k).push(m); }
  });
  return (CAL_MEMO={n:MATCHES.length, cal:CALENDAR, count, won, text:new Map(), week:new Map()});
}
const eventMatchCount = (event, season) => calMemo().count.get(season ? event+"|"+season : event) || 0;

/* ------------------------------------------------------------------
   READING A CALENDAR
   The sheet is tab-separated with a month name above each block and a
   repeated header row, both of which are skipped. The season comes from
   the date column unless one is typed in.
   ------------------------------------------------------------------ */
const MONTH_WORDS=new Set(["january","february","march","april","may","june","july",
  "august","september","october","november","december"]);

/* Every season's sheet is laid out a little differently \u2014 seven columns one
   year, eight the next, dots or slashes in the dates, tier numbers appended to
   names. Rather than learn each shape, each cell is identified by what it
   contains: a week code, a date, a draw size, a surface, a country code. What's
   left is the tournament, and the last cell standing is the manager. */
const SURF_MAP={H:"H",HARD:"H",IH:"IH",INDOOR:"IH",CL:"CL",CLAY:"CL",
  G:"G",GR:"G",GRASS:"G",ICL:"ICL"};
const RE_WEEK=/^\d{1,2}[a-z]?$/i;
const RE_DATE=/^(\d{1,2})[.\/-](\d{1,2})[.\/-](\d{2,4})$/;
const RE_DRAW=/^\d{1,3}(\s*\/\s*\d{1,4})*$/;
const RE_CTRY=/^[A-Z]{2,4}(\s*\/\s*[A-Z]{2,4})*$/;
const RE_SURF=/^[A-Za-z]{1,5}(\s*\/\s*[A-Za-z]{1,5})*$/;

function normSurface(v){
  const first=String(v||"").split("/")[0].trim().toUpperCase();
  return SURF_MAP[first] || "";
}
/* "Dallas 500" and "Dallas" are the same tournament; the tier and the
   challenger marker belong to the row, not the name. */
function baseEventName(name){
  return String(name)
    .replace(/\s*\bCH\*?(?=\s|$)/gi,"")
    .replace(/\s*\b(250|500|1000|ITF|Finals)\b\s*$/i,"")
    .replace(/\s{2,}/g," ").trim();
}

function parseCalendar(text, seasonOverride){
  const out=[], bad=[], notes=[];
  String(text).split(/\r?\n/).forEach(line=>{
    const cells=line.split("\t").map(x=>x.trim());
    const live=cells.filter(Boolean);
    if(live.length<4) return;                       // month headings and blanks
    if(/\btournament\b/i.test(line) && /\bmanager\b/i.test(line)) return;
    if(/^week\b/i.test(live[0]) || /opened by/i.test(line)) return;

    let week="", dates=[], draw=null, surface="", country="", rest=[];
    live.forEach(c=>{
      if(!week && RE_WEEK.test(c)){ week=c; return; }
      const dm=c.match(RE_DATE);
      if(dm){ dates.push(dm); return; }
      if(!draw && RE_DRAW.test(c) && c.includes("/")){ draw=c; return; }
      if(!country && RE_CTRY.test(c) && c===c.toUpperCase() && !/^\d/.test(c)
         && !normSurface(c)){ country=c; return; }
      if(!surface && RE_SURF.test(c) && normSurface(c)){ surface=normSurface(c); return; }
      rest.push(c);
    });
    if(!rest.length){ bad.push(line.trim()); return; }
    const manager = rest.length>1 ? rest[rest.length-1] : "";
    /* "Basel 500" is Basel, as in every other season */
    const name    = (rest.length>1 ? rest.slice(0,-1).join(" ") : rest[0]).replace(/\s+(250|500|1000)$/,"");
    if(!name){ bad.push(line.trim()); return; }

    const d0=dates[0];
    const yr = d0 ? (d0[3].length===2 ? "20"+d0[3] : d0[3]) : "";
    const date = d0 ? `${yr}-${String(+d0[2]).padStart(2,"0")}-${String(+d0[1]).padStart(2,"0")}` : "";
    const opened = dates[1] ? `${dates[1][1]}/${dates[1][2]}/${dates[1][3]}` : "";
    const sizes=(draw||"").split("/").map(x=>parseInt(x,10)).filter(x=>!isNaN(x));
    if(draw && sizes.some(x=>x>512)) notes.push(`draw size "${draw}" for ${name} looks mistyped`);
    if(!surface) notes.push(`no surface read for ${name}`);

    out.push({season:"", code:week, date, opened, name, event:baseEventName(name),
      country, surface, draw:sizes, manager,
      challenger:/\bCH\*?\b/i.test(name) || /\b(ITF|FUT|Futures)\b/i.test(name) || /NextGen/i.test(name),
      _year:yr});
  });

  /* Dates can be mistyped a year out, so the season is whichever year most of
     them agree on unless one is given. */
  let season=seasonOverride;
  if(!season){
    const c={};
    out.forEach(r=>{ if(r._year) c[r._year]=(c[r._year]||0)+1; });
    season=Object.keys(c).sort((a,b)=>c[b]-c[a])[0]||"";
  }
  out.forEach(r=>{
    if(r._year && r._year!==season) notes.push(`${r.name} is dated ${r._year}, filed under ${season}`);
    r.season=season; delete r._year;
  });
  return {rows:out, bad, notes};
}

/* Two tournaments in one season can share a city: a Challenger in Rome in
   April and the Masters in May. Under one event name their results would run
   together, so the calendar keeps them apart. The tour event keeps the plain
   name; a Challenger takes its calendar name ("Rome CH"), and a second one
   of the same name is numbered ("Sao Paulo 2 CH"). */
function separateSharedEvents(seasons){
  seasons.forEach(sea=>{
    const rows=CALENDAR.filter(c=>c.season===sea);
    const taken=new Set(rows.map(c=>c.event.toLowerCase()));
    const by=new Map();
    rows.forEach(c=>{ if(!by.has(c.event)) by.set(c.event,[]); by.get(c.event).push(c); });
    by.forEach((list,ev)=>{
      if(list.length<2) return;
      list.sort((a,b)=>(a.challenger-b.challenger) || String(a.date).localeCompare(String(b.date)));
      const seen=new Map();
      list.slice(1).forEach(c=>{
        let nm=String(c.name).replace(/\*/g,"").trim();
        const n=(seen.get(nm)||(list[0].name.replace(/\*/g,"").trim()===nm?1:0))+1;
        seen.set(nm,n);
        if(n>1){ const i=nm.lastIndexOf(" "); nm=`${nm.slice(0,i)} ${n} ${nm.slice(i+1)}`; c.name=nm; }
        if(taken.has(nm.toLowerCase())) nm=`${nm} (${c.code})`;
        taken.add(nm.toLowerCase());
        c.event=nm;
      });
    });
  });
}

on("btnCal","click",()=>{
  const msg=$("calMsg"); msg.className="msg";
  const text=val("calIn");
  if(!text.trim()){ msg.className="msg err"; msg.textContent="Nothing to add \u2014 the calendar box is empty."; return; }
  const {rows,bad,notes}=parseCalendar(text, val("calSeason").trim());
  if(!rows.length){
    msg.className="msg err";
    msg.textContent="No calendar rows recognised. Each needs eight tab-separated columns: week, date, thread opened, tournament, country, surface, draw size, manager.";
    return;
  }
  snapshot("calendar paste");
  const seasons=[...new Set(rows.map(r=>r.season))];
  /* Merged on season and week code rather than wiping the season, so pasting
     one month at a time doesn't discard the rest of the year. */
  const incoming=new Set(rows.map(r=>r.season+"|"+r.code));
  const before=CALENDAR.length;
  /* A row pasted again keeps the event name it already had, which may have
     been set by hand to keep it apart from another tournament. */
  const had=new Map(CALENDAR.map(c=>[c.season+"|"+c.code+"|"+c.name, c.event]));
  rows.forEach(r=>{ const e=had.get(r.season+"|"+r.code+"|"+r.name); if(e) r.event=e; });
  /* a replaced row keeps its place in the file; new ones go at the end */
  const slot=r=>r.season+"|"+r.code, put=new Set();
  CALENDAR = CALENDAR.flatMap(c=>{ const k=slot(c); if(!incoming.has(k)) return [c];
    if(put.has(k)) return []; put.add(k); return rows.filter(r=>slot(r)===k); });
  CALENDAR = CALENDAR.concat(rows.filter(r=>!put.has(slot(r))));
  separateSharedEvents(seasons);
  CAL_INDEX=null;
  const replaced=before + rows.length - CALENDAR.length;

  /* An event already in the matches under a different spelling can't be linked
     by name alone, so those are named rather than guessed at. */
  const evs=[...new Set(MATCHES.filter(m=>seasons.includes(m.season)).map(m=>m.event))];
  const known=new Set(CALENDAR.filter(c=>seasons.includes(c.season)).map(c=>c.event));
  const orphanEvents=evs.filter(e=>!known.has(e));
  const orphanCal=rows.filter(r=>!evs.includes(r.event) && !r.challenger).map(r=>r.name);

  const bits=[`${replaced?`Added ${rows.length-replaced} and replaced ${replaced}`:`Added ${rows.length}`} `
    + `tournaments for ${seasons.join(", ")}`
    + ` \u2014 ${new Set(rows.map(r=>r.manager)).size} managers, `
    + `${rows.filter(r=>r.challenger).length} challengers.`];
  if(orphanEvents.length) bits.push(`These events have matches but no calendar row: ${orphanEvents.join(", ")}.`);
  if(orphanCal.length && orphanCal.length<=12) bits.push(`No matches entered yet for: ${orphanCal.join(", ")}.`);
  if(bad.length) bits.push(`${bad.length} line${bad.length===1?"":"s"} skipped.`);
  if(notes.length) bits.push(`Worth a look: ${[...new Set(notes)].slice(0,6).join("; ")}`
    + (notes.length>6?` and ${notes.length-6} more.`:"."));
  msg.className=(orphanEvents.length||bad.length||notes.length)?"msg warn":"msg";
  msg.textContent=bits.join(" ");
  setVal("calIn",""); markDirty(); refreshAll();
});

/* The filters above the list. They are made once and kept, so typing in the
   search is never interrupted; calDraw does the list under them. */
const CAL_SHOW = 200;
let CAL_N = CAL_SHOW, CAL_SEEN = {groups:[], rows:[], champs:true};
const calNoun = (level, n) => level==="ch" ? (n===1?"Challenger or Futures event":"Challengers and Futures") : (level==="atp"?"tour event":"tournament")+(n===1?"":"s");

function calCss(){
  if($("calCss")) return;
  const st=document.createElement("style"); st.id="calCss";
  st.textContent=`
#calList{margin-top:18px;--calcols:minmax(150px,1.5fr) 66px 124px minmax(110px,1fr) minmax(170px,1.45fr) minmax(96px,.8fr)}
#calList.ahead{--calcols:minmax(180px,1.6fr) 90px 150px minmax(140px,1fr)}
.calgrp{margin:0 0 30px;scroll-margin-top:50px}
.calhd,.calwk{display:grid;grid-template-columns:104px minmax(0,1fr);gap:0 16px}
.calhd{align-items:end;border-bottom:1px solid var(--rule-strong);padding:0 0 6px}
.calhd h3{margin:0;font-family:"Barlow Condensed",sans-serif;font-weight:600;font-size:22px;line-height:1;text-transform:uppercase;letter-spacing:.03em}
.calcols,.calev{display:grid;grid-template-columns:var(--calcols);gap:0 16px}
.calcols span{font-family:"IBM Plex Mono",monospace;font-size:9.5px;letter-spacing:.11em;text-transform:uppercase;color:var(--slate)}
.calwk{border-bottom:1px solid var(--rule);padding:5px 0}
.callb{padding:6px 0;font-family:"IBM Plex Mono",monospace;font-size:11.5px;color:var(--slate);white-space:nowrap}
.calev{padding:5px 0;font-size:13.5px;align-items:baseline}
.calev>*{min-width:0;overflow-wrap:anywhere}
.calev .cn{font-weight:600}
.calev .cn small{font-weight:400;font-size:11px;color:var(--slate);margin-left:8px;white-space:nowrap}
.calev .cn small.ctry{font-family:"IBM Plex Mono",monospace}
.calev .cd{font-family:"IBM Plex Mono",monospace;font-size:11.5px;color:var(--slate)}
.calev .cup{grid-column:span 2}
.calev .copen{color:var(--ball);font-weight:600}
.calev .cd i,.calev .ph{display:none;font-style:normal}
#calBar{margin:14px 0 18px}
#calBar button{font-size:11px}
.calmore{display:block;margin-top:3px}
@media(min-width:701px) and (max-width:1000px){
  #calList{--calcols:minmax(120px,1.4fr) 62px minmax(90px,1fr) minmax(130px,1.4fr) minmax(124px,.8fr)}
  #calList:not(.ahead) .cd,#calList:not(.ahead) .calcols .hd,#calList:not(.ahead) .calkey{display:none}
  .calhd,.calwk{grid-template-columns:92px minmax(0,1fr)}
}
@media(max-width:700px){
  #calCtl .grow{flex-basis:100%}
  #calCtl .keep:not(.grow){flex:1;width:auto}
  #calCtl .keep select{width:100%}
  #calCtl .foldbtn{padding-left:9px;padding-right:9px;letter-spacing:.03em}
  .calgrp{margin-bottom:24px;scroll-margin-top:46px}
  .calcols{display:none}
  .calhd,.calwk{display:block}
  .calhd h3{font-size:24px}
  .calwk{padding:0 0 5px}
  .callb{padding:9px 0 0}
  #calList .calev{display:grid;grid-template-columns:minmax(0,1fr) auto;grid-auto-flow:row dense;gap:1px 12px;padding:5px 0 6px;font-size:14px;line-height:1.45}
  .calev+.calev{border-top:1px solid var(--rule)}
  .calev .cn{font-size:16px}
  .calev .cn,.calev .cd,.calev .cw{grid-column:1}
  .calev .cs,.calev .cm{grid-column:2;text-align:right}
  .calev .cm{grid-row:2;max-width:170px}
  .calev .cw+.cw{grid-column:1/-1}
  .calev .cw:empty{display:none}
  .calev .ph,.calev .cd i{display:inline;color:var(--slate);font-family:"IBM Plex Sans",sans-serif;font-size:13px}
  #calList:not(.ahead) .cd,#calList:not(.ahead) .calkey{display:none}
}
`;
  document.head.appendChild(st);
}

function calControls(){
  const mount=$("calMount"); if($("calCtl")) return;
  tabCss(); recCss(); calCss(); mount.innerHTML="";
  const bar=document.createElement("div"); bar.className="controls fold"; bar.id="calCtl";
  const set=(k,v)=>{ CAL_UI[k]=v; CAL_N=CAL_SHOW; calDraw(); };
  const q=document.createElement("input"); q.type="text"; q.id="calQ"; q.autocomplete="off"; q.spellcheck=false; q.placeholder="Tournament, country, champion\u2026";
  q.addEventListener("input",()=>set("q",q.value));
  const sel=(id,label,opts,go,cls)=>{ const s=selectOf(opts,null,go); s.id=id; const f=field(label,s,cls); f.querySelector("label").htmlFor=id; return f; };
  const f0=field("Search",q,"grow keep"); f0.querySelector("label").htmlFor="calQ";
  const fold=document.createElement("button"); fold.type="button"; fold.className="btn foldbtn"; fold.id="calFold"; fold.setAttribute("aria-expanded","false"); fold.setAttribute("aria-controls","calCtl");
  fold.addEventListener("click",()=>fold.setAttribute("aria-expanded",String(bar.classList.toggle("open"))));
  bar.append(f0, sel("calSea","Season",[],v=>set("season",v),"sm keep"), sel("calEvs","Events",REC_LEVELS,v=>set("events",v),"sm keep sel"), fold,
    sel("calSurf","Surface",[],v=>set("surface",v),"sm"), sel("calMon","Month",[["","All"],...MONTH_NAMES.map((m,i)=>[String(i+1),m])],v=>set("month",v),"sm"),
    sel("calMan","Manager",[],v=>{ CAL_UI.open=v==="?open"?"1":""; set("manager",v==="?open"?"":v); },"md"));

  const tbar=document.createElement("div"); tbar.className="tbar"; const stat=document.createElement("p"); stat.className="tstat"; stat.id="calStat"; stat.setAttribute("role","status");
  const tools=document.createElement("div"); tools.className="ttools"; const btn=(text,go)=>{ const b=document.createElement("button"); b.type="button"; b.className="btn sm"; b.textContent=text; b.addEventListener("click",()=>go(b)); return b; };
  tools.append(btn("Copy link", b=>copyText(siteLink(calHash())).then(()=>{ b.textContent="Copied"; },()=>{ b.textContent="Couldn\u2019t copy"; }).then(()=>setTimeout(()=>{ b.textContent="Copy link"; },1800))),
    mtfButton(calPost), pictureButton(calPicture,"",undefined,true), btn("Download CSV", calCsv), btn("Tournament history \u2192", ()=>showTourney(EVENT_UI.tourney||"Australian Open")));
  tbar.append(stat, tools);
  const jump=document.createElement("div"); jump.className="recbar"; jump.id="calBar"; jump.setAttribute("role","group"); jump.setAttribute("aria-label","Go to a month");
  const list=document.createElement("div"); list.id="calList";
  mount.append(bar, tbar, jump, list);
}
/* what there is to choose from, and what is chosen */
function calOptions(seasons){
  const ui=CAL_UI, put=(id, opts, val)=>{ const s=$(id), has=JSON.stringify(opts); if(s.dataset.has!==has){ s.dataset.has=has; s.replaceChildren(...selectOf(opts).children); } s.value=val; };
  const mine=ui.season==="all" ? CALENDAR : CALENDAR.filter(c=>c.season===ui.season);
  put("calSea", [...seasons.map(s=>[s,s]), ["all","All seasons"]], ui.season);
  put("calSurf", [["","All"], ...[...new Set(CALENDAR.map(c=>c.surface))].filter(Boolean).sort().map(s=>[s,SURFACE_NAME[s]||s])], ui.surface);
  /* whoever ran something this season, and the one picked in another */
  const mans=mgrNames(mine); if(ui.manager && !mans.includes(ui.manager)) mans.push(ui.manager);
  const open=mine.filter(calOpen).length;
  put("calMan", [["","All"], ...(open||ui.open?[["?open",`Still open (${open})`]]:[]), ...mans.sort((a,b)=>a.localeCompare(b)).map(m=>[m,m])], ui.open?"?open":ui.manager);
  $("calEvs").value=ui.events; $("calMon").value=ui.month;
  const q=$("calQ"); if(q.value!==ui.q && (document.activeElement!==q || !q.value.trim() || !ui.q)) q.value=ui.q;
  const n=[ui.surface,ui.month,ui.manager||ui.open].filter(Boolean).length; $("calFold").textContent=`Filters${n?` (${n})`:""}`;
}
/* The season being played; between seasons, the next one. */
function calNow(seasons){
  const today=todayISO(), of=s=>CALENDAR.filter(c=>c.season===s && c.date);
  return seasons.find(s=>of(s).some(c=>c.date<=today) && of(s).some(c=>eventEnds(c)>=today))
    || [...seasons].reverse().find(s=>of(s).some(toCome)) || seasons[0];
}

function renderCalendar(){
  if(!viewOn("v-calendar")) return;
  const mount=$("calMount"); if(!mount) return;
  if(!CALENDAR.length){
    mount.innerHTML=`<div class="empty"><strong>${LOADING?"Loading\u2026":"No calendar loaded"}</strong>
      ${LOADING?"":EDIT?"Paste one on the Add data tab.":"Nothing has been published here yet."}</div>`;
    return;
  }
  calControls(); calDraw();
}

/* the season and the filters, kept in the address: #calendar/season=2015&surface=CL */
function calHash(){
  const out=["season="+enc(CAL_UI.season)];
  Object.keys(CAL_START).forEach(k=>{ const v=String(CAL_UI[k]).trim(); if(k!=="season" && v && v!==CAL_START[k]) out.push(k+"="+enc(v)); });
  return "calendar/"+out.join("&");
}
function calFromHash(query){
  Object.assign(CAL_UI, CAL_START); CAL_N=CAL_SHOW;
  String(query||"").split("&").forEach(p=>{
    if(/^(\d{4}|all)$/.test(p)){ CAL_UI.season=p; return; }              // #calendar/2015
    const i=p.indexOf("="), k=p.slice(0,i); if(i<1 || !(k in CAL_START)) return;
    let v=""; try{ v=decodeURIComponent(p.slice(i+1).replace(/\+/g," ")); }catch(e){ return; }
    if(k==="events" ? REC_LEVELS.some(l=>l[0]===v) : k==="month" ? /^([1-9]|1[0-2])$/.test(v) : k==="open" ? v==="1" : k==="surface" ? SURFACE_NAME[v] : true) CAL_UI[k]=v; });
}

/* The week a tournament belongs to starts on the Monday nearest its first day:
   the Finals and the team events start on a Sunday, some others midweek. A week
   counts for the month most of it is in, and for its own season's year. */
function calWeek(c){
  const memo=calMemo(); let w=memo.week.get(c); if(w) return w;
  if(!/^\d{4}-\d\d-\d\d$/.test(c.date||"")) w={mon:"9999", month:0, label:"No date", note:""};
  else {
    const d=new Date(c.date+"T12:00:00"); d.setDate(d.getDate()+3); d.setDate(d.getDate()-((d.getDay()+6)%7));
    const mon=isoOf(d), sun=shiftDay(mon,6), mid=shiftDay(mon,3), y=mid.slice(0,4), end=c.challenger ? sun : eventEnds(c);
    w={mon, month:y<c.season ? 1 : y>c.season ? 12 : +mid.slice(5,7),
      label:mon.slice(5,7)===sun.slice(5,7) ? `${shortDay(mon)}\u2013${+sun.slice(8)}` : `${shortDay(mon)} \u2013 ${shortDay(sun)}`,
      note:[c.date>shiftDay(mon,1) ? "from "+shortDay(c.date) : "", end>sun ? "until "+shortDay(end) : ""].filter(Boolean).join(", ")};
  }
  memo.week.set(c,w); return w;
}
const calOrder = (a,b) => calWeek(a).mon.localeCompare(calWeek(b).mon) || (parseInt(a.code,10)||0)-(parseInt(b.code,10)||0)
  || String(a.code).localeCompare(String(b.code));
const calOpen = c => !c.manager && toCome(c);
const calLevel = (c, level) => level==="all" || (level==="ch")===!!c.challenger;

/* What the search reads: names, places and managers anywhere in the word; the
   surface, month, kind of event, country's name and champions from the start of one. */
const CAL_SURF = {H:["hard"], CL:["clay"], G:["grass"], IH:["indoors"]};
const CAL_LAND = Object.fromEntries(("ARG argentina|AUS australia|AUT austria|BEL belgium|BIH bosnia herzegovina|BMU bermuda|BOL bolivia|BRA brazil|BRN bahrain|BUL bulgaria"
  +"|CAN canada|CHI chile|CHN china|COL colombia|CRO croatia|CZE czechia czech republic|DEN denmark|DOM dominican republic|ECU ecuador|ESP spain|FIN finland|FRA france"
  +"|GBR great britain united kingdom england|GER germany|GRE greece|HKG hong kong|HUN hungary|IDN indonesia|IND india|IRL ireland|IRN iran|ISR israel|ITA italy|JAM jamaica|JPN japan"
  +"|KAZ kazakhstan|KOR south korea|LUX luxembourg|MAS malaysia|MEX mexico|MKD north macedonia|MOL moldova|MON monaco|MOR morocco|NCL new caledonia|NED netherlands|NGA nigeria"
  +"|NZL new zealand|PAK pakistan|PAN panama|PAR paraguay|PER peru|PHI philippines|POL poland|POR portugal|PRI puerto rico|QAT qatar|ROU romania|RSA south africa|RUS russia"
  +"|SAU saudi arabia|SGP singapore|SLO slovenia|SMR san marino|SRB serbia|SUI switzerland|SVK slovakia|SWE sweden|THA thailand|TPE taiwan chinese taipei|TUN tunisia|TUR turkey"
  +"|UAE united arab emirates|UKR ukraine|URU uruguay|USA united states america|UZB uzbekistan|VNM vietnam").split("|").map(x=>[x.slice(0,3), x.slice(4).split(" ")]));
function calText(c){
  const memo=calMemo(); let t=memo.text.get(c);
  if(!t){
    const mon=[...MONTH_WORDS][calWeek(c).month-1];
    memo.text.set(c, t={
      main:" "+[c.name, c.event, c.country, c.manager, mgrName(c.manager)].map(x=>mFold(x||"")).join(" "),
      more:[String(c.season), ...(mon?[mon]:[]), ...(CAL_SURF[c.surface]||[]),
        ...(c.challenger ? ["challengers", ...(/\b(FUT|F\d+)\b/.test(c.name)?["futures"]:[])] : allOnly(c.event) ? [] : ["atp"])],
      land:CAL_LAND[c.country]||[],
      won:(memo.won.get(c.event+"|"+c.season)||[]).map(m=>({disc:m.disc, name:sideOf(m,"winner"), fold:" "+mFold(m.winner)+" "+mFold(sideOf(m,"winner"))}))});
  }
  return t;
}
/* No match is false; a match is the champions it was found by, if any. */
function calFinds(c, words){
  const t=calText(c), by=new Set();
  const all=words.every(w=>{
    if(t.main.includes(w.length<3 ? " "+w : w)) return true;
    if(w.length<3) return false;
    if(t.more.some(x=>x.startsWith(w)) || (w.length>3 && t.land.some(x=>x.startsWith(w)))) return true;
    const hit=t.won.filter(x=>x.fold.includes(" "+w)); hit.forEach(x=>by.add(x));
    return hit.length>0;
  });
  return all && [...by];
}

/* Who won it: the finals the Seasons page shows, or the country for a team event. */
function calChamps(c){
  const f=calMemo().won.get(c.event+"|"+c.season)||[], last=d=>f.filter(m=>m.disc===d).pop();
  const cup=isTeamEvent(c.event) ? teamTitles().find(t=>t.event===c.event && t.season===c.season) : null;
  return {s:last("Singles"), d:last("Doubles"), cup:cup?teamTitleText(cup):""};
}
const calWon = m => m ? sideOf(m,"winner") : "";
/* why there is no champion to show */
const calBlank = c => toCome(c) ? "to come" : eventMatchCount(c.event,c.season) ? "" : MATCH_SEASONS.has(c.season) && !loadedYears().has(+c.season) ? "loading\u2026" : "no results yet";
/* main draws, each with its qualifying: "32+16Q" */
function calSizes(c){
  const d=c.draw||[], one=(n,q)=>n ? n+(q?`+${q}Q`:"") : "";
  return d.length>2 ? [one(d[0],d[1]), one(d[2],d[3])] : [one(d[0]), one(d[1])];
}

function calDraw(){
  const box=$("calList"); if(!box) return;
  const ui=CAL_UI, seasons=calSeasons();
  if(ui.season!=="all" && !seasons.includes(ui.season)) ui.season=calNow(seasons);
  if(ui.manager) ui.manager=mgrName(ui.manager);
  calOptions(seasons);
  const words=mFold(ui.q.toLowerCase().replace(/\bindoor hard\b/g,"indoor")).split(" ").filter(Boolean);
  const fits=CALENDAR.filter(c=>(!ui.surface || c.surface===ui.surface) && (!ui.manager || mgrName(c.manager)===ui.manager) && (!ui.open || calOpen(c))
    && (!ui.month || calWeek(c).month===+ui.month) && calFinds(c, words));
  const here=ui.season==="all" ? fits : fits.filter(c=>c.season===ui.season), rows=here.filter(c=>calLevel(c,ui.events)), hidden=here.length-rows.length;
  rows.sort((a,b)=>b.season.localeCompare(a.season) || calOrder(a,b));
  const asked=calWords().join(", ");
  if(!EDIT && location.hash.slice(1).split("/")[0]==="calendar"){ const h="#"+calHash();
    if(location.hash!==h) try{ history.replaceState(history.state, "", h); }catch(e){} }      // no extra step for the back button

  /* a long season is split by month; a short list, or several seasons, by season */
  const months=ui.season!=="all" && rows.length>12 && new Set(rows.map(c=>calWeek(c).month)).size>1, groups=[];
  rows.forEach(c=>{ const id=months ? "m"+calWeek(c).month : c.season; let g=groups[groups.length-1];
    if(!g || g.id!==id) groups.push(g={id, label:!months ? c.season : MONTH_NAMES[calWeek(c).month-1]||"No date", rows:[]}); g.rows.push(c); });
  CAL_SEEN={groups, rows, champs:rows.some(c=>!toCome(c))};

  const stat=$("calStat"), link=(text,go)=>{ const b=document.createElement("button"); b.type="button"; b.className="linkish"; b.textContent=text; b.addEventListener("click",()=>{ go(); CAL_N=CAL_SHOW; calDraw(); }); return b; };
  const clear=()=>Object.assign(ui, CAL_START, {season:ui.season, events:ui.events});
  stat.textContent=calSays()+(asked && rows.length ? ` Showing: ${asked}.` : "");
  if(rows.length && hidden && asked){ const l=ui.events==="atp"?"ch":"atp"; stat.append(` ${hidden} ${calNoun(l,hidden)} also fit${hidden===1?"s":""}: `, link("show all", ()=>{ ui.events="all"; }), "."); }
  if(rows.length && asked) stat.append(" ", link("Clear", clear));

  const bar=$("calBar"); bar.replaceChildren(); bar.hidden=!months || groups.length<3; bar.style.display=bar.hidden?"none":"";
  if(!bar.hidden) groups.forEach(g=>{ const b=document.createElement("button"); b.type="button"; b.textContent=g.label.slice(0,3); b.setAttribute("aria-label",g.label);
    b.addEventListener("click",()=>$("cal-"+g.id).scrollIntoView({block:"start", behavior:matchMedia("(prefers-reduced-motion: reduce)").matches?"auto":"smooth"})); bar.appendChild(b); });

  box.classList.toggle("ahead", rows.length>0 && !CAL_SEEN.champs);
  if(!rows.length){ box.replaceChildren(calEmpty(here, fits, asked, clear)); return; }
  let left=CAL_N; const out=[];
  groups.forEach(g=>{ if(left<=0) return; out.push(calGroup(g, g.rows.slice(0,left))); left-=g.rows.length; });
  if(rows.length>CAL_N){ const p=document.createElement("p"), b=document.createElement("button"), s=document.createElement("span"); b.type="button"; b.className="btn"; b.textContent=`Show ${Math.min(CAL_SHOW,rows.length-CAL_N)} more`;
    b.addEventListener("click",()=>{ CAL_N+=CAL_SHOW; const y=scrollY; calDraw(); scrollTo(0,y); });
    s.className="dim"; s.style.marginLeft="12px"; s.textContent=`${CAL_N.toLocaleString()} of ${rows.length.toLocaleString()} shown`; p.append(b,s); out.push(p); }
  if(rows.some(c=>(c.draw||[]).length)){ const p=document.createElement("p"); p.className="hint calkey"; p.textContent="Draw: singles \u00b7 doubles. +16Q is a qualifying draw of 16."; out.push(p); }
  box.replaceChildren(...out);
}

/* a month, or a season when the list is short */
function calGroup(g, rows){
  const el=(tag,cls,...kids)=>{ const x=document.createElement(tag); if(cls) x.className=cls; x.append(...kids); return x; };
  const sec=el("section","calgrp"), heads=CAL_SEEN.champs ? ["Tournament","Surface","Draw","Singles champion","Doubles champion","Manager"] : ["Tournament","Surface","Draw","Manager"];
  sec.id="cal-"+g.id;
  const cols=el("div","calcols",...heads.map(h=>el("span",h==="Draw"?"hd":"",h))); cols.setAttribute("aria-hidden","true");
  sec.append(el("div","calhd",el("h3","",g.label),cols));
  let wk=null, evs=null;
  rows.forEach(c=>{
    const w=calWeek(c);
    if(w.mon!==wk){ wk=w.mon; evs=el("div","calevs"); sec.append(el("div","calwk",el("div","callb",w.label),evs)); }
    evs.append(calRow(c,w,el));
  });
  return sec;
}
function calRow(c, w, el){
  const n=eventMatchCount(c.event,c.season), row=el("div","calev"), name=el("span","cn"), won=calChamps(c), blank=calBlank(c);
  if(n){ const b=el("button","linkish",c.name); b.type="button"; b.title=`${n} match${n===1?"":"es"}`; b.addEventListener("click",()=>showEvent(c.event,c.season)); name.append(b); } else name.append(c.name);
  if(c.country) name.append(el("small","ctry",c.country));
  if(w.note) name.append(" ",el("small","",w.note));
  if(EDIT) name.append(" ",el("small","ctry",`${c.code} \u00b7 ${n} match${n===1?"":"es"}`));
  const sf=el("span","cs",el("span","surf "+(c.surface||""),c.surface==="IH"?"Indoor":SURFACE_NAME[c.surface]||c.surface||"\u2014"));
  const [s,d]=calSizes(c), size=el("span","cd"); if(s||d) size.append(el("i","","Draw "), [s,d].filter(Boolean).join(" \u00b7 "));
  row.append(name, sf, size);
  if(CAL_SEEN.champs){
    if(won.cup) row.append(el("span","cw cup",el("span","ph","Winners "),won.cup));
    else {
      const cell=(m,disc,none)=>m ? el("span","cw",el("span","ph",disc+" "),nameLinks(calWon(m),disc)) : el("span","cw dim",...(none?[none]:[]));
      row.append(cell(won.s,"Singles",blank||(won.d?"\u2014":"no final on the site")), cell(won.d,"Doubles",won.s?"\u2014":""));
    }
  }
  const mg=el("span","cm");
  if(c.manager){ const b=el("button","linkish",mgrName(c.manager)); b.type="button"; b.addEventListener("click",()=>showManager(c.manager)); mg.append(el("span","ph","Run by "),b); }
  else mg.append(toCome(c) ? el("span","copen","Open") : el("span","dim","\u2014"));
  row.append(mg); return row;
}

/* Nothing to list: say why, and where to look instead. */
function calEmpty(here, fits, asked, clear){
  const ui=CAL_UI, e=document.createElement("div"); e.className="empty";
  const say=(a,b)=>{ e.innerHTML=`<strong>${esc(a)}</strong>${esc(b)}<br>`; };
  const button=(text,go)=>{ const b=document.createElement("button"); b.type="button"; b.className="btn sm"; b.style.margin="3px"; b.textContent=text; b.addEventListener("click",()=>{ go(); CAL_N=CAL_SHOW; calDraw(); }); return b; };
  const where=ui.season==="all" ? "any season" : ui.season, tail=asked?` ${asked}`:"";
  if(here.length){
    const l=ui.events==="atp"?"ch":"atp";
    say(`No ${ui.events==="ch"?"Challengers":"tour events"} in ${where}${tail}`, `${here.length===1?"One":here.length} ${calNoun(l,here.length)} fit${here.length===1?"s":""}.`);
    e.append(button("Show all events", ()=>{ ui.events="all"; }));
  } else {
    const other=new Map(); fits.forEach(c=>{ const o=other.get(c.season)||{n:0,lv:0}; o.n++; if(calLevel(c,ui.events)) o.lv++; other.set(c.season,o); });
    say(`Nothing in ${where}${tail}`, other.size ? "Found in these seasons:" : ui.season==="all" ? "Try fewer filters, or fewer words in the search." : "Not found in any other season.");
    [...other].sort((a,b)=>b[0].localeCompare(a[0])).forEach(([s,o])=>e.append(button(`${s} (${o.n})`, ()=>{ ui.season=s; if(o.lv<o.n) ui.events="all"; })));
    if(other.size) e.append(document.createElement("br"));
  }
  if(asked) e.append(button("Clear the search and filters", clear));
  return e;
}

/* ---- in words, and to pass on ---- */
function calWords(){
  const ui=CAL_UI;
  return [ui.q.trim() && `for \u201c${ui.q.trim()}\u201d`, ui.month && `in ${MONTH_NAMES[ui.month-1]}`, ui.surface && `on ${(SURFACE_NAME[ui.surface]||ui.surface).toLowerCase()}`,
    ui.manager && `run by ${ui.manager}`, ui.open && "without a manager"].filter(Boolean);
}
function calSays(){
  const {rows}=CAL_SEEN, ui=CAL_UI, n=rows.length, count=f=>rows.filter(f).length; if(!n) return "";
  const next=count(toCome), open=count(calOpen), none=count(c=>calBlank(c)==="no results yet"), mg=mgrNames(rows).length;
  return [`${n.toLocaleString()} ${calNoun(ui.events,n)}${ui.season==="all"?"":" in "+ui.season}`, next ? next===n ? "all still to come" : `${next} still to come` : "",
    none ? `${none} with no results on the site` : "", open ? `${open} still ${open===1?"needs":"need"} a manager` : "", mg ? `${mg} manager${mg===1?"":"s"}` : ""].filter(Boolean).join(" \u00b7 ")+".";
}
const calTitle = () => CAL_UI.season==="all" ? "Calendar, all seasons" : `${CAL_UI.season} calendar`;
const calSub = () => [REC_LEVELS.find(l=>l[0]===CAL_UI.events)[1], ...calWords()].join(", ");
/* one line a tournament: who won it, or its surface, draw and manager while it's to come */
function calPost(){
  const CAP=120, out=[bb(`${calTitle()} (${calSub().replace(/^A(?=ll)/,"a")})`)]; let n=0;
  CAL_SEEN.groups.forEach(g=>{ if(n>=CAP) return; if(CAL_SEEN.groups.length>1) out.push("", bb(g.label));
    g.rows.slice(0,CAP-n).forEach(c=>{ n++;
      const w=calChamps(c), by=c.manager ? "manager "+mgrName(c.manager) : toCome(c) ? "manager needed" : "", bits=toCome(c)
        ? [SURFACE_NAME[c.surface]||c.surface, (c.draw||[]).join("/")] : [w.cup || [calWon(w.s), calWon(w.d)].filter(Boolean).join(" | ") || calBlank(c)];
      out.push(`${shortDay(c.date)}: ${[c.name, ...bits, by].filter(Boolean).join(" | ")}`); }); });
  if(CAL_SEEN.rows.length>n) out.push("", `and ${CAL_SEEN.rows.length-n} more on the site`);
  return out.concat("", siteLink(calHash())).join("\n");
}
/* A long list makes a picture nobody can read, so it goes a month (or a season) at a time. */
function calPicture(){
  const {groups,rows}=CAL_SEEN, MAX=30, long=rows.length>16 && groups.length>1, first=groups.find(g=>g.rows.some(toCome))||groups[0];
  const make=cut=>{
    const g=long ? groups.find(x=>x.id===cut)||first : null, list=(g ? g.rows : rows).slice(0,MAX), all=(g ? g.rows : rows).length, champs=list.some(c=>!toCome(c));
    const cols=[{k:"date",h:"Date",cls:"mono"},{k:"name",h:"Tournament"},{k:"surface",h:"Surface",cls:"mono rk"},
      ...(champs ? [{k:"s",h:"Singles champion"},{k:"d",h:"Doubles champion"}] : [{k:"draw",h:"Draw",cls:"mono"}]),{k:"m",h:"Manager"}];
    const t=tableOf(cols, list.map(c=>{ const w=calChamps(c); return {date:(CAL_UI.season==="all"&&!g?c.season+" ":"")+shortDay(c.date), name:c.name, surface:SURFACE_NAME[c.surface]||c.surface,
      s:w.cup||calWon(w.s)||calBlank(c), d:calWon(w.d), draw:(c.draw||[]).join("/"), m:c.manager?mgrName(c.manager):toCome(c)?"Open":""}; }));
    [...t.querySelectorAll("tbody tr")].forEach((tr,i)=>{ if(calOpen(list[i])) tr.lastElementChild.classList.add("hi"); });
    return tablePicture("Tournament calendar", calTitle(), [g?g.label:"", calSub(), all>MAX?`the first ${MAX} of ${all}`:""].filter(Boolean).join(" \u00b7 "), t);
  };
  return {title:calTitle(), file:["calendar",CAL_UI.season,calSub()], make, cuts:long ? groups.map(g=>[g.label,g.id]) : null, cut:long ? first.id : "",
    cutName:cut=>(groups.find(g=>g.id===cut)||{}).label||""};
}
function calCsv(){
  const {rows}=CAL_SEEN;
  downloadCsv([{k:"season",h:"Season"},{k:"code",h:"Week"},{k:"date",h:"Date"},{k:"name",h:"Tournament"},{k:"country",h:"Country"},{h:"Surface",csv:c=>SURFACE_NAME[c.surface]||c.surface},
    ...["Singles draw","Singles qualifying","Doubles draw","Doubles qualifying"].map((h,i)=>({h,csv:c=>{ const d=c.draw||[]; return (d.length>2 ? d[i] : [d[0],"",d[1],""][i])??""; }})),
    {h:"Event type",csv:c=>TYPE_NAME[allOnly(c.event)?"team":c.challenger?"ch":"atp"]}, {h:"Manager",csv:c=>mgrName(c.manager)}, {h:"Singles champion",csv:c=>{ const w=calChamps(c); return w.cup||calWon(w.s); }},
    {h:"Doubles champion",csv:c=>calWon(calChamps(c).d)}, {h:"Matches",csv:c=>eventMatchCount(c.event,c.season)}], rows, `calendar-${CAL_UI.season}.csv`);
}

/* ------------------------------------------------------------------
   ONE TOURNAMENT
   ------------------------------------------------------------------ */
const EVENT_UI = {event:null, season:null, disc:"Singles", stage:"Main", tourney:null, round:"", lost:"", id:"", entry:null};

/* ------------------------------------------------------------------
   DRAW SHEET
   A tournament laid out the way an official draw sheet is: every player
   on a ruled line in the first column, the winner of each pair carried
   across to a line between them, and the score underneath.

   Matches store who won, not which line each player was drawn on, but
   they are saved in draw order. So the tree is rebuilt backwards from the
   last round: whoever is in a match is traced to the match they won the
   round before. Which of a first-round pair sits on the upper line isn't
   recorded, so a seed is put where the seeding convention would have it
   and otherwise the winner goes on top.
   ------------------------------------------------------------------ */
const DRAW_ORDER = ["R512","R256","R128","R64","R32","R16","QF","SF","F","QR1","QR2","QR3","QFR"];
const ROUND_LABEL = {R512:"Round of 512", R256:"Round of 256", R128:"Round of 128", R64:"Round of 64",
  R32:"Round of 32", R16:"Round of 16", QF:"Quarterfinals", SF:"Semifinals", F:"Final",
  QR1:"Qualifying R1", QR2:"Qualifying R2", QR3:"Qualifying R3", QFR:"Final round"};
const ENTRY_LABEL = {Q:"Qualifiers", LL:"Lucky losers", WC:"Wild cards", SE:"Special exempt",
  ALT:"Alternates", PR:"Protected ranking"};
const seedNum = s => { const m=/^\s*(\d+)/.exec(String(s||"")); return m ? parseInt(m[1],10) : null; };

function buildDraw(shown){
  const disc=shown[0].disc, stage=shown[0].stage;
  let rounds=[...new Set(shown.map(m=>m.round))]
    .sort((a,b)=>DRAW_ORDER.indexOf(a)-DRAW_ORDER.indexOf(b));
  /* A main draw can't skip a round, so one with no results at all still gets
     its column — otherwise the quarter-finalists would be read as having
     gone straight from the last sixteen to the semis. */
  if(stage==="Main" && rounds.length>1){
    const lo=DRAW_ORDER.indexOf(rounds[0]), hi=DRAW_ORDER.indexOf(rounds[rounds.length-1]);
    if(lo>=0 && hi<=DRAW_ORDER.indexOf("F")) rounds=DRAW_ORDER.slice(lo,hi+1);
  }
  const byRound=rounds.map(r=>shown.filter(m=>m.round===r));
  /* A name is sometimes typed a little differently from one round to the
     next ("Chris 84" then "Chris84", or with a stray country code). For
     joining rounds only, spacing, punctuation and that debris are ignored. */
  const loose = raw => String(raw).split("/").map(p=>p.toLowerCase()
      .replace(/\([a-z]{3}\)/g,"").replace(/^\s*(ll|q|wc|alt|se|pr)\d*\s+/,"")
      .replace(/[^a-z0-9]/g,"")).sort().join("/");
  const index = keyFn => byRound.map(list=>{
    const mp=new Map();
    list.forEach((m,i)=>{ const k=keyFn(m.winner);
      if(!mp.has(k)) mp.set(k,[]); mp.get(k).push(i); });
    return mp; });
  const wonIn=index(n=>idOf(n,disc)), wonLoose=index(loose);
  const claimed=new Set();
  const side=(m,w)=>({raw:m[w], seed:String(m[w+"Seed"]||"").trim(), country:m[w+"Country"]||"",
    rank:m[w+"Rank"], bye:isByeSide(m[w])});
  const BYE={raw:"Bye", seed:"", country:"", rank:"", bye:true};

  /* the line a player stands on in a given column */
  function slot(p, col, parentIdx){
    if(col===0 || p.bye) return {...p, col, kids:null};
    const prev=byRound[col-1];
    let i=(wonIn[col-1].get(idOf(p.raw,disc))||[]).find(j=>!claimed.has(prev[j]));
    let viaLoose=false;
    if(i===undefined){
      i=(wonLoose[col-1].get(loose(p.raw))||[]).find(j=>!claimed.has(prev[j]));
      viaLoose = i!==undefined;
    }
    if(i===undefined && col>0){
      /* A "dead match" (neither player went through; method "dead match")
         leaves its place to a lucky loser: hang it under the player who
         took the place, so the draw shows where he came in. */
      const j=prev.findIndex(m=>!claimed.has(m) && m.method==="dead match");
      if(j>=0){ const nd=matchNode(prev[j], j, col);
        return {...nd, raw:p.raw, seed:p.seed, country:p.country, rank:p.rank, bye:p.bye, dead:true}; }
    }
    if(i===undefined){
      /* No match the round before. In the first round that's a bye, shown
         as one; any later and it's a gap in the data, so the name simply
         starts here. */
      if(col!==1) return {...p, col, kids:null, gap:true};
      const up = parentIdx%2===0;
      const me={...p, col:0, kids:null}, bye={...BYE, col:0, kids:null};
      return {...p, col, kids: up ? [me,bye] : [bye,me], byePair:true};
    }
    const nd=matchNode(prev[i], i, col);
    if(viaLoose) nd.viaLoose=p.raw;
    return nd;
  }
  function matchNode(m, i, col){
    claimed.add(m);
    const a=slot(side(m,"winner"), col-1, i), b=slot(side(m,"loser"), col-1, i);
    let kids;
    if(a.idx!==undefined && b.idx!==undefined) kids = a.idx<=b.idx ? [a,b] : [b,a];
    else if(a.byePair && b.byePair){
      a.kids.sort((x,y)=>(x.bye?1:0)-(y.bye?1:0));
      b.kids.sort((x,y)=>(y.bye?1:0)-(x.bye?1:0));
      kids=[a,b];
    }
    else if(a.idx!==undefined || b.idx!==undefined){
      const played = a.idx!==undefined ? a : b, other = played===a ? b : a;
      kids = i%2===0 ? [other,played] : [played,other];
    }
    else kids=[a,b];
    return {...side(m,"winner"), col, match:m, idx:i, kids};
  }

  let roots=[];
  for(let r=rounds.length-1; r>=0; r--)
    byRound[r].forEach((m,i)=>{ if(!claimed.has(m)) roots.push(matchNode(m,i,r+1)); });

  /* A main draw still being played has no final to hang everything from.
     Winners so far are paired off in draw order onto empty lines. */
  const last=rounds[rounds.length-1];
  const labels=rounds.map(r=>ROUND_LABEL[r]||r);
  const n=roots.length;
  if(stage==="Main" && last!=="F" && n>1 && (n&(n-1))===0 && roots.every(x=>x.col===rounds.length)){
    let level=roots, col=rounds.length, at=DRAW_ORDER.indexOf(last);
    while(level.length>1){
      labels.push(ROUND_LABEL[DRAW_ORDER[++at]]||"");
      col++;
      const nx=[];
      for(let i=0;i<level.length;i+=2)
        nx.push({raw:"", seed:"", country:"", blank:true, col, kids:[level[i],level[i+1]]});
      level=nx;
    }
    roots=level;
  }
  labels.push(stage!=="Main" ? "Qualified" : last==="F" || roots.length===1 ? "Winner"
    : ROUND_LABEL[DRAW_ORDER[DRAW_ORDER.indexOf(last)+1]] || "");
  const loose_ends = stage==="Main" && roots.length>1;

  /* first-round pairs: put the seed where the convention has it */
  let pair=0;
  (function walk(nd){
    if(!nd.kids){ if(nd.col>=1) pair+=Math.pow(2,nd.col-1); return; }
    if(nd.col===1){
      const [a,b]=nd.kids;
      if(!nd.byePair){
        const sa=seedNum(a.seed), sb=seedNum(b.seed);
        let lead=null;
        if(b.bye && !a.bye) lead=a; else if(a.bye && !b.bye) lead=b;
        else if(sa!==null && (sb===null || sa<=sb)) lead=a;
        else if(sb!==null) lead=b;
        if(lead){ const other = lead===a ? b : a;
          nd.kids = pair%4<2 ? [lead,other] : [other,lead]; }
      }
      pair++; return;
    }
    nd.kids.forEach(walk);
  })({col:99, kids:roots});

  return {disc, stage, rounds, labels, roots, counts:byRound.map(l=>l.length), looseEnds:loose_ends, finished: stage==="Main" && last==="F" && roots.length>=1};
}

function drawCss(){
  if($("drawCss")) return;
  const st=document.createElement("style"); st.id="drawCss";
  st.textContent=`
.dsheet{background:var(--panel);border:1px solid var(--rule-strong);padding:14px 16px 16px;margin-top:4px}
.dsheet .dcap{display:flex;justify-content:space-between;gap:16px;flex-wrap:wrap;
  font-family:"IBM Plex Mono",monospace;font-size:10.5px;letter-spacing:.12em;text-transform:uppercase;
  color:var(--slate);padding-bottom:10px;border-bottom:2px solid var(--rule-strong);margin-bottom:6px}
.dsheet .dcap b{color:var(--line);font-weight:600}
.dscroll{overflow-x:auto;padding-bottom:6px}
.dhead{display:flex;font-family:"IBM Plex Mono",monospace;font-size:9.5px;letter-spacing:.11em;
  text-transform:uppercase;color:var(--slate)}
.dhead span{flex:none;padding:7px 8px 7px 8px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.dhead.top{border-bottom:1px solid var(--rule)}
.dhead.bot{border-top:1px solid var(--rule);margin-top:4px}
.dgrid{position:relative}
.dl{position:absolute;display:flex;align-items:flex-end;gap:6px;padding:0 8px 3px 8px;
  border-bottom:1px solid var(--rule-strong);font-size:12.5px;line-height:1.25;white-space:nowrap}
.dl.c0{padding-left:0}
.dl .dpos{flex:none;width:24px;text-align:right;font-family:"IBM Plex Mono",monospace;font-size:10px;color:var(--slate);opacity:.75}
.dl .dsd{flex:none;width:30px;text-align:center;font-family:"IBM Plex Mono",monospace;font-size:10.5px;color:var(--ball2)}
.dl .dnm{flex:0 1 auto;min-width:0;overflow:hidden;text-overflow:ellipsis}
.dl.c0 .dnm{flex:1}
.dl .dct{flex:none;font-family:"IBM Plex Mono",monospace;font-size:10px;color:var(--slate)}
.dl .dsq{flex:none;font-family:"IBM Plex Mono",monospace;font-size:10px;color:var(--ball2)}
.dl button{background:none;border:0;padding:0;margin:0;color:inherit;font:inherit;cursor:pointer}
.dl button:hover{color:var(--ball)}
.dl .sep{color:var(--slate);padding:0 3px}
.dl.adv{font-weight:600}
.dl.bye .dnm{color:var(--slate);font-style:italic;font-weight:400}
.dl.hl{border-bottom-color:var(--ball2)}
.dl.hl .dnm{color:var(--ball2)}
.dl.champ .dnm{color:var(--ball)}
.dl.root{border-bottom-width:2px;font-size:13.5px}
.dl.root.champ{border-bottom-color:var(--ball)}
.dsc{position:absolute;font-family:"IBM Plex Mono",monospace;font-size:10px;color:var(--slate);
  white-space:nowrap;padding-left:8px;line-height:1.5}
.dcn{position:absolute;width:0;border-left:1px solid var(--rule-strong)}
.dfoot{display:flex;flex-wrap:wrap;gap:8px 34px;margin-top:14px;padding-top:12px;
  border-top:2px solid var(--rule-strong);font-size:12px}
.dfoot h5{margin:0 0 5px;font-family:"IBM Plex Mono",monospace;font-size:9.5px;letter-spacing:.11em;
  text-transform:uppercase;color:var(--slate);font-weight:500}
.dfoot ol{margin:0;padding:0;list-style:none;columns:2;column-gap:26px}
.dfoot li{white-space:nowrap;break-inside:avoid;line-height:1.7}
.dfoot li i{display:inline-block;width:22px;font-style:normal;font-family:"IBM Plex Mono",monospace;
  font-size:10.5px;color:var(--ball2)}
.dfoot li em{font-style:normal;font-family:"IBM Plex Mono",monospace;font-size:10px;color:var(--slate);margin-left:6px}
.dfoot .dent ol{columns:1}
`;
  document.head.appendChild(st);
}

function drawSheet(shown, caption, avail){
  drawCss();
  const d=buildDraw(shown);
  const dbl=d.disc==="Doubles";
  const maxCol=d.labels.length-1;
  /* columns stretch a little to use a wide screen, never past comfortable */
  const H=26, GAP=18, W0=dbl?322:236, WMIN=dbl?236:156;
  const W=Math.round(Math.min(WMIN*1.3, Math.max(WMIN, ((avail||0)-34-W0)/maxCol)));
  const xOf=c=>c===0 ? 0 : W0+(c-1)*W;
  const wOf=c=>c===0 ? W0 : W;

  /* vertical positions: one row per leaf, everything else halfway between */
  let y=0, pos=0, entrants=0;
  (function lay(list, top){
    list.forEach((nd,i)=>{
      if(top && i) y+=GAP;
      if(!nd.kids){ y+=H; nd.y=y; if(nd.col===0 && !nd.blank) nd.pos=++pos;
        if(!nd.bye && !nd.blank) entrants++; return; }
      lay(nd.kids,false);
      nd.y=(nd.kids[0].y+nd.kids[1].y)/2;
    });
  })(d.roots, true);
  const height=y+20;

  const champKey = d.finished && d.roots[0].col===maxCol ? idOf(d.roots[0].raw,d.disc) : null;

  const sheet=document.createElement("div"); sheet.className="dsheet";
  const cap=document.createElement("div"); cap.className="dcap";
  cap.innerHTML=`<span><b>${esc(caption||"")}</b></span>
    <span>${d.stage==="Main"?"Main draw":"Qualifying"} ${esc(d.disc.toLowerCase())} · ${entrants} ${dbl?"teams":"players"}</span>`;
  sheet.appendChild(cap);

  const scroll=document.createElement("div"); scroll.className="dscroll";
  const total=xOf(maxCol)+wOf(maxCol);
  const head=cls=>{
    const h=document.createElement("div"); h.className="dhead "+cls; h.style.width=total+"px";
    d.labels.forEach((t,c)=>{ const s=document.createElement("span");
      s.style.width=wOf(c)+"px"; if(c===0) s.style.paddingLeft="60px"; s.textContent=t; h.appendChild(s); });
    return h; };
  scroll.appendChild(head("top"));

  const grid=document.createElement("div"); grid.className="dgrid";
  grid.style.width=total+"px"; grid.style.height=height+"px";
  const frag=document.createDocumentFragment();
  const names=nd=>{
    const span=document.createElement("span"); span.className="dnm";
    if(nd.blank){ span.innerHTML="&nbsp;"; return span; }
    if(nd.bye){ span.textContent="Bye"; return span; }
    String(nd.raw).split("/").forEach((p,i)=>{
      if(i){ const s=document.createElement("span"); s.className="sep"; s.textContent="/"; span.appendChild(s); }
      const nm=canonName(p.trim());
      const b=document.createElement("button"); b.type="button"; b.textContent=nm;
      b.addEventListener("click",()=>showPlayer(nm,d.disc));
      span.appendChild(b);
    });
    span.title=String(nd.raw).split("/").map(p=>canonName(p.trim())).join(" / ");
    return span;
  };
  const paint=(nd, isRoot)=>{
    const el=document.createElement("div");
    const key = nd.blank||nd.bye ? "" : idOf(nd.raw,d.disc);
    el.className="dl"+(nd.col===0?" c0":"")+(nd.kids?" adv":"")+(nd.bye?" bye":"")
      +(isRoot&&!nd.blank?" root":"")+(champKey&&key===champKey?" champ":"");
    if(key) el.dataset.k=key;
    el.style.cssText=`left:${xOf(nd.col)}px;top:${nd.y-H}px;width:${wOf(nd.col)}px;height:${H}px`;
    if(nd.col===0){
      const p=document.createElement("span"); p.className="dpos"; p.textContent=nd.pos||""; el.appendChild(p);
      const s=document.createElement("span"); s.className="dsd"; s.textContent=nd.bye?"":nd.seed; el.appendChild(s);
      el.appendChild(names(nd));
      if(nd.country && !nd.bye){ const c=document.createElement("span"); c.className="dct";
        c.textContent=nd.country; el.appendChild(c); }
    } else {
      el.appendChild(names(nd));
      if(nd.seed && !nd.bye && !nd.blank){ const s=document.createElement("span"); s.className="dsq";
        s.textContent="["+nd.seed+"]"; el.appendChild(s); }
    }
    frag.appendChild(el);
    if(!nd.kids) return;
    const cn=document.createElement("div"); cn.className="dcn";
    cn.style.cssText=`left:${xOf(nd.col)}px;top:${nd.kids[0].y-1}px;height:${nd.kids[1].y-nd.kids[0].y+1}px`;
    frag.appendChild(cn);
    const m=nd.match;
    if(m && m.method==="dead match"){
      const sc=document.createElement("div"); sc.className="dsc";
      sc.textContent = nd.dead ? "dead match · LL in" : "dead match";
      sc.style.cssText=`left:${xOf(nd.col)}px;top:${nd.y+1}px`;
      frag.appendChild(sc);
    }
    else if(m && !m.isBye && !isByeSide(m.loser) && !isByeSide(m.winner)){
      const sc=document.createElement("div"); sc.className="dsc"; sc.textContent=evScore(m);
      sc.style.cssText=`left:${xOf(nd.col)}px;top:${nd.y+1}px`;
      frag.appendChild(sc);
    }
    nd.kids.forEach(k=>paint(k,false));
  };
  d.roots.forEach(r=>paint(r,true));
  grid.appendChild(frag);
  scroll.appendChild(grid);
  if(pos>20) scroll.appendChild(head("bot"));
  sheet.appendChild(scroll);

  /* pointing at a name lights up that player's whole run */
  let lit="";
  const light=k=>{
    if(k===lit) return;
    if(lit) grid.querySelectorAll(".dl.hl").forEach(e=>e.classList.remove("hl"));
    lit=k;
    if(k) grid.querySelectorAll(".dl").forEach(e=>{ if(e.dataset.k===k) e.classList.add("hl"); });
  };
  grid.addEventListener("mouseover",e=>{ const l=e.target.closest(".dl"); light(l&&l.dataset.k||""); });
  grid.addEventListener("mouseleave",()=>light(""));

  /* seeds and other entries, as at the foot of an official sheet */
  const seen=new Map();
  (function gather(list){ list.forEach(nd=>{
    if(nd.kids){ gather(nd.kids); return; }
    if(nd.bye || nd.blank || !nd.seed) return;
    const k=idOf(nd.raw,d.disc); if(!seen.has(k)) seen.set(k,nd); }); })(d.roots);
  const seeds=[...seen.values()].filter(e=>seedNum(e.seed)!==null)
    .sort((a,b)=>seedNum(a.seed)-seedNum(b.seed));
  const groups=new Map();
  [...seen.values()].filter(e=>seedNum(e.seed)===null).forEach(e=>{
    const tag=e.seed.toUpperCase().split(/[\/\s]/)[0];
    if(!groups.has(tag)) groups.set(tag,[]); groups.get(tag).push(e); });
  if(seeds.length || groups.size){
    const foot=document.createElement("div"); foot.className="dfoot";
    const block=(title, list, cls, lead)=>{
      const box=document.createElement("div"); if(cls) box.className=cls;
      const h=document.createElement("h5"); h.textContent=title; box.appendChild(h);
      const ol=document.createElement("ol");
      list.forEach(e=>{
        const li=document.createElement("li");
        if(lead){ const n=document.createElement("i"); n.textContent=seedNum(e.seed); li.appendChild(n); }
        li.appendChild(nameLinks(e.raw,d.disc));
        const r=parseInt(e.rank,10);
        if(lead && !isNaN(r) && r>0){ const em=document.createElement("em"); em.textContent="#"+r; li.appendChild(em); }
        ol.appendChild(li);
      });
      box.appendChild(ol); foot.appendChild(box);
    };
    if(seeds.length) block(dbl?"Seeded teams":"Seeded players", seeds, "", true);
    ["Q","LL","WC","SE","ALT","PR"].concat([...groups.keys()].filter(t=>!ENTRY_LABEL[t]))
      .forEach(t=>{ if(groups.has(t)) block(ENTRY_LABEL[t]||t, groups.get(t), "dent", false); });
    sheet.appendChild(foot);
  }
  if(d.looseEnds){
    const p=document.createElement("p"); p.className="hint"; p.style.margin="12px 0 0";
    p.textContent = isTeamEvent(shown[0].event)
      ? "A team event: each tie has two singles matches and a doubles, so the knockout singles are shown as separate pieces. The country that wins the final tie takes the cup. The group matches are under qualifying."
      : shown.filter(m=>m.round==="F" && !m.isBye).length>1
      ? "Two finals are filed under this name, so this is probably two tournaments. They're shown one under the other."
      : "Some results couldn't be joined to the rest of this draw, so they're shown as separate pieces. "
        + "That happens when a result is missing or a name is spelled differently from one round to the next.";
    sheet.appendChild(p);
  }
  return sheet;
}


/* ------------------------------------------------------------------
   ONE TOURNAMENT: THE PAGE
     #event/Brisbane/2026, #event/Brisbane/2026/Doubles,
     #event/Brisbane/2026/Singles/Qualifying
   The draw comes first (a round at a time on a phone), then the story of the
   tournament: the champion's run, upsets, how the seeds and the old champions
   did, awards and, from 2026, the ranking points. A tournament with no results
   yet shows a preview instead, with room to paste its entry list.
   ------------------------------------------------------------------ */
/* The ATP 500s, by the name of their history page, as they stand in 2026. */
const EVENT_500 = new Set(["Rotterdam","Dallas","Rio de Janeiro","Doha","Dubai","Acapulco","Barcelona","Munich","Hamburg","Halle","Queen's",
  "Washington D.C.","Beijing","Tokyo","Basel","Vienna"]);
/* what kind of event it is, and the row of the points table it goes by */
function eventKind(c){
  const e=c.event||c.name||"", id=tourneyId(c), big=(c.draw||[])[0];
  if(isTeamEvent(e)) return ["Team event",""];
  if(isExhibition(e)) return ["Exhibition",""];
  if(id==="ATP Finals") return ["Year-end Finals","yef"];
  if(id==="NextGen Finals") return ["Challenger event","ng"];
  if(c.challenger) return / FUT$/.test(e+"") || / FUT$/.test(c.name||"") ? ["Futures","fut"] : ["Challenger", id==="Challenger Tour Finals" ? "" : /\*$/.test(c.name||"") ? "c1" : "c2"];
  if(REC_SLAMS[e]) return ["Grand Slam","gs"];
  if(recMastersName(e, c.season)) return [+c.season<2009 ? "Masters Series" : "Masters 1000", big>64 ? "m7" : "m6"];
  if(id==="Olympics") return ["Olympics",""];
  if(+c.season>=2026) return EVENT_500.has(id) ? ["ATP 500", big>32 ? "p6" : "p5"] : ["ATP 250", big>32 ? "t6" : "t5"];
  return ["ATP tour",""];
}

/* ---------- ranking points (from 2026; the table is in rules.json too) ---------- */
const PTS_ROUNDS = ["W","F","SF","QF","R16","R32","R64","R128"];
/* main draw by the round somebody went out in; then qualifying: came through, lost the last round, lost the one before */
const PTS_TABLE = {gs:[[1000,700,450,250,150,75,35,5],[20,13,6]], m7:[[750,525,350,190,110,55,25,5],[20,13]], m6:[[500,350,225,125,75,35,0],[20,13]],
  p6:[[300,210,135,75,40,15,0],[15,7]], p5:[[300,210,135,75,25,0],[15,7]], t6:[[200,140,90,50,25,10,0],[10,5]], t5:[[200,140,90,50,20,0],[10,5]],
  c1:[[125,90,55,30,15,7,0],[]], c2:[[100,75,45,22,10,5,0],[]], fut:[[24,16,8,4,1,0,0,0],[]]};
const PTS_FINALS = {yef:[100,200,250], ng:[25,35,50]};      // a round-robin win, the semifinal, the final
const PTS_SAY = i => ({0:"Champion",1:"Final",2:"Semifinals",3:"Quarterfinals"}[i] || PTS_ROUNDS[i] || "");
function eventPoints(event, season, disc){
  const c=calFor(event,season); if(!c || !(+season>=2026) || allOnly(event)) return null;
  const key=eventKind(c)[1], add=PTS_FINALS[key], tab=PTS_TABLE[key]; if(!add && !tab) return null;
  const by=new Map();
  MATCHES.forEach(m=>{ if(m.event!==event || m.season!==season || m.disc!==disc) return;
    const real=!m.isBye && !isByeSide(m.winner) && !isByeSide(m.loser);
    ["winner","loser"].forEach((s,i)=>{ if(isByeSide(m[s])) return; const k=idOf(m[s],disc); let r=by.get(k); if(!r) by.set(k, r={key:k, raw:m[s], main:[], qual:[]});
      (m.stage==="Main"?r.main:r.qual).push({round:m.round, won:!i && m.method!=="dead match", real}); }); });
  if(!by.size) return null;
  const first=key==="gs"||key==="m7" ? 5 : 0, at=x=>PTS_ROUNDS.indexOf(x.round);
  return [...by.values()].map(r=>{
    let pts=0, lv=99, open=false; const lost=r.main.filter(x=>!x.won);
    if(add){
      pts=r.qual.filter(x=>x.won && x.real).length*add[0];
      r.main.forEach(x=>{ if(x.won) pts+=x.round==="F" ? add[2] : add[1]; });
      if(r.main.length) lv=lost.length ? Math.min(...lost.map(at)) : Math.min(...r.main.map(at))-1;
      return {...r, pts, lv, said:lv<99 ? PTS_SAY(lv) : "Round robin"};
    }
    if(r.main.length){
      if(lost.length){ lv=Math.min(...lost.map(at)); pts=r.main.some(x=>x.won && x.real) ? tab[0][lv]||0 : first; }
      else { lv=Math.min(...r.main.map(at))-1; open=lv>0; pts=tab[0][lv]||0; }
    }
    const through=r.qual.some(x=>x.round==="QFR" && x.won), won=r.qual.some(x=>x.won && x.real);
    if(through) pts+=tab[1][0]||0;
    else if(won){ const out=r.qual.filter(x=>!x.won).map(x=>x.round); pts+=out.includes("QFR") ? tab[1][1]||0 : out.includes("QR2") ? tab[1][2]||0 : 0; }
    return {...r, pts, lv, open, said:lv<99 ? PTS_SAY(lv)+(open?", still in":"") : "Qualifying"};
  }).sort((a,b)=>b.pts-a.pts || a.lv-b.lv);
}

/* ---------- finding a tournament, and its address ---------- */
const evFold = s => mFold(String(s||"")).replace(/ /g,"");
/* A name from an address: the results' name, the calendar's, one typed another
   way, or the name of the history page. Without a season, the latest one. */
function eventFind(name, season){
  const was=EVENT_WAS[name+"|"+season]||EVENT_WAS[name]||name, f=evFold(was);
  const same=[c=>(c.event||c.name)===was, c=>c.name===was, c=>evFold(c.event)===f || evFold(c.name)===f, c=>evFold(tourneyId(c))===f];
  const pick=list=>{ for(const t of same){ const l=list.filter(t); if(l.length) return l; } return []; };
  if(season){ const c=pick(CALENDAR.filter(x=>String(x.season)===String(season)))[0]; if(c) return {event:c.event||c.name, season:String(season), lost:""}; }
  const all=pick(CALENDAR).sort((a,b)=>(b.date||"").localeCompare(a.date||""));
  if(!all.length) return {event:was, season:season||"", lost:"name"};
  if(season) return {event:all[0].event||all[0].name, season:String(season), lost:"season", id:tourneyId(all[0])};
  const c=all.find(x=>!toCome(x))||all[0];
  return {event:c.event||c.name, season:String(c.season), lost:""};
}
function eventHash(){
  const u=EVENT_UI, q=u.stage==="Qualifying";
  return `event/${enc(u.event)}${u.season?"/"+enc(u.season):""}${u.season && (q || u.disc==="Doubles") ? "/"+u.disc : ""}${u.season && q ? "/Qualifying" : ""}`;
}
/* the address says what is showing, without a step for the back button */
function eventAddress(){
  if(EDIT || EVENT_UI.tourney || !EVENT_UI.event || !/^#event\//.test(location.hash)) return;
  const h="#"+eventHash(); if(location.hash!==h) try{ history.replaceState(history.state,"",h); }catch(e){}
}
function eventFromHash(a, b, c, d){
  const f=eventFind(a, b||"");
  Object.assign(EVENT_UI, {event:f.event, season:f.season, lost:f.lost, id:f.id||"", disc:c==="Doubles"?"Doubles":"Singles", stage:c==="Qualifying"||d==="Qualifying"?"Qualifying":"Main", tourney:null, round:""});
}
function showEvent(event, season, disc, stage){
  Object.assign(EVENT_UI, {event, season:season?String(season):"", lost:"", id:"", disc:disc||"Singles", stage:stage||"Main", tourney:null, round:""});
  if(!calFor(event, EVENT_UI.season) || !season){ const f=eventFind(event, EVENT_UI.season); if(f.lost!=="name") Object.assign(EVENT_UI, {event:f.event, season:f.season, lost:f.lost, id:f.id||""}); }
  setHash(eventHash());
  renderEvent();
  openView("event");
}
const EV_PHONE = matchMedia("(max-width:700px)");
if(EV_PHONE.addEventListener) EV_PHONE.addEventListener("change", ()=>renderEvent());

/* ---------- small parts ---------- */
/* a row of buttons that slides on a phone: the one that's on comes into view */
const evShowOn = bar => setTimeout(()=>{ const on=bar.querySelector('[aria-pressed=true]'); if(on && bar.scrollWidth>bar.clientWidth) bar.scrollLeft=Math.max(0, on.offsetLeft-bar.offsetLeft-(bar.clientWidth-on.offsetWidth)/2); }, 0);
const evBtn = (text, go, cls) => { const b=rkEl("button", cls===undefined?"linkish":cls, text); b.type="button"; b.addEventListener("click",go); return b; };
/* no score for a 1–0: that is how a result whose score isn't known is saved */
const evScore = m => !seasonScore(m) ? "" : `${m.winnerScore}\u2013${m.loserScore}`+(m.winnerScore===m.loserScore && m.winnerSC!==m.loserSC ? ` \u00b7 SRs ${m.winnerSC}\u2013${m.loserSC}` : "");
const evLoading = season => !!season && (LOADING || unloadedMatchSeasons().includes(String(season)));
const evTag = s => { const t=String(s||"").trim(); return t ? `(${t}) ` : ""; };
const EV_IN = {F:"the final", SF:"the semifinals", QF:"the quarterfinals", RR:"the round robin"};
const evIn = r => EV_IN[r] || (/^Q/.test(r) ? "qualifying" : `the ${(ROUND_LABEL[r]||r).toLowerCase()}`);
/* a line of the story: text, {n:name}, or {t:text, go} for any other link */
function evLine(parts, disc){
  return parts.map(p=>typeof p==="string" ? document.createTextNode(p) : p.n ? nameLinks(p.n, p.d||disc) : evBtn(p.t, p.go));
}
const evText = parts => parts.map(p=>typeof p==="string" ? p : p.n||p.t).join("");
function evStoryNode(items, disc){
  const dl=rkEl("dl","ssstory");
  items.forEach(it=>{ const dd=rkEl("dd",""); it.lines.forEach((l,i)=>{ if(it.comma){ if(i) dd.append(", "); dd.append(rkEl("span","",...evLine(l,disc))); } else dd.append(rkEl("div","",...evLine(l,disc))); });
    dl.append(rkEl("dt","",it.k), dd); });
  return dl;
}
function evCard(title, ...body){ const c=rkEl("div","reccard"), h=rkEl("div","rh"); h.appendChild(rkEl("h4","",title)); c.append(h, ...body.filter(Boolean)); return c; }
function evLinkButton(hash){
  const b=evBtn("Copy link", ()=>copyText(siteLink(hash())).then(()=>{ b.textContent="Copied"; },()=>{ b.textContent="Couldn\u2019t copy"; }).then(()=>setTimeout(()=>{ b.textContent="Copy link"; },1800)), "btn sm");
  return b;
}

/* ---------- the top of the page ---------- */
function eventTop(mount, c, t){
  const {event, season}=EVENT_UI, nav=rkEl("div","evnav");
  nav.append(evBtn("\u2190 Calendar", ()=>{ const b=document.querySelector('#nav button[data-view="calendar"]'); if(b) b.click(); }, "btn sm"));
  if(t){
    const i=t.rows.findIndex(r=>r.event===event && r.season===season), go=r=>showEvent(r.event, r.season, EVENT_UI.disc);
    const older=t.rows[i+1], newer=i>0 ? t.rows[i-1] : null;
    if(older) nav.append(evBtn("\u2039 "+older.season, ()=>go(older), "btn sm"));
    if(newer) nav.append(evBtn(newer.season+" \u203a", ()=>go(newer), "btn sm"));
    if(t.rows.length>1) nav.append(evBtn("All years", ()=>showTourney(t.id, EVENT_UI.disc), "btn sm"));
  }
  mount.appendChild(nav);
  const h=rkEl("h3","sec evname",`${event}${season && !event.endsWith(" "+season) ? " "+season : ""}`); if(c) h.append(rkEl("span","evkind",eventKind(c)[0])); mount.appendChild(h);
  if(!c) return;
  const d=c.draw||[], sub=rkEl("p","lede evsub"), say=s=>sub.append((sub.childNodes.length?" \u00b7 ":"")+s);
  if(c.date) say(fmtDate(c.date)); if(c.country) say(c.country);
  if(c.surface){ say(""); const s=rkEl("span","surf "+c.surface, c.surface); sub.append(s, " "+(SURFACE_NAME[c.surface]||"")); }
  if(d[0] && !isTeamEvent(event)) say(d.length>2 ? `draw ${d[0]} singles, ${d[2]} doubles`+(d[1]||d[3] ? `, qualifying ${d[1]||"none"} and ${d[3]||"none"}` : "") : d.length===2 && d[1]!==d[0] ? `draw ${d[0]} singles, ${d[1]} doubles` : `draw ${d[0]}`);
  say(c.manager ? "run by " : "manager not on record"); if(c.manager) sub.append(evBtn(mgrName(c.manager), ()=>showManager(c.manager)));
  mount.appendChild(sub);
  const mon=calWeek(c).mon, beside=mon==="9999" ? [] : CALENDAR.filter(x=>String(x.season)===season && x!==c && calWeek(x).mon===mon);
  if(beside.length){ const p=rkEl("p","evweek","Same week: "); beside.forEach((x,i)=>{ if(i) p.append(", "); p.append(evBtn(x.name||x.event, ()=>showEvent(x.event||x.name, String(x.season), EVENT_UI.disc))); }); mount.appendChild(p); }
}
/* tiles; the ones marked wide give way on a phone, so that the draw comes sooner */
function evTiles(mount, list){
  const g=rkEl("div","statgrid evtiles");
  list.filter(Boolean).forEach(([k,v,note,wide])=>{ const c=rkEl("div","stat"+(wide?" evwide":"")), val=rkEl("span","v"); val.style.cssText="font-size:20px;line-height:1.25;overflow-wrap:anywhere";
    if(v instanceof Node) val.append(v); else val.innerHTML=esc(v).replace(/\//g,"/<wbr>"); c.append(rkEl("span","k",k), val, rkEl("span","note",note||"")); g.appendChild(c); });
  mount.appendChild(g);
}

/* ---------- the draw, a round at a time ---------- */
function drawRounds(shown){
  const box=rkEl("div",""), rounds=[...new Set(shown.map(m=>m.round))].sort((a,b)=>DRAW_ORDER.indexOf(b)-DRAW_ORDER.indexOf(a)), main=shown[0].stage==="Main", u=EVENT_UI;
  const late=rounds.filter(r=>["F","SF","QF"].includes(r)), opts=[...(main && late.length>1 ? [["late",late.includes("QF")?"Last 8":"Last 4"]] : []), ...rounds.filter(r=>!(main && late.length>1 && late.includes(r))).map(r=>[r, main ? r : ROUND_LABEL[r].replace("Qualifying ","")]), ["all","Whole draw"]];
  if(!opts.some(o=>o[0]===u.round)) u.round=opts[0][0];
  const bar=rkEl("div","evrounds"); opts.forEach(([v,l])=>{ const b=evBtn(l, ()=>{ u.round=v; const now=drawRounds(shown); box.replaceWith(now); }, ""); b.setAttribute("aria-pressed",String(v===u.round)); bar.appendChild(b); }); box.appendChild(bar); evShowOn(bar);
  if(u.round==="all"){ box.appendChild(drawSheet(shown, `${u.event}${u.season?" "+u.season:""}`, 0)); return box; }
  (u.round==="late" ? late : [u.round]).forEach(r=>{
    const list=shown.filter(m=>m.round===r), played=list.filter(m=>!m.isBye && !isByeSide(m.winner) && !isByeSide(m.loser)), byes=list.filter(m=>!played.includes(m) && !isByeSide(m.winner));
    if(rounds.length>1 || !main) box.appendChild(rkEl("h4","evround",ROUND_LABEL[r]||r));
    played.forEach(m=>{ const dead=m.method==="dead match", known=!!seasonScore(m), row=rkEl("div","evm");
      ["winner","loser"].forEach((s,i)=>{ const seed=String(m[s+"Seed"]||"").trim(), l=rkEl("div",i||dead?"evl":"evw"), nm=rkEl("span","evn"); nm.append(rkEl("i","",seed)); nm.append(nameLinks(sideOf(m,s), m.disc)); l.append(nm, rkEl("span","evs", dead ? "" : known ? String(m[s+"Score"]) : "")); row.appendChild(l); });
      const extra=dead ? "dead match: neither went through" : known && m.winnerScore===m.loserScore && (m.winnerSC||m.loserSC) ? `SRs ${m.winnerSC}\u2013${m.loserSC}` : ""; if(extra) row.appendChild(rkEl("div","evx",extra)); box.appendChild(row); });
    if(byes.length){ const p=rkEl("p","evbyes",byes.length===1?"Bye: ":"Byes: "); byes.forEach((m,i)=>{ if(i) p.append(", "); p.append(nameLinks(sideOf(m,"winner"), m.disc)); }); box.appendChild(p); }
  });
  return box;
}

/* ---------- the story ---------- */
const evRank = (m,s) => { const v=Number(m[s+"Rank"]); return v>0 ? v : null; };
/* how far one side (or one half of it) got: {round, won, by} */
function evFate(ms, disc, is){
  const mine=ms.filter(m=>m.disc===disc && !m.isBye && (is(m.winner) || is(m.loser))); if(!mine.length) return null;
  const main=mine.filter(m=>m.stage==="Main"), pool=main.length ? main : mine, lost=pool.filter(m=>is(m.loser));
  if(main.some(m=>m.round==="F" && is(m.winner))) return {won:true};
  const m=lost.sort((a,b)=>DRAW_ORDER.indexOf(b.round)-DRAW_ORDER.indexOf(a.round))[0];
  return m ? {round:m.stage==="Main" ? m.round : TOURNEY_RR.test(tourneyId(calFor(m.event,m.season)||{event:m.event})) ? "RR" : "Q", m} : {in:true};
}
function eventFinalsBefore(t, disc, date){
  const ix=seasonIndex(), ed=new Map(t.rows.map(r=>[r.event+"|"+r.season,r]));
  return ix.finals.filter(m=>m.disc===disc && ed.has(m.event+"|"+m.season)).map(m=>({m, row:ed.get(m.event+"|"+m.season)})).filter(x=>(x.row.cal.date||"")<date).sort((a,b)=>b.row.cal.date.localeCompare(a.row.cal.date));
}
function eventStory(event, season, disc, all, t){
  const ms=all.filter(m=>m.disc===disc), main=ms.filter(m=>m.stage==="Main" && !m.isBye && !isByeSide(m.winner) && !isByeSide(m.loser)), dbl=disc==="Doubles", out=[], add=(k,lines,how)=>{ if(lines.length) out.push({k, lines, ...how}); };
  const nm=(m,s)=>({n:sideOf(m,s)}), fin=main.find(m=>m.round==="F"), c=calFor(event,season)||{};
  /* old champions; needs every season */
  if(t && msAllLoaded() && !isExhibition(event)){
    const old=eventFinalsBefore(t, disc, c.date||""), last=old[0];
    if(last){ const k=idOf(last.m.winner,disc), f=evFate(ms, disc, raw=>idOf(raw,disc)===k), who={n:sideOf(last.m,"winner")};
      add((+last.row.season===+season-1?"Defending":"Last")+" champion"+(dbl?"s":""), [[who, ` (${last.row.season}) `, ...(!f ? [dbl?"didn\u2019t play as a pair":"didn\u2019t play"] : f.won ? ["won again"] : f.m ? [`lost in ${evIn(f.round)} to `, nm(f.m,"winner")] : [dbl?"are still in":"is still in"])]]);
      const by=new Map(); old.forEach(x=>String(x.m.winner).split(dbl?"/":"\u0000").forEach(p=>{ const q=keyOf(p.trim()); if(!by.has(q)) by.set(q,{n:canonName(p.trim()), y:[]}); by.get(q).y.push(x.row.season); }));
      const here=new Set(ms.flatMap(m=>[m.winner,m.loser]).filter(s=>!isByeSide(s)).flatMap(s=>String(s).split(dbl?"/":"\u0000").map(p=>keyOf(p.trim()))));
      const skip=new Set(String(last.m.winner).split(dbl?"/":"\u0000").map(p=>keyOf(p.trim())));
      const back=[...by].filter(([q])=>here.has(q) && !(f && skip.has(q))).map(([,x])=>[{n:x.n, d:dbl?"Singles":disc}, ` (${x.y.sort().join(", ")})`]); if(back.length) add("Former champions who played", back, {comma:true}); }
  }
  if(dbl){
    const up=main.filter(m=>seedNum(m.loserSeed)!==null && seedNum(m.winnerSeed)===null).sort((a,b)=>seedNum(a.loserSeed)-seedNum(b.loserSeed) || DRAW_ORDER.indexOf(a.round)-DRAW_ORDER.indexOf(b.round));
    add("Biggest upsets", up.slice(0,3).map(m=>[nm(m,"winner"), ` beat the ${ordinal(seedNum(m.loserSeed))} seeds `, nm(m,"loser"), `, ${m.round}`]));
  } else {
    const how=m=>Math.log2((evRank(m,"winner")+4)/(evRank(m,"loser")+4));
    const up=main.filter(m=>evRank(m,"winner") && evRank(m,"loser") && evRank(m,"winner")-evRank(m,"loser")>=10 && how(m)>=1).sort((a,b)=>how(b)-how(a));
    add("Biggest upsets", up.slice(0,3).map(m=>[`#${evRank(m,"winner")} `, nm(m,"winner"), ` beat #${evRank(m,"loser")} `, nm(m,"loser"), `, ${m.round}`]));
  }
  /* the first four seeds */
  const rr=TOURNEY_RR.test(tourneyId(c)), seeds=new Map(); (rr ? ms.filter(m=>!m.isBye) : main).forEach(m=>["winner","loser"].forEach(s=>{ const n=seedNum(m[s+"Seed"]); if(n && n<=4 && !/[a-z]/i.test(m[s+"Seed"]) && !seeds.has(n)) seeds.set(n, m[s]); }));
  if(fin) add("The top seeds", [...seeds].sort((a,b)=>a[0]-b[0]).map(([n,raw])=>{ const k=idOf(raw,disc), f=evFate(ms,disc,x=>idOf(x,disc)===k); return [`${n} `, {n:dbl?canonTeam(raw):canonName(raw)}, ": "+(f.won ? "won it" : f.m ? (f.round==="RR" ? "went out in the groups" : "lost in "+evIn(f.round)) : "in the draw")]; }));
  /* qualifiers and lucky losers */
  const tag=new Map(); main.forEach(m=>["winner","loser"].forEach(s=>{ const g=m[s+"Seed"]; if(isQ(g)||isLL(g)) tag.set(idOf(m[s],disc), {raw:m[s], ll:isLL(g)}); }));
  const far=[...tag].map(([k,x])=>{ const f=evFate(ms,disc,r=>idOf(r,disc)===k), won=main.some(m=>idOf(m.winner,disc)===k); return {...x, lv:f.won ? 99 : f.m ? DRAW_ORDER.indexOf(f.round) : 98, f, won}; }).filter(x=>x.won), top=Math.max(-1,...far.map(x=>x.lv));
  const best=far.filter(x=>x.lv===top); if(best.length) add("Qualifiers and lucky losers", best.slice(0,4).map(x=>[{n:dbl?canonTeam(x.raw):canonName(x.raw)}, ` (${x.ll?"LL":"Q"}) `+(x.f.won ? "won it" : x.f.m ? `reached ${evIn(x.f.round)}` : dbl ? "are still in" : "is still in")]));
  /* the scores */
  const known=main.filter(m=>seasonScore(m)), level=known.filter(m=>m.winnerScore===m.loserScore);
  if(known.length>=7 && level.length){ const ck=fin?idOf(fin.winner,disc):"", mine=known.filter(m=>idOf(m.winner,disc)===ck), l=mine.filter(m=>level.includes(m)).length;
    add("Level on right picks", [[`${level.length} of ${known.length} matches`, ...(fin && l ? [`, ${l} of the ${mine.length} `, nm(fin,"winner"), " won"] : [])]]); }
  const px=pickIndex(), rounds=[...new Set(main.map(m=>m.round))]; let hard=null, easy=null;
  rounds.forEach(r=>{ const l=main.filter(m=>m.round===r && px.has(m)); if(l.length<8) return; const w=l.map(m=>+m.winnerScore), z=l.map(m=>+m.loserScore);
    l.forEach(m=>{ const a=w.filter(x=>x<+m.loserScore).length/l.length, b=z.filter(x=>x>+m.winnerScore).length/l.length; if(a>=.25 && (!hard || a>hard.a)) hard={m,a,n:Math.round(a*l.length),of:l.length}; if(b>=.25 && (!easy || b>easy.b)) easy={m,b,n:Math.round(b*l.length),of:l.length}; }); });
  if(hard) add("Hard luck", [[nm(hard.m,"loser"), ` lost in ${evIn(hard.m.round)} with ${hard.m.loserScore} right; ${hard.n} of the ${hard.of} winners had fewer`]]);
  if(easy) add("Good fortune", [[nm(easy.m,"winner"), ` won in ${evIn(easy.m.round)} with ${easy.m.winnerScore} right; ${easy.n} of the ${easy.of} losers had more`]]);
  if(fin && known.length===main.length){ const lk=drawLuck(event,season,disc); if(lk && lk.slots>=8) add("Luck of the draw", [[nm(fin,"winner"), ` would have won from ${lk.wins} of the ${lk.slots} places in the draw`]]); }
  if(fin && !dbl){ const d=all.find(m=>m.disc==="Doubles" && m.stage==="Main" && m.round==="F" && !m.isBye), k=keyOf(fin.winner); if(d && String(d.winner).split("/").some(p=>keyOf(p.trim())===k)) add("Won the singles and the doubles", [[nm(fin,"winner")]]); }
  add("Awards", eventAwards(event, season));
  return out;
}
/* where the tournament came in that season's votes, and a Match of the Year played there */
function eventAwards(event, season){
  const S=AWARDS.find(s=>s.season===season), out=[]; if(!S) return out;
  S.awards.forEach(a=>{ const name=a.title||a.award, go=()=>awardsGo({view:"season", season, at:recSlug(a.award)}), here=w=>(awardEventRow(w,season)||{}).event===event;
    if(a.type==="event"){ const v=awardVote(a), i=v.list.findIndex(x=>here(x.name));
      if(a.winners.some(here)) out.push([{t:name, go}, ": won"+(v.shared?" (shared)":"")+(v.cast ? `, ${v.n} of ${v.cast} votes` : "")]);
      else if(i>=0 && v.list[i].n>0){ const place=v.list.filter(x=>x.n>v.list[i].n).length+1; out.push([{t:name, go}, `: ${ordinal(place)}, ${v.list[i].n} vote${v.list[i].n===1?"":"s"}`]); } }
    else if((a.matches||[]).some(x=>here(x[0]) || x[0]===event)) out.push([{t:name, go}, ": "+a.winners.join(", ")]); });
  return out;
}
/* the champion's way through, first round first */
function championRun(event, season, disc, all, t){
  const main=all.filter(m=>m.disc===disc && m.stage==="Main"), fin=main.find(m=>m.round==="F" && !m.isBye); if(!fin || isExhibition(event)) return null;
  const k=idOf(fin.winner,disc), c=calFor(event,season)||{}, rr=TOURNEY_RR.test(tourneyId(c)), dbl=disc==="Doubles";
  const rows=all.filter(m=>m.disc===disc && (m.stage==="Main" || rr) && (idOf(m.winner,disc)===k || idOf(m.loser,disc)===k)).map(m=>({m, won:idOf(m.winner,disc)===k})).sort((a,b)=>(a.m.stage==="Main")-(b.m.stage==="Main") || DRAW_ORDER.indexOf(a.m.round)-DRAW_ORDER.indexOf(b.m.round));
  const say=[], seed=String(fin.winnerSeed||"").trim(), rank=evRank(fin,"winner"); if(seed) say.push(isQ(seed)?"a qualifier":isLL(seed)?"a lucky loser":seedNum(seed)?`seeded ${seedNum(seed)}`:seed); if(rank && !dbl) say.push(`ranked #${rank}`);
  let count=""; if(msAllLoaded()){ const ix=seasonIndex(), ty=ix.typeOf(fin), mine=ix.finals.filter(m=>m.disc===disc && titleFinal(m) && ix.typeOf(m)===ty && idOf(m.winner,disc)===k), n=mine.indexOf(fin)+1, here=t ? mine.slice(0,n).filter(m=>t.rows.some(r=>r.event===m.event && r.season===m.season)).length : 0;
    if(n) count=`${ordinal(n)} ${ty==="ch"?"Challenger":"ATP"} title${dbl?" as a pair":""}${t && t.rows.length>1 && here>1 ? `, ${ordinal(here)} here` : ""}`; }
  const p=rkEl("p","rnote evrun"); p.append(nameLinks(sideOf(fin,"winner"),disc), (say.length?", "+say.join(", "):"")+(count?` \u00b7 ${count}`:""));
  const tab=tableOf([{k:"r",h:"Round",cls:"rnd",render:r=>esc(r.m.stage==="Main"?r.m.round:"RR")},
    {k:"o",h:"Opponent",render:r=>{ const s=r.won?"loser":"winner", w=rkEl("span",""); if(r.m.isBye || isByeSide(r.m[s])) return '<span class="dim">bye</span>'; const g=evTag(r.m[s+"Seed"]); if(!r.won) w.append(rkEl("span","dim","lost to ")); if(g) w.append(rkEl("span","dim",g)); w.append(nameLinks(sideOf(r.m,s),disc)); const n=evRank(r.m,s); if(n && !dbl) w.append(rkEl("span","dim"," #"+n)); return w; }},
    {k:"s",h:"Score",cls:"mono",render:r=>{ if(r.m.isBye) return ""; const x=evScore(r.m); return esc(r.won ? x : x.replace(/(\d+)\u2013(\d+)/g,"$2\u2013$1")); }}], rows);
  return evCard(dbl?"The champions\u2019 run":"The champion\u2019s run", p, tab);
}
function pointsCard(event, season, disc){
  const rows=eventPoints(event,season,disc); if(!rows) return null;
  const top=8, body=rkEl("div",""); let all=false;
  const card=evCard("Ranking points earned", body), head=card.querySelector(".rh"), more=evBtn("",()=>{ all=!all; draw(); },"");
  const draw=()=>{ more.textContent=all?"Top "+top:"All "+rows.length; body.replaceChildren(tableOf([{k:"n",h:disc==="Doubles"?"Team":"Player",render:r=>nameLinks(disc==="Doubles"?canonTeam(r.raw):canonName(r.raw),disc)},{k:"said",h:"Reached",render:r=>esc(r.said)},{k:"pts",h:disc==="Doubles"?"Points each":"Points",cls:"num",render:r=>String(r.pts)}], all?rows:rows.slice(0,top))); };
  if(rows.length>top) head.appendChild(more);
  draw(); const n=rkEl("p","rnote"); n.append("Worked out from the ", evBtn("2026 points table", ()=>showGame("rules","ranking-points")), (PTS_FINALS[eventKind(calFor(event,season))[1]] ? ", the groups included." : ", qualifying included.")); card.appendChild(n); return card;
}
/* the champions of the years around it */
function yearsCard(t, event, season, disc){
  if(!t || t.rows.length<2) return null;
  const ix=seasonIndex(), f=new Map(ix.finals.filter(m=>m.disc===disc).map(m=>[m.event+"|"+m.season,m])), rows=t.rows.filter(r=>!(r.event===event && r.season===season) && f.has(r.event+"|"+r.season)); if(!rows.length) return null;
  const i=t.rows.findIndex(r=>r.event===event && r.season===season), near=rows.map(r=>({r, far:Math.abs(t.rows.indexOf(r)-i)})).sort((a,b)=>a.far-b.far).slice(0,6).map(x=>x.r).sort((a,b)=>t.rows.indexOf(a)-t.rows.indexOf(b));
  const card=evCard("Other years", tableOf([{k:"y",h:"Season",render:r=>evBtn(r.season,()=>showEvent(r.event,r.season,disc))},
    {k:"w",h:disc==="Doubles"?"Champions":"Champion",render:r=>nameLinks(sideOf(f.get(r.event+"|"+r.season),"winner"),disc)}, {k:"l",h:"Beat",render:r=>{ const m=f.get(r.event+"|"+r.season), w=nameLinks(sideOf(m,"loser"),disc); w.classList.add("dim"); const s=evScore(m); if(s) w.append(" "+s); return w; }}], near));
  if(OLDER) card.appendChild(rkEl("p","rnote","Loading the older seasons\u2026"));
  card.querySelector(".rh").appendChild(evBtn(`All ${t.rows.filter(r=>r.played).length} years`, ()=>showTourney(t.id,disc), "")); return card;
}

/* ---------- before it is played ---------- */
/* a table without its less needed columns on a phone */
const evTable = (cols, rows) => tableOf(EV_PHONE.matches ? cols.filter(c=>!/evwide/.test(c.cls||"")) : cols, rows);
const EV_COURT = {H:"hard courts", IH:"indoor hard courts", CL:"clay", G:"grass"};
/* Everybody's record at one tournament, with the last time they played it. */
function hereIndex(t, disc){
  const st=tourneyStats(t, disc), last=new Map(), row=new Map(t.rows.map(r=>[r.event+"|"+r.season,r]));
  st.ms.forEach(m=>["winner","loser"].forEach(s=>{ if(isByeSide(m[s])) return; const ks=disc==="Doubles" ? [teamKeyOf(m[s]), ...String(m[s]).split("/").map(p=>keyOf(p.trim()))] : [keyOf(m[s])];
    ks.forEach(k=>{ const r=row.get(m.event+"|"+m.season); let x=last.get(k); if(!x || x.r!==r) last.set(k, x={r, label:""}); x.label=m.stage!=="Main" ? "RR" : s==="loser" ? m.round : m.round==="F" ? "W" : "still in"; }); }));
  return {st, last, players:new Map(st.players.map(p=>[p.key,p])), teams:new Map(st.teams.map(p=>[p.key,p]))};
}
/* main-draw wins and losses on a surface in the year before a date, all events */
function surfaceForm(surface, date, disc){
  const from=shiftDay(date,-365), y=+date.slice(0,4), by=new Map(), add=(k,w)=>{ let r=by.get(k); if(!r) by.set(k,r=[0,0]); r[w?0:1]++; };
  MATCHES.forEach(m=>{ if(m.disc!==disc || m.isBye || +m.season<y-1 || allOnly(m.event) || !isMainDraw(m) || surfaceOf(m)!==surface) return; const d=matchDate(m); if(d<from || d>=date) return;
    ["winner","loser"].forEach((s,i)=>{ if(isByeSide(m[s])) return; if(disc==="Doubles") add(teamKeyOf(m[s]),!i); (disc==="Doubles"?String(m[s]).split("/"):[m[s]]).forEach(p=>{ p=p.trim(); if(p && !isByeName(p)) add(keyOf(p),!i); }); }); });
  return by;
}
const evBest = p => !p ? "" : p.titles.length ? `Won ${p.titles.map(r=>r.season).sort().join(", ")}` : p.lost.length ? `Final ${p.lost.map(r=>r.season).sort().join(", ")}` : ({SF:"Semifinal",QF:"Quarterfinal"}[p.bestRound]||p.bestRound);

/* A pasted entry list: one player or team a line, with or without a number,
   a country, points or a tag after the name. A line with "/" is a team. */
const EV_HEAD = /^(main draw|qualif\w*|alternates?|entry list|entries|direct acceptances?|singles|doubles|late entr\w*|wild ?cards?|special exempts?|seeds?|withdrawals?|out|reserves?)\b/i;
function readEntries(text){
  const known=n=>REG.has(keyOf(n)), fold=mIndex().fold, rows=[], missed=[], seen=new Set(); let part="", dead=false;
  /* the longest run of words at the start that is somebody on the site */
  const find=s=>{ const w=s.trim().split(/\s+/); for(let n=w.length;n>0;n--){ const c=w.slice(0,n).join(" ").replace(/[\s,;:|\u2013-]+$/,""); if(!c) continue; if(known(c)) return canonName(c); const f=fold.get(mFold(c)); if(f && f.size===1) return canonName([...f][0]); } return null; };
  const bare=s=>s.replace(/\s*\([^()]*\)\s*$/,"").replace(/\s+(LE|PR|WC|SE|ALT|Q)\b.*$/i,"").replace(/[\s,;:|\u2013-]*#?\d[\d.,]*\s*(pts?|points)?\s*$/i,"").trim();
  String(text).split(/\r?\n/).forEach(raw=>{
    let s=raw.replace(/\[\/?[A-Za-z]+(=[^\]]*)?\]/g,"").replace(/[\u200b-\u200d\ufeff]/g,"").replace(/\t/g," ").replace(/\s+/g," ").trim(); if(!s) return;
    const plain=s.replace(/^[^\p{L}\p{N}]+/u,"").replace(/[:\u2013-]\s*$/,"");
    const num=/^#?\d{1,3}\s*[.):\u2013-]\s*(?=\S)|^#?\d{1,3}\s+(?=\S)/.exec(s), body=num ? s.slice(num[0].length) : s;
    if(!num && EV_HEAD.test(plain) && !find(plain.split("(")[0])){ part=plain.replace(/\s*\(.*$/,""); dead=/^(withdraw|out\b)/i.test(plain); return; }
    if(dead) return;
    let t=body.replace(/^\((?:\d{1,2}|LE|PR|WC|SE|ALT|Q|LL)\)\s*/i,""), hit=null, dbl=false;
    const cut=t.split("(")[0];
    if(/\S\s*\/\s*\S/.test(cut) || /\)\s*\/\s*\S/.test(t)){ const flat=t.replace(/\([^()]*\)/g," "), h=flat.split("/"); if(h.length===2){ const a=find(h[0]), b=find(h[1]), x=a||bare(h[0]), y=b||bare(h[1]); if(x && y && (a || b || num)){ dbl=true; hit={name:canonTeam(x+"/"+y), fresh:[a?"":x, b?"":y].filter(Boolean)}; } } }
    if(!hit && !dbl){ const a=find(t.replace(/\([^()]*\)/g," ").trim()) || find(cut); if(a) hit={name:a, fresh:[]}; else if(num || /\([A-Z]{3}\)/.test(t)){ const n=bare(cut||t); if(n) hit={name:n, fresh:[n]}; } }
    if(!hit){ missed.push(raw.trim()); return; }
    const k=(dbl?"D|":"S|")+idOf(hit.name, dbl?"Doubles":"Singles"); if(seen.has(k)) return; seen.add(k);
    rows.push({...hit, disc:dbl?"Doubles":"Singles", part, tag:(/\b(LE|PR|WC|SE|ALT)\b/.exec(body.replace(hit.name,""))||[])[1]||""});
  });
  return {rows, missed};
}
const evStore = () => `tt-entries|${EVENT_UI.event}|${EVENT_UI.season}`;
function eventPreview(mount, c, t){
  const {event, season, disc}=EVENT_UI, dbl=disc==="Doubles", today=todayISO(), soon=(c.date||"")>=shiftDay(today,-6), tools=rkEl("div","ttools"), head=rkEl("div","rectop evtop"), nav=rkEl("div","subnav");
  mount.appendChild(rkEl("p","evstate", soon ? `${c.date>today ? "Starts "+fmtDate(c.date) : "Under way"}. The draw isn\u2019t on the site yet.` : "This tournament\u2019s results aren\u2019t on the site yet."));
  if(!soon) mount.lastChild.append(" ", evBtn("Everything that\u2019s missing", ()=>showGame("coverage")));
  ["Singles","Doubles"].forEach(d=>{ const b=evBtn(d, ()=>{ EVENT_UI.disc=d; setHash(eventHash()); renderEvent(); }, ""); b.setAttribute("aria-pressed",String(d===disc)); nav.appendChild(b); });
  head.append(nav, tools); mount.appendChild(head); tools.append(evLinkButton(eventHash));
  if(LOADING || OLDER){ rkNote(mount,"Loading the older seasons\u2026"); return; }
  if(!t || !t.played){ rkNote(mount,"It hasn\u2019t been played before, so there is nothing to look back on."); return; }
  const H=hereIndex(t,disc), st=H.st, list=rankIx(disc), now=list.ws.length ? list.pos[list.ws.length-1] : new Map(), rank=k=>(now.get(k)||{}).rank||null, before=t.rows.filter(r=>(r.cal.date||"")<(c.date||"")), fin=r=>st.finals.get(r.event+"|"+r.season);
  if(!st.ms.length){ rkNote(mount,`No ${disc.toLowerCase()} results from earlier years are on the site.`); return; }
  const held=before.filter(fin), last=held[0], sides=dbl?st.teams:st.players, form=surfaceForm(c.surface||"", c.date||today, disc), sName=EV_COURT[c.surface]||(SURFACE_NAME[c.surface]||"this surface").toLowerCase(), wl=x=>x ? `${x[0]}\u2013${x[1]}` : "\u2014";
  const most=(l,f)=>{ const b=Math.max(0,...l.map(f)); return {b, who:l.filter(x=>f(x)===b)}; }, names=w=>w.length>2 ? `${w[0].name} +${w.length-1} more` : w.map(x=>x.name).join(", "), mt=most(sides,x=>x.titles.length), mw=most(st.players,x=>x.w);
  const active=k=>!!now.get(k), going=st.runs.filter(r=>!r.end && !r.gap && r.n>=3 && (dbl ? String(r.name).split("/").every(p=>active(keyOf(p))) : active(keyOf(r.name))))[0];
  evTiles(mount,[last && [(+last.season===+season-1?"Defending":"Last")+" champion"+(dbl?"s":""), sideOf(fin(last),"winner"), `${last.season}, beat ${sideOf(fin(last),"loser")}`],
    ["Most titles", mt.b>1 ? names(mt.who) : "Nobody twice", mt.b>1 ? (mt.who.length===1 ? `${mt.b}: ${mt.who[0].titles.map(r=>r.season).sort().join(", ")}` : `${mt.b} each`) : `${mt.who.length} different champions`],
    ["Most match wins", names(mw.who), mw.who.length===1 ? `${mw.who[0].w}\u2013${mw.who[0].l} in ${mw.who[0].editions.size} years` : `${mw.b} each`],
    going && ["Unbeaten here", going.name, `${going.n} wins in a row, last in ${going.to.season}`]]);
  const best=st.players.filter(p=>active(p.key) && p.w>=2).sort((a,b)=>b.w-a.w || a.l-b.l || a.name.localeCompare(b.name)).slice(0,10);
  const who=(k,h)=>({k:"n",h,render:r=>nameLinks(r.name, r.name.includes("/")&&dbl?"Doubles":"Singles")}), lastOf=k=>{ const x=H.last.get(k); return x ? `${x.r.season} ${x.label==="W"?"won":x.label}` : "\u2014"; };
  const grid=rkEl("div","recgrid evgrid");
  const champs=evCard("Recent champions", tableOf([{k:"y",h:"Season",render:r=>evBtn(r.season,()=>showEvent(r.event,r.season,disc))},{k:"w",h:"Champion"+(dbl?"s":""),render:r=>nameLinks(sideOf(fin(r),"winner"),disc)},{k:"l",h:"Beat",render:r=>{ const w=nameLinks(sideOf(fin(r),"loser"),disc); w.classList.add("dim"); const s=evScore(fin(r)); if(s) w.append(" "+s); return w; }}], held.slice(0,8)));
  champs.querySelector(".rh").appendChild(evBtn(`All ${held.length} years`, ()=>showTourney(t.id,disc), "")); grid.appendChild(champs);
  const bestCols=[{k:"n",h:"Player",render:r=>nameLinks(r.name,"Singles")},{k:"rk",h:"Now",cls:"num",render:r=>"#"+rank(r.key)},{k:"r",h:"W\u2013L",cls:"mono",render:r=>`${r.w}\u2013${r.l}`},{k:"b",h:"Best",render:r=>esc(evBest(r))},{k:"l",h:"Last here",cls:"evwide",render:r=>esc(lastOf(r.key))}];
  if(best.length) grid.appendChild(evCard("Best records here, players ranked now", evTable(bestCols, best)));
  const formRows=[...form].filter(([k,x])=>now.has(k) && x[0]+x[1]>=10).map(([k,x])=>({name:canonName(k), key:k, x, p:x[0]/(x[0]+x[1])})).sort((a,b)=>b.p-a.p || b.x[0]-a.x[0]).slice(0,10);
  if(formRows.length) grid.appendChild(evCard(`Best on ${sName} in the past year`, tableOf([{k:"n",h:"Player",render:r=>nameLinks(r.name,"Singles")},{k:"rk",h:"Now",cls:"num",render:r=>"#"+rank(r.key)},{k:"r",h:"W\u2013L",cls:"mono",render:r=>wl(r.x)},{k:"p",h:"Win rate",cls:"num",render:r=>Math.round(r.p*100)+"%"}], formRows), rkEl("p","rnote",`Main draws, Challengers included, from 10 matches${dbl?", with any partner":""}.`)));
  const mgr=new Map(); before.forEach(r=>{ const n=mgrName(r.cal.manager); if(n) mgr.set(n,[...(mgr.get(n)||[]),r.season]); });
  if(mgr.size){ const p=rkEl("p","evmgr"); [...mgr].sort((a,b)=>b[1].length-a[1].length).forEach(([n,y],i)=>{ if(i) p.append(", "); p.append(evBtn(n,()=>showManager(n)), ` (${y.sort().join(", ")})`); }); grid.appendChild(evCard("Who has run it", p)); }

  /* the entry list */
  const E=EVENT_UI.entry && EVENT_UI.entry.id===evStore() ? EVENT_UI.entry : (EVENT_UI.entry={id:evStore(), text:"", got:null, sort:"list"});
  if(!E.text && E.got===null) try{ E.text=localStorage.getItem(evStore())||""; }catch(e){}
  if(E.text && !E.got) E.got=readEntries(E.text);
  const rows=(E.got ? E.got.rows : []).filter(r=>r.disc===disc).map((r,i)=>{ const k=idOf(r.name,disc), h=(dbl?H.teams:H.players).get(k); return {...r, i:i+1, key:k, h, rk:dbl ? (()=>{ const x=r.name.split("/").map(p=>rank(keyOf(p))); return x.every(Boolean) ? x[0]+x[1] : null; })() : rank(k), f:form.get(k)}; });
  const sorted=E.sort==="here" ? rows.slice().sort((a,b)=>((b.h||{}).w||0)-((a.h||{}).w||0) || ((a.h||{}).l||0)-((b.h||{}).l||0) || a.i-b.i) : rows;
  const cols=[{k:"i",h:"#",cls:"num rk",render:r=>String(r.i)},{k:"n",h:dbl?"Team":"Player",render:r=>{ const w=r.fresh.length && !dbl ? rkEl("span","",r.name) : nameLinks(r.name,disc); if(r.tag) w.append(rkEl("span","dim"," "+r.tag)); return w; },csv:r=>r.name},{k:"rk",h:dbl?"Ranks added":"Now",cls:"num",render:r=>r.rk?(dbl?"":"#")+r.rk:'<span class="dim">NR</span>',csv:r=>r.rk||"NR"},
    {k:"h",h:dbl?"Here together":"Here",cls:"mono",render:r=>r.h?`${r.h.w}\u2013${r.h.l}`:'<span class="dim">new</span>',csv:r=>r.h?`${r.h.w}\u2013${r.h.l}`:"first time"},{k:"b",h:"Best here",render:r=>esc(evBest(r.h)||"\u2014"),csv:r=>evBest(r.h)},{k:"l",h:"Last here",cls:"evwide",render:r=>esc(lastOf(r.key)),csv:r=>lastOf(r.key)},{k:"f",h:`${SURFACE_NAME[c.surface]||"Surface"}, past year`,cls:"mono evwide",render:r=>wl(r.f),csv:r=>wl(r.f)}];
  const old=new Map(); held.forEach(r=>String(fin(r).winner).split(dbl?"/":"\u0000").forEach(p=>{ const k=keyOf(p.trim()); old.set(k,[...(old.get(k)||[]),r.season]); }));
  const inList=new Set(rows.flatMap(r=>dbl?r.name.split("/").map(keyOf):[r.key])), back=[...old].filter(([k])=>inList.has(k)), fresh=rows.filter(r=>!r.h).length;
  const facts=()=>[`${rows.length} ${dbl?"teams":"players"} entered`, back.length ? `former champions: ${back.map(([k,y])=>`${canonName(k)} (${y.sort().join(", ")})`).join(", ")}` : "no former champions", `${fresh} ${dbl?(fresh===1?"team hasn\u2019t":"teams haven\u2019t")+" played here together":(fresh===1?"plays":"play")+" the main draw here for the first time"}`];
  const box=evCard("The entry list"); box.classList.add("eventry");
  const ta=document.createElement("textarea"); ta.spellcheck=false; ta.value=E.text; ta.setAttribute("aria-label","The entry list"); ta.placeholder="1. Snowwy (CAN)\n2. Player (GBR)\n\u2026"; ta.style.height=rows.length?"90px":"150px";
  const go=evBtn("Look them up", ()=>{ E.text=ta.value; E.got=E.text.trim()?readEntries(E.text):null; try{ E.text.trim() ? localStorage.setItem(evStore(),E.text) : localStorage.removeItem(evStore()); }catch(e){} const n=E.got && !E.got.rows.some(r=>r.disc===disc) && E.got.rows[0]; if(n && n.disc!==disc){ EVENT_UI.disc=n.disc; setHash(eventHash()); } renderEvent(); }, "btn primary");
  const clear=evBtn("Clear", ()=>{ EVENT_UI.entry=null; try{ localStorage.removeItem(evStore()); }catch(e){} renderEvent(); }, "btn");
  box.append(rkEl("p","rnote","Paste the list from the tournament\u2019s thread, one player or team a line, to see everybody\u2019s record here. It stays in this browser."), ta, rkEl("div","evbtns",go,clear));
  if(E.got){
    const n=E.got.rows.filter(r=>r.disc!==disc).length;
    if(rows.length){
      box.append(rkEl("p","evfacts",facts().join("; ").replace(/^./,x=>x.toUpperCase())+"."));
      const s=rkEl("div","subnav evsort"); [["list","List order"],["here","Best record here"]].forEach(([v,l])=>{ const b=evBtn(l,()=>{ E.sort=v; renderEvent(); },""); b.setAttribute("aria-pressed",String(E.sort===v)); s.appendChild(b); }); box.append(s, evTable(cols, sorted));
      const unknown=rows.flatMap(r=>r.fresh); if(unknown.length) box.append(rkEl("p","rnote",`Not found on the site, so check the spelling: ${unknown.join(", ")}.`));
    } else if(n) box.append(rkEl("p","rnote",`The list has ${n} ${dbl?"players and no teams":"teams and no single players"}. Look under ${dbl?"Singles":"Doubles"}.`));
    if(E.got.missed.length) box.append(rkEl("p","rnote",`Couldn\u2019t read: ${E.got.missed.slice(0,8).join(" | ")}${E.got.missed.length>8?` and ${E.got.missed.length-8} more`:""}`));
  }
  mount.appendChild(rows.length ? box : grid); mount.appendChild(rows.length ? grid : box);

  const post=()=>{ const o=[[bb(`${event} ${season} \u2013 ${disc.toLowerCase()} preview`), [fmtDate(c.date||""), c.country, SURFACE_NAME[c.surface], c.manager?"Manager: "+mgrName(c.manager):""].filter(Boolean).join(" | ")].join("\n")], line=(h,l)=>{ if(l.length) o.push([bb(h),...l].join("\n")); };
    if(rows.length) line("Entries", facts().map(x=>x.replace(/^./,y=>y.toUpperCase())));
    line("Recent champions", held.slice(0,8).map(r=>`${r.season}: ${sideOf(fin(r),"winner")} d. ${sideOf(fin(r),"loser")} ${evScore(fin(r))}`.trim()));
    const l=rows.length ? rows.filter(r=>r.h && r.h.w).sort((a,b)=>b.h.w-a.h.w || a.h.l-b.h.l).slice(0,12).map(r=>({name:r.name,w:r.h.w,l:r.h.l,b:evBest(r.h)})) : best.map(p=>({name:p.name,w:p.w,l:p.l,b:evBest(p)}));
    line(rows.length ? "Best records here among the entries" : "Best records here, players ranked now", l.map((x,i)=>`${i+1}. ${x.name} ${x.w}\u2013${x.l} (${x.b})`));
    const f=rows.length ? rows.filter(r=>r.f && r.f[0]+r.f[1]>=(dbl?5:10)).map(r=>({name:r.name,x:r.f})).filter(r=>r.x[0]>r.x[1]).sort((a,b)=>b.x[0]/(b.x[0]+b.x[1])-a.x[0]/(a.x[0]+a.x[1])).slice(0,8) : formRows.slice(0,8); line(`Best on ${sName} in the past year`, f.map((x,i)=>`${i+1}. ${x.name} ${wl(x.x)}`));
    return o.concat(siteLink(eventHash())).join("\n\n"); };
  tools.append(mtfButton(post), pictureButton(()=>({title:`${event} ${season} preview`, file:[event,season,disc,"preview"], make:()=>rows.length ? tablePicture(`${event} ${season} \u00b7 ${disc.toLowerCase()}`, "The entries and their record here", `${fmtDate(c.date||"")} \u00b7 ${facts()[0]}`, tableOf(cols, sorted.slice(0,32)).querySelector("table")) : tablePicture(`${event} ${season} \u00b7 ${disc.toLowerCase()}`, "Best records here", "Players ranked now", tableOf(bestCols, best).querySelector("table"))})));
  if(rows.length) tools.append(evBtn("Download CSV", ()=>downloadCsv(cols, sorted, recSlug(`${event} ${season} ${disc} entries`)+".csv"), "btn sm"));
}

/* ---------- the page ---------- */
const EV_CSV = [["Round",m=>m.round],["Winner seed",m=>m.winnerSeed],["Winner",m=>sideOf(m,"winner")],["Winner country",m=>m.winnerCountry],["Winner rank",m=>evRank(m,"winner")||""],["Score",m=>evScore(m)?`${m.winnerScore}-${m.loserScore}`:""],["SRs",m=>m.winnerSC||m.loserSC?`${m.winnerSC}-${m.loserSC}`:""],
  ["Loser seed",m=>m.loserSeed],["Loser",m=>isByeSide(m.loser)?"Bye":sideOf(m,"loser")],["Loser country",m=>m.loserCountry],["Loser rank",m=>evRank(m,"loser")||""]].map(([h,csv])=>({k:h,h,csv}));
function renderEvent(){
  if(!viewOn("v-event")) return;
  const mount=$("eventMount"); if(!mount) return;
  recCss(); tabCss(); seasonCss(); eventCss(); mount.innerHTML=""; mount.classList.toggle("typage", !!EVENT_UI.tourney);
  if(EVENT_UI.tourney){ renderTourney(mount); return; }
  const u=EVENT_UI, {event, season}=u, empty=(a,b)=>{ const d=rkEl("div","empty",rkEl("strong","",a)); d.append(b); mount.appendChild(d); return d; };
  if(!event){ empty("No tournament chosen","Pick one from the Calendar."); return; }
  if(u.lost && !(LOADING && !CALENDAR.length)){
    eventTop(mount, null, null); mount.querySelector(".evname").textContent=event+(season?" "+season:"");
    if(u.lost==="name"){ empty(`No tournament called ${event}`,"Check the spelling, or ").append(evBtn("pick one from the calendar",()=>openView("calendar")),"."); return; }
    const t=tourneys().get(u.id), d=empty(`${event} wasn\u2019t held in ${season}`,"It was held in "); (t?t.rows.filter(r=>!toCome(r.cal)):[]).forEach((r,i)=>{ if(i) d.append(", "); d.append(evBtn(r.season,()=>showEvent(r.event,r.season))); }); d.append("."); return;
  }
  eventAddress();
  const c=calFor(event, season), t=c ? tourneyOf(event, season) : null, team=isTeamEvent(event), ex=isExhibition(event);
  const ms=MATCHES.filter(m=>m.event===event && (!season || m.season===season));
  eventTop(mount, c, t);
  if(!ms.length){
    if(evLoading(season)){ rkNote(mount, `Loading the ${season} results\u2026`); return; }
    if(c && !team && !ex){ eventPreview(mount, c, t); return; }
    empty("No results yet", c && toCome(c) ? "It hasn\u2019t been played." : "Its results aren\u2019t on the site."); return;
  }

  /* a qualifying stage that is a round robin (year-end Finals) is shown above the knockout */
  const rrQual={};
  if(season && !team) ["Singles","Doubles"].forEach(d=>{ const q=ms.filter(m=>m.disc===d && m.stage==="Qualifying");
    if(ms.some(m=>m.disc===d && m.stage==="Main") && isRoundRobinQual(q)) rrQual[d]=q; });
  const real=ms.filter(m=>!m.isBye);
  if(team){
    const cup=teamTitles().find(x=>x.event===event && x.season===season);
    evTiles(mount,[[`Champions${cup&&cup.team?" \u2014 "+cup.team:""}`, cup?cup.players.join(", "):"\u2014", cup?"beat "+(cup.beatTeam?cup.beatTeam+": ":"")+cup.beat.join(", ")+" "+cup.score:""],
      ["Matches", real.length.toLocaleString(), real.filter(m=>m.stage!=="Main").length+" in the groups", true]]);
  } else {
    const sides=d=>new Set(ms.filter(m=>m.disc===d).flatMap(m=>[m.winner,m.loser]).filter(s=>!isByeSide(s)).map(s=>idOf(s,d))).size, a=sides("Singles"), b=sides("Doubles"), q=real.filter(m=>m.stage==="Qualifying").length;
    evTiles(mount,[...["Singles","Doubles"].map(d=>{ const f=real.find(m=>m.disc===d && m.stage==="Main" && m.round==="F"); if(!f && ex) return null; const s=f?evScore(f):"";
        return [`${d} champion${d==="Doubles"?"s":""}${ex?" (exhibition)":""}`, f?sideOf(f,"winner"):"\u2014", f?`beat ${sideOf(f,"loser")}${s?" "+s:""}`:"no final on the site"]; }),
      ["Entries", [a?`${a} players`:"", b?`${b} teams`:""].filter(Boolean).join(", "), /Finals$/.test(event) ? "in the groups" : "qualifying included", true],
      ["Matches", real.length.toLocaleString(), !q ? "main draws" : /Finals$/.test(event) ? q+" in the round robin" : q+" in qualifying", true]]);
  }
  const csv=(rows,part)=>evBtn("Download CSV", ()=>downloadCsv(EV_CSV, rows, recSlug(`${event} ${season} ${part}`)+".csv"), "btn sm");
  const tg=team && season ? teamGroupsFor(event, season) : null;
  const tools=rkEl("div","ttools");
  if(team && tg){ u.disc="Singles"; u.stage="Main"; eventAddress(); tools.append(evLinkButton(eventHash), mtfButton(()=>mtfEvent(event, season, "", ms)), csv(ms,"")); mount.appendChild(tools); teamEventView(mount, ms, tg); eventYears(mount, event, season); return; }

  /* which draw to show */
  const combos=[["Singles","Main"],["Doubles","Main"],["Singles","Qualifying"],["Doubles","Qualifying"]]
    .filter(([d,s])=>ms.some(m=>m.disc===d && m.stage===s))
    .filter(([d,s])=>!(s==="Qualifying" && rrQual[d]));
  if(!combos.some(([d,s])=>d===u.disc && s===u.stage) && combos.length){ [u.disc, u.stage]=combos.find(x=>x[0]===u.disc)||combos[0]; eventAddress(); }
  const head=rkEl("div","rectop evtop"), nav=rkEl("div","subnav");
  combos.forEach(([d,s])=>{ const b=evBtn(s==="Main" ? d : `${d} qualifying`, ()=>{ u.disc=d; u.stage=s; u.round=""; setHash(eventHash()); renderEvent(); }, ""); b.setAttribute("aria-pressed", String(d===u.disc && s===u.stage)); nav.appendChild(b); });
  head.append(nav, tools); mount.appendChild(head); evShowOn(nav);

  const disc=u.disc, shown=ms.filter(m=>m.disc===disc && m.stage===u.stage), noDraw=team || (playsTwice(shown) && shown.filter(m=>m.round==="F" && !m.isBye).length<=1);
  const rrToo=u.stage==="Main" ? rrQual[disc] : null, part=disc.toLowerCase()+(u.stage==="Qualifying"?" qualifying":"");
  tools.append(evLinkButton(eventHash), mtfButton(()=>mtfEvent(event, season, team?"":part, team?ms:shown, rrToo)));
  if(!noDraw) tools.append(pictureButton(()=>{ const cuts=drawCuts(shown), big=shown.some(m=>/^R(64|128|256|512)$/.test(m.round) && m.stage==="Main");
    return {title:`${event} ${season}, ${part}`, file:[event,season,part], cuts, cut:big && cuts.some(x=>x[1]==="R16") ? "R16" : "", make:cut=>drawPicture(event, season, shown, rrToo, cut)}; }));
  tools.append(csv(rrToo ? shown.concat(rrToo) : shown, part));
  if(noDraw){
    mount.appendChild(roundList(shown));
    rkNote(mount, team
      ? "A team event: each tie is two singles matches and a doubles, so this is a list of results rather than a draw. The country that wins the final tie takes the cup, and everyone who played the final for it gets a team title (kept apart from singles and doubles titles). The group matches are under qualifying."
      : "Players meet more than once a round here, so this is a round robin or team event rather than a knockout draw.");
    if(team) eventYears(mount, event, season);
    return;
  }
  if(rrToo) mount.appendChild(rrIndividualView(rrToo, disc));
  const phone=EV_PHONE.matches && shown.length>3;
  mount.appendChild(phone ? drawRounds(shown) : drawSheet(shown, `${event}${season?" "+season:""}`, mount.clientWidth));
  const blank=shown.some(m=>!m.isBye && m.method!=="dead match" && !isByeSide(m.loser) && !seasonScore(m));
  const say=[ex ? "An exhibition: its matches only count under \u201cAll events\u201d and the final isn\u2019t a title." : "", blank ? "No score is shown where it isn\u2019t known (saved as 1\u20130)." : "",
    phone ? "" : "Point at a name to follow that player through the draw. Which line of a first-round pair each player was on isn\u2019t kept, so seeds are placed by convention and otherwise the winner is on top."].filter(Boolean).join(" ");
  if(say) rkNote(mount, say).style.margin="10px 0 0";
  if(u.stage!=="Main") return;
  const story=eventStory(event, season, disc, ms, t), cards=[championRun(event, season, disc, ms, t), story.length ? evCard("Highlights", evStoryNode(story, disc)) : null, pointsCard(event, season, disc), ex ? null : yearsCard(t, event, season, disc)].filter(Boolean);
  if(cards.length){ const g=rkEl("div","recgrid evgrid"); g.append(...cards); mount.appendChild(g); }
}
function eventCss(){
  if($("eventCss")) return;
  const st=document.createElement("style"); st.id="eventCss";
  st.textContent=`
.evnav{display:flex;flex-wrap:wrap;gap:8px;margin:0 0 14px}
.evname{margin:0 0 2px !important;display:flex;flex-wrap:wrap;align-items:baseline;gap:4px 12px}
.evkind{font-family:"IBM Plex Mono",monospace;font-size:10.5px;font-weight:500;letter-spacing:.08em;color:var(--ball2);text-transform:uppercase}
.evsub{margin:0 0 4px !important;max-width:none}
.evweek{margin:0 0 14px;font-size:12.5px;color:var(--slate)}
.evstate{margin:4px 0 14px;font-size:15px}
.evtiles{margin:12px 0 16px}
.evtiles .note{overflow-wrap:anywhere}
.evtop{margin:0 0 12px;align-items:center}
.evtop .subnav{flex-wrap:wrap}
.evgrid{margin-top:30px}
.evgrid td{white-space:normal;overflow-wrap:anywhere}
.evgrid td.mono,.evgrid td.num,.evgrid td.rnd{white-space:nowrap}
.evrun{margin:8px 0 4px !important;font-size:13px !important}
.evmgr{margin:8px 0;font-size:13.5px;line-height:1.7}
.eventry{margin-top:30px}
.eventry textarea{width:100%;margin:8px 0 10px}
.evbtns{display:flex;gap:8px;margin:0 0 14px}
.evfacts{margin:0 0 12px;line-height:1.5}
.evsort{margin:0 0 6px}
.evrounds{display:flex;gap:6px;overflow-x:auto;scrollbar-width:none;margin:0 0 6px;padding-bottom:2px}
.evrounds::-webkit-scrollbar{display:none}
.evrounds button{flex:none;background:none;border:1px solid var(--rule-strong);color:var(--slate);padding:9px 12px;font-family:"IBM Plex Mono",monospace;font-size:11px;letter-spacing:.05em;text-transform:uppercase;white-space:nowrap}
.evrounds button[aria-pressed=true]{color:var(--ball);border-color:var(--ball)}
.evround{margin:16px 0 4px;font-family:"Barlow Condensed",sans-serif;font-weight:600;font-size:17px;text-transform:uppercase;letter-spacing:.03em}
.evm{border-top:1px solid var(--rule);padding:8px 0}
.evw,.evl{display:flex;justify-content:space-between;gap:12px;line-height:1.55}
.evl,.evl .linkish{color:var(--slate)}
.evw{font-weight:600}
.evn{display:flex}
.evn{min-width:0;overflow-wrap:anywhere}
.evn .linkish{border-bottom-color:transparent}
.evn i{display:inline-block;flex:none;width:24px;margin-right:4px;line-height:2;font-style:normal;font-weight:400;font-family:"IBM Plex Mono",monospace;font-size:11px;color:var(--ball2)}
.evs{font-family:"IBM Plex Mono",monospace;font-size:14px}
.evx,.evbyes{font-size:12px;color:var(--slate)}
.evx{text-align:right}
.evbyes{margin:8px 0 0;line-height:1.6}
.evthru{color:var(--ball2);font-size:11px;margin-left:6px;white-space:nowrap}
.ty2{display:block;font-size:12.5px;color:var(--slate);margin-top:2px}
.ty2 .linkish{color:var(--slate);border-bottom-color:transparent}
@media(max-width:700px){
  .evwide{display:none !important}
  .evnav{margin-bottom:10px}
  .evtiles{margin:10px 0 12px}
  .evtiles .v{font-size:17px !important}
  .evtop{gap:10px}
  .evtop .subnav{flex-wrap:nowrap;overflow-x:auto;max-width:100%;scrollbar-width:none}
  .evtop .subnav button{flex:none}
  .evgrid td,.evgrid th,.eventry td,.eventry th,.typage td,.typage th{padding-left:0;padding-right:10px}
  .evgrid td:last-child,.eventry td:last-child,.typage td:last-child{padding-right:0}
  .eventry td{white-space:normal;overflow-wrap:anywhere}
  .eventry td.num,.eventry td.mono{white-space:nowrap}
  #eventMount .rrgrid>div{min-width:0}
  #eventMount .rrgrid td{white-space:normal;overflow-wrap:anywhere}
  #eventMount .rrgrid td.num{white-space:nowrap}
  .evthru{display:block;margin:2px 0 0}
  .dfoot>div{max-width:100%}
  .dfoot ol{column-gap:14px}
  .dfoot li>span{white-space:normal}
  .dfoot li .linkish{text-align:left}
  .dfoot li{white-space:normal;overflow-wrap:anywhere;line-height:1.45;margin-bottom:5px}
  .typage td{white-space:normal;overflow-wrap:anywhere;vertical-align:top}
  .typage td.num,.typage td.mono{white-space:nowrap}
}`;
  document.head.appendChild(st);
}

/* ------------------------------------------------------------------
   COPY FOR MTF
   A draw, a tournament's history or a records table as a forum post:
   plain lines, with BBCode bold on the headings. It copies what the page
   is showing (singles or doubles, top 10 or top 25) and ends with a link.
   ------------------------------------------------------------------ */
const bb = t => `[B]${t}[/B]`;
/* the public page, also from the desk; characters a forum might drop from the
   end of a link are written as codes */
const siteLink = h => (/^https?:$/.test(location.protocol)
    ? location.origin+location.pathname.replace(/[^\/]*$/,"") : "https://polanskyfan.github.io/tt-stats/")
  + "#" + h.replace(/['()*!]/g, c=>"%"+c.charCodeAt(0).toString(16).toUpperCase());
const postDate = d => d ? new Date(d+"T12:00:00").toLocaleDateString("en-US",{year:"numeric",month:"long",day:"numeric"}) : "";

function copyText(text){
  const old=()=>new Promise((ok,no)=>{
    const t=document.createElement("textarea"); t.value=text; t.setAttribute("readonly","");
    t.style.cssText="position:fixed;top:0;left:0;opacity:0"; document.body.appendChild(t);
    t.select(); t.setSelectionRange(0,text.length);
    let done=false; try{ done=document.execCommand("copy"); }catch(e){}
    t.remove(); done ? ok() : no();
  });
  return navigator.clipboard && window.isSecureContext ? navigator.clipboard.writeText(text).catch(old) : old();
}
function mtfButton(build, label, cls){
  const b=document.createElement("button"); b.type="button"; b.className=cls===undefined?"btn sm":cls;
  const say=label||"Copy for MTF"; b.textContent=say;
  b.title="Copy this as a forum post";
  b.addEventListener("click",()=>{
    copyText(build()).then(()=>{ b.textContent="Copied"; }, ()=>{ b.textContent="Couldn\u2019t copy"; })
      .then(()=>setTimeout(()=>{ b.textContent=say; },1800));
  });
  return b;
}

function mtfMatch(m){
  const side=s=>{ const seed=String(m[s+"Seed"]||"").trim(), c=String(m[s+"Country"]||"").trim();
    return (seed?`(${seed}) `:"")+mNames(m,s)+(c && c!=="/"?` (${c})`:""); };        // names and countries in the same order
  return `${side("winner")} d. ${side("loser")}${seasonScore(m) ? " "+seasonScore(m) : ""}`;
}
/* the final first, as results are posted */
function mtfRounds(rows){
  const played=rows.filter(m=>!m.isBye);
  return [...new Set(played.map(m=>m.round))]
    .sort((x,y)=>DRAW_ORDER.indexOf(y)-DRAW_ORDER.indexOf(x))
    .map(r=>[bb(ROUND_LABEL[r]||r), ...played.filter(m=>m.round===r).map(mtfMatch)].join("\n"));
}
/* rr: a round robin played before the knockout */
function mtfEvent(event, season, what, rows, rr){
  const c=calFor(event, season), out=[];
  out.push([bb(`${event} ${season}${what?" \u2013 "+what:""}`),
    c ? [postDate(c.date), c.country, SURFACE_NAME[c.surface], c.manager?"Manager: "+mgrName(c.manager):""].filter(Boolean).join(" | ") : ""]
    .filter(Boolean).join("\n"));
  const cup=isTeamEvent(event) ? teamTitles().find(t=>t.event===event && t.season===String(season)) : null;
  if(cup) out.push(`${bb("Champions")}\n${teamTitleText(cup)}`);
  if(isTeamEvent(event)){
    const ko=rows.filter(m=>m.stage==="Main"), g=rows.filter(m=>m.stage!=="Main" && !m.isBye);
    out.push(...mtfRounds(ko));
    if(g.length) out.push([bb("Group matches"), ...g.map(mtfMatch)].join("\n"));
  } else out.push(...mtfRounds(rows));
  if(rr){
    const disc=rr[0].disc, groups=rrGroups(rr, disc);
    groups.forEach((g,i)=>out.push([bb(groups.length>1?`Round robin, group ${i+1}`:"Round robin"),
      rrStandings(g,disc).map(r=>`${disc==="Doubles"?canonTeam(r.raw):canonName(r.raw)} ${r.w}\u2013${r.l}`).join(", "),
      ...g.filter(m=>!m.isBye).map(mtfMatch)].join("\n")));
  }
  out.push(siteLink(EVENT_UI.event===event && EVENT_UI.season===String(season) ? eventHash() : `event/${enc(event)}/${enc(season)}`));
  return out.join("\n\n");
}

function mtfTourney(t, disc){
  const today=todayISO(), past=t.rows.filter(r=>(r.cal.date||"")<=today), out=[];
  const yrs=[...new Set(past.map(r=>r.season))].sort(), dbl=disc==="Doubles";
  const surf=[...new Set(past.map(r=>r.cal.surface))].filter(Boolean).map(x=>SURFACE_NAME[x]||x);
  const span=yrs.length>1?`${yrs[0]}\u2013${yrs[yrs.length-1]}`:yrs[0]||"";
  const team=isTeamEvent(t.rows[0].event);
  out.push(`${bb(`${t.id} \u2013 ${team?"":disc.toLowerCase()+" "}history`)}\nHeld ${past.length===1?"once":past.length+" times"}, ${span}. ${surf.join(", ")}.`);
  const list=(head,lines)=>{ if(lines.length) out.push([bb(head), ...lines].join("\n")); };
  if(team){
    const cups=new Map(teamTitles().map(x=>[x.event+"|"+x.season,x]));
    list("Champions", past.map(r=>{ const x=cups.get(r.event+"|"+r.season);
      return `${r.season}: ${x ? teamTitleText(x)+(x.beatTeam||x.beat.length?` d. ${x.beatTeam||x.beat.join(", ")} ${x.score}`:"") : "not on the site"}`; }));
  } else {
    const st=tourneyStats(t, disc), multi=t.id==="Canada" || t.id==="Olympics";
    list("Champions", past.map(r=>{ const m=st.finals.get(r.event+"|"+r.season);
      return `${r.season}${multi?" ("+r.cal.name.replace(/ \d+$/,"")+")":""}: ${m ? `${sideOf(m,"winner")} d. ${sideOf(m,"loser")} ${seasonScore(m)}`.trim() : "not on the site"}`; }));
    const years=x=>x.map(r=>r.season).sort().join(", ");
    const titles=(head,l)=>list(head, l.filter(x=>x.titles.length>1)
      .sort((a,b)=>b.titles.length-a.titles.length || b.lost.length-a.lost.length || b.w-a.w || a.name.localeCompare(b.name))
      .slice(0,10).map(x=>`${x.name}: ${x.titles.length} (${years(x.titles)})`));
    if(dbl) titles("Most titles, teams", st.teams);
    titles(dbl?"Most titles, players":"Most titles", st.players);
    list(dbl?"Most match wins, players":"Most match wins", st.players.slice().sort((a,b)=>b.w-a.w || a.l-b.l || a.name.localeCompare(b.name))
      .slice(0,10).map((x,i)=>`${i+1}. ${x.name} ${x.w}\u2013${x.l}`));
    list("Longest winning runs", st.runs.slice(0,5).map(r=>`${r.name}: ${r.n} (${r.from.season===r.to.season?r.to.season:r.from.season+"\u2013"+r.to.season})`));
  }
  const by=new Map(); past.forEach(r=>{ const n=mgrName(r.cal.manager); if(n) by.set(n,(by.get(n)||0)+1); });
  if(by.size) out.push(`${bb("Managers")}\n${[...by].sort((a,b)=>b[1]-a[1] || a[0].localeCompare(b[0])).map(([n,k])=>k>1?`${n} (${k})`:n).join(", ")}`);
  out.push(siteLink(`tournament/${enc(t.id)}${dbl?"/Doubles":""}`));
  return out.join("\n\n");
}

/* A records table: "1. Name: 29", or "1. Name: Tournaments 29 | Titles 31".
   A from–to column needs no label, and some tables bring their own "#". */
function mtfTable(title, cols, rows, link){
  const text=(c,r)=>{ const v=c.csv?c.csv(r):r[c.k]; return v===""||v==null ? "\u2014" : String(v); };
  const rk=cols.find(c=>c.k==="_rk" || c.h==="#"), rest=cols.filter(c=>c!==rk);
  const own=rk && rk.k!=="_rk";                       // one name per column, none of them the row's own
  const part=(c,r)=>/^from/i.test(c.h) ? text(c,r) : own ? `${c.h}: ${text(c,r)}` : `${c.h} ${text(c,r)}`;
  const lines=rows.map(r=>{
    const place=rk ? text(rk,r)+". " : "";
    if(own) return place+rest.map(c=>part(c,r)).join(" | ");
    const [first,...more]=rest;
    return place+text(first,r)+(more.length ? ": "+(more.length===1 ? text(more[0],r) : more.map(c=>part(c,r)).join(" | ")) : "");
  });
  return [[bb(title), ...lines].join("\n"), link].join("\n\n");
}

/* ------------------------------------------------------------------
   PICTURES TO SHARE
   A player's card, a draw or a records table as a PNG, drawn here in the
   browser from what the page is showing. Each is painted twice: the first
   pass finds out which letters are needed, so the site's own fonts can be
   fetched for them (Cyrillic and accents come in separate font files).
   ------------------------------------------------------------------ */
const PIC = {court:"#0B1620", panel:"#12222E", line:"#E8EFEA", ball:"#DDF247", ball2:"#5FD3E8", slate:"#8FA7B4",
  rule:"rgba(232,239,234,.12)", rule2:"rgba(232,239,234,.28)", pad:56, wide:1200,
  head:(px,w)=>`${w||700} ${px}px "Barlow Condensed", "Arial Narrow", sans-serif`,
  mono:(px,w)=>`${w||500} ${px}px "IBM Plex Mono", monospace`,
  sans:(px,w)=>`${w||400} ${px}px "IBM Plex Sans", system-ui, sans-serif`};
/* iPhones refuse a canvas over about 16.7 million pixels */
const PIC_MAX_AREA = 15e6, PIC_MAX_SIDE = 8000;
let PIC_LETTERS = null;                     // font -> the letters asked for in it
const PIC_RULER = document.createElement("canvas").getContext("2d");

function picSet(c, font, spacing){ c.font=font; if("letterSpacing" in c) c.letterSpacing=(spacing||0)+"px"; }
function picWidth(text, font, spacing){ picSet(PIC_RULER, font, spacing); return PIC_RULER.measureText(String(text)).width; }
/* a line of text cut to fit, with an ellipsis */
function picFit(text, font, max, spacing){
  text=String(text);
  if(!max || picWidth(text,font,spacing)<=max) return text;
  const ch=[...text];
  while(ch.length>1 && picWidth(ch.join("").trimEnd()+"\u2026",font,spacing)>max) ch.pop();
  return ch.join("").trimEnd()+"\u2026";
}
/* o: font, color, align, max, spacing. y is the baseline. Returns the width. */
function picText(c, text, x, y, o){
  text=picFit(text, o.font, o.max, o.spacing);
  if(PIC_LETTERS) PIC_LETTERS.set(o.font, (PIC_LETTERS.get(o.font)||"")+text);
  picSet(c, o.font, o.spacing);
  c.fillStyle=o.color||PIC.line; c.textAlign=o.align||"left"; c.textBaseline="alphabetic";
  c.fillText(text, x, y);
  return c.measureText(text).width;
}
/* words onto lines no wider than max; past the last line allowed, an ellipsis */
function picWrap(text, font, max, lines){
  const out=[]; let cur="";
  String(text).split(/\s+/).filter(Boolean).forEach(w=>{
    const t=cur?cur+" "+w:w;
    if(cur && picWidth(t,font)>max){ out.push(cur); cur=w; } else cur=t;
  });
  if(cur) out.push(cur);
  if(lines && out.length>lines) out.splice(lines-1, out.length, out.slice(lines-1).join(" "));
  return out.map(l=>picFit(l, font, max));
}
/* the size a heading fits its width at */
function picSize(text, make, from, to, max){ let px=from; while(px>to && picWidth(text, make(px))>max) px-=2; return px; }
function picLine(c, x1, y1, x2, y2, color, w){ c.fillStyle=color; c.fillRect(x1, y1, Math.max(w||2, x2-x1), Math.max(w||2, y2-y1)); }

/* The frame every picture shares: the background, a heading, and a foot
   with the site's address and the day it was made. body(c, top, inner) draws
   and is given its height beforehand. */
function picSheet(o){
  const P=PIC.pad, inner=Math.max(PIC.wide, o.width||0)-2*P, W=inner+2*P;
  const name=o.title.toUpperCase(), room=inner-(o.side||0), px=picSize(name, PIC.head, o.titleSize||96, 52, room);
  const lines=picWidth(name, PIC.head(px))>room ? picWrap(name, PIC.head(px), room, 2) : [name];
  const subs=o.sub ? picWrap(o.sub, PIC.sans(29), inner, 3) : [];
  const top=P+30 + 14+lines.length*px*0.98 + (subs.length ? 14+subs.length*40 : 0) + 30;
  const H=Math.ceil(top+o.height+44+30+P-8);
  const s=Math.min(1, Math.sqrt(PIC_MAX_AREA/(W*H)), PIC_MAX_SIDE/H, PIC_MAX_SIDE/W);
  const cv=document.createElement("canvas"); cv.width=Math.round(W*s); cv.height=Math.round(H*s);
  const c=cv.getContext("2d"); c.scale(s,s);
  c.fillStyle=PIC.court; c.fillRect(0,0,W+1,H+1);
  c.fillStyle=PIC.ball; c.fillRect(0,0,W+1,10);
  picText(c, o.eyebrow.toUpperCase(), P, P+26, {font:PIC.mono(24), color:PIC.slate, spacing:3, max:room});
  let y=P+30+14;
  lines.forEach(l=>{ y+=px*0.98; picText(c, l, P, y-px*0.12, {font:PIC.head(px), max:room}); });
  if(o.beside) o.beside(c, P, inner, y-px*0.12);
  if(subs.length){ y+=14; subs.forEach(l=>{ y+=40; picText(c, l, P, y-10, {font:PIC.sans(29), color:PIC.slate}); }); }
  o.body(c, P, top, inner);
  const fy=H-P+8;
  picLine(c, P, fy-52, P+inner, fy-52, PIC.rule2);
  const n=picText(c, "TENNIS ", P, fy-6, {font:PIC.head(34)});
  picText(c, "TIPPING", P+n, fy-6, {font:PIC.head(34), color:PIC.ball});
  picText(c, "polanskyfan.github.io/tt-stats  \u00b7  "+postDate(todayISO()), P+inner, fy-8, {font:PIC.mono(23,400), color:PIC.slate, align:"right"});
  return cv;
}
async function picPaint(make){
  PIC_LETTERS=new Map();
  let cv, want;
  try{ cv=make(); want=PIC_LETTERS; } finally{ PIC_LETTERS=null; }
  if(document.fonts && document.fonts.load){
    const wait=[...want].map(([f,t])=>document.fonts.load(f, [...new Set(t)].join("")).catch(()=>{}));
    await Promise.race([Promise.all(wait), new Promise(ok=>setTimeout(ok,4000))]);
    cv=make();
  }
  return cv;
}

/* ---- a player's card ---- */
/* the headline figures come from the page itself, so the two always agree */
const PIC_TILES = ["Record","Win rate","Titles","Career high","Ranking","season","Longest run","Best win","Picks vs average",
  "Awards","Finals lost","Semis lost","Team titles"];
const PIC_WORTH = {F:.6, SF:.36, QF:.18, R16:.09, R32:.045};
function picBest(name, disc, ms){
  const ix=tlIndex(), by=new Map();
  ms.forEach(m=>{ if(m.stage!=="Main" || allOnly(m.event)) return;
    const k=m.event+"|"+m.season; if(!by.has(k)) by.set(k,[]); by.get(k).push(m); });
  return [...by].map(([k,list])=>{
    const m0=list[0], yef=(ix.yef.get(m0.season)||new Set()).has(m0.event), tier=eventWorth(m0.event, m0.season);
    const r=tlResult(list, name, ix, k+"|"+disc, yef);
    return {event:m0.event, season:m0.season, date:(calFor(m0.event,m0.season)||{}).date||"", label:r.label, m:r.m,
      worth:tier*(r.label==="W" ? 1 : PIC_WORTH[r.label]||.01)};
  }).sort((a,b)=>b.worth-a.worth || String(b.season).localeCompare(String(a.season)) || b.date.localeCompare(a.date)).slice(0,6);
}
function playerPicture(name, disc, ms, cards, hist){
  const yrs=[...new Set(ms.map(m=>m.season))].filter(s=>/^\d{4}$/.test(s)).sort(), last=seasonRows(name, disc)[0];
  const have=new Map(cards.map(c=>[c[0],c]));
  if(last && /^\d{4}$/.test(last.season)) have.set("season", [last.season+" season", `${last.w}\u2013${last.l}`,
    last.titles ? `${last.titles} ${last.titles===1?"title":"titles"} from ${last.events} ${last.events===1?"tournament":"tournaments"}`
      : `${last.events} ${last.events===1?"tournament":"tournaments"}`]);
  const run=longestStreak(name, disc), bw=bestWin(name, disc), t=have.get("Titles");
  if(t && t[2]) have.set("Titles", [t[0], t[1], "latest: "+t[2]]);
  if(have.has("Longest run") && run.from) have.set("Longest run", ["Longest run", run.length+" wins",
    `${run.from.event}${run.from.season!==run.to.season?" "+run.from.season:""} to ${run.to.event} ${run.to.season}`]);
  if(bw) have.set("Best win", ["Best win", "#"+bw.rank, `${bw.over}, ${bw.event} ${bw.season}`]);
  if(have.has("Picks vs average")) have.set("Picks vs average", ["Picks vs average", have.get("Picks vs average")[1], "right picks against the rest of the round"]);
  let tiles=PIC_TILES.filter(k=>have.has(k)).map(k=>have.get(k)).slice(0,9);
  tiles=tiles.slice(0, tiles.length-tiles.length%3);
  const best=picBest(name, disc, ms), ctry=canonCountry(name);
  const graph=hist.length>1 && hist.every(h=>h.date), TH=190, dbl=disc==="Doubles", RH=dbl?88:58, GH=290;
  const rowsOf=Math.ceil(tiles.length/3);
  const height=rowsOf*TH + (graph?70+GH:0) + (best.length?74+best.length*RH:0);
  const RES={W:"Won", F:"Final", SF:"Semifinal", QF:"Quarterfinal", RR:"Round robin"};
  return picSheet({
    eyebrow:`${disc} \u00b7 ${yrs.length>1?yrs[0]+"\u2013"+yrs[yrs.length-1]:yrs[0]||""}`, title:name, titleSize:132, side:ctry?130:0, height,
    beside:(c,x,w,y)=>{ if(ctry) picText(c, ctry, x+w, y, {font:PIC.mono(44), color:PIC.slate, align:"right"}); },
    body:(c,x,top,w)=>{
      let y=top;
      const tw=w/3;
      tiles.forEach(([k,v,note],i)=>{
        const tx=x+(i%3)*tw, ty=y+Math.floor(i/3)*TH;
        c.fillStyle=PIC.panel; c.fillRect(tx, ty, tw-3, TH-3);
        picText(c, k.toUpperCase(), tx+22, ty+40, {font:PIC.mono(21), color:PIC.slate, spacing:1.5, max:tw-40});
        picText(c, v, tx+22, ty+105, {font:PIC.head(picSize(v, PIC.head, 70, 36, tw-44)), color:k==="Titles"&&v!=="0"?PIC.ball:PIC.line, max:tw-40});
        picWrap(note||"", PIC.sans(23), tw-40, 2).forEach((l,j)=>picText(c, l, tx+22, ty+138+j*29, {font:PIC.sans(23), color:PIC.slate}));
      });
      y+=rowsOf*TH;
      const headline=t=>{ picText(c, t.toUpperCase(), x, y+58, {font:PIC.head(38,600)}); y+=70; };
      if(graph){ headline("Ranking"); picRanking(c, x, y, w, GH, hist); y+=GH; }
      if(best.length){
        headline("Best results");
        picLine(c, x, y, x+w, y, PIC.rule2); y+=4;
        best.forEach((b,i)=>{
          const by=y+i*RH+39, won=b.label==="W";
          picText(c, b.season, x, by, {font:PIC.mono(27), color:PIC.slate});
          picText(c, b.event, x+110, by, {font:PIC.sans(31,won?600:400), color:won?PIC.ball:PIC.line, max:dbl?700:410});
          picText(c, RES[b.label]||ROUND_LABEL[b.label]||b.label, x+w, by, {font:PIC.sans(29), color:won?PIC.ball:PIC.slate, align:"right"});
          const mine=b.m && wonBy(b.m,name), other=b.m && (won ? "beat "+sideOf(b.m,"loser") : !mine ? "lost to "+sideOf(b.m,"winner") : "");
          /* a pair's names are long, so doubles gets a second line, with the partner */
          if(dbl){ const pt=b.m ? partnerIn(b.m, mine?"winner":"loser", name) : "";
            picText(c, [pt&&"with "+pt, other].filter(Boolean).join(" \u00b7 "), x+110, by+34, {font:PIC.sans(25), color:PIC.slate, max:w-110}); }
          else if(other) picText(c, other, x+545, by, {font:PIC.sans(27), color:PIC.slate, max:w-545-215});
          picLine(c, x, y+(i+1)*RH-2, x+w, y+(i+1)*RH-2, PIC.rule);
        });
      }
    }
  });
}
/* the ranking line, broken where there was no ranking for half a year */
function picRanking(c, x, y, w, h, hist){
  const L=84, B=44, T=16, x0=x+L, x1=x+w-14, y0=y+T, y1=y+h-B;
  const worst=Math.max(10, ...hist.map(p=>p.rank)), step=[2,5,10,25,50,100,200].find(s=>worst/s<=5)||200;
  const max=Math.max(worst, 2), t0=hist[0].date.getTime(), t1=hist[hist.length-1].date.getTime();
  const X=t=>x0+(x1-x0)*((t-t0)/(t1-t0||1)), Y=r=>y0+(y1-y0)*((r-1)/(max-1));
  const ticks=[1]; for(let r=step; r<=max; r+=step) if(r>1) ticks.push(r);
  ticks.forEach(r=>{ picLine(c, x0, Y(r), x1, Y(r), PIC.rule); picText(c, "#"+r, x0-14, Y(r)+8, {font:PIC.mono(22,400), color:PIC.slate, align:"right"}); });
  const a=new Date(t0).getFullYear(), b=new Date(t1).getFullYear(), every=Math.max(1, Math.ceil((b-a+1)/10));
  for(let yr=a+1; yr<=b; yr+=every){ const px=X(new Date(yr,0,1).getTime());
    if(px>x0+20 && px<x1-20) picText(c, yr, px, y+h-8, {font:PIC.mono(22,400), color:PIC.slate, align:"center"}); }
  c.strokeStyle=PIC.ball; c.lineWidth=4; c.lineJoin="round"; c.lineCap="round"; c.beginPath();
  hist.forEach((p,i)=>{ const t=p.date.getTime(), far=i && t-hist[i-1].date.getTime()>182*864e5;
    i && !far ? c.lineTo(X(t),Y(p.rank)) : c.moveTo(X(t),Y(p.rank)); });
  c.stroke();
  const top=hist.reduce((m,p)=>p.rank<m.rank?p:m, hist[0]);
  c.beginPath(); c.arc(X(top.date.getTime()), Y(top.rank), 9, 0, 7); c.fillStyle=PIC.court; c.fill(); c.lineWidth=5; c.stroke();
}

/* ---- a records table, read off the page so it says exactly the same ---- */
function picCell(td){
  const c=td.cloneNode(true);
  c.querySelectorAll(".recmark").forEach(x=>x.remove());
  c.querySelectorAll(".recn").forEach(x=>{ x.textContent=` (${x.textContent})`; });
  return c.textContent.replace(/\s+/g," ").trim();
}
function tablePicture(eyebrow, title, note, table){
  const HF=PIC.mono(21), CF=PIC.sans(31), NF=PIC.mono(30), GAP=38, RH=60, CAP=1000;
  const heads=[...table.querySelectorAll("thead th")].map(t=>t.textContent.trim());
  const rows=[...table.querySelectorAll("tbody tr")].map(tr=>({lead:tr.classList.contains("rec1"), sub:tr.classList.contains("sub"),
    cells:[...tr.children].map(td=>({t:picCell(td), num:/\bnum\b|\bmono\b|\brnd\b/.test(td.className), right:/\bnum\b/.test(td.className),
      main:/\brv\b/.test(td.className), hi:/\bhi\b/.test(td.className), rk:/\brk\b/.test(td.className)}))}));
  const right=heads.map((_,i)=>rows.some(r=>r.cells[i] && r.cells[i].right));
  const w=heads.map((h,i)=>Math.max(picWidth(h.toUpperCase(),HF,1.5)+4, ...rows.map(r=>r.cells[i] && !r.sub ? Math.min(CAP, picWidth(r.cells[i].t, r.cells[i].num?NF:CF)) : 0)));
  const need=w.reduce((a,b)=>a+b,0)+GAP*(w.length-1);
  return picSheet({eyebrow, title, sub:note, titleSize:92, width:need+2*PIC.pad, height:52+rows.length*RH,
    body:(c,x,top,inner)=>{
      /* room to spare goes between the columns, the name keeping its own */
      const extra=(inner-need)/Math.max(1,w.length-1), at=[]; let p=x;
      w.forEach((n,i)=>{ at.push(p); p+=n+GAP+(heads[i]==="#"?0:heads[0]==="#"?extra*(w.length-1)/Math.max(1,w.length-2):extra); });
      heads.forEach((h,i)=>picText(c, h.toUpperCase(), right[i]?at[i]+w[i]:at[i], top+28, {font:HF, color:PIC.slate, spacing:1.5, align:right[i]?"right":"left"}));
      picLine(c, x, top+48, x+inner, top+48, PIC.rule2);
      rows.forEach((r,j)=>{
        const y=top+52+j*RH;
        if(r.sub) picText(c, r.cells[0].t.toUpperCase(), x, y+42, {font:HF, color:PIC.slate, spacing:2, max:inner});
        else r.cells.forEach((cell,i)=>picText(c, cell.t, right[i]?at[i]+w[i]:at[i], y+40,
          {font:cell.num ? PIC.mono(30, r.lead&&cell.main?600:500) : CF, align:right[i]?"right":"left", max:w[i]+2,
           color:cell.hi || r.lead&&(cell.main||cell.rk) ? PIC.ball : cell.rk ? PIC.slate : PIC.line}));
        picLine(c, x, y+RH-2, x+inner, y+RH-2, PIC.rule);
      });
    }});
}

/* ---- a draw ---- */
/* The rounds a main draw can start from in a picture: all of it, or the last
   sixteen or eight, which is what fits a phone. */
function drawCuts(shown){
  if(shown[0].stage!=="Main") return [["Full draw",""]];
  const first=Math.min(...shown.map(m=>DRAW_ORDER.indexOf(m.round)).filter(i=>i>=0));
  const has=r=>shown.some(m=>m.round===r) && DRAW_ORDER.indexOf(r)>first;
  return [["Full draw",""], ...(has("R16")?[["Last 16","R16"]]:[]), ...(has("QF")?[["Quarterfinals on","QF"]]:[])];
}
function drawPicture(event, season, shown, rr, from){
  const d=buildDraw(shown), dbl=d.disc==="Doubles", c0=calFor(event, season);
  let roots=d.roots, labels=d.labels;
  const cut=from ? d.rounds.indexOf(from) : 0;
  if(cut>0){
    const trim=n=>({...n, col:n.col-cut, kids:n.col>cut && n.kids ? n.kids.map(trim) : null, match:n.col>cut?n.match:null});
    roots=roots.filter(n=>n.col>cut).map(trim); labels=labels.slice(cut);
  }
  const H=54, NF=w=>PIC.sans(27,w), SF=PIC.mono(20), maxCol=labels.length-1;
  const nameOf=n=>n.blank ? "" : n.bye ? "Bye" : String(n.raw).split("/").map(p=>canonName(p.trim())).join(" / ");
  const tagOf=n=>n.bye||n.blank||!n.seed ? "" : n.seed;
  /* a pair has two countries, so the room for them is measured */
  const ctryOf=n=>n.bye||n.blank||!n.country ? 0 : 26+picWidth(n.country, SF);
  const wide=labels.map((l,i)=>picWidth(l.toUpperCase(), PIC.mono(20), 1.5)+(i?18:76));
  let y=0;
  (function lay(list, top){ list.forEach((n,i)=>{
    if(top && i) y+=36;
    if(n.blank) wide[n.col]=Math.max(wide[n.col], dbl?360:250);        // a round still to be played keeps its room
    wide[n.col]=Math.max(wide[n.col], Math.min(dbl?600:430, picWidth(nameOf(n), NF(n.kids?600:400)))
      +(n.col===0 ? 60+ctryOf(n) : 14+(tagOf(n)?14+picWidth("["+n.seed+"]",SF):0))+26);
    if(!n.kids){ y+=H; n.y=y; return; }
    lay(n.kids,false); n.y=(n.kids[0].y+n.kids[1].y)/2;
  }); })(roots, true);
  const at=[0]; wide.forEach((w,i)=>at.push(at[i]+w));
  const tall=y+34, groups=rr ? rrGroups(rr, d.disc) : [], gRows=groups.map(g=>rrStandings(g,d.disc));
  const gTall=groups.length ? 84+Math.max(...gRows.map(g=>g.length))*50 : 0;
  const what=d.stage==="Main" ? d.disc : d.disc+" qualifying";
  const champ=d.finished && roots.length===1 && roots[0].col===maxCol ? idOf(roots[0].raw, d.disc) : null;
  return picSheet({
    eyebrow:what+(cut>0?` \u00b7 ${from==="R16"?"last 16":"quarterfinals"} on`:""), title:`${event} ${season}`, titleSize:104,
    sub:c0 ? [postDate(c0.date), c0.country, SURFACE_NAME[c0.surface], mgrName(c0.manager)?"Manager: "+mgrName(c0.manager):""].filter(Boolean).join("  \u00b7  ") : "",
    width:at[maxCol+1]+2*PIC.pad, height:48+tall+gTall,
    body:(c,x,top,inner)=>{
      const k=inner/at[maxCol+1], X=i=>x+at[i]*k, W=i=>wide[i]*k, y0=top+48;     // columns share any room to spare
      labels.forEach((l,i)=>picText(c, l.toUpperCase(), X(i)+(i?12:60), top+26, {font:PIC.mono(20), color:PIC.slate, spacing:1.5}));
      picLine(c, x, top+44, x+inner, top+44, PIC.rule2);
      const paint=(n, root)=>{
        const base=y0+n.y, own=!n.blank && !n.bye, win=champ && own && idOf(n.raw,d.disc)===champ;
        const tail=n.col===0 ? ctryOf(n) : tagOf(n)?14+picWidth("["+n.seed+"]",SF):0, lx=X(n.col)+(n.col===0?60:12);
        const nw=picText(c, nameOf(n), lx, base-13, {font:NF(n.kids?600:400), max:W(n.col)-(lx-X(n.col))-tail-10,
          color:win?PIC.ball:n.bye?PIC.slate:PIC.line});
        if(tagOf(n)){ if(n.col===0) picText(c, n.seed, X(0)+26, base-14, {font:SF, color:PIC.ball2, align:"center", max:52});
          else picText(c, "["+n.seed+"]", lx+nw+12, base-14, {font:SF, color:PIC.ball2}); }
        if(n.col===0 && n.country && !n.bye) picText(c, n.country, X(0)+W(0)-12, base-14, {font:SF, color:PIC.slate, align:"right"});
        picLine(c, X(n.col), base-2, X(n.col)+W(n.col), base-2, root&&win?PIC.ball:PIC.rule2, root&&own?4:2);
        if(!n.kids) return;
        picLine(c, X(n.col), y0+n.kids[0].y-2, X(n.col), y0+n.kids[1].y, PIC.rule2);
        const m=n.match;
        if(m && (m.method==="dead match" || (!m.isBye && !isByeSide(m.loser) && !isByeSide(m.winner))))
          picText(c, m.method==="dead match" ? "dead match" : evScore(m),
            X(n.col)+12, base+21, {font:SF, color:PIC.slate});
        n.kids.forEach(q=>paint(q,false));
      };
      roots.forEach(n=>paint(n,true));
      if(groups.length){
        const gap=36, gw=(inner+gap)/groups.length;
        gRows.forEach((g,i)=>{
          const gx=x+i*gw, gy=y0+tall+20;
          picText(c, (groups.length>1?`Group ${i+1}`:"Round robin").toUpperCase(), gx, gy+30, {font:PIC.head(34,600)});
          picLine(c, gx, gy+44, gx+gw-gap, gy+44, PIC.rule2);
          g.forEach((r,j)=>{ const ry=gy+44+j*50;
            picText(c, nameOf(r), gx, ry+35, {font:NF(400), max:gw-gap-90});
            picText(c, `${r.w}\u2013${r.l}`, gx+gw-gap, ry+35, {font:PIC.mono(26), align:"right"});
            picLine(c, gx, ry+48, gx+gw-gap, ry+48, PIC.rule); });
        });
      }
    }});
}

/* ---- the button and the window it opens ---- */
function picCss(){
  if($("picCss")) return;
  const st=document.createElement("style"); st.id="picCss";
  st.textContent=`
dialog.pic{width:min(720px,calc(100vw - 24px));max-width:none;max-height:calc(100dvh - 24px);padding:0;border:1px solid var(--rule-strong);
  background:var(--panel);color:var(--line)}
dialog.pic[open]{display:flex;flex-direction:column}
dialog.pic::backdrop{background:rgba(4,9,13,.78)}
.picbar{display:flex;align-items:center;gap:12px;padding:12px 16px;border-bottom:1px solid var(--rule-strong)}
.picbar h4{flex:1;min-width:0;margin:0;font-family:"Barlow Condensed",sans-serif;font-weight:600;font-size:19px;text-transform:uppercase;
  letter-spacing:.03em;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.picsee{flex:1 1 auto;min-height:120px;overflow:auto;padding:14px 16px;background:var(--court);text-align:center}
.picsee img{display:block;max-width:100%;height:auto;margin:0 auto;border:1px solid var(--rule-strong)}
.picsee p{margin:40px 0;color:var(--slate)}
.picfoot{padding:12px 16px 14px;border-top:1px solid var(--rule-strong)}
.picacts{display:flex;flex-wrap:wrap;gap:8px}
.picacts .btn{flex:1 1 120px;min-height:44px;text-align:center}
.piccuts{display:flex;flex-wrap:wrap;gap:8px;margin:0 0 10px}
.piccuts button[aria-pressed=true]{color:var(--ball);border-color:var(--ball)}
.picfoot .hint{margin:9px 0 0}
`;
  document.head.appendChild(st);
}
const picName = parts => ["tennis-tipping", ...parts].join(" ").normalize("NFKD").replace(/[\u0300-\u036f]/g,"").toLowerCase()
  .replace(/[^a-z0-9]+/g,"-").replace(/^-+|-+$/g,"")+".png";

/* o: title, file (name parts), make(cut), cuts [[label, value]], cut */
function openPicture(o){
  picCss();
  const dlg=document.createElement("dialog"); dlg.className="pic"; dlg.setAttribute("aria-label", `Picture: ${o.title}`);
  dlg.innerHTML=`<div class="picbar"><h4></h4><button type="button" class="btn sm">Close</button></div>
    <div class="picsee" tabindex="0"></div><div class="picfoot"><div class="piccuts"></div><div class="picacts"></div><p class="hint" role="status"></p></div>`;
  const see=dlg.querySelector(".picsee"), acts=dlg.querySelector(".picacts"), cuts=dlg.querySelector(".piccuts"), say=dlg.querySelector(".hint");
  dlg.querySelector("h4").textContent=o.title;
  const touch=matchMedia("(pointer:coarse)").matches;
  const tip=touch ? "You can also press and hold the picture to save or copy it." : "Paste or upload the picture in your MTF post.";
  let url="", turn=0;
  const btn=(label, go)=>{ const b=document.createElement("button"); b.type="button"; b.className="btn"; b.textContent=label;
    b.addEventListener("click",go); acts.appendChild(b); return b; };
  const draw=async cut=>{
    const mine=++turn;
    see.innerHTML="<p>Drawing the picture\u2026</p>"; acts.innerHTML=""; say.textContent="";
    [...cuts.children].forEach(b=>b.setAttribute("aria-pressed", String(b.dataset.cut===cut)));
    let blob=null;
    try{
      const cv=await picPaint(()=>o.make(cut));
      blob=await new Promise(ok=>cv.toBlob(ok,"image/png"));
    }catch(e){ console.error(e); }
    if(mine!==turn || !dlg.isConnected) return;
    if(!blob){ see.innerHTML="<p>The picture couldn\u2019t be drawn.</p>"; return; }
    if(url) URL.revokeObjectURL(url);
    url=URL.createObjectURL(blob);
    const img=new Image(); img.alt=o.title; img.src=url; see.innerHTML=""; see.appendChild(img); see.scrollTop=0;
    const file=picName(o.cuts && cut ? [...o.file, o.cutName ? o.cutName(cut) : cut==="R16"?"last 16":"quarterfinals"] : o.file);
    say.textContent=tip;
    let f=null; try{ f=new File([blob], file, {type:"image/png"}); }catch(e){}
    if(f && navigator.canShare && navigator.canShare({files:[f]}))
      btn("Share\u2026", ()=>navigator.share({files:[f]}).catch(e=>{ if(e.name!=="AbortError") say.textContent="Sharing didn\u2019t work here. Save the picture instead."; }));
    btn("Save", ()=>{ const l=document.createElement("a"); l.href=url; l.download=file; dlg.appendChild(l); l.click(); l.remove(); });
    if(window.ClipboardItem && navigator.clipboard && navigator.clipboard.write){
      const b=btn("Copy picture", ()=>navigator.clipboard.write([new ClipboardItem({"image/png":blob})])
        .then(()=>{ b.textContent="Copied"; }, ()=>{ b.textContent="Couldn\u2019t copy"; }).then(()=>setTimeout(()=>{ b.textContent="Copy picture"; },1800)));
    }
  };
  if(o.cuts && o.cuts.length>1) o.cuts.forEach(([label,v])=>{ const b=document.createElement("button"); b.type="button"; b.className="btn sm";
    b.textContent=label; b.dataset.cut=v; b.addEventListener("click",()=>draw(v)); cuts.appendChild(b); });
  else cuts.remove();
  dlg.querySelector(".picbar .btn").addEventListener("click",()=>dlg.close());
  dlg.addEventListener("click",e=>{ if(e.target===dlg) dlg.close(); });
  dlg.addEventListener("close",()=>{ turn++; if(url) URL.revokeObjectURL(url); dlg.remove(); });
  document.body.appendChild(dlg); dlg.showModal();
  draw(o.cut||"");
}
/* whole: the figures need every season, so wait until they are all in */
function pictureButton(what, label, cls, whole){
  const b=document.createElement("button"); b.type="button"; b.className=cls===undefined?"btn sm":cls;
  const say=label||"Share picture"; b.textContent=say; b.title="Make a picture of this to share";
  b.addEventListener("click",()=>{
    if(whole && !msAllLoaded()){ b.textContent="Still loading\u2026"; setTimeout(()=>{ b.textContent=say; },1800); return; }
    openPicture(what());
  });
  return b;
}

/* ------------------------------------------------------------------
   TOURNAMENT HISTORY
   One tournament across every season it was held: champions, titles,
   match records, winning runs, qualifiers and managers.

   A tour event and a Challenger that share a city are kept apart
   ("Geneva" and "Geneva CH"), whatever the event was called that year.
   A few tour events changed name or city and are joined: the ATP
   Finals, Montreal and Toronto, the Olympics, and the spellings below.
   ------------------------------------------------------------------ */
const TOURNEY_SAME = {"Queen\u2019s Club":"Queen's", "Kitzbuhel":"Kitzb\u00fchel", "Rosmalen":"s-Hertogenbosch",
  "Washington":"Washington D.C.", "Adelaide II":"Adelaide 2", "Montreal":"Canada", "Toronto":"Canada"};
const TOURNEY_RR = /^(ATP|Challenger Tour|NextGen) Finals$/;     // round robins filed as qualifying

function tourneyId(c){
  const e=c.event||c.name;
  if(isTeamEvent(e) || isExhibition(e)) return e;
  if(c.challenger){
    if(/Challenger (Tour )?Finals$/i.test(e)) return "Challenger Tour Finals";
    if(/^NextGen ?(Finals)?$/i.test(e)) return "NextGen Finals";
    const base=e.replace(/ (CH\*?|FUT|ITF)$/,"");
    return base+(/ FUT$/.test(e) ? " FUT" : " CH");
  }
  const yef=tlIndex().yef.get(c.season);
  if(yef && yef.has(e)) return "ATP Finals";
  if(/Olympic/.test(e)) return "Olympics";
  return TOURNEY_SAME[e] || e;
}

/* Every tournament, by the name its history page uses. */
function tourneys(){
  return kept("tourneys", ()=>{
    const by=new Map(), has=new Set();
    MATCHES.forEach(m=>{ if(!m.isBye) has.add(m.event+"|"+m.season); });
    CALENDAR.forEach(c=>{
      const id=tourneyId(c);
      if(!by.has(id)) by.set(id,{id, ch:!!c.challenger, rows:[], played:0});
      const t=by.get(id), ev=c.event||c.name, played=has.has(ev+"|"+c.season);
      t.rows.push({event:ev, season:c.season, cal:c, played});
      if(played) t.played++;
    });
    by.forEach(t=>t.rows.sort((a,b)=>(b.cal.date||"").localeCompare(a.cal.date||"")));
    return by;
  });
}
function tourneyOf(event, season){
  const c=calFor(event, season);
  return c ? tourneys().get(tourneyId(c)) || null : null;
}

function showTourney(id, disc){
  EVENT_UI.tourney=id; EVENT_UI.disc=disc||"Singles";
  setHash(`tournament/${enc(id)}${EVENT_UI.disc==="Doubles"?"/Doubles":""}`);
  renderEvent();
  openView("event");
}

/* Everything the page shows for one discipline. "Player" rows count each half
   of a doubles team; "team" rows keep the pair together. */
function tourneyStats(t, disc){
  const keys=new Map(t.rows.map(r=>[r.event+"|"+r.season, r]));
  const rr=TOURNEY_RR.test(t.id);
  const ms=inOrder(MATCHES.filter(m=>m.disc===disc && !m.isBye && keys.has(m.event+"|"+m.season)
    && (m.stage==="Main" || (rr && m.round==="QFR"))));
  const finals=new Map(), players=new Map(), teams=new Map(), runs=[], tagged=new Map();
  const get=(map,k,name)=>{ if(!map.has(k)) map.set(k,{key:k, name, w:0, l:0, titles:[], lost:[],
    editions:new Set(), best:99, bestRound:"", run:null}); return map.get(k); };
  const endRun=(e,m)=>{ if(e.run){ e.run.end=m; e.run=null; } };
  /* a run can't be carried past a season whose results aren't on the site */
  const seen=new Set(ms.map(m=>m.event+"|"+m.season)), today=new Date().toISOString().slice(0,10);
  const blanks=t.rows.filter(r=>!seen.has(r.event+"|"+r.season) && r.cal.date && r.cal.date<=today)
    .sort((a,b)=>a.cal.date.localeCompare(b.cal.date));
  const blankAfter=(from,to)=>blanks.find(r=>r.cal.date>matchDate(from) && (!to || r.cal.date<matchDate(to)));
  ms.forEach(m=>{
    const ed=m.event+"|"+m.season, fin=m.stage==="Main" && titleFinal(m);
    if(fin) finals.set(ed, m);
    [["winner",true],["loser",false]].forEach(([side,won])=>{
      if(isByeSide(m[side])) return;
      const sideMaps = disc==="Doubles"
        ? [[teams, teamKeyOf(m[side]), canonTeam(m[side]), true],
           ...String(m[side]).split("/").map(x=>x.trim()).filter(x=>x && !isByeName(x))
             .map(x=>[players, keyOf(x), canonName(x), false])]
        : [[players, keyOf(m[side]), canonName(m[side]), true]];
      sideMaps.forEach(([map,k,name,isSide])=>{
        const e=get(map,k,name);
        e.editions.add(ed); e[won?"w":"l"]++;
        if(fin) (won?e.titles:e.lost).push(keys.get(ed));
        const lv = m.stage!=="Main" ? 50 : fin && won ? -1 : won ? 98 : m.level;   // F is level 0, SF 1
        if(lv<e.best){ e.best=lv; e.bestRound = m.stage!=="Main" ? "Round robin" : m.round; }
        if(!isSide) return;
        if(e.run){ const gap=blankAfter(e.run.to, m); if(gap){ e.run.gap=gap; e.run=null; } }
        if(won){
          if(!e.run){ e.run={name, n:0, from:m, to:m, end:null}; runs.push(e.run); }
          e.run.n++; e.run.to=m;
        } else endRun(e,m);
        const tag=m[side+"Seed"];
        if(m.stage==="Main" && !rr){
          const tk=ed+"|"+k;
          if(!tagged.has(tk)) tagged.set(tk,{name, row:keys.get(ed), as:"", lv:99, round:""});
          const g=tagged.get(tk);
          if(isQ(tag)) g.as="Qualifier"; else if(isLL(tag)) g.as="Lucky loser";
          const at = fin && won ? -1 : won ? 98 : m.level;
          if(at<g.lv){ g.lv=at; g.round=m.round; }
        }
      });
    });
  });
  runs.forEach(r=>{ if(!r.end && !r.gap) r.gap=blankAfter(r.to, null)||null; });
  return {ms, finals, players:[...players.values()], teams:[...teams.values()],
    runs:runs.filter(r=>r.n>=3).sort((a,b)=>b.n-a.n || matchDate(b.to).localeCompare(matchDate(a.to))),
    outsiders:[...tagged.values()].filter(g=>g.as && g.lv<=1)
      .sort((a,b)=>a.lv-b.lv || (b.row.cal.date||"").localeCompare(a.row.cal.date||""))};
}

function renderTourney(mount){
  const all=tourneys(), disc=EVENT_UI.disc;
  /* an event name works as well as the page's own name */
  let t=all.get(EVENT_UI.tourney);
  if(!t){ const f=eventFind(EVENT_UI.tourney,""), c=f.lost ? null : calFor(f.event,f.season);
    if(c) t=all.get(tourneyId(c)); }
  const phone=EV_PHONE.matches;

  const back=document.createElement("button"); back.className="btn sm"; back.textContent="\u2190 Calendar";
  back.addEventListener("click",()=>{ const b=document.querySelector('#nav button[data-view="calendar"]'); if(b) b.click(); });
  mount.appendChild(back);

  const bar=document.createElement("div"); bar.className="controls"; bar.style.marginTop="12px";
  const sel=document.createElement("select");
  [["Tour events",false],["Challengers",true]].forEach(([label,ch])=>{
    const g=document.createElement("optgroup"); g.label=label;
    [...all.values()].filter(x=>x.ch===ch && x.played && (!ch || x===t || x.rows.filter(r=>!toCome(r.cal)).length>1))
      .sort((a,b)=>a.id.localeCompare(b.id)).forEach(x=>{
        const o=document.createElement("option"); o.value=x.id;
        o.textContent=`${x.id} (${x.rows.filter(r=>!toCome(r.cal)).length})`; g.appendChild(o); });
    sel.appendChild(g);
  });
  if(t) sel.value=t.id;
  sel.addEventListener("change",()=>showTourney(sel.value, EVENT_UI.disc));
  bar.appendChild(field("Tournament history", sel, "md"));
  mount.appendChild(bar);
  if(!t){
    const d=document.createElement("div"); d.className="empty";
    d.innerHTML=`<strong>No tournament called ${esc(EVENT_UI.tourney)}</strong>Pick one from the list.`;
    mount.appendChild(d); return;
  }

  const team=isTeamEvent(t.rows[0].event);
  const held=t.rows.some(r=>!toCome(r.cal)) ? t.rows.filter(r=>!toCome(r.cal)) : t.rows;
  const seasons=[...new Set(held.map(r=>r.season))].sort();
  const h=document.createElement("h3"); h.className="sec"; h.style.margin="12px 0 2px"; h.textContent=t.id;
  mount.appendChild(h);
  const surf=[...new Set(t.rows.map(r=>r.cal.surface))].filter(Boolean).map(x=>SURFACE_NAME[x]||x);
  const nMgr=mgrNames(held.map(r=>r.cal)).length;
  const sub=document.createElement("p"); sub.className="lede"; sub.style.margin="0 0 14px";
  sub.textContent=[eventKind(held[0].cal)[0],
    `held ${held.length===1?"once":held.length+" times"}, ${seasons.length>1?seasons[0]+"\u2013"+seasons[seasons.length-1]:seasons[0]}`,
    surf.join(", "), `${nMgr} manager${nMgr===1?"":"s"}`,
    t.id==="Canada"?"in Montreal and Toronto":""].filter(Boolean).join(" \u00b7 ");
  mount.appendChild(sub);

  const top2=rkEl("div","rectop evtop"), bar2=rkEl("div","ttools");
  bar2.append(evLinkButton(()=>`tournament/${enc(t.id)}${disc==="Doubles"?"/Doubles":""}`), mtfButton(()=>mtfTourney(t, disc)));

  const section=(title)=>{ const x=document.createElement("h3"); x.className="sec"; x.textContent=title; mount.appendChild(x); };
  const hint=text=>{ const x=document.createElement("p"); x.className="hint"; x.textContent=text; mount.appendChild(x); };
  const yearLink=(r,label)=>{ const b=document.createElement("button"); b.className="linkish"; b.textContent=label||r.season;
    b.addEventListener("click",()=>showEvent(r.event, r.season, disc)); return b; };
  const yearLinks=list=>{ const s=document.createElement("span");
    list.slice().sort((a,b)=>a.season.localeCompare(b.season)).forEach((r,i)=>{
      if(i) s.appendChild(document.createTextNode(", ")); s.appendChild(yearLink(r)); }); return s; };
  const today=new Date().toISOString().slice(0,10);
  const multi=t.id==="Canada" || t.id==="Olympics";

  const managers=()=>{
    const by=new Map();
    held.forEach(r=>{ if(!r.cal.manager) return; const k=keyOf(r.cal.manager);
      if(!by.has(k)) by.set(k,{name:mgrName(r.cal.manager), rows:[]}); by.get(k).rows.push(r); });
    if(!by.size) return;
    section("Managers");
    mount.appendChild(tableOf([
      {k:"m",h:"Manager",render:r=>{ const b=document.createElement("button"); b.className="linkish"; b.textContent=r.name;
        b.addEventListener("click",()=>showManager(r.name)); return b; }},
      {k:"n",h:"Times",cls:"num",render:r=>String(r.rows.length)},
      {k:"y",h:"Seasons",render:r=>yearLinks(r.rows)}],
      [...by.values()].sort((a,b)=>b.rows.length-a.rows.length || b.rows[0].season.localeCompare(a.rows[0].season))));
  };

  if(team){
    mount.appendChild(bar2);
    const cups=new Map(teamTitles().map(x=>[x.event+"|"+x.season,x]));
    section("Champions");
    mount.appendChild(tableOf([{k:"y",h:"Season",render:r=>yearLink(r)},
      {k:"c",h:"Champions",render:r=>{ const x=cups.get(r.event+"|"+r.season); return x?esc(teamTitleText(x)):"\u2014"; }},
      {k:"b",h:"Beat",render:r=>{ const x=cups.get(r.event+"|"+r.season);
        return x?`<span class="dim">${esc((x.beatTeam?x.beatTeam+": ":"")+x.beat.join(", "))} ${esc(x.score)}</span>`:"\u2014"; }},
      {k:"m",h:"Manager",render:r=>esc(mgrName(r.cal.manager)||"\u2014")}], t.rows));
    managers(); return;
  }

  const nav=document.createElement("div"); nav.className="subnav"; nav.style.marginTop="0";
  ["Singles","Doubles"].forEach(d=>{ const b=document.createElement("button"); b.textContent=d;
    b.setAttribute("aria-pressed",String(d===disc));
    b.addEventListener("click",()=>{ EVENT_UI.disc=d;
      setHash(`tournament/${enc(t.id)}${d==="Doubles"?"/Doubles":""}`); renderEvent(); });
    nav.appendChild(b); });
  top2.append(nav, bar2); mount.appendChild(top2);
  if(LOADING || OLDER){ rkNote(mount,"Loading the older seasons\u2026"); return; }

  const st=tourneyStats(t, disc), dbl=disc==="Doubles";
  if(!st.ms.length){
    const d=document.createElement("div"); d.className="empty";
    d.innerHTML=`<strong>No ${disc.toLowerCase()} results yet</strong>None of its seasons has ${disc.toLowerCase()} results on the site.`;
    mount.appendChild(d); managers(); return;
  }
  const yrs=list=>list.map(r=>r.season).sort().join(", ");
  const lead=(list,val)=>{ const best=Math.max(0,...list.map(val)); return {best, who:list.filter(x=>val(x)===best)}; };
  const say=who=>who.length>2 ? `${who[0].name} +${who.length-1} more` : who.map(x=>x.name).join(", ");
  const sides=dbl?st.teams:st.players;
  const rounds=n=>`${n} win${n===1?"":"s"}`;
  const cards=[];
  const tt=lead(sides,x=>x.titles.length);
  if(tt.best>1) cards.push(["Most titles", say(tt.who), tt.who.length===1?`${tt.best}: ${yrs(tt.who[0].titles)}`:`${tt.best} each`]);
  else if(tt.best) cards.push(["Most titles","Nobody twice",`${tt.who.length} different champions`]);
  const mw=lead(st.players,x=>x.w);
  cards.push(["Most match wins", say(mw.who), mw.who.length===1?`${mw.who[0].w}\u2013${mw.who[0].l} in ${mw.who[0].editions.size} appearance${mw.who[0].editions.size===1?"":"s"}`:`${mw.best} each`]);
  if(st.runs.length){ const r0=st.runs[0], tie=st.runs.filter(r=>r.n===r0.n);
    cards.push(["Longest winning run", say(tie), rounds(r0.n)+(tie.length>1?" each":`, ${r0.from.season===r0.to.season?r0.to.season:r0.from.season+"\u2013"+r0.to.season}`)]); }
  const lastFinal=t.rows.find(r=>st.finals.has(r.event+"|"+r.season));
  if(lastFinal){ const m=st.finals.get(lastFinal.event+"|"+lastFinal.season);
    cards.push(["Latest champion"+(dbl?"s":""), sideOf(m,"winner"), `${lastFinal.season}, beat ${sideOf(m,"loser")}`]); }
  if(!dbl){
    const ranked=t.rows.map(r=>st.finals.get(r.event+"|"+r.season)).filter(m=>m && rankNum(m.winnerRank));
    if(ranked.length>1){ const m=ranked.reduce((a,b)=>rankNum(b.winnerRank)>rankNum(a.winnerRank)?b:a);
      cards.push(["Lowest-ranked champion", "#"+rankNum(m.winnerRank), `${canonName(m.winner)}, ${m.season}`]); }
  }
  cards.push(["Matches", st.ms.length.toLocaleString(), `${TOURNEY_RR.test(t.id)?"with the round robin":"main draw"}, ${st.finals.size} of ${t.rows.filter(r=>(r.cal.date||"")<=today).length} finals on the site`]);
  const grid=document.createElement("div"); grid.className="statgrid";
  cards.forEach(([k,v,note])=>{ const c=document.createElement("div"); c.className="stat";
    c.innerHTML=`<span class="k">${esc(k)}</span><span class="v" style="font-size:20px;line-height:1.25;overflow-wrap:anywhere">${esc(v)}</span>
      <span class="note">${esc(note)}</span>`; grid.appendChild(c); });
  mount.appendChild(grid);

  section("Champions");
  const fin=r=>st.finals.get(r.event+"|"+r.season), score=r=>fin(r)?evScore(fin(r)):"", none=r=>(r.cal.date||"")>today?"not played yet":"not on the site";
  const mgr=r=>{ const n=mgrName(r.cal.manager); return n ? evBtn(n, ()=>showManager(n)) : "\u2014"; }, rk=r=>fin(r)&&rankNum(fin(r).winnerRank)?"#"+rankNum(fin(r).winnerRank):"", place=r=>multi?r.cal.name.replace(/ \d+$/,""):"";
  const cols=[
    {k:"y",h:"Season",render:r=>yearLink(r),csv:r=>r.season},
    ...(multi ? [{k:"e",h:"Event",render:r=>esc(place(r)),csv:place}] : []),
    {k:"s",h:"Surface",render:r=>r.cal.surface?`<span class="surf ${esc(r.cal.surface)}">${esc(r.cal.surface)}</span>`:"",csv:r=>r.cal.surface||""},
    {k:"w",h:"Champion"+(dbl?"s":""),render:r=>fin(r)?nameLinks(fin(r).winner,disc):`<span class="dim">${none(r)}</span>`,csv:r=>fin(r)?sideOf(fin(r),"winner"):none(r)},
    ...(dbl ? [] : [{k:"rk",h:"Ranked",cls:"num",render:r=>rk(r)||"\u2014",csv:rk}]),
    {k:"l",h:"Beat",render:r=>{ if(!fin(r)) return "\u2014"; const x=nameLinks(fin(r).loser,disc); x.className="dim"; return x; },csv:r=>fin(r)?sideOf(fin(r),"loser"):""},
    {k:"sc",h:"Final",cls:"mono",render:r=>esc(score(r)||"\u2014"),csv:score},
    {k:"m",h:"Manager",render:mgr,csv:r=>mgrName(r.cal.manager)}];
  /* on a phone the rest goes on a second line under the champion */
  const narrow=[cols[0], {k:"w",h:"Champion"+(dbl?"s":""),render:r=>{ const w=rkEl("span",""), u=rkEl("span","ty2"); if(fin(r)){ w.append(nameLinks(fin(r).winner,disc)); if(rk(r) && !dbl) w.append(rkEl("span","dim"," "+rk(r))); const x=nameLinks(fin(r).loser,disc); u.append("beat ", x, score(r)?" "+score(r):""); } else w.append(rkEl("span","dim",none(r)));
    const n=mgrName(r.cal.manager), more=[place(r)].filter(Boolean).join(""); if(more) u.append((u.childNodes.length?" \u00b7 ":"")+more); if(n) u.append((u.childNodes.length?" \u00b7 ":"")+"run by ", mgr(r)); w.append(u); return w; }}];
  mount.appendChild(tableOf(phone?narrow:cols, t.rows));
  const file=recSlug(`${t.id} ${disc} champions`);
  bar2.append(pictureButton(()=>{ const l=t.rows.filter(fin); return {title:`${t.id}, ${disc.toLowerCase()} champions`, file:[t.id,disc,"champions"], make:()=>tablePicture(`${t.id} \u00b7 ${disc.toLowerCase()}`, "Champions", `${l.length} finals, ${l[l.length-1].season}\u2013${l[0].season}`, tableOf(cols.filter(c=>c.k!=="s"), l).querySelector("table"))}; }),
    evBtn("Download CSV", ()=>downloadCsv(cols, t.rows, file+".csv"), "btn sm"));

  const who=(h,asTeam)=>({k:"n",h,render:r=>{
    if(asTeam) return nameLinks(r.name,"Doubles");
    const b=document.createElement("button"); b.className="linkish"; b.textContent=r.name;
    b.addEventListener("click",()=>showPlayer(r.name,disc)); return b; }});
  const titleTable=(head,list,asTeam)=>{
    const rows=list.filter(x=>x.titles.length>1)
      .sort((a,b)=>b.titles.length-a.titles.length || b.lost.length-a.lost.length || b.w-a.w || a.name.localeCompare(b.name));
    if(!rows.length) return false;
    section(head);
    mount.appendChild(tableOf([who(asTeam?"Team":"Player",asTeam),
      {k:"t",h:"Titles",cls:"num",render:r=>String(r.titles.length)},
      {k:"y",h:"Won in",render:r=>yearLinks(r.titles)},
      {k:"f",h:"Finals lost",cls:"num",render:r=>String(r.lost.length)}], rows));
    return true;
  };
  let any;
  if(dbl){ any=titleTable("Most titles: teams",st.teams,true); any=titleTable("Most titles: players",st.players,false)||any; }
  else any=titleTable("Most titles",st.players,false);
  if(!any && st.finals.size>1) hint("Nobody has won it more than once.");

  section("Most match wins");
  const top=st.players.slice().sort((a,b)=>b.w-a.w || a.l-b.l || b.titles.length-a.titles.length || a.name.localeCompare(b.name));
  mount.appendChild(tableOf([who("Player",false),
    {k:"p",h:"Played",cls:"num",render:r=>String(r.editions.size)},
    {k:"w",h:"W\u2013L",cls:"mono",render:r=>`${r.w}\u2013${r.l}`},
    ...(phone ? [] : [{k:"pc",h:"Win rate",cls:"num",render:r=>Math.round(r.w/(r.w+r.l)*100)+"%"}]),
    {k:"t",h:"Titles",cls:"num",render:r=>String(r.titles.length)},
    {k:"b",h:"Best result",render:r=>r.best===-1?'<span style="color:var(--ball)">Champion</span>'
      :esc({F:"Final",SF:"Semifinal",QF:"Quarterfinal"}[r.bestRound]||r.bestRound)}],
    top.slice(0,15)));

  if(st.runs.length){
    section("Longest winning runs");
    const at=m=>`${m.season} ${m.stage==="Main"?m.round:"RR"}`;
    mount.appendChild(tableOf([who(dbl?"Team":"Player",dbl),
      {k:"r",h:"Wins in a row",cls:"num",render:r=>String(r.n)},
      ...(phone ? [] : [{k:"a",h:"From",cls:"mono",render:r=>esc(at(r.from))},{k:"z",h:"To",cls:"mono",render:r=>esc(at(r.to))}]),
      {k:"e",h:phone?"When, and who ended it":"Ended by",render:r=>{
        const x=rkEl("span",""), y=phone ? rkEl("span","ty2") : x; if(phone) x.append(`${at(r.from)} \u2013 ${at(r.to)}`, y);
        if(r.gap) y.append(rkEl("span","dim",`${r.gap.season} isn\u2019t on the site`));
        else if(!r.end){ const z=rkEl("span","","hasn\u2019t lost here since"); z.style.color="var(--ball)"; y.append(z); }
        else y.append(nameLinks(r.end.winner,disc), ` (${at(r.end)})`);
        return x; }}],
      st.runs.slice(0,10)));
    hint("Main-draw wins in a row at this tournament. Seasons missed in between don\u2019t end a run.");
  }
  if(st.outsiders.length){
    section("Qualifiers and lucky losers who went furthest");
    mount.appendChild(tableOf([who(dbl?"Team":"Player",dbl),
      {k:"y",h:"Season",render:r=>yearLink(r.row)},{k:"a",h:"Came in as",render:r=>esc(r.as)},
      {k:"b",h:"Reached",render:r=>r.lv===-1?'<span style="color:var(--ball)">Won the title</span>':r.lv===0?"Final":"Semifinal"}],
      st.outsiders.slice(0,12)));
  }
  managers();
}

/* the same tournament in other seasons */
function eventYears(mount, event, season){
  const years=new Map(), g=tourneyOf(event, season);
  const add=(ev,yr,cal)=>{ const k=ev+"|"+yr;
    if(!years.has(k)) years.set(k,{event:ev, season:yr, cal}); return years.get(k); };
  if(g) g.rows.forEach(r=>add(r.event, r.season, r.cal));
  MATCHES.forEach(m=>{
    if(!m.season) return;
    const r = g ? years.get(m.event+"|"+m.season) : (m.event===event ? add(m.event, m.season) : null);
    if(r && m.stage==="Main" && m.round==="F" && !m.isBye) r[m.disc==="Doubles"?"d":"s"]=m;
  });
  const others=[...years.values()].filter(r=>r.s||r.d)
    .sort((a,b)=>whenOf(b.event,b.season).localeCompare(whenOf(a.event,a.season)));
  if(others.length>1){
    const oh=document.createElement("h3"); oh.className="sec"; oh.textContent=`${event} through the years`;
    mount.appendChild(oh);
    const who=(k,disc)=>({k, h:disc+" champion", render:r=>r[k]?nameLinks(r[k].winner,disc):"\u2014",
      csv:r=>r[k]?sideOf(r[k],"winner"):""});
    const lost=(k,disc)=>({k:k+"f", h:"Beat", render:r=>{
      if(!r[k]) return "\u2014";
      const s=nameLinks(r[k].loser,disc); s.className="dim"; return s; }, csv:r=>r[k]?sideOf(r[k],"loser"):""});
    const cups=isTeamEvent(event) ? new Map(teamTitles().filter(t=>t.event===event).map(t=>[t.season,t])) : null;
    mount.appendChild(tableOf([
      {k:"season",h:"Season",render:r=>{
        if(r.season===season && r.event===event){ const b=document.createElement("b"); b.textContent=r.season; return b; }
        const b=document.createElement("button"); b.className="linkish"; b.textContent=r.season;
        b.addEventListener("click",()=>showEvent(r.event,r.season)); return b; }, csv:r=>r.season},
      {k:"surface",h:"Surface",render:r=>r.cal&&r.cal.surface
        ? `<span class="surf ${esc(r.cal.surface)}">${esc(r.cal.surface)}</span>` : "", csv:r=>r.cal?r.cal.surface:""},
      ...(cups ? [
        {k:"cup",h:"Champions",render:r=>cups.has(r.season)?esc(teamTitleText(cups.get(r.season))):"\u2014",
          csv:r=>cups.has(r.season)?teamTitleText(cups.get(r.season)):""},
        {k:"cupf",h:"Beat",render:r=>{ const t=cups.get(r.season); if(!t) return "\u2014";
          return `<span class="dim">${esc((t.beatTeam?t.beatTeam+": ":"")+t.beat.join(", "))} ${t.score}</span>`; },
          csv:r=>{ const t=cups.get(r.season); return t?(t.beatTeam?t.beatTeam+": ":"")+t.beat.join(", "):""; }}
      ] : [who("s","Singles"), lost("s","Singles"), who("d","Doubles"), lost("d","Doubles")])], others));
  }
}

/* ------------------------------------------------------------------
   MANAGERS
   ------------------------------------------------------------------ */
/* What kind of tournament it is, for counting what somebody has run. Team
   events and exhibitions are neither ATP nor Challenger, as on the Matches page. */
function runKind(c){
  const e=c.event||c.name;
  if(allOnly(e)) return "team";
  if(c.challenger) return "ch";
  return REC_SLAMS[e] ? "slam" : recMastersName(e, c.season) ? "masters" : "atp";
}
/* the tournament somebody has run most; level, the bigger one, then the later */
function ranMost(runs){
  const by=new Map();
  runs.forEach(c=>{ const id=tourneyId(c), w=by.get(id)||{id, n:0, worth:0, last:""};
    w.n++; w.worth=Math.max(w.worth, eventWorth(c.event||c.name, c.season)); if((c.date||"")>w.last) w.last=c.date; by.set(id,w); });
  return [...by.values()].sort((a,b)=>b.n-a.n || b.worth-a.worth || b.last.localeCompare(a.last))[0];
}
/* manager awards by person: Manager of the Year and the like, and those won by
   a tournament they ran */
function managerAwards(){
  const by=new Map(), add=(who,x)=>{ const k=keyOf(who); if(!by.has(k)) by.set(k,[]); by.get(k).push(x); };
  AWARDS.forEach(s=>s.awards.forEach(a=>{
    const award=a.title||a.award;
    if(a.type==="manager") a.winners.forEach(w=>add(w,{season:s.season, award, note:""}));
    else if(a.type==="event") awardEventManagers(a, s.season).forEach(e=>
      new Set(e.managers.map(keyOf)).forEach(k=>add(k,{season:s.season, award, note:e.event})));
  }));
  return by;
}
function managerRows(season){
  const by=new Map(), awards=managerAwards();
  CALENDAR.filter(c=>season ? c.season===season : !toCome(c)).forEach(c=>{
    if(!c.manager) return;                       // nobody on record
    const k=keyOf(c.manager);
    if(!by.has(k)) by.set(k,{k, manager:mgrName(c.manager), runs:[], seasons:new Set(), slam:0, masters:0, atp:0, ch:0, team:0});
    const e=by.get(k);
    e[runKind(c)]++; e.seasons.add(c.season); e.runs.push(c);
  });
  /* A flat count only measures how long somebody has been around. Seasons
     active and the span say whether 40 events was a long steady run or one
     very heavy year. */
  return [...by.values()].map(e=>{
    const yrs=[...e.seasons].sort(), most=ranMost(e.runs), won=(awards.get(e.k)||[]).filter(x=>!season || x.season===season);
    e.runs.sort((a,b)=>(a.date||"").localeCompare(b.date||""));
    const last=e.runs[e.runs.length-1];
    return {...e,
      events:e.runs.length, seasons:yrs.length,
      span: yrs.length>1 ? `${yrs[0]}\u2013${yrs[yrs.length-1]}` : yrs[0],
      first: yrs[0], last: yrs[yrs.length-1],
      perSeason: Math.round(e.runs.length/yrs.length*10)/10,
      awards:won.length, awardList:won.map(x=>`${season?"":x.season+" "}${x.award}${x.note?` (${x.note})`:""}`),
      most:most && most.n>1 ? most : null, mostN:most && most.n>1 ? most.n : 0,
      lastRun:last, lastOn:last.date||""};
  }).sort((a,b)=>b.events-a.events || a.manager.localeCompare(b.manager));
}

/* ==================================================================
   HEAD TO HEAD
   Two players, one player against everyone, or a whole draw. In doubles
   either side can be a player, whoever their partners were, or a team.
   Nothing picked shows the busiest rivalries between people still playing.
   ================================================================== */
const H2H_UI = {a:"", b:"", disc:"Singles", sub:"pair", drawText:"", drawName:"", rows:null, played:false,
  vs:"players", min:0, sort:{k:"n",dir:-1}, all:false};

const sideOf = (m, which) => m.disc==="Doubles" ? canonTeam(m[which]) : canonName(m[which]);
const idOf   = (name, disc) => disc==="Doubles" ? teamKeyOf(name) : keyOf(name);
const isPair = name => String(name).includes("/");

/* Every match with the players and the team on each side worked out once, in
   playing order, and everyone who has played with how often. Kept until the
   data changes, as the Records page's figures are. */
let H2H_IX=null;
function h2hIndex(disc){
  const key=[MATCHES.length, REG.size, ALIAS.size, CALENDAR.length].join("|");
  if(!H2H_IX || H2H_IX.key!==key) H2H_IX={key};
  return H2H_IX[disc] || (H2H_IX[disc]=h2hIndexNow(disc));
}
function h2hIndexNow(disc){
  const dbl=disc==="Doubles", who=new Map();
  const note=(key,name,pair)=>{ let e=who.get(key); if(!e) who.set(key, e={key, name:pair?canonTeam(name):canonName(name), low:"", n:0, pair}); e.n++; };
  const list=inOrder(MATCHES.filter(m=>m.disc===disc && !m.isBye)).map(m=>{
    const side=raw=>{
      if(!dbl){ const k=keyOf(raw); note(k,raw,false); return [k,[k]]; }
      const ps=String(raw).split("/").map(p=>p.trim()).filter(p=>p && !isByeName(p)), t=teamKeyOf(raw);
      note(t,raw,true); ps.forEach(p=>note(keyOf(p),p,false));
      return [t, ps.map(p=>keyOf(p))]; };
    const [w,W]=side(m.winner), [l,L]=side(m.loser);
    return {m,w,l,W,L};
  });
  who.forEach(e=>{ e.low=e.name.toLowerCase(); });
  return {list, who};
}
/* whether a side of a match is this player, or this team */
function h2hIs(name, disc){
  const pair=disc==="Doubles" && isPair(name), k=pair ? teamKeyOf(name) : keyOf(name);
  return pair ? (e,won)=>(won?e.w:e.l)===k : (e,won)=>(won?e.W:e.L).includes(k);
}
const h2hWho = (name, disc) => h2hIndex(disc).who.get(disc==="Doubles" && isPair(name) ? teamKeyOf(name) : keyOf(name));

/* Their meetings in the order they were played, so the last one is the latest. */
function h2hSummary(a, b, disc){
  const A=h2hIs(a,disc), B=h2hIs(b,disc), ms=[];
  let aw=0, bw=0;
  h2hIndex(disc).list.forEach(e=>{
    if(A(e,true) && B(e,false)){ aw++; ms.push({m:e.m, won:true}); }
    else if(B(e,true) && A(e,false)){ bw++; ms.push({m:e.m, won:false}); }
  });
  return {meets:ms, matches:ms.map(x=>x.m), aw, bw};
}
/* two doubles players on the same side */
function h2hTogether(a, b){
  if(isPair(a) || isPair(b)) return [];
  const A=h2hIs(a,"Doubles"), B=h2hIs(b,"Doubles"), out=[];
  h2hIndex("Doubles").list.forEach(e=>{ if(A(e,true)&&B(e,true)) out.push({m:e.m, won:true}); else if(A(e,false)&&B(e,false)) out.push({m:e.m, won:false}); });
  return out;
}

/* the address of what is on show */
function h2hHash(){
  const u=H2H_UI; if(u.sub==="draw") return "h2h/draw";
  if(!u.a) return "h2h";
  const dbl=u.disc==="Doubles" && !isPair(u.a) && !isPair(u.b);
  return `h2h/${enc(u.a)}${u.b?"/"+enc(u.b):dbl?"/":""}${dbl?"/Doubles":""}`;
}
function h2hGo(to){
  if(("a" in to && to.a!==H2H_UI.a) || ("disc" in to && to.disc!==H2H_UI.disc)) Object.assign(H2H_UI, {min:0, all:false, sort:{k:"n",dir:-1}});
  Object.assign(H2H_UI, {sub:"pair"}, to);
  if(!H2H_UI.a && H2H_UI.b){ H2H_UI.a=H2H_UI.b; H2H_UI.b=""; }
  setHash(h2hHash()); renderH2H();
}
/* from another page */
function openH2H(a, b, disc){
  const h={a, b:b||"", disc, sub:"pair", min:0, all:false, sort:{k:"n",dir:-1}};
  Object.assign(H2H_UI, h); setHash(h2hHash()); openView("h2h");
}

function h2hCss(){
  if($("h2hCss")) return;
  const st=document.createElement("style"); st.id="h2hCss";
  st.textContent=`
#v-h2h{--two:var(--ball2)}
.h2hpick{display:grid;grid-template-columns:1fr auto 1fr;gap:10px;align-items:end;margin:0 0 18px}
.h2hpick .field{margin:0;position:relative;min-width:0}
.h2hpick input{width:100%;height:42px;padding:0 11px;background:var(--court);color:var(--line);border:1px solid var(--rule-strong);
  border-radius:0;font:inherit;font-size:16px;appearance:none;-webkit-appearance:none}
.h2hpick input::placeholder{color:var(--slate)}
.h2hpick input:focus{outline:none;border-color:var(--ball)}
.h2hpick input::-webkit-search-cancel-button{filter:invert(1) grayscale(1);opacity:.6}
.h2hpick .v{padding-bottom:11px;color:var(--slate);font-size:13px}
.h2hpick .qsList{left:0;right:auto;width:min(340px,calc(100vw - 44px));max-width:none}
.h2hhead{display:grid;grid-template-columns:1fr auto 1fr;gap:6px 22px;align-items:center;background:var(--panel);border:1px solid var(--rule);
  padding:18px 20px 16px}
.h2hhead .nm{font-family:"Barlow Condensed",sans-serif;font-weight:600;font-size:27px;line-height:1.12;min-width:0;overflow-wrap:anywhere}
.h2hhead .nm small{display:block;margin-top:5px;font-family:"IBM Plex Mono",monospace;font-weight:400;font-size:11px;color:var(--slate)}
.h2hhead .nm:first-child{text-align:right}
.h2hhead .sc{font-family:"Barlow Condensed",sans-serif;font-weight:700;font-size:54px;line-height:1;white-space:nowrap;font-variant-numeric:tabular-nums}
.h2hhead .sc i{font-style:normal;color:var(--slate);font-weight:500;padding:0 5px}
.h2hhead .sc b{font-weight:700}
.h2hhead .sc .a.up{color:var(--ball)} .h2hhead .sc .b.up{color:var(--two)}
.h2hstrip{grid-column:1/-1;display:flex;flex-wrap:wrap;justify-content:center;gap:3px;margin-top:8px}
.h2hstrip span{width:13px;height:13px;background:var(--ball)}
.h2hstrip span.b{background:var(--two)}
.h2hsay{margin:12px 0 4px;font-size:14px;line-height:1.55;max-width:80ch}
.h2htools{display:flex;flex-wrap:wrap;gap:8px;margin:12px 0 6px}
.h2hgrid{display:grid;grid-template-columns:repeat(auto-fit,minmax(min(100%,420px),1fr));gap:0 34px;align-items:start}
.h2hcmp{width:100%;border-collapse:collapse;font-size:13.5px}
.h2hcmp td{padding:7px 0;border-bottom:1px solid var(--rule);text-align:center;color:var(--slate);white-space:normal}
.h2hcmp td.a,.h2hcmp td.b{width:30%;font-family:"IBM Plex Mono",monospace;font-variant-numeric:tabular-nums;color:var(--line)}
.h2hcmp td.a{text-align:right} .h2hcmp td.b{text-align:left}
.h2hcmp td.a.up{color:var(--ball);font-weight:600} .h2hcmp td.b.up{color:var(--two);font-weight:600}
.h2hw{display:inline-block;width:8px;height:8px;margin-right:8px;background:var(--ball)}
.h2hw.b{background:var(--two)}
#v-h2h tr.sub td{padding-top:16px;font-family:"IBM Plex Mono",monospace;font-size:10.5px;letter-spacing:.12em;text-transform:uppercase;color:var(--slate)}
.h2hbar{display:flex;flex-wrap:wrap;gap:10px 14px;align-items:flex-end;justify-content:space-between;margin:14px 0 8px}
.h2hbar .field{margin:0}
.h2hmiss{margin:10px 0 0;font-size:13px}
.h2hmiss ul{margin:6px 0 0;padding-left:18px;font-family:"IBM Plex Mono",monospace;font-size:12px;color:var(--slate)}
@media(max-width:700px){
  .h2hpick{gap:8px} .h2hpick .v{padding-bottom:13px}
  .h2hpick .field+.v+.field .qsList{left:auto;right:0}
  .h2hhead{gap:4px 12px;padding:14px 12px 12px}
  .h2hhead .nm{font-size:20px} .h2hhead .nm.pair{font-size:16px}
  .h2hstrip{gap:2px} .h2hstrip span{width:10px;height:10px}
  #v-h2h .fit table{font-size:13px} .h2hhead .sc{font-size:42px} .h2hhead .sc i{padding:0 2px}
  #v-h2h .fit td,#v-h2h .fit th{padding-left:0;padding-right:11px}
  #v-h2h .fit td:last-child,#v-h2h .fit th:last-child{padding-right:0}
  #v-h2h .fit td{white-space:normal;vertical-align:top;line-height:1.4}
  #v-h2h .fit td.num,#v-h2h .fit td.mono{white-space:nowrap}
  #v-h2h .fit .wide{display:none}
}
`;
  document.head.appendChild(st);
}

function renderH2H(){
  if(!viewOn("v-h2h")) return;
  const mount=$("h2hMount"); if(!mount) return;
  mount.innerHTML="";
  if(!MATCHES.length){
    mount.innerHTML=`<div class="empty"><strong>${LOADING?"Loading\u2026":"No matches yet"}</strong>Head to head needs some results first.</div>`;
    return;
  }
  h2hCss();
  const u=H2H_UI, nav=document.createElement("div"); nav.className="subnav"; nav.style.marginTop="0";
  [["Singles",()=>u.sub==="pair"&&u.disc==="Singles"],["Doubles",()=>u.sub==="pair"&&u.disc==="Doubles"],["Paste a draw",()=>u.sub==="draw"]].forEach(([label,on])=>{
    const b=document.createElement("button"); b.type="button"; b.textContent=label; b.setAttribute("aria-pressed", String(on()));
    b.addEventListener("click",()=>{ if(label==="Paste a draw") return h2hGo({sub:"draw"});
      /* the same names, where they are in the other game too */
      const keep=n=>n && (u.disc===label || h2hWho(n,label)) && !(label==="Singles" && isPair(n)) ? n : "";
      h2hGo({disc:label, a:keep(u.a), b:keep(u.b)}); });
    nav.appendChild(b);
  });
  mount.appendChild(nav);
  if(u.sub==="draw") renderH2HDraw(mount); else renderH2HPair(mount);
  if(EDIT || location.hash.slice(1).split("/")[0]!=="h2h") return;
  const h="#"+h2hHash(); if(location.hash!==h) history.replaceState(history.state, "", h);      // no extra step for the back button
}

/* A name box with a short list under it, players and teams by how much they've played. */
function h2hBox(label, value, take){
  const i=document.createElement("input"), list=document.createElement("div"); i.type="search"; i.value=value; i.autocomplete="off"; i.spellcheck=false;
  i.placeholder=H2H_UI.disc==="Doubles" ? "Player or team\u2026" : "Player\u2026";
  list.className="qsList"; list.hidden=true;
  const f=field(label, i); f.appendChild(list); f.querySelector("label").htmlFor=i.id="h2h"+label.replace(/\W/g,"");
  let picks=[], at=0, done=false;
  const close=()=>{ list.hidden=true; picks=[]; };
  const give=v=>{ if(done || v===value) return; done=true; close(); take(v); };
  const draw=()=>{
    list.innerHTML="";
    picks.forEach((p,n)=>{ const b=document.createElement("button"); b.type="button"; b.className=n===at?"on":"";
      b.innerHTML=`<span>${esc(p.name.replace("/"," / "))}</span><span class="n">${p.n.toLocaleString()}</span>`;
      b.addEventListener("mousedown",e=>{ e.preventDefault(); i.value=p.name; give(p.name); if(!done) close(); });
      list.appendChild(b); });
    list.hidden=!picks.length;
  };
  i.addEventListener("input",()=>{ const q=i.value.trim().toLowerCase().replace(/\s*\/\s*/g,"/"); if(!q) return close();
    picks=h2hFind(q, H2H_UI.disc); at=0; draw(); });
  i.addEventListener("keydown",e=>{
    if(e.key==="Escape"){ i.value=value; close(); return; }
    if(e.key==="Enter"){ if(picks.length) i.value=picks[at].name; give(i.value.trim()); e.preventDefault(); return; }
    if(!picks.length) return;
    if(e.key==="ArrowDown") at=(at+1)%picks.length; else if(e.key==="ArrowUp") at=(at+picks.length-1)%picks.length; else return;
    draw(); e.preventDefault(); });
  i.addEventListener("focus",()=>i.select());
  /* leaving the box takes what was typed; the wait lets a click elsewhere land first */
  i.addEventListener("blur",()=>setTimeout(()=>{ close(); if(i.isConnected) give(i.value.trim()); },150));
  i.addEventListener("search",()=>{ if(!i.value) give(""); });
  return f;
}
function h2hFind(q, disc){
  const flat=q.replace(/[^a-z0-9]/g,""), out=[];
  h2hIndex(disc).who.forEach(e=>{ if(e.low.includes(q) || (flat && !isPair(q) && !e.pair && e.low.replace(/[^a-z0-9]/g,"").includes(flat))) out.push(e); });
  return out.sort((a,b)=>(b.low===q)-(a.low===q) || a.pair-b.pair || b.low.startsWith(q)-a.low.startsWith(q) || b.n-a.n).slice(0,8);
}
/* names a slip or two away from what was typed */
function h2hNear(text, disc){
  const q=text.toLowerCase(), max=q.length<5?1:2, out=[];
  if(isPair(q)) return q.split("/").flatMap(p=>h2hFind(p.trim(),disc).filter(e=>e.pair).slice(0,3)).slice(0,5);
  const gap=(a,b)=>{ if(Math.abs(a.length-b.length)>max) return 9; let p=[...Array(b.length+1).keys()];
    for(let i=1;i<=a.length;i++){ const c=[i]; for(let j=1;j<=b.length;j++) c.push(Math.min(p[j]+1, c[j-1]+1, p[j-1]+(a[i-1]!==b[j-1]?1:0))); p=c; } return p[b.length]; };
  h2hIndex(disc).who.forEach(e=>{ if(e.pair) return; const g=e.low.includes(q) ? 0 : gap(q,e.low); if(g<=max) out.push({e,g}); });
  return out.sort((x,y)=>x.g-y.g || y.e.n-x.e.n).slice(0,5).map(x=>x.e);
}

const h2hName = n => String(n).replace(/\s*\/\s*/g," / ");
const h2hAt = m => `${m.event} ${m.season}`;
/* "20–6", or nothing where no score was kept */
const h2hScore = m => (m.winnerScore||m.loserScore) ? `${m.winnerScore}\u2013${m.loserScore}` : "";
const h2hSRs = m => (m.winnerSC||m.loserSC) ? `${m.winnerSC}\u2013${m.loserSC}` : "";
const h2hEvent = m => { const w=document.createElement("span"), b=document.createElement("button"); b.className="linkish"; b.textContent=m.event;
  b.addEventListener("click",()=>showEvent(m.event,m.season)); w.append(b, " "+m.season); return w; };

function renderH2HPair(mount){
  const u=H2H_UI, disc=u.disc, pick=document.createElement("div"); pick.className="h2hpick";
  const v=document.createElement("div"); v.className="v"; v.textContent="v";
  pick.append(h2hBox("First", u.a, a=>h2hGo({a})), v, h2hBox("Second", u.b, b=>h2hGo({b})));
  mount.appendChild(pick);
  if(!u.a) return h2hStart(mount);

  /* a name nobody has played under is said to be that, not "never met" */
  const A=h2hWho(u.a,disc), B=u.b ? h2hWho(u.b,disc) : null, lost=!A ? "a" : u.b && !B ? "b" : "";
  if(lost){
    const e=document.createElement("div"); e.className="empty"; const near=h2hNear(u[lost],disc);
    e.innerHTML=`<strong>${isPair(u[lost])?"No team":"No player"} called \u201c${esc(h2hName(u[lost]))}\u201d</strong>`
      +(msAllLoaded() ? near.length ? "Did you mean " : `Nobody has played ${disc.toLowerCase()} under that name.` : "Earlier seasons are still loading.");
    if(msAllLoaded()) near.forEach((n,i)=>{ const b=document.createElement("button"); b.type="button"; b.className="linkish"; b.textContent=h2hName(n.name);
      b.addEventListener("click",()=>h2hGo({[lost]:n.name})); e.append(i?(i===near.length-1?" or ":", "):"", b, i===near.length-1?"?":""); });
    mount.appendChild(e); return;
  }
  if(!B) return h2hEveryone(mount, A);
  if(A===B){
    const e=document.createElement("div"); e.className="empty"; e.innerHTML=`<strong>The same ${A.pair?"team":"player"} twice</strong>Pick somebody else for the second name.`;
    mount.appendChild(e); return;
  }
  h2hPair(mount, A, B);
}

/* ---------- two of them ---------- */
/* What their meetings say, as rows of label, one side, the other side and who
   is ahead (1 the first, -1 the second). */
function h2hRows(meets){
  const out=[], row=(label,list)=>{ if(!list.length) return; const a=list.filter(x=>x.won).length, b=list.length-a; out.push([label, String(a), String(b), Math.sign(a-b)]); };
  const type=x=>eventType(x.m), surf=s=>meets.filter(x=>surfaceOf(x.m)===s);
  row("ATP events", meets.filter(x=>type(x)==="atp")); row("Grand Slams", meets.filter(x=>REC_SLAMS[x.m.event]));
  row("Challengers", meets.filter(x=>type(x)==="ch")); row("Team events and exhibitions", meets.filter(x=>type(x)==="team"));
  SURFACES.forEach(s=>row(SURFACE_NAME[s], surf(s)));
  row("Finals", meets.filter(x=>x.m.stage==="Main" && titleFinal(x.m)));
  row("Qualifying", meets.filter(x=>!isMainDraw(x.m)));
  if(meets.length>10) row("Last 10", meets.slice(-10));
  const run=w=>{ let n=0, best=0; meets.forEach(x=>{ n=x.won===w?n+1:0; best=Math.max(best,n); }); return best; };
  if(meets.length>2){ const a=run(true), b=run(false); out.push(["Longest run", String(a), String(b), Math.sign(a-b)]); }
  /* 1–0 is a result and not a score */
  const sc=meets.filter(x=>x.m.winnerScore+x.m.loserScore>1);
  row("After a level score", sc.filter(x=>x.m.winnerScore===x.m.loserScore));
  if(sc.length>1){ const s=w=>sc.reduce((n,x)=>n+(x.won===w?x.m.winnerScore:x.m.loserScore),0)/sc.length, a=s(true).toFixed(1), b=s(false).toFixed(1);
    out.push(["Right picks a match", a, b, Math.sign(a-b)]); }
  return out;
}
/* The two careers beside each other, as the Players and Teams tabs have them. */
function h2hCareers(A, B, disc){
  const get=(e,lv)=>disc==="Singles" ? withRank(derivePlayers("","",lv),"Singles").find(r=>r.key===e.key)
    : e.pair ? deriveTeams("","",lv,false).find(r=>r.key===e.key) : withRank(deriveTeams("","",lv,true),"Doubles").find(r=>r.key===e.key);
  let lv="atp", a=get(A,lv), b=get(B,lv);
  if(!a && !b){ lv="all"; a=get(A,lv); b=get(B,lv); }
  const z={w:0,l:0,titles:0,finals:0,slams:0,masters:0,pct:-1,picks:"",active:"",played:0}; a=a||z; b=b||z;
  const rows=[], add=(label,f,show,low)=>{ const x=f(a), y=f(b), none=v=>v===""||v==null||v<0&&f!==pk; if(none(x)&&none(y)) return;
    const num=v=>none(v) ? (low?1e9:-1e9) : +v; rows.push([label, none(x)?"\u2014":show?show(x):String(x), none(y)?"\u2014":show?show(y):String(y), Math.sign(low?num(y)-num(x):num(x)-num(y))]); };
  const pk=r=>r.picks, no1=e=>{ const c=rankCareers(disc).get(e.key); return c?c.no1:0; };
  if(!A.pair && !B.pair){
    const nr=r=>r.rankNow||1e6; add("Ranking now", nr, v=>v===1e6?"NR":"#"+v, true); add("Career high", r=>r.high, v=>"#"+v, true);
    if(no1(A)||no1(B)) rows.push(["Weeks at no. 1", String(no1(A)), String(no1(B)), Math.sign(no1(A)-no1(B))]);
  }
  add("Titles", r=>r.titles); if(a.slams||b.slams) add("Grand Slam titles", r=>r.slams); if(a.masters||b.masters) add("Masters titles", r=>r.masters);
  add("Finals", r=>r.titles+r.finals);
  rows.push(["Won and lost", `${a.w}\u2013${a.l}`, `${b.w}\u2013${b.l}`, 0]);
  add("Win rate", r=>r.pct<0?"":Math.round(r.pct*100), v=>v+"%");
  if(disc==="Singles") rows.push(["Against the top 10", `${a.t10w||0}\u2013${a.t10l||0}`, `${b.t10w||0}\u2013${b.t10l||0}`, 0]);
  add("Picks against the average", pk, signed);
  add("Tournaments", r=>r.played); rows.push(["Seasons", a.active||"\u2014", b.active||"\u2014", 0]);
  return {rows, lv};
}
function h2hTable(rows){
  const t=document.createElement("table"); t.className="h2hcmp";
  t.innerHTML="<tbody>"+rows.map(([l,a,b,up])=>`<tr><td class="a${up>0?" up":""}">${esc(a)}</td><td>${esc(l)}</td><td class="b${up<0?" up":""}">${esc(b)}</td></tr>`).join("")+"</tbody>";
  return t;
}
/* "Gallina leads 15–9. They last met at Montreal 2026 (R32), where Gallina won 20–6." */
function h2hSays(A, B, s){
  const n=s.meets.length, a=h2hName(A.name), b=h2hName(B.name), many=e=>e.pair;
  if(!n) return `${a} and ${b} have never met in ${A.pair||B.pair||H2H_UI.disc==="Doubles"?"doubles":"singles"}.`;
  const lead=s.aw===s.bw ? `Level at ${s.aw}\u2013${s.bw}.` : `${s.aw>s.bw?a:b} ${many(s.aw>s.bw?A:B)?"lead":"leads"} ${Math.max(s.aw,s.bw)}\u2013${Math.min(s.aw,s.bw)}.`;
  const x=s.meets[n-1], who=x.won?a:b, sc=h2hScore(x.m);
  let run=0; for(let i=n-1;i>=0 && s.meets[i].won===x.won;i--) run++;
  return `${lead} ${n>1?"They last met":"They met"} at ${h2hAt(x.m)} (${roundOf(x.m)}), where ${who} won${sc?" "+sc:""}.`
    +(run>1 && run<n ? ` ${who} ${many(x.won?A:B)?"have":"has"} won the last ${run}.` : "");
}

/* a heading across a table, before the nth row */
function h2hSub(table, n, text){
  const tr=document.createElement("tr"), td=document.createElement("td"); tr.className="sub"; td.colSpan=table.querySelectorAll("thead th").length; td.textContent=text; tr.appendChild(td);
  const body=table.querySelector("tbody"); body.insertBefore(tr, body.children[n]||null);
}

function h2hTools(link, post, pic){
  const w=document.createElement("div"); w.className="h2htools";
  if(link){ const b=document.createElement("button"); b.type="button"; b.className="btn sm"; b.textContent="Copy link";
    b.addEventListener("click",()=>copyText(siteLink(link)).then(()=>{ b.textContent="Copied"; },()=>{ b.textContent="Couldn\u2019t copy"; }).then(()=>setTimeout(()=>{ b.textContent="Copy link"; },1800)));
    w.appendChild(b); }
  w.append(mtfButton(post), pictureButton(pic,"",undefined,true));
  return w;
}

function h2hPair(mount, A, B){
  const disc=H2H_UI.disc, dbl=disc==="Doubles", s=h2hSummary(A.name, B.name, disc), n=s.meets.length;
  const a=h2hName(A.name), b=h2hName(B.name), says=h2hSays(A,B,s);
  const head=document.createElement("div"); head.className="h2hhead";
  const now=new Map(((latestWeek(disc)||{}).list||[]).map(r=>[keyOf(r.name), r.rank]));
  const card=e=>{ const d=document.createElement("div"); d.className="nm"+(e.pair?" pair":""); d.appendChild(nameLinks(e.name,disc));
    const c=e.pair ? "" : canonCountry(e.name)||"", rk=e.pair ? "" : now.has(e.key) ? "#"+now.get(e.key)+" now" : "not ranked";
    if(c||rk){ const sm=document.createElement("small"); sm.textContent=[c,rk].filter(Boolean).join(" \u00b7 "); d.appendChild(sm); } return d; };
  const sc=document.createElement("div"); sc.className="sc";
  sc.innerHTML=`<b class="a${s.aw>s.bw?" up":""}">${s.aw}</b><i>\u2013</i><b class="b${s.bw>s.aw?" up":""}">${s.bw}</b>`;
  head.append(card(A), sc, card(B));
  if(n>1){ const st=document.createElement("div"); st.className="h2hstrip"; st.setAttribute("role","img"); st.setAttribute("aria-label","Every meeting, oldest first");
    s.meets.forEach(x=>{ const c=document.createElement("span"); if(!x.won) c.className="b"; c.title=`${h2hAt(x.m)} ${roundOf(x.m)}: ${x.won?a:b} ${h2hScore(x.m)}`.trim(); st.appendChild(c); });
    head.appendChild(st); }
  mount.appendChild(head);

  const p=document.createElement("p"); p.className="h2hsay"; p.textContent=says+(n>1?" The squares run from their first meeting to their latest.":""); mount.appendChild(p);
  if(!msAllLoaded()){ const w=document.createElement("p"); w.className="hint"; w.textContent="Earlier seasons are still loading, so this will grow."; mount.appendChild(w); }

  /* the other game, and the times they were on the same side */
  const cross=document.createElement("p"); cross.className="h2hsay"; cross.style.marginTop="0";
  const link=(text,to)=>{ const x=document.createElement("button"); x.type="button"; x.className="linkish"; x.textContent=text; x.addEventListener("click",()=>h2hGo(to)); return x; };
  const other=dbl?"Singles":"Doubles", single=!A.pair && !B.pair;
  const cnt=k=>`${k} time${k===1?"":"s"}`;
  let mates=[];
  if(single){
    const o=h2hSummary(A.name,B.name,other); mates=h2hTogether(A.name,B.name);
    if(o.meets.length) cross.append(`In ${other.toLowerCase()} they have met `, link(cnt(o.meets.length), {disc:other}), ` (${o.aw}\u2013${o.bw}).`);
    if(mates.length && !dbl) cross.append(`${o.meets.length?" ":""}They have also `, link(`played ${mates.length} doubles match${mates.length===1?"":"es"} together`, {disc:"Doubles"}), ".");
    if(cross.childNodes.length) mount.appendChild(cross);
  }

  const rows=h2hRows(s.meets);
  const post=()=>{
    const c=h2hCareers(A,B,disc), last=s.meets.slice(-5).reverse();
    return [bb(`${a} v ${b}: ${s.aw}\u2013${s.bw} (${disc.toLowerCase()})`), says, ...(rows.length?["",...rows.map(r=>`${r[0]}: ${r[1]}\u2013${r[2]}`)]:[]),
      ...(last.length?["",bb(n>5?"Last five":"Meetings"),...last.map(x=>`${h2hAt(x.m)} ${roundOf(x.m)}: ${h2hName(sideOf(x.m,"winner"))} d. ${h2hName(sideOf(x.m,"loser"))}${h2hScore(x.m)?" "+rrScore(x.m):""}`)]:[]),
      "", bb(`Careers (${c.lv==="atp"?"ATP main draws":"main draws, all events"})`), ...c.rows.map(r=>`${r[0]}: ${r[1]} v ${r[2]}`), "", siteLink(h2hHash())].join("\n"); };
  mount.appendChild(h2hTools(h2hHash(), post, ()=>({title:`${a} v ${b}`, file:[a,"v",b,disc], make:()=>{
    const c=h2hCareers(A,B,disc), t=tableOf([{k:"0",h:"",render:r=>esc(r[0])},{k:"1",h:a,cls:"num",render:r=>esc(r[1])},{k:"2",h:b,cls:"num",render:r=>esc(r[2])}], [...rows,...c.rows]);
    [...t.querySelectorAll("tbody tr")].forEach((tr,i)=>{ const up=[...rows,...c.rows][i][3]; if(up) tr.children[up>0?1:2].classList.add("hi"); });
    h2hSub(t, rows.length, `Careers, ${c.lv==="atp"?"ATP main draws":"main draws at all events"}`); if(rows.length) h2hSub(t, 0, "Their meetings");
    return tablePicture(`Head to head \u00b7 ${disc}`, `${a} ${s.aw}\u2013${s.bw} ${b}`, says, t.querySelector("table")); }})));

  const grid=document.createElement("div"); grid.className="h2hgrid"; mount.appendChild(grid);
  const box=(title,node,note)=>{ const d=document.createElement("div"), h=document.createElement("h3"); h.className="sec"; h.textContent=title; d.append(h);
    if(node) d.append(node); if(note){ const q=document.createElement("p"); q.className="hint"; q.textContent=note; d.append(q); } grid.appendChild(d); return d; };
  if(rows.length) box("Their meetings", h2hTable(rows));
  /* the careers come from the tables behind the Players and Teams tabs, which take a moment the first time */
  const cb=box("Their careers"), wait=document.createElement("p"); wait.className="hint"; wait.textContent="Working them out\u2026"; cb.appendChild(wait);
  setTimeout(()=>{ if(!cb.isConnected) return; const c=h2hCareers(A,B,disc); wait.className="hint";
    wait.textContent=c.lv==="atp" ? `ATP main draws, as on the ${dbl?"Teams":"Players"} tab.` : "Main draws at every event, as neither has played an ATP main draw.";
    cb.insertBefore(h2hTable(c.rows), wait); }, 20);

  if(n){
    const h=document.createElement("h3"); h.className="sec"; h.textContent=`Meetings \u2014 ${n}`; mount.appendChild(h);
    const won=x=>{ const w=document.createElement("span"), i=document.createElement("i"); i.className="h2hw"+(x.won?"":" b"); w.append(i, nameLinks(sideOf(x.m,"winner"),disc)); return w; };
    const t=tableOf([{k:"e",h:"Tournament",render:x=>h2hEvent(x.m)}, {k:"s",h:"Surface",cls:"wide",render:x=>esc(SURFACE_NAME[surfaceOf(x.m)]||"\u2014")},
      {k:"r",h:"Round",cls:"rnd",render:x=>esc(roundOf(x.m))}, {k:"c",h:"Score",cls:"mono",render:x=>h2hScore(x.m)||"\u2014"}, {k:"w",h:"Won by",render:won},
      ...(dbl && !(A.pair && B.pair) ? [{k:"l",h:"Against",render:x=>nameLinks(sideOf(x.m,"loser"),disc)}] : []), {k:"q",h:"SRs",cls:"mono wide",render:x=>h2hSRs(x.m)||"\u2014"}], s.meets.slice().reverse());
    t.classList.add("fit"); mount.appendChild(t);
    const q=document.createElement("p"); q.className="hint"; q.textContent="Every meeting counts, qualifying included. SRs, the right set scores, are on the site from mid-2018."; mount.appendChild(q);
  }

  /* on the same side */
  if(dbl && mates.length){
    const w=mates.filter(x=>x.won).length, l=mates.length-w, ti=mates.filter(x=>x.won && x.m.stage==="Main" && titleFinal(x.m)), ys=[...new Set(mates.map(x=>x.m.season))].sort();
    const h=document.createElement("h3"); h.className="sec"; h.textContent="As partners"; mount.appendChild(h);
    const q=document.createElement("p"); q.className="h2hsay";
    q.append(`${w}\u2013${l} together, qualifying included, ${ys.length>1?`from ${ys[0]} to ${ys[ys.length-1]}`:`in ${ys[0]}`}. `
      +(ti.length ? `${ti.length} title${ti.length===1?"":"s"}: ${ti.slice().reverse().slice(0,6).map(x=>h2hAt(x.m)).join(", ")}${ti.length>6?` and ${ti.length-6} more`:""}. ` : "No titles. "));
    q.append(link("See the team against everyone", {a:canonTeam(A.name+"/"+B.name), b:""})); mount.appendChild(q);
  }
}

/* ---------- one of them against everyone ---------- */
function h2hEveryone(mount, A){
  const u=H2H_UI, disc=u.disc, dbl=disc==="Doubles", teams=dbl && u.vs==="teams", is=h2hIs(A.name,disc), who=h2hIndex(disc).who, by=new Map();
  h2hIndex(disc).list.forEach(e=>{
    const won=is(e,true); if(!won && !is(e,false)) return;
    (teams ? [won?e.l:e.w] : won?e.L:e.W).forEach(k=>{ let o=by.get(k); if(!o) by.set(k, o={key:k, name:who.get(k).name, n:0, w:0, l:0}); o.n++; won?o.w++:o.l++; o.last=e.m; o.lastWon=won; });
  });
  const now=new Map(((latestWeek(disc)||{}).list||[]).map(r=>[keyOf(r.name), r.rank]));
  const rows=[...by.values()]; rows.forEach((r,i)=>{ r.pct=r.w/r.n; r.on=whenOf(r.last.event,r.last.season); r.rank=now.get(r.key)||""; });
  const nm=h2hName(A.name), many=rows.filter(r=>r.n>=5), record=r=>`${h2hName(r.name)}, ${r.w}\u2013${r.l}`;

  const h=document.createElement("h3"); h.className="sec"; h.style.marginTop="6px"; h.textContent=`${nm} against everyone`; mount.appendChild(h);
  const g=document.createElement("div"); g.className="statgrid";
  const top=(list,f)=>list.slice().sort(f)[0], most=top(rows,(a,b)=>b.n-a.n||b.on.localeCompare(a.on)), best=top(many,(a,b)=>b.pct-a.pct||b.n-a.n), worst=top(many,(a,b)=>a.pct-b.pct||b.n-a.n);
  [["Opponents", rows.length.toLocaleString(), `${rows.reduce((s,r)=>s+(r.w>r.l),0)} with a winning record`],
   most&&["Met most", String(most.n), record(most)], best&&["Best record", Math.round(best.pct*100)+"%", record(best)],
   worst&&worst!==best&&["Hardest to beat", Math.round(worst.pct*100)+"%", record(worst)]].filter(Boolean).forEach(([k,v,note])=>{
    const c=document.createElement("div"); c.className="stat"; c.innerHTML=`<span class="k">${esc(k)}</span><span class="v">${esc(v)}</span><span class="note">${esc(note)}</span>`; g.appendChild(c); });
  mount.appendChild(g);

  /* a percentage from one match says little, so sorting by it asks for five */
  let min=u.min||1, auto=false;
  if(!u.min && u.sort.k==="pct"){ for(const m of [5,3,2]) if(rows.some(r=>r.n>=m)){ min=m; auto=true; break; } }
  const val=(r,k)=>k==="name" ? r.name.toLowerCase() : r[k], up=u.sort.dir;
  const list=rows.filter(r=>r.n>=min).sort((a,b)=>{ const k=u.sort.k, x=val(a,k), y=val(b,k);
    if(k==="rank" && (x===""||y==="")) return (x==="")-(y==="") || b.n-a.n;
    return (x<y?-1:x>y?1:0)*up || b.n-a.n || (a.name.toLowerCase()<b.name.toLowerCase()?-1:1); });

  const bar=document.createElement("div"); bar.className="h2hbar"; const left=document.createElement("div"); left.style.cssText="display:flex;gap:10px;flex-wrap:wrap";
  if(dbl) left.appendChild(field("Opponents", selectOf([["players","Players"],["teams","Teams"]], u.vs, v=>{ u.vs=v; u.all=false; renderH2H(); })));
  left.appendChild(field("Met at least", selectOf([["0","Any"],["2","2 times"],["3","3 times"],["5","5 times"],["10","10 times"]], String(u.min), v=>{ u.min=+v; u.all=false; renderH2H(); })));
  const cols=[{k:"_rk",h:"#",cls:"num rk wide"},{k:"name",h:teams?"Team":"Opponent",render:r=>{ const b=document.createElement("button"); b.type="button"; b.className="linkish"; b.textContent=h2hName(r.name);
      b.addEventListener("click",()=>h2hGo({b:r.name})); return b; }, csv:r=>h2hName(r.name)},
    {k:"n",h:"Met",cls:"num",desc:true},{k:"w",h:"Won",cls:"num",desc:true},{k:"l",h:"Lost",cls:"num",desc:true},{k:"pct",h:"Win %",cls:"num",desc:true,render:r=>Math.round(r.pct*100)+"%",csv:r=>Math.round(r.pct*100)+"%"},
    ...(teams?[]:[{k:"rank",h:"Ranking",cls:"num wide",render:r=>r.rank?"#"+r.rank:"NR",csv:r=>r.rank?"#"+r.rank:"NR"}]),
    {k:"on",h:"Last met",cls:"wide",desc:true,render:r=>{ const w=document.createElement("span"); w.append(r.lastWon?"Won, ":"Lost, ", h2hEvent(r.last)); return w; },csv:r=>`${r.lastWon?"won":"lost"}, ${h2hAt(r.last)}`}];
  const out=list.map((r,i)=>({...r,_rk:i+1})), sorted=(cols.find(c=>c.k===u.sort.k)||{}).h;
  const words=[disc.toLowerCase(), min>1?`met at least ${min} times`:"", u.sort.k==="n"&&up<0?"":`by ${sorted.toLowerCase()}`].filter(Boolean).join(", ");
  const short=cols.filter(c=>c.k!=="on"&&c.k!=="rank");
  bar.append(left, h2hTools(h2hHash(), ()=>[bb(`${nm} against everyone (${words})`), ...out.slice(0,25).map(r=>`${r._rk}. ${h2hName(r.name)}: ${r.w}\u2013${r.l}`), "", siteLink(h2hHash())].join("\n"),
    ()=>({title:`${nm} against everyone`, file:[nm,"head to head",disc], make:()=>tablePicture(`Head to head \u00b7 ${disc}`, `${nm} against everyone`, words.charAt(0).toUpperCase()+words.slice(1), tableOf(short.map(c=>c.k===u.sort.k?{...c,cls:(c.cls||"")+" rv"}:c), out.slice(0,10)).querySelector("table"))})));
  mount.appendChild(bar);

  const cap=50, t=tableOf(cols, u.all?out:out.slice(0,cap), {sort:u.sort, onSort:c=>{ if(c.k==="_rk") return;
    u.sort={k:c.k, dir:u.sort.k===c.k ? -u.sort.dir : c.desc?-1:1}; renderH2H(); }});
  t.classList.add("fit"); mount.appendChild(t);
  const p=document.createElement("p"); p.className="hint";
  p.append(`${Math.min(u.all?1e9:cap,out.length).toLocaleString()} of ${out.length.toLocaleString()}`+(auto?`, leaving out anyone met under ${min} times`:"")+". Every meeting counts, qualifying included. Choose a name to see the matches.");
  if(!u.all && out.length>cap){ const b=document.createElement("button"); b.type="button"; b.className="linkish"; b.textContent=`Show all ${out.length.toLocaleString()}`; b.addEventListener("click",()=>{ u.all=true; const y=scrollY; renderH2H(); scrollTo(0,y); }); p.append(" ", b); }
  mount.appendChild(p);
}

/* ---------- nobody yet: rivalries still going ---------- */
function h2hStart(mount){
  const disc=H2H_UI.disc, dbl=disc==="Doubles", p=document.createElement("p"); p.className="lede";
  p.textContent=dbl ? "Pick one player or team to see their record against everyone, or two to compare them. For two players, their partners don\u2019t matter."
    : "Pick one player to see their record against everyone, or two to compare them.";
  mount.appendChild(p);
  if(!msAllLoaded()) return;
  const now=recNow(dbl?"Teams":"Singles"), ix=h2hIndex(disc), by=new Map();
  ix.list.forEach(e=>{ if(!now.has(e.w) || !now.has(e.l) || e.w===e.l) return; const a=e.w<e.l?e.w:e.l, b=a===e.w?e.l:e.w, k=a+"||"+b;
    let r=by.get(k); if(!r) by.set(k, r={a,b,aw:0,bw:0}); a===e.w?r.aw++:r.bw++; r.last=e.m; });
  const rows=[...by.values()].map(r=>{ const f=r.aw>=r.bw; return {a:ix.who.get(f?r.a:r.b).name, b:ix.who.get(f?r.b:r.a).name, n:r.aw+r.bw, rec:`${Math.max(r.aw,r.bw)}\u2013${Math.min(r.aw,r.bw)}`, last:r.last, on:whenOf(r.last.event,r.last.season)}; })
    .sort((x,y)=>y.n-x.n || y.on.localeCompare(x.on)).slice(0,20);
  if(!rows.length) return;
  const h=document.createElement("h3"); h.className="sec"; h.textContent="Rivalries still going"; mount.appendChild(h);
  const t=tableOf([{k:"a",h:"Rivalry",render:r=>{ const b=document.createElement("button"); b.type="button"; b.className="linkish"; b.textContent=`${h2hName(r.a)} v ${h2hName(r.b)}`; b.addEventListener("click",()=>h2hGo({a:r.a,b:r.b})); return b; }},
    {k:"n",h:"Met",cls:"num"},{k:"rec",h:"Record",cls:"mono"},{k:"last",h:"Last met",cls:"wide",render:r=>h2hEvent(r.last)}], rows);
  t.classList.add("fit"); mount.appendChild(t);
  const q=document.createElement("p"); q.className="hint"; q.textContent=dbl?"The teams who have met most, where both have played together in the past year.":"The players who have met most, where both are on the newest ranking list."; mount.appendChild(q);
}

/* ---------- a whole draw ---------- */
/* Reads a posted draw a line at a time and keeps its order. A line needs only
   two names with "vs." between them: the score and the SRs may be missing. */
const H2H_OPEN = /^(q|ll|alt|wc|se|qualifier|lucky loser|bye|tbd|tba|to be decided|winner\b.*|\?+|-+)\s*#?\d*$/i;
function h2hReadDraw(text){
  const rows=[], missed=[]; let disc="Singles", round="", open=0;
  String(text).split(/\r?\n/).forEach(raw=>{
    let t=raw.replace(/\[\/?[A-Za-z]+(=[^\]]*)?\]/g,"").replace(/[\u200b-\u200d\ufeff]/g,"").trim(); if(!t) return;
    const sc=t.match(/^(\d+)\s*:\s*(\d+)\s*[|lI\u2502]\s*/); if(sc) t=t.slice(sc[0].length);
    const line=t.replace(/\s*[-,\u2013]?\s*#?\s*SRs?\s*[:(]?\s*\d+\s*[-:/]\s*\d+.*$/i,"").replace(/\s*[-,\u2013]?\s*#?\s*SRs?\s*:?\s*$/i,"").trim();
    const cc="\\([A-Z?]{2,3}(?:\\s*\\/\\s*[A-Z?]{2,3})?\\)";
    const m=line.match(/^(.+?)\s+vs\.?\s+(.+)$/i) || line.match(/^(.+?)\s+v\.?\s+(.+)$/i) || line.match(new RegExp(`^(.+?${cc})\\s*[-\\u2013]\\s*(.+?${cc}.*)$`));
    if(!m){
      const h=parseHeaderLine(t);
      if(h){ if(h.disc) disc=h.disc; if(h.banner){ round=""; return; }
        if(h.numbered!==undefined){ round=(h.qual?"QR":"R")+h.numbered; return; }
        const i=roundInfo(h.label, h.qual?"Qualifying":""); if(i){ round=i.name; return; } }
      if(sc || /\bvs\b/i.test(t) || (t.match(/\([A-Z?]{3}\)/g)||[]).length>1) missed.push(raw.trim());
      return;
    }
    const A=parseSide(m[1].replace(/^\d+\s*[.)]\s+/,"")), B=parseSide(m[2]);
    if([A,B].some(x=>x.bye || !x.name || x.name.split("/").every(n=>H2H_OPEN.test(n.trim())))){ open++; return; }
    const d=isPair(A.name)||isPair(B.name) ? "Doubles" : "Singles", nm=x=>d==="Doubles"?canonTeam(x.name):canonName(x.name);
    rows.push({round, disc:d, a:nm(A), b:nm(B), sa:A.seed, sb:B.seed, done:!!sc && +sc[1]+ +sc[2]>0});
  });
  rows.forEach(r=>{ const s=h2hSummary(r.a,r.b,r.disc), x=s.meets[s.meets.length-1]; r.aw=s.aw; r.bw=s.bw; r.n=s.meets.length; r.last=x?x.m:null; r.lastBy=x?(x.won?r.a:r.b):"";
    r.fresh=[r.a,r.b].filter(n=>!h2hWho(n,r.disc) && (!isPair(n) || n.split("/").some(p=>!h2hWho(p,r.disc)))); });
  return {rows, missed, open};
}
function renderH2HDraw(mount){
  const u=H2H_UI, p=document.createElement("p"); p.className="lede";
  p.textContent="Paste a posted draw to see the record between the two sides of every match. Singles and doubles can go in together.";
  mount.appendChild(p);
  const ta=document.createElement("textarea"); ta.spellcheck=false; ta.style.height=u.rows?"110px":"180px"; ta.value=u.drawText; ta.setAttribute("aria-label","The draw");
  ta.placeholder="R32\n00:00 | Player (GBR) vs. Other (USA) #SRs: 0-0\n\u2026";
  mount.appendChild(ta);
  const nm=document.createElement("input"); nm.type="text"; nm.value=u.drawName; nm.placeholder="Brisbane 2027"; nm.addEventListener("input",()=>{ u.drawName=nm.value; });
  const bar=document.createElement("div"); bar.className="h2hbar"; const btns=document.createElement("div"); btns.style.cssText="display:flex;gap:8px";
  const go=document.createElement("button"); go.type="button"; go.className="btn primary"; go.textContent="Look up";
  go.addEventListener("click",()=>{ u.drawText=ta.value; u.rows=h2hReadDraw(ta.value); u.played=false; renderH2H(); });
  const clr=document.createElement("button"); clr.type="button"; clr.className="btn"; clr.textContent="Clear"; clr.addEventListener("click",()=>{ u.drawText=""; u.drawName=""; u.rows=null; renderH2H(); });
  btns.append(go, clr); bar.append(field("Tournament, for the post", nm), btns); mount.appendChild(bar);
  if(!u.rows) return;
  const R=u.rows, todo=R.rows.filter(r=>!r.done), mixed=todo.length && todo.length<R.rows.length, list=mixed && !u.played ? todo : R.rows;
  const say=(k,one,more)=>`${k} ${k===1?one:more}`;

  if(!R.rows.length){
    const e=document.createElement("div"); e.className="empty"; e.innerHTML="<strong>No matches found</strong>Each match needs a line of its own, with \u201cvs.\u201d between the two names.";
    mount.appendChild(e);
  } else {
    const first=list.filter(r=>!r.n).length, note=document.createElement("p"); note.className="h2hsay";
    note.textContent=say(list.length,"match","matches")+(first?`, ${say(first,"first meeting","first meetings")}`:"")+"."+(R.open?` ${say(R.open,"line","lines")} with a bye or a qualifier to come left out.`:"");
    if(mixed){ const b=document.createElement("button"); b.type="button"; b.className="linkish"; b.textContent=u.played?"Only the matches still to play":`Show the ${R.rows.length-todo.length} already played too`;
      b.addEventListener("click",()=>{ u.played=!u.played; renderH2H(); }); note.append(" ", b); }
    mount.appendChild(note);
    const both=new Set(list.map(r=>r.disc)).size>1, title=(u.drawName.trim()?u.drawName.trim()+": ":"")+"head to heads";
    const seed=(s,n)=>(s?`(${s}) `:"")+h2hName(n), last=r=>r.n ? `${h2hName(r.lastBy)} won at ${h2hAt(r.last)} (${roundOf(r.last)})` : r.fresh.length ? `${r.fresh.map(h2hName).join(" and ")} ${r.fresh.length>1?"are":"is"} new to the site` : "First meeting";
    const cols=[...(list.some(r=>r.round)?[{k:"round",h:"Round",cls:"rnd",render:r=>esc(r.round||"\u2014")}]:[]),
      {k:"a",h:"Match",render:r=>{ const w=document.createElement("span"), side=(s,n)=>{ if(s){ const d=document.createElement("span"); d.className="dim"; d.textContent=`(${s}) `; w.append(d); } w.append(nameLinks(n,r.disc)); };
        side(r.sa,r.a); w.append(" v "); side(r.sb,r.b); return w; }},
      {k:"rec",h:"Record",cls:"mono",render:r=>{ if(!r.n) return "\u2014"; const b=document.createElement("button"); b.type="button"; b.className="linkish"; b.textContent=`${r.aw}\u2013${r.bw}`; b.title="Compare them"; b.addEventListener("click",()=>h2hGo({a:r.a,b:r.b,disc:r.disc})); return b; }},
      {k:"last",h:"Last meeting",render:r=>r.n?esc(last(r)):`<span class="dim">${esc(last(r))}</span>`}];
    const post=()=>{ const o=[bb(title.charAt(0).toUpperCase()+title.slice(1))]; let at=null;
      list.forEach(r=>{ const h=[r.disc,r.round].filter(Boolean).join(" "); if(h!==at){ at=h; o.push("", bb(h)); }
        o.push(`${seed(r.sa,r.a)} v ${seed(r.sb,r.b)}: `+(r.n ? `${r.aw}\u2013${r.bw}. ${last(r)}` : last(r).replace(/^First/,"first"))); });
      return o.concat("", siteLink("h2h")).join("\n"); };
    const make=rows=>{ const t=tableOf(cols, rows); if(both) for(let i=rows.length-1;i>=0;i--) if(!i || rows[i-1].disc!==rows[i].disc) h2hSub(t, i, rows[i].disc); return t; };
    const t=make(list); t.classList.add("fit");
    mount.appendChild(h2hTools("", post, ()=>({title, file:[title], make:()=>tablePicture("Head to head", title, `Every meeting on the site, qualifying included.${list.length>32?" The first 32 matches.":""}`, make(list.slice(0,32)).querySelector("table"))})));
    mount.appendChild(t);
  }
  if(R.missed.length){
    const d=document.createElement("details"); d.className="h2hmiss"; d.open=R.missed.length<6;
    d.innerHTML=`<summary>${esc(say(R.missed.length,"line","lines"))} couldn\u2019t be read</summary><ul>${R.missed.map(l=>`<li>${esc(l)}</li>`).join("")}</ul>`;
    mount.appendChild(d);
  }
}

/* ==================================================================
   DRAW LUCK
   Move the champion to every other slot in turn, swapping with whoever
   was there, and replay the whole draw from the recorded scores. A
   player can only win a round they actually have a score for, so nobody
   travels further than they really did. The count of slots the champion
   still wins from is how kind the draw was.
   ================================================================== */
const ORDER_MAIN = ["R512","R256","R128","R64","R32","R16","QF","SF","F"];

function drawTree(event, season, disc){
  /* A bye recorded as a 0:0 match isn't a contest. Left in, it seats the
     player in the opening round with a score of nothing, so relocating them
     anywhere real would lose every time. */
  const isByeRow = m => m.isBye || /^bye(\/bye)?$/i.test(String(m.winner).trim())
                     || /^bye(\/bye)?$/i.test(String(m.loser).trim());
  const ms=MATCHES.filter(m=>m.event===event && (!season||m.season===season)
                            && m.disc===disc && m.stage==="Main" && !isByeRow(m));
  if(!ms.length) return null;
  const rounds=ORDER_MAIN.filter(r=>ms.some(m=>m.round===r));
  const fin=ms.find(m=>m.round===rounds[rounds.length-1]);
  if(!fin || rounds[rounds.length-1]!=="F") return null;

  const wonAt=new Map();                 // "key|round" -> match
  ms.forEach(m=>wonAt.set(idOf(m.winner,disc)+"|"+m.round, m));

  /* Plenty of matches were settled by something the figures don't carry \u2014 a
     PTS tiebreak, a countback. Where the two really did meet in that round the
     recorded result stands, so replaying an untouched draw reproduces it
     exactly. Only invented pairings fall back to comparing figures. */
  const played=new Map();
  ms.forEach(m=>{
    const a=idOf(m.winner,disc), b=idOf(m.loser,disc);
    played.set([m.round,a,b].sort().join("|"), a);
  });

  /* Each player's own figures, round by round. */
  const score=new Map();
  ms.forEach(m=>{
    const setOne=(k,r,a,b,c)=>{ if(!score.has(k)) score.set(k,{}); score.get(k)[r]={s:a,sr:b,st:c}; };
    setOne(idOf(m.winner,disc), m.round, m.winnerScore, m.winnerSC, 0);
    if(!m.isBye) setOne(idOf(m.loser,disc), m.round, m.loserScore, m.loserSC, 0);
  });

  let slots=[];
  /* entryIdx is the round the player actually joined at, which is not the same
     as the round the search was looking at: a player with no match at round i
     sat that round out and came in at i+1. */
  const leaf=(player, round, entryIdx)=>{
    const slot={player, entryIdx}; slots.push(slot); return {leaf:true, slot, round}; };

  function node(player, roundIdx){
    const round=rounds[roundIdx];
    const feeder=wonAt.get(idOf(player,disc)+"|"+round);
    if(!feeder) return leaf(player, round, roundIdx+1);      // sat this round out
    const other = idOf(feeder.winner,disc)===idOf(player,disc) ? feeder.loser : feeder.winner;
    /* At the opening round both players are seats in the draw. Treating only
       the winner as a seat halved every count: a 32-draw reported 16. */
    if(roundIdx===0)
      return {leaf:false, round, kids:[leaf(player, round, 0), leaf(other, round, 0)]};
    return {leaf:false, round, kids:[node(player, roundIdx-1), node(other, roundIdx-1)]};
  }
  const root={leaf:false, round:"F",
    kids:[node(fin.winner, rounds.length-2), node(fin.loser, rounds.length-2)]};
  /* Where the champion joined the draw. A seed who sat out the opening round
     would have done so from any seat, so they carry that bye with them rather
     than being asked to play a round they never played. */
  const ck=idOf(fin.winner, disc);
  const champSeat=slots.find(s=>idOf(s.player,disc)===ck);
  const champEntry = champSeat ? champSeat.entryIdx : 0;

  return {root, rounds, score, played, champEntry,
          champion:sideOf(fin,"winner"), disc, ms, slots};
}

function beats(A, B, round, score, disc, played){
  if(!A) return false;
  if(!B) return true;
  if(played){
    const hit=played.get([round, idOf(A,disc), idOf(B,disc)].sort().join("|"));
    if(hit) return hit===idOf(A,disc);
  }
  const a=(score.get(idOf(A,disc))||{})[round];
  const b=(score.get(idOf(B,disc))||{})[round];
  if(!a && !b) return false;
  if(!a) return false;                  // no figures for this round, so can't win it
  if(!b) return true;
  if(a.s!==b.s)   return a.s>b.s;
  if(a.sr!==b.sr) return a.sr>b.sr;
  return false;                          // dead level: the draw doesn't settle it, so no advance
}

function playOut(tree, swapA, swapB){
  const {score, disc, played, rounds, champEntry, champion}=tree;
  const sub = p => p===swapA ? swapB : p===swapB ? swapA : p;
  const ck = champion ? idOf(champion, disc) : null;
  function run(n){
    if(n.leaf) return sub(n.slot.player);
    const A=run(n.kids[0]), B=run(n.kids[1]);
    if(A===B) return A;
    /* Rounds the champion sat out originally are sat out here too. */
    const idx = rounds.indexOf(n.round);
    if(idx >= 0 && idx < champEntry){
      if(A && idOf(A,disc)===ck) return A;
      if(B && idOf(B,disc)===ck) return B;
    }
    if(beats(A,B,n.round,score,disc,played)) return A;
    if(beats(B,A,n.round,score,disc,played)) return B;
    return null;
  }
  return run(tree.root);
}

function drawLuck(event, season, disc, pool){
  const tree=drawTree(event, season, disc, pool);
  if(!tree) return null;
  const champ=tree.champion;
  const seats=tree.slots.map(s=>s.player);
  let wins=0, tested=0;
  const lost=[];
  seats.forEach(p=>{
    if(idOf(p,disc)===idOf(champ,disc)){ wins++; tested++; return; }
    tested++;
    const out=playOut(tree, champ, p);
    if(out && idOf(out,disc)===idOf(champ,disc)) wins++;
    else lost.push({swappedWith:p, wonBy: out ? sideOf({disc, winner:out},"winner") : "nobody"});
  });
  return {champion:champ, slots:tested, wins, pct: tested?wins/tested:0, lost, disc, event, season};
}

function luckTable(season){
  const out=[];
  /* Grouping once means each draw is built from its own handful of matches
     rather than filtering the entire archive per tournament. */
  const byEvent=new Map();
  MATCHES.forEach(m=>{
    if(season && m.season!==season) return;
    const k=m.event+"||"+(m.season||"");
    if(!byEvent.has(k)) byEvent.set(k,[]);
    byEvent.get(k).push(m);
  });
  [...byEvent.keys()].forEach(k=>{
    const [ev,se]=k.split("||");
    const pool=byEvent.get(k);
    ["Singles","Doubles"].forEach(disc=>{
      const r=drawLuck(ev, se, disc, pool);
      if(!r || r.slots<4) return;
      out.push({event:ev, season:se, disc, champion:r.champion,
        slots:r.slots, wins:r.wins, pct:Math.round(r.pct*100)});
    });
  });
  return out.sort((a,b)=>a.pct-b.pct || a.event.localeCompare(b.event));
}

/* ==================================================================
   PLAYER PROFILE
   Everything about one player on a single page: record, surfaces,
   titles, ranking, opponents and recent matches.
   ================================================================== */
/* year, type and open belong to the "Tournaments by year" section: the season
   shown ("" is the latest), the event type, and which tournaments are unfolded. */
const PROFILE = {name:null, disc:"Singles", year:"", type:"", open:new Set()};

/* Player and tournament pages have no tab in the nav, so clicking a button
   that isn't there did nothing at all: the page rendered behind whatever you
   were already looking at. */
/* A doubles side is two people, so it links as two names rather than one. */
function nameLinks(raw, disc){
  const wrap=document.createElement("span");
  if(disc!=="Doubles"){
    const nm=canonName(raw);
    const b=document.createElement("button"); b.className="linkish"; b.textContent=nm;
    b.addEventListener("click",()=>showPlayer(nm,"Singles"));
    wrap.appendChild(b);
    return wrap;
  }
  String(raw).split("/").forEach((p,i)=>{
    if(i){ const sep=document.createElement("span"); sep.className="dim"; sep.textContent=" / "; wrap.appendChild(sep); }
    const nm=canonName(p.trim());
    const b=document.createElement("button"); b.className="linkish"; b.textContent=nm;
    b.addEventListener("click",()=>showPlayer(nm,"Doubles"));
    wrap.appendChild(b);
  });
  return wrap;
}

/* Shows a page. The address is set by whoever opens it: clicking the tab here
   used to reset it, which lost the names in it and trapped the back button. */
function openView(name){
  viewOnly(name);
  if(EDIT) refreshAll(); else refreshView();
}

function showPlayer(name, disc){
  setHash(`player/${enc(canonName(name))}${disc&&disc!=="Singles"?"/"+enc(disc):""}`);
  if(PROFILE.name!==canonName(name)){ PROFILE.year=""; PROFILE.type=""; PROFILE.open.clear(); }
  PROFILE.name = canonName(name);
  PROFILE.disc = disc || "Singles";
  renderProfile();
  openView("player");
}

/* Every match a player appears in, either alone or as part of a team. */
function playerMatches(name, disc){
  const k=keyOf(name);
  return MATCHES.filter(m=>{
    if(m.disc!==disc || m.isBye) return false;
    const inSide = s => disc==="Doubles"
      ? String(m[s]).split("/").some(p=>keyOf(p.trim())===k)
      : keyOf(m[s])===k;
    return inSide("winner") || inSide("loser");
  });
}
const wonBy = (m, name) => {
  const k=keyOf(name);
  return m.disc==="Doubles"
    ? String(m.winner).split("/").some(p=>keyOf(p.trim())===k)
    : keyOf(m.winner)===k;
};

function renderProfile(){
  if(!viewOn("v-player")) return;
  const mount=$("playerMount"); if(!mount) return;
  mount.innerHTML="";
  const name=PROFILE.name;
  if(!name){
    mount.innerHTML=`<div class="empty"><strong>No player chosen</strong>Click a name anywhere on the site.</div>`;
    return;
  }
  const disc=PROFILE.disc;
  const ms=playerMatches(name, disc);

  const h=document.createElement("h3"); h.className="sec"; h.style.margin="0 0 2px";
  h.innerHTML=`${esc(name)} <span class="ctry" style="font-size:14px">${esc(canonCountry(name))}</span>`;
  mount.appendChild(h);

  /* Singles/Doubles on the left, the buttons on the right or, on a phone, below */
  const bar=document.createElement("div"); bar.style.cssText="display:flex;flex-wrap:wrap;align-items:flex-start;justify-content:space-between;gap:0 16px";
  const tools=document.createElement("div"); tools.style.cssText="display:flex;gap:8px;margin-bottom:14px";
  const share=document.createElement("button");
  share.className="btn sm";
  share.textContent="Copy link";
  share.addEventListener("click",()=>{
    const url=location.origin+location.pathname+"#player/"+enc(name);
    navigator.clipboard?.writeText(url);
    share.textContent="Copied"; setTimeout(()=>share.textContent="Copy link",1500);
  });
  tools.appendChild(share);

  const nav=document.createElement("div"); nav.className="subnav";
  ["Singles","Doubles"].forEach(d=>{
    const b=document.createElement("button"); b.textContent=d;
    b.setAttribute("aria-pressed", String(d===disc));
    const has=playerMatches(name,d).length;
    if(!has){ b.disabled=true; b.style.opacity=".45"; }
    b.addEventListener("click",()=>{ PROFILE.disc=d; renderProfile(); });
    nav.appendChild(b);
  });
  bar.append(nav, tools);
  mount.appendChild(bar);
  const ran=CALENDAR.filter(c=>c.manager && !toCome(c) && keyOf(c.manager)===keyOf(name)).length;
  if(ran){
    const q=document.createElement("p"); q.className="hint"; q.style.margin="0 0 14px";
    const b=document.createElement("button"); b.type="button"; b.className="linkish"; b.textContent=`${ran} ${ran===1?"tournament":"tournaments"}`;
    b.addEventListener("click",()=>showManager(name));
    q.append("Also a manager: has run ", b, "."); mount.appendChild(q);
  }

  if(!ms.length){
    /* added, not innerHTML+=, which would leave the buttons above dead */
    mount.insertAdjacentHTML("beforeend", `<div class="empty"><strong>No ${disc.toLowerCase()} matches</strong></div>`);
    return;
  }

  /* headline figures */
  const w=ms.filter(m=>wonBy(m,name)).length, l=ms.length-w;
  const main=ms.filter(m=>m.stage==="Main");
  const titles=newestFirst(main.filter(m=>titleFinal(m) && wonBy(m,name)));
  const finals=main.filter(m=>titleFinal(m) && !wonBy(m,name));
  const cups=teamTitles().filter(t=>t.players.some(p=>keyOf(p)===keyOf(name)));
  const semis =main.filter(m=>m.round==="SF" && !wonBy(m,name));
  const hist=playerHistory(disc, name);
  const stats=hist.length?historyStats(hist):null;
  const newest=latestWeek(disc);
  const live = stats && newest && stats.current.week===newest.name
               && (stats.current.season||"")===(newest.season||"");

  const grid=document.createElement("div"); grid.className="statgrid";
  const cards=[
    ["Record", `${w}\u2013${l}`, ms.length+" matches"],
    ["Win rate", ms.length?Math.round(w/ms.length*100)+"%":"\u2014", ""],
    ["Titles", String(titles.length), titles.length?titles[0].event+" "+titles[0].season:""],
    ["Finals lost", String(finals.length), ""],
    ["Semis lost", String(semis.length), ""]
  ];
  if(cups.length) cards.push(["Team titles", String(cups.length),
    cups.map(t=>t.event+" "+t.season).join(", ")]);
  const awards=playerAwards(name);
  const won=awards.filter(a=>!a.sour);
  if(won.length) cards.push(["Awards", String(won.length),
    won[0].award+" "+won[0].season]);
  const board=staffCard(name);
  if(board) cards.push(board);
  if(stats) cards.push(
    ["Ranking", live?"#"+stats.current.rank:"NR", live?histLabel(stats.current):"not ranked since "+histLabel(stats.current)],
    ["Career high", "#"+stats.careerHigh.rank, histLabel(stats.careerHigh)]);
  const pk=newPicks(), pix=pickIndex();
  ms.forEach(m=>{ const p=pix.get(m), won=wonBy(m,name); if(p) addPicks(pk, p[won?0:1], won); });
  if(pk.n>=PICK_MIN){
    cards.push(["Picks vs average", signed(pickPct(pk)), `right picks against the rest of the round, over ${pk.n.toLocaleString()} rounds`]);
    if(pk.sn>=PICK_MIN) cards.push(["Set scores vs average", signed(setsPct(pk)), `over ${pk.sn.toLocaleString()} rounds with SRs saved`]);
    cards.push(["Hard luck", String(pk.unlucky), `losses with an above-average score, against ${pk.lucky} ${pk.lucky===1?"win":"wins"} with a below-average one`]);
  }
  const bw=bestWin(name, disc);
  if(bw) cards.push(["Best win", "#"+bw.rank, `${bw.over}, ${bw.event} ${bw.round}`]);
  const st=longestStreak(name, disc);
  if(st.length>1) cards.push(["Longest run", st.length+" wins",
    st.from ? `${st.from.event} to ${st.to.event}` : ""]);
  cards.forEach(([k,v,note])=>{
    const c=document.createElement("div"); c.className="stat";
    c.innerHTML=`<span class="k">${esc(k)}</span><span class="v">${esc(v)}</span><span class="note">${esc(note||"")}</span>`;
    grid.appendChild(c);
  });
  mount.appendChild(grid);
  tools.prepend(pictureButton(()=>({title:`${name}, ${disc.toLowerCase()}`, file:[name,disc],
    make:()=>playerPicture(name, disc, ms, cards, hist)}), "", undefined, true));

  awardsSection(mount, awards);
  staffSection(mount, name);

  /* Grand Slams, Masters and the Finals, season by season */
  const tl=slamTimeline(name, disc, ms);
  if(tl){
    const tlh=document.createElement("h3"); tlh.className="sec"; tlh.textContent="Grand Slam & Masters timeline";
    mount.appendChild(tlh);
    mount.appendChild(tl);
    const lg=document.createElement("p"); lg.className="hint tllegend";
    lg.textContent="W won the title \u00b7 F, SF, QF, R16\u2026 the round lost in \u00b7 RR round robin \u00b7 "
      + "Q1\u2013Q3 lost in qualifying \u00b7 \u2013 didn't play \u00b7 \u00b7 no results on the site. "
      + "Titles and W\u2013L count the main draw (and the Finals round robin). Click a result to open the draw.";
    mount.appendChild(lg);
    requestAnimationFrame(()=>{ tl.scrollLeft=tl.scrollWidth; });
  }

  /* surfaces */
  const bySurf=new Map();
  ms.forEach(m=>{
    const s=surfaceOf(m)||"?";
    if(!bySurf.has(s)) bySurf.set(s,{surface:SURFACE_NAME[s]||s, w:0, l:0, titles:0});
    const e=bySurf.get(s);
    wonBy(m,name) ? e.w++ : e.l++;
    if(m.stage==="Main" && titleFinal(m) && wonBy(m,name)) e.titles++;
  });
  const surfRows=[...bySurf.values()].sort((a,b)=>(b.w+b.l)-(a.w+a.l))
    .map(e=>({...e, pct:(e.w+e.l)?Math.round(e.w/(e.w+e.l)*100)+"%":""}));
  const sh=document.createElement("h3"); sh.className="sec"; sh.textContent="By surface";
  mount.appendChild(sh);
  mount.appendChild(tableOf([{k:"surface",h:"Surface"},{k:"w",h:"W",cls:"num"},
    {k:"l",h:"L",cls:"num"},{k:"pct",h:"Win rate",cls:"num"},{k:"titles",h:"Titles",cls:"num"}], surfRows));

  const seasons=seasonRows(name, disc);
  if(seasons.length>1 || (seasons[0] && seasons[0].season!=="\u2014")){
    const sh2=document.createElement("h3"); sh2.className="sec"; sh2.textContent="Season by season";
    mount.appendChild(sh2);
    mount.appendChild(tableOf([{k:"season",h:"Season",cls:"mono",
        render:r=>/^\d{4}$/.test(r.season) ? seasonLink(r.season) : document.createTextNode(r.season), csv:r=>r.season},{k:"w",h:"W",cls:"num"},
      {k:"l",h:"L",cls:"num"},{k:"pct",h:"Win rate",cls:"num"},
      {k:"picks",h:"Picks vs avg",cls:"num",render:r=>signed(r.picks),csv:r=>r.picks===""?"":r.picks+"%"},
      {k:"titles",h:"Titles",cls:"num"},
      {k:"finals",h:"Finals lost",cls:"num"},{k:"sfs",h:"Semis lost",cls:"num"},
      {k:"events",h:"Tournaments",cls:"num",render:r=>{
        const b=document.createElement("button"); b.className="linkish"; b.textContent=r.events;
        b.title=`${name}\u2019s tournaments in ${r.season}`;
        b.addEventListener("click",()=>{ PROFILE.year=r.season; PROFILE.type=""; PROFILE.open.clear();
          yearSection(yearBox, name, disc, ms); yearBox.scrollIntoView({block:"start"}); });
        return b; }}], seasons));
  }

  const yearBox=document.createElement("div"); mount.appendChild(yearBox);
  yearSection(yearBox, name, disc, ms);

  if(disc==="Doubles"){
    const partners=partnerRows(name);
    if(partners.length){
      const ph=document.createElement("h3"); ph.className="sec";
      ph.textContent=`Partners \u2014 ${partners.length}`;
      mount.appendChild(ph);
      mount.appendChild(tableOf([
        {k:"partner",h:"Partner",render:r=>{
          const b=document.createElement("button"); b.className="linkish"; b.textContent=r.partner;
          b.addEventListener("click",()=>showPlayer(r.partner,"Doubles")); return b;}, csv:r=>r.partner},
        {k:"played",h:"Played",cls:"num"},{k:"record",h:"Record",cls:"mono"},
        {k:"pct",h:"Win rate",cls:"num"},{k:"titles",h:"Titles",cls:"num"}], partners));
    }
  }

  /* ranking line */
  if(hist.length>1){
    const rh=document.createElement("h3"); rh.className="sec"; rh.textContent="Ranking";
    mount.appendChild(rh);
    const box=document.createElement("div"); box.className="chartbox";
    box.appendChild(lineChart([{name, data:hist}], "rank"));
    mount.appendChild(box);
    const go=document.createElement("button"); go.className="btn sm";
    go.textContent=`Full ${disc.toLowerCase()} ranking history \u2192`;
    go.addEventListener("click",()=>showRanking(disc, name));
    mount.appendChild(go);
  }

  /* titles */
  if(titles.length){
    const th=document.createElement("h3"); th.className="sec"; th.textContent=`Titles \u2014 ${titles.length}`;
    mount.appendChild(th);
    mount.appendChild(tableOf([
      {k:"event",h:"Tournament",render:r=>{
        const b=document.createElement("button"); b.className="linkish"; b.textContent=r.event;
        b.addEventListener("click",()=>showEvent(r.event,r.season)); return b;}, csv:r=>r.event},
      {k:"season",h:"Season",cls:"mono"},
      ...(disc==="Doubles" ? [{k:"partner",h:"Partner",
        render:r=>r.partner?nameLinks(r.partner,disc):"\u2014", csv:r=>r.partner}] : []),
      {k:"surface",h:"Surface"},
      {k:"beat",h:"Beat",render:r=>nameLinks(r.beat,disc), csv:r=>r.beat},
      {k:"score",h:"Final",cls:"mono"}],
      titles.map(m=>({event:m.event, season:m.season,
        partner:disc==="Doubles" ? partnerIn(m,"winner",name) : "",
        surface:SURFACE_NAME[surfaceOf(m)]||"", beat:sideOf(m,"loser"),
        score:`${m.winnerScore}\u2013${m.loserScore}`}))));
  }

  /* who they meet most */
  const opp=new Map();
  ms.forEach(m=>{
    const other = wonBy(m,name) ? sideOf(m,"loser") : sideOf(m,"winner");
    const k=idOf(other,disc);
    if(!opp.has(k)) opp.set(k,{name:other, w:0, l:0});
    const e=opp.get(k);
    wonBy(m,name) ? e.w++ : e.l++;
  });
  const oppRows=[...opp.values()].sort((a,b)=>(b.w+b.l)-(a.w+a.l)).slice(0,12)
    .map(o=>({...o, played:o.w+o.l, record:`${o.w}\u2013${o.l}`}));
  const oh=document.createElement("h3"); oh.className="sec"; oh.textContent="Most-played opponents";
  mount.appendChild(oh);
  mount.appendChild(tableOf([
    {k:"name",h:"Opponent",render:r=>{
      const b=document.createElement("button"); b.className="linkish"; b.textContent=r.name;
      b.addEventListener("click",()=>openH2H(name, r.name, disc));
      return b;}, csv:r=>r.name},
    {k:"played",h:"Played",cls:"num"},{k:"record",h:"Record",cls:"mono"}], oppRows));
  if(opp.size>oppRows.length){
    const all=document.createElement("button"); all.type="button"; all.className="btn"; all.style.marginTop="10px";
    all.textContent=`${name} against everyone \u2192`;
    all.addEventListener("click",()=>openH2H(name, "", disc)); mount.appendChild(all);
  }

  /* recent matches */
  const mh=document.createElement("h3"); mh.className="sec"; mh.textContent="Matches";
  mount.appendChild(mh);
  const rows=newestFirst(ms).slice(0,60).map(m=>({
    event:m.event, season:m.season, round:m.round,
    result: wonBy(m,name) ? "won" : "lost",
    partner: disc==="Doubles" ? partnerIn(m, wonBy(m,name) ? "winner" : "loser", name) : "",
    other: wonBy(m,name) ? sideOf(m,"loser") : sideOf(m,"winner"),
    score: wonBy(m,name) ? `${m.winnerScore}\u2013${m.loserScore}` : `${m.loserScore}\u2013${m.winnerScore}`
  }));
  mount.appendChild(tableOf([
    {k:"event",h:"Tournament",render:r=>{
      const b=document.createElement("button"); b.className="linkish"; b.textContent=r.event;
      b.addEventListener("click",()=>showEvent(r.event,r.season)); return b;}, csv:r=>r.event},
    {k:"season",h:"Season",cls:"mono"},
    {k:"round",h:"Round",cls:"rnd"},
    ...(disc==="Doubles" ? [{k:"partner",h:"Partner",
      render:r=>r.partner?nameLinks(r.partner,disc):"\u2014", csv:r=>r.partner}] : []),
    {k:"result",h:"Result",render:r=>r.result==="won"
      ? '<span style="color:var(--ball)">won</span>' : '<span class="dim">lost</span>', csv:r=>r.result},
    {k:"other",h:"Against",render:r=>nameLinks(r.other,disc), csv:r=>r.other},
    {k:"score",h:"Score",cls:"mono"}], rows));
  if(ms.length>60){
    const p=document.createElement("p"); p.className="hint";
    p.textContent=`Showing the most recent 60 of ${ms.length.toLocaleString()}. `;
    const b=document.createElement("button"); b.type="button"; b.className="linkish"; b.textContent="See them all";
    b.addEventListener("click",()=>openMatches({q:name, game:disc})); p.appendChild(b);
    mount.appendChild(p);
  }
}

/* ==================================================================
   AWARDS
   The end-of-season Tennis Tipping Awards, read from awards.json. They
   live in their own file so a desk save of data.json can never drop
   them. Each season lists its awards in order, in groups; an award may
   carry "votes" ([{name, votes}]) and the page then shows the vote
   under the winner. Four views, each with its own address:
     #awards (the newest season), #awards/2015, #awards/2015/player-of-the-year,
     #awards/player-of-the-year, #awards/honours, #awards/all
   ================================================================== */
let AWARDS = [];
const AWARDS_UI = {view:"season", season:"", award:"", at:"", atY:null, open:new Set()};
const AW_VIEWS = [["season","By season"],["award","By award"],["honours","Honours"],["all","All years"]];
const AW_GROUPS = ["Players","Tournaments","Community","Fact and match"];
/* what an award was called, or took in, in other years */
const AW_WAS = {
  "NextGen Player of the Year":"Newcomer of the Year until 2017, NextGen Newcomer in 2018",
  "Grand Slam of the Year":"One award with the Masters, 2008\u20132017",
  "ATP1000 Tournament of the Year":"One award with the Grand Slams, 2008\u20132017",
  "ATP250/500 Tournament of the Year":"IS Tournament of the Year in 2006 and 2008",
  "Tournament of the Year":"One award for every kind of tournament, 2007 and 2020"};
const AW_SHORT = {"Player of the Year":"Player", "Doubles Team of the Year":"Doubles Team", "Most Improved Player of the Year":"Most Improved", "NextGen Player of the Year":"NextGen/Newcomer",
  "Disappointment of the Year":"Disappointment", "Grand Slam of the Year":"Grand Slam", "ATP1000 Tournament of the Year":"ATP1000", "ATP250/500 Tournament of the Year":"ATP250/500",
  "Challenger of the Year":"Challenger", "Tournament of the Year":"Tournament", "Manager of the Year":"Manager", "Rookie Manager of the Year":"Rookie Manager",
  "Yemok & Biliana Sportsmanship Award":"Sportsmanship", "DeccyB123 Contribution to TT Award":"Contribution", "Fact of the Year":"Fact", "Match of the Year":"Match"};
const awShort = nm => AW_SHORT[nm] || nm;
const awSour = a => /^Disappointment/.test(a.award);          // voted on like the rest, but nothing to add up

async function loadAwards(){
  try{
    const r = await fetch("awards.json", {cache:"no-cache"});
    if(!r.ok) return;
    const j = await r.json();
    AWARDS = (Array.isArray(j.seasons) ? j.seasons : [])
      .filter(s=>s && s.season && Array.isArray(s.awards))
      .map(s=>({...s, season:String(s.season),
        awards:s.awards.filter(a=>a && a.award && Array.isArray(a.winners))}))
      .sort((a,b)=>b.season.localeCompare(a.season));
  }catch(e){ AWARDS=[]; }
  renderAwards(); renderProfile(); renderManagerPage(); renderManagers();
}

/* The calendar row for a tournament named in an award: the calendar name
   first ("Florianopolis CH"), then the event name the results use. */
function awardEventRow(w, season){
  return CALENDAR.find(x=>x.season===season && x.name===w)
      || CALENDAR.find(x=>x.season===season && x.event===w) || null;
}

/* Who managed each tournament in a tournament award: the manager the post
   named, when it named one, otherwise the calendar's manager. */
function awardEventManagers(a, season){
  return a.winners.map(w=>{
    if(a.manager) return {event:w, managers:[].concat(a.manager)};
    const c=awardEventRow(w, season);
    return {event:w, managers:c && c.manager ? [c.manager] : []};
  });
}

/* Every award a person has a share in: as a player, as half of a doubles
   team, as Manager of the Year, as the manager of a winning tournament, or
   named in the Fact or Match of the Year. Newest season first. */
function playerAwards(name){
  const k=keyOf(name), out=[];
  AWARDS.forEach(s=>s.awards.forEach(a=>{
    const award=a.title||a.award, one={season:s.season, award, slug:recSlug(a.award), sour:awSour(a)};
    const as=me=>rawKey(canonName(me))!==rawKey(me) ? ["as "+me] : [];
    if(a.type==="player" || a.type==="team"){
      a.winners.forEach(w=>{
        const parts=String(w).split("/").map(p=>p.trim());
        const me=parts.find(p=>keyOf(p)===k); if(!me) return;
        const o=a.type==="team" ? parts.filter(p=>p!==me).map(canonName) : [];
        out.push({...one, role:a.type==="team"?"Doubles team":"Player", note:[...(o.length?["with "+o.join(" / ")]:[]), ...as(me)].join(", ")});
      });
    } else if(a.type==="manager"){
      a.winners.forEach(w=>{
        if(keyOf(w)===k) out.push({...one, role:"Manager", note:""});
      });
    } else if(a.type==="event"){
      awardEventManagers(a, s.season).forEach(e=>{
        if(e.managers.some(m=>keyOf(m)===k))
          out.push({...one, role:"Tournament manager", note:e.event, event:e.event});
      });
    } else (a.people||[]).filter(p=>keyOf(p)===k).slice(0,1).forEach(me=>
      out.push({...one, role:"Named in it", note:[a.winners.join(", "), ...as(me)].join(" \u2013 ")}));
  }));
  return out.sort((x,y)=>y.season.localeCompare(x.season));
}

/* The awards table on a player's or a manager's page. */
function awardsSection(mount, list){
  if(!list.length) return;
  const h=document.createElement("h3"); h.className="sec"; h.textContent="Awards";
  mount.appendChild(h); awardsCss();
  const t=tableOf([
    {k:"season",h:"Season",cls:"mono"},
    {k:"award",h:"Award",render:r=>awLink(r.award, {view:"season", season:r.season, at:r.slug})},
    {k:"role",h:"For"},
    {k:"note",h:"",cls:"awwrap",render:r=>{
      if(!r.event) return esc(r.note||"");
      const ev=awardEvent(r.event, r.season);
      if(!ev) return esc(r.event);
      const b=document.createElement("button"); b.className="linkish"; b.textContent=r.event;
      b.addEventListener("click",()=>showEvent(ev, r.season)); return b;
    }}], list);
  mount.appendChild(t);
}

function awardsCss(){
  if($("awardsCss")) return;
  const st=document.createElement("style"); st.id="awardsCss";
  st.textContent=`
.awtop{margin:4px 0 6px}
.awtop select{max-width:100%}
.awsub{margin:0 0 14px !important}
.awgrid{display:grid;grid-template-columns:repeat(auto-fill,minmax(min(100%,290px),1fr));gap:10px}
.awcard{background:var(--panel);border:1px solid var(--rule);padding:15px 17px 16px;min-width:0;scroll-margin-top:58px}
.awcard.awat{border-color:var(--ball)}
.awcard .awk{display:block;background:none;border:0;padding:0;margin:0;text-align:left;cursor:pointer;font-family:"IBM Plex Mono",monospace;font-size:9.5px;letter-spacing:.13em;
  text-transform:uppercase;color:var(--slate)}
.awcard .awk:hover{color:var(--ball)}
.awcard .awk::after{content:" \\203A";letter-spacing:0}
.awcard .aww{font-family:"Barlow Condensed",sans-serif;font-weight:700;font-size:25px;line-height:1.15;
  margin-top:5px;overflow-wrap:anywhere}
.awcard .aww .linkish{color:var(--ball);border-bottom-color:rgba(221,240,75,.35);text-align:left}
.awcard .aww .linkish:hover{color:var(--line)}
.awamp{color:var(--slate);margin:0 6px}
.awcard .aww .awamp{font-weight:500}
.awcard .aww.txt{font-size:19px;font-weight:600;line-height:1.28}
.awcard .awsay{font-size:12.5px;margin-top:5px;color:var(--line)}
.awcard .awnote{font-size:12px;line-height:1.5;color:var(--slate);margin-top:4px}
.awcard .awnote .linkish{font-size:12px;border-bottom-color:rgba(221,240,75,.25)}
.awvotes{margin-top:11px;border-top:1px solid var(--rule);padding-top:8px}
.awv{display:grid;grid-template-columns:1fr 70px 30px;gap:8px;align-items:center;font-size:12.5px;padding:2px 0}
.awv>div:first-child{min-width:0;overflow-wrap:anywhere}
.awv .bar{height:5px;background:rgba(232,239,234,.13);position:relative}
.awv .bar i{position:absolute;left:0;top:0;bottom:0;background:var(--slate)}
.awv.top .bar i{background:var(--ball)}
.awv .n{font-family:"IBM Plex Mono",monospace;font-size:11px;color:var(--slate);text-align:right}
.awv .linkish{font-size:12.5px;text-align:left}
.awzero{font-size:12px;line-height:1.6;color:var(--slate);margin:6px 0 0}
.awzero .linkish{font-size:12px;color:var(--slate)}
.awmore{display:none;margin-top:9px}
.awwas{font-family:"IBM Plex Sans",sans-serif;font-weight:400;font-size:12px;color:var(--slate);white-space:nowrap}
.awtable td{white-space:normal;vertical-align:top;min-width:140px}
.awtable td .awone{display:block}
.awtable td .awone+.awone{margin-top:3px}
.awtable td .linkish{text-align:left}
.awtable .awfact{display:block;min-width:200px;font-size:12px;line-height:1.45}
.awtable td:first-child{color:var(--slate);position:sticky;left:0;z-index:1;background:var(--court);min-width:190px;max-width:230px}
.awtable td:first-child small{display:block;font-size:11px;line-height:1.4;margin-top:2px;opacity:.85}
.awtable th:first-child{left:0;z-index:3}
.awlist td{white-space:normal;vertical-align:top;line-height:1.5}
.awlist td.awyr,.awlist td.num{white-space:nowrap}
.awlist td.awyr{font-family:"IBM Plex Mono",monospace}
.awlist td.awfig{color:var(--slate);font-size:12.5px;min-width:260px}
.awlist td.awfig .linkish{color:var(--slate)}
.awlist .awtxt{display:block;min-width:300px}
.awfig div+div{margin-top:3px}
.awhon td{white-space:normal;vertical-align:top;line-height:1.45}
.awhon td.num,.awhon td.mono{white-space:nowrap}
.awhon td .linkish{text-align:left}
.awhon td.awfor{color:var(--slate);font-size:12.5px}
td.awwrap{white-space:normal;line-height:1.45;min-width:210px}
@media(max-width:700px){
  .awtop h3{flex:1 1 100%}
  .awcard{padding:13px 14px 14px}
  .awcard:not(.open) .awx{display:none}
  .awmore{display:inline-block} .awcard.open .awmore{display:none}
  .awtable td{min-width:112px;font-size:12.5px;padding:7px 9px}
  .awtable th{padding-left:9px;padding-right:9px}
  .awtable td:first-child{min-width:98px;max-width:98px;font-size:11.5px;line-height:1.4;padding-left:0;overflow-wrap:break-word}
  .awtable th:first-child{padding-left:0}
  .awtable .awfact{min-width:150px}
  .awtable .awwas{white-space:normal;display:block}
  .awlist thead{display:none}
  .awlist table,.awlist tbody{display:block}
  .awlist tr{display:grid;grid-template-columns:52px minmax(0,1fr);gap:1px 8px;padding:10px 0;border-bottom:1px solid var(--rule)}
  .awlist td{border:0;padding:0;min-width:0 !important}
  .awlist td.awp{display:none}
  .awlist td.awfig{grid-column:2}
  .awlist td.awfig:empty{display:none}
  .awlist .awtxt{min-width:0}
  .awhon td,.awhon th{padding-left:4px !important;padding-right:5px !important}
  .awhon .awp{display:none !important}
}
`;
  document.head.appendChild(st);
}

/* The event name the results use for an award's tournament. The 2007-2018
   results name Challengers without the "CH" the calendar adds, so a name with
   no results of its own is looked up on that season's calendar. */
function awardEvent(w, season){
  const ix=tlIndex().has, has=e=>ix.has(e+"|"+season+"|Singles") || ix.has(e+"|"+season+"|Doubles");
  if(has(w)) return w;
  const c=CALENDAR.find(x=>x.season===season && x.name===w);
  return c && c.event && has(c.event) ? c.event : null;
}

/* One winner (or one name in a vote list) as a link to the right page. */
function awardName(type, w, season){
  /* Somebody who has since changed name shows under the current name, with
     the name the award was given to beside it. */
  const was=(nm,p)=>{ if(rawKey(nm)===rawKey(p)) return ""; const s=document.createElement("span"); s.className="awwas"; s.textContent=` (as ${p})`; return s; };
  if(type==="player" || type==="team"){
    const disc=type==="team"?"Doubles":"Singles";
    const wrap=document.createElement("span");
    String(w).split("/").forEach((p,i)=>{
      p=p.trim();
      if(i){ const x=document.createElement("span"); x.className="dim"; x.textContent=" / "; wrap.appendChild(x); }
      const nm=canonName(p);
      if(!REG.has(keyOf(p))){   // no results or rankings on the site
        const x=document.createElement("span"); x.textContent=p; wrap.appendChild(x); return;
      }
      const b=document.createElement("button"); b.className="linkish"; b.textContent=nm;
      b.addEventListener("click",()=>showPlayer(nm,disc)); wrap.append(b, was(nm,p));
    });
    return wrap;
  }
  if(type==="manager"){
    const c=CALENDAR.find(x=>x.manager && keyOf(x.manager)===keyOf(w));
    if(c){
      const wrap=document.createElement("span"), b=document.createElement("button"); b.className="linkish"; b.textContent=mgrName(w);
      b.addEventListener("click",()=>showManager(c.manager)); wrap.append(b, was(mgrName(w),w)); return wrap;
    }
  }
  const ev = type==="event" ? awardEvent(w, season) : null;
  if(ev){
    const b=document.createElement("button"); b.className="linkish"; b.textContent=w;
    b.addEventListener("click",()=>showEvent(ev,season)); return b;
  }
  const s=document.createElement("span"); s.textContent=w; return s;
}
/* the words of a Fact or Match of the Year, its players' names as links */
function awardText(text, people){
  const wrap=document.createElement("span"), names=(people||[]).slice().sort((a,b)=>b.length-a.length);
  if(!names.length){ wrap.textContent=text; return wrap; }
  const at=new RegExp("("+names.map(n=>n.replace(/[.*+?^${}()|[\]\\]/g,"\\$&")).join("|")+")");
  String(text).split(at).forEach((bit,i)=>{ if(bit) wrap.append(i%2 ? awardName("player", bit) : bit); });
  return wrap;
}

function awardWinners(a, season){
  const wrap=document.createElement("span");
  a.winners.forEach((w,i)=>{
    if(i){ const x=document.createElement("span"); x.className="awamp"; x.textContent="&"; wrap.appendChild(x); }
    wrap.appendChild(a.type==="text" ? awardText(w, a.people) : awardName(a.type, w, season));
  });
  return wrap;
}
/* the winners in plain words, for a post, a picture or a file */
const awardPlain = a => a.winners.map(w=>a.type==="player"||a.type==="team" ? String(w).split("/").map(p=>canonName(p.trim())).join("/") : a.type==="manager" ? mgrName(w) : w).join(" & ").replace(/ & (?=.* & )/g,", ");

/* ---- the vote ----
   The options, most votes first, with the winner's marked and spelled as the
   winner is; how many votes were cast; and the best of the others. "Other" is
   several names together, so it is never the runner-up. */
function awardVote(a){
  const key=n=>a.type==="team" ? teamKeyOf(n) : a.type==="event"||a.type==="text" ? rawKey(n) : keyOf(n);
  const won=new Map((a.voted||a.winners).map((w,i)=>[key(w), a.voted ? w : a.winners[i]]));
  const list=(Array.isArray(a.votes)?a.votes:[]).filter(v=>v && v.name)
    .map(v=>({name:won.get(key(v.name))||v.name, n:Number(v.votes)||0, won:won.has(key(v.name))}))
    .sort((x,y)=>y.n-x.n || y.won-x.won);
  const cast=list.reduce((t,v)=>t+v.n,0), mine=list.filter(v=>v.won), n=mine.length ? mine[0].n : 0;
  const rest=list.filter(v=>!v.won && v.name!=="Other"), next=rest[0]&&rest[0].n ? rest[0] : null, level=next ? rest.filter(v=>v.n===next.n) : [];
  return {list, cast, n, next, level, shared:mine.length>1, lead:n-(next?next.n:0), pct:cast ? Math.round(n/cast*100) : 0};
}
const awVotes = n => `${n} vote${n===1?"":"s"}`;
function awardSays(v){
  if(!v.cast) return "";
  if(v.shared) return `${v.n} of ${v.cast} votes each`;
  if(v.n===v.cast) return `All ${awVotes(v.cast)}`;
  return `${v.n} of ${awVotes(v.cast)} (${v.pct}%), `+(v.lead>0 ? `won by ${v.lead}` : `${v.lead ? `${-v.lead} behind` : "level with"} ${v.next.name}`);
}

/* ---- the season behind it ----
   Lines of plain words and links (see seasonPart), from the results, the
   rankings and the calendar. A line is left out while its season is loading. */
function awardRank(tour, season, k){           // the last list of a season: a rank, null when not in it, undefined with no list
  const ix=rankIx(tour); let i=ix.ws.length-1; while(i>=0 && ix.ws[i].season!==season) i--;
  if(i<0) return undefined;
  const r=ix.pos[i].get(k); return r ? Number(r.rank) : null;
}
function awardFigures(a, season){
  const out=[], loaded=loadedYears().has(+season), many=a.winners.length>1, before=String(season-1), no=r=>r ? "no. "+r : "unranked";
  const start=who=>many ? [who+": "] : [], join=bits=>bits.flatMap((b,i)=>i ? [" \u00b7 ", ...[].concat(b)] : [].concat(b));
  const add=(who,bits)=>{ bits=bits.filter(Boolean); if(!bits.length) return; const line=[...start(who), ...join(bits)]; if(!many && typeof line[0]==="string") line[0]=line[0].charAt(0).toUpperCase()+line[0].slice(1); out.push(line); };
  const titles=(S,k,team)=>{ const won=S.finals.filter(m=>(team ? teamKeyOf(m.winner) : keyOf(m.winner))===k).sort((x,y)=>eventWorth(y.event,season)-eventWorth(x.event,season));
    if(!won.length) return null; const n=won.length>4?3:won.length;
    return [`${won.length} title${won.length===1?"":"s"}: `, ...won.slice(0,n).flatMap((m,i)=>[i ? i===n-1 && n===won.length ? " and " : ", " : "", {e:m.event}]), n<won.length ? ` and ${won.length-n} more` : ""]; };
  if(a.type==="player" && a.group!=="Community") a.winners.forEach(w=>{
    const k=keyOf(w), ch=/^Challenger/.test(a.award), r=awardRank("Singles",season,k), moved=/^(Most Improved|Disappointment)/.test(a.award), p=moved ? awardRank("Singles",before,k) : undefined, bits=[];
    if(r!==undefined) bits.push(moved && p!==undefined ? `from ${no(p)} to ${no(r)}` : r ? `year-end no. ${r}` : "");
    if(loaded){ const S=seasonSet(season,"Singles",ch?"ch":"all"), u=S.players().find(x=>x.key===k); if(u && u.played) bits.push(u.record+(ch?" at Challengers":""), titles(S,k)); }
    add(canonName(w), bits);
  });
  else if(a.type==="team") a.winners.forEach(w=>{
    const k=teamKeyOf(w), r=String(w).split("/").map(p=>awardRank("Doubles",season,keyOf(p.trim()))), bits=[];
    if(r.every(Boolean)) bits.push(r[0]===r[1] ? `both year-end no. ${r[0]}` : `year-end no. ${r[0]} and no. ${r[1]}`);
    if(loaded){ const S=seasonSet(season,"Doubles","all"), u=S.teams().find(x=>x.key===k); if(u && u.played) bits.push(u.record, titles(S,k,true)); }
    add(String(w).split("/").map(p=>canonName(p.trim())).join("/"), bits);
  });
  else if(a.type==="event"){ if(loaded) a.winners.forEach(w=>{
    const ev=awardEvent(w,season); if(!ev) return;
    if(isTeamEvent(ev)){ const cup=teamTitles().find(t=>t.event===ev && t.season===season); if(cup) add(w,["won by "+teamTitleText(cup)]); return; }
    const f=d=>seasonIndex().finals.find(m=>m.season===season && m.event===ev && m.disc===d), s=f("Singles"), d=f("Doubles"), who=m=>({n:sideOf(m,"winner"), d:m.disc});
    if(s||d) add(w,[["won by ", ...(s?[who(s)]:[]), ...(s&&d?[" and "]:[]), ...(d?[who(d)]:[])]]);
  }); }
  else if(a.type==="manager" || a.group==="Community") a.winners.forEach(w=>{
    const runs=CALENDAR.filter(c=>c.season===season && c.manager && keyOf(c.manager)===keyOf(w) && !toCome(c)), big=runs.filter(c=>/slam|masters/.test(runKind(c)));
    if(runs.length) add(a.type==="manager" ? mgrName(w) : canonName(w), [[`managed ${runs.length} tournament${runs.length===1?"":"s"}`, ...(big.length ? [runs.length===big.length ? ": " : ", including "] : []), ...big.flatMap((c,i)=>[i ? i===big.length-1 ? " and " : ", " : "", {e:c.event}])]]);
  });
  else if(loaded) (a.matches||[]).forEach(([ev,disc,round,win,lost])=>{
    const m=awardMatch(season,ev,disc,round,win,lost); if(m) out.push([{e:ev, d:disc}, ` ${seasonRound(m)}, ${disc.toLowerCase()}`+(seasonScore(m)?`: ${seasonScore(m)}`:"")]);
  });
  return out;
}
const awardMatch = (season,ev,disc,round,win,lost) => { const k=disc==="Doubles" ? teamKeyOf : keyOf; return (seasonIndex().by.get(season)||[]).find(m=>m.event===ev && m.disc===disc && m.round===round && k(m.winner)===k(win) && (!lost || k(m.loser)===k(lost))); };
const awardLine = (line, season) => { const d=document.createElement("div"); line.forEach(p=>d.append(seasonPart(p, season, p.d||"Singles"))); return d; };

/* ---- addresses ---- */
const awNewest = () => AWARDS.length ? AWARDS[0].season : "";
function awardsHash(full){
  const u=AWARDS_UI;
  if(u.view==="award") return "awards/"+(u.award||"player-of-the-year");
  if(u.view!=="season") return "awards/"+u.view;
  const s=u.season||awNewest(); return s && (full || u.at || s!==awNewest()) ? `awards/${s}${u.at?"/"+u.at:""}` : "awards";
}
function awardsFromHash(parts){
  const [a,b]=parts; Object.assign(AWARDS_UI, {view:"season", season:"", at:"", atY:null});
  if(!a) return;
  if(/^\d{4}$/.test(a)){ AWARDS_UI.season=a; AWARDS_UI.at=b||""; }
  else if(a==="all" || a==="honours") AWARDS_UI.view=a;
  else { AWARDS_UI.view="award"; AWARDS_UI.award=recSlug(a); }
}
/* a step the browser's Back button can take back */
function awardsGo(to){
  const here=viewOn("v-awards"); Object.assign(AWARDS_UI, {at:"", atY:null}, to);
  setHash(awardsHash());
  if(!here){ openView("awards"); if(!AWARDS_UI.at) scrollTo(0,0); return; }
  renderAwards(); const m=$("awardsMount"); if(!AWARDS_UI.at && m && m.getBoundingClientRect().top<0) scrollTo(0, m.getBoundingClientRect().top+scrollY-8);
}
function awLink(text, to){ const b=document.createElement("button"); b.type="button"; b.className="linkish"; b.textContent=text; b.addEventListener("click",()=>awardsGo(to)); return b; }

/* every award, in groups: [name, group, [{season, a}]], newest season first */
function awardList(){
  const by=new Map();
  AWARDS.forEach(s=>s.awards.forEach(a=>{ let e=by.get(a.award); if(!e) by.set(a.award, e={name:a.award, slug:recSlug(a.award), group:a.group||"Awards", type:a.type, given:[]}); e.given.push({season:s.season, a}); }));
  const at=g=>{ const i=AW_GROUPS.indexOf(g); return i<0 ? 99 : i; };
  return [...by.values()].map((e,i)=>({...e,i})).sort((x,y)=>at(x.group)-at(y.group) || x.i-y.i);
}

/* ---- the page ---- */
function renderAwards(){
  if(!viewOn("v-awards")) return;
  const mount=$("awardsMount"); if(!mount) return;
  /* still at the award the address names, or not there yet: stay with it as the older seasons fill the page in */
  const stay=AWARDS_UI.atY===null || Math.abs(scrollY-AWARDS_UI.atY)<3;
  mount.innerHTML="";
  if(!AWARDS.length){
    mount.innerHTML=`<div class="empty"><strong>No awards yet</strong>The awards list hasn't loaded.</div>`;
    return;
  }
  recCss(); tabCss(); seasonCss(); awardsCss();
  const u=AWARDS_UI; if(u.view==="season" && !AWARDS.some(s=>s.season===u.season)) u.season=awNewest();
  const bar=rkEl("div","recbar"); bar.setAttribute("role","group"); bar.setAttribute("aria-label","Parts of the awards"); bar.style.marginTop="0";
  AW_VIEWS.forEach(([k,label])=>{ const b=rkEl("button","",label); b.type="button"; b.setAttribute("aria-pressed",String(u.view===k)); b.addEventListener("click",()=>awardsGo({view:k})); bar.appendChild(b); });
  mount.appendChild(bar);
  const top=rkEl("div","sstop awtop"), tools=rkEl("div","ttools"), body=rkEl("div",""); mount.append(top, body);
  const page=u.view==="award" ? awardsOne(top,body) : u.view==="honours" ? awardsHonours(top,body) : u.view==="all" ? awardsTable(top,body) : awardsSeason(top,body);
  const link=rkEl("button","btn sm","Copy link"); link.type="button";
  link.addEventListener("click",()=>copyText(siteLink(awardsHash(true))).then(()=>{ link.textContent="Copied"; },()=>{ link.textContent="Couldn\u2019t copy"; }).then(()=>setTimeout(()=>{ link.textContent="Copy link"; },1800)));
  tools.append(link);
  if(page.post) tools.append(mtfButton(page.post));
  if(page.pic) tools.append(pictureButton(page.pic));
  if(page.csv){ const b=rkEl("button","btn sm","Download CSV"); b.type="button"; b.addEventListener("click",page.csv); tools.append(b); }
  top.after(tools); tools.style.margin="0 0 12px";
  if(!EDIT && location.hash.slice(1).split("/")[0]==="awards"){ const h="#"+awardsHash(); if(location.hash!==h) try{ history.replaceState(history.state,"",h); }catch(e){} }      // no extra step for the back button
  if(u.at && u.view==="season"){ const c=$("aw-"+u.at); if(c){ c.classList.add("awat"); if(stay) requestAnimationFrame(()=>{ if(!c.isConnected || u.atY===-9) return; c.scrollIntoView(); u.atY=scrollY; }); } }
}
/* every vote, one option to a line */
function awardsCsv(rows, name){
  const out=rows.flatMap(({season,a})=>{ const v=awardVote(a), one={season, group:a.group||"", award:a.title||a.award, winner:awardPlain(a), cast:v.cast||""};
    return v.list.length ? v.list.map(x=>({...one, option:x.name, votes:x.n, won:x.won?"yes":""})) : [{...one, option:"", votes:"", won:"yes"}]; });
  downloadCsv([["season","Season"],["group","Group"],["award","Award"],["winner","Winner"],["option","Option in the vote"],["votes","Votes"],["cast","Votes cast"],["won","Won"]].map(([k,h])=>({k,h})), out, name+".csv");
}

/* ---------------- one season ---------------- */
function awardsSeason(top, mount){
  const u=AWARDS_UI, seasons=AWARDS.map(s=>s.season), S=AWARDS.find(s=>s.season===u.season), idx=seasons.indexOf(S.season), year=S.season;
  const h=rkEl("h3","sec",`${year} awards`); h.style.margin="0";
  const step=(label,s,say)=>{ const b=rkEl("button","btn sm",label); b.type="button"; b.setAttribute("aria-label",say); if(!s){ b.disabled=true; b.style.opacity=".4"; } else b.addEventListener("click",()=>awardsGo({season:s})); return b; };
  const pick=selectOf(seasons.map(s=>[s,s]), year, v=>awardsGo({season:v})); pick.setAttribute("aria-label","Season");
  const ctl=rkEl("div","ssctl"); ctl.append(step(`\u2190 ${seasons[idx+1]||""}`.trim(), seasons[idx+1], "Season before"), pick, step(`${seasons[idx-1]||""} \u2192`.trim(), seasons[idx-1], "Season after")); top.append(h, ctl);
  const loaded=loadedYears().has(+year), hint=rkEl("p","hint awsub", !loaded && OLDER ? `Loading the ${year} results\u2026` : "As voted on the forum. Pick an award\u2019s name to see everybody who has won it."); mount.appendChild(hint);

  const list=awardList(), groups=[...new Set(list.map(e=>e.group))].map(g=>({name:g, list:S.awards.filter(a=>(a.group||"Awards")===g)})).filter(g=>g.list.length);
  groups.forEach(G=>{
    mount.appendChild(rkEl("h3","sec",G.name)); const grid=rkEl("div","awgrid"); G.list.forEach(a=>grid.appendChild(awardCard(a, year, loaded))); mount.appendChild(grid); });

  const named=a=>{ const v=awardVote(a), who=a.type==="event" ? awardEventManagers(a,year).flatMap(e=>e.managers.map(mgrName)) : []; return {what:a.title||a.award, who:awardPlain(a), by:joinNames([...new Set(who)],9), says:v.cast ? v.shared ? `${v.n} of ${v.cast} votes each` : `${v.n} of ${awVotes(v.cast)}` : ""}; };
  return {
    post:()=>[bb(`Tennis Tipping Awards ${year}`), ...groups.map(G=>[bb(G.name), ...G.list.map(a=>{ const x=named(a); return `${x.what}: ${x.who}${x.by?`, managed by ${x.by}`:""}${x.says?` (${x.says})`:""}`; })].join("\n")), siteLink(awardsHash(true))].join("\n\n"),
    pic:()=>({title:`${year} awards`, file:["awards",year], make:()=>awardsPicture(`${year} awards`, "As voted on the forum", groups.map(G=>({name:G.name, list:G.list.map(a=>({...named(a), text:a.type==="text"}))})))}),
    csv:()=>awardsCsv(S.awards.map(a=>({season:year,a})), `awards-${year}`)};
}
function awardCard(a, season, loaded){
  const c=rkEl("div","awcard"), slug=recSlug(a.award), v=awardVote(a), note=(...kids)=>{ const n=rkEl("div","awnote",...kids); c.appendChild(n); return n; }; c.id="aw-"+slug;
  const k=rkEl("button","awk",a.title||a.award); k.type="button"; k.title="Everybody who has won it"; k.addEventListener("click",()=>awardsGo({view:"award", award:slug}));
  c.append(k, rkEl("div","aww"+(a.type==="text"?" txt":""), awardWinners(a, season)));
  if(v.cast) c.appendChild(rkEl("div","awsay",awardSays(v)));
  const em=a.type==="event" ? awardEventManagers(a, season).filter(e=>e.managers.length) : [];
  if(em.length){
    const n=note("Managed by ");
    em.forEach((e,j)=>{ if(j) n.append(", "); e.managers.forEach((m,i)=>n.append(i?" and ":"", awardName("manager", m, season))); if(a.winners.length>1) n.append(` (${e.event})`); });
  }
  awardFigures(a, season).forEach(line=>{ const d=awardLine(line, season); d.className="awnote"; c.appendChild(d); });
  if(loaded && a.type==="event" && a.winners.some(x=>!awardEvent(x, season))) note("Results not on the site yet");
  if(a.note) note(a.note);
  const some=v.list.filter(x=>x.n), none=v.list.filter(x=>!x.n);
  if(some.length){
    const box=rkEl("div","awvotes"), max=some[0].n;
    some.forEach((x,i)=>{ const bar=rkEl("div","bar"); bar.innerHTML=`<i style="width:${Math.round(x.n/max*100)}%"></i>`;
      box.appendChild(rkEl("div","awv"+(x.won?" top":"")+(i>2 && !x.won?" awx":""), rkEl("div","",awardName(x.name==="Other"?"text":a.type, x.name, season)), bar, rkEl("div","n",String(x.n)))); });
    if(none.length){ const z=rkEl("p","awzero awx","No votes: "); none.forEach((x,i)=>z.append(i ? a.type==="text"?"; ":", " : "", awardName(a.type, x.name, season))); box.appendChild(z); }
    const hid=box.querySelectorAll(".awx").length;
    if(hid){ const b=rkEl("button","btn sm awmore",`All ${v.list.length} in the vote`); b.type="button"; b.addEventListener("click",()=>c.classList.add("open")); box.appendChild(b); }
    c.appendChild(box);
  }
  return c;
}
/* The season's winners two to a row; a fact or a match, being a sentence, has
   the whole width. */
function awardsPicture(title, sub, groups){
  const LF=PIC.mono(21), WF=PIC.head(48), TF=PIC.head(40,600), SF=PIC.sans(25), wide=PIC.wide-2*PIC.pad, GAP=48, half=(wide-GAP)/2, rows=[];
  groups.forEach(G=>{ let two=null;
    if(G.name) rows.push({head:G.name, h:66});
    G.list.forEach(x=>{ const max=x.text?wide:half, font=x.text?TF:WF, lines=picWrap(x.text ? x.who : recWide(x.who), font, max, 3), say=[x.by?`Managed by ${x.by}`:"", x.says].filter(Boolean), says=picWrap(say.join(" \u00b7 "), SF, max, 2), h=34+lines.length*(x.text?44:50)+says.length*33+30, cell={x, lines, font, says, h};
      if(x.text){ two=null; rows.push({cells:[cell], h}); } else if(two){ two.cells.push(cell); two.h=Math.max(two.h,h); two=null; } else rows.push(two={cells:[cell], h}); }); });
  return picSheet({eyebrow:"Tennis Tipping awards", title, sub, height:rows.reduce((t,r)=>t+r.h,0),
    body:(c,left,y0)=>{ let y=y0; rows.forEach(r=>{
      if(r.head){ picText(c, r.head.toUpperCase(), left, y+38, {font:PIC.head(30,600), color:PIC.line}); picLine(c, left, y+50, left+wide, y+50, PIC.rule2); }
      else r.cells.forEach((q,i)=>{ const x=left+i*(half+GAP); let at=y+22; picText(c, q.x.what.toUpperCase(), x, at, {font:LF, color:PIC.slate, spacing:1.5, max:q.x.text?wide:half});
        at+=4; q.lines.forEach(l=>{ at+=q.x.text?44:50; picText(c, l, x, at-4, {font:q.font, color:PIC.ball, max:q.x.text?wide:half}); });
        q.says.forEach(l=>{ at+=33; picText(c, l, x, at-2, {font:SF, color:PIC.slate, max:q.x.text?wide:half}); }); });
      y+=r.h; }); }});
}

/* ---------------- one award through the years ---------------- */
function awardsOne(top, mount){
  const u=AWARDS_UI, list=awardList(), E=list.find(e=>e.slug===u.award)||list[0]; u.award=E.slug;
  const h=rkEl("h3","sec",E.name); h.style.margin="0";
  const pick=document.createElement("select"); pick.setAttribute("aria-label","Award");
  [...new Set(list.map(e=>e.group))].forEach(g=>{ const o=document.createElement("optgroup"); o.label=g; list.filter(e=>e.group===g).forEach(e=>{ const x=document.createElement("option"); x.value=e.slug; x.textContent=e.name; o.appendChild(x); }); pick.appendChild(o); });
  pick.value=E.slug; pick.addEventListener("change",()=>awardsGo({award:pick.value})); const ctl=rkEl("div","ssctl"); ctl.append(pick); top.append(h, ctl);
  const dbl=E.type==="team", years=E.given.map(g=>g.season), text=E.type==="text", event=E.type==="event";
  const say=[text ? `${years.length} seasons, ${years[years.length-1]}\u2013${years[0]}` : "", AW_WAS[E.name]||""].filter(Boolean);
  if(say.length) mount.appendChild(rkEl("p","hint awsub",say.join(". ")+"."));

  /* who has won it most: the winner, not whoever managed it */
  const wins=awardUnits([E]).filter(x=>x.n>1), most=wins.filter(x=>x.n===wins[0].n), votes=E.given.map(g=>({...g, v:awardVote(g.a)})).filter(g=>g.v.cast);
  const alone=votes.filter(g=>!g.v.shared && g.v.next && g.v.lead>=0), tight=alone.slice().sort((x,y)=>x.v.lead-y.v.lead || y.v.cast-x.v.cast)[0], big=alone.slice().sort((x,y)=>y.v.n/y.v.cast-x.v.n/x.v.cast)[0];
  const one=g=>`${awardPlain(g.a)}, ${g.season}`, no1=/^Player of the Year/.test(E.name) ? E.given.filter(g=>g.a.winners.some(w=>awardRank("Singles",g.season,keyOf(w))===1)) : [];
  if(!text) rkTiles(mount, [["Seasons", String(years.length), years.length>1?`${years[years.length-1]}\u2013${years[0]}`:years[0]],
    most.length ? ["Won most", String(most[0].n), most.length>3 ? `${most.length} have won it ${most[0].n===2?"twice":most[0].n+" times"}` : most.map(x=>`${x.name} (${x.years.join(", ")})`).join("; ")] : null,
    no1.length && !OLDER ? ["Also year-end no. 1", `${no1.length} of ${years.length}`, "in the singles rankings"] : null,
    tight ? ["Closest vote", `${tight.v.n}\u2013${tight.v.next.n}`, one(tight)] : null,
    big ? ["Biggest win", big.v.pct+"%", `${big.v.n} of ${awVotes(big.v.cast)}, ${one(big)}`] : null]).style.marginBottom="16px";
  if(OLDER) rkNote(mount,"Loading the older seasons\u2026");

  const first=+years[years.length-1], last=+years[0], rows=[]; for(let y=last;y>=first;y--){ const g=E.given.find(x=>+x.season===y); rows.push(g ? {season:g.season, a:g.a, v:awardVote(g.a)} : {season:String(y)}); }
  const dash='<span class="dim">\u2014</span>';
  const cols=[{k:"season",h:"Season",cls:"awyr",render:r=>r.a ? awLink(r.season,{view:"season",season:r.season,at:E.slug}) : esc(r.season)},
    {k:"w",h:"Winner",render:r=>{ if(!r.a) return '<span class="dim">Not among the awards posted</span>'; const s=rkEl("span",text?"awtxt":"",awardWinners(r.a,r.season));
      if(event){ const m=awardEventManagers(r.a,r.season).filter(e=>e.managers.length); if(m.length) s.append(rkEl("span","dim",` (${[...new Set(m.flatMap(e=>e.managers.map(mgrName)))].join(", ")})`)); }
      if(r.v.cast) s.append(phoneOnly(awardSays(r.v))); return s; }, csv:r=>r.a?awardPlain(r.a):""},
    {k:"votes",h:"Votes",cls:"num awp",render:r=>r.a&&r.v.cast ? `${r.v.n} <span class="dim">of ${r.v.cast}</span>` : dash, csv:r=>r.a&&r.v.cast?`${r.v.n} of ${r.v.cast}`:""},
    {k:"next",h:"Next",cls:"awp",render:r=>{ if(!r.a||!r.v.next) return r.a&&r.v.cast?'<span class="dim">nobody</span>':dash; const s=rkEl("span",text?"awtxt":""); r.v.level.slice(0,2).forEach((x,i)=>s.append(i?", ":"", awardName(E.type,x.name,r.season))); if(r.v.level.length>2) s.append(` and ${r.v.level.length-2} more`); s.append(rkEl("span","dim",` ${r.v.next.n}`)); return s; }, csv:r=>r.a&&r.v.next?r.v.next.name:""},
    ...(/^Fact/.test(E.name) ? [] : [{k:"fig",h:event?"Champions":text?"Score":"That season",cls:"awfig",render:r=>{ const s=document.createDocumentFragment(); if(r.a) awardFigures(r.a,r.season).forEach(l=>s.append(awardLine(l,r.season))); return s; }}])];
  const t=tableOf(cols, rows); t.classList.add("awlist"); mount.appendChild(t);
  if(!text && !event && awPlays(E)) mount.appendChild(rkEl("p","hint","Records are main-draw matches at "+(/^Challenger/.test(E.name)?"Challengers":"every kind of event")+"; year-end is the last ranking list of the season."));

  const given=rows.filter(r=>r.a);
  return {
    post:()=>[[bb(E.name), ...given.map(r=>`${r.season}: ${awardPlain(r.a)}${r.v.cast?` (${r.v.n} of ${r.v.cast}${r.v.shared?" each":""})`:""}`)].join("\n"), siteLink(awardsHash(true))].join("\n\n"),
    pic:()=>({title:E.name, file:["awards",E.slug], make:()=>{ if(text) return awardsPicture(E.name, "", [{list:given.map(r=>({what:r.season, who:awardPlain(r.a), says:`${r.v.n} of ${awVotes(r.v.cast)}`, text:true}))}]);
      const w=tableOf([{k:"season",h:"Season",cls:"mono"},{k:"w",h:"Winner",cls:"rv",render:r=>esc(recWide(awardPlain(r.a)))},{k:"n",h:"Votes",cls:"num",render:r=>r.v.cast?`${r.v.n} of ${r.v.cast}`:"\u2014"}], given); return tablePicture("Tennis Tipping awards", E.name, AW_WAS[E.name]||"", w.querySelector("table")); }}),
    csv:()=>awardsCsv(E.given, `awards-${E.slug}`)};
}
const awPlays = E => E.type==="team" || (E.type==="player" && E.group!=="Community");

/* ---------------- honours: across every season ---------------- */
/* Who, which pair or which tournament has won each of these awards, and when.
   A tournament keeps one line whatever it was called that year. */
function awardUnits(list){
  const by=new Map();
  list.forEach(E=>{ if(E.type==="text") return; E.given.forEach(({season,a})=>a.winners.forEach(w=>{
    const row=a.type==="event" ? awardEventRow(w,season) : null, id=row ? tourneyId(row) : w, k=E.name+"|"+(a.type==="team" ? teamKeyOf(w) : a.type==="event" ? id : keyOf(w));
    let x=by.get(k); if(!x) by.set(k, x={award:E.name, slug:E.slug, type:a.type, name:a.type==="event" ? id : a.type==="manager" ? mgrName(w) : a.type==="team" ? canonTeam(w) : canonName(w), w, years:[], n:0});
    if(!x.years.includes(season)){ x.years.push(season); x.n++; } })); });
  by.forEach(x=>x.years.sort());
  return [...by.values()].sort((x,y)=>y.n-x.n || y.years[y.years.length-1].localeCompare(x.years[x.years.length-1]) || recName(x,y));
}
/* what each person has, one line per person; kind says how it was won */
function awardPeople(){
  const by=new Map(), add=(who,kind,season,award,sour)=>{ const k=keyOf(who); let p=by.get(k); if(!p) by.set(k, p={k, name:mgrName(who), play:0, manage:0, spirit:0, named:0, n:0, got:[], sour:0});
    if(sour){ p.sour++; return; } p[kind]++; p.n++; p.got.push({kind,season,award}); };
  AWARDS.forEach(({season,awards})=>awards.forEach(a=>{ const nm=a.award;
    if(a.type==="player"||a.type==="team") a.winners.forEach(w=>String(w).split("/").forEach(p=>add(p.trim(), a.group==="Community"?"spirit":"play", season, nm, awSour(a))));
    else if(a.type==="manager") a.winners.forEach(w=>add(w,"manage",season,nm));
    else if(a.type==="event") awardEventManagers(a,season).forEach(e=>[...new Map(e.managers.map(m=>[keyOf(m),m])).values()].forEach(m=>add(m,"manage",season,nm)));
    else [...new Map((a.people||[]).map(p=>[keyOf(p),p])).values()].forEach(p=>add(p,"named",season,nm)); }));
  return [...by.values()].filter(p=>p.n);
}
/* "Doubles Team 2019, 2021; Player 2022" */
function awardGot(got){
  const by=new Map(); got.slice().sort((x,y)=>x.season.localeCompare(y.season)).forEach(g=>{ const s=awShort(g.award); if(!by.has(s)) by.set(s,new Map()); const m=by.get(s); m.set(g.season,(m.get(g.season)||0)+1); });
  return [...by].sort((x,y)=>y[1].size-x[1].size).map(([s,m])=>`${s} ${[...m].map(([y,n])=>n>1?`${y} (${n})`:y).join(", ")}`).join("; ");
}
function awardsHonours(top, mount){
  const h=rkEl("h3","sec","Honours"); h.style.margin="0"; top.append(h);
  mount.appendChild(rkEl("p","hint awsub","Every season together. A tournament\u2019s award counts for whoever managed it, a doubles team\u2019s for both partners, and a Fact or Match of the Year for the players named in it. Disappointment of the Year isn\u2019t added to anybody\u2019s total."));
  const grid=rkEl("div","recgrid"); mount.appendChild(grid);
  const people=awardPeople(), list=awardList(), who=(r,disc)=>{ const b=rkEl("button","linkish",r.name); b.type="button"; const ran=!REG.has(r.k); b.addEventListener("click",()=>ran ? showManager(r.name) : showPlayer(r.name,disc||"Singles")); return CALENDAR.some(c=>c.manager&&keyOf(c.manager)===r.k) || !ran ? b : document.createTextNode(r.name); };
  const name={k:"name",h:"Name",render:r=>who(r),csv:r=>r.name}, desc=k=>(x,y)=>y[k]-x[k] || recName(x,y);
  const says=r=>[[r.play,"playing"],[r.manage,"managing"],[r.spirit,"community"],[r.named,"fact or match"]].filter(x=>x[0]).map(x=>x.join(" ")).join(", ");
  awCard(grid, {title:"Most awards", by:["n"], rows:people.slice().sort(desc("n")), cols:[{...name,render:r=>{ const s=rkEl("span","",who(r)); s.append(phoneOnly(says(r))); return s; }},{k:"n",h:"Awards",cls:"num"},
    ...[["play","Playing"],["manage","Managing"],["spirit","Community"],["named","Fact, match"]].map(([k,h])=>({k,h,cls:"num awp",render:r=>r[k]||'<span class="dim">\u2014</span>',csv:r=>r[k]}))]});
  const part=(title,hint,kind)=>awCard(grid, {title, hint, by:["m"], rows:people.filter(p=>p[kind]).map(p=>({...p, m:p[kind], what:awardGot(p.got.filter(g=>g.kind===kind))})).sort(desc("m")),
    cols:[name,{k:"m",h:"Awards",cls:"num"},{k:"what",h:"For",cls:"awfor",pic:r=>r.what.replace(/\b20(\d\d)\b/g,"\u2019$1").replace(/Challenger/g,"CH").replace(/Grand Slam/g,"GS")}]});
  part("Most as a player","Player, Doubles Team, Most Improved, NextGen or Newcomer, and Challenger King/Queen","play");
  part("Most as a manager","Manager and Rookie Manager of the Year, and every winning tournament managed","manage");
  awCard(grid, {title:"Won it more than once", by:["n"], rows:awardUnits(list.filter(e=>!awSour({award:e.name}))).filter(x=>x.n>1),
    cols:[{k:"name",h:"Winner",render:r=>r.type==="event" ? awTourney(r.name) : awardName(r.type,r.name),csv:r=>r.name},{k:"award",h:"Award",render:r=>awLink(awShort(r.award),{view:"award",award:r.slug}),csv:r=>awShort(r.award)},{k:"n",h:"Times",cls:"num"},{k:"yrs",h:"Seasons",cls:"awfor",render:r=>esc(r.years.join(", ")),csv:r=>r.years.join(", ")}]});

  const votes=list.flatMap(E=>E.given.map(g=>({...g, E, v:awardVote(g.a)}))).filter(g=>g.v.cast && g.E.type!=="text"), alone=votes.filter(g=>!g.v.shared && g.v.next && g.v.lead>=0);
  const vcols=[{k:"w",h:"Winner",render:r=>{ const s=rkEl("span","",awardWinners(r.a,r.season)); s.append(phoneOnly(`${awShort(r.E.name)}, ${r.season}`)); return s; },csv:r=>awardPlain(r.a)},
    {k:"award",h:"Award",cls:"awp",render:r=>awLink(`${awShort(r.E.name)} ${r.season}`,{view:"season",season:r.season,at:r.E.slug}),csv:r=>`${awShort(r.E.name)} ${r.season}`}];
  const next=r=>{ const s=rkEl("span","",awardName(r.E.type,r.v.next.name,r.season)); if(r.v.level.length>1) s.append(rkEl("span","dim",` and ${r.v.level.length-1} more`)); return s; };
  awCard(grid, {title:"Closest votes", hint:"The smallest leads for an outright winner, the most votes cast first", by:["lead"], rows:alone.filter(g=>g.v.lead<=1).map(g=>({...g, lead:g.v.lead})).sort((x,y)=>x.lead-y.lead || y.v.cast-x.v.cast),
    cols:[...vcols,{k:"next",h:"Next",render:next,csv:r=>r.v.next.name},{k:"sc",h:"Votes",cls:"num",render:r=>`${r.v.n}\u2013${r.v.next.n}`,csv:r=>`${r.v.n}\u2013${r.v.next.n}`}]});
  awCard(grid, {title:"Most one-sided votes", hint:"The biggest share of the vote, with at least 20 votes cast", by:["share"], rows:votes.filter(g=>g.v.cast>=20 && !g.v.shared).map(g=>({...g, share:Math.round(g.v.n/g.v.cast*1000)/10})).sort((x,y)=>y.share-x.share || y.v.cast-x.v.cast),
    cols:[...vcols,{k:"of",h:"Votes",cls:"num",render:r=>`${r.v.n} of ${r.v.cast}`,csv:r=>`${r.v.n} of ${r.v.cast}`},{k:"share",h:"Share",cls:"num",render:r=>r.share.toFixed(1)+"%",csv:r=>r.share.toFixed(1)+"%"}]});
  /* on the ballot, winning or not; both partners of a team */
  const up=new Map(); votes.forEach(g=>{ if(!/^(player|team|manager)$/.test(g.E.type) || awSour(g.a)) return; const seen=new Set(); g.v.list.forEach(x=>{ if(x.name==="Other") return; String(x.name).split(g.E.type==="team"?"/":"\u0000").forEach(p=>{ const k=keyOf(p.trim()), id=k; if(seen.has(id)) return; seen.add(id);
    let r=up.get(k); if(!r) up.set(k, r={k, name:mgrName(p.trim()), n:0, won:0, got:0}); r.n++; r.got+=x.n; if(x.won) r.won++; }); }); });
  awCard(grid, {title:"Most nominations", hint:"Times among the names in a vote, for the awards given to a person or a team", by:["n"], rows:[...up.values()].sort(desc("n")),
    cols:[name,{k:"n",h:"Nominated",cls:"num"},{k:"won",h:"Won",cls:"num",render:r=>r.won||'<span class="dim">\u2014</span>',csv:r=>r.won}]});
  awCard(grid, {title:"Shared awards", hint:"Level at the top of the vote, so more than one winner", rows:votes.filter(g=>g.v.shared).sort((x,y)=>y.season.localeCompare(x.season)), cols:[{k:"season",h:"Season",cls:"mono awp"},{k:"award",h:"Award",cls:"awp",render:r=>awLink(awShort(r.E.name),{view:"season",season:r.season,at:r.E.slug}),csv:r=>awShort(r.E.name)},{...vcols[0],h:"Winners"},{k:"each",h:"Votes each",cls:"num",render:r=>String(r.v.n),csv:r=>r.v.n}]});
  return {csv:()=>downloadCsv([{k:"name",h:"Name"},{k:"n",h:"Awards"},{k:"play",h:"Playing"},{k:"manage",h:"Managing"},{k:"spirit",h:"Community"},{k:"named",h:"Fact or match"},{k:"what",h:"For"}], people.slice().sort(desc("n")).map(p=>({...p, what:awardGot(p.got)})), "awards-honours.csv")};
}
function awTourney(id){ if(!tourneys().has(id)) return document.createTextNode(id); const b=rkEl("button","linkish",id); b.type="button"; b.addEventListener("click",()=>showTourney(id)); return b; }

/* A table in a card with its own ways to pass it on, cut to the first ten. */
function awCard(grid, o){
  if(!o.rows.length) return;
  const st=AWARDS_UI, id=o.title, top=10, card=rkEl("div","reccard awhon"), head=rkEl("div","rh"), body=rkEl("div",""); let rows=o.rows, cols=o.cols;
  if(o.by){ const rk=recRanks({by:o.by, rows}); rows=rows.map((r,i)=>({...r,_rk:rk[i]})); cols=[{k:"_rk",h:"#",cls:"num rk"}, ...cols.map(c=>c.k===o.by[0]?{...c,cls:(c.cls||"")+" rv"}:c)]; }
  const n=()=>st.open.has(id)?rows.length:Math.min(top,rows.length);
  const draw=()=>{ const shown=rows.slice(0,n()), t=tableOf(cols,shown); if(o.by) t.querySelector("th").classList.add("rkh"); cols.forEach((c,i)=>{ if(/\bawp\b/.test(c.cls||"")) t.querySelectorAll("th")[i].classList.add("awp"); });
    [...t.querySelectorAll("tbody tr")].forEach((tr,i)=>{ if(shown[i]._rk===1) tr.classList.add("rec1"); }); body.replaceChildren(t); };
  head.appendChild(rkEl("h4","",o.title)); const btn=(t,go)=>{ const b=rkEl("button","",t); b.type="button"; b.addEventListener("click",()=>go(b)); head.appendChild(b); return b; };
  if(rows.length>top){ const say=()=>st.open.has(id)?"First "+top:"All "+rows.length; btn(say(),b=>{ st.open.has(id)?st.open.delete(id):st.open.add(id); b.textContent=say(); draw(); }); }
  head.appendChild(mtfButton(()=>mtfTable(`${o.title} (Tennis Tipping awards)`, cols, rows.slice(0,Math.min(n(),50)), siteLink("awards/honours")),"Copy for MTF",""));
  head.appendChild(pictureButton(()=>({title:o.title, file:["awards",o.title], make:()=>{ const w=tableOf(cols.map(c=>c.pic||c.csv?{...c,render:r=>{ const v=(c.pic||c.csv)(r); return v===""||v===0||v==null ? "\u2014" : esc(c.k==="award"||c.k==="what" ? v : recWide(v)); }}:c), rows.slice(0,Math.min(n(),25))); if(o.by) [...w.querySelectorAll("tbody tr")].forEach((tr,i)=>{ if(rows[i]._rk===1) tr.classList.add("rec1"); }); return tablePicture("Tennis Tipping awards", o.title, o.hint||"", w.querySelector("table")); }}),"Picture",""));
  btn("CSV",()=>downloadCsv(cols.map(c=>c.k==="_rk"?{...c,h:"Rank"}:c), rows, recSlug("awards "+o.title)+".csv"));
  card.appendChild(head); if(o.hint) card.appendChild(rkEl("p","rnote",o.hint)); draw(); card.appendChild(body); grid.appendChild(card);
}

/* ---------------- every award by season, newest season first ---------------- */
function awardsTable(top, mount){
  const h=rkEl("h3","sec","All years"); h.style.margin="0"; top.append(h);
  const list=awardList(), scroll=rkEl("div","tablescroll"), t=rkEl("table","awtable"), head=rkEl("tr","");
  const th=x=>{ const e=rkEl("th","nosort"); e.append(x); head.appendChild(e); }; th("Award"); AWARDS.forEach(s=>th(awLink(s.season,{view:"season",season:s.season})));
  const body=rkEl("tbody","");
  list.forEach(E=>{
    const tr=rkEl("tr",""), td0=rkEl("td","",awLink(E.name,{view:"award",award:E.slug})); if(AW_WAS[E.name]) td0.append(rkEl("small","",AW_WAS[E.name])); tr.appendChild(td0);
    AWARDS.forEach(s=>{
      const td=rkEl("td",""), g=E.given.find(x=>x.season===s.season);
      if(!g) td.innerHTML='<span class="dim">\u2014</span>';
      else if(g.a.type==="text") td.append(rkEl("span","awfact",awardWinners(g.a, s.season)));
      else g.a.winners.forEach(w=>td.append(rkEl("span","awone",awardName(g.a.type, w, s.season))));
      tr.appendChild(td);
    });
    body.appendChild(tr);
  });
  t.append(rkEl("thead","",head), body); scroll.appendChild(t); mount.appendChild(scroll);
  mount.appendChild(rkEl("p","hint","Pick a year for that season\u2019s votes, or an award for everybody who has won it."));
  return {csv:()=>awardsCsv(AWARDS.flatMap(s=>s.awards.map(a=>({season:s.season,a}))), "awards-every-vote")};
}

/* ==================================================================
   LINKS
   Every view goes in the URL so it can be posted, bookmarked and
   stepped back through. Without this a link to "my profile" just lands
   on the home page, which on a forum is most of the point.
   ================================================================== */
let ROUTING = false;
const enc = s => encodeURIComponent(String(s));

/* The back button goes back to where you were on the page, not to its top.
   Each step in the history has a number, and how far down its page was is kept
   under it as you scroll. The page is drawn again on the way back, so the
   browser can't do this itself. */
const PLACE = new Map();
let HERE = "", PLACE_N = 0;
const newPlace = () => { HERE=Date.now().toString(36)+"."+(++PLACE_N); try{ history.replaceState({...(history.state||{}), at:HERE}, ""); }catch(e){} };
(()=>{
  try{ history.scrollRestoration="manual"; }catch(e){}
  try{ (JSON.parse(sessionStorage.getItem("tt-place"))||[]).forEach(([k,v])=>PLACE.set(k,v)); }catch(e){}
  if(history.state && history.state.at) HERE=history.state.at; else newPlace();
  addEventListener("scroll",()=>{ PLACE.set(HERE, window.scrollY); },{passive:true});
  addEventListener("pagehide",()=>{ try{ sessionStorage.setItem("tt-place", JSON.stringify([...PLACE].slice(-200))); }catch(e){} });
  /* fires before the page is drawn again, so its scrolling isn't put down to the page being left */
  addEventListener("popstate",()=>{ if(!ROUTING && history.state && history.state.at) HERE=history.state.at; });
})();
function backToPlace(y){
  if(!y) return;
  const id=HERE; let got=0;
  const go=()=>{ window.scrollTo(0,y); got=window.scrollY; };
  go();
  /* some pages grow a moment after they are drawn; left alone once somebody scrolls or moves on */
  [0,60,200,600].forEach(ms=>setTimeout(()=>{ if(HERE===id && got<y && window.scrollY===got) go(); },ms));
}

function setHash(h){
  if(location.hash === "#"+h) return;
  ROUTING = true;
  location.hash = h;
  newPlace();
  setTimeout(()=>{ ROUTING=false; }, 0);
}

function currentHash(){
  return decodeURIComponent(location.hash.replace(/^#/,"")).trim();
}

/* Links posted before the Finals had one name in every season. */
const EVENT_WAS = {"World Tour Finals":"ATP Finals", "ATP":"ATP Finals", "WTF Turin":"ATP Finals", "Turin WTF":"ATP Finals",
  "NextGen":"NextGen Finals", "NextGenFinals":"NextGen Finals", "Jeddah":"NextGen Finals", "Year-end Finals":"ATP Finals",
  "Sao Paulo 2|2013":"Sao Paulo 3 CH"};                 // the second of two called Sao Paulo 2 CH that year

function applyHash(){
  const raw = location.hash.replace(/^#/,"");
  if(!raw) return false;
  const parts = raw.split("/").map(x=>decodeURIComponent(x));
  const [what, a, b] = parts;
  const go = view => { openView(view); return !!$("v-"+view); };
  switch(what){
    case "player":
      if(!a) return false;
      PROFILE.name=canonName(a); PROFILE.disc=b||"Singles";
      renderProfile(); return go("player");
    case "event":
      if(!a) return false;
      eventFromHash(a, b, parts[3], parts[4]); renderEvent(); return go("event");
    case "tournament":
      if(!a) return false;
      EVENT_UI.tourney=EVENT_WAS[a]||a; EVENT_UI.disc=b==="Doubles"?b:"Singles";
      renderEvent(); return go("event");
    case "calendar":
      calFromHash(raw.includes("/") ? raw.slice(raw.indexOf("/")+1) : ""); return go("calendar");
    case "h2h":
      Object.assign(H2H_UI, {sub:a==="draw"&&!b?"draw":"pair", min:0, all:false, sort:{k:"n",dir:-1}});
      if(H2H_UI.sub==="pair") Object.assign(H2H_UI, {a:a||"", b:b||"", disc:parts[3]==="Doubles"||isPair((a||"")+(b||"")) ? "Doubles" : "Singles"});
      return go("h2h");
    case "manager":
      if(a){ MANAGER_UI.name=a; renderManagerPage(); }
      return go("manager");
    case "records":
      REC_UI.tab = REC_TABS.some(t=>t[0]===a) ? a : "Singles";
      /* an address with a page but no level is an old one, and meant every match */
      REC_UI.level = REC_LEVELS.some(l=>l[0]===b) ? b : a ? "all" : "atp";
      REC_UI.at = parts[3]||""; REC_UI.focus = !!REC_UI.at;
      viewOnly("records"); refreshView(); return !!$("v-records");
    case "game":
      gameFromHash(parts.slice(1)); viewOnly("game"); renderGame(); return !!$("v-game");
    case "season":
      Object.assign(SEASON_UI, {season:a||"", disc:b==="Doubles"?b:"Singles", level:REC_LEVELS.some(l=>l[0]===parts[3])?parts[3]:"atp",
        at:SEASON_AT.some(x=>x[0]===parts[4])?parts[4]:""});
      seasonView(); renderSeason(); return !!$("v-season");
    case "players": case "teams":
      if(a){ wantTable(what, raw.slice(raw.indexOf("/")+1)); viewOnly(what); refreshView(); return true; }
      return go(what);
    case "matches":
      mFromHash(raw.includes("/") ? raw.slice(raw.indexOf("/")+1) : ""); return go("matches");
    case "live":
      if(!window.TTLive) return false;
      TTLive.open(a); return true;
    case "awards":
      awardsFromHash(parts.slice(1)); return go("awards");
    case "rankings": case "drankings":
      rankFromHash(rankTourOf(what), parts.slice(1)); return go(what);
    case "rank": {
      const t=a==="Doubles"?"Doubles":"Singles"; rankFromHash(t, []);
      if(b) RANK_UI[t].player=canonName(b); return go(RANK_UI[t].view); }
    default:
      return go(what);
  }
}

window.addEventListener("hashchange", ()=>{
  if(ROUTING) return;
  /* a step already in the history is going back or forward; anything else is a new address */
  const known=history.state && history.state.at===HERE && PLACE.has(HERE), y=known ? PLACE.get(HERE) : 0;
  if(!(history.state && history.state.at)) newPlace();
  /* stepping back to the plain address is stepping back to the first page */
  if(location.hash.length<2 && !EDIT){ viewOnly("home"); renderOverview(); } else applyHash();
  if(y) AWARDS_UI.atY=GAME_UI.atY=-9;                  // back to where the page was, not to the award or rule in its address
  backToPlace(y);
});

/* ==================================================================
   WHEN A MATCH HAPPENED
   Matches carry no date, but the calendar dates the tournament, so
   ordering a career is possible. Anything undated keeps its load order.
   ================================================================== */
function matchDate(m){
  const c=calFor(m.event, m.season);
  return c && c.date ? c.date : "";
}
/* Latest tournament first; within one tournament the final sits above the
   rounds that led to it. Files load in no particular order, so the order
   matches arrived in says nothing about when they were played. */
function newestFirst(list){
  return list.slice().sort((x,y)=>{
    const a=whenOf(x.event,x.season), b=whenOf(y.event,y.season);
    if(a!==b) return a<b ? 1 : -1;
    if(x.event!==y.event) return x.event<y.event ? -1 : 1;
    return roundRank(x.round)-roundRank(y.round) || (x.id||0)-(y.id||0);
  });
}

/* Playing order: the tournament's calendar date, then qualifying before the
   main draw and each round before the next. The season files hold a
   tournament's rounds in no fixed order (some list the final first), so load
   order can't stand in for the order of play. */
function inOrder(list){
  const when=new Map();
  const rows=list.map(m=>{
    const k=m.event+"|"+m.season;
    let d=when.get(k);
    if(d===undefined){ d=whenOf(m.event,m.season); when.set(k,d); }
    return {m, d, s:m.stage==="Main"?1:0};
  });
  rows.sort((x,y)=>{
    if(x.d!==y.d) return x.d<y.d ? -1 : 1;
    if(x.m.event!==y.m.event) return x.m.event<y.m.event ? -1 : 1;
    return x.s-y.s || (y.m.level||0)-(x.m.level||0) || (x.m.id||0)-(y.m.id||0);
  });
  return rows.map(r=>r.m);
}

/* A run can't carry across seasons whose results aren't on the site: winning
   the last match of 2018 and the first of 2024 is not two in a row. True when
   a season with no results lies between the two years. */
let YEARS_CACHE=null;
function loadedYears(){
  if(YEARS_CACHE && YEARS_CACHE.n===MATCHES.length) return YEARS_CACHE.set;
  const set=new Set();
  MATCHES.forEach(m=>{ const y=parseInt(m.season,10); if(!isNaN(y)) set.add(y); });
  YEARS_CACHE={n:MATCHES.length, set};
  return set;
}
function seasonGap(a, b){
  if(a==null || isNaN(a) || isNaN(b)) return false;
  const yrs=loadedYears();
  for(let y=a+1;y<b;y++) if(!yrs.has(y)) return true;
  return false;
}

/* ==================================================================
   EXTRA PLAYER FIGURES
   ================================================================== */
function bestWin(name, disc){
  let best=null;
  newestFirst(playerMatches(name, disc)).forEach(m=>{
    if(!wonBy(m,name)) return;
    const r=parseInt(m.loserRank,10);
    if(isNaN(r)) return;
    if(!best || r<best.rank) best={rank:r, over:sideOf(m,"loser"), event:m.event, season:m.season, round:m.round};
  });
  return best;
}

function longestStreak(name, disc){
  const ms=inOrder(playerMatches(name, disc));
  let run=0, best=0, from=null, bestFrom=null, bestTo=null, cur=null, prevYr=null;
  ms.forEach(m=>{
    const yr=parseInt(m.season,10);
    if(seasonGap(prevYr, yr)) run=0;
    if(!isNaN(yr)) prevYr=yr;
    if(wonBy(m,name)){
      if(!run) from=m;
      run++; cur=m;
      if(run>best){ best=run; bestFrom=from; bestTo=cur; }
    } else run=0;
  });
  return {length:best, from:bestFrom, to:bestTo};
}

function seasonRows(name, disc){
  const by=new Map(), picks=pickIndex();
  playerMatches(name, disc).forEach(m=>{
    const s=m.season||"\u2014";
    if(!by.has(s)) by.set(s,{season:s, w:0, l:0, titles:0, finals:0, sfs:0, events:new Set(), pk:newPicks()});
    const e=by.get(s), p=picks.get(m);
    if(p) addPicks(e.pk, p[wonBy(m,name)?0:1], wonBy(m,name));
    wonBy(m,name) ? e.w++ : e.l++;
    e.events.add(m.event);
    if(m.stage==="Main" && titleFinal(m)){ wonBy(m,name) ? e.titles++ : e.finals++; }
    if(m.stage==="Main" && m.round==="SF" && !wonBy(m,name)) e.sfs++;
  });
  return [...by.values()].map(e=>({...e, events:e.events.size, picks:pickPct(e.pk, 10),
    pct:(e.w+e.l)?Math.round(e.w/(e.w+e.l)*100)+"%":""}))
    .sort((a,b)=>String(b.season).localeCompare(String(a.season)));
}

/* ---------- one season's tournaments and how each one went ---------- */
/* A tournament's outcome for one player, as a short label and a line that says
   how it ended. The label is the timeline's own; what's added here is the round
   robins, the team events and the losses for want of picks. */
function yearResult(t, name, disc){
  const {event, season, list}=t, c=calFor(event, season);
  const line=(lead,m,side,score)=>({lead, who:side?sideOf(m,side):"", score});
  if(isTeamEvent(event)){
    const cup=teamTitles().find(x=>x.event===event && x.season===season && x.players.some(p=>keyOf(p)===keyOf(name)));
    if(cup) return {label:"W", cls:"w", say:{lead:"Won the title"+(cup.team?" with "+cup.team:"")}};
    const main=list.filter(m=>m.stage==="Main");
    if(!main.length) return {label:"RR", cls:"", say:{lead:"Round robin"}};
    const far=main.reduce((a,b)=>b.level<a.level?b:a);
    return {label:far.round, cls:far.round==="F"?"f":"", say:{lead:"Team event"}};
  }
  const rr=!!(c && /Finals$/i.test(c.name||""));
  const r=tlResult(list, name, tlIndex(), event+"|"+season+"|"+disc, rr);
  if(r.label==="W") return {label:"W", cls:"w", say:line("Beat",r.m,"loser",`${r.m.winnerScore}\u2013${r.m.loserScore} in the final`)};
  if(r.label==="RR") return {label:"RR", cls:"", say:{lead:"Round robin"}};
  if(!wonBy(r.m,name)) return {label:r.label, cls:r.cls==="tlf"?"f":r.q?"q":"", q:r.q,
    say:line("Lost to",r.m,"winner",`${r.m.loserScore}\u2013${r.m.winnerScore}`)};
  /* won the last match on record: gone after that for want of picks, or a gap */
  const gone=t.unplayed.find(m=>!wonBy(m,name) && !isByeSide(m.winner));
  if(gone){
    const q=gone.stage!=="Main", i=q ? (tlIndex().qOrder.get(event+"|"+season+"|"+disc)||[]).indexOf(gone.round) : -1;
    return {label:q ? "Q"+(i<0?"":i+1) : gone.round, cls:q?"q":gone.round==="F"?"f":"", q, say:line("No picks against",gone,"winner","")};
  }
  return {label:r.label, cls:r.q?"q":"", q:r.q, say:{lead:r.q ? "Came through qualifying; the rest isn\u2019t on the site" : "The result after that isn\u2019t on the site"}};
}
/* How they got in: a seeding, or Q, LL, ALT and the rest. */
function entryNote(t, name){
  const m=t.list.find(x=>x.stage==="Main")||t.list[0];
  const s=String((wonBy(m,name) ? m.winnerSeed : m.loserSeed)||"").trim();
  if(!s) return "";
  return /^\d+$/.test(s) ? "seed\u00a0"+s : ({Q:"qualifier",LL:"lucky loser",ALT:"alternate",WC:"wild card"})[s.toUpperCase()]||s;
}
const TYPE_NAME={atp:"ATP", ch:"Challenger", team:"Team/Exhibition"};
const shortDay = d => /^\d{4}-\d\d-\d\d$/.test(d||"")
  ? new Date(d+"T12:00Z").toLocaleDateString("en-CA",{day:"numeric",month:"short",timeZone:"UTC"}) : "";

function yearSection(box, name, disc, ms){
  yearCss(); box.innerHTML="";
  const years=[...new Set(ms.map(m=>m.season).filter(Boolean))].sort((a,b)=>b.localeCompare(a));
  if(!years.length) return;
  const year=years.includes(PROFILE.year) ? PROFILE.year : years[0];
  const again=()=>yearSection(box, name, disc, ms);

  const h=document.createElement("h3"); h.className="sec"; h.textContent="Tournaments by year"; box.appendChild(h);
  const nav=document.createElement("div"); nav.className="subnav yrnav";
  years.forEach(y=>{
    const b=document.createElement("button"); b.type="button"; b.textContent=y; b.setAttribute("aria-pressed", String(y===year));
    b.addEventListener("click",()=>{ const x=nav.scrollLeft; PROFILE.year=y; PROFILE.type=""; PROFILE.open.clear(); again();
      const n=box.querySelector(".yrnav"); if(n) n.scrollLeft=x; });
    nav.appendChild(b); });
  box.appendChild(nav);

  /* the year's matches, tournament by tournament, latest first */
  const by=new Map();
  newestFirst(ms.filter(m=>m.season===year)).forEach(m=>{
    if(!by.has(m.event)) by.set(m.event,{event:m.event, season:year, type:eventType(m), list:[], unplayed:[]});
    by.get(m.event).list.push(m); });
  const k=keyOf(name), mine=s=>String(s).split("/").some(p=>keyOf(p.trim())===k);
  MATCHES.forEach(m=>{ if(m.isBye && m.season===year && m.disc===disc && by.has(m.event) && mine(m.loser)) by.get(m.event).unplayed.push(m); });
  const all=[...by.values()], types=["atp","ch","team"].filter(t=>all.some(x=>x.type===t));
  if(!types.includes(PROFILE.type)) PROFILE.type="";
  const rows=all.filter(t=>!PROFILE.type || t.type===PROFILE.type);
  rows.forEach(t=>{ t.w=t.list.filter(m=>wonBy(m,name)).length; t.l=t.list.length-t.w; t.res=yearResult(t, name, disc); });

  const n=(x,one,many)=>x+"\u00a0"+(x===1?one:many);
  const w=rows.reduce((s,t)=>s+t.w,0), l=rows.reduce((s,t)=>s+t.l,0);
  const won=rows.filter(t=>t.list.some(m=>m.stage==="Main" && titleFinal(m) && wonBy(m,name))).length;
  const cups=rows.filter(t=>isTeamEvent(t.event) && t.res.label==="W").length;
  const bar=document.createElement("div"); bar.className="yrbar";
  const sum=document.createElement("p"); sum.className="yrsum";
  sum.textContent=[n(rows.length,"tournament","tournaments"), `${w}\u2013${l}`, won?n(won,"title","titles"):"", cups?n(cups,"team title","team titles"):""].filter(Boolean).join(" \u00b7 ");
  bar.appendChild(sum);
  if(types.length>1){
    const sel=document.createElement("select"); sel.setAttribute("aria-label","Event type");
    sel.innerHTML='<option value="">All events</option>'+types.map(t=>`<option value="${t}">${TYPE_NAME[t]}</option>`).join("");
    sel.value=PROFILE.type; sel.addEventListener("change",()=>{ PROFILE.type=sel.value; again(); }); bar.appendChild(sel);
  }
  const id=t=>t.event+"|"+t.season, every=rows.every(t=>PROFILE.open.has(id(t)));
  const flip=document.createElement("button"); flip.type="button"; flip.className="btn sm"; flip.textContent=every?"Hide matches":"Show every match";
  flip.addEventListener("click",()=>{ rows.forEach(t=>every?PROFILE.open.delete(id(t)):PROFILE.open.add(id(t))); again(); });
  bar.appendChild(flip); box.appendChild(bar);

  const listBox=document.createElement("div"); listBox.className="yrlist"; box.appendChild(listBox);
  const el=(tag,cls,txt)=>{ const x=document.createElement(tag); if(cls) x.className=cls; if(txt!=null) x.textContent=txt; return x; };
  const go=(t,q)=>showEvent(t.event, t.season, disc, q?"Qualifying":"Main");
  rows.forEach(t=>{
    const c=calFor(t.event,t.season)||{}, r=t.res, row=el("div","yrrow"), head=el("div","yrhead");
    const left=el("div","yrname"), ev=el("button","linkish",t.event); ev.type="button";
    ev.addEventListener("click",()=>go(t, r.q)); left.appendChild(ev);
    left.appendChild(el("span","yrmeta",[shortDay(c.date), SURFACE_NAME[c.surface]||"", TYPE_NAME[t.type], entryNote(t,name)].filter(Boolean).join(" \u00b7 ")));
    const said=el("div","yrsay"); said.appendChild(document.createTextNode(r.say.lead+(r.say.who?" ":"")));
    if(r.say.who){ said.appendChild(nameLinks(r.say.who,disc)); if(r.say.score) said.appendChild(document.createTextNode(" "+r.say.score)); }
    if(disc==="Doubles"){
      const mates=[...new Set(t.list.map(m=>partnerIn(m, wonBy(m,name)?"winner":"loser", name)).filter(Boolean))];
      if(mates.length){ const p=el("div","yrmate","with "); mates.forEach((x,i)=>{ if(i) p.appendChild(document.createTextNode(", ")); p.appendChild(nameLinks(x,disc)); }); said.appendChild(p); }
    }
    const open=PROFILE.open.has(id(t)), btn=el("button","yrmore"); btn.type="button"; btn.setAttribute("aria-expanded",String(open));
    btn.setAttribute("aria-label",`${open?"Hide":"Show"} the matches at ${t.event}`); btn.textContent=open?"\u25B4":"\u25BE";
    btn.addEventListener("click",()=>{ open?PROFILE.open.delete(id(t)):PROFILE.open.add(id(t)); again(); });
    head.append(el("span","yrres "+r.cls, r.label), left, said, el("span","yrwl",`${t.w}\u2013${t.l}`), btn); row.appendChild(head);
    if(open){
      const g=el("div","yrms");
      t.list.forEach(m=>{ const v=wonBy(m,name);
        const a=el("span","rnd",m.stage!=="Main" && (isTeamEvent(t.event) || /Finals$/i.test(c.name||"")) ? "RR" : m.round), b=el("span",v?"yrwon":"dim",v?"beat":"lost to"), d=el("span","mono", v?`${m.winnerScore}\u2013${m.loserScore}`:`${m.loserScore}\u2013${m.winnerScore}`);
        const o=el("span"); o.appendChild(nameLinks(sideOf(m,v?"loser":"winner"),disc)); g.append(a,b,o,d); });
      row.appendChild(g);
    }
    listBox.appendChild(row);
  });
  const note=el("p","hint tllegend","W won the title \u00b7 F, SF, QF, R16\u2026 the round lost in \u00b7 RR round robin \u00b7 Q1\u2013Q3 lost in qualifying. W\u2013L counts qualifying too.");
  box.appendChild(note);
}
function yearCss(){
  if($("yrCss")) return;
  const st=document.createElement("style"); st.id="yrCss";
  st.textContent=`
.yrnav{flex-wrap:nowrap;overflow-x:auto;scrollbar-width:thin}
.yrnav button{flex:none}
.yrbar{display:flex;flex-wrap:wrap;gap:8px 12px;align-items:center;margin:0 0 4px}
.yrsum{margin:0;flex:1 1 190px;font-family:"IBM Plex Mono",monospace;font-size:12.5px}
.yrbar select{width:auto;padding:6px 30px 6px 10px;font-size:13px}
.yrrow{border-bottom:1px solid var(--rule)}
.yrhead{display:grid;grid-template-columns:46px minmax(0,1.15fr) minmax(0,1fr) 56px 34px;gap:2px 12px;align-items:center;padding:9px 0}
.yrres{font-family:"IBM Plex Mono",monospace;font-size:12.5px;text-align:center;padding:4px 0;border:1px solid var(--rule-strong);border-radius:2px}
.yrres.w{background:var(--ball);border-color:var(--ball);color:var(--court);font-weight:600}
.yrres.f{border-color:var(--ball);color:var(--ball);font-weight:600}
.yrres.q{color:var(--slate);border-color:var(--rule)}
.yrname{min-width:0}
.yrname .linkish{font-weight:500;overflow-wrap:anywhere;text-align:left}
.yrmeta{display:block;font-size:12px;color:var(--slate);margin-top:2px}
.yrsay{font-size:13px;color:var(--slate);overflow-wrap:anywhere}
.yrsay .linkish{color:var(--line)}
.yrwl{font-family:"IBM Plex Mono",monospace;font-size:13px;text-align:right}
.yrmore{background:none;border:0;color:var(--slate);font-size:15px;line-height:1;cursor:pointer;min-height:34px;padding:0}
.yrmore:hover{color:var(--ball)}
.yrms{display:grid;grid-template-columns:max-content max-content minmax(0,1fr) max-content;gap:5px 12px;margin:0 34px 12px 58px;font-size:13px}
.yrms .mono{text-align:right}
.yrwon{color:var(--ball)}
@media(max-width:700px){
  .yrhead{grid-template-columns:46px minmax(0,1fr) 44px 34px}
  .yrname{grid-column:2}.yrwl{grid-column:3;grid-row:1}.yrmore{grid-column:4;grid-row:1}
  .yrsay{grid-column:2/-1;grid-row:2}.yrres{grid-row:1}
  .yrms{margin:0 0 12px 58px;gap:6px 9px}
}`;
  document.head.appendChild(st);
}

/* The other half of a player's team in one doubles match. */
function partnerIn(m, side, name){
  const k=keyOf(name);
  const mate=String(m[side]).split("/").map(x=>x.trim()).find(p=>p && keyOf(p)!==k);
  return mate && !isByeName(mate) ? canonName(mate) : "";
}

/* Who a player has partnered, and how the pairing fared. */
function partnerRows(name){
  const k=keyOf(name), by=new Map();
  MATCHES.forEach(m=>{
    if(m.disc!=="Doubles" || m.isBye) return;
    ["winner","loser"].forEach(sideName=>{
      const parts=String(m[sideName]).split("/").map(x=>x.trim());
      if(!parts.some(p=>keyOf(p)===k)) return;
      const mate=parts.find(p=>keyOf(p)!==k);
      if(!mate) return;
      const mk=keyOf(mate);
      if(!by.has(mk)) by.set(mk,{partner:canonName(mate), w:0, l:0, titles:0});
      const e=by.get(mk);
      sideName==="winner" ? e.w++ : e.l++;
      if(sideName==="winner" && m.stage==="Main" && titleFinal(m)) e.titles++;
    });
  });
  return [...by.values()].map(e=>({...e, played:e.w+e.l,
    record:`${e.w}\u2013${e.l}`, pct:(e.w+e.l)?Math.round(e.w/(e.w+e.l)*100)+"%":""}))
    .sort((a,b)=>b.played-a.played);
}

/* ==================================================================
   GRAND SLAM TIMELINE
   The round a player reached at each Grand Slam, Masters and the
   year-end Finals, one column a season, the way the ATP sets out a
   player's performance timeline. A Masters row only counts the tour
   event (the Challengers that share a name are filed as "Rome CH" and
   so on), Hamburg is a Masters to 2008 and Shanghai from 2009, and
   Montreal and Toronto share the Canada row.
   ================================================================== */
const TL_ROWS = [
  {group:"Grand Slams", label:"Australian Open", events:["Australian Open"]},
  {group:"Grand Slams", label:"Roland Garros",   events:["Roland Garros"]},
  {group:"Grand Slams", label:"Wimbledon",       events:["Wimbledon"]},
  {group:"Grand Slams", label:"U.S. Open",       events:["U.S. Open"]},
  {group:"Masters", label:"Indian Wells", events:["Indian Wells"]},
  {group:"Masters", label:"Miami",        events:["Miami"]},
  {group:"Masters", label:"Monte Carlo",  events:["Monte Carlo"]},
  {group:"Masters", label:"Madrid",       events:["Madrid"]},
  {group:"Masters", label:"Rome",         events:["Rome"]},
  {group:"Masters", label:"Hamburg",      events:["Hamburg"], until:2008},
  {group:"Masters", label:"Canada",       events:["Montreal","Toronto"]},
  {group:"Masters", label:"Cincinnati",   events:["Cincinnati"]},
  {group:"Masters", label:"Shanghai",     events:["Shanghai"], from:2009},
  {group:"Masters", label:"Paris",        events:["Paris"]},
  {group:"Finals", label:"ATP Finals", yef:true}
];

/* What the timeline needs to know about every tournament, worked out once
   until the data changes: which calendar rows are tour events, which event
   is the year-end Finals each season (its name has changed over the years),
   which events have results, and each qualifying draw's rounds in playing
   order so a loss reads Q1, Q2 or Q3. */
let TL_CACHE = null;
function tlIndex(){
  const key=MATCHES.length+"|"+CALENDAR.length;
  if(TL_CACHE && TL_CACHE.key===key) return TL_CACHE;
  const tour=new Set(), yef=new Map();
  CALENDAR.forEach(c=>{
    if(!c.challenger) tour.add(c.event+"|"+(c.season||""));
    /* "ATP Finals" in the calendar, or the newer rows named for Turin ("WTF Turin") */
    if(c.name==="ATP Finals" || (!c.challenger && /\bWTF\b/i.test(c.name||""))){
      if(!yef.has(c.season)) yef.set(c.season, new Set());
      yef.get(c.season).add(c.event);
    }
  });
  const has=new Set(), qr=new Map();
  MATCHES.forEach(m=>{
    if(m.isBye) return;
    const k=m.event+"|"+m.season+"|"+m.disc;
    has.add(k);
    if(m.stage!=="Main"){
      let s=qr.get(k); if(!s){ s=new Set(); qr.set(k,s); }
      s.add(m.round);
    }
  });
  const lv=r => QUAL_LEVELS[r]!==undefined ? QUAL_LEVELS[r] : 9;
  const qOrder=new Map();
  qr.forEach((s,k)=>qOrder.set(k, [...s].sort((a,b)=>lv(b)-lv(a))));
  TL_CACHE={key, tour, yef, has, qOrder};
  return TL_CACHE;
}

/* The events a row stands for in one season: none where it wasn't held or
   wasn't a Masters that year. */
function tlEvents(row, season, ix){
  const y=parseInt(season,10);
  if(row.from && y<row.from) return [];
  if(row.until && y>row.until) return [];
  if(row.yef) return [...(ix.yef.get(season)||[])];
  return row.events.filter(ev=>ix.tour.has(ev+"|"+season));
}

/* How far a player got, from their matches at one tournament. */
function tlResult(list, name, ix, key, yef){
  const score = m => `${m.loserScore}–${m.winnerScore}`;
  const main=list.filter(m=>m.stage==="Main");
  if(main.length){
    const won=main.filter(m=>wonBy(m,name)), lost=main.filter(m=>!wonBy(m,name));
    const fin=won.find(m=>m.round==="F");
    if(fin) return {label:"W", cls:"tlw", m:fin,
      tip:`Won the title, beat ${sideOf(fin,"loser")} ${fin.winnerScore}–${fin.loserScore}`};
    if(lost.length){
      const m=lost.reduce((a,b)=>b.level<a.level?b:a);
      return {label:m.round, cls: m.round==="F" ? "tlf" : (m.level<=2 ? "tld" : ""), m,
        tip:`Lost to ${sideOf(m,"winner")} in the ${m.round}, ${score(m)}`};
    }
    const m=won.reduce((a,b)=>b.level<a.level?b:a);
    const reached=MAIN_LABEL[m.level-1]||m.round;
    return {label:reached, cls:"", m,
      tip:`Reached the ${reached}; the result after that isn't on the site`};
  }
  if(yef) return {label:"RR", cls:"", m:list[0], tip:"Played the round robin"};
  const lost=list.filter(m=>!wonBy(m,name));
  if(lost.length){
    const m=lost[0], i=(ix.qOrder.get(key)||[]).indexOf(m.round);
    return {label:"Q"+(i<0?"":i+1), cls:"tlq", m, q:true,
      tip:`Lost to ${sideOf(m,"winner")} in qualifying (${m.round}), ${score(m)}`};
  }
  return {label:"Q", cls:"tlq", m:list[list.length-1], q:true,
    tip:"Came through qualifying; the main-draw result isn't on the site"};
}

/* The grid itself, or null for a player who never played one of these. */
function slamTimeline(name, disc, ms){
  const ix=tlIndex();
  const mine=new Map();
  ms.forEach(m=>{
    const k=m.event+"|"+m.season;
    if(!mine.has(k)) mine.set(k,[]);
    mine.get(k).push(m);
  });
  const yrs=[...new Set(ms.map(m=>parseInt(m.season,10)).filter(y=>!isNaN(y)))];
  if(!yrs.length) return null;
  const lo=Math.min(...yrs), hi=Math.max(...yrs);
  const cols=[...loadedYears()].filter(y=>y>=lo && y<=hi).sort((a,b)=>a-b).map(String);
  const rows=TL_ROWS.filter(r=>cols.some(s=>{
    const y=+s; return !(r.from && y<r.from) && !(r.until && y>r.until); }));

  let any=false;
  const built=rows.map(row=>{
    let titles=0, w=0, l=0;
    const cells=cols.map(season=>{
      const evs=tlEvents(row, season, ix);
      if(!evs.length) return {kind:"x"};
      const list=[].concat(...evs.map(ev=>mine.get(ev+"|"+season)||[]));
      if(list.length){
        any=true;
        list.forEach(m=>{
          if(m.stage!=="Main" && !row.yef) return;
          wonBy(m,name) ? w++ : l++;
        });
        const ev=list[0].event;
        const res=tlResult(list, name, ix, ev+"|"+season+"|"+disc, row.yef);
        if(res.label==="W") titles++;
        return {kind:"r", res};
      }
      const held=evs.some(ev=>ix.has.has(ev+"|"+season+"|"+disc));
      return {kind: held ? "dash" : "na"};
    });
    return {row, cells, titles, wl:(w||l) ? `${w}–${l}` : ""};
  });
  if(!any) return null;

  tlCss();
  const wrap=document.createElement("div"); wrap.className="tablescroll tlwrap";
  const tbl=document.createElement("table"); tbl.className="tl";
  const gapAt=i => i>0 && (+cols[i])-(+cols[i-1])>1;

  const thead=document.createElement("thead"), htr=document.createElement("tr");
  const th0=document.createElement("th"); th0.className="nosort tlname"; th0.textContent="Tournament";
  htr.appendChild(th0);
  cols.forEach((s,i)=>{
    const th=document.createElement("th"); th.className="nosort"; th.appendChild(seasonLink(s));
    if(gapAt(i)){ th.classList.add("tlgap");
      th.title=`${+cols[i-1]+1}–${+s-1}: no results on the site`; }
    htr.appendChild(th);
  });
  ["Titles","W–L"].forEach(h=>{
    const th=document.createElement("th"); th.className="nosort tlsum"; th.textContent=h; htr.appendChild(th); });
  thead.appendChild(htr); tbl.appendChild(thead);

  const tb=document.createElement("tbody");
  let group="";
  built.forEach(({row, cells, titles, wl})=>{
    if(row.group!==group){
      group=row.group;
      const gr=document.createElement("tr"); gr.className="tlg";
      const gth=document.createElement("th"); gth.textContent=group; gr.appendChild(gth);
      const gtd=document.createElement("td"); gtd.colSpan=cols.length+2; gr.appendChild(gtd);
      tb.appendChild(gr);
    }
    const tr=document.createElement("tr");
    const th=document.createElement("th"); th.textContent=row.label; tr.appendChild(th);
    cells.forEach((c,i)=>{
      const td=document.createElement("td");
      if(gapAt(i)) td.classList.add("tlgap");
      if(c.kind==="r"){
        const r=c.res;
        if(r.cls) td.classList.add(r.cls);
        const b=document.createElement("button"); b.textContent=r.label; b.title=r.tip;
        b.addEventListener("click",()=>{
          showEvent(r.m.event, r.m.season, disc, r.q ? "Qualifying" : "Main");
        });
        td.appendChild(b);
      } else if(c.kind==="dash"){ td.classList.add("tldash"); td.textContent="–"; td.title="Didn't play"; }
      else if(c.kind==="na"){ td.classList.add("tlna"); td.textContent="·"; td.title="No results on the site"; }
      tr.appendChild(td);
    });
    const t1=document.createElement("td"); t1.className="tlsum"; t1.textContent=titles||""; tr.appendChild(t1);
    const t2=document.createElement("td"); t2.className="tlsum"; t2.textContent=wl; tr.appendChild(t2);
    tb.appendChild(tr);
  });
  tbl.appendChild(tb); wrap.appendChild(tbl);
  return wrap;
}

function tlCss(){
  if($("tlCss")) return;
  const st=document.createElement("style"); st.id="tlCss";
  st.textContent=`
.tl{width:auto;font-family:"IBM Plex Mono",monospace;font-size:12px}
.tl thead th{text-align:center;padding:9px 3px;letter-spacing:.04em}
.tl thead th.tlname{text-align:left}
.tl thead th .linkish{color:var(--slate);border-bottom-color:transparent}
.tl thead th .linkish:hover{color:var(--ball);border-bottom-color:var(--ball)}
.tl th.tlname,.tl tbody th{position:sticky;left:0;z-index:3;background:var(--court)}
.tl tbody th{text-align:left;font-family:"IBM Plex Sans",system-ui,sans-serif;font-weight:500;font-size:13px;
  padding:5px 16px 5px 0;white-space:nowrap;border-bottom:1px solid var(--rule)}
.tl tbody td{padding:3px 2px;text-align:center}
.tl tbody tr:hover th{background:var(--panel)}
.tl tr.tlg th{font-family:"IBM Plex Mono",monospace;font-size:9.5px;letter-spacing:.13em;text-transform:uppercase;
  color:var(--ball);font-weight:500;padding:16px 0 6px;border-bottom:1px solid var(--rule-strong)}
.tl tr.tlg td{border-bottom:1px solid var(--rule-strong)}
.tl tr.tlg:hover,.tl tr.tlg:hover th{background:none}
.tl td button{background:none;border:0;font:inherit;color:var(--line);cursor:pointer;
  min-width:38px;padding:3px 4px;border-radius:2px}
.tl td button:hover{outline:1px solid var(--ball)}
.tl td.tlw button{background:var(--ball);color:var(--court);font-weight:600}
.tl td.tlf button{color:var(--ball);font-weight:600}
.tl td.tld button{font-weight:600}
.tl td.tlq button{color:var(--slate)}
.tl td.tldash{color:var(--slate)}
.tl td.tlna{color:rgba(126,152,166,.35)}
.tl .tlgap{border-left:2px solid var(--rule-strong)}
.tl .tlsum{padding-left:14px;text-align:right;color:var(--line)}
.tl thead th.tlsum{text-align:right}
.tllegend{font-size:11.5px}`;
  document.head.appendChild(st);
}

/* ==================================================================
   SEEDS
   Whether being seeded is worth anything, which in a tipping game is a
   fair question to ask of the seeding itself.
   ================================================================== */
function seedRows(season, disc){
  const band = s => {
    const n=parseInt(s,10);
    if(!isNaN(n)) return n<=4 ? "1\u20134" : n<=8 ? "5\u20138" : n<=16 ? "9\u201316" : "17+";
    const t=String(s||"").toUpperCase();
    if(t==="Q")  return "Qualifier";
    if(t==="LL") return "Lucky loser";
    if(t)        return t;
    return "Unseeded";
  };
  const by=new Map();
  MATCHES.forEach(m=>{
    if(m.stage!=="Main" || m.isBye) return;
    if(season && m.season!==season) return;
    if(disc && m.disc!==disc) return;
    [["winner",m.winnerSeed],["loser",m.loserSeed]].forEach(([who,sd])=>{
      const b=band(sd);
      if(!by.has(b)) by.set(b,{band:b, w:0, l:0, titles:0, finals:0});
      const e=by.get(b);
      who==="winner" ? e.w++ : e.l++;
      if(titleFinal(m)){ who==="winner" ? e.titles++ : e.finals++; }
    });
  });
  const ORDER=["1\u20134","5\u20138","9\u201316","17+","Unseeded","Qualifier","Lucky loser","SE","ALT","WC"];
  return [...by.values()].map(e=>({...e, played:e.w+e.l,
    pct:(e.w+e.l)?Math.round(e.w/(e.w+e.l)*100)+"%":"", pctNum:(e.w+e.l)?e.w/(e.w+e.l):-1}))
    .sort((a,b)=>{
      const i=ORDER.indexOf(a.band), j=ORDER.indexOf(b.band);
      return (i<0?99:i)-(j<0?99:j);
    });
}

/* ==================================================================
   SCORE DETAIL
   Matches taken from the old database carry a single figure a side,
   with no tiebreak or set detail. Anything counting SRs or sets means
   something different across that boundary, so it's said plainly
   rather than left for someone to work out.
   ================================================================== */
const DETAIL_FROM = "2019";
function detailNote(seasons){
  const old=[...new Set(seasons)].filter(s=>s && s<DETAIL_FROM);
  if(!old.length) return null;
  const p=document.createElement("p"); p.className="hint";
  p.textContent=`Seasons before ${DETAIL_FROM} came from the game's own database, which `
    + `recorded one figure a side. Tiebreak and set detail begins with ${DETAIL_FROM}.`;
  return p;
}

/* ==================================================================
   OVERVIEW
   A front door. The calendar is a fine index but a poor first
   impression of twenty seasons.
   ================================================================== */
/* how many pairs there have been: the Teams table without working out the rest of it */
function teamCount(){
  const s=new Set();
  MATCHES.forEach(m=>{ if(m.disc==="Doubles" && !m.isBye && matchBucket(m)) s.add(teamKeyOf(m.winner)).add(teamKeyOf(m.loser)); });
  return s.size;
}
let OLDER = false;                  // while the older seasons are on their way
let LOADING = true;                 // until the first files are in, or have failed
function renderOverview(){
  if(!viewOn("v-home")) return;
  const mount=$("homeMount"); if(!mount) return;
  mount.innerHTML="";
  if(!MATCHES.length && !CALENDAR.length){
    mount.innerHTML=`<div class="empty"><strong>${LOADING?"Loading\u2026":"Nothing loaded yet"}</strong></div>`;
    return;
  }

  const seasons=[...new Set(MATCHES.map(m=>m.season).filter(Boolean))].sort();
  const titles=deriveTitles();
  const players=derivePlayers();
  const grid=document.createElement("div"); grid.className="statgrid";
  [["Seasons", seasons.length ? `${seasons[0]}\u2013${seasons[seasons.length-1]}` : "\u2014",
      `${CALENDAR.filter(c=>!toCome(c)).length.toLocaleString()} tournaments`],
   ["Matches", playedCount().toLocaleString(), `${titles.length.toLocaleString()} finals played`],
   ["Players", players.length.toLocaleString(), `${teamCount().toLocaleString()} doubles teams`],
   ["Managers", String(mgrNames(CALENDAR.filter(c=>!toCome(c))).length),
      "who have run a tournament"]
  ].forEach(([k,v,note])=>{
    const c=document.createElement("div"); c.className="stat";
    c.innerHTML=`<span class="k">${esc(k)}</span><span class="v">${esc(v)}</span>
      <span class="note">${esc(note)}</span>`;
    grid.appendChild(c);
  });
  mount.appendChild(grid);
  renderOnThisDay(mount);

  /* who is on top right now */
  ["Singles","Doubles"].forEach(tour=>{
    const wk=latestWeek(tour);
    if(!wk || !wk.list || !wk.list.length) return;
    const top=wk.list.slice().sort((a,b)=>a.rank-b.rank).slice(0,5);
    const h=document.createElement("h3"); h.className="sec";
    h.textContent=`${tour} top five \u2014 ${histLabel({week:wk.name, season:wk.season})}`;
    mount.appendChild(h);
    mount.appendChild(tableOf([
      {k:"rank",h:"#",cls:"num"},
      {k:"player",h:"Player",render:r=>nameLinks(r.player,tour), csv:r=>r.player},
      {k:"country",h:"",cls:"ctry"},
      {k:"points",h:"Points",cls:"num"}], top.map(r=>({
        rank:r.rank, player:r.name, country:r.country, points:r.points}))));
  });

  /* the most recent tournaments with results */
  const recent=titles.slice().sort((a,b)=>
    whenOf(b.event,b.season).localeCompare(whenOf(a.event,a.season))).slice(0,8);
  if(recent.length){
    const h=document.createElement("h3"); h.className="sec"; h.textContent="Latest champions";
    mount.appendChild(h);
    mount.appendChild(tableOf([
      {k:"event",h:"Tournament",render:r=>{
        const b=document.createElement("button"); b.className="linkish"; b.textContent=r.event;
        b.addEventListener("click",()=>showEvent(r.event,r.season)); return b;}, csv:r=>r.event},
      {k:"season",h:"Season",cls:"mono"},
      {k:"sWinner",h:"Singles",render:r=>r.sWinner?nameLinks(r.sWinner,"Singles"):"\u2014", csv:r=>r.sWinner},
      {k:"dWinner",h:"Doubles",render:r=>r.dWinner?nameLinks(r.dWinner,"Doubles"):"\u2014", csv:r=>r.dWinner}
    ], recent));
  }
  renderMilestones(mount);
  const note=detailNote(seasons);
  if(note) mount.appendChild(note);
}

/* ==================================================================
   ON THIS DAY
   What happened on a date in past seasons: finals, and changes at no. 1.
   Matches carry no date, so a final is put on the Sunday its tournament
   ended, worked out from the calendar's start date. A day with little on
   it is filled up from the days around it, and those say which day.
   ================================================================== */
const OTD_UI = {date:"", all:false};
const OTD_MIN = 4, OTD_SHOW = 5;
const isoOf = d => { const z=n=>String(n).padStart(2,"0"); return `${d.getFullYear()}-${z(d.getMonth()+1)}-${z(d.getDate())}`; };
const shiftDay = (iso, n) => { const d=new Date(iso+"T12:00:00"); d.setDate(d.getDate()+n); return isoOf(d); };
/* two weeks: the Slams, Indian Wells and Miami, and the bigger Masters since they grew to 96 and 128 */
function eventEnds(c){
  const long=REC_SLAMS[c.event] || c.event==="Indian Wells" || c.event==="Miami" || (REC_MASTERS.has(c.event) && c.event!=="Paris" && (c.draw||[])[0]>=96);
  const d=new Date(shiftDay(c.date, long?10:3)+"T12:00:00");
  return shiftDay(isoOf(d), (7-d.getDay())%7);
}
/* how much an event weighs beside another: roughly its winner's points */
function eventWorth(event, season){
  const ix=tlIndex();
  return (ix.yef.get(season)||new Set()).has(event) ? 1500 : !ix.tour.has(event+"|"+season) ? 100
    : REC_SLAMS[event] ? 2000 : recMastersName(event, season) ? 1000 : 375;
}
let OTD_CACHE = null;
function otdItems(){
  const key=[MATCHES.length, WEEKS.length, REG.size, ALIAS.size, CALENDAR.length, TEAM_TITLES.length].join("|");
  if(OTD_CACHE && OTD_CACHE.key===key) return OTD_CACHE.items;
  const items=[], finals=new Map(), firsts=new Map();
  MATCHES.forEach(m=>{ if(m.round!=="F" || m.stage!=="Main" || m.isBye || allOnly(m.event)) return;
    const k=m.event+"|"+m.season; if(!finals.has(k)) finals.set(k,{Singles:[],Doubles:[]});
    if(finals.get(k)[m.disc]) finals.get(k)[m.disc].push(m); });
  milestoneData().hits.forEach(h=>{ if(h.kind==="title"){ if(!firsts.has(h.m)) firsts.set(h.m,[]); firsts.get(h.m).push(h); } });
  const cups=new Map(teamTitles().map(t=>[t.event+"|"+t.season,t]));
  const the=ev=>(/(Open|Finals|Cup|Olympics)$/.test(ev)?"the ":"");
  /* a 1–0 is how a result without a score is filed, so it isn't shown as one */
  const score=m=>+m.winnerScore===1 && +m.loserScore===0 || (!+m.winnerScore && !+m.loserScore) ? "" : " "+rrScore(m);
  CALENDAR.forEach(c=>{
    if(!c.date) return;
    const k=c.event+"|"+c.season, f=finals.get(k), cup=cups.get(k), ev={ev:c.event, season:c.season};
    if(cup) items.push({date:eventEnds(c), worth:300, say:[cup.team ? cup.team+" won " : {n:cup.players.join("/"), d:"Doubles"}, cup.team?"":" won ", the(c.event), ev,
      cup.beatTeam ? `, beating ${cup.beatTeam}${cup.score?" "+cup.score:""}` : "", "."], note:cup.team && cup.players.length ? cup.players.join(", ") : ""});
    if(!f) return;
    /* two finals under one name can't be told apart, so neither is claimed */
    const s=f.Singles.length===1 && f.Singles[0], d=f.Doubles.length===1 && f.Doubles[0];
    if(!s && !d) return;
    const say=[], side=(m,w)=>({n:sideOf(m,w), d:m.disc});
    if(s) say.push(side(s,"winner"), " won ", the(c.event), ev, ", beating ", side(s,"loser"), score(s), ".");
    if(d) say.push(...(s ? [" ", side(d,"winner"), " beat ", side(d,"loser"), score(d), " in the doubles final."]
      : [side(d,"winner"), " won the doubles at ", the(c.event), ev, ", beating ", side(d,"loser"), score(d), "."]));
    const by=new Map();
    [s,d].filter(Boolean).forEach(m=>(firsts.get(m)||[]).forEach(h=>{
      const t=`${h.n===1?"First":ordinal(h.n)} ${m.disc.toLowerCase()} title`; if(!by.has(t)) by.set(t,[]); by.get(t).push(h.name); }));
    items.push({date:eventEnds(c), worth:eventWorth(c.event, c.season), say, note:[...by].map(([t,who])=>`${t} for ${who.join(" and ")}`).join(" \u00b7 ")});
  });
  /* the 2007 estimates start from nothing, so the first half of that year isn't used */
  ["Singles","Doubles"].forEach(tour=>{
    const been=new Set(); let prev=null;
    tourWeeks(tour).forEach(w=>{
      const top=(w.list||[]).filter(r=>r.rank===1).map(r=>r.name);
      if(!top.length || !w.date) return;
      const date=isoOf(w.date), old=prev||[], isNew=top.filter(n=>!old.some(o=>keyOf(o)===keyOf(n)));
      if(prev && isNew.length && date>="2007-07-09"){
        const stay=top.length>isNew.length, out=old.filter(o=>!top.some(n=>keyOf(o)===keyOf(n))), first=isNew.filter(n=>!been.has(keyOf(n)));
        const list=a=>a.flatMap((n,i)=>[i?(i===a.length-1?" and ":", "):"", {n:canonName(n), d:tour}]);
        const debut=first.length===isNew.length;
        items.push({date, worth:debut?1800:1200, say:[...list(isNew), stay ? ` drew level at ${tour.toLowerCase()} no. 1` : debut ? ` became ${tour.toLowerCase()} no. 1 for the first time` : ` went back to no. 1 in ${tour.toLowerCase()}`,
          ...(out.length && !stay ? [", taking over from ", ...list(out)] : []), "."], note:/est\.?\)/i.test(w.name) ? "From the estimated 2007\u20132010 rankings" : ""});
      }
      top.forEach(n=>been.add(keyOf(n))); prev=top;
    });
  });
  const days=new Map();
  items.forEach(i=>{ i.year=i.date.slice(0,4); i.say=i.say.filter(Boolean);
    /* some names end in a full stop, and one is enough */
    const last=i.say.length-1, before=i.say[last-1];
    if(i.say[last]==="." && before && /\.$/.test(before.n||before.ev||before)) i.say.pop();
    const k=i.date.slice(5); if(!days.has(k)) days.set(k,[]); days.get(k).push(i); });
  OTD_CACHE={key, items:days};
  return days;
}
/* the day's items, biggest first; then, on a quiet day, those up to three days away */
function otdFor(iso){
  const days=otdItems(), before=shiftDay(iso,-300), out=[];          // past seasons, not last week
  const on=(d,off)=>(days.get(d.slice(5))||[]).filter(i=>i.date<before)
    .map(i=>({...i, off})).sort((a,b)=>b.worth-a.worth || b.date.localeCompare(a.date));
  out.push(...on(iso,0));
  for(let n=1; n<=3 && out.length<OTD_MIN; n++)
    out.push(...[...on(shiftDay(iso,-n),n), ...on(shiftDay(iso,n),n)].sort((a,b)=>b.worth-a.worth || b.date.localeCompare(a.date)));
  return out;
}
/* who was no. 1 that day, one, five, ten and fifteen years before */
function otdTops(iso){
  const at=(tour, d)=>{ let hit=null; for(const w of tourWeeks(tour)){ if(!w.date) continue; const x=isoOf(w.date); if(x>d) break; hit=w; }
    return hit && (new Date(d+"T12:00:00")-hit.date)/864e5<190 ? hit.list.filter(r=>r.rank===1).map(r=>canonName(r.name)) : []; };
  return [1,5,10,15].map(n=>{ const y=+iso.slice(0,4)-n, d=y+iso.slice(4);
    return {ago:n===1?"1 year ago":n+" years ago", year:String(y), Singles:at("Singles",d), Doubles:at("Doubles",d)}; })
    .filter(r=>r.Singles.length || r.Doubles.length);
}
const dayName = (iso, how) => new Date(iso+"T12:00:00").toLocaleDateString("en-US",{month:how||"long", day:"numeric"});
const otdText = i => i.say.map(p=>typeof p==="string" ? p : p.n || p.ev).join("");

function otdPicture(iso, list, tops){
  const TF=PIC.sans(30), LF=PIC.sans(24), LH=41, inner=PIC.wide-2*PIC.pad, tx=150;
  const rows=list.map(i=>({i, t:picWrap(otdText(i), TF, inner-tx), n:i.note ? picWrap(i.note, LF, inner-tx, 2) : []}));
  const tall=r=>Math.max(r.i.off?82:0, r.t.length*LH+r.n.length*33)+30;
  const h1=rows.reduce((a,r)=>a+tall(r),0);
  return picSheet({eyebrow:"On this day", title:dayName(iso), titleSize:120, height:4+h1+(tops.length?116+tops.length*58:0),
    body:(c,x,top,w)=>{
      let y=top; picLine(c, x, y, x+w, y, PIC.rule2); y+=4;
      rows.forEach(r=>{
        picText(c, r.i.year, x, y+44, {font:PIC.head(44), color:PIC.ball});
        if(r.i.off) picText(c, dayName(r.i.date,"short"), x, y+78, {font:PIC.mono(22), color:PIC.slate});
        r.t.forEach((l,j)=>picText(c, l, x+tx, y+42+j*LH, {font:TF}));
        r.n.forEach((l,j)=>picText(c, l, x+tx, y+42+r.t.length*LH+j*33-4, {font:LF, color:PIC.slate}));
        y+=tall(r); picLine(c, x, y-2, x+w, y-2, PIC.rule);
      });
      if(!tops.length) return;
      picText(c, "NO. 1 ON THIS DAY", x, y+56, {font:PIC.head(38,600)});
      [["Singles",tx],["Doubles",tx+400]].forEach(([l,dx])=>picText(c, l.toUpperCase(), x+dx, y+94, {font:PIC.mono(21), color:PIC.slate, spacing:1.5}));
      y+=116; picLine(c, x, y-6, x+w, y-6, PIC.rule2);
      tops.forEach((t,j)=>{ const by=y+j*58+36;
        picText(c, t.year, x, by, {font:PIC.mono(27), color:PIC.slate});
        picText(c, t.Singles.join(", ")||"\u2014", x+tx, by, {font:TF, max:370});
        picText(c, t.Doubles.join(", ")||"\u2014", x+tx+400, by, {font:TF, max:w-tx-400});
        picLine(c, x, y+(j+1)*58-6, x+w, y+(j+1)*58-6, PIC.rule); });
    }});
}
function renderOnThisDay(mount){
  const box=document.createElement("div"); mount.appendChild(box);
  const draw=()=>{
    box.innerHTML=""; box.style.minHeight="";
    const today=todayISO(), iso=OTD_UI.date||today;
    const h=document.createElement("h3"); h.className="sec"; h.textContent="On this day: "+dayName(iso); box.appendChild(h);
    if(!msAllLoaded()){
      const p=document.createElement("p"); p.className="hint"; p.textContent="Appears once all the season files have loaded.";
      box.style.minHeight="300px"; box.appendChild(p); return;                // keeps the page from jumping as much when it arrives
    }
    const list=otdFor(iso), tops=otdTops(iso), shown=OTD_UI.all ? list : list.slice(0,OTD_SHOW);
    const bar=document.createElement("div"); bar.className="otdbar";
    const btn=(label, go, tip)=>{ const b=document.createElement("button"); b.type="button"; b.className="btn sm"; b.textContent=label; if(tip) b.title=tip; b.addEventListener("click",go); bar.appendChild(b); };
    const to=d=>()=>{ OTD_UI.date=d===today?"":d; OTD_UI.all=false; draw(); };
    btn("\u2190 "+dayName(shiftDay(iso,-1),"short"), to(shiftDay(iso,-1)), "The day before");
    btn(dayName(shiftDay(iso,1),"short")+" \u2192", to(shiftDay(iso,1)), "The day after");
    if(iso!==today) btn("Today", to(today));
    bar.appendChild(mtfButton(()=>[
      [bb("On this day: "+dayName(iso)), ...shown.map(i=>`${i.year}${i.off?` (${dayName(i.date)})`:""}: ${otdText(i)}${i.note?` (${i.note})`:""}`)].join("\n"),
      tops.length ? [bb("No. 1 on this day"), ...tops.map(t=>`${t.year}: ${t.Singles.join(", ")||"\u2014"} (singles) | ${t.Doubles.join(", ")||"\u2014"} (doubles)`)].join("\n") : "",
      siteLink("").replace(/#$/,"")].filter(Boolean).join("\n\n")));
    bar.appendChild(pictureButton(()=>({title:"On this day: "+dayName(iso), file:["on this day",dayName(iso)], make:()=>otdPicture(iso, shown, tops)}), "", undefined, true));
    box.appendChild(bar);

    const cols=document.createElement("div"); cols.className="otd"; box.appendChild(cols);
    const left=document.createElement("div"); cols.appendChild(left);
    const ul=document.createElement("ul"); left.appendChild(ul);
    shown.forEach(i=>{
      const li=document.createElement("li"), when=document.createElement("div"), what=document.createElement("div");
      when.className="when"; when.innerHTML=`<b>${esc(i.year)}</b>${i.off?`<span>${esc(dayName(i.date,"short"))}</span>`:""}`;
      i.say.forEach(p=>{
        if(typeof p==="string"){ what.appendChild(document.createTextNode(p.replace(/\u2013/g,"\u2060\u2013\u2060"))); return; }   // a score stays on one line
        if(p.n){ what.appendChild(nameLinks(p.n, p.d)); return; }
        const b=document.createElement("button"); b.className="linkish"; b.textContent=p.ev; b.addEventListener("click",()=>showEvent(p.ev,p.season)); what.appendChild(b);
      });
      if(i.note){ const n=document.createElement("div"); n.className="note"; n.textContent=i.note; what.appendChild(n); }
      li.append(when,what); ul.appendChild(li);
    });
    if(!list.length){ const p=document.createElement("p"); p.className="hint"; p.textContent="No finals or changes at no. 1 in this week in past seasons."; left.appendChild(p); }
    if(list.length>OTD_SHOW){
      const b=document.createElement("button"); b.type="button"; b.className="btn sm"; b.textContent=OTD_UI.all?"Show fewer":`Show all ${list.length}`;
      b.addEventListener("click",()=>{ OTD_UI.all=!OTD_UI.all; draw(); }); left.appendChild(b);
    }
    if(tops.length){
      const right=document.createElement("div"); cols.appendChild(right);
      right.appendChild(tableOf([
        {k:"ago", h:"No. 1 in", render:r=>`<b class="mono">${esc(r.year)}</b><span class="ago">${esc(r.ago)}</span>`},
        {k:"s", h:"Singles", render:r=>nameLinksAll(r.Singles,"Singles")}, {k:"d", h:"Doubles", render:r=>nameLinksAll(r.Doubles,"Doubles")}], tops));
    }
    const p=document.createElement("p"); p.className="hint";
    p.textContent="Matches aren\u2019t dated, so finals are shown on the Sunday their tournament ended."
      +(list.some(i=>i.off) ? " A quiet day is filled up from the days around it." : "");
    box.appendChild(p);
  };
  otdCss(); draw();
}
function nameLinksAll(list, disc){
  const s=document.createElement("span");
  list.forEach((n,i)=>{ if(i) s.appendChild(document.createTextNode(", ")); s.appendChild(nameLinks(n, disc==="Doubles"?"Doubles":"Singles")); });
  if(!list.length) s.textContent="\u2014";
  return s;
}
function otdCss(){
  if($("otdCss")) return;
  const st=document.createElement("style"); st.id="otdCss";
  st.textContent=`
.otdbar{display:flex;flex-wrap:wrap;gap:8px;margin:0 0 6px}
.otd{display:grid;grid-template-columns:minmax(0,1.6fr) minmax(0,1fr);gap:6px 34px;align-items:start}
@media(max-width:860px){.otd{grid-template-columns:minmax(0,1fr)}}
.otd ul{list-style:none;margin:0 0 10px;padding:0}
.otd li{display:grid;grid-template-columns:62px minmax(0,1fr);gap:4px 10px;padding:10px 0;border-bottom:1px solid var(--rule);line-height:1.5}
.otd .when b{display:block;font-family:"Barlow Condensed",sans-serif;font-weight:700;font-size:21px;line-height:1.1;color:var(--ball)}
.otd .when span{font-family:"IBM Plex Mono",monospace;font-size:10.5px;color:var(--slate);white-space:nowrap}
.otd .note{font-size:12.5px;color:var(--slate);margin-top:2px}
.otd thead th{position:static}
.otd td b.mono{font-weight:500}
.otd .ago{display:block;font-size:11.5px;color:var(--slate);white-space:nowrap}
.otd td{vertical-align:top}
`;
  document.head.appendChild(st);
}

/* ==================================================================
   MILESTONES
   Every hundredth main-draw win, a first title and every fifth one,
   counted the way the Records page counts them: main-draw matches at
   every level, byes and no-picks matches left out, doubles credited to
   each player. Seasons with no results on the site don't count.
   ================================================================== */
const MS_WINS = 100, MS_TITLES = 5;
let MS_CACHE = null;
function milestoneData(){
  const key=[MATCHES.length, WEEKS.length, REG.size, ALIAS.size, CALENDAR.length].join("|");
  if(MS_CACHE && MS_CACHE.key===key) return MS_CACHE;
  const T={Singles:new Map(), Doubles:new Map()}, hits=[];
  const unit=(disc, raw)=>{
    const k=keyOf(raw); let u=T[disc].get(k);
    if(!u){ u={name:canonName(raw), disc, w:0, titles:0, last:""}; T[disc].set(k,u); }
    return u;
  };
  const sides=(m, which)=> m.disc==="Doubles"
    ? String(m[which]).split("/").map(p=>p.trim()).filter(p=>p && !isByeName(p))
    : (isByeName(m[which]) ? [] : [m[which]]);
  let seq=0;
  for(const m of inOrder(MATCHES.filter(x=>!x.isBye && T[x.disc]))){
    seq++;
    const ws=sides(m,"winner"), ls=sides(m,"loser");
    ls.forEach(p=>{ unit(m.disc,p).last=m.season; });
    ws.forEach(p=>{
      const u=unit(m.disc,p); u.last=m.season;
      if(!isMainDraw(m)) return;
      u.w++;
      if(u.w%MS_WINS===0) hits.push({seq, name:u.name, disc:m.disc, kind:"win", n:u.w, m});
      if(titleFinal(m)){
        u.titles++;
        if(u.titles===1 || u.titles%MS_TITLES===0)
          hits.push({seq, name:u.name, disc:m.disc, kind:"title", n:u.titles, m});
      }
    });
  }
  hits.sort((a,b)=>b.seq-a.seq);
  const latest=[...loadedYears()].sort((a,b)=>b-a)[0];
  MS_CACHE={key, hits, latest:latest==null ? "" : String(latest),
    units:[...T.Singles.values(), ...T.Doubles.values()]};
  return MS_CACHE;
}

/* Milestones need every season: counted from a few, a 400th win would be
   someone's 120th. Checked once per change in the loaded data. */
let MS_LOADED = null;
function msAllLoaded(){
  const key=MATCHES.length+"|"+MATCH_SEASONS.size;
  if(!MS_LOADED || MS_LOADED.key!==key) MS_LOADED={key, ok:!unloadedMatchSeasons().length};
  return MS_LOADED.ok;
}

const msLabel = (kind, n) => kind==="win" ? `${ordinal(n)} win`
  : n===1 ? "First title" : `${ordinal(n)} title`;

/* Who is closest to the next one: players with a match in the latest season,
   five wins or fewer from a hundred, or one title from a fifth. Six of each. */
function milestonesNear(D){
  const out=[];
  D.units.forEach(u=>{
    if(u.last!==D.latest) return;
    const nw=Math.floor(u.w/MS_WINS+1)*MS_WINS;
    if(u.w>0 && nw-u.w<=5) out.push({name:u.name, disc:u.disc, kind:"win", now:u.w, next:nw, need:nw-u.w});
    const nt=Math.floor(u.titles/MS_TITLES+1)*MS_TITLES;
    if(u.titles>=MS_TITLES-1 && nt-u.titles===1)
      out.push({name:u.name, disc:u.disc, kind:"title", now:u.titles, next:nt, need:1});
  });
  /* the closest six of each, so titles (always one away) don't crowd out wins */
  const by=(a,b)=>a.need-b.need || b.next-a.next
    || String(a.name).toLowerCase().localeCompare(String(b.name).toLowerCase());
  const wins=out.filter(r=>r.kind==="win").sort(by).slice(0,6);
  const titles=out.filter(r=>r.kind==="title").sort(by).slice(0,6);
  return [...wins, ...titles].sort(by);
}

function renderMilestones(mount){
  const h=document.createElement("h3"); h.className="sec"; h.textContent="Milestones";
  mount.appendChild(h);
  if(!msAllLoaded()){
    const p=document.createElement("p"); p.className="hint";
    p.textContent="Milestones count every season, so they appear once all the season files have loaded.";
    mount.appendChild(p);
    return;
  }
  const D=milestoneData();
  const evBtn=r=>{
    const w=document.createElement("span");
    const b=document.createElement("button"); b.className="linkish"; b.textContent=`${r.m.event} ${r.m.season}`;
    b.addEventListener("click",()=>showEvent(r.m.event, r.m.season, r.disc));
    const rd=document.createElement("span"); rd.className="rnd"; rd.textContent=" "+roundOf(r.m);
    w.append(b, rd);
    return w;
  };
  const recent=D.hits.slice(0,12);
  if(recent.length){
    mount.appendChild(tableOf([
      {k:"name",h:"Player",render:r=>nameLinks(r.name,r.disc), csv:r=>r.name},
      {k:"disc",h:"",cls:"dim"},
      {k:"what",h:"Milestone",render:r=>{
        const s=document.createElement("span"); s.style.cssText="color:var(--ball);font-weight:600";
        s.textContent=msLabel(r.kind,r.n); return s; }, csv:r=>msLabel(r.kind,r.n)},
      {k:"where",h:"Where",render:evBtn, csv:r=>`${r.m.event} ${r.m.season} ${roundOf(r.m)}`},
      {k:"beat",h:"Beat",render:r=>nameLinks(sideOf(r.m,"loser"), r.disc), csv:r=>sideOf(r.m,"loser")}
    ], recent));
  }
  const near=milestonesNear(D);
  if(near.length){
    const h2=document.createElement("h3"); h2.className="sec"; h2.style.fontSize="18px";
    h2.textContent="Coming up"; mount.appendChild(h2);
    mount.appendChild(tableOf([
      {k:"name",h:"Player",render:r=>nameLinks(r.name,r.disc), csv:r=>r.name},
      {k:"disc",h:"",cls:"dim"},
      {k:"nextLabel",h:"Next milestone"},
      {k:"needLabel",h:"To go",cls:"mono"},
      {k:"nowLabel",h:"So far",cls:"num"}
    ], near.map(r=>({...r, nextLabel:msLabel(r.kind,r.next),
      needLabel:`${r.need} ${r.kind==="win" ? (r.need===1?"win":"wins") : "title"}`,
      nowLabel:`${r.now} ${r.kind==="win" ? "wins" : "titles"}`}))));
  }
  const p=document.createElement("p"); p.className="hint";
  p.textContent=`Every ${MS_WINS}th main-draw win, a first title and every ${MS_TITLES}th, at every level, `
    + `counted as on the Records page. Coming up lists players with a match in ${D.latest}. `
    + `Seasons with no results on the site don't count, so long-time players' real totals are higher.`;
  mount.appendChild(p);
}

/* ==================================================================
   SEASON PAGES
   One page a year in four or five parts (Overview, Leaders, Rankings,
   Tournaments, Awards), for singles or doubles and for ATP events,
   Challengers or everything, as on the Records page; and an All seasons
   page with a row for each year. The year, the discipline, the events and
   the part are all in the address: #season/2015/Doubles/all/leaders.
   ================================================================== */
const SEASON_UI = {season:"", disc:"Singles", level:"atp", at:"", open:new Set()};
const SEASON_AT = [["","Overview"],["leaders","Leaders"],["rankings","Rankings"],["tournaments","Tournaments"],["awards","Awards"]];
const seasonHash = to => { const u={...SEASON_UI, ...to}, p=["season", enc(u.season)], l=u.level!=="atp";
  if(u.disc==="Doubles" || l || u.at) p.push(u.disc);
  if(l || u.at) p.push(u.level);
  if(u.at) p.push(u.at);
  return p.join("/"); };

function seasonList(){
  const s=new Set();
  CALENDAR.forEach(c=>{ if(c.season) s.add(String(c.season)); });
  WEEKS.forEach(w=>{ if(w.season) s.add(String(w.season)); });
  loadedYears().forEach(y=>s.add(String(y)));
  MATCH_SEASONS.forEach(x=>s.add(String(x)));
  AWARDS.forEach(a=>s.add(String(a.season)));
  return [...s].filter(x=>/^\d{4}$/.test(x)).sort((a,b)=>b.localeCompare(a));
}

/* Switches to the season view without going through the menu button, whose
   click would set the address to plain "#season" and drop the year. */
function seasonView(){ viewOnly("season"); }
function showSeason(season, disc, more){
  Object.assign(SEASON_UI, {season:String(season), at:""}, more||{});
  if(disc) SEASON_UI.disc=disc;
  setHash(seasonHash());
  seasonView(); renderSeason();
}
/* Another part, discipline, set of events or year. The bar stays where it was
   if the page had been scrolled past it. */
function seasonGo(to){
  const bar=document.querySelector("#seasonMount .recbar"), stuck=bar && bar.getBoundingClientRect().top<=1;
  Object.assign(SEASON_UI, to);
  setHash(seasonHash()); renderSeason();
  const now=document.querySelector("#seasonMount .recbar");
  if(stuck && now){ now.style.position="static"; const y=now.getBoundingClientRect().top+scrollY; now.style.position=""; scrollTo(0,y); }
  else if(to.season!==undefined) scrollTo(0,0);
}

/* A season number that opens its page. */
function seasonLink(season){
  const b=document.createElement("button"); b.className="linkish"; b.textContent=season;
  b.title=`The ${season} season`;
  b.addEventListener("click",()=>showSeason(season));
  return b;
}

/* The season each player first appears in a ranking list, per tour. */
let SEASON_DEBUT = null;
function seasonDebuts(tour){
  const key=WEEKS.length+"|"+REG.size+"|"+ALIAS.size;
  if(!SEASON_DEBUT || SEASON_DEBUT.key!==key) SEASON_DEBUT={key};
  if(SEASON_DEBUT[tour]) return SEASON_DEBUT[tour];
  const first=new Map();
  tourWeeks(tour).forEach(w=>(w.list||[]).forEach(r=>{
    const k=keyOf(r.name);
    if(!first.has(k)) first.set(k, w);
  }));
  return (SEASON_DEBUT[tour]=first);
}

/* Grand Slam, Masters or year-end Finals, for the big-titles table. */
function seasonTier(event, season, ix){
  if(REC_SLAMS[event]) return "Grand Slam";
  const yef=ix.yef.get(season);
  if(yef && yef.has(event)) return "Finals";
  if(recMastersName(event, season) && ix.tour.has(event+"|"+season)) return "Masters";
  return "";
}

/* The matches by season, every final in playing order, and the last season
   each player has a match in. Kept until the data changes. */
let S_IX = null;
function seasonIndex(){
  const key=[MATCHES.length, WEEKS.length, REG.size, ALIAS.size, CALENDAR.length].join("|");
  if(S_IX && S_IX.key===key) return S_IX;
  const by=new Map(), finals=[], keys=new Map(), type=new Map();
  const typeOf=m=>{ const k=m.event+"|"+m.season; let t=type.get(k); if(!t) type.set(k, t=eventType(m)); return t; };
  /* each side as [key, name] pairs: one for a player, one for a team, or both partners */
  const sides=(raw, disc, team)=>{
    const k=(team?"t":disc[0])+raw; let s=keys.get(k);
    if(!s){ s=disc==="Singles" ? [[keyOf(raw), canonName(raw)]] : team ? [[teamKeyOf(raw), canonTeam(raw)]]
      : String(raw).split("/").map(p=>p.trim()).filter(p=>p && !isByeName(p)).map(p=>[keyOf(p), canonName(p)]); keys.set(k,s); }
    return s;
  };
  MATCHES.forEach(m=>{
    if(m.isBye) return;
    let s=by.get(m.season); if(!s) by.set(m.season, s=[]); s.push(m);
    if(m.round==="F" && m.stage==="Main") finals.push(m);
  });
  const at=new Map(finals.map(m=>[m, m.season+whenOf(m.event, m.season)]));
  finals.sort((a,b)=>at.get(a)<at.get(b) ? -1 : at.get(a)>at.get(b) ? 1 : 0);
  let last=null;
  const lastOf=disc=>{
    if(!last) last={};
    if(last[disc]) return last[disc];
    const mp=new Map();
    MATCHES.forEach(m=>{ if(m.isBye || m.disc!==disc) return;
      [m.winner,m.loser].forEach(x=>sides(x,disc).forEach(([k])=>{ if(!(mp.get(k)>=m.season)) mp.set(k,m.season); })); });
    return (last[disc]=mp);
  };
  return (S_IX={key, by, finals, typeOf, sides, lastOf, sets:new Map()});
}
const ssIn = (type, level) => level==="all" || type===level;
const SEASON_WHAT = {atp:"ATP events", ch:"Challengers", all:"all events"};
const seasonWords = () => `${SEASON_UI.disc.toLowerCase()}, ${SEASON_WHAT[SEASON_UI.level]}`;

/* One season's matches of a discipline and level, in playing order, with every
   player's or team's record. Wins and losses are main-draw matches. */
function seasonSet(season, disc, level){
  const ix=seasonIndex(), id=[season,disc,level].join("|");
  if(ix.sets.has(id)) return ix.sets.get(id);
  const list=inOrder((ix.by.get(season)||[]).filter(m=>m.disc===disc && ssIn(ix.typeOf(m), level)));
  const tl=tlIndex(), finals=list.filter(m=>m.stage==="Main" && titleFinal(m)), tier=new Map(finals.map(m=>[m, seasonTier(m.event, season, tl)]));
  const tally=team=>{
    const by=new Map();
    const unit=([k,name])=>{ let u=by.get(k); if(!u) by.set(k, u={key:k, name, w:0, l:0, titles:0, finals:0, big:[], surf:{}, pk:newPicks()}); return u; };
    const picks=team || disc==="Singles" ? pickIndex() : null;
    list.forEach(m=>{
      const p=picks && picks.get(m), main=isMainDraw(m), tf=tier.has(m), sf=main ? surfaceOf(m) : "";
      [[m.winner,true],[m.loser,false]].forEach(([raw,won],i)=>ix.sides(raw,disc,team).forEach(x=>{
        const u=unit(x); if(p) addPicks(u.pk, p[i], won);
        if(!main) return;
        won ? u.w++ : u.l++;
        if(sf){ const s=u.surf[sf]||(u.surf[sf]=[0,0]); s[won?0:1]++; }
        if(tf){ u.finals++; if(won){ u.titles++; if(tier.get(m)) u.big.push(m); } }
      }));
    });
    return [...by.values()].map(u=>({...u, played:u.w+u.l, record:`${u.w}\u2013${u.l}`, pct:recPct(u.w,u.l)}));
  };
  const made={}, S={season, disc, level, list, finals, tier, ix,
    players:()=>made.p||(made.p=tally(false)), teams:()=>made.t||(made.t=tally(true)),
    units:()=>disc==="Doubles" ? S.teams() : S.players()};
  ix.sets.set(id,S);
  return S;
}

/* Where a season stands: "ahead" has only a calendar, "on" is being played,
   "late" is over but waiting for results or the last ranking list, "over" is
   done. The newest season is over once its last tournament is, not when the
   next one's first result arrives. */
function seasonState(season, seasons){
  const newest=currentSeason(seasons);
  if(season!==newest) return season>newest ? "ahead" : "over";
  const cal=CALENDAR.filter(c=>String(c.season)===season);
  if(!cal.length) return "on";
  const ends=cal.map(eventEnds).sort().pop();
  if(ends>=todayISO()) return "on";
  const tl=tlIndex(), w=latestWeek("Singles");
  if(cal.some(c=>!tl.has.has(c.event+"|"+season+"|Singles") && !tl.has.has(c.event+"|"+season+"|Doubles"))) return "late";
  return w && w.season===season && w.date instanceof Date && isoOf(w.date)>=ends ? "over" : "late";
}

/* ---- words with links in them ----
   A line is a list of parts: text, {n:a player or team} and {e:an event}. It
   makes the page and the forum post alike. */
const evLabel = (event, season) => String((calFor(event,season)||{}).name||event).replace(/ (250|500|1000)$/,"");
function seasonPart(p, season, disc){
  if(typeof p==="string") return document.createTextNode(p);
  if(p.e){ const w=document.createElement("span"), b=document.createElement("button"); b.type="button"; b.className="linkish"; b.textContent=evLabel(p.e,season);
    b.addEventListener("click",()=>showEvent(p.e, season, disc)); w.className="ssnw"; w.append(p.a||"", b, p.b||""); return w; }
  return nameLinks(p.n, p.d||disc);
}
const seasonText = (parts, season) => parts.map(p=>typeof p==="string" ? p : p.e ? (p.a||"")+evLabel(p.e,season)+(p.b||"") : p.n).join("");
const inBrackets = e => ({e, a:"(", b:")"});
/* no score was kept for a 0–0 or a 1–0 */
const seasonScore = m => (+m.winnerScore>1 || +m.loserScore>0) ? rrScore(m) : "";
const seasonRound = m => { const r=roundOf(m); return {RR:"round robin", F:"final", SF:"semifinal", QF:"quarterfinal"}[r] || (ROUND_LABEL[r]||r).toLowerCase(); };
const joinNames = (list, max) => { const a=list.slice(0,max), n=list.length-a.length;
  return n ? `${a.join(", ")} and ${n} other${n===1?"":"s"}` : a.length>1 ? `${a.slice(0,-1).join(", ")} and ${a[a.length-1]}` : a[0]||""; };

/* ---- the season's stories ---- */
function seasonStory(season, disc, level){
  const S=seasonSet(season, disc, level), ix=S.ix, dbl=disc==="Doubles", team=dbl, out=[], one=m=>ix.sides(m.winner,disc,team)[0][1];
  const add=(k, lines, how)=>{ if(lines.length) out.push({k, lines, ...how}); };
  const inEv=m=>[{n:one(m)}, " ", inBrackets(m.event)];

  /* the longest run of wins, every match counted */
  const run=new Map(); let best=0;
  S.list.forEach(m=>{
    ix.sides(m.winner,disc,team).forEach(([k,name])=>{ let r=run.get(k); if(!r) run.set(k, r={name, n:0, from:null, best:0}); if(!r.n) r.from=m; r.n++;
      if(r.n>r.best){ r.best=r.n; r.a=r.from; r.b=m; if(r.n>best) best=r.n; } });
    ix.sides(m.loser,disc,team).forEach(([k])=>{ const r=run.get(k); if(r) r.n=0; });
  });
  const runs=[...run.values()].filter(r=>r.best===best && best>3);
  add("Longest winning run", runs.slice(0,3).map(r=>[{n:r.name}, `, ${r.best} matches `, ...(r.a.event===r.b.event ? ["at ", {e:r.a.event}] : ["from ", {e:r.a.event}, " to ", {e:r.b.event}])]));

  /* ranks are on the singles rows only */
  if(!dbl){
    const rk=(m,s)=>{ const v=Number(m[s+"Rank"]); return v>0 ? v : null; };
    const up=S.list.filter(m=>isMainDraw(m) && rk(m,"loser") && rk(m,"loser")<=10 && rk(m,"winner")>rk(m,"loser"))
      .sort((a,b)=>rk(b,"winner")-rk(a,"winner") || rk(a,"loser")-rk(b,"loser"));
    add("Biggest upsets", up.slice(0,3).map(m=>[`#${rk(m,"winner")} `, {n:canonName(m.winner)}, ` beat #${rk(m,"loser")} `, {n:canonName(m.loser)},
      `${seasonScore(m)?" "+seasonScore(m):""}, `, {e:m.event}, " "+seasonRound(m)]));
    const low=S.finals.filter(m=>rk(m,"winner")).sort((a,b)=>rk(b,"winner")-rk(a,"winner"))[0];
    if(low) add("Lowest-ranked champion", [[`#${rk(low,"winner")} `, {n:canonName(low.winner)}, ", ", {e:low.event}]]);
  }

  const many=S.units().filter(u=>u.big.length>1).sort((a,b)=>b.big.length-a.big.length || a.name.localeCompare(b.name));
  add("More than one big title", many.map(u=>[{n:u.name}, " ", ...u.big.flatMap((m,i)=>[...(i?[" "]:[]), {e:m.event, a:i?"":"(", b:i<u.big.length-1?",":")"}])]), {comma:true});

  /* the rest need the seasons before, so they wait until those are in */
  if(msAllLoaded()){
    const of=ix.finals.filter(m=>m.disc===disc && titleFinal(m) && ssIn(ix.typeOf(m), level)), y0=of.length ? of[0].season : "";
    if(season!==y0){
      const had=new Set(), first=[];
      of.forEach(m=>{ if(m.season>season) return;
        ix.sides(m.winner,disc).forEach(([k,name])=>{ if(had.has(k)) return; had.add(k); if(m.season===season) first.push([{n:name}, " ", inBrackets(m.event)]); }); });
      add({atp:"First ATP title", ch:"First Challenger title", all:"First title"}[level], first, {comma:true, count:true});
      const held=new Map(), kept=[];
      of.forEach(m=>{ if(m.season>season) return; const c=calFor(m.event,m.season), id=c?tourneyId(c):m.event, w=ix.sides(m.winner,disc,team)[0][0], was=held.get(id);
        if(m.season===season && was && was.w===w && was.season<season) kept.push(inEv(m));
        held.set(id,{w, season:m.season}); });
      add("Kept a title", kept, {comma:true});
    }
  }

  const tag=new Map();
  S.list.forEach(m=>{ if(m.stage!=="Main") return; [["winner"],["loser"]].forEach(([s])=>{ const t=m[s+"Seed"]; if(!isQ(t) && !isLL(t)) return;
    tag.set(m.event+"|"+ix.sides(m[s],disc,team)[0][0], isQ(t)?"Q":"LL"); }); });
  add("Won it as a qualifier or lucky loser", S.finals.filter(m=>tag.has(m.event+"|"+ix.sides(m.winner,disc,team)[0][0])).map(inEv), {comma:true});

  const O=seasonSet(season, dbl?"Singles":"Doubles", level), both=[];
  (dbl?O:S).finals.forEach(m=>{ const d=(dbl?S:O).finals.find(x=>x.event===m.event); if(!d) return; const k=keyOf(m.winner);
    if(ix.sides(d.winner,"Doubles").some(x=>x[0]===k)) both.push([{n:canonName(m.winner), d:"Singles"}, " ", inBrackets(m.event)]); });
  add("Won the singles and the doubles", both, {comma:true});

  /* who met whom the most */
  const met=new Map();
  S.list.forEach(m=>{ const a=ix.sides(m.winner,disc,team)[0], b=ix.sides(m.loser,disc,team)[0]; if(!a || !b || a[0]===b[0]) return;
    const f=a[0]<b[0], k=f?a[0]+"||"+b[0]:b[0]+"||"+a[0]; let p=met.get(k); if(!p) met.set(k, p={a:(f?a:b)[1], b:(f?b:a)[1], x:0, y:0}); f?p.x++:p.y++; });
  const top=Math.max(0,...[...met.values()].map(p=>p.x+p.y));
  if(top>=3){ const l=[...met.values()].filter(p=>p.x+p.y===top);
    add("Met most often", l.slice(0,3).map(p=>{ const f=p.x>=p.y; return [{n:f?p.a:p.b}, p.x===p.y?" and ":" beat ", {n:f?p.b:p.a}, p.x===p.y?`, level at ${p.x}\u2013${p.y}`:` ${Math.max(p.x,p.y)}\u2013${Math.min(p.x,p.y)}`]; }),
      {more:l.length>3 ? `${l.length-3} other pair${l.length===4?"":"s"} also met ${top} times` : ""}); }
  return out;
}
function storyNode(items, season, disc){
  const dl=document.createElement("dl"); dl.className="ssstory";
  items.forEach(it=>{
    const dt=document.createElement("dt"), dd=document.createElement("dd"); dt.textContent=it.k+(it.count && it.lines.length>1 ? ` \u00b7 ${it.lines.length}` : "");
    const show=(n)=>{
      dd.replaceChildren();
      it.lines.slice(0,n).forEach((parts,i)=>{ const s=document.createElement(it.comma?"span":"div");
        if(it.comma && i) dd.appendChild(document.createTextNode(", "));
        parts.forEach(p=>s.appendChild(seasonPart(p,season,disc))); dd.appendChild(s); });
      const left=it.lines.length-n;
      if(left>0){ const b=document.createElement("button"); b.type="button"; b.className="ssmore"; b.textContent=`and ${left} more`;
        b.addEventListener("click",()=>show(it.lines.length)); dd.append(" ", b); }
      if(it.more){ const p=document.createElement("div"); p.className="dim"; p.textContent=it.more; dd.appendChild(p); }
    };
    show(it.lines.length>9 ? 7 : it.lines.length);
    dl.append(dt,dd);
  });
  return dl;
}

/* ---- tables ---- */
/* A table with a heading and its own ways to pass it on. by: the figures it is
   ranked by; top: how many rows show before "All". */
function seasonCard(grid, o){
  if(!o.rows.length) return;
  const id=[SEASON_UI.disc,o.title].join("|"), card=document.createElement("div"); card.className="reccard"; const head=document.createElement("div"); head.className="rh";
  const h=document.createElement("h4"); h.textContent=o.title; head.appendChild(h); card.appendChild(head);
  if(o.hint){ const p=document.createElement("p"); p.className="rnote"; p.textContent=o.hint; card.appendChild(p); }
  let cols=o.cols, rows=o.rows;
  if(o.by){ const rk=recRanks({by:o.by, rows}); rows=rows.map((r,i)=>({...r,_rk:rk[i]}));
    cols=[{k:"_rk",h:"#",cls:"num rk"}].concat(cols.map(c=>o.by[0]===c.k ? {...c, cls:(c.cls?c.cls+" ":"")+"rv"} : c)); }
  const top=o.top||10, body=document.createElement("div"), count=()=>SEASON_UI.open.has(id) ? rows.length : Math.min(top,rows.length);
  const draw=()=>{ const shown=rows.slice(0,count()), t=tableOf(cols, shown);
    if(cols[0].h==="#") t.querySelector("th").classList.add("rkh");
    cols.forEach((c,i)=>{ if(c.cls==="ctry") t.querySelectorAll("th")[i].classList.add("ctry"); });
    [...t.querySelectorAll("tbody tr")].forEach((tr,i)=>{ if(shown[i]._rk===1) tr.classList.add("rec1"); }); body.replaceChildren(t); };
  const what=`${o.title}, ${SEASON_UI.season} (${o.level===false ? SEASON_UI.disc.toLowerCase() : seasonWords()})`;
  if(rows.length>top){ const b=document.createElement("button"); b.type="button"; const say=()=>{ b.textContent=SEASON_UI.open.has(id) ? "Top "+top : "All "+rows.length; }; say();
    b.addEventListener("click",()=>{ SEASON_UI.open.has(id) ? SEASON_UI.open.delete(id) : SEASON_UI.open.add(id); say(); draw(); }); head.appendChild(b); }
  head.appendChild(mtfButton(()=>mtfTable(what, cols, rows.slice(0,Math.min(count(),50)), siteLink(seasonHash())), "Copy for MTF", ""));
  head.appendChild(pictureButton(()=>({title:o.title, file:[SEASON_UI.season, o.title, SEASON_UI.disc, o.level===false?"":SEASON_WHAT[SEASON_UI.level]],
    make:()=>tablePicture(`${SEASON_UI.season} season \u00b7 ${o.level===false?SEASON_UI.disc:seasonWords()}`, o.title, o.hint||"", body.querySelector("table"))}), "Picture", ""));
  draw(); card.appendChild(body); grid.appendChild(card);
}
/* names each cell after its column, for the phone layout */
function labelCells(wrap, cols, cls){
  wrap.classList.add(...cls.split(" "));
  wrap.querySelectorAll("tbody tr").forEach(tr=>[...tr.children].forEach((td,i)=>{ if(cols[i]) td.dataset.h=cols[i].h; }));
  return wrap;
}
const phoneOnly = (...nodes) => { const s=document.createElement("span"); s.className="ssph"; s.append(...nodes); return s; };

/* The season's tournaments with who won them: the big ones on the Overview,
   all of them on their own page. */
function seasonEvents(season, disc, rows, full){
  const S=seasonIndex(), other=disc==="Doubles"?"Singles":"Doubles", fin=new Map(), cups=new Map(teamTitles().filter(t=>t.season===season).map(t=>[t.event,t])), tl=tlIndex();
  S.finals.forEach(m=>{ if(m.season===season) fin.set(m.event+"|"+m.disc, m); });
  const list=rows.map(c=>{ const cup=cups.get(c.event), team=isTeamEvent(c.event), m=team?null:fin.get(c.event+"|"+disc), o=team?null:fin.get(c.event+"|"+other);
    return {c, code:c.code, date:c.date, name:evLabel(c.event,season), tier:seasonTier(c.event,season,tl), surface:SURFACE_NAME[c.surface]||c.surface||"", m, o, cup, manager:mgrName(c.manager),
      kind:team?"team event":isExhibition(c.event)?"exhibition":"", has:tl.has.has(c.event+"|"+season+"|"+disc), any:tl.has.has(c.event+"|"+season+"|Singles")||tl.has.has(c.event+"|"+season+"|Doubles"),
      won:m?sideOf(m,"winner"):cup?teamTitleText(cup):"", lost:m?sideOf(m,"loser"):cup?(cup.beatTeam?cup.beatTeam+": ":"")+cup.beat.join(", "):"", score:m?seasonScore(m):cup?cup.score:""}; });
  const open=(c,label)=>{ const b=document.createElement("button"); b.type="button"; b.className="linkish"; b.textContent=label;
    b.addEventListener("click",()=>showEvent(c.event, season, disc)); return b; };
  const side=(m,s)=>nameLinks(sideOf(m,s),m.disc), none=r=>toCome(r.c)?"to come":r.any?(r.kind==="team event"?"not on the site":`no ${disc.toLowerCase()} results`):"no results on the site";
  const cols=[
    ...(full ? [{k:"code",h:"Wk",cls:"mono sswk"},{k:"date",h:"Date",cls:"mono ssdt",render:r=>esc(shortDay(r.date)),csv:r=>r.date}] : []),
    {k:"name",h:"Tournament",cls:"ssev",render:r=>{ const w=document.createElement("span"); w.append(r.any ? open(r.c,r.name) : r.name);
      if(full && r.kind) w.append(Object.assign(document.createElement("span"),{className:"sskind",textContent:r.kind}));
      w.append(phoneOnly((full?[shortDay(r.date),r.surface]:[r.tier,r.surface]).filter(Boolean).join(" \u00b7 "))); return w; },csv:r=>r.name},
    ...(full ? [{k:"surface",h:"Surface",cls:"dim sssf"}] : [{k:"tier",h:"",cls:"dim sssf"}]),
    {k:"won",h:"Champion",cls:"ssw",render:r=>{ const w=document.createElement("span");
      if(!r.won){ w.className="dim"; w.textContent=none(r); return w; }
      w.append(r.m ? side(r.m,"winner") : r.won);
      if(r.lost) w.append(phoneOnly("d. ", r.m ? side(r.m,"loser") : r.lost, ...(r.score ? [" ", Object.assign(document.createElement("span"),{className:"ssnw",textContent:r.score})] : []))); return w; },csv:r=>r.won},
    {k:"lost",h:"Runner-up",cls:"ssl",render:r=>r.m ? side(r.m,"loser") : esc(r.lost)},
    {k:"score",h:"Score",cls:"mono sssc",render:r=>esc(r.score)},
    {k:"oth",h:other,cls:"ssot",render:r=>r.o ? side(r.o,"winner") : "",csv:r=>r.o?sideOf(r.o,"winner"):""},
    ...(full ? [{k:"manager",h:"Manager",cls:"ssmg",render:r=>{ if(!r.manager) return ""; const b=document.createElement("button"); b.type="button"; b.className="linkish"; b.textContent=r.manager;
      b.addEventListener("click",()=>showManager(r.manager)); return b; }}] : [])];
  return {cols, rows:list, node:()=>labelCells(tableOf(cols,list), cols, "sslist"+(full?" ssfull":""))};
}

/* ---- the page ---- */
function renderSeason(){
  if(!viewOn("v-season")) return;
  const mount=$("seasonMount"); if(!mount) return;
  mount.innerHTML="";
  const seasons=seasonList();
  if(!seasons.length){
    mount.innerHTML=`<div class="empty"><strong>${LOADING?"Loading\u2026":"Nothing loaded yet"}</strong></div>`;
    return;
  }
  if(SEASON_UI.season!=="all" && !seasons.includes(SEASON_UI.season)) SEASON_UI.season=currentSeason(seasons);
  recCss(); tabCss(); seasonCss();
  const {season, disc, level}=SEASON_UI, all=season==="all", idx=seasons.indexOf(season), state=all?"over":seasonState(season, seasons);

  /* heading, with the previous and next season either side */
  const top=document.createElement("div"); top.className="sstop";
  const h=document.createElement("h3"); h.className="sec"; h.style.margin="0"; h.textContent=all?"All seasons":`${season} season`;
  const step=(label, s, say)=>{ const b=document.createElement("button"); b.type="button"; b.className="btn sm"; b.textContent=label; b.setAttribute("aria-label",say);
    if(!s){ b.disabled=true; b.style.opacity=".4"; } else b.addEventListener("click",()=>seasonGo({season:s})); return b; };
  const pick=selectOf([["all","All seasons"], ...seasons.map(s=>[s,s])], season, v=>seasonGo({season:v})); pick.setAttribute("aria-label","Season");
  const ctl=document.createElement("div"); ctl.className="ssctl";
  if(all) ctl.append(pick);
  else ctl.append(step(`\u2190 ${seasons[idx+1]||""}`.trim(), seasons[idx+1], "Season before"), pick, step(`${seasons[idx-1]||""} \u2192`.trim(), seasons[idx-1], "Season after"), step("All seasons","all","All seasons"));
  top.append(h, ctl); mount.appendChild(top);

  const row=document.createElement("div"); row.className="rectop ssrow";
  const nav=document.createElement("div"); nav.className="subnav";
  ["Singles","Doubles"].forEach(d=>{ const b=document.createElement("button"); b.type="button"; b.textContent=d;
    b.setAttribute("aria-pressed", String(d===disc)); b.addEventListener("click",()=>seasonGo({disc:d})); nav.appendChild(b); });
  row.append(nav, field("Events", selectOf(REC_LEVELS, level, v=>seasonGo({level:v}))));
  mount.appendChild(row);

  const page=all ? seasonAll(mount, seasons) : seasonOne(mount, season, state, seasons);
  const tools=document.createElement("div"); tools.className="ttools sstools";
  const link=document.createElement("button"); link.type="button"; link.className="btn sm"; link.textContent="Copy link";
  link.addEventListener("click",()=>copyText(siteLink(seasonHash())).then(()=>{ link.textContent="Copied"; },()=>{ link.textContent="Couldn\u2019t copy"; })
    .then(()=>setTimeout(()=>{ link.textContent="Copy link"; },1800)));
  tools.append(link);
  if(page.post) tools.append(mtfButton(page.post));
  if(page.pic) tools.append(pictureButton(page.pic,"",undefined,true));
  if(page.csv){ const b=document.createElement("button"); b.type="button"; b.className="btn sm"; b.textContent="CSV"; b.addEventListener("click",page.csv); tools.append(b); }
  row.appendChild(tools);

  if(EDIT || location.hash.slice(1).split("/")[0]!=="season") return;
  const want="#"+seasonHash(); if(location.hash!==want) history.replaceState(history.state, "", want);      // no extra step for the back button
}

/* an award winner under the name they go by now */
const awardWho = w => String(w).split("/").map(p=>canonName(p.trim())).join(" / ");
/* What a year's page says at the top: who led, and how much was played. */
function seasonTiles(season, state){
  const {disc, level}=SEASON_UI, S=seasonSet(season,disc,level), O=seasonSet(season,disc==="Doubles"?"Singles":"Doubles",level), dbl=disc==="Doubles", out=[];
  const weeks=tourWeeks(disc).filter(w=>w.season===season), endW=weeks[weeks.length-1], done=state==="over";
  if(endW && endW.list.length){ const best=Math.min(...endW.list.map(r=>r.rank)), seen=new Set();
    out.push([done?"Year-end no. 1":"No. 1 now", joinNames(endW.list.filter(r=>r.rank===best && !seen.has(keyOf(r.name)) && seen.add(keyOf(r.name))).map(r=>canonName(r.name)),2), weekLabel(endW)]);
    const wk=seasonNo1(season,disc).weeks; if(wk.length){ const n=wk[0].weeks, l=wk.filter(e=>e.weeks===n); out.push(["Most weeks at no. 1", String(n), joinNames(l.map(e=>e.name),3)]); } }
  const lead=S.units().reduce((a,u)=>Math.max(a,u.titles),0);
  if(lead){ const l=S.units().filter(u=>u.titles===lead).sort((a,b)=>b.finals-a.finals||b.w-a.w||a.name.localeCompare(b.name)); out.push(["Most titles", String(lead), joinNames(l.map(u=>u.name),dbl?2:4)]);
    const n=new Set(S.finals.map(m=>S.ix.sides(m.winner,disc,dbl)[0][0])).size; out.push([dbl?"Champion teams":"Different champions", String(n), `won the ${S.finals.length} ${disc.toLowerCase()} titles`]); }
  const aw=(AWARDS.find(s=>s.season===season)||{awards:[]}).awards.find(a=>a.award===(dbl?"Doubles Team of the Year":"Player of the Year"));
  if(aw && aw.winners.length) out.push([aw.title||aw.award, joinNames(aw.winners.map(awardWho),2), "Tennis Tipping Awards"]);
  const people=new Set(); [S,O].forEach(X=>X.players().forEach(u=>people.add(u.key)));
  if(S.list.length+O.list.length){ const s=(dbl?O:S).list.length, d=(dbl?S:O).list.length;
    out.push(["Matches", (s+d).toLocaleString(), `${s.toLocaleString()} singles, ${d.toLocaleString()} doubles`], ["Players", String(people.size), "singles or doubles"]); }
  const cal=CALENDAR.filter(c=>String(c.season)===season), n={atp:0,ch:0,team:0}; cal.forEach(c=>{ n[allOnly(c.event)?"team":c.challenger?"ch":"atp"]++; });
  if(cal.length) out.push(["Tournaments", String(level==="all"?cal.length:n[level]), level==="all" ? [`${n.atp} ATP`,`${n.ch} Challenger`,n.team?`${n.team} team or exhibition`:""].filter(Boolean).join(", ")
    : level==="atp" ? `and ${n.ch} Challenger${n.ch===1?"":"s"}${n.team?`, ${n.team} team or exhibition`:""}` : `and ${n.atp} ATP${n.team?`, ${n.team} team or exhibition`:""}`]);
  return out;
}

/* Who was no. 1 in a season: weeks each, and the reigns in order. */
function seasonNo1(season, disc){
  const all=tourWeeks(disc), span=weekSpans(all), wk=new Map(), reigns=[];
  all.forEach((w,i)=>{
    if(w.season!==season || !(w.list||[]).length) return;
    const best=Math.min(...w.list.map(r=>r.rank)), who=new Map();
    w.list.forEach(r=>{ if(r.rank===best && !who.has(keyOf(r.name))) who.set(keyOf(r.name), canonName(r.name)); });
    who.forEach((name,k)=>{ const e=wk.get(k)||{name, weeks:0}; e.weeks+=span[i]; wk.set(k,e); });
    const id=[...who.keys()].sort().join("|"), last=reigns[reigns.length-1];
    if(last && last.id===id) last.weeks+=span[i]; else reigns.push({id, names:[...who.values()], from:w.name, weeks:span[i]});
  });
  return {weeks:[...wk.values()].filter(e=>e.weeks>0).sort((a,b)=>b.weeks-a.weeks || a.name.localeCompare(b.name)), reigns:reigns.filter(r=>r.weeks>0)};
}

/* the year-end (or latest) list from the top, against the first of the year */
function seasonTop(season, disc){
  const weeks=tourWeeks(disc).filter(w=>w.season===season), a=weeks[0], b=weeks[weeks.length-1]; if(!b) return null;
  const from=new Map(), seen=new Set(); if(a!==b) (a.list||[]).forEach(r=>{ const k=keyOf(r.name); if(!from.has(k)) from.set(k,r.rank); });
  const rows=(b.list||[]).slice().sort((x,y)=>x.rank-y.rank).filter(r=>{ const k=keyOf(r.name); return !seen.has(k) && seen.add(k); })
    .map(r=>{ const s=from.get(keyOf(r.name)); return {rank:r.rank, name:canonName(r.name), country:canonCountry(r.name)||r.country||"", points:r.points, start:s?"#"+s:"NR", from:s||null, move:s?s-r.rank:null}; });
  return {rows, first:a, last:b, moved:a!==b};
}
const ssMove = r => r.move==null ? '<span class="dim">new</span>' : r.move>0 ? `<span style="color:var(--ball)">\u25b2 ${r.move}</span>` : r.move<0 ? `<span class="dim">\u25bc ${-r.move}</span>` : '<span class="dim">\u2013</span>';

function seasonOne(mount, season, state, seasons){
  const {disc, level}=SEASON_UI, dbl=disc==="Doubles", cal=CALENDAR.filter(c=>String(c.season)===season), tl=tlIndex();
  const S=seasonSet(season,disc,level), weeks=tourWeeks(disc).filter(w=>w.season===season), aw=AWARDS.find(s=>s.season===season), done=state==="over";
  const hint=t=>{ const p=document.createElement("p"); p.className="hint"; p.style.margin="0 0 8px"; p.textContent=t; mount.appendChild(p); return p; };
  const bare=c=>!tl.has.has(c.event+"|"+season+"|Singles") && !tl.has.has(c.event+"|"+season+"|Doubles");

  const parts=SEASON_AT.filter(([id])=>id==="tournaments" ? cal.length : id==="rankings" ? weeks.length : id==="awards" ? aw && aw.awards.length : id==="leaders" ? S.list.length : true);
  if(state==="ahead") parts.splice(0, parts.length, ["tournaments","Tournaments"]);
  let at=SEASON_UI.at; if(!parts.some(p=>p[0]===at)) at=parts[0][0];
  if(state!=="ahead" && (msAllLoaded() || S.list.length)) SEASON_UI.at=at;

  /* the state of the season, and what isn't on the site */
  const none=cal.filter(c=>bare(c) && !toCome(c)), inLv=c=>level==="all" || (allOnly(c.event)?"team":c.challenger?"ch":"atp")===level;
  if(state==="ahead") hint(`No ${season} results or rankings are on the site yet. This is the calendar so far.`);
  else if(state==="on") hint("The season is still going: the figures are so far.");
  else if(state==="late") hint(none.length ? `The season is over, but ${none.length} tournament${none.length===1?" has":"s have"} no results yet, so the figures are so far.` : "The season is over. The last ranking list isn\u2019t on the site yet.");
  const gaps=none.filter(inLv).length;
  if(state==="over" && gaps && !unloadedMatchSeasons().includes(season)) { const of=cal.filter(inLv).length, what=level==="ch"?"Challengers":level==="atp"?"ATP events":"tournaments";
    hint(gaps===of ? `None of the ${of} ${what} has results on the site.` : `${gaps} of the ${of} ${what} have no results on the site, so the figures leave them out.`); }

  if(parts.length>1){
    const bar=document.createElement("div"); bar.className="recbar"; bar.setAttribute("role","group"); bar.setAttribute("aria-label","Parts of the season"); let on1=null;
    parts.forEach(([id,label])=>{ const b=document.createElement("button"); b.type="button"; b.textContent=label; b.setAttribute("aria-pressed", String(id===at)); if(id===at) on1=b;
      b.addEventListener("click",()=>seasonGo({at:id})); bar.appendChild(b); });
    mount.appendChild(bar); if(on1) bar.scrollLeft=on1.offsetLeft-bar.offsetLeft-(bar.clientWidth-on1.offsetWidth)/2;
  }

  const sec=(title, node, note)=>{ if(!node) return; const t=document.createElement("h3"); t.className="sec"; t.textContent=title; mount.append(t, node); if(note) hint(note).style.margin="6px 0 0"; };
  const grid=cls=>{ const g=document.createElement("div"); g.className=cls||"recgrid"; mount.appendChild(g); return g; };
  const who={k:"name",h:"Player",render:r=>ssName(r.name,disc),csv:r=>r.name}, num=(k,h)=>({k,h,cls:"num"});
  const tiles=state==="ahead" ? [] : seasonTiles(season,state), T=seasonTop(season,disc);
  const big=seasonEvents(season, disc, cal.filter(c=>seasonTier(c.event,season,tl) && !bare(c)).sort((a,b)=>String(a.date).localeCompare(String(b.date))), false);
  const topTitle=T ? `${done?"Year-end top 10":"Top 10"}` : "";
  const topCols=T ? [num("rank","#"), who, {k:"country",h:"",cls:"ctry"}, num("points","Points"), ...(T.moved ? [{k:"start",h:T.first.name,cls:"num ssst"}, {k:"move",h:"",cls:"num",render:ssMove,csv:r=>r.move==null?"new":r.move}] : [])] : [];

  if(at===""){
    const g=grid("statgrid"); tiles.forEach(([k,v,note])=>{ const c=document.createElement("div"); c.className="stat";
      c.innerHTML=`<span class="k">${esc(k)}</span><span class="v">${esc(v)}</span><span class="note">${esc(recWide(note||""))}</span>`; g.appendChild(c); });
    if(weeks.some(w=>w.est)) hint(season==="2006" ? "The first three ranking lists (6, 20 and 27 February) are estimated: the lists before 6 March 2006 are lost, so they are rebuilt from the draws." : EST_NOTE).style.margin="8px 0 0";
    const two=grid("recgrid ssgap");
    if(T) seasonCard(two, {title:topTitle, level:false, hint:`${weekLabel(T.last)}. The ranking counts every event.`, cols:topCols, rows:T.rows, top:10});
    const story=seasonStory(season,disc,level);
    if(story.length){ const c=document.createElement("div"); c.className="reccard"; c.innerHTML=`<div class="rh"><h4>Highlights</h4></div>`;
      const b=mtfButton(()=>[bb(`${season} highlights (${seasonWords()})`), ...story.map(ssLine(season)), "", siteLink(seasonHash())].join("\n"),"Copy for MTF",""); c.querySelector(".rh").appendChild(b);
      c.appendChild(storyNode(story,season,disc)); two.appendChild(c); }
    if(level!=="ch" && big.rows.length) sec(`Grand Slams, Masters & Finals \u2013 ${disc.toLowerCase()}`, big.node());
  }

  if(at==="leaders"){
    const said=`Main-draw matches at ${{atp:"ATP events",ch:"Challengers",all:"every event"}[level]}, counted as on the ${dbl?"Teams":"Players"} tab.`; hint(said);
    const lead=(units, w, g, pair)=>{
      const max=Math.max(0,...units.map(u=>u.played)), need=Math.max(pair?8:10, Math.round(max*.4)), tag=dbl ? pair?" \u2013 teams":" \u2013 players" : "";
      const title=(a,b)=>b.titles-a.titles || b.finals-a.finals || b.w-a.w || a.l-b.l || recName(a,b);
      seasonCard(g,{title:"Most titles"+tag, by:["titles"], cols:[w,num("titles","Titles"),num("finals","Finals"),num("record","W\u2013L")], rows:units.filter(u=>u.titles).sort(title)});
      seasonCard(g,{title:"Most wins"+tag, by:["w"], cols:[w,num("w","Wins"),num("record","W\u2013L"),num("pct","Win %")], rows:units.filter(u=>u.w).sort((a,b)=>b.w-a.w||a.l-b.l||recName(a,b)).slice(0,50)});
      if(dbl && !pair) return;
      seasonCard(g,{title:"Best win rate"+tag, by:["rate"], hint:`At least ${need} matches.`, cols:[w,num("pct","Win %"),num("record","W\u2013L")].map(c=>c.k==="pct"?{...c,cls:"num rv"}:c),
        rows:units.filter(u=>u.played>=need).map(u=>({...u,rate:u.w/u.played})).sort((a,b)=>b.rate-a.rate||b.w-a.w||recName(a,b)).slice(0,50)});
      if(level!=="ch"){ const n=(u,t)=>u.big.filter(m=>S.tier.get(m)===t).length;
        seasonCard(g,{title:"Big titles"+tag, by:["n","gs"], hint:"Grand Slams, the year-end Finals and the Masters.", cols:[w,num("n","Total"),num("gs","Slams"),num("yef","Finals"),num("ms","Masters")],
          rows:units.filter(u=>u.big.length).map(u=>({name:u.name,n:u.big.length,gs:n(u,"Grand Slam"),yef:n(u,"Finals"),ms:n(u,"Masters")})).sort((a,b)=>b.n-a.n||b.gs-a.gs||b.yef-a.yef||recName(a,b))}); }
      const sf=["H","CL","G","IH"].flatMap(s=>{ const l=units.filter(u=>u.surf[s]).map(u=>({name:u.name,w:u.surf[s][0],l:u.surf[s][1]})), most=Math.max(0,...l.map(x=>x.w+x.l)), min=Math.max(4,Math.round(most*.5));
        const b=l.filter(x=>x.w+x.l>=min).sort((x,y)=>y.w/(y.w+y.l)-x.w/(x.w+x.l)||y.w-x.w||recName(x,y))[0]; return b && b.w ? [{...b, surface:SURFACE_NAME[s], pct:recPct(b.w,b.l), record:`${b.w}\u2013${b.l}`}] : []; });
      seasonCard(g,{title:"Best on each surface"+tag, hint:"Best win rate among those with at least half as many matches there as the busiest.", cols:[{k:"surface",h:"Surface"},w,num("pct","Win %"),num("record","W\u2013L")], rows:sf});
      const pk=units.filter(u=>u.pk.n>=(pair?20:25)).map(u=>({name:u.name,picks:pickPct(u.pk,1),n:u.pk.n})).sort((a,b)=>b.picks-a.picks||b.n-a.n).slice(0,50);
      if(pk.length>4) seasonCard(g,{title:"Best pick accuracy"+tag, by:["picks"], hint:`Right picks against everyone else in the same rounds, over at least ${pair?20:25} rounds.`,
        cols:[w,{k:"picks",h:"Picks vs avg",cls:"num",render:r=>signed(r.picks),csv:r=>signed(r.picks)},num("n","Rounds")], rows:pk});
    };
    const g=grid();
    if(dbl){ lead(S.teams(), {...who,h:"Team",render:r=>nameLinks(r.name,disc)}, g, true); lead(S.players(), who, g, false); } else lead(S.players(), who, g, false);
  }

  if(at==="rankings"){
    hint(`The ${disc.toLowerCase()} rankings count every event, whichever events are picked above.`);
    if(weeks.some(w=>w.est)) hint(season==="2006" ? "The lists of February 2006 are estimated." : EST_NOTE);
    const n1=seasonNo1(season,disc), g=grid();
    if(n1.weeks.length) seasonCard(g,{title:"Weeks at no. 1", level:false, by:["weeks"], hint:"Calendar weeks: a list counts until the next one.", cols:[who,num("weeks","Weeks")], rows:n1.weeks});
    if(n1.reigns.length>1) seasonCard(g,{title:"No. 1 through the season", level:false, hint:"From the first list of the year.", top:12,
      cols:[{k:"from",h:"From",cls:"mono"},{k:"names",h:"No. 1",render:r=>{ const s=document.createElement("span"); r.names.forEach((n,i)=>{ if(i) s.append(" & "); s.append(ssName(n,disc)); }); return s; },csv:r=>r.names.join(" & ")},num("weeks","Weeks")], rows:n1.reigns});
    if(T && T.moved){
      const by=(f)=>T.rows.filter(r=>r.from).map(r=>({name:r.name, from:r.from, to:r.rank, gain:r.move})).filter(f);
      const cs=(sign)=>[who,num("from",T.first.name),num("to",T.last.name),{k:"gain",h:"Places",cls:"num",render:r=>sign>0?`<span style="color:var(--ball)">\u25b2 ${r.gain}</span>`:`<span class="dim">\u25bc ${-r.gain}</span>`,csv:r=>r.gain}];
      const says=`From the first list of ${season} to the ${done?"last":"latest"}, players ranked in both.`;
      seasonCard(g,{title:"Biggest climbers", level:false, hint:says, cols:cs(1), rows:by(r=>r.gain>0).sort((x,y)=>y.gain-x.gain||x.to-y.to).slice(0,25)});
      seasonCard(g,{title:"Into the top 20", level:false, hint:says, cols:cs(1), rows:by(r=>r.to<=20 && r.from>20).sort((x,y)=>x.to-y.to)});
    }
    if(season!==tourSeasons(disc).slice(-1)[0]){
      const best=new Map(), end=new Map(), rows=[], lastW=weeks[weeks.length-1];
      weeks.forEach(w=>(w.list||[]).forEach(r=>{ const k=keyOf(r.name); if(!best.has(k)||r.rank<best.get(k)) best.set(k,r.rank); }));
      (lastW.list||[]).forEach(r=>{ const k=keyOf(r.name); if(!end.has(k)) end.set(k,r.rank); });
      seasonDebuts(disc).forEach((w,k)=>{ if(w.season!==season) return; const r=(w.list||[]).find(x=>keyOf(x.name)===k)||{name:k};
        rows.push({name:canonName(r.name), country:canonCountry(r.name)||r.country||"", debut:w.name, best:best.get(k)||"", end:end.has(k)?end.get(k):"NR"}); });
      seasonCard(g,{title:`Newcomers \u2013 ${rows.length}`, level:false, hint:`Players whose first ${disc.toLowerCase()} ranking came in ${season}, best first.`, top:12,
        cols:[who,{k:"country",h:"",cls:"ctry"},{k:"debut",h:"First ranked",cls:"mono"},num("best","Best"),num("end",done?"Year-end":"Now")], rows:rows.sort((x,y)=>(x.best||9999)-(y.best||9999)||recName(x,y))});
    }
    const fw=seasonFarewells(season, disc);
    if(fw) sec(`Left the ${disc.toLowerCase()} rankings \u2013 ${fw.childNodes.length}`, fw, `Players whose last ${disc.toLowerCase()} ranking came in ${season}, with a career high in the top 100. `
      + `Some went on in ${dbl?"singles":"doubles"} or played again without a ranking, and the list says so. Open one for a short look at their career.`);
  }

  let listed=null;
  if(at==="tournaments"){
    const rows=cal.filter(c=>level==="all" || (level==="ch" ? !!c.challenger : !c.challenger)).sort((a,b)=>String(a.date).localeCompare(String(b.date)) || String(a.code).localeCompare(String(b.code)));
    listed=seasonEvents(season, disc, rows, true);
    if(rows.length) mount.appendChild(listed.node()); else hint(`No ${level==="ch"?"Challengers":"tournaments"} in the ${season} calendar${state==="ahead"?" yet":""}.`);
  }

  if(at==="awards"){
    awardsCss();
    const t=tableOf([{k:"award",h:"Award"},{k:"w",h:"Winner",render:r=>awardWinners(r.a, season), csv:r=>r.a.winners.join(" & ")}], aw.awards.map(a=>({a, award:a.title||a.award}))); t.classList.add("ssaw");
    mount.appendChild(t);
    const go=document.createElement("button"); go.type="button"; go.className="btn sm"; go.style.marginTop="12px"; go.textContent=`${season} awards page \u2192`;
    go.addEventListener("click",()=>awardsGo({view:"season",season})); mount.appendChild(go);
  }

  /* the whole season as a post or a picture, whichever part is showing */
  const post=()=>{
    const out=[`${bb(`${season} season \u2013 ${seasonWords()}`)}\n${tiles.map(([k,v,n])=>`${k}: ${v}${/^(Most|Matches|Players|Tournaments|Different|Champion teams)/.test(k)&&n?` (${n})`:""}`).join("\n")}`];
    if(T) out.push([bb(`${topTitle}, ${weekLabel(T.last)}`), ...T.rows.filter(r=>r.rank<=10).map(r=>`${r.rank}. ${r.name} ${r.points}`)].join("\n"));
    if(level!=="ch" && big.rows.length) out.push([bb("Grand Slams, Masters and Finals"), ...big.rows.filter(r=>r.won).map(r=>`${r.name}: ${r.won} d. ${r.lost}${r.score?" "+r.score:""}`)].join("\n"));
    const story=seasonStory(season,disc,level); if(story.length) out.push([bb("Highlights"), ...story.map(ssLine(season))].join("\n"));
    return [...out, siteLink(seasonHash({at:""}))].join("\n\n");
  };
  const list=()=>[bb(`${season} ${level==="ch"?"Challengers":level==="atp"?"ATP events":"tournaments"} \u2013 ${disc.toLowerCase()} champions`), ...listed.rows.map(r=>`${r.name}: ${r.won ? r.won+(r.lost?` d. ${r.lost}`:"")+(r.score?" "+r.score:"") : toCome(r.c)?"to come":"not on the site"}`), "", siteLink(seasonHash())].join("\n");
  return {post:state==="ahead" ? null : listed ? list : post, pic:state==="ahead" ? null : ()=>({title:`${season} season`, file:[season,"season",disc,SEASON_WHAT[level]], make:()=>seasonPicture(season,tiles,T,level==="ch"?null:big,topTitle)}),
    csv:listed && listed.rows.length ? ()=>downloadCsv([...listed.cols.filter(c=>c.h), {k:"tier",h:"Kind",csv:r=>r.tier||r.kind||(r.c.challenger?"Challenger":"ATP")}], listed.rows, recSlug(`${season} tournaments ${disc} ${SEASON_WHAT[level]}`)+".csv") : null};
}
const ssLine = season => it => { const l=it.lines.map(p=>seasonText(p,season)); return `${it.k}${it.count&&l.length>1?` (${l.length})`:""}: ${l.join(it.comma?", ":"; ")}`; };

/* A season on one picture: the headline figures, the big champions and the top ten. */
function seasonPicture(season, tiles, T, big, topTitle){
  const TH=176, RH=50, dbl=SEASON_UI.disc==="Doubles", use=tiles.slice(0, tiles.length-tiles.length%(tiles.length>=8?4:3)), per=tiles.length>=8?4:3, rows=Math.ceil(use.length/per);
  const evs=big ? big.rows.filter(r=>r.won) : [], top=T ? T.rows.filter(r=>r.rank<=10) : [];
  const h=rows*TH+(evs.length?74+evs.length*RH:0)+(top.length?74+Math.ceil(top.length/2)*RH:0), w8=seasonWords();
  return picSheet({eyebrow:w8, title:`${season} season`, titleSize:120, width:dbl?1500:1300, height:h, body:(c,x,y,w)=>{
    const tw=w/per;
    use.forEach(([k,v,note],i)=>{ const tx=x+(i%per)*tw, ty=y+Math.floor(i/per)*TH; c.fillStyle=PIC.panel; c.fillRect(tx,ty,tw-3,TH-3);
      picText(c,k.toUpperCase(),tx+20,ty+37,{font:PIC.mono(20),color:PIC.slate,spacing:1.2,max:tw-36});
      picText(c,v,tx+20,ty+95,{font:PIC.head(picSize(v,PIC.head,62,30,tw-40)),color:/no\. 1$/.test(k)&&!/^Most/.test(k)?PIC.ball:PIC.line,max:tw-36});
      picWrap(note||"",PIC.sans(22),tw-36,2).forEach((l,j)=>picText(c,l,tx+20,ty+127+j*28,{font:PIC.sans(22),color:PIC.slate})); });
    y+=rows*TH;
    const head=t=>{ picText(c,t.toUpperCase(),x,y+54,{font:PIC.head(36,600)}); y+=68; picLine(c,x,y,x+w,y,PIC.rule2); y+=6; };
    if(evs.length){ head("Grand Slams, Masters & Finals");
      evs.forEach((r,i)=>{ const by=y+i*RH+34, a=x+w*.23, b=x+w*.58; picText(c,r.name,x,by,{font:PIC.sans(27,r.tier==="Masters"?400:600),color:r.tier==="Masters"?PIC.slate:PIC.line,max:w*.22});
        picText(c,r.won,a,by,{font:PIC.sans(27,600),color:r.tier==="Masters"?PIC.line:PIC.ball,max:w*.34}); picText(c,"d. "+r.lost,b,by,{font:PIC.sans(25),color:PIC.slate,max:w*.42-(r.score?120:0)});
        if(r.score) picText(c,r.score.replace(/ \(.*/,""),x+w,by,{font:PIC.mono(24),color:PIC.slate,align:"right"}); picLine(c,x,y+(i+1)*RH-2,x+w,y+(i+1)*RH-2,PIC.rule); });
      y+=evs.length*RH; }
    if(top.length){ head(`${topTitle}, ${weekLabel(T.last)}`); const half=Math.ceil(top.length/2), cw=w/2-24;
      top.forEach((r,i)=>{ const cx=x+(i<half?0:w/2+24), by=y+(i%half)*RH+34; picText(c,r.rank+".",cx+44,by,{font:PIC.mono(25),color:PIC.slate,align:"right"});
        picText(c,r.name,cx+60,by,{font:PIC.sans(27,r.rank===1?600:400),color:r.rank===1?PIC.ball:PIC.line,max:cw-180}); picText(c,r.points,cx+cw,by,{font:PIC.mono(25),align:"right"}); picLine(c,cx,y+(i%half+1)*RH-2,cx+cw,y+(i%half+1)*RH-2,PIC.rule); }); }
  }});
}

/* ---- every season on one page ---- */
function seasonAll(mount, seasons){
  const {disc, level}=SEASON_UI, dbl=disc==="Doubles", newest=currentSeason(seasons), yrs=seasons.filter(s=>s<=newest), ix=seasonIndex();
  const intro=document.createElement("p"); intro.className="hint"; intro.style.margin="0 0 12px";
  intro.textContent=msAllLoaded() ? `Every ${disc.toLowerCase()} season since ${yrs[yrs.length-1]}. Most titles counts ${SEASON_WHAT[level]}.` : "Still loading: older seasons fill in as they arrive.";
  mount.appendChild(intro);
  const slams=Object.keys(REC_SLAMS), fin=new Map(), tl=tlIndex();
  ix.finals.forEach(m=>{ if(m.disc!==disc) return; const t=REC_SLAMS[m.event] ? m.event : (tl.yef.get(m.season)||new Set()).has(m.event) ? "yef" : ""; if(t) fin.set(m.season+"|"+t, m); });
  const rows=yrs.map(s=>{
    const S=seasonSet(s,disc,level), O=seasonSet(s,dbl?"Singles":"Doubles",level), wk=tourWeeks(disc).filter(w=>w.season===s), end=wk[wk.length-1], state=seasonState(s,seasons);
    const best=end && end.list.length ? Math.min(...end.list.map(r=>r.rank)) : 0, seen=new Set();
    const n1=best ? end.list.filter(r=>r.rank===best && !seen.has(keyOf(r.name)) && seen.add(keyOf(r.name))).map(r=>canonName(r.name)) : [];
    const lead=S.units().reduce((a,u)=>Math.max(a,u.titles),0), tops=lead ? S.units().filter(u=>u.titles===lead).sort((a,b)=>b.finals-a.finals||b.w-a.w) : [];
    const a=(AWARDS.find(x=>x.season===s)||{awards:[]}).awards.find(x=>x.award===(dbl?"Doubles Team of the Year":"Player of the Year"));
    const people=new Set(); [S,O].forEach(X=>X.players().forEach(u=>people.add(u.key)));
    const cal=CALENDAR.filter(c=>String(c.season)===s && (level==="all" || (allOnly(c.event)?"team":c.challenger?"ch":"atp")===level));
    return {season:s, now:state!=="over", n1, lead, tops, award:a, fin:t=>fin.get(s+"|"+t), events:cal.length, matches:S.list.length+O.list.length, players:people.size,
      champs:new Set(S.finals.map(m=>ix.sides(m.winner,disc,dbl)[0][0])).size, ones:seasonNo1(s,disc).weeks.length,
      fresh:[...seasonDebuts(disc).values()].filter(w=>w.season===s).length}; });
  const season={k:"season",h:"Season",cls:"mono ssyr",render:r=>seasonLink(r.season),csv:r=>r.season};
  const names=(l,d)=>{ const s=document.createElement("span"); l.forEach((n,i)=>{ if(i) s.append(" & "); s.append(ssName(n,d)); }); return s; };
  const ev=(t,h)=>({k:t,h,render:r=>{ const m=r.fin(t); return m ? nameLinks(sideOf(m,"winner"),disc) : '<span class="dim">\u2014</span>'; },csv:r=>{ const m=r.fin(t); return m?sideOf(m,"winner"):""; }});
  const cols=[season,
    {k:"n1",h:"Year-end no. 1",render:r=>{ const s=names(r.n1,disc); if(r.now) s.append(Object.assign(document.createElement("span"),{className:"sskind",textContent:"so far"})); return s; },csv:r=>r.n1.join(" & ")},
    {k:"tops",h:"Most titles",render:r=>{ const s=document.createElement("span"); if(!r.lead) return '<span class="dim">\u2014</span>'; const b=document.createElement("b"); b.className="ssn"; b.textContent=r.lead+" "; s.append(b);
      r.tops.slice(0,2).forEach((u,i)=>{ if(i) s.append(", "); s.append(nameLinks(u.name,disc)); }); if(r.tops.length>2) s.append(Object.assign(document.createElement("span"),{className:"dim",textContent:` +${r.tops.length-2}`,title:r.tops.slice(2).map(u=>u.name).join(", ")})); return s; },
      csv:r=>r.lead ? `${r.lead}: ${r.tops.map(u=>u.name).join(", ")}` : ""},
    ...slams.map(s=>ev(s,s)), ev("yef","ATP Finals"),
    {k:"award",h:dbl?"Team of the Year":"Player of the Year",render:r=>r.award ? awardWinners(r.award,r.season) : '<span class="dim">\u2014</span>',csv:r=>r.award?r.award.winners.map(awardWho).join(" & "):""}];
  awardsCss();
  mount.appendChild(labelCells(tableOf(cols,rows), cols, "ssall"));
  const h=document.createElement("h3"); h.className="sec"; h.textContent="In numbers"; mount.appendChild(h);
  const n=(k,hd)=>({k,h:hd,cls:"num",render:r=>r[k]?r[k].toLocaleString():"\u2014"});
  const nums=[season,n("events","Tournaments"),n("matches","Matches"),n("players","Players"),n("champs","Champions"),n("ones","No. 1s"),n("fresh","Newcomers")];
  const first=yrs[yrs.length-1]; rows.forEach(r=>{ if(r.season===first) r.fresh=0; });
  const t=tableOf(nums,rows); t.classList.add("ssnum"); mount.appendChild(t);
  const p=document.createElement("p"); p.className="hint"; p.style.marginTop="6px"; p.textContent=`Champions are the different ${dbl?"teams":"players"} who won a title. Tournaments, matches, players and champions count ${SEASON_WHAT[level]}; matches and players are singles and doubles together. No. 1s and newcomers come from the ${disc.toLowerCase()} ranking lists.`; mount.appendChild(p);
  return {post:()=>[bb(`Season by season \u2013 ${seasonWords()}`), ...rows.map(r=>`${r.season}: ${cols.slice(1).map(c=>[c.h,c.csv(r)]).filter(x=>x[1]).map(x=>`${x[0]} ${x[1]}`).join(" | ")}`), "", siteLink(seasonHash())].join("\n"),
    csv:()=>downloadCsv([...cols, ...nums.slice(1).map(c=>({...c,csv:r=>r[c.k]||""}))], rows, recSlug(`seasons ${disc} ${SEASON_WHAT[level]}`)+".csv")};
}
/* one player's name as a link to the tab of their page that is being read */
function ssName(name, disc){
  const b=document.createElement("button"); b.type="button"; b.className="linkish"; b.textContent=name;
  b.addEventListener("click",()=>showPlayer(name, disc)); return b;
}

function seasonCss(){
  if($("seasonCss")) return;
  const st=document.createElement("style"); st.id="seasonCss";
  st.textContent=`
.sstop{display:flex;flex-wrap:wrap;align-items:center;gap:10px 12px}
.sstop h3{margin-right:auto !important}
.sstop select{width:auto;flex:none;background:var(--panel);color:var(--line);border:1px solid var(--rule-strong);
  padding:5px 8px;font-family:"IBM Plex Mono",monospace;font-size:13px}
.ssctl{display:flex;align-items:center;gap:8px}
.sstools{margin-left:auto}
.ssrow{margin-top:14px}
.ssnw{white-space:nowrap}
.ssgap{margin:22px 0 6px}
.ssstory{margin:0;font-size:13.5px;line-height:1.55}
.ssstory dt{font-family:"IBM Plex Mono",monospace;font-size:10px;letter-spacing:.09em;text-transform:uppercase;color:var(--slate);margin:11px 0 2px}
.ssstory dd{margin:0;padding-bottom:10px;border-bottom:1px solid var(--rule);overflow-wrap:anywhere}
.ssmore{background:none;border:0;padding:0;font:inherit;color:var(--ball);cursor:pointer}
.ssph{display:none}
.sskind{margin-left:8px;font-family:"IBM Plex Mono",monospace;font-size:9.5px;letter-spacing:.06em;text-transform:uppercase;color:var(--slate)}
.ssn{font-family:"IBM Plex Mono",monospace;font-weight:600;color:var(--ball);margin-right:3px}
.ssall td,.ssaw td{white-space:normal;line-height:1.4;vertical-align:top}
.ssall td:first-child{white-space:nowrap}
#seasonMount .reccard td:nth-last-child(1){padding-right:4px}
.ssbye{border-top:1px solid var(--rule-strong)}
.ssbye details{border-bottom:1px solid var(--rule)}
.ssbye summary{display:grid;grid-template-columns:minmax(0,1.2fr) 44px 52px 92px minmax(0,2.2fr);gap:10px;align-items:center;
  padding:9px 4px 9px 22px;cursor:pointer;list-style:none;position:relative}
.ssbye summary::-webkit-details-marker{display:none}
.ssbye summary::before{content:"▸";position:absolute;left:4px;color:var(--slate);transition:transform .15s}
.ssbye details[open] summary::before{transform:rotate(90deg);color:var(--ball)}
.ssbye summary:hover{background:var(--panel)}
.ssbye summary>span{min-width:0}
.ssbye summary::before{top:9px}
.ssbye summary .linkish{justify-self:start;text-align:left}
.ssbye summary .mono{font-family:"IBM Plex Mono",monospace;text-align:right}
.ssbyebody{padding:4px 12px 14px 22px}
.ssbyebody ul{margin:0 0 10px;padding-left:18px}
.ssbyebody li{margin:0 0 5px;line-height:1.45}
.ssalso{color:var(--ball2)}
@media (max-width:700px){
  .sstools{margin-left:0;width:100%}
  .ssctl{width:100%} .ssctl select{flex:1}
  #seasonMount .reccard .ctry{display:none}
  .ssctl .btn{white-space:nowrap} .ssctl select{min-width:78px}
  .ssph{display:block;font-size:12px;color:var(--slate);line-height:1.45}
  .ssph .linkish{color:var(--slate);border-bottom-color:transparent}
  .sslist thead,.ssall thead{display:none}
  .sslist table,.sslist tbody,.ssall table,.ssall tbody{display:block}
  .sslist tr{display:grid;grid-template-columns:minmax(0,9fr) minmax(0,11fr);gap:0 14px;padding:9px 0;border-bottom:1px solid var(--rule)}
  .sslist td{display:none;border:0;padding:0;white-space:normal;overflow-wrap:anywhere;line-height:1.4}
  .sslist td.ssev,.sslist td.ssw{display:block}
  .sslist .sskind{margin-left:0;display:block}
  .ssfull tr{grid-template-columns:minmax(0,1fr) minmax(0,1fr)}
  .ssfull td.ssmg:not(:empty){display:block;grid-column:1/-1;font-size:12px;color:var(--slate)}
  .ssfull td.ssmg:not(:empty)::before{content:"Manager: "}
  .ssfull td.ssmg .linkish{color:var(--slate);border-bottom-color:transparent}
  .ssall tr{display:block;padding:0 0 12px;margin:0 0 14px;border-bottom:1px solid var(--rule-strong)}
  .ssall td{display:grid;grid-template-columns:118px minmax(0,1fr);gap:12px;border:0;padding:3px 0;overflow-wrap:anywhere}
  .ssall td::before{content:attr(data-h);font-family:"IBM Plex Mono",monospace;font-size:9.5px;letter-spacing:.06em;text-transform:uppercase;color:var(--slate);line-height:1.9}
  .ssall td.ssyr{display:block;padding:0 0 4px;font-family:"Barlow Condensed",sans-serif;font-weight:700;font-size:24px}
  .ssall td.ssyr::before{content:none}
  .ssnum td,.ssnum th{padding-left:0;padding-right:14px}
  .ssnum td:first-child,.ssnum th:first-child{position:sticky;left:0;background:var(--court);z-index:1}
}
@media (max-width:640px){ .ssbye summary{grid-template-columns:minmax(0,1fr) 40px 48px} .ssbye summary .dim{display:none} .ssbye summary .ssbyelast.also{display:block;grid-column:1/-1;font-size:12px} }`;
  document.head.appendChild(st);
}

/* ==================================================================
   LEFT THE RANKINGS
   On a season page: players whose last ranking came that season and
   whose career high was inside the top 100, each opening to a short
   career summary (rankings, titles, big results, managing, awards).
   ================================================================== */

/* Every player's first and last list and career high on one tour. */
let RANK_CAREER = null;
function rankCareers(tour){
  const key=WEEKS.length+"|"+REG.size+"|"+ALIAS.size;
  if(!RANK_CAREER || RANK_CAREER.key!==key) RANK_CAREER={key};
  if(RANK_CAREER[tour]) return RANK_CAREER[tour];
  const ws=tourWeeks(tour), span=weekSpans(ws), by=new Map();
  ws.forEach((w,i)=>{
    const seen=new Set();
    (w.list||[]).forEach(r=>{
      const k=keyOf(r.name); if(seen.has(k)) return; seen.add(k);
      let c=by.get(k);
      if(!c){ c={key:k, raw:r.name, country:r.country, first:w, last:w, high:r.rank, highW:w,
        weeks:0, no1:0, top10:0}; by.set(k,c); }
      c.last=w; c.raw=r.name; if(r.country) c.country=r.country;
      if(r.rank<c.high){ c.high=r.rank; c.highW=w; }
      c.weeks+=span[i];
      if(r.rank===1) c.no1+=span[i];
      if(r.rank<=10) c.top10+=span[i];
    });
  });
  return (RANK_CAREER[tour]=by);
}

const FW_ORDER=["W","F","SF","QF","R16","R32","R64","R128"];

/* The short career summary, as a list of lines. Built when the row is
   first opened, so a season page with many farewells stays quick. */
function farewellLines(name, tour){
  const out=[];
  const plural=(n,w)=>`${n} ${w}${n===1?"":"s"}`;
  const ix=tlIndex();
  const k=keyOf(name);

  /* rankings, on both tours */
  ["Singles","Doubles"].forEach(t=>{
    const c=rankCareers(t).get(k); if(!c) return;
    const yrs=c.first.season===c.last.season ? c.first.season : `${c.first.season}–${c.last.season}`;
    let line=`${t}: career high #${c.high} (${weekLabel(c.highW).replace(" (est.)",", est.")}), ranked ${yrs}, ${plural(c.weeks,"week")} in the rankings`;
    if(c.no1) line+=`, ${plural(c.no1,"week")} at no. 1`;
    else if(c.top10) line+=`, ${plural(c.top10,"week")} in the top 10`;
    out.push(line+".");
  });

  /* results: titles, the biggest of them, win-loss, best Grand Slam */
  const msBy={Singles:playerMatches(name,"Singles"), Doubles:playerMatches(name,"Doubles")};
  ["Singles","Doubles"].forEach(d=>{
    const ms=msBy[d];
    if(!ms.length) return;
    const main=ms.filter(isMainDraw);
    const w=main.filter(m=>wonBy(m,name)).length, l=main.length-w;
    const titles=main.filter(m=>titleFinal(m) && wonBy(m,name));
    const finals=main.filter(m=>titleFinal(m)).length;
    const big=titles.map(m=>({m, tier:seasonTier(m.event, m.season, ix)})).filter(x=>x.tier)
      .sort((a,b)=>a.m.season.localeCompare(b.m.season));
    let line=`${d}: ${w}–${l} in main draws`;
    if(titles.length) line+=`, ${plural(titles.length,"title")} from ${plural(finals,"final")}`;
    if(big.length) line+=` (${big.map(x=>`${x.m.event} ${x.m.season}`).join(", ")})`;
    /* best Grand Slam run */
    const slams=new Map();
    ms.forEach(m=>{ if(!REC_SLAMS[m.event]) return; const key=m.event+"|"+m.season;
      if(!slams.has(key)) slams.set(key,[]); slams.get(key).push(m); });
    let best=null;
    slams.forEach((list,key)=>{
      const r=tlResult(list, name, ix, key+"|"+d, false);
      const rank=FW_ORDER.indexOf(r.label);
      if(rank<0) return;
      if(!best || rank<best.rank || (rank===best.rank && key<best.key)) best={rank, label:r.label, key};
    });
    if(best && !titles.some(m=>REC_SLAMS[m.event])){
      const [ev, yr]=best.key.split("|");
      const words={W:"won", F:"final", SF:"semifinal", QF:"quarterfinal"}[best.label] || best.label;
      line+=`; best Grand Slam: ${words}, ${ev} ${yr}`;
    }
    out.push(line+".");
  });

  /* the last match on the site */
  const all=inOrder(msBy.Singles.concat(msBy.Doubles));
  const lm=all[all.length-1];
  if(lm){
    const won=wonBy(lm,name);
    const opp=sideOf(lm, won ? "loser" : "winner");
    out.push(`Last match on the site: ${won?"beat":"lost to"} ${opp}, ${lm.event} ${lm.season} ${lm.round}${lm.disc==="Doubles"?" (doubles)":""}.`);
  }

  /* managing */
  const ran=CALENDAR.filter(c=>c.manager && !toCome(c) && keyOf(c.manager)===k);
  if(ran.length){
    const yrs=[...new Set(ran.map(c=>String(c.season)))].sort();
    const slams=ran.filter(c=>REC_SLAMS[c.event]).length;
    const masters=ran.filter(c=>!REC_SLAMS[c.event] && seasonTier(c.event, String(c.season), ix)==="Masters").length;
    const extra=[slams ? plural(slams,"Grand Slam") : "", masters ? `${masters} Masters` : ""].filter(Boolean).join(" and ");
    out.push(`Managed ${plural(ran.length,"tournament")} (${yrs.length>1 ? yrs[0]+"–"+yrs[yrs.length-1] : yrs[0]})${extra ? ", including "+extra : ""}.`);
  }

  /* awards */
  const aw=playerAwards(name);
  if(aw.length){
    const list=aw.slice().sort((a,b)=>a.season.localeCompare(b.season))
      .map(a=>`${a.award} ${a.season}${a.event ? " ("+a.event+")" : ""}`);
    out.push(`Awards: ${list.join("; ")}.`);
  }
  return out;
}

function seasonFarewells(season, disc){
  /* on the newest list of all is not gone; a name that went on elsewhere says so */
  const now=latestWeek(disc), other=disc==="Doubles"?"Singles":"Doubles", there=rankCareers(other), nowThere=latestWeek(other), later=seasonIndex().lastOf(disc);
  const also=c=>{ const o=there.get(c.key), m=later.get(c.key), out=[];
    if(m>season) out.push(`played again, last in ${m}`);
    if(o && (o.last===nowThere || o.last.season>season)) out.push(o.last===nowThere ? `still ranked in ${other.toLowerCase()}` : `ranked in ${other.toLowerCase()} until ${o.last.season}`);
    return out.join("; "); };
  const list=[...rankCareers(disc).values()]
    .filter(c=>c.last.season===season && c.last!==now && c.high<=100)
    .sort((a,b)=>a.high-b.high || a.highW.date-b.highW.date);
  if(!list.length) return null;
  const wrap=document.createElement("div"); wrap.className="ssbye";
  list.forEach(c=>{
    const name=canonName(c.raw);
    const det=document.createElement("details");
    const sum=document.createElement("summary");
    const nm=document.createElement("button"); nm.className="linkish"; nm.textContent=name;
    nm.addEventListener("click",e=>{ e.preventDefault(); e.stopPropagation(); showPlayer(name, disc); });
    const ct=document.createElement("span"); ct.className="ctry"; ct.textContent=canonCountry(c.raw)||c.country||"";
    const hi=document.createElement("span"); hi.className="mono"; hi.textContent=`#${c.high}`;
    hi.title=`Career high, ${weekLabel(c.highW)}`;
    const yrs=document.createElement("span"); yrs.className="dim";
    yrs.textContent=c.first.season===c.last.season ? c.first.season : `${c.first.season}–${c.last.season}`;
    const last=document.createElement("span"); last.className="dim ssbyelast";
    last.textContent=`last ranked ${c.last.name}`;
    const more=also(c); if(more){ last.classList.add("also"); const s=document.createElement("span"); s.className="ssalso"; s.textContent=more; last.append("; ", s); }
    sum.append(nm, ct, hi, yrs, last);
    det.appendChild(sum);
    const body=document.createElement("div"); body.className="ssbyebody";
    det.appendChild(body);
    det.addEventListener("toggle",()=>{
      if(!det.open || body.childNodes.length) return;
      const ul=document.createElement("ul");
      farewellLines(name, disc).forEach(t=>{ const li=document.createElement("li"); li.textContent=t; ul.appendChild(li); });
      const go=document.createElement("button"); go.className="btn sm"; go.textContent="Full career →";
      go.addEventListener("click",()=>showPlayer(name, disc));
      body.append(ul, go);
    });
    wrap.appendChild(det);
  });
  return wrap;
}

/* ==================================================================
   THE GAME
   Four parts under one tab, each with its address: the state of the game
   season by season (#game, #game/doubles), the rules and their history
   from rules.json (#game/rules, one topic #game/rules/if-they-are-level),
   the board and staff from staff.json (#game/board), and what still has
   no results on the site (#game/coverage). rules.json and staff.json are
   edited by hand and the desk never saves them.
   ================================================================== */
const GAME_UI = {page:"state", disc:"Singles", at:"", atY:null};
const GAME_PAGES = [["state","State of the game"],["rules","Rules"],["board","Board & staff"],["coverage","What\u2019s missing"]];
let RULES = null;

async function loadRules(){
  try{
    const r = await fetch("rules.json", {cache:"no-cache"});
    if(!r.ok) return;
    const j = await r.json(), topics = l => (Array.isArray(l) ? l : []).filter(t=>t && t.topic && Array.isArray(t.items));
    RULES = {
      note: typeof j.note==="string" ? j.note : "",
      current: topics(j.current),
      glossary: (Array.isArray(j.glossary) ? j.glossary : []).filter(g=>g && g.term && g.text),
      history: (Array.isArray(j.history) ? j.history : [])
        .filter(h=>h && h.text)
        .sort((a,b)=>String(b.date||b.season||"").localeCompare(String(a.date||a.season||"")))
    };
  }catch(e){ RULES=null; }
  renderGame();
}

/* Opens a view without its menu button, whose click would reset the
   address to the bare view name. */
function viewOnly(name){
  document.querySelectorAll(".view").forEach(v=>v.classList.remove("on"));
  const v=$("v-"+name); if(v) v.classList.add("on");
  document.querySelectorAll("#nav button").forEach(b=>
    b.setAttribute("aria-selected", String(b.dataset.view===name)));
  window.scrollTo(0,0);
}

/* ---- addresses ---- */
function gameHash(){
  const u=GAME_UI;
  return u.page==="state" ? "game"+(u.disc==="Doubles"?"/doubles":"") : `game/${u.page}${u.page==="rules"&&u.at?"/"+u.at:""}`;
}
function gameFromHash([a,b]){
  Object.assign(GAME_UI, {page:["coverage","rules","board"].includes(a) ? a : "state", disc:a==="doubles"?"Doubles":"Singles", at:b||"", atY:null});
}
/* a step the browser's Back button can take back */
function gameGo(to){
  Object.assign(GAME_UI, {at:"", atY:null}, to); setHash(gameHash());
  if(!viewOn("v-game")){ viewOnly("game"); renderGame(); return; }
  renderGame(); const m=$("gameMount"); if(!GAME_UI.at && m && m.getBoundingClientRect().top<0) scrollTo(0, m.getBoundingClientRect().top+scrollY-8);
}
const showGame = (page, at) => gameGo({page:page||"state", at:at||""});

/* ---------- a bar chart: one column a season ---------- */
/* points: [{x, y (a number, or null for no data), tip}], or ys for two
   series, stacked or one up and one down (opts.kind "stack" or "updown",
   named in opts.legend). The line under the chart says what the picked
   column is: the last one to start with, then whichever is pointed at or
   tapped. Drawn once the card is on the page, at the card's own width, so
   the text stays its size. */
function seasonBars(points, opts){
  const wrap=document.createElement("div"); wrap.className="gbchart";
  const say=document.createElement("p"); say.className="gbsay"; say.setAttribute("aria-live","polite");
  const fmt=opts.fmt||(v=>Number(v).toLocaleString()), two=!!opts.kind, down=opts.kind==="updown";
  const ys=p=>p.ys||[p.y], none=p=>ys(p).every(v=>v==null);
  let at=points.length-1, touch=false, drawn=0; while(at>0 && none(points[at])) at--;
  if(two && opts.legend){ const l=document.createElement("div"); l.className="gbleg"; opts.legend.forEach((t,i)=>{ const s=document.createElement("span"), k=document.createElement("i"); k.className=i?"s2":"s1"; s.append(k,t); l.appendChild(s); }); wrap.appendChild(l); }
  const pick=i=>{
    at=i; const p=points[i], svg=wrap.querySelector("svg"); if(svg) svg.querySelectorAll(".gbcol").forEach((g,j)=>g.classList.toggle("on", j===i));
    say.replaceChildren(p.tip); if(opts.onClick){ const b=document.createElement("button"); b.type="button"; b.className="linkish"; b.textContent=(opts.go||(q=>`${q.x} season`))(p); b.addEventListener("click",()=>opts.onClick(p)); say.append(" ", b); }
  };
  const draw=()=>{
    const W=Math.max(260, wrap.clientWidth||520), H=opts.height||190; drawn=W;
    const m={t:18, r:8, b:24, l:38}, pw=W-m.l-m.r, ph=H-m.t-m.b;
    const ups=points.map(p=>down ? ys(p)[0]||0 : ys(p).reduce((a,v)=>a+(v||0),0)), dns=points.map(p=>down ? ys(p)[1]||0 : 0);
    const maxU=Math.max(1, ...ups), maxD=Math.max(0, ...dns), raw=(maxU+maxD)/4, mag=Math.pow(10, Math.floor(Math.log10(raw)));
    const step=[1,2,2.5,5,10].map(k=>k*mag).find(s=>s>=raw)||mag*10, top=Math.ceil(maxU/step)*step, low=Math.ceil(maxD/step)*step;
    const y=v=>m.t+(top-v)/(top+low)*ph, band=pw/points.length, bw=Math.max(3, Math.min(26, band-2));
    const NS=SVGNS, svg=document.createElementNS(NS,"svg");
    svg.setAttribute("viewBox",`0 0 ${W} ${H}`); svg.setAttribute("width",W); svg.setAttribute("height",H); svg.setAttribute("tabindex","0");
    svg.setAttribute("role","img"); svg.setAttribute("aria-label", (opts.label||"")+". Left and right arrow keys go through the seasons.");
    const el=(tag, a, txt, to)=>{ const e=document.createElementNS(NS,tag); Object.entries(a).forEach(([k,v])=>e.setAttribute(k,v)); if(txt!=null) e.textContent=txt; (to||svg).appendChild(e); return e; };
    for(let v=-low; v<=top+1e-9; v+=step){ el("line",{x1:m.l, x2:W-m.r, y1:y(v), y2:y(v), class: Math.abs(v)<1e-9 ? "gbbase" : "gbgrid"}); el("text",{x:m.l-6, y:y(v)+3.5, class:"gbax", "text-anchor":"end"}, fmt(Math.abs(Math.round(v*100)/100))); }
    const every=Math.max(1, Math.ceil(points.length*34/pw));
    /* a column from one height to another, rounded at its far end */
    const bar=(g,cx,a,b,cls,round)=>{ const x0=cx-bw/2, y0=y(b), y1=y(a), up=y0<y1, r=round?Math.min(3, bw/2, Math.abs(y1-y0)):0, s=up?1:-1;
      el("path",{class:"gbbar "+cls, d:`M${x0},${y1}V${y0+s*r}Q${x0},${y0} ${x0+r},${y0}H${x0+bw-r}Q${x0+bw},${y0} ${x0+bw},${y0+s*r}V${y1}Z`},null,g); };
    points.forEach((p,i)=>{
      const cx=m.l+band*i+band/2, g=el("g",{class:"gbcol"}), v=ys(p);
      el("rect",{x:m.l+band*i, y:m.t-14, width:band, height:ph+14, class:"gbband"},null,g);
      if((points.length-1-i)%every===0) el("text",{x:cx, y:H-6, class:"gbax", "text-anchor":"middle"}, p.x, g);
      if(none(p)) el("text",{x:cx, y:y(0)-4, class:"gbnone", "text-anchor":"middle"}, "\u00b7", g);
      else if(!two){ if(v[0]>0) bar(g,cx,0,v[0],"s0",true); }
      else if(down){ if(v[0]>0) bar(g,cx,0,v[0],"s1",true); if(v[1]>0) bar(g,cx,0,-v[1],"s2",true); }
      else { if(v[0]>0) bar(g,cx,0,v[0],"s1",!v[1]); if(v[1]>0) bar(g,cx,v[0]||0,(v[0]||0)+v[1],"s2",true); }
      if(!none(p)){ const lx=Math.min(Math.max(cx, m.l+12), W-m.r-12); if(!down || v[0]!=null) el("text",{x:lx, y:y(ups[i])-5, class:"gbval", "text-anchor":"middle"}, fmt(ups[i]), g); if(down && v[1]!=null) el("text",{x:lx, y:Math.min(y(-v[1])+12, H-m.b+2), class:"gbval", "text-anchor":"middle"}, fmt(v[1]), g); }
      const hit=el("rect",{x:m.l+band*i, y:0, width:band, height:H, class:"gbhit"},null,g);
      hit.addEventListener("pointerdown",e=>{ touch=e.pointerType!=="mouse"; });
      hit.addEventListener("mouseenter",()=>pick(i));
      /* a finger reads the figure first; the line under the chart has the way on */
      hit.addEventListener("click",()=>{ pick(i); if(!touch && opts.onClick) opts.onClick(p); });
    });
    svg.addEventListener("keydown",e=>{ const d=e.key==="ArrowLeft"?-1:e.key==="ArrowRight"?1:0; if(d && points[at+d]){ e.preventDefault(); pick(at+d); } });
    wrap.querySelectorAll("svg").forEach(s=>s.remove()); wrap.insertBefore(svg, say); pick(at);
  };
  wrap.appendChild(say); requestAnimationFrame(draw);
  if(window.ResizeObserver) new ResizeObserver(()=>{ if(drawn && wrap.isConnected && Math.abs(wrap.clientWidth-drawn)>12) draw(); }).observe(wrap);
  return wrap;
}

function gameCard(title, node, note){
  const c=document.createElement("div"); c.className="gbcard";
  const h=document.createElement("h4"); h.textContent=title; c.appendChild(h);
  c.appendChild(node);
  if(note){ const p=document.createElement("p"); p.className="gbnote"; p.textContent=note; c.appendChild(p); }
  return c;
}

/* ---------- figures for every season, oldest first ---------- */
/* An entry is one player (one team in doubles) in one tournament, qualifying
   included. Players, entries and leavers come from the results; ranked players
   and newcomers from the ranking lists, as on the Seasons page. */
let GAME_CACHE=null;
function gameSeasons(disc){
  const key=[MATCHES.length, WEEKS.length, CALENDAR.length, REG.size, ALIAS.size].join("|");
  if(!GAME_CACHE || GAME_CACHE.key!==key) GAME_CACHE={key};
  if(GAME_CACHE[disc]) return GAME_CACHE[disc];
  const listed=seasonList(), seasons=listed.filter(begun).sort(), newest=seasons[seasons.length-1], open=newest && seasonState(newest, listed)!=="over";
  const ix=seasonIndex(), tl=tlIndex(), today=coverCutoff(), dbl=disc==="Doubles";
  const ends={}; tourWeeks(disc).forEach(w=>{ ends[w.season]=w; });
  const firstList=tourSeasons(disc).slice(-1)[0], fresh={}; seasonDebuts(disc).forEach(w=>{ fresh[w.season]=(fresh[w.season]||0)+1; });
  const gone={}; ix.lastOf(disc).forEach(s=>{ gone[s]=(gone[s]||0)+1; });
  const special=c=>allOnly(c.event) || /final|olymp/i.test(c.name||"");
  let before=null;
  const rows=seasons.map(s=>{
    const people=new Set(), pairs=new Set(), entry={atp:new Set(),ch:new Set(),team:new Set()}, held={atp:new Set(),ch:new Set(),team:new Set()}; let matches=0;
    (ix.by.get(s)||[]).forEach(m=>{ matches++; if(m.disc!==disc) return; const t=ix.typeOf(m); held[t].add(m.event);
      [m.winner,m.loser].forEach(raw=>{ const who=ix.sides(raw,disc); if(!who.length || isByeSide(raw)) return; who.forEach(([k])=>people.add(k));
        const unit=dbl ? ix.sides(raw,disc,true)[0][0] : who[0][0]; entry[t].add(m.event+"|"+unit); if(dbl) pairs.add(unit); }); });
    const cal=CALENDAR.filter(c=>String(c.season)===s), tour=cal.filter(c=>!c.challenger), ch=cal.filter(c=>c.challenger), end=ends[s];
    const has=c=>tl.has.has(c.event+"|"+s+"|Singles") || tl.has.has(c.event+"|"+s+"|Doubles"), bare=cal.filter(c=>c.date && c.date<=today && !has(c));
    const ran=new Set(cal.filter(c=>c.manager && !toCome(c)).map(c=>keyOf(c.manager))), run=cal.filter(c=>c.manager && !toCome(c)).length;
    const draws=tour.filter(c=>!special(c) && (c.draw||[])[0]>8).map(c=>c.draw[0]);
    const lands=new Set(), listed=new Set(); (end ? end.list||[] : []).forEach(r=>{ listed.add(keyOf(r.name)); const c=canonCountry(r.name)||r.country; if(c && /^[A-Z]{3}$/.test(c)) lands.add(c); });
    const live=s===newest && open, all=entry.atp.size+entry.ch.size+entry.team.size, stayed=before && people.size && !live ? [...before].filter(k=>people.has(k)).length : null;
    const row={season:s, live, players:people.size||null, pairs:pairs.size||null, entries:all||null, each:people.size ? Math.round((dbl?2:1)*all/people.size*10)/10 : null,
      perTour:held.atp.size ? Math.round(entry.atp.size/held.atp.size*10)/10 : null, perCh:held.ch.size ? Math.round(entry.ch.size/held.ch.size*10)/10 : null,
      ranked:end ? listed.size : null, countries:end ? lands.size : null, est:!!(end && end.est), fresh:s===firstList || !end ? null : fresh[s]||0,
      gone:s===newest || (open && s===seasons[seasons.length-2]) ? null : gone[s]||0, back:stayed==null ? null : Math.round(stayed/before.size*1000)/10,
      tour:tour.length, ch:ch.length, events:cal.length, managers:ran.size||null, runs:ran.size ? Math.round(run/ran.size*10)/10 : null,
      draw:draws.length ? Math.round(draws.reduce((a,b)=>a+b,0)/draws.length) : null, matches, bare:bare.length, bareCh:bare.length && bare.every(c=>c.challenger)};
    before=people.size ? people : null; return row;
  });
  return (GAME_CACHE[disc]=rows);
}
const gameN = v => v==null ? "\u2014" : Number(v).toLocaleString();

/* the headline figures: [label, figure, note] */
function gameTiles(rows, disc){
  const r=rows[rows.length-1], dbl=disc==="Doubles", so=r.live?"so far":"";
  /* where a season stands among all of them */
  const stands=(k, few, f)=>{ const l=rows.filter(x=>x[k]!=null && !x.live), show=f||gameN, max=l.reduce((a,x)=>x[k]>a[k]?x:a, l[0]), min=l.reduce((a,x)=>x[k]<a[k]?x:a, l[0]); if(!l.length || r[k]==null) return so;
    const top=`${show(max[k])} in ${max.season}`; return r.live ? `so far; most ${top}` : r===max ? `the ${few?"most":"highest"} yet` : r===min ? `the ${few||"lowest"} yet; most ${top}` : `most ${top}`; };
  return [["Players", gameN(r.players), stands("players","fewest")],
    ["Entries", gameN(r.entries), `${dbl?"teams":"players"} in tournaments; ${stands("entries","fewest")}`],
    ["Tournaments each", r.each==null?"\u2014":r.each.toFixed(1), stands("each","fewest",v=>v.toFixed(1))],
    ["Newcomers", gameN(r.fresh), "ranked for the first time; "+stands("fresh","fewest")],
    r.back==null ? null : ["Came back", Math.round(r.back)+"%", `of ${rows[rows.length-2].season}\u2019s players`],
    ["Managers", gameN(r.managers), `${gameN(r.events)} tournaments; ${stands("managers","fewest")}`]].filter(Boolean);
}

/* ---------- the page ---------- */
function renderGame(){
  if(!viewOn("v-game")) return;
  const mount=$("gameMount"); if(!mount) return;
  const u=GAME_UI, stay=u.atY===null || Math.abs(scrollY-u.atY)<3;
  recCss(); tabCss(); seasonCss(); gameCss(); mount.innerHTML="";
  const bar=rkEl("div","recbar"); bar.setAttribute("role","group"); bar.setAttribute("aria-label","Parts of The Game"); bar.style.marginTop="0"; let on1=null;
  GAME_PAGES.forEach(([k,label])=>{ const b=rkEl("button","",label); b.type="button"; b.setAttribute("aria-pressed",String(u.page===k)); if(u.page===k) on1=b; b.addEventListener("click",()=>gameGo({page:k})); bar.appendChild(b); });
  mount.appendChild(bar); bar.scrollLeft=on1.offsetLeft-bar.offsetLeft-(bar.clientWidth-on1.offsetWidth)/2;
  const top=rkEl("div","rectop"), tools=rkEl("div","ttools"), body=rkEl("div",""); top.style.margin="4px 0 14px"; mount.append(top, body);
  const page=(u.page==="coverage" ? renderCoverage : u.page==="rules" ? renderRules : u.page==="board" ? renderBoard : renderGameState)(body, top)||{};
  const link=rkEl("button","btn sm","Copy link"); link.type="button";
  link.addEventListener("click",()=>copyText(siteLink(gameHash())).then(()=>{ link.textContent="Copied"; },()=>{ link.textContent="Couldn\u2019t copy"; }).then(()=>setTimeout(()=>{ link.textContent="Copy link"; },1800)));
  tools.append(link);
  if(page.post) tools.append(mtfButton(page.post));
  if(page.pic) tools.append(pictureButton(page.pic));
  if(page.csv){ const b=rkEl("button","btn sm","Download CSV"); b.type="button"; b.addEventListener("click",page.csv); tools.append(b); }
  top.append(tools);
  if(!EDIT && location.hash.slice(1).split("/")[0]==="game"){ const h="#"+gameHash(); if(location.hash!==h) try{ history.replaceState(history.state,"",h); }catch(e){} }      // no extra step for the back button
  if(u.at && u.page==="rules"){ const c=$("rule-"+u.at); if(c){ c.classList.add("gbat"); if(stay) requestAnimationFrame(()=>{ if(!c.isConnected || u.atY===-9) return; c.scrollIntoView(); u.atY=scrollY; }); } }
}
const gameHead = (top, text) => { const h=rkEl("h3","sec",text); h.style.margin="0"; top.append(h); return h; };

/* ---------------- state of the game ---------------- */
function renderGameState(mount, top){
  const u=GAME_UI, dbl=u.disc==="Doubles", rows=gameSeasons(u.disc), what=u.disc.toLowerCase();
  const nav=rkEl("div","subnav"); ["Singles","Doubles"].forEach(d=>{ const b=rkEl("button","",d); b.type="button"; b.setAttribute("aria-pressed",String(d===u.disc)); b.addEventListener("click",()=>gameGo({disc:d})); nav.appendChild(b); }); top.append(nav);
  if(!rows.length){ mount.innerHTML=`<div class="empty"><strong>${LOADING?"Loading\u2026":"Nothing loaded yet"}</strong></div>`; return {}; }
  const last=rows[rows.length-1], tiles=gameTiles(rows,u.disc), old=rows.filter(r=>r.bare>=5), n=gameN;
  if(OLDER){ rkNote(mount,"Loading the older seasons\u2026"); return {}; }
  const h=rkEl("h3","sec",`${last.season}${last.live?" so far":""} in ${what}`); h.style.margin="0 0 10px"; mount.appendChild(h);
  rkTiles(mount, tiles).style.marginBottom="18px";
  const grid=rkEl("div","gbgrid2"), open=p=>showSeason(p.x, u.disc), so=r=>r.live?" so far":"";
  const card=(title,point,o,note)=>grid.appendChild(gameCard(title, seasonBars(rows.map(r=>({x:r.season, ...point(r)})), {label:title, onClick:open, ...o}), note));
  const short=old.length ? ` ${old.map(r=>`${r.season} is without ${r.bare} ${r.bareCh?"Challengers":"tournaments"} that aren\u2019t on the site.`).join(" ")}` : "";
  card("Players", r=>({y:r.players, tip:`${r.season}: ${n(r.players)} players${so(r)}${r.ranked==null?"":`, ${n(r.ranked)} ranked at the end`}.`}), {}, `Everybody who played a ${what} match that season.`);
  card("Entries", r=>({y:r.entries, tip:`${r.season}: ${n(r.entries)} entries${so(r)}${r.each?`, ${r.each.toFixed(1)} tournaments a player`:""}.`}), {}, `One for every tournament a ${dbl?"team":"player"} played in.${short}`);
  card("New and gone", r=>({ys:[r.fresh,r.gone], tip:`${r.season}: ${r.fresh==null?"":`${n(r.fresh)} new${so(r)}`}${r.fresh!=null&&r.gone!=null?", ":""}${r.gone==null?(r.fresh==null?"no figures":""):`${n(r.gone)} played for the last time`}.`}), {kind:"updown", legend:["Ranked for the first time","Last season with a match"]}, `Anybody who plays again leaves the lower bars, so the latest season has none yet.`);
  card("Came back", r=>({y:r.back, tip:r.back==null ? `${r.season}: no figure${r.live?" until the season is over":""}.` : `${r.season}: ${Math.round(r.back)}% of ${+r.season-1}\u2019s players played again.`}), {fmt:v=>Math.round(v)+"%"}, "The share of a season\u2019s players who also played the next one.");
  card("Tournaments", r=>({ys:[r.tour,r.ch], tip:`${r.season}: ${n(r.tour)} on the tour, ${n(r.ch)} Challengers and Futures.`}), {kind:"stack", legend:["Tour, team events included","Challengers and Futures"]}, "Every tournament on the game\u2019s calendar.");
  card("Managers", r=>({y:r.managers, tip:`${r.season}: ${n(r.managers)} managers, ${r.runs?r.runs.toFixed(1):"\u2014"} tournaments each.`}), {}, "People who ran at least one tournament.");
  mount.appendChild(grid);

  const sh=rkEl("h3","sec","Season by season"); mount.appendChild(sh);
  const num=(k,hd,f)=>({k,h:hd,cls:"num",render:r=>r[k]==null?'<span class="dim">\u2014</span>':(f||n)(r[k]),csv:r=>r[k]??""}), one=v=>v.toFixed(1);
  const cols=[{k:"season",h:"Season",cls:"mono",render:r=>seasonLink(r.season),csv:r=>r.season}, num("players","Players"), ...(dbl?[num("pairs","Teams")]:[]), num("ranked","Ranked"), num("fresh","New"), num("gone","Last season"), num("back","Came back",v=>Math.round(v)+"%"),
    num("entries","Entries"), num("each","Each",one), num("perTour","Per tour event",one), num("perCh","Per Challenger",one), num("tour","Tour events"), num("ch","Challengers"), num("managers","Managers"), num("countries","Countries"), ...(dbl?[]:[num("draw","Average draw")]), num("matches","Matches")];
  const t=tableOf(cols, rows.slice().reverse()); t.classList.add("ssnum"); mount.appendChild(t);
  mount.appendChild(rkEl("p","hint",`Ranked players, newcomers and countries come from the ${what} ranking lists, the rest from the results. Per tour event leaves out team events${dbl?"":"; the average draw leaves out the Finals and the Olympics too"}. Matches are singles and doubles together.`));
  const say=r=>`${r.season}: ${n(r.players)} players, ${n(r.entries)} entries, ${r.fresh==null?"":n(r.fresh)+" new, "}${n(r.events)} tournaments, ${n(r.managers)} managers`;
  return {post:()=>[[bb(`The state of Tennis Tipping: ${last.season} ${what}${last.live?", so far":""}`), ...tiles.map(([k,v,x])=>`${k}: ${v}${x?` (${x})`:""}`)].join("\n"), [bb("Season by season"), ...rows.slice().reverse().map(say)].join("\n"), siteLink(gameHash())].join("\n\n"),
    pic:()=>({title:`${last.season} in ${what}`, file:["state-of-the-game",last.season,what], make:()=>gamePicture(rows, tiles, last, what)}),
    csv:()=>downloadCsv(cols, rows.slice().reverse(), `state-of-the-game-${what}.csv`)};
}
/* the headline figures and four of the charts */
function gamePicture(rows, tiles, last, what){
  const wide=PIC.wide-2*PIC.pad, GAP=44, half=(wide-GAP)/2, TH=160, CH=330, th=Math.ceil(tiles.length/3)*TH;
  const bars=(c,x,y,title,get)=>{ const v=rows.map(get), max=Math.max(...v.map(a=>a||0),1), bw=half/rows.length, H=CH-104;
    picText(c, title.toUpperCase(), x, y+30, {font:PIC.head(30,600), max:half}); picLine(c, x, y+58+H, x+half, y+58+H, PIC.rule2);
    v.forEach((a,i)=>{ const now=i===rows.length-1, h=(a||0)/max*(H-34); c.fillStyle=now?PIC.ball:"#5E7684"; if(h>0) c.fillRect(x+i*bw+2, y+58+H-h, bw-4, h);
      const tw=picWidth(gameN(a),PIC.mono(21,600))/2, beside=now && i && tw>bw/2 ? Math.max(h, (v[i-1]||0)/max*(H-34)) : h; /* clear of the bar next to it */
      if(a!=null && (now || a===max)) picText(c, gameN(a), Math.min(Math.max(x+i*bw+bw/2, x+tw), x+half-tw), y+50+H-beside, {font:PIC.mono(21,600), color:now?PIC.ball:PIC.line, align:"center"});
      if((rows.length-1-i)%5===0) picText(c, rows[i].season, Math.min(x+i*bw+bw/2, x+half-24), y+58+H+28, {font:PIC.mono(19), color:PIC.slate, align:"center"}); }); };
  return picSheet({eyebrow:"The state of Tennis Tipping", title:`${last.season} in ${what}`, sub:last.live?"The season so far":"", height:th+20+2*CH,
    body:(c,x,y0)=>{ const w=(wide-2*28)/3; tiles.forEach(([k,v,note],i)=>{ const a=x+(i%3)*(w+28), b=y0+Math.floor(i/3)*TH; picText(c,k.toUpperCase(),a,b+18,{font:PIC.mono(20),color:PIC.slate,spacing:1.5,max:w}); picText(c,v,a,b+70,{font:PIC.head(56),max:w}); picWrap(note,PIC.sans(21),w,2).forEach((l,j)=>picText(c,l,a,b+98+j*27,{font:PIC.sans(21),color:PIC.slate})); });
      const y=y0+th+20; [["Players",r=>r.players],["Entries",r=>r.entries],["Newcomers",r=>r.fresh],["Managers",r=>r.managers]].forEach(([t,g],i)=>bars(c, x+(i%2)*(half+GAP), y+Math.floor(i/2)*CH, t, g)); }});
}

/* ---------------- what is missing ---------------- */
/* Tournaments count as played once their week is over: the latest start
   date counted is a week before today. */
const coverCutoff = () => shiftDay(todayISO(), -7);
/* Main-draw match counts by round, per event, season and discipline (byes
   included, as they fill a line of the draw). */
let COVER_CACHE=null;
function coverRounds(){
  if(COVER_CACHE && COVER_CACHE.key===MATCHES.length) return COVER_CACHE.map;
  const map=new Map();
  MATCHES.forEach(m=>{
    if(m.stage!=="Main") return;
    const k=m.event+"|"+m.season+"|"+m.disc;
    let r=map.get(k); if(!r){ r={}; map.set(k,r); }
    r[m.round]=(r[m.round]||0)+1;
  });
  COVER_CACHE={key:MATCHES.length, map};
  return map;
}
const COVER_LAB={1:"F",2:"SF",4:"QF",8:"R16",16:"R32",32:"R64",64:"R128",128:"R256"};
const COVER_SAY={F:"final",SF:"semifinals",QF:"quarterfinals"};

/* Gaps in a draw after its first round played: a round with fewer than half
   its matches. A first round that's short is usually byes, or a smaller draw
   than the calendar says, so it isn't counted. */
function drawGaps(rounds){
  const sizes=Object.keys(COVER_LAB).map(Number).filter(z=>rounds[COVER_LAB[z]]);
  if(!sizes.length) return [];
  const out=[];
  for(let z=Math.max(...sizes)/2; z>=1; z/=2){
    const k=COVER_LAB[z], v=rounds[k]||0;
    if(v<z/2) out.push((COVER_SAY[k]||k)+(v?` (${v} of ${z} there)`:""));
  }
  return out;
}

function missingFor(){
  const ix=tlIndex(), rounds=coverRounds(), today=coverCutoff(), special=c=>allOnly(c.event) || /final|olymp/i.test(c.name||""), out=[];
  CALENDAR.forEach(c=>{
    const s=String(c.season), d=c.draw||[]; if(c.date && c.date>today) return;
    const hasS=ix.has.has(c.event+"|"+s+"|Singles"), hasD=ix.has.has(c.event+"|"+s+"|Doubles"), what=[];
    if(!hasS && !hasD) what.push("No results");
    else{
      if(!hasS && d[0]) what.push("No singles");
      if(!hasD && d[2] && !special(c)) what.push("No doubles");
      if(!special(c)) ["Singles","Doubles"].forEach(disc=>{ const g=drawGaps(rounds.get(c.event+"|"+s+"|"+disc)||{}); if(g.length) what.push(`${disc}: no ${joinNames(g,9)}`); });
    }
    if(what.length) out.push({c, season:s, code:c.code||"", date:c.date||"", name:c.name||c.event, level:c.challenger ? "Challenger" : "Tour", what:what.join("; "), has:hasS||hasD});
  });
  return out.sort((a,b)=>b.season.localeCompare(a.season) || a.date.localeCompare(b.date) || a.code.localeCompare(b.code));
}

function renderCoverage(mount, top){
  gameHead(top,"What\u2019s missing");
  if(OLDER || LOADING){ rkNote(mount,"Loading the older seasons\u2026"); return {}; }
  const ix=tlIndex(), today=coverCutoff(), n=gameN, seasons=seasonList().filter(begun);
  const rows=seasons.map(s=>{ const cal=CALENDAR.filter(c=>String(c.season)===s && !(c.date && c.date>today)), has=c=>ix.has.has(c.event+"|"+s+"|Singles") || ix.has.has(c.event+"|"+s+"|Doubles"), of=ch=>{ const l=cal.filter(c=>!!c.challenger===ch); return [l.filter(has).length, l.length]; };
    const lists=t=>tourWeeks(t).filter(w=>w.season===s).length; return {season:s, tour:of(false), ch:of(true), matches:((seasonIndex().by.get(s))||[]).length, weeksS:lists("Singles"), weeksD:lists("Doubles"), awards:(AWARDS.find(a=>a.season===s)||{awards:[]}).awards.length}; });
  const sum=f=>rows.reduce((a,r)=>a+f(r),0), part=k=>{ const a=sum(r=>r[k][0]), b=sum(r=>r[k][1]); return [a===b ? n(a) : `${n(a)} of ${n(b)}`, a===b ? "every one played so far" : `${n(b-a)} without results`]; };
  rkTiles(mount, [["Matches on the site", n(sum(r=>r.matches)), seasons.length?`${seasons[seasons.length-1]}\u2013${seasons[0]}`:""], ["Tour events", ...part("tour")], ["Challengers", ...part("ch")], ["Ranking lists", n(sum(r=>r.weeksS+r.weeksD)), `${n(sum(r=>r.weeksS))} singles, ${n(sum(r=>r.weeksD))} doubles`]]);

  const list=missingFor(), by=new Map(); list.forEach(m=>{ if(!by.has(m.season)) by.set(m.season,[]); by.get(m.season).push(m); });
  const intro=rkEl("p","hint", list.length ? `${list.length} tournaments have something missing: no results, no singles or doubles, or a round left out.` : "Nothing is missing: every tournament played so far has its results."); intro.style.margin="16px 0 0"; mount.appendChild(intro);
  const name=m=>{ if(!m.has) return document.createTextNode(m.name); const b=rkEl("button","linkish",m.name); b.type="button"; b.addEventListener("click",()=>showEvent(m.c.event,m.season)); return b; };
  by.forEach((l,s)=>{
    const h=rkEl("h3","sec"); h.append(seasonLink(s)); mount.appendChild(h);
    const bare=l.filter(m=>m.what==="No results"), fold=bare.length>6, rest=fold ? l.filter(m=>!bare.includes(m)) : l;
    const line=m=>rkEl("div","gbmiss", rkEl("span","", name(m)), rkEl("span","mono",shortDay(m.date)), rkEl("span","dim",m.what));
    rest.forEach(m=>mount.appendChild(line(m)));
    if(fold){ const d=rkEl("details","gbfold"), kind=bare.every(m=>m.c.challenger)?"Challengers":"tournaments"; d.append(rkEl("summary","",`${bare.length} ${kind} with no results`)); bare.forEach(m=>d.append(rkEl("div","gbmiss", rkEl("span","",name(m)), rkEl("span","mono",shortDay(m.date)), rkEl("span","dim",m.code)))); mount.appendChild(d); }
  });

  const of=k=>r=>`${r[k][0]} of ${r[k][1]}`, cols=[{k:"season",h:"Season",cls:"mono",render:r=>seasonLink(r.season),csv:r=>r.season}, {k:"tour",h:"Tour events",cls:"num",render:of("tour"),csv:of("tour")}, {k:"ch",h:"Challengers",cls:"num",render:r=>r.ch[0]<r.ch[1]?`<span class="rkdn">${of("ch")(r)}</span>`:of("ch")(r),csv:of("ch")},
    {k:"matches",h:"Matches",cls:"num",render:r=>n(r.matches),csv:r=>r.matches}, {k:"weeksS",h:"Singles lists",cls:"num"}, {k:"weeksD",h:"Doubles lists",cls:"num"}, {k:"awards",h:"Awards",cls:"num",render:r=>r.awards||"\u2014",csv:r=>r.awards}];
  rankCss(); const d=rkEl("details","gbfold"), t=tableOf(cols,rows); t.classList.add("ssnum"); d.append(rkEl("summary","","What each season has on the site"), t); d.style.marginTop="26px"; mount.appendChild(d);
  return {post:list.length ? ()=>[[bb("Tennis Tipping results still missing"), "Can anybody post one of these draws?"].join("\n"), ...[...by].map(([s,l])=>[bb(s), ...l.map(m=>`${m.name}${m.date?` (${shortDay(m.date)})`:""}: ${m.what.charAt(0).toLowerCase()+m.what.slice(1)}`)].join("\n")), siteLink(gameHash())].join("\n\n") : null,
    csv:()=>downloadCsv([{k:"season",h:"Season"},{k:"code",h:"Week"},{k:"date",h:"Date"},{k:"name",h:"Tournament"},{k:"level",h:"Kind"},{k:"what",h:"Missing"}], list, "missing-results.csv")};
}

/* ---------------- the rules ---------------- */
/* a topic: {topic, text, items, ordered, table, after} */
function ruleCard(t, body){
  const slug=recSlug(t.topic), c=rkEl("div","gbcard gbrule"+(t.wide?" wide":"")), head=rkEl("div","rh"), at="game/rules/"+slug; c.id="rule-"+slug;
  const link=rkEl("button","","Link"); link.type="button"; link.title="Copy a link to this rule"; link.addEventListener("click",()=>copyText(siteLink(at)).then(()=>{ link.textContent="Copied"; },()=>{ link.textContent="Couldn\u2019t copy"; }).then(()=>setTimeout(()=>{ link.textContent="Link"; },1800)));
  head.append(rkEl("h4","",t.topic), link, mtfButton(()=>[ruleText(t), siteLink(at)].join("\n\n"),"Copy for MTF","")); c.append(head, ...body); return c;
}
function ruleText(t){
  const out=[bb(t.topic)], cols=(t.table&&t.table.columns)||[], none=v=>v===""||v==null; if(t.text) out.push(t.text);
  const lines=((t.table&&t.table.rows)||[]).map(r=>t.wide ? `${r[0]}: ${r.map((v,i)=>i && !none(v) ? `${cols[i]} ${v}` : "").filter(Boolean).join(" | ")}` : r.map((v,i)=>`${cols[i]}: ${v}`).join(" | "));
  if(t.wide) out.push(...lines); (t.items||[]).forEach((x,i)=>out.push((t.ordered?`${i+1}. `:"- ")+x)); if(!t.wide) out.push(...lines);
  if(t.after) out.push(t.after); return out.join("\n");
}
function renderRules(mount, top){
  gameHead(top,"The rules");
  if(!RULES || (!RULES.current.length && !RULES.history.length)){ rkNote(mount,"The rules and their history aren\u2019t on the site yet."); return {}; }
  if(RULES.note) rkNote(mount, RULES.note);
  const words={topic:"The abbreviations"}, para=t=>rkEl("p","",t);
  const jump=rkEl("div","gbjump"); [...RULES.current, ...(RULES.glossary.length?[words]:[]), ...(RULES.history.length?[{topic:"History"}]:[])].forEach(t=>{ const b=rkEl("button","linkish",t.topic); b.type="button"; b.addEventListener("click",()=>gameGo({page:"rules", at:recSlug(t.topic)})); jump.appendChild(b); }); mount.appendChild(jump);
  const g=rkEl("div","gbrules"); mount.appendChild(g);
  RULES.current.forEach(t=>{
    const l=document.createElement(t.ordered?"ol":"ul"); t.items.forEach(x=>l.appendChild(rkEl("li","",x)));
    g.appendChild(ruleCard(t, [...(t.text?[para(t.text)]:[]), ...(t.wide&&t.table?[rulesTable(t.table)]:[]), l, ...(!t.wide&&t.table?[rulesTable(t.table)]:[]), ...(t.after?[para(t.after)]:[])]));
  });
  if(RULES.glossary.length){ const dl=rkEl("dl","gbwords"); RULES.glossary.forEach(x=>dl.append(rkEl("dt","",x.term), rkEl("dd","",x.text)));
    g.appendChild(ruleCard({...words, items:RULES.glossary.map(x=>`${x.term}: ${x.text}`)}, [dl])); }
  if(RULES.history.length){
    const h=rkEl("h3","sec","History"); h.id="rule-history"; h.style.scrollMarginTop="60px"; mount.appendChild(h);
    const ol=rkEl("ol","gbhist");
    RULES.history.forEach(e=>{
      const body=rkEl("div",""); if(e.topic) body.appendChild(rkEl("span","gbtopic",e.topic)); body.appendChild(para(e.text)); if(e.table) body.appendChild(rulesTable(e.table));
      ol.appendChild(rkEl("li","", rkEl("span","gbwhen",e.date ? fmtDate(e.date) : (e.season||"")), body));
    });
    mount.appendChild(ol);
  }
  return {post:()=>[...RULES.current.map(ruleText), siteLink("game/rules")].join("\n\n")};
}

/* A table in rules.json: {"columns": [...], "rows": [[...], ...]}, e.g. a
   points table for an era. */
function rulesTable(t){
  const cols=(t.columns||[]).map((c,i)=>({k:"c"+i, h:String(c), cls:i ? "num" : ""}));
  const rows=(t.rows||[]).map(r=>Object.fromEntries((r||[]).map((v,i)=>["c"+i, v==null?"":String(v)])));
  return tableOf(cols, rows);
}

function fmtDate(d){
  const m=/^(\d{4})-(\d{2})-(\d{2})$/.exec(String(d));
  if(!m) return String(d);
  return `${+m[3]} ${STAFF_MONTHS[+m[2]-1]} ${m[1]}`;
}

/* ---------- the board and staff, read from staff.json ---------- */
/* Who has run the game: board members, the Manager's Thread and the
   rankings. staff.json is edited by hand; each term is {name, from, to}
   with "YYYY-MM" or "YYYY", and to "present" for someone still serving. */
let STAFF = null;

async function loadStaff(){
  try{
    const r = await fetch("staff.json", {cache:"no-cache"});
    if(!r.ok) return;
    const j = await r.json();
    STAFF = {
      note: typeof j.note==="string" ? j.note : "",
      groups: (Array.isArray(j.groups) ? j.groups : [])
        .filter(g=>g && g.group && Array.isArray(g.terms))
        .map(g=>({group:String(g.group), role:String(g.role||g.group),
          terms:g.terms.filter(t=>t && t.name && t.from).map(t=>({name:String(t.name), from:String(t.from), to:String(t.to||t.from)}))}))
    };
  }catch(e){ STAFF=null; }
  renderGame(); renderProfile(); renderManagerPage();
}

const STAFF_MONTHS=["January","February","March","April","May","June","July","August","September","October","November","December"];
/* months counted from January 2000; a year alone starts in January and ends in December */
function staffMonth(s, end){
  const m=/^(\d{4})(?:-(\d{2}))?$/.exec(String(s));
  if(!m) return null;
  return (+m[1]-2000)*12 + (m[2] ? +m[2]-1 : (end ? 11 : 0));
}
const staffNow = () => { const d=new Date(); return (d.getFullYear()-2000)*12 + d.getMonth(); };
function staffWhen(s){
  if(s==="present") return "present";
  const m=/^(\d{4})(?:-(\d{2}))?$/.exec(String(s));
  return !m ? String(s) : (m[2] ? STAFF_MONTHS[+m[2]-1]+" " : "")+m[1];
}
const staffYearsOnly = t => !/-/.test(t.from) && (t.to==="present" || !/-/.test(t.to));
/* {a, b, started}: first and last month of the term, the last one this month
   while it runs; started is false for a term that hasn't begun yet */
function staffSpan(t){
  const now=staffNow(), a=staffMonth(t.from, false);
  const b = t.to==="present" ? Math.max(now, a) : staffMonth(t.to, true);
  return {a, b, started:a<=now, current:a<=now && (t.to==="present" || b>=now)};
}
function staffLength(t){
  const s=staffSpan(t);
  if(s.a==null || s.b==null) return "";
  if(!s.started) return "starts "+staffWhen(t.from);
  if(staffYearsOnly(t)){
    const n=Math.floor(Math.min(s.b, staffNow())/12)-Math.floor(s.a/12)+1;
    return n+(n===1?" season":" seasons");
  }
  return monthsText(Math.min(s.b, staffNow())-s.a+1);
}
function monthsText(n){
  const y=Math.floor(n/12), m=n%12;
  return [y?y+(y===1?" yr":" yrs"):"", m?m+" mo":""].filter(Boolean).join(" ")||"0 mo";
}

/* every role a person has held, oldest first */
function staffTerms(name){
  if(!STAFF) return [];
  const k=keyOf(name), out=[];
  STAFF.groups.forEach(g=>g.terms.forEach(t=>{ if(keyOf(t.name)===k) out.push({...t, role:g.role, group:g.group}); }));
  return out.sort((x,y)=>staffMonth(x.from)-staffMonth(y.from));
}

/* a name that opens the player's page, on whichever side they have matches;
   a player who has since changed name shows as now, with the name of the time */
function staffName(nm){
  const n=canonName(nm), k=keyOf(nm), wrap=document.createElement("span"), disc=["Singles","Doubles"].find(d=>seasonIndex().lastOf(d).has(k));
  if(!disc) wrap.textContent=n;
  else {
    const b=document.createElement("button"); b.className="linkish"; b.textContent=n;
    b.addEventListener("click",()=>showPlayer(n, disc));
    wrap.appendChild(b);
  }
  if(rawKey(n)!==rawKey(nm)){ const a=document.createElement("span"); a.className="dim"; a.textContent=" (as "+nm+")"; wrap.appendChild(a); }
  return wrap;
}

/* one line a person: their terms in one role, first to serve first, and how
   long they add up to */
function staffPeople(g){
  const by=new Map(); g.terms.forEach(t=>{ const k=keyOf(t.name); if(!by.has(k)) by.set(k,{name:t.name, terms:[]}); by.get(k).terms.push({...t, ...staffSpan(t)}); });
  return [...by.values()].map(p=>{
    p.terms.sort((x,y)=>x.a-y.a); const now=staffNow(), run=p.terms.filter(t=>t.started), years=new Set(); let months=0;
    run.forEach(t=>{ const b=Math.min(t.b,now); months+=b-t.a+1; for(let y=Math.floor(t.a/12);y<=Math.floor(b/12);y++) years.add(y); });
    const yearly=p.terms.every(staffYearsOnly);
    return {...p, now:p.terms.some(t=>t.current), months, len:!run.length ? "" : yearly ? `${years.size} season${years.size===1?"":"s"}` : monthsText(months),
      when:p.terms.map(t=>!t.started ? `from ${staffWhen(t.from)}` : t.from===t.to ? staffWhen(t.from) : `${staffShort(t.from)}\u2013${t.to==="present"?"now":staffShort(t.to)}`).join(", ")};
  }).sort((x,y)=>x.terms[0].a-y.terms[0].a);
}
const staffShort = s => staffWhen(s).replace(/^(\w{3})\w*/, (m,a)=>/^\d/.test(m)?m:a);

function renderBoard(mount, top){
  gameHead(top,"Board & staff");
  if(!STAFF || !STAFF.groups.length){ rkNote(mount,"The board and staff aren\u2019t on the site yet."); return {}; }
  /* who holds each role now, and who is about to start */
  const names=l=>{ const s=rkEl("span",""); l.forEach((t,i)=>{ if(i) s.append(i===l.length-1?" and ":", "); s.append(staffName(t.name)); }); return s; };
  const dl=rkEl("dl","ssstory gbnow"); STAFF.groups.forEach(g=>{
    const now=g.terms.filter(t=>staffSpan(t).current), soon=g.terms.filter(t=>!staffSpan(t).started), dd=rkEl("dd","", now.length ? names(now) : "\u2014");
    if(soon.length) dd.append(rkEl("span","dim",` \u00b7 from ${staffWhen(soon[0].from)}: `), names(soon));
    dl.append(rkEl("dt","",g.group+" now"), dd); }); mount.appendChild(dl);

  /* the timeline, from the first term to the end of the latest year in the list */
  const spans=STAFF.groups.flatMap(g=>g.terms.map(staffSpan)).filter(s=>s.a!=null), lo=Math.floor(Math.min(...spans.map(s=>s.a))/12)*12, hi=Math.floor(Math.max(...spans.map(s=>s.b), staffNow())/12)*12+12;
  const pos=m=>(m-lo)/(hi-lo)*100, groups=STAFF.groups.map(g=>({...g, people:staffPeople(g)}));
  groups.forEach(g=>{
    mount.appendChild(rkEl("h3","sec",g.group));
    const box=rkEl("div","stline"), axis=rkEl("div","staxis"); for(let y=lo/12;y<hi/12;y+=4){ const s=rkEl("span","",String(2000+y)); s.style.left=pos(y*12)+"%"; axis.appendChild(s); }
    box.append(rkEl("div","strow sthead", rkEl("span",""), axis, rkEl("span",""), rkEl("span","")));
    g.people.forEach(p=>{ const tr=rkEl("div","sttrack"); p.terms.forEach(t=>{ const s=rkEl("span",!t.started?"soon":t.current?"now":""); s.style.left=pos(t.a)+"%"; s.style.width=Math.max(pos(!t.started && t.to==="present" ? hi : Math.min(t.b,hi-1)+1)-pos(t.a), .8)+"%"; s.title=`${staffWhen(t.from)} \u2013 ${staffWhen(t.to)}`; tr.appendChild(s); });
      const who=rkEl("span","stwho", staffName(p.name)); if(p.now) who.append(rkEl("span","stnow","now"));
      box.append(rkEl("div","strow", who, tr, rkEl("span","stlen",p.len), rkEl("span","stwhen",p.when))); });
    mount.appendChild(box);
  });
  const flat=groups.flatMap(g=>g.terms.map(t=>({role:g.group, name:canonName(t.name), from:staffWhen(t.from), to:staffWhen(t.to), len:staffLength(t)})));
  return {post:()=>[...groups.map(g=>[bb(g.group), ...g.people.map(p=>`${canonName(p.name)}: ${p.when}${p.len?` (${p.len})`:""}`)].join("\n")), siteLink(gameHash())].join("\n\n"),
    pic:()=>({title:"Board & staff", file:["board-and-staff"], make:()=>boardPicture(groups, lo, hi)}),
    csv:()=>downloadCsv([{k:"role",h:"Role"},{k:"name",h:"Name"},{k:"from",h:"From"},{k:"to",h:"To"},{k:"len",h:"Length"}], flat, "board-and-staff.csv")};
}
function boardPicture(groups, lo, hi){
  const wide=PIC.wide-2*PIC.pad, L=300, R=190, RH=46, HH=84, W=wide-L-R, x0=PIC.pad+L, at=m=>x0+(m-lo)/(hi-lo)*W;
  return picSheet({eyebrow:"Tennis Tipping", title:"Board & staff", sub:"The people who run the game", height:groups.reduce((h,g)=>h+HH+g.people.length*RH+14,0),
    body:(c,x,y0)=>{ let y=y0; groups.forEach(g=>{
      picText(c, g.group.toUpperCase(), x, y+40, {font:PIC.head(32,600), max:L+200}); for(let m=lo;m<hi;m+=48) picText(c, String(2000+m/12), at(m), y+66, {font:PIC.mono(19), color:PIC.slate}); picLine(c, x, y+76, x+wide, y+76, PIC.rule2); y+=HH;
      g.people.forEach(p=>{ picText(c, canonName(p.name), x, y+32, {font:PIC.sans(27), max:L-20, color:p.now?PIC.ball:PIC.line}); c.fillStyle=PIC.rule; c.fillRect(x0,y+18,W-12,10);
        p.terms.forEach(t=>{ c.fillStyle=t.current?PIC.ball:t.started?PIC.slate:PIC.ball2; c.fillRect(at(t.a), y+18, Math.max(6, at(!t.started && t.to==="present" ? hi : Math.min(t.b,hi-1)+1)-at(t.a)-(!t.started||t.b>=hi-1?12:2)), 10); });
        picText(c, p.len||`from ${2000+Math.floor(p.terms[0].a/12)}`, x+wide, y+32, {font:PIC.mono(21,400), color:PIC.slate, align:"right"}); y+=RH; }); y+=14; }); }});
}

/* the roles table on a player's or a manager's page */
function staffSection(mount, name){
  const list=staffTerms(name);
  if(!list.length) return;
  const h=document.createElement("h3"); h.className="sec"; h.textContent="Running the game";
  mount.appendChild(h);
  mount.appendChild(tableOf([
    {k:"role",h:"Role",render:r=>esc(r.role)+(rawKey(canonName(r.name))!==rawKey(r.name) ? ` <span class="dim">as ${esc(r.name)}</span>` : "")},
    {k:"from",h:"From",render:r=>esc(staffWhen(r.from))},
    {k:"to",h:"To",render:r=>esc(staffWhen(r.to))},
    {k:"len",h:"Length",cls:"mono"}
  ], list.map(t=>({...t, len:staffLength(t)}))));
}

/* the board card on a player's page: time on the board, all spells together */
function staffCard(name){
  const b=staffTerms(name).filter(t=>t.group==="Board members" && staffSpan(t).started);
  if(!b.length) return null;
  const now=staffNow();
  const months=b.reduce((n,t)=>{ const s=staffSpan(t); return n+Math.min(s.b,now)-s.a+1; },0);
  const cur=b.some(t=>staffSpan(t).current);
  return ["Board member", monthsText(months).replace(/ \d+ mo$/,"").replace(/^0 yrs$/,"") || monthsText(months),
    (cur ? "on the board now" : "until "+staffWhen(b[b.length-1].to)) + (b.length>1 ? ", "+b.length+" spells" : "")];
}

function gameCss(){
  if($("gameCss")) return;
  const st=document.createElement("style"); st.id="gameCss";
  st.textContent=`
.gbgrid2{display:grid;grid-template-columns:repeat(auto-fit,minmax(min(100%,420px),1fr));gap:18px;margin-top:6px}
.gbcard{background:var(--panel);border:1px solid var(--rule);padding:14px 16px 12px;min-width:0}
.gbcard h4{margin:0 0 6px;font-family:"Barlow Condensed",sans-serif;font-weight:600;font-size:17px;
  text-transform:uppercase;letter-spacing:.03em}
.gbnote{margin:6px 0 0;font-size:12px;color:var(--slate)}
.gbchart{position:relative;width:100%}
.gbchart svg{display:block;max-width:100%;height:auto;overflow:visible;outline:none}
.gbchart svg:focus-visible{outline:2px solid var(--ball);outline-offset:3px}
.gbgrid{stroke:var(--rule);stroke-width:1}
.gbbase{stroke:var(--rule-strong);stroke-width:1}
.gbax{fill:var(--slate);font-family:"IBM Plex Mono",monospace;font-size:10px}
.gbval{display:none;fill:var(--line);font-family:"IBM Plex Mono",monospace;font-size:11px;font-weight:600}
.gbnone{fill:var(--slate);font-size:16px}
.gbbar.s0,.gbbar.s2{fill:#5E7684}
.gbbar.s1{fill:var(--ball2)}
.gbband{fill:transparent}
.gbcol.on .gbband{fill:rgba(232,239,234,.07)}
.gbcol.on .gbbar.s0{fill:var(--ball)}
.gbcol.on .gbval{display:block}
.gbcol.on .gbax{fill:var(--ball)}
.gbhit{fill:transparent;cursor:pointer}
.gbsay{margin:8px 0 0;font-size:13px;line-height:1.45;min-height:19px}
.gbsay .linkish{color:var(--ball);white-space:nowrap}
.gbleg{display:flex;flex-wrap:wrap;gap:2px 16px;margin:0 0 4px;font-size:12px;color:var(--slate)}
.gbleg i{display:inline-block;width:10px;height:10px;border-radius:2px;margin-right:6px;background:var(--ball2)}
.gbleg i.s2{background:#5E7684}
.gbjump{display:flex;flex-wrap:wrap;gap:6px 18px;margin:0 0 16px;font-size:13px}
.gbrules{columns:2 400px;column-gap:18px}
.gbrule{scroll-margin-top:58px;break-inside:avoid;margin:0 0 18px}
.gbrule.wide{column-span:all;margin-top:18px}
@media(max-width:700px){.gbrule.wide th:first-child,.gbrule.wide td:first-child{position:sticky;left:0;background:var(--panel);white-space:normal;width:104px;min-width:104px;padding-left:0}
.gbrule.wide th,.gbrule.wide td{padding-left:7px;padding-right:7px}}
.gbrule.gbat{border-color:var(--ball)}
.gbrule .rh{display:flex;align-items:baseline;flex-wrap:wrap;gap:4px 14px;margin-bottom:8px}
.gbrule .rh h4{flex:1 1 auto;margin:0}
.gbrule .rh button{background:none;border:0;padding:3px 0;cursor:pointer;font-family:"IBM Plex Mono",monospace;font-size:9.5px;letter-spacing:.1em;text-transform:uppercase;color:var(--slate);white-space:nowrap}
.gbrule .rh button:hover{color:var(--ball)}
.gbrule p{margin:0 0 9px;line-height:1.5}
.gbrule ul,.gbrule ol{margin:0;padding-left:20px}
.gbrule ol{padding-left:24px}
.gbrule ol li::marker{color:var(--ball);font-family:"IBM Plex Mono",monospace;font-size:12px}
.gbrule li{margin:0 0 7px;line-height:1.5}
.gbrule .tablescroll{margin:10px 0 8px}
.gbrule thead th{position:static;background:transparent}
.gbwords{display:grid;grid-template-columns:max-content minmax(0,1fr);gap:7px 16px;margin:0;line-height:1.45}
.gbwords dt{font-family:"IBM Plex Mono",monospace;font-size:12.5px;color:var(--ball)}
.gbwords dd{margin:0}
.gbhist{list-style:none;margin:0;padding:0;border-left:2px solid var(--rule-strong)}
.gbhist li{display:grid;grid-template-columns:150px 1fr;gap:4px 18px;padding:10px 0 10px 16px;border-bottom:1px solid var(--rule)}
.gbhist p{margin:2px 0 0}
.gbwhen{font-family:"IBM Plex Mono",monospace;font-size:12.5px;color:var(--slate);padding-top:2px}
.gbtopic{font-family:"IBM Plex Mono",monospace;font-size:10px;letter-spacing:.12em;text-transform:uppercase;color:var(--ball)}
.gbmiss{display:grid;grid-template-columns:minmax(0,220px) 64px minmax(0,1fr);gap:4px 16px;padding:7px 0;border-bottom:1px solid var(--rule);line-height:1.4}
.gbmiss .mono{font-family:"IBM Plex Mono",monospace;font-size:12px;color:var(--slate);padding-top:1px}
.gbmiss .linkish{text-align:left}
.gbfold summary{cursor:pointer;padding:8px 0;width:max-content;max-width:100%}
.gbfold summary:hover{color:var(--ball)}
.gbnow{margin:0 0 4px}
.stnow{display:inline-block;margin-left:7px;font-family:"IBM Plex Mono",monospace;font-size:9.5px;letter-spacing:.1em;
  text-transform:uppercase;color:var(--ball)}
.strow{display:grid;grid-template-columns:200px minmax(0,1fr) 104px 230px;gap:4px 18px;align-items:center;padding:7px 0;border-bottom:1px solid var(--rule)}
.strow.sthead{padding:0 0 4px}
.staxis{position:relative;height:14px}
.staxis span{position:absolute;font-family:"IBM Plex Mono",monospace;font-size:10px;color:var(--slate)}
.sttrack{position:relative;height:9px;background:var(--rule);border-radius:4px}
.sttrack span{position:absolute;top:0;bottom:0;min-width:4px;background:var(--slate);border-radius:4px;box-sizing:border-box}
.sttrack span.now{background:var(--ball)}
.sttrack span.soon{background:transparent;border:1px dashed var(--ball)}
.stlen{font-family:"IBM Plex Mono",monospace;font-size:12px;white-space:nowrap}
.stwhen{font-size:12.5px;color:var(--slate);line-height:1.4}
@media (max-width:760px){
  .gbhist li{grid-template-columns:1fr}
  .strow{grid-template-columns:minmax(0,1fr) auto;gap:5px 12px;padding:9px 0}
  .strow .sttrack,.strow .staxis{grid-column:1/-1;grid-row:2} .strow .stwhen{grid-column:1/-1;grid-row:3}
  .sthead .staxis{grid-row:1} .sthead span:empty{display:none}
  .gbmiss{grid-template-columns:minmax(0,1fr) auto} .gbmiss .dim{grid-column:1/-1}
}`;
  document.head.appendChild(st);
}

/* ==================================================================
   RECORDS
   The arguments people actually have in the threads. Four pages:
   singles, doubles players, doubles teams, and singles and doubles
   together, each shown a section at a time.
   Every figure comes from one pass over the matches in playing order,
   and the result is kept until the data changes. The pass stops where the
   newest season begins to note how the tables stood, which is what the
   "new this season" marks and the Highlights compare with.
   ================================================================== */
/* at: the section or table on show, "" for the Highlights */
const REC_UI = {tab:"Singles", level:"atp", at:"", focus:false, open:new Set()};
let REC_CACHE = null;
function invalidateRecords(){ REC_CACHE=null; H2H_IX=null; M_IX=null; S_IX=null; CAL_MEMO=null; RK_IX={}; GAME_CACHE=null; }

const REC_SLAMS = {"Australian Open":"ao", "Roland Garros":"rg", "Wimbledon":"wim", "U.S. Open":"uso"};
const REC_MASTERS = new Set(["Indian Wells","Miami","Monte Carlo","Rome","Madrid","Hamburg",
  "Montreal","Toronto","Cincinnati","Shanghai","Paris"]);
/* Hamburg was a Masters until 2008, and Shanghai has been one since 2009. */
function recMastersName(event, season){
  if(!REC_MASTERS.has(event)) return false;
  const y=parseInt(season,10);
  if(event==="Hamburg")  return y<=2008;
  if(event==="Shanghai") return y>=2009;
  return true;
}

const recPct  = (w,l) => (w+l) ? Math.round(w/(w+l)*100)+"%" : "";
const recSpan = (a,b) => (!a && !b) ? "" : (a===b || !b) ? String(a) : `${a}–${b}`;
const recEv   = m => m ? `${m.event} ${m.season}` : "";
const REC_ORDER = new Intl.Collator();
const recName = (a,b) => REC_ORDER.compare(String(a.name).toLowerCase(), String(b.name).toLowerCase());
/* The first n rows, level ones by name. Names are only compared among the rows
   that can still make the cut. */
function recTop(rows, cmp, n){
  n=n||25;
  let s=rows.slice().sort(cmp);
  if(s.length>n){ const edge=s[n-1]; s=s.filter((r,i)=>i<n || cmp(r,edge)===0); }
  return s.sort((a,b)=>cmp(a,b) || recName(a,b)).slice(0,n);
}

/* Everything the three pages share: which seasons are loaded, what each
   tournament is, and the matches of each discipline in playing order. */
/* Level "all" counts every match; "atp" only tour-level events (everything
   the calendar doesn't mark as a Challenger, team events left out, as on the
   Players tab); "ch" only Challenger events — whatever the calendar marks as
   one, so Futures, ITF and the Challenger and NextGen Finals too. */
function recContext(level){
  const yrs=loadedYears(), gap=seasonGap;

  const cal=new Map();
  CALENDAR.forEach(c=>{
    const k=c.event+"|"+(c.season||"");
    if(!cal.has(k)) cal.set(k,[]);
    cal.get(k).push(c);
  });
  const flags=new Map();
  const flagsOf=eid=>{
    let f=flags.get(eid);
    if(!f){
      const rows=cal.get(eid)||[];
      f={yef:rows.some(c=>c.name==="ATP Finals"),
         /* a round robin filed as qualifying: no one "qualifies" from it */
         rr:rows.some(c=>/Finals$/i.test(c.name||"")),
         tour:rows.some(c=>!c.challenger), ch:rows.some(c=>c.challenger)};
      flags.set(eid,f);
    }
    return f;
  };

  /* Which final is the Masters final. A Challenger sometimes shares the
     Masters' name and season (Rome, Madrid, Shanghai), so one name can hold
     two finals. The Masters is the bigger draw, so its finalists are the ones
     who also have a line in the round the Challenger doesn't have. */
  const fin=new Map(), first=new Map(), wins=new Map();
  for(const m of MATCHES){
    if(m.stage!=="Main" || !recMastersName(m.event, m.season)) continue;
    const k=m.event+"|"+m.season+"|"+m.disc;
    const big = m.disc==="Doubles" ? (m.round==="R64"||m.round==="R32")
                                   : (m.round==="R128"||m.round==="R64");
    if(big){
      let s=first.get(k); if(!s){ s=new Set(); first.set(k,s); }
      s.add(idOf(m.winner,m.disc)); s.add(idOf(m.loser,m.disc));
    }
    if(m.isBye) continue;
    const wk=k+"|"+idOf(m.winner,m.disc);
    wins.set(wk,(wins.get(wk)||0)+1);
    if(m.round==="F"){ if(!fin.has(k)) fin.set(k,[]); fin.get(k).push(m); }
  }
  const masters=new Set();
  fin.forEach((list,k)=>{
    const p=k.split("|");
    if(!flagsOf(p[0]+"|"+p[1]).tour) return;
    if(list.length===1){ masters.add(list[0]); return; }
    const s=first.get(k)||new Set();
    const pass=list.filter(m=>s.has(idOf(m.winner,m.disc)) && s.has(idOf(m.loser,m.disc)));
    if(!pass.length) return;
    const w=m=>wins.get(k+"|"+idOf(m.winner,m.disc))||0;
    pass.sort((x,y)=>w(y)-w(x));
    masters.add(pass[0]);
  });

  const tierOf=m=>{
    if(REC_SLAMS[m.event]) return "gs";
    if(flagsOf(m.event+"|"+m.season).yef) return "yef";
    if(masters.has(m)) return "ms";
    return "";
  };

  /* A tour-level title: a Grand Slam, the Finals, a Masters, or a tournament
     whose name isn't shared with a Challenger that season. */
  const tourLevel=m=>{
    if(REC_SLAMS[m.event] || masters.has(m)) return true;
    const f=flagsOf(m.event+"|"+m.season);
    return f.tour && !f.ch;
  };

  /* A player's singles rank in the week of the tournament, as stored on the
     match row. Rows from 2024 on took it from the draw; the 2007 to 2018 rows
     were filled from the ranking lists (the latest list dated on or before the
     Monday nearest the tournament's calendar date, and no more than ten weeks
     older; January 2007 uses the real list of 4 December 2006). Reading the row keeps these records in step with the
     Players tab, which counts the same figures. */
  const rankOf=(m, which)=>{
    const v=m[which+"Rank"];
    return (v!=="" && v!=null && Number(v)>0) ? Number(v) : null;
  };

  const orders={};
  const inLevel=m=> level==="ch" ? (!allOnly(m.event) && flagsOf(m.event+"|"+m.season).ch)
    : level==="atp" ? (!allOnly(m.event) && !flagsOf(m.event+"|"+m.season).ch)
    : true;
  const order=disc=>orders[disc] || (orders[disc]=inOrder(MATCHES.filter(m=>m.disc===disc && !m.isBye && inLevel(m))));
  const sorted=[...yrs].sort((a,b)=>a-b);
  return {yrs, years:sorted, maxYr:sorted.length?sorted[sorted.length-1]:null, gap, flagsOf, tierOf, tourLevel, rankOf, order,
    whole:msAllLoaded(), level:level||"all"};
}

/* One pass over a discipline. "solo" counts singles players, "team" doubles
   pairs and "member" each doubles player whoever the partner was. */
function recBuild(ctx, disc, mode){
  const U=new Map(), P=new Map(), upsets=[], rankedTitles=[];
  const sides = mode==="solo" ? n=>[[keyOf(n), n]]
    : mode==="team" ? n=>[[teamKeyOf(n), n]]
    : n=>String(n).split("/").map(p=>p.trim()).filter(p=>p && !isByeName(p)).map(p=>[keyOf(p), p]);
  const unit=(key,raw)=>{
    let u=U.get(key);
    if(!u){
      u={key, name: mode==="team" ? canonTeam(raw) : canonName(raw),
        w:0,l:0,aw:0,al:0,qw:0,ql:0,qualified:0,titles:0,finals:0,
        gs:0,yef:0,ms:0,ao:0,rg:0,wim:0,uso:0,gsW:0,gsL:0,tH:0,tCL:0,tG:0,tIH:0,
        events:new Set(), seasons:new Map(), evTitles:new Map(), titleIds:new Set(),
        entries:[], run:0, runFrom:null, best:null, lastYr:null, lastM:null,
        lrun:0, lFrom:null, worst:null, qTitles:[], llTitles:[], no1W:0, no1Last:null, t10w:0, t10l:0,
        evRun:new Map(), partners:new Map(), firstTitle:null, lastTitle:null};
      U.set(key,u);
    }
    return u;
  };
  const out=()=>({units:[...U.values()], byKey:U, pairs:[...P.values()], upsets, rankedTitles, mode, disc});
  const then={}; let at=null;

  for(const m of ctx.order(disc)){
    const yr=parseInt(m.season,10);
    if(yr!==at && ctx.whole){                         // a new season: note how things stood
      at=yr;
      if(yr===ctx.maxYr-1) then.s1=recCounts(U);
      if(yr===ctx.maxYr){
        then.s0=recCounts(U);
        then.was=recPlaces(Object.values(recTables(out(), ctx)));
        if(mode!=="team"){ then.lite=new Map(); U.forEach((u,k)=>then.lite.set(k, {name:u.name, titles:u.titles, w:u.w, gs:u.gs, yef:u.yef, ms:u.ms,
          events:new Set(u.events), titleIds:new Set(u.titleIds), seasons:new Map([...u.seasons].map(([y,s])=>[y,{titles:s.titles}]))})); }
      }
    }
    const team=isTeamEvent(m.event), eid=m.event+"|"+m.season;
    /* the round robins at the year-end Finals and the team events are filed as
       qualifying, but they are main-draw matches, as on the Players tab */
    const main=m.stage==="Main" || team || ctx.flagsOf(eid).rr;
    const tf=main && titleFinal(m);
    const tier=tf ? ctx.tierOf(m) : "";
    const surf=tf ? surfaceOf(m) : "";
    const slam=REC_SLAMS[m.event];
    const ws=sides(m.winner), ls=sides(m.loser);

    const touch=(pair, won, mates)=>{
      const u=unit(pair[0], mode==="team" ? m[won?"winner":"loser"] : pair[1]);
      if(ctx.gap(u.lastYr, yr)){ u.run=0; u.runFrom=null; u.lrun=0; }
      if(!isNaN(yr)) u.lastYr=yr;
      u.lastM=m;
      won ? u.aw++ : u.al++;
      let s=u.seasons.get(m.season);
      if(!s){ s={season:m.season, w:0, l:0, titles:0, finals:0}; u.seasons.set(m.season,s); }
      u.events.add(eid);

      if(main){
        if(won){ u.w++; s.w++; } else { u.l++; s.l++; }
        if(slam){ won ? u.gsW++ : u.gsL++; }
      } else {
        won ? u.qw++ : u.ql++;
        if(won && m.round==="QFR") u.qualified++;
      }

      if(tf){
        u.finals++; s.finals++;
        if(won){
          u.titles++; s.titles++; u.titleIds.add(eid);
          if(tier) u[tier]++;
          if(slam) u[slam]++;
          if(surf && u["t"+surf]!==undefined) u["t"+surf]++;
          let et=u.evTitles.get(m.event);
          if(!et){ et={event:m.event, n:0, seasons:[]}; u.evTitles.set(m.event,et); }
          et.n++; et.seasons.push(m.season);
          if(!u.firstTitle) u.firstTitle=m;
          u.lastTitle=m;
        }
      }

      /* winning and losing runs: every match counts, qualifying included */
      if(won){
        u.lrun=0;
        if(!u.run) u.runFrom=m;
        u.run++;
        if(!u.best || u.run>u.best.n) u.best={n:u.run, from:u.runFrom, to:m};
      } else {
        u.run=0;
        if(!u.lrun) u.lFrom=m;
        u.lrun++;
        if(!u.worst || u.lrun>u.worst.n) u.worst={n:u.lrun, from:u.lFrom, to:m};
      }

      /* unbeaten at one tournament, main draw only */
      if(main && !team){
        let er=u.evRun.get(m.event);
        if(!er){ er={run:0, from:"", best:0, bFrom:"", bTo:"", lastYr:null}; u.evRun.set(m.event,er); }
        if(ctx.gap(er.lastYr, yr)) er.run=0;
        if(!isNaN(yr)) er.lastYr=yr;
        if(won){
          if(!er.run) er.from=m.season;
          er.run++;
          if(er.run>er.best){ er.best=er.run; er.bFrom=er.from; er.bTo=m.season; }
        } else er.run=0;
      }

      /* the tournaments entered, in order, for runs of titles and finals */
      if(!team){
        let e=u.entries[u.entries.length-1];
        if(!e || e.id!==eid){ e={id:eid, event:m.event, season:m.season, yr, title:false, final:false, q:false, ll:false}; u.entries.push(e); }
        /* came through qualifying, or in as a lucky loser: the tag can sit on
           any main-draw line, not always the final's */
        if(main){
          const sd=won ? m.winnerSeed : m.loserSeed;
          if(isQ(sd)) e.q=true; else if(isLL(sd)) e.ll=true;
        }
        if(tf){
          e.final=true;
          if(won){ e.title=true; if(e.q) u.qTitles.push(m); else if(e.ll) u.llTitles.push(m); }
        }
      }

      if(mode==="member"){
        mates.forEach(mt=>{
          if(mt[0]===pair[0]) return;
          let p=u.partners.get(mt[0]);
          if(!p){ p={key:mt[0], name:canonName(mt[1]), n:0, w:0, titles:0}; u.partners.set(mt[0],p); }
          p.n++; if(won) p.w++; if(tf && won) p.titles++;
        });
      }
    };
    ws.forEach(p=>touch(p,true,ws));
    ls.forEach(p=>touch(p,false,ls));

    /* records that need each player's rank at the time: singles main draws */
    if(mode==="solo" && main){
      const wr=ctx.rankOf(m,"winner"), lr=ctx.rankOf(m,"loser");
      const W=U.get(ws[0][0]), L=U.get(ls[0][0]);
      if(lr===1){ W.no1W++; W.no1Last=m; }
      if(lr && lr<=10){ W.t10w++; if(wr && wr>lr) upsets.push({m, wr, lr, w:W.name, l:L.name}); }
      if(wr && wr<=10) L.t10l++;
      if(tf && wr && (ctx.level==="ch" || ctx.tourLevel(m))) rankedTitles.push({m, wr, w:W.name});
    }

    if(mode!=="member" && ws.length && ls.length){
      const a=ws[0][0], b=ls[0][0];
      if(a!==b){
        const lo=a<b?a:b, hi=a<b?b:a, pk=lo+"||"+hi;
        let p=P.get(pk);
        if(!p){ p={a:lo, b:hi, aw:0, bw:0, n:0, finals:0, first:m.season, last:m.season}; P.set(pk,p); }
        p.n++; (a===lo) ? p.aw++ : p.bw++;
        if(tf) p.finals++;
        p.last=m.season;
      }
    }
  }
  return Object.assign(out(), then);
}

/* The longest stretch of consecutive entries that pass a test. */
function recRun(ctx, entries, test){
  let run=0, from=null, best=null, prev=null;
  entries.forEach(e=>{
    if(ctx.gap(prev, e.yr)) run=0;
    if(!isNaN(e.yr)) prev=e.yr;
    if(test(e)){
      if(!run) from=e;
      run++;
      if(!best || run>best.n) best={n:run, from, to:e};
    } else run=0;
  });
  return best;
}

function recData(){
  const level=["ch","atp"].includes(REC_UI.level) ? REC_UI.level : "all";
  const key=[MATCHES.length, WEEKS.length, REG.size, ALIAS.size, CALENDAR.length].join("|");
  if(!REC_CACHE || REC_CACHE.key!==key) REC_CACHE={key, levels:{}};
  if(REC_CACHE.levels[level]) return REC_CACHE.levels[level];
  const ctx=recContext(level);
  const made={}, pages={};
  const get=(name, disc, mode)=>made[name] || (made[name]=recBuild(ctx, disc, mode));
  const R={key, ctx, page:tab=>pages[tab] || (pages[tab]=recPage(R, tab)),
    solo:()=>get("solo","Singles","solo"),
    team:()=>get("team","Doubles","team"),
    member:()=>get("member","Doubles","member"),
    rank:tour=>made["rank"+tour] || (made["rank"+tour]=tourWeeks(tour).length>1 ? recordRows(tour) : null)};
  return (REC_CACHE.levels[level]=R);
}

/* ---------------- the tables ---------------- */
/* Every table for one set of players or teams. Rows are sorted and cut to the
   top 25; the card shows ten and opens to the rest. */
function recTables(D, ctx){
  const mode=D.mode, disc=D.disc, U=D.units;
  const who = mode==="team"
    ? {k:"name",h:"Team",render:r=>nameLinks(r.name,"Doubles"),csv:r=>r.name}
    : {k:"name",h:"Player",render:r=>nameLinks(r.name,disc),csv:r=>r.name};
  const num=(k,h)=>({k,h,cls:"num"});
  const mono=(k,h)=>({k,h,cls:"mono"});
  const evCol={k:"event",h:"Tournament",render:r=>{
    const b=document.createElement("button"); b.className="linkish"; b.textContent=r.event;
    b.addEventListener("click",()=>showEvent(r.event, r.evSeason||"")); return b;}, csv:r=>r.event};
  const top=recTop, T={};
  const noun = mode==="team" ? "team" : "player";

  /* ---- titles ---- */
  const champs=U.filter(u=>u.titles>0);
  T.titles={title:"Most titles", by:["titles"],
    cols:[who, num("titles","Titles"), num("lost","Runner-up")]
      .concat(mode==="member" ? [num("mates","Won with")] : [])
      .concat([mono("first","First"), {k:"latest",h:"Latest"}]),
    hint: mode==="member" ? "Won with: how many different partners the titles came with." : "",
    rows:top(champs.map(u=>({name:u.name, titles:u.titles, lost:u.finals-u.titles,
      mates:[...u.partners.values()].filter(p=>p.titles>0).length,
      first:u.firstTitle.season, latest:recEv(u.lastTitle)})), (a,b)=>b.titles-a.titles || a.lost-b.lost)};

  T.big={title:"Most big titles", by:["total","gs"],
    hint:"Grand Slams, the year-end Finals and the Masters events.",
    cols:[who, num("total","Total"), num("gs","Grand Slams"), num("yef","Finals"), num("ms","Masters")],
    rows:top(U.filter(u=>u.gs+u.yef+u.ms>0).map(u=>({name:u.name, total:u.gs+u.yef+u.ms, gs:u.gs, yef:u.yef, ms:u.ms})),
      (a,b)=>b.total-a.total || b.gs-a.gs || b.yef-a.yef)};

  T.slams={title:"Grand Slam titles", by:["gs"],
    cols:[who, num("gs","Titles"), num("ao","Australian Open"), num("rg","Roland Garros"),
      num("wim","Wimbledon"), num("uso","U.S. Open")],
    rows:top(U.filter(u=>u.gs>0).map(u=>({name:u.name, gs:u.gs, ao:u.ao, rg:u.rg, wim:u.wim, uso:u.uso})),
      (a,b)=>b.gs-a.gs)};

  T.finals={title:"Most finals", by:["finals"],
    cols:[who, num("finals","Finals"), num("titles","Won"), num("lost","Lost"), num("rate","Won %")],
    rows:top(U.filter(u=>u.finals>0).map(u=>({name:u.name, finals:u.finals, titles:u.titles,
      lost:u.finals-u.titles, rate:recPct(u.titles, u.finals-u.titles)})), (a,b)=>b.finals-a.finals || b.titles-a.titles)};

  T.noTitle={title:"Most finals without a title", by:["finals"],
    cols:[who, num("finals","Finals"), mono("span","Seasons")],
    rows:top(U.filter(u=>u.finals>0 && !u.titles).map(u=>{
      const ss=[...u.seasons.values()].filter(s=>s.finals).map(s=>s.season).sort();
      return {name:u.name, finals:u.finals, span:recSpan(ss[0], ss[ss.length-1])}; }),
      (a,b)=>b.finals-a.finals).filter(r=>r.finals>1)};

  const atOne=[];
  champs.forEach(u=>u.evTitles.forEach(et=>{ if(et.n>1) atOne.push({name:u.name, event:et.event, n:et.n,
    evSeason:et.seasons[et.seasons.length-1], when:et.seasons.join(", ")}); }));
  T.atOne={title:"Most titles at one tournament", by:["n"],
    cols:[who, evCol, num("n","Titles"), mono("when","Seasons")],
    rows:top(atOne, (a,b)=>b.n-a.n)};

  T.different={title:"Most different tournaments won", by:["n"],
    cols:[who, num("n","Tournaments"), num("titles","Titles")],
    rows:top(champs.map(u=>({name:u.name, n:u.evTitles.size, titles:u.titles})), (a,b)=>b.n-a.n || b.titles-a.titles)};

  /* titles from qualifying, or as a lucky loser */
  const tagged=(key)=>top(U.filter(u=>u[key].length).map(u=>({name:u.name, n:u[key].length,
    list:u[key].slice(-3).reverse().map(recEv).join(", ")+(u[key].length>3?"\u2026":"")})), (a,b)=>b.n-a.n);
  T.qTitles={title:"Most titles as a qualifier", by:["n"], hint:"Champions with a Q beside their name in the draw. The 2006 draws rarely marked qualifiers.",
    cols:[who, num("n","Titles"), {k:"list",h:"Most recent"}], rows:tagged("qTitles")};
  T.llTitles={title:"Titles as a lucky loser", by:["n"], hint:"Champions with an LL beside their name in the draw.",
    cols:[who, num("n","Titles"), {k:"list",h:"Most recent"}], rows:tagged("llTitles")};

  /* five leaders on each surface, side by side */
  const cell=k=>({k, h:SURFACE_NAME[k], render:r=>{
    const c=r[k]; if(!c) return "—";
    const w=nameLinks(c.name, disc);
    const n=document.createElement("span"); n.className="recn"; n.textContent=c.n;
    w.appendChild(n); return w; }, csv:r=>r[k] ? `${r[k].name} (${r[k].n})` : ""});
  const lead={};
  SURFACES.forEach(s=>{ lead[s]=top(U.filter(u=>u["t"+s]>0).map(u=>({name:u.name, n:u["t"+s]})), (a,b)=>b.n-a.n, 5); });
  const surfRows=[];
  for(let i=0;i<5;i++){
    if(!SURFACES.some(s=>lead[s][i])) break;
    const r={pos:i+1}; SURFACES.forEach(s=>{ r[s]=lead[s][i]||null; }); surfRows.push(r);
  }
  T.surface={title:"Most titles on each surface", norank:true, fixed:true,
    cols:[{k:"pos",h:"#",cls:"num rk"}].concat(SURFACES.map(cell)), rows:surfRows};

  /* titles by country, as the site has the champion's: a pair's title counts
     once for each country in it */
  if(mode!=="team"){
    const byC=new Map();
    champs.forEach(u=>{
      const c=canonCountry(u.name); if(!c) return;
      if(!byC.has(c)) byC.set(c,{country:c, ids:new Set(), players:[]});
      const e=byC.get(c); e.players.push(u); u.titleIds.forEach(x=>e.ids.add(x));
    });
    T.countries={title:"Titles by country", by:["titles"],
      hint: mode==="member" ? "A pair\u2019s title counts once for each country in the pair." : "",
      cols:[{k:"country",h:"Country",cls:"ctry"}, num("titles","Titles"), num("n","Champions"),
        {k:"name",h:"Most titles",render:r=>{ const w=nameLinks(r.name,disc);
          const n=document.createElement("span"); n.className="recn"; n.textContent=r.best; w.appendChild(n); return w; },
          csv:r=>`${r.name} (${r.best})`}],
      rows:[...byC.values()].map(e=>{ const p=e.players.slice().sort((x,y)=>y.titles-x.titles || recName(x,y))[0];
        return {country:e.country, titles:e.ids.size, n:e.players.length, name:p.name, best:p.titles}; })
        .sort((x,y)=>y.titles-x.titles || x.country.localeCompare(y.country)).slice(0,25)};
  }

  /* ---- partners ---- */
  if(mode==="member"){
    const mate=(k,h)=>({k,h,render:r=>{ if(!r[k]) return "\u2014";
      const w=nameLinks(r[k],"Doubles");
      const n=document.createElement("span"); n.className="recn"; n.textContent=r[k+"N"]; w.appendChild(n); return w; },
      csv:r=>r[k] ? `${r[k]} (${r[k+"N"]})` : ""});
    const best=(ps,k)=>ps.reduce((b,p)=>!b || p[k]>b[k] || (p[k]===b[k] && recName(p,b)<0) ? p : b, null);
    T.partners={title:"Most partners", by:["partners"],
      hint:"Different players partnered in at least one match.",
      cols:[who, num("partners","Partners"), num("matches","Matches"), mate("often","Most often with")],
      rows:top(U.filter(u=>u.partners.size>1).map(u=>({u, name:u.name, partners:u.partners.size, matches:u.aw+u.al})),
        (a,b)=>b.partners-a.partners || b.matches-a.matches)
        .map(({u,...r})=>{ const p=best([...u.partners.values()],"n"); return {...r, often:p.name, oftenN:p.n}; })};
    T.wonWith={title:"Most titles with different partners", by:["wonWith"],
      hint:"How many different partners a player has won a title with.",
      cols:[who, num("wonWith","Partners won with"), num("titles","Titles"), mate("best","Most titles with")],
      rows:top(champs.map(u=>({u, name:u.name, wonWith:[...u.partners.values()].filter(p=>p.titles>0).length, titles:u.titles})).filter(r=>r.wonWith>1),
        (a,b)=>b.wonWith-a.wonWith || b.titles-a.titles)
        .map(({u,...r})=>{ const p=best([...u.partners.values()],"titles"); return {...r, best:p.name, bestN:p.titles}; })};
  }

  /* ---- matches ---- */
  T.wins={title:"Most match wins", by:["w"],
    cols:[who, num("w","Won"), num("l","Lost"), num("n","Played"), num("rate","Win rate")],
    rows:top(U.filter(u=>u.w>0).map(u=>({name:u.name, w:u.w, l:u.l, n:u.w+u.l, rate:recPct(u.w,u.l)})), (a,b)=>b.w-a.w || a.l-b.l)};

  const minRate = mode==="team" ? 40 : 100;
  T.rate={title:"Best win rate", by:["rate"], hint:`At least ${minRate} main-draw matches.`,
    cols:[who, num("rate","Win rate"), num("w","Won"), num("l","Lost")],
    rows:top(U.filter(u=>u.w+u.l>=minRate).map(u=>({name:u.name, p:u.w/(u.w+u.l), rate:recPct(u.w,u.l), w:u.w, l:u.l})),
      (a,b)=>b.p-a.p || b.w-a.w)};

  T.events={title: mode==="team" ? "Longest partnerships" : "Most tournaments played",
    by: mode==="team" ? ["seasons"] : ["n"],
    hint: mode==="team" ? "Seasons in which the pair played at least one match together. Qualifying counts." : "Qualifying counts as playing the tournament.",
    cols: mode==="team"
      ? [who, num("seasons","Seasons"), mono("span","From–to"), num("n","Tournaments"), num("played","Matches")]
      : [who, num("n","Tournaments"), num("seasons","Seasons"), mono("span","From–to")],
    rows:top(U.map(u=>{ const ss=[...u.seasons.keys()].sort();
      return {name:u.name, n:u.events.size, played:u.aw+u.al, seasons:ss.length, span:recSpan(ss[0], ss[ss.length-1])}; }),
      mode==="team" ? (a,b)=>b.seasons-a.seasons || b.n-a.n : (a,b)=>b.n-a.n || b.seasons-a.seasons)};

  T.slamWins={title:"Most Grand Slam match wins", by:["w"],
    cols:[who, num("w","Won"), num("l","Lost"), num("gs","Titles")],
    rows:top(U.filter(u=>u.gsW>0).map(u=>({name:u.name, w:u.gsW, l:u.gsL, gs:u.gs})), (a,b)=>b.w-a.w || a.l-b.l)};

  T.qualified={title:"Most times qualified", by:["q"],
    hint:"Came through qualifying into the main draw.",
    cols:[who, num("q","Qualified"), num("qw","Q won"), num("ql","Q lost")],
    rows:top(U.filter(u=>u.qualified>0).map(u=>({name:u.name, q:u.qualified, qw:u.qw, ql:u.ql})),
      (a,b)=>b.q-a.q || b.qw-a.qw)};

  /* ---- seasons ---- */
  const seasons=[];
  U.forEach(u=>u.seasons.forEach(s=>seasons.push({name:u.name, season:s.season, w:s.w, l:s.l,
    titles:s.titles, lost:s.finals-s.titles, finals:s.finals, rate:recPct(s.w,s.l), p:(s.w+s.l)?s.w/(s.w+s.l):0})));
  T.seasonTitles={title:"Most titles in a season", by:["titles"],
    cols:[who, mono("season","Season"), num("titles","Titles"), num("lost","Runner-up"), num("w","Won"), num("l","Lost")],
    rows:top(seasons.filter(s=>s.titles>0), (a,b)=>b.titles-a.titles || a.lost-b.lost || b.w-a.w)};
  T.seasonWins={title:"Most wins in a season", by:["w"],
    cols:[who, mono("season","Season"), num("w","Won"), num("l","Lost"), num("rate","Win rate"), num("titles","Titles")],
    rows:top(seasons.filter(s=>s.w>0), (a,b)=>b.w-a.w || a.l-b.l)};
  const minSeason = mode==="team" ? 20 : 40;
  T.seasonRate={title:"Best win rate in a season", by:["rate"], hint:`At least ${minSeason} main-draw matches in the season.`,
    cols:[who, mono("season","Season"), num("rate","Win rate"), num("w","Won"), num("l","Lost")],
    rows:top(seasons.filter(s=>s.w+s.l>=minSeason), (a,b)=>b.p-a.p || b.w-a.w)};

  T.titleSeasons={title:"Most seasons with a title", by:["n"],
    hint:"In a row: the longest run of back-to-back seasons with at least one title.",
    cols:[who, num("n","Seasons"), num("row","In a row"), mono("span","From–to")],
    rows:top(champs.map(u=>{
      const ys=[...u.seasons.values()].filter(s=>s.titles).map(s=>parseInt(s.season,10)).filter(y=>!isNaN(y)).sort((a,b)=>a-b);
      let run=0, best=0, prev=null;
      ys.forEach(y=>{ run = prev!==null && y===prev+1 ? run+1 : 1; prev=y; if(run>best) best=run; });
      return {name:u.name, n:ys.length, row:best, span:recSpan(ys[0], ys[ys.length-1])}; }).filter(r=>r.n>1),
      (a,b)=>b.n-a.n || b.row-a.row)};

  /* ---- streaks ---- */
  const runSpan=(f,t)=>recEv(f)===recEv(t) ? recEv(f) : `${recEv(f)} — ${recEv(t)}`;
  T.runs={title:"Longest winning runs", by:["n"],
    hint:"Matches won in a row, qualifying included. A run still going is marked.",
    cols:[who, num("n","Wins"), {k:"span",h:"From — to"}],
    rows:top(U.filter(u=>u.best && u.best.n>1).map(u=>({name:u.name, n:u.best.n,
      span:runSpan(u.best.from, u.best.to)
        + (u.best.to===u.lastM && u.lastYr===ctx.maxYr ? " · still going" : "")})), (a,b)=>b.n-a.n)};

  T.losing={title:"Longest losing runs", by:["n"],
    hint:"Matches lost in a row, qualifying included. A run still going is marked.",
    cols:[who, num("n","Losses"), {k:"span",h:"From \u2014 to"}],
    rows:top(U.filter(u=>u.worst && u.worst.n>4).map(u=>({name:u.name, n:u.worst.n,
      span:runSpan(u.worst.from, u.worst.to)
        + (u.worst.to===u.lastM && u.lastYr===ctx.maxYr ? " \u00b7 still going" : "")})), (a,b)=>b.n-a.n)};

  const seq=(test)=>U.map(u=>{ const b=recRun(ctx, u.entries, test);
    return b && b.n>2 ? {name:u.name, n:b.n, span:runSpan(b.from, b.to)} : null; }).filter(Boolean);
  T.consTitles={title:"Most titles in a row", by:["n"],
    hint:`Consecutive tournaments the ${noun} entered and won.`,
    cols:[who, num("n","Titles"), {k:"span",h:"From — to"}],
    rows:top(seq(e=>e.title), (a,b)=>b.n-a.n)};
  T.consFinals={title:"Most finals in a row", by:["n"],
    hint:`Consecutive tournaments in which the ${noun} reached the final.`,
    cols:[who, num("n","Finals"), {k:"span",h:"From — to"}],
    rows:top(seq(e=>e.final), (a,b)=>b.n-a.n)};
  T.finalsRun={title:"Most finals won in a row", by:["n"],
    hint:"Counting finals only, however many tournaments came between them.",
    cols:[who, num("n","Finals won"), {k:"span",h:"From — to"}],
    rows:top(U.filter(u=>u.titles>2).map(u=>{ const b=recRun(ctx, u.entries.filter(e=>e.final), e=>e.title);
      return b && b.n>2 ? {name:u.name, n:b.n, span:runSpan(b.from, b.to)} : null; }).filter(Boolean), (a,b)=>b.n-a.n)};

  /* a table of one or two is a sentence */
  const few=T.consTitles.rows;
  if(few.length<3){
    if(few.length) T.consFinals.hint+=" Titles in a row: "+few.map(r=>`${r.name}, ${r.n} (${r.span})`).join("; ")+".";
    delete T.consTitles;
  }

  const evRuns=[];
  U.forEach(u=>u.evRun.forEach((er,event)=>{ if(er.best>=8) evRuns.push({name:u.name, event, evSeason:er.bTo,
    n:er.best, span:recSpan(er.bFrom, er.bTo)}); }));
  T.evRuns={title:"Longest winning runs at one tournament", by:["n"],
    hint:"Main-draw matches won in a row at the same tournament, across seasons.",
    cols:[who, evCol, num("n","Wins"), mono("span","Seasons")],
    rows:top(evRuns, (a,b)=>b.n-a.n)};

  /* ---- by rank at the time (singles) ---- */
  if(mode==="solo"){
    const rankNote="Rank in the week of the tournament. From 2007 to 2010 the ranks come from the estimated rankings "
      + "(the first weeks of 2007 from the last list of 2006).";
    const other=(k,h)=>({k,h,render:r=>nameLinks(r[k],"Singles"),csv:r=>r[k]});
    const rnd={k:"round",h:"Round",cls:"rnd"};
    T.no1Wins={title:"Most wins over the no. 1", by:["n"], hint:rankNote,
      cols:[who, num("n","Wins"), {k:"latest",h:"Most recent"}],
      rows:top(U.filter(u=>u.no1W>0).map(u=>({name:u.name, n:u.no1W, latest:recEv(u.no1Last)})), (a,b)=>b.n-a.n)};
    T.top10Wins={title:"Most wins over the top 10", by:["w"],
      hint:"Main-draw wins over a player ranked in the top 10 at the time, and the losses to them.",
      cols:[who, num("w","Won"), num("l","Lost"), num("rate","Win rate")],
      rows:top(U.filter(u=>u.t10w>0).map(u=>({name:u.name, w:u.t10w, l:u.t10l, rate:recPct(u.t10w,u.t10l)})),
        (a,b)=>b.w-a.w || a.l-b.l)};
    T.upsets={title:"Biggest upsets", by:["wr"],
      hint:"The lowest-ranked players to beat a top-10 player in a main draw.",
      cols:[who, num("wr","Rank"), other("beat","Beat"), num("lr","Their rank"), evCol, mono("season","Season"), rnd],
      rows:D.upsets.slice().sort((a,b)=>b.wr-a.wr || a.lr-b.lr || recName({name:a.w},{name:b.w})).slice(0,25)
        .map(x=>({name:x.w, wr:x.wr, beat:x.l, lr:x.lr, event:x.m.event, evSeason:x.m.season, season:x.m.season,
          round:roundOf(x.m)}))};
    T.lowBig={title:"Lowest-ranked champions at the biggest events", by:["wr"],
      hint:"Grand Slams, the year-end Finals and the Masters events.",
      cols:[who, num("wr","Rank"), evCol, mono("season","Season")],
      rows:D.rankedTitles.filter(x=>ctx.tierOf(x.m)).sort((a,b)=>b.wr-a.wr || recName({name:a.w},{name:b.w})).slice(0,25)
        .map(x=>({name:x.w, wr:x.wr, event:x.m.event, evSeason:x.m.season, season:x.m.season}))};
    T.lowChamps={title:"Lowest-ranked champions", by:["wr"],
      hint: ctx.level==="ch"
        ? "Every Challenger and Futures event. Champions with no ranking at the time are left out."
        : "Every tournament the calendar doesn't mark as a Challenger. Champions with no ranking at the time are left out.",
      cols:[who, num("wr","Rank"), evCol, mono("season","Season")],
      rows:D.rankedTitles.slice().sort((a,b)=>b.wr-a.wr || recName({name:a.w},{name:b.w})).slice(0,25)
        .map(x=>({name:x.w, wr:x.wr, event:x.m.event, evSeason:x.m.season, season:x.m.season}))};
  }

  /* ---- rivalries ---- */
  if(D.pairs.length){
    const nm=k=>(D.byKey.get(k)||{}).name||k;
    const vs={k:"a",h:"Rivalry",render:r=>{
      const w=document.createElement("span");
      w.appendChild(nameLinks(r.a, disc));
      const v=document.createElement("span"); v.className="dim"; v.textContent=" v "; w.appendChild(v);
      w.appendChild(nameLinks(r.b, disc));
      return w; }, csv:r=>`${r.a} v ${r.b}`};
    const h2h={k:"rec",h:"Head to head",cls:"mono",render:r=>{
      const b=document.createElement("button"); b.className="linkish"; b.textContent=r.rec;
      b.title="Open the head to head";
      b.addEventListener("click",()=>openH2H(r.a, r.b, disc));
      return b; }, csv:r=>r.rec};
    /* the one in front is named first */
    const row=p=>{ const lead=p.aw>=p.bw;
      return {a:nm(lead?p.a:p.b), b:nm(lead?p.b:p.a), name:nm(lead?p.a:p.b), n:p.n,
        hi:Math.max(p.aw,p.bw), lo:Math.min(p.aw,p.bw),
        rec:`${Math.max(p.aw,p.bw)}–${Math.min(p.aw,p.bw)}`, finals:p.finals, span:recSpan(p.first,p.last)}; };
    T.rivals={title: mode==="team" ? "Most-played team rivalries" : "Most-played rivalries", by:["n"],
      hint:"Every meeting, qualifying included. The one in front is named first; the score opens the head to head.",
      picHint:"Every meeting, qualifying included. The one in front is named first.",
      cols:[vs, num("n","Meetings"), h2h, num("finals","In finals"), mono("span","Seasons")],
      rows:top(D.pairs.filter(p=>p.n>1).map(row), (a,b)=>b.n-a.n || b.finals-a.finals)};
    T.oneSided={title:"Most wins without losing to one opponent", by:["hi"], hl:["rec"],
      cols:[vs, h2h, mono("span","Seasons")],
      rows:top(D.pairs.filter(p=>Math.min(p.aw,p.bw)===0 && p.n>2).map(row), (a,b)=>b.hi-a.hi)};
  }
  return T;
}

/* ---------------- drawing ---------------- */
function recCss(){
  if($("recCss")) return;
  const st=document.createElement("style"); st.id="recCss";
  st.textContent=`
.rectop{display:flex;flex-wrap:wrap;justify-content:space-between;align-items:flex-end;gap:10px 24px;margin:0 0 12px}
.rectop .subnav,.rectop .field{margin:0}
.recbar{position:sticky;top:0;z-index:5;display:flex;gap:24px;margin:16px 0 14px;background:var(--court);
  border-bottom:1px solid var(--rule-strong);overflow-x:auto;scrollbar-width:none}
.recbar::-webkit-scrollbar{display:none}
.recbar button{flex:none;background:none;border:0;border-bottom:2px solid transparent;padding:12px 0 10px;
  font-family:"IBM Plex Mono",monospace;font-size:10.5px;letter-spacing:.08em;text-transform:uppercase;color:var(--slate);
  white-space:nowrap;cursor:pointer}
.recbar button:hover{color:var(--line)}
.recbar button[aria-pressed=true]{color:var(--ball);border-bottom-color:var(--ball)}
.reckey{display:flex;flex-wrap:wrap;gap:3px 20px;margin:0 0 18px;font-size:12px;color:var(--slate)}
.recgrid{display:grid;grid-template-columns:repeat(auto-fit,minmax(min(100%,480px),1fr));gap:30px 34px;align-items:start}
.reccard{min-width:0;scroll-margin-top:60px}
.reccard .rh{display:flex;align-items:baseline;gap:12px;padding-bottom:5px;border-bottom:1px solid var(--rule-strong)}
.reccard.recat .rh{border-bottom-color:var(--ball)}
.reccard h4{flex:1;margin:0;font-family:"Barlow Condensed",sans-serif;font-weight:600;font-size:17px;
  text-transform:uppercase;letter-spacing:.03em}
.reccard .rh button{background:none;border:0;padding:0;cursor:pointer;font-family:"IBM Plex Mono",monospace;
  font-size:9.5px;letter-spacing:.1em;text-transform:uppercase;color:var(--slate);white-space:nowrap}
.reccard .rh button:hover{color:var(--ball)}
@media(max-width:600px){
  .recbar{gap:16px}
  .reccard .rh{flex-wrap:wrap;gap:4px 18px} .reccard .rh h4{flex:1 1 100%} .reccard .rh button{padding:5px 0}
  .reccard.cur td,.reccard.cur th{padding-left:0;padding-right:12px}
  .reccard.cur td:last-child{padding-right:0}
  .reccard.cur td{vertical-align:top;line-height:1.35;white-space:normal}
  .reccard.cur th{white-space:normal;vertical-align:bottom}
  .reccard.cur .wide{display:none}
  .reccard.cur .linkish{border-bottom:0;text-decoration:underline;text-decoration-color:rgba(221,240,75,.4);text-underline-offset:4px}
}
.reccard .rnote{font-size:12px;color:var(--slate);margin:6px 0 0}
.reccard table{font-size:13px}
.reccard thead th{position:static;padding:8px 8px 6px;background:transparent}
.reccard tbody td{padding:6px 8px}
.reccard td.rk,.reccard th.rkh{width:30px}
.reccard td.rk{color:var(--slate);text-align:right}
.reccard tr.rec1 td.rv,.reccard tr.rec1 td.rv .linkish{color:var(--ball);font-weight:600}
.reccard tr.rec1 td.rk{color:var(--ball)}
.recn{font-family:"IBM Plex Mono",monospace;font-size:11px;color:var(--slate);margin-left:7px}
.recmark{display:inline-block;margin-left:7px;font-family:"IBM Plex Mono",monospace;font-size:10px;color:var(--ball2);white-space:nowrap}
.recnow{width:6px;height:6px;border-radius:50%;background:var(--ball);vertical-align:2px}
.reckey .recmark{margin:0 6px 0 0}
.recstats .k button{background:none;border:0;padding:0;font:inherit;letter-spacing:inherit;text-transform:inherit;color:inherit;
  text-align:left;cursor:pointer;text-decoration:underline;text-decoration-color:rgba(221,240,75,.4);text-underline-offset:4px}
.recstats .k button:hover{color:var(--ball)}
`;
  document.head.appendChild(st);
}

/* the pages, how each is named in a title, and the kinds of event */
const REC_TABS = [["Singles","Singles","singles"],["Doubles","Doubles players","doubles players"],
  ["Teams","Doubles teams","doubles teams"],["Both","Singles & doubles","singles & doubles"]];
const REC_LEVELS = [["atp","ATP events"],["ch","Challengers"],["all","All events"]];
const recPart = () => `${REC_TABS.find(t=>t[0]===REC_UI.tab)[2]}, ${{atp:"ATP events",ch:"Challengers",all:"all events"}[REC_UI.level]}`;
const recWide = s => String(s).replace(/(\S)\/(\S)/g,"$1 / $2");           // a pair's name with room to wrap
const recSlug = s => String(s).toLowerCase().replace(/[^a-z0-9]+/g,"-").replace(/^-|-$/g,"");
/* the address of the page as it stands, or of one section or table on it */
const recHash = at => { const x=at===undefined ? REC_UI.at : at;
  return !x && REC_UI.tab==="Singles" && REC_UI.level==="atp" ? "records" : `records/${REC_UI.tab}/${REC_UI.level}${x?"/"+x:""}`; };

/* Rows level on the figure being ranked share a place. */
function recRanks(spec){
  const by=spec.by||[]; let rank=0;
  return spec.rows.map((r,i)=>{ const p=spec.rows[i-1]; if(!p || by.some(k=>p[k]!==r[k])) rank=i+1; return rank; });
}
/* what makes a row the same row a season later */
const recRowKey = r => r.country!==undefined ? r.country
  : [r.b!==undefined ? [r.a,r.b].sort().join("~") : r.name, r.event||"", r.season||"", r.round||""].join("|");
const recHolder = r => r.country!==undefined ? r.country : r.b!==undefined ? `${r.a} v ${r.b}` : r.name;
/* the places in a set of tables, and who led each: how they stood when the
   newest season began */
function recPlaces(specs){
  const out=new Map();
  specs.forEach(s=>{
    if(!s || s.norank || !s.rows.length) return;
    const rk=recRanks(s), at=new Map(), lead=[];
    s.rows.forEach((r,i)=>{ const k=recRowKey(r); if(!at.has(k)) at.set(k,rk[i]); if(rk[i]===1) lead.push(recHolder(r)); });
    out.set(recSlug(s.title), {at, v:s.rows[0][s.by[0]], lead, full:s.rows.length>=25});
  });
  return out;
}

/* Who is still about: on the newest ranking list, or for a pair, a match
   together in the past year at any level. */
function recNow(tab){
  if(tab==="Teams"){
    const since=yearAgo(), s=new Set(), from=+since.slice(0,4)-1;
    MATCHES.forEach(m=>{ if(m.disc==="Doubles" && !m.isBye && parseInt(m.season,10)>=from && whenOf(m.event,m.season)>=since)
      s.add(teamKeyOf(m.winner)).add(teamKeyOf(m.loser)); });
    return s;
  }
  return new Set((tab==="Both"?["Singles","Doubles"]:[tab]).flatMap(t=>((latestWeek(t)||{}).list||[]).map(r=>keyOf(r.name))));
}

/* A card: the title, a top ten that opens to twenty-five, and ways to pass it
   on. The marks beside a name are left out of the CSV, the post and the picture. */
function recCard(grid, spec, page){
  const id=recSlug(spec.title), card=document.createElement("div"); card.className="reccard"; card.dataset.id=id;
  if(REC_UI.at===id) card.classList.add("recat");
  if(spec.current) card.classList.add("cur");
  const head=document.createElement("div"); head.className="rh";
  const h=document.createElement("h4"); h.textContent=spec.title; head.appendChild(h);
  card.appendChild(head);
  if(spec.hint){ const p=document.createElement("p"); p.className="rnote"; p.textContent=spec.hint; card.appendChild(p); }

  let rows=spec.rows, cols=spec.cols;
  if(!spec.norank){
    const rk=recRanks(spec), hl=spec.hl||spec.by||[];
    rows=rows.map((r,i)=>({...r, _rk:rk[i]}));
    /* only the figure being ranked is picked out on the leader's row */
    cols=[{k:"_rk",h:"#",cls:"num rk"}].concat(cols.map(c=>hl.includes(c.k) ? {...c, cls:(c.cls?c.cls+" ":"")+"rv"} : c));
  }
  const key=recHash(id), was=page.was && page.was.get(id), nameAt=cols.findIndex(c=>c.k==="name" || c.k==="a" || c.k==="country");
  const mark=(cls,text,tip)=>{ const s=document.createElement("span"); s.className="recmark "+cls; s.textContent=text; s.title=tip;
    if(!text){ s.setAttribute("role","img"); s.setAttribute("aria-label",tip); } return s; };
  const marks=(tr,r)=>{
    const td=tr.children[nameAt]; if(!td || !page.now || spec.current) return;
    if(r.name && r.b===undefined && r.country===undefined && page.now.has(page.keyOf(r.name))) td.appendChild(mark("recnow","",page.nowSays));
    const p=was && was.at.get(recRowKey(r));
    if(p ? p>r._rk : was || r.season===page.season)
      td.appendChild(p ? mark("recup","\u25b2"+(p-r._rk),`Up ${p-r._rk} place${p-r._rk===1?"":"s"} in ${page.season}`) : mark("recnew","new",`New to this table in ${page.season}`));
  };
  const body=document.createElement("div");
  const count=()=>spec.fixed || REC_UI.open.has(key) ? rows.length : Math.min(10, rows.length);
  const draw=()=>{
    const shown=rows.slice(0,count()), t=tableOf(cols, shown);
    if(cols[0].h==="#") t.querySelector("th").classList.add("rkh");
    [...t.querySelectorAll("tbody tr")].forEach((tr,i)=>{ if(shown[i]._rk===1) tr.classList.add("rec1"); marks(tr, shown[i]); });
    body.replaceChildren(t);
  };
  const btn=(text,tip,go)=>{ const b=document.createElement("button"); b.type="button"; b.textContent=text; if(tip) b.title=tip;
    b.addEventListener("click",()=>go(b)); head.appendChild(b); return b; };
  if(!spec.fixed && rows.length>10){
    const label=()=>REC_UI.open.has(key) ? "Top 10" : (spec.norank?"All ":"Top ")+rows.length;
    btn(label(), "", b=>{ REC_UI.open.has(key) ? REC_UI.open.delete(key) : REC_UI.open.add(key); b.textContent=label(); draw(); });
  }
  btn("Link","Copy a link to this table", b=>{ copyText(siteLink(key)).then(()=>{ b.textContent="Copied"; },()=>{ b.textContent="Couldn\u2019t copy"; })
    .then(()=>setTimeout(()=>{ b.textContent="Link"; },1800)); });
  const part=recPart(), eyebrow="Records \u00b7 "+part.charAt(0).toUpperCase()+part.slice(1);
  head.appendChild(mtfButton(()=>{ const title=`${spec.title} (${part})`, on=rows.slice(0,count());
    return spec.post ? [bb(title), ...on.map(spec.post), "", siteLink(key)].join("\n") : mtfTable(title, cols, on, siteLink(key)); }, "Copy for MTF", ""));
  head.appendChild(pictureButton(()=>({title:spec.title, file:[spec.title, part],
    make:()=>tablePicture(eyebrow, spec.title, spec.picHint||spec.hint, body.querySelector("table"))}), "Picture", "", true));
  btn("CSV","Download this table",()=>downloadCsv(cols.map(c=>c.k==="_rk"?{...c,h:"Rank"}:c), rows, recSlug(part+" "+spec.title)+".csv"));
  draw();
  card.appendChild(body);
  grid.appendChild(card);
}

/* Pick accuracy: careers, seasons and single rounds, for singles players or
   doubles pairs, from the matches the Events filter leaves in. */
function recPicks(ctx, disc){
  const picks=pickIndex(), dbl=disc==="Doubles", some=ctx.level!=="all";
  const need=dbl ? (some?75:100) : (some?100:200), needS=dbl?30:40;
  const U=new Map(), S=new Map(), one=[];
  const nameOf=x=>dbl?canonTeam(x):canonName(x);
  ctx.order(disc).forEach(m=>{
    const p=picks.get(m); if(!p) return;
    [[m.winner,true],[m.loser,false]].forEach(([who,won],i)=>{
      const q=p[i]; if(!q) return; const k=idOf(who,disc);
      let u=U.get(k); if(!u) U.set(k, u={name:nameOf(who), pk:newPicks()}); addPicks(u.pk,q,won);
      let s=S.get(k+"|"+m.season); if(!s) S.set(k+"|"+m.season, s={name:u.name, season:m.season, pk:newPicks()}); addPicks(s.pk,q,won);
      if(q.e>=6) one.push({name:u.name, x:q.x, avg:Math.round(q.e*10)/10, up:Math.round(100*(q.x/q.e-1)), won, both:!!(p[0]&&p[1]),
        beat:nameOf(won?m.loser:m.winner), theirs:won?m.loserScore:m.winnerScore, event:m.event, evSeason:m.season, season:m.season, round:m.round});
    });
  });
  const who={k:"name",h:dbl?"Team":"Player",render:r=>nameLinks(r.name,disc),csv:r=>r.name};
  const num=(k,h)=>({k,h,cls:"num"}), mono=(k,h)=>({k,h,cls:"mono"});
  const pc=(k,h)=>({k,h,cls:"num",render:r=>signed(r[k]),csv:r=>r[k]+"%"});
  const up={k:"up",h:"vs avg",cls:"num",render:r=>(r.up>0?"+":r.up<0?"\u2212":"")+Math.abs(r.up)+"%",csv:r=>r.up+"%"};
  const evCol={k:"event",h:"Tournament",render:r=>{
    const b=document.createElement("button"); b.className="linkish"; b.textContent=r.event;
    b.addEventListener("click",()=>showEvent(r.event, r.evSeason||"")); return b;}, csv:r=>r.event};
  const foe=h=>({k:"beat",h,render:r=>nameLinks(r.beat,disc),csv:r=>r.beat});
  const top=recTop, units=[...U.values()], long=units.filter(u=>u.pk.n>=need);
  const rounds=[num("x","Score"), num("avg","Round average"), up, evCol, mono("season","Season"), mono("round","Round")];
  return [
    {title:"Best pick accuracy", by:["picks"],
      hint:`Right picks against everyone else in the same rounds, over at least ${need} rounds. It doesn\u2019t matter who won the match.`,
      cols:[who, pc("picks","Picks vs avg"), num("n","Rounds")],
      rows:top(long.map(u=>({name:u.name, picks:pickPct(u.pk,need), n:u.pk.n})), (a,b)=>b.picks-a.picks||b.n-a.n)},
    {title:"Best season for picks", by:["picks"], hint:`At least ${needS} rounds in the season.`,
      cols:[who, mono("season","Season"), pc("picks","Picks vs avg"), num("n","Rounds")],
      rows:top([...S.values()].filter(s=>s.pk.n>=needS).map(s=>({name:s.name, season:s.season, picks:pickPct(s.pk,needS), n:s.pk.n})), (a,b)=>b.picks-a.picks||b.n-a.n)},
    {title:"Best at set scores", by:["sets"],
      hint:`How often a right pick also had the right set score, against the same rounds. At least ${need>>1} rounds; SRs are on the site from mid-2018.`,
      cols:[who, pc("sets","Set scores vs avg"), num("n","Rounds")],
      rows:top(units.filter(u=>u.pk.sn>=need>>1).map(u=>({name:u.name, sets:setsPct(u.pk,need>>1), n:u.pk.sn})), (a,b)=>b.sets-a.sets||b.n-a.n)},
    {title:"Best rounds", by:["up"], hint:"The scores furthest above their round\u2019s average, where the average was at least six right picks.",
      cols:[who, ...rounds], rows:top(one, (a,b)=>b.up-a.up||b.x-a.x)},
    {title:"Best scores that still lost", by:["up"], hint:"The scores furthest above their round\u2019s average without winning.",
      cols:[who, num("x","Score"), num("avg","Round average"), up, foe("Lost to"), num("theirs","Their score"), evCol, mono("season","Season"), mono("round","Round")],
      rows:top(one.filter(r=>!r.won), (a,b)=>b.up-a.up||b.x-a.x)},
    dbl ? null :          // a pair's low total usually means one partner sent nothing
    {title:"Lowest scores that won", by:["up"], hint:"The scores furthest below their round\u2019s average, where both players sent picks.",
      cols:[who, num("x","Score"), num("avg","Round average"), up, foe("Beat"), num("theirs","Their score"), evCol, mono("season","Season"), mono("round","Round")],
      rows:top(one.filter(r=>r.won && r.both), (a,b)=>a.up-b.up||a.x-b.x)},
    {title:"Most hard-luck losses", by:["n"], hint:"Losses with a score above the round\u2019s average.",
      cols:[who, num("n","Hard-luck losses"), num("rounds","Rounds"), pc("picks","Picks vs avg")],
      rows:top(units.filter(u=>u.pk.unlucky).map(u=>({name:u.name, n:u.pk.unlucky, rounds:u.pk.n, picks:pickPct(u.pk,1)})), (a,b)=>b.n-a.n||a.rounds-b.rounds)},
    {title:"Most lucky wins", by:["n"], hint:"Wins with a score below the round\u2019s average.",
      cols:[who, num("n","Lucky wins"), num("rounds","Rounds"), pc("picks","Picks vs avg")],
      rows:top(units.filter(u=>u.pk.lucky).map(u=>({name:u.name, n:u.pk.lucky, rounds:u.pk.n, picks:pickPct(u.pk,1)})), (a,b)=>b.n-a.n||a.rounds-b.rounds)}
  ];
}

/* The leader of a table as a headline figure, with a note of any tie. */
function recStat(label, spec, valueKey, noteOf){
  if(!spec || !spec.rows.length) return null;
  const r=spec.rows[0];
  const tied=spec.rows.filter(x=>x[valueKey]===r[valueKey]).length-1;
  const note=(noteOf ? noteOf(r) : r.name) + (tied>0 ? ` and ${tied} other${tied===1?"":"s"}` : "");
  return [label, String(r[valueKey]), note, recSlug(spec.title)];
}

/* weeks at no. 1 and in the top ten, up to the start of a season if one is given */
function recWeekCounts(tour, before){
  const ws=tourWeeks(tour), span=weekSpans(ws), one=new Map(), ten=new Map();
  ws.forEach((w,i)=>{
    if(before && !(parseInt(w.season,10)<before)) return;
    const seen=new Set();
    (w.list||[]).forEach(r=>{ if(r.rank>10) return; const k=keyOf(r.name); if(seen.has(k)) return; seen.add(k);
      ten.set(k,(ten.get(k)||0)+span[i]); if(r.rank===1) one.set(k,(one.get(k)||0)+span[i]); });
  });
  return {one, ten};
}
function recWeeks(R, tour){
  const ctx=R.ctx;
  if(ctx.level==="ch") return null;                  // the lists count every event, so they say nothing about Challengers alone
  const rr=R.rank(tour);
  if(!rr || !rr.one.length) return null;
  const who={k:"name",h:"Player",render:r=>nameLinks(r.name,tour),csv:r=>r.name};
  const num=(k,h)=>({k,h,cls:"num"});
  const est=tourWeeks(tour).some(w=>w.est) ? " Weeks from 2007 to 2010 (and February 2006) come from the estimated rankings." : "";
  const one={title:"Most weeks at no. 1", by:["weeks"],
    hint:"Calendar weeks. More on the "+tour+" Rankings tab."+est,
    cols:[who, num("weeks","Weeks"), num("reigns","Reigns"), num("longest","Longest reign"), num("yearEnd","Year-end no. 1")],
    rows:rr.one.slice(0,25).map(r=>({...r, country:undefined, name:r.player}))};
  const ten={title:"Most weeks in the top 10", by:["weeks"],
    hint:"Longest run: unbroken weeks in the top 10.",
    cols:[who, num("weeks","Weeks"), num("streak","Longest run"), num("atNo1","At no. 1")],
    rows:rr.ten.slice(0,25).map(r=>({...r, country:undefined, name:r.player}))};
  const out={specs:[one,ten], was:null, reach:[]};
  if(ctx.whole){
    const now=recWeekCounts(tour), w0=recWeekCounts(tour,ctx.maxYr), w1=recWeekCounts(tour,ctx.maxYr-1);
    const rows=m=>[...m].map(([k,weeks])=>({name:canonName(k), weeks})).sort((a,b)=>b.weeks-a.weeks || recName(a,b)).slice(0,25);
    out.was=recPlaces([{...one, rows:rows(w0.one)},{...ten, rows:rows(w0.ten)}]);
    [["one",one],["ten",ten]].forEach(([k,spec])=>out.reach.push({title:spec.title,
      list:[...now[k]].map(([key,v])=>({key, name:canonName(key), v, s0:w0[k].get(key)||0, s1:w1[k].get(key)||0}))}));
  }
  return out;
}

/* The career totals that Within reach looks at. */
const REC_COUNTS = [
  ["Most titles",u=>u.titles], ["Most big titles",u=>u.gs+u.yef+u.ms], ["Most Grand Slam titles",u=>u.gs],
  ["Most finals",u=>u.finals], ["Most different tournaments won",u=>u.evTitles.size],
  ["Most match wins",u=>u.w], ["Most Grand Slam match wins",u=>u.gsW], ["Most tournaments played",u=>u.events.size],
  ["Most times qualified",u=>u.qualified], ["Most wins over the no. 1",u=>u.no1W], ["Most wins over the top 10",u=>u.t10w]];
const recCounts = U => { const m=new Map(); U.forEach((u,k)=>m.set(k, REC_COUNTS.map(c=>c[1](u)))); return m; };

/* Who could climb soon: players still about whose gap to a place in the top
   ten is no more than they added in the newest season or the one before. */
function recReach(lists, page){
  const out=[];
  lists.forEach(({title,list},no)=>{
    const all=list.filter(x=>x.v>0).sort((a,b)=>b.v-a.v || recName(a,b)), at=v=>1+all.findIndex(y=>y.v===v);
    all.forEach(x=>{
      if(!page.now.has(x.key)) return;
      const pace=Math.max(x.v-x.s0, x.s0-x.s1), aim=pace>0 && all.find(y=>y.v-x.v<=pace);     // the highest place in range
      if(!aim || aim.v===x.v) return;
      const place=at(aim.v); if(place>10) return;
      const level=all.filter(y=>y.v===aim.v), gap=aim.v-x.v;
      out.push({name:x.name, title, id:recSlug(title), has:x.v, at:at(x.v), place, goal:aim.v,
        holder:level[0].name+(level.length>1?` and ${level.length-1} other${level.length===2?"":"s"}`:""), gap, no, need:gap/pace});
    });
  });
  /* the best places first, then the records in the page's own order, and no
     record more than three times */
  const n=new Map();
  return out.sort((a,b)=>a.place-b.place || a.no-b.no || a.need-b.need || a.gap-b.gap || recName(a,b))
    .filter(r=>{ const k=n.get(r.id)||0; n.set(r.id,k+1); return k<3; });
}

/* the two cards that make the page current */
function recCurrent(page){
  const open=(id,text)=>{ const b=document.createElement("button"); b.className="linkish"; b.textContent=text;
    b.addEventListener("click",()=>recGo({at:id, focus:true})); return b; };
  const link=(name)=>nameLinks(name, page.disc);
  const holder=r=>{ if(r.b===undefined) return r.country!==undefined ? document.createTextNode(r.country) : link(r.name);
    const w=document.createElement("span"); w.append(link(r.a), " v ", link(r.b)); return w; };
  const what={k:"title",h:"Record",render:r=>open(r.id,r.title),csv:r=>r.title};
  const num=(k,h)=>({k,h,cls:"num"});
  const y=page.season, set=[];
  page.sections.forEach(sec=>{ if(sec.late) return; sec.get().forEach(s=>{
    const id=recSlug(s.title), was=page.was.get(id); if(!was || s.norank || !s.rows.length) return;
    const k=s.by[0], v=s.rows[0][k], rk=recRanks(s), lead=s.rows.filter((r,i)=>rk[i]===1), a=parseFloat(v), b=parseFloat(was.v);
    const fresh=a>b ? lead : a===b ? lead.filter(r=>!was.lead.includes(recHolder(r))) : [];
    if(!fresh.length || a<2) return;                       // sharing a record of one isn't news
    const own=a>b && was.lead.includes(recHolder(fresh[0]));
    set.push({row:fresh[0], title:s.title, id, more:fresh.length-1, v, name:recHolder(fresh[0]),
      before:own ? String(was.v) : a===b ? `level with ${was.lead[0]}` : `${was.lead[0]}${was.lead.length>1?` and ${was.lead.length-1} other${was.lead.length===2?"":"s"}`:""}, ${was.v}`});
  }); });
  const others=r=>r.name+(r.more?` and ${r.more} other${r.more===1?"":"s"}`:"");
  const records={title:`Records set in ${y}`, norank:true, post:r=>`${r.title}: ${others(r)}, ${r.v} (${/^level/.test(r.before)?r.before:"before: "+r.before})`,
    hint:`Broken, matched or extended since the end of ${y-1}. Choose a record to open its table.`, picHint:`Broken, matched or extended since the end of ${y-1}.`,
    current:true, cols:[what, {k:"holder",h:"Holder",render:r=>{ const w=document.createElement("span"); w.append(holder(r.row)); if(r.more) w.append(` and ${r.more} other${r.more===1?"":"s"}`); return w; },
      csv:others}, num("v","Now"), {k:"before",h:"Before",render:r=>esc(recWide(r.before)),csv:r=>r.before}], rows:set};
  const reach={title:"Within reach", norank:true, current:true,
    post:r=>`${r.name}: ${r.title.charAt(0).toLowerCase()+r.title.slice(1)}, ${r.gap} short of ${ordinal(r.place)} (${r.has}, ${r.holder} ${r.goal})`, hint:page.reachSays,
    cols:[{k:"name",h:page.team?"Team":"Player",render:r=>link(r.name),csv:r=>r.name}, what, num("gap","Short by"),
      {k:"goal",h:"Of",render:r=>esc(recWide(`${ordinal(r.place)}: ${r.holder}, ${r.goal}`)),csv:r=>`${ordinal(r.place)}: ${r.holder}, ${r.goal}`},
      {k:"has",h:"Now",cls:"num wide",render:r=>`${r.has} (${ordinal(r.at)})`,csv:r=>`${r.has} (${ordinal(r.at)})`}],
    rows:recReach(page.reach, page).slice(0,25)};
  return [reach, records];
}

/* Singles and doubles together. S and M hold each player's two records, as
   they stand or as they stood when the newest season began. */
function recBoth(S, M){
  const who={k:"name",h:"Player",render:r=>nameLinks(r.name,"Singles"),csv:r=>r.name};
  const num=(k,h)=>({k,h,cls:"num"}), mono=(k,h)=>({k,h,cls:"mono"});
  const zero={titles:0, w:0, gs:0, yef:0, ms:0}, none=new Map();
  const all=[...new Set([...S.keys(), ...M.keys()])].map(k=>{
    const s=S.get(k), m=M.get(k);
    const ss=[...new Set([...(s?s.seasons:none).keys(), ...(m?m.seasons:none).keys()])].sort();
    return {name:(s||m).name, s:s||zero, m:m||zero, events:new Set([...(s?s.events:[]), ...(m?m.events:[])]).size,
      seasons:ss.length, span:recSpan(ss[0], ss[ss.length-1]),
      /* the double: singles and doubles titles at the same tournament */
      dbl:s && m ? [...s.titleIds].filter(id=>m.titleIds.has(id)) : [], sS:s?s.seasons:none, mS:m?m.seasons:none};
  });
  const T={};
  T.titles={title:"Most titles, singles and doubles", by:["total"],
    cols:[who, num("total","Total"), num("sv","Singles"), num("dv","Doubles")],
    rows:recTop(all.filter(p=>p.s.titles+p.m.titles>0).map(p=>({name:p.name, total:p.s.titles+p.m.titles, sv:p.s.titles, dv:p.m.titles})),
      (x,y)=>y.total-x.total || y.sv-x.sv)};
  T.big={title:"Most big titles, singles and doubles", by:["total"], hint:"Grand Slams, the year-end Finals and the Masters events.",
    cols:[who, num("total","Total"), num("sv","Singles"), num("dv","Doubles"), num("gs","Grand Slams")],
    rows:recTop(all.map(p=>({name:p.name, sv:p.s.gs+p.s.yef+p.s.ms, dv:p.m.gs+p.m.yef+p.m.ms, gs:p.s.gs+p.m.gs}))
      .map(r=>({...r, total:r.sv+r.dv})).filter(r=>r.total>0), (x,y)=>y.total-x.total || y.gs-x.gs)};
  T.doubles={title:"The double", by:["n"], hint:"Singles and doubles titles at the same tournament in the same season.",
    cols:[who, num("n","Times"), {k:"latest",h:"Latest"}],
    rows:recTop(all.filter(p=>p.dbl.length).map(p=>({name:p.name, n:p.dbl.length, latest:p.dbl[p.dbl.length-1].replace("|"," ")})), (x,y)=>y.n-x.n)};
  T.wins={title:"Most match wins, singles and doubles", by:["total"],
    cols:[who, num("total","Total"), num("sv","Singles"), num("dv","Doubles")],
    rows:recTop(all.filter(p=>p.s.w+p.m.w>0).map(p=>({name:p.name, total:p.s.w+p.m.w, sv:p.s.w, dv:p.m.w})), (x,y)=>y.total-x.total)};
  const careers=all.map(p=>({name:p.name, n:p.events, seasons:p.seasons, span:p.span}));
  T.events={title:"Most tournaments played", by:["n"], hint:"Singles or doubles, qualifying included.",
    cols:[who, num("n","Tournaments"), num("seasons","Seasons"), mono("span","From\u2013to")],
    rows:recTop(careers, (x,y)=>y.n-x.n || y.seasons-x.seasons)};
  T.longest={title:"Most seasons played", by:["seasons"],
    cols:[who, num("seasons","Seasons"), mono("span","From\u2013to"), num("n","Tournaments")],
    rows:recTop(careers, (x,y)=>y.seasons-x.seasons || y.n-x.n)};
  const sr=[];
  all.forEach(p=>new Set([...p.sS.keys(), ...p.mS.keys()]).forEach(se=>{
    const sv=(p.sS.get(se)||{}).titles||0, dv=(p.mS.get(se)||{}).titles||0;
    if(sv+dv>0) sr.push({name:p.name, season:se, total:sv+dv, sv, dv}); }));
  T.season={title:"Most titles in a season, singles and doubles", by:["total"],
    cols:[who, mono("season","Season"), num("total","Total"), num("sv","Singles"), num("dv","Doubles")],
    rows:recTop(sr, (x,y)=>y.total-x.total || y.sv-x.sv)};
  return T;
}

/* Everything one tab holds, worked out once: its sections, its headline
   figures, how the tables stood when the newest season began, and who is
   still about. "late" sections take longest, so they wait to be opened. */
function recPage(R, tab){
  const ctx=R.ctx, team=tab==="Teams", disc=tab==="Singles"||tab==="Both"?"Singles":"Doubles";
  const page={tab, disc, team, season:ctx.maxYr, was:new Map(), reach:[], now:null, sections:[], tiles:[],
    keyOf:team?teamKeyOf:keyOf, nowSays:team?"Played together in the past year":tab==="Both"?"Ranked now, in singles or doubles":"Ranked now"};
  const add=(id,label,specs,late)=>{ let list=null; const get=()=>list||(list=(late?specs():specs).filter(s=>s && s.rows.length));
    if(late || get().length) page.sections.push({id,label,get,late:!!late}); };
  const past=m=>{ if(m) m.forEach((v,k)=>page.was.set(k,v)); };
  if(tab==="Both"){
    const S=R.solo(), M=R.member(), T=recBoth(S.byKey, M.byKey);
    const rs=ctx.level==="ch" ? null : R.rank("Singles"), rd=ctx.level==="ch" ? null : R.rank("Doubles");
    let both=null;
    if(rs && rd){
      const dm=new Map(rd.one.map(r=>[r.key, r])), num=(k,h)=>({k,h,cls:"num"});
      both={title:"No. 1 in singles and in doubles", by:["total"], hint:"Players who have held both no. 1 rankings, in calendar weeks.",
        cols:[{k:"name",h:"Player",render:r=>nameLinks(r.name,"Singles"),csv:r=>r.name}, num("total","Weeks"), num("sv","Singles"), num("dv","Doubles")],
        rows:rs.one.filter(r=>dm.has(r.key)).map(r=>({name:r.player, sv:r.weeks, dv:dm.get(r.key).weeks,
          total:r.weeks+dm.get(r.key).weeks})).sort((x,y)=>y.total-x.total || recName(x,y)).slice(0,25)};
    }
    if(ctx.whole && S.lite && M.lite){
      past(recPlaces(Object.values(recBoth(S.lite, M.lite))));
      const val=(m,i)=>k=>{ const v=m&&m.get(k); return v ? v[i] : 0; }, names=new Map([...S.byKey, ...M.byKey].map(([k,u])=>[k,u.name]));
      const sNow=recCounts(S.byKey), mNow=recCounts(M.byKey);
      [[0,T.titles],[1,T.big],[5,T.wins]].forEach(([i,spec])=>{
        const at=(a,b)=>{ const f=val(a,i), g=val(b,i); return k=>f(k)+g(k); }, v=at(sNow,mNow), s0=at(S.s0,M.s0), s1=at(S.s1,M.s1);
        page.reach.push({title:spec.title, list:[...names].map(([key,name])=>({key, name, v:v(key), s0:s0(key), s1:s1(key)}))}); });
    }
    page.tiles=[recStat("Most titles", T.titles, "total"), recStat("The double", T.doubles, "n"), recStat("Most match wins", T.wins, "total"),
      recStat("Most tournaments", T.events, "n"), recStat("Most seasons", T.longest, "seasons")];
    add("titles","Titles",[T.titles, T.big, T.doubles, T.season]);
    add("matches","Matches",[T.wins, T.events, T.longest]);
    add("rankings","Rankings",[both]);
  }
  else {
    const D=tab==="Singles" ? R.solo() : team ? R.team() : R.member(), T=recTables(D, ctx), wk=team ? null : recWeeks(R, disc);
    past(D.was); if(wk) past(wk.was);
    if(ctx.whole && D.s0){
      const now=recCounts(D.byKey);
      REC_COUNTS.forEach(([title],i)=>{
        if(!Object.values(T).some(s=>s && s.title===title)) return;
        page.reach.push({title, list:D.units.map(u=>({key:u.key, name:u.name, v:now.get(u.key)[i],
          s0:(D.s0.get(u.key)||[])[i]||0, s1:((D.s1||D.s0).get(u.key)||[])[i]||0}))}); });
      if(wk) page.reach.push(...wk.reach);
    }
    page.tiles=[recStat("Most titles", T.titles, "titles"), recStat("Most Grand Slams", T.slams, "gs"), recStat("Most match wins", T.wins, "w"),
      tab==="Doubles" ? recStat("Most partners", T.partners, "partners") : recStat("Longest winning run", T.runs, "n"),
      recStat("Most titles in a season", T.seasonTitles, "titles", r=>`${r.name}, ${r.season}`),
      team ? recStat("Most seasons together", T.events, "seasons") : wk ? recStat("Most weeks at no. 1", wk.specs[0], "weeks") : null];
    add("titles","Titles",[T.titles, T.finals, T.big, T.slams, T.atOne, T.different, T.surface, T.countries, T.qTitles, T.llTitles, T.noTitle]);
    add("partners","Partners",[T.wonWith, T.partners]);
    add("matches","Matches",[T.wins, T.rate, T.slamWins, T.events, T.qualified]);
    if(tab!=="Doubles") add("picks","Pick accuracy",()=>recPicks(ctx, disc),true);
    add("seasons","Seasons",[T.seasonTitles, T.seasonWins, T.seasonRate, T.titleSeasons]);
    add("streaks","Streaks",[T.runs, T.consTitles, T.consFinals, T.finalsRun, T.evRuns, T.losing]);
    add("rivalries","Rivalries",[T.rivals, T.oneSided]);
    if(wk) add("rankings","Rankings",wk.specs);
    add("upsets","Upsets",[T.no1Wins, T.top10Wins, T.upsets, T.lowBig, T.lowChamps]);
  }
  page.tiles=page.tiles.filter(Boolean);
  let current=[];
  if(ctx.whole){
    page.now=recNow(tab);
    page.reachSays=`${team?"Teams that played together in the past year":"Ranked players"} closing in on a place in a top 10: the gap is no more than they added in ${ctx.maxYr} or ${ctx.maxYr-1}.`;
    current=recCurrent(page).filter(s=>s.rows.length);
  }
  page.sections.unshift({id:"", label:"Highlights", get:()=>current});
  return page;
}

/* Move to another tab, level, section or table. The bar stays where it was
   if the page had been scrolled past it. */
function recGo(to){
  const bar=document.querySelector("#recordsMount .recbar"), stuck=bar && bar.getBoundingClientRect().top<=1;
  Object.assign(REC_UI, to);
  setHash(recHash()); renderRecords();
  const now=document.querySelector("#recordsMount .recbar");
  if(REC_UI.focus) return;
  if(stuck && now){ now.style.position="static"; const y=now.getBoundingClientRect().top+scrollY; now.style.position=""; scrollTo(0,y); }
}

function renderRecords(){
  if(!viewOn("v-records")) return;
  const mount=$("recordsMount"); if(!mount) return;
  mount.innerHTML="";
  if(!MATCHES.length){
    mount.innerHTML=`<div class="empty"><strong>${LOADING?"Loading\u2026":"No matches loaded"}</strong></div>`;
    return;
  }
  recCss();
  const R=recData(), ctx=R.ctx, page=R.page(REC_UI.tab), lv=REC_UI.level;

  /* the section asked for, or the one holding the table asked for */
  let sec=page.sections.find(s=>s.id===REC_UI.at), table=false;
  if(!sec){
    const holds=s=>s.get().some(t=>recSlug(t.title)===REC_UI.at);
    sec=page.sections.find(s=>!s.late && holds(s)) || page.sections.find(s=>s.late && holds(s));
    if(sec) table=true; else { sec=page.sections[0]; if(ctx.whole) REC_UI.at=""; }
  }

  const topRow=document.createElement("div"); topRow.className="rectop";
  const nav=document.createElement("div"); nav.className="subnav";
  REC_TABS.forEach(([k,label])=>{
    const b=document.createElement("button"); b.type="button"; b.textContent=label;
    b.setAttribute("aria-pressed", String(REC_UI.tab===k));
    /* the same section, or the same table, where the other tab has one */
    b.addEventListener("click",()=>recGo({tab:k, focus:false, at:REC_UI.at && table ? sec.id : REC_UI.at}));
    nav.appendChild(b);
  });
  topRow.append(nav, field("Events", selectOf(REC_LEVELS, lv, v=>recGo({level:v, focus:false, at:table ? sec.id : REC_UI.at}))));
  mount.appendChild(topRow);

  /* which seasons the records cover, as ranges */
  const ranges=[]; let a=null, prev=null;
  ctx.years.forEach(y=>{
    if(prev!==null && y===prev+1){ prev=y; return; }
    if(a!==null) ranges.push(recSpan(a,prev));
    a=y; prev=y;
  });
  if(a!==null) ranges.push(recSpan(a,prev));
  const lede=document.createElement("p"); lede.className="lede"; lede.style.margin="0";
  lede.textContent=`${{atp:"ATP events",ch:"Challengers",all:"Every event"}[lv]}, ${ranges.join(" and ")}. `
    + `Wins and losses are main-draw matches, as on the ${REC_UI.tab==="Singles"?"Players":REC_UI.tab==="Both"?"Players and Teams":"Teams"} tab${REC_UI.tab==="Both"?"s":""}.`;
  mount.appendChild(lede);
  const more=document.createElement("details"); more.className="tnote"; more.style.marginTop="6px";
  const old=ctx.years.length && ctx.years[0]<DETAIL_FROM ? detailNote([String(ctx.years[0])]) : null;
  more.innerHTML=`<summary>What counts</summary><p class="hint">${esc({
    atp:"Grand Slams, Masters, the year-end Finals and the rest of the ATP calendar. Challengers, Futures, the team events (Hopman Cup, WTC Dusseldorf, ATP Cup) and the Australian Open Mixed exhibition are left out.",
    ch:"Challengers, Futures and ITF events, and the Challenger and NextGen Finals.",
    all:"Everything on the site. The Hopman Cup, WTC Dusseldorf and ATP Cup are team titles, and the Australian Open Mixed was an exhibition, so their matches count here but not as titles."}[lv])}
    ${esc("The round robins at the year-end Finals"+(lv==="all"?" and the team events":"")+" are main-draw matches. Winning runs also count qualifying."
      +(lv==="atp"&&REC_UI.tab!=="Teams"?" The ranking lists behind the weeks at no. 1 count every event.":""))}</p>`;
  if(old) more.appendChild(old);
  mount.appendChild(more);

  const bar=document.createElement("div"); bar.className="recbar"; bar.setAttribute("role","group"); bar.setAttribute("aria-label","Record sections");
  let on1=null;
  page.sections.forEach(s=>{
    const b=document.createElement("button"); b.type="button"; b.textContent=s.label; b.setAttribute("aria-pressed", String(s===sec));
    if(s===sec) on1=b;
    b.addEventListener("click",()=>recGo({at:s.id, focus:false}));
    bar.appendChild(b);
  });
  mount.appendChild(bar);
  if(on1) bar.scrollLeft=on1.offsetLeft-bar.offsetLeft-(bar.clientWidth-on1.offsetWidth)/2;

  const top=sec===page.sections[0], specs=sec.get();
  if(top && page.tiles.length){
    const g=document.createElement("div"); g.className="statgrid recstats";
    page.tiles.forEach(([k,v,note,id])=>{
      const c=document.createElement("div"); c.className="stat";
      c.innerHTML=`<span class="k"><button type="button">${esc(k)}</button></span><span class="v">${esc(v)}</span><span class="note">${esc(recWide(note||""))}</span>`;
      c.querySelector("button").addEventListener("click",()=>recGo({at:id, focus:true}));
      g.appendChild(c);
    });
    mount.appendChild(g);
  }
  if(!ctx.whole && top){
    const p=document.createElement("p"); p.className="hint"; p.textContent="What\u2019s new and who is close to a record appear once every season has loaded.";
    mount.appendChild(p);
  }
  if(page.now && specs.length && !top){
    const key=document.createElement("p"); key.className="reckey";
    key.innerHTML=`<span><span class="recmark recnow"></span>${esc(page.nowSays.toLowerCase().replace(/^./,c=>c.toUpperCase()))}</span>`
      + `<span><span class="recmark">\u25b2</span>Places gained in ${page.season}</span><span><span class="recmark">new</span>New to the table in ${page.season}</span>`;
    mount.appendChild(key);
  }
  const grid=document.createElement("div"); grid.className="recgrid";
  specs.forEach(s=>recCard(grid, s, page));
  mount.appendChild(grid);

  /* a link to one table goes to it, and again once every season is in */
  if(table && REC_UI.focus){
    const card=[...grid.children].find(c=>c.dataset.id===REC_UI.at);
    const go=()=>{ if(card && card.isConnected && REC_UI.focus){ card.scrollIntoView({block:"start"}); if(ctx.whole) REC_UI.focus=false; } };
    setTimeout(go,0);
  } else if(ctx.whole) REC_UI.focus=false;
  if(EDIT || location.hash.slice(1).split("/")[0]!=="records") return;
  const h="#"+recHash();
  if(ctx.whole && location.hash!==h) history.replaceState(history.state, "", h);      // no extra step for the back button
}
/* somebody who has started scrolling isn't pulled back to the table */
["wheel","touchmove"].forEach(e=>addEventListener(e,()=>{ REC_UI.focus=false; },{passive:true}));

/* ==================================================================
   MANAGER PAGE
   ================================================================== */
const MANAGER_UI={name:null};
function showManager(name){
  name=mgrName(name);
  MANAGER_UI.name=name;
  setHash(`manager/${enc(name)}`);
  renderManagerPage();
  openView("manager");
}

function renderManagerPage(){
  if(!viewOn("v-manager")) return;
  const mount=$("managerMount"); if(!mount) return;
  mount.innerHTML="";
  const name=MANAGER_UI.name;
  if(!name){
    mount.innerHTML=`<div class="empty"><strong>No manager chosen</strong>
      Click a name on the Managers tab.</div>`;
    return;
  }
  let runs=CALENDAR.filter(c=>c.manager && keyOf(c.manager)===keyOf(name))
    .sort((a,b)=>(b.date||"").localeCompare(a.date||""));
  const h=document.createElement("h3"); h.className="sec"; h.style.margin="0 0 10px";
  h.textContent=mgrName(name);
  mount.appendChild(h);
  /* the same person as a player */
  const plays=["Singles","Doubles"].find(d=>playerMatches(name,d).length);
  if(plays){
    const q=document.createElement("p"); q.className="hint"; q.style.margin="0 0 10px";
    const b=document.createElement("button"); b.type="button"; b.className="linkish"; b.textContent="player page";
    b.addEventListener("click",()=>showPlayer(name,plays));
    q.append("Also plays: see the ", b, "."); mount.appendChild(q);
  }
  const was=[...new Set(runs.map(c=>c.manager))].filter(m=>rawKey(m)!==rawKey(mgrName(name)));
  if(was.length){
    const p=document.createElement("p"); p.className="hint"; p.style.margin="0 0 10px";
    p.textContent=`Includes tournaments run as ${was.join(", ")}.`;
    mount.appendChild(p);
  }
  if(!runs.length){
    mount.insertAdjacentHTML("beforeend", `<div class="empty"><strong>No tournaments</strong></div>`);
    return;
  }

  const all=runs, next=all.filter(toCome).length;
  if(next<all.length) runs=all.filter(c=>!toCome(c));
  const seasons=[...new Set(runs.map(c=>c.season))].sort();
  const tracked=runs.filter(c=>eventMatchCount(c.event,c.season)).length;
  const grid=document.createElement("div"); grid.className="statgrid";
  const kind=k=>runs.filter(c=>runKind(c)===k), most=ranMost(runs);
  const names=list=>{ const by=new Map(); list.forEach(c=>{ const id=tourneyId(c); by.set(id,(by.get(id)||0)+1); });
    return [...by].sort((x,y)=>y[1]-x[1]||x[0].localeCompare(y[0])).map(([e,n])=>n>1?`${e} ${n}`:e).join(", "); };
  [["Tournaments", String(runs.length), `${tracked===runs.length?"all":tracked} with results${next&&next<all.length?`, ${next} more to come`:""}`],
   ["Seasons", String(seasons.length), `${seasons.length>1?seasons[0]+"\u2013":""}${seasons[seasons.length-1]}, ${Math.round(runs.length/seasons.length*10)/10} a season`],
   ["Grand Slams", String(kind("slam").length), names(kind("slam"))],
   ["Masters", String(kind("masters").length), names(kind("masters"))],
   ["Challengers", String(kind("ch").length), ""],
   ...(most && most.n>1 ? [["Ran most", most.id, `${most.n} times`]] : [])
  ].forEach(([k,v,note])=>{
    const c=document.createElement("div"); c.className="stat";
    c.innerHTML=`<span class="k">${esc(k)}</span><span class="v">${esc(v)}</span>
      <span class="note">${esc(note)}</span>`;
    grid.appendChild(c);
  });
  mount.appendChild(grid);

  awardsSection(mount, playerAwards(name).filter(a=>a.role==="Manager" || a.role==="Tournament manager"));
  staffSection(mount, name);

  /* by season, so a long steady run reads differently from one heavy year */
  const perSeason=seasons.slice().reverse().map(s=>({
    season:s, runs:runs.filter(c=>c.season===s)})).map(({season,runs})=>{
      const o={season, events:runs.length, slam:0, masters:0, atp:0, ch:0, team:0}; runs.forEach(c=>o[runKind(c)]++); return o; });
  const sh=document.createElement("h3"); sh.className="sec"; sh.textContent="By season";
  mount.appendChild(sh);
  mount.appendChild(tableOf([{k:"season",h:"Season",cls:"mono"},
    {k:"events",h:"Tournaments",cls:"num"},{k:"slam",h:"Slams",cls:"num"},{k:"masters",h:"Masters",cls:"num"},
    {k:"atp",h:"Other ATP",cls:"num"},{k:"ch",h:"Challengers",cls:"num"},
    ...(perSeason.some(r=>r.team)?[{k:"team",h:"Team / exhibition",cls:"num"}]:[])], perSeason));

  const bySurf=new Map();
  runs.forEach(c=>{
    const s=c.surface||"?";
    bySurf.set(s,(bySurf.get(s)||0)+1);
  });
  const sfh=document.createElement("h3"); sfh.className="sec"; sfh.textContent="By surface";
  mount.appendChild(sfh);
  mount.appendChild(tableOf([{k:"surface",h:"Surface"},{k:"n",h:"Tournaments",cls:"num"}],
    [...bySurf.entries()].sort((a,b)=>b[1]-a[1])
      .map(([s,n])=>({surface:SURFACE_NAME[s]||s||"not recorded", n}))));

  const th=document.createElement("h3"); th.className="sec";
  th.textContent=`Tournaments \u2014 ${all.length}`;
  mount.appendChild(th);
  const won=new Map();
  MATCHES.forEach(m=>{ if(m.round!=="F" || m.stage!=="Main" || m.isBye || isTeamEvent(m.event)) return;
    const k=m.event+"|"+m.season; if(!won.has(k)) won.set(k,{}); if(!won.get(k)[m.disc]) won.get(k)[m.disc]=sideOf(m,"winner"); });
  mount.appendChild(tableOf([
    {k:"name",h:"Tournament",render:r=>{
      const b=document.createElement("button"); b.className="linkish"; b.textContent=r.name;
      b.addEventListener("click",()=>showEvent(r.event,r.season)); return b;}, csv:r=>r.name},
    {k:"season",h:"Season",cls:"mono"},{k:"date",h:"Week",cls:"mono"},
    {k:"s",h:"Singles winner",render:r=>r.s?nameLinks(r.s,"Singles"):r.wait},
    {k:"d",h:"Doubles winner",render:r=>r.d?nameLinks(r.d,"Doubles"):r.cup||r.wait},
    {k:"country",h:"",cls:"ctry"},
    {k:"surfaceName",h:"Surface"},
    {k:"drawStr",h:"Draw",cls:"mono"}],
    all.map(c=>({name:c.name, event:c.event, season:c.season, date:c.date,
      s:(won.get(c.event+"|"+c.season)||{}).Singles, d:(won.get(c.event+"|"+c.season)||{}).Doubles,
      cup:esc(teamTitles().filter(t=>t.event===c.event && t.season===c.season).map(teamTitleText).join("")),
      wait:`<span class="dim">${toCome(c)?"to come":"\u2014"}</span>`,
      country:c.country, surfaceName:SURFACE_NAME[c.surface]||"",
      drawStr:(c.draw||[]).join("/")}))));
}

/* ==================================================================
   FILTERS
   ================================================================== */
const hay = (...v) => v.join(" ").toLowerCase();

const val = id => { const el=$(id); return el ? el.value : ""; };
const setVal = (id,v) => { const el=$(id); if(el) el.value=v; };
/* A match's kind of event, split the way the Players tab splits it: the team
   events and the exhibitions are neither ATP nor Challenger. */
function eventType(m){
  if(allOnly(m.event)) return "team";
  const c=calFor(m.event, m.season);
  return c && c.challenger ? "ch" : "atp";
}
/* The From and To pickers. Both open at the ends of the archive (all time);
   picked the wrong way round, they're read the right way round. */
function yearSpan(fromId, toId){
  let a=val(fromId), b=val(toId);
  if(!a && !b) return "";
  if(a && b && a>b) [a,b]=[b,a];
  return [a,b];
}
function playerRows(){
  const q=val("pQ").trim().toLowerCase(), c=val("pCtry"), s=val("pSurf"), y=yearSpan("pFrom","pTo");
  const now=val("pNow");
  return withRank(derivePlayers(s, y, playerLevel()), "Singles")
    .filter(p=>(!c||p.country===c)&&nowPick(now,p.rankNow)&&(!q||hay(p.player,p.country).includes(q)));
}
function teamRows(){
  const q=val("tQ").trim().toLowerCase(), s=val("tSurf"), y=yearSpan("tFrom","tTo");
  const byPlayer=teamView()==="players";
  const rows=deriveTeams(s, y, teamLevel(), byPlayer), now=val("tNow"), since=yearAgo();
  if(byPlayer) withRank(rows, "Doubles");
  return rows.filter(t=>nowPick(now, byPlayer ? t.rankNow : t.lastOn>=since)
    && (!q||hay(t.team, byPlayer ? t.country : "").includes(q)));
}
/* Both tables read best in playing order rather than alphabetically, so each
   row carries the tournament's calendar date. Rounds sort within a tournament
   so a final sits above the semi-final it came from. */
const roundRank = r => {
  const i = ROUND_ORDER.indexOf(r);
  return i<0 ? 50 : i;
};
function whenOf(event, season){
  const c=calFor(event, season);
  if(c && c.date) return c.date;
  return (season||"0000")+"-99-99";
}

function titleRows(){
  const q=val("ttQ").trim().toLowerCase();
  return deriveTitles().map(t=>({...t, when:whenOf(t.event,t.season)}))
    .filter(t=>!q||hay(t.event,t.season,t.sWinner,t.sFinalist,t.sSF1,t.sSF2,
      t.dWinner,t.dFinalist,t.dSF1,t.dSF2).includes(q));
}

/* ==================================================================
   PLAYERS AND TEAMS: FILTERS, LINKS AND SHARING
   Both tabs work alike: the filters and the sort go into the address, so a
   view can be posted; what is on show can be copied for the forum or made
   into a picture; and on a phone the filters fold away.
   ================================================================== */
const TABS = {
  players:{t:()=>tPlayers, cols:()=>playerCols(), x:"p", ids:{q:"pQ", events:"pLevel", from:"pFrom", to:"pTo",
    country:"pCtry", now:"pNow", surface:"pSurf", min:"pMin"}},
  teams:{t:()=>tTeams, cols:()=>teamCols(), x:"t", ids:{show:"tView", q:"tQ", events:"tLevel", from:"tFrom", to:"tTo",
    now:"tNow", surface:"tSurf", min:"tMin"}}
};
const TAB_START = {events:"atp", show:"teams"};          // everything else starts empty
const tabValue = (name, k) => { const v=val(TABS[name].ids[k]); return v===(TAB_START[k]||"") ? "" : v; };
const sortDir = c => c && c.desc ? -1 : 1;               // which way a first click sorts

/* A link can name seasons that haven't loaded yet, so what it asked for is
   kept, and set again, until everything is in or somebody touches a filter. */
const WANT = {};
function wantTable(name, query){
  const w={};
  query.split("&").forEach(p=>{ const i=p.indexOf("="); if(i<1) return;
    try{ w[p.slice(0,i)]=decodeURIComponent(p.slice(i+1).replace(/\+/g," ")); }catch(e){} });
  if(w.season) w.from=w.to=w.season;
  WANT[name]=w; applyWant(name);
}
function applyWant(name){
  const T=TABS[name], w=WANT[name]; if(!w) return;
  const set=k=>{ const el=$(T.ids[k]); if(!el) return; const v=w[k]||TAB_START[k]||"";
    el.value = el.tagName!=="SELECT" || [...el.options].some(o=>o.value===v) ? v : (TAB_START[k]||""); };
  if(T.ids.show){ set("show"); nowOptions(); }
  Object.keys(T.ids).forEach(k=>{ if(k!=="show") set(k); });
  const c=T.cols().find(c=>c.k===w.sort) || T.cols().find(c=>c.k==="w");
  T.t().sortBy(c.k, sortDir(c)*(w.sort===c.k && w.order==="reverse" ? -1 : 1));
  levelNotes();
  if(msAllLoaded()) delete WANT[name];
}
function tableHash(name){
  const T=TABS[name], st=T.t().state, out=[], add=(k,v)=>{ if(v) out.push(k+"="+encodeURIComponent(v)); };
  const from=tabValue(name,"from"), to=tabValue(name,"to"), one=from && from===to;
  if(one) add("season",from);
  Object.keys(T.ids).forEach(k=>{ if(!(one && (k==="from"||k==="to"))) add(k, k==="q" ? tabValue(name,k).trim() : tabValue(name,k)); });
  const c=T.cols().find(c=>c.k===st.key);
  if(c && (c.k!=="w" || st.dir!==-1)){ add("sort",c.k); if(st.dir!==sortDir(c)) add("order","reverse"); }
  return name+(out.length ? "/"+out.join("&") : "");
}

/* Percentages reward a handful of matches, so sorting by one leaves out the
   short records: 10 matches a season for a player, up to 50, and half that for
   a pair. Fewer where hardly anyone would be left. A number picked in the
   filter always counts, whatever the sort. */
const PCT_SORTS = new Set(["pct","bestSurface"]);
const MIN_NOW = {};
function screenRows(name, rows, st){
  const T=TABS[name], pick=val(T.ids.min), n=x=>rows.filter(r=>r.w+r.l>=x);
  MIN_NOW[name]=null;
  if(pick){ const m=+pick; if(m<=1) return rows; MIN_NOW[name]={m, auto:false}; return n(m); }
  if(!PCT_SORTS.has(st.key)) return rows;
  const span=yearSpan(T.ids.from,T.ids.to)||["",""], all=[...$(T.ids.from).options].map(o=>o.value).filter(Boolean);
  const years=+(span[1]||all[all.length-1]||0) - +(span[0]||all[0]||0) + 1;
  const pair=name==="teams" && teamView()==="teams";
  let m=Math.min(pair?25:50, (pair?5:10)*Math.max(1,years));
  while(m>2 && n(m).length<10) m=Math.ceil(m/2);
  const kept=n(m);
  if(kept.length<rows.length) MIN_NOW[name]={m, auto:true, hid:rows.length-kept.length};
  return kept;
}

/* the filters in words, biggest first */
function tableWords(name){
  const T=TABS[name], v=k=>tabValue(name,k), span=yearSpan(T.ids.from,T.ids.to), min=MIN_NOW[name];
  const pl=name==="players" || teamView()==="players", now=v("now"), q=v("q").trim();
  return [
    !span ? "all seasons" : span[0]===span[1] ? span[0] : span[0]&&span[1] ? `${span[0]}\u2013${span[1]}` : span[0] ? `since ${span[0]}` : `up to ${span[1]}`,
    (EVENT_LEVELS.find(l=>l[0]===(val(T.ids.events)||"atp"))||["",""])[1],
    v("surface") ? SURFACE_NAME[v("surface")].toLowerCase() : "",
    T.ids.country && v("country") ? v("country") : "",
    now==="1" ? (pl?"ranked now":"played together in the past year") : now==="0" ? (pl?"not ranked now":"not together in the past year") : "",
    q ? `\u201c${q}\u201d` : "",
    min ? `at least ${min.m} matches` : ""].filter(Boolean);
}
const SORT_SAYS = {w:"Most wins", l:"Most losses", pct:"Best win rate", titles:"Most titles", slams:"Most Grand Slam titles",
  masters:"Most Masters titles", finals:"Most finals lost", sfs:"Most semifinals lost", picks:"Best picks against the average",
  sets:"Best set scores against the average", played:"Most tournaments", top10:"Most wins against the top 10", asQ:"Most wins as a qualifier",
  asLL:"Most wins as a lucky loser", qual:"Most qualifying wins", qualified:"Most times qualified", streak:"Longest winning runs",
  surf_H:"Most wins on hard courts", surf_CL:"Most wins on clay", surf_G:"Most wins on grass", surf_IH:"Most wins on indoor hard",
  bestSurface:"Best win rate on one surface", partners:"Most partners", rankNow:"Highest ranked now", high:"Highest career ranking",
  lastTitle:"Latest titles", lastOn:"Last played", active:"First to play"};
function tableHead(name){
  const T=TABS[name], st=T.t().state, c=T.cols().find(c=>c.k===st.key)||{}, usual=st.dir===sortDir(c);
  const who=name==="players" ? "Singles players" : teamView()==="players" ? "Doubles players" : "Doubles teams";
  return {who, title:usual && SORT_SAYS[c.k] ? SORT_SAYS[c.k] : c.k==="player"||c.k==="team"||c.k==="country" ? "By "+c.h.toLowerCase() : `${c.h}, from the bottom`,
    words:tableWords(name)};
}
/* the top of the table with the columns that say it best: the record, the
   titles, and whatever it is sorted by */
function tableTop(name, n){
  const T=TABS[name], cols=T.cols(), key=T.t().state.key, by=cols.find(c=>c.k===key), first=cols.find(c=>c.k==="player"||c.k==="team");
  const plain=c=>({...c, render:r=>esc(c.csv ? c.csv(r) : r[c.k]===""||r[c.k]==null ? "\u2014" : r[c.k])});
  const out=[{k:"_rk",h:"#",cls:"rk",csv:r=>r._rk}, {...first, render:r=>esc(first.csv(r))},
    {k:"rec",h:"W\u2013L",cls:"num",render:r=>`${r.w}\u2013${r.l}`,csv:r=>`${r.w}\u2013${r.l}`},
    plain(cols.find(c=>c.k==="pct")), ...(cols.some(c=>c.k==="titles") ? [plain(cols.find(c=>c.k==="titles"))] : [])];
  if(by && !["w","l","pct","titles",first.k].includes(key)) out.push({...plain(by), cls:((by.cls||"")+" rv").trim(),
    ...(key==="picks"||key==="sets" ? {render:r=>signed(r[key]), csv:r=>signed(r[key])} : key==="rankNow"||key==="high" ? {render:r=>r[key]===""?"\u2014":"#"+r[key], csv:r=>r[key]===""?"\u2014":"#"+r[key]} : {})});
  else out.forEach(c=>{ if(c.k===key || (c.k==="rec" && (key==="w"||key==="l"))) c.cls=((c.cls||"num")+" rv").trim(); });
  return {cols:out, rows:T.t().all().slice(0,n).map((r,i)=>({...r, _rk:i+1}))};
}
function tablePost(name){
  const h=tableHead(name), t=tableTop(name,25);
  return mtfTable(`${h.who}: ${h.title.charAt(0).toLowerCase()+h.title.slice(1)} (${h.words.join(", ")})`, t.cols, t.rows, siteLink(tableHash(name)));
}
function tabPicture(name){
  const h=tableHead(name), t=tableTop(name,10), wrap=tableOf(t.cols, t.rows), first=wrap.querySelector("tbody tr");
  if(first) first.classList.add("rec1");
  const note=h.words.join(" \u00b7 ");
  return tablePicture(h.who, h.title, note.charAt(0).toUpperCase()+note.slice(1), wrap.querySelector("table"));
}

/* after every redraw: the line above the table, the count on the Filters
   button and the address */
function afterTable(name, st){
  const T=TABS[name], stat=$(T.x+"Stat"), n=T.t().all().length, min=MIN_NOW[name];
  if(stat){
    const pl=name==="players"||teamView()==="players", one=n===1;
    stat.textContent = MATCHES.length ? `${n.toLocaleString()} ${pl?(one?"player":"players"):(one?"team":"teams")} \u00b7 ${tableWords(name).join(" \u00b7 ")}` : "";
    if(min && min.auto){
      const b=document.createElement("button"); b.type="button"; b.className="linkish"; b.textContent=`show the other ${min.hid.toLocaleString()} too`;
      b.addEventListener("click",()=>{ $(T.ids.min).value="1"; delete WANT[name]; T.t().render(); });
      stat.append(", as it is sorted by a percentage (", b, ")");
    }
  }
  const fold=$(T.x+"Fold");
  if(fold){ const set=Object.keys(T.ids).filter(k=>k!=="q"&&k!=="show"&&tabValue(name,k)).length; fold.textContent=`Filters${set?` (${set})`:""}`; }
  if(EDIT || WANT[name] || !viewOn("v-"+name) || location.hash.slice(1).split("/")[0]!==name) return;
  const h="#"+tableHash(name);
  if(location.hash!==h) history.replaceState(history.state, "", h);          // no extra step for the back button
}
function wireTable(name){
  const T=TABS[name], tools=$(T.x+"Tools"), fold=$(T.x+"Fold"), box=$(T.x+"Controls");
  tabCss();
  Object.values(T.ids).forEach(id=>["input","change"].forEach(e=>on(id,e,()=>{ delete WANT[name]; })));
  if(fold && box) fold.addEventListener("click",()=>{ const o=box.classList.toggle("open"); fold.setAttribute("aria-expanded",String(o)); });
  if(!tools) return;
  const link=document.createElement("button"); link.type="button"; link.className="btn sm"; link.textContent="Copy link";
  link.title="Copy a link to this table with these filters";
  link.addEventListener("click",()=>copyText(siteLink(tableHash(name))).then(()=>{ link.textContent="Copied"; },()=>{ link.textContent="Couldn\u2019t copy"; })
    .then(()=>setTimeout(()=>{ link.textContent="Copy link"; },1800)));
  tools.prepend(link, mtfButton(()=>tablePost(name)), pictureButton(()=>{ const h=tableHead(name);
    return {title:`${h.who}: ${h.title}`, file:[h.who, h.title, ...h.words.slice(0,3)], make:()=>tabPicture(name)}; }, "", undefined, true));
}
function tabCss(){
  if($("tabCss")) return;
  const st=document.createElement("style"); st.id="tabCss";
  st.textContent=`
.foldbtn{display:none}
.tbar{display:flex;flex-wrap:wrap;justify-content:space-between;align-items:center;gap:8px 18px;margin:12px 0 6px}
.tstat{margin:0;font-size:13px;color:var(--slate);flex:1 1 320px}
.ttools{display:flex;gap:8px}
.ttools .btn{white-space:nowrap}
.tnote{margin:0 0 6px;font-size:12px;color:var(--slate)}
.tnote summary{cursor:pointer;width:max-content}
.tnote summary:hover{color:var(--ball)}
.tnote .hint{margin:4px 0 8px}
@media(max-width:700px){
  .controls.fold{gap:10px}
  .controls.fold:not(.open) .field:not(.keep){display:none}
  .controls.fold .grow{min-width:120px}
  .controls.fold .foldbtn{display:inline-block}
  .controls.fold.open .field:not(.keep){width:calc(50% - 5px) !important}
  .controls.fold.open .field:not(.keep) select{width:100%}
  .ttools{overflow-x:auto;max-width:100%}
  .tstat{flex-basis:100%}
  #v-players .tablescroll th:first-child,#v-players .tablescroll td:first-child,
  #v-teams .tablescroll th:first-child,#v-teams .tablescroll td:first-child{position:sticky;left:0;z-index:1;background:var(--court)}
  #v-players .tablescroll th:first-child,#v-teams .tablescroll th:first-child{z-index:3}
  #v-teams .tablescroll td:first-child{white-space:normal;min-width:130px;max-width:150px;line-height:1.45}
}
`;
  document.head.appendChild(st);
}

/* ==================================================================
   MATCHES
   Every match, newest first, under the tournament it was played at. The
   search reads names (old ones too, in any order, with or without accents),
   seasons, tournaments, countries and words like "final" or "clay"; the
   filters do the rest. Both go into the address, so a view can be posted.
   ================================================================== */
const MF_START = {q:"", from:"", to:"", game:"", events:"", event:"", round:"", surface:"", result:"", sort:"new"};
const MF = {...MF_START};
const M_PAGE = 100;
let M_SHOW = M_PAGE, M_IX = null, M_ALL = [], M_WAIT = 0;

const MF_WORDS = {
  game:[["","Both"],["Singles","Singles"],["Doubles","Doubles"]],
  events:[["","All events"],["atp","ATP"],["ch","Challengers"],["team","Team/exhibition","team events and exhibitions"]],
  round:[["","All rounds"],["main","Main draw"],["qual","Qualifying"],["F","Finals"],["SF","Semifinals"],["QF","Quarterfinals"],["R16","R16"],["R32","R32"],
    ["R64","R64"],["R128","R128"],["RR","Round robins"],["QFR","Final qualifying round"],["QR3","QR3"],["QR2","QR2"],["QR1","QR1"]],
  result:[["","Any result"],["upset","Upsets","upsets, where the lower ranked player won"],["top10","Beat a top 10","wins over the top 10"],["no1","Beat the no. 1","wins over the no. 1"],["level","Level on picks","level on right picks"]],
  sort:[["new","Latest first"],["old","Oldest first"],["high","Most right picks","most right picks first"],["margin","Biggest margin","biggest margin first"],["upset","Biggest upset","biggest upset first"]]};

/* "Björki", "lucian_iasi" and "Mr.schumacher" as somebody might type them */
const MF_FOLD = new Map();
function mFold(s){
  let f=MF_FOLD.get(s);
  if(f===undefined) MF_FOLD.set(s, f=String(s).normalize("NFD").replace(/\p{M}/gu,"").toLowerCase().replace(/[_\/]/g," ").replace(/[^\p{L}\p{N} ]/gu,"").replace(/\s+/g," ").trim());
  return f;
}

/* What the search and the filters look at, worked out once: each side's
   players and names, and what the calendar says of each tournament. */
function mIndex(){
  const key=[MATCHES.length, REG.size, ALIAS.size, CALENDAR.length].join("|");
  if(M_IX && M_IX.key===key) return M_IX;
  const sides=new Map(), evs=new Map(), raw=new Map(), fold=new Map(), names=new Set(), codes=new Set();
  const learn=(name,k)=>{ raw.set(rawKey(name),k); const f=mFold(name); if(f){ if(!fold.has(f)) fold.set(f,new Set()); fold.get(f).add(k); } };
  const sideFor=(s,dbl)=>{
    const id=(dbl?"D":"S")+s; let e=sides.get(id);
    if(!e){
      const ps=(dbl ? String(s).split("/") : [String(s)]).map(p=>p.trim()).filter(p=>p && !isByeName(p)), ks=ps.map(keyOf);
      ps.forEach((p,i)=>{ learn(p,ks[i]); learn(canonName(p),ks[i]); });
      sides.set(id, e={keys:ks, text:" "+ps.flatMap(p=>[mFold(p),mFold(canonName(p))]).join(" ")+" "});
    }
    return e;
  };
  const evFor=m=>{
    const id=m.event+"|"+m.season; let e=evs.get(id);
    if(!e){ names.add(m.event);
      evs.set(id, e={type:eventType(m), surface:surfaceOf(m), date:whenOf(m.event,m.season), rr:matchBucket({...m,stage:"Qualifying"})==="main", fold:mFold(m.event)}); }
    return e;
  };
  const rows=MATCHES.map(m=>{ const dbl=m.disc==="Doubles", ev=evFor(m); [m.winnerCountry,m.loserCountry].forEach(c=>{ if(c) codes.add(c); });
    return {m, ev, w:sideFor(m.winner,dbl), l:sideFor(m.loser,dbl), round:m.stage!=="Main"&&ev.rr?"RR":m.round, main:m.stage==="Main"||ev.rr}; });
  /* the latest tournament first, and in it the final before the rounds that led to it */
  rows.sort((a,b)=>a.ev.date!==b.ev.date ? (a.ev.date<b.ev.date?1:-1) : a.m.event!==b.m.event ? (a.m.event<b.m.event?-1:1)
    : roundRank(a.m.round)-roundRank(b.m.round) || (a.m.disc<b.m.disc?1:a.m.disc>b.m.disc?-1:0) || (a.m.id||0)-(b.m.id||0));
  ALIAS.forEach((to,from)=>{ if(!raw.has(from)) raw.set(from, keyOf(from)); });
  const cc=new Set(); codes.forEach(c=>c.split("/").forEach(x=>{ if(/^[A-Z]{3}$/.test(x.trim())) cc.add(x.trim().toLowerCase()); }));
  const n=new Map(); rows.forEach(r=>{ if(!r.m.isBye) [r.w,r.l].forEach(s=>s.keys.forEach(k=>n.set(k,(n.get(k)||0)+1))); });
  return (M_IX={key, rows, raw, fold, n, events:[...names].map(n=>[n,mFold(n)]), codes:cc});
}

/* The search as a list of conditions, all of which have to hold. The longest
   run of words that is somebody's name, or a tournament's, is taken whole:
   "Taz Warrior 2015" is one player and one season. */
const M_ROUNDS = {final:"F",finals:"F",f:"F",semifinal:"SF",semifinals:"SF",semi:"SF",semis:"SF",sf:"SF",quarterfinal:"QF",quarterfinals:"QF",qf:"QF",
  r16:"R16",r32:"R32",r64:"R64",r128:"R128",rr:"RR",qfr:"QFR",qr1:"QR1",qr2:"QR2",qr3:"QR3"};
const M_SURF = {clay:["CL"],grass:["G"],hard:["H"],indoor:["IH"],indoors:["IH"]};
function mParse(q){
  const ix=mIndex(), words=String(q).toLowerCase().replace(/_/g," ").replace(/\//g," / ").replace(/\bindoor hard\b/g,"indoor").split(/\s+/).filter(Boolean), out=[]; let join=false;
  for(let i=0;i<words.length;){
    if(words[i]==="/"){ join=true; i++; continue; }
    let c=null, n=0;
    for(let len=Math.min(5,words.length-i);len>0 && !c;len--){
      const part=words.slice(i,i+len); if(part.includes("/")) continue;
      const text=part.join(" "), f=mFold(text), keys=ix.raw.has(text) ? new Set([ix.raw.get(text)]) : ix.fold.get(f);
      const evs=f.length>2 ? ix.events.filter(e=>e[1]===f || e[1].startsWith(f+" ")).map(e=>e[0]) : [];
      if(keys || evs.length) c={keys, events:evs.length?new Set(evs):null, text:f}, n=len;
    }
    const w=words[i], one=n<2;
    if(!c && /^(v|vs\.?|against|and|&|the|at|in)$/.test(w)){ i++; continue; }
    if(!c) c={text:mFold(w), loose:true}, n=1;
    if(one){                                                       // a single word can mean more than a name
      if(/^(19|20)\d\d$/.test(w)) c={season:w, keys:c.keys, text:w};
      if(M_ROUNDS[w]) c.round=M_ROUNDS[w];
      if(M_SURF[w]) c.surface=M_SURF[w]; if(w==="singles"||w==="doubles") c.game=w==="singles"?"Singles":"Doubles";
      if(w==="qualifying"||w==="qualifiers") c.qual=true;
      if(/^challengers?$/.test(w)) c.type="ch"; if(w==="atp") c.type="atp";
      if(c.round || c.surface || c.game || c.qual || c.type) c.loose=false;           // "final" isn't The Final Boss
      if(ix.codes.has(w)) c.country=w.toUpperCase();
    }
    if(c.text || c.keys){ const last=out[out.length-1];
      if(join && last && !last.season) out[out.length-1]={side:[...(last.side||[last]), c]}; else out.push(c); }
    join=false; i+=n;
  }
  return out;
}
const mSideHas = (s,c) => !!(c.keys && s.keys.some(k=>c.keys.has(k))) || !!(c.loose && c.text && (c.text.length<4 ? s.text.includes(" "+c.text) : s.text.includes(c.text)));
function mHolds(r, c){
  if(c.side) return c.side.every(x=>mSideHas(r.w,x)) || c.side.every(x=>mSideHas(r.l,x));
  if(mSideHas(r.w,c) || mSideHas(r.l,c)) return true;
  if(c.events && c.events.has(r.m.event)) return true;
  if(c.season && r.m.season===c.season) return true;
  if(c.round && r.round===c.round) return true;
  if(c.surface && c.surface.includes(r.ev.surface)) return true;
  if(c.game && r.m.disc===c.game) return true;
  if(c.qual && !r.main) return true;
  if(c.type && r.ev.type===c.type) return true;
  if(c.country && (String(r.m.winnerCountry).includes(c.country) || String(r.m.loserCountry).includes(c.country))) return true;
  if(!c.loose) return false;
  return c.text.length<4 ? (" "+r.ev.fold).includes(" "+c.text) || c.text===String(r.m.winnerSeed).toLowerCase() || c.text===String(r.m.loserSeed).toLowerCase() : r.ev.fold.includes(c.text);
}
/* who the search is about: one player, or one pair */
const mOne = c => c && !c.events && !c.season && !c.country && !c.round && !c.surface && !c.game && !c.type && !c.qual && c.keys && c.keys.size===1 ? [...c.keys][0] : null;
function mSubject(conds){
  const people=conds.map(c=>c.side ? c.side.map(mOne) : [mOne(c)]).filter(k=>k.every(Boolean));
  return people.length===1 ? {keys:people[0], name:people[0].map(k=>canonName(k)).join(" / ")} : null;
}

/* "chris" is Chris., but it could have been the start of Chris 84 */
function mOthers(conds){
  const c=conds.length===1 && conds[0], k=mOne(c); if(!k || c.text.includes(" ") || c.text.length<3) return [];
  const ix=mIndex(), out=new Set(); ix.fold.forEach((keys,f)=>{ if(f!==c.text && f.startsWith(c.text)) keys.forEach(x=>{ if(x!==k) out.add(x); }); });
  return [...out].sort((a,b)=>(ix.n.get(b)||0)-(ix.n.get(a)||0)).slice(0,4).map(x=>canonName(x));
}

const mRank = v => Number(v)>0 ? Number(v) : 0;
const M_RESULT = {
  upset:r=>mRank(r.m.winnerRank) && mRank(r.m.loserRank) && mRank(r.m.winnerRank)>mRank(r.m.loserRank),
  top10:r=>mRank(r.m.loserRank) && mRank(r.m.loserRank)<=10, no1:r=>mRank(r.m.loserRank)===1,
  level:r=>r.m.winnerScore===r.m.loserScore && r.m.winnerScore>0};
const M_SORT = {high:r=>+r.m.winnerScore, margin:r=>r.m.winnerScore-r.m.loserScore,
  upset:r=>mRank(r.m.winnerRank)&&mRank(r.m.loserRank) ? mRank(r.m.winnerRank)-mRank(r.m.loserRank) : -1e6};
function mFind(){
  const f=MF, [from,to]=f.from && f.to && f.from>f.to ? [f.to,f.from] : [f.from,f.to], conds=mParse(f.q), res=M_RESULT[f.result];
  const rows=mIndex().rows.filter(r=>{ const m=r.m;
    return (EDIT || !m.isBye) && (!from||m.season>=from) && (!to||m.season<=to) && (!f.game||m.disc===f.game) && (!f.events||r.ev.type===f.events)
      && (!f.event||m.event===f.event) && (!f.surface||r.ev.surface===f.surface)
      && (!f.round||(f.round==="main"?r.main:f.round==="qual"?!r.main:r.round===f.round)) && (!res||(!m.isBye && res(r))) && conds.every(c=>mHolds(r,c)); });
  const by=M_SORT[f.sort];
  if(f.sort==="old") rows.reverse(); else if(by) rows.sort((a,b)=>by(b)-by(a));
  return {rows, conds};
}

/* the address, and the filters in words */
function mHash(){
  const out=[]; Object.keys(MF_START).forEach(k=>{ const v=String(MF[k]).trim(); if(v && v!==MF_START[k]) out.push(k+"="+encodeURIComponent(v)); });
  return "matches"+(out.length?"/"+out.join("&"):"");
}
function mFromHash(query){
  Object.assign(MF, MF_START); M_SHOW=M_PAGE;
  String(query||"").split("&").forEach(p=>{ const i=p.indexOf("="), k=p.slice(0,i); if(i<1) return;
    let v=""; try{ v=decodeURIComponent(p.slice(i+1).replace(/\+/g," ")); }catch(e){ return; }
    if(k==="season") MF.from=MF.to=v; else if(k in MF_START && (!MF_WORDS[k] || MF_WORDS[k].some(o=>o[0]===v))) MF[k]=v; });
}
function openMatches(want){ Object.assign(MF, MF_START, want); M_SHOW=M_PAGE; setHash(mHash()); openView("matches"); }
function mWords(){
  const f=MF, say=(k,v)=>{ const o=MF_WORDS[k].find(o=>o[0]===v)||["",""]; return o[2]||o[1]; }, low=s=>s.charAt(0).toLowerCase()+s.slice(1);
  return [!f.from&&!f.to?"":f.from===f.to?f.from:f.from&&f.to?`${f.from<f.to?f.from:f.to}\u2013${f.from<f.to?f.to:f.from}`:f.from?(+f.from===Math.max(...loadedYears())?f.from:`since ${f.from}`):`up to ${f.to}`,
    f.event, f.game?f.game.toLowerCase():"", f.events?(f.events==="atp"?"ATP events":low(say("events",f.events))):"", f.surface?SURFACE_NAME[f.surface].toLowerCase():"",
    f.round?(/^R\d|^Q/.test(f.round)?f.round:low(say("round",f.round))):"", f.result?low(say("result",f.result)):"", f.sort!=="new"?low(say("sort",f.sort)):""].filter(Boolean);
}

/* names in the order they were posted, which is the order of the countries */
const mNames = (m,s) => (m.disc==="Doubles" ? String(m[s]).split("/") : [String(m[s])]).map(p=>isByeName(p.trim())?"Bye":canonName(p.trim())).join("/");
const mCountry = c => { const p=String(c||"").split("/").map(x=>x.trim()).filter(x=>x && !/\?/.test(x)); return p.length===2 && p[0]===p[1] ? p[0] : p.join("/"); };
const mSRs = m => (+m.winnerSC||+m.loserSC) ? `${m.winnerSC}\u2013${m.loserSC}` : "";
const mScore = m => m.isBye ? "" : (+m.winnerScore||+m.loserScore||EDIT) ? `${m.winnerScore}\u2013${m.loserScore}` : "";
/* The download has a column for everything. */
const MATCH_COLS = [
  {k:"event",h:"Event"}, {k:"season",h:"Season"}, {k:"disc",h:"Discipline"},
  {k:"stage",h:"Stage",csv:r=>r.stage!=="Main" && isMainDraw(r)?"Main":r.stage}, {k:"round",h:"Round",csv:r=>roundOf(r)},
  ...["winner","loser"].flatMap(s=>{ const S=s==="winner"?"Winner":"Loser"; return [{k:s+"Seed",h:S+" Seed"}, {k:s,h:S,csv:r=>mNames(r,s)}, {k:s+"Country",h:S+" Country",csv:r=>r[s+"Country"]==="/"?"":r[s+"Country"]}]; }),
  {k:"winnerScore",h:"Winner Score"}, {k:"loserScore",h:"Loser Score"},
  {k:"winnerSC",h:"Winner SRs",csv:r=>mSRs(r)?r.winnerSC:""}, {k:"loserSC",h:"Loser SRs",csv:r=>mSRs(r)?r.loserSC:""},
  {k:"winnerRank",h:"Winner Rank",csv:r=>mRank(r.winnerRank)||""}, {k:"loserRank",h:"Loser Rank",csv:r=>mRank(r.loserRank)||""},
  {k:"surface",h:"Surface",csv:r=>SURFACE_NAME[surfaceOf(r)]||""}, {k:"type",h:"Event Type",csv:r=>({atp:"ATP",ch:"Challenger",team:"Team/Exhibition"})[eventType(r)]}];

function mCss(){
  if($("mCss")) return;
  const st=document.createElement("style"); st.id="mCss";
  st.textContent=`
#v-matches .controls .sel{width:138px}
#v-matches .tstat .linkish{margin-left:4px}
#v-matches .malso{display:block;font-size:12px;margin-top:3px}
.mtab td{vertical-align:top;white-space:normal;padding:8px 14px 8px 0}
.mtab th{cursor:default;padding-left:0;padding-right:14px}
.mtab th:hover{color:var(--slate)}
.mtab td.rnd{white-space:nowrap;width:64px;padding-top:10px}
.mtab td.sco{white-space:nowrap;width:104px;font-family:"IBM Plex Mono",monospace;font-variant-numeric:tabular-nums}
.mtab .side{width:34%}
.mtab th small{font-size:inherit;opacity:.65;margin-left:3px}
.mtab td.sco small{color:var(--slate);font-size:11px;margin-left:7px}
.mtab td small.x{font-family:"IBM Plex Mono",monospace;font-size:10.5px;color:var(--slate);margin-left:8px;white-space:nowrap}
.mtab td.won{font-weight:600}
.mtab td.won small{font-weight:400}
.mtab .sd{font-weight:400;color:var(--slate)}
.mtab tr.sub td{padding:20px 0 6px;border-bottom-color:var(--rule-strong);font-family:"Barlow Condensed",sans-serif;font-weight:600;font-size:18px;letter-spacing:.02em}
.mtab tr.sub:first-child td{padding-top:12px}
.mtab tr.sub .linkish{border-bottom:0}
.mtab tr.sub small{font-family:"IBM Plex Sans",sans-serif;font-weight:400;font-size:12px;color:var(--slate);letter-spacing:0;margin-left:10px}
.mres{display:inline-block;width:14px;margin-right:6px;font-family:"IBM Plex Mono",monospace;font-size:11px;font-weight:600;color:var(--slate)}
.mres.w{color:var(--ball)}
.mtab .ph{display:none}
.mmore{margin:16px 0 0}
@media(max-width:700px){
  #v-matches .controls.fold .sel{width:auto}
  .mtab td,.mtab th{padding-right:9px}
  .mtab td:last-child,.mtab th:last-child{padding-right:0}
  .mtab{font-size:13px;table-layout:fixed}
  .mtab th.hR{width:47px} .mtab th.hS{width:62px} .mtab th.hT{width:25%}
  .mtab th small{display:none}
  .mtab td{overflow-wrap:anywhere}
  .mtab.flat .rnd,.mtab.flat .hR{display:none}
  .mtab.flat .ph{display:block;margin-top:2px;font-family:"IBM Plex Mono",monospace;font-size:11px;color:var(--ball)}
  .mtab td.rnd,.mtab td.sco,.mtab .side{width:auto}
  .mtab td.sco small{display:block;margin-left:0}
  .mtab td small.x{display:block;margin:2px 0 0}
  .mres{display:block;width:auto;margin:2px 0 0}
}
`;
  document.head.appendChild(st);
}

/* one side: the seed, the names, then the country and the rank at the time */
function mSide(m, s){
  const w=document.createElement("span"), seed=String(m[s+"Seed"]||"").trim(), bye=String(m[s]).split("/").every(p=>isByeName(p.trim()));
  if(seed){ const d=document.createElement("span"); d.className="sd"; d.textContent=`(${seed}) `; w.append(d); }
  w.append(bye ? "Bye" : nameLinks(m[s], m.disc));
  const rk=mRank(m[s+"Rank"]), x=[mCountry(m[s+"Country"]), rk?"#"+rk:""].filter(Boolean).join(" \u00b7 ");
  if(x && !bye){ const d=document.createElement("small"); d.className="x"; d.textContent=x; w.append(d); }
  return w;
}
/* The table of what was found, under tournament headings when it is in date
   order. "plain" is the version for a picture: no links, countries or ranks. */
function mTable(rows, subject, plain){
  const dated=MF.sort==="new"||MF.sort==="old", t=document.createElement("table"); t.className="mtab"+(dated?"":" flat");
  const heads=[...(dated?[]:["Tournament"]),"Round","Winner","Score","Loser"], tr0=document.createElement("tr");
  heads.forEach(h=>{ const th=document.createElement("th"); th.className="nosort h"+h[0]; th.textContent=h; if(h==="Score"&&!plain) th.insertAdjacentHTML("beforeend"," <small>SRs</small>"); tr0.appendChild(th); });
  if(EDIT && !plain){ const th=document.createElement("th"); th.className="nosort editcol"; tr0.appendChild(th); }
  t.createTHead().appendChild(tr0); const tb=t.createTBody(); let at=null;
  const td=(tr,cls,node)=>{ const d=document.createElement("td"); d.className=cls; d.append(node); tr.appendChild(d); return d; };
  const evLink=m=>{ if(plain) return h2hAt(m); const b=document.createElement("button"); b.type="button"; b.className="linkish"; b.textContent=h2hAt(m); b.title="Open the draw"; b.addEventListener("click",()=>showEvent(m.event,m.season)); return b; };
  rows.forEach(r=>{ const m=r.m, id=m.event+"|"+m.season;
    if(dated && id!==at){ at=id; const g=document.createElement("tr"); g.className="sub"; const d=td(g,"",evLink(m)); d.colSpan=heads.length+(EDIT&&!plain?1:0);
      const note=[SURFACE_NAME[r.ev.surface]||"", r.ev.type==="ch"?"Challenger":r.ev.type==="team"?"Team event or exhibition":""].filter(Boolean).join(" \u00b7 ");
      if(note && !plain){ const s=document.createElement("small"); s.textContent=note; d.append(s); } tb.appendChild(g); }
    const tr=document.createElement("tr");
    if(!dated){ const d=td(tr,"",evLink(m)); if(!plain){ const s=document.createElement("small"); s.className="ph"; s.textContent=r.round; d.append(s); } }
    const c=td(tr,"rnd",r.round);
    if(subject && !plain){ const won=subject.keys.every(k=>r.w.keys.includes(k)), e=document.createElement("span"); e.className="mres"+(won?" w":""); e.textContent=won?"W":"L"; e.title=`${subject.name} ${won?"won":"lost"}`; c.prepend(e); }
    const side=s=>plain ? ((m[s+"Seed"]?`(${m[s+"Seed"]}) `:"")+h2hName(mNames(m,s))) : mSide(m,s);
    td(tr,"side won",side("winner"));
    const sc=td(tr,"sco"+(plain?" mono":""), mScore(m)||"\u2014"), sr=mSRs(m); if(!mScore(m)) sc.title=m.isBye?"":"No score was kept";
    if(sr){ if(plain) sc.append(m.winnerScore===m.loserScore?` (${sr})`:""); else { const s=document.createElement("small"); s.textContent=sr; s.title="SRs: right set scores"; sc.append(s); } }
    td(tr,"side lose",side("loser"));
    if(EDIT && !plain) td(tr,"editcol",mEdit(m));
    tb.appendChild(tr); });
  return t;
}
/* the editor's two buttons, which work on the match itself */
function mEdit(r){
  const b=document.createElement("button"); b.className="flip"; b.textContent="\u21C5";
  b.title="Swap winner and loser";
  b.setAttribute("aria-label",`Swap winner and loser for ${mNames(r,"winner")} against ${mNames(r,"loser")}`);
  b.addEventListener("click",()=>{ swapRow(r); markDirty(); refreshAll(); });
  const x=document.createElement("button"); x.className="flip"; x.textContent="\u00d7";
  x.title="Remove this match";
  x.setAttribute("aria-label",`Remove ${mNames(r,"winner")} against ${mNames(r,"loser")}`);
  x.addEventListener("click",()=>{ snapshot("match removal"); removeMatches([r]); markDirty(); refreshAll(); });
  const wrap=document.createElement("span"); wrap.append(b, x); return wrap;
}

/* The controls are made once and kept, so typing is never interrupted. */
function mControls(){
  const mount=$("matchesMount"); if(!mount || $("mControls")) return !!mount;
  tabCss(); mCss();
  const bar=document.createElement("div"); bar.className="controls fold"; bar.id="mControls";
  const set=(k,v,wait)=>{ MF[k]=v; M_SHOW=M_PAGE; clearTimeout(M_WAIT); if(wait) M_WAIT=setTimeout(renderMatches,180); else renderMatches(); };
  const q=document.createElement("input"); q.type="text"; q.id="mQ"; q.autocomplete="off"; q.spellcheck=false; q.placeholder="Players, tournament, season\u2026";
  q.addEventListener("input",()=>set("q",q.value,true)); q.addEventListener("change",()=>{ if(MF.q!==q.value || M_WAIT) set("q",q.value); });
  const fold=document.createElement("button"); fold.type="button"; fold.className="btn foldbtn"; fold.id="mFold"; fold.textContent="Filters"; fold.setAttribute("aria-expanded","false"); fold.setAttribute("aria-controls","mControls");
  fold.addEventListener("click",()=>fold.setAttribute("aria-expanded",String(bar.classList.toggle("open"))));
  const sel=(k,id,label,opts,cls)=>{ const s=selectOf(opts, MF[k], v=>set(k,v)); s.id=id; const f=field(label,s,cls||"sel"); f.querySelector("label").htmlFor=id; return f; };
  const f0=field("Search",q,"grow keep"); f0.querySelector("label").htmlFor="mQ";
  bar.append(f0, fold, sel("from","mFrom","From",[["","First season"]],"sm"), sel("to","mTo","To",[["","Latest season"]],"sm"), sel("game","mGame","Game",MF_WORDS.game,"sel"),
    sel("events","mType","Events",MF_WORDS.events,"sel"), sel("event","mEvent","Tournament",[["","All"]],"sel"), sel("surface","mSurf","Surface",[["","All surfaces"],...SURFACES.map(s=>[s,SURFACE_NAME[s]])],"sm"),
    sel("round","mRound","Round",MF_WORDS.round,"sm"), sel("result","mResult","Result",MF_WORDS.result,"sel"), sel("sort","mSort","Order",MF_WORDS.sort,"sel"));
  const tbar=document.createElement("div"); tbar.className="tbar"; const stat=document.createElement("p"); stat.className="tstat"; stat.id="mStat"; stat.setAttribute("role","status");
  const tools=document.createElement("div"); tools.className="ttools";
  const link=document.createElement("button"); link.type="button"; link.className="btn sm"; link.textContent="Copy link";
  link.addEventListener("click",()=>copyText(siteLink(mHash())).then(()=>{ link.textContent="Copied"; },()=>{ link.textContent="Couldn\u2019t copy"; }).then(()=>setTimeout(()=>{ link.textContent="Copy link"; },1800)));
  const csv=document.createElement("button"); csv.type="button"; csv.className="btn sm"; csv.id="btnMcsv"; csv.textContent="Download CSV"; csv.addEventListener("click",()=>downloadCsv(MATCH_COLS, M_ALL.map(r=>r.m), "matches.csv"));
  tools.append(link, mtfButton(mPost), pictureButton(()=>{ const h=mHead(); return {title:h.title, file:["matches",h.title,...mWords().slice(0,3)], make:mPicture}; },"",undefined,true), csv);
  tbar.append(stat, tools);
  const box=document.createElement("div"); box.className="tablescroll"; box.id="mBox";
  mount.replaceChildren(bar, tbar, box);
  return true;
}
/* the seasons and tournaments to choose from, and what is chosen */
function mOptions(){
  const put=(id,first,list,val)=>{ const s=$(id), want=first+"|"+list.join("|"); if(s.dataset.has!==want){ s.dataset.has=want; s.innerHTML=`<option value="">${first}</option>`; list.forEach(v=>{ const o=document.createElement("option"); o.value=v; o.textContent=v; s.appendChild(o); }); }
    /* a choice from an address can come before its season has loaded */
    if(val && !list.includes(val)){ const o=document.createElement("option"); o.value=val; o.textContent=val; s.appendChild(o); s.dataset.has=""; } s.value=val; };
  const yrs=[...loadedYears()].sort((a,b)=>a-b).map(String); put("mFrom","First season",yrs,MF.from); put("mTo","Latest season",yrs,MF.to);
  const ev=new Set(); mIndex().rows.forEach(r=>{ if(!MF.events||r.ev.type===MF.events) ev.add(r.m.event); });
  if(MF.event && msAllLoaded() && !ev.has(MF.event)) MF.event="";
  put("mEvent","All",[...ev].sort((a,b)=>a.localeCompare(b)),MF.event);
  [["mGame","game"],["mType","events"],["mSurf","surface"],["mRound","round"],["mResult","result"],["mSort","sort"]].forEach(([id,k])=>{ $(id).value=MF[k]; });
  const q=$("mQ"); if(q.value!==MF.q && document.activeElement!==q) q.value=MF.q; else if(q.value.trim()!==String(MF.q).trim()) q.value=MF.q;
  const n=["from","to","game","events","event","surface","round","result"].filter(k=>MF[k]).length+(MF.sort!=="new"?1:0); $("mFold").textContent=`Filters${n?` (${n})`:""}`;
}

let M_LAST={conds:[], subject:null};
function renderMatches(){
  clearTimeout(M_WAIT); M_WAIT=0;
  if(!viewOn("v-matches") || !mControls()) return;
  const box=$("mBox"), stat=$("mStat"); if(!box) return;
  if(!MATCHES.length){ stat.textContent=""; box.innerHTML=`<div class="empty"><strong>${LOADING?"Loading\u2026":"No matches yet"}</strong>${!LOADING&&EDIT?"Add a draw on the first tab.":""}</div>`; return; }
  mOptions();
  const {rows,conds}=mFind(), subject=mSubject(conds); M_ALL=rows; M_LAST={conds,subject};
  const btn=(text,go)=>{ const b=document.createElement("button"); b.type="button"; b.className="linkish"; b.textContent=text; b.addEventListener("click",go); return b; };

  /* how many, and how the player searched for did in them */
  stat.textContent=mSays();
  const two=conds.length===2 ? conds.map(c=>c.side?null:mOne(c)) : [];
  if(two[0] && two[1] && two[0]!==two[1] && rows.length) stat.append(" ", btn(`Compare ${canonName(two[0])} and ${canonName(two[1])}`, ()=>openH2H(canonName(two[0]), canonName(two[1]), MF.game==="Doubles"?"Doubles":"Singles")));
  if(Object.keys(MF_START).some(k=>k!=="q" && MF[k]!==MF_START[k]) || MF.q.trim()) stat.append(" ", btn("Clear", ()=>{ Object.assign(MF, MF_START); $("mQ").value=""; M_SHOW=M_PAGE; renderMatches(); }));

  const also=mOthers(conds);
  if(also.length){ const s=document.createElement("span"); s.className="malso"; s.append("Or did you mean "); also.forEach((x,i,a)=>s.append(i?(i===a.length-1?" or ":", "):"", btn(x,()=>{ MF.q=x; $("mQ").value=x; M_SHOW=M_PAGE; renderMatches(); }))); s.append("?"); stat.append(s); }

  if(!rows.length){
    const e=document.createElement("div"); e.className="empty"; e.innerHTML="<strong>No matches found</strong>";
    /* a word nothing answers to may be a name with a slip in it */
    const odd=msAllLoaded() ? conds.flatMap(c=>c.side||[c]).find(c=>c.loose && c.text.length>3 && !mIndex().rows.some(r=>mHolds(r,c))) : null, near=odd ? h2hNear(odd.text,"Singles") : [];
    if(near.length){ e.append("Did you mean "); near.slice(0,3).forEach((n,i,a)=>e.append(i?(i===a.length-1?" or ":", "):"", btn(n.name,()=>{ const s=$("mQ"); const v=mSwapWord(MF.q, odd.text, n.name); s.value=v; MF.q=v; renderMatches(); }), i===a.length-1?"?":"")); }
    else e.append(msAllLoaded() ? "Try fewer filters, or fewer words in the search." : "Earlier seasons are still loading.");
    box.replaceChildren(e);
  } else {
    const t=mTable(rows.slice(0,M_SHOW), subject); box.replaceChildren(t);
    if(rows.length>M_SHOW){
      const p=document.createElement("p"); p.className="mmore"; const b=document.createElement("button"); b.type="button"; b.className="btn"; b.textContent=`Show ${Math.min(M_PAGE*2, rows.length-M_SHOW)} more`;
      b.addEventListener("click",()=>{ M_SHOW+=M_PAGE*2; const y=scrollY; renderMatches(); scrollTo(0,y); });
      const s=document.createElement("span"); s.className="dim"; s.style.marginLeft="12px"; s.textContent=`${Math.min(M_SHOW,rows.length).toLocaleString()} of ${rows.length.toLocaleString()} shown`; p.append(b,s); box.appendChild(p);
    }
  }
  if(EDIT || location.hash.slice(1).split("/")[0]!=="matches") return;
  const h="#"+mHash(); if(location.hash!==h) history.replaceState(history.state, "", h);          // no extra step for the back button
}
/* the word in the search that wasn't understood, swapped for a name */
const mSwapWord = (q, bad, good) => { let done=false; return String(q).split(/(\s+|\/)/).map(w=>!done && mFold(w)===bad ? (done=true, good) : w).join(""); };
function mSays(){
  const n=M_ALL.length, s=M_LAST.subject; let out=`${n.toLocaleString()} match${n===1?"":"es"}${EDIT?", byes included":""}`;
  if(s && n){ let w=0, l=0; M_ALL.forEach(r=>{ if(r.m.isBye) return; s.keys.every(k=>r.w.keys.includes(k)) ? w++ : l++; }); out+=`: ${s.name} won ${w.toLocaleString()} and lost ${l.toLocaleString()}`; }
  const words=mWords(); return out+(words.length?` \u00b7 ${words.join(" \u00b7 ")}`:"")+".";
}
/* the search and the filters as a heading */
function mHead(){
  const q=M_LAST.conds.map(c=>c.side ? c.side.map(x=>mOne(x)?canonName(mOne(x)):x.text).join(" / ") : mOne(c) ? canonName(mOne(c)) : c.events&&c.events.size===1 ? [...c.events][0] : c.text).join(", ");
  return {title:q ? q.charAt(0).toUpperCase()===q.charAt(0) || mOne(M_LAST.conds[0]) ? q : q.charAt(0).toUpperCase()+q.slice(1) : "Matches", says:mSays()};
}
function mPost(){
  const h=mHead(), rows=M_ALL.slice(0,25), dated=MF.sort==="new"||MF.sort==="old", out=[bb(h.title==="Matches"?h.title:`${h.title}: matches`), h.says]; let at=null;
  rows.forEach(r=>{ const id=h2hAt(r.m); if(dated && id!==at){ at=id; out.push("", bb(id)); } else if(!dated && at===null){ at=id; out.push(""); }
    out.push(`${dated?"":id+" "}${r.round}: ${mtfMatch(r.m)}`); });
  if(M_ALL.length>rows.length) out.push("", `The first ${rows.length} of ${M_ALL.length.toLocaleString()}.`);
  return out.concat("", siteLink(mHash())).join("\n");
}
function mPicture(){
  const h=mHead(), n=12;
  return tablePicture("Matches", h.title, h.says+(M_ALL.length>n?` The first ${n}.`:""), mTable(M_ALL.slice(0,n), null, true));
}

/* ==================================================================
   TABLE INSTANCES
   ================================================================== */
const byRecord = (a,b)=>b.w-a.w || a.l-b.l || String(a.player||a.team).localeCompare(String(b.player||b.team));
const tPlayers = makeTable({head:"pHead",body:"pBody",empty:"pEmpty",
  cols:playerCols, rows:playerRows, defaultSort:"w", defaultDir:-1, tie:byRecord,
  screen:(rows,st)=>screenRows("players",rows,st), after:st=>afterTable("players",st), touched:()=>{ delete WANT.players; }});
const tTeams   = makeTable({head:"tHead",body:"tBody",empty:"tEmpty",
  cols:teamCols, rows:teamRows, defaultSort:"w", defaultDir:-1, tie:byRecord,
  screen:(rows,st)=>screenRows("teams",rows,st), after:st=>afterTable("teams",st), touched:()=>{ delete WANT.teams; }});
const tTitles  = makeTable({head:"ttHead",body:"ttBody",empty:"ttEmpty",
  cols:()=>TITLE_COLS, rows:titleRows, defaultSort:"when", defaultDir:-1});

function swapRow(r){
  [r.winnerSeed,r.loserSeed]=[r.loserSeed,r.winnerSeed];
  [r.winner,r.loser]=[r.loser,r.winner];
  [r.winnerCountry,r.loserCountry]=[r.loserCountry,r.winnerCountry];
  [r.winnerScore,r.loserScore]=[r.loserScore,r.winnerScore];
  [r.winnerSC,r.loserSC]=[r.loserSC,r.winnerSC];
  [r.winnerRank,r.loserRank]=[r.loserRank,r.winnerRank];
  r.method="manual";
  MATCH_DIRTY.add(r.season||"unknown");     // so the season file is saved with it
}

/* ==================================================================
   ADDING A DRAW
   ================================================================== */
/* Nothing is written until you've seen what was read. A paste that half-works
   is worse than one that fails outright, because the wrong rows go in quietly \u2014
   which is exactly how a doubles draw once ended up filed as singles. */
let PREVIEW = null;

on("btnDraw", "click", ()=>{
  const msg=$("drawMsg"); msg.className="msg";
  const text=val("drawIn");
  if(!text.trim()){ msg.className="msg err"; msg.textContent="Nothing to add \u2014 the draw box is empty."; return; }
  const event=val("tourn").trim();
  if(!event){ msg.className="msg err"; msg.textContent="Give the event a name first \u2014 without one these matches can't be grouped or filtered."; return; }

  PENDING_EVENT = event;
  const stage=val("stage");
  const res=parseDraw(text, stage==="Auto" ? "" : stage,
                      val("drawDisc")==="Auto" ? "" : val("drawDisc"));

  if(res.groupCount===0){
    msg.className="msg err";
    msg.textContent = res.unknownRounds.length
      ? `Round "${res.unknownRounds[0]}" isn't one this stage uses. Main draw expects F, SF, QF, R16\u2026R256; qualifying expects QR1\u2013QR3 and QFR. Is the Stage set correctly?`
      : "No matches found. Lines should read like: 12:11 | Player (GBR) vs. Other (USA) #SRs: 5-7";
    return;
  }

  PREVIEW = {res, event, season:val("season").trim(), week:val("rankWeek"),
             keepByes:$("optByes").checked};
  renderPreview();
  msg.textContent="";
});

/* A full round of the last sixty-four holds thirty-two matches, and so on down.
   Comparing against that turns "30 matches" into "30 of 32", which is the
   difference between a number and a warning. */
function expectedMatches(round){
  const r=String(round).toUpperCase();
  if(r==="F")  return 1;
  if(r==="SF") return 2;
  if(r==="QF") return 4;
  const m=r.match(/^R(\d+)$/);
  return m ? (+m[1])/2 : null;      // qualifying draws vary, so no expectation
}

function renderPreview(){
  if(!viewOn("v-add")) return;
  const box=$("previewBox"); if(!box) return;
  box.innerHTML="";
  if(!PREVIEW){ box.style.display="none"; return; }
  box.style.display="";
  const {res, event, season, week, keepByes}=PREVIEW;

  const counts=new Map();
  let byes=0, dup=0;
  const provisional=new Set();
  res.rows.forEach(r=>{
    if(r.isBye && !keepByes){ byes++; return; }
    const k=`${r.disc} ${r.stage.toLowerCase()}`;
    if(!counts.has(k)) counts.set(k,new Map());
    const c=counts.get(k);
    c.set(r.round,(c.get(r.round)||0)+1);
    r.event=event; r.season=season;
    if(SEEN.has(matchKey(r))) dup++;
    r.event=""; r.season="";
  });

  const sec=document.createElement("section");
  sec.className="review";
  sec.style.borderColor = res.inferred ? "var(--warn)" : "var(--ball)";
  sec.style.background  = res.inferred ? "rgba(242,169,59,.06)" : "rgba(221,240,75,.05)";
  sec.innerHTML=`<p class="blockhead" style="color:${res.inferred?"var(--warn)":"var(--ball)"}">
      Ready to add \u2014 check this first</p>
    <p class="lede" style="margin-bottom:10px">
      <b>${esc(event)}</b> ${esc(season||"(no season)")} \u00b7 ranks from ${esc(week||"none")}
      ${res.inferred?"<br><b>No usable round headings, so the rounds were worked out from the draw itself.</b> Check the round names below before adding.":""}
    </p>`;

  [...counts.entries()].sort().forEach(([group,rounds])=>{
    const order=["R512","R256","R128","R64","R32","R16","QF","SF","F","QR1","QR2","QR3","QFR"];
    const list=[...rounds.entries()].sort((a,b)=>order.indexOf(a[0])-order.indexOf(b[0]));
    const total=list.reduce((n,[,v])=>n+v,0);
    const row=document.createElement("div"); row.className="rq";
    row.innerHTML=`<span class="tag">${esc(group)}</span>
      <span class="ctx"><b>${total}</b> \u2014 ${list.map(([r,v])=>{
        const want=expectedMatches(r);
        const short = want!==null && v!==want;
        return short
          ? `<span style="color:var(--warn)">${esc(r)} \u00d7${v} of ${want}</span>`
          : `${esc(r)} \u00d7${v}`;
      }).join(", ")}</span>`;
    sec.appendChild(row);

    /* Counts alone don't say which matches are there, so each round opens up
       to the actual list. A round short of its full size is the usual reason
       to look. */
    list.forEach(([rnd,v])=>{
      const want=expectedMatches(rnd);
      const d=document.createElement("details");
      d.style.cssText="margin:2px 0 6px 0";
      if(want!==null && v!==want) d.open=true;
      const sum=document.createElement("summary");
      sum.style.cssText="cursor:pointer;font-family:'IBM Plex Mono',monospace;font-size:11px;color:var(--slate)";
      sum.textContent = want!==null && v!==want
        ? `${group} ${rnd} \u2014 ${v} read, ${want} expected in a full round`
        : `${group} ${rnd} \u2014 list the ${v} matches read`;
      d.appendChild(sum);
      const ul=document.createElement("div");
      ul.style.cssText="font-family:'IBM Plex Mono',monospace;font-size:11.5px;color:var(--slate);"
        +"padding:6px 0 2px 14px;line-height:1.7";
      res.rows.filter(r=>`${r.disc} ${r.stage.toLowerCase()}`===group && r.round===rnd
                         && (keepByes || !r.isBye))
        .forEach(r=>{
          const line=document.createElement("div");
          line.textContent=`${canonName(r.winner)}  def  ${canonName(r.loser)}   ${r.winnerScore}\u2013${r.loserScore}`;
          ul.appendChild(line);
        });
      d.appendChild(ul);
      sec.appendChild(d);
    });
  });

  if(res.pending.length){
    const d=document.createElement("details"); d.open=true; d.style.margin="2px 0 6px";
    const sum=document.createElement("summary");
    sum.style.cssText="cursor:pointer;font-family:'IBM Plex Mono',monospace;font-size:11px;color:var(--warn)";
    const nores=res.pending.filter(p=>noResult(p.match)).length;
    sum.textContent=`${res.pending.length} match${res.pending.length===1?"":"es"} with no winner yet \u2014 you'll be asked after adding`
      + (nores?` (${nores} with no result at all, which you can leave out in one go)`:"");
    d.appendChild(sum);
    const ul=document.createElement("div");
    ul.style.cssText="font-family:'IBM Plex Mono',monospace;font-size:11px;color:var(--slate);padding:6px 0 2px 14px;line-height:1.7";
    res.pending.forEach(p=>{ const l=document.createElement("div"); l.textContent=p.match.raw; ul.appendChild(l); });
    d.appendChild(ul); sec.appendChild(d);
  }

  if(res.bad.length){
    const d=document.createElement("details"); d.open=true; d.style.margin="2px 0 6px";
    const sum=document.createElement("summary");
    sum.style.cssText="cursor:pointer;font-family:'IBM Plex Mono',monospace;font-size:11px;color:var(--bad)";
    sum.textContent=`${res.bad.length} line${res.bad.length===1?"":"s"} couldn't be read \u2014 these are the ones missing`;
    d.appendChild(sum);
    const ul=document.createElement("div");
    ul.style.cssText="font-family:'IBM Plex Mono',monospace;font-size:11px;color:#F5B8B2;padding:6px 0 2px 14px;line-height:1.7";
    res.bad.forEach(b=>{ const l=document.createElement("div"); l.textContent=b; ul.appendChild(l); });
    d.appendChild(ul); sec.appendChild(d);
  }

  const notes=[];
  if(byes) notes.push(`${byes} bye${byes===1?"":"s"} will be skipped`);
  if(dup)  notes.push(`${dup} already in the table and will be held back`);
  if(res.pending.length) notes.push(`${res.pending.length} need a winner and will be listed below`);
  if(res.bad.length)     notes.push(`${res.bad.length} line${res.bad.length===1?"":"s"} didn't parse`);
  if(res.unknownRounds.length) notes.push(`${[...new Set(res.unknownRounds)].join("; ")}`);
  res.chain.forEach(c=>notes.push(
    `${c.disc} ${c.round}: ${c.strangers} of ${c.total} players didn't play the round before \u2014 check the rounds line up`));
  if(!season) notes.push("no season set \u2014 events repeat year on year, so this is worth filling in");
  if(CALENDAR.length && !CALENDAR.some(c=>c.event===event))
    notes.push(`"${event}" isn't in the calendar \u2014 check the spelling, or add the tournament first`);
  if(notes.length){
    const p=document.createElement("p"); p.className="hint";
    p.style.color="var(--warn)"; p.textContent=notes.join(" \u00b7 ");
    sec.appendChild(p);
  }

  const bar=document.createElement("div"); bar.className="btnrow";
  const go=document.createElement("button"); go.className="btn primary";
  go.textContent=`Add ${res.rows.length-byes} matches`;
  go.addEventListener("click", commitPreview);
  const no=document.createElement("button"); no.className="btn"; no.textContent="Cancel";
  no.addEventListener("click",()=>{ PREVIEW=null; renderPreview(); });
  bar.appendChild(go); bar.appendChild(no);
  sec.appendChild(bar);
  box.appendChild(sec);
}

function commitPreview(){
  if(!PREVIEW) return;
  const {res, event, season, week, keepByes}=PREVIEW;
  const msg=$("drawMsg");
  snapshot(`draw for ${event}`);

  const wk = tourWeeks("Singles").find(w=>w.name===week && (w.season||"")===season);
  let added=0, dup=0, byes=0, ranked=0;
  const breakdown={};

  for(const r of res.rows){
    if(r.isBye && !keepByes){ byes++; continue; }
    r.event=event; r.season=season; r.week=week;
    const bk=`${r.disc} ${r.stage.toLowerCase()}`;
    breakdown[bk]=(breakdown[bk]||0)+1;
    if(wk) ranked+=applyRanks(r,wk);
    const k=matchKey(r);
    if(SEEN.has(k)){ dup++; DUPES.push(r); continue; }
    SEEN.add(k); MATCHES.push(r); MATCH_DIRTY.add(season||"unknown"); MATCH_SEASONS.add(season||"unknown"); added++;
  }
  res.pending.forEach(p=>{ p.event=event; p.season=season; p.week=week; });
  PENDING=PENDING.concat(res.pending);

  const parts=Object.entries(breakdown).sort().map(([k,v])=>`${v} ${k}`);
  const bits=[`Added ${added} ${added===1?"match":"matches"}`
    + (parts.length>1 ? ` \u2014 ${parts.join(", ")}.` : ".")];
  if(ranked) bits.push(`${ranked} rank ${ranked===1?"value":"values"} filled from ${week}.`);
  if(byes)   bits.push(`${byes} ${byes===1?"bye":"byes"} skipped.`);
  if(dup)    bits.push(`${dup} already in the table \u2014 skipped, listed under Issues.`);
  if(res.pending.length) bits.push(`${res.pending.length} need${res.pending.length===1?"s":""} a winner \u2014 see below.`);
  if(res.bad.length) bits.push(`${res.bad.length} line${res.bad.length===1?"":"s"} didn't match the expected format.`);
  msg.className = (dup||res.pending.length||res.bad.length) ? "msg warn" : "msg";
  msg.textContent = bits.join(" ");

  PREVIEW=null;
  setVal("drawIn","");
  markDirty(); refreshAll();
}

function applyRanks(r, wk){
  let n=0;
  if(r.disc==="Singles"){
    const a=wk.index.get(keyOf(r.winner)), b=wk.index.get(keyOf(r.loser));
    if(a!=null){ r.winnerRank=a; n++; }
    if(b!=null){ r.loserRank=b;  n++; }
  }
  return n;
}

/* ==================================================================
   ADDING RANKINGS
   ================================================================== */
on("btnRank", "click", ()=>{
  const msg=$("rankMsg"); msg.className="msg";
  const text=val("rankIn");
  if(!text.trim()){ msg.className="msg err"; msg.textContent="Nothing to add \u2014 the ranking box is empty."; return; }

  snapshot("ranking paste");
  const blocks=parseRankingBlocks(text);
  const forcedTour=val("rankTour");
  const seasonOverride=val("rankSeason").trim();
  const nameOverride=val("weekName").trim();
  if(blocks.length>1 && nameOverride){
    msg.className="msg err";
    msg.textContent=`That paste holds ${blocks.length} weeks, so the week-name override can't apply. Clear it, or paste one week at a time.`;
    return;
  }

  const added=[], replaced=[], empty=[], noSeason=[];
  let rows=0, badLines=0, lastTour=null;

  blocks.forEach((block,bi)=>{
    const {list, week, season:titleSeason, tour:titleTour, bad}=parseRankings(block.text);
    badLines += bad.length;
    const name = nameOverride || week || `Week ${WEEKS.length+1}`;
    if(!list.length){ if(week) empty.push(name); return; }

    const tour=(forcedTour==="Auto" ? (titleTour||"Singles") : forcedTour) || "Singles";
    const season=seasonOverride || titleSeason || "";
    if(!season) noSeason.push(name);
    lastTour=tour;

    const index=new Map();
    list.forEach(r=>{ index.set(keyOf(r.name), r.rank); seePlayer(r.name, r.country); });
    const entry={name, season, tour, list, index, date:weekDate(name, season)};

    const at=WEEKS.findIndex(w=>w.name===name && (w.season||"")===season && (w.tour||"Singles")===tour);
    if(at>=0){ WEEKS[at]=entry; replaced.push(`${name} ${season}`); }
    else { WEEKS.push(entry); added.push(`${name} ${season}`); }
    SEASON_DIRTY.add(season||"unknown"); KNOWN_SEASONS.add(season||"unknown");
    rows += list.length;

    if(tour==="Singles") for(const r of MATCHES)
      if(r.week===name && (r.season||"")===season) applyRanks(r, entry);
  });

  sortWeeks();

  if(!added.length && !replaced.length){
    msg.className="msg err";
    msg.textContent = blocks.length>1
      ? "Found ranking titles but no ranking lines under any of them."
      : "No ranking lines recognised. Each should read like: 1 (1) Michael!(GER)....2795 ...45";
    return;
  }

  const bits=[];
  if(added.length)    bits.push(`Added ${added.length} week${added.length===1?"":"s"}`);
  if(replaced.length) bits.push(`${added.length?"replaced":"Replaced"} ${replaced.length}`);
  bits[0] = bits[0] + `, ${rows.toLocaleString()} ranking rows in all.`;
  if(blocks.length>1) bits.push(`Everything between the weeks was ignored.`);
  if(empty.length)    bits.push(`${empty.length} title${empty.length===1?" had":"s had"} no ranking lines (${empty.slice(0,3).join(", ")}${empty.length>3?"\u2026":""}).`);
  if(noSeason.length) bits.push(`No year found for ${noSeason.length} week${noSeason.length===1?"":"s"} \u2014 set one in the Season box, or weeks from different years will collide.`);
  if(badLines)        bits.push(`${badLines} line${badLines===1?"":"s"} looked like rankings but didn't parse.`);

  const gaps=checkWeekGaps(lastTour||"Singles");
  if(gaps.length) bits.push(`Possible missing weeks: ${gaps.slice(0,4).join("; ")}${gaps.length>4?"\u2026":""}.`);

  msg.className=(noSeason.length||badLines||empty.length||gaps.length)?"msg warn":"msg";
  msg.textContent=bits.join(" ");

  setVal("rankIn", ""); setVal("weekName", "");
  const t=lastTour||"Singles";
  RANK_UI[t].week=null; RANK_UI[t].player=null; RANK_UI[t].season=""; RANK_UI[t].sub="list";
  markDirty(); refreshAll();
});

/* Weeks land about seven days apart. A much wider gap usually means a post
   was skipped, which is worth saying out loud during a long entry session. */
function checkWeekGaps(tour){
  const ws=tourWeeks(tour).filter(w=>w.date);
  const out=[];
  for(let i=1;i<ws.length;i++){
    if((ws[i].season||"") !== (ws[i-1].season||"")) continue;   // the off-season isn't a gap
    const days=Math.round((ws[i].date-ws[i-1].date)/86400000);
    if(days>21) out.push(`${days} days between ${ws[i-1].name} and ${ws[i].name} ${ws[i].season||""}`.replace(/\s+/g," "));
  }
  return out;
}

/* ==================================================================
   REVIEW STRIP
   ================================================================== */
function renderReview(){
  if(!viewOn("v-add")) return;
  const wrap=$("reviewWrap"); if(!wrap) return;
  if(!PENDING.length){ wrap.innerHTML=""; return; }
  const el=document.createElement("section"); el.className="review";
  el.innerHTML=`<p class="blockhead">Needs a winner \u2014 ${PENDING.length} ${PENDING.length===1?"match":"matches"}</p>
    <p class="lede" style="margin-bottom:6px">Level on every tiebreak, with no later round to check.
    Pick the winner and the match joins the table.</p>`;
  PENDING.forEach(p=>{
    const [L,R]=p.match.sides;
    const q=document.createElement("div"); q.className="rq";
    q.innerHTML=`<span class="tag">${esc(p.event||"?")} \u00b7 ${esc(p.disc)} ${esc(p.round)}</span>
      ${p.noResult?'<span class="tag">no result</span>':""}
      <span class="ctx">${esc(p.match.raw)}</span>`;
    [L,R].forEach((side,idx)=>{
      const b=document.createElement("button"); b.className="btn sm";
      b.textContent=side.bye?"BYE":side.name; b.disabled=side.bye;
      b.addEventListener("click",()=>{
        const row=makeRow(p,idx,"manual");
        row.event=p.event; row.season=p.season; row.week=p.week;
        const wk=tourWeeks("Singles").find(w=>w.name===p.week && (w.season||"")===(p.season||"")); if(wk) applyRanks(row,wk);
        const k=matchKey(row);
        if(SEEN.has(k)) DUPES.push(row); else { SEEN.add(k); MATCHES.push(row); MATCH_DIRTY.add(row.season||"unknown"); }
        PENDING.splice(PENDING.indexOf(p),1);
        markDirty(); refreshAll();
      });
      q.appendChild(b);
    });
    const skip=document.createElement("button"); skip.className="btn sm";
    skip.textContent = p.noResult ? "Neither \u2014 leave it out" : "Leave it out";
    skip.title="Not a real result; don't record it at all";
    skip.addEventListener("click",()=>{
      PENDING.splice(PENDING.indexOf(p),1); markDirty(); refreshAll(); });
    q.appendChild(skip);
    el.appendChild(q);
  });
  if(PENDING.some(p=>p.noResult)){
    const all=document.createElement("div"); all.className="btnrow";
    const b=document.createElement("button"); b.className="btn sm";
    const n=PENDING.filter(p=>p.noResult).length;
    b.textContent=`Leave out all ${n} with no result`;
    b.addEventListener("click",()=>{
      PENDING=PENDING.filter(p=>!p.noResult); markDirty(); refreshAll(); });
    all.appendChild(b); el.appendChild(all);
  }
  wrap.innerHTML=""; wrap.appendChild(el);
}
/* ==================================================================
   ISSUES PANEL
   ================================================================== */

/* ------------------------------------------------------------------
   MERGING PLAYERS WHO CHANGED USERNAME
   ------------------------------------------------------------------ */
function renderMergePanel(box){
  const names = [...new Set([...REG.values()].map(e=>e.name))].sort((a,b)=>a.toLowerCase().localeCompare(b.toLowerCase()));
  const s = document.createElement("section");
  s.className = "panel";
  s.style.marginBottom = "22px";
  s.innerHTML = `<p class="blockhead">Same person, new username</p>
    <p class="lede" style="margin-bottom:12px">If someone changed their name, point the old one at the
    new one. Every match, title and ranking under either name then counts as one player, in singles
    and doubles alike. Nothing is deleted \u2014 undo it any time.</p>`;

  const dl = document.createElement("datalist");
  dl.id = "mergeNames";
  names.forEach(nm=>{ const o=document.createElement("option"); o.value=nm; dl.appendChild(o); });
  s.appendChild(dl);

  const row = document.createElement("div");
  row.className = "rq"; row.style.borderTop = "0";
  const from = document.createElement("input");
  from.type="text"; from.placeholder="Old username"; from.setAttribute("list","mergeNames");
  from.style.maxWidth="230px"; from.setAttribute("aria-label","Old username");
  const arrow = document.createElement("span");
  arrow.className="dim"; arrow.textContent="becomes";
  const to = document.createElement("input");
  to.type="text"; to.placeholder="Current username"; to.setAttribute("list","mergeNames");
  to.style.maxWidth="230px"; to.setAttribute("aria-label","Current username");
  const go = document.createElement("button");
  go.className="btn sm"; go.textContent="Merge";
  const note = document.createElement("span");
  note.className="ctx";

  go.addEventListener("click", ()=>{
    try{
      const a=from.value.trim(), b=to.value.trim();
      const before = derivePlayers().length;
      mergePlayers(a, b);
      const after = derivePlayers().length;
      note.textContent = `Merged. ${before-after===1?"One player record":"Records"} combined under ${canonName(b)}.`;
      note.style.color = "var(--ball)";
      markDirty(); refreshAll();
    }catch(err){ note.textContent = err.message; note.style.color = "var(--bad)"; }
  });

  row.appendChild(from); row.appendChild(arrow); row.appendChild(to);
  row.appendChild(go); row.appendChild(note);
  s.appendChild(row);

  /* Merges already made are settled business, and after a few seasons there
     are dozens of them. They fold away behind their count rather than pushing
     the merge box and the real issues off the screen, and the rows are built
     on first open, like the settled-decisions list below. */
  if(ALIAS.size){
    const d = document.createElement("details");
    d.style.marginTop = "10px";
    const sum = document.createElement("summary");
    sum.style.cssText="cursor:pointer;font-family:'IBM Plex Mono',monospace;font-size:10.5px;"
      +"letter-spacing:.16em;text-transform:uppercase;color:var(--slate)";
    sum.textContent = `Merged already \u2014 ${ALIAS.size}`;
    d.appendChild(sum);
    let built = false;
    d.addEventListener("toggle", ()=>{
      if(!d.open || built) return;
      built = true;
      const list = document.createElement("div");
      list.style.marginTop = "6px";
      [...ALIAS.entries()].forEach(([f,t])=>{
        const q=document.createElement("div"); q.className="rq";
        q.innerHTML = `<span class="tag">merged</span>
          <span class="ctx">${esc(f)} \u2192 ${esc(canonName(t))}</span>`;
        const u=document.createElement("button");
        u.className="btn sm"; u.textContent="Undo";
        u.addEventListener("click", ()=>{ unmerge(f); markDirty(); refreshAll(); });
        q.appendChild(u); list.appendChild(q);
      });
      d.appendChild(list);
    });
    s.appendChild(d);
  }
  box.appendChild(s);
}

/* ------------------------------------------------------------------
   MISSING MATCHES
   ------------------------------------------------------------------ */
function renderMissing(box, missing){
  const {items, variants}=missing;
  const show=(raw,disc)=>disc==="Doubles"
    ? String(raw).split("/").map(p=>canonName(p.trim())).join(" / ") : canonName(raw);
  const act=(label, fn, title)=>{
    const b=document.createElement("button"); b.className="btn sm"; b.textContent=label;
    if(title) b.title=title;
    b.addEventListener("click",()=>{ try{ fn(); markDirty(); refreshAll(); }catch(err){ alert(err.message); } });
    return b; };

  if(variants.length){
    const s=document.createElement("section"); s.className="review";
    s.innerHTML=`<p class="blockhead">One player, two spellings — ${variants.length}</p>
      <p class="lede" style="margin-bottom:6px">A name wins one round and a near-identical one plays the next
      in the same place in the draw. Merge towards whichever spelling is right.</p>`;
    variants.forEach(v=>{
      const q=document.createElement("div"); q.className="rq";
      q.innerHTML=`<span class="tag">${esc(v.where)}</span>
        <span class="ctx"><b>${esc(v.a)}</b> and <b>${esc(v.b)}</b></span>`;
      q.appendChild(act(`Keep ${v.b}`, ()=>{ snapshot("player merge"); mergePlayers(v.a, v.b); }));
      q.appendChild(act(`Keep ${v.a}`, ()=>{ snapshot("player merge"); mergePlayers(v.b, v.a); }));
      s.appendChild(q);
    });
    box.appendChild(s);
  }

  if(!items.length) return;
  const s=document.createElement("section"); s.className="review";
  s.innerHTML=`<p class="blockhead">Missing matches — ${items.length}</p>
    <p class="lede" style="margin-bottom:6px">Worked out from the draws: somebody plays a round with no result
    from the one before, or wins and has nothing after it. A result added here goes in as 1–0, in its
    place in the draw. An event from the last fortnight isn't checked until its final is in.</p>`;
  const ask=(msg)=>{ const v=prompt(msg,""); if(v===null) return null; return v.trim()||null; };
  const where=it=>`${it.event} ${it.season} — ${it.disc.toLowerCase()}${it.stage==="Main"?"":" qualifying"}`;
  items.slice(0,250).forEach(it=>{
    const q=document.createElement("div"); q.className="rq";
    const W=it.winner?show(it.winner,it.disc):"", tagTxt=`${it.round}`;
    let text="";
    if(it.kind==="restore"){
      text=`<b>${esc(W)}</b> beat <b>${esc(show(it.loser,it.disc))}</b> — both won the round before, only one went on`;
    } else if(it.kind==="wrongway"){
      text=`<b>${esc(show(it.loser,it.disc))}</b> is down as beating <b>${esc(W)}</b>, but it's ${esc(W)}
        who plays the ${esc(it.next)} \u2014 the result is probably the wrong way round`;
    } else if(it.kind==="open"){
      text=`<b>${esc(show(it.a,it.disc))}</b> v <b>${esc(show(it.b,it.disc))}</b> — no result, and neither appears again`;
    } else if(it.kind==="opponent"){
      text=`<b>${esc(W)}</b> played the ${esc(it.next)} with no ${esc(it.round)} result — opponent not known`;
    } else if(it.kind==="first"){
      text=`<b>${esc(W)}</b> played the ${esc(it.next)} with no ${esc(it.round)} result, and wasn't seeded for a bye`;
    } else if(it.kind==="twice"){
      const line=m=>`${esc(show(m.winner,it.disc))} beat ${esc(show(m.loser,it.disc))}`;
      text=`<b>${esc(show(it.player,it.disc))}</b> is in two ${esc(it.round)} matches \u2014 ${line(it.first)}; ${line(it.second)}. One of the names is wrong`;
    } else if(it.kind==="stranded"){
      text=`<b>${esc(show(it.player,it.disc))}</b> won in the ${esc(it.won)} and has no ${esc(it.round||"later")} result`;
    } else {
      text = it.what==="opponent"
        ? `${it.n} players are in the ${esc(it.next)} with no ${esc(it.round)} result — that round is probably missing or filed under another label`
        : `${it.n} players won in the ${esc(it.won)} and have no ${esc(it.round||"later")} result — the next round is probably missing`;
    }
    q.innerHTML=`<span class="tag">${esc(tagTxt)}</span>
      <span class="ctx">${text}<br><span class="dim">${esc(where(it))}</span></span>`;
    const go=document.createElement("button"); go.className="btn sm"; go.textContent="Open";
    go.title="Look at this draw";
    go.addEventListener("click",()=>showEvent(it.event, it.season, it.disc, it.stage));

    if(it.kind==="restore")
      q.appendChild(act("Add it", ()=>{ snapshot("match restored"); restoreMatch(it, it.winner, it.loser); }));
    if(it.kind==="wrongway")
      q.appendChild(act("Swap it", ()=>{ snapshot("result swapped"); swapRow(it.match); reindex(); }));
    if(it.kind==="open"){
      q.appendChild(act(`${show(it.a,it.disc)} won`, ()=>{ snapshot("match restored"); restoreMatch(it, it.a, it.b); }));
      q.appendChild(act(`${show(it.b,it.disc)} won`, ()=>{ snapshot("match restored"); restoreMatch(it, it.b, it.a); }));
    }
    if(it.kind==="opponent" || it.kind==="first")
      q.appendChild(act("Add result…", ()=>{
        const v=ask(`Who did ${W} beat in the ${it.round}?`); if(!v) throw new Error("Nothing added.");
        snapshot("match restored"); restoreMatch(it, it.winner, v); }));
    if(it.kind==="stranded")
      q.appendChild(act("Add result…", ()=>{
        const v=ask(`Who beat ${show(it.player,it.disc)} in the ${it.round}?`); if(!v) throw new Error("Nothing added.");
        snapshot("match restored"); restoreMatch(it, v, it.player); }));
    q.appendChild(go);
    q.appendChild(act(it.kind==="first" ? "It was a bye" : it.kind==="twice" ? "It's right" : "Nothing missing",
      ()=>{ snapshot("missing match dismissed"); MISSING_OK.add(it.tag); },
      "Stop flagging this one"));
    s.appendChild(q);
  });
  if(items.length>250){
    const m=document.createElement("p"); m.className="hint";
    m.textContent=`…and ${items.length-250} more.`; s.appendChild(m);
  }
  box.appendChild(s);
}

function renderNoCountry(box, list){
  const s=document.createElement("section"); s.className="review";
  s.innerHTML=`<p class="blockhead">Players with no country \u2014 ${list.length}</p>
    <p class="lede" style="margin-bottom:6px">None of their matches or ranking entries gives a country.
    Type the three-letter code and save; it's pinned to the player, like choosing a code for a conflict,
    and undo takes it back.</p>`;
  const dl=document.createElement("datalist"); dl.id="countryCodes";
  [...new Set([...REG.values()].map(e=>e.country).filter(c=>/^[A-Z]{3}$/.test(c||"")))].sort()
    .forEach(c=>{ const o=document.createElement("option"); o.value=c; dl.appendChild(o); });
  s.appendChild(dl);
  const span=set=>{ const a=[...set].filter(x=>x!=="?").sort(); return !a.length ? "" : a.length===1 ? a[0] : `${a[0]}\u2013${a[a.length-1]}`; };
  list.forEach(({e,n,seasons,events})=>{
    const q=document.createElement("div"); q.className="rq";
    const ev=[...events];
    q.innerHTML=`<span class="tag">${n} match${n===1?"":"es"}</span>
      <span class="ctx"><b>${esc(e.name)}</b> <span class="dim">${esc(span(seasons))}${ev.length?" \u00b7 "+esc(ev.slice(0,3).join(", "))+(ev.length>3?"\u2026":""):""}</span></span>`;
    const inp=document.createElement("input");
    inp.type="text"; inp.maxLength=3; inp.placeholder="Code"; inp.setAttribute("list","countryCodes");
    inp.setAttribute("aria-label",`Country for ${e.name}`);
    inp.style.maxWidth="96px"; inp.style.textTransform="uppercase";
    const go=document.createElement("button"); go.className="btn sm"; go.textContent="Save";
    const save=()=>{
      const c=inp.value.trim().toUpperCase();
      if(!/^[A-Z]{3}$/.test(c)){ alert("Type a three-letter country code, e.g. POL."); inp.focus(); return; }
      snapshot("country set"); pin(e.key,"country",c); markDirty(); refreshAll();
    };
    go.addEventListener("click", save);
    inp.addEventListener("keydown", ev=>{ if(ev.key==="Enter") save(); });
    q.appendChild(inp); q.appendChild(go);
    s.appendChild(q);
  });
  box.appendChild(s);
}

function renderCountryChecks(box, list){
  const s=document.createElement("section"); s.className="review";
  s.innerHTML=`<p class="blockhead">Countries to check \u2014 ${list.length}</p>
    <p class="lede" style="margin-bottom:6px">Codes from the draws you posted, codes that disagree with a choice
    you pinned, and old codes. Nothing has been changed. <b>Use</b> pins the code to the player,
    <b>Both right</b> accepts both codes (a flag changed over time), <b>Keep</b> leaves the player as they are.</p>`;
  list.forEach(({e,code,why})=>{
    const q=document.createElement("div"); q.className="rq";
    q.innerHTML=`<span class="tag">${esc(code)}</span>
      <span class="ctx"><b>${esc(e.name)}</b> <span class="dim">now ${esc(e.country||"none")} \u00b7 ${esc(why)}</span></span>`;
    const mk=(label,fn)=>{ const b=document.createElement("button"); b.className="btn sm"; b.textContent=label;
      b.addEventListener("click",fn); q.appendChild(b); };
    mk(`Use ${code}`, ()=>{ snapshot("country set"); pin(e.key,"country",code); markDirty(); refreshAll(); });
    if(e.country) mk("Both right", ()=>{ invalidateIssues(); acceptCountry(e.key,e.country); acceptCountry(e.key,code); markDirty(); refreshAll(); });
    mk("Keep", ()=>{ invalidateIssues(); CHECK_NO.add(e.key+"|"+code); markDirty(); refreshAll(); });
    s.appendChild(q);
  });
  box.appendChild(s);
}

function renderIssues(){
  if(!viewOn("v-issues")) return;
  const box=$("issuesBody"); if(!box) return;
  const {countryConflicts,nameVariants,resolved,tourGaps,eventProblems,
         dateProblems,renames,unknowns,dupes,pending,missing,noCountry,countryChecks}=deriveIssues();
  box.innerHTML="";
  renderMergePanel(box);
  const total=countryConflicts.length+nameVariants.length+tourGaps.length+eventProblems.length
    +dateProblems.length+renames.length+unknowns.length+dupes.length+pending.length
    +noCountry.length+countryChecks.length
    +missing.items.length+missing.variants.length;

  if(!total){
    const ok=document.createElement("div"); ok.className="ok";
    ok.innerHTML=`<b>All clean</b>No conflicting countries, no duplicate spellings,
      no repeated matches, no half-entered weeks, nothing waiting on a verdict.`;
    box.appendChild(ok);
    renderResolved(box, resolved);
    return;
  }

  if(eventProblems.length){
    const s=document.createElement("section"); s.className="review";
    s.innerHTML=`<p class="blockhead">Events needing attention \u2014 ${eventProblems.length}</p>
      <p class="lede" style="margin-bottom:6px">Fix these on the Add data tab: remove the group and paste it again
      with the right season and ranking week.</p>`;
    eventProblems.forEach(pb=>{
      const q=document.createElement("div"); q.className="rq";
      q.innerHTML=`<span class="tag">${esc(pb.kind)}</span><span class="ctx">${esc(pb.text)}</span>`;
      s.appendChild(q);
    });
    box.appendChild(s);
  }

  if(countryChecks.length) renderCountryChecks(box, countryChecks);
  if(noCountry.length) renderNoCountry(box, noCountry);

  renderMissing(box, missing);

  if(dateProblems.length){
    const s=document.createElement("section"); s.className="review";
    s.innerHTML=`<p class="blockhead">Week dates that look wrong \u2014 ${dateProblems.length}</p>
      <p class="lede" style="margin-bottom:6px">Ranking posts land on a Monday, so anything else is usually
      a slipped day. Applying a fix renames the week and moves any matches tagged with it.</p>`;
    dateProblems.slice(0,80).forEach(dp=>{
      const q=document.createElement("div"); q.className="rq";
      q.innerHTML=`<span class="tag">${esc(dp.kind)}</span><span class="ctx">${esc(dp.text)}</span>`;
      if(dp.suggest){
        const b=document.createElement("button"); b.className="btn sm";
        b.textContent=`Rename to ${dp.suggest}`;
        b.addEventListener("click",()=>{
          try{ snapshot("week rename"); renameWeek(dp.w, dp.suggest); markDirty(); refreshAll(); }
          catch(err){ alert(err.message); }
        });
        q.appendChild(b);
      }
      q.appendChild(otherButton(dp.w));
      const skip=document.createElement("button"); skip.className="btn sm";
      skip.textContent="It's right"; skip.title="Leave this week alone and stop flagging it";
      skip.addEventListener("click",()=>{ snapshot("week accepted");
        DATE_OK.add(weekTag(dp.w)); markDirty(); refreshAll(); });
      q.appendChild(skip);
      s.appendChild(q);
    });
    if(dateProblems.length>80){
      const m=document.createElement("p"); m.className="hint";
      m.textContent=`\u2026and ${dateProblems.length-80} more.`; s.appendChild(m);
    }
    box.appendChild(s);
  }

  if(unknowns.length){
    const s=document.createElement("section"); s.className="review";
    s.innerHTML=`<p class="blockhead">Names that never appear in a ranking \u2014 ${unknowns.length}</p>
      <p class="lede" style="margin-bottom:6px">Everyone in a draw is ranked at some point, so these are
      almost certainly misspellings. The nearest ranked spellings are offered, ones from the same event
      first. Merging rewrites every match they appear in.</p>`;
    unknowns.forEach(u=>{
      const q=document.createElement("div"); q.className="rq";
      q.innerHTML=`<span class="tag">${u.matches} match${u.matches===1?"":"es"}</span>
        <span class="ctx"><b>${esc(u.name)}</b>
        <span class="dim">${esc(u.events.slice(0,2).join(", "))}${u.events.length>2?"\u2026":""}</span></span>`;
      u.suggestions.forEach(c=>{
        const b=document.createElement("button"); b.className="btn sm";
        b.textContent=c.name;
        b.title=`Merge into ${c.name}`;
        b.addEventListener("click",()=>{
          try{ snapshot("player merge"); mergePlayers(u.name, c.name); markDirty(); refreshAll(); }
          catch(err){ alert(err.message); }
        });
        q.appendChild(b);
      });
      const other=document.createElement("button"); other.className="btn sm"; other.textContent="Other\u2026";
      other.addEventListener("click",()=>{
        const v=prompt(`Who is "${u.name}" really?\nType the correct username as it appears in the rankings.`, "");
        if(v===null) return;
        const nm=v.trim(); if(!nm) return;
        try{ snapshot("player merge"); mergePlayers(u.name, nm); markDirty(); refreshAll(); }
        catch(err){ alert(err.message); }
      });
      q.appendChild(other);
      const fine=document.createElement("button"); fine.className="btn sm"; fine.textContent="Spelling is right";
      fine.title="Genuinely never ranked \u2014 stop flagging this name";
      fine.addEventListener("click",()=>{
        snapshot("name accepted"); UNKNOWN_OK.add(u.key); markDirty(); refreshAll(); });
      q.appendChild(fine);
      s.appendChild(q);
    });
    box.appendChild(s);
  }

  if(renames.length){
    const s=document.createElement("section"); s.className="review";
    s.innerHTML=`<p class="blockhead">Possible name changes \u2014 ${renames.length}</p>
      <p class="lede" style="margin-bottom:6px">One player dropped out of the list for good in the same week
      another appeared already carrying a tournament count. Points and tournaments played carry across a
      rename; the name doesn't.</p>`;
    renames.forEach(rn=>{
      const q=document.createElement("div"); q.className="rq";
      q.innerHTML=`<span class="tag">${esc(rn.tour)} ${esc(rn.season||"")}</span>
        <span class="ctx"><b>${esc(rn.from)}</b> (${rn.fromEvents} trn, ${rn.fromPoints} pts) last seen before
        <b>${esc(rn.to)}</b> (${rn.toEvents} trn, ${rn.toPoints} pts) appeared at ${esc(rn.week)}</span>`;
      const yes=document.createElement("button"); yes.className="btn sm";
      yes.textContent=`Merge into ${rn.to}`;
      yes.addEventListener("click",()=>{
        try{ snapshot("player merge"); mergePlayers(rn.from, rn.to); markDirty(); refreshAll(); }
        catch(err){ alert(err.message); }
      });
      q.appendChild(yes);
      const no=document.createElement("button"); no.className="btn sm";
      no.textContent="Not the same";
      no.title="Different people \u2014 stop suggesting this pair";
      no.addEventListener("click",()=>{
        snapshot("rename dismissal");
        RENAME_NO.add(renameKey(rn)); markDirty(); refreshAll(); });
      q.appendChild(no);
      s.appendChild(q);
    });
    box.appendChild(s);
  }

  if(tourGaps.length){
    const s=document.createElement("section"); s.className="review";
    s.innerHTML=`<p class="blockhead">Weeks with only one tour \u2014 ${tourGaps.length}</p>
      <p class="lede" style="margin-bottom:6px">These weeks exist on one tour but not the other,
      matched on the week name. Usually a post that didn't get pasted.</p>`;
    tourGaps.slice(0,60).forEach(g=>{
      const q=document.createElement("div"); q.className="rq";
      q.innerHTML=`<span class="tag">${esc(g.season||"no year")}</span>
        <span class="ctx">${esc(g.week)} \u2014 has ${esc(g.has.toLowerCase())},
        <b>no ${esc(g.missing.toLowerCase())}</b></span>`;
      const ok=document.createElement("button"); ok.className="btn sm";
      ok.textContent="There isn't one";
      ok.title="That list was never posted \u2014 stop flagging this week";
      ok.addEventListener("click",()=>{
        snapshot("week gap accepted"); GAP_OK.add(gapTag(g)); markDirty(); refreshAll(); });
      q.appendChild(ok);
      s.appendChild(q);
    });
    if(tourGaps.length>60){
      const more=document.createElement("p"); more.className="hint";
      more.textContent=`\u2026and ${tourGaps.length-60} more.`;
      s.appendChild(more);
    }
    box.appendChild(s);
  }

  if(countryConflicts.length){
    const s=document.createElement("section"); s.className="review";
    s.innerHTML=`<p class="blockhead">Conflicting countries \u2014 ${countryConflicts.length}</p>
      <p class="lede" style="margin-bottom:6px">If one code is a typo, <b>use</b> the right one.
      If the player genuinely holds more than one \u2014 they moved, or a code like XXX is meaningful \u2014
      <b>accept</b> each that's correct. Accepting them all settles it, and a new code appearing later
      still comes back here.</p>`;
    countryConflicts.forEach(({e,options,accepted})=>{
      const q=document.createElement("div"); q.className="rq";
      q.innerHTML=`<span class="tag">country</span>
        <span class="ctx">${esc(e.name)} \u2014 ${options.map(o=>`${esc(o.c)} \u00d7${o.n}`).join(", ")}
        ${accepted.size?`<br><span style="color:var(--ball)">accepted: ${[...accepted].map(esc).join(", ")}</span>`:""}</span>`;

      const useWrap=document.createElement("span");
      useWrap.innerHTML=`<span class="dim" style="font-size:11px;margin-right:6px">use only</span>`;
      options.forEach(o=>{
        const b=document.createElement("button"); b.className="btn sm"; b.textContent=o.c;
        if(e.country===o.c && !accepted.size){ b.style.borderColor="var(--ball)"; b.style.color="var(--ball)"; }
        b.addEventListener("click",()=>{ snapshot("country choice"); pin(e.key,"country",o.c);
          COUNTRY_OK.delete(e.key); markDirty(); refreshAll(); });
        useWrap.appendChild(b);
      });
      q.appendChild(useWrap);

      const okWrap=document.createElement("span");
      okWrap.innerHTML=`<span class="dim" style="font-size:11px;margin:0 6px 0 12px">accept</span>`;
      options.forEach(o=>{
        const b=document.createElement("button"); b.className="btn sm";
        const on=accepted.has(o.c);
        b.textContent=(on?"\u2713 ":"")+o.c;
        if(on){ b.style.borderColor="var(--ball)"; b.style.color="var(--ball)"; }
        b.addEventListener("click",()=>{
          snapshot("country acceptance");
          on ? unacceptCountry(e.key,o.c) : acceptCountry(e.key,o.c);
          markDirty(); refreshAll(); });
        okWrap.appendChild(b);
      });
      const all=document.createElement("button"); all.className="btn sm"; all.textContent="all";
      all.title="Accept every code shown as genuine";
      all.addEventListener("click",()=>{ snapshot("country acceptance");
        options.forEach(o=>acceptCountry(e.key,o.c)); markDirty(); refreshAll(); });
      okWrap.appendChild(all);
      q.appendChild(okWrap);

      if(options.length>1){
        const fixWrap=document.createElement("span");
        fixWrap.style.cssText="display:block;width:100%;margin-top:6px";
        fixWrap.innerHTML=`<span class="dim" style="font-size:11px;margin-right:6px">or correct</span>`;
        const from=selectOf(options.map(o=>[o.c,o.c]), options[options.length-1].c, ()=>{});
        const to  =selectOf(options.map(o=>[o.c,o.c]), options[0].c, ()=>{});
        [from,to].forEach(sel=>{ sel.style.cssText="width:auto;display:inline-block;margin:0 4px;padding:4px 6px;font-size:12px"; });
        const arrow=document.createElement("span"); arrow.className="dim";
        arrow.style.fontSize="12px"; arrow.textContent="should be";
        const go=document.createElement("button"); go.className="btn sm"; go.textContent="Correct";
        go.title="Rewrite this player's country wherever the wrong code appears";
        go.addEventListener("click",()=>{
          if(from.value===to.value) return;
          if(!confirm(`Change ${e.name}'s country from ${from.value} to ${to.value} everywhere it appears?\n\n`
            + `This edits the stored data rather than recording an exception, so save afterwards.`)) return;
          snapshot("country correction");
          const hits=replaceCountry(e.key, from.value, to.value);
          markDirty(); refreshAll();
          saveMsg(`Changed ${hits} occurrence${hits===1?"":"s"} of ${from.value} to ${to.value} for ${e.name}.`);
        });
        fixWrap.appendChild(from); fixWrap.appendChild(arrow); fixWrap.appendChild(to);
        fixWrap.appendChild(go);
        q.appendChild(fixWrap);
      }
      s.appendChild(q);
    });
    box.appendChild(s);
  }

  if(nameVariants.length){
    const s=document.createElement("section"); s.className="review";
    s.innerHTML=`<p class="blockhead">Spelling variants \u2014 ${nameVariants.length}</p>
      <p class="lede" style="margin-bottom:6px">These are already treated as one player. Pick which
      spelling should be the one shown and exported.</p>`;
    nameVariants.forEach(({e,options})=>{
      const q=document.createElement("div"); q.className="rq";
      q.innerHTML=`<span class="tag">spelling</span>
        <span class="ctx">${options.map(o=>`${esc(o.n)} \u00d7${o.c}`).join("  \u00b7  ")}</span>`;
      options.forEach(o=>{
        const b=document.createElement("button"); b.className="btn sm";
        b.textContent=o.n;
        if(e.name===o.n) b.style.borderColor="var(--ball)", b.style.color="var(--ball)";
        b.addEventListener("click",()=>{ pin(e.key,"name",o.n); markDirty(); refreshAll(); });
        q.appendChild(b);
      });
      s.appendChild(q);
    });
    box.appendChild(s);
  }

  if(dupes.length){
    const s=document.createElement("section"); s.className="review";
    s.innerHTML=`<p class="blockhead">Repeated matches \u2014 ${dupes.length}</p>
      <p class="lede" style="margin-bottom:6px">Same event, round and players as one already in the
      table, so these were left out. Add one back if it really is a separate match.</p>`;
    dupes.slice().forEach(r=>{
      const q=document.createElement("div"); q.className="rq";
      q.innerHTML=`<span class="tag">${esc(r.event)} \u00b7 ${esc(r.round)}</span>
        <span class="ctx">${esc(canonName(r.winner))} def. ${esc(canonName(r.loser))}
        ${r.winnerScore}\u2013${r.loserScore}</span>`;
      const b=document.createElement("button"); b.className="btn sm"; b.textContent="Add anyway";
      b.addEventListener("click",()=>{ MATCHES.push(r); MATCH_DIRTY.add(r.season||"unknown"); SEEN.add(matchKey(r)); DUPES.splice(DUPES.indexOf(r),1); markDirty(); refreshAll(); });
      const d=document.createElement("button"); d.className="btn sm"; d.textContent="Discard";
      d.addEventListener("click",()=>{ DUPES.splice(DUPES.indexOf(r),1); markDirty(); refreshAll(); });
      q.appendChild(b); q.appendChild(d); s.appendChild(q);
    });
    box.appendChild(s);
  }

  if(pending.length){
    const s=document.createElement("section"); s.className="review";
    s.innerHTML=`<p class="blockhead">Waiting on a winner \u2014 ${pending.length}</p>
      <p class="lede">Decide these on the Add data tab.</p>`;
    box.appendChild(s);
  }
  renderResolved(box, resolved);
}

/* Settled conflicts, kept out of the way but reversible. */
function renderResolved(box, resolved){
  const extras = RENAME_NO.size + DATE_OK.size + UNKNOWN_OK.size + GAP_OK.size + MISSING_OK.size;
  if(!resolved.length && !extras) return;
  const d=document.createElement("details");
  d.className="panel"; d.style.marginTop="20px";
  /* Hundreds of settled decisions shouldn't stand between you and the ones that
     still need doing, so the list only builds itself when it's opened. */
  let built=false;
  d.addEventListener("toggle",()=>{
    if(!d.open || built) return;
    built=true;
    buildResolvedList(d, resolved);
  });
  const sum=document.createElement("summary");
  sum.style.cssText="cursor:pointer;font-family:'IBM Plex Mono',monospace;font-size:10.5px;"
    +"letter-spacing:.16em;text-transform:uppercase;color:var(--slate)";
  sum.textContent=`Settled earlier \u2014 ${resolved.length+extras}`;
  d.appendChild(sum);
  box.appendChild(d);
}

function buildResolvedList(d, resolved){
  const p=document.createElement("p"); p.className="lede"; p.style.margin="12px 0 4px";
  p.textContent="Choices you've already made. They stay out of the list above until you undo one.";
  d.appendChild(p);
  resolved.forEach(({e,field,options})=>{
    const q=document.createElement("div"); q.className="wkrow";
    const chosen = field==="country" ? e.country : e.name;
    const ok = field==="country" ? acceptedCountries(e.key) : new Set();
    q.innerHTML = ok.size
      ? `<span class="nm"><span class="tag">all genuine</span>
         <b style="margin-left:8px">${esc(e.name)}</b>
         <span class="dim">${[...ok].map(c=>{
             const w=firstWeekWithCountry(e.key,c);
             return `${esc(c)}${w?` from ${esc(weekLabel(w))}`:""}`;
           }).join(" \u00b7 ")} \u2014 showing ${esc(chosen)}</span></span>`
      : `<span class="nm"><span class="tag">${field}</span>
         <b style="margin-left:8px">${esc(chosen)}</b>
         <span class="dim">chosen over ${esc(options
           .map(o=>field==="country"?o.c:o.n).filter(v=>v!==chosen).join(", "))}</span></span>`;
    const u=document.createElement("button"); u.className="btn sm"; u.textContent="Undo";
    u.addEventListener("click",()=>{
      if(ok.size) COUNTRY_OK.delete(e.key), (REG.get(e.key)||{}).country=topOf((REG.get(e.key)||{}).countries||{});
      else unpin(e.key, field);
      markDirty(); refreshAll(); });
    q.appendChild(u); d.appendChild(q);
  });

  RENAME_NO.forEach(k=>{
    const [tour,from,to]=k.split("|");
    const q=document.createElement("div"); q.className="wkrow";
    q.innerHTML=`<span class="nm"><span class="tag">not a rename</span>
      <b style="margin-left:8px">${esc(canonName(from))} / ${esc(canonName(to))}</b>
      <span class="dim">${esc(tour)} \u2014 marked as different people</span></span>`;
    const u=document.createElement("button"); u.className="btn sm"; u.textContent="Undo";
    u.addEventListener("click",()=>{ RENAME_NO.delete(k); markDirty(); refreshAll(); });
    q.appendChild(u); d.appendChild(q);
  });

  MISSING_OK.forEach(k=>{
    const [season,event,disc,stage,round,who]=k.split("|");
    const q=document.createElement("div"); q.className="wkrow";
    q.innerHTML=`<span class="nm"><span class="tag">not missing</span>
      <b style="margin-left:8px">${esc(event)} ${esc(season)}</b>
      <span class="dim">${esc(disc.toLowerCase())} ${esc(stage.toLowerCase())}, ${esc(round)}
      ${/^(many|twice)-/.test(who)?"":"\u2014 "+esc(disc==="Doubles"?who:canonName(who))}</span></span>`;
    const u=document.createElement("button"); u.className="btn sm"; u.textContent="Undo";
    u.addEventListener("click",()=>{ MISSING_OK.delete(k); markDirty(); refreshAll(); });
    q.appendChild(u); d.appendChild(q);
  });

  UNKNOWN_OK.forEach(k=>{
    const q=document.createElement("div"); q.className="wkrow";
    q.innerHTML=`<span class="nm"><span class="tag">never ranked</span>
      <b style="margin-left:8px">${esc(canonName(k))}</b>
      <span class="dim">confirmed as spelt</span></span>`;
    const u=document.createElement("button"); u.className="btn sm"; u.textContent="Undo";
    u.addEventListener("click",()=>{ UNKNOWN_OK.delete(k); markDirty(); refreshAll(); });
    q.appendChild(u); d.appendChild(q);
  });

  GAP_OK.forEach(k=>{
    const [season,week,missing]=k.split("|");
    const q=document.createElement("div"); q.className="wkrow";
    q.innerHTML=`<span class="nm"><span class="tag">no ${esc((missing||"").toLowerCase())} list</span>
      <b style="margin-left:8px">${esc(week)} ${esc(season)}</b>
      <span class="dim">confirmed as never posted</span></span>`;
    const u=document.createElement("button"); u.className="btn sm"; u.textContent="Undo";
    u.addEventListener("click",()=>{ GAP_OK.delete(k); markDirty(); refreshAll(); });
    q.appendChild(u); d.appendChild(q);
  });

  DATE_OK.forEach(k=>{
    const [tour,season,name]=k.split("|");
    const q=document.createElement("div"); q.className="wkrow";
    q.innerHTML=`<span class="nm"><span class="tag">date kept</span>
      <b style="margin-left:8px">${esc(name)} ${esc(season)}</b>
      <span class="dim">${esc(tour)} \u2014 confirmed correct</span></span>`;
    const u=document.createElement("button"); u.className="btn sm"; u.textContent="Undo";
    u.addEventListener("click",()=>{ DATE_OK.delete(k); markDirty(); refreshAll(); });
    q.appendChild(u); d.appendChild(q);
  });
}

/* ==================================================================
   FILTER SYNC
   ================================================================== */
/* The Teams tab's filter asks about the ranking for players and about the
   past year for pairs. */
function nowOptions(){
  const el=$("tNow"), lb=$("tNowLabel"); if(!el) return;
  const pl=teamView()==="players"; if(lb) lb.textContent=pl?"Ranking":"Past year";
  el.innerHTML='<option value="">All</option>'+(pl
    ? '<option value="1">Ranked now</option><option value="0">Not ranked</option>'
    : '<option value="1">Played together</option><option value="0">Didn\u2019t play</option>');
}
/* The line under each tab's filters: what the level counts, and what the
   Ranking and Last played columns go by. */
function levelNotes(){
  const list=tour=>{ const w=latestWeek(tour);
    return w ? ` Ranking is from the ${weekLabel(w)} ${tour.toLowerCase()} list; NR isn\u2019t on it.` : ""; };
  const pk=` Picks vs avg is right picks against everyone else in the same rounds, from ${PICK_MIN} rounds up. Set scores are on record from mid-2018.`
    +" Best surface needs 10 matches on it. Sorted by Win % or Best surface, the table leaves out short records unless you choose otherwise.";
  const hi=" Career high is from any ranking list since 2007, whatever the filters say.";
  setText("pLevelNote", LEVEL_NOTE[playerLevel()]+list("Singles")+hi+pk);
  setText("tLevelNote", LEVEL_NOTE[teamLevel()]+(teamView()==="players" ? list("Doubles")+hi
    : " Last played is the pair\u2019s latest tournament at any level; a yellow dot means it was in the past year.")+pk);
}
function fill(id, vals, keepAll){
  const sel=$(id), keep=sel.value;
  sel.innerHTML = keepAll===false ? "" : '<option value="">All</option>';
  vals.forEach(v=>{ const o=document.createElement("option"); o.value=v; o.textContent=v; sel.appendChild(o); });
  if(vals.includes(keep)) sel.value=keep;
  else if(keepAll===false && vals.length) sel.value=vals[0];
}
const uniq = (arr)=>[...new Set(arr.filter(Boolean))];
const ROUND_ORDER = ["F","SF","QF","R16","R32","R64","R128","R256","R512","QFR","QR3","QR2","QR1"];

function syncCalendarEvents(){
  const dl=$("eventList"); if(!dl) return;
  const names=[...new Set(CALENDAR.map(c=>c.event).concat(MATCHES.map(m=>m.event)))]
    .filter(Boolean).sort();
  dl.innerHTML="";
  names.forEach(n=>{ const o=document.createElement("option"); o.value=n; dl.appendChild(o); });
}

function syncFilters(){
  syncCalendarEvents();
  fill("pCtry", uniq(derivePlayers().map(p=>p.country)).filter(c=>c!=="???").sort());
  /* From and To open on the first and latest seasons, i.e. all time. Each
     lists every season on the calendar or in the results, oldest first, so a
     span can start in a year whose results aren't in yet. Whole seasons only. */
  [["pFrom","Singles","First season"],["pTo","Singles","Latest season"],
   ["tFrom","Doubles","First season"],["tTo","Doubles","Latest season"]].forEach(([id,disc,open])=>{
    const el=$(id); if(!el) return;
    const keep=el.value;
    const yrs=uniq(MATCHES.filter(m=>m.disc===disc && !m.isBye).map(m=>m.season)
      .concat(CALENDAR.filter(c=>!toCome(c)).map(c=>c.season))).sort((a,b)=>a.localeCompare(b));
    el.innerHTML=`<option value="">${open}</option>`;
    yrs.forEach(y=>{ const o=document.createElement("option"); o.value=y; o.textContent=y; el.appendChild(o); });
    el.value = yrs.includes(keep) ? keep : "";
  });
  ["pLevel","tLevel"].forEach(id=>{
    const el=$(id); if(!el) return;
    if(!el.options.length) EVENT_LEVELS.forEach(([v,t])=>{
      const o=document.createElement("option"); o.value=v; o.textContent=t; el.appendChild(o); });
  });
  levelNotes();
  ["pSurf","tSurf"].forEach(id=>{
    const el=$(id); if(!el || el.options.length>1) return;
    SURFACES.forEach(sf=>{ const o=document.createElement("option");
      o.value=sf; o.textContent=SURFACE_NAME[sf]||sf; el.appendChild(o); });
  });

  const wk=$("rankWeek");
  if(wk){ const keep=wk.value;
  wk.innerHTML = tourWeeks("Singles").length ? '<option value="">None</option>' : '<option value="">None loaded</option>';
  const sw=tourWeeks("Singles");
  sw.slice().reverse().forEach(w=>{ const o=document.createElement("option"); o.value=w.name;
    o.textContent=w.name+(w.season?` ${w.season}`:""); wk.appendChild(o); });
  if(sw.some(w=>w.name===keep)) wk.value=keep;
  else if(sw.length) wk.value=sw[sw.length-1].name; }

  const dl=$("playerList");
  if(dl){ dl.innerHTML="";
    uniq([...REG.values()].map(e=>e.name)).sort().forEach(n=>{
      const o=document.createElement("option"); o.value=n; dl.appendChild(o); }); }
}

function renderMatchManager(){
  if(!viewOn("v-add")) return;
  const el=$("matchManager"); if(!el) return;
  const groups=matchGroups();
  if(!groups.length){ el.textContent="No matches loaded."; return; }
  el.innerHTML="";
  const CAP=200;
  if(groups.length>CAP){
    const note=document.createElement("p"); note.className="hint";
    note.textContent=`${groups.length.toLocaleString()} groups of matches loaded \u2014 showing the `
      + `${CAP} most recent. Load a single season if you need to remove an older one.`;
    el.appendChild(note);
  }
  groups.slice(-CAP).forEach(g=>{
    const weeks=[...g.weeks].map(w=>w||"no week").join(", ");
    const row=document.createElement("div"); row.className="wkrow";
    row.innerHTML=`<span class="nm"><b>${esc(g.event||"unnamed")}</b>
      <span class="dim">${esc(g.season||"no season")} \u00b7 ${esc(g.disc)} ${esc(g.stage.toLowerCase())}
      \u00b7 ${g.rows.length} match${g.rows.length===1?"":"es"} \u00b7 ranks from ${esc(weeks)}</span>
      ${!g.season?'<span class="tag" style="margin-left:6px">no season</span>':""}
      ${g.weeks.size>1?'<span class="tag" style="margin-left:6px">mixed weeks</span>':""}</span>`;
    const del=document.createElement("button");
    del.className="btn sm"; del.textContent="Remove";
    del.addEventListener("click",()=>{
      if(!confirm(`Remove all ${g.rows.length} ${g.disc.toLowerCase()} ${g.stage.toLowerCase()} matches for ${g.event} ${g.season}?`)) return;
      snapshot(`removing ${g.event} ${g.disc} ${g.stage}`);
      removeMatches(g.rows); markDirty(); refreshAll();
    });
    row.appendChild(del); el.appendChild(row);
  });
}

function renderUndo(){
  const el=$("undoBar"); if(!el) return;
  el.innerHTML="";
  if(!UNDO){ el.style.display="none"; return; }
  el.style.display="";
  const b=document.createElement("button");
  b.className="btn sm"; b.textContent=`\u21B6 Undo the last ${UNDO.label}`;
  b.addEventListener("click",()=>{ const l=UNDO.label; if(undoLast()) saveMsg(`Undid the last ${l}.`,"warn"); });
  el.appendChild(b);
  const note=document.createElement("span");
  note.className="dim"; note.style.cssText="font-size:12px;margin-left:10px";
  note.textContent="Only the most recent change can be taken back.";
  el.appendChild(note);
}

function renderFileManager(){
  if(!viewOn("v-add")) return;
  const el=$("fileManager"); if(!el) return;
  const seasons=loadedSeasons();
  if(!WEEKS.length && !MATCHES.length){ el.textContent="Nothing to save yet."; return; }
  el.innerHTML="";
  const missing=unloadedSeasons();
  const rows=[["data.json", "index \u00b7 matches, merges, pinned names", DIRTY||LEGACY_INLINE, ()=>{
      saveIndex(); saveMsg("Saved data.json."); renderFileManager(); }]]
    .concat(seasons.map(sea=>{
      const ws=WEEKS.filter(w=>seasonKey(w)===sea);
      const n=ws.reduce((a,w)=>a+(w.list||[]).length,0);
      const s=ws.filter(w=>(w.tour||"Singles")==="Singles").length;
      const d=ws.length-s;
      /* Spell out the tour split: a season file holds both, so "26 singles,
         0 doubles" makes it obvious at a glance if a tour has gone missing. */
      const mix=`${s} singles, ${d} doubles`;
      return [seasonFile(sea),
        `${mix} \u00b7 ${n.toLocaleString()} rows`,
        SEASON_DIRTY.has(sea)||LEGACY_INLINE,
        ()=>{ const b=saveSeason(sea);
              saveMsg(`Saved ${seasonFile(sea)} (${(b/1024).toFixed(0)} KB).`);
              renderFileManager(); }];
    }));
  rows.forEach(([name,note,changed,go])=>{
    const row=document.createElement("div"); row.className="wkrow";
    row.innerHTML=`<span class="nm"><code>${esc(name)}</code>
      <span class="dim">${note}</span>
      ${changed?'<span class="tag" style="margin-left:6px">changed</span>':""}</span>`;
    const b=document.createElement("button"); b.className="btn sm"; b.textContent="Download";
    b.addEventListener("click",go); row.appendChild(b); el.appendChild(row);
  });
  loadedMatchSeasons().forEach(sea=>{
    const rows2=MATCHES.filter(m=>(m.season||"unknown")===sea).length;
    const row=document.createElement("div"); row.className="wkrow";
    row.innerHTML=`<span class="nm"><code>${esc(matchFile(sea))}</code>
      <span class="dim">${rows2.toLocaleString()} matches</span>
      ${MATCH_DIRTY.has(sea)||LEGACY_INLINE?'<span class="tag" style="margin-left:6px">changed</span>':""}</span>`;
    const b=document.createElement("button"); b.className="btn sm"; b.textContent="Download";
    b.addEventListener("click",()=>{ const n2=saveMatchSeason(sea);
      saveMsg(`Saved ${matchFile(sea)} (${(n2/1024).toFixed(0)} KB).`); renderFileManager(); });
    row.appendChild(b); el.appendChild(row);
  });
  unloadedMatchSeasons().forEach(sea=>{
    const row=document.createElement("div"); row.className="wkrow";
    row.innerHTML=`<span class="nm"><code>${esc(matchFile(sea))}</code>
      <span class="dim">listed in data.json, not open in this session</span>
      <span class="tag" style="margin-left:6px">not loaded</span></span>
      <span class="dim" style="font-size:12px">left untouched</span>`;
    el.appendChild(row);
  });

  missing.forEach(sea=>{
    const row=document.createElement("div"); row.className="wkrow";
    row.innerHTML=`<span class="nm"><code>${esc(seasonFile(sea))}</code>
      <span class="dim">listed in data.json, not open in this session</span>
      <span class="tag" style="margin-left:6px">not loaded</span></span>
      <span class="dim" style="font-size:12px">left untouched</span>`;
    el.appendChild(row);
  });
  const p=document.createElement("p"); p.className="hint";
  p.textContent = missing.length
    ? "Only the files marked changed need re-committing. The ones marked not loaded stay exactly as they are \u2014 don't delete them from the repository."
    : "Only the files marked changed need re-committing.";
  el.appendChild(p);
}

function renderWeekManager(){
  if(!viewOn("v-add")) return;
  const el=$("weekManager"); if(!el) return;
  if(!WEEKS.length){ el.textContent="None yet."; return; }
  el.innerHTML="";
  ["Singles","Doubles"].forEach(tour=>{
    const ws=tourWeeks(tour); if(!ws.length) return;
    const h=document.createElement("p"); h.className="blockhead"; h.style.margin="10px 0 4px";
    const CAPW=120;
    h.textContent=`${tour} \u2014 ${ws.length} week${ws.length===1?"":"s"}`
      + (ws.length>CAPW ? ` (newest ${CAPW} shown)` : "");
    el.appendChild(h);
    ws.slice().reverse().slice(0,CAPW).forEach(w=>{
      const row=document.createElement("div"); row.className="wkrow";
      const undated = !w.date;
      row.innerHTML=`<span class="nm">${esc(w.name)}
        <span class="dim">${esc(w.season||"no season")} \u00b7 ${(w.list||[]).length} players</span>
        ${undated?'<span class="tag" style="margin-left:6px">no date read</span>':""}</span>`;
      row.appendChild(otherButton(w));
      const del=document.createElement("button");
      del.className="btn sm"; del.textContent="Remove";
      del.addEventListener("click",()=>{
        const used = tour==="Singles"
          ? MATCHES.filter(r=>r.week===w.name && (r.season||"")===(w.season||"")).length : 0;
        const warn = used ? `\n\n${used} match${used===1?"":"es"} tagged with this week will lose their rank columns.` : "";
        if(!confirm(`Remove the ${tour.toLowerCase()} week "${w.name}" ${w.season||""}?${warn}`)) return;
        removeWeek(w.name, w.season, tour); markDirty(); refreshAll();
      });
      row.appendChild(del); el.appendChild(row);
    });
  });
}

function renderSummary(){
  const el=$("loadSummary"); if(!el) return;
  if(!MATCHES.length && !WEEKS.length){ el.textContent="Nothing loaded yet."; return; }
  const byGroup={};
  MATCHES.forEach(m=>{ const k=m.disc+" "+m.stage; byGroup[k]=(byGroup[k]||0)+1; });
  const parts=Object.entries(byGroup).sort().map(([k,v])=>`<strong>${v}</strong> ${esc(k)}`);
  const evs=uniq(MATCHES.map(m=>m.event));
  el.innerHTML = `${parts.join(" \u00b7 ")}<br>
    ${evs.length} event${evs.length===1?"":"s"}: ${esc(evs.sort().join(", "))||"\u2014"}<br>
    ${tourWeeks("Singles").length} singles and ${tourWeeks("Doubles").length} doubles ranking weeks
    ${DIRTY?'<br><span class="unsaved">Unsaved changes \u2014 save data.json before you close this tab.</span>':""}`;
}

/* ==================================================================
   REFRESH
   ================================================================== */
/* Everything used to be redrawn on every change, including the panels behind
   whichever tab you're on. With a full archive that's a hundred and seventy
   thousand DOM nodes rebuilt for one edit, so a view now only draws when it's
   the one you're looking at. */
function viewOn(id){
  const v=$(id);
  return !!v && v.classList.contains("on");
}

/* Just the page being looked at. Changing tab doesn't change the data, so the
   filters, the counts and the other tables have nothing new to show. */
function refreshView(){
  [["v-players",tPlayers],["v-teams",tTeams],["v-titles",tTitles]]
    .forEach(([id,t])=>{ if(EDIT || viewOn(id)) t.render(); });
  renderMatches();
  renderRankings();
  renderCalendar(); renderEvent(); renderManagers(); renderH2H(); renderLuck(); renderProfile();
  renderOverview(); renderSeason(); renderGame(); renderRecords(); renderAwards(); renderManagerPage();
}

function refreshAll(){
  syncFilters();
  Object.keys(WANT).forEach(applyWant);
  refreshView();
  renderPreview();
  renderReview(); renderIssues(); renderSummary(); renderWeekManager();
  renderFileManager(); renderMatchManager(); renderUndo();
  setText("sbMatches", playedCount());
  setText("sbPlayers", derivePlayers().length);
  setText("sbEvents", uniq(MATCHES.map(m=>m.event)).length);
  /* The same calendar week usually exists on both tours; counting the pair
     twice would say 52 for a 26-week season. */
  setText("sbWeeks", new Set(WEEKS.map(w=>(w.season||"")+"|"+w.name)).size);
  /* only the editor shows this, and it takes seconds to work out */
  const n=EDIT ? issueCount() : 0;
  setText("sbIssues", n);
  setText("pillIssues", n || "");
}

/* ==================================================================
   NAV + INPUT WIRING
   ================================================================== */
$("nav").addEventListener("click", e=>{
  const b=e.target.closest("button[data-view]"); if(!b) return;
  /* the menu opens the rankings, not the last player looked at there */
  if(/^d?rankings$/.test(b.dataset.view)) RANK_UI[rankTourOf(b.dataset.view)].player=null;
  if(b.dataset.view==="awards") AWARDS_UI.at="";
  if(b.dataset.view==="game") GAME_UI.at="";
  setHash(b.dataset.view);
  setTimeout(EDIT ? refreshAll : refreshView, 0);
  [...$("nav").querySelectorAll("button")].forEach(x=>x.setAttribute("aria-selected", x===b));
  document.querySelectorAll(".view").forEach(v=>v.classList.remove("on"));
  $("v-"+b.dataset.view).classList.add("on");
});

/* On a phone the tabs fold into a menu. The button shows the page you're on;
   pages without a tab (a player, a draw) just say "All pages". */
(()=>{
  const box=$("navbar"), btn=$("navToggle"), cur=$("navCur");
  if(!box || !btn || !cur) return;
  const open=v=>{ box.classList.toggle("open", v); btn.setAttribute("aria-expanded", String(v)); };
  btn.addEventListener("click",()=>open(!box.classList.contains("open")));
  $("nav").addEventListener("click", e=>{ if(e.target.closest("button[data-view]")) open(false); });
  document.addEventListener("keydown", e=>{ if(e.key==="Escape" && box.classList.contains("open")){ open(false); btn.focus(); } });
  const label=()=>{ const b=$("nav").querySelector('button[data-view][aria-selected="true"]');
    cur.textContent = b ? b.firstChild.textContent.trim() : "All pages"; };
  new MutationObserver(label).observe($("nav"), {subtree:true, attributes:true, attributeFilter:["aria-selected"]});
  label();
})();

wireTable("players"); wireTable("teams");          // before the lines below, which draw the tables
["pQ","pFrom","pTo","pCtry","pSurf"].forEach(id=>{
  on(id,"input",()=>tPlayers.render()); on(id,"change",()=>tPlayers.render()); });
on("pLevel","change",()=>{ levelNotes(); tPlayers.render(); });
on("tLevel","change",()=>{ levelNotes(); tTeams.render(); });
on("pNow","change",()=>tPlayers.render());
on("pMin","change",()=>tPlayers.render());
on("tMin","change",()=>tTeams.render());
on("tNow","change",()=>tTeams.render());
on("tQ","input",()=>tTeams.render());
on("tView","change",()=>{
  const pl=teamView()==="players";
  const q=$("tQ"); if(q) q.placeholder = pl ? "Player or country\u2026" : "Team or player\u2026";
  nowOptions(); levelNotes(); tTeams.render(); });
on("tSurf","change",()=>tTeams.render());
on("tFrom","change",()=>tTeams.render());
on("tTo","change",()=>tTeams.render());
on("ttQ","input",()=>tTitles.render());

on("btnPcsv","click",()=>downloadCsv(forSheet(playerCols()),tPlayers.all(),"players.csv"));
on("btnTcsv","click",()=>downloadCsv(forSheet(teamCols()),tTeams.all(),teamView()==="players"?"doubles-players.csv":"teams.csv"));
on("btnTtcsv","click",()=>downloadCsv(TITLE_COLS,titleRows(),"titles.csv"));

on("btnWipe", "click",()=>{
  if(!MATCHES.length && !WEEKS.length) return;
  if(!confirm(`Clear all ${MATCHES.length} matches and ${WEEKS.length} ranking weeks? Anything you've already downloaded is unaffected.`)) return;
  MATCHES=[]; PENDING=[]; WEEKS=[]; DUPES=[]; SEEN.clear(); REG.clear();
  setText("drawMsg",""); setText("rankMsg",""); setText("saveMsg","");
  DIRTY=false; refreshAll();
});

on("btnDrawSample", "click",()=>{
  setVal("drawIn", SAMPLE_DRAW);
  if(!val("tourn")) setVal("tourn", "Sample Open");
  if(!val("season")) setVal("season", "2026");
  $("drawMsg").className="msg"; $("drawMsg").textContent="Sample draw loaded \u2014 choose Add draw.";
});
on("btnRankSample", "click",()=>{
  setVal("rankIn", SAMPLE_RANK);
  $("rankMsg").className="msg"; $("rankMsg").textContent="Sample rankings loaded \u2014 choose Add rankings.";
});

const SAMPLE_DRAW=`Singles Finals Results
Matches Counted: 3
Matches Remaining: 0

03:03 | (3) tommyboy0515 (CHI) vs. rodrigol_87 (ARG) #SRs: 2-1

Singles SF Results
Matches Counted: 4
Matches Remaining: 0

02:02 | (30) Jaker (CAN) vs. (3) tommyboy0515 (CHI) #SRs: 1-1, PTS1
01:02 | digor (RUS) vs. rodrigol_87 (ARG) #SRs: 1-1

Singles QF Results
Matches Counted: 8
Matches Remaining: 0

04:04 | Colt th magnific (FRA) vs. (30) Jaker (CAN) #SRs: 2-3
04:04 | Latvian (LAT) vs. (3) tommyboy0515 (CHI) #SRs: 3-3, # Sets to the winner: 0-1
03:04 | Chilenaitor (CHI) vs. digor (RUS) #SRs: 3-3
03:04 | (LL) Jarl_02 (VEN) vs. rodrigol_87 (ARG) #SRs: 2-3

Doubles Finals Results
Matches Counted: 3
Matches Remaining: 0

04:06 | (9) Han Fei-tzu/Randy (ISL/ISL) vs. (16) Snowwy/Jaker (CAN/CAN) #SRs: 1-3

Doubles SF Results
Matches Counted: 4
Matches Remaining: 0

06:06 | (9) Han Fei-tzu/Randy (ISL/ISL) vs. (4) BMT360/starluk (USA/CHN) #SRs: 6-3
04:02 | (16) Snowwy/Jaker (CAN/CAN) vs. (2) Himalaya/PDK (NED/NED) #SRs: 3-2`;

const SAMPLE_RANK=`TT Singles Rankings 2026: January 5th

1 (1) Michael!(GER).......................2795 ...45 ...30 ...25 ...140
2 (2) Egiorazz(LIT).......................2785 ...36 ...25 ...25 ...20
3 (3) Vjatceslav(ESP).....................2665 ...40 ...25 ...25 ...0
4 (4) tommyboy0515(CHI)...................2570 ...48 ...35 ...35 ...10
5 (6) Sdtoot(GBR).........................2430 ...41 ...25 ...25 ...20
38 (40) Digor(RUS)........................1289 ...40 ...5 ...5 ...0
50 (44) Han Fei-Tzu(ISL)..................1142 ...45 ...20 ...20 ...210
65 (58) Rodrigol_87(ARG)..................1005 ...40 ...20 ...20 ...0
72 (74) Jaker(CAN)........................870 ...44 ...20 ...15 ...90
77 (78) Latvian(LAT)......................847 ...43 ...15 ...15 ...5
78 (69) Snowwy(CAN).......................843 ...44 ...20 ...20 ...20
88 (88) Colt th Magnific(FRA).............743 ...36 ...15 ...10 ...10
135 (137) Jarl_02(VEN)....................217 ...16 ...0 ...0 ...0`;

/* ==================================================================
   PERSISTENCE
   One file, data.json, holds everything. The registry is rebuilt from
   the matches and rankings on load, so only the choices you've pinned
   need storing.
   ================================================================== */
const FORMAT = "tennis-tipping/1";
let DIRTY = false;
let LEGACY_INLINE = false;

/* One step of undo, taken immediately before anything is added. Match objects
   are cloned because rank backfilling writes into them; the week list only
   needs its array copied, since weeks are replaced rather than edited. The two
   edits made inside a week, its name and a player's country, are kept beside it. */
let UNDO = null;
function snapshot(label){
  invalidateIssues();
  UNDO = {
    label,
    matches: MATCHES.map(m=>Object.assign({},m)),
    weeks:   WEEKS.slice(),
    pending: PENDING.slice(),
    dupes:   DUPES.slice(),
    seen:    new Set(SEEN),
    pins:    new Map([...PINS].map(([k,v])=>[k,Object.assign({},v)])),
    alias:   new Map(ALIAS),
    countryOk: new Map([...COUNTRY_OK].map(([k,v])=>[k,new Set(v)])),
    names:   WEEKS.map(w=>[w,w.name,w.date]),
    rows:    [],
    published: [],                   // files published since, which now hold what is being undone
    dirtySeasons: new Set(SEASON_DIRTY),
    known:   new Set(KNOWN_SEASONS),
    wasDirty: DIRTY
  };
}
function undoLast(){
  if(!UNDO) return false;
  MATCHES = UNDO.matches; WEEKS = UNDO.weeks;
  PENDING = UNDO.pending; DUPES = UNDO.dupes;
  SEEN.clear(); UNDO.seen.forEach(k=>SEEN.add(k));
  PINS.clear();  UNDO.pins.forEach((v,k)=>PINS.set(k,v));
  ALIAS.clear(); UNDO.alias.forEach((v,k)=>ALIAS.set(k,v));
  COUNTRY_OK.clear(); UNDO.countryOk.forEach((v,k)=>COUNTRY_OK.set(k,v));
  UNDO.names.forEach(([w,n,d])=>{ w.name=n; w.date=d; });
  UNDO.rows.forEach(([row,c])=>{ row.country=c; });
  SEASON_DIRTY.clear(); UNDO.dirtySeasons.forEach(x=>SEASON_DIRTY.add(x));
  KNOWN_SEASONS.clear(); UNDO.known.forEach(x=>KNOWN_SEASONS.add(x));
  DIRTY = UNDO.wasDirty || !!UNDO.published.length;
  UNDO.published.forEach(f=>{ if(f.kind==="rank") SEASON_DIRTY.add(f.season); if(f.kind==="match") MATCH_DIRTY.add(f.season); });
  reindex(); sortWeeks();
  ["Singles","Doubles"].forEach(t=>{ RANK_UI[t].week=null; RANK_UI[t].player=null; });
  UNDO = null;
  refreshAll();
  return true;
}
const markDirty = () => { DIRTY = true; invalidateIssues(); invalidateRecords(); renderSummary(); };

/* ------------------------------------------------------------------
   FILE LAYOUT
   Rankings dwarf everything else — a single season of one tour runs to
   roughly 4,400 rows — so they live in one file per season rather than in
   data.json. Two things keep those files small: a dictionary of player and
   country names, which otherwise repeat on every row, and positional rows
   instead of named fields. Together that's about a sixth of the plain form.
   ------------------------------------------------------------------ */
const RANKINGS_FORMAT = "tt-rankings/1";
const MATCHES_FORMAT  = "tt-matches/1";
const matchFile = s => `matches-${s}.json`;
const MATCH_SEASONS = new Set();      // seasons named by the index
const MATCH_DIRTY   = new Set();

/* Matches are the bulk of everything \u2014 a season runs to well over a megabyte
   written plainly \u2014 so they get the same treatment as the rankings: one file
   per season, names held once in a dictionary, rows as plain arrays. That's
   about an eighth of the size, and entering a week rewrites one year rather
   than the whole archive. */
const MATCH_FIELDS = ["round","disc","stage","week","winnerSeed","winner","winnerCountry",
  "loserSeed","loser","loserCountry","winnerScore","loserScore","winnerSC","loserSC",
  "winnerRank","loserRank","method","isBye","tied"];

function encodeMatches(season){
  const words=[], wi=new Map();
  const w = v => { v = (v===undefined||v===null) ? "" : String(v);
    if(!wi.has(v)){ wi.set(v, words.length); words.push(v); } return wi.get(v); };
  const rows = MATCHES.filter(m=>(m.season||"")===(season==="unknown"?"":season)).map(m=>[
    w(m.event), w(m.round), w(m.disc), w(m.stage), w(m.week),
    w(m.winnerSeed), w(m.winner), w(m.winnerCountry),
    w(m.loserSeed),  w(m.loser),  w(m.loserCountry),
    Number(m.winnerScore)||0, Number(m.loserScore)||0,
    Number(m.winnerSC)||0,    Number(m.loserSC)||0,
    m.winnerRank===""||m.winnerRank==null ? -1 : Number(m.winnerRank),
    m.loserRank===""||m.loserRank==null   ? -1 : Number(m.loserRank),
    w(m.method), m.isBye?1:0, m.tied?1:0
  ]);
  return {format:MATCHES_FORMAT, season, savedAt:new Date().toISOString(), words, rows};
}

function decodeMatches(data){
  if(!data || data.format!==MATCHES_FORMAT) throw new Error(`Expected a ${MATCHES_FORMAT} file.`);
  const W=data.words||[];
  const season = data.season==="unknown" ? "" : data.season;
  for(let i=MATCHES.length-1;i>=0;i--) if((MATCHES[i].season||"")===season) MATCHES.splice(i,1);
  (data.rows||[]).forEach(r=>{
    const m={id:++ROW_ID, season,
      event:W[r[0]], round:W[r[1]], disc:W[r[2]], stage:W[r[3]], week:W[r[4]],
      winnerSeed:W[r[5]], winner:W[r[6]], winnerCountry:W[r[7]],
      loserSeed:W[r[8]],  loser:W[r[9]],  loserCountry:W[r[10]],
      winnerScore:r[11], loserScore:r[12], winnerSC:r[13], loserSC:r[14],
      winnerRank:r[15]===-1?"":r[15], loserRank:r[16]===-1?"":r[16],
      method:W[r[17]], isBye:!!r[18], tied:!!r[19]};
    /* The old database stored a bye as a win over a player called "Bye (no
       match)". It's a bye however it was written, so it's flagged as one here
       and stays out of every record. */
    if(!m.isBye && (isByeSide(m.loser) || isByeSide(m.winner))) m.isBye=true;
    m.level = (MAIN_LEVELS[m.round]!==undefined) ? MAIN_LEVELS[m.round]
            : (QUAL_LEVELS[m.round]!==undefined ? QUAL_LEVELS[m.round] : 0);
    MATCHES.push(m);
  });
  MATCH_SEASONS.add(data.season);
}

/* "unknown" is where a draw added without a season lands. Once those rows are
   gone (undone, or given their season) the name must go too: left in the list,
   data.json points at a matches-unknown.json that was never written, and the
   public page reports a file it couldn't load. */
function matchSeasons(){
  const blank=MATCHES.some(m=>!m.season);
  return [...new Set([...MATCH_SEASONS, ...MATCHES.map(m=>m.season||"unknown")])]
    .filter(s=>s && (s!=="unknown" || blank)).sort((a,b)=>b.localeCompare(a));
}
const loadedMatchSeasons = () =>
  [...new Set(MATCHES.map(m=>m.season||"unknown"))].sort((a,b)=>b.localeCompare(a));
const unloadedMatchSeasons = () =>
  matchSeasons().filter(s=>!loadedMatchSeasons().includes(s));
const seasonKey  = w => (w.season || "unknown");
const seasonFile = s => `rankings-${s}.json`;
const SEASON_DIRTY = new Set();
/* Seasons named by data.json but not currently open. You only need the season
   you're working on in memory, so the index has to keep listing the rest —
   otherwise saving after a partial load would quietly drop them from the site. */
const KNOWN_SEASONS = new Set();

function loadedSeasons(){
  return [...new Set(WEEKS.map(seasonKey))].sort((a,b)=>b.localeCompare(a));
}
function allSeasons(){
  return [...new Set([...KNOWN_SEASONS, ...WEEKS.map(seasonKey)])].sort((a,b)=>b.localeCompare(a));
}
const unloadedSeasons = () => allSeasons().filter(x=>!loadedSeasons().includes(x));

function encodeSeason(season){
  const players=[], pIdx=new Map(), countries=[], cIdx=new Map();
  const idx=(arr,map,v)=>{ v=v??""; if(!map.has(v)){ map.set(v,arr.length); arr.push(v); } return map.get(v); };
  const weeks = WEEKS.filter(w=>seasonKey(w)===season).map(w=>({
    t: (w.tour||"Singles")==="Doubles" ? "D" : "S",
    n: w.name,
    r: (w.list||[]).map(r=>[
        r.rank,
        (r.prev===""||r.prev==null) ? -1 : r.prev,
        idx(players,pIdx,r.name),
        idx(countries,cIdx,r.country),
        r.points,
        (r.events===""||r.events==null) ? -1 : r.events ])
  }));
  const out = {format:RANKINGS_FORMAT, season, savedAt:new Date().toISOString(),
          players, countries, weeks};
  /* 2007-2010 have no surviving lists; theirs are rebuilt from the results.
     The flag travels with the season file so the desk never drops it. A
     season where only some weeks are estimated (February 2006) marks those
     weeks one by one with "e". */
  const sw=WEEKS.filter(w=>seasonKey(w)===season);
  const allEst=sw.length>0 && sw.every(w=>w.est);
  if(allEst) out.estimated = true;
  else sw.forEach((w,i)=>{ if(w.est) weeks[i].e = 1; });
  return out;
}

function decodeSeason(data){
  if(!data || data.format !== RANKINGS_FORMAT)
    throw new Error(`Expected a ${RANKINGS_FORMAT} file.`);
  const P=data.players||[], C=data.countries||[];
  /* Loading a season that's already open replaces it, so picking the same
     folder twice doesn't end up with every week duplicated. */
  const sea = data.season==="unknown" ? "" : data.season;
  for(let i=WEEKS.length-1;i>=0;i--) if((WEEKS[i].season||"")===(sea||"")) WEEKS.splice(i,1);
  (data.weeks||[]).forEach(w=>{
    const list=(w.r||[]).map(row=>({
      rank:row[0], prev: row[1]===-1 ? "" : row[1],
      name:P[row[2]]??"", country:C[row[3]]??"",
      points:row[4], events: row[5]===-1 ? "" : row[5] }));
    const index=new Map();
    list.forEach(r=>{ index.set(keyOf(r.name), r.rank); seePlayer(r.name, r.country); });
    WEEKS.push({name:w.n, season: data.season==="unknown" ? "" : data.season,
                tour: w.t==="D" ? "Doubles" : "Singles",
                list, index, date:weekDate(w.n, data.season), est:!!(data.estimated || w.e)});
  });
}

function serialise(){
  const pinned = [...PINS.entries()].map(([key,p])=>({key, name:p.name, country:p.country}));
  return {
    format: FORMAT,
    savedAt: new Date().toISOString(),
    matchFiles: matchSeasons().map(matchFile),
    rankingFiles: allSeasons().map(seasonFile),
    calendar: CALENDAR,
    aliases: [...ALIAS.entries()].map(([from,to])=>({from,to})),
    countryAccepted: [...COUNTRY_OK.entries()].map(([key,set])=>({key, codes:[...set]})),
    datesAccepted: [...DATE_OK],
    gapsAccepted: [...GAP_OK],
    renameRejected: [...RENAME_NO],
    unknownAccepted: [...UNKNOWN_OK],
    missingAccepted: [...MISSING_OK],
    countryChecks: CHECKS,
    countryChecksKept: [...CHECK_NO],
    teamTitles: TEAM_TITLES,
    teamGroups: TEAM_GROUPS,
    pinned
  };
}

function deserialise(data){
  if(!data || typeof data!=="object") throw new Error("That file isn't a data file.");
  if(!Array.isArray(data.matches) && !Array.isArray(data.matchFiles) && !Array.isArray(data.rankingFiles))
    throw new Error("That doesn't look like a data file.");
  if(data.format && data.format!==FORMAT)
    throw new Error(`That file says it's format "${data.format}", which this page doesn't read.`);

  MATCHES=[]; PENDING=[]; WEEKS=[]; DUPES=[]; SEEN.clear(); REG.clear();
  ALIAS.clear(); PINS.clear(); COUNTRY_OK.clear(); CHECK_NO.clear(); CHECKS=[]; RENAME_NO.clear(); DATE_OK.clear(); GAP_OK.clear(); UNKNOWN_OK.clear(); MISSING_OK.clear();
  CALENDAR=[]; MATCH_SEASONS.clear(); MATCH_DIRTY.clear();
  CAL_INDEX=null;
  (data.matchFiles||[]).forEach(f=>{
    const m=String(f).match(/^matches-(.+)\.json$/i);
    if(m) MATCH_SEASONS.add(m[1]);
  });
  SEASON_DIRTY.clear(); KNOWN_SEASONS.clear();
  LEGACY_INLINE=false; ROW_ID=0;
  (data.rankingFiles||[]).forEach(f=>{
    const m=String(f).match(/^rankings-(.+)\.json$/i);
    if(m) KNOWN_SEASONS.add(m[1]);
  });
  /* Keys in a saved file were made by whatever rules applied at the time. An
     underscore used to be its own character, so a pin recorded against
     "p_varna" no longer finds the player now keyed "p varna" \u2014 the decision
     survives in the file but attaches to nobody. Re-keying on load fixes that
     for good, since the file is rewritten with the current form. */
  (data.aliases||[]).forEach(a=>{ if(a && a.from && a.to) ALIAS.set(rawKey(a.from), rawKey(a.to)); });
  (data.countryAccepted||[]).forEach(m=>{
    if(m && m.key && Array.isArray(m.codes)) COUNTRY_OK.set(keyOf(m.key), new Set(m.codes)); });
  /* files written by an earlier build recorded a single move instead */
  (data.countryMoves||[]).forEach(m=>{
    if(!m || !m.key || !Array.isArray(m.list)) return;
    const set=COUNTRY_OK.get(keyOf(m.key)) || new Set();
    m.list.forEach(x=>{ if(x.from) set.add(x.from); if(x.to) set.add(x.to); });
    COUNTRY_OK.set(keyOf(m.key), set); });
  (data.renameRejected||[]).forEach(k=>{
    const [tour,from,to]=String(k).split("|");
    RENAME_NO.add(to===undefined ? k : [tour, keyOf(from), keyOf(to)].join("|")); });
  TEAM_TITLES=Array.isArray(data.teamTitles) ? data.teamTitles.filter(t=>t && t.event && Array.isArray(t.players)) : [];
  TEAM_GROUPS=Array.isArray(data.teamGroups) ? data.teamGroups.filter(t=>t && t.event && Array.isArray(t.groups)) : [];
  CHECKS=(data.countryChecks||[]).filter(c=>c && c.key && c.code).map(c=>({key:c.key, name:c.name||"", code:String(c.code).toUpperCase(), why:c.why||""}));
  (data.countryChecksKept||[]).forEach(k=>{ const i=String(k).lastIndexOf("|"); if(i>0) CHECK_NO.add(keyOf(k.slice(0,i))+"|"+k.slice(i+1)); });
  (data.datesAccepted||[]).forEach(k=>DATE_OK.add(k));
  (data.gapsAccepted||[]).forEach(k=>GAP_OK.add(k));
  CALENDAR = Array.isArray(data.calendar) ? data.calendar : [];
  CAL_INDEX=null;
  (data.unknownAccepted||[]).forEach(k=>UNKNOWN_OK.add(keyOf(k)));
  (data.missingAccepted||[]).forEach(k=>MISSING_OK.add(String(k)));

  /* Older files kept the weeks inline; newer ones list separate season files
     that the caller loads. Both are accepted so nothing has to be converted
     by hand. */
  (data.weeks||[]).forEach(w=>{
    const index=new Map();
    (w.list||[]).forEach(r=>{ index.set(keyOf(r.name), r.rank); seePlayer(r.name, r.country); });
    WEEKS.push({name:w.name, season:w.season, tour:w.tour||"Singles",
                list:w.list||[], index, date:weekDate(w.name, w.season)});
  });
  if(data.weeks && data.weeks.length){ LEGACY_INLINE = true; loadedSeasons().forEach(x=>SEASON_DIRTY.add(x)); }
  if(data.matches && data.matches.length){
    LEGACY_INLINE = true; loadedMatchSeasons().forEach(x=>MATCH_DIRTY.add(x));
  }
  sortWeeks();

  (data.matches||[]).forEach(m=>{
    const r = Object.assign({}, m);
    r.id = ++ROW_ID;
    r.winnerSeed = normSeed(r.winnerSeed);
    r.loserSeed  = normSeed(r.loserSeed);
    if(r.disc==="Doubles"){
      const wc=(r.winnerCountry||"").split("/"), lc=(r.loserCountry||"").split("/");
      r.winner.split("/").forEach((p,i)=>seePlayer(p.trim(),(wc[i]||"").trim()));
      r.loser .split("/").forEach((p,i)=>seePlayer(p.trim(),(lc[i]||"").trim()));
    } else {
      seePlayer(r.winner, r.winnerCountry);
      seePlayer(r.loser,  r.loserCountry);
    }
    const k=matchKey(r);
    if(SEEN.has(k)) DUPES.push(r); else { SEEN.add(k); MATCHES.push(r); }
  });

  (data.pinned||[]).forEach(p=>{
    const rec={}; if(p.name) rec.name=p.name; if(p.country) rec.country=p.country;
    const k=keyOf(p.key);
    PINS.set(k, rec);
    const e=REG.get(k);
    if(e){ Object.assign(e, rec); e.pinned=true; }
  });

  DIRTY=false;
  ["Singles","Doubles"].forEach(t=>{ RANK_UI[t].week=null; RANK_UI[t].player=null; RANK_UI[t].q=""; });
  refreshAll();
  return {matches:MATCHES.length, weeks:WEEKS.length, dupes:DUPES.length};
}

/* An alias changes what counts as the same player, so every derived index
   built on keys has to be laid down again. Matches themselves are untouched;
   only the lookups are rebuilt. */
function reindex(){
  invalidateIssues(); invalidateRecords();
  CAL_INDEX=null; LATEST_COUNTRY=null; DERIVED.clear(); PICK_INDEX=null;
  REG.clear(); SEEN.clear();
  for(const w of WEEKS){
    w.index = new Map();
    (w.list||[]).forEach(r=>{ w.index.set(keyOf(r.name), r.rank); seePlayer(r.name, r.country); });
  }
  sortWeeks();
  for(const r of MATCHES){
    if(r.disc==="Doubles"){
      const wc=(r.winnerCountry||"").split("/"), lc=(r.loserCountry||"").split("/");
      r.winner.split("/").forEach((p,i)=>seePlayer(p.trim(),(wc[i]||"").trim()));
      r.loser .split("/").forEach((p,i)=>seePlayer(p.trim(),(lc[i]||"").trim()));
    } else {
      seePlayer(r.winner, r.winnerCountry);
      seePlayer(r.loser,  r.loserCountry);
    }
    SEEN.add(matchKey(r));
  }
  PINS.forEach((p,k)=>{ const e=REG.get(k); if(e){ if(p.name) e.name=p.name;
    if(p.country) e.country=p.country; e.pinned=true; } });
  COUNTRY_OK.forEach((_,k)=>applyAcceptedCountry(k));
}

/* Pins are held separately from the registry so a rebuild doesn't lose them. */
const PINS = new Map();
function pin(key, field, value){
  const cur = PINS.get(key) || {};
  cur[field] = value; PINS.set(key, cur);
  const e = REG.get(key); if(e){ e[field] = value; e.pinned = true; }
}

function mergePlayers(fromName, toName){
  const from = keyOf(fromName), to = keyOf(toName);
  if(!from || !to) throw new Error("Pick both players.");
  if(from === to)  throw new Error("Those are already the same player.");
  if(!REG.has(from)) throw new Error(`No player called "${fromName}".`);
  if(!REG.has(to))   throw new Error(`No player called "${toName}".`);

  /* One person can't have faced or partnered themselves, so if these two ever
     shared a match they're different people and this is a mistake. */
  for(const r of MATCHES){
    if(r.disc === "Doubles"){
      const side = t => new Set(String(t).split("/").map(x=>keyOf(x)));
      for(const t of [r.winner, r.loser]){
        const s = side(t);
        if(s.has(from) && s.has(to))
          throw new Error(`${canonName(fromName)} and ${canonName(toName)} played together as a team in ${r.event} \u2014 they can't be one person.`);
      }
      const w = side(r.winner), l = side(r.loser);
      if((w.has(from)&&l.has(to)) || (w.has(to)&&l.has(from)))
        throw new Error(`${canonName(fromName)} and ${canonName(toName)} met in ${r.event} ${r.round} \u2014 they can't be one person.`);
    } else {
      const w = keyOf(r.winner), l = keyOf(r.loser);
      if((w===from&&l===to) || (w===to&&l===from))
        throw new Error(`${canonName(fromName)} and ${canonName(toName)} played each other in ${r.event} ${r.round} \u2014 they can't be one person.`);
    }
  }

  ALIAS.set(from, to);
  const target = REG.get(to);
  reindex();
  if(target) pin(keyOf(toName), "name", target.name);
  reindex();
}

function unmerge(fromKey){ ALIAS.delete(fromKey); reindex(); }

/* Matches are grouped the way they were entered, so a mis-tagged paste can be
   taken back out in one go rather than row by row. */
function matchGroups(){
  const g=new Map();
  for(const r of MATCHES){
    const k=[r.event, r.season||"", r.disc, r.stage].join("|");
    if(!g.has(k)) g.set(k, {event:r.event, season:r.season||"", disc:r.disc,
      stage:r.stage, rows:[], weeks:new Set()});
    const e=g.get(k); e.rows.push(r); e.weeks.add(r.week||"");
  }
  return [...g.values()].sort((a,b)=>
    (a.event||"").localeCompare(b.event||"") || (b.season||"").localeCompare(a.season||"") ||
    a.disc.localeCompare(b.disc) || a.stage.localeCompare(b.stage));
}
function removeMatches(rows){
  rows.forEach(r=>MATCH_DIRTY.add(r.season||"unknown"));
  const kill=new Set(rows.map(r=>r.id));
  MATCHES = MATCHES.filter(r=>!kill.has(r.id));
  SEEN.clear(); MATCHES.forEach(r=>SEEN.add(matchKey(r)));
  reindex();
}

function removeWeek(name, season, tour){
  const i = WEEKS.findIndex(w => w.name===name && (w.season||"")===(season||"") && (w.tour||"Singles")===tour);
  if(i < 0) return false;
  SEASON_DIRTY.add(season||"unknown");
  WEEKS.splice(i,1);
  /* any match tagged with it loses its ranks rather than keeping stale ones */
  if(tour==="Singles") for(const r of MATCHES)
    if(r.week===name && (r.season||"")===(season||"")){ r.week=""; r.winnerRank=""; r.loserRank=""; }
  return true;
}

function saveMsg(text, cls){ const m=$("saveMsg"); if(!m) return; m.className="msg"+(cls?" "+cls:""); m.textContent=text; }

function saveJson(obj, filename, pretty){
  const text = pretty ? JSON.stringify(obj,null,1) : JSON.stringify(obj);
  const url=URL.createObjectURL(new Blob([text],{type:"application/json"}));
  const a=document.createElement("a");
  a.href=url; a.download=filename; document.body.appendChild(a); a.click(); a.remove();
  setTimeout(()=>URL.revokeObjectURL(url),1500);
  return text.length;
}

function saveIndex(){
  const n = saveJson(serialise(), "data.json", true);
  return n;
}
function saveSeason(season){
  const n = saveJson(encodeSeason(season), seasonFile(season), false);
  SEASON_DIRTY.delete(season);
  return n;
}
function saveMatchSeason(season){
  const n = saveJson(encodeMatches(season), matchFile(season), false);
  MATCH_DIRTY.delete(season);
  return n;
}

/* Browsers queue downloads rather than firing them at once, so they're spaced
   out; without the gap most of them are silently dropped. */
async function saveAll(){
  const seasons = loadedSeasons(), msea = loadedMatchSeasons();
  let bytes = saveIndex();
  for(const s of seasons){
    await new Promise(r=>setTimeout(r,450));
    bytes += saveSeason(s);
  }
  for(const s of msea){
    await new Promise(r=>setTimeout(r,450));
    bytes += saveMatchSeason(s);
  }
  DIRTY=false; LEGACY_INLINE=false; renderSummary(); renderFileManager();
  const missing=unloadedSeasons().concat(unloadedMatchSeasons());
  saveMsg(`Saved data.json, ${seasons.length} ranking and ${msea.length} match file${(seasons.length+msea.length)===1?"":"s"} `
    + `(${(bytes/1024).toFixed(0)} KB in total). Put them all in the same folder.`
    + (missing.length ? ` ${missing.length} other season${missing.length===1?"":"s"} `
        + `(${missing.join(", ")}) weren't open and haven't been rewritten \u2014 leave those files where they are.` : ""),
    missing.length ? "warn" : "");
}
on("btnSave", "click", ()=>{
  if(!MATCHES.length && !WEEKS.length){ saveMsg("Nothing to save yet.","err"); return; }
  saveAll();
});

on("btnLoad", "click", ()=>{
  if(DIRTY && !confirm("Loading replaces what's on screen, and you have unsaved changes. Continue?")) return;
  $("fileIn").click();
});
/* A folder or a multiple selection arrives in no particular order, so the
   index is read first and the season files after it \u2014 loading the index is
   what clears the board, so doing it second would wipe the seasons. */
function readFileText(f){
  return new Promise((res,rej)=>{
    const rd=new FileReader();
    rd.onload=()=>res(rd.result);
    rd.onerror=()=>rej(new Error(`couldn't read ${f.name}`));
    rd.readAsText(f);
  });
}

async function loadFiles(files){
  const list=[...files].filter(f=>/\.json$/i.test(f.name));
  if(!list.length){ saveMsg("No .json files in that selection.","err"); return; }

  const parsed=[], bad=[];
  for(const f of list){
    try{ parsed.push({f, data:JSON.parse(await readFileText(f))}); }
    catch(err){ bad.push(`${f.name} (${err.message})`); }
  }
  const index   = parsed.filter(p=>p.data && (Array.isArray(p.data.matches)
                    || Array.isArray(p.data.matchFiles) || Array.isArray(p.data.rankingFiles)));
  const seasons = parsed.filter(p=>p.data && p.data.format===RANKINGS_FORMAT);
  const matchF  = parsed.filter(p=>p.data && p.data.format===MATCHES_FORMAT);
  const unknown = parsed.filter(p=>!index.includes(p) && !seasons.includes(p) && !matchF.includes(p));

  if(index.length>1){
    saveMsg(`That selection has ${index.length} index files (${index.map(p=>p.f.name).join(", ")}). `
      + "Pick one folder at a time.","err");
    return;
  }

  snapshot("file load");
  const notes=[];
  if(index.length){
    try{
      const r=deserialise(index[0].data);
      notes.push(`${r.matches} matches from ${index[0].f.name}`);
    }catch(err){ saveMsg(`Couldn't read ${index[0].f.name}: ${err.message}`,"err"); return; }
  }
  let weeks=0;
  seasons.sort((a,b)=>String(a.data.season).localeCompare(String(b.data.season)));
  seasons.forEach(p=>{
    try{ decodeSeason(p.data); KNOWN_SEASONS.add(p.data.season); weeks+=(p.data.weeks||[]).length; }
    catch(err){ bad.push(`${p.f.name} (${err.message})`); }
  });
  let mrows=0;
  matchF.sort((a,b)=>String(a.data.season).localeCompare(String(b.data.season)));
  matchF.forEach(p=>{
    try{ decodeMatches(p.data); mrows+=(p.data.rows||[]).length; }
    catch(err){ bad.push(`${p.f.name} (${err.message})`); }
  });
  sortWeeks();
  SEEN.clear(); MATCHES.forEach(r=>SEEN.add(matchKey(r)));
  reindex();
  invalidateIssues();
  ["Singles","Doubles"].forEach(t=>{ RANK_UI[t].week=null; RANK_UI[t].player=null; });
  DIRTY=false;
  refreshAll();

  if(matchF.length) notes.push(`${mrows.toLocaleString()} matches across `
    + `${matchF.length} season file${matchF.length===1?"":"s"} (${matchF.map(p=>p.data.season).join(", ")})`);
  if(seasons.length) notes.push(`${weeks.toLocaleString()} ranking weeks across `
    + `${seasons.length} season file${seasons.length===1?"":"s"} (${seasons.map(p=>p.data.season).join(", ")})`);
  if(!index.length && seasons.length) notes.push("no index file in that selection, so matches were left as they are");
  if(unknown.length) notes.push(`${unknown.length} file${unknown.length===1?"":"s"} skipped, not recognised `
    + `(${unknown.map(p=>p.f.name).slice(0,3).join(", ")})`);
  if(bad.length) notes.push(`${bad.length} failed: ${bad.slice(0,3).join(", ")}`);

  saveMsg("Loaded " + notes.join("; ") + ".", (bad.length||unknown.length) ? "warn" : "");
}

on("fileIn", "change", e=>{ const f=e.target.files; if(f&&f.length) loadFiles(f); e.target.value=""; });
on("folderIn", "change", e=>{ const f=e.target.files; if(f&&f.length) loadFiles(f); e.target.value=""; });
on("btnLoadFolder", "click", ()=>{
  if(DIRTY && !confirm("Loading replaces what's on screen, and you have unsaved changes. Continue?")) return;
  $("folderIn").click();
});

/* Pick up data.json sitting beside this page. Anything that goes wrong is
   reported on the page: a blank site with no explanation is the worst
   possible outcome, so every failure says what happened and what to do. */
function loadBanner(kind, title, detail){
  const wrap = document.querySelector(".wrap");
  if(!wrap) return;
  const old = $("loadBanner"); if(old) old.remove();
  if(!title && !detail) return;            // nothing to say, so no empty bar
  const el = document.createElement("div");
  el.id = "loadBanner";
  el.className = "msg " + kind;
  el.style.margin = "0 0 20px";
  el.innerHTML = `<strong>${esc(title)}</strong><br>${detail}`;
  const nav = $("navbar") || document.querySelector("nav");
  wrap.insertBefore(el, nav ? nav.nextSibling : wrap.firstChild);
}

/* The files arrive in whatever order the network hands them over. Putting the
   seasons back in one order (newest first, each season's rows as saved) means
   ties are broken the same way on every visit. */
function settleSeasons(){
  MATCHES.sort((a,b)=>String(b.season||"").localeCompare(String(a.season||"")));
}

async function autoload(){
  const local = location.protocol === "file:";
  let res;
  try{
    /* "no-cache" asks GitHub whether each file has changed and only downloads
       the ones that have, so a new upload still shows straight away. */
    res = await fetch("data.json", {cache:"no-cache"});
  }catch(err){
    if(local){
      loadBanner("warn","Opened straight from your hard drive, so data.json can't load",
        `Browsers block a local page from reading a local file. ${EDIT
          ? "Use <b>Load a data file</b> on the Add data tab."
          : "This is only a limitation of opening the file directly \u2014 the published site loads normally."}`);
    } else {
      loadBanner("err","Couldn't reach data.json",
        `The request failed: ${esc(err.message)}. Check that <code>data.json</code> sits in the same folder as this page.`);
    }
    return false;
  }
  if(!res.ok){
    loadBanner("err", `data.json returned ${res.status}`,
      res.status===404
        ? "That file isn't where this page expects it. It must sit in the <b>same folder</b> as index.html, spelled exactly <code>data.json</code> in lower case."
        : "The server refused the request.");
    return false;
  }
  let json;
  try{ json = await res.json(); }
  catch(err){
    loadBanner("err","data.json isn't valid JSON",
      "The file downloaded but couldn't be read. Re-save it from the editor and upload it again.");
    return false;
  }
  try{
    const r = deserialise(json);
    /* Twenty seasons is several megabytes and most visitors want the recent
       ones. The newest few arrive first so the page is usable in about a
       second, and the rest follow in the background. */
    const seasonOf = f => (String(f).match(/-(\d{4})\.json$/) || [,""])[1];
    const all = (json.rankingFiles || []).concat(json.matchFiles || []);
    const newest = [...new Set(all.map(seasonOf).filter(Boolean))]
      .sort((a,b)=>b.localeCompare(a)).slice(0,3);
    const first = all.filter(f=>!seasonOf(f) || newest.includes(seasonOf(f)));
    const rest  = all.filter(f=>!first.includes(f));

    const grab = async f => {
      try{
        const fr = await fetch(f, {cache:"no-cache"});
        if(!fr.ok) return {f, err:`returned ${fr.status}`};
        const body = await fr.json();
        body.format===MATCHES_FORMAT ? decodeMatches(body) : decodeSeason(body);
        return {f, ok:true};
      }catch(e){ return {f, err:e.message}; }
    };

    const files = all;
    if(files.length){
      const results = await Promise.all(first.map(grab));
      if(rest.length){
        loadBanner("info", `Showing ${newest.slice().reverse().join(", ")} \u2014 `
          + `loading ${rest.length} earlier file${rest.length===1?"":"s"}\u2026`, "");
        OLDER = true;
        setTimeout(async ()=>{
          const more = await Promise.all(rest.map(grab));
          OLDER = false;
          settleSeasons(); sortWeeks(); reindex();
          /* on the site the address says what to show: a player or a list from a link stays */
          if(EDIT) ["Singles","Doubles"].forEach(t=>{ RANK_UI[t].week=null; RANK_UI[t].player=null; });
          refreshAll();
          const bad = more.filter(x=>x.err);
          if(bad.length) loadBanner("err", `${bad.length} file${bad.length===1?"":"s"} couldn't be loaded`,
            bad.map(x=>`<code>${esc(x.f)}</code> \u2014 ${esc(x.err)}`).join("<br>"));
          else loadBanner("", "", "");
        }, 50);
      }
      settleSeasons(); sortWeeks();
      /* Loading the seasons adds players the index never saw, so the registry
         has to be rebuilt \u2014 and rebuilding is what re-applies the pins and the
         accepted countries. Without this a settled choice loads but doesn't
         show. */
      reindex();
      ["Singles","Doubles"].forEach(t=>{ RANK_UI[t].week=null; RANK_UI[t].player=null; });
      refreshAll();
      seasonHeading();
      const failed = results.filter(x=>x.err);
      if(failed.length){
        loadBanner("err", `${failed.length} ranking file${failed.length===1?"":"s"} couldn't be loaded`,
          failed.map(x=>`<code>${esc(x.f)}</code> \u2014 ${esc(x.err)}`).join("<br>") +
          "<br>Every file listed in data.json must sit in the same folder.");
      }
      r.weeks = WEEKS.length;
    }
    if(!r.weeks && !r.matches){
      loadBanner("warn","data.json loaded, but it's empty",
        "No matches and no ranking weeks in the file.");
      return true;
    }
    if(EDIT) saveMsg(`Loaded ${r.matches} matches and ${r.weeks} ranking weeks from data.json.`);
    return true;
  }catch(err){
    loadBanner("err","data.json couldn't be loaded", esc(err.message));
    return false;
  }
}

window.addEventListener("beforeunload", e=>{
  if(!DIRTY) return;
  e.preventDefault(); e.returnValue="";
});

/* ==================================================================
   MODE
   The public page and the editor are separate files. Which one this is
   comes from <body data-mode>, set in the markup.
   ================================================================== */
function applyMode(){
  const flag=$("modeFlag"); if(!flag) return;
  flag.innerHTML = EDIT
    ? 'Editor \u00b7 <a href="index.html">view the public page</a>'
    : 'Read-only';
}

function checkVersion(){
  const want = document.body.dataset.appVersion;
  if(want && want !== APP_VERSION){
    loadBanner("err","These files are from different versions",
      `This page expects app.js version <code>${esc(want)}</code> but the loaded one is
       <code>${esc(APP_VERSION)}</code>. Upload <b>index.html</b>, <b>desk.html</b> and
       <b>app.js</b> from the same batch, then hard-refresh with Ctrl-Shift-R.`);
    return false;
  }
  if(!document.getElementById("rankMount")){
    loadBanner("err","This page is older than app.js",
      "The rankings section is missing from the markup. Re-upload <b>index.html</b> and <b>desk.html</b>, then hard-refresh with Ctrl-Shift-R.");
    return false;
  }
  return true;
}

/* ------------------------------------------------------------------
   FIND A PLAYER
   A box in the menu bar: type a few letters, pick a name, land on their page.
   ------------------------------------------------------------------ */
(function(){
  const input=$("qsInput"), list=$("qsList");
  if(!input || !list) return;
  let index=null, size=-1, picks=[], at=0;
  const build=()=>{
    if(index && size===MATCHES.length) return;
    size=MATCHES.length;
    const n=new Map();
    const add=(nm,disc)=>{ if(isByeName(nm)) return; const k=keyOf(nm);
      const e=n.get(k)||{s:0,d:0}; e[disc==="Doubles"?"d":"s"]++; n.set(k,e); };
    for(const m of MATCHES){
      if(m.isBye) continue;
      if(m.disc==="Doubles"){ m.winner.split("/").forEach(p=>add(p.trim(),"Doubles"));
        m.loser.split("/").forEach(p=>add(p.trim(),"Doubles")); }
      else { add(m.winner,"Singles"); add(m.loser,"Singles"); }
    }
    index=[...REG.values()].map(e=>{ const c=n.get(e.key)||{s:0,d:0};
      return {name:e.name, low:e.name.toLowerCase(), country:e.country||"", s:c.s, d:c.d}; })
      .filter(e=>e.s+e.d>0);
  };
  const close=()=>{ list.innerHTML=""; list.hidden=true; picks=[]; };
  const go=p=>{ input.value=""; close(); input.blur(); showPlayer(p.name, p.s ? "Singles" : "Doubles"); };
  const draw=()=>{
    list.innerHTML="";
    picks.forEach((p,i)=>{
      const b=document.createElement("button"); b.type="button"; b.className=i===at?"on":"";
      b.innerHTML=`<span>${esc(p.name)}</span><span class="c">${esc(p.country)}</span>
        <span class="n">${(p.s+p.d).toLocaleString()} matches</span>`;
      b.addEventListener("mousedown",e=>{ e.preventDefault(); go(p); });
      list.appendChild(b);
    });
    if(!picks.length){ const d=document.createElement("div"); d.className="none"; d.textContent="No player by that name"; list.appendChild(d); }
    list.hidden=false;
  };
  input.addEventListener("input",()=>{
    const q=input.value.trim().toLowerCase();
    if(!q){ close(); return; }
    build();
    const flat=q.replace(/[^a-z0-9]/g,"");
    picks=index.filter(e=>e.low.includes(q) || (flat && e.low.replace(/[^a-z0-9]/g,"").includes(flat)))
      .sort((a,b)=>(b.low.startsWith(q)-a.low.startsWith(q)) || (b.s+b.d)-(a.s+a.d))
      .slice(0,8);
    at=0; draw();
  });
  input.addEventListener("keydown",e=>{
    if(e.key==="Escape"){ input.value=""; close(); return; }
    if(list.hidden || !picks.length) return;
    if(e.key==="ArrowDown"){ at=(at+1)%picks.length; draw(); e.preventDefault(); }
    else if(e.key==="ArrowUp"){ at=(at+picks.length-1)%picks.length; draw(); e.preventDefault(); }
    else if(e.key==="Enter"){ go(picks[at]); e.preventDefault(); }
  });
  input.addEventListener("blur",()=>setTimeout(close,120));
})();

applyMode();
refreshAll();
checkVersion();
autoload().then(()=>{ LOADING=false; if(location.hash) applyHash(); if(!MATCHES.length) renderOverview(); });
loadAwards();
loadRules();
loadStaff();

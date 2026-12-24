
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
        state.key=c.k; render(); });
      tr.appendChild(th);
    });
    if(cfg.extraHead){ const th=document.createElement("th"); th.className="nosort editcol"; tr.appendChild(th); }
  }
  function sorted(rows){
    if(!state.key) return rows;
    const col = cfg.cols().find(c=>c.k===state.key) || {};
    const k = col.sortAs || state.key;
    return rows.slice().sort((a,b)=>{
      let x=a[k], y=b[k];
      /* parseFloat("2018-02-26") is 2018, so a date or a score column used to
         compare as a number and every row in the same year tied. A value only
         counts as numeric when the whole of it is a number. */
      const isNum = v => typeof v==="number" ||
        (typeof v==="string" && /^-?\d+(\.\d+)?$/.test(v.trim()) && v.trim()!=="");
      if(isNum(x) && isNum(y)) return (parseFloat(x)-parseFloat(y))*state.dir;
      x=String(x??"").toLowerCase(); y=String(y??"").toLowerCase();
      if(x==="") return 1; if(y==="") return -1;
      return x.localeCompare(y)*state.dir;
    });
  }
  const CAP = 600;
  function render(){
    /* A column can disappear (the Events filter hides some), and a sort on it
       would order the rows by a figure nobody can see. */
    if(state.key && !cfg.cols().some(c=>c.k===state.key)){
      state.key=cfg.defaultSort||null; state.dir=cfg.defaultDir||1; }
    head();
    const all = sorted(cfg.rows());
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
    if(cfg.empty) $(cfg.empty).style.display = rows.length ? "none" : "block";
    cfg.last = rows;
  }
  return {render, cols:cfg.cols, current:()=>cfg.last||[]};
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
  all:"Every event, Challengers included. W\u2013L is the main-draw record; qualifying has its own columns.",
  atp:"Main draws at tour level \u2014 Grand Slams, Masters, the year-end Finals and the rest of the ATP calendar. Challengers, Futures, the team events and the Australian Open Mixed exhibition are left out.",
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

function blankRec(){
  const r={w:0,l:0,titles:0,finals:0,sfs:0,t10w:0,t10l:0,
           qw:0,ql:0,qualified:0,mdQw:0,mdQl:0,mdLLw:0,mdLLl:0,lastTitle:"",lastTitleOn:""};
  SURFACES.forEach(s=>{ r["s_"+s]=0; r["l_"+s]=0; });
  return r;
}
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
    if(t>=5 && w/t>bestPct){ bestPct=w/t; best=s; }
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
  const rec = new Map();
  const get = n => { const k=keyOf(n); if(!rec.has(k)) rec.set(k,blankRec()); return rec.get(k); };

  for(const r of MATCHES){
    if(r.disc!=="Singles" || r.isBye) continue;
    if(!inSeasons(r.season, season)) continue;
    const b=matchBucket(r, level);
    if(!b) continue;
    const surf=surfaceOf(r);
    if(surface && surf!==surface) continue;
    const W=get(r.winner), L=get(r.loser);
    if(surf){ W["s_"+surf]++; L["l_"+surf]++; }
    if(b==="q"){
      W.w++; L.l++;
      if(r.round==="QFR") W.qualified++;
    } else if(b==="main"){
      W.w++; L.l++;
      const lr=rankNum(r.loserRank), wr=rankNum(r.winnerRank);
      if(lr!==null && lr<=10) W.t10w++;
      if(wr!==null && wr<=10) L.t10l++;
      if(titleFinal(r)){ W.titles++; L.finals++; noteTitle(W, r); }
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
      titles:v.titles, finals:v.finals, sfs:v.sfs,
      t10w:v.t10w, t10l:v.t10l,
      qw:v.qw, ql:v.ql, qualified:v.qualified,
      mdQw:v.mdQw, mdQl:v.mdQl, mdLLw:v.mdLLw, mdLLl:v.mdLLl,
      lastTitle:v.lastTitle, lastTitleOn:v.lastTitleOn, ...surfaceCols(v)});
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
  const rec = new Map(), disp = new Map(), mates = new Map();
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
    const Ws=sides(r.winner), Ls=sides(r.loser);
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
      if(titleFinal(r)){ each(Ws,W=>{ W.titles++; noteTitle(W, r); }); each(Ls,L=>L.finals++); }
      if(r.round==="SF"){ each(Ls,L=>L.sfs++); }
      if(isQ(r.winnerSeed)) each(Ws,W=>W.mdQw++);
      if(isQ(r.loserSeed))  each(Ls,L=>L.mdQl++);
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
      pct:(v.w+v.l)?v.w/(v.w+v.l):-1, titles:v.titles, finals:v.finals, sfs:v.sfs,
      qw:v.qw, ql:v.ql, qualified:v.qualified, mdQw:v.mdQw, mdQl:v.mdQl,
      lastTitle:v.lastTitle, lastTitleOn:v.lastTitleOn, ...surfaceCols(v)});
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
    if(r.week===old && (r.season||"")===(w.season||"")) r.week=newName;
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
    const isD = r.disc==="Doubles";
    r.winnerCountry = fixSide(r.winner, r.winnerCountry, isD);
    r.loserCountry  = fixSide(r.loser,  r.loserCountry,  isD);
  }
  for(const w of WEEKS)
    for(const row of (w.list||[]))
      if(keyOf(row.name)===key && row.country===from){ row.country=to; hits++; }

  const set=COUNTRY_OK.get(key);
  if(set){ set.delete(from); if(!set.size) COUNTRY_OK.delete(key); }
  WEEKS.forEach(w=>SEASON_DIRTY.add(w.season||"unknown"));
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
function rrStandings(g, disc){
  const st=new Map();
  g.forEach(m=>[["winner",true],["loser",false]].forEach(([s,won])=>{
    const k=idOf(m[s],disc);
    if(!st.has(k)) st.set(k,{raw:m[s], w:0, l:0, pf:0, pa:0});
    const o=st.get(k);
    if(!m.isBye){ if(won) o.w++; else o.l++; }
    o.pf += s==="winner" ? m.winnerScore : m.loserScore;
    o.pa += s==="winner" ? m.loserScore : m.winnerScore;
  }));
  return [...st.values()].sort((a,b)=>b.w-a.w || (b.pf-b.pa)-(a.pf-a.pa) || b.pf-a.pf);
}
/* year-end Finals and other individual round robins */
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
      {k:"p", h:disc==="Doubles"?"Team":"Player", render:r=>nameLinks(r.raw,disc)},
      {k:"wl", h:"Won–lost", cls:"num", render:r=>`${r.w}–${r.l}`},
      {k:"pts", h:"Points", cls:"num", render:r=>`${r.pf}–${r.pa}`}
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
      {k:"pts", h:"Points", cls:"num", render:r=>String(r.pts)}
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
const MATCH_COLS = [
  {k:"event",h:"Event"}, {k:"season",h:"Season",cls:"mono"},
  {k:"disc",h:"Discipline"}, {k:"stage",h:"Stage"},
  {k:"round",h:"Round",cls:"rnd",sortAs:"level"},
  {k:"winnerSeed",h:"Winner Seed",cls:"seed"},
  {k:"winner",h:"Winner",cls:"win",render:r=>{
      const nm=r.disc==="Doubles"?canonTeam(r.winner):canonName(r.winner);
      if(r.disc==="Doubles") return esc(nm);
      const b=document.createElement("button"); b.className="linkish"; b.textContent=nm;
      b.addEventListener("click",()=>showPlayer(nm,"Singles")); return b;
    }, csv:r=>r.disc==="Doubles"?canonTeam(r.winner):canonName(r.winner)},
  {k:"winnerCountry",h:"Winner Country",cls:"ctry"},
  {k:"loserSeed",h:"Loser Seed",cls:"seed"},
  {k:"loser",h:"Loser",cls:"lose",render:r=>nameLinks(r.loser, r.disc),
    csv:r=>r.disc==="Doubles"?canonTeam(r.loser):canonName(r.loser)},
  {k:"loserCountry",h:"Loser Country",cls:"ctry"},
  {k:"winnerScore",h:"Winner Score",cls:"num"}, {k:"loserScore",h:"Loser Score",cls:"num"},
  {k:"winnerSC",h:"Winner SC Score",cls:"num"}, {k:"loserSC",h:"Loser SC Score",cls:"num"},
  {k:"winnerRank",h:"Winner Rank",cls:"num"}, {k:"loserRank",h:"Loser Rank",cls:"num"}
];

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
  const rows=managerRows(CAL_UI.mgrSeason);
  const COLS=[{k:"manager",h:"Manager",render:r=>{
      const b=document.createElement("button"); b.className="linkish"; b.textContent=r.manager;
      b.addEventListener("click",()=>showManager(r.manager)); return b;
    }, csv:r=>r.manager},
    {k:"events",h:"Tournaments run",cls:"num",desc:true},
    {k:"seasons",h:"Seasons",cls:"num",desc:true},
    {k:"span",h:"Active",cls:"mono",sortAs:"first"},
    {k:"perSeason",h:"Per season",cls:"num",desc:true},
    {k:"challengers",h:"Challengers",cls:"num"},
    {k:"majors",h:"128 draws",cls:"num"},{k:"surfaces",h:"Surfaces"},{k:"run",h:"Including"}];
  dl.addEventListener("click",()=>downloadCsv(COLS, rows, "managers.csv"));
  mount.appendChild(tableOf(COLS, rows));
  const p=document.createElement("p"); p.className="hint";
  const oneYear=rows.filter(r=>r.seasons===1).length;
  const sea=CAL_UI.mgrSeason;
  const cancelled=CALENDAR.filter(c=>(!sea||c.season===sea) && !c.manager && !toCome(c)).length;
  const next=sea ? CALENDAR.filter(c=>c.season===sea && toCome(c)) : [], open=next.filter(c=>!c.manager).length;
  p.textContent=`${rows.length} managers \u00b7 ${rows.reduce((n,r)=>n+r.events,0)} tournaments`
    + (oneYear?` \u00b7 ${oneYear} ran events in a single season`:"")
    + (cancelled?` \u00b7 ${cancelled} cancelled events have no manager`:"")
    + (next.length?` \u00b7 ${next.length} not played yet`:"")
    + (open?` \u00b7 ${open} still without a manager`:"") + ".";
  mount.appendChild(p);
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
/* Puts the current ranking on each row; "" for a player who isn't ranked. */
function withRank(rows, tour){
  const w=latestWeek(tour), by=new Map();
  ((w&&w.list)||[]).forEach(r=>{ const k=keyOf(r.name); if(!by.has(k)) by.set(k,r.rank); });
  rows.forEach(r=>{ r.rankNow=by.get(r.key)||""; });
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
  RANK_COL,
  {k:"w",h:"W",cls:"num",desc:true}, {k:"l",h:"L",cls:"num"},
  {k:"pct",h:"Win %",render:r=>wlBar(r.w,r.l),
    csv:r=>(r.w+r.l)?Math.round(r.w/(r.w+r.l)*100)+"%":"",desc:true},
  {k:"titles",h:"Titles",cls:"num",desc:true}, {k:"finals",h:"Finals",cls:"num",desc:true},
  {k:"sfs",h:"Semi-Finals",cls:"num",desc:true},
  {k:"t10w",h:"W vs Top 10",cls:"num",desc:true}, {k:"t10l",h:"L vs Top 10",cls:"num"},
  {k:"qw",h:"Q W",cls:"num",desc:true}, {k:"ql",h:"Q L",cls:"num"},
  {k:"qualified",h:"Times Qualified",cls:"num",desc:true},
  {k:"mdQw",h:"MD W as Q",cls:"num",desc:true}, {k:"mdQl",h:"MD L as Q",cls:"num"},
  {k:"mdLLw",h:"MD W as LL",cls:"num",desc:true}, {k:"mdLLl",h:"MD L as LL",cls:"num"},
  {k:"surf_H",h:"Hard",cls:"mono",sortAs:"surfw_H",desc:true},
  {k:"surf_CL",h:"Clay",cls:"mono",sortAs:"surfw_CL",desc:true},
  {k:"surf_G",h:"Grass",cls:"mono",sortAs:"surfw_G",desc:true},
  {k:"surf_IH",h:"Indoor",cls:"mono",sortAs:"surfw_IH",desc:true},
  {k:"bestSurface",h:"Best surface",sortAs:"bestSurfacePct",desc:true},
  {k:"best",h:"Best win",cls:"num",sortAs:"bestNum",
    render:r=>r.best?esc(r.best):"\u2014", csv:r=>r.best},
  {k:"streak",h:"Longest run",cls:"num",desc:true},
  {k:"lastTitle",h:"Most Recent Title",sortAs:"lastTitleOn",desc:true}
];

const TEAM_COLS = [
  {k:"team",h:"Team",render:r=>nameLinks(r.team,"Doubles"), csv:r=>r.team},
  LAST_COL,
  {k:"w",h:"W",cls:"num",desc:true}, {k:"l",h:"L",cls:"num"},
  {k:"pct",h:"Win %",render:r=>wlBar(r.w,r.l),
    csv:r=>(r.w+r.l)?Math.round(r.w/(r.w+r.l)*100)+"%":"",desc:true},
  {k:"titles",h:"Titles",cls:"num",desc:true}, {k:"finals",h:"Finals",cls:"num",desc:true},
  {k:"sfs",h:"Semi-Finals",cls:"num",desc:true},
  {k:"qw",h:"Q W",cls:"num",desc:true}, {k:"ql",h:"Q L",cls:"num"},
  {k:"qualified",h:"Times Qualified",cls:"num",desc:true},
  {k:"mdQw",h:"MD W as Q",cls:"num",desc:true}, {k:"mdQl",h:"MD L as Q",cls:"num"},
  {k:"surf_H",h:"Hard",cls:"mono",sortAs:"surfw_H",desc:true},
  {k:"surf_CL",h:"Clay",cls:"mono",sortAs:"surfw_CL",desc:true},
  {k:"surf_G",h:"Grass",cls:"mono",sortAs:"surfw_G",desc:true},
  {k:"surf_IH",h:"Indoor",cls:"mono",sortAs:"surfw_IH",desc:true},
  {k:"bestSurface",h:"Best surface",sortAs:"bestSurfacePct",desc:true},
  {k:"lastTitle",h:"Most Recent Title",sortAs:"lastTitleOn",desc:true}
];

/* The Doubles tab's "Players" view: each player's doubles record, whoever
   the partner was. Same figures as the team view, plus how many partners. */
const DPLAYER_COLS = [
  {k:"player",h:"Player",render:r=>{
      const b=document.createElement("button"); b.className="linkish"; b.textContent=r.player;
      b.addEventListener("click",()=>showPlayer(r.player,"Doubles")); return b;
    }, csv:r=>r.player},
  {k:"country",h:"Country",cls:"ctry"},
  RANK_COL,
  {k:"partners",h:"Partners",cls:"num",desc:true}]
  .concat(TEAM_COLS.filter(c=>c.k!=="team" && c!==LAST_COL));

/* The columns follow the Events filter: the main-draw views drop the
   qualifying columns, and a qualifying view keeps only what means something
   there (its W\u2013L is the qualifying record, "Times Qualified" its titles). */
const QUAL_VIEW_COLS = new Set(["player","team","country","rankNow","lastOn","partners","w","l","pct","qualified",
  "surf_H","surf_CL","surf_G","surf_IH","bestSurface","best","streak"]);
const QUAL_ONLY_COLS = new Set(["qw","ql","qualified"]);
function colsFor(cols, level){
  if(!level || level==="all") return cols;
  if(isQualLevel(level)) return cols.filter(c=>QUAL_VIEW_COLS.has(c.k));
  return cols.filter(c=>!QUAL_ONLY_COLS.has(c.k));
}
const playerLevel = () => val("pLevel") || "atp";
const teamLevel   = () => val("tLevel") || "atp";
const teamView    = () => val("tView") || "teams";
const playerCols  = () => colsFor(PLAYER_COLS, playerLevel());
const teamCols    = () => colsFor(teamView()==="players" ? DPLAYER_COLS : TEAM_COLS, teamLevel());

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
const histLabel   = h => h ? h.week + (h.season ? ` ${h.season}` : "") : "";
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
    out.push({week:w.name, season:w.season, date:w.date, rank:hit.rank, span:span[i],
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
   One drawing routine for both metrics. Rank runs downward so number 1
   sits at the top; points run upward the usual way.
   ------------------------------------------------------------------ */
const SVGNS = "http://www.w3.org/2000/svg";
const SERIES_COLOURS = ["var(--ball)", "var(--ball2)"];

function lineChart(series, metric){
  const isRank = metric === "rank";
  const W = 900, H = 270, padR = 18, padT = 18, padB = 42;
  const padL = isRank ? 54 : 72;          // point totals need more room than "#12"
  const svg = document.createElementNS(SVGNS,"svg");
  svg.setAttribute("viewBox", `0 0 ${W} ${H}`);
  svg.setAttribute("class","chart");
  svg.setAttribute("role","img");
  const mk = (tag, attrs, cls) => {
    const e = document.createElementNS(SVGNS, tag);
    for(const k in attrs) e.setAttribute(k, attrs[k]);
    if(cls) e.setAttribute("class", cls);
    return e;
  };

  const live = series.filter(s => s.data.length);
  const total = live.reduce((n,s)=>n+s.data.length, 0);
  if(!total || live.every(s=>s.data.length < 2)){
    const t = mk("text",{x:W/2,y:H/2,"text-anchor":"middle"},"cLabel");
    t.textContent = total ? "Only one week recorded so far" : "Nothing to plot yet";
    svg.appendChild(t); return svg;
  }

  const vals = live.flatMap(s=>s.data.map(d=>d[metric]));
  let lo = Math.min(...vals), hi = Math.max(...vals);
  if(lo === hi){ lo = isRank ? Math.max(1,lo-1) : Math.max(0,lo-1); hi = hi+1; }
  const pad = Math.max(1, Math.round((hi-lo)*0.12));
  lo = isRank ? Math.max(1, lo-pad) : Math.max(0, lo-pad);
  hi = hi + pad;

  // a common time axis across every series
  const stamps = [...new Set(live.flatMap(s=>s.data.map(d=>d.date? d.date.getTime() : null)))]
                   .filter(v=>v!==null).sort((a,b)=>a-b);
  const useDates = stamps.length > 1;
  const maxLen = Math.max(...live.map(s=>s.data.length));
  const xOf = d => {
    const span = W-padL-padR;
    if(useDates && d.date){
      const t0=stamps[0], t1=stamps[stamps.length-1];
      return padL + span * ((d.date.getTime()-t0)/(t1-t0 || 1));
    }
    return padL + span * (maxLen===1 ? .5 : (d._i/(maxLen-1)));
  };
  const yOf = v => isRank
    ? padT + (H-padT-padB) * ((v-lo)/(hi-lo))          // downward
    : H-padB - (H-padT-padB) * ((v-lo)/(hi-lo));       // upward

  // gridlines
  const ticks=[], step=Math.max(1, Math.ceil((hi-lo)/4));
  for(let v=lo; v<=hi; v+=step) ticks.push(v);
  if(ticks[ticks.length-1]!==hi) ticks.push(hi);
  ticks.forEach(v=>{
    svg.appendChild(mk("line",{x1:padL,x2:W-padR,y1:yOf(v),y2:yOf(v)},"cGrid"));
    const t=mk("text",{x:padL-8,y:yOf(v)+4,"text-anchor":"end"},"cLabel");
    t.textContent = isRank ? "#"+v : String(v);
    svg.appendChild(t);
  });

  live.forEach((s, si)=>{
    s.data.forEach((d,i)=> d._i = i);
    const col = SERIES_COLOURS[si % SERIES_COLOURS.length];
    const d = s.data.map((p,i)=> (i?"L":"M")+xOf(p).toFixed(1)+" "+yOf(p[metric]).toFixed(1)).join(" ");
    const path = mk("path",{d, fill:"none"},"cLine");
    path.style.stroke = col;              // inline wins over the .cLine rule
    svg.appendChild(path);
    const bestIdx = isRank
      ? s.data.indexOf(s.data.reduce((m,p)=> p.rank<m.rank?p:m, s.data[0]))
      : -1;
    s.data.forEach((p,i)=>{
      const best = i===bestIdx;
      const c = mk("circle",{cx:xOf(p), cy:yOf(p[metric]), r: best?4.5:2.6}, best?"":"cDot");
      c.style.fill = best ? "var(--court)" : col;
      if(best){ c.style.stroke = col; c.style.strokeWidth = "2.5"; }
      const ttl=document.createElementNS(SVGNS,"title");
      ttl.textContent = `${s.name} \u2014 ${p.week}${p.season?" "+p.season:""}: #${p.rank} (${p.points} pts)`;
      c.appendChild(ttl); svg.appendChild(c);
    });
  });

  // x labels
  const ref = live.reduce((a,b)=> a.data.length>=b.data.length?a:b);
  const multi = new Set(ref.data.map(d=>d.season)).size > 1;
  const label = p => multi
    ? (p.season||"") + " " + p.week.replace(/\s*\d+(st|nd|rd|th)?$/,"").slice(0,3)
    : p.week.replace(/(st|nd|rd|th)$/,"");
  /* keep a minimum gap between labels: weeks are unevenly spaced once several
     seasons are loaded, so index-based thinning alone lets them collide */
  const GAP = multi ? 108 : 92;
  let lastX = -Infinity;
  ref.data.forEach((p,i)=>{
    const last = i===ref.data.length-1;
    const x = xOf(p);
    if(!last && (x-lastX) < GAP) return;
    if(last && (x-lastX) < GAP*0.6){
      const prev = svg.querySelector("text.cLabel[data-x]");
      if(prev && svg.lastElementChild && svg.lastElementChild.classList.contains("cLabel"))
        svg.lastElementChild.remove();
    }
    const anchor = i===0 ? "start" : last ? "end" : "middle";
    const t=mk("text",{x, y:H-14, "text-anchor":anchor, "data-x":Math.round(x)},"cLabel");
    t.textContent = label(p);
    svg.appendChild(t);
    lastX = x;
  });

  if(live.length>1){
    live.forEach((s,si)=>{
      const g=mk("g",{transform:`translate(${padL+si*180},${padT-4})`});
      const ln=mk("line",{x1:0,x2:18,y1:0,y2:0,"stroke-width":2});
      ln.style.stroke=SERIES_COLOURS[si%2]; g.appendChild(ln);
      const t=mk("text",{x:24,y:4},"cLabel"); t.textContent=s.name; g.appendChild(t);
      svg.appendChild(g);
    });
  }
  return svg;
}

/* ------------------------------------------------------------------
   COLUMNS
   ------------------------------------------------------------------ */
const RANK_COLS = [
  {k:"rank",h:"Rank",cls:"num"}, {k:"prev",h:"Prev",cls:"num"},
  {k:"move",h:"Move",render:r=>moveCell(r.prev===""||r.prev==null?null:r.prev-r.rank, r.prev),
    csv:r=>(r.prev===""?"new":r.prev-r.rank)},
  {k:"name",h:"Player",csv:r=>canonName(r.name)},
  {k:"country",h:"Country",cls:"ctry"},
  {k:"points",h:"Points",cls:"num",desc:true},
  {k:"events",h:"# Trn",cls:"num"}
];
const HIST_COLS = [
  {k:"week",h:"Week"}, {k:"season",h:"Season",cls:"mono"},
  {k:"rank",h:"Ranking",cls:"num"}, {k:"points",h:"Points",cls:"num"},
  {k:"move",h:"Change",render:r=>moveCell(r.move,1), csv:r=>r.move??""}
];
function moveCell(d, prev){
  if(prev===""||prev==null) return '<span class="dim">new</span>';
  if(d===null||d===undefined) return '<span class="dim">\u2014</span>';
  if(d>0) return `<span style="color:var(--ball)">\u25B2 ${d}</span>`;
  if(d<0) return `<span style="color:var(--warn)">\u25BC ${-d}</span>`;
  return '<span class="dim">\u2014</span>';
}

/* ------------------------------------------------------------------
   VIEW STATE
   ------------------------------------------------------------------ */
const RANK_UI = {
  Singles:{mount:"rankMount",  sub:"list", season:"", week:null, q:"", player:null,
           metric:"rank", pSeason:"", cmpA:"", cmpB:"", sort:{k:"rank",dir:1}},
  Doubles:{mount:"drankMount", sub:"list", season:"", week:null, q:"", player:null,
           metric:"rank", pSeason:"", cmpA:"", cmpB:"", sort:{k:"rank",dir:1}}
};

function renderRankings(){ ["Singles","Doubles"].forEach(renderTour); }

function renderTour(tour){
  const st = RANK_UI[tour], mount = $(st.mount);
  if(!mount) return;
  const weeks = tourWeeks(tour);
  mount.innerHTML = "";

  if(!weeks.length){
    mount.innerHTML = `<div class="empty"><strong>No ${tour.toLowerCase()} rankings yet</strong>
      ${EDIT ? `Paste a ranking list on the Add data tab and set its tour to ${tour}.`
             : "Nothing has been published here yet."}</div>`;
    return;
  }

  // sub-navigation
  const subs = [["list","Week list"],["records","No. 1s & top 10"],
                ["yearend","Year-end"],["movers","Movers"],["compare","Compare"]];
  const nav = document.createElement("div"); nav.className="subnav";
  subs.forEach(([k,label])=>{
    const b=document.createElement("button");
    b.textContent=label; b.setAttribute("aria-pressed", String(st.sub===k && !st.player));
    b.addEventListener("click",()=>{ st.sub=k; st.player=null; renderTour(tour); });
    nav.appendChild(b);
  });
  mount.appendChild(nav);

  if(st.player)              renderHistoryPanel(tour, mount);
  else if(st.sub==="records") renderRankRecords(tour, mount);
  else if(st.sub==="yearend") renderYearEnd(tour, mount);
  else if(st.sub==="movers")  renderMovers(tour, mount);
  else if(st.sub==="compare") renderCompare(tour, mount);
  else                        renderWeekPanel(tour, mount);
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
    if(c.cls==="num") th.style.textAlign="right";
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

/* ---------------- week list ---------------- */
function renderWeekPanel(tour, mount){
  const st=RANK_UI[tour];
  const seasons=tourSeasons(tour);
  if(seasons.length && !seasons.includes(st.season)) st.season = seasons[0];
  let weeks = tourWeeks(tour).filter(w=>!st.season || w.season===st.season);
  if(!weeks.length) weeks = tourWeeks(tour);
  if(!weeks.some(w=>weekId(w)===st.week)) st.week = weekId(weeks[weeks.length-1]);
  const week = weeks.find(w=>weekId(w)===st.week) || weeks[weeks.length-1];

  const bar=document.createElement("div"); bar.className="controls";
  if(seasons.length>1)
    bar.appendChild(field("Season", selectOf(seasons.map(s=>[s,s]), st.season,
      v=>{ st.season=v; st.week=null; renderTour(tour); }), "xs"));
  bar.appendChild(field("Week", selectOf(
    weeks.slice().reverse().map(w=>[weekId(w), weekLabel(w)]), st.week,
    v=>{ st.week=v; renderTour(tour); }), "md"));
  const inp=document.createElement("input");
  inp.type="text"; inp.placeholder="Player or country\u2026"; inp.value=st.q;
  inp.addEventListener("input",()=>{ st.q=inp.value; renderTour(tour);
    const el=$(st.mount).querySelector(".controls input");
    if(el){ el.focus(); el.setSelectionRange(el.value.length,el.value.length); } });
  bar.appendChild(field("Search", inp, "grow"));
  const dl=document.createElement("button"); dl.className="btn"; dl.textContent="Download CSV";
  bar.appendChild(field("", dl));
  mount.appendChild(bar);
  if(week && week.est){
    const en=document.createElement("p"); en.className="hint"; en.textContent=estNote(week);
    mount.appendChild(en);
  }

  const q=st.q.trim().toLowerCase();
  let rows=(week?week.list:[]).filter(r=>!q||hay(canonName(r.name),r.country).includes(q));
  dl.addEventListener("click",()=>downloadCsv(RANK_COLS, rows,
    `${tour.toLowerCase()}-rankings-${weekLabel(week).replace(/\s+/g,"-")}.csv`));

  const {k,dir}=st.sort;
  rows=rows.slice().sort((a,b)=>{
    const x=a[k], y=b[k], nx=parseFloat(x), ny=parseFloat(y);
    if(!isNaN(nx)&&!isNaN(ny)) return (nx-ny)*dir;
    return String(x??"").toLowerCase().localeCompare(String(y??"").toLowerCase())*dir;
  });

  mount.appendChild(tableOf(RANK_COLS, rows, {
    sort:st.sort,
    onSort:c=>{ st.sort={k:c.k, dir: st.sort.k===c.k ? -st.sort.dir : (c.desc?-1:1)}; renderTour(tour); },
    onPlayer:n=>{ st.player=n; renderTour(tour); }
  }));
  const hint=document.createElement("p"); hint.className="hint";
  hint.textContent = rows.length ? "Click a player to see their ranking history."
                                 : "Nothing matches that search.";
  mount.appendChild(hint);
}

/* ------------------------------------------------------------------
   RANKING RECORDS
   Weeks spent at the top and in the top ten, and the run of number ones
   week by week. Doubles partnerships share a rank, so a week can have
   more than one holder; every one of them is counted.
   ------------------------------------------------------------------ */
function rankTallies(tour){
  const ws=tourWeeks(tour);
  const no1=new Map(), top10=new Map(), firstAt=new Map(), lastAt=new Map();
  const firstSeen=new Map(), lastSeen=new Map(), bestPts=new Map();
  const streak=new Map(), bestStreak=new Map(), lastIdx=new Map();
  const climbs=[];
  const timeline=[];
  const span=weekSpans(ws);

  ws.forEach((w,i)=>{
    const holders=[], wk=span[i], seen=new Set();
    (w.list||[]).forEach(r=>{
      const k=keyOf(r.name);
      /* A player listed twice in one list (a pasted-twice week, or an old
         name left behind after a rename) counts once, at the first row. */
      if(seen.has(k)) return;
      seen.add(k);
      if(!firstSeen.has(k)) firstSeen.set(k,w);
      lastSeen.set(k,w);

      const bp=bestPts.get(k);
      if(!bp || Number(r.points)>bp.points) bestPts.set(k,{points:Number(r.points), week:w, rank:r.rank});

      /* A top-10 run only continues if the player was in the top 10 in the
         immediately preceding week; missing a week ends it. */
      if(r.rank<=10){
        top10.set(k,(top10.get(k)||0)+wk);
        const run = lastIdx.get(k)===i-1 ? (streak.get(k)||0)+wk : wk;
        streak.set(k,run); lastIdx.set(k,i);
        if(run > ((bestStreak.get(k)||{}).weeks||0)) bestStreak.set(k,{weeks:run, to:w});
      }
      if(r.rank===1){
        no1.set(k,(no1.get(k)||0)+wk);
        if(!firstAt.has(k)) firstAt.set(k,w);
        lastAt.set(k,w);
        holders.push(k);
      }
      const prev=r.prev;
      if(prev!=="" && prev!=null){
        const d=Number(prev)-Number(r.rank);
        if(d>0) climbs.push({key:k, gain:d, from:Number(prev), to:Number(r.rank), week:w});
      }
    });
    timeline.push({w, holders, wk});
  });
  return {no1, top10, firstAt, lastAt, firstSeen, lastSeen, bestPts, bestStreak, climbs, timeline};
}

/* Consecutive weeks under the same holder collapse into one reign, which is
   how a run at the top actually reads. */
function no1Reigns(tour, tallies){
  const {timeline}=tallies || rankTallies(tour);
  const out=[]; let cur=null;
  timeline.forEach(({w,holders,wk})=>{
    if(!holders.length){ cur=null; return; }
    const sig=holders.slice().sort().join("|");
    if(cur && cur.sig===sig){ cur.weeks+=wk; cur.to=w; return; }
    cur={sig, keys:holders.slice(), from:w, to:w, weeks:wk};
    out.push(cur);
  });
  return out.reverse();
}

/* Someone missing from the most recent week isn't ranked any more, so their
   last figure is a leaving position rather than a current one. */
function isActive(tour, key, tallies){
  const last=latestWeek(tour); if(!last) return false;
  const seen=(tallies||rankTallies(tour)).lastSeen.get(key);
  return !!seen && seen===last;
}

function recordRows(tour){
  const t=rankTallies(tour);
  const reigns=no1Reigns(tour, t);
  const last=latestWeek(tour);
  const runsFor=new Map(), longest=new Map();
  reigns.forEach(r=>r.keys.forEach(k=>{
    runsFor.set(k,(runsFor.get(k)||0)+1);
    longest.set(k, Math.max(longest.get(k)||0, r.weeks));
  }));

  const yearEnd=new Map();
  yearEndWeeks(tour).forEach(w=>(w.list||[]).forEach(r=>{
    if(r.rank===1){ const k=keyOf(r.name); yearEnd.set(k,(yearEnd.get(k)||0)+1); }
  }));

  const status=k=>(t.lastSeen.get(k)===last) ? "" : `left after ${weekLabel(t.lastSeen.get(k))}`;

  const one=[...t.no1.entries()].map(([k,v])=>({
    key:k, player:canonName(k), country:canonCountry(k), weeks:v,
    reigns:runsFor.get(k)||0, longest:longest.get(k)||0, yearEnd:yearEnd.get(k)||0,
    first:weekLabel(t.firstAt.get(k)), last:weekLabel(t.lastAt.get(k))
  })).sort((a,b)=>b.weeks-a.weeks || a.player.localeCompare(b.player));

  const ten=[...t.top10.entries()].map(([k,v])=>({
    key:k, player:canonName(k), country:canonCountry(k), weeks:v,
    streak:(t.bestStreak.get(k)||{}).weeks||0,
    streakEnd:weekLabel((t.bestStreak.get(k)||{}).to),
    atNo1:t.no1.get(k)||0
  })).sort((a,b)=>b.weeks-a.weeks || a.player.localeCompare(b.player));

  const points=[...t.bestPts.entries()].map(([k,v])=>({
    key:k, player:canonName(k), country:canonCountry(k),
    points:v.points, rank:v.rank, week:weekLabel(v.week)
  })).sort((a,b)=>b.points-a.points).slice(0,40);

  const climbs=t.climbs.slice().sort((a,b)=>b.gain-a.gain).slice(0,25).map(c=>({
    player:canonName(c.key), country:canonCountry(c.key),
    gain:c.gain, from:c.from, to:c.to, week:weekLabel(c.week)
  }));

  const byCountry=new Map();
  t.no1.forEach((v,k)=>{
    const c=canonCountry(k)||"\u2014";
    if(!byCountry.has(c)) byCountry.set(c,{country:c, weeks:0, players:new Set()});
    const e=byCountry.get(c); e.weeks+=v; e.players.add(canonName(k));
  });
  const countries=[...byCountry.values()].map(e=>({
    country:e.country, weeks:e.weeks, count:e.players.size,
    who:[...e.players].sort().join(", ")
  })).sort((a,b)=>b.weeks-a.weeks);

  const debuts=[...t.firstSeen.entries()].map(([k,w])=>({
    key:k, player:canonName(k), country:canonCountry(k),
    debut:weekLabel(w), date:w.date,
    lastSeen:weekLabel(t.lastSeen.get(k)),
    status:status(k) ? "left" : "active"
  })).sort((a,b)=>(b.date&&a.date)?b.date-a.date:0).slice(0,40);

  return {one, ten, points, climbs, countries, debuts, reigns, tallies:t};
}

/* ---------------- records ---------------- */
/* Named apart from the overview's renderRecords(): two functions with one
   name meant the later one replaced this, and this tab came up empty. */
function renderRankRecords(tour, mount){
  const st=RANK_UI[tour];
  const R=recordRows(tour);
  const go=x=>{ st.player=x; renderTour(tour); };

  if(!R.one.length){
    mount.innerHTML+=`<div class="empty"><strong>Nothing to show yet</strong>Load some ranking weeks first.</div>`;
    return;
  }

  const ws=tourWeeks(tour);
  if(ws.some(w=>w.est)){
    const en=document.createElement("p"); en.className="hint";
    en.textContent="Weeks from 2007 to 2010 (and February 2006) are counted from estimated rankings (marked est.), rebuilt from the results.";
    mount.appendChild(en);
  }
  const bestOne=R.one.reduce((m,o)=>o.longest>m.longest?o:m, R.one[0]);
  const bestTen=R.ten.reduce((m,o)=>o.streak>m.streak?o:m, R.ten[0]);
  const grid=document.createElement("div"); grid.className="statgrid";
  const covered=weekSpans(ws).reduce((a,b)=>a+b,0);
  [["Weeks covered", String(covered), `${ws.length} lists, ${weekLabel(ws[0])} onward`],
   ["Players at no. 1", String(R.one.length), "all time"],
   ["Separate reigns", String(R.reigns.length), "runs at the top"],
   ["Longest reign", `${bestOne.longest} wks`, bestOne.player],
   ["Longest top-10 run", `${bestTen.streak} wks`, bestTen.player],
   ["Most points held", R.points[0].points.toLocaleString(), `${R.points[0].player}, ${R.points[0].week}`]
  ].forEach(([k,v,note])=>{
    const c=document.createElement("div"); c.className="stat";
    c.innerHTML=`<span class="k">${esc(k)}</span><span class="v">${esc(v)}</span><span class="note">${esc(note||"")}</span>`;
    grid.appendChild(c);
  });
  mount.appendChild(grid);

  const section=(title, note, cols, rows, file, opts)=>{
    const h=document.createElement("h3"); h.className="sec"; h.textContent=title;
    mount.appendChild(h);
    if(note){ const p=document.createElement("p"); p.className="lede"; p.textContent=note; mount.appendChild(p); }
    const bar=document.createElement("div"); bar.className="controls";
    const b=document.createElement("button"); b.className="btn"; b.textContent="Download CSV";
    b.addEventListener("click",()=>downloadCsv(cols, rows, `${tour.toLowerCase()}-${file}.csv`));
    bar.appendChild(field("", b)); mount.appendChild(bar);
    mount.appendChild(tableOf(cols, rows, opts||{onPlayer:go}));
  };

  section("Weeks at no. 1",
    "Calendar weeks: a list counts for every week until the next list is posted. The 2020 ranking freeze (16 March to 24 August) is not counted.", [
    {k:"player",h:"Player",csv:r=>r.player},{k:"country",h:"Country",cls:"ctry"},
    {k:"weeks",h:"Weeks at no. 1",cls:"num"},{k:"reigns",h:"Reigns",cls:"num"},
    {k:"longest",h:"Longest reign",cls:"num"},{k:"yearEnd",h:"Year-end no. 1",cls:"num"},
    {k:"first",h:"First"},{k:"last",h:"Most recent"}
  ], R.one, "weeks-at-no1");

  section("Weeks in the top 10",
    "Longest run counts unbroken weeks \u2014 dropping out for a single week starts it again.", [
    {k:"player",h:"Player",csv:r=>r.player},{k:"country",h:"Country",cls:"ctry"},
    {k:"weeks",h:"Weeks in top 10",cls:"num"},{k:"streak",h:"Longest run",cls:"num"},
    {k:"streakEnd",h:"Run ended"},{k:"atNo1",h:"of those, at no. 1",cls:"num"}
  ], R.ten, "weeks-in-top-10");

  section("Highest points ever held", "The single best points total each player has recorded.", [
    {k:"player",h:"Player",csv:r=>r.player},{k:"country",h:"Country",cls:"ctry"},
    {k:"points",h:"Points",cls:"num"},{k:"rank",h:"Rank then",cls:"num"},{k:"week",h:"Week"}
  ], R.points, "highest-points");

  section("Biggest weekly climbs", "The largest single-week rises anywhere in the record.", [
    {k:"gain",h:"Places gained",cls:"num",render:r=>`<span style="color:var(--ball)">\u25B2 ${r.gain}</span>`,csv:r=>r.gain},
    {k:"player",h:"Player",csv:r=>r.player},{k:"country",h:"Country",cls:"ctry"},
    {k:"from",h:"From",cls:"num"},{k:"to",h:"To",cls:"num"},{k:"week",h:"Week"}
  ], R.climbs, "biggest-climbs", {});

  section("Weeks at no. 1 by country", "", [
    {k:"country",h:"Country",cls:"ctry"},{k:"weeks",h:"Weeks",cls:"num"},
    {k:"count",h:"Players",cls:"num"},{k:"who",h:"Who"}
  ], R.countries, "no1-by-country", {});

  section("Most recent debuts", "The week each player first appeared in the rankings.", [
    {k:"player",h:"Player",csv:r=>r.player},{k:"country",h:"Country",cls:"ctry"},
    {k:"debut",h:"First ranked"},{k:"lastSeen",h:"Last ranked"},
    {k:"status",h:"Status",render:r=>r.status==="active"
      ? '<span style="color:var(--ball)">active</span>' : '<span class="dim">no longer ranked</span>',
      csv:r=>r.status}
  ], R.debuts, "debuts");

  const h=document.createElement("h3"); h.className="sec"; h.textContent="Every reign, newest first";
  mount.appendChild(h);
  const note=document.createElement("p"); note.className="lede";
  note.textContent="Consecutive lists under the same player are grouped into one reign, counted in calendar weeks.";
  mount.appendChild(note);
  const rows=R.reigns.map(r=>({
    holder:r.keys.map(k=>canonName(k)).join(" \u00b7 "),
    country:[...new Set(r.keys.map(k=>canonCountry(k)))].join(" \u00b7 "),
    from:weekLabel(r.from), to:weekLabel(r.to), weeks:r.weeks,
    span:r.from===r.to ? weekLabel(r.from) : `${weekLabel(r.from)} \u2013 ${weekLabel(r.to)}`
  }));
  const bar=document.createElement("div"); bar.className="controls";
  const b=document.createElement("button"); b.className="btn"; b.textContent="Download CSV";
  b.addEventListener("click",()=>downloadCsv(
    [{k:"holder",h:"No. 1"},{k:"country",h:"Country"},{k:"from",h:"From"},{k:"to",h:"To"},{k:"weeks",h:"Weeks"}],
    rows, `${tour.toLowerCase()}-no1-reigns.csv`));
  bar.appendChild(field("", b)); mount.appendChild(bar);
  mount.appendChild(tableOf([
    {k:"holder",h:"No. 1"},{k:"country",h:"Country",cls:"ctry"},
    {k:"span",h:"Weeks held"},{k:"weeks",h:"Weeks",cls:"num"}], rows));
}

/* ---------------- year-end ---------------- */
function renderYearEnd(tour, mount){
  const st=RANK_UI[tour];
  const ends=yearEndWeeks(tour);
  if(!ends.length){
    mount.innerHTML+=`<div class="empty"><strong>No completed seasons</strong>Year-end needs at least one week with a season on it.</div>`;
    return;
  }
  const p=document.createElement("p"); p.className="lede";
  p.textContent="The final ranking week of each season.";
  mount.appendChild(p);

  /* Doubles partnerships share a rank, so more than one player can sit at
     the top. List all of them rather than picking one arbitrarily. */
  const champs=ends.map(w=>{
    const list=(w.list||[]).slice().sort((a,b)=>a.rank-b.rank);
    const top=list.length?list[0].rank:null;
    const tied=list.filter(r=>r.rank===top);
    return {season:w.season, week:w.name,
            name: tied.map(r=>canonName(r.name)).join(" \u00b7 "),
            country: [...new Set(tied.map(r=>r.country))].join(" \u00b7 "),
            points: tied.length?tied[0].points:"",
            _one: tied.length===1 ? canonName(tied[0].name) : null};
  });
  const CH=[{k:"season",h:"Season",cls:"mono"},{k:"week",h:"Final week"},
            {k:"name",h:"Year-end no. 1"},
            {k:"country",h:"Country",cls:"ctry"},{k:"points",h:"Points",cls:"num"}];
  mount.appendChild(tableOf(CH, champs));

  const h=document.createElement("h3"); h.className="sec"; h.textContent="Full year-end list";
  mount.appendChild(h);

  if(!ends.some(w=>weekId(w)===st.yeWeek)) st.yeWeek = weekId(ends[0]);
  const bar=document.createElement("div"); bar.className="controls";
  bar.appendChild(field("Season", selectOf(ends.map(w=>[weekId(w), `${w.season} \u2014 ${w.name}`]),
    st.yeWeek, v=>{ st.yeWeek=v; renderTour(tour); }), "md"));
  const dl=document.createElement("button"); dl.className="btn"; dl.textContent="Download CSV";
  bar.appendChild(field("", dl));
  mount.appendChild(bar);

  const wk=ends.find(w=>weekId(w)===st.yeWeek)||ends[0];
  const rows=(wk.list||[]).slice().sort((a,b)=>a.rank-b.rank);
  dl.addEventListener("click",()=>downloadCsv(RANK_COLS, rows,
    `${tour.toLowerCase()}-year-end-${wk.season}.csv`));
  mount.appendChild(tableOf(RANK_COLS, rows, {onPlayer:n=>{ st.player=n; renderTour(tour); }}));
}

/* ---------------- movers ---------------- */
function renderMovers(tour, mount){
  const st=RANK_UI[tour];
  const weeks=tourWeeks(tour);
  if(!weeks.some(w=>weekId(w)===st.mvWeek)) st.mvWeek = weekId(weeks[weeks.length-1]);
  const week=weeks.find(w=>weekId(w)===st.mvWeek)||weeks[weeks.length-1];

  const bar=document.createElement("div"); bar.className="controls";
  bar.appendChild(field("Week", selectOf(weeks.slice().reverse().map(w=>[weekId(w), weekLabel(w)]),
    st.mvWeek, v=>{ st.mvWeek=v; renderTour(tour); }), "md"));
  mount.appendChild(bar);

  const moved=(week.list||[])
    .filter(r=>r.prev!=="" && r.prev!=null)
    .map(r=>({...r, delta:r.prev-r.rank}))
    .filter(r=>r.delta!==0);
  const newcomers=(week.list||[]).filter(r=>r.prev===""||r.prev==null);

  const COLS=[{k:"delta",h:"Move",render:r=>moveCell(r.delta,1),csv:r=>r.delta},
    {k:"name",h:"Player",csv:r=>canonName(r.name)},
    {k:"country",h:"Country",cls:"ctry"},
    {k:"prev",h:"From",cls:"num"},{k:"rank",h:"To",cls:"num"},
    {k:"points",h:"Points",cls:"num"}];

  const pair=document.createElement("div"); pair.className="pairgrid";
  [["Biggest risers", moved.slice().sort((a,b)=>b.delta-a.delta).slice(0,15)],
   ["Biggest fallers", moved.slice().sort((a,b)=>a.delta-b.delta).slice(0,15)]
  ].forEach(([title,rows])=>{
    const col=document.createElement("div");
    const h=document.createElement("p"); h.className="blockhead"; h.textContent=title;
    col.appendChild(h);
    if(rows.length) col.appendChild(tableOf(COLS, rows, {onPlayer:n=>{ st.player=n; renderTour(tour); }}));
    else { const e=document.createElement("p"); e.className="hint"; e.textContent="Nobody moved this week."; col.appendChild(e); }
    pair.appendChild(col);
  });
  mount.appendChild(pair);

  if(newcomers.length){
    const h=document.createElement("h3"); h.className="sec";
    h.textContent=`New entries \u2014 ${newcomers.length}`;
    mount.appendChild(h);
    mount.appendChild(tableOf(
      [{k:"rank",h:"Rank",cls:"num"},{k:"name",h:"Player",csv:r=>canonName(r.name)},
       {k:"country",h:"Country",cls:"ctry"},{k:"points",h:"Points",cls:"num"}],
      newcomers.slice().sort((a,b)=>a.rank-b.rank),
      {onPlayer:n=>{ st.player=n; renderTour(tour); }}));
  }
}

/* ---------------- compare ---------------- */
function renderCompare(tour, mount){
  const st=RANK_UI[tour];
  const names=[...new Set(tourWeeks(tour).flatMap(w=>(w.list||[]).map(r=>canonName(r.name))))]
                .sort((a,b)=>a.toLowerCase().localeCompare(b.toLowerCase()));

  const dl=document.createElement("datalist"); dl.id="cmpNames_"+tour;
  names.forEach(nm=>{ const o=document.createElement("option"); o.value=nm; dl.appendChild(o); });
  mount.appendChild(dl);

  const bar=document.createElement("div"); bar.className="controls";
  const mkInput=(val,ph,set)=>{
    const i=document.createElement("input"); i.type="text"; i.value=val; i.placeholder=ph;
    i.setAttribute("list","cmpNames_"+tour);
    i.addEventListener("change",()=>{ set(i.value); renderTour(tour); });
    return i;
  };
  bar.appendChild(field("Player one", mkInput(st.cmpA,"Start typing\u2026",v=>st.cmpA=v), "grow"));
  bar.appendChild(field("Player two", mkInput(st.cmpB,"Start typing\u2026",v=>st.cmpB=v), "grow"));
  bar.appendChild(field("Metric", selectOf([["rank","Ranking"],["points","Points"]], st.metric,
    v=>{ st.metric=v; renderTour(tour); }), "xs"));
  mount.appendChild(bar);

  const series=[st.cmpA, st.cmpB].filter(Boolean)
    .map(nm=>({name:canonName(nm), data:playerHistory(tour, nm)}));
  if(!series.length){
    const e=document.createElement("div"); e.className="empty";
    e.innerHTML="<strong>Pick two players</strong>Their ranking lines are drawn on one chart.";
    mount.appendChild(e); return;
  }
  const missing=series.filter(s=>!s.data.length);
  if(missing.length){
    const m=document.createElement("div"); m.className="msg warn";
    m.textContent=`No ${tour.toLowerCase()} ranking weeks for ${missing.map(s=>s.name).join(" or ")}.`;
    mount.appendChild(m);
  }
  const box=document.createElement("div"); box.className="chartbox";
  box.appendChild(lineChart(series, st.metric));
  mount.appendChild(box);

  const newest=latestWeek(tour);
  const rows=series.filter(s=>s.data.length).map(s=>{
    const st2=historyStats(s.data);
    const live = !!newest && st2.current.week===newest.name && (st2.current.season||"")===(newest.season||"");
    return {name:s.name, current: live ? "#"+st2.current.rank : "NR", high:"#"+st2.careerHigh.rank,
      weeks:st2.weeks, no1:st2.atNo1, top10:st2.inTop10,
      points:st2.current.points};
  });
  mount.appendChild(tableOf([
    {k:"name",h:"Player"},{k:"current",h:"Current",cls:"num"},{k:"high",h:"Career high",cls:"num"},
    {k:"points",h:"Points",cls:"num"},{k:"weeks",h:"Weeks ranked",cls:"num"},
    {k:"no1",h:"Weeks at no. 1",cls:"num"},{k:"top10",h:"Weeks in top 10",cls:"num"}
  ], rows));
}

/* ---------------- one player's history ---------------- */
function renderHistoryPanel(tour, mount){
  const st=RANK_UI[tour];
  const hist=playerHistory(tour, st.player);
  const stats=historyStats(hist, st.pSeason);
  const newest=latestWeek(tour);
  if(stats) stats.active = !!newest && stats.current.week===newest.name &&
    (stats.current.season||"")===(newest.season||"");

  const bar0=document.createElement("div");
  bar0.style.cssText="display:flex;gap:9px;flex-wrap:wrap;align-items:center";
  const back=document.createElement("button");
  back.className="btn sm"; back.textContent="\u2190 Back";
  back.addEventListener("click",()=>{ st.player=null; st.pSeason=""; renderTour(tour); });
  bar0.appendChild(back);

  /* jump to the same player on the other tour without hunting for them */
  const other = tour==="Singles" ? "Doubles" : "Singles";
  const otherHist = playerHistory(other, st.player);
  const swap=document.createElement("button");
  swap.className="btn sm";
  swap.textContent=`${other} ranking \u2192`;
  if(otherHist.length){
    swap.addEventListener("click",()=>showRanking(other, st.player));
  } else {
    swap.disabled=true; swap.style.opacity=".45";
    swap.title=`No ${other.toLowerCase()} ranking weeks for this player`;
  }
  bar0.appendChild(swap);
  mount.appendChild(bar0);

  const h=document.createElement("h3"); h.className="sec"; h.style.margin="12px 0 2px";
  h.innerHTML=`${esc(canonName(st.player))} <span class="ctry" style="font-size:13px">${esc(canonCountry(st.player))}</span>`;
  mount.appendChild(h);
  const sub=document.createElement("p"); sub.className="lede"; sub.style.margin="0 0 16px";
  sub.textContent = stats && !stats.active
    ? `${tour} ranking history \u2014 no longer ranked, last appeared ${histLabel(stats.current)}`
    : `${tour} ranking history`;
  mount.appendChild(sub);

  if(!stats){
    const e=document.createElement("div"); e.className="empty";
    e.innerHTML=`<strong>Never ranked in ${tour.toLowerCase()}</strong>This player doesn't appear in any ${tour.toLowerCase()} ranking week.`;
    mount.appendChild(e); return;
  }

  if(stats.seasons.length>1){
    const bar=document.createElement("div"); bar.className="controls";
    bar.appendChild(field("Season for the high and low",
      selectOf(stats.seasons.map(s=>[s,s]), stats.season, v=>{ st.pSeason=v; renderTour(tour); }), "sm"));
    mount.appendChild(bar);
  }

  /* A rank from two years ago isn't a current rank. Anyone missing from the
     newest week reads as NR, with their leaving position kept alongside. */
  const cards=[
    stats.active
      ? ["Current","#"+stats.current.rank, histLabel(stats.current)]
      : ["Current","NR", `not ranked since ${histLabel(stats.current)}`],
    ...(stats.active ? [] : [["Last ranked","#"+stats.current.rank, histLabel(stats.current)]]),
    ["Career high","#"+stats.careerHigh.rank, histLabel(stats.careerHigh)],
    ["Season high", stats.seasonHigh?"#"+stats.seasonHigh.rank:"\u2014", histLabel(stats.seasonHigh)],
    ["Season low",  stats.seasonLow ?"#"+stats.seasonLow.rank :"\u2014", histLabel(stats.seasonLow)],
    ["Weeks at no. 1", String(stats.atNo1), stats.atNo1?"career":""],
    ["Weeks in top 10", String(stats.inTop10), stats.inTop10?"career":""],
    ["Weeks ranked", String(stats.weeks), stats.seasons.slice(0,4).join(", ")+(stats.seasons.length>4?"\u2026":"")],
    ["First ranked", histLabel(stats.debut), "debut"]
  ];
  const grid=document.createElement("div"); grid.className="statgrid";
  cards.forEach(([k,v,note])=>{
    const c=document.createElement("div"); c.className="stat";
    c.innerHTML=`<span class="k">${esc(k)}</span><span class="v">${esc(v)}</span>
                 <span class="note">${esc(note||"")}</span>`;
    grid.appendChild(c);
  });
  mount.appendChild(grid);

  const toggle=document.createElement("div"); toggle.className="subnav"; toggle.style.margin="0 0 12px";
  [["rank","Ranking"],["points","Points"]].forEach(([k,label])=>{
    const b=document.createElement("button"); b.textContent=label;
    b.setAttribute("aria-pressed", String(st.metric===k));
    b.addEventListener("click",()=>{ st.metric=k; renderTour(tour); });
    toggle.appendChild(b);
  });
  mount.appendChild(toggle);

  const box=document.createElement("div"); box.className="chartbox";
  box.appendChild(lineChart([{name:canonName(st.player), data:hist}], st.metric));
  mount.appendChild(box);

  const bar=document.createElement("div"); bar.className="controls";
  const dl=document.createElement("button"); dl.className="btn"; dl.textContent="Download CSV";
  dl.addEventListener("click",()=>downloadCsv(HIST_COLS, hist,
    `${canonName(st.player).replace(/\W+/g,"_")}-${tour.toLowerCase()}-ranking.csv`));
  bar.appendChild(field("", dl));
  mount.appendChild(bar);

  mount.appendChild(tableOf(HIST_COLS, hist.slice().reverse()));
}

/* Jump straight to a player's ranking history from anywhere. */
function showRanking(tour, name){
  setHash(`rank/${enc(tour)}/${enc(canonName(name))}`);
  const st=RANK_UI[tour];
  st.player=canonName(name); st.pSeason=""; st.sub="list";
  renderTour(tour);
  const btn=document.querySelector(`#nav button[data-view="${tour==="Doubles"?"drankings":"rankings"}"]`);
  if(btn) btn.click();
}

/* ==================================================================
   CALENDAR AND TOURNAMENT PAGES
   The calendar is the season's index: every tournament with its week,
   date, surface, draw size and manager. Each row opens that
   tournament's own page.
   ================================================================== */
let CALENDAR = [];
const SURFACE_NAME = {H:"Hard", CL:"Clay", G:"Grass", IH:"Indoor hard"};
const CAL_UI = {season:"", q:"", surface:"", manager:"", showCH:false};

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

function eventMatchCount(event, season){
  return MATCHES.filter(m=>m.event===event && (!season || m.season===season) && !m.isBye).length;
}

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
    const name    = rest.length>1 ? rest.slice(0,-1).join(" ") : rest[0];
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
  CALENDAR = CALENDAR.filter(c=>!incoming.has(c.season+"|"+c.code)).concat(rows);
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

function renderCalendar(){
  if(!viewOn("v-calendar")) return;
  const mount=$("calMount"); if(!mount) return;
  mount.innerHTML="";
  if(!CALENDAR.length){
    mount.innerHTML=`<div class="empty"><strong>No calendar loaded</strong>
      ${EDIT?"Paste one on the Add data tab.":"Nothing has been published here yet."}</div>`;
    return;
  }
  const seasons=calSeasons();
  if(!seasons.includes(CAL_UI.season)) CAL_UI.season=seasons[0];

  const bar=document.createElement("div"); bar.className="controls";
  if(seasons.length>1)
    bar.appendChild(field("Season", selectOf(seasons.map(s=>[s,s]), CAL_UI.season,
      v=>{CAL_UI.season=v; renderCalendar();}), "xs"));
  const surfaces=[...new Set(CALENDAR.map(c=>c.surface))].sort();
  bar.appendChild(field("Surface", selectOf([["","All"]].concat(surfaces.map(s=>[s,SURFACE_NAME[s]||s])),
    CAL_UI.surface, v=>{CAL_UI.surface=v; renderCalendar();}), "sm"));
  const mans=mgrNames(CALENDAR).sort();
  if(CAL_UI.manager) CAL_UI.manager=mgrName(CAL_UI.manager);
  bar.appendChild(field("Manager", selectOf([["","All"]].concat(mans.map(m=>[m,m])),
    CAL_UI.manager, v=>{CAL_UI.manager=v; renderCalendar();}), "md"));
  const inp=document.createElement("input");
  inp.type="text"; inp.placeholder="Tournament or country\u2026"; inp.value=CAL_UI.q;
  inp.addEventListener("input",()=>{ CAL_UI.q=inp.value; renderCalendar();
    const el=$("calMount").querySelector(".controls input");
    if(el){ el.focus(); el.setSelectionRange(el.value.length,el.value.length); } });
  bar.appendChild(field("Search", inp, "grow"));
  mount.appendChild(bar);

  const chk=document.createElement("label"); chk.className="check"; chk.style.margin="10px 0 4px";
  const cb=document.createElement("input"); cb.type="checkbox"; cb.checked=CAL_UI.showCH;
  cb.addEventListener("change",()=>{CAL_UI.showCH=cb.checked; renderCalendar();});
  const sp=document.createElement("span"); sp.textContent="Show Challengers and Futures";
  chk.appendChild(cb); chk.appendChild(sp); mount.appendChild(chk);
  const hist=document.createElement("button"); hist.className="btn sm"; hist.style.margin="4px 0 12px";
  hist.textContent="Tournament history \u2192";
  hist.addEventListener("click",()=>showTourney(EVENT_UI.tourney||"Australian Open"));
  mount.appendChild(hist);

  const q=CAL_UI.q.trim().toLowerCase();
  const rows=CALENDAR.filter(c=>
    c.season===CAL_UI.season &&
    (CAL_UI.showCH || !c.challenger) &&
    (!CAL_UI.surface || c.surface===CAL_UI.surface) &&
    (!CAL_UI.manager || mgrName(c.manager)===CAL_UI.manager) &&
    (!q || hay(c.name, c.country, c.manager, mgrName(c.manager)).includes(q)));

  const wrap=document.createElement("div");
  const head=document.createElement("div"); head.className="calrow calhead";
  head.innerHTML=`<span>Week</span><span>Date</span><span>Tournament</span><span>Country</span>
    <span>Surface</span><span>Draw</span><span>Manager</span>`;
  wrap.appendChild(head);

  rows.forEach(c=>{
    const played=eventMatchCount(c.event, c.season);
    const row=document.createElement("div");
    row.className="calrow"+(played||toCome(c)?"":" notrack");
    const name=document.createElement("span");
    if(played){
      const b=document.createElement("button"); b.className="linkish"; b.textContent=c.name;
      b.addEventListener("click",()=>showEvent(c.event, c.season));
      name.appendChild(b);
      const n=document.createElement("span"); n.className="dim";
      n.style.cssText="font-size:11px;margin-left:8px"; n.textContent=` ${played} matches`;
      name.appendChild(n);
    } else {
      name.innerHTML=`${esc(c.name)} <span class="dim" style="font-size:11px">${toCome(c)?"not played yet":"no results yet"}</span>`;
    }
    row.innerHTML=`<span class="wk">${esc(c.code)}</span><span class="dt">${esc(c.date)}</span>`;
    row.appendChild(name);
    const rest=document.createElement("span"); rest.className="ctry"; rest.textContent=c.country;
    const surf=document.createElement("span");
    surf.innerHTML=`<span class="surf ${esc(c.surface)}" title="${esc(SURFACE_NAME[c.surface]||c.surface)}">${esc(c.surface)}</span>`;
    const dr=document.createElement("span"); dr.className="mono";
    dr.style.fontSize="11px"; dr.textContent=(c.draw||[]).join("/");
    const mg=document.createElement("span");
    const mb=document.createElement("button"); mb.className="linkish"; mb.textContent=mgrName(c.manager)||"\u2014";
    mb.addEventListener("click",()=>{ CAL_UI.manager=mgrName(c.manager); renderCalendar(); });
    mg.appendChild(mb);
    row.appendChild(rest); row.appendChild(surf); row.appendChild(dr); row.appendChild(mg);
    wrap.appendChild(row);
  });
  mount.appendChild(wrap);

  const tracked=rows.filter(c=>eventMatchCount(c.event,c.season)).length;
  const p=document.createElement("p"); p.className="hint";
  p.textContent=`${rows.length} tournaments \u00b7 ${tracked} with results \u00b7 `
    + `${mgrNames(rows).length} managers`;
  mount.appendChild(p);
}

/* ------------------------------------------------------------------
   ONE TOURNAMENT
   ------------------------------------------------------------------ */
const EVENT_UI = {event:null, season:null, disc:"Singles", stage:"Main", tourney:null};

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
      let t=`${m.winnerScore}–${m.loserScore}`;
      if(m.winnerScore===m.loserScore && m.winnerSC!==m.loserSC) t+=` · SC ${m.winnerSC}–${m.loserSC}`;
      const sc=document.createElement("div"); sc.className="dsc"; sc.textContent=t;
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


function showEvent(event, season){
  setHash(`event/${enc(event)}${season?"/"+enc(season):""}`);
  EVENT_UI.event=event; EVENT_UI.season=season||"";
  EVENT_UI.disc="Singles"; EVENT_UI.stage="Main"; EVENT_UI.tourney=null;
  renderEvent();
  openView("event");
}

function renderEvent(){
  if(!viewOn("v-event")) return;
  const mount=$("eventMount"); if(!mount) return;
  mount.innerHTML="";
  const {event, season}=EVENT_UI;
  if(EVENT_UI.tourney){ renderTourney(mount); return; }
  if(!event){
    mount.innerHTML=`<div class="empty"><strong>No tournament chosen</strong>Pick one from the Calendar.</div>`;
    return;
  }
  const c=calFor(event, season);
  const ms=MATCHES.filter(m=>m.event===event && (!season || m.season===season));

  const back=document.createElement("button");
  back.className="btn sm"; back.textContent="\u2190 Calendar";
  back.addEventListener("click",()=>{
    const b=document.querySelector('#nav button[data-view="calendar"]'); if(b) b.click();
  });
  mount.appendChild(back);

  const h=document.createElement("h3"); h.className="sec"; h.style.margin="12px 0 2px";
  h.textContent=event;
  mount.appendChild(h);
  const sub=document.createElement("p"); sub.className="lede"; sub.style.margin="0 0 14px";
  sub.innerHTML = c
    ? `${esc(c.date)} \u00b7 ${esc(c.country)} \u00b7 <span class="surf ${esc(c.surface)}">${esc(c.surface)}</span>
       ${esc(SURFACE_NAME[c.surface]||"")} \u00b7 draw ${esc((c.draw||[]).join("/"))}
       \u00b7 run by <b>${esc(mgrName(c.manager)||"\u2014")}</b>`
    : `${esc(season||"")} \u2014 not in the calendar`;
  mount.appendChild(sub);
  const all=c ? tourneyOf(event, season) : null;
  if(all && all.rows.length>1){
    const hb=document.createElement("button"); hb.className="btn sm"; hb.style.margin="0 0 14px";
    hb.textContent=`${all.id}: all-time history \u2192`;
    hb.addEventListener("click",()=>showTourney(all.id));
    mount.appendChild(hb);
  }

  /* champions */
  const grid=document.createElement("div"); grid.className="statgrid";
  const cup=isTeamEvent(event) ? teamTitles().find(t=>t.event===event && t.season===season) : null;
  if(isTeamEvent(event)){
    const card=document.createElement("div"); card.className="stat";
    card.innerHTML=`<span class="k">Champions${cup&&cup.team?" \u2014 "+esc(cup.team):""}</span>
      <span class="v" style="font-size:20px;line-height:1.25">${cup?esc(cup.players.join(", ")):"\u2014"}</span>
      <span class="note">${cup?"beat "+esc((cup.beatTeam?cup.beatTeam+": ":"")+cup.beat.join(", "))+" "+cup.score:""}</span>`;
    grid.appendChild(card);
  }
  if(!isTeamEvent(event)) ["Singles","Doubles"].forEach(disc=>{
    const f=ms.find(m=>m.disc===disc && m.stage==="Main" && m.round==="F");
    if(!f && isExhibition(event)) return;
    const nm = f ? (disc==="Doubles"?canonTeam(f.winner):canonName(f.winner)) : "\u2014";
    const runner = f ? (disc==="Doubles"?canonTeam(f.loser):canonName(f.loser)) : "";
    const card=document.createElement("div"); card.className="stat";
    card.innerHTML=`<span class="k">${disc} champion${isExhibition(event)?" (exhibition)":""}</span>
      <span class="v" style="font-size:20px;line-height:1.25;overflow-wrap:anywhere">${esc(nm).replace(/\//g,"/<wbr>")}</span>
      <span class="note">${runner?"beat "+esc(runner):""}</span>`;
    grid.appendChild(card);
  });
  ["Singles","Doubles"].forEach(disc=>{
    const lk=drawLuck(event, season, disc);
    if(!lk || lk.slots<4) return;
    const c2=document.createElement("div"); c2.className="stat";
    c2.innerHTML=`<span class="k">${disc} draw luck</span>
      <span class="v">${Math.round(lk.pct*100)}%</span>
      <span class="note">would have won from ${lk.wins} of ${lk.slots} slots</span>`;
    grid.appendChild(c2);
  });
  const qual=ms.filter(m=>m.stage==="Qualifying" && m.round==="QFR");
  const card=document.createElement("div"); card.className="stat";
  card.innerHTML=`<span class="k">Matches</span><span class="v">${ms.filter(m=>!m.isBye).length}</span>
    <span class="note">${isTeamEvent(event)||/\bFinals$/i.test(event)
      ? qual.filter(m=>!m.isBye).length+" in the round robin" : qual.length+" qualified"}</span>`;
  grid.appendChild(card);
  mount.appendChild(grid);

  const forum=build=>{ if(!season) return; const d=document.createElement("div"); d.style.margin="0 0 14px"; d.appendChild(mtfButton(build)); mount.appendChild(d); };
  if(isTeamEvent(event) && ms.length) forum(()=>mtfEvent(event, season, "", ms));

  const tg = isTeamEvent(event) && season ? teamGroupsFor(event, season) : null;
  if(tg){ teamEventView(mount, ms, tg); eventYears(mount, event, season); return; }
  /* a qualifying stage that is a round robin (year-end Finals) is shown above the knockout */
  const rrQual={};
  if(season && !isTeamEvent(event)) ["Singles","Doubles"].forEach(d=>{
    const q=ms.filter(m=>m.disc===d && m.stage==="Qualifying");
    if(ms.some(m=>m.disc===d && m.stage==="Main") && isRoundRobinQual(q)) rrQual[d]=q;
  });

  /* which draw to show */
  const combos=[["Singles","Main"],["Doubles","Main"],["Singles","Qualifying"],["Doubles","Qualifying"]]
    .filter(([d,s])=>ms.some(m=>m.disc===d && m.stage===s))
    .filter(([d,s])=>!(s==="Qualifying" && rrQual[d]));
  if(!combos.some(([d,s])=>d===EVENT_UI.disc && s===EVENT_UI.stage) && combos.length)
    [EVENT_UI.disc, EVENT_UI.stage]=combos[0];

  const nav=document.createElement("div"); nav.className="subnav";
  combos.forEach(([disc,stage])=>{
    const b=document.createElement("button");
    b.textContent = stage==="Main" ? disc : `${disc} qualifying`;
    b.setAttribute("aria-pressed", String(disc===EVENT_UI.disc && stage===EVENT_UI.stage));
    b.addEventListener("click",()=>{ EVENT_UI.disc=disc; EVENT_UI.stage=stage; renderEvent(); });
    nav.appendChild(b);
  });
  mount.appendChild(nav);

  const shown=ms.filter(m=>m.disc===EVENT_UI.disc && m.stage===EVENT_UI.stage);
  if(!shown.length){
    mount.innerHTML+=`<div class="empty"><strong>Nothing here</strong>No matches for that draw.</div>`;
    return;
  }

  const team=isTeamEvent(event);
  if(!team) forum(()=>mtfEvent(event, season, EVENT_UI.disc.toLowerCase()+(EVENT_UI.stage==="Qualifying"?" qualifying":""), shown,
    EVENT_UI.stage==="Main" ? rrQual[EVENT_UI.disc] : null));
  if(team || (playsTwice(shown) && shown.filter(m=>m.round==="F" && !m.isBye).length<=1)){
    mount.appendChild(roundList(shown));
    const note=document.createElement("p"); note.className="hint";
    note.textContent = team
      ? "A team event: each tie is two singles matches and a doubles, so this is a list of results rather than a draw. The country that wins the final tie takes the cup, and everyone who played the final for it gets a team title (kept apart from singles and doubles titles). The group matches are under qualifying."
      : "Players meet more than once a round here, so this is a round robin or team event rather than a knockout draw.";
    mount.appendChild(note);
    eventYears(mount, event, season);
    return;
  }
  if(EVENT_UI.stage==="Main" && rrQual[EVENT_UI.disc]) mount.appendChild(rrIndividualView(rrQual[EVENT_UI.disc], EVENT_UI.disc));
  mount.appendChild(drawSheet(shown, `${event}${season?" "+season:""}`, mount.clientWidth));
  const hint=document.createElement("p"); hint.className="hint";
  hint.textContent=(isExhibition(event) ? "An exhibition: the draw is shown, but its matches only count under \u201cAll events\u201d and the final isn't a title. " : "")
    + "Point at a name to follow that player through the draw; click it for their page. "
    + "Results are kept in draw order, but not which line of a first-round pair each player was on, "
    + "so seeds are placed by convention and otherwise the winner is shown on top.";
  mount.appendChild(hint);
  eventYears(mount, event, season);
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
    return (seed?`(${seed}) `:"")+sideOf(m,s)+(c?` (${c})`:""); };
  return `${side("winner")} d. ${side("loser")} ${rrScore(m)}`;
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
  out.push(siteLink(`event/${enc(event)}/${enc(season)}`));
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
      return `${r.season}${multi?" ("+r.cal.name.replace(/ \d+$/,"")+")":""}: ${m ? `${sideOf(m,"winner")} d. ${sideOf(m,"loser")} ${rrScore(m)}` : "not on the site"}`; }));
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
  if(!t){ const c=CALENDAR.find(x=>x.event===EVENT_UI.tourney || x.name===EVENT_UI.tourney);
    if(c) t=all.get(tourneyId(c)); }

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
  sub.textContent=[team?"Team event":t.ch?"Challenger":"Tour event",
    `held ${held.length===1?"once":held.length+" times"}, ${seasons.length>1?seasons[0]+"\u2013"+seasons[seasons.length-1]:seasons[0]}`,
    surf.join(", "), `${nMgr} manager${nMgr===1?"":"s"}`,
    t.id==="Canada"?"in Montreal and Toronto":""].filter(Boolean).join(" \u00b7 ");
  mount.appendChild(sub);

  const bar2=document.createElement("div"); bar2.style.cssText="float:right;display:flex;gap:8px";
  const link=document.createElement("button"); link.className="btn sm";
  link.textContent="Copy link";
  bar2.append(mtfButton(()=>mtfTourney(t, disc)), link);
  link.addEventListener("click",()=>{
    navigator.clipboard?.writeText(location.origin+location.pathname+`#tournament/${enc(t.id)}${disc==="Doubles"?"/Doubles":""}`);
    link.textContent="Copied"; setTimeout(()=>link.textContent="Copy link",1500);
  });

  const section=(title)=>{ const x=document.createElement("h3"); x.className="sec"; x.textContent=title; mount.appendChild(x); };
  const hint=text=>{ const x=document.createElement("p"); x.className="hint"; x.textContent=text; mount.appendChild(x); };
  const yearLink=(r,label)=>{ const b=document.createElement("button"); b.className="linkish"; b.textContent=label||r.season;
    b.addEventListener("click",()=>{ showEvent(r.event, r.season);
      if(disc==="Doubles"){ EVENT_UI.disc="Doubles"; renderEvent(); } }); return b; };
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
  mount.appendChild(bar2); mount.appendChild(nav);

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
  const grid=document.createElement("div"); grid.className="statgrid"; grid.style.clear="both";
  cards.forEach(([k,v,note])=>{ const c=document.createElement("div"); c.className="stat";
    c.innerHTML=`<span class="k">${esc(k)}</span><span class="v" style="font-size:20px;line-height:1.25;overflow-wrap:anywhere">${esc(v)}</span>
      <span class="note">${esc(note)}</span>`; grid.appendChild(c); });
  mount.appendChild(grid);

  section("Champions");
  const fin=r=>st.finals.get(r.event+"|"+r.season);
  mount.appendChild(tableOf([
    {k:"y",h:"Season",render:r=>yearLink(r)},
    ...(multi ? [{k:"e",h:"Event",render:r=>esc(r.cal.name.replace(/ \d+$/,""))}] : []),
    {k:"s",h:"Surface",render:r=>r.cal.surface?`<span class="surf ${esc(r.cal.surface)}">${esc(r.cal.surface)}</span>`:""},
    {k:"w",h:"Champion"+(dbl?"s":""),render:r=>fin(r)?nameLinks(fin(r).winner,disc)
      :`<span class="dim">${(r.cal.date||"")>today?"not played yet":"not on the site"}</span>`},
    ...(dbl ? [] : [{k:"rk",h:"Ranked",cls:"num",render:r=>fin(r)&&rankNum(fin(r).winnerRank)?"#"+rankNum(fin(r).winnerRank):"\u2014"}]),
    {k:"l",h:"Beat",render:r=>{ if(!fin(r)) return "\u2014"; const x=nameLinks(fin(r).loser,disc); x.className="dim"; return x; }},
    {k:"sc",h:"Final",cls:"mono",render:r=>fin(r)?`${fin(r).winnerScore}\u2013${fin(r).loserScore}`:"\u2014"},
    {k:"m",h:"Manager",render:r=>{ if(!r.cal.manager) return "\u2014"; const b=document.createElement("button"); b.className="linkish";
      b.textContent=mgrName(r.cal.manager); b.addEventListener("click",()=>showManager(b.textContent)); return b; }}
  ], t.rows));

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
    {k:"pc",h:"Win rate",cls:"num",render:r=>Math.round(r.w/(r.w+r.l)*100)+"%"},
    {k:"t",h:"Titles",cls:"num",render:r=>String(r.titles.length)},
    {k:"b",h:"Best result",render:r=>r.best===-1?'<span style="color:var(--ball)">Champion</span>'
      :esc({F:"Final",SF:"Semifinal",QF:"Quarterfinal"}[r.bestRound]||r.bestRound)}],
    top.slice(0,15)));

  if(st.runs.length){
    section("Longest winning runs");
    const at=m=>`${m.season} ${m.stage==="Main"?m.round:"RR"}`;
    mount.appendChild(tableOf([who(dbl?"Team":"Player",dbl),
      {k:"r",h:"Wins in a row",cls:"num",render:r=>String(r.n)},
      {k:"a",h:"From",cls:"mono",render:r=>esc(at(r.from))},{k:"z",h:"To",cls:"mono",render:r=>esc(at(r.to))},
      {k:"e",h:"Ended by",render:r=>{
        if(r.gap) return `<span class="dim">${esc(r.gap.season)} isn\u2019t on the site</span>`;
        if(!r.end) return '<span style="color:var(--ball)">hasn\u2019t lost here since</span>';
        const x=nameLinks(r.end.winner,disc); x.appendChild(document.createTextNode(` (${at(r.end)})`)); return x; }}],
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
function managerRows(season){
  const by=new Map();
  CALENDAR.filter(c=>season ? c.season===season : !toCome(c)).forEach(c=>{
    if(!c.manager) return;                       // cancelled events have nobody
    const k=keyOf(c.manager);
    if(!by.has(k)) by.set(k,{manager:mgrName(c.manager), events:0, challengers:0,
      surfaces:new Set(), majors:0, seasons:new Set(), list:[]});
    const e=by.get(k);
    e.events++;
    if(c.challenger) e.challengers++;
    if((c.draw||[])[0]>=128) e.majors++;
    e.surfaces.add(c.surface); e.seasons.add(c.season); e.list.push(c.name);
  });
  /* A flat count only measures how long somebody has been around. Seasons
     active and the span say whether 40 events was a long steady run or one
     very heavy year. */
  return [...by.values()].map(e=>{
    const yrs=[...e.seasons].sort();
    return {...e,
      seasons:yrs.length,
      span: yrs.length>1 ? `${yrs[0]}\u2013${yrs[yrs.length-1]}` : yrs[0],
      first: yrs[0], last: yrs[yrs.length-1],
      perSeason: Math.round(e.events/yrs.length*10)/10,
      surfaces:[...e.surfaces].filter(Boolean).sort().join(" "),
      run:e.list.slice(0,4).join(", ")+(e.list.length>4?"\u2026":"")};
  }).sort((a,b)=>b.events-a.events || a.manager.localeCompare(b.manager));
}

/* ==================================================================
   HEAD TO HEAD
   ================================================================== */
const H2H_UI = {a:"", b:"", disc:"Singles", sub:"pair", drawText:"", rows:null};

const sideOf = (m, which) => m.disc==="Doubles" ? canonTeam(m[which]) : canonName(m[which]);
const idOf   = (name, disc) => disc==="Doubles" ? teamKeyOf(name) : keyOf(name);

function h2hMatches(a, b, disc){
  const ka=idOf(a,disc), kb=idOf(b,disc);
  /* in the order they were played, so the last one is the latest meeting */
  return inOrder(MATCHES.filter(m=>{
    if(m.disc!==disc || m.isBye) return false;
    const w=idOf(m.winner,disc), l=idOf(m.loser,disc);
    return (w===ka&&l===kb) || (w===kb&&l===ka);
  }));
}

function h2hSummary(a, b, disc){
  const ms=h2hMatches(a,b,disc);
  const ka=idOf(a,disc);
  let aw=0, bw=0;
  ms.forEach(m=>{ if(idOf(m.winner,disc)===ka) aw++; else bw++; });
  return {matches:ms, aw, bw};
}

/* Everyone who has played, for the pickers. */
function allSides(disc){
  const set=new Map();
  MATCHES.forEach(m=>{
    if(m.disc!==disc || m.isBye) return;
    ["winner","loser"].forEach(w=>{ const n=sideOf(m,w); set.set(idOf(n,disc), n); });
  });
  return [...set.values()].sort((x,y)=>x.toLowerCase().localeCompare(y.toLowerCase()));
}

function renderH2H(){
  if(!viewOn("v-h2h")) return;
  const mount=$("h2hMount"); if(!mount) return;
  mount.innerHTML="";
  if(!MATCHES.length){
    mount.innerHTML=`<div class="empty"><strong>No matches yet</strong>Head to head needs some results first.</div>`;
    return;
  }
  const nav=document.createElement("div"); nav.className="subnav";
  [["pair","Two players"],["draw","Paste a draw"]].forEach(([k,label])=>{
    const b=document.createElement("button"); b.textContent=label;
    b.setAttribute("aria-pressed", String(H2H_UI.sub===k));
    b.addEventListener("click",()=>{H2H_UI.sub=k; renderH2H();});
    nav.appendChild(b);
  });
  mount.appendChild(nav);
  if(H2H_UI.sub==="pair") renderH2HPair(mount); else renderH2HDraw(mount);
}

function renderH2HPair(mount){
  const names=allSides(H2H_UI.disc);
  const dl=document.createElement("datalist"); dl.id="h2hNames";
  names.forEach(n=>{const o=document.createElement("option"); o.value=n; dl.appendChild(o);});
  mount.appendChild(dl);

  const bar=document.createElement("div"); bar.className="controls";
  bar.appendChild(field("Discipline", selectOf([["Singles","Singles"],["Doubles","Doubles"]],
    H2H_UI.disc, v=>{H2H_UI.disc=v; H2H_UI.a=""; H2H_UI.b=""; renderH2H();}), "xs"));
  const mk=(val,ph,set)=>{
    const i=document.createElement("input"); i.type="text"; i.value=val; i.placeholder=ph;
    i.setAttribute("list","h2hNames");
    i.addEventListener("change",()=>{set(i.value); renderH2H();});
    return i;
  };
  bar.appendChild(field(H2H_UI.disc==="Doubles"?"Team one":"Player one",
    mk(H2H_UI.a,"Start typing\u2026",v=>H2H_UI.a=v), "grow"));
  bar.appendChild(field(H2H_UI.disc==="Doubles"?"Team two":"Player two",
    mk(H2H_UI.b,"Start typing\u2026",v=>H2H_UI.b=v), "grow"));
  mount.appendChild(bar);

  if(!H2H_UI.a || !H2H_UI.b){
    const e=document.createElement("div"); e.className="empty";
    e.innerHTML="<strong>Pick two</strong>Their whole record against each other appears here.";
    mount.appendChild(e); return;
  }
  const {matches, aw, bw}=h2hSummary(H2H_UI.a, H2H_UI.b, H2H_UI.disc);
  const A=canonicalName(H2H_UI.a), B=canonicalName(H2H_UI.b);

  const grid=document.createElement("div"); grid.className="statgrid";
  [[A, String(aw), aw>bw?"leads":""],["Meetings", String(matches.length), ""],
   [B, String(bw), bw>aw?"leads":""]].forEach(([k,v,note])=>{
    const c=document.createElement("div"); c.className="stat";
    c.innerHTML=`<span class="k">${esc(k)}</span><span class="v">${esc(v)}</span><span class="note">${esc(note)}</span>`;
    grid.appendChild(c);
  });
  mount.appendChild(grid);

  if(!matches.length){
    const e=document.createElement("div"); e.className="empty";
    e.innerHTML="<strong>Never met</strong>No match between these two in the data.";
    mount.appendChild(e); return;
  }
  const COLS=[
    {k:"event",h:"Event",render:r=>{
      const b=document.createElement("button"); b.className="linkish"; b.textContent=r.event;
      b.addEventListener("click",()=>showEvent(r.event,r.season)); return b;}, csv:r=>r.event},
    {k:"season",h:"Season",cls:"mono"},
    {k:"round",h:"Round",cls:"rnd"},
    {k:"winner",h:"Won by",cls:"win",render:r=>nameLinks(r.winner,H2H_UI.disc), csv:r=>r.winner},
    {k:"score",h:"Score",cls:"mono"},{k:"sc",h:"SC",cls:"mono"}];
  const rows=matches.slice().reverse().map(m=>({event:m.event, season:m.season, round:m.round,   // latest first
    winner:sideOf(m,"winner"), score:`${m.winnerScore}\u2013${m.loserScore}`,
    sc:`${m.winnerSC}\u2013${m.loserSC}`}));
  mount.appendChild(tableOf(COLS, rows));
}
const canonicalName = n => n;

function renderH2HDraw(mount){
  const p=document.createElement("p"); p.className="lede";
  p.textContent="Paste an upcoming draw and every match comes back with the record between those two.";
  mount.appendChild(p);
  const ta=document.createElement("textarea");
  ta.spellcheck=false; ta.style.height="180px"; ta.value=H2H_UI.drawText;
  ta.placeholder="R32\n00:00 | Player (GBR) vs. Other (USA) #SRs: 0-0\n\u2026";
  mount.appendChild(ta);
  const bar=document.createElement("div"); bar.className="btnrow";
  const go=document.createElement("button"); go.className="btn primary"; go.textContent="Look up";
  go.addEventListener("click",()=>{
    H2H_UI.drawText=ta.value;
    const res=parseDraw(ta.value, "", "Singles");
    const seen=new Set(); const rows=[];
    const add=(disc, round, A, B)=>{
      const k=[disc,round,idOf(A,disc),idOf(B,disc)].sort().join("|");
      if(seen.has(k)) return; seen.add(k);
      const s=h2hSummary(A,B,disc);
      rows.push({round, disc, a:A, b:B,
        record:`${s.aw}\u2013${s.bw}`,
        lead: s.aw>s.bw ? A : s.bw>s.aw ? B : (s.matches.length?"level":"never met"),
        met:s.matches.length,
        last: s.matches.length ? `${sideOf(s.matches[s.matches.length-1],"winner")} at ${s.matches[s.matches.length-1].event}` : ""});
    };
    res.rows.forEach(r=>{ if(!r.isBye) add(r.disc, r.round, sideOf(r,"winner"), sideOf(r,"loser")); });
    res.pending.forEach(pm=>{
      const disc=pm.disc, [L,R]=pm.match.sides;
      if(L.bye||R.bye) return;
      add(disc, pm.round,
        disc==="Doubles"?canonTeam(L.name):canonName(L.name),
        disc==="Doubles"?canonTeam(R.name):canonName(R.name));
    });
    H2H_UI.rows=rows; renderH2H();
  });
  const clr=document.createElement("button"); clr.className="btn"; clr.textContent="Clear";
  clr.addEventListener("click",()=>{H2H_UI.drawText=""; H2H_UI.rows=null; renderH2H();});
  bar.appendChild(go); bar.appendChild(clr);
  mount.appendChild(bar);

  if(!H2H_UI.rows) return;
  if(!H2H_UI.rows.length){
    const e=document.createElement("div"); e.className="empty";
    e.innerHTML="<strong>Nothing read</strong>No match lines recognised in that paste.";
    mount.appendChild(e); return;
  }
  const COLS=[{k:"round",h:"Round",cls:"rnd"},
    {k:"a",h:"Player",render:r=>nameLinks(r.a,r.disc), csv:r=>r.a},
    {k:"b",h:"Player",render:r=>nameLinks(r.b,r.disc), csv:r=>r.b},
    {k:"record",h:"Record",cls:"mono"},{k:"lead",h:"Ahead"},{k:"last",h:"Last meeting"}];
  mount.appendChild(tableOf(COLS, H2H_UI.rows));
  const n=H2H_UI.rows.filter(r=>!r.met).length;
  const hint=document.createElement("p"); hint.className="hint";
  hint.textContent=`${H2H_UI.rows.length} matches \u00b7 ${n} first meetings.`;
  mount.appendChild(hint);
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

function openView(name){
  const btn=document.querySelector(`#nav button[data-view="${name}"]`);
  if(btn){ btn.click(); return; }
  document.querySelectorAll(".view").forEach(v=>v.classList.remove("on"));
  const v=$("v-"+name);
  if(v) v.classList.add("on");
  document.querySelectorAll("#nav button").forEach(b=>b.setAttribute("aria-selected","false"));
  window.scrollTo(0,0);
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

  const share=document.createElement("button");
  share.className="btn sm"; share.style.cssText="float:right";
  share.textContent="Copy link";
  share.addEventListener("click",()=>{
    const url=location.origin+location.pathname+"#player/"+enc(name);
    navigator.clipboard?.writeText(url);
    share.textContent="Copied"; setTimeout(()=>share.textContent="Copy link",1500);
  });
  mount.appendChild(share);

  const nav=document.createElement("div"); nav.className="subnav";
  ["Singles","Doubles"].forEach(d=>{
    const b=document.createElement("button"); b.textContent=d;
    b.setAttribute("aria-pressed", String(d===disc));
    const has=playerMatches(name,d).length;
    if(!has){ b.disabled=true; b.style.opacity=".45"; }
    b.addEventListener("click",()=>{ PROFILE.disc=d; renderProfile(); });
    nav.appendChild(b);
  });
  mount.appendChild(nav);

  if(!ms.length){
    mount.innerHTML+=`<div class="empty"><strong>No ${disc.toLowerCase()} matches</strong></div>`;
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
  if(awards.length) cards.push(["Awards", String(awards.length),
    awards[0].award+" "+awards[0].season]);
  const board=staffCard(name);
  if(board) cards.push(board);
  if(stats) cards.push(
    ["Ranking", live?"#"+stats.current.rank:"NR", live?histLabel(stats.current):"not ranked since "+histLabel(stats.current)],
    ["Career high", "#"+stats.careerHigh.rank, histLabel(stats.careerHigh)]);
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
      {k:"l",h:"L",cls:"num"},{k:"pct",h:"Win rate",cls:"num"},{k:"titles",h:"Titles",cls:"num"},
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
      b.addEventListener("click",()=>{ H2H_UI.a=name; H2H_UI.b=r.name; H2H_UI.disc=disc;
        H2H_UI.sub="pair"; setHash(`h2h/${enc(name)}/${enc(r.name)}`); renderH2H();
        const t=document.querySelector('#nav button[data-view="h2h"]'); if(t) t.click(); });
      return b;}, csv:r=>r.name},
    {k:"played",h:"Played",cls:"num"},{k:"record",h:"Record",cls:"mono"}], oppRows));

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
    p.textContent=`Showing the most recent 60 of ${ms.length}.`;
    mount.appendChild(p);
  }
}

/* ==================================================================
   AWARDS
   The end-of-season Tennis Tipping Awards, read from awards.json. They
   live in their own file so a desk save of data.json can never drop
   them. Each season lists its awards in order, in groups; an award may
   carry "votes" ([{name, votes}]) and the page then shows the vote
   under the winner. A second season adds an "All years" table.
   ================================================================== */
let AWARDS = [];
const AWARDS_UI = {season:""};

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
  renderAwards(); renderProfile(); renderManagerPage();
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
   team, as Manager of the Year, or as the manager of a winning tournament.
   Newest season first. */
function playerAwards(name){
  const k=keyOf(name), out=[];
  AWARDS.forEach(s=>s.awards.forEach(a=>{
    const award=a.title||a.award;
    if(a.type==="player" || a.type==="team"){
      a.winners.forEach(w=>{
        const parts=String(w).split("/").map(p=>p.trim());
        const me=parts.find(p=>keyOf(p)===k); if(!me) return;
        const notes=[];
        if(a.type==="team"){
          const o=parts.filter(p=>p!==me).map(canonName);
          if(o.length) notes.push("with "+o.join(" / "));
        }
        if(rawKey(canonName(me))!==rawKey(me)) notes.push("as "+me);
        out.push({season:s.season, award, role:a.type==="team"?"Doubles team":"Player", note:notes.join(", ")});
      });
    } else if(a.type==="manager"){
      a.winners.forEach(w=>{
        if(keyOf(w)===k) out.push({season:s.season, award, role:"Manager", note:""});
      });
    } else if(a.type==="event"){
      awardEventManagers(a, s.season).forEach(e=>{
        if(e.managers.some(m=>keyOf(m)===k))
          out.push({season:s.season, award, role:"Tournament manager", note:e.event, event:e.event});
      });
    }
  }));
  return out.sort((x,y)=>y.season.localeCompare(x.season));
}

/* The awards table on a player's or a manager's page. */
function awardsSection(mount, list){
  if(!list.length) return;
  const h=document.createElement("h3"); h.className="sec"; h.textContent="Awards";
  mount.appendChild(h);
  mount.appendChild(tableOf([
    {k:"season",h:"Season",cls:"mono"},
    {k:"award",h:"Award"},
    {k:"role",h:"For"},
    {k:"note",h:"",render:r=>{
      if(!r.event) return esc(r.note||"");
      const ev=awardEvent(r.event, r.season);
      if(!ev) return esc(r.event);
      const b=document.createElement("button"); b.className="linkish"; b.textContent=r.event;
      b.addEventListener("click",()=>showEvent(ev, r.season)); return b;
    }}], list));
}

function awardsCss(){
  if($("awardsCss")) return;
  const st=document.createElement("style"); st.id="awardsCss";
  st.textContent=`
.awgrid{display:grid;grid-template-columns:repeat(auto-fill,minmax(min(100%,290px),1fr));gap:10px}
.awcard{background:var(--panel);border:1px solid var(--rule);padding:15px 17px 16px;min-width:0}
.awcard .awk{font-family:"IBM Plex Mono",monospace;font-size:9.5px;letter-spacing:.13em;
  text-transform:uppercase;color:var(--slate)}
.awcard .aww{font-family:"Barlow Condensed",sans-serif;font-weight:700;font-size:25px;line-height:1.15;
  margin-top:5px;overflow-wrap:anywhere}
.awcard .aww .linkish{color:var(--ball);border-bottom-color:rgba(221,240,75,.35)}
.awcard .aww .linkish:hover{color:var(--line)}
.awamp{color:var(--slate);margin:0 6px}
.awcard .aww .awamp{font-weight:500}
.awcard .aww.txt{font-size:19px;font-weight:600;line-height:1.25}
.awcard .awnote{font-size:11.5px;color:var(--slate);margin-top:3px}
.awcard .awnote .linkish{font-size:11.5px}
.awvotes{margin-top:11px;border-top:1px solid var(--rule);padding-top:8px}
.awv{display:grid;grid-template-columns:1fr 70px 30px;gap:8px;align-items:center;font-size:12.5px;padding:2px 0}
.awv .bar{height:5px;background:rgba(232,239,234,.13);position:relative}
.awv .bar i{position:absolute;left:0;top:0;bottom:0;background:var(--slate)}
.awv.top .bar i{background:var(--ball)}
.awv .n{font-family:"IBM Plex Mono",monospace;font-size:11px;color:var(--slate);text-align:right}
.awv .linkish{font-size:12.5px}
.awwas{font-family:"IBM Plex Sans",sans-serif;font-weight:400;font-size:12px;color:var(--slate);white-space:nowrap}
.awtable td{white-space:normal;vertical-align:top;min-width:140px}
.awtable td .awone{display:block}
.awtable td .awone+.awone{margin-top:3px}
.awtable td:first-child{white-space:nowrap;color:var(--slate);position:sticky;left:0;z-index:1;background:var(--court)}
.awtable th:first-child{left:0;z-index:3}
`;
  document.head.appendChild(st);
}

/* The event name the results use for an award's tournament. The 2007-2018
   results name Challengers without the "CH" the calendar adds, so a name with
   no results of its own is looked up on that season's calendar. */
function awardEvent(w, season){
  const has=e=>MATCHES.some(m=>m.event===e && (m.season||"")===season);
  if(has(w)) return w;
  const c=CALENDAR.find(x=>x.season===season && x.name===w);
  return c && c.event && has(c.event) ? c.event : null;
}

/* One winner (or one name in a vote list) as a link to the right page. */
function awardName(type, w, season){
  if(type==="player" || type==="team"){
    /* A player who has since changed name shows under the current name,
       with the name the award was given to beside it. */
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
      b.addEventListener("click",()=>showPlayer(nm,disc)); wrap.appendChild(b);
      if(rawKey(nm)!==rawKey(p)){
        const was=document.createElement("span"); was.className="awwas"; was.textContent=` (as ${p})`;
        wrap.appendChild(was);
      }
    });
    return wrap;
  }
  if(type==="manager"){
    const c=CALENDAR.find(x=>x.manager && keyOf(x.manager)===keyOf(w));
    if(c){
      const b=document.createElement("button"); b.className="linkish"; b.textContent=w;
      b.addEventListener("click",()=>showManager(c.manager)); return b;
    }
  }
  const ev = type==="event" ? awardEvent(w, season) : null;
  if(ev){
    const b=document.createElement("button"); b.className="linkish"; b.textContent=w;
    b.addEventListener("click",()=>showEvent(ev,season)); return b;
  }
  const s=document.createElement("span"); s.textContent=w; return s;
}

function awardWinners(a, season){
  const wrap=document.createElement("span");
  a.winners.forEach((w,i)=>{
    if(i){ const x=document.createElement("span"); x.className="awamp"; x.textContent="&"; wrap.appendChild(x); }
    wrap.appendChild(awardName(a.type, w, season));
  });
  return wrap;
}

function renderAwards(){
  if(!viewOn("v-awards")) return;
  const mount=$("awardsMount"); if(!mount) return;
  mount.innerHTML="";
  awardsCss();
  if(!AWARDS.length){
    mount.innerHTML=`<div class="empty"><strong>No awards yet</strong>The awards list hasn't loaded.</div>`;
    return;
  }
  const seasons=AWARDS.map(s=>s.season);
  if(AWARDS_UI.season!=="all" || seasons.length<2)
    if(!seasons.includes(AWARDS_UI.season)) AWARDS_UI.season=seasons[0];

  const nav=document.createElement("div"); nav.className="subnav"; nav.style.marginTop="0";
  const opts=seasons.map(s=>[s,s]);
  if(seasons.length>1) opts.push(["all","All years"]);
  opts.forEach(([k,label])=>{
    const b=document.createElement("button"); b.textContent=label;
    b.setAttribute("aria-pressed", String(AWARDS_UI.season===k));
    b.addEventListener("click",()=>{ AWARDS_UI.season=k; setHash("awards/"+k); renderAwards(); });
    nav.appendChild(b);
  });
  mount.appendChild(nav);

  if(AWARDS_UI.season==="all"){ renderAwardsTable(mount); return; }

  const S=AWARDS.find(s=>s.season===AWARDS_UI.season);
  const lede=document.createElement("p"); lede.className="lede";
  const played=MATCHES.some(m=>(m.season||"")===S.season);
  lede.textContent=`The Tennis Tipping Awards for the ${S.season} season, as posted on the forum.`;
  mount.appendChild(lede);

  const groups=[];
  S.awards.forEach(a=>{
    const g=a.group||"Awards";
    let G=groups.find(x=>x.name===g);
    if(!G){ G={name:g, list:[]}; groups.push(G); }
    G.list.push(a);
  });
  groups.forEach(G=>{
    const h=document.createElement("h3"); h.className="sec"; h.textContent=G.name;
    mount.appendChild(h);
    const grid=document.createElement("div"); grid.className="awgrid";
    G.list.forEach(a=>{
      const c=document.createElement("div"); c.className="awcard";
      const k=document.createElement("div"); k.className="awk"; k.textContent=a.title||a.award;
      const w=document.createElement("div"); w.className="aww"+(a.type==="text"?" txt":"");
      w.appendChild(awardWinners(a, S.season));
      c.appendChild(k); c.appendChild(w);
      const em = a.type==="event" ? awardEventManagers(a, S.season).filter(e=>e.managers.length) : [];
      if(em.length){
        const n=document.createElement("div"); n.className="awnote";
        n.appendChild(document.createTextNode("Managed by "));
        em.forEach((e,j)=>{
          if(j) n.appendChild(document.createTextNode(", "));
          e.managers.forEach((m,i)=>{
            if(i) n.appendChild(document.createTextNode(" and "));
            n.appendChild(awardName("manager", m, S.season));
          });
          if(a.winners.length>1) n.appendChild(document.createTextNode(` (${e.event})`));
        });
        c.appendChild(n);
      }
      if(played && a.type==="event" && a.winners.some(x=>!awardEvent(x, S.season))){
        const n=document.createElement("div"); n.className="awnote";
        n.textContent="Results not on the site yet"; c.appendChild(n);
      }
      if(a.note){
        const n=document.createElement("div"); n.className="awnote"; n.textContent=a.note; c.appendChild(n);
      }
      const votes=(Array.isArray(a.votes)?a.votes:[]).filter(v=>v && v.name)
        .map(v=>({name:v.name, n:Number(v.votes)||0})).sort((x,y)=>y.n-x.n);
      if(votes.length){
        const max=votes[0].n||1;
        const box=document.createElement("div"); box.className="awvotes";
        votes.forEach(v=>{
          const r=document.createElement("div"); r.className="awv"+(v.n===votes[0].n?" top":"");
          const nm=document.createElement("div"); nm.appendChild(awardName(a.type, v.name, S.season));
          const bar=document.createElement("div"); bar.className="bar";
          bar.innerHTML=`<i style="width:${Math.round(v.n/max*100)}%"></i>`;
          const n=document.createElement("div"); n.className="n"; n.textContent=v.n;
          r.appendChild(nm); r.appendChild(bar); r.appendChild(n);
          box.appendChild(r);
        });
        c.appendChild(box);
      }
      grid.appendChild(c);
    });
    mount.appendChild(grid);
  });
}

/* Every award by season, newest season first. */
function renderAwardsTable(mount){
  const names=[];
  AWARDS.forEach(s=>s.awards.forEach(a=>{ if(!names.includes(a.award)) names.push(a.award); }));
  const scroll=document.createElement("div"); scroll.className="tablescroll";
  const t=document.createElement("table"); t.className="awtable";
  const head=document.createElement("tr");
  ["Award"].concat(AWARDS.map(s=>s.season)).forEach(h=>{
    const th=document.createElement("th"); th.className="nosort"; th.textContent=h; head.appendChild(th); });
  const thead=document.createElement("thead"); thead.appendChild(head); t.appendChild(thead);
  const body=document.createElement("tbody");
  names.forEach(nm=>{
    const tr=document.createElement("tr");
    const td0=document.createElement("td"); td0.textContent=nm; tr.appendChild(td0);
    AWARDS.forEach(s=>{
      const td=document.createElement("td");
      const a=s.awards.find(x=>x.award===nm);
      if(a) a.winners.forEach(w=>{
        const d=document.createElement("span"); d.className="awone";
        d.appendChild(awardName(a.type, w, s.season)); td.appendChild(d);
      });
      else td.innerHTML='<span class="dim">\u2014</span>';
      tr.appendChild(td);
    });
    body.appendChild(tr);
  });
  t.appendChild(body); scroll.appendChild(t); mount.appendChild(scroll);
}

/* ==================================================================
   LINKS
   Every view goes in the URL so it can be posted, bookmarked and
   stepped back through. Without this a link to "my profile" just lands
   on the home page, which on a forum is most of the point.
   ================================================================== */
let ROUTING = false;
const enc = s => encodeURIComponent(String(s));

function setHash(h){
  if(location.hash === "#"+h) return;
  ROUTING = true;
  location.hash = h;
  setTimeout(()=>{ ROUTING=false; }, 0);
}

function currentHash(){
  return decodeURIComponent(location.hash.replace(/^#/,"")).trim();
}

/* Links posted before the Finals had one name in every season. */
const EVENT_WAS = {"World Tour Finals":"ATP Finals", "ATP":"ATP Finals", "WTF Turin":"ATP Finals", "Turin WTF":"ATP Finals",
  "NextGen":"NextGen Finals", "NextGenFinals":"NextGen Finals", "Jeddah":"NextGen Finals", "Year-end Finals":"ATP Finals"};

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
      EVENT_UI.event=EVENT_WAS[a]||a; EVENT_UI.season=b||"";
      EVENT_UI.disc="Singles"; EVENT_UI.stage="Main"; EVENT_UI.tourney=null;
      renderEvent(); return go("event");
    case "tournament":
      if(!a) return false;
      EVENT_UI.tourney=EVENT_WAS[a]||a; EVENT_UI.disc=b==="Doubles"?b:"Singles";
      renderEvent(); return go("event");
    case "h2h":
      if(a){ H2H_UI.a=a; H2H_UI.b=b||""; H2H_UI.sub="pair"; renderH2H(); }
      return go("h2h");
    case "manager":
      if(a){ MANAGER_UI.name=a; renderManagerPage(); }
      return go("manager");
    case "records":
      if(a==="Doubles" || a==="Both" || a==="Singles") REC_UI.tab=a;
      REC_UI.level = (b==="ch" || b==="atp") ? b : "all";
      return go("records");
    case "game":
      GAME_UI.page = ["coverage","rules","board"].includes(a) ? a : "state";
      viewOnly("game"); renderGame(); return !!$("v-game");
    case "season":
      if(a) SEASON_UI.season=a;
      seasonView(); renderSeason(); return !!$("v-season");
    case "live":
      if(!window.TTLive) return false;
      TTLive.open(a); return true;
    case "awards":
      if(a) AWARDS_UI.season=a;
      renderAwards(); return go("awards");
    case "rank":
      if(a){ RANK_UI[a==="Doubles"?"Doubles":"Singles"].player = b?canonName(b):null;
             renderTour(a==="Doubles"?"Doubles":"Singles"); }
      return go(a==="Doubles"?"drankings":"rankings");
    default:
      return go(what);
  }
}

window.addEventListener("hashchange", ()=>{ if(!ROUTING) applyHash(); });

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
  const by=new Map();
  playerMatches(name, disc).forEach(m=>{
    const s=m.season||"\u2014";
    if(!by.has(s)) by.set(s,{season:s, w:0, l:0, titles:0, finals:0, sfs:0, events:new Set()});
    const e=by.get(s);
    wonBy(m,name) ? e.w++ : e.l++;
    e.events.add(m.event);
    if(m.stage==="Main" && titleFinal(m)){ wonBy(m,name) ? e.titles++ : e.finals++; }
    if(m.stage==="Main" && m.round==="SF" && !wonBy(m,name)) e.sfs++;
  });
  return [...by.values()].map(e=>({...e, events:e.events.size,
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
  const go=(t,q)=>{ showEvent(t.event, t.season); EVENT_UI.disc=disc; EVENT_UI.stage=q?"Qualifying":"Main"; renderEvent(); };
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
          showEvent(r.m.event, r.m.season);
          EVENT_UI.disc=disc; EVENT_UI.stage=r.q ? "Qualifying" : "Main";
          renderEvent();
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
function renderOverview(){
  if(!viewOn("v-home")) return;
  const mount=$("homeMount"); if(!mount) return;
  mount.innerHTML="";
  if(!MATCHES.length && !CALENDAR.length){
    mount.innerHTML=`<div class="empty"><strong>Nothing loaded yet</strong></div>`;
    return;
  }

  const seasons=[...new Set(MATCHES.map(m=>m.season).filter(Boolean))].sort();
  const titles=deriveTitles();
  const players=derivePlayers();
  const grid=document.createElement("div"); grid.className="statgrid";
  [["Seasons", seasons.length ? `${seasons[0]}\u2013${seasons[seasons.length-1]}` : "\u2014",
      `${CALENDAR.filter(c=>!toCome(c)).length.toLocaleString()} tournaments`],
   ["Matches", playedCount().toLocaleString(), `${titles.length.toLocaleString()} finals played`],
   ["Players", players.length.toLocaleString(), `${deriveTeams().length.toLocaleString()} doubles teams`],
   ["Managers", String(mgrNames(CALENDAR.filter(c=>!toCome(c))).length),
      "who have run a tournament"]
  ].forEach(([k,v,note])=>{
    const c=document.createElement("div"); c.className="stat";
    c.innerHTML=`<span class="k">${esc(k)}</span><span class="v">${esc(v)}</span>
      <span class="note">${esc(note)}</span>`;
    grid.appendChild(c);
  });
  mount.appendChild(grid);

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
      if(m.stage!=="Main") return;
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
    b.addEventListener("click",()=>{ showEvent(r.m.event, r.m.season); EVENT_UI.disc=r.disc; renderEvent(); });
    const rd=document.createElement("span"); rd.className="rnd"; rd.textContent=" "+r.m.round;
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
      {k:"where",h:"Where",render:evBtn, csv:r=>`${r.m.event} ${r.m.season} ${r.m.round}`},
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
   One page a year: the year-end rankings, who spent weeks at no. 1, the
   biggest champions, the season's leaders, climbers and newcomers, the
   awards and every tournament with its champions. Seasons with no
   results on the site still show their rankings, awards and calendar.
   ================================================================== */
const SEASON_UI = {season:"", disc:"Singles", showCH:false};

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
function showSeason(season, disc){
  SEASON_UI.season=String(season);
  if(disc) SEASON_UI.disc=disc;
  seasonView();
  setHash("season/"+enc(SEASON_UI.season));
  renderSeason();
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

/* Main-draw wins, losses, titles and finals for one season, counted as on
   the Records page (doubles credited to each player). */
function seasonLeaders(season, disc){
  const by=new Map();
  const unit=raw=>{
    const k=keyOf(raw); let u=by.get(k);
    if(!u){ u={name:canonName(raw), w:0, l:0, titles:0, finals:0, won:[]}; by.set(k,u); }
    return u;
  };
  const sides=raw=> disc==="Doubles"
    ? String(raw).split("/").map(p=>p.trim()).filter(p=>p && !isByeName(p))
    : (isByeName(raw) ? [] : [raw]);
  MATCHES.forEach(m=>{
    if(m.season!==season || m.disc!==disc || m.isBye || m.stage!=="Main") return;
    const tf=titleFinal(m);
    sides(m.winner).forEach(p=>{ const u=unit(p); u.w++; if(tf){ u.titles++; u.finals++; u.won.push(m.event); } });
    sides(m.loser).forEach(p=>{ const u=unit(p); u.l++; if(tf) u.finals++; });
  });
  return [...by.values()].map(u=>({...u, played:u.w+u.l, record:`${u.w}–${u.l}`,
    pct:(u.w+u.l) ? Math.round(u.w/(u.w+u.l)*100)+"%" : ""}));
}

/* Grand Slam, Masters or year-end Finals, for the big-titles table. */
function seasonTier(event, season, ix){
  if(REC_SLAMS[event]) return "Grand Slam";
  const yef=ix.yef.get(season);
  if(yef && yef.has(event)) return "Finals";
  if(recMastersName(event, season) && ix.tour.has(event+"|"+season)) return "Masters";
  return "";
}

function renderSeason(){
  if(!viewOn("v-season")) return;
  const mount=$("seasonMount"); if(!mount) return;
  mount.innerHTML="";
  const seasons=seasonList();
  if(!seasons.length){
    mount.innerHTML=`<div class="empty"><strong>Nothing loaded yet</strong></div>`;
    return;
  }
  if(!seasons.includes(SEASON_UI.season)) SEASON_UI.season=currentSeason(seasons);
  const season=SEASON_UI.season, disc=SEASON_UI.disc;
  const newest=currentSeason(seasons), ahead=season>newest, idx=seasons.indexOf(season);
  seasonCss();

  /* heading, with the previous and next season either side */
  const top=document.createElement("div"); top.className="sstop";
  const h=document.createElement("h3"); h.className="sec"; h.style.margin="0";
  h.textContent=`${season} season`;
  const step=(label, s)=>{
    const b=document.createElement("button"); b.className="btn sm"; b.textContent=label;
    if(!s){ b.disabled=true; b.style.opacity=".4"; }
    else b.addEventListener("click",()=>showSeason(s));
    return b;
  };
  const pick=selectOf(seasons.map(s=>[s,s]), season, v=>showSeason(v));
  pick.setAttribute("aria-label","Season");
  const ctl=document.createElement("div"); ctl.className="ssctl";
  ctl.append(step(`\u2190 ${seasons[idx+1]||""}`.trim(), seasons[idx+1]), pick,
    step(`${seasons[idx-1]||""} \u2192`.trim(), seasons[idx-1]));
  top.append(h, ctl);
  mount.appendChild(top);

  const nav=document.createElement("div"); nav.className="subnav";
  ["Singles","Doubles"].forEach(d=>{
    const b=document.createElement("button"); b.textContent=d;
    b.setAttribute("aria-pressed", String(d===disc));
    b.addEventListener("click",()=>{ SEASON_UI.disc=d; renderSeason(); });
    nav.appendChild(b);
  });
  mount.appendChild(nav);

  const ix=tlIndex();
  const ms=MATCHES.filter(m=>m.season===season && !m.isBye);
  const cal=CALENDAR.filter(c=>String(c.season)===season);
  const weeks=tourWeeks(disc).filter(w=>w.season===season);
  const startW=weeks[0]||null, endW=weeks[weeks.length-1]||null;
  const live=season===newest;
  const est=weeks.some(w=>w.est);

  const notes=[];
  if(live) notes.push("The season is still going: the figures are so far.");
  if(ahead) notes.push(`No ${season} results or rankings are on the site yet. This is the calendar so far.`);
  else if(!ms.length) notes.push("No results from this season are on the site yet, so it shows the rankings, awards and calendar only.");
  else if(!unloadedMatchSeasons().includes(season) && cal.length && !live){
    const noRes=cal.filter(c=>!c.challenger && !ix.has.has(c.event+"|"+season+"|Singles")).length;
    if(noRes) notes.push(`${noRes} tour event${noRes===1?" has":"s have"} no results on the site.`);
  }
  if(est) notes.push(String(season)==="2006"
    ? "The first three lists (6, 20 and 27 February) are estimated: the lists before 6 March 2006 are lost, so they are rebuilt from the draws."
    : EST_NOTE);
  notes.forEach(t=>{ const p=document.createElement("p"); p.className="hint"; p.style.marginTop="0"; p.textContent=t; mount.appendChild(p); });

  /* headline figures */
  const people=new Set();
  ms.forEach(m=>[m.winner,m.loser].forEach(s=>String(s).split("/").forEach(p=>{
    p=p.trim(); if(p && !isByeName(p)) people.add(keyOf(p)); })));
  const debuts=seasonDebuts(disc);
  const newcomers=[];
  debuts.forEach((w,k)=>{ if(w.season===season) newcomers.push(k); });
  const firstRankSeason=tourSeasons(disc).slice(-1)[0];
  const leaders=seasonLeaders(season, disc);
  const mostT=leaders.slice().sort((a,b)=>b.titles-a.titles || b.w-a.w)[0];
  const endTop=endW ? (endW.list||[]).filter(r=>r.rank===Math.min(...endW.list.map(x=>x.rank))) : [];
  const tourN=cal.filter(c=>!c.challenger).length;

  const grid=document.createElement("div"); grid.className="statgrid";
  const cards=[
    ["Tournaments", String(cal.length), cal.length ? `${tourN} tour, ${cal.length-tourN} Challenger` : ""],
    ["Matches", ms.length ? ms.length.toLocaleString() : "—",
      ms.length ? `${new Set(ms.map(m=>m.event)).size} events with results` : "no results on the site"],
    ["Players", people.size ? String(people.size) : "—", "singles or doubles"]
  ];
  if(endTop.length) cards.push([live ? "No. 1 now" : "Year-end no. 1",
    endTop.map(r=>canonName(r.name)).join(" & "), `${disc.toLowerCase()} · ${weekLabel(endW)}`]);
  if(mostT && mostT.titles) cards.push(["Most titles", mostT.name, `${mostT.titles} ${disc.toLowerCase()} title${mostT.titles===1?"":"s"}`]);
  if(season!==firstRankSeason && weeks.length) cards.push(["Newcomers", String(newcomers.length), `first ranked in ${season} (${disc.toLowerCase()})`]);
  cards.forEach(([k,v,note])=>{
    const c=document.createElement("div"); c.className="stat";
    c.innerHTML=`<span class="k">${esc(k)}</span><span class="v">${esc(v)}</span><span class="note">${esc(note||"")}</span>`;
    grid.appendChild(c);
  });
  mount.appendChild(grid);

  const section=(title, node, hint)=>{
    if(!node) return;
    const s=document.createElement("h3"); s.className="sec"; s.textContent=title;
    mount.appendChild(s); mount.appendChild(node);
    if(hint){ const p=document.createElement("p"); p.className="hint"; p.textContent=hint; mount.appendChild(p); }
  };
  const evLink=(event, label)=>{
    const b=document.createElement("button"); b.className="linkish"; b.textContent=label||event;
    b.addEventListener("click",()=>{ showEvent(event, season); EVENT_UI.disc=disc; renderEvent(); });
    return b;
  };
  /* one player, doubles included: their name opens the right tab of their page */
  const pName={k:"name",h:"Player",render:r=>{
    const b=document.createElement("button"); b.className="linkish"; b.textContent=r.name;
    b.addEventListener("click",()=>showPlayer(r.name, disc)); return b; }, csv:r=>r.name};

  /* the year-end (or latest) top ten, against the first list of the year */
  if(endW){
    const startIx=new Map(); (startW && startW!==endW ? startW.list||[] : []).forEach(r=>{
      const k=keyOf(r.name); if(!startIx.has(k)) startIx.set(k, r.rank); });
    const seen=new Set();
    const rows=(endW.list||[]).slice().sort((a,b)=>a.rank-b.rank).filter(r=>{
      const k=keyOf(r.name); if(seen.has(k)) return false; seen.add(k); return r.rank<=10; })
      .map(r=>{ const s=startIx.get(keyOf(r.name));
        return {rank:r.rank, name:canonName(r.name), country:canonCountry(r.name)||r.country, points:r.points,
          start: startW && startW!==endW ? (s ? "#"+s : "NR") : "",
          move: s ? s-r.rank : null}; });
    const cols=[{k:"rank",h:"#",cls:"num"}, pName, {k:"country",h:"",cls:"ctry"},
      {k:"points",h:"Points",cls:"num"}];
    if(startW && startW!==endW) cols.push({k:"start",h:`${startW.name}`,cls:"num"},
      {k:"move",h:"",cls:"num",render:r=>r.move==null ? '<span class="dim">new</span>'
        : r.move>0 ? `<span style="color:var(--ball)">▲ ${r.move}</span>`
        : r.move<0 ? `<span class="dim">▼ ${-r.move}</span>` : '<span class="dim">–</span>', csv:r=>r.move});
    section(live ? `Top 10 — ${weekLabel(endW)}` : `Year-end top 10 — ${weekLabel(endW)}`,
      tableOf(cols, rows));

    /* weeks at no. 1 within the season */
    const span=weekSpans(tourWeeks(disc)), all=tourWeeks(disc), wk=new Map();
    all.forEach((w,i)=>{
      if(w.season!==season) return;
      const list=w.list||[]; if(!list.length) return;
      const best=Math.min(...list.map(r=>r.rank)), done=new Set();
      list.forEach(r=>{ if(r.rank!==best) return; const k=keyOf(r.name); if(done.has(k)) return; done.add(k);
        const e=wk.get(k)||{name:canonName(r.name), weeks:0}; e.weeks+=span[i]; wk.set(k,e); });
    });
    const no1=[...wk.values()].filter(e=>e.weeks>0).sort((a,b)=>b.weeks-a.weeks);
    if(no1.length) section("Weeks at no. 1", tableOf([pName, {k:"weeks",h:"Weeks",cls:"num"}], no1),
      "Calendar weeks: a list counts until the next one is posted.");
  }

  /* Grand Slams, Masters and the Finals */
  const titles=deriveTitles().filter(t=>t.season===season);
  const tByEv=new Map(titles.map(t=>[t.event,t]));
  const big=titles.map(t=>({...t, tier:seasonTier(t.event, season, ix), when:whenOf(t.event, season)}))
    .filter(t=>t.tier).sort((a,b)=>a.when.localeCompare(b.when));
  const champ=(v,d)=> v ? nameLinks(v,d) : document.createTextNode("—");
  if(big.length) section("Grand Slam, Masters & Finals champions", tableOf([
    {k:"event",h:"Tournament",render:r=>evLink(r.event), csv:r=>r.event},
    {k:"tier",h:"",cls:"dim"},
    {k:"sWinner",h:"Singles",render:r=>champ(r.sWinner,"Singles"), csv:r=>r.sWinner},
    {k:"sFinalist",h:"Runner-up",render:r=>champ(r.sFinalist,"Singles"), csv:r=>r.sFinalist},
    {k:"dWinner",h:"Doubles",render:r=>champ(r.dWinner,"Doubles"), csv:r=>r.dWinner}
  ], big));

  /* the season's leaders */
  if(leaders.length){
    const wrap=document.createElement("div"); wrap.className="ssgrid";
    const card=(title, rows, cols)=>{
      const d=document.createElement("div");
      const t=document.createElement("h4"); t.className="ssh"; t.textContent=title; d.appendChild(t);
      d.appendChild(tableOf(cols, rows)); wrap.appendChild(d);
    };
    const byT=leaders.filter(u=>u.titles).sort((a,b)=>b.titles-a.titles || b.w-a.w || a.l-b.l).slice(0,10);
    if(byT.length) card("Most titles", byT, [pName, {k:"titles",h:"Titles",cls:"num"},
      {k:"finals",h:"Finals",cls:"num"}, {k:"record",h:"W–L",cls:"num"}]);
    card("Most wins", leaders.slice().sort((a,b)=>b.w-a.w || a.l-b.l).slice(0,10),
      [pName, {k:"w",h:"Wins",cls:"num"}, {k:"record",h:"W–L",cls:"num"}, {k:"pct",h:"Win %",cls:"num"}]);
    const minP=Math.max(10, Math.round(Math.max(...leaders.map(u=>u.played))*0.4));
    const byPct=leaders.filter(u=>u.played>=minP).sort((a,b)=>b.w/b.played-a.w/a.played || b.w-a.w).slice(0,10);
    if(byPct.length) card(`Best win rate (${minP}+ matches)`, byPct,
      [pName, {k:"pct",h:"Win %",cls:"num"}, {k:"record",h:"W–L",cls:"num"}]);
    section(`${disc} leaders`, wrap, "Main-draw matches at every level, counted as on the Records page.");
  }

  /* climbers and newcomers, from the first and last lists of the season */
  if(startW && endW && startW!==endW){
    const a=new Map(); (startW.list||[]).forEach(r=>{ const k=keyOf(r.name); if(!a.has(k)) a.set(k,r.rank); });
    const seen=new Set();
    const climb=(endW.list||[]).filter(r=>{ const k=keyOf(r.name); if(seen.has(k)) return false; seen.add(k); return a.has(k); })
      .map(r=>({name:canonName(r.name), from:a.get(keyOf(r.name)), to:r.rank}))
      .map(r=>({...r, gain:r.from-r.to})).filter(r=>r.gain>0)
      .sort((x,y)=>y.gain-x.gain || x.to-y.to).slice(0,10);
    if(climb.length) section("Biggest climbers", tableOf([pName,
      {k:"from",h:startW.name,cls:"num"}, {k:"to",h:endW.name,cls:"num"},
      {k:"gain",h:"Places",cls:"num",render:r=>`<span style="color:var(--ball)">▲ ${r.gain}</span>`, csv:r=>r.gain}
    ], climb), `From the first list of ${season} to the ${live?"latest":"last"}, players ranked in both.`);
  }
  if(season!==firstRankSeason && newcomers.length){
    const best=new Map();
    weeks.forEach(w=>(w.list||[]).forEach(r=>{ const k=keyOf(r.name);
      if(!best.has(k) || r.rank<best.get(k)) best.set(k, r.rank); }));
    const endIx=new Map(); (endW ? endW.list||[] : []).forEach(r=>{ const k=keyOf(r.name); if(!endIx.has(k)) endIx.set(k,r.rank); });
    const rows=newcomers.map(k=>{ const w=debuts.get(k);
      const r=(w.list||[]).find(x=>keyOf(x.name)===k)||{};
      return {name:canonName(r.name||k), country:canonCountry(r.name||k)||r.country||"", debut:w.name,
        best:best.get(k)||"", end:endIx.has(k) ? endIx.get(k) : "NR"}; })
      .sort((x,y)=>(x.best||9999)-(y.best||9999)).slice(0,12);
    section(`Newcomers — ${newcomers.length}`, tableOf([pName, {k:"country",h:"",cls:"ctry"},
      {k:"debut",h:"First ranked",cls:"mono"}, {k:"best",h:`Best in ${season}`,cls:"num"},
      {k:"end",h:live?"Now":"Year-end",cls:"num"}], rows),
      `Players whose first ${disc.toLowerCase()} ranking came in ${season}${newcomers.length>12?"; the twelve who rose highest":""}.`);
  }

  /* players who left the rankings that season, top-100 careers only */
  if(!live){
    const fw=seasonFarewells(season, disc);
    if(fw) section(`Left the rankings \u2014 ${fw.childNodes.length}`, fw,
      `Players whose last ${disc.toLowerCase()} ranking came in ${season}, with a career high in the top 100. `
      + `Open one for a short look at their career; results count the seasons on the site.`);
  }

  /* the awards */
  const aw=AWARDS.find(s=>s.season===season);
  if(aw && aw.awards.length){
    awardsCss();
    const rows=aw.awards.map(a=>({a, award:a.title||a.award}));
    const t=tableOf([{k:"award",h:"Award"},
      {k:"w",h:"Winner",render:r=>awardWinners(r.a, season), csv:r=>r.a.winners.join(" & ")}], rows);
    section("Tennis Tipping Awards", t);
    const go=document.createElement("button"); go.className="btn sm"; go.style.marginTop="10px";
    go.textContent=`${season} awards page →`;
    go.addEventListener("click",()=>{ AWARDS_UI.season=season; openView("awards"); setHash("awards/"+season); renderAwards(); });
    mount.appendChild(go);
  }

  /* every tournament, in calendar order */
  if(cal.length){
    const h2=document.createElement("h3"); h2.className="sec"; h2.textContent="Tournaments";
    mount.appendChild(h2);
    const lab=document.createElement("label"); lab.className="hint ssch";
    const cb=document.createElement("input"); cb.type="checkbox"; cb.checked=SEASON_UI.showCH;
    cb.addEventListener("change",()=>{ SEASON_UI.showCH=cb.checked; renderSeason(); });
    lab.append(cb, document.createTextNode(` Show Challengers (${cal.length-tourN})`));
    mount.appendChild(lab);
    const rows=cal.filter(c=>SEASON_UI.showCH || !c.challenger)
      .slice().sort((a,b)=>String(a.date).localeCompare(String(b.date)) || String(a.code).localeCompare(String(b.code)))
      .map(c=>{ const t=tByEv.get(c.event)||{};
        return {c, code:c.code, date:c.date, name:c.name||c.event, surface:SURFACE_NAME[c.surface]||c.surface||"",
          s:t.sWinner||"", d:t.dWinner||"", manager:mgrName(c.manager),
          has: ix.has.has(c.event+"|"+season+"|Singles") || ix.has.has(c.event+"|"+season+"|Doubles")}; });
    mount.appendChild(tableOf([
      {k:"code",h:"Wk",cls:"mono"},
      {k:"date",h:"Date",cls:"mono"},
      {k:"name",h:"Tournament",render:r=>r.has ? evLink(r.c.event, r.name) : (()=>{ const s=document.createElement("span");
        s.textContent=r.name; return s; })(), csv:r=>r.name},
      {k:"surface",h:"Surface",cls:"dim"},
      {k:"s",h:"Singles",render:r=>r.s ? nameLinks(r.s,"Singles") : document.createTextNode(r.has?"—":""), csv:r=>r.s},
      {k:"d",h:"Doubles",render:r=>r.d ? nameLinks(r.d,"Doubles") : document.createTextNode(r.has?"—":""), csv:r=>r.d},
      {k:"manager",h:"Manager",render:r=>{ if(!r.manager) return document.createTextNode("");
        const b=document.createElement("button"); b.className="linkish"; b.textContent=r.manager;
        b.addEventListener("click",()=>showManager(r.manager)); return b; }, csv:r=>r.manager}
    ], rows));
  }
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
.ssgrid{display:grid;grid-template-columns:repeat(auto-fit,minmax(min(100%,330px),1fr));gap:22px 30px;align-items:start}
.ssgrid .ssh{margin:0 0 4px;font-family:"Barlow Condensed",sans-serif;font-weight:600;font-size:16px;
  text-transform:uppercase;letter-spacing:.03em;color:var(--slate)}
.ssch{display:inline-flex;align-items:center;gap:6px;margin:0 0 8px;cursor:pointer}
.ssbye{border-top:1px solid var(--rule-strong)}
.ssbye details{border-bottom:1px solid var(--rule)}
.ssbye summary{display:grid;grid-template-columns:minmax(0,1.6fr) 44px 52px 92px minmax(0,1.4fr);gap:10px;align-items:center;
  padding:9px 4px 9px 22px;cursor:pointer;list-style:none;position:relative}
.ssbye summary::-webkit-details-marker{display:none}
.ssbye summary::before{content:"▸";position:absolute;left:4px;color:var(--slate);transition:transform .15s}
.ssbye details[open] summary::before{transform:rotate(90deg);color:var(--ball)}
.ssbye summary:hover{background:var(--panel)}
.ssbye summary .linkish{justify-self:start;text-align:left}
.ssbye summary .mono{font-family:"IBM Plex Mono",monospace;text-align:right}
.ssbyebody{padding:4px 12px 14px 22px}
.ssbyebody ul{margin:0 0 10px;padding-left:18px}
.ssbyebody li{margin:0 0 5px;line-height:1.45}
@media (max-width:640px){ .ssbye summary{grid-template-columns:minmax(0,1fr) 40px 48px} .ssbye summary .dim{display:none} }`;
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
    const main=ms.filter(m=>m.stage==="Main");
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
  const list=[...rankCareers(disc).values()]
    .filter(c=>c.last.season===season && c.high<=100)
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
   Three pages under one tab: the state of the game season by season
   (players, newcomers, countries, tournaments, draw sizes), coverage
   (which seasons and tournaments have results on the site, and what is
   still missing), and the rules, with their history, read from
   rules.json. Like awards.json, rules.json is edited by hand and the
   desk never saves it.
   ================================================================== */
const GAME_UI = {page:"state", season:"", showCH:false};
let RULES = null;

async function loadRules(){
  try{
    const r = await fetch("rules.json", {cache:"no-cache"});
    if(!r.ok) return;
    const j = await r.json();
    RULES = {
      note: typeof j.note==="string" ? j.note : "",
      current: (Array.isArray(j.current) ? j.current : [])
        .filter(t=>t && t.topic && Array.isArray(t.items)),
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

function showGame(page, season){
  GAME_UI.page=page||"state";
  if(season!==undefined) GAME_UI.season=season;
  viewOnly("game");
  setHash("game"+(GAME_UI.page==="state" ? "" : "/"+GAME_UI.page));
  renderGame();
}

/* ---------- a small bar chart: one series, one bar a season ---------- */
/* points: [{x, y (number or null for no data), tip}]. Drawn once the card
   is on the page, at the card's own width, so the text stays its size. */
function seasonBars(points, opts){
  const wrap=document.createElement("div"); wrap.className="gbchart";
  const tip=document.createElement("div"); tip.className="gbtip"; tip.hidden=true;
  wrap.appendChild(tip);
  const fmt=opts.fmt||(v=>Number(v).toLocaleString());
  const draw=()=>{
    const W=Math.max(260, wrap.clientWidth||520), H=opts.height||190;
    const m={t:18, r:8, b:24, l:38};
    const pw=W-m.l-m.r, ph=H-m.t-m.b;
    const vals=points.map(p=>p.y).filter(v=>v!=null);
    const maxV=Math.max(1, ...vals);
    const stepRaw=maxV/4, mag=Math.pow(10, Math.floor(Math.log10(stepRaw)));
    const step=[1,2,2.5,5,10].map(k=>k*mag).find(s=>s>=stepRaw)||mag*10;
    const top=Math.ceil(maxV/step)*step;
    const y=v=>m.t+ph-(v/top)*ph;
    const band=pw/points.length, bw=Math.max(3, Math.min(26, band-2));
    const NS=SVGNS, svg=document.createElementNS(NS,"svg");
    svg.setAttribute("viewBox",`0 0 ${W} ${H}`); svg.setAttribute("width",W); svg.setAttribute("height",H);
    svg.setAttribute("role","img"); svg.setAttribute("aria-label", opts.label||"");
    const el=(tag, at, txt)=>{ const e=document.createElementNS(NS,tag);
      Object.entries(at).forEach(([k,v])=>e.setAttribute(k,v)); if(txt!=null) e.textContent=txt; svg.appendChild(e); return e; };
    for(let v=0; v<=top+1e-9; v+=step){
      el("line",{x1:m.l, x2:W-m.r, y1:y(v), y2:y(v), class: v===0 ? "gbbase" : "gbgrid"});
      el("text",{x:m.l-6, y:y(v)+3.5, class:"gbax", "text-anchor":"end"}, fmt(Math.round(v*100)/100));
    }
    const every=Math.max(1, Math.ceil(points.length*34/pw));
    points.forEach((p,i)=>{
      const cx=m.l+band*i+band/2;
      if((points.length-1-i)%every===0)
        el("text",{x:cx, y:H-6, class:"gbax", "text-anchor":"middle"}, p.x);
      if(p.y==null){
        el("text",{x:cx, y:m.t+ph-4, class:"gbnone", "text-anchor":"middle"}, "·");
      } else if(p.y>0){
        const x0=cx-bw/2, y0=y(p.y), r=Math.min(3, bw/2, m.t+ph-y0);
        el("path",{class:"gbbar", d:`M${x0},${m.t+ph}V${y0+r}Q${x0},${y0} ${x0+r},${y0}H${x0+bw-r}Q${x0+bw},${y0} ${x0+bw},${y0+r}V${m.t+ph}Z`});
      }
      if(i===points.length-1 && p.y!=null)
        el("text",{x:cx, y:y(p.y)-5, class:"gbval", "text-anchor":"middle"}, fmt(p.y));
      const hit=el("rect",{x:m.l+band*i, y:m.t, width:band, height:ph, class:"gbhit"});
      const t=document.createElementNS(NS,"title"); t.textContent=p.tip; hit.appendChild(t);
      hit.addEventListener("mouseenter",()=>{
        tip.textContent=p.tip; tip.hidden=false;
        const left=Math.min(Math.max(cx-70, 0), W-150);
        tip.style.left=left+"px"; tip.style.top=(p.y==null ? m.t+ph-30 : Math.max(0, y(p.y)-38))+"px";
      });
      hit.addEventListener("mouseleave",()=>{ tip.hidden=true; });
      if(opts.onClick) hit.addEventListener("click",()=>opts.onClick(p));
    });
    wrap.querySelectorAll("svg").forEach(s=>s.remove());
    wrap.insertBefore(svg, tip);
  };
  requestAnimationFrame(draw);
  return wrap;
}

function gameCard(title, node, note){
  const c=document.createElement("div"); c.className="gbcard";
  const h=document.createElement("h4"); h.textContent=title; c.appendChild(h);
  c.appendChild(node);
  if(note){ const p=document.createElement("p"); p.className="gbnote"; p.textContent=note; c.appendChild(p); }
  return c;
}

/* ---------- figures for every season ---------- */
let GAME_CACHE=null;
function gameSeasons(){
  const key=[MATCHES.length, WEEKS.length, CALENDAR.length, REG.size, ALIAS.size, AWARDS.length].join("|");
  if(GAME_CACHE && GAME_CACHE.key===key) return GAME_CACHE.rows;
  const seasons=seasonList().filter(begun).reverse();
  const newest=seasons[seasons.length-1];
  const ix=tlIndex();
  const debut=seasonDebuts("Singles");
  const firstRank=tourSeasons("Singles").slice(-1)[0];
  const last=new Map();
  tourWeeks("Singles").forEach(w=>(w.list||[]).forEach(r=>last.set(keyOf(r.name), w.season)));
  const newBy={}, leftBy={};
  debut.forEach(w=>{ newBy[w.season]=(newBy[w.season]||0)+1; });
  last.forEach(s=>{ leftBy[s]=(leftBy[s]||0)+1; });
  const matchesBy={};
  MATCHES.forEach(m=>{ if(!m.isBye) matchesBy[m.season]=(matchesBy[m.season]||0)+1; });
  const endOf=tour=>{ const by={}; tourWeeks(tour).forEach(w=>{ by[w.season]=w; }); return by; };
  const endS=endOf("Singles"), endD=endOf("Doubles");
  const weeksBy=tour=>{ const by={}; tourWeeks(tour).forEach(w=>{ by[w.season]=(by[w.season]||0)+1; }); return by; };
  const wS=weeksBy("Singles"), wD=weeksBy("Doubles");
  const today=coverCutoff();
  const special=c=>/final|hopman|wtc|olymp|mixed/i.test(c.name||"");
  const rows=seasons.map(s=>{
    const cal=CALENDAR.filter(c=>String(c.season)===s);
    const tour=cal.filter(c=>!c.challenger), ch=cal.filter(c=>c.challenger);
    const played=c=>!c.date || c.date<=today;
    const has=c=>ix.has.has(c.event+"|"+s+"|Singles") || ix.has.has(c.event+"|"+s+"|Doubles");
    const draws=tour.filter(c=>!special(c) && (c.draw||[])[0]>8).map(c=>c.draw[0]);
    const ew=endS[s], ed=endD[s];
    const uniq=list=>{ const k=new Set(); (list||[]).forEach(r=>k.add(keyOf(r.name))); return k.size; };
    const ctry=new Set(); (ew ? ew.list||[] : []).forEach(r=>{
      const c=canonCountry(r.name)||r.country; if(c && /^[A-Z]{3}$/.test(c)) ctry.add(c); });
    const no1=ew ? (ew.list||[]).filter(r=>r.rank===Math.min(...ew.list.map(x=>x.rank))) : [];
    return {
      season:s, live:s===newest,
      tourN:tour.length, chN:ch.length,
      tourDue:tour.filter(played).length, chDue:ch.filter(played).length,
      tourHas:tour.filter(has).length, chHas:ch.filter(has).length,
      avgDraw: draws.length ? Math.round(draws.reduce((a,b)=>a+b,0)/draws.length) : null,
      ranked: ew ? uniq(ew.list) : null, rankedD: ed ? uniq(ed.list) : null,
      endWeek: ew ? weekLabel(ew) : "", est: !!(ew && ew.est),
      newN: s===firstRank || !ew ? null : (newBy[s]||0),
      leftN: s===newest || !ew ? null : (leftBy[s]||0),
      countries: ew ? ctry.size : null,
      no1: no1.map(r=>canonName(r.name)).join(" & "), no1pts: no1.length ? no1[0].points : null,
      matches: matchesBy[s]||0,
      weeksS: wS[s]||0, weeksD: wD[s]||0,
      awards: (AWARDS.find(a=>a.season===s)||{awards:[]}).awards.length
    };
  });
  GAME_CACHE={key, rows};
  return rows;
}

/* ---------- what is missing ---------- */
/* Tournaments count as played once their week is over: the latest start
   date counted is a week before today. */
function coverCutoff(){
  const d=new Date(); d.setDate(d.getDate()-7);
  return d.toISOString().slice(0,10);
}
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

/* Gaps in a draw after its first round played: a round with fewer than half
   its matches ("SF 0/2"). A first round that's short is usually byes, or a
   smaller draw than the calendar says, so it isn't counted. */
function drawGaps(rounds){
  const sizes=Object.keys(COVER_LAB).map(Number).filter(z=>rounds[COVER_LAB[z]]);
  if(!sizes.length) return [];
  const out=[];
  for(let z=Math.max(...sizes)/2; z>=1; z/=2){
    const v=rounds[COVER_LAB[z]]||0;
    if(v<z/2) out.push(`${COVER_LAB[z]} ${v}/${z}`);
  }
  return out;
}

function missingFor(season, showCH){
  const ix=tlIndex(), rounds=coverRounds();
  const today=coverCutoff();
  const special=c=>/final|hopman|wtc|olymp|mixed/i.test(c.name||"");
  const out=[];
  CALENDAR.forEach(c=>{
    const s=String(c.season);
    if(season && s!==season) return;
    if(c.challenger && !showCH) return;
    if(c.date && c.date>today) return;
    const d=c.draw||[];
    const hasS=ix.has.has(c.event+"|"+s+"|Singles"), hasD=ix.has.has(c.event+"|"+s+"|Doubles");
    const what=[];
    if(!hasS && !hasD) what.push("No results");
    else{
      if(!hasS && d[0]) what.push("No singles results");
      if(!hasD && d[2] && !special(c)) what.push("No doubles results");
      if(!special(c)){
        ["Singles","Doubles"].forEach(disc=>{
          const g=drawGaps(rounds.get(c.event+"|"+s+"|"+disc)||{});
          if(g.length) what.push(`${disc} draw incomplete (${g.join(", ")})`);
        });
      }
    }
    if(what.length) out.push({c, season:s, code:c.code||"", date:c.date||"", name:c.name||c.event,
      level:c.challenger ? "Challenger" : "Tour", what:what.join("; "), has:hasS||hasD});
  });
  return out.sort((a,b)=>b.season.localeCompare(a.season) || a.date.localeCompare(b.date) || a.code.localeCompare(b.code));
}

/* ---------- the page ---------- */
function renderGame(){
  if(!viewOn("v-game")) return;
  const mount=$("gameMount"); if(!mount) return;
  mount.innerHTML="";
  gameCss();
  const h=document.createElement("h3"); h.className="sec"; h.style.marginTop="0";
  h.textContent="The game"; mount.appendChild(h);
  const nav=document.createElement("div"); nav.className="subnav";
  [["state","State of the game"],["coverage","Coverage"],["rules","Rules"],["board","Board & staff"]].forEach(([k,label])=>{
    const b=document.createElement("button"); b.textContent=label;
    b.setAttribute("aria-pressed", String(GAME_UI.page===k));
    b.addEventListener("click",()=>showGame(k));
    nav.appendChild(b);
  });
  mount.appendChild(nav);
  if(GAME_UI.page==="coverage") renderCoverage(mount);
  else if(GAME_UI.page==="rules") renderRules(mount);
  else if(GAME_UI.page==="board") renderBoard(mount);
  else renderGameState(mount);
}

function renderGameState(mount){
  const rows=gameSeasons();
  if(!rows.length){ mount.insertAdjacentHTML("beforeend",`<div class="empty"><strong>Nothing loaded yet</strong></div>`); return; }
  const live=rows.find(r=>r.live);
  const intro=document.createElement("p"); intro.className="hint"; intro.style.marginTop="0";
  intro.textContent=`How the game has grown and changed, season by season. Player counts come from the singles rankings, `
    + `which run without a break from 2007, so they cover seasons whose results aren't on the site. `
    + (live && live.endWeek ? `${live.season} is still going: its figures use the latest list (${live.endWeek}).` : "");
  mount.appendChild(intro);

  const n=v=>v==null ? "—" : Number(v).toLocaleString();
  const grid=document.createElement("div"); grid.className="gbgrid2";
  const card=(title, key, tipf, note, fmt)=>{
    const pts=rows.map(r=>({x:r.season, y:r[key], r, tip:tipf(r)}));
    grid.appendChild(gameCard(title, seasonBars(pts, {label:title, fmt, onClick:p=>showSeason(p.x)}), note));
  };
  card("Players in the singles rankings", "ranked",
    r=>r.ranked==null ? `${r.season}: no ranking list` : `${r.season}: ${n(r.ranked)} players${r.live?" (latest list)":" at year end"}${r.est?" (est.)":""}`,
    "Everyone with an event in the past 52 weeks, on the last list of the season.");
  card("Newcomers", "newN",
    r=>r.newN==null ? `${r.season}: —` : `${r.season}: ${n(r.newN)} players ranked for the first time`,
    "Players ranked for the first time. Not counted for the first season of rankings, when everyone is new.");
  card("Last season in the rankings", "leftN",
    r=>r.leftN==null ? `${r.season}: —` : `${r.season}: ${n(r.leftN)} players last ranked`,
    "Players whose final ranking came that season (not counted for the current season).");
  card("Countries", "countries",
    r=>r.countries==null ? `${r.season}: no ranking list` : `${r.season}: ${n(r.countries)} countries`,
    "Countries of the players on the last singles list of the season.");
  card("Tour events", "tourN", r=>`${r.season}: ${n(r.tourN)} tour events on the calendar`, "Every non-Challenger event on the game's calendar.");
  card("Challenger events", "chN", r=>`${r.season}: ${n(r.chN)} Challenger and Futures events`, "Challengers, Futures and other events off the ATP calendar.");
  card("Average singles draw", "avgDraw",
    r=>r.avgDraw==null ? `${r.season}: —` : `${r.season}: ${r.avgDraw} players on average`,
    "Main-draw size of tour events, leaving out the Finals, team events and the Olympics.");
  card("Points of the no. 1", "no1pts",
    r=>r.no1pts==null ? `${r.season}: —` : `${r.season}: ${r.no1} with ${n(r.no1pts)} points${r.est?" (est.)":""}`,
    "Singles no. 1 on the last list of the season. 2007–2010 are estimates, and the points table has changed over the years.");
  mount.appendChild(grid);
  const tip=document.createElement("p"); tip.className="hint"; tip.textContent="Point at a bar for its figure; click it for that season's page.";
  mount.appendChild(tip);

  const sh=document.createElement("h3"); sh.className="sec"; sh.textContent="Season by season"; mount.appendChild(sh);
  mount.appendChild(tableOf([
    {k:"season",h:"Season",cls:"mono",render:r=>seasonLink(r.season), csv:r=>r.season},
    {k:"ranked",h:"Ranked (S)",cls:"num",render:r=>n(r.ranked), csv:r=>r.ranked},
    {k:"rankedD",h:"Ranked (D)",cls:"num",render:r=>n(r.rankedD), csv:r=>r.rankedD},
    {k:"newN",h:"New",cls:"num",render:r=>n(r.newN), csv:r=>r.newN},
    {k:"leftN",h:"Last ranked",cls:"num",render:r=>n(r.leftN), csv:r=>r.leftN},
    {k:"countries",h:"Countries",cls:"num",render:r=>n(r.countries), csv:r=>r.countries},
    {k:"tourN",h:"Tour events",cls:"num"},
    {k:"chN",h:"Challengers",cls:"num"},
    {k:"avgDraw",h:"Avg draw",cls:"num",render:r=>n(r.avgDraw), csv:r=>r.avgDraw},
    {k:"no1",h:"No. 1 at year end",render:r=>{ const s=document.createElement("span");
      s.textContent=r.no1 ? `${r.no1}${r.live?" (now)":""}` : "—"; return s; }, csv:r=>r.no1},
    {k:"no1pts",h:"Points",cls:"num",render:r=>n(r.no1pts)+(r.est?" est.":""), csv:r=>r.no1pts}
  ], rows.slice().reverse()));
}

function renderCoverage(mount){
  const rows=gameSeasons();
  if(!rows.length) return;
  const n=v=>Number(v||0).toLocaleString();
  const withRes=rows.filter(r=>r.matches), without=rows.filter(r=>!r.matches);
  const tot=k=>rows.reduce((a,r)=>a+(r[k]||0),0);
  const intro=document.createElement("p"); intro.className="hint"; intro.style.marginTop="0";
  intro.textContent="Which seasons and tournaments have results on the site so far, and what is still to be entered.";
  mount.appendChild(intro);

  const grid=document.createElement("div"); grid.className="statgrid";
  [["Seasons with results", `${withRes.length} of ${rows.length}`, without.length ? "none yet: "+without.map(r=>r.season).join(", ") : "every season"],
   ["Matches on the site", n(tot("matches")), `${withRes[0]?withRes[0].season:""}–${withRes.length?withRes[withRes.length-1].season:""}`],
   ["Tour events with results", `${n(tot("tourHas"))} of ${n(tot("tourDue"))}`, `${Math.round(tot("tourHas")/Math.max(1,tot("tourDue"))*100)}% of those played so far`],
   ["Challengers with results", `${n(tot("chHas"))} of ${n(tot("chDue"))}`, `${Math.round(tot("chHas")/Math.max(1,tot("chDue"))*100)}%`],
   ["Ranking lists", n(tot("weeksS")+tot("weeksD")), `${n(tot("weeksS"))} singles, ${n(tot("weeksD"))} doubles`]
  ].forEach(([k,v,note])=>{
    const c=document.createElement("div"); c.className="stat";
    c.innerHTML=`<span class="k">${esc(k)}</span><span class="v">${esc(v)}</span><span class="note">${esc(note)}</span>`;
    grid.appendChild(c);
  });
  mount.appendChild(grid);

  const cg=document.createElement("div"); cg.className="gbgrid2";
  cg.appendChild(gameCard("Matches on the site", seasonBars(rows.map(r=>({x:r.season, y:r.matches||null,
    tip:r.matches ? `${r.season}: ${n(r.matches)} matches` : `${r.season}: no results on the site`})),
    {label:"Matches on the site", onClick:p=>showSeason(p.x)}), "A dot marks a season with no results on the site yet."));
  cg.appendChild(gameCard("Tour events with results (%)", seasonBars(rows.map(r=>({x:r.season,
    y:r.tourDue && r.matches ? Math.round(r.tourHas/r.tourDue*100) : null,
    tip:`${r.season}: ${r.tourHas} of ${r.tourDue} tour events played so far`})),
    {label:"Tour events with results", fmt:v=>v+"%", onClick:p=>showSeason(p.x)}), "Share of the season's tour events, played so far, that have results."));
  mount.appendChild(cg);

  const sh=document.createElement("h3"); sh.className="sec"; sh.textContent="Season by season"; mount.appendChild(sh);
  const bar=(has, due)=>{
    const w=document.createElement("span"); w.className="gbcov";
    const pct=due ? has/due : 0;
    const t=document.createElement("span"); t.className="gbcovt"; t.textContent=due ? `${has} / ${due}` : "—";
    const b=document.createElement("span"); b.className="gbcovb";
    const f=document.createElement("span"); f.style.width=Math.round(pct*100)+"%"; if(pct>=1) f.className="full";
    b.appendChild(f); w.append(t, b); return w;
  };
  mount.appendChild(tableOf([
    {k:"season",h:"Season",cls:"mono",render:r=>seasonLink(r.season), csv:r=>r.season},
    {k:"tourHas",h:"Tour events",render:r=>bar(r.tourHas, r.tourDue), csv:r=>`${r.tourHas}/${r.tourDue}`},
    {k:"chHas",h:"Challengers",render:r=>bar(r.chHas, r.chDue), csv:r=>`${r.chHas}/${r.chDue}`},
    {k:"matches",h:"Matches",cls:"num",render:r=>r.matches ? n(r.matches) : "—", csv:r=>r.matches},
    {k:"weeksS",h:"Singles lists",cls:"num"},
    {k:"weeksD",h:"Doubles lists",cls:"num"},
    {k:"awards",h:"Awards",cls:"num",render:r=>r.awards||"—", csv:r=>r.awards}
  ], rows.slice().reverse()));

  /* what is missing, for a season or for every season with results */
  const mh=document.createElement("h3"); mh.className="sec"; mh.textContent="Missing results"; mount.appendChild(mh);
  const bar2=document.createElement("div"); bar2.className="gbbar2";
  const opts=[["","Seasons with results"]].concat(rows.slice().reverse().map(r=>[r.season, r.season+(r.matches?"":" (no results)")]));
  const pick=selectOf(opts, GAME_UI.season, v=>{ GAME_UI.season=v; renderGame(); });
  pick.setAttribute("aria-label","Season");
  const lab=document.createElement("label"); lab.className="hint gbch";
  const cb=document.createElement("input"); cb.type="checkbox"; cb.checked=GAME_UI.showCH;
  cb.addEventListener("change",()=>{ GAME_UI.showCH=cb.checked; renderGame(); });
  lab.append(cb, document.createTextNode(" Include Challengers"));
  bar2.append(pick, lab); mount.appendChild(bar2);

  const noRes=new Set(without.map(r=>r.season));
  const list=missingFor(GAME_UI.season, GAME_UI.showCH).filter(m=>GAME_UI.season || !noRes.has(m.season));
  if(!GAME_UI.season && without.length){
    const p=document.createElement("p"); p.className="hint";
    p.textContent=`Not listed: ${without.map(r=>r.season).join(", ")}, which have no results at all yet. Pick one above to see its tournaments.`;
    mount.appendChild(p);
  }
  if(!list.length){
    const p=document.createElement("p"); p.className="hint"; p.textContent="Nothing missing here."; mount.appendChild(p);
    return;
  }
  const cnt=document.createElement("p"); cnt.className="hint";
  cnt.textContent=`${list.length} tournament${list.length===1?"":"s"} still to enter.`;
  mount.appendChild(cnt);
  mount.appendChild(tableOf([
    {k:"season",h:"Season",cls:"mono",render:r=>seasonLink(r.season), csv:r=>r.season},
    {k:"code",h:"Wk",cls:"mono"},
    {k:"date",h:"Date",cls:"mono"},
    {k:"name",h:"Tournament",render:r=>{
      if(!r.has){ const s=document.createElement("span"); s.textContent=r.name; return s; }
      const b=document.createElement("button"); b.className="linkish"; b.textContent=r.name;
      b.addEventListener("click",()=>showEvent(r.c.event, r.season)); return b; }, csv:r=>r.name},
    {k:"level",h:"",cls:"dim"},
    {k:"what",h:"Missing"}
  ], list));
}

function renderRules(mount){
  if(!RULES || (!RULES.current.length && !RULES.history.length)){
    const p=document.createElement("p"); p.className="hint"; p.style.marginTop="0";
    p.textContent="The rules and their history aren't on the site yet.";
    mount.appendChild(p); return;
  }
  if(RULES.note){
    const p=document.createElement("p"); p.className="hint"; p.style.marginTop="0"; p.textContent=RULES.note; mount.appendChild(p);
  }
  if(RULES.current.length){
    const h=document.createElement("h3"); h.className="sec"; h.textContent="The rules today"; mount.appendChild(h);
    const g=document.createElement("div"); g.className="gbrules";
    RULES.current.forEach(t=>{
      const d=document.createElement("div"); d.className="gbcard";
      const h4=document.createElement("h4"); h4.textContent=t.topic; d.appendChild(h4);
      const ul=document.createElement("ul");
      t.items.forEach(it=>{ const li=document.createElement("li"); li.textContent=it; ul.appendChild(li); });
      d.appendChild(ul);
      if(t.table) d.appendChild(rulesTable(t.table));
      g.appendChild(d);
    });
    mount.appendChild(g);
  }
  if(RULES.history.length){
    const h=document.createElement("h3"); h.className="sec"; h.textContent="History"; mount.appendChild(h);
    const ol=document.createElement("ol"); ol.className="gbhist";
    RULES.history.forEach(e=>{
      const li=document.createElement("li");
      const when=document.createElement("span"); when.className="gbwhen";
      when.textContent=e.date ? fmtDate(e.date) : (e.season||"");
      const body=document.createElement("div");
      if(e.topic){ const tp=document.createElement("span"); tp.className="gbtopic"; tp.textContent=e.topic; body.appendChild(tp); }
      const tx=document.createElement("p"); tx.textContent=e.text; body.appendChild(tx);
      if(e.table) body.appendChild(rulesTable(e.table));
      li.append(when, body); ol.appendChild(li);
    });
    mount.appendChild(ol);
  }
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
  const names=["January","February","March","April","May","June","July","August","September","October","November","December"];
  return `${+m[3]} ${names[+m[2]-1]} ${m[1]}`;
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

/* a name that opens the player's page, on whichever side they have matches */
/* a name that opens the player's page, on whichever side they have matches;
   a player who has since changed name shows as now, with the name of the time */
function staffName(nm){
  const n=canonName(nm), wrap=document.createElement("span");
  if(!playerMatches(n,"Singles").length && !playerMatches(n,"Doubles").length){
    wrap.textContent=n;
  } else {
    const b=document.createElement("button"); b.className="linkish"; b.textContent=n;
    b.addEventListener("click",()=>showPlayer(n, playerMatches(n,"Singles").length ? "Singles" : "Doubles"));
    wrap.appendChild(b);
  }
  if(rawKey(n)!==rawKey(nm)){ const a=document.createElement("span"); a.className="dim"; a.textContent=" (as "+nm+")"; wrap.appendChild(a); }
  return wrap;
}

function staffCss(){
  if($("staffCss")) return;
  const st=document.createElement("style"); st.id="staffCss";
  st.textContent=`
.sttrack{position:relative;display:block;width:240px;max-width:100%;height:8px;background:var(--rule);border-radius:4px}
.sttrack span{position:absolute;top:0;bottom:0;min-width:3px;background:var(--slate);border-radius:4px}
.sttrack span.now{background:var(--ball)}
.sttrack span.soon{background:transparent;border:1px dashed var(--ball)}
.stnow{display:inline-block;margin-left:7px;font-family:"IBM Plex Mono",monospace;font-size:9.5px;letter-spacing:.1em;
  text-transform:uppercase;color:var(--ball)}
.stnames{display:flex;flex-wrap:wrap;gap:4px 12px;margin-top:6px;font-size:14px}
.stscale{display:flex;justify-content:space-between;width:240px;max-width:100%;font-family:"IBM Plex Mono",monospace;
  font-size:10px;color:var(--slate);font-weight:400;text-transform:none;letter-spacing:0}`;
  document.head.appendChild(st);
}

function renderBoard(mount){
  staffCss();
  if(!STAFF || !STAFF.groups.length){
    const p=document.createElement("p"); p.className="hint"; p.style.marginTop="0";
    p.textContent="The board and staff aren't on the site yet.";
    mount.appendChild(p); return;
  }
  const intro=document.createElement("p"); intro.className="hint"; intro.style.marginTop="0";
  intro.textContent="The people who run Tennis Tipping: the board, the Manager's Thread and the rankings.";
  mount.appendChild(intro);

  /* who holds each role now, and who is about to start */
  const grid=document.createElement("div"); grid.className="gbgrid2";
  STAFF.groups.forEach(g=>{
    const now=g.terms.filter(t=>staffSpan(t).current), soon=g.terms.filter(t=>!staffSpan(t).started);
    const d=document.createElement("div"); d.className="gbcard";
    const h4=document.createElement("h4"); h4.textContent=g.group+" now"; d.appendChild(h4);
    const row=document.createElement("div"); row.className="stnames";
    now.forEach(t=>row.appendChild(staffName(t.name)));
    if(!now.length){ const s=document.createElement("span"); s.className="dim"; s.textContent="—"; row.appendChild(s); }
    d.appendChild(row);
    if(soon.length){
      const p=document.createElement("p"); p.className="gbnote";
      p.append("From "+staffWhen(soon[0].from)+": ");
      soon.forEach((t,i)=>{ if(i) p.append(", "); p.appendChild(staffName(t.name)); });
      d.appendChild(p);
    }
    grid.appendChild(d);
  });
  mount.appendChild(grid);

  /* the timeline scale: the first term to the end of the latest year in the list */
  const spans=STAFF.groups.flatMap(g=>g.terms.map(staffSpan)).filter(s=>s.a!=null);
  const lo=Math.floor(Math.min(...spans.map(s=>s.a))/12)*12;
  const hi=Math.floor(Math.max(...spans.map(s=>s.b), staffNow())/12)*12+12;
  const track=t=>{
    const s=staffSpan(t), tr=document.createElement("span"); tr.className="sttrack";
    const bar=document.createElement("span");
    bar.className=!s.started ? "soon" : s.current ? "now" : "";
    bar.style.left=((s.a-lo)/(hi-lo)*100)+"%";
    bar.style.width=((s.b-s.a+1)/(hi-lo)*100)+"%";
    tr.title=`${staffWhen(t.from)} – ${staffWhen(t.to)}`;
    tr.appendChild(bar); return tr;
  };

  STAFF.groups.forEach(g=>{
    const h=document.createElement("h3"); h.className="sec"; h.textContent=g.group; mount.appendChild(h);
    const rows=g.terms.map(t=>({...t, len:staffLength(t)}));
    const tbl=tableOf([
      {k:"name",h:"Name",render:r=>{
        const w=document.createElement("span"); w.appendChild(staffName(r.name));
        if(staffSpan(r).current){ const n=document.createElement("span"); n.className="stnow"; n.textContent="now"; w.appendChild(n); }
        return w; }},
      {k:"from",h:"From",render:r=>esc(staffWhen(r.from))},
      {k:"to",h:"To",render:r=>esc(staffWhen(r.to))},
      {k:"len",h:"Length",cls:"mono"},
      {k:"bar",h:`${2000+lo/12} – ${2000+hi/12-1}`,render:r=>track(r)}
    ], rows);
    mount.appendChild(tbl);
  });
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
.gbchart svg{display:block;max-width:100%;height:auto;overflow:visible}
.gbgrid{stroke:var(--rule);stroke-width:1}
.gbbase{stroke:var(--rule-strong);stroke-width:1}
.gbax{fill:var(--slate);font-family:"IBM Plex Mono",monospace;font-size:10px}
.gbval{fill:var(--line);font-family:"IBM Plex Mono",monospace;font-size:11px;font-weight:600}
.gbnone{fill:var(--slate);font-size:16px}
.gbbar{fill:var(--ball)}
.gbhit{fill:transparent;cursor:pointer}
.gbhit:hover{fill:rgba(232,239,234,.06)}
.gbtip{position:absolute;pointer-events:none;background:var(--court);border:1px solid var(--rule-strong);
  color:var(--line);font-size:12px;padding:5px 8px;white-space:nowrap;z-index:5}
.gbcov{display:inline-flex;align-items:center;gap:10px;min-width:170px}
.gbcovt{font-family:"IBM Plex Mono",monospace;font-size:12.5px;min-width:72px;text-align:right}
.gbcovb{display:inline-block;width:90px;height:6px;background:var(--rule);border-radius:3px;overflow:hidden}
.gbcovb span{display:block;height:100%;background:var(--slate);border-radius:3px}
.gbcovb span.full{background:var(--ball)}
.gbbar2{display:flex;flex-wrap:wrap;align-items:center;gap:10px 18px;margin-bottom:6px}
.gbbar2 select{width:auto;background:var(--panel);color:var(--line);border:1px solid var(--rule-strong);
  padding:5px 8px;font-family:"IBM Plex Mono",monospace;font-size:13px}
.gbch{display:inline-flex;align-items:center;gap:6px;margin:0;cursor:pointer}
.gbrules{display:grid;grid-template-columns:repeat(auto-fit,minmax(min(100%,380px),1fr));gap:18px}
.gbrules ul{margin:0;padding-left:18px}
.gbrules li{margin:0 0 6px;line-height:1.45}
.gbhist{list-style:none;margin:0;padding:0;border-left:2px solid var(--rule-strong)}
.gbhist li{display:grid;grid-template-columns:150px 1fr;gap:4px 18px;padding:10px 0 10px 16px;border-bottom:1px solid var(--rule)}
.gbhist p{margin:2px 0 0}
.gbwhen{font-family:"IBM Plex Mono",monospace;font-size:12.5px;color:var(--slate);padding-top:2px}
.gbtopic{font-family:"IBM Plex Mono",monospace;font-size:10px;letter-spacing:.12em;text-transform:uppercase;color:var(--ball)}
@media (max-width:600px){ .gbhist li{grid-template-columns:1fr} }`;
  document.head.appendChild(st);
}

/* ==================================================================
   RECORDS
   The arguments people actually have in the threads. Three pages:
   singles, doubles (each player, and each team) and the two together.
   Every figure comes from one pass over the matches in playing order,
   and the result is kept until the data changes.
   ================================================================== */
const REC_UI = {tab:"Singles", level:"all", open:new Set()};
let REC_CACHE = null;
function invalidateRecords(){ REC_CACHE=null; }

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
const recName = (a,b) => String(a.name).toLowerCase().localeCompare(String(b.name).toLowerCase());

/* Everything the three pages share: which seasons are loaded, what each
   tournament is, and the matches of each discipline in playing order. */
/* level "all" counts every match; "atp" only tour-level events (everything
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
  return {yrs, years:sorted, maxYr:sorted.length?sorted[sorted.length-1]:null, gap, flagsOf, tierOf, tourLevel, rankOf, order, level:level||"all"};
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

  for(const m of ctx.order(disc)){
    const yr=parseInt(m.season,10);
    const main=m.stage==="Main", team=isTeamEvent(m.event);
    const eid=m.event+"|"+m.season;
    const tf=main && titleFinal(m);
    const tier=tf ? ctx.tierOf(m) : "";
    const surf=tf ? surfaceOf(m) : "";
    const slam=REC_SLAMS[m.event];
    const rr=team || ctx.flagsOf(eid).rr;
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
      } else if(!rr){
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
  return {units:[...U.values()], byKey:U, pairs:[...P.values()], upsets, rankedTitles, mode, disc};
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
  const made={};
  const get=(name, disc, mode)=>made[name] || (made[name]=recBuild(ctx, disc, mode));
  return (REC_CACHE.levels[level]={key, ctx,
    solo:()=>get("solo","Singles","solo"),
    team:()=>get("team","Doubles","team"),
    member:()=>get("member","Doubles","member"),
    rank:tour=>made["rank"+tour] || (made["rank"+tour]=tourWeeks(tour).length>1 ? recordRows(tour) : null)});
}

/* ---------------- the tables ---------------- */
/* Every table for one set of players or teams. Rows are sorted and cut to the
   top 25; the card shows ten and opens to the rest. */
function recTables(D, ctx, suffix){
  const mode=D.mode, disc=D.disc, U=D.units;
  const sfx=suffix||"";
  const who = mode==="team"
    ? {k:"name",h:"Team",render:r=>nameLinks(r.name,"Doubles"),csv:r=>r.name}
    : {k:"name",h:"Player",render:r=>nameLinks(r.name,disc),csv:r=>r.name};
  const num=(k,h)=>({k,h,cls:"num"});
  const mono=(k,h)=>({k,h,cls:"mono"});
  const evCol={k:"event",h:"Tournament",render:r=>{
    const b=document.createElement("button"); b.className="linkish"; b.textContent=r.event;
    b.addEventListener("click",()=>showEvent(r.event, r.evSeason||"")); return b;}, csv:r=>r.event};
  const top=(rows, cmp, n)=>rows.slice().sort((a,b)=>cmp(a,b) || recName(a,b)).slice(0, n||25);
  const T={};
  const noun = mode==="team" ? "team" : "player";

  /* ---- titles ---- */
  const champs=U.filter(u=>u.titles>0);
  T.titles={title:"Most titles"+sfx, by:["titles"],
    cols:[who, num("titles","Titles"), num("lost","Runner-up")]
      .concat(mode==="member" ? [num("mates","Won with")] : [])
      .concat([mono("first","First"), {k:"latest",h:"Latest"}]),
    hint: mode==="member" ? "Won with: how many different partners the titles came with." : "",
    rows:top(champs.map(u=>({name:u.name, titles:u.titles, lost:u.finals-u.titles,
      mates:[...u.partners.values()].filter(p=>p.titles>0).length,
      first:u.firstTitle.season, latest:recEv(u.lastTitle)})), (a,b)=>b.titles-a.titles || a.lost-b.lost)};

  T.big={title:"Biggest titles"+sfx, by:["total","gs"],
    hint:"Grand Slams, the year-end Finals and the Masters events.",
    cols:[who, num("total","Total"), num("gs","Grand Slams"), num("yef","Finals"), num("ms","Masters")],
    rows:top(U.filter(u=>u.gs+u.yef+u.ms>0).map(u=>({name:u.name, total:u.gs+u.yef+u.ms, gs:u.gs, yef:u.yef, ms:u.ms})),
      (a,b)=>b.total-a.total || b.gs-a.gs || b.yef-a.yef)};

  T.slams={title:"Grand Slam titles"+sfx, by:["gs"],
    cols:[who, num("gs","Titles"), num("ao","Australian Open"), num("rg","Roland Garros"),
      num("wim","Wimbledon"), num("uso","U.S. Open")],
    rows:top(U.filter(u=>u.gs>0).map(u=>({name:u.name, gs:u.gs, ao:u.ao, rg:u.rg, wim:u.wim, uso:u.uso})),
      (a,b)=>b.gs-a.gs)};

  T.finals={title:"Most finals"+sfx, by:["finals"],
    cols:[who, num("finals","Finals"), num("titles","Won"), num("lost","Lost"), num("rate","Won %")],
    rows:top(U.filter(u=>u.finals>0).map(u=>({name:u.name, finals:u.finals, titles:u.titles,
      lost:u.finals-u.titles, rate:recPct(u.titles, u.finals-u.titles)})), (a,b)=>b.finals-a.finals || b.titles-a.titles)};

  T.noTitle={title:"Most finals without a title"+sfx, by:["finals"],
    cols:[who, num("finals","Finals"), mono("span","Seasons")],
    rows:top(U.filter(u=>u.finals>0 && !u.titles).map(u=>{
      const ss=[...u.seasons.values()].filter(s=>s.finals).map(s=>s.season).sort();
      return {name:u.name, finals:u.finals, span:recSpan(ss[0], ss[ss.length-1])}; }),
      (a,b)=>b.finals-a.finals).filter(r=>r.finals>1)};

  const atOne=[];
  champs.forEach(u=>u.evTitles.forEach(et=>{ if(et.n>1) atOne.push({name:u.name, event:et.event, n:et.n,
    evSeason:et.seasons[et.seasons.length-1], when:et.seasons.join(", ")}); }));
  T.atOne={title:"Most titles at one tournament"+sfx, by:["n"],
    cols:[who, evCol, num("n","Titles"), mono("when","Seasons")],
    rows:top(atOne, (a,b)=>b.n-a.n)};

  T.different={title:"Most different tournaments won"+sfx, by:["n"],
    cols:[who, num("n","Tournaments"), num("titles","Titles")],
    rows:top(champs.map(u=>({name:u.name, n:u.evTitles.size, titles:u.titles})), (a,b)=>b.n-a.n || b.titles-a.titles)};

  /* titles from qualifying, or as a lucky loser */
  const tagNote="Qualifier and lucky-loser tags are on the site for 2007\u20132010 and 2024\u20132026 only.";
  const tagged=(key)=>top(U.filter(u=>u[key].length).map(u=>({name:u.name, n:u[key].length,
    list:u[key].slice(-3).reverse().map(recEv).join(", ")+(u[key].length>3?"\u2026":"")})), (a,b)=>b.n-a.n);
  T.qTitles={title:"Most titles as a qualifier"+sfx, by:["n"], hint:tagNote,
    cols:[who, num("n","Titles"), {k:"list",h:"Most recent"}], rows:tagged("qTitles")};
  T.llTitles={title:"Titles as a lucky loser"+sfx, by:["n"], hint:tagNote,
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
  T.surface={title:"Most titles on each surface"+sfx, norank:true, fixed:true,
    cols:[{k:"pos",h:"#",cls:"num rk"}].concat(SURFACES.map(cell)), rows:surfRows};

  /* ---- matches ---- */
  T.wins={title:"Most match wins"+sfx, by:["w"],
    cols:[who, num("w","Won"), num("l","Lost"), num("rate","Win rate")],
    rows:top(U.filter(u=>u.w>0).map(u=>({name:u.name, w:u.w, l:u.l, rate:recPct(u.w,u.l)})), (a,b)=>b.w-a.w || a.l-b.l)};

  /* For a pair the question is how often they have played together, so every
     match counts, qualifying included; for a player it is the main draw. */
  const all = mode==="team";
  T.played={title: all ? "Most matches together" : "Most matches played"+sfx, by:["n"],
    hint: all ? "Every match as a pair, qualifying included." : "",
    cols:[who, num("n","Played"), num("w","Won"), num("l","Lost"), num("rate","Win rate")]
      .concat(all ? [mono("span","Seasons")] : []),
    rows:top(U.map(u=>{
      const ss=[...u.seasons.keys()].sort(), w=all?u.aw:u.w, l=all?u.al:u.l;
      return {name:u.name, n:w+l, w, l, rate:recPct(w,l), span:recSpan(ss[0], ss[ss.length-1])}; }).filter(r=>r.n>0),
      (a,b)=>b.n-a.n || b.w-a.w)};

  const minRate = mode==="team" ? 40 : 100;
  T.rate={title:"Best win rate"+sfx, by:["rate"], hint:`At least ${minRate} main-draw matches.`,
    cols:[who, num("rate","Win rate"), num("w","Won"), num("l","Lost")],
    rows:top(U.filter(u=>u.w+u.l>=minRate).map(u=>({name:u.name, p:u.w/(u.w+u.l), rate:recPct(u.w,u.l), w:u.w, l:u.l})),
      (a,b)=>b.p-a.p || b.w-a.w)};

  T.events={title: mode==="team" ? "Longest partnerships" : "Most tournaments played"+sfx,
    by: mode==="team" ? ["seasons"] : ["n"],
    hint: mode==="team" ? "Seasons in which the pair played at least one match together." : "Qualifying counts as playing the tournament.",
    cols: mode==="team"
      ? [who, num("seasons","Seasons"), mono("span","From–to"), num("n","Tournaments")]
      : [who, num("n","Tournaments"), num("seasons","Seasons"), mono("span","From–to")],
    rows:top(U.map(u=>{ const ss=[...u.seasons.keys()].sort();
      return {name:u.name, n:u.events.size, seasons:ss.length, span:recSpan(ss[0], ss[ss.length-1])}; }),
      mode==="team" ? (a,b)=>b.seasons-a.seasons || b.n-a.n : (a,b)=>b.n-a.n || b.seasons-a.seasons)};

  T.slamWins={title:"Most Grand Slam match wins"+sfx, by:["w"],
    cols:[who, num("w","Won"), num("l","Lost"), num("gs","Titles")],
    rows:top(U.filter(u=>u.gsW>0).map(u=>({name:u.name, w:u.gsW, l:u.gsL, gs:u.gs})), (a,b)=>b.w-a.w || a.l-b.l)};

  T.qualified={title:"Most times qualified"+sfx, by:["q"],
    hint:"Came through qualifying into the main draw.",
    cols:[who, num("q","Qualified"), num("qw","Q won"), num("ql","Q lost")],
    rows:top(U.filter(u=>u.qualified>0).map(u=>({name:u.name, q:u.qualified, qw:u.qw, ql:u.ql})),
      (a,b)=>b.q-a.q || b.qw-a.qw)};

  /* ---- seasons ---- */
  const seasons=[];
  U.forEach(u=>u.seasons.forEach(s=>seasons.push({name:u.name, season:s.season, w:s.w, l:s.l,
    titles:s.titles, lost:s.finals-s.titles, finals:s.finals, rate:recPct(s.w,s.l), p:(s.w+s.l)?s.w/(s.w+s.l):0})));
  T.seasonTitles={title:"Most titles in a season"+sfx, by:["titles"],
    cols:[who, mono("season","Season"), num("titles","Titles"), num("lost","Runner-up"), num("w","Won"), num("l","Lost")],
    rows:top(seasons.filter(s=>s.titles>0), (a,b)=>b.titles-a.titles || a.lost-b.lost || b.w-a.w)};
  T.seasonWins={title:"Most wins in a season"+sfx, by:["w"],
    cols:[who, mono("season","Season"), num("w","Won"), num("l","Lost"), num("rate","Win rate"), num("titles","Titles")],
    rows:top(seasons.filter(s=>s.w>0), (a,b)=>b.w-a.w || a.l-b.l)};
  const minSeason = mode==="team" ? 20 : 40;
  T.seasonRate={title:"Best win rate in a season"+sfx, by:["rate"], hint:`At least ${minSeason} main-draw matches in the season.`,
    cols:[who, mono("season","Season"), num("rate","Win rate"), num("w","Won"), num("l","Lost")],
    rows:top(seasons.filter(s=>s.w+s.l>=minSeason), (a,b)=>b.p-a.p || b.w-a.w)};

  T.titleSeasons={title:"Most seasons with a title"+sfx, by:["n"],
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
  T.runs={title:"Longest winning runs"+sfx, by:["n"],
    hint:"Matches won in a row, qualifying included. A run still going is marked.",
    cols:[who, num("n","Wins"), {k:"span",h:"From — to"}],
    rows:top(U.filter(u=>u.best && u.best.n>1).map(u=>({name:u.name, n:u.best.n,
      span:runSpan(u.best.from, u.best.to)
        + (u.best.to===u.lastM && u.lastYr===ctx.maxYr ? " · still going" : "")})), (a,b)=>b.n-a.n)};

  T.losing={title:"Longest losing runs"+sfx, by:["n"],
    hint:"Matches lost in a row, qualifying included. A run still going is marked.",
    cols:[who, num("n","Losses"), {k:"span",h:"From \u2014 to"}],
    rows:top(U.filter(u=>u.worst && u.worst.n>4).map(u=>({name:u.name, n:u.worst.n,
      span:runSpan(u.worst.from, u.worst.to)
        + (u.worst.to===u.lastM && u.lastYr===ctx.maxYr ? " \u00b7 still going" : "")})), (a,b)=>b.n-a.n)};

  const seq=(test)=>U.map(u=>{ const b=recRun(ctx, u.entries, test);
    return b && b.n>2 ? {name:u.name, n:b.n, span:runSpan(b.from, b.to)} : null; }).filter(Boolean);
  T.consTitles={title:"Most titles in a row"+sfx, by:["n"],
    hint:`Consecutive tournaments the ${noun} entered and won.`,
    cols:[who, num("n","Titles"), {k:"span",h:"From — to"}],
    rows:top(seq(e=>e.title), (a,b)=>b.n-a.n)};
  T.consFinals={title:"Most finals in a row"+sfx, by:["n"],
    hint:`Consecutive tournaments in which the ${noun} reached the final.`,
    cols:[who, num("n","Finals"), {k:"span",h:"From — to"}],
    rows:top(seq(e=>e.final), (a,b)=>b.n-a.n)};
  T.finalsRun={title:"Most finals won in a row"+sfx, by:["n"],
    hint:"Counting finals only, however many tournaments came between them.",
    cols:[who, num("n","Finals won"), {k:"span",h:"From — to"}],
    rows:top(U.map(u=>{ const b=recRun(ctx, u.entries.filter(e=>e.final), e=>e.title);
      return b && b.n>2 ? {name:u.name, n:b.n, span:runSpan(b.from, b.to)} : null; }).filter(Boolean), (a,b)=>b.n-a.n)};

  const evRuns=[];
  U.forEach(u=>u.evRun.forEach((er,event)=>{ if(er.best>=8) evRuns.push({name:u.name, event, evSeason:er.bTo,
    n:er.best, span:recSpan(er.bFrom, er.bTo)}); }));
  T.evRuns={title:"Longest winning runs at one tournament"+sfx, by:["n"],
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
        .map(x=>({name:x.w, wr:x.wr, beat:x.l, lr:x.lr, event:x.m.event, evSeason:x.m.season, season:x.m.season, round:x.m.round}))};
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
      b.addEventListener("click",()=>{ H2H_UI.a=r.a; H2H_UI.b=r.b; H2H_UI.disc=disc; H2H_UI.sub="pair";
        renderH2H(); openView("h2h"); setHash(`h2h/${enc(r.a)}/${enc(r.b)}`); });
      return b; }, csv:r=>r.rec};
    /* the one in front is named first */
    const row=p=>{ const lead=p.aw>=p.bw;
      return {a:nm(lead?p.a:p.b), b:nm(lead?p.b:p.a), name:nm(lead?p.a:p.b), n:p.n,
        hi:Math.max(p.aw,p.bw), lo:Math.min(p.aw,p.bw),
        rec:`${Math.max(p.aw,p.bw)}–${Math.min(p.aw,p.bw)}`, finals:p.finals, span:recSpan(p.first,p.last)}; };
    T.rivals={title: mode==="team" ? "Most-played team rivalries" : "Most-played rivalries", by:["n"],
      hint:"Every meeting, qualifying included. The one in front is named first; the score opens the head to head.",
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
.recjump{display:flex;flex-wrap:wrap;gap:6px 16px;margin:0 0 4px;font-family:"IBM Plex Mono",monospace;
  font-size:10px;letter-spacing:.1em;text-transform:uppercase}
.recjump span{color:var(--slate)}
.recjump button{background:none;border:0;padding:0;font:inherit;letter-spacing:inherit;text-transform:inherit;
  color:var(--line);cursor:pointer;border-bottom:1px solid rgba(221,240,75,.35)}
.recjump button:hover{color:var(--ball);border-bottom-color:var(--ball)}
h3.sec.recsec{margin:34px 0 14px;padding-top:14px;border-top:2px solid var(--rule-strong);scroll-margin-top:10px}
.recgrid{display:grid;grid-template-columns:repeat(auto-fit,minmax(min(100%,480px),1fr));gap:26px 34px;align-items:start}
.reccard{min-width:0}
.reccard .rh{display:flex;align-items:baseline;gap:12px;padding-bottom:5px;border-bottom:1px solid var(--rule-strong)}
.reccard h4{flex:1;margin:0;font-family:"Barlow Condensed",sans-serif;font-weight:600;font-size:17px;
  text-transform:uppercase;letter-spacing:.03em}
.reccard .rh button{background:none;border:0;padding:0;cursor:pointer;font-family:"IBM Plex Mono",monospace;
  font-size:9.5px;letter-spacing:.1em;text-transform:uppercase;color:var(--slate);white-space:nowrap}
.reccard .rh button:hover{color:var(--ball)}
.reccard .rnote{font-size:12px;color:var(--slate);margin:6px 0 0}
.reccard table{font-size:13px}
.reccard thead th{position:static;padding:8px 8px 6px;background:transparent}
.reccard tbody td{padding:6px 8px}
.reccard td.rk,.reccard th:first-child{width:30px}
.reccard td.rk{color:var(--slate);text-align:right}
.reccard tr.rec1 td.rv,.reccard tr.rec1 td.rv .linkish{color:var(--ball);font-weight:600}
.reccard tr.rec1 td.rk{color:var(--ball)}
.recn{font-family:"IBM Plex Mono",monospace;font-size:11px;color:var(--slate);margin-left:7px}
`;
  document.head.appendChild(st);
}

/* A card: the title, a top ten that opens to twenty-five, and a CSV. Rows
   level on the figure being ranked share a place. */
function recCard(grid, spec, file){
  if(!spec || !spec.rows.length) return;
  const card=document.createElement("div"); card.className="reccard";
  const head=document.createElement("div"); head.className="rh";
  const h=document.createElement("h4"); h.textContent=spec.title; head.appendChild(h);
  card.appendChild(head);
  if(spec.hint){ const p=document.createElement("p"); p.className="rnote"; p.textContent=spec.hint; card.appendChild(p); }

  let rows=spec.rows, cols=spec.cols;
  if(!spec.norank){
    const by=spec.by||[];
    let rank=0;
    rows=rows.map((r,i)=>{
      const prev=spec.rows[i-1];
      if(!prev || by.some(k=>prev[k]!==r[k])) rank=i+1;
      return {...r, _rk:rank};
    });
    /* only the figure being ranked is picked out on the leader's row */
    const hl=spec.hl||by;
    cols=[{k:"_rk",h:"#",cls:"num rk"}].concat(cols.map(c=>hl.includes(c.k) ? {...c, cls:(c.cls?c.cls+" ":"")+"rv"} : c));
  }
  const id=REC_UI.tab+"|"+REC_UI.level+"|"+spec.title;
  const body=document.createElement("div");
  const draw=()=>{
    body.innerHTML="";
    const open=spec.fixed || REC_UI.open.has(id);
    const shown=open ? rows : rows.slice(0,10);
    const t=tableOf(cols, shown);
    if(!spec.norank) [...t.querySelectorAll("tbody tr")].forEach((tr,i)=>{ if(shown[i]._rk===1) tr.classList.add("rec1"); });
    body.appendChild(t);
  };
  if(!spec.fixed && rows.length>10){
    const more=document.createElement("button");
    const label=()=>{ more.textContent=REC_UI.open.has(id) ? "Top 10" : `Top ${rows.length}`; };
    label();
    more.addEventListener("click",()=>{ REC_UI.open.has(id) ? REC_UI.open.delete(id) : REC_UI.open.add(id); label(); draw(); });
    head.appendChild(more);
  }
  const csv=document.createElement("button"); csv.textContent="CSV";
  csv.title="Download this table";
  csv.addEventListener("click",()=>downloadCsv(cols.map(c=>c.k==="_rk"?{...c,h:"Rank"}:c), rows, file+".csv"));
  head.appendChild(csv);
  head.appendChild(mtfButton(()=>{
    const n=spec.fixed || REC_UI.open.has(id) ? rows.length : Math.min(10, rows.length);
    const which={ch:", Challengers", atp:", ATP events"}[REC_UI.level]||"";
    return mtfTable(`${spec.title} (${REC_UI.tab==="Both"?"singles & doubles":REC_UI.tab.toLowerCase()}${which})`, cols, rows.slice(0,n),
      siteLink("records/"+REC_UI.tab+(REC_UI.level!=="all"?"/"+REC_UI.level:"")));
  }, "Copy for MTF", ""));
  draw();
  card.appendChild(body);
  grid.appendChild(card);
}

/* The leader of a table as a headline figure, with a note of any tie. */
function recStat(label, spec, valueKey, noteOf){
  if(!spec || !spec.rows.length) return null;
  const r=spec.rows[0];
  const tied=spec.rows.filter(x=>x[valueKey]===r[valueKey]).length-1;
  const note=(noteOf ? noteOf(r) : r.name) + (tied>0 ? ` and ${tied} other${tied===1?"":"s"}` : "");
  return [label, String(r[valueKey]), note];
}

function renderRecords(){
  if(!viewOn("v-records")) return;
  const mount=$("recordsMount"); if(!mount) return;
  mount.innerHTML="";
  if(!MATCHES.length){
    mount.innerHTML=`<div class="empty"><strong>No matches loaded</strong></div>`;
    return;
  }
  recCss();
  const R=recData(), ctx=R.ctx;

  const nav=document.createElement("div"); nav.className="subnav"; nav.style.marginTop="0";
  [["Singles","Singles"],["Doubles","Doubles"],["Both","Singles & doubles"]].forEach(([k,label])=>{
    const b=document.createElement("button"); b.textContent=label;
    b.setAttribute("aria-pressed", String(REC_UI.tab===k));
    b.addEventListener("click",()=>{ REC_UI.tab=k; setHash("records/"+k+(REC_UI.level!=="all"?"/"+REC_UI.level:"")); renderRecords(); });
    nav.appendChild(b);
  });
  mount.appendChild(nav);
  const chView = REC_UI.level==="ch", atpView = REC_UI.level==="atp";
  const lv=document.createElement("div"); lv.className="controls"; lv.style.margin="0 0 12px";
  lv.appendChild(field("Events", selectOf([["all","All matches"],["atp","ATP (tour level)"],["ch","Challengers (Futures included)"]], REC_UI.level,
    v=>{ REC_UI.level=v; setHash("records/"+REC_UI.tab+(v!=="all"?"/"+v:"")); renderRecords(); })));
  mount.appendChild(lv);

  /* which seasons the records cover, as ranges */
  const ranges=[]; let a=null, prev=null;
  ctx.years.forEach(y=>{
    if(prev!==null && y===prev+1){ prev=y; return; }
    if(a!==null) ranges.push(recSpan(a,prev));
    a=y; prev=y;
  });
  if(a!==null) ranges.push(recSpan(a,prev));
  const lede=document.createElement("p"); lede.className="lede";
  lede.textContent=`Records from the seasons with results on the site: ${ranges.join(" and ")}. `
    + (atpView
      ? "Tour-level events only: Grand Slams, Masters, the year-end Finals and the rest of the ATP calendar. "
        + "Challengers, Futures, the team events (Hopman Cup, WTC Dusseldorf, ATP Cup) and the Australian Open Mixed exhibition are left out. "
        + "Wins and losses are main-draw matches; winning runs count every tour-level match, qualifying included."
      : chView
      ? "Challenger events only: Challengers, Futures and ITF events, and the Challenger and NextGen Finals. "
        + "Wins and losses are main-draw matches; winning runs count every Challenger match, qualifying included."
      : "Wins and losses are main-draw matches, as on the Players tab; winning runs count every match. "
        + "The Hopman Cup, WTC Dusseldorf and ATP Cup are team titles, so they are not counted as singles or doubles titles here, "
        + "and the Australian Open Mixed was an exhibition, so it has no titles.");
  mount.appendChild(lede);

  const jump=document.createElement("div"); jump.className="recjump";
  const jl=document.createElement("span"); jl.textContent="Jump to"; jump.appendChild(jl);
  const statgrid=document.createElement("div"); statgrid.className="statgrid"; statgrid.style.marginTop="16px";
  mount.appendChild(jump);
  mount.appendChild(statgrid);
  const stats=list=>list.filter(Boolean).forEach(([k,v,note])=>{
    const c=document.createElement("div"); c.className="stat";
    c.innerHTML=`<span class="k">${esc(k)}</span><span class="v">${esc(v)}</span><span class="note">${esc(note||"")}</span>`;
    statgrid.appendChild(c);
  });
  const slug=s=>s.toLowerCase().replace(/[^a-z0-9]+/g,"-").replace(/^-|-$/g,"");
  const section=(title, specs)=>{
    specs=specs.filter(s=>s && s.rows.length);
    if(!specs.length) return;
    const h=document.createElement("h3"); h.className="sec recsec"; h.textContent=title;
    mount.appendChild(h);
    const jb=document.createElement("button"); jb.textContent=title;
    jb.addEventListener("click",()=>h.scrollIntoView({behavior:"smooth", block:"start"}));
    jump.appendChild(jb);
    const grid=document.createElement("div"); grid.className="recgrid";
    specs.forEach(s=>recCard(grid, s, slug(REC_UI.tab+(chView?" challenger":atpView?" atp":"")+" "+s.title)));
    mount.appendChild(grid);
  };

  /* weeks at no. 1 and in the top ten, from the ranking lists */
  const rankSpecs=(tour)=>{
    if(chView || atpView) return [];   // the ranking lists cover every event, so they show under All matches only
    const rr=R.rank(tour);
    if(!rr || !rr.one.length) return [];
    const who={k:"name",h:"Player",render:r=>nameLinks(r.name,tour),csv:r=>r.name};
    const num=(k,h)=>({k,h,cls:"num"});
    const est=tourWeeks(tour).some(w=>w.est) ? " Weeks from 2007 to 2010 (and February 2006) come from the estimated rankings." : "";
    return [
      {title:`Most weeks at no. 1`, by:["weeks"],
        hint:"Calendar weeks. More on the "+tour+" Rankings tab."+est,
        cols:[who, num("weeks","Weeks"), num("reigns","Reigns"), num("longest","Longest reign"), num("yearEnd","Year-end no. 1")],
        rows:rr.one.slice(0,25).map(r=>({...r, name:r.player}))},
      {title:`Most weeks in the top 10`, by:["weeks"],
        hint:"Longest run: unbroken weeks in the top 10.",
        cols:[who, num("weeks","Weeks"), num("streak","Longest run"), num("atNo1","At no. 1")],
        rows:rr.ten.slice(0,25).map(r=>({...r, name:r.player}))}
    ];
  };

  if(REC_UI.tab==="Singles"){
    const D=R.solo(), T=recTables(D, ctx, "");
    const rk=rankSpecs("Singles");
    /* titles by country: the champion's country as the site has it */
    const byC=new Map();
    D.units.forEach(u=>{
      if(!u.titles) return;
      const c=canonCountry(u.name)||"—";
      if(!byC.has(c)) byC.set(c,{country:c, titles:0, players:[]});
      const e=byC.get(c); e.titles+=u.titles; e.players.push(u);
    });
    const countries={title:"Titles by country", by:["titles"],
      cols:[{k:"country",h:"Country",cls:"ctry"}, {k:"titles",h:"Titles",cls:"num"},
        {k:"n",h:"Champions",cls:"num"},
        {k:"name",h:"Most titles",render:r=>{ const w=nameLinks(r.name,"Singles");
          const n=document.createElement("span"); n.className="recn"; n.textContent=r.best; w.appendChild(n); return w; },
          csv:r=>`${r.name} (${r.best})`}],
      rows:[...byC.values()].filter(e=>e.country!=="—").map(e=>{
        const top=e.players.slice().sort((x,y)=>y.titles-x.titles || recName(x,y))[0];
        return {country:e.country, titles:e.titles, n:e.players.length, name:top.name, best:top.titles}; })
        .sort((x,y)=>y.titles-x.titles || x.country.localeCompare(y.country)).slice(0,25)};

    stats([
      recStat("Most titles", T.titles, "titles"),
      recStat("Most Grand Slams", T.slams, "gs"),
      recStat("Most match wins", T.wins, "w"),
      recStat("Longest winning run", T.runs, "n"),
      recStat("Most titles in a season", T.seasonTitles, "titles", r=>`${r.name}, ${r.season}`),
      rk.length ? recStat("Most weeks at no. 1", rk[0], "weeks") : null
    ]);
    section("Titles", [T.titles, T.big, T.slams, T.finals, T.atOne, T.different, T.surface, countries, T.qTitles, T.llTitles, T.noTitle]);
    section("Matches", [T.wins, T.played, T.rate, T.slamWins, T.events, T.qualified]);
    section("Seasons", [T.seasonTitles, T.seasonWins, T.seasonRate, T.titleSeasons]);
    section("Streaks", [T.runs, T.consTitles, T.consFinals, T.finalsRun, T.evRuns, T.losing]);
    section("Rivalries", [T.rivals, T.oneSided]);
    section("Rankings", rk);
    section("Upsets", [T.no1Wins, T.top10Wins, T.upsets, T.lowBig, T.lowChamps]);
  }
  else if(REC_UI.tab==="Doubles"){
    const M=R.member(), TM=recTables(M, ctx, " — players");
    const TT=recTables(R.team(), ctx, " — teams");
    const rk=rankSpecs("Doubles");
    const who={k:"name",h:"Player",render:r=>nameLinks(r.name,"Doubles"),csv:r=>r.name};
    const num=(k,h)=>({k,h,cls:"num"});
    const mate=(k,h)=>({k,h,render:r=>{ if(!r[k]) return "—";
      const w=nameLinks(r[k],"Doubles");
      const n=document.createElement("span"); n.className="recn"; n.textContent=r[k+"N"]; w.appendChild(n); return w; },
      csv:r=>r[k] ? `${r[k]} (${r[k+"N"]})` : ""});
    const pr=M.units.map(u=>{
      const ps=[...u.partners.values()];
      const often=ps.slice().sort((x,y)=>y.n-x.n || recName(x,y))[0];
      const won=ps.filter(p=>p.titles>0);
      const best=won.slice().sort((x,y)=>y.titles-x.titles || recName(x,y))[0];
      return {name:u.name, partners:ps.length, matches:u.aw+u.al,
        often:often?often.name:"", oftenN:often?often.n:"",
        wonWith:won.length, titles:u.titles, best:best?best.name:"", bestN:best?best.titles:""};
    });
    const partners={title:"Most partners", by:["partners"],
      hint:"Different players partnered in at least one match.",
      cols:[who, num("partners","Partners"), num("matches","Matches"), mate("often","Most often with")],
      rows:pr.filter(r=>r.partners>1).sort((x,y)=>y.partners-x.partners || y.matches-x.matches || recName(x,y)).slice(0,25)};
    const wonWith={title:"Most titles with different partners", by:["wonWith"],
      hint:"How many different partners a player has won a title with.",
      cols:[who, num("wonWith","Partners won with"), num("titles","Titles"), mate("best","Most titles with")],
      rows:pr.filter(r=>r.wonWith>1).sort((x,y)=>y.wonWith-x.wonWith || y.titles-x.titles || recName(x,y)).slice(0,25)};

    stats([
      recStat("Most titles, player", TM.titles, "titles"),
      recStat("Most titles, team", TT.titles, "titles"),
      recStat("Most partners", partners, "partners"),
      recStat("Most matches together", TT.played, "n"),
      recStat("Longest winning run, team", TT.runs, "n"),
      rk.length ? recStat("Most weeks at no. 1", rk[0], "weeks") : null
    ]);
    section("Titles", [TM.titles, TT.titles, TM.big, TT.big, TM.slams, TM.finals, TM.atOne, TT.atOne, TM.surface, TT.qTitles, TT.llTitles, TM.noTitle]);
    section("Partners", [wonWith, partners, TT.played, TT.events]);
    section("Matches", [TM.wins, TT.wins, TM.rate, TT.rate, TM.slamWins, TM.events]);
    section("Seasons", [TM.seasonTitles, TT.seasonTitles, TM.seasonWins, TT.seasonWins, TM.titleSeasons]);
    section("Streaks", [TM.runs, TT.runs, TM.consTitles, TT.consTitles, TM.consFinals, TM.evRuns, TM.losing, TT.losing]);
    section("Rivalries", [TT.rivals, TT.oneSided]);
    section("Rankings", rk);
  }
  else {
    const S=R.solo(), M=R.member();
    const who={k:"name",h:"Player",render:r=>nameLinks(r.name,"Singles"),csv:r=>r.name};
    const num=(k,h)=>({k,h,cls:"num"});
    const mono=(k,h)=>({k,h,cls:"mono"});
    const keys=new Set([...S.byKey.keys(), ...M.byKey.keys()]);
    const zero={titles:0, w:0, l:0, gs:0, yef:0, ms:0};
    const all=[...keys].map(k=>{
      const s=S.byKey.get(k), m=M.byKey.get(k);
      const ev=new Set([...(s?s.events:[]), ...(m?m.events:[])]);
      const ss=[...new Set([...(s?s.seasons.keys():[]), ...(m?m.seasons.keys():[])])].sort();
      /* the double: singles and doubles titles at the same tournament */
      const dbl=s && m ? [...s.titleIds].filter(id=>m.titleIds.has(id)) : [];
      return {key:k, name:(s||m).name, s:s||zero, m:m||zero, events:ev.size, seasons:ss.length,
        span:recSpan(ss[0], ss[ss.length-1]), dbl,
        sSeasons:s?s.seasons:new Map(), mSeasons:m?m.seasons:new Map()};
    });
    const top=(rows, cmp)=>rows.slice().sort((x,y)=>cmp(x,y) || recName(x,y)).slice(0,25);

    const titles={title:"Most titles, singles and doubles", by:["total"],
      cols:[who, num("total","Total"), num("sv","Singles"), num("dv","Doubles")],
      rows:top(all.filter(p=>p.s.titles+p.m.titles>0).map(p=>({name:p.name, total:p.s.titles+p.m.titles,
        sv:p.s.titles, dv:p.m.titles})), (x,y)=>y.total-x.total || y.sv-x.sv)};
    const big={title:"Biggest titles, singles and doubles", by:["total"],
      hint:"Grand Slams, the year-end Finals and the Masters events.",
      cols:[who, num("total","Total"), num("sv","Singles"), num("dv","Doubles"), num("gs","Grand Slams")],
      rows:top(all.map(p=>({name:p.name, sv:p.s.gs+p.s.yef+p.s.ms, dv:p.m.gs+p.m.yef+p.m.ms, gs:p.s.gs+p.m.gs}))
        .map(r=>({...r, total:r.sv+r.dv})).filter(r=>r.total>0), (x,y)=>y.total-x.total || y.gs-x.gs)};
    const doubles={title:"The double", by:["n"],
      hint:"Singles and doubles titles at the same tournament in the same season.",
      cols:[who, num("n","Times"), {k:"latest",h:"Latest"}],
      rows:top(all.filter(p=>p.dbl.length).map(p=>({name:p.name, n:p.dbl.length,
        latest:p.dbl[p.dbl.length-1].replace("|"," ")})), (x,y)=>y.n-x.n)};
    const wins={title:"Most match wins, singles and doubles", by:["total"],
      cols:[who, num("total","Total"), num("sv","Singles"), num("dv","Doubles")],
      rows:top(all.filter(p=>p.s.w+p.m.w>0).map(p=>({name:p.name, total:p.s.w+p.m.w, sv:p.s.w, dv:p.m.w})),
        (x,y)=>y.total-x.total)};
    const events={title:"Most tournaments played", by:["n"],
      hint:"Singles or doubles, qualifying included.",
      cols:[who, num("n","Tournaments"), num("seasons","Seasons"), mono("span","From–to")],
      rows:top(all.map(p=>({name:p.name, n:p.events, seasons:p.seasons, span:p.span})), (x,y)=>y.n-x.n || y.seasons-x.seasons)};
    const seasonRows=[];
    all.forEach(p=>{
      new Set([...p.sSeasons.keys(), ...p.mSeasons.keys()]).forEach(se=>{
        const sv=(p.sSeasons.get(se)||{}).titles||0, dv=(p.mSeasons.get(se)||{}).titles||0;
        if(sv+dv>0) seasonRows.push({name:p.name, season:se, total:sv+dv, sv, dv});
      });
    });
    const season={title:"Most titles in a season, singles and doubles", by:["total"],
      cols:[who, mono("season","Season"), num("total","Total"), num("sv","Singles"), num("dv","Doubles")],
      rows:top(seasonRows, (x,y)=>y.total-x.total || y.sv-x.sv)};
    const longest={title:"Most seasons played", by:["seasons"],
      cols:[who, num("seasons","Seasons"), mono("span","From–to"), num("n","Tournaments")],
      rows:top(all.map(p=>({name:p.name, n:p.events, seasons:p.seasons, span:p.span})), (x,y)=>y.seasons-x.seasons || y.n-x.n)};

    /* no. 1 on both tours */
    const rs=(chView||atpView) ? null : R.rank("Singles"), rd=(chView||atpView) ? null : R.rank("Doubles");
    let both=null;
    if(rs && rd){
      const dm=new Map(rd.one.map(r=>[r.key, r]));
      both={title:"No. 1 in singles and in doubles", by:["total"],
        hint:"Players who have held both no. 1 rankings, in calendar weeks.",
        cols:[who, num("total","Weeks"), num("sv","Singles"), num("dv","Doubles")],
        rows:rs.one.filter(r=>dm.has(r.key)).map(r=>({name:r.player, sv:r.weeks, dv:dm.get(r.key).weeks,
          total:r.weeks+dm.get(r.key).weeks})).sort((x,y)=>y.total-x.total || recName(x,y)).slice(0,25)};
    }

    stats([
      recStat("Most titles", titles, "total"),
      recStat("The double", doubles, "n"),
      recStat("Most match wins", wins, "total"),
      recStat("Most tournaments", events, "n"),
      recStat("Most seasons", longest, "seasons")
    ]);
    section("Titles", [titles, big, doubles, season]);
    section("Matches", [wins, events, longest]);
    section("Rankings", [both]);
  }

  const note=detailNote(MATCHES.map(m=>m.season));
  if(note){ note.style.marginTop="28px"; mount.appendChild(note); }
}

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
  const was=[...new Set(runs.map(c=>c.manager))].filter(m=>rawKey(m)!==rawKey(mgrName(name)));
  if(was.length){
    const p=document.createElement("p"); p.className="hint"; p.style.margin="0 0 10px";
    p.textContent=`Includes tournaments run as ${was.join(", ")}.`;
    mount.appendChild(p);
  }
  if(!runs.length){
    mount.innerHTML+=`<div class="empty"><strong>No tournaments</strong></div>`;
    return;
  }

  const all=runs, next=all.filter(toCome).length;
  if(next<all.length) runs=all.filter(c=>!toCome(c));
  const seasons=[...new Set(runs.map(c=>c.season))].sort();
  const tracked=runs.filter(c=>eventMatchCount(c.event,c.season)).length;
  const grid=document.createElement("div"); grid.className="statgrid";
  [["Tournaments", String(runs.length), `${tracked} with results${next&&next<all.length?`, ${next} more to come`:""}`],
   ["Seasons", String(seasons.length), `${seasons[0]}\u2013${seasons[seasons.length-1]}`],
   ["Per season", String(Math.round(runs.length/seasons.length*10)/10), ""],
   ["Challengers", String(runs.filter(c=>c.challenger).length), ""],
   ["128 draws", String(runs.filter(c=>(c.draw||[])[0]>=128).length), ""]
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
    season:s, events:runs.filter(c=>c.season===s).length,
    challengers:runs.filter(c=>c.season===s && c.challenger).length}));
  const sh=document.createElement("h3"); sh.className="sec"; sh.textContent="By season";
  mount.appendChild(sh);
  mount.appendChild(tableOf([{k:"season",h:"Season",cls:"mono"},
    {k:"events",h:"Tournaments",cls:"num"},{k:"challengers",h:"Challengers",cls:"num"}], perSeason));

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
  mount.appendChild(tableOf([
    {k:"name",h:"Tournament",render:r=>{
      const b=document.createElement("button"); b.className="linkish"; b.textContent=r.name;
      b.addEventListener("click",()=>showEvent(r.event,r.season)); return b;}, csv:r=>r.name},
    {k:"season",h:"Season",cls:"mono"},{k:"date",h:"Week",cls:"mono"},
    {k:"country",h:"",cls:"ctry"},
    {k:"surfaceName",h:"Surface"},
    {k:"drawStr",h:"Draw",cls:"mono"}],
    all.map(c=>({name:c.name, event:c.event, season:c.season, date:c.date,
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
/* The Event list only offers events of the type picked. */
function fillMatchEvents(){
  const t=val("mType");
  fill("mEvent", uniq((t ? MATCHES.filter(m=>eventType(m)===t) : MATCHES).map(m=>m.event)).sort());
}
function matchRows(){
  const q=val("mQ").trim().toLowerCase();
  const d=val("mDisc"), s=val("mStage"), e=val("mEvent"), r=val("mRound"), t=val("mType");
  return MATCHES.filter(m => (EDIT || !m.isBye) && (!t||eventType(m)===t) &&
    (!d||m.disc===d)&&(!s||m.stage===s)&&(!e||m.event===e)&&(!r||m.round===r)&&
    (!q||hay(m.event,m.season,m.disc,m.stage,m.round,canonName(m.winner),canonName(m.loser),
            m.winnerCountry,m.loserCountry,m.winnerSeed,m.loserSeed).includes(q)))
    .map(m=>({...m,
      when: whenOf(m.event, m.season) + "|" + m.event +
            "|" + String(99-roundRank(m.round)).padStart(2,"0")}));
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
   TABLE INSTANCES
   ================================================================== */
const tMatches = makeTable({head:"mHead",body:"mBody",empty:"mEmpty",
  cols:()=>MATCH_COLS, rows:matchRows, defaultSort:"when", defaultDir:-1, rowClass:r=>r.tied?"tied":"",
  extraHead:true, extraCell:r=>{
    const b=document.createElement("button"); b.className="flip"; b.textContent="\u21C5";
    b.title="Swap winner and loser";
    b.setAttribute("aria-label",`Swap winner and loser for ${canonName(r.winner)} against ${canonName(r.loser)}`);
    b.addEventListener("click",()=>{ swapRow(r); markDirty(); refreshAll(); });
    const x=document.createElement("button"); x.className="flip"; x.textContent="\u00d7";
    x.title="Remove this match";
    x.setAttribute("aria-label",`Remove ${canonName(r.winner)} against ${canonName(r.loser)}`);
    x.addEventListener("click",()=>{
      snapshot("match removal"); removeMatches([r]); markDirty(); refreshAll(); });
    const wrap=document.createElement("span");
    wrap.appendChild(b); wrap.appendChild(x);
    return wrap; }});
const tPlayers = makeTable({head:"pHead",body:"pBody",empty:"pEmpty",
  cols:playerCols, rows:playerRows, defaultSort:"w", defaultDir:-1});
const tTeams   = makeTable({head:"tHead",body:"tBody",empty:"tEmpty",
  cols:teamCols, rows:teamRows, defaultSort:"w", defaultDir:-1});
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
        if(SEEN.has(k)) DUPES.push(row); else { SEEN.add(k); MATCHES.push(row); }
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
    go.addEventListener("click",()=>{ showEvent(it.event,it.season);
      EVENT_UI.disc=it.disc; EVENT_UI.stage=it.stage; renderEvent(); });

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
      b.addEventListener("click",()=>{ MATCHES.push(r); SEEN.add(matchKey(r)); DUPES.splice(DUPES.indexOf(r),1); markDirty(); refreshAll(); });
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
  setText("pLevelNote", LEVEL_NOTE[playerLevel()]+list("Singles"));
  setText("tLevelNote", LEVEL_NOTE[teamLevel()]+(teamView()==="players" ? list("Doubles")
    : " Last played is the pair\u2019s latest tournament at any level; a yellow dot means it was in the past year."));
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
  fill("mDisc", uniq(MATCHES.map(m=>m.disc)).sort());
  fill("mStage", uniq(MATCHES.map(m=>m.stage)).sort());
  fillMatchEvents();
  fill("mRound", uniq(MATCHES.map(m=>m.round))
    .sort((a,b)=>ROUND_ORDER.indexOf(a)-ROUND_ORDER.indexOf(b)));
  syncCalendarEvents();
  fill("pCtry", uniq(derivePlayers().map(p=>p.country)).sort());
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
  [["v-matches",tMatches],["v-players",tPlayers],["v-teams",tTeams],["v-titles",tTitles]]
    .forEach(([id,t])=>{ if(EDIT || viewOn(id)) t.render(); });
  renderRankings();
  renderCalendar(); renderEvent(); renderManagers(); renderH2H(); renderLuck(); renderProfile();
  renderOverview(); renderSeason(); renderGame(); renderRecords(); renderAwards(); renderManagerPage();
}

function refreshAll(){
  syncFilters();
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

on("mType","change",()=>{ fillMatchEvents(); tMatches.render(); });
["mQ","mDisc","mStage","mEvent","mRound"].forEach(id=>{
  on(id,"input",()=>tMatches.render()); on(id,"change",()=>tMatches.render()); });
["pQ","pFrom","pTo","pCtry","pSurf"].forEach(id=>{
  on(id,"input",()=>tPlayers.render()); on(id,"change",()=>tPlayers.render()); });
on("pLevel","change",()=>{ levelNotes(); tPlayers.render(); });
on("tLevel","change",()=>{ levelNotes(); tTeams.render(); });
on("pNow","change",()=>tPlayers.render());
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

on("btnMcsv","click",()=>downloadCsv(MATCH_COLS,matchRows(),"matches.csv"));
on("btnPcsv","click",()=>downloadCsv(playerCols(),playerRows(),"players.csv"));
on("btnTcsv","click",()=>downloadCsv(teamCols(),teamRows(),teamView()==="players"?"doubles-players.csv":"teams.csv"));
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
   needs its array copied, since weeks are replaced rather than edited. */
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
  SEASON_DIRTY.clear(); UNDO.dirtySeasons.forEach(x=>SEASON_DIRTY.add(x));
  KNOWN_SEASONS.clear(); UNDO.known.forEach(x=>KNOWN_SEASONS.add(x));
  DIRTY = UNDO.wasDirty;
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
  CAL_INDEX=null; LATEST_COUNTRY=null; DERIVED.clear();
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
        setTimeout(async ()=>{
          const more = await Promise.all(rest.map(grab));
          settleSeasons(); sortWeeks(); reindex();
          ["Singles","Doubles"].forEach(t=>{ RANK_UI[t].week=null; RANK_UI[t].player=null; });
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
autoload().then(()=>{ if(location.hash) applyHash(); });
loadAwards();
loadRules();
loadStaff();

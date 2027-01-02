# Tennis Tipping — Results Desk

The results, rankings and records of the Tennis Tipping game, from 2006 to
today, as a static site on GitHub Pages: **polanskyfan.github.io/tt-stats**.
No build step, no server, no database, nothing to pay for. Every figure on the
site is worked out in the browser from the data files in this repository.

## What's in the repository

| File | What it is |
|---|---|
| `index.html` | The public site. It has no way to change anything. |
| `desk.html` | The editor: the same site plus the Add data and Issues tabs and the publish panel. Open it at `polanskyfan.github.io/tt-stats/desk.html`. |
| `app.js` | The code both pages share. |
| `live.js` | The Live page: the pick scoring and tie-break rules, reading ESPN's results, and the desk's set-up panel. |
| `live.json` | The rounds on the Live page: order of play, draw, picks and any results typed in. Made by the desk's Live tab; it isn't there until the first live round is published. |
| `data.json` | The index: which season files exist, the tournament calendar, name merges, pinned names and countries, team titles, and every "settled" decision from the Issues tab. It holds no matches. |
| `matches-<year>.json` | One season of results (2006 on). 41 Challengers of 2022 are still to be filled in; The Game → What's missing lists every gap. |
| `rankings-<year>.json` | One season of singles and doubles ranking lists (2006 on; 2007–2010 are estimates, marked "(est.)"). |
| `awards.json` | The end-of-season Tennis Tipping Awards and their votes. Edited by hand (the note at its top says what each field is); the editor never saves it. |
| `rules.json` | The game's rules today and their history, for The Game tab. Edited by hand; the editor never saves it. |
| `hall.json` | The Hall of Fame's rules (points, marks, seasons) and anybody voted in. Edited by hand; the editor never saves it. |
| `preview.png` | The picture shown when a link to the site is shared. Every page shares the same one. |
| `flags.png` | The flags on the round graphic, twelve to a row in the order of `FLAG_ORDER` in app.js. From flag-icons (MIT licence). Without it the graphic leaves the flags blank. |
| `README.md` | This file. |

`index.html`, `desk.html`, `app.js` and `live.js` are the code and are always
uploaded together. Everything else is data.

---

## The public site

| Tab | What it shows |
|---|---|
| **Overview** | The page the site opens on. Season span and totals, **Your 2026** once a season is over (a box to find your year card), **On this day** (below), the current top five on both tours, the latest champions, and **Milestones**: the most recent 100th/200th… wins, first titles and 5th/10th… titles, plus who is closest to their next one. |
| **Seasons** | One page a year, for singles or doubles and for ATP events, Challengers or all events, in parts. *Overview*: headline figures, the year-end (or latest) top 10, **highlights** (longest winning run, biggest upsets, first titles, titles kept, singles and doubles at one event and more) and the Grand Slam, Masters and Finals champions. *Leaders*: titles, wins, win rate, big titles, best on each surface and pick accuracy, for teams and players in doubles. *Rankings*: weeks at no. 1 and who held it when, climbers, newcomers, and players who left the rankings with a career high in the top 100 (each opens to a short career summary, and says if they went on in the other rankings or played again). *Tournaments*: every event with its champion, runner-up, score and manager. *Awards*. **All seasons** has a row for each year. The newest season counts as over once its last event has ended, every event has results and the last ranking list is in. |
| **Year cards** | `#year/2026/Snowwy`: one player's season on a page, singles and doubles together: record, titles, rankings, best win, biggest climb, main rival and partner, longest run, picks against the average, what stood out, the Grand Slams, best results and the ranking through the year. **Share picture** makes the card (whole or short) and **Copy for MTF** the same as a post. `#year/2026` lists everybody who played that season. Reached from player pages, the Seasons page and, once a season is over, **Your 2026** on the Overview. W–L counts every match, qualifying included; exhibitions don't count for the best win. |
| **Calendar** | A season's tournaments by month and week: the champions of what has been played, and for what's to come the draw and the manager, or **Open** where nobody has it yet. It opens on the season being played, or the next one between seasons. Pick ATP events, Challengers or all events, a surface, a month, a manager (or those still open), one season or all of them. The **search** takes tournaments, countries, managers, months, surfaces and champions, without accents (`clay march`, `gallina`), and when a season has nothing it says which seasons do. Copy link, Copy for MTF, Share picture and CSV pass on what is shown. |
| **Event pages** | `#event/Brisbane/2026`, `/Doubles`, `/Singles/Qualifying`. The draw (a round at a time on a phone), then the champion's run, highlights (old champions, upsets, seeds, qualifiers, luck, awards), the ranking points earned (from 2026) and other years. The groups of the year-end Finals are in the order of the rules. A tournament with no results yet shows a **preview**: recent champions, best records there, form on the surface, and a box for the entry list, which stays in that browser. |
| **Live** | Only on match days: a round's picks scored as the real matches finish, with who can still be caught, both sets of picks for each match-up, and the matches themselves: who picked whom, what's on court, and in the last qualifying round the lucky losers in order. |
| **Tournament history** | All years on any event page, or `#tournament/Brisbane` (`/Doubles`): every edition with its champions and finalists, most titles, most match wins, longest winning runs, qualifiers and managers. |
| **Matches** | Every match, latest first, under its tournament. The **search** takes players (old names too), pairs, tournaments, seasons, countries and words like *final* or *clay*, in any order and without accents or underscores: `snowwy digor`, `Jaker/Snowwy`, `bjorki 2015`. A name typed in full means that player only. Filters: seasons, singles or doubles, events, tournament, surface, round, result (upsets, wins over the top 10 or the no. 1, level on picks) and order. Everything is in the address: `#matches/q=snowwy&from=2024&events=atp`. Copy link, Copy for MTF (25 matches), Share picture (12) and a CSV of everything found, with every column. |
| **Players** / **Teams** | Career tables for singles players and doubles teams, with won–lost, titles (Slams and Masters apart), finals and semifinals lost, tournaments played, years active and more. Filters for event level (ATP main draw by default, Grand Slams, ATP qualifying, Challenger, Challenger qualifying or all events), a From/To season range, surface, fewest matches, and country for players. On the Teams tab, **Show: Players** gives each player's whole doubles record, whoever the partner was, with the number of partners. **Ranking** shows each player's place on the newest singles or doubles list (NR if they aren't on it), and **Career high** the best on any list; for pairs, **Last played** marks those who have played together in the past year. **Picks vs avg** and **Set scores vs avg** show how well someone picks, whoever they were drawn against (see *How things are counted*). |
| **Managers** | Who runs the tournaments, for one season or all of them: Slams, Masters, other ATP and Challengers, manager awards, and for all seasons the tournament each person has run most and when they last ran one. Click a heading to sort. Two charts show how many people ran a tournament each season and the share run by the five busiest. A manager's own page adds the champions of everything they ran and links to their player page. Team events and exhibitions count only in the total. |
| **Head to Head** | Two players: the score, every meeting, their record by kind of event, surface, finals and lately, and their careers side by side. One player: their record against everyone. Nobody: the busiest rivalries still going. In doubles either side can be a player (whoever their partners were) or a team, and two players also show their record together. **Paste a draw** gives the record for every match of a posted draw, keeps its order, says which lines it couldn't read, and can be copied for MTF. With a tournament's name (`Brisbane 2027`), **Make the graphic** turns the round into a poster to share: flags, seeds, rankings, the record, the last meeting, and a court in the colour of the event's surface. A round can be taken whole or by halves, and one of more than 16 matches comes in parts of 16. **Match of the day**, under it, does the same for one match: the record, rankings, titles, how each has done at that tournament and on that surface, and their last five meetings (*Short* leaves those out). Every page of two names has **Make a graphic** as well, where the tournament is optional; **Share picture** there is still the full table. Addresses: `#h2h/Gallina/Marita`, `#h2h/Snowwy/Walsall/Doubles`, `#h2h/Jaker%2FSnowwy/sdtoot%2FWalsall`, `#h2h/Snowwy` (against everyone), `#h2h/draw`. Every meeting counts, qualifying included. |
| **Records** | Four pages: singles, doubles players, doubles teams, and singles and doubles together, each shown a section at a time (titles, partners, matches, **pick accuracy**, seasons, streaks, rivalries, rankings, upsets). It opens on **Highlights**: the headline figures, **Within reach** (who is close to a higher place in a top 10) and **Records set** in the newest season. A dot marks who is ranked now (for a pair, who played together in the past year), and ▲ and *new* mark what moved this season. **Events: ATP** (the default: everything the calendar doesn't mark as a Challenger, team events left out), **Challengers** (Futures, ITF and the Challenger and NextGen Finals included) or **All events**; the ranking-list tables show under ATP and All events. Addresses: `#records/Singles/atp/titles` for a section, `#records/Teams/all/most-titles` for one table (each table's **Link** button copies its own). An older address without a level, like `#records/Singles`, still means all events. |
| **Titles** | In four parts, for singles or doubles. *Roll of honour*: who won each Slam, the year-end Finals and each Masters, season by season; yellow marks somebody who won more than one Slam, or more than one Masters, that year. *Full sets*: who has won how many of those fourteen (Hamburg, a Masters until 2008, is left out), and who is one Slam short of all four; in doubles any partner counts. *Champions*: everybody with a title, by kind, for pairs or for players, at ATP events, Challengers or all. *Every final*: each tournament with its finals, scores and semifinalists, to search by player, pair (`jaker/snowwy`), tournament or year, and to filter by events, season and surface; the search looks among champions unless told to look at finalists and semifinalists too. Finals entered as 1–0 show no score. Every part has its own link, picture, forum post and CSV. |
| **Awards** | The Tennis Tipping Awards, in four parts. *By season*: a card for each award with the winner, the vote (share and winning margin) and the season behind it: record, titles and year-end ranking for players and teams, the champions for a tournament, tournaments run for a manager, the score for a Match of the Year. *By award*: everybody who has won one award. *Honours*: who has won most, as a player and as a manager, repeat winners, nominations, and the closest and most one-sided votes. *All years*: every winner in one table. Each season and award has its own address, with Copy link, Copy for MTF, Share picture and CSV. |
| **The Game** | Five pages. *State of the game* (`#game`, `#game/doubles`): the newest season's headline figures, six charts (players, entries, new and gone, came back, tournaments, managers) and a table of every season. An entry is one player (or team) in one tournament. Tap a bar for its figure; the season is a link under the chart. *Hall of Fame* (`#game/hall`, `/pairs`, `/builders`, `/next`, one plaque `#game/hall/players/Snowwy`): worked out from the results by the rules in `hall.json`, a class for every season, with a plaque each and who is next in line. *Rules* (`#game/rules`, one topic `#game/rules/if-they-are-level`): how a match is decided, the ranking rules, the abbreviations and the history, from `rules.json`. *Board & staff* (`#game/board`): a timeline of everybody, from `staff.json`. *What's missing* (`#game/coverage`): tournaments with no results, no singles or doubles, or a round left out. |
| **Singles / Doubles Rankings** | Every list with what changed in it, No. 1s & top 10, year-end, and up to four players compared (see below). |
| **Player pages** | Click any name. Singles or doubles, for **ATP events** (what it opens on, for anybody who has played any), Challengers or all events, in parts. *Overview*: headline figures, the **career story** (first titles, big titles, best season, weeks at the top, the latest milestone and the next, former names; every level counts), their places in the Records page's top 10s, the Grand Slam & Masters timeline, awards and time on the board. *Tournaments*: season by season, **tournaments by year** (the round reached, who ended it and, unfolded, every match) and results by surface. *Titles*: every title and lost final. *Partners & rivals*. *Rankings*: the chart and a line a season. W–L is main-draw matches, as on the Players and Teams tabs, with qualifying beside it; a 1–0 isn't shown as a score, and level matches give the SRs where they were saved. Each part has its own address, Copy link, Copy for MTF and CSV, and a picture on all but Tournaments. A misspelt name offers the nearest ones. |
| **Pair pages** | A doubles pair's own page, laid out like a player's: `#team/Jaker/Snowwy`, in either order, with the same parts and events. It adds how much of each one's doubles they have played together, weeks they were both at no. 1 or in the top 10, **Together and apart** (their record as a pair and with others) and both players' doubles rankings for the seasons they played together. Reached by tapping a team on the Teams tab, the Records page, Head to Head, a doubles champion's run or a Doubles Team of the Year, a record in somebody's list of partners, or by typing `jaker/snowwy` in the search box. |

Every page has its own address (for example `#player/Snowwy`,
`#event/Paris/2026`, `#season/2015` or `#game/coverage`), so any page can be
linked to directly. A season's address can also hold the discipline, the events
(`atp`, `ch` or `all`) and the part: `#season/2015/Doubles/all/leaders`, or
`#season/all` for every season. A player's can hold the
discipline, the events, and a part or a year: `#player/Snowwy/Doubles/all/titles`,
`#player/Snowwy/2015`. The calendar's holds its season and filters:
`#calendar/season=2015&surface=CL&events=all`, or just `#calendar/2015`. The
Titles page works the same way: `#titles/champions/Doubles/ch`,
`#titles/finals/season=2015&q=snowwy`. The
browser's back button returns to where you were on the page.

**Copy for MTF**, on event pages, tournament history pages and every record table,
copies what's on the screen as a forum post (bold headings and a link back). On
a phone the tabs sit behind a **Menu** button.

The filters and the sort on the Players and Teams tabs are in the address too,
so `#players/season=2026&surface=CL` opens the 2026 clay table. **Copy link**
gives the address of what is on show, **Copy for MTF** posts its top 25 and
**Share picture** draws its top 10. A CSV holds every row on show, in the same
order.

### Live rounds

1. After the deadline, save the Tennis Tipping sheet as .xlsx, open the desk's
   **Live** tab and choose the file. It reads the Singles and Doubles tabs.
2. Pick the tournament, the round and the first day of the matches, press
   **Show it below**, look through what it found, then **Publish live round**.
   Everyone's picks are public from then on.
3. The public page reads ESPN's results once a minute while someone has it open.
   ESPN covers tour events and Grand Slams, not Challengers. It isn't an official
   service and can stop working; any result can be typed in on the Live tab
   instead, and a typed one always wins.
4. When the round is over: **Keep ESPN's results for good**, **Publish live
   round**, then **Send to Add data** to file it like a pasted draw.

For a round over two days, choose the sheet again on day two; it updates the same
round. Ties are settled by the tie-break rules in order: SRs, sets to the winner,
PTS, GD, then the countbacks if every earlier round was a live round too.
A retirement counts for the winner but not for SRs. Somebody who sent no picks loses by
walkover, and qualifying rounds go from GD to the ranking, without a countback.

The flags come from `flags.png`; the tennis players' countries come from ESPN and are
saved with the round when it's published. Somebody who chooses their name on the
page sees their match-up first and their pick under every match; the name is kept in
their own browser. A link to the Live page doesn't download the
older seasons until another page or the player search is opened.

### On this day

The Overview shows what happened on today's date in past seasons: finals, and
changes at no. 1, with who was no. 1 that day one, five, ten and fifteen years
ago. The arrows step to other days. Biggest events come first, five at a time.

- Matches carry no date, so a final is put on the Sunday its tournament ended,
  worked out from the start date in the calendar (two weeks for the Slams,
  Indian Wells, Miami and the Masters with 96 or 128 players).
- A day with fewer than four things on it is filled up from the three days
  either side, and those show their own date.
- A 1–0 final is shown without its score. Exhibitions are left out, and so is a
  name with two finals in one season.
- Changes at no. 1 start in July 2007, because the estimated rankings before
  that begin from nothing.

### Pictures to share

**Share picture** on a player page or a draw, and **Picture** on every table of
the Records page, make a PNG of what the page is showing, with the site's
address and the date on it. The window that opens can share it (phones), save it
or copy it to paste into a post.

- **Player:** the page's own headline figures, the ranking line and the six best
  results, weighed by how far they got and how big the event is. Doubles shows
  the partner.
- **Draw:** the draw sheet with seeds and scores. A main draw can also start at
  the last 16 or the quarterfinals, which is easier to read on a phone (draws of
  64 or more open on the last 16). The year-end Finals include the groups.
  Team events have no picture.
- **Records:** the table as shown, top 10 or top 25.
- **On this day:** the day as shown.
- **Players and Teams:** the top 10 as filtered and sorted.
- **Matches:** the first 12 matches found.
- **Head to Head:** two players' meetings and careers, one player's top 10
  opponents, or a pasted draw (32 matches at most).

The pictures are drawn in the browser (`picSheet` and the functions around it in
`app.js`); nothing is uploaded. Player and record pictures wait until every
season has loaded.

### How things are counted

- **Wins and losses** on the Players and Teams tabs, the Records page, the season
  leaders and the milestones are main-draw matches. The round robins at the
  year-end Finals and the team events are filed as qualifying but count as main
  draw everywhere (`isMainDraw` in `app.js`). The player page's Record card
  counts qualifying too.
- **Within reach** on the Records page lists players on the newest ranking list
  (or pairs who played together in the past year) whose gap to a place in a top
  10 is no more than they added in the newest season or the one before, whichever
  is larger. No record is listed more than three times.
- **Records set**, **▲** and **new** compare each table with how it stood when the
  newest season began.
- **Win % and Best surface** reward a handful of matches, so sorting by either
  leaves out short records: 10 matches a season for a player, up to 50, and half
  that for a pair, or fewer where hardly anyone would be left. The line above the
  table says how many are hidden and can show them. The **Min. matches** filter
  sets a number of your own, whatever the sort. Best surface needs 10 matches on
  the surface.
- **Picks vs avg**: a score is a number of right picks, so it can be compared
  with everyone else's in the same round, whoever won the match. +3% means 3%
  more right picks than the rest of those rounds. **Set scores vs avg** does the
  same for the share of right picks that also had the right set score (SRs, on
  the site from mid-2018). Qualifying counts.
  - Every match entered as **1–0** is left out, whoever managed it, because that
    is a result and not a score.
  - Finals and semifinals never count, nor does any round with fewer than four
    scored matches: there are too few people to compare with. Team events and
    round robins are left out too.
  - Missing picks (0), scores far from the rest of the round (part of the picks
    missing, or a typing slip) and rounds whose two halves had different matches
    to pick are left out.
  - The columns start at 50 rounds. Under about 100 rounds the figure is still
    largely luck; from about 300 it is steady.
- **Byes** and matches where neither player sent picks count for nobody. They
  stay in the draw sheets.
- **Titles** are main-draw finals won. Team events (Hopman Cup, WTC
  Dusseldorf, ATP Cup) are team titles and are counted separately.
- **Grand Slam & Masters timeline**: one column a season, from the player's
  first season to their last. A cell shows the round lost in (`W` for a title,
  `RR` for the Finals round robin, `Q1`–`Q3` for a qualifying loss), `–` for an
  event they didn't play, and `·` where the event has no results on the site.
  Montreal and Toronto share the Canada row; Hamburg is a Masters to 2008 and
  Shanghai from 2009. Only the tour event counts: a Challenger with the same
  name is filed separately (`Rome CH`).
- **Milestones**: every 100th main-draw win, a first title and every 5th title,
  at every level, counted exactly as on the Records page. They appear once
  every season file has loaded. Seasons with no results on the site don't
  count, so long-time players' real totals are higher.
- **Ranks on matches** come from the ranking week the draw was tagged with
  (2023 on) or, for 2007–2018, the latest list dated on or before the
  tournament week.
- **Weeks at no. 1 and in the top 10** are calendar weeks: a list counts until
  the next one, and the 2020 ranking freeze (16 March to 24 August) isn't counted.
- **No-score (0–0) matches** are only flagged when a whole main-draw round is
  0–0, or when the winner can't be worked out from the next round. A lone 0–0
  in a scored round is a real result.
- Seasons before 2019 come from the game's old database, which kept one figure
  a side: no tiebreak (SR) or set detail.

---

## The editor (desk.html)

Open `polanskyfan.github.io/tt-stats/desk.html`. It loads every file from the
site by itself, exactly as the public page does, and adds:

- **Add data** — paste a draw, a ranking list or calendar rows; the matches and
  weeks loaded, with Remove buttons; the file list with Save buttons; and the
  **Publish to GitHub** panel.
- **Issues** — everything questionable that the page refused to settle on its
  own (see *What it refuses to do quietly* below). The counter in the menu is
  the number still open.

`desk.html` sits in the repository like the other files. That's safe: it can
only change the repository with your token, and the token is never written
into the file. A visitor who opens it can play with their own copy in their
browser, but nothing they do reaches the site.

The editor still works from your hard drive too: open the file, then use
**Load a whole folder** or **Load files…** (the browser blocks a local page
from loading files by itself).

## Day-to-day use

1. Open the editor and wait for the seasons to load.
2. Paste the week's ranking post and click **Add rankings**.
3. For each tournament: name the event, pick the ranking week, paste the whole
   thread post, **Read draw**, check the preview, **Add**.
4. Check the **Issues** tab if the counter is showing anything.
5. **Publish changed files.** Usually that's `data.json` and the current
   season's match and ranking files.

Nothing is written until you publish (or save). Until then the changes live
only in that browser tab; the page warns you if you try to close it with
unsaved work.

## Publishing

### With the publish button (the usual way)

The **Publish to GitHub** panel on the Add data tab writes the changed files
straight into the repository, the same bytes the Save buttons would download.

Set it up once:

1. On GitHub: **Settings → Developer settings → Personal access tokens →
   Fine-grained tokens → Generate new token**.
2. Repository access: **Only select repositories → tt-stats**.
3. Permissions: **Contents → Read and write**. Nothing else.
4. Give it an expiry date, generate it, and paste it into the panel.
   **Remember these settings** keeps it in this browser.

Then **Publish changed files** after each session. **Check the connection**
tests the token without writing anything, and **Forget the token** removes it
from the browser (it stays live on GitHub until you delete it there). If a file
has changed on GitHub since this browser last published it (another computer, a
hand upload), the panel asks before replacing it.

The token is stored in this browser for the whole `polanskyfan.github.io`
address, so don't add outside scripts or widgets to any page published under
that account. If a computer is lost, delete the token on GitHub and make a new
one.

### By hand

**Save all files** downloads the changed files. Upload them on GitHub with
**Add file → Upload files**, replacing the old ones.

### Updating the code

Upload `index.html`, `desk.html`, `app.js` and `live.js` together, and nothing else: the
data files are yours and should only ever be replaced by files saved from the
editor. The pages check that the three match; if they don't, a banner says
*These files are from different versions*. GitHub Pages takes a minute or two to
update, and a hard refresh (Cmd-Shift-R) clears an old copy.

---

## Helpers

A helper gets a pack with `index.html`, `desk.html`, `app.js`, a trimmed
`data.json` listing only the season files in the pack, and those season files.
They enter results in the editor and send back **only their season match
file** — never their `data.json`. A reduced pack must never be saved over the
real files: it quietly drops decisions about players it can't see.

Each helper file is merged and checked before publishing: spelling against the
known players, event names against the calendar, and the shape of every draw.

---

## The data files

All plain JSON, readable and diffable. Every commit is a restore point, so a
bad upload can be put right with GitHub's history.

**`data.json`** (`"format": "tennis-tipping/1"`) — `matchFiles` and
`rankingFiles` list the season files; `calendar` holds one row per tournament
(season, week code, date, name, event name, country, surface, draw sizes as
singles, singles qualifying, doubles, doubles qualifying (the 2027 sheet has both
main draws first, and the desk puts them in this order),
manager, whether it's a Challenger; `stoppedAt` and `stoppedWhy` for one that
was cancelled part way, e.g. `"SF"` and `"rain"`, so nothing counts as missing); `aliases` maps old usernames to current
ones; `pinned` holds chosen spellings and countries; `teamTitles` and
`teamGroups` hold the team events; the rest are the settled Issues-tab
decisions, so they never come back.

**`matches-<year>.json`** (`"format": "tt-matches/1"`) — `words` is a list of
every text value used that season, and each entry in `rows` is one match as an
array of 20 values, text given as positions in `words`:

```
event, round, discipline, stage, ranking week,
winner seed, winner, winner country, loser seed, loser, loser country,
winner score, loser score, winner SR, loser SR,
winner rank, loser rank (-1 = none), how the result was read, bye (1/0), tied (1/0)
```

A row flagged as a bye doesn't count as a win or loss. Older posted draws
also use it for "no picks" walkovers and for a "dead match" (neither player
went through); the draw sheet shows a dead match under the lucky loser who
took the place.

**`rankings-<year>.json`** (`"format": "tt-rankings/1"`) — `players` and
`countries` are lists of names; each entry in `weeks` is one list: `t` is the
tour (`S` or `D`), `n` the week name, and each row in `r` is
`[rank, previous rank, player, country, points, events played]`. A file with
`"estimated": true` holds rebuilt lists (2007–2010; none survive); a single
rebuilt week in a real season carries `"e": 1` instead (February 2006). The
desk keeps both when it saves.

**`awards.json`** (`"format": "tt-awards/1"`) — one entry per season. Each
award has a `group`, an `award` (the row name in the All years table), an
optional `title` (the name used that year), a `type` (`player`, `team`,
`event`, `manager` or `text`) and its `winners`. A tournament award can name
its `manager`; otherwise the calendar's manager for that event is credited. To
show a vote, add `"votes": [{"name": "vjatceslav", "votes": 12}, …]`.

**`hall.json`** (`"format": "tt-hall/1"`) — the Hall of Fame. `points` is what
a title is worth: `big` (Grand Slam or ATP Finals), `masters`, `atp` (any other
ATP title) and `doubles`, the share each partner gets of a doubles title.
`mark` and `seasons` are what a player needs, `pairMark` what a pair needs
(doubles titles at full value), `tournaments` or `years` what a builder needs.
Change a number and the whole page follows. Only main-draw ATP titles count.
Somebody goes in under the season they reached the mark, once that season is
over. `voted` holds people voted in, one entry each:
`{"name": "somebody", "class": "2027", "votes": 21, "note": "why"}`; a pair is
`"A/B"`, and `"kind": "builder"` makes it a builder. `vote` says who the page
lists for a vote: not played for `away` seasons, and at least `points`.

**`rules.json`** (`"format": "tt-rules/1"`) — `note` is a line under the
heading; `current` is a list of topics, each `{"topic": "Rankings", "items":
["…", "…"]}`. A topic can also have a `text` line above its items, an `after`
line below them, `"ordered": true` to number them, and `"wide": true` for a
topic with a wide table, which then takes the full width. `glossary` is a list of
`{"term": "SR", "text": "…"}`. `history` is a list of changes, each with a `date`
(`"2020-03-16"`) or a `season` (`"2007"`), an optional `topic`, and the `text`.
Newest first is worked out for you. A topic or a change can carry a table, for
example a points table for an era: `"table": {"columns": ["Round", "Grand Slam",
"Masters"], "rows": [["W", 2000, 1000], ["F", 1200, 600]]}`.
The points on event pages come from `PTS_TABLE` in `app.js`, and which events are
ATP 500s from `EVENT_500` there: change those too when the table changes.

The player list isn't stored anywhere: it's rebuilt from the matches and
rankings every time, so it always matches the data.

---

## If a tab comes up blank

The page says why, in a banner under the menu.

| Banner | Fix |
|---|---|
| *data.json returned 404* | The file isn't beside `index.html`, or the name isn't lower-case `data.json`. |
| *These files are from different versions* | Upload `index.html`, `desk.html`, `app.js` and `live.js` as a set, then hard-refresh. |
| *This page is older than app.js* | Same cause: re-upload the HTML files. |
| *Opened straight from your hard drive* | Expected for a local file. Use **Load a whole folder** in the editor. |
| *data.json isn't valid JSON* | Re-save from the editor and upload again. |
| *… file(s) couldn't be loaded* | A season file named in `data.json` is missing from the repository. |

---

## What it refuses to do quietly

Everything questionable lands on the **Issues** tab instead of into the data.

- **Repeated matches** are held back. Same event, round and players as one
  already stored means it isn't added — you can override per match.
- **Conflicting countries** for one player are flagged, showing how often each
  code appeared. The most frequent one is used until you pin a different one.
- **Spelling variants** are already treated as one player; you choose which
  spelling is displayed and exported.
- **Undecidable matches** wait for you to pick a winner. Where every number is
  zero — neither player sent picks, so there's no result — the row is marked
  *no result* and offers **Neither — leave it out**, with a button to drop all
  of them at once. Anything left out is never recorded.
- **Names that never appear in a ranking.** Everyone in a draw is ranked at some
  point, so a name in the matches and in no ranking list is almost certainly a
  misspelling. The nearest ranked spellings are offered, ones from the same event
  first, with **Other…** to type the right name and **Spelling is right** for a
  genuine case. Merging rewrites every match the name appears in.
- **Events needing attention** — a group of matches with no season set, or one
  event using more than one ranking week. Events repeat year on year, so this
  compares within an event *and* season, never by name alone.
- **Week dates that look wrong.** Ranking posts land on a Monday, so anything
  else is usually a slipped day; the fix button renames the week to the nearest
  Monday and moves any matches tagged with it. **Other…** lets you type the right
  name yourself, which is what a date like February 31st needs since nothing can
  guess it. **It's right** keeps a date as it stands and stops flagging it. Weeks
  where singles and doubles sit a day or two apart are matched up too. Every week
  in *Ranking weeks loaded* has its own **Other…**, so you can rename any week,
  flagged or not.
- **Possible name changes.** When someone drops out of the rankings for good in
  the same week that a name nobody has seen before appears already carrying a
  tournament count, they're usually one person: points and tournaments played
  follow a rename, the username doesn't. Each pair gets a **Merge** button and a **Not the same** button for when they're
different people; dismissed pairs never come back.
- **Weeks with only one tour** are flagged once a season has some of each — the
  two tours run the same calendar, so a week on one and not the other is nearly
  always a post that didn't get pasted.

A country conflict offers three answers. If one code is a typo, **use**
the correct one. If the player genuinely holds several — they moved, or a code
like XXX is meaningful — **accept** each that's right, or **all** at once. There's
no limit on how many, so three or four countries over a career is fine. The
conflict settles once every code seen has been accepted, and a code appearing
later still comes back.

Once you pick a spelling or a country, that conflict is settled and drops out of
the list. Settled ones — chosen spellings, accepted countries, dismissed rename pairs and
confirmed dates — sit in a collapsed *Settled earlier* section at the bottom with
an Undo beside each, so the list above only ever shows what's new.

---

## Pasting draws

Paste the whole tournament post at once — singles and doubles, qualifying and
main draw. With **Discipline** and **Stage** on *Auto*:

- The discipline comes from a heading such as `DOUBLES DRAW AND RESULTS`, and
  applies until the next such heading. It has to say *draw* or *results* too, so
  an ordinary sentence mentioning doubles won't switch it.
- The stage comes from the round itself: `QR1`–`QR3` and `QFR` can only be
  qualifying, everything else is main draw. No dropdown needed.

Match lines are read in whatever shape the thread uses: `|` or a lowercase `l`
between the score and the players, `vs` with or without a full stop, and the
tiebreak written `#SRs:`, `#SR:`, `SR:` or bare `SR`, optionally after a dash,
with its pair joined by `-` or `:`. A seed can come before the name, `(1) Anny
(BLR)`, or after it, `Anny (BLR) (1)`. A line whose tiebreak has wrapped onto
the next line is joined back up before parsing.

Round headings are read in whatever shape the thread uses — `R32`,
`Singles R32 Results`, `Singles - QF Round`, `Doubles - Round 3`,
`Singles Qualifying Round 2 Draw`, `QFR Singles`, `Final Singles` — with the
discipline before or after the round, and BBCode leftovers like `[/B]` ignored.
Rounds can be abbreviated (`SF`), spelled out (`Semifinals`) or given by size
(`Round of 16`, `Last 32`). `R16` and `R32` name the size of the round, while
`R1` and `R2` mean round one and round two — a draw size is a power of two and at
least sixteen, anything smaller is a round number and is resolved from its
position. `Qualifying Final Round` is read as the last
qualifying round rather than the tournament final.
Set either dropdown explicitly to override the detection for a paste that
doesn't say.

Rounds numbered `Round 1`, `Round 2` and so on are worked out from context
rather than the number, because "Round 3" is the last thirty-two in a 128 draw
and the last sixteen in a 64 draw. The numbered rounds run up to the
quarter-final, so the highest-numbered one sits directly before it; where no
quarter-final is named, the size of the round decides. Numbered qualifying
rounds work the same way, with the highest as the final qualifying round.

Because the whole post goes in together, a qualifying final can be settled
against the main draw in the same paste rather than needing it loaded first.

### Nothing is added until you say so

**Read draw** shows what it found before anything is written: the event, the
season, the ranking week, and every round with its match count. A main-draw
round has a known size — the last sixty-four holds thirty-two matches — so a
short round reads *R64 ×30 of 32* in amber and opens itself up automatically.
Every round can be expanded to list the matches actually read, and any line that
couldn't be read is shown in full, which is normally where the missing ones went.
**Add** commits it, **Cancel** discards it. A paste that half-works is worse than one
that fails outright, because the wrong rows go in quietly.

### Checks on the shape of a draw

A draw has a fixed shape, and that's used to catch a misread heading rather than
trusting the words:

- **A slash between two names means doubles.** That's a property of the match,
  so it outranks the heading and the Discipline dropdown, and a heading covering
  both is split in two.
- **A round can't hold more than its size.** The final is one match, the semis
  two, the quarters four, the last sixteen eight. A round holding more has been
  mislabelled, and the count says what it really is; the preview reports the
  correction. Rounds *short* of their size are left alone, since a post can
  simply be incomplete.
- **Every player in a round played in the round before it.** Anyone who didn't
  is counted and reported — *"SF: 1 of 4 players didn't play the round before"* —
  which is the sharpest sign that the rounds haven't lined up.

### When the headings can't be read

If match lines appear with no heading above them, the rounds are worked out from
the draw itself: blocks split on blank lines, then merged while no player
repeats — nobody plays twice in a round, so the first repeat marks the next one.
The sizes then name the rounds, which works the same for a 32, 64 or 128 draw.
The preview says plainly when rounds were inferred rather than read, so you can
check the names before committing.

## Rounds it understands

| Stage | Rounds |
|---|---|
| Main | `F` `SF` `QF` `R16` `R32` `R64` `R128` `R256` `R512` |
| Qualifying | `QFR` (or `FQR`) `QR3` `QR2` `QR1` |

Set **Stage** before adding a draw. If the round names don't match the stage,
the page says so instead of dropping the rows.

## Pasting rankings

The title line is read whichever way round it's written — `Rankings 2026:
January 5th` or `Rankings January 6th 2025` — and the year, the date and the
tour all come from it. Dates are normalised, so "January 6" and "January 6th"
are the same week either way.

### Pasting a whole thread at once

You don't have to add weeks one at a time. Copy as much of the forum thread as
you like — several posts, a whole season — and paste the lot. Each week starts
at its own title line, and anything between titles that isn't a ranking row is
passed over: post headers, join dates, reaction lines, "Weeks at #1" tables,
other people's comments.

A line only starts a new week if a month and day can be read from it, so a post
saying "rankings are going to be a bit late this week" doesn't create an empty
one.

The week-name override only applies to a single-week paste; with several weeks
in the box the page asks you to clear it.

After a bulk paste you get a count of weeks and rows added, and a warning if
consecutive weeks in the same season sit more than three weeks apart — usually
the sign of a post that got skipped. Gaps across the off-season are ignored.

Leave **Tour** on *Auto* to take it from the title. If a title has no year, the
page says so and you can type one into **Season**; without it, weeks from
different years collide.

## Ranking weeks

Each ranking list belongs to a tour — **Singles** or **Doubles** — chosen when
you paste it. They're kept apart everywhere: separate tabs, separate histories,
separate career highs. Only singles weeks can be tagged onto a draw, since only
singles matches carry rank columns.

A week is identified by its tour, season and name together, so "January 5th
2008" and "January 5th 2026" are separate weeks rather than one overwriting the
other. Always set the season when pasting a back year.

Week names like "August 3rd" are read as real dates, so the list, the chart and
"most recent" all follow the calendar rather than the order you happened to
paste things in. A week whose name can't be read as a date is marked *no date
read* in the week manager and sorted to the end — rename it if you'd rather it
sat in sequence.

The **Ranking weeks loaded** panel on the Add data tab lists every week with a
**Remove** button. Removing a singles week that matches were tagged with clears
those rank columns, and you're warned first with a count.

Pasting a week that already exists on the same tour replaces it rather than
duplicating it, and the view jumps to whichever week you just added.

## Seeds

Numeric seeds pass through exactly as written. Entry-status seeds are collapsed,
since the slot number isn't wanted:

| In the draw | Stored as |
|---|---|
| `Q`, `Q1`, `Q2`, `Q3`, `Q4` | `Q` |
| `LL`, `LL1`, `LL2` | `LL` |
| `ALT`, `ALT2`, `ATL` | `ALT` |
| `SE` | `SE` |
| `WC` | `WC` |

`ATL` is folded in as a misspelling of `ALT`. Older data files are cleaned on
load, so you don't need to fix anything by hand.

---

## The rankings tabs

Singles and Doubles are the same page twice, with a switch at the top that keeps
the view, the list or the player. Every view has its own address, and Copy link,
Copy for MTF, Share picture and a CSV.

| View | What it shows | Address |
|---|---|---|
| **Rankings** | One list: moves, points gained since the list before, tournaments and everybody's career high up to then. **What changed** beside it: no. 1, into and out of the top 10, career highs, points gained, climbs and falls, new, back and gone. Search takes old names and countries, without accents. | `#rankings`, `#rankings/2026-03-30` |
| **No. 1s & top 10** | The no. 1s year by year as a picture, then weeks at no. 1 and in the top 10, every reign, most points, biggest climbs, countries and the newest names. | `#rankings/no1` |
| **Year-end** | One season's last list, the top three of every season, and who has finished in the top 10 most. | `#rankings/year-end/2015` |
| **Compare** | Up to four players on one chart, by ranking or points, for a career or one season. | `#rankings/compare/Snowwy/Jaker` |
| **A player** | Career figures, the chart, and a line a season that opens to its lists. | `#rank/Singles/Snowwy` |

Doubles has the same addresses under `#drankings`. A date with no list of its own
opens the list that counted that week.

- **Reigns and runs** are each player's own. In doubles a reign goes on when a
  partner joins or leaves; partners who came and went together share a line. A
  run in the top 10 ends with the first list a player isn't in it.
- **Moves** are the ones posted with the list. Where they don't follow from the
  list before it on the site (that list is missing, or carries another date), the
  page says so and leaves out points gained.
- **Climbs** are from one list to the next, so after a Grand Slam they cover two
  weeks. A climb repeated by a second list counts once.
- **New** is a player's first list ever; **back** is a return.
- **Year-end** counts a season once a list has come out after its last
  tournament. Until then it says "so far".
- A country's weeks at no. 1 count once, even when both partners are from there.
- 2007 to 2010 and February 2006 are estimates, marked "est." everywhere.

## Players who stopped playing

Someone missing from the most recent week isn't ranked any more, so their last
figure is a leaving position rather than a current one. Their
ranking history shows **Now: NR** with the rank they left on, and says so under
their name. Career high, weeks at no. 1 and the rest are unaffected. Compare and
the newest names mark them the same way.

---

## Undoing a mistake

**Matches loaded** on the Add data tab lists every group of matches as it was
entered — event, season, discipline, stage — with a Remove button, so a paste
tagged with the wrong discipline or week can be taken out in one go and redone.
Individual matches have an × in the table.

An **Undo** bar appears after anything is added or removed and takes back that
one step, including any ranks that were filled in at the same time. It's a
single step, not a history — once you do the next thing, the previous state is
gone.

## When a player changes username

On the **Issues** tab, *Same person, new username* points an old name at a
current one. From then on both spellings feed one record — singles, doubles,
titles and rankings alike — and the current name is what's displayed.

Nothing is deleted. The pairing is stored in `data.json` and there's an **Undo**
beside each one.

Two merges are refused: a name that doesn't exist, and two players who have
played each other or partnered each other. If they shared a match they can't be
the same person, so that's a mistake rather than a rename.

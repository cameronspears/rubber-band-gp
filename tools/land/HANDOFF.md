# Land, roads and bridges: handoff

This note is for a Claude Code session that will continue the land work. It may also be merged with a thread about track regulations and bridges, because the two overlap heavily.

**Read all of it before changing `prepareBand`, `spansOf`, `groundSteps`, the run-off, kerbs or bridge geometry.**

---

## 1. The goal

On every one of the 7,500 bench maps, the land should look like a real circuit built into real ground. Close to "1:1 with reality":

- **No ground through the road.** The driver must never clip through earth.
- **No road floating.** Every deck stands on a pier, an abutment or its bank.
- **No cliffs beside the road.** Graded banks are at most 1 in 2, as road builders cut and fill them.
- **Bridges like real overpasses.** They're open underneath, with abutment walls and spill-through slopes down to the road below.
- **Trackside follows FIA circuit rules:**
  - run-off sized by speed;
  - kerbs;
  - debris fences;
  - pit lane;
  - service road.

The FIA rules and the land fight each other. Deep FIA run-off needs flat ground, and hills don't have room for it. Most of the recent work has been resolving that fight.

## 2. How the owner (Cameron) works

- They aren't technical. Answer first in plain short sentences, with before → after numbers.
- "Ship" means: commit, push to main, deploy (GitHub Pages at https://cameronspears.github.io/rubber-band-gp/), then check the live site works. Ask before shipping unless they've said "ship".
- They report bugs by map code: open `https://cameronspears.github.io/rubber-band-gp/#<code>`, for example `#m-27875`, often with a screenshot. **Reproduce in the rendered game, not just the bench.** See section 6.

## 3. Where everything lives (all in index.html)

Pipeline order for one map:

1. **Drop.** A latex band falls and settles. `<size>-<n>` codes are deterministic seeds.
2. **`prepareBand`** builds the road:
   - centre line, 4 m samples (`DS`), arrays `X Z E G L K NX NZ TX TZ`;
   - `E` is the road height, `G` the natural ground, `L = E - G`, the lift;
   - road heights come from the ride solver (`rideSolve`, the `RIDE` constants):
     - crests and dips sized by speed (FIA R = V²/K);
     - at least 7.5 m between crossing roads, through a cosine bump over ±20 samples;
     - bridge ramps up to `GRADE` (12%);
   - kerbs (FIA Circuit Drawing Standard kerb types);
   - run-off / gravel traps, the `RUNOFF` constant (see section 4): `T.GW[i]` is the width at each sample and `T.GS[i]` the side (±1). A trap goes on the outside of corners only;
   - a room check (`room(x, z, i)`) trims traps where another part of the lap needs the ground;
   - street venues get no traps.
3. **`spansOf(T)`** decides where the road is a bridge:
   - the road must stand at least `SPAN_MIN` (4 m) above the ground and pass over another road;
   - `T.span[i]`: 1 on the span, 2 on the 16 m behind each abutment;
   - `T.spanLow`: the lower road's level;
   - `T.abut`: the abutment walls;
   - `T.spanRoad = [lowK, lowD]`: the nearest lower-road sample and its distance (read `T.E[lowK]` live, because heights settle later);
   - a span stretches until the bank at each end can reach the road below at 1 in 2 (spill-through);
   - `SPAN_REACH` is 22 m: the lower road's half-width plus room for kerbs, walls and fans.
4. **`groundSteps(T)`**, the ground grader. It's a generator that yields so each frame stays under 40 ms. On a 5 m grid out to radius R1, plus a coarse 20 m site grid beyond it:
   - **CAP** is a hard ceiling: never above the road line within R0 (half-width + 30 m) or the shelf. `UC` caps ground under a span over a road (deck underside 3.45 m below the road, then a 1:2 slope down to the lower road);
   - **CUT** is a soft ceiling: a cutting's 1:2 bank;
   - **EMB** is a soft floor: an embankment's 1:2 bank;
   - `HI = min(CAP, max(CUT, EMB))`, `LO = min(EMB, HI)`. The ground is the natural land clamped into [LO, HI];
   - shelf: level ground of `SHOULDER` (7.5 m) past the last thing built beside the road. `RUN[side][i]` holds that per side; it includes the trap and the run-off reach;
   - `VERGE` puts the ground 2 cm under the road edge;
   - rounds: if a bank finds no room (EMB well above CAP), it calls `spansOf(T, add)` to turn that stretch into a span and re-grades;
   - **trap fit** (newest): if a trap's bank runs into another road's cutting, `T.GW` is narrowed there and grading re-runs (at most 4 times, `T.trapFit`).
5. **`groundOf(T)` / `T.groundAt(x, z)`**: the graded grid the car stands on and the bench measures.
6. **Drawn on top. The bench never measures this:**
   - the hill mesh;
   - the coast hill layer (`VN.hillside` block, 40 m faces; each corner now takes the lowest ground nearby so a face can't bridge over the road);
   - abutment walls and wings (`abutOf`, `ABUT_D` 5 m, `ABUT_W`);
   - piers (`pillarsOf`, `PIER`);
   - scenery pads (lakes, car parks, pit shelf), added later in `buildScenery`;
   - the sea;
   - the service road (draped on the ground).

## 4. Regulations already encoded, and their land cost

| Rule | Where | Land effect |
|---|---|---|
| Run-off on corner exteriors, 30–100 m by speed (FIA Appendix O 7.8; Safety Bulletin 41 on 20° exit angle) | `RUNOFF = {angle 20, slide 0.7g, min 30, max 100, reach 80}`; trap depth = v² sin(20°) / (2·slide), less 5.5 m for kerb and tyre wall, capped at 80 | **Biggest source of land trouble.** Needs a flat shelf up to 100 m wide on hillsides |
| Run-off tapers 1:2 into straights | prepareBand, after GW | Shelf length along the road |
| Kerbs (FIA Circuit Drawing Standard) | prepareBand `kerb` | Small |
| Pit entry and exit (Appendix O 7.9), paved to the pit wall | ~line 4286 | Pit shelf pad, not benched |
| Debris fence (FIA Standard 3502; 6 m on street circuits) | `debris()` | None |
| Service road behind the barriers | `SVC`, draped on the ground | Follows the ground, so ground defects show on it |
| Marshal posts, extinguishers (Appendix H) | scenery | None |
| Crests and dips R = V²/K | `RIDE` | Road height, so cut and fill depth |
| Overpass: open underneath, abutments, 1:2 spill-through | `spansOf`, `abutOf`, `UC` | Bridge lengths and banks |
| Banks no steeper than 1 in 2 (grass stands at 1 in 1.5 at most) | grader, and the bench's cliff threshold | Width of every cut and fill |

**The coupling to remember:** commit 777142f ("Trackside to the FIA's rules: speed-sized run-off...") from the regulations thread raised cliffs across the bench from 4 to **238,529**. The traps grew up to 100 m wide, and the grader didn't know their shelves were there. Fixes 97a7814 and 88c7a6a brought it down to 190.

**Any change to trap width, kerb width, barrier offsets, bridge clearance or deck depth changes the land. Run the full bench after it.**

## 5. History this round (all on main)

| Commit | What | Result |
|---|---|---|
| 264dbb1 | Ground under a bridge over a road slopes 1:2 down to that road (spill-through) | Earth mound under s-79510's bridge gone |
| 8e91084 | Coast hill layer takes the lowest ground under each 40 m face | Dark wedge of earth through the road at s-79510 gone (the bench couldn't see it; a raycast did) |
| 77d9117 | Road heights solved from the land, "half up, half dug in" | **Shipped and broke about 240 maps**: roads hanging, earth through the road at m-27875. The 148-map sample sets missed it |
| c659c49 | Revert of 77d9117 | m-27875 fixed |
| 777142f (other thread) | FIA run-off, kerbs, pit lane | Cliffs 4 → 238,529 |
| 97a7814 | Grading reaches past trap shelves (fine and coarse grids); trap room search 300 m | Cliffs → 13,660 over 1,716 maps |
| 88c7a6a | Trap fit: traps narrow where their bank hits another road's cutting | **Cliffs 190, creases 820, maps with any problem 333, hangs 12, ledges 4, pokes 0** |

**Rejected ideas, don't retry blindly:**
- solving road heights from the land (77d9117);
- gentler fills everywhere (more land moved, worse elsewhere);
- an "f3d" variant of the trap shrink (worse on the hard set).

## 6. Measuring

All tools run from the repo root. Copy the repo to a folder per version (e.g. `v/base`, `v/try`), holding index.html, lib, textures and tools, so you can compare side by side.

- **`node tools/terrain-bench.mjs <codes...>`**: per-map defect counts. The defect definitions are at the top of that file:
  - poke: ground through the road;
  - ledge: road edge 0.5 m+ above the land;
  - deck: ground through a bridge;
  - hang: deck with air under it;
  - pillar: pier foot in the air;
  - underlump: ground within 1.5 m under a deck;
  - cliff: steeper than 1 in 1.5 within 150 m;
  - crease: a fold in the ground;
  - cliff tags `@<m>` give distance bins, plus `:bridge` and `:two-roads`.
  
  Add `--dump g.json` to get the grid and the defect spots for drawing.
- **`tools/land/par.sh <root> <list.txt> <out>`**: runs a list of maps in 4 parallel chunks and prints totals.
  - `rbad.txt`: 45 maps that a past change broke. Now 3 cliffs.
  - `okset.txt`: 106 maps that were clean, a regression guard. Now 0.
  - `rem.txt`: 42 hard leftovers. Now 34 cliffs, 4 ledges, 1 underlump.
- **`node tools/land/all.mjs <root> <out.json>`**: all 7,500 maps (s 500, m 1000, l 6000). About 80 minutes on 4 cores before the grader was sped up (README, "The circuit is ready when the band lands"); about 2.5 times faster since (16 large drops: 25 s to 10 s), not re-timed in full. Raise the parallelism on a bigger machine. **Mandatory before shipping any grading change.**
- **`node tools/land/above.mjs <root> <code> 0`**: loads the real game in Playwright and raycasts down at every road sample. It reports any drawn mesh (hill layer, pads, walls) above the road. `liveabove.mjs x <code> 0` does the same against the live site. Needs `playwright` installed; output files go to `$OUT` or `./`.
  - **Why it matters:** the bench measures only `groundAt`. Cameron's "earth on the road" reports came from drawn meshes the bench can't see.
  - **Unfinished:** the live check after the last ship. The run was too slow on the cloud box. Run it on l-3770, m-27875 and s-79510.

Order for any change:
1. spot maps;
2. the three lists;
3. the full 7,500;
4. above.mjs on a few maps;
5. ship;
6. curl the live page for a string from the change, then run liveabove.mjs.

## 7. What's left, with leads

1. **190 cliffs on 333 maps.**
   - Worst: l-3125 (48), l-4632 (31), l-5660 (16), l-3721 and l-3982 (8 each). Mostly alpine.
   - In the last breakdown before trap fit, most were within 20 m of bridges (`cliff:bridge`); the rest were where two roads meet (`cliff:two-roads`).
   - Likely cause: a span's abutment bank (EMB) meeting another road's CAP or cutting, with no room for 1:2.
   - Options:
     - lengthen the span until the bank fits (spansOf already does this for its own road; it may not account for a third road);
     - a retaining wall where a bank can't fit, as real tracks do;
     - a viaduct instead of very tall fills (parked idea).
   - For finding causes: `who2.mjs`-style probes that log which road index set LO and HI at a cliff square. That needs a debug hook: `T.dbg = {EMB, CAP, CUT, EI, CI}` in groundSteps.
2. **1 new ledge on l-5736**, caused by trap fit. Look at it.
3. **12 hangs** (decks floating). Get the codes from the full run's JSON.
4. **Parked:**
   - paved slopes under bridges (real overpasses often pave the spill-through);
   - viaducts.

## 8. Working alongside the regulations and bridges thread

- **Shared code:** `prepareBand` (run-off, kerbs, `T.GW`/`T.GS`), `spansOf`, `abutOf`, `pillarsOf`, `groundSteps`. Pick one owner per function at a time, or merge main often.
- Trap fit now changes `T.GW` after prepareBand. Code that reads trap width (painted run-off shader, fans, stands, service road) must read it after grading, or it'll draw run-off where the land shrank it.
- Bridge geometry constants (`SPAN_MIN`, `SPAN_REACH`, `ABUT_D`, `ABUT_W`, the 1.45 m deck depth, 3.45 m under-deck cap, 7.5 m crossing separation, `GRADE`) are all coupled to the grader and the bench's wall and ledge rules. Change one, rerun everything.
- Featured tracks (`FEATURED` in index.html, re-hunted with `tools/seed-hunt.mjs`) depend on the land and road. Re-hunt after big land changes.

---

## 9. Update, 5 December 2026: barriers, the scenery regrade, the grass

Done in the barrier thread (see "No way off the circuit" in the README):

- **`node tools/escape-bench.mjs`** drives a car off the road everywhere, in real Chrome, and fails on any escape. Run it after any change to barriers, parapets, the pit lane, the tunnel or the grader. All 11 featured tracks and l-75961: 0.
- **The scenery regrade must not change the built road.** `buildScenery` grades again with `T.reach` (pit lane, tunnel, service road). Parapets, decks and gravel are built before that, from the first grade. The regrade used to add spans (l-2829: 229 samples) and dig ditches inside the barrier. Now:
  - `T.R1` pins the grading radius to the first grade's (a wider radius alone moved spans all round the lap);
  - after the regrade, any sample whose span, trap width or verge changed removes the service road near it (60 m, then 150, then 400) and grades again. `T.shelfFit = [rounds, samples left]`; the second number must be 0.
  - **The bench never sees this pass.** terrain-bench measures the first grade only. escape-bench prints shelfFit.
- **Barrier rules** (`bars` in buildScenery): boards also cover each end of a tyre wall; the barrier overlaps a parapet's and a tunnel's first sample; it is hard against the edge behind an abutment (`T.span === 2`); roads overhead don't stop it (`clearUnder`); it stands where the ground is still level (`level`); its collision wall is at least as tall as drawn (`top`).
- **Grass:** the ground shader is at the 16-texture limit. Adding one sampler to `groundMat` blanks the grass on cards that enforce it. The harbour mirror now reads its hit mask from the mirror's alpha (0 only on the sky) instead of a depth texture.
- `above.mjs` needs Playwright. The same check runs without it through the Chrome on the machine; see how escape-bench starts Chrome.

Not done: section 7 (cliffs, the l-5736 ledge, hangs). The l-5736 ledge is 0.51 m against a 0.5 m threshold, on a 46 m bend where the road's grade goes from 17% to 7% in 30 m; capping the verge's `sink` did not move it.

## 10. Update: retaining walls

- **`retainOf(T)`** (beside `pillarFoot`) finds every step no bank could fit: out along each sample's normal, the first stretch rising or falling more than 1 in 1.5 across a 5 m square. It returns the wall runs and `cover`, the ground squares they hold. `groundEdges` draws them (concrete tiers, grass terraces in `groundMat`, a collision wall); terrain-bench counts `cover` as walled, like abutments.
- It changes no grading. The step is still in `groundAt`; the wall and its level top hide it. Nothing drives there: it is behind the barriers.
- Tall walls step forward onto the level ground in front (`RETAIN.step`), never back up the slope: following the hidden slope let grass poke through the faces.
- Cliffs: five worst maps 111 to 6; rem.txt 34 to 3; rbad.txt 3 to 2; okset.txt 0.
- Left: steps beside a bridge's deck (within 12 m of a span: abutment ground), and a few slopes just over 1 in 1.5 that are not a clean step. Trees and fans are not kept off the walls yet.
- The bench sees the first grade; the game's final grade can differ (l-3125 has 41 wall samples in the bench, 20 in the game). Count the game's with `retainOf(track).cover` in the browser.

## 11. Update: decks, run-off, hangs (same day)

- **`DECK = 2`**: a road is a parapet-walled deck only 2 m or more above the land, or on a span. It was 0.25 m everywhere (`T.L[i] > 0.25` in ten places and two tools). Lower road is on a widened fill: barriers, traps, verge. Run-off (trackside-bench): 30 m+ on 37% to 47% of corner length. This changes `T.GW`, so it changes the land: rerun the lists and the full bench after touching it.
- **Hangs: 12 to 0** by `approachWalls(T)`, drawn in `groundEdges` and read by terrain-bench. Two grading fixes were tried first and rejected: extending spans over them (`nearSpan`) took rem.txt's cliffs from 3 to 13; letting a raised road's footprint win over the under-span clearance put ground within 1.5 m of long viaducts (underlump 1 to 7 to 10). Don't retry those blindly.
- **Ledges: still 4** (l-2131, l-2231, l-5736, l-5980). Capping the verge's `sink` at 0.30 to 0.34 clears three of them and puts ground through the road on l-2231; at 0.37 nothing changes. Left alone: a 0.5 m ledge gets a wall, a poke does not.
- **Cliffs:** retaining walls now also run beside decks (`retainOf` no longer skips span samples). rem.txt is at 0 to 1.
- **`T.dbg = { EMB, CAP, CUT, EI, CI }`** is set by groundSteps: which stretch set each square's limits.
- Full-bench totals before this section's changes: cliffs 66, creases 608, hangs 12, ledges 4, pokes 0 over 7,500 maps (it was 190 / 820 / 12 / 4 / 0).
- **Full bench after everything in this section** (7,500 maps): cliffs 34, creases 443, hangs 0, underlumps 0, pokes 0, decks 0, ledges 11 on 4 maps (l-4216 6, l-2231 3, l-1703 1, l-2131 1), maps with any problem 295. The ledges rose from 4 because road on low fill is now judged as road on the ground: an edge standing 0.5 m over the land counts, where a deck's side did not. Each gets groundEdges' retaining wall in the game.

## 12. Update: the grader's speed (6 December 2026)

- `groundSteps` gives the same ground, bit for bit, about 3 times faster. Checked by fingerprint on 789 maps (road arrays, racing line, `T.gg.H`, `T.GW`, `T.span`), and on 12 full builds in Chrome after the scenery's regrade.
- **What to know before editing it:**
  - `put` reads each stretch's values once, above its loops. Its bank test first uses `max(ov, lat)` in place of the true distance: that is never smaller, so it only skips squares the bank could not win.
  - `hyp(a, b)` is `Math.hypot` for two non-negative lengths, written out as V8 computes it. Don't swap it for `Math.sqrt(a * a + b * b)`: the last digit differs and maps change.
  - `T.gFirst` is the last grade's first pass (before any round). A later grade on the same grid copies it and redoes only the squares reached by stretches whose shelf (`RUN`), span, under-span clearance or road height changed. `buildTrackMeshes` frees it after the scenery.
  - `redo(i, only, rows)` resets every square stretch `i` reaches; the rounds and the kept first pass both use it.
- `prepareBand`'s room check lists the other parts of the lap near each trap once (`others`), then tests each metre against that list.
- `indexTrack`'s grid is a flat table in lap order: `T.gap` visits samples in the same order as before.

## 12. Update, 6 December: kerbs, the pit lane, traps before spans

- **`skirts()`** now draws a stretch's sides and ends as `strip()` draws the stretch (from every sample that has it to the next). Kerb ends had no side.
- **The scenery's shelf fit (buildScenery) no longer gives up the pit lane's reach.** It did in its second round, and buried the lane (The esses, s-1990). Now: `laneReach(i)` (the lane, two samples either side) is kept; the paddock's wider ground (`padk`, hw + 43) is wanted, not needed, and goes whole or not at all; traps may narrow in this pass (`T.trapFit` starts again at 0), and when one does, `T.regravel` has buildTrackMeshes lay the gravel again and `mkBars()` moves the barrier in.
- **groundSteps: `trapFirst`.** Road at grass level whose trap's shelf finds no room narrows the trap before it is made a span. This is in the first grade too, so it shows in terrain-bench: the three lists are unchanged (rem 1 cliff, rbad 2, okset 1).
- **escape-bench** now also reports the ground over the pit lane (over 0.1 m fails) and, in `T.shelfFit[2]`, which samples the shelf fit left changed and how.
- Left: s-1990 keeps 3 samples of a bridge over its pit lane that the shelf fit lengthened (their deck is drawn as a block, not on girders); l-21152 one sample's verge dips.
- **Corrections to the above, same day.** `trapFirst` runs only in the scenery's grading (`T.trapFirst`), and only in its last rounds and for the traps beside the trouble (`T.trapMask`): in the first grading it left a ring of steep ground on l-4795 (258 squares; the full bench caught it, the three lists did not), and let loose in the scenery's it took a third of Rollercoaster's gravel. `T.reach` is now the shelf without the gravel (the grader takes a trap's width from `T.GW`): told the trap's first width too, it kept 43 m level for a trap it had narrowed to nothing. First grade: identical to the full bench of section 11 on 300 maps compared one by one.
- **Kerbs:** fast sweepers (220 to 600 m) get them; painted run-off starts at the road's edge where its side has no kerb. trackside-bench reports kerb where the line runs at the edge.
- **Full bench on the code as shipped after all of section 12** (7,500 maps): cliffs 34, creases 443, ledges 11, hangs 0, underlumps 0, pokes 0, maps with any problem 295. Identical to section 11's.
- **edge-bench: all twelve tracks clear** (0 open, 0 poke, 0 sunk). It now takes the pit lane's edges from `T.pitLane` (it assumed 5.6 to 19.5 m out, and flagged the entry lane's taper on s-1990).
- **race-bench before and after the fast-corner kerbs** (120 races): no spins either way, CPU time off the road 6 s to 5 s, winner's lap 77.0 to 76.8 s.
- **groundEdges walls any deck built as a block over air** (`T.gird` is how each raised sample was built), not only behind an abutment: the shelf fit can lengthen a bridge after it is built. `T.shelfFit[3]` counts only verges dug away inside the barrier; a bridge that grew is listed, not failed. Tried and dropped: building low fill with a lost bank as a deck (`fillDecks`) cleared 8 of the 11 ledges in the bench and brought l-2829's phantom bridge back in the game.

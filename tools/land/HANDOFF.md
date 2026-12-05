# Land and road: handoff

Paste the prompt below into Claude Code on your machine, in this repo, on an up-to-date `main`.

---

Continue the land-and-road work in rubber-band-gp. Goal: on every map, the ground beside, under and around the road should look natural and real, with no cliffs, no earth poking through the road, and no road floating in the air.

## Where things stand (live on main as of 85aceb2)

- **Ground grading** lives in `index.html`: `groundSteps`, `put`, `groundPass`, `spansOf` and `prepareBand`.
  - CAP is hard within R0 (half the road width + 30 m) or the shelf. CUT and EMB are soft.
  - `HI = min(CAP, max(CUT, EMB))`, `LO = min(EMB, HI)`.
  - The fine grid uses a radius R1. A coarse 20 m site grid sits beyond it.
- **Recent fixes, all shipped:**
  - A spill-through cap under bridges that cross another road (`T.spanRoad`, `UC`).
  - The coast hill layer sampling the lowest ground nearby (`VN.hillside` block), so it no longer pokes through the road.
  - Grading reaches past gravel-trap shelves (the `RUN` array, used in both the fine and coarse grids).
  - The trap room search looks 300 m out.
  - **Trap fit:** a loop that narrows `T.GW` (gravel trap width) when a trap's bank runs into another road's cutting. The guard is `T.trapFit < 4`, and the loop re-runs `groundSteps`.
- **Full bench, 7,500 maps, live before → now:**

  | Problem | Before | Now |
  |---|---|---|
  | Cliffs | 13,660 | 190 |
  | Creases | 28,692 | 820 |
  | Maps with any problem | 1,716 | 333 |
  | Hangs | 14 | 12 |
  | Ledges | 3 | 4 |
  | Pokes | 1 | 0 |

## Tools (tools/land/)

- `node tools/terrain-bench.mjs <codes...>`: the bench. It prints `JSON` lines per map: cliff, crease, hang, ledge, poke and so on, with cliff tags `@<distance>`, `:bridge` and `:two-roads`.
- `tools/land/par.sh <root> <list.txt> <out>`: runs the bench over a list of maps in 4 parallel chunks and prints totals. `<root>` is a folder holding a copy of the repo (index.html, lib, textures, tools). Copy the repo to `v/<name>` to compare versions side by side.
- `node tools/land/all.mjs <root> <out.json>`: all 7,500 featured maps. About 80 minutes on 4 cores; faster with more cores, so raise the parallelism inside it.
- `node tools/land/above.mjs <root> <code> 0`: loads the real game in Playwright and raycasts down at every road sample. It lists any drawn mesh above the road. **The bench only measures `groundAt`, so it misses drawn meshes such as the hill layer. Always check reported fixes in the rendered game too.**
- Lists:
  - `rbad.txt`: 45 maps that a past change broke.
  - `okset.txt`: 106 maps that were fine (a regression guard).
  - `rem.txt`: 42 hard leftover maps.
  - Current totals: rbad 3 cliffs, okset 0, rem 34 cliffs and 4 ledges.

## Rules learned the hard way

- Run the **full 7,500** before shipping any grading change. A change once passed the 148-map sets and broke about 240 maps live.
- After shipping, confirm the live site serves the new code. Then run above.mjs (pointed at the live URL) on a couple of maps.

## Next work, in order

1. **The remaining 190 cliffs.** Most are within 20 m of bridges (`cliff:bridge`) or where two roads meet. Worst maps: l-3125 (48), l-4632 (31), l-5660 (16), l-3721, l-3982 (8 each). Mostly alpine.
2. **One new ledge** on l-5736, caused by trap fit. Look at it.
3. **12 hangs** (road floating). Find them with the full run's JSON.
4. **Parked ideas:** viaducts instead of very tall fills, and paved slopes under bridges. Gentle fills were tried and rejected.

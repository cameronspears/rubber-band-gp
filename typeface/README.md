# Rubber Band GP type trials

Open [the live comparison](specimen.html) in a browser. All five rows share one simulated lap. Try **Phone sizes** and watch the gap cross zero. **Reset** pauses all five rows at 1:28.046. If you prefer reduced motion, press **Play** to start.

The first row pairs **A for timing and B for the title** with Spears Sans for driver names and menus. These are working labels. The game still uses its original fonts.

| Study | What to look for | Width of `1:28.046` at 15 px |
| --- | --- | ---: |
| A · Compact | Upright figures, open 4, matching cuts on 0 and R | 57.480 px |
| B · Wide italic | Wider letters with a 10.76° forward lean | 67.740 px |
| C · Familiar | Spears Sans letters, a new 1, and square timing marks | 64.140 px |
| Spears Sans | Original game font with equal-width digits | 64.755 px |

## Why these shapes?

- [Luke Timothy and Marc Rouault’s Formula 1 family](https://marcrouault.fr/formula-1) gives headlines and short text separate designs. That led to the split between B and A.
- [F37 and Pentagram’s MotoGP project](https://f37.com/custom-fonts/moto-gp) carries the logo into the alphabet. Here the clipped corner repeats across the game’s initials, the zero, and the decimal point.
- [MIT AgeLab’s driving study](https://dspace.mit.edu/entities/publication/4948fb80-e605-4714-89e1-79cd2d002db1) found that type choice affected glance time for some drivers. I kept the distinct I, l, and 1 and the familiar lowercase shapes in driver names. The study tested different fonts. We haven’t measured how quickly players read these.
- [Formula 1’s live timing team](https://www.formula1.com/en/latest/article/you-speak-we-listen-the-latest-f1-live-timing-improvements.G9HzG04abEZ7wSosVjUfg) removed repeated fades from gap updates. The comparison changes values in place and shows the sign even when color is hard to see.

## What changed in the numbers?

[HarfBuzz](https://harfbuzz.github.io/) measured 60 lap times, 200 signed gaps, and 221 speeds per font. In Spears Sans, switching between + and − changed the gap’s width by 0.45 px at 15 px (weight 600, equal-width digits on). Each study held the same width across all 200 gaps. Lap times and three-digit speeds already held steady in Spears Sans.

The table gives the width of `1:28.046` before the browser rounds it to screen pixels. A saves 11.2% of the original width. The comparison uses the game’s timing, speed, and gear sizes. The titles scale to fit each row.

## Rebuild

Run `python3 build.py` from this folder with [FontTools](https://fonttools.readthedocs.io/) and Brotli installed. It reads [the game’s Spears Sans](../fonts/SpearsSans.woff2) and writes six web fonts here, two weights per study. The [SIL Open Font License](OFL.txt) covers the fonts. The source font comes from [Cameron Spears](https://github.com/cameronspears/spears-sans), with work from Vercel and the Braille Institute.

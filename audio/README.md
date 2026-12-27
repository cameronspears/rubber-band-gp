# Race audio

Rev on the grid and hold the throttle through lights out. You'll hear the revs dip as the clutch bites, then rise as you pick up speed. The game follows the crankshaft of each car, including your rivals.

A live engine model plays while the recordings load. If `engine.js` takes a while, the game plays short loops from the same recordings in `grid.js`. Each engine finishes its current exhaust pulses and blends in the longer takes as they arrive. The credits and licenses below cover the recordings in both files.

## Team radio

Choose **Voices**, **Text only**, or **Off** under **Settings → Team radio**. The grid stays quiet. Listen for a rival who gets a place back or takes a second hit from you. If two drivers squeeze each other nearby, you might hear both sides of the argument.

Each driver has 10 in-race calls and two finish reactions generated with Sound. The seven files use the drivers’ three-letter codes, such as `PIM.js` for Lars Pimm. Each file holds one compressed clip per call. Keep its keys in sync with the captions in `TEAM_RADIO` in `index.html`. Run `node tools/sound-bench.mjs` to check the clips, the quiet period after a pass, and the timing of replies.

The game decodes each clip as needed. The helmet mic vibrates with the speaking driver’s engine, cornering, braking, and bumps. The game lowers the engine and music during speech, with the biggest reduction around 1,800 Hz. Music plays in menus and after a win. You can switch it off separately.

## Recordings

Edvvc recorded three V10s at Goodwood. The originals and our edits share the [CC BY-SA 3.0 license](https://creativecommons.org/licenses/by-sa/3.0/). We filtered four sections and lined up the exhaust pulses with the crankshaft. We also balanced the left and right channels so your own engine stays centered as a rival passes.

| Car | Recording | Local file |
| --- | --- | --- |
| Williams-Renault FW18 | [Goodwood 2010](https://commons.wikimedia.org/wiki/File:Williams-Renault_FW18_(1996).ogg) | `fw.ogg` |
| Red Bull-Cosworth RB1 | [Goodwood 2010](https://commons.wikimedia.org/wiki/File:Red_Bull-Cosworth_RB1_(2005).ogg) | `rb.ogg` |
| Cosworth STR1 | [Goodwood 2009](https://commons.wikimedia.org/wiki/File:Red-Bull-Cosworth-STR1-2006-David-Coulthard.ogg) | `str.ogg` |

Heigh-hoo recorded four V10s on the back straight at Suzuka in 2003 and released them under [CC0](https://creativecommons.org/publicdomain/zero/1.0/). We removed the pitch sweep as each car passed the microphone and separated the rush of air from the engine note. The game uses the speed and position of each car to put both back into the race.

| Car | Recording on Freesound | Local file |
| --- | --- | --- |
| Ferrari F2003-GA | [Heigh-hoo](https://freesound.org/people/Heigh-hoo/sounds/14830/) | `14830.mp3` |
| McLaren MP4-17D | [Heigh-hoo](https://freesound.org/people/Heigh-hoo/sounds/14829/) | `14829.mp3` |
| BAR Honda 005 | [Heigh-hoo](https://freesound.org/people/Heigh-hoo/sounds/14832/) | `14832.mp3` |
| Minardi PS03 | [Heigh-hoo](https://freesound.org/people/Heigh-hoo/sounds/14828/) | `14828.mp3` |

Two recordings supply the brief bursts you hear when you shift or lift off the throttle. We isolated 80 milliseconds at a time, filtered out the steady engine note and adjusted the levels. The game varies the playback speed and lets the last burst fade under the next one.

The Audi recording has a second microphone over the engine. We filtered out the steady pitch across 138 cycles and kept the small changes from one firing to the next. You can hear them best from the cockpit when you lift.

| Recording on Freesound | Use in the game | License | Local file |
| --- | --- | --- | --- |
| [VLN race at the Nürburgring](https://freesound.org/people/Dominik_W/sounds/350672/) by Dominik_W | Three bursts at gear changes | [CC0](https://creativecommons.org/publicdomain/zero/1.0/) | `350672.mp3` |
| [Audi R8 Idling Reving Backfire](https://freesound.org/people/Jonas_Jocys/sounds/457733/) by Jonas Jocys | Engine noise and nine exhaust pops | [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/) | `457733.mp3` |

The twelve recordings in `field.js` are [CC0](https://creativecommons.org/publicdomain/zero/1.0/), free to use even commercially. The first six play in 12-second loops. The gravel and spray follow the speed of the car. The game measures water under the left and right tires separately, so you can hear which side hit a puddle. Hit a steel rail hard and you'll hear metal buckle.

Listen for a soft scrub as you approach the limit in a tight corner. It builds to a high squeal when the front tires slide. The rear tires make a lower sound when they slide or spin. As weight shifts onto a tire, its pitch drops.

When two cars rub sides, the sound follows how hard they press together and how fast they slide past each other. We mixed the sound of sliding plastic parts with a recording of a tire rubbing against a pier.

| Sound | Source on Freesound | Local file |
| --- | --- | --- |
| Forest birds | [Magnesus](https://freesound.org/people/Magnesus/sounds/723913/) | `birds.mp3` |
| Wind in Spain | [PLukx](https://freesound.org/people/PLukx/sounds/256125/) | `wind.mp3` |
| Surf | [klangfabrik](https://freesound.org/people/klangfabrik/sounds/428088/) | `sea.mp3` |
| Street traffic | [Colonnades](https://freesound.org/people/Colonnades/sounds/805343/) | `city.mp3` |
| Rain at Lake Tahoe | [deadrobotmusic](https://freesound.org/people/deadrobotmusic/sounds/687087/) | `rain.mp3` |
| Busch Stadium crowd | [tylermyers1992](https://freesound.org/people/tylermyers1992/sounds/649156/) | `crowd.mp3` |
| Front wheel on gravel | [Félix Blume](https://freesound.org/people/felix.blume/sounds/685231/) | `gravel.mp3` |
| Car on wet pavement | [tymur_hryhorian](https://freesound.org/people/tymur_hryhorian/sounds/768514/) | `puddles.mp3` |
| Metal impact | [craigsmith](https://freesound.org/people/craigsmith/sounds/675466/) | `metal.mp3` |
| Chrysler LHS tires | [audible-edge](https://freesound.org/people/audible-edge/sounds/71739/) | `circle.mp3` |
| Plastic parts sliding | [gokalp_gonen](https://freesound.org/people/gokalp_gonen/sounds/640592/) | `640592.mp3` |
| Tire against a pier | [kyles](https://freesound.org/people/kyles/sounds/450257/) | `450257.mp3` |

## Rebuild the audio

The game includes `engine.js`, `grid.js` and `field.js`. To rebuild these files from the recordings, install FFmpeg and Python with NumPy and SciPy. Save the three Goodwood recordings and the high-quality Freesound MP3 previews in one folder under the names above. From the project root, run `python3 tools/bake-sound.py /path/to/recordings`. Add `--engine` to rebuild only `engine.js` and `grid.js`.

Run `node tools/sound-bench.mjs index.html /tmp/lap.wav` to save a 75-second drive. Play `/tmp/lap.wav` to hear it. The test leaves out the crowd and weather so you can compare the same lap across changes.

Run `SWEEP=1 node tools/sound-bench.mjs` to check the pitch of all ten teams at seven engine speeds.

# Rubber Band GP

**Drop a rubber band. Race the shape it lands in.**

**[Play it in your browser](https://cameronspears.github.io/rubber-band-gp/)**

![A blue latex band lying on grass in two loops, twisting from flat to on-edge](docs/landed.jpg)

Hold up an exercise band, let go, and watch it fall. However it lands becomes a Formula 1 circuit, complete with kerbs, gravel traps, grandstands and a bridge wherever the band crossed itself. Then you race it.

Every drop is different. Every drop is a real physics simulation. Nothing about the track is designed by hand.

| The drop | The circuit | The race |
|---|---|---|
| ![The band falling through the air](docs/fall.jpg) | ![The finished circuit seen from above, a figure-eight with a bridge](docs/circuit.jpg) | ![Chase view of the F1 car heading for a bridge, with braking chevrons ahead](docs/race.jpg) |

## Play it

Play at **<https://cameronspears.github.io/rubber-band-gp/>**, or run it yourself. It's one HTML file with no build step.

```bash
git clone https://github.com/cameronspears/rubber-band-gp.git
```

```bash
cd rubber-band-gp && python3 -m http.server 8000
```

Then open <http://localhost:8000>. Opening `index.html` straight from disk also works, without the photo-scanned textures (browsers block them from disk).

### The chase

Every band is new, so a lap time on its own means nothing. What does mean something is how far your lap is off the car's limit lap: the fastest the car could go round that band, in that weather, which the game works out for every track. That gap is your **pace**, and it reads the same on every band.

Seven rivals stand between you and the limit, from Lars Pimm (16% off) to Marta Snell (1.5% off). Beat a rival's pace on 3 different bands to pass them. The track screen shows the next rival's time on that band, and in Solo their ghost races you. Following the braking line perfectly gets you past the first two. After that you have to brake later than the line. Clean laps only, and rewound laps don't count. Your pace on the start screen is the average of your 5 best bands.

**How hard the rivals are.** Pick Solo (a time trial against a ghost), Club (easy) or Pro (the fastest) under **Rivals**, in **Settings** on the start screen or on the track screen before you race. Settings also holds driving aids and the gearbox, so everything you set once is in one place.

**Today's band** is the same track for everyone each day. Set a clean lap and share your result: a row of squares showing which rivals you beat, with no spoilers.

### Time of day

Race at **dawn**, in the **day**, at **sunset** or at **night**. Pick it on the track screen, next to the weather. It changes how the race looks, never the lap times or medals, and the game remembers it.

![The same circuit at dawn, day, sunset and night](docs/time-of-day.jpg)

Each one is a fixed look, tuned once, like the time presets in Forza Horizon and Gran Turismo 7:
- **Dawn**: a low sun under a real photographed sky, lilac with pink high cloud, and mist lying in the valleys.
- **Day**: the measured afternoon light from [The light is measured](#the-light-is-measured).
- **Sunset**: a low 2,700 K sun under a real photographed sky of golden high cloud. Long shadows and walls that glow.
- **Night**: floodlit like Singapore's and Losail's night races. Poles 16 m tall stand behind the fences every 32 m, and their lamps glow and flare. The light falls in pools from those lamps, worked out once per track the way games bake lights into a lightmap, so it fades past the fences and up the walls. Where no pole fits, on a bridge or past the pits, lamps hang overhead instead, so no part of the lap is dark. Underpasses and the tunnel get their own bright lamps. The world beyond goes dark, windows light up one by one, and above it all is a navy sky with stars, a moon, and the glow of the lights near the horizon.

**Real skies when the sun is low.** Dawn and sunset use photographed skies (CC0 "pure sky" panoramas from Poly Haven) instead of the drawn one. The drawn sky could only tint one day's cumulus orange or pink, which looked painted: real low-sun skies are mostly blue or lilac, warm only round the sun, with different clouds. Each photo is turned so its sun sits where the game's sun is, set to the same total skylight as the drawn sky at that hour (measured), and the haze takes the photo's own horizon colour. The photo also lights the scene, since the paint, puddles and sky-light bake all read the sky. Each is a 2.6 to 3 MB lossless webp, loaded only when you pick that hour: log encoded over just its own range and dithered, as the first lossy 130 KB versions showed bands and blocks in smooth cloud. By day the drawn sky stays: a clear-sky photo lost to it (see [Judged against photos](#judged-against-photos)).

The sun, the clouds' shadows, the haze, the light baked into each track, and what the paint reflects all move together. A low sun needs the camera to open up, as a real one would: about 1.5 stops at dawn and 1.7 at sunset.

### The screen while you race

Borrowed from the best: a timing strip at the top like F1 TV's, with your position big (as Mario Kart does), the lap clock, three mini-sector bars and your gap to your best lap. Each sector flashes its split in words for 3 seconds: purple for a personal best, green for close, yellow for slower. The running order shows the leader and the cars either side of you, and the whole field for 8 seconds each time you start a lap. Speed and gear sit in a round rev dial in the bottom corner, out of the car's way, like Forza Horizon's. The key hints leave after 10 seconds of driving and come back for a while after you pause.

### Controls

| Action | Keyboard | Controller | Phone |
|---|---|---|---|
| Steer | Left / right or A / D | Left stick | Arrow buttons |
| Accelerate | Up or W | Right trigger (or A) | Gas |
| Brake and reverse | Down, S or Space | Left trigger (or B) | Brake |
| Shift up, down (manual gearboxes) | E, Q | Right bumper, left bumper | + and − |
| Clutch (hold, clutch gearbox) | Shift | A | Clutch |
| Rewind (hold) | Backspace | Y | Rewind button |
| Back on track | R | X | |
| Braking line on or off | L | Left bumper | Pause menu |
| Camera (chase, T-cam, far chase) | C | Right bumper or View | |
| Sound on or off (volume in the pause menu) | M | | Pause menu |
| Pause | Esc or P | Menu | Pause button |

**Gearbox.** Pick it on the track screen or in the pause menu. **Automatic** shifts itself. **Manual** is a real F1 car: you shift, and the car works the clutch, blips your downshifts, refuses a downshift that would over-rev, and drops to a low gear before you stall. **Clutch** hands you all of it: hold the clutch to change gear, rev it up and let it out to launch, blip the throttle to match revs on the way down, or stall it. You start in neutral. In both manual modes the rev dial round the gear becomes an F1 wheel's shift lights: green, yellow and red as the revs climb, all blue to shift. They learn your reaction time, so the blue comes on early enough for you. Click your downshifts as early as you like: each one waits and goes in the moment the revs allow. The bumpers become paddles, so the braking line moves to the d-pad (up) and the camera to View.

**Controllers.** Xbox, PlayStation, Switch Pro, 8BitDo and most other pads work as soon as you press a button. Menus work like a console racer's: up and down walk every item in order and wrap round, so nothing is ever off to one side; left and right change a setting, A picks, B goes back on every screen, and the bottom of each menu shows your controller's own buttons. Wheels move with their d-pad; a wheel without one moves by turning, any button picks, and your pause button goes back. On a keyboard the arrows, Enter and Esc do the same. On-screen hints switch to your controller's own button names. In Chrome and Edge you can feel the car through the pad (see below). Set rumble to full, soft or off in the pause menu, or in Settings on the start screen (Options or Menu opens it).

**What you feel.** Copied from how Forza, Gran Turismo 7 and the F1 games use a pad, then tuned with a robot driver that laps the track and logs every rumble command. Clean driving is quiet, so the moments that matter stand out:

- **Speed:** a tick from each tarmac joint every 25 m, coming faster the quicker you go.
- **Fighting the car:** a low, grainy weight in your left hand that grows with cornering load and speed, and a judder when stability control has to catch a slide.
- **Track:** kerbs one stripe at a time, strongest on the side you hit them. Grass and gravel each have their own feel.
- **Car:** a thump on every upshift, a blip on downshifts, the rev limiter bouncing, ABS pumping when you brake hard mid-corner, and impacts.
- **The grid:** still while you rev, then one thump at lights out. A pulse that grew as you revved felt to a play tester like a warning, as if she was doing something wrong.

**PS5 triggers.** Browsers can't reach the DualSense's adaptive triggers on their own. In Chrome or Edge, turn on **PS5 triggers** once, in Settings on the start screen or in the pause menu, and pick your controller. After that they reconnect by themselves whenever the controller pairs or wakes, until you turn them off. The brake then firms up as you squeeze it and judders under ABS. The throttle gets a light spring and shakes with wheelspin, the rev limiter and each upshift. On Xbox controllers under Windows, the triggers buzz for ABS, wheelspin and upshifts instead.

Big moments briefly quiet the background textures. Rumble motors don't turn at all below about 15% power, so every cue is lifted above that, and events start with a short kick.

**Wheels and pedals.** The first time you use a wheel, a 20-second setup asks you to turn it, press each pedal, and pick buttons for pause and rewind. With a manual gearbox it also asks for your shift paddles, and with the clutch gearbox your clutch pedal. It learns how far you turn for full lock, works with pedal boxes plugged in separately, and remembers your setup. Run it again any time from the pause menu. Browsers can't drive a wheel's force feedback motor, so wheels stay light.

Every track has a code like `m-204` (size and seed) in the page address. Send someone the link and they get the exact same drop, the same circuit and the same physics. Your best lap and a ghost of it are saved in your browser per track.

**Featured tracks.** Not sure which band to drop? The start screen has 11 featured tracks from 25,500 simulated drops, and all 11 are shaped like real F1 circuits. Every drop is measured against 20 real circuits from the [TUM racetrack database](https://github.com/TUMFTM/racetrack-database), driven by this game's own car (it laps Monza in 1:16.9, against a real pole of about 1:18.8). The featured tracks come from the 16 drops that sit inside the range of all 20 real circuits on every measure: lap length, corners per km, longest straight, average speed, braking zones, heavy braking and how much the road turns, with one loop and at most one bridge. Each is the standout of its kind: the most like a real circuit, a power circuit, the most technical, the stop-and-go, a figure of eight like Suzuka, the most hairpins, the twistiest and more. Each note names the real circuit it is closest to, and each shows a map of its circuit before you pick it.

The featured list belongs to the current drop physics: change the band and every track changes. After any change to the drop, run the check (about 5 seconds). If it reports changed tracks, run the hunt, which rewrites the list in `index.html`. A change to the drop rarely moves a band far: across a day of road-height changes, 99% of bands kept their exact circuit. So after a change the hunt re-drops only the 1 in 20 bands that were near real F1 last time: 7 minutes on 4 cores instead of 82 for all 25,500, with the same 11 picks. `--full` drops every band. Most drops are large bands, because only large bands make laps as long as F1's. Every drop it measures is kept in `tools/.seed-cache.json`, keyed by the exact game code that made it, so changing the picker and hunting again takes about 3 seconds. Neither needs anything installed beyond Node.

| Featured tracks, measured against 20 real F1 circuits | Before | Now |
|---|---|---|
| Drops in the hunt | 7,500 | 25,500 |
| Drops inside the real range on every measure | 3 | 16 |
| Featured tracks shaped like F1 (the rest were novelties) | 9 of 11 | 11 of 11 |
| Inside the real range on every measure | 0 of 11 | 11 of 11 |
| Measures missed, all 11 tracks together | 20 | 0 |
| One bridge at most | 9 of 11 | 11 of 11 |
| Average lap | 5.0 km | 4.9 km |

```bash
node tools/seed-hunt.mjs check
```

```bash
node tools/seed-hunt.mjs
```

```bash
node tools/seed-hunt.mjs --full
```

## Measured, not guessed

The rule for this project: if the real world has a number for it, use the number, then check the simulation against it.

### The band is real latex

The band is the lightest band in a typical 5-pack of mini exercise bands: about 60 cm around, 5 cm wide, 0.35 mm thick, natural latex.

| Property | Value | Source |
|---|---|---|
| Young's modulus | 1.5 MPa (published range 1 to 5) | [NETZSCH](https://analyzing-testing.netzsch.com/en/polymers-netzsch-com/elastomers/nr-natural-rubber) |
| Density | 920 kg/m³ | [NETZSCH](https://analyzing-testing.netzsch.com/en/polymers-netzsch-com/elastomers/nr-natural-rubber) |
| Size | 600 × 50 mm around, 0.35 mm thick (packs run 0.35 to 1.1 mm) | [latex 5-pack](https://www.desertcart.co.th/products/190154573), [Bells of Steel](https://bellsofsteel.us/collections/summer-sale/products/mini-bands) |
| Drop height | 0.4 m (knee height), held from one point | |

How floppy a strip is comes down to one length: how far it can stick out before its own weight bends it (the [elastogravity length](https://arxiv.org/pdf/1809.04620)). For this band that's 12 mm. The simulation is tuned so its band has the same ratio of length to floppiness as the real one.

**Why the thinnest band.** A test bench dropped every band in a real 5-pack and scored the circuits each one makes, by driving the racing line with the car's real power and grip. Thinner bands curl tighter, and tight curls are what make corners. Over 32 drops per band:

| Band thickness | Braking zones per km | Slowest corner (median) | Left-right switches | Flat out |
|---|---|---|---|---|
| 1.1 mm | 1.1 | 139 km/h | 1.3 | 53% |
| 0.9 mm | 1.1 | 170 km/h | 0.6 | 64% |
| 0.7 mm | 1.3 | 117 km/h | 1.6 | 49% |
| 0.5 mm | 1.8 | 103 km/h | 2.4 | 47% |
| **0.35 mm** | **2.3** | **91 km/h** | **3.9** | **44%** |

Real F1 circuits have about 1.5 to 3 braking zones per km. The thick bands land as near-ovals with three or four corners, mostly flat out. The thin band lands in loops, hairpins and esses.

The band is simulated as a **Cosserat rod** ([Kugelstadt & Schömer, 2016](https://animation.rwth-aachen.de/media/papers/2016-SCA-Cosserat-Rods.pdf)). Each of its 170 segments carries its own orientation, so it can twist. A flat ribbon is easy to bend across its face and very hard to bend along its width, so it rolls onto its edge in tight curls and lies flat where it straightens. Stiffness uses XPBD, which works in physical units, so the material behaves the same however many solver steps run.

To check it, a test rig holds a strip out flat and measures how far it sags. The result is compared with the exact solution for a heavy cantilever (the elastica):

| Strip length (segments) | Simulated droop vs exact |
|---|---|
| 5 | 1.29× |
| 8 | 1.06× |
| 11 | 0.98× |

Short strips run a little soft because the band is made of discrete segments. At the lengths that shape a track, it is within about 10%. The rig also turned up two things: the obvious stiffness method barely responded to its stiffness setting, and the first ribbon solver needed heavier segment orientations before bending reached the band's shape. Both are fixed, and the constants that fix them are documented in the code.

### The car is an F1 car in a straight line

The car uses 2024 F1 figures where they exist: 798 kg minimum mass, about 1,000 hp from the V6 and hybrid system, and an 8-speed seamless gearbox that loses no drive on upshifts, as [Honda measured on its own](https://global.honda/en/technical-review/papers/10003657/). The power curve comes from the rule book: under 10,500 rpm an F1 engine may burn at most 0.009 × rpm + 5.5 kg of fuel an hour (100 kg/h above), so its power follows that line, and the hybrid motor adds a flat 120 kW. It was tuned on a virtual 8 km straight until the numbers landed inside published ranges:

| Test | Rubber Band GP | Real F1 |
|---|---|---|
| 0 to 100 km/h | 2.6 s | about 2.6 s |
| 0 to 200 km/h | 5.3 s | 4.5 to 5.5 s |
| 0 to 300 km/h | 9.1 s | 8.4 to 10.6 s |
| Top speed | 341 km/h (8th gear, 12,100 rpm) | about 345 km/h |

One number is deliberately not real: downforce is about a fifth of an F1 car's. With real downforce, these flowing band-shaped tracks are flat out and braking stops mattering. A self-driving test car settled the value across six tracks:

- Never braking: 10 to 40% slower, and it runs off the road a lot.
- Following the braking line: safe, never leaves the track.
- Braking a little later than the line: about 3% faster, so there is room for skill.

Braking makes up the difference. In a straight line the tyres feel 2.0 m² of downforce instead of 0.9, so the car stops like a real F1 car: hardest at the top, easing as it slows. Measured against [Brembo's published figures](https://www.conceptcarz.com/a47712/brembo-formula-1-monza-2022.aspx) for real stops, with driving aids on:

| Stop | Rubber Band GP | Real F1 |
|---|---|---|
| Monza, 334 to 119 km/h | 118 m, 2.0 s, peak 4.8 g | 117 m, 2.1 s, peak 4.9 g |
| [Miami](https://www.conceptcarz.com/a46269/brembo-formula-1-brake-miami.aspx), 326 to 77 km/h | 129 m, 2.5 s | 131 m, 2.8 s |

Both land within 2% of the real distance. The braking line asks for 95% of that, so braking where it turns red is just short of the limit (`node tools/brake-bench.mjs`).

### Three gearboxes, one engine

With the clutch gearbox the engine becomes a spinning flywheel of its own, joined to the road through a clutch. Locked, the two turn together. Slipping, the clutch passes torque from the faster side to the slower, up to its grip. The rear tyres have a grip of their own: ask for more and they spin, with traction control holding them about 10% over road speed, or they lock. Nothing is scripted. Launches, stalls, rev-matching, the lurch of a downshift without a blip, and a money shift that sends the engine to 15,500 rpm all come out of those few torques.

| Engine | Value | Why |
|---|---|---|
| Idle to limiter, clutch in | about 0.1 s | F1 engines carry almost no flywheel |
| Clutch grip | 1,400 Nm, 1.3× peak torque | Holds everything once it's home |
| Under 4,000 rpm | Power fades to nothing at 1,800 rpm | Turbo off boost, no hybrid help: lug a tall gear and it bogs, then stalls |
| Clutch on a key or button | In in 0.08 s, out in 0.25 s | A quick left foot |

A test bench (`node tools/gearbox-bench.mjs`) drives the game's own car with robots that shift the way people do: on the shift lights, pressing the clutch, blipping or not.

| Straight line | 0 to 100 km/h | 0 to 200 | 0 to 300 | Top speed |
|---|---|---|---|---|
| Automatic | 2.60 s | 5.33 s | 9.14 s | 341 km/h |
| Manual, shifting on the lights | 2.60 s | 5.33 s | 9.14 s | 341 km/h |
| Clutch, quick foot, lifting to shift | 2.67 s | 6.02 s | 10.69 s | 341 km/h |
| Clutch, keeping the throttle pinned | 2.67 s | 5.67 s | 9.90 s | 341 km/h |

- **The shift lights are measured.** The bench tried every shift point from 11,200 to 12,800 rpm, on the straight and on 10 tracks. 11,800 is quickest on both, and the automatic shifts there too.
- **Blip your downshifts.** At 100 km/h, 3rd straight to 1st with a blip locks the rear tyres for 0.01 s. Without one, 0.42 s, and the pad thumps. A money shift, 6th to 2nd at 250 km/h, over-revs the engine to its 15,500 rpm ceiling and locks the rears for 0.9 s.
- **Manual protects you.** A downshift that would pass the limiter waits until it won't, and the car drops to the gear that pulls hardest before the engine stalls.
- **Stall it and recover.** Brake to a stop in gear with the clutch out and the engine stalls just before the car stops, at 1,800 rpm. Hold the clutch and the starter has it running again in 0.6 s.

| Laps, perfect driver of the CPU plan, median of 10 tracks | Against automatic |
|---|---|
| Manual, shifting on the lights | +0.00% |
| Clutch with an analog pedal (0.12 s release) | +0.55% |
| Clutch on a key, quick foot | +1.00% |
| Clutch on a key, no blips | +1.06% |

So manual costs nothing, and the clutch costs about 1% on a keyboard: a seamless shift loses no drive, but every clutch shift does. That's the price of doing it yourself. Rivals always drive the automatic.

#### Shifting like a person

The bench also drives the manual gearbox the way people do. Upshifting robots react to the blue light after their own reaction time, from 0.15 to 0.5 s. Downshifting robots either click every downshift for a corner as they hit the brakes, 0.12 s apart, like a real driver, or downshift exactly on time. Six tracks:

| | Before | Now |
|---|---|---|
| Downshifts refused per lap, clicking them all at the start of braking | 22.9 | 0.4 |
| Quick driver (0.15 s): average upshift off the shift point | 210 rpm | 46 rpm |
| Relaxed driver (0.35 s) | 319 rpm | 123 rpm |
| Slow driver (0.5 s) | 609 rpm | 205 rpm |
| Slow driver on the rev limiter, per lap | 0.12 s | 0.01 s |
| Downshift taps lost when pressed within one frame of each other | all but one | none |

- **Downshifts wait instead of saying no.** A downshift that would over-rev now waits for as long as you are braking (then 1.5 s more) and goes in the moment the revs allow, one blip at a time. The gear number shows where you are heading, greyed until it arrives. Before, three of four quick taps vanished and the fourth was refused.
- **The lights learn you.** Each upshift you make after the light nudges its timing toward how long you took. The bench robots' lights settled on 0.16, 0.26, 0.36 and 0.51 s for drivers who react in 0.15, 0.25, 0.35 and 0.5 s. Shifts before the light are your choice, not a reaction, so they teach it nothing. It's remembered between visits.
- **Gear choice now pays.** Before, a lazy robot that never downshifted, leaving it all to anti-stall, was 0.27% *faster* than one that downshifted on time. Gears didn't matter, so a manual gearbox was busywork. The bench split the two causes. Every upshift cut drive for 40 ms, which punished the extra upshifts that downshifting brings: removing it, as a real seamless gearbox does, took the lazy advantage to 0.02%. The power curve gave 60% of peak at 4,000 rpm; the fuel-flow rule gives about 51%, and 74% at 7,000 against the old 86%, so a tall gear really is slower out of a corner. With both, the lazy robot is 0.14% slower and the eager one, clicking every downshift as it brakes, gives nothing away. The straight-line figures stay inside real F1's ranges. The rest of the car barely moves: with driving aids on, 160 set corner moves give the same result as before (no spins); with aids off it's a touch edgier (lift-offs spin in 10 of 40 corners instead of 8). Rain laps change by 0.1%.

### Rain the car really feels

Pick **Dry**, **Showers** or **Storm** before a race. The weather is part of the track code (`m-204-storm`), so a shared link brings the same rain. Wet laps keep their own best time and ghost.

The water is simulated, then the tyres react to it:

- **Water on the track.** Rain is tracked in 1 m lanes every 4 m round the lap. Each lane fills to the depth road engineers measure on real roads ([Gallaway et al., 1971](https://tti.tamu.edu/tti-publication/effects-of-rainfall-intensity-pavement-cross-slope-surface-texture-and-drainage-length-on-pavement-water-depths)): deeper in heavier rain, on flatter ground and where water has further to run. The track leans 2% into each bend, so water lies deepest on the inside, and it pools at the foot of bridge ramps. No rain falls under a bridge, so the road there stays dry.
- **Damp, then wet.** Water first fills the asphalt's 0.7 mm grain, which makes a greasy damp track. More stands on top as a film. The rubbered racing line is slipperier when wet.
- **A dry line.** Tyres squeeze water out of their path, so when a shower stops, the line the cars drive dries first. You can see it: a lighter, rougher stripe on a dark, shiny road.
- **The right tyres.** Showers puts you on intermediates, Storm on full wets. Their treads pump water away at Pirelli's published rates (about 35 and 85 litres a second per tyre at 300 km/h), which clears a film up to 1.4 mm and 3.3 mm deep.
- **Aquaplaning.** Deeper water than the tread can clear lifts the front tyres off the road, the way it lifts a car on a motorway ([Horne's rule](https://en.wikipedia.org/wiki/Aquaplaning): a smooth tyre floats at about 78 km/h in deep water). The fronts float first, so the car stops turning and runs straight on. The controller goes light in your hands and the screen says "Aquaplaning".
- **Everyone adapts.** The braking line, the CPU drivers and their lap plans all read the water ahead of them, so red chevrons come earlier in the rain and rivals slow for deep water in corners.

The weather runs 6x real time, so a 3.5 minute race sees what a real 20 minute stint would.

You see and hear it too: the cloud deck closes and darkens, the sun fades, distance greys out, rain streaks past the camera, every car throws a plume of spray, rear rain lights come on (an F1 rule on wet tyres), and you hear rain on the car and water hissing off the tyres.

Measured with `node tools/weather-bench.mjs`, which drives the game's own car through its own physics on 12 tracks:

| Condition | Lap time vs dry | Braking 200 km/h to 0 | Real F1 |
|---|---|---|---|
| Dry, slicks | baseline | 73 m | |
| Damp, intermediates | +11% | 88 m | inters about 10% slower |
| Rain 25 mm/h, intermediates | +22% | 93 m | |
| Storm 50 mm/h, full wets | +26% | 99 m | full wets about 15 to 20% slower, in lighter rain than this |
| Rain 8 mm/h, slicks | +75% | 151 m | undriveable |

A full race simulated with 8 CPU drivers ran with no extra trips off the road in Showers or Storm. Dry physics is unchanged: the braking-line bench gives identical results before and after.

### A racing line found by lap time

The old line was the least bendy path inside the white lines. That's a good start, but it isn't how F1 drivers drive. They give up a little speed into a slow corner, turn in late and straighten the exit, so they reach full power sooner and carry it down the next straight. Through quick bends they stay smooth.

So the line now learns by trial and error, like a driver in practice. It nudges one stretch of the line wider or tighter, times the lap on the car's own limits (grip, braking, power, drag, and tyres shared between turning and driving), and keeps the nudge only if the lap got faster. It tries long sweeping changes first, then shorter ones, thousands of nudges per track. Late apexes, wide entries and early power come out of the lap times on their own. Nothing tells it to drive that way.

This follows research showing a line built for lap time beats a least-curvature one by up to 4% ([van den Eshof et al., 2025](https://arxiv.org/abs/2511.13522v1)), and the lap-time method of [TUM's lap-time simulation](https://github.com/TUMFTM/laptime-simulation).

Measured with the game's own car and physics:

| | Old line | New line |
|---|---|---|
| A robot driving the CPU drivers' full-pace plan, one lap of each of 30 tracks | 2,806.6 s | 2,643.3 s (5.8% faster) |
| The same robot's time off the track | 24.6 s | 3.5 s |
| CPU races, 10 tracks, 8 cars: winner's average lap | 86.6 s | 81.1 s |
| Same races: wall hits, and car-seconds off the track | 1,546, 71 s | 584, 18 s |

Every one of the 30 tracks got quicker. Tracks that are only built to check they can be raced skip the line.

**Practised longer, and wider.** The practice now starts with much longer sweeps (up to 256 m each side of a point) before the short ones. The line may also come to 1.2 m from the white line instead of 1.8 m, the same widest line the CPU drivers already allow themselves. The tyres grip right to the line, so the old margin left road unused. A perfect robot driving the CPU plan on the same 30 tracks, 2 laps each, averaged:

| | Before | Now |
|---|---|---|
| Driven lap, 30 tracks summed | 2,215.9 s | 2,195.5 s (0.9% faster) |
| Its time with the car's centre past the white line, per lap, summed | 0.0 s | 2.6 s |
| CPU races (6, Pro field): spins, off road | 0, 0.0 s | 0, 0.1 s |
| Corners the braking-line drivers reach too fast, per lap, all 30 tracks | 1 | 1 |

What didn't make it, measured the same way:
- **Finer nudges (0.15 m) after the long sweeps.** The perfect robot gains another 0.5%, but the stand-ins for players in `tools/handling-bench.mjs` run off the road far more (with no aids, a wheel driver spun 61 times instead of 16). That's speed only a robot can use.
- **Fine nudges without the long sweeps first, or a second round after them.** The lap timer finds wiggles it likes that the car can't follow: the planned lap gets quicker and the driven lap slower.
- **Closer to the edge than 1.2 m.** The robot starts putting the car over the white line, and the driven lap stops improving.
- **A limit on how fast the car can build cornering force.** It didn't stop the wiggles and made the line slower.

The modern F1 lesson is the reason this works by lap time and not by rule. Late apexes, V-shaped corners in the 2022 to 2025 ground-effect cars, and slower sweeps in the energy-limited 2026 cars all follow from what each car can do ([Autosport](https://www.autosport.com/f1/news/the-v-shaped-driving-demand-that-has-hurt-magnussen-in-f1-2023/10519612/), [The Race](https://www.the-race.com/formula-1/what-weve-learned-about-f1-2026-driving-styles-so-far/)). A line timed on this game's own car finds whichever style suits this car.

Building the line takes about 0.15 s per track, in slices of under 3 ms, one slice per frame while you pick a track, so the screen never stops. It used to run in one go, a 0.1 s freeze. If you drop before it's done, the landing finishes it.

### A braking line that's hard to get wrong

The chevrons tell you what your pedals should be doing: red brake, amber lift, green gas. A test bench put six robot drivers on 30 tracks. Each one steers perfectly but only sees the colours, and each reacts at human speed, from a quick 0.2 s to a slow 0.5 s. One only ever squeezes the brake halfway.

- **Red arrives in time to react.** It used to appear exactly where you should already be braking, so everyone was late by their reaction time. Now it comes 0.6 s early (half a second until the racing line above brought later braking points: the slow driver overshot 27.5 corners a lap at 0.5 s and 8 at 0.6 s).
- **One press per corner.** Once red, it stays red until you're slow enough for the next second of road. Before, it flickered red-off-red into hairpins, and each extra press cost another reaction time.
- **It learns how you brake.** Squeeze the brake partway on a pad or pedals and the red starts earlier for you. Stamp on it and it keeps the plan.

| Corners reached too fast for the tyres, all 30 tracks, per lap | Before | Now |
|---|---|---|
| Quick (0.2 s) | 114 | 0 |
| Average (0.35 s) | 178 | 0 |
| Slow (0.5 s) | 173 | 8 |
| Half brake | 152 | 0 |

The price: a quick driver following it exactly is about 7% slower than on the old line, which leaves more time to win by braking later than it says. Re-run it with `node tools/line-bench.mjs`.

### Brakes that use every bit of grip

Braking is where laps are won, so the brakes were rebuilt and measured on a test strip and on whole races:

- **Each axle brakes to its own limit.** Under braking the weight moves onto the front tyres. The brakes follow it, so the fronts do more and the rears never lock. The car now uses 97% of its tyres' grip in a straight-line stop, up from 88%.
- **Pressure builds like real hydraulics.** Full braking arrives in about 0.07 s instead of one instant step, so the nose dips into the stop instead of snapping.
- **Braking into a corner turns the amount you ask.** Weight on the nose used to make the car turn up to a third more than you steered, tightening your line on its own. The steering now holds it to what you ask, with a slight natural turn-in.
- **Downshifts blip.** Each downshift under braking gets a throttle blip you can hear, the brap-brap-brap of a car slowing for a hairpin.
- **Rivals brake where the car really can.** The CPU drivers and the braking line plan with the same braking sum as the car (tyres plus drag), instead of a tuned guess.

| Test | Before | Now |
|---|---|---|
| 100 to 0 km/h | 23.3 m, 1.73 s | 20.9 m, 1.54 s |
| 200 to 0 km/h | 82.5 m, 3.18 s | 73.3 m, 2.80 s |
| 300 to 0 km/h | 158 m, 4.28 s | 140 m, 3.77 s |
| Tyre grip used, straight-line stop | 88% | 97% |
| Braking in a corner at half lock (160 km/h) | 1.50 g | about 2.0 g |
| Turn you get vs turn you asked for, braking into a corner | 118 to 134% | 106 to 109% |

The stopping distances were re-measured after the rear tyres were given 20% more grip than the fronts (see driving aids), which shortened every stop a little.

### Braking you can see and hear

The brakes bite in 33 ms, but from the chase camera you couldn't tell. A real F1 car pitches about a quarter of a degree per g, which moves its nose 2 pixels from 10 m back. A bench (`node tools/brake-bench.mjs`) stamps on the brake at 252 km/h on six tracks and logs what reaches the screen each frame:

| Stamp on the brake at 252 km/h | Before | Now |
|---|---|---|
| Nose visibly dips (3 px at 1080p) | never | 67 ms |
| Deepest nose dive | 2.3 px (0.6°) | 10.8 px (2.9°) |
| Nose back up after you let go | 283 ms | 100 ms |

- **The nose drops in the same frames the brakes bite.** The body pitches 1° per g on a spring driven by this instant's braking force, not a smoothed copy, so it lands slightly past its mark as the weight hits the front tyres and bobs past level when you let go. Power squats it the other way.
- **Capped at 1° since the suspension started working** (see [The car model](#the-car-model)): any deeper and the front wing would dip into the tarmac now that the wheels stay on the road. Measured now: deepest dive 4.1 px (1.1°), visible by 100 ms. Before the cap it was 14.0 px (3.8°), visible by 67 ms.
- **You see the car ahead brake.** Rivals pitch the same way, so their noses dip before the gap closes.
- **The tyres used to sing at the limit.** The tyres squealed as ABS held back, louder the more it did. The tonal squeal has since been removed at a play tester's request (see the sound notes); the low tyre scrub still tells you the tyres are sliding, along with the controller's rumble.

The car's physics are untouched, so the CPU drivers and the braking line behave exactly as before.

Tried and dropped: brake discs that glow when hot. The heat model worked (discs at 650 to 820 °C into slow corners), but from the chase camera the glow is hidden behind the car, and up close it read as a painted ring.

### Speed you can see

You judge your own speed from what streams past the edges of your view, not from the car in front of you. A narrow view makes people underestimate speed ([Pretto, 2009](https://www.research.unipd.it/bitstream/11577/3425122/1/PrettoP_Thesis_PhD.pdf)), and in a racing-game study a wider view raised perceived speed most, while strong blur everywhere lowered it ([Holm, Skovhus & Kraus, 2017](https://rd.springer.com/chapter/10.1007/978-3-319-55834-9_14)). So, as you speed up:

- **The lens widens** from 58° to 90° (the T-cam from 68° to 100°). People notice change far more than a steady state, so it also punches out 6° under full power and pulls in 5° under hard braking: every throttle and brake shows.
- **The camera dollies in to match**, so the car stays the same size while the world stretches round it. Before, the view widened but the camera stayed back, and the car shrank 17% at full speed, which reads as further away, not faster. Now it holds within 3%.
- **Streaks stretch towards the edges of the frame**, up to 3x at the rim flat out, and the corners darken a little, so your eye goes down the road. The middle and the car stay crisp.
- **Air streaks.** Above about 150 km/h, a few faint specks hanging in the air (dust, pollen, a midge) smear into lines as you rush past, low down at the sides. They're the nearest moving thing you see, so they flick past fastest. Kept out of the sky, where they read as scratches on the lens.
- **Buffeting.** Flat out the chase camera shakes gently, as DriveClub's does: slow (1.5 to 4 Hz), a few centimetres and a quarter of a degree, so far detail stays sharp.

A bench drives a lap with the AI and logs, every frame, the car's height on screen and how fast the track edges in the outer fifth of each side move. At 75 m/s and up on `m-204`:

| | Before | After |
|---|---|---|
| Car height on screen (slow → flat out) | 30% → 25% | 34% → 34% |
| Lens, slow → flat out | 65° → 71° | 62° → 91° |
| Edge flow (frame widths per frame) | 0.038 | 0.043 to 0.051 |
| Camera height | 2.9 m | 3.3 m |

Tried and dropped: a lens that bows lines outwards at speed. It squeezes the edges of the frame, which slows exactly the flow you read speed from. With reduced motion on, the lens stays fixed and there are no extra streaks or buffeting.

### Driving aids: learn on a steady car, race a real one

Pick **Beginner** or **Experienced** on the track screen, or change it from the pause menu mid-race. (In the code and the notes below they're `full` and `some` aids. A third level, Off, was retired in December 2026; a saved Off becomes Experienced.)

- **Beginner** (full aids, the default) can't spin. The steering helps hold the turn you ask for, ABS stops the wheels locking, traction control stops wheelspin, and stability control catches any slide. It also cuts power in a corner so the car never pushes wide on the throttle, and if you're at full lock and still running wide, it lifts and dabs the brake until the car makes the turn. And the brakes ease off by themselves as you reach the speed the corner ahead allows, so holding the trigger down from the red line gets you to the corner at the right speed. A play tester squeezed at the red line and held on, and stopped in the middle of the road almost every time: F1 brakes shed 150 km/h a second. A robot driving that way stopped at 12 of 16 corners; now it stops at none and reaches the apex at 85% of the ideal speed. Below 54 km/h the brakes are all yours again. It only eases a press you started while too fast for the corner a second ahead: brake on the green, or anywhere you're under the corner's speed, and you get the full brakes (a full trigger for 1 s at 150 km/h used to shed 11 km/h there; now 76 km/h, the same as with no aids).
  Eased off in December 2026, because it held your hand so firmly that skill barely showed: a clumsy robot driver never left the road and lapped as fast as a careful one. A first step went too far (a play tester found it too loose), so it now sits about halfway: the steering's hold is 80% as firm, the car can slide to about 4° before stability control catches it (was 3°), traction control lets a little more power through, and the brake assist eases to a tenth of your squeeze instead of a twentieth. It still can't spin and the rivals drive exactly as before. Measured with `node tools/handling-bench.mjs` (36 laps a robot): a clumsy controller driver now runs wide for 21 s but never gets stuck (was 0 s), and a robot that stamps the brakes at the red line and holds on stops in the road at only 1 corner of 310.
- **Calm on fast straights** (both levels). Flat out on a straight, small steering inputs barely move the car, so a key tap or a twitch of the thumb at 300 km/h no longer sends you sideways (a key tap moved the car 1.9 m, now 0.3 m on Beginner and 0.6 m on Experienced). Full lock still asks for all the grip, and the calm steps aside as a corner comes up. Beginner keeps a little of it in corners.
- **Experienced** (some aids) on a wheel and pedals keeps ABS and traction control, and lets the car slide. Brake or lift too sharply into a corner and the rear steps out. You can catch it with opposite lock, and if you don't, the car holds the slide at about 11° and eases it back instead of spinning. On the brakes that catch tightens to about 5°, so a hard stop mid-corner wiggles but doesn't swap ends. Traction control is light: it softens wheelspin but doesn't cap it, so more pedal always means more wheelspin. Squeeze it in and you're faster than Beginner. Floor it out of a slow corner and the rears spin (the revs flare, the tyres squeal and leave rubber, the pad buzzes), and once they go they keep going until you ease off. Keep your foot in and you can spin; lift and the car catches the slide. Gas keys keep full traction control, since a key can't feed the power in. Understeer control lifts the throttle when you're at full lock and running wide.

**Harder levels that forgive.** The robot drivers showed the harder levels punished the wrong things. On Some, a skilled driver spent 12 s a lap off the road, mostly running wide on the throttle. A keyboard driver spun 4 times a lap. On Off, a keyboard driver who holds the keys couldn't finish a single lap on any of 12 tracks: a gas key is all or nothing, and all spins the rears. Three changes, each borrowed:

- **The catch (Some).** After Gran Turismo 7's [countersteering assistance](https://gran-turismo.com/us/gt7/manual/drivingoption/03), whose Weak setting lets the car slide but rights it before it swings round. Slides up to about 11° are yours. Past that, the car holds the angle and eases it back.
- **Understeer control on Some too.** It used to be on Full only. On Some it lifts the throttle but doesn't touch the brake, since nothing else is there to catch the rear.
- **A foot for the gas key (Off).** Keyboard players have long asked racing games to stop treating a key as a slammed pedal ([BeamNG forum](https://www.beamng.com/threads/keyboard-throttle-and-braking-support.91180)). With no traction control, a held key now squeezes the throttle in over 0.3 s and eases it as the rear tyres pass their limit or the car starts to slide, the way the bench's learned driver does. Taps pick up where they left off. Steering a slide is still up to you. Controllers and pedals are untouched: an analog foot is yours to use well.

Measured with `node tools/handling-bench.mjs`, 12 tracks, 3 laps each (36 laps). Spins, then time off the road:

| Driver | Some, before | Some, now | Off, before | Off, now |
|---|---|---|---|---|
| Learned, controller | 0 spins, 447 s, 1 run unfinished | 0 spins, 164 s | 22 spins, 405 s | unchanged |
| Unlearned, controller | 50 spins, 1,870 s, 2 unfinished | 0 spins, 466 s | can't finish a lap | unchanged |
| Keyboard, held keys | 129 spins, 2,253 s, 3 unfinished | 0 spins, 544 s | 780 spins, can't finish a lap | 163 spins, 1,298 s, all finish |
| Keyboard, tapping | 1 spin, 544 s | 0 spins, 265 s | 62 spins, 216 s | 71 spins, 99 s |

A held gas key on Off also launches cleanly: 0 to 100 km/h in 2.19 s instead of 3.34 s spent spinning the rears. Full aids and the CPU drivers are unchanged (the steering bench gives identical output, CPU races 0 spins). The bench's keyboard robots now brake like the game's keys (a share of the grip, not a pedal's force), so the "before" column was re-measured that way.

**Harder levels with real consequences.** On a controller, keyboard or touch screen, Some and Off get a little help underneath that a wheel with pedals doesn't, so a mistake costs time without being hopeless. Neither holds your line the way Full does: come in too fast and you run wide. Both brake each axle to its own grip, so you stop where you meant to.

- **Some:** slides are held at about 7°, the brakes ease off as you reach the corner's speed, as on Full, and traction control holds back a little power.
- **Off:** slides are held at about 18° and there's no traction control. You never spin, but a slide costs more, you brake for yourself, and on a controller too much throttle spins the rear tyres (see "Brakes you can trust, exits you have to earn" below).
- **The more you turn off, the more a good driver gains.** A careful driver laps about 0.6% faster than Full on Some and 1.5% faster on Off; a clumsy one loses the most on Off. Gran Turismo 7's [manual](https://gran-turismo.com/us/gt7/manual/drivingoption/03) warns that its aids cost speed, and Forza pays a bonus for each one you switch off. On both levels a careful driver beats Full, since players accept help that keeps the sense of earning it ([Gonçalves et al., CHI 2024](https://techandpeople.github.io/downloads/2024_chi_balancing.pdf)). DiRT Rally 2.0 grades its assists the same way, [from 0 to 5](https://racinggames.gg/article/dirt-rally-20-driving-assists-guide-which-driving-assists-should-you-turn-off-first) instead of on or off.
- **Tried and dropped:** a hidden copy of Full under both, after Forza's [Normal steering](https://support.forza.net/hc/en-us/articles/4409761195923-FH5-Wheel-Setup-and-Tuning): nobody spun, but nothing you did had a consequence. And an Off that spins: a clumsy controller driver spun about 6 times a lap, a step too far above Some.

**More grip, for everyone.** The car used to run out of front grip first and push wide. A play tester on a controller found it understeery, tried a front wing setting (5% or 10% more front grip), loved the sharper end, and asked for that as the car. With only the fronts raised the rear came loose, so both axles now have 8% more grip and the rear keeps its 20% margin: the same balance as before, just grippier. It's the car itself, so the rivals, the braking line and the brake assist all use it: rivals drive the same car you do. Before, with the extra grip on your car only, a careful controller driver lapped 4.1% faster than the car's best lap the rival levels are set from, quicker than every level. Now they lap 1.3% faster than it, so Elite (0 to 2% off it) is close. On the handling bench (36 laps a robot, against the version before): a careful controller driver spends 0 s off the road on Some (was 24 s) and 9 s on Off (was 24 s), a clumsy one 38 s on Off (was 57 s), and every handling move stays under 7.1°. A wheel with no aids spins more, 28 times (was 10). Planned braking still counts on the old grip: braking at the new one gained rivals only 0.1% and put one corner too fast on the line bench.

**Fewer tyre marks.** Marks are laid only when a tyre clearly slides (slip over 6%, was 3%). With the extra grip, a robot on Some lays marks 3.0% of the time (was 6.8%), on Off 4.6% (was 12.2%).

**Calm steering at speed.** On a controller the stick's curve steepens from 120 to 250 km/h, the steering linearity setting from the F1 games made automatic. A twitch of the thumb on a fast straight barely moves the car, while full lock still asks for all the grip, so fast corners lose nothing. At 280 km/h a 10% nudge asked for 4% of the tyres' grip, now 0.3%; a 25% nudge 20%, now 5%. Below 120 km/h nothing changes. Keys and wheels are untouched.

Measured with `node tools/handling-bench.mjs`, 36 laps per robot, lap time against Full:

| Robot | Some | Off |
|---|---|---|
| Careful, controller | 16 s off the road, 0.6% faster | 19 s off the road, 1.5% faster |
| Careful, keyboard | 20 s off the road, level | 81 s off the road, 0.3% faster |
| Clumsy, controller | 357 s off the road, 0.8% faster, 1 run unfinished | 371 s off the road, 2.2% slower |
| Clumsy, keyboard | 397 s off the road, 4.4% slower, 3 runs unfinished | 425 s off the road, 8.0% slower |

No robot spins on either. When a robot sits stuck in gravel, faces the wrong way or wanders off for 3 s, it presses R, as you would. Unfinished runs are robots that lose their way on a track and run out of time, without spinning. Wheel-and-pedal results and CPU races are unchanged.

**Brakes you can trust, exits you have to earn.** A play tester on a controller with aids off spun on the brakes however gently they squeezed. The bench agreed: of 229 slides past 10° a clumsy controller driver had on Off, 213 started on the brakes, and capping the trigger at 20% still left 40. Two causes, two fixes:

- **The rear was too light under braking.** Braking shifts weight to the front. The car worked out that shift from its whole deceleration, but the tyres only counted the cornering downforce, not the extra the car brakes on. So a hard stop took 57% of the load off the rear tyres and the rear swapped ends in any turn. Now the shift is measured against the load the car actually brakes on. This is physics, so it helps every car and every setting: a wheel-and-pedals driver on Off spins 21 times in 36 laps instead of 48.
- **The car stays where you point it on the brakes.** On a controller, keyboard or touch screen, braking now gets a share of Full's steering hold, growing with brake pressure: the car follows the stick instead of turning by itself. A thumb can't feel the rear go light, and the anti-lock brakes run the rear tyres right at their limit, so before this a 10% stick nudge for 0.15 s at 250 km/h under full brake turned the car 3.6° (0.3° on Full); now 0.4°. It replaces an older fix that turned the front wheels up to 7 times harder toward a slide under braking (after Forza's [Normal steering](https://support.forza.net/hc/en-us/articles/4409761195923-FH5-Wheel-Setup-and-Tuning)): it fought a late thumb and made the brakes feel squirrelly. A clumsy controller driver's wobble on the brakes fell 5 to 6 times, stopping distance is unchanged, and on the handling bench a keyboard driver on Off spent 104 s off the road in 36 laps instead of 511 s. We also tried holding the rear brakes back, as road cars' [electronic brake distribution](https://en.wikipedia.org/wiki/Electronic_brakeforce_distribution) does: it cut the nudge to 2.7° but stops took 8% longer.

Easier brakes would make Off too easy, so the challenge moves to the exit. With traction control off in Gran Turismo 7 or the F1 games, the throttle out of a slow corner is the skill. Now it is here too: on a controller, Off lets the throttle ask 45% of the way past what the rear tyres have left, so a thumb that floors it spins the rears and the car slides (still caught at 18°). The trigger rumbles and the tyres squeal as they spin. Squeeze it on and you're fine. Keys keep their foot (above), since a key can't feather. A first try let the throttle ask for everything: a clumsy driver went twice as slow and failed 7 of 12 tracks, which is awful, not balanced.

Measured with `node tools/handling-bench.mjs`, 36 laps per robot, aids off on a controller:

| | Before | Now |
|---|---|---|
| Clumsy driver: slides that start on the brakes | 213 | 15 (14x fewer) |
| Clumsy driver: slides that start on the throttle | 16 | 99 |
| Clumsy driver: time off the road | 368 s | 166 s |
| Clumsy driver: lap time against Full | 2.3% slower | 2.5% slower |
| Careful driver: lap time against Full | 1.5% faster | 1.4% faster |
| Stamp the brakes mid-corner, 200 km/h: peak slide | 8.3° | 5.2° |
| Trail the brakes in, 200 km/h: peak slide | 9.7° | 5.7° |

A clumsy driver loses as much time as before, so Off is just as hard overall. The difference is where you lose it. On Some, the clumsy driver's time off the road falls from 390 s to 53 s. Full aids barely change (peak slides move by 0.1 to 0.2°) and the CPU drivers still have 0 spins in races.

**Steering that goes where your thumb goes.** A play tester felt the car understeer. The car itself was fine: its front wheels turn up to 22°, against [17° to 21°](https://www.gtplanet.net/forum/threads/debate-about-real-f1-steering-rotation-angle.305406) on a real F1 car, it answers a flick of the stick in 40 to 150 ms, and it's balanced close to neutral (real teams aim for a [touch of understeer](https://f1chronicle.com/understeer-vs-oversteer-in-f1-explained)). The stick was the problem, three ways:

- **A thumb pushes up and out, not straight out.** The game read only the stick's left-right part, so full tilt at 45° gave 57% of the turn. Now the stick is read as a push and a direction, the "2D steering" from [Inversus](https://www.gamedeveloper.com/design/interpreting-analog-sticks-in-inversus): how far you push sets the turn, at full strength up to 55° above sideways, fading to nothing straight up. Straight sideways reads as before.
- **The middle was numb.** A 12% dead zone and a steep curve gave 31% of the turn at half stick. Now a round 5% dead zone ([Doing thumbstick dead zones right](https://www.gamedeveloper.com/disciplines/doing-thumbstick-dead-zones-right)) and a near-straight curve give 44%.
- **Full stick had nothing more to give.** It asked for exactly the tyres' grip, and corners at the braking line's speed need 97% of it, so you drove with the stick against its stop. A real F1 wheel has more angle than any corner needs. Now full stick asks 110% of the grip, so those corners sit near 88% of the stick, and pushing past the grip makes the front slide wide, which you can feel and back out of. Keys still stop at the grip: a key is all or nothing, so a held key would always ask too much.

| Thumb on the stick | Before | Now |
|---|---|---|
| Full tilt, straight sideways | 100% of the turn | 100% |
| Full tilt, 45° up | 57% | 100% |
| Full tilt, 60° up | 31% | 83% |
| Half tilt, 45° up | 16% | 44% |

Measured with `node tools/steer-bench.mjs` (a driver at the braking line's speed with a 0.12 s reaction, full aids, 24 laps): corner time with the stick pinned at its stop fell from 17% to 4%, and time 2 m or more wide of the line from 28 s to 24 s. The handling bench's careful driver now spends 0 s off the road on Full (12 s before). Keys are unchanged (50% pinned against 51%). The clumsy keyboard robot on Off reads 13.7% slower against 5.2%, but its key steering is untouched and this robot swings by several points between runs with identical key physics, so treat that as noise rather than proof.

**A brake trigger you can't fumble.** A controller trigger has a few millimetres of travel. When it pushed a fixed brake force, a soft squeeze with aids off locked the wheels: the best stop was at 65% of the trigger and a lock came at 70%. Once locked, the wheels only caught again if you let off to 15%. Now a trigger or key asks each axle for a share of the grip it has right now, so the same squeeze works at any speed and in the rain. The last quarter of travel eases up to just short of the tyres' limit, and the rears ask for less than the fronts, so if a wheel does lock it's a front (the car runs wide) rather than a rear (it spins). Pedals you set up still push a real force. Taken from Forza players' fix for twitchy controller brakes (a deadzone and linearity setting) and F1 games' braking assist, but done without a setting to find. Measured with `node tools/brake-bench.mjs` (a squeeze held with a little hand tremor, aids off):

| Controller, aids off | Before | Now |
|---|---|---|
| Trigger that locks the wheels, straight line | 68 to 92% | never |
| Trigger that locks the wheels, braking while turning | 64 to 66% | 87 to 91% |
| Trigger travel that stops within 5% of the best, straight | 5 to 8% | 18 to 23% |
| Trigger travel that stops within 5% of the best, turning | 5 to 6% | 15 to 19% |
| Once locked, ease the trigger to | 15% | 75 to 95% |
| Lockups per lap, a robot that only squeezes halfway (30 tracks) | 3.0 | 0.3 |

A driver who stamps on the trigger while turning still locks, though less (9.3 to 5.8 times a lap). That's the skill left in Off. Skid marks now appear only when a tyre really slides or locks. Before, any brake past halfway drew them, even when ABS was holding the wheels.

What makes the car honest without aids:

- **A real tyre past its limit.** Cornering, braking and drive share one grip budget. A wheel that spins or locks gives up most of its cornering grip. Past the limit, grip fades slowly instead of falling off a cliff (83% left at 3× the peak slip), so a slide builds over a moment and can be caught.
- **Wider rear tyres.** The rears grip 20% more than the fronts, as on a real F1 car. The car is stable at a steady speed and only steps out when you ask too much of it.
- **Engine braking.** Lifting slows the rear wheels, so a sudden lift mid-corner moves the car.
- **The wheel helps you catch a slide.** When the rear steps out past 3°, the front wheels drift towards where the car is going, the way a castored wheel does in your hands. You add the rest of the opposite lock.
- **You can hear and feel it.** The tyres scrub as a wheel starts to lock or spin. On a controller, the throttle trigger shakes with wheelspin, the brake judders as the wheels lock, and the left grip squirms when the car slides.

The CPU drivers match you. When you drive with full aids, so do they. With some or no aids, they drive the way a racing driver would without them: the throttle fed in right to the tyres' limit, which full aids' traction control holds them about 1.5% short of (2% in a storm). Same car either way, no extra grip and no catch-up, and 0 spins over 60 races. Your pace and the rivals' ladder are still measured against the full-aids limit lap, so saved results keep their meaning.

Measured with `node tools/handling-bench.mjs`. First, set moves: the car holds a steady corner, then one input changes for 3 s. Peak slide angle; "spun" means past 45°:

| Move | Full | Some | Off |
|---|---|---|---|
| Lift mid-corner, 150 km/h | 3° | 4° | 4° |
| Floor it mid-corner, 90 km/h | 1° | 1° | spun |
| Squeeze the throttle on, 90 km/h | 0° | 0° | spun |
| Stamp on the brakes mid-corner, 200 km/h | 4° | 5° | 4° |
| Trail the brakes into a corner, 200 km/h | 4° | 4° | 39° |
| Yank full lock with full throttle, 250 km/h | 2° | 3° | spun |

Then robot drivers chase the CPU drivers' full-pace plan for 3 laps on each of 12 tracks. The "learned" ones ease the throttle on, back off when the rears spin, ease the brake when the wheels lock, and catch slides. The others don't. Spins in 36 laps, and the median lap against a learned driver with full aids:

| Driver | Full | Some | Off |
|---|---|---|---|
| Learned, controller | 0 spins | 0 spins, 2% faster | 22 spins, 5% slower |
| Unlearned, controller | 0 spins | 0 spins, 2% slower | can't finish a lap |
| Keyboard, held keys | 0 spins | 0 spins, 12% slower | 163 spins, 22% slower |
| Keyboard, tapping | 0 spins | 0 spins, 4% slower | 71 spins, 6% slower |

With full aids, every driving style is safe, and the car is steadier than before: the clumsiest robots now spend 0 s and 16 s off the road in 36 laps, down from 17 s and 38 s. CPU races are unchanged at 0 spins and 0 s off the road over 6 races. With no aids, technique is everything: a robot that holds the keys down finishes, but spins about 4 times a lap. (Re-measured with the changes above.)

Grass and gravel still slow you without wrecking you, and you can rewind up to 15 seconds at every level.

### Steering that always has a bit more

Running wide with the wheel at full lock felt like the car ignoring you. Two causes, measured on a steering bench: full lock asked for 97% of the grip, and the braking line sent you into corners at exactly 97%. Any small late turn-in left nothing in hand. A driver who reacts 0.12 s late and follows the green chevrons spent 44% of every corner at full lock.

- **Full lock now asks for all the grip.** The braking line still plans at 97%, so there's always a little more when you need it.
- **Understeer control (Full aids).** At full lock while the car still heads for the outside of the turn, it lifts the throttle and dabs the brake, as a road car's stability control does. The car slows into the turn it can make. Turning in towards the apex never triggers it.
- **Quicker keys.** The keys reach full lock in 0.14 s instead of 0.22 s.

Is understeer realistic? Yes: real F1 cars are set up to understeer a little in fast corners because it's stable. Too much speed into a corner washes the front out in any car. What changed is that the game now gives you a margin and, on Full aids, a way out.

Measured with `node tools/steer-bench.mjs`, full aids, 12 tracks:

| Test | Before | Now |
|---|---|---|
| Corner time at full lock, controller | 44% | 7% |
| Time running 2 m+ wide, controller | 261 s | 3 s |
| Time running 2 m+ wide, keys (tapping) | 317 s | 14 s |
| Turn-in on keys, 160 km/h | 213 ms | 138 ms |
| Lap time, controller / keys | | 0.6% / 2.4% slower (the dabs of brake) |

CPU races are unchanged (0 spins, 0 s off the road). The price: on Some or Off, a robot that holds the keys down spun more (100 to 144 in 36 laps), because quicker keys are easier to overdo without help. The catch and the gas-key foot (above) have since taken that to 0 on Some.

### The engine is synthesised live

There are no audio recordings. The engine is a physically informed model in the spirit of [Baldan et al.](https://core.ac.uk/download/53578982.pdf), running on the browser's audio thread. The car drives like a 2024 F1 car but sounds like a 3-litre V10 of the early 2000s, the scream fans still miss. The hybrid V6 is accurate but thin; before the V10 it was a cross-plane V8, whose growl made an F1 car sound like a muscle car.

A 72° V10 fires evenly, its banks taking turns, so each bank's exhaust pulses evenly too: there's no lump, only pitch. The car's 4,000 to 12,800 rpm maps onto the V10's 4,500 to 19,000, where it fires 1,583 times a second. Engines with 8 or more cylinders carry strong harmonics at 3 and 5 times the firing note ([a musician's analysis of engine notes](https://www.carthrottle.com/news/musicians-analysis-engine-notes)), and that's the scream. Each bank has its own short primary pipe and tailpipe, modelled as waveguides with reflections and losses, joined by a crossover. On top of that there's a bark on each upshift, a stuttering rev limiter, crackle on the overrun, gear whine, wind, road and kerb rumble, gravel, tyre scrub and squeal, and hits.

Measured with `node tools/sound-bench.mjs`, flat out at 12,500 rpm in the chase view, against the V8 it replaced:

| Measure | V8 | V10 |
|---|---|---|
| Strongest tone | 584 Hz | 1,544 Hz (a V10's firing note at 18,750 rpm) |
| Centre of the sound's brightness | 571 Hz | 1,195 Hz |
| Share of the sound above 1.5 kHz, where the scream lives | 2.5% | 31.5% |
| Share below 150 Hz (a pushing lap) | 14.6% | 3.4% |
| Rasp throb at 9,000 rpm | 20.1% | 7.9% |

The price is the chest: an even-firing V10 is smooth, so it throbs and thumps less than the V8 did. The low end that's left comes from the small differences between cylinders, which put a little sound on the crank's own rhythm. The tables below were measured on the V8 and stay as its record; the V10 holds or beats them on everything except the low end (a pushing lap: −18.2 LUFS, squeal heard as a slide starts 98% of the time, 6.9 dB louder from 150 to 300 km/h, revs 7.2 dB louder from 5,500 to 12,000 rpm).

**The LFA's V10.** The F1 V10 above was the first step. The engine now plays from a table of voices, picked by ear from the same lap rendered three ways (F1 V10, Lexus LFA V10, Ferrari flat-plane V8), and the one you hear is the LFA: 4.8 litres revving to 9,500 rpm, howling around 790 Hz at the top, with a loud intake and a silencer bypass that opens high in the revs, as Yamaha tuned the LFA ([Yamaha](https://archive.yamaha.com/en/news_release/2009/20091021.html)). It sits where you get chest and edge at once; the F1 V10 screams an octave higher. A stack was tried and dropped: the LFA with the F1 V10 locked an octave above and a flat-plane V8 underneath. Subtle, nobody could hear it; bold, its top end whined. `VOICE=f1 node tools/sound-bench.mjs` measures another voice. Your LFA also runs the rasp rivals' grit and clipping (`RASPY`, picked by ear): flat out at 12,500 rpm its sound centre moves from 763 to 1,019 Hz and the share above 1.5 kHz from 8.8% to 10.2%, squeal still heard in 99% of slides.

| Measure | F1 V10 | LFA V10 |
|---|---|---|
| Strongest tone flat out at 12,500 rpm | 1,542 Hz | 772 Hz |
| Share above 1.5 kHz, flat out | 27.4% | 8.5% |
| Rasp throb at 9,000 rpm | 8.3% | 18.0% |
| Share below 150 Hz, a pushing lap | 3.2% | 5.5% |
| Loudness of a pushing lap | −18.2 LUFS | −18.0 LUFS |

**Every team has its own engine.** Rivals used to run your LFA with up to 1.2% of pitch between them, so a pack sounded like copies. Now every rival runs your LFA with one trait, kept by team colour race after race: stock, rasp (gritty, clipped), blap (pops and crackle off the throttle) or oomph (chest thump), each a step lower in pitch (3%, 6%, 10%) and never higher, so none is buzzier than yours. A V12, two V8s and higher-pitched LFAs were tried and dropped as buzzy; timbre alone, at one pitch, was too alike to hear. Rivals also sit under your car, not over it (as [Need for Speed Unbound](https://80.lv/articles/a-deep-dive-into-need-for-speed-unbound-s-sound-design) keeps the player's car up front): each has your car's low chest thump, with a darker, less clipped exhaust, and the whole field is 5 dB lower against your car than at first (`RIVG`, by ear; heard alone, the mix's squash lifts them back so they measure only 1.6 dB down). Each rival alone at 10,000 rpm flat out:

| Trait | Pitch | Share above 1.5 kHz | Centroid |
|---|---|---|---|
| Stock | 100% | 5.8% | 989 Hz |
| Rasp | 97% | 9.1% | 1,112 Hz |
| Blap | 94% | 5.0% | 825 Hz |
| Oomph | 90% | 4.0% | 615 Hz |

Two rivals differ by 8.7 dB (median of 28 pairs, RMS across third-octave bands; 4.1 dB when all ran the same LFA). Off the throttle the blap car crackles: 56 spikes in 1.2 s after lifting, against 0–1 for the others. Before the darker rival mix, the stock LFA rival had 15% of its sound above 1.5 kHz; your own car has 10%.

### Sound that tells you things

Racing studios agree that the mix matters more than any one sound: Need for Speed Unbound's audio director says good sound design is wasted if the mix isn't clear, and Turn 10 found that finer tyre sound in Forza Motorsport 4 helped drivers set faster laps. Research says the same about speed: drivers who hear 5 dB less noise judge themselves slower ([Horswill & Plooy, 2008](https://journals.sagepub.com/doi/abs/10.1068/p5736)). So the sound is measured on what it tells you (`node tools/sound-bench.mjs`, which drives a pushing lap with the game's own physics and plays it through the game's own synth):

| Measure | Before | Now |
|---|---|---|
| Tyres just starting to slide: squeal heard over the engine | 73% | 92% |
| All slides: squeal heard | 93% | 98% |
| Wind and tyre roar against the engine at 300 km/h | 12 dB under | 5 dB over |
| Same revs, 150 to 300 km/h: whole car louder by | 0.5 dB | 5.6 dB |
| Loudness of a lap (ASWG-R001 asks −18 ± 2 for portable) | −19.2 LUFS | −18.6 LUFS |

Two changes. When the tyres slide, the engine and the wind step out of their band (1 to 1.9 kHz, up to 12 dB), the way a film mix ducks music under dialogue, and the squeal starts sooner (it follows the square root of the slide). Wind now grows as speed cubed, because aerodynamic noise power goes as the sixth power of speed, and tyre roar as speed to the 1.5, the 30 dB per decade of tyre/road noise. It's a low rush of air, rolling off above about 900 Hz at 300 km/h, so it whooshes rather than hisses. At top speed it's louder than the engine, as it is in an open cockpit, which is what it takes to pass the 5 dB that changes how fast drivers think they're going.

**Squeal removed.** A play tester couldn't stand the tonal squeal, so it's gone, along with the engine and wind stepping aside for it. Before, the squeal was heard over the mix in 99% of sliding moments (8.6 dB over everything else in its band); now there is none, and a pushing lap is 0.5 dB quieter (−17.1 to −17.6 LUFS). The low rubbery scrub stays: on a controller it's how you hear the tyres let go.

### Revs you feel

Sound-quality research finds that what makes an engine sound sporty is how much its level jumps when you open the throttle ([SAE 2006-01-0098](https://saemobilus.sae.org/papers/psychoacoustic-modelling-sound-attributes-2006-01-0098)), and that roughness, the rasp of a sound throbbing 20 to 150 times a second, reads as sporty ([HEAD acoustics](https://cdn.head-acoustics.com/fileadmin/data/global/Abstracts/Abstract-AAC-2009-Evaluation-of-a-perceptual-model-for-engine-roughness.pdf)). Measured with `node tools/sound-bench.mjs`:

| Measure | Before | Now |
|---|---|---|
| Flat out, 5,500 to 12,000 rpm: louder by | −0.2 dB | 7.1 dB |
| Lift to flat out at 9,000 rpm | 9.6 dB | 13.9 dB |
| Rasp throb at 9,000 rpm flat out | 14.2% | 18.1% |
| Share of the sound below 150 Hz | 1.1% | 13.3% |
| Wind at 300 km/h, whoosh against hiss | −14.7 dB | +14.0 dB |
| The grid: level as the lights come on | −28 dB, flat | −24 rising to −21 dB |

The engine now gets louder as it revs and as you open the throttle, after its pipes, so the clipping that gives it its edge no longer pins its level. The clipping is lopsided, which adds the even harmonics of a raspy exhaust, and flat out each firing varies a little more. A chest-thump layer takes the low end of the two banks' uneven beat (about 40 to 160 Hz) and clips it, so its harmonics carry the thump even on laptop speakers, the trick Waves' MaxxBass uses. Every engine's idle hunts a little, so no two drone alike, and on the grid each rival revs in its own rhythm: a blip now and then while the cars roll up, quicker as the lights come on, and from the fourth light launch revs, hunting round the bite point. Those revs are sound only; the cars' physics never sees them.

### You hear the whole field, through real air

Every rival runs the same engine model, and the camera listens with two ears 18 cm apart. Each car's sound is written into its own delay line and read back after the distance divided by the speed of sound (343 m/s). Nothing is faked: the pitch drop as a car screams past, the lag before you hear a distant car, and which ear hears it first all come out of the geometry. Air soaks up treble with distance, and a car is louder and brighter from behind, where its exhaust points.

Your own engine echoes off whatever is actually beside you: walls, tyre barriers (which soak up sound), grandstands and garages. Under a bridge it flutters between road and deck. The crowd in the grandstands murmurs from where they sit and cheers at lights out and the flag.

Measured with an offline rig that runs the game's own audio code:

| Measure | Physics says | The game |
|---|---|---|
| Pitch ratio, car passing at 288 km/h | 1.608 | 1.606 |
| Level per doubling of distance | −6.0 dB | −5.7 to −6.3 dB |
| Treble lost to air at 4 kHz, 144 m (ISO 9613-1) | −3.1 dB | −3.1 dB |
| Treble lost to air at 8 kHz, 144 m | −10.3 dB | −10.1 dB |
| Gap between your ears, car 10 m to one side | up to ±650 µs | ±625 µs |
| Echo from a wall 6 m away | 35.0 ms | 35.1 ms |
| Echo from a bridge deck 5 m up | 29.2 ms | 29.2 ms |
| Your engine in open country, before vs after | | within 0.1 dB in every band |

The worst case (you flat out, eight cars round you, walls both sides, under a deck) uses about a quarter of the audio thread's time on a laptop.

### Moments that hit

The loud moments used to have nowhere to go. Everything passed through one soft clip that capped the game at −8.9 dB, so a crash, a gearshift bark or a car screaming past was squashed into the same level as the engine. Now the master's ceiling is −1 dB, the true-peak limit of the loudness standard the game already follows (ASWG-R001), and the engine keeps its own clipping in its pipes. The hit itself skips both, and comes in after the raw squash, so it lands clean.

A hit is built from what a real one is made of, as [Codemasters](https://the-race.com/gaming/f1-24-how-sounds-are-recorded) records carbon fibre crushed against Armco for its F1 games and [BOOM's ROAD RAGE](https://www.podcastvideos.com/boom-library-road-rage-essential-vehicle-crash-sound-effects-for-film-and-games/) splits crashes into layers: the crunch of carbon breaking (a few big breaks inside one solid crunch; a thinning crackle of tiny fractures was tried and sounded like frying fat), the dull thump of the car's mass, a short bark from the steel barrier, shards skittering away and the grind of sliding along the wall. The hit also goes to the place, as the engine does: it bounces back off the stands, trees and hills, so it sits out at the car instead of at your ear. Game engines place a sound by how much of it is dry and how much comes back from the room ([Wwise](https://audiokinetic.com/a-wwise-approach-to-spatial-audio-part-1), [Unreal](https://dev.epicgames.com/documentation/en-us/unreal-engine/sound-attenuation-in-unreal-engine)); the hit used to be all dry. Now it stands out 10.9 dB over the car instead of 15.3, and rings on 1.6 s in the desert, 1.7 s at a typical track and 2.1 s in the mountains, where it used to stop at 0.8 s everywhere. A harder hit is longer and fuller, not only louder: a 5 m/s tap is a knock, a 25 m/s crash rings on for over a second. The old hit was mostly a sinking sine: 86% of it sat below 150 Hz and a quarter to two-fifths of it was pure tone, a kick drum more than a crash. Now about two-fifths is below 150 Hz, a third sits in the crunch's 150 Hz to 1 kHz, about 2% is above 4 kHz (no sizzle), and about a tenth is tone. In a crash everything else drops up to 10 dB and dulls to about 500 Hz, with a faint ring, then comes back over about a second. It's the stunned beat racing films use (*Rush*, *Ford v Ferrari*), and the idea behind DICE's HDR audio in Battlefield: for a moment the loudest, most important sound gets the room to itself.

Your own car sounds different from each camera, as Gran Turismo 7 and Forza remix by view. Onboard you hear the airbox over your head and the gearbox under you, with the dull front side of the exhaust. From outside, the pipes point at you from behind and sound brighter, and the gearbox fades with distance faster than the exhaust does. Racing slicks scrub before they squeal: a rough, rubbery tearing that comes in a third of the way to a squeal, so the first hint of a slide is felt as grit.

**Your car is raw; the rest sits where it's set.** The raw sound (after Battlefield's War Tapes: squashed and driven into lopsided clipping, like a camera on the pit wall) used to run on the whole master. Every time your engine dipped (a lift, a shift, a quieter view) the squash eased off and lifted everything else with it, so wind, rivals, whooshes and the place kept coming back up, and turning them down barely worked: a 5 dB cut to the rivals measured 1.6 dB. Now only your engine is squashed and driven (2.5:1, driven 5x), and everything else is laid under it at fixed levels; the master only has a ceiling for peaks. The same 5 dB cut now measures 5.0 dB. Rival traits are trimmed so each sounds different, not louder (loudest to quietest 2.6 dB; 6.4 dB untrimmed). With nothing lifting it, the tail after a rev is shorter (390 ms typical). Harder squash on the car (5:1 and up) was tried and dropped: it flattened the speed you hear. The rest of the rawness is in your engine: harder clipping (`RASPY`; raw noise on every pulse was tried and hissed like wind on the throttle), then a speaker's roll-off at 3.5 kHz (`CAB`), as a guitar cab tames a distorted amp, so it crunches without fizz.

**Overrun pops are bangs, not static.** Each pop is unburnt fuel lighting in the hot pipe: three sharp kicks under 2 ms apart (pops come as rapid pulse clusters, [arXiv 2603.09391](https://arxiv.org/html/2603.09391)), a crack of pipe-dulled noise and a little of the silencer's 170 Hz boom. A single clean kick and boom sounded hollow (centred at 180 Hz, nothing above 1.5 kHz); the old hiss centred at 2.7 kHz. Now they centre near 1.6 kHz, with 24% of their sound above 1.5 kHz, and sit 14 dB lower in the mix than the first version (by ear). They used to be bursts of hiss, one every few firings, which at high revs means hundreds a second: a smear, and the engine's clipping flattened them to its own level. Now they come at a steady 8 a second on a lift and 30 through a downshift, never overlapping, and ride past the squash with the hits. Coasting down from 11,000 rpm, the loudest moment stands 14.8 dB over the average (12.0 dB as static), with separate bangs where there were none.

**The place answers.** Engines used to sound in a void outdoors: when one stopped, all trace of it was gone in 190 ms. Now stands, trees and hills 15 to 65 m away send it back 90 to 380 ms later, dulled by the air and thinned of bass (distance implied by cutting highs and lows, after [BOOM Library's outdoor reverbs](https://www.audiokinetic.com/outdoor-impulse-responses-boom-library)), alternating sides, and feed a dark tail of about 2 s. How much comes back follows what's actually there: every few frames the game looks for stands, buildings and walls 15 to 70 m away on each side (more the taller, longer and nearer they are; trees a little), plus each setting's own terrain that isn't built as a solid (rock faces in the mountains, nothing in the desert), as hills shape outdoor sound first in [Hitman 2's reverb](https://www.intel.com/content/www/us/en/developer/articles/case-study/hitman-2-enhancing-reverb-on-modern-cpus.html). After a rev the place sounds on (to 30 dB down) for 200 ms in the open, 780 ms in a typical spot and 970 ms walled in by stands or rock; it was 690 ms everywhere. Measured around five real laps (median of the two sides): desert 0.22, parkland 0.31, forest 0.45, coast 0.51, alpine 0.70, so a desert's far echoes come back 7 dB quieter than before and a mountain valley's 3 dB louder. A longer tail (950 ms typical) was tried and was too wet. It's the open-air version of what Forza does with traced reflections and convolution; walls, decks and tunnels still add their own echoes and a longer tail on top.

**Revving on the grid revs like an engine.** In the automatic and paddle gearboxes the revs used to jump straight to the pedal (capped at 10,000) and drop just as fast. Now the engine revs free in neutral on the clutch car's own torque and drag, on a heavier flywheel: idle to 12,500 in 0.42 s (the LFA takes 0.6 s, as Lexus quotes), back to idle over 1.5 s, and held flat it sits on the limiter. The clutch car keeps its own, faster physics.

**Wind stays where it was.** It was turned down three times (to 10 dB under the engine at 300 km/h) while chasing a "wind on the throttle" that turned out to be raw noise on each engine pulse. With that gone, the wind came back, then settled 6 dB under its old level by ear: under the engine at 300 km/h, and 1.9 dB louder from 150 to 300 km/h. The place's own wind (gusts in the country and desert ambience) is 6 dB down too, and the city's random car horns are gone: they grated.

**Air rushes past what you pass.** The game hands the sound the eight nearest posts, trunks, signs and people within 30 m of the camera; each throws a burst of air that swells as it nears, sits on its side and drops in pitch as it goes, the onboard "zoom, zoom, zoom" past a row of trees. At 300 km/h past a post every 20 m, the air on that side swells 3.0 dB at each post, a hint rather than a gust: the whooshes were cut twice by ear, now about 16 dB under where they started.

**The start.** At lights out every car used to drop from its launch revs to idle: the automatic gearbox has no clutch, so standing still its revs read 4,000, and the CPU drivers launch identically, so all seven then climbed in lockstep. Now each car holds its own launch revs (about 9,600 to 11,000) through its reaction time, dips as the clutch bites, flares with wheelspin, and hands over to its real revs when the car catches up, each at its own moment. Yours does the same unless you work the clutch yourself. No two engines are tuned quite alike (up to 1.2% apart), so a pack at the same speed beats like separate cars, not one drone. As the lights come on the crowd hushes and the place falls away under the revs, so lights out lands on a held breath. All of this is sound only; the physics never sees it.

Measured with `node tools/sound-bench.mjs` (with the raw mix and the V10):

| Measure | Before | Now |
|---|---|---|
| Loudest a sound can be | −8.9 dB | −1 dB |
| Time the master squashes the mix by more than 1 dB | 2.9% | 0% |
| A 25 m/s crash over the car you were hearing | 2.6 dB | 12.3 dB |
| The car, half a second after a crash | level | 3.6 dB under, dulled |
| Onboard vs chase view | same sound | 1.3 dB louder, the airbox howling over your head |
| Lowest revs heard in the first second of a launch | 4,000 rpm, every car | 8,324 rpm |
| Spread of the field's revs 1 s after lights out | none (all 4,000) | 9,875 to 10,784 rpm |
| Loudness of a pushing lap | −18.9 LUFS | −18.2 LUFS |
| Tyre squeal heard when it starts | 93% | 98% |

### Rivals drive the same car you do

Seven CPU drivers race you over about 4 minutes: the lap count comes from how long the track takes, usually 3 or 4 laps. Pick the field on the track screen: **Club** (easy) or **Pro** (the fastest), or **Solo** for a time trial against a ghost. The old Pro field between them was retired in December 2026 (a saved choice of it becomes Club), and Elite was then renamed Pro, in the code too. Saved wins and choices move with it: Elite's become Pro, the old Pro's become Club. Results below that mention Pro were measured on the old Pro field; Elite there is today's Pro.

They get no help. Each one drives the same car through the same physics with the same three controls you have: steering, throttle and brake. There's no extra grip and no catch-up, so a driver who is behind stays behind unless they're faster. Each driver has a pace (how close to the car's limit they drive), a consistency (how much their corner speeds wander from lap to lap, and how often they overcook one) and a grid slot from qualifying. You start at the back.

How they drive:
- **Line and speed.** They follow the racing line and work out the fastest speed for every metre of it. Tyres can't brake and turn flat out at once, so braking that runs into a corner gets only the grip the turn leaves (plus a little: these tyres give more than a textbook friction circle). The fastest driver uses 97% of the grip, the same plan as the braking line, just inside full lock.
- **Lanes.** Every car plans its lane at the point it's steering towards. A car alongside fences it in on that side, and a car pinned to the edge on a corner exit keeps a car's width. A car alongside is fenced where it actually is, not where the racing line would take it, so two cars go through a corner side by side instead of one turning in on the other. If it's coming across, they move away before it arrives.
- **Following.** They never drive into the back of anyone. They leave just enough room to stop behind you even if you brake as hard as your car can, the safe-gap rule self-driving cars use ([Mobileye's RSS](https://arxiv.org/abs/1708.06374)), so they still sit right on your gearbox through the corners and take the slipstream. They watch where you're heading as well as where you are: a car drifting into their path counts before it gets there. On the bunched first lap they leave an extra car's length.
- **Passing.** They wait in the slipstream and go for the inside of the next corner, or either side on a straight. If you've shut the inside, they go round the outside.
- **Hunting.** Stuck for 1.5 s close behind a car they're quicker than somewhere on that stretch, they go after it. That car stays their target, even once they've pulled out beside it, until they're past or the gap opens.
- **Fighting.** Going for a gap or alongside a car, they dig deeper than the pace they can hold for a whole race: up to 4% more of the grip (never past the braking line's 97%), so they brake later and carry more speed. Only the attacker does this. Defenders who dig deeper too just cancel it out, and nobody gets past.
- **The start.** Off the grid they hold their own lane on the run to the first corner and drift onto the line, instead of all diving for it at once.
- **Yielding.** With no room beside a car that's clearly ahead, they back out and tuck in behind. Level with it, they hold their ground: the other car has to leave them room. About to be lapped, they take the blue flag: off the line and a lift, so the leader gets by within about 15 seconds.
- **Defending.** With a car tucked in behind and a braking zone coming, they make one move to cover the inside, before they brake, then hold it until the braking is done, as F1's [driving standards](https://www.formula1.com/en/latest/article/explained-everything-you-need-to-know-about-f1s-driving-standards-guidelines.6VnN5LyImVruJmzaq7kZbh.6VnN5LyImVruJmzaq7kZbh) allow. No moves under braking, none once your nose is alongside their rear wheels (that room is yours), and none against a car closing much faster.
- **Mirrors.** A car coming in hot, one that would hit them at 2 m/s or more when they brake for the corner, gets out of the way: they move a car's width aside, quicker than a normal lane change. A car just sitting on their gearbox doesn't.
- **Pressure.** A driver with a faster car glued to their gearbox may brake too late into a corner, run wide and leave the inside open. Cool heads crack less often. On these twisty tracks the car in front usually holds the inside, so this is where most passes come from, as on tight street circuits.

**The tow is new physics for everyone.** Right behind another car you get up to 25% less drag, fading out over 40 m. That works for you too.

Measured on a headless test bench that runs whole races about 90 times faster than real time, on the current twistier tracks. The stand-in "player" is a CPU driver 3% off the limit.

Across 18 races (Club, Pro and Elite fields, 6 drops each):

| Check | Result |
|---|---|
| Passes after the opening lap | about 8 per race (was 0.8 before pressure and close following) |
| Different winners | 2 or 3 per field over 6 races |
| Finishing order matches pace (rank correlation, 1 = perfect) | 0.94 to 0.96 |
| Time off the road, all cars | 0 s per race |
| Cars stuck or not finishing | 0 |
| Time cars spend touching each other or a wall | under 0.03 s per race |

Two cars alone, neither making mistakes, over 4 minutes on 6 drops × 2 starts: a car 3% faster gets past in 8 of 12, 2% faster in 5 of 12, and an equal car never does. Every other pass has to be earned by pressure.

What testing caught on the way: cars squeezed into the barrier on corner exits, cars reversing off the grid, faster cars sitting on the outside of corners where they gain nothing, faster cars hanging back because they assumed they braked worse than they do, cars braking too late into long corners once the circuits got twistier, mistakes that made a slow driver faster instead of wide, and bumper-to-bumper nudging in the first-lap pack. The first version had the pole sitter winning most races (rank correlation 0.22).

Against a player who never gives room (drives their line at near the limit and ignores everyone), there are about 6 touches per race, and in 5.5 of them the player hits a rival (see Race craft below).

#### Race craft: following, passing, defending, getting out of the way

The rivals used to cause most of their own crashes. A race bench (`node tools/race-bench.mjs`) runs whole races and counts every touch at 1 m/s or more, and whose fault it was: the car behind in a nose-to-tail, otherwise the car that moved across. Three fields, 60 races each (10 tracks, 6 grids):
- **CPU only:** all 8 cars are CPU drivers.
- **Fast blind car:** the player is a robot on the racing line at 97% grip that never looks at anyone, like a player who dive-bombs.
- **Slow blind car:** the same robot at 80% grip, a slow car that won't move over.

| Per 60 races | Before | After |
|---|---|---|
| Touches caused by rivals, CPU only | 134 | 25 (5.4× fewer) |
| Touches caused by rivals, fast blind car | 120 | 35 (3.4× fewer) |
| Touches caused by rivals, slow blind car | 289 | 37 (7.8× fewer) |
| Rivals hit by the fast blind car | 530 | 330 (1.6× fewer) |
| Every touch, all three fields | 1,246 | 568 |
| Rival time off the road, all three fields | 97 s | 0 s |
| Rival time stuck behind the slow car, per race | 259 s | 129 s |
| Winning lap, CPU only | 78.4 s | 78.7 s |
| Passes, CPU only | 641 | 473 |

Passes fell because many of the old ones were cars bumping each other out of the way. Cars now get past the slow car twice as fast.

Borrowed: the safe following gap from [Mobileye's RSS](https://arxiv.org/abs/1708.06374); one defensive move, no moves under braking and the overlap rule from F1's driving standards; and from [Gran Turismo Sophy](https://ai.sony/blog/dont-cross-that-line-how-our-ai-agent-learned-sportsmanship), the lesson that a driver punished for every touch turns timid, so only the touches that are your fault count (rear-ending, moving across into a car beside you). Fixing these also found a game bug: on one figure-eight track, cars on two stretches side by side touched through the barrier between them at up to 107 m/s. Cars now only touch when they're within 30 m of each other along the lap.

#### A closer field

Play testing also said a bunch of rivals got stuck at the back while 1 or 2 drove off. To split pace from traffic, a bench (`node tools/spread-bench.mjs`, 20 Pro races on 10 tracks) runs each race, then each driver alone from the same grid slot. The winner finished 13.6 s ahead of last. 9.1 s of that was pace: a Pro field spanned 1.2% to 4.5% off the limit, plus up to ±1.2% of form on the day, so the fastest and slowest could be 5% apart, about 3 s a lap. The other 4.5 s or so was traffic, nearly all of it on lap 1, where the pack queues through the opening corners while the pole sitter has clean air.

Each field now spans 2% (Club 5.25% to 7.25%, Pro 1.85% to 3.85%, Elite 0 to 2%; since then Club moved 1% quicker to 4.25% to 6.25%, then back 0.2% to 4.45% to 6.45%, then, as play testing found it too hard for an easy field, to 6% to 8%, and Elite was made faster and closer: see below), about a real F1 grid's spread, with the middle where it was, and form on the day is ±0.5%. Winner to last fell from 13.6 s to 10.8 s, and P2's gap from 2.8 s to 2.3 s. Side by side rose from 29 s to 35 s a race, and the finishing order follows pace less strictly (rank correlation 0.85 to 0.76): closer cars swap places more. Touches stayed the same.

The lap-1 queue resisted every fix tried: dropping the first-lap extra gap, a shorter following margin, a longer tow, a grid closer to pace order, and rivals that pull away as soon as the car ahead does. Each moved winner-to-last by 1 s at most, and most traded it for more touches. A short race makes lap 1 count for a lot.

#### Racers, not passengers

Play testing said the safer rivals were scared to pass. The race bench agreed: faster rivals sat behind a mid-pack player for 50 s a race and passed them 0 times after the start. A fourth field tests that: the blind robot at 86% grip, about 3.8% off the limit and slower than 5 of the 7 rivals. Five things were holding them back. They planned off-line braking as if downforce didn't help, so any move meant braking early. They only ever tried the inside, which a defender always shut. A defence fired whenever a corner was within 160 m, which on these tracks is most of the lap. Pulled out to pass, they stopped counting the car as in their way, forgot the attack and tucked back in. And they braked hard for a car level with them, or dodged one that was only following closely.

Shipped version against now, 60 races per field (these tracks have changed since the table above, so the numbers differ from it):

| Per 60 races | Before | After |
|---|---|---|
| Passes, CPU only | 449 | 1,011 (2.3×) |
| Side by side, CPU only, per race | 13 s | 29 s |
| Touches caused by rivals, CPU only | 27 | 28 |
| Mid-pack robot: faster rivals stuck behind it, per race | 50 s | 26 s |
| Mid-pack robot: side by side with it, per race | 4 s | 21 s (5×) |
| Mid-pack robot: rivals pass it after the start, per race | 0.0 | 0.6 |
| Touches caused by rivals, the three blind-robot fields | 79 | 166 |
| Hard touches (over 4 m/s), all four fields | 473 | 351 |

The price of fighting is contact: against a robot that never gives room, rivals now cause twice as many touches, because they hold their ground instead of backing off. Hard touches still fell.

#### Elite: the best there is

Play testing said Elite should be harder, with a fight through the pack for the whole race. A new bench (`node tools/pack-bench.mjs`) starts a blind robot last in 30 Elite races, with your aids off so the rivals drive at the limit too, and records its place and how long it spends fighting (within a car's length behind or beside a rival) in each tenth of the race.

At the fastest pace a CPU driver can manage, the robot won all 30 races, led by 60% distance, and spent 3 s fighting in the second half of the race. Elite was built so its quickest driver ran the braking line's plan (97% of the grip). More grip makes a CPU driver faster up to 99%; past that they run wide and lose time (solo laps, 10 tracks). So Elite now runs from 99% grip down to 0.75% off the old top, a 1.2% spread instead of 2%, and fights up to 99% too. Elite drivers also make half the mistakes.

| 30 Elite races, robot at 99% grip starting last | Before | After |
|---|---|---|
| Robot wins | 30 | 9 |
| Fighting, second half of the race | 3 s | 65 s (20×) |
| Fastest lap of the race | 74.4 s | 74.0 s |
| Touches caused by rivals, all-CPU, 90 races | 53 | 55 |
| Spins | 0 | 0 |

A driver at the braking line's pace now finishes about 2nd instead of fighting the leader all race: Elite is for drivers faster than that. One thing didn't change: a car that drives straight at the pack still gains 5 places in the first 20 s, while the rivals queue behind each other through the opening corners (see A closer field).

Then play testing asked for Elite a tiny bit easier: it moved 0.2% slower, to 0.25% past the braking line's plan down to 0.95% off it. The same robot at 99% grip now wins 12 of 30 races instead of 7, still fighting 10 to 19 s in every tenth of the race; at 97% grip it wins 3 instead of 0. Elite was then renamed Pro. Play testing then found its two quickest drivers too far ahead on most tracks, so Pro moved to 1% to 1.8% off: the top 1.25% slower, the back 0.85%. A robot at 95% grip on full aids, starting last, finished 4.6 s behind the winner on average and more than 5 s behind in 10 of 30 races; now 2.2 s and none. At 93% grip: 6.5 s and 25 of 30 races, now 3.5 s and 1.

### Every device drops the same band

A falling band is chaotic: a difference in the 16th decimal place grows into a different circuit within a few seconds. Browsers are allowed to round `Math.pow`, `Math.hypot`, `sin`, `cos` and cube roots slightly differently, and they do. Node and Chrome disagreed on `pow` in the band's starting pose, and Safari's engine landed 6 of 6 test bands in a different shape from Chrome.

So the drop uses only add, subtract, multiply, divide and square root, which every engine must round identically, with its own sine, cosine and cube root built from those. After the change, the same 6 bands drop to rest identically, bit for bit, in Node, Chrome and Safari's JavaScriptCore. The replacements agree with the built-in functions to within the last digit, so the physics is unchanged.

### Every track is raceable

The drop is deterministic, so each band is simulated once before you see it. If two parts of the circuit would share the same space, the game picks the next variation of that band instead. Where the band crossed itself, the upper road climbs onto a bridge (up to three levels, ramps no steeper than 12% and rounded at the top and bottom, and never steeper than 18% where a ramp meets a hill), and crossings close together along the lap are set to agree about which road goes over.

In testing, 150 of 180 drops were raceable on the first try (163 on flat ground), and the next variation fixed all of the rest. Most of the extra misses are stacked decks on a slope: one part of a high deck gets lifted over its neighbour until both reach the 26 m limit side by side.

### Bridges stand on the ground

`node tools/terrain-bench.mjs` drops bands through the game's own code and counts what goes wrong with the land: ground through the road, road edges over a drop, decks with air under them, pillars that miss the ground, lumps under bridges, slopes too steep for grass, and folds. The untouched hills score zero on every one, so every defect it finds comes from fitting the land to the road.

Over 300 drops (100 each of large, medium and small):

| | Before | After |
|---|---|---|
| Pillars whose foot misses the ground | 1,093 | 0 |
| Road samples with a deck over air and no pillar | 1,380 | 0 |
| Ground squares steeper than 1 in 1.5 | 27,868 | 9 |
| Ground squares with a fold | 35,973 | 18 |
| Road edges standing 0.5 m+ over the land (a retaining wall) | 407 | 16 |
| Spots where ground pokes through the road | 0 | 5, at most 11 cm |

- **The whole site is graded at once.** Each road's height used to be smoothed along the lap without looking at the parts of the lap beside it, so two roads 40 m apart could end up 30 m apart in height with no room for a slope between them. Now every pair of roads within 160 m is kept within what a 1 in 2 bank can join, and that's solved together with the smoothing and the grade limit, as a site engineer grades a whole plot rather than one road at a time.
- **The land is a smooth sheet pinned to the roads.** Instead of pushing the hills up or down near each road, the change from the natural hills is solved as a stretched membrane (as in Hnaidi et al. 2010): held at each road's height, resting on its banks and cuttings, and easing back to the natural hills 600 m out. Beyond the detailed 5 m grid the same 1 in 2 limits still hold, so it never steps where the two grids meet.
- **Bridge or bank, decided by whether the bank fits.** A raised road gets an earth bank where there's room for one, and a span on pillars where another road's cutting would take the bank away (the rule Galin et al. 2010 use per stretch of road). A bridge spans the road below, then room for the earth bank at each end to come down at 1 in 2, as bridge manuals draw a spill-through slope. Under a span the land stays as it was, 2 m clear of the deck.
- **Bridges are built like real highway overpasses.** Before, a bridge was one solid slab on a square post every few metres. Now it's built the way US highway manuals draw it: a 25 cm deck slab on 7 precast concrete girders 3 m apart, 1.45 m deep in all ([FHWA LRFD superstructure example](https://www.fhwa.dot.gov/bridge/lrfd/fc_9.cfm), [WisDOT Bridge Manual ch. 13](https://wisconsindot.gov/dtsdManuals/strct/manuals/bridge/ch13.pdf)). Each pier is a concrete cap on 3 round columns, or a hammerhead (one wide column with a tapered cap) on bridges where a pier stands over 12 m tall. Girders sit on bearings, with a cross-beam over each pier, and there's a steel expansion joint and a backwall at each bridge end.
- **Piers go where engineers would put them.** Spans are at most 36 m, split evenly, with a pier each side of a road below and columns kept clear of that road's run-off. Where the gap is too wide to fit a pier beside the road, a straddle bent spans the road with its cap tucked inside the deck, as TxDOT builds them ([TxDOT Bridge Design Manual, straddle bent caps](https://www.txdot.gov/manuals/brg/lrf/chapter-4--substructure-design/section-6--steel-straddle-bent-caps.html)). Piers turn to line up with a road crossing at an angle, up to 45°. Each column's foot sits under the lowest ground beneath it.

Across 50 large drops:

| | Before | After |
|---|---|---|
| Columns standing in another road's run-off | 487 | 0 |
| Supports | 3,187 square posts | 1,499 piers (3,644 columns) |
| Longest span not over a road | | 36 m |
| Drops with a span over a road longer than 60 m | 22 | 7 (worst 136 m, where several roads cross under one deck) |
| Bridge meshes to draw (l-1777) | 165 | 29 |

- **Abutments are solid.** Each bridge end is a 5 m deep concrete block with the earth bank right up to it, not a thin wall with a hole behind it.
- **Gravel traps fit the room.** A trap stops short of another road with room for a bank between them, counting a trap that faces it from the other side.
- **Hairpins on hills are flatter**, as road engineers ease the grade round a switchback. The ground's 5 m squares can't follow a road that twists that fast, so the verge sank and got a retaining wall. Now a 40 m hairpin climbs at most 6%.

- **Hairpins by bridges are eased too.** Near a crossing the road may climb harder to find room, but a hairpin there still gets a curve-eased grade, so its verge doesn't sink into a ledge.
- **The coast goes on the low side.** In the ocean town the sea faces the lap's low side, as a harbour front is a town's lowest street, and the water sits a few metres under the lowest road near it. The hills sink to the sea only past the road's banks, and the slope down to the water widens where the land stands high. Before, the sea faced a random way and flattened the land under the road after it was graded, leaving the banks standing as a block of land (l-79203). Steep drops after the sea on 16 coast tracks: 905 → 0.
- **Lakes and car parks only on near-level ground.** Water lies level, so on a hillside a lake dug a pit (45 m on l-4). A lake now shrinks until the ground under it spans 14 m or less, a car park needs ground within 12 m, and both get banks 2.5 m out per metre dug. Steep drops from scenery on 20 inland tracks: 36 → 0, with 22 of 25 lakes and car parks kept.

- **A bridge carries on over a cutting.** Where a bridge's approach runs on the hillside right beside a sunken road, there's no room for a bank between them, and the land dropped in a near-vertical step. Now the bridge is lengthened over it on pillars, as engineers lengthen one over a cutting, and gaps of a few metres between two spans become one deck. Spots steeper than 1 in 1.5 over all 7,500 drops: 138 → 4.

Across 7,500 drops (seeds 1 to 500 small, 1 to 1,000 medium, 1 to 6,000 large), tracks with a land defect (folds aside): 932 before this work, 103 at the last release, 42 now. Still to fix: 28 road edges just over 0.5 m above the land, 18 places a bridge deck runs within 1.5 m of the ground, 6 short raised stretches beside a bridge with air under them, and 4 steep spots.

### Nothing stands on the road, and everything beside it is solid

Every grandstand, garage, tree, fan, lake and gravel trap is checked against every part of the lap before it's placed, bridges included. A probe that samples every surface in the scene found something on the road on 23 of 25 test tracks with the old placement: grandstand roofs through bridges, trees on the tarmac, gravel spilling across the next straight. Now it finds nothing on any of them.

What you can see beside the track you can hit: barriers, tyre walls, bridge walls and pillars, the start gantry, grandstands, garages, trees, hedges, parked cars, tents and fans. You pass under bridge decks and grandstand roofs. A head-on hit at 250 km/h bounces you back at about 36 km/h off a barrier and 15 km/h off a tyre wall. In 8 minutes of random flat-out driving the car never ended up inside anything.

### Kept on the circuit, without invisible walls

A play tester flew off a bridge ramp into the city and couldn't find her way back. The barriers stopped wherever the road left the ground, and bridge walls only began once it was 1.2 m up, so every ramp had an open gap. Now:

- **Bridges are solid.** Every raised stretch has a cast concrete parapet like a highway bridge rail: 1.07 m tall and 0.6 m thick with a sloped foot (the height of the FHWA-tested F-shape), where it was a paper-thin sheet. It meets the trackside barriers, which close in to join it.
- **Raised road stands on earth.** Ramps sit on grass banks at 1 in 2, like a road embankment, instead of hollow concrete boxes. Where it crosses another road it spans it like a highway overpass: open underneath, the ground level with the road below, the deck on pillars, and a cast concrete abutment at each end that holds back the bank, its wings falling 1 in 2 with the bank's sides. The abutments are solid. The bank used to slope down under the deck itself, so a lump of grass climbed up between the pillars and cars drove through it: across 60 tracks, earth over 0.5 m above the road below filled 25% of the ground under bridge decks (49% for a day, once the verge was graded up to every road). Now it's 0.5%.
- **Barriers move in instead of stopping.** Where another part of the lap runs close, the barrier sits between the two roads; before, it was left out, which was both a way off and a shortcut.
- **Barriers reach the ground.** On hills a car could climb a bank and slip over a 1.1 m barrier whose height was taken a few metres away. Now they reach below the ground.
- **Gravel bites.** It drags about 0.7 g, up from 0.25 g, where cars skated across.

Measured by firing the car off the road at 216 km/h, 25° out, from every other sample on both sides, with no aids, and counting how often it escapes the circuit:

| Track | Before | Now |
|---|---|---|
| l-110 (alpine) | 5.2% | 1.8% |
| s-572 (alpine) | 3.1% | 0.7% |
| m-55 (city) | 0.3% | 0.2% |

The escapes left are mostly where two parts of the lap sit close on a steep hillside.

**Three cameras people can drive with** (C, or the View button). The chase camera stays. The cockpit view sat 1.25 m up, too low to judge a corner, and is now the T-cam: the F1 onboard on top of the airbox, the favourite view in the F1 games, high enough to see the apex over the nose. The TV camera trailed 26 m back on a slow lag and is now a far chase, after Gran Turismo's: higher and further back on the chase camera's tight spring.

**Every car shows its colours from the grid.** The gold pinstripe on each sidepod widened with distance to stay smooth, until from the back of the grid it covered every car in gold. Thin stripes now fade to the share of a pixel they really cover.

### Laid out like a real circuit

A rubber band lands in smooth, lazy curves. Real F1 circuits are straights joined by distinct corners. To close that gap, every track is compared with 19 real F1 circuits from the [TUM racetrack database](https://github.com/TUMFTM/racetrack-database), all driven by this game's own car on the same racing line. Over 32 drops:

| | Real F1 (average) | Band traced as it lies | Laid out like a circuit |
|---|---|---|---|
| Straight | 60% | 27% | 66% |
| Fast sweepers (150 to 500 m radius) | 16% | 27% | 13% |
| Corners (under 150 m radius) | 24% | 46% | 20% |
| Slowest corner | 36 km/h | 81 km/h | 43 km/h |
| Hairpins (120° inside 160 m) | 3.5 | 3.9 | 3.0 |
| Inside the real F1 range on every measure | 19 of 19 | 0 of 32 | 17 of 32 |

**Then a play tester drove them.** Her first words were "those look scary", and she had a better time on the tracks with fewer corners, fast straights and long sweeps. The table above had squeezed every big turn into a 13 m hairpin to match real circuits. Now corners keep the band's own radius (never under 40 m) and small wiggles merge or stay straight. Measured with `node tools/corner-bench.mjs` over 45 drops:

| | Before | Now |
|---|---|---|
| Corners under 120 km/h, per km | 1.80 | 0.69 |
| Corners under 90 km/h, per km | 1.32 | 0.12 |
| Slowest corner, median track | 41 km/h | 100 km/h |
| Tightest radius, median track | 13 m | 51 m |
| Braking corners per km | 2.70 | 2.65 |

The band's loops are all still there; they're sweepers now, not hairpins. Where the band curled into a loop under 200 m round, the road used to cross itself at ground level (no bridge has room to climb in that space) and cut itself off. Those little loops are now cut out, and the road runs straight through where they crossed: across 180 drops, spots where one road ran into another went from 8 tracks to none.

The drop height matters too. From 0.8 m the band crossed itself about 4 times once laid out. From knee height (0.4 m) it crosses about twice, which is closer to real circuits, where crossings are rare. The laid-out track stays within about 20 m of where the band lies.

**Bigger bands are longer bands.** Every size is cut from the same latex: small is about 43 cm of band, medium 61 cm, large 83 cm. Large used to be a magnified medium band, so it had the same number of curls spread over a longer track, and its corners were too far apart. Over 96 drops each:

| | Small before → after | Medium | Large before → after |
|---|---|---|---|
| Inside the real F1 range | 28 → 25 of 96 | 44 of 96 (unchanged) | 22 → 73 of 96 |
| Distance from the F1 average (lower is closer) | 1.26 → 1.38 | 1.23 | 1.58 → 0.97 |
| Overtaking spots per track | 0.8 → 1.3 | 1.8 | 3.5 → 1.8 |
| Bridges per track | 1.1 → 1.9 | 2.4 | 3.2 → 5.1 |

Small got slightly less F1-like but gained overtaking spots; one rule for every size kept the physics honest. Large tracks now cross themselves more, and every one is still raceable.

Some ideas didn't survive the numbers:
- **Overtaking spots** (a full-throttle run of at least 400 m into a stop from at least 100 km/h) already match F1: 1.78 per track against 1.74 for the real circuits. Nothing to fix.
- **A wider track** (20 m) gave the CPU racers 15% more passes, but more than tripled the races they failed to finish (2 → 7). Kept at 16 m.
- **A stiffer band edge** (10 to 400 times) didn't change the shapes a band lands in.

**You see the band become the track.** When the band settles, it snaps taut: every point slides from where it lay on the floor to its place on the circuit in half a second, overshooting slightly like latex let go, and the tarmac rolls out along it. With reduced motion on, the band fades straight into the track.

### Hills, like real circuits

Real Grand Prix circuits climb and fall. [Formula1.com](https://www.formula1.com/en/latest/article/highs-and-lows-which-f1-track-has-the-most-elevation-changes-.7I9JEcBw3R2AqXbnJ6hyvc) measures each from its highest point to its lowest: Monza 12.8 m, Suzuka 40.4 m, Interlagos 43 m, and Spa-Francorchamps 102.2 m, where Raidillon climbs at [about 18%](https://www.spa-francorchamps.be/en/circuit-history). The Red Bull Ring is about 64 m. Every circuit here used to be dead flat, apart from its bridges.

Now the band falls onto hills. Each setting has its own: a few metres in town, the most in the Alps. They're smooth noise at three scales, from 380 m to 2 km across, fading to a plain 2.5 km out. Like the rest of the drop, they're built from add, subtract, multiply, divide and square root only, so every device still drops the same band. The band drapes over the hills as it settles, so the road climbs wherever the band lay over one. Then the road is graded the way engineers build one: long vertical curves (the ground averaged over about 130 m), and nothing steeper than Raidillon's 18%, bridge ramps included.

The circuit sits on a level shelf 30 m either side of the road, which eases into the natural hillside by 118 m out. The ground meets the road the way a real verge does: the tarmac edge stands 8 cm proud of the grass, measured from the stretch of road right beside it and banking up no steeper than 1 in 2 beyond the edge, so under a bridge it is cut down to the lower road (before, grass broke through somewhere on every one of 60 test circuits, up to 3.4 m). It used to stay 30 cm under the lowest tarmac anywhere within 18 m, which on a hill meant the road further down it: the road stood a median 59 cm above the grass, over 2 m on the steepest 5%. Now it's 10 cm (22 cm on the steepest 5%, where tight bends on hills sink the verge a little so the 8 m ground squares never poke through), with grass through the road on 0 of 120 test circuits. The start straight goes where the road is level, as real grids are: grids steeper than 3% fell from 93 to 17 of 180 drops. Everything beside the track stands on the ground where it's put: barriers, stands, trees, fans, towns, fields draped over the slopes in 14 m squares. A lake lies level in the lowest ground it covers, and at the coast the land comes down to the sea. As the circuit appears, the band's hill eases into the graded one.

Measured over the same 180 drops (60 of each size), highest to lowest point of the road:

| Setting | Before | After | Real circuit |
|---|---|---|---|
| City | 0 m | 9 m | Monza 12.8 m |
| Desert | 0 m | 10 m | |
| Parkland | 0 m | 36 m | Suzuka 40.4 m |
| Coast | 0 m | 36 m | Interlagos 43 m |
| Forest | 0 m | 76 m | Red Bull Ring, about 64 m |
| Alpine | 0 m | 81 m | Spa-Francorchamps 102.2 m |
| Steepest road, any drop | 12% (bridge ramps) | 18.0% | Raidillon, about 18% |

Alpine circuits fall short of Spa because the band packs a lap into about 1.2 km square, where Spa spreads 7 km over a whole valley: more climb would mean grades steeper than Raidillon all the way round. On alpine and forest circuits about a sixth to a fifth of the lap is steeper than 10%; on the rest none of it is. The track card shows each circuit's climb and steepest grade.

The car feels the hills. Gravity pulls along the slope, and the road's own curve adds or takes away load: over a 685 m crest (the median tightest on alpine circuits) at 250 km/h the car is 0.72 g lighter and has that much less grip, and a dip of the same radius presses it down as much. The racing line and the braking line know it too: corner speeds count the grip a crest takes away, braking starts later uphill and earlier downhill, and the practised line moves up to 8 m to suit a crest or a dip. On hilly settings, a lap takes a median 0.2 s longer than the same circuit would flat (from 1.0 s quicker to 1.6 s slower, over 24 circuits).

### Crests and dips sized for their speed

Real circuits size every change of grade by the speed it's taken at. The FIA's circuit rules give a vertical curve a radius of at least V²/15 for a crest and V²/20 for a dip (V in km/h), so the push or lift you feel stays near a tenth of your weight. The roads here broke that badly: ramps onto bridges and crests on the hills were as tight as 22 m, so at racing speed the car would have left the ground, and a dip could press it down with up to 18 times its weight. It still stuck to the road, which is why it felt glued on.

Now one solver settles each lap's whole profile at once:
- **Every crest and dip is a curve sized for its speed.** The speed comes from how fast the car can get there (corners, power, drag and braking). A crest may take away up to 0.4 g and a dip add up to 0.8 g, never tighter than 150 m. That's gentler than any road here was, and still sharper than the FIA allows, because a 5 km lap squeezed into hills can't spread its climbs over a whole valley the way Spa does.
- **Nothing is steeper than 18%**, as before, and hairpins stay flatter.
- **Every bridge clears the road under it by 8 m.** The upper road rises and the lower one dips by the same amount, as an underpass does, so neither ramps in a jump. Each crossing picks one road to go over as a whole, so a crossing can't end up with both roads on top.
- **Roads side by side** stay within the height difference that the ground's 1 in 2 banks can join.

It works from coarse to fine (every 16th point, then every 8th, down to every point), so a 300 m ramp settles in a few passes instead of thousands. That takes about 40 ms per track. If the limits can't all be met (a tight braid of three roads, about 1 drop in 300), the road keeps its plain ramps rather than take a step. `node tools/ride-bench.mjs` measures it.

Over 300 drops (50 small, 100 medium, 150 large), at the speed the car really reaches each point:

| | Before | After |
|---|---|---|
| Drops where a crest would throw the car off the road | 226 | 0 |
| Drops with a dip pressing harder than 2.5 g | 215 | 0 |
| Lightest the car gets anywhere (worst drop) | −5.2 g | 0.28 g |
| Tightest crest on the median drop | 99 m | 592 m |

A CPU driver racing your car on l-3006 went from 0.6 s with no load at all, and 3.6 g at worst, to between 0.66 g and 1.71 g all race. Over four test tracks a lap went from 1% slower (s-43) to 9% quicker (m-43), since the car keeps its grip over the tops.

The car's body shows it too. It sinks up to 5 cm on its springs per g of push, rises as a crest lets it go light, and its nose follows the road's slope a moment late. That way, a change of grade is something you feel, not something the car snaps to.

## How a drop becomes a circuit

1. **Hang and drop.** The band hangs pinched from one point, then falls under gravity onto the setting's hills, with self-contact and ground friction, until it settles.
2. **Trace.** The band's centre line is smoothed and resampled every 4 m.
3. **Lay it out like a circuit.** Straight lines run along the band's straight stretches and meet at corner points, and each corner is rounded with one arc, the way road engineers lay out a route. Every bend stays where the band put it, turning the same way by the same angle. Big turns get tight, kinks stay fast, and a curl of more than 150° becomes two corners. The result is the track's centre line, 16 m wide.
4. **Read the shape.** Curvature decides corners, kerbs and gravel traps. The calmest, flattest stretch becomes the start straight and grid.
5. **Hills and bridges.** The road follows the ground the band lay on, graded to long curves and no more than 18%. Crossings become overpasses with decks, pillars and walls.
6. **Racing line.** It starts as the smoothest line inside the white lines, then gets practised the way a driver learns a circuit: take a stretch a little wider or tighter, time the lap, keep the change if it was quicker (see below). Then the fastest safe speed is worked out for every point on it, including where you need to start braking. That drives the green, amber and red chevrons, which also allow for your reaction time and learn how hard you brake.
7. **Dress it.** One of six settings (below), maybe a tunnel, grandstands, footbridges, a start gantry with five red lights, and a name.

## Project layout

```
index.html                  The whole game: physics, track builder, car, CPU drivers, audio, UI
docs/                       README images
tools/seed-hunt.mjs         Finds the featured tracks: drops thousands of bands and measures each circuit
tools/corner-bench.mjs      Measures how harsh the circuits are: slow corners per km and the tightest radius, over 45 drops
tools/line-bench.mjs        Measures the braking line: robot drivers that only read its colours drive 30 tracks
tools/brake-bench.mjs       Measures braking: how fast it shows on screen, and how forgiving the trigger is
tools/handling-bench.mjs    Measures each driving aids level: set moves, robot drivers of different skill, CPU races
tools/race-bench.mjs        Measures race craft: whole races, who touches whom, passes, fights, and time stuck behind a slower car
tools/spread-bench.mjs      Measures why the field spreads out: each race against every driver alone, pace against traffic
tools/pack-bench.mjs        Measures the fight through the field: a fast car from the back, its place and time fighting across the race
tools/gearbox-bench.mjs     Measures the gearboxes: launches, shift points, downshifts, and robots that shift like people
tools/frame-bench.mjs       Measures frame time: races in real Chrome at a MacBook Air's screen size and times every pass
tools/sound-bench.mjs       Measures the sound: a robot's lap through the game's own synth, for loudness, scrub and speed you hear
tools/shot-bench.mjs        Photographs fixed shots round the car on the grid, at any hour, in a browser with no GPU, and counts what a frame draws
tools/photo-score.py        Scores shots as photo or game with CLIP ViT-L/14, and the paired change between two runs
tools/fit-grade.py          Fits the colour grade to reference photos: lightness, contrast, shadows, strongest colours, colourfulness, road colour
tools/sky-encode.py         Turns a photographed sky (.hdr) into the game's dawn and sunset sky textures
tools/engine.mjs            Shared by the benches: cuts the game's own code out of index.html and runs it in Node
tools/chrome.mjs            Shared by the benches that need a browser: starts Chrome and talks to it
textures/                   Photo-scanned ground, road, gravel, bark, shutters and facades (CC0), and the tree atlases, 27 MB
lib/three.min.js            three.js r147 with its Sky and Pass examples, served with the game (one file, no CDN), patched to compile shaders in parallel
lib/helmet.js               The driver's helmet shape (CC BY 4.0, see Credits), 136 KB, made by tools/helmet-convert.mjs
```

Built with [three.js](https://threejs.org) r147 and the Web Audio API. No other dependencies.

### The car model

The car is built in code from the 2024 FIA Technical Regulations, not downloaded. It has a 3.6 m wheelbase, is 2.0 m wide and 0.95 m tall, and runs 18-inch wheels on 720 mm tyres (305 mm wide at the front, 405 mm at the rear). It has a four-element front wing, halo, sidepods with cooling louvres, floor, diffuser, a rear wing with DRS flap, actuator pod and beam wing, rear brake ducts with their winglets, and working suspension. The details you stare at from the chase camera are there too: mirrors with real glass that shows the sky, on stalks with a vane; the T-camera and antenna on the airbox; padded headrest wings; and a real F1 helmet's shape (a modelled 2024 lid, credited below, simplified to 6,300 triangles), painted by the game in the team's colours: candy metallic under clearcoat, and covered as real lids are: the team's sponsors across the visor strip, crown top, brow, both cheeks, chin and back, the maker's oval, race numbers on the cheeks and back, a flag and the FIA hologram, over halftone fades, gold pinstripes and hatching, a smoked visor (an iridium mirror on some drivers) with a sponsor strip across its top, chrome pivot knobs, a clear chin guard and crown vents, and the rear spoiler. Hand-built shells, traced from photos, still read as a ball or a pod. The driver's head leans out in corners, nods under braking and turns where the wheel points. The rain light and the LED strips on the rear-wing endplates flash under heavy braking, as they do when a real car harvests energy. The tyres follow rFactor 2's tyre shader: rubber is a charcoal grey (sRGB 53), not black, which in warm light had read as brown. The tread is matte where it meets the road and darker at the shoulders, with only a trace of scuffing and shed rubber: more read as gunk from the chase camera. The sidewall is satin, lettered in the compound's colour as Pirelli marks it: yellow for the medium slick, green for intermediates, blue for full wets. Intermediates and wets carry their grooves.

**The suspension works.** Each corner is laid out like a 2024 car's, with the six members the rules allow ([Autosport](https://www.autosport.com/f1/news/how-does-a-formula-1-car-work-wings-diffusers-and-more-explained-4982275/4982275/)): upper and lower wishbones, a pushrod at the front and a pullrod at the rear (as Ferrari and Alpine ran them, per [Motorsport.com](https://www.motorsport.com/f1/news/f1-what-is-difference-pushrod-pullrod-suspension/10579614/)), a track rod that steers, a toe link, and the rear driveshafts. Every member is a slim carbon aerofoil, chord along the airflow, not a round stick. Inside each wheel sits a carbon brake drum, and the front ones carry an intake scoop. The rear brake-duct fences and their winglets now ride on the wheel, as on the real car. The wheels stay on the road while the body dives, squats and rolls on its springs above them. The arms are one skinned mesh: inboard ends ride the chassis and outboard ends ride the wheel, the same way [Unreal's double-wishbone rig](https://dev.epicgames.com/documentation/unreal-engine/how-to-build-a-double-wishbone-suspension-vehicle-in-unreal-engine) ties the arm tips to the wheel.

Before, the whole car tipped as one piece. Under hard braking the front wheels sank 145 mm into the road and the rears floated 128 mm above it. Now all four stay on the road (0 mm in both braking and cornering). The body still dips 1 degree per g so you can see a car brake, capped at 1 degree, since past that the front wing would touch the tarmac. Real cars run 30 to 35 mm of front ride height ([F1 Chronicle](https://f1chronicle.com/formula-1-car-ride-height)) and pitch about a quarter of that. Cost per car: 1 more draw call (27 to 28) and 4% more triangles.

Measured against those rule-book sizes (length, width, height, wheelbase, wheel size, both tyre widths), the old downloaded kit car was off by 55% on average: its wheels were 83% too big and it stood 70% too tall. The built car is off by 0.1%. It draws in the same time (3.5 ms a frame at 1280 × 720 on Apple M4, against 3.6 ms) and saves a 223 KB model download plus the loader script.

### The liveries

![Rival teams on the grid, each with its own design, patterns, partner logos and race number](docs/liveries.jpg)

Every team on the grid has its own livery, so rivals read as rival teams, not one car in ten colours. The designs come from what livery designers praised and criticised across every 2025 and 2026 F1 car ([The Race's designer verdicts, 2025](https://www.the-race.com/formula-1/best-worst-f1-2025-liveries-designer-verdict) and [2026](https://www.the-race.com/formula-1/ranking-2026-f1-liveries-worst-to-best/)): one base colour and one accent, lines that follow the bodywork, and a big race number on a clean field. There are four designs:
- **Sweep:** the accent along the lower sidepods under a pinstripe rising to the tail, like Haas's swoops.
- **Split:** the engine cover in the accent above a line falling to the tail, edged with a pinstripe, like Ferrari's 2026 car.
- **Fade:** the paint breaks into a dot gradient toward the tail and ends in gloss black, like Aston Martin's.
- **Blade:** an accent band climbing the sidepods, with a stripe down the nose.

Each team also gets one of five title sponsors, made up but in the trades that back real teams: Octanis (fuel), Aureliq (fintech), Zentro (telecoms), Halden (banking) and Solvane (energy) and its own number, on the shark fin and the nose. Sponsors sit where real ones do: sidepods, engine cover, rear-wing endplates, across the rear wing for the chase camera, and a technical partner on the nose. Each is drawn once for every place it goes, at that panel's own shape, on a 2048 by 2272 px sheet. The old ones were stretched up to 3.4 times and clipped.

The finish follows the real cars. The paint is gloss, since 2026 cars went back to it ([The Race](https://www.the-race.com/formula-1/ranking-2026-f1-liveries-worst-to-best/)), and the vinyl decals are glossier still. Bare carbon runs below the floor line and up the sidepod undercut toward the tail, as on every car since 2022 ([Planet F1](https://www.planetf1.com/features/why-f1-livery-black-carbon-fibre)), and the wings show 2x2 twill weave up close. There are panel joints with fasteners, rubber specks thrown up behind the front tyres, and soot round the exhaust. The wings were flat-shaded, so gloss lit every facet up as a checker. Their surfaces are smoothed now.

Judged by a CLIP model (ViT-L/14) on 9 identical showroom shots, old car against new: "a real full-size F1 car" over "a toy model" 89.8% → 93.9%, so it reads as a toy 10.2% → 6.1% of the time. "A professional modern team livery with sponsors" over "a plain racing car with simple stickers" has a median of 80.6% → 93.8%, and 33% → 72% from the chase camera. "A real photograph" over "a video game screenshot" stays under 9% on every shot (median 0.3% → 0.6%). The shape and the lighting still give it away as a game. On the software renderer, a close-up takes the same time to draw, give or take noise (1349 ms against 1371 ms).

**Busy, the way 2026 cars are.** Real liveries are layered: a base design, then tone-on-tone patterns, then dozens of partner logos and fine print wherever there is a flat panel. Each car now carries:
- a tone-on-tone pattern in the paint (pixels, speed lines, diamonds or chevrons) that builds toward the tail;
- a halftone dot fringe where the accent colour meets the base;
- the title sponsor's mark tiled faintly inside the accent;
- 16 partners (Corvant, Axial, Quantis, Arventa, Ferrano Logistics, Nimbus, Kestrel, Arc Dynamics, Helix, Signa, Linkora, Tensor, Fastra, Meridian, Orbit, Nova Materials) on the fin, mirrors, engine cover, nose top, pod tops and endplates;
- lines of fine print along the floor, the design line and the spine;
- gloss logos tiled into the carbon of both wings, and a second sponsor on the halo.

Each sponsor has a simple mark that fits its trade, the way real ones do: a fuel drop in an octagon for Octanis, signal arcs for Zentro, a folded square for Halden, a striped sun for Solvane, and a wing, an arrow, a planet, a globe and more for the partners. Every logo and number sits in a keyline: a 10 px band of plain paint round its letters, as real sponsor artwork has, so no pattern runs through the text and every name reads.

**Geometric paint, three colours.** Every team also has a third colour and one of seven geometric layers, each taken from a real car ([The Race, 2026 designer verdicts](https://www.the-race.com/formula-1/ranking-2026-f1-liveries-worst-to-best/), [2025 Las Vegas specials](https://www.the-race.com/formula-1/every-special-f1-livery-2025-vegas-grand-prix/), [Motorsport.com on test camo](https://www.motorsport.com/f1/news/why-formula-1-teams-will-run-camo-liveries-in-testing-and-how-they-work/10788151/), [Audi's R26 concept](https://www.yankodesign.com/2025/11/12/audi-r26-concept-radical-minimalism-rewrites-f1-design/)):
- **Shockwave:** lines ripple back from the sidepod and break into a black star field, like Mercedes in 2026.
- **Blocks:** staggered parallelograms raking back, like Racing Bulls.
- **Fishscale:** overlapping scales graded from nose to tail, like Aston Martin's fin.
- **Dazzle:** angular camo blocks, mostly dark tones, like Red Bull's test cars.
- **Cuts:** sharp blocks of bare carbon and arrows that follow the pod's lines, like Audi.
- **Chequers:** a chequered band that twists as it runs back, like Sauber's last Vegas car.
- **Shards:** triangles breaking apart toward the tail, like Alpine.

The third colour runs in the pinstripe, beside a pencil line, and edges the front wing's outer flaps, which are in the team colour. Each team gets one of three finishes: gloss, metallic with flake (Alpine's blue, Audi's titanium), or satin. Wheel covers are satin black.

**Badass, not dorky.** Each team's car was photographed alone from 3 identical angles and scored three ways: the LAION aesthetic model (trained on human ratings of how good images look), and CLIP on matched prompt pairs for "badass vs dorky" and "pro design vs cluttered", 3 pairs each. What made cars dorky: big neon blocks on the front wings, bright solid wheel discs, a holographic finish, camo with the loud colour in a third of its blocks, and clashing third colours (cyan on maroon, yellow on green). Each fix was kept only if it scored better; two that scored worse were reverted. Patterns were then matched to the cars they suit: Racing Bulls' blocks on the white car, fishscale on the navy one, chequers on the maroon one. "Badass" averages 42.0% → 51.0%, and the worst car goes 17.5% → 41.9% (2.4x). "Pro design" averages 40.7% → 46.2%, and the aesthetic score 4.67 → 4.71 out of 10. Busyness falls 24.3% → 14.5%: cleaner was cooler. A blind judge, shown old and new side by side in random order, picked the new livery for all 10 cars.

Measured on 7 identical showroom shots with the same CLIP model: "an intricate, busy livery with many sponsor logos and patterns" over "a clean, simple livery" averages 22.8% → 73.2% (3.2x). The share of the frame with sharp detail goes 6.5% → 9.9% (1.5x). A close-up takes the same time to draw, give or take noise (1371 ms against 1332 ms).

### Six settings, two of them street circuits

![The chase camera in each setting: parkland, pine forest, desert, a Mediterranean ocean town, a city street circuit, an alpine valley, the tunnel, and the ocean town from above](docs/venues.jpg)

Every circuit is built in one of six settings, each made from what famous circuits of that kind have in common (researched from FIA safety standards, circuit guides and broadcast footage). The band's code picks it, so a shared link always gets the same one.

- **Parkland:** a patchwork of farms and hedgerows, a lake in the infield, a Ferris wheel by the main straight.
- **Forest:** pines from 45 m off the tarmac right up to the fences, and forested hills.
- **Desert:** a watered green verge, then sand and wind ripples, palms, scrub, low dunes and a viewing tower.
- **Ocean town (street circuit):** painted houses with shutters, balconies and tiled roofs line the road and fill a bay, as at Monaco or Menton: the hills close round it in headlands 300 to 440 m high, the town climbs the lower slopes and two ravines, and above it the hills stay wild, scrub and umbrella pines. The sea comes to within 70 m of the track. The harbour is laid out like Port Hercule's: a stone quay along the town front, a breakwater with rock armour and a green and a red harbour light at the entrance, pontoons with yachts moored stern-to (some sailing yachts, a few tenders crossing), mid-size yachts along the moles, and superyachts of 40 to 110 m backed onto the breakwater. Most hulls are white, some navy or grey, always with white decks. The boats are as mixed as a real Riviera marina's: open day boats, flybridges, sport yachts, sailing yachts with their masts, classic, sleek and explorer superyachts on the outer quay, and the fishermen's painted pointus in the old corner. The yachts have shaped hulls with a rising deck line, a raked bow and a dark band of hull windows, decks that step back to open aft decks (glass doors in the shade, a bulwark round them), a teak swim platform at the stern, and a radar arch, a tender-garage door and a flag on the big ones. A few more ride at anchor offshore, bows into the sea breeze. The water mirrors the hulls, quays, houses and hills through small moving ripples, deep Mediterranean blue going turquoise near the shore, stiller inside the harbour, with glassy patches. Past the breakwater a 50 to 60 m limestone headland carries an old town with a palace and a domed cathedral, as Monaco's Rock does, and a campanile with a tiled roof stands in the lower town. The houses wear louvred shutters, mostly forest green, and a quarter of them are shut. Replays add a long-lens shot from across the harbour, and the corners get up to six grandstands instead of three.
- **City (street circuit):** stone and brick blocks with shop fronts, signs and awnings, plane trees and lamp posts along the pavement, side streets, a downtown of glass and stone towers, and solid blocks out to the horizon.
- **Alpine:** pasture and conifer woods in a valley ringed by ridged, snow-capped mountains.

**Painted run-off on the modern circuits.** Parkland and desert circuits trade their gravel traps for painted asphalt run-off, as Paul Ricard did: it goes exactly where the traps would (on the outside of each corner, as deep as the bend asks, up to 26 m, and never onto another part of the lap), and the straights and the insides of corners keep their grass. Nearest the track is the Blue Zone, abrasive blue bands on black tarmac; the back 45% is the deeper Red Zone, which drags harder (about 0.1 g and 0.25 g, where gravel drags 0.7 g). Sources: [Wikipedia, Circuit Paul Ricard](https://en.wikipedia.org/wiki/Circuit_Paul_Ricard), [EssentiallySports on the red and blue lines](https://www.essentiallysports.com/f1-news-why-are-there-red-blue-lines-on-the-french-gp-circuit), [Autosport on asphalt over gravel at Silverstone](https://www.autosport.com/f1/news/silverstone-chooses-asphalt-run-offs-over-gravel-5011384/5011384/).

Street circuits run between 1 m walls with the FIA's 6 m debris fence on top (homologated for 2025), fans along the pavement behind them, and no gravel. They're the city's own roads closed for the weekend, as at Monaco, Baku or Singapore: side streets with pavements, lane lines and traffic lights run off the circuit and stop at its barrier, and the circuit keeps the public road's worn centre line and zebra crossings. Every setting gets sponsor footbridges over the fastest straights, grandstands round the outside of the biggest braking zones, TV camera towers and a big screen showing the circuit map.

**The tunnel.** Ocean town, City and Alpine circuits get a tunnel of up to 500 m on their longest flat, gentle bend, after Monaco's: cream tiled walls with a dark band, a two-rail steel barrier with sponsor banners, two rows of cool-white LED lamps on cable trays where the walls meet the roof, pairs of jet fans under the roof about every 100 m, green exit signs every 25 m and an SOS station every 150 m (the spacing the EU's tunnel directive sets), and in the ocean town the outside of the bend opens to daylight through a row of piers. Each mouth has a concrete portal. Buildings sit on top in town, rock in the mountains. The box casts the sun's shadow like any building, and inside a lighting mask shuts out sun and sky, so everything is lit by the lamps alone. The two dozen lamps nearest the car light as real lamps do, so light pools under each one and bands of light sweep over the car; the rest are an even fill. The camera's exposure opens up 1.6 stops over about a second in the tunnel and closes down faster at the exit, so the way out blazes white for a moment, as on a Monaco onboard. The engine sound booms: the roof answers like a deck overhead, the reverb tail runs about 4.9 s instead of under 1 (measured offline; it was 1.8 s), longer but no louder, as tiled tunnels ring for 5 to 10 s, and the jet fans roar overhead with their 200 Hz blade tone, a pair beating slowly.

**The place sounds like itself.** Under the engine each setting has its own soundscape: surf swelling every 7 s and gulls by the sea, traffic rumble and a far-off horn in the city, wind and birdsong in the country, cowbells in the mountains, desert wind. It starts as the circuit is revealed, sits 15 to 26 dB under a flat-out engine, and the tunnel shuts it out.

**Buildings are drawn, not modelled.** Every building is a plain box. Its shader knows each face's size in metres, so storeys and bays come out at real sizes on any building. Houses and city blocks wear scanned window bays (a CC0 Poly Haven facade kit, baked front-on in Blender) in the building's own colour, with a rhythm: every second, third or fourth bay takes a second window type, and some windows get their own French balcony. The bake's own shading is divided back out so the game's sun lights the wall, and the sun casts real shadows inside the relief (under sills and lintels), traced in three steps along the baked height. Behind every pane there is a room, ray-cast in the shader (interior mapping, [van Dongen](https://www.gamedeveloper.com/programming/interior-mapping-rendering-real-rooms-without-geometry), as in Marvel's Spider-Man): walls, floor, ceiling and furniture lit by daylight that fades into the room, some with a lamp on, curtains drawn or a blind half down; offices are open-plan with ceiling panels. The glass is near black and mirrors the sky by Fresnel, so the room shows through what the glass doesn't reflect. Towers are coated glass: a tinted mirror of the sky, no two panes quite flat, with dark spandrels at each floor. Walls weather from the pavement up (splash and rising damp) and from the cornice down (rain streaks). Town houses have true hipped roofs of barrel tiles (each tile its own shade, lichen in patches, mortared ridges and hips, a gutter, eaves that overhang), many with a chimney; city blocks have a cornice over the street. Far away the windows and tiles are exact area averages (box-filtered), so a tower 2 km off keeps its grid without shimmering instead of fading to a flat slab.

Measured with a blind judge (a vision model shown old and new side by side in random order, asked which looks more like a real photo, decoded with a hidden key) on 32 fixed shots of two town and two city tracks (`m-2`, `m-772`, `m-10`, `l-716`) from road height, the pavement, a TV tower and close up. Final version: new 30, old 0, 2 ties (sign test p < 0.000001); the two ties are shots with no building in frame. Two earlier rounds, with darker roofs and washed-out distant windows, came out 17 to 10 and 17 to 9: matching the roof colour and eaves to photos of Dubrovnik and Monaco is what turned the wide street views. Cost, best of 12 interleaved runs at 2940 x 1672 on an M4: +0.20 to +0.33 ms a frame (town 6.92 and 7.22 ms, city 7.28 and 7.35 ms), up to +0.9 ms in noisier runs with other agents on the GPU.

**A city, not a scatter of buildings.** Expert panels rating real streets found that what makes one read as a real, enclosed street is a continuous wall of buildings on both sides, shop windows at street level, many separate buildings in many colours, signs, and people; building height and street width barely mattered ([Ewing & Handy](https://ptod.lib.utah.edu/docs/B.pdf)). So:
- **Solid blocks to the horizon.** Past 450 m from the circuit each city block used to get one box in its middle, and half the blocks were left out, so from the air the city was houses dotted on grass. Now every block is a ring of buildings round a courtyard, as in Paris or Barcelona's Eixample: plain boxes in long runs, no cornices or plant (at that range they're under a pixel), getting lower towards the city's edge, as heights do in real cities ([Schläpfer, Lee & Bettencourt](https://ar5iv.labs.arxiv.org/html/1512.00946)). Phones still get half.
- **Plots.** Old streets were built plot by plot, in widths of a usual plot and its 3/4 and 5/4 ([Conzen's burgage plots](https://cambridge.org/core/services/aop-cambridge-core/content/view/4FC18665945BC7A9144C4C9165838A5A/S0963926814000789a.pdf/framework_and_form_burgage_plots_street_lines_and_domestic_architecture_in_early_urban_scotland.pdf)). City blocks now split that way, each plot its own colour and height; a quarter of blocks are still built as one, with one colour and one cornice line. A long front on the circuit that isn't a tower becomes several plots.
- **Heights in waves.** Neighbours are alike: heights rise and fall across a city over hundreds of metres ([10 million Dutch buildings](https://arxiv.org/abs/2002.07848)). Every height now rides a smooth wave (100 to 900 m across, 0.55x to 1.8x) with a little of its own on top, instead of each building rolling its own.
- **Towers.** A third are stone, nearly all stepped back as they rise (New York's 1916 setbacks); glass ones come blue, green, grey, silver or bronze, and over half step back once or twice. The top carries a lift room, a glass screen round the plant, or a mast. None stands more than 8 times its width (5 for stone). Towers on the circuit stand on two or three storeys of shops. A block-shader box whose height ends in .7 m is a tower's upper tier and gets no shopfront.
- **Signs.** City shopfronts get a painted board under the string course, and a third hang a sign out over the pavement.

Measured on two city tracks (`m-10`, `l-716`): ground covered by buildings past 450 m from the circuit went from 4.1% and 3.7% to 41.9% and 43.1% (about 10x); nearer the circuit it stayed the same (24 to 31%). Buildings 2,900 to 24,400 and 3,400 to 25,700. Triangles drawn per frame (shadows included) up 15% on a typical view and 32% at most (2.7 to 3.2 million on a road view); draw calls unchanged. A blind judge (as above) on 24 fixed shots, from the road, a TV tower and the air: new 19, old 3, 2 ties (both tunnel shots with no city in view), sign test p = 0.0004. The 3 losses were road views where it found the new backdrop slightly sparser or a roof blocking the view. Not measured: frame time on a real GPU (these numbers come from software rendering).

Judged by the same CLIP model as below, on 7 fixed shots of 12 tracks (two per setting), against the circuits as they were before any of this:

| Check | Before | Now |
|---|---|---|
| Names the right setting from one frame (of six) | 14% | 73% |
| Street circuits read as "a Formula 1 street circuit lined with buildings" | 6.7% | 98.4% |
| How alike different tracks look (same shot, cosine similarity, lower is more varied) | 0.909 | 0.824 |
| "A photograph" over "a video game screenshot" | 3.2% | 2.6% |

What the scores taught:
- **The setting is now obvious.** City reads correctly 93% of the time, forest 86%, desert 79%, ocean town 71%. Alpine (57%) and parkland (50%) are the weakest: from the road, grass and trees look alike.
- **Photorealism didn't move, and scenery can't fix it.** Every chase-height frame scores under 1% "photograph", before and after. Only low views across open ground score well. Removing the brightly coloured sponsor boards was the biggest single gain (+50%, still under 4%), and exposure and fences made no difference. The camera height and the simple shapes dominate.

- **The car is the giveaway, and the camera is why.** Put the car in a frame and its photo score falls 6.6 times (2.19% to 0.33%); nothing else tested comes close (lighter tarmac, cloud, lens angle, colour grade, grain, lens fringing and compression were all neutral or worse). A team livery (two-tone paint, pinstripe, sponsor names, a race number), charcoal tyres and satin carbon cut the model's "low-poly cartoon" reading from 10% to 6% of real gameplay frames. But real gameplay frames, motion blur and all, score about 0.05% "photograph" whichever camera you race with (chase, cockpit), with the old car or the new one: the model files any third-person or cockpit view of an F1 car as a racing game. Photorealism from the driving cameras needs a different judge, such as blind A/B tests against real onboard footage.

Frame time at 1280 × 720 on Apple M4: about 9 ms for the open settings and 11 ms for a whole city (6.9 ms before), inside 60 fps. Phones get half the trees, people and background blocks. Every scenery shader is compiled on the start screen, so the reveal doesn't stall.

### The look

Shot like a photograph. The sky is the physical Preetham sky model from the three.js examples, with fair-weather cumulus drifting 1.8 km up, and the same sky lights everything. One sun casts real shadows that follow the camera. Each cloud shadow on the ground is traced up the sun's ray to the cloud that casts it, so the shadows match the sky. Grass, tarmac, kerbs and gravel carry detail down to the blade and the stone, fading out just before it would shimmer. Verges are mown in stripes that follow the track, and the grass grows long where the mowers stop. Each frame is nudged a fraction of a pixel and folded into the last ones (temporal anti-aliasing, reprojected and clamped so moving cars leave no ghosts), which settles leaves, fences and fine texture: shimmer measured 57-63% lower at no net cost, since 2x MSAA now does what 4x did. A single finishing pass works like a camera: ambient occlusion, shallow focus on overview shots (the band really is a toy lying on the lawn), motion blur while racing at a 180° shutter that keeps the cars sharp, lens glare, a film curve, natural vignetting and sensor grain. Trees and shrubs are photo-scans of real plants, grown in clumps the way woods grow (see below).

### Judged against photos

Each change to the look is scored, not eyeballed. Nine fixed camera shots of track `m-204` are rendered and shown to CLIP ViT-L/14, an image model trained on 400 million real photos. For each shot it chooses between paired descriptions, such as "a photograph of a motor racing circuit" against "a video game screenshot of a motor racing circuit". The score is how often it picks the photo side.

| Shots | Model circuit look | Now |
|---|---|---|
| Chase, start and cockpit cameras (average) | 1.2% | 15.8% |
| Close views of the trees (average) | 5.5% | 27.3% |
| Trackside spectator view | 4.7% | 17.1% |
| High TV camera | 1.9% | 3.5% |
| Overview from the drop | 52.0% | 58.5% |
| All nine shots | 8.8% | 23.2% |

What the scores taught:
- **Soft focus on the overview helps.** Taking out the old tilt-shift dropped the overview from 56% to 44%. Real depth of field from the depth buffer brings it back to 51 to 64%. Strengths from light to heavy score alike, so it's set light enough to keep the whole circuit sharp.
- **Real trees help most where you can see them.** On the tree close-ups, leaf-spray crowns beat the faceted low-poly ones 19% to 11% on the same build.
- **Photographs beat painting.** Swapping code-drawn grain for photo-scanned grass, asphalt and gravel lifted every shot, 17.1% to 23.2% overall.
- **A photographed sky lost.** A CC0 360° photo of a clear afternoon with the sun at the same height, scaled to the same exposure, scored 17% against 21% for the drawn sky with clouds. Its deep-blue zenith reads darker than a camera would show it, and clear skies have no clouds to break the frame.
- **Temporal anti-aliasing shows in motion, not stills.** Shimmer fell 57-63% and the car's edge harshness 29-43%, while still-frame scores held level (22.1% vs 22.0%): the scorer sees one frame at 224 pixels.
- **Screen-space bounce light was neutral** (22.6% without, 22.4% with) and was left out.
- **Clouds are neutral to the model** (15.6% without, 15.8% with). They stay because cloud shadows now come from clouds you can see.
- **The car is now the biggest tell.** Hide only the car and the ground shots jump 4 to 7 times (chase camera 5% to 37%). Hiding the trees lowers the score, so it's the car, not the scenery.
- **Small grading tweaks barely register.** Contrast, warmth, grain and glare each move the average by less than one point.

### The light is measured

The lighting is tuned against real daylight in a virtual photo studio, not by eye. A 24-patch camera colour chart lies on the grass in sun and in shade next to a 14 m wall, and the game's own renderer photographs it.

| Check | Before | Now | Real clear afternoon |
|---|---|---|---|
| Colour chart error, white-balanced (CIEDE2000) | 7.4 | 1.9 | under 2 is invisible |
| 18% grey card in sun (L\*) | 67 | 51 | 51 |
| Sun to open shade | 1.4 stops | 2.0 stops | about 2 stops |
| Colour of shade lit by blue sky | 13,500 K | 11,600 K | 10,000 to 15,000 K |
| Ground at a wall's foot vs 9 m out | 2.7 (light leaked under it) | 0.86 | 0.67 by geometry |
| Blue sky 30° up (L\*, b\*) | 88, −4 (white) | 69, −19 | clearly blue |

What changed to get there:
- **Shadows touch what casts them.** The shadow offset was set against a light 6 km away, so every shadow started 1.6 m from its object. The light now sits just above the tallest thing in view. That exposed an old bug too: the road surfaces faced downwards, which the big offset had been hiding.
- **Cars sit on the road.** A car's shadow was a hollow outline: the floor and wings are open shells, and only their back faces went into the shadow map, so the road under the middle of the car stayed sunlit. Both faces cast now. Under each car there's also a dark patch made once from the car's own shape seen from below, darkest where it sits lowest (floor, tyres), because the road under a car sees almost no sky. Under the floor with the sun high: 43% of open-road brightness before, 17% after. Beside the floor: 71% before, 40% after.
- **Rival cars are clean.** The anti-aliasing step blends 8 slightly shifted frames, and it knew only how your own car moved. Pixels on rival cars kept just half their history, so every car ahead of you speckled. Each rival now passes on its own motion too. Frame-to-frame flicker on a rival 16 m ahead, on a 0 to 255 scale: 4.1 to 2.3 standing still, 17.1 to 11.3 at speed.
- **Smooth out-of-focus blur.** On overview shots the focus blur took 16 samples across a circle up to 26 px wide, so a thin road line came out as lumpy, stepped copies. It takes 48 now. Measured on the blurred pixels against a 512-sample reference: 2.49 to 0.96 off, out of 255. It costs about 2 ms a frame on overview shots at 2560 × 1600, and nothing while racing, which has no focus blur.
- **Exposed like a camera.** A sunlit grey card reads as mid grey, through the Khronos PBR Neutral curve, which keeps colours as they are below the highlights.
- **Real sun and sky.** The sun is a 4500 K blackbody, about 3.5 times the sky's light, as on a clear afternoon. Sky fill comes from the sky itself, plus light bouncing up off sunlit grass.
- **Ambient occlusion.** A horizon-based pass darkens only the sky-light part of each pixel, so contacts and corners sit in their own shade and sunlit walls stay sunlit.
- **Aerial haze.** 35 km visibility at ground level, thinning with height, in the sky's own horizon colour.
- **Real turf, in visible light.** Grass reflects about 22% of sunlight, but most of that is infrared, which leaves bounce strongly and cameras don't see. In visible light lawn is about 11%, so the turf, trees, hedges and fields are set to that (see below).

In blind A/B tests, judges who didn't know which render was new picked it in 12 of 14 pairs, then 11 of 14 after more changes. The wide shots that lost were then fixed and won 5 of 6. Frame time is about 8 ms at 1280 × 720 on Apple M4 (about 0.6 ms more than before), well inside the 16.7 ms that 60 fps allows. Phones get a smaller shadow map and fewer pixels.

### The light bench: checked against exact light

The colour chart checks open ground. `node tools/light-bench.mjs` checks everywhere else. It renders 5 fixed shots per circuit twice, once with the game's lighting and once with a path tracer ([three-gpu-pathtracer](https://github.com/gkjohnson/three-gpu-pathtracer)) given the same geometry, sun and sky. Both go through the game's own exposure and tone curve. Every surface is one plain colour in both, so the only difference left is how light travels: shadows, occlusion and bounce. Each shot is scored with NVIDIA's [FLIP](https://research.nvidia.com/publication/flip), and by the brightness error in stops for surfaces facing up, sideways and down.

4 circuits, 20 shots at 256 samples per pixel. Bias: + means the game is too bright.

| Surfaces | Bias before | Bias now | Typical error before → now |
|---|---|---|---|
| Facing up (road, grass) | +0.26 stops | −0.03 stops | 0.52 → 0.27 stops |
| Walls | +0.26 stops | −0.09 stops | 0.60 → 0.48 stops |
| Facing down (bridge decks, roofs) | **+2.25 stops** | −0.02 stops | 2.27 → 0.52 stops |

Mean FLIP went from 0.289 to 0.184. Bridge views went from 0.35–0.59 to 0.15–0.23. Before, bridge undersides were about 3 stops (8 times) too bright: the bounce off the grass and the sky's lower half lit them with nothing in the way.

The fix is a sky light volume baked for each circuit as it appears (`bakeSkyLight`), the way racing games bake light probes per track. Each point of a 16-layer grid draped over the ground stores the light from 6 sides (Valve's ambient cube), so a deck's underside only gets light from below.

1. **Sky.** The circuit is photographed in depth from 64 directions. For every grid point, each direction either sees the sky or hits something.
2. **First bounce.** 96 directions, each photographed 4 layers deep (depth peeling), so a ray finds the surface really in its way even through a city block. What it hits sends back sunlight, if the sun reaches it, plus sky light.
3. **Later bounces.** Each later pass gathers only the light the bounce before it added (radiosity's progressive passes), so these softer passes need just 16 directions without the strong first bounce losing any. After 3 bounces the rest of the series is estimated: each bounce adds about the same share of the one before, so the remainder is the last bounce × r / (1 − r), with r taken from the last two passes around each point (Aitken's method). This matches an 8-bounce bake within 1.5% in the city and 3% in the country, at a third of the cost.
4. **No shadow acne.** Every occlusion and shadow test rebuilds the surface plane at the centre of the photo's pixel and meets the ray with that plane, instead of comparing depths. Comparing depths shadowed half of every pixel seen at a slant, and the 1.5–3 m pixels made that cost 30% of the bounced sunlight.

The whole scene is merged into one mesh for the bake, with each surface's colour on its vertices, so each photo is 2 draw calls instead of about 280. The bake takes about 0.4 to 0.6 s on an Apple M4, so it runs 2 photos a frame while the circuit is revealed (1 on phones) and its light fades in over 0.4 s when done.

The whole landing is spread the same way. The circuit is built in slices of a few milliseconds a frame, starting while you are still on the start screen, and is put on screen the moment the band lands (see [The circuit is ready when the band lands](#the-circuit-is-ready-when-the-band-lands)). The fall itself is simulated before you press Drop and played back, so the build has the frames to itself. Every shader it needs, its kerbs, gravel, close trees and big screen included, is compiled on the start screen. The tree atlases are decoded off the main thread and sent to the GPU one a frame. Only the setting you're in downloads its trees and building fronts: a desert circuit fetches 11.7 MB of textures instead of all 27.9 MB, a forest one 18.5 MB. Measured on l-993 in Chrome on an M4, the longest frame from pressing Drop to the finished circuit went from 3.1 s to 0.33 s on the first circuit of a visit, and from 1.9 s to 0.4 s on the next. The per-frame cost is the same as before: the volume keeps its size and the shader reads it the same way.

Still off: the city circuit reads about 0.3 stops too dark on its open road and walls, and single points can be off by up to half a stop, because 96 directions sometimes miss a small, bright, sunlit patch.

### Light that behaves like light

Four gaps between the game's light and real light, each closed by doing the physics rather than tuning the look.

- **The cars reflect the world.** Paint, carbon, rims and visors are curved mirrors. They used to reflect a sky baked once over a flat grey disc, so a car on the grid showed no road, barrier, grandstand or bridge in its bodywork. Now a 360° photo is taken from your car while you race, the way Forza Motorsport's cars reflect their surroundings: two of its six sides a frame, so all of it 20 times a second at 60 fps, blurred for each roughness and handed to every car. The floor and the undersides now reflect the shaded road beneath them and sit dark, instead of glowing with a grey that wasn't there. Phones keep the baked sky.
- **Concrete takes shadows.** Bridge pillars, decks, parapets, abutments, walls, barriers and boards had sun shadows switched off: they are two-sided, and two-sided surfaces shaded themselves in stripes. So a pillar standing in its bridge's shade glowed as if in full sun. The cause was three.js nudging each surface out of its own shadow along its stored normal, which for a face lit from behind is away from the sun. The nudge now always goes towards the sun, and every one of those surfaces takes shadows again.
- **Shadow edges are as soft as the sun makes them.** The sun is a disc 0.53° across, so an edge blurs by about 1 cm for every metre between the caster and the ground ([Fernando 2005](https://developer.download.nvidia.com/shaderlibrary/docs/shadow_PCSS.pdf)). three.js blurred every edge by the same 2 texels, about 15 cm round the car. Now each pixel finds how far above it the thing shading it is, and blurs by that much, down to three quarters of a texel: crisp where a tyre meets the road, softer under a grandstand roof.
- **Hills cast shadows.** The land never went into the sun's shadow map, so the valley behind a hill was lit as if the hill weren't there. At dawn the sun is 4° up, where a 40 m hill throws a shadow 570 m long. Once per circuit and hour, the graphics card marches from every point of the land towards the sun and keeps how high the sun's ray has to climb to clear the hills, and how far off the hill that sets it is. Ground, trees and buildings all read it, with the soft edge the sun's disc gives at that distance (about 5 m from a ridge 500 m away).

![The grid under the bridge, before and after: pillars in the deck's shade are now as dark as the grass round them](docs/pillar-shade.jpg)

What it measured, on 6 shots round the car on the grid (`tools/shot-bench.mjs`, scored by `tools/photo-score.py`):

| Check | Before | Now |
|---|---|---|
| Land in a hill's shadow at dawn, Rollercoaster (`l-3006`) | 0% | 12% |
| Picked as a photo, CLIP ViT-L/14, `m-204` by day | 7.3% | 7.1% (better on 1 of 6) |
| Picked as a photo, CLIP ViT-L/14, `l-3006` at dawn | 9.6% | 9.3% (better on 2 of 6) |
| Triangles a frame, chase camera, `m-204` / `l-3006` | 2.04 M / 2.28 M | 3.59 M / 4.74 M |

The photo score doesn't see any of it, as it didn't see grading tweaks either: a change of a few tenths of a point either way is noise to it, and it reacts to what is in a frame more than to how it's lit. The reflections cost the extra triangles: each of the probe's six sides draws about the whole circuit, because its scenery is merged into a few meshes that span it. The grass cards are left out of it. When the resolution governor has had to shed pixels, the probe draws one side a frame instead of two. All of this was measured with software rendering and no GPU, so the frame time on a real GPU is not measured yet: run `node tools/frame-bench.mjs` on a Mac to see it.

### Seen in visible light

The environment was scored again on 12 circuits (two per setting) from 8 or 9 fixed views each, 102 frames, with the cars hidden. The same CLIP model judged each frame with two sets of five "photo or game" prompt pairs: one used while making changes, one held back and only read at the end. Every change was compared frame by frame against the old build, with a 95% interval.

| Check | Before | Now |
|---|---|---|
| Picked as a photo, tuning prompts | 28.9% | 33.4% |
| Picked as a photo, held-back prompts | 8.0% | 9.8% |
| Frames that improved (held-back prompts) | | 77% |
| Frame time, 1280 × 720 on Apple M4 (chase views, 12 tracks) | 6.2 ms | 6.2 ms |

![Before and after: the race start, then parkland, forest, alpine, desert and city at road height](docs/before-after-env.jpg)

What changed:
- **Grass, trees, hedges and fields are as dark as a camera sees them.** The turf had been set to how much sunlight lawn reflects, about 22%, but most of that is near infrared. In visible light lawn is about 11%. This was the biggest single gain, and it held on the held-back prompts.
- **Weathered grey tarmac** instead of near black: aged asphalt reflects 15 to 20% (fresh is 4 to 5%). Street-circuit run-off matches it.
- **A rubbered racing line.** A dark, slightly glossy band where every car drives, drawn in the tarmac shader from the racing line itself. It replaces a see-through strip that barely showed.

What the scores taught:
- **The old test rig had been half-drawing the road.** The game's reveal animation kept running between test shots, so most earlier frames showed grass where the tarmac should be. With the full road drawn, road-height views scored about half as "photo", so the road was a bigger giveaway than it looked.
- **The fake-looking part is the middle distance.** Blurring one patch at a time showed the judge reacting to the band of bridges, stands, buildings and trees along the horizon. The road and sky were neutral.
- **Procedural wear lost, on CLIP.** Joints where the asphalt was laid in lanes, extra mottling, dust off the racing line, and rain streaks and grime on concrete all looked right to the eye, but CLIP scored them as less photographic. A blind vision judge later disagreed (see below).
- **Stronger haze, cloud cover, fill light and building colour were neutral.** Rendering at full resolution scored lower, at both full-frame and tile scale.
- **The images are still too smooth.** Photos have a power-spectrum slope near −2.0 (fine detail falls off slowly). The game's ground is about −2.9 before and after this change. Closing that gap without the extra detail looking computer-made is the next problem.

### Laid out to the FIA's circuit rules

Where things go beside the road now follows the FIA's own rulebooks for Grade 1 circuits: [Appendix O](https://www.fia.com/sites/default/files/appendix_o_2023_published_31.08.2023.pdf) (circuit design), [Appendix H](https://www.fia.com/file/51949/download) (marshalling) and [Safety Bulletin 41](https://autourheilu.fi/site/assets/files/49408/fia_safety_bulletin_41.pdf) (tyre barriers). A bench checks it: `node tools/trackside-bench.mjs` (about 25 seconds) builds 45 drops and scores the 33 open-ground ones.

- **Run-off as deep as the corner is fast.** Appendix O puts run-off "principally on the exterior of the corners", typically 30 to 100 m deep by speed. The FIA sizes it with its own crash simulation (CSAS), which isn't public, so the game uses the same idea in one line: a car leaving at its speed, 20° out (past 20° a barrier has to absorb a hit, not deflect it), sliding across gravel at its 0.7 g, needs v² sin 20° ÷ (2 × 0.7 g) to stop, held to 30 to 100 m. Traps used to go only on bends tighter than about 110 m, never deeper than 26 m. They now cover every bend under 500 m, run out to 80 m (the edge of the graded ground), and taper back to the barrier along the straight after, 1 m in every 2 m, instead of ending at a wall built across them.
- **A bug hid most traps.** Before placing a trap the game checks that no other part of the lap is in the way. On any slope it mistook the same road 20 m further on for another one, so traps survived only on dead-flat corners.
- **Kerbs where circuits lay them.** On the inside of a bend, and on the outside only from its middle to just past the exit, where the line runs wide. They used to line both sides of every bend, the outside of the way in included.
- **A pit lane you can see.** The ground under the pits is levelled twice: once for the road, then again once the pits are placed. The second pass reused the first one's work, so wherever the land beside the pits wasn't flat (all 3 tracks checked) the hillside stood over the pit lane, up to 3 m on l-53, and you saw grass. It also hid the tunnel's level ground. The pit straight now has what Appendix O asks for: tarmac up to the pit wall, a debris fence on the wall, an entry lane that peels off the track over 100 m and an exit that rejoins it (each built only where it's clear of the rest of the lap), the 80 km/h limit lines, a box marked out in front of every garage, and tarmac grip in the lane (it drove like grass).
- **Marshals at their posts.** Each marshal post has three marshals in orange overalls beside the hut, who turn to follow you but never cheer, and the three 6 kg extinguishers Appendix H asks of every post. A recovery crane, boom stowed, waits behind the barrier before each of the six biggest stops.
- **A service road behind the barriers.** 3.5 m of asphalt behind the marshal posts and floodlights, the way in for marshals, rescue and recovery, on about 90% of the barrier length (0% before). It follows the ground: on hilly l-53, 0.3% of points sit off it (worst 54 cm) where the road at track height had 43% of the road more than 15 cm off. The cranes park on it; fans, their fence and the grandstands stand behind it. Not on street circuits or beside the garages.
- **No way off the circuit.** `node tools/escape-bench.mjs` launches a car off the road every 12 m, both sides, three ways, on every featured track, and counts the ones that get behind the barrier or drop more than 1 m. Across the 11 featured tracks and l-75961: 1,240 escapes on The esses and 141 on Rollercoaster before, 0 on all 12 now. What was open: the stretch where a tyre wall ends and the boards begin (a gap as deep as the trap), the 4 m between a barrier's end and a bridge's parapet or a tunnel's wall, every underpass, the far side of the pit lane at its entry and exit, and barriers whose wall was measured from ground that had fallen away under them. As road builders do it, the approach barrier now joins the bridge rail and matches its height ([Caltrans on guardrail-to-bridge-rail transitions](https://dot.ca.gov/-/media/dot-media/programs/local-assistance/documents/hsip/2017/techbrief5.pdf)).
- **The land keeps to the road that was built.** The ground is graded again once the service road is placed. That second pass could turn road on the ground into a bridge (a trench under it, no parapet: 229 samples on The esses) or dig a neighbouring road's verge into a ditch. The service road now gives way wherever that would happen, and the pass is checked to leave every bridge, trap and verge as built (0 samples changed on all 12 tracks).
- **Retaining walls where no bank fits.** Two parts of the lap can stand too close for the height between them (30 m of climb, 70 m apart), and the grading left a grass step steeper than grass stands. Road builders slope where a slope fits and wall where it doesn't, and stand the wall on level ground ([TxDOT Geotechnical Manual, ch. 6](https://www.txdot.gov/manuals/brg/geo/chapter-6--retaining-walls/section-3--design-considerations.html)). So a concrete wall now runs along each such step, following the road it faces, with the ground behind it level to its top. Over 6 m it is built in tiers 3 m apart with grass terraces, and it dies into the slope over its last 8 m. Cliffs (`node tools/terrain-bench.mjs`): 111 to 6 on the five worst maps, 34 to 3 on the 42 hard ones, still 0 on the 106 clean ones. On the game's final ground, three of those maps have 124 steep squares, 119 of them now behind a wall.
- **Road on a low fill is road, not a bridge.** Any road more than 25 cm above the land used to be built as a deck with parapets, so nearly a quarter of the fast corners (the ones on 0.3 to 4 m of fill, 1.6 m at the middle) had concrete where a circuit has gravel. A circuit just widens the fill. Now only road 2 m or more above the land, or on a span, is a deck (`DECK`); below that it gets barriers, kerbs and run-off as on the flat. Corner length with the FIA's 30 m of run-off: 37% to 47%. Corners over 180 km/h with none: 54% to 45% (what is left is mostly road on real bridges and tall fills).
- **Approach walls.** Behind a bridge's abutment the road is still raised, and on a skew crossing the ground under its edge can lie below its slab: the deck hung there with no pier (12 samples on 7 of 7,500 maps). Bridges on such ground get approach retaining walls, so each edge now has a wall down to the ground for as long as there is air under it. Floating decks: 12 to 0, with no change to the land.
- **Retaining walls beside bridges** as well as between roads: where a hill stands up beside a deck, a wall holds it back.
- **Signs a circuit carries.** Braking boards read 150, 100 and 50, the metres to the turn-in, as F1's do (they read 3, 2, 1, 25 m apart, measured to the apex). Every corner has its number on a board where it begins, every marshal post its number over its light panel, a "PIT" board stands 100 m before the pit entry and the pit lane's 80 km/h limit at its line. No FIA rule requiring braking boards turned up; light signals at every marshal post are required ([Appendix H](https://www.fia.com/system/files/documents/appendix_h_2026_published_23062026.pdf)).
- **Nothing grows or parks in the run-off.** The check that keeps trees off what is built looked 40 m from the road; traps reach 80 m, so trees stood in the far half of the deep ones (82 on m-24), and a pond or the car park could land in one. All three now keep off traps, barriers and the service road. `tools/escape-bench.mjs` counts trees in traps.
- **The service road ends properly.** At each end, a turning head and a shut boom gate, not a strip that stops.
- **Tunnels where a city builds over the road.** Circuits have tunnels on street courses: Monaco's runs along the waterfront under a hotel's deck, open to the sea between piers. Ours were on the longest flat run, open on the outside of the bend. Now: in an ocean town, the flat run nearest the water, open on the side that faces the sea; in a city, the one nearest the centre, closed both sides. Purpose-built venues still have none, as real ones don't.
- **Kerbs on the fast corners too.** Kerbs were laid only on bends tighter than 220 m radius, so the fast sweepers (220 to 600 m, the bends Copse and 130R are) had none: of the places there where the racing line runs at the road's edge, 1% had kerb, against 100% in tighter bends. A sweeper that turns the car 10 degrees or more now gets kerb all along its inside and from its middle to 40 m past its exit on the outside. `tools/trackside-bench.mjs` now measures it: kerb where the line runs at the edge in a bend, 83% to 100% (fast bends 1% to 100%); still none on the outside of a way in.
- **Painted run-off meets the track.** A run-off began 1.5 m out from the road to leave room for a kerb, so wherever its side has no kerb (65% of the run-off's length on m-204: the outside of every way in), a strip of grass showed between the road and the red and blue paint. Asphalt run-off comes up to the track's edge, as at Paul Ricard and Yas Marina, so on the painted venues it now starts at the white line where there is no kerb. Gravel keeps its strip of grass, as gravel traps have.
- **Kerb ends have their sides.** A kerb is drawn from every sample that has one to the next; its sides needed both samples, so the last 4 m of every kerb showed daylight under its edge (3 to 8 edges on 9 of the edge bench's 12 tracks). Sides and ends now follow the same rule as the strip.
- **The pit lane keeps its ground.** Where the land beside the pits is tight, the pass that fits everything in could give up the pit lane's level ground, and the hill lay over the lane (up to 4 m on The esses, 0.86 m on s-1990). The lane's ground is now kept, from two samples before it to two after; a run-off trap beside it narrows to fit, as traps do elsewhere, and its gravel and barrier are laid again to the new width. The garages and the team trucks behind them get level ground too where there is room. `tools/escape-bench.mjs` measures the ground over the pit lane.
- **Fans on the second line of protection.** Banks of fans and corner grandstands stand 4 m further back, behind a 2 m spectator fence, leaving a buffer behind the debris fence for marshals and their vehicles.

| 33 open-ground circuits, 124 km | Before | Now |
|---|---|---|
| Corner length with at least the FIA's 30 m of run-off | 1% | 41% |
| Corner length with the run-off its speed needs | 0% | 21% |
| Average run-off depth (need: 71 m) | 9.5 m | 35.8 m |
| Corners over 180 km/h with no run-off at all | 99% | 51% |
| Kerb length on the outside of a corner's way in | 25% | 0% |
| Ground over the pit lane, worst spot (l-53) | 3.07 m | under the tarmac |

Traps also stop where their barrier couldn't stand behind them: near ramps up to a bridge, where the barrier closes in to meet the parapet, and wherever a barrier has to move in between two roads. The barrier used to drift in front of its own trap at the ends (on m-204, 43 samples of gravel lay past the barrier, by up to 18.5 m); it now only moves in for something really in the way. What's left is mostly where two parts of the lap run close together: a band lands its loops nearer each other than a real circuit's, and a trap never spills onto another road. Building a track takes 150 to 240 ms longer (the second levelling pass now does its full work), done in slices while the band falls.

### Barriers and fences built like the real thing

The sponsor boards were flat coloured sheets with a word on, and the debris fence was a see-through sheet painted with big wire crosses. Up close neither looked real. Now they're built the way a Grand Prix circuit builds them:

- **Banners on a guardrail.** Each sponsor is a 5.3 m printed banner tied over a steel double W-beam guardrail, which runs from 25 cm to 1 m on posts every 2 m. It's open underneath, so you see the posts and grass below it. The banner has a hem top and bottom with a brass eyelet every 50 cm and a black cable tie through each one. The banners overlap at the seams, the rail's ridges show through the cloth, and the print is faded by the sun. On street circuits the banners hang on 2.5 m concrete blocks that reach the road. A whole number of banner runs fits each lap, so no logo is cut in half at the line. (This rule comes from [SideFX's F1 simulator track work](https://www.sidefx.com/community/f1-simulator-track-modelling-barrier-generation/).)
- **Sponsors laid out like real signage.** Each has a mark, a wordmark and a line of small print, drawn at twice the old resolution (256 pixels a metre).
- **A real debris fence.** It follows [FIA Standard 3502](https://FIA.com/sites/default/files/fia_standard_3502-2018_debris_fences.pdf) and [Geobrugg's](https://www.geobrugg.com/en/Debris-Fence-203576,7859.html) homologated fences: 50 mm chain-link diamonds of 4 mm wire, steel cables every 50 cm, steel I-beam posts every 4 m, and a top metre that leans 45 degrees in over the track on an arm from each post. Each wire is worked out exactly over the pixel it covers, so a close fence shows every wire and a far one fades to the grey haze real chain-link becomes, without crawling.
- **Marshal posts** get a window band facing the track, an overhanging roof, and a flag light panel on a post beside them.

### Trackside that has been used

Real circuits are worn. The pit building, stands, gantry, barriers, tarmac and gravel now show it:

- **Buildings.** Pit garages have glazed upper floors in aluminium frames that mirror the sky, photo-scanned steel roller-shutter doors (CC0, Poly Haven "Painted Metal Shutter") in each team's colour, and a pilaster between each pair. Every building is clad in 3 × 1.2 m panels, its paint faded towards grey, with rain streaks running down and soil splashed up the foot of each wall. Roofs gather dust. Grandstands get steel roof rafters and more columns.
- **Steel.** The start gantry, TV camera towers, fence posts, board posts and the big screen's frame are mottled galvanised steel instead of flat black. The gantry carries a sponsor's panel under its lights.
- **Barriers.** Sponsor boards and tyre walls take a film of dust, a band of mud thrown up from the ground, rain streaks, and black rubber where cars have brushed them. A soft shadow darkens the ground along the foot of every barrier and the pit wall.
- **Tarmac.** Resurfaced patches cut square across a lane with a sealed joint round them, black crack sealant snaking over the old surface, tyre marks into the corners, grime beside the kerbs. Kerbs carry black streaks where tyres ride over them and gravel dust.
- **Gravel traps.** River-pebble grey rather than sand. The scan is laid a second time at 2.7× and turned so its repeat never lines up, with raked bands, loose stones, pairs of ruts curving out from the kerb where cars ran wide, rubber dust at the kerb edge and stones banked against the barrier.

All of it is worked out in the shaders in world space, so it fits any box at any size, with no new files. Measured with a blind A/B judge: 32 fixed shots (pit straight, grid, grandstands, the biggest gravel trap, a tyre wall, a bridge from its own road and from below) on m-204, m-1443, m-7 and m-1, old and new side by side in random order with the key hidden. The new version won 19, lost 0, tied 13 (sign test p < 0.0001); the ties are shots where the trackside is small or far away. Frame cost: none measurable. Over 6 alternating GPU-synced runs on the trackside views (m-204 and m-7, 1280 × 720, Apple M4, with another benchmark sharing the GPU), the median was 5.22 ms before and 5.19 ms after; the run-to-run spread is about ±0.3 ms.

Scanned concrete (Poly Haven "Concrete Wall 008") and corrugated iron were also tried on the buildings, walls and bridges. A blind judge looking only at the structures saw no gain (2 wins, 5 losses, 29 ties) and called the concrete's formwork panels a fake tiled grid, for about 0.5 ms more a frame, so only the shutters stayed. They won every shot where the doors are close (4 of 4 across two rounds) at no measurable cost (2.67 ms before, 2.69 ms after, GPU-synced). Crack sealant was also made less glossy: in shade it had been reflecting the sky as white lines.

Earlier, CLIP scored procedural wear (lane joints, dust, concrete grime) as less photographic. A blind vision judge prefers it, and CLIP had proved a poor judge of this game, so the wear is in.

### Photo-scanned scenery

Trees, shrubs, long grass and town facades are photo-scans of real things (CC0, [Poly Haven](https://polyhaven.com)). Each scan, up to 2 million polygons, was path-traced once in Blender from 36 to 64 directions into an "impostor" atlas, after [Epic's Impostor Baker](https://github.com/ictusbrucks/ImpostorBaker). In the game each tree is one card that turns to face you, blending the four nearest baked views and lit live by the sun and sky. Its shadow is the same card turned to the sun.

Every change was judged blind: a vision model saw old and new side by side in random order, picked the one that looked more like a real photo, and the answers were decoded with a hidden key (p is a two-sided sign test; ties left out).

| Change | New won | Old won | Ties | p |
|---|---|---|---|---|
| Scanned trees, shrubs, facades and long grass instead of drawn ones | 43 | 1 | | |
| Track-following mowing stripes, weathered concrete, first ridged mountains | 24 | 3 | 19 | |
| Haze to about 18 km visibility | 16 | 0 | 20 | |
| Alpine mountains: forest belt, rock relief, clear mountain air | 11 | 2 | 0 | 0.02 |
| A big dense broadleaf scan, and copses grown in clumps | 16 | 4 | 23 | 0.01 |
| Both of the above together, against the live build | 12 | 1 | 15 | 0.003 |
| Real 3D big trees near the camera | 11 | 0 | 26 | 0.001 |
| Brown leaf litter under tree crowns (taken out) | 0 | 9 | 25 | 0.004 |
| Young firs filling forest edges (taken out) | 3 | 6 | 9 | 0.5 |

What changed in the latest round:
- **Big trees near you are real 3D.** Within 60 m of the camera, the jacaranda is no longer a card. It is the scan itself: its trunk and main branches cut from 1.5 million triangles to 41,000, and its twigs and leaves rebuilt as about 3,800 leaf-cluster cards, three crossed cards for every 1.1 m of foliage, each a real frond rendered from the scan. That is how [SpeedTree](https://speedtree.com) and most open-world games build tree LODs. Each card's shading comes from the crown's overall shape, and it darkens the deeper it sits under the leaves above. Between 47 and 60 m the 3D tree and the card hand over through a dither, each drawing the pixels the other leaves out, so neither pops. A track has at most 6 to 10 such trees near the camera at once, 1 to 2 on average.
- **One green for every tree.** The scans came in at different brightnesses: two young-tree scans planted side by side differed 2.4x, and the hedge scans were beige, redder than green. Each scan's average leaf colour is now brought to one green, a little darker than the lawn (conifers a touch darker again), keeping the scan's own detail. The 3D near trees also stopped flipping their leaves' facing when seen from behind, which had turned the shady half of each crown near black, and lost their glossy shine, as the far trees already had.

The round before:
- **Alpine mountains look like the Alps.** Dark conifer forest climbs to a ragged treeline (higher up the gullies, off the cliffs, broken by meadows). Above it, bare rock carries gullies and buttresses tens of metres deep that the mesh is too coarse to hold, lit by the sun through a bump worked out from screen derivatives ([Mikkelsen 2010](https://mmikk.github.io/papers3d/mm_sfgrad_bump.pdf)). Alpine air is clearer than lowland air: haze there thins over 10 km instead of 4.5 km (about 40 km visibility instead of 18), so the forest reads dark and the snow crisp instead of everything fading to grey.
- **Big trees are big.** The two broadleaf scans were young, open trees, so parkland looked thin. Mature broadleaves are now Poly Haven's "Jacaranda Tree", a dense 19 m crown, with the young scans kept for saplings and copse edges.
- **Copses grow like woods.** Instead of six trees scattered over a 90 m square, each copse is a clump with a ragged outline (a Thomas cluster process, the way ecologists model tree patterns): one species dominant, crowns packed edge to edge, the oldest and biggest in the middle, younger and smaller ones at the edge, and a few saplings seeded beyond it. Parkland also gets lone veteran trees out on the grass. The copses draw from their own random stream, so nothing else on the map moves.
- **No more trees cut in half by their own shadow.** A crown's sun-facing shadow card used to slice through its camera-facing card, leaving a hard diagonal line on big trees. Shadows are now looked up from the sun side of each crown.

What the tests taught:
- **Rough grass past the verge lost twice.** Paler, seedier turf past where the mowers stop tied 3-4 and then 3-3. Judges liked the mowing stripes more. Long-grass cards closer to the track read as scattered twigs. Both were taken out.
- **A ring of shrubs round each copse lost.** At that size the shrub scans read as stray yellow sprigs.
- **Changing the random stream changes everything.** The first try at clumped copses drew extra random numbers, which moved every field and reshaped the mountains, and that version lost 2-11. With the copses on their own stream, the same trees won.
- **Sharper cards wouldn't have fixed close trees, but real 3D did.** At the game's real render size, the 384 px baked views already match a tree 25 m away. What gave close trees away was flatness: no branches crossing in depth, no light through gaps. Big trees stand as close as 15 to 20 m from the tarmac.
- **A forest floor lost 0-9.** Dark leaf litter under each crown read as brown stains. At our tree spacing, grass running up to the trunks looks more real.
- **Young firs between the old ones lost 3-6.** In close views they read as sticks.

Frame cost is unchanged within noise: GPU time per frame at 1470 × 836 at 2x on Apple M4, best of three alternating runs, went 6.49 → 6.05 ms on parkland, 8.11 → 7.67 ms in forest and 6.88 → 7.05 ms on an alpine track. The new tree atlas adds 4.5 MB to the download. The 3D near trees add 1.1 MB. On chase views they cost nothing measurable. At the worst spot found, on an alpine track with 8 of them in view, the frame went 7.6 → 8.6 ms.

### Speed you can feel

Your eye judges speed from how the world flows past, not from the speedometer. A test rig puts the car on the longest straight at a set speed, renders two frames 1/60 s apart, and measures how much the picture changes (mean brightness change per pixel, on a 0 to 255 scale).

Before, 300 km/h changed the picture only about 1.5 times as much as 100 km/h. The reason is that at 300 km/h the road near the bottom of the screen moves about 110 pixels a frame. Fine detail moving that fast can't be tracked, so it reads as flicker and stops growing with speed.

| Picture change per frame | 100 km/h | 200 km/h | 300 km/h | 300 vs 100 |
|---|---|---|---|---|
| Chase camera, before | 5.2 | 6.1 | 8.5 | 1.6× |
| Chase camera, now | 5.5 | 8.2 | 11.5 | 2.1× |
| Cockpit, before | 3.6 | 4.4 | 5.2 | 1.4× |
| Cockpit, now | 3.4 | 5.8 | 9.2 | 2.7× |

What changed:
- **Motion blur like a film camera.** A 180° shutter is open for half of each frame, so everything the camera passes smears along its own path. Each pixel works out where it was last frame. The car rides with the camera and stays sharp. Streak length keeps growing with speed where flicker can't. It costs no measurable frame time.
- **Mown grass.** Groundskeepers mow circuit grass in passes both ways. A 3.5 m diamond pattern gives the eye edges to track beside the road. It fades out with distance before it could shimmer.
- **Road buzz** moved from the camera to the car: the chassis chatters harder the faster you go (see below). It's off if your system asks for reduced motion.

Blur alone isn't enough. A study run with Disney on a commercial racing game ([Sharan et al., 2013](https://people.csail.mit.edu/lavanya/motionblur.html)) found players could see motion blur, but it didn't change how fast they thought they were going. Research on drivers and pilots points to two other cues: how fast the ground flows relative to your eye height, and the *edge rate*, how often objects flash past at the edges of your view. A second rig renders at 240 frames a second and counts sharp brightness jumps at the left and right edges of the screen.

| At 300 km/h | Before | Now |
|---|---|---|
| Edge rate, chase camera (jumps per pixel per second) | 36 | 62 |
| Edge rate, cockpit | 37 | 55 |
| Ground flow, chase camera (eye heights per second) | 21 | 28 |

- **Debris fencing on every barrier**, as at real Grade 1 circuits, with an I-beam post every 4 m. At 300 km/h about 20 posts a second flick past.
- **The camera squats at speed**, from 4 m up to 2.9 m and a metre closer. Slow corners keep the high view for reading the track.
- **The car blurs by its own motion.** The wheels blur round their axles, so the sidewall lettering smears into a ring instead of strobing.
- **The camera rides on a spring**, like a camera car that can't change speed as fast as an F1 car. Braking pulls the car up close, power lets it pull away, and corners swing it across the frame (under 4% of the screen). A lap rig measured the car's own smear every frame and showed a smooth spring alone barely blurs a car, just as in real tracking shots. What smears a car on film is vibration between camera and car. Shaking the camera's aim worked but moved the whole background, which cost distant detail, so the car's own chassis now chatters at 9 to 18 Hz, like a stiffly sprung F1 car at speed, and the camera holds steady (kerbs and grass still jolt it). Above 200 km/h the car visibly blurs in 37% of frames (before: 0%), and distant scenery keeps its detail.

## Frame rate

60 fps on a fanless MacBook Air (M4) at its own screen size, with room to spare. `node tools/frame-bench.mjs` races in real Chrome in a 1470 × 836 window at 2x and times whole frames, forced to finish, fastest of eight interleaved runs (other programs on the GPU only ever add time).

| GPU time per frame | Before | Now | Faster |
|---|---|---|---|
| City street circuit | 14.0 ms | 6.4 ms | 2.2x |
| Ocean town street circuit | 12.3 ms | 5.0 ms | 2.4x |
| Parkland | 9.2 ms | 5.6 ms | 1.6x |
| Alpine | 7.1 ms | 5.3 ms | 1.35x |

Before, the street circuits dropped to 29 to 46 fps in play; now every setting holds 60.

What changed:
- **Reversed depth.** The scene used logarithmic depth for its 30 km view, which makes every pixel shader write its own depth. On Apple GPUs that switches off hidden-surface removal, so grass under a building was fully shaded and then thrown away. Depth is now stored reversed in a float buffer (where the browser has `EXT_clip_control`), which is just as precise to the horizon and lets the GPU shade only what you see. That alone nearly halved city frames. Browsers without it keep logarithmic depth.
- **Scenery is culled again.** Trees, people, hedges and buildings are drawn in 1.5 km tiles so off-screen tiles can be skipped, but three.js r147 turns that check off for instanced meshes. Every tile on the map was drawn every frame, twice (view and sun shadow).
- **Lighter spectators.** Thousands of people a few pixels tall used 348 triangles each (164 for the head alone), 70% of the scene. They use 126 now.

**Sharp on a Retina screen.** The finished image used to be 1.5x and the browser stretched it to the screen's 2x, which softened everything. Now the last pass draws every screen pixel itself and sharpens as it upscales, with the contrast-adaptive sharpening from AMD's FSR 1 (RCAS): fine detail gets crisper, strong edges are left alone so nothing rings. The temporal pass keeps its history at 1.5x, since at full size it cost 3.4 ms more. Measured detail at screen size (mean edge contrast): 2.1 to 2.5 times higher, for about 1 ms (city 9.1 ms, parkland 8.5, forest 9.1, with the scanned scenery).

Triangles per frame fell from 4.4 to 5.2 million to 0.4 to 2.2 million. Still not tested: phones, and long sessions on a warm Air.

### The circuit is ready when the band lands

After you let go, the only thing worth waiting for is the band's fall. It used to take longer: the circuit was built in 4 ms slices a frame while the band fell, and a big circuit's build ran on for seconds after the band lay still. Now the wait is the fall and, on the biggest circuits if you drop within a few seconds, a fraction of a second more.

| What you wait for | Before | Now |
|---|---|---|
| Band lying still to circuit on screen, M4 (`m-204`, `l-1`, `l-2829`; dropped 3 s after the start screen appears) | 0.3 s, 4.0 s, 10.7 s | 0 s, 0 s, 0.3 s |
| The same on a computer a quarter as fast (Chrome's 4x CPU slowdown; `m-204`, `l-2829`, `l-993`) | 4.3 s, 22.4 s, 5.1 s | 0 s, 3.2 s, 0 s |
| **New band**: the freeze on the click (average of 9 clicks before and 12 now, small to large bands) | 554 ms | 71 ms |
| Longest single step of a seaside circuit's build (`l-993`: the band stuttered as it fell) | 396 ms | 80 ms |
| Building a circuit, start to finish, in Chrome (12 circuits) | 18.9 s | 10.2 s |
| The same code without the scenery, in Node (12 circuits: drop, road, racing line, ground) | 16.3 s | 6.8 s |

What changed:
- **Built while you choose.** The drop is simulated before you press anything, so where the band will land is known from the moment it hangs on the start screen. The whole circuit is now built there, in the background, and waits for the band. Before, only the racing line was.
- **The next band is dropped ahead.** New band used to simulate the drop on the click. Now the start screen drops the next random band in its idle moments, so the click only has to show it.
- **The slices fit what is on screen.** 4 ms a frame while the band falls, which is the show. 16 ms on the start screen, where only a slow orbit moves. 40 ms once the band lies still and the build is all that is left. At a flat 4 ms a slow computer spent most of each frame doing nothing.
- **The ground grader does less.** Shaping the ground was half the build. Each stretch of road now reads its own numbers once instead of once per square of ground, the bank's square root is taken only where it could change the answer, and it is worked out with a multiply and a square root instead of `Math.hypot`, which browsers run as a slow general routine (same digits). When the ground is graded again because a gravel trap or the service road had to give way, the first pass is kept and only the squares near what changed are redone.
- **The run-off room check looks once per trap.** It used to search 300 m around every metre of every gravel trap. Now it lists the other parts of the lap near a trap once and tests each metre against that list.
- **The seaside hills build four rows a step** instead of in one go.

**Every circuit is the same as before, bit for bit.** 789 drops (600 across all three sizes, plus the 189 hard cases in `tools/land/`) give the same road, racing line and ground grid, compared by fingerprint, and 12 circuits built in Chrome end with the same ground after the scenery's regrading. A band dropped ahead is identical to the same band opened from its link. `escape-bench` passes on all 11 featured tracks, and `edge-bench` reports the same as before on the six of its twelve tracks compared side by side: the same edges, and the same open kerb edges it already reported before this work. That is a fault this work did not make or fix: 9 of the 12 tracks have 3 to 8 kerb edges with daylight under them, and `s-1990` also has ground through a strip in 24 places.

The benches that drop thousands of bands got faster with it: `terrain-bench` on 16 large drops went from 25 s to 10 s with the same output.

Not changed: the frame rate (the frame is 85% waiting on the graphics card, and that work was already tuned above), and the textures' upload to the graphics card, which still costs about 30 ms a texture, one a frame, on the start screen. Not measured: real phones.


### Where a frame goes, measured by frames shown

The frame bench's back-to-back timings read about half of what a frame costs when each one is shown, so the numbers here are frames shown with the screen's 60 Hz cap off (`FB_FLAGS="--disable-frame-rate-limit --disable-gpu-vsync"`), old and new builds taking turns in one Chrome. Chrome's own trace shows its GPU thread waiting on the card for over half of each frame: the card is the limit, and what it draws on screen is the cost. Culling scenery that was off screen took 22 to 45% of the triangles away and changed nothing.

- **The car's reflections were a quarter to a third of the frame.** They are a photo of the surroundings in six directions, two a frame. Now one a frame, and the one that looks down (it sees the road within a metre of the car) leaves the scenery out. Frames shown, full size, best of 3 rounds, on a Mac that another job was loading at the time: parkland 33.8 to 29.6 ms, seaside 59.6 to 51.6 ms, city 46.8 to 35.3 ms (12 to 25% less).
- **The resolution governor could not see late frames.** It took the median of 30 frame times, and on a 60 Hz screen a frame is shown on the next refresh or the one after: with one in five late the median still read 16.7 ms, so it held full size at 50 fps. It now takes the mean. In a model of a 60 Hz screen, a scene that costs 20 ms at full size went from 50 to 56 fps and one that costs 24 ms from 42 to 57 fps, at a lower render scale.
- **Shaders compile four at a time on the start screen.** Chrome compiles them in its GPU process one after another, and the first thing the page asks it waits for all of them: started together, they froze the start screen for 4.5 to 6.2 s. The longest freeze after start-up is now about 0.5 s. Once the band is let go, the rest compile at once.

- **The car's reflections are redrawn every other frame**, one side at a time: 7 to 14% of the frame, and no pixel of a still picture differs.
- **The last gear: every other frame is made from the one before.** When neither a smaller picture nor anything else holds 60, the scene is drawn 30 times a second and each frame between is the last finished picture with every pixel moved to where it is now, by its depth for the world and by its car's own motion on a car, as VR headsets do ([Asynchronous Spacewarp](https://developers.meta.com/horizon/blog/asynchronous-spacewarp/)). The physics, the camera and your steering still run every frame. Live at 60 Hz on a quiet M4, the game left to itself, seconds 4 to 20 of a race, old build then new: parkland 49 to 60.0 fps, forest 32 to 60.0, desert 38 to 60.0, alpine 46 to 60.0, city 33 to 60.0 (none late in the last 10 s), seaside 27 to 56-59. A made frame differs from the real one for that moment in 4 to 19% of pixels (showing the last frame again: 16 to 37%), mostly fence posts passing close by. Every 45 s the game tries a second of drawing every frame and stays there if it holds. Also measured: rain 60.0 fps (made frames 1 to 2% from real), night 60.0 (5 to 8%), far chase 60.0 (3 to 19%), a replay 27 to 59 fps, and with the page's thread slowed 3x: parkland 44 to 60.0, city 32 to 59.6, seaside 25 to 57.6. In a replay a made frame is 3 to 28% from the real one (two samples of six were further off than the last frame shown again). With the graphics card given a second whole scene to draw every frame, old build then new: parkland 43 to 59.5 fps, city 25 to 37, seaside 18 to 31: a card that busy still falls short. Not from the T-cam, where a made frame was no nearer the real one than the last frame shown again (14 to 30%): that view stays at about 41 to 45 fps on the city circuit.
- Tried and left out: dropping multisampling (8 to 16% faster, but car outlines turn jagged in motion); redrawing the water's mirror every other frame (nothing); a smaller picture (7 to 11% at the floor: pixels are no longer the cost).
- The circuit's maths (the drop, the racing line, the ground) runs on a worker thread, with the same circuits to the last digit.

Not measured on a phone.

### Fans who watch the race

The fans used to be photo-real people: MakeHuman figures baked from 64 angles, in poses picked against real photos. Up close they stood stiff and stared straight ahead, and a play tester called them scary. Better poses didn't fix it, because at racing speed a fan is a few pixels tall and nobody reads a pose. What reads is whether the crowd reacts to you.

So the fans are now block people, borrowed from [art of rally](https://www.thedrive.com/accelerator/36953/art-of-rally-is-a-beautiful-racing-game-made-by-a-car-enthusiast)'s crowds: a few boxes each for legs, body, arms, head and hair, built in code like the car. Each fan has their own skin tone, hair, trousers, height and timing, and a shirt as before (a third of them in the band's colour).

- **They watch your car.** Within 160 m, every fan's head follows it and their body turns part of the way, up to about 80° from facing the track.
- **They cheer as you go by.** Within 80 m, seven in ten throw their arms up in a V and bounce, each on their own beat. Grandstand fans do it sitting down.
- **They never stand quite still.** Arms swing a little and weight shifts from foot to foot.
- **Pit crews are their own people.** Mechanics outside the garages wear overalls and a cap in their team's colour, with black gloves. They turn to watch you but never cheer.

All of it runs on the graphics card from your car's position, so it costs nothing per fan on the CPU.

| Check | Photo-real people | Block fans |
|---|---|---|
| Fans' own frame cost (drawFrame with fans on minus off, M4, 1470 × 836 @2x; `m-204`, `m-7`) | 0.01 to 0.33 ms | 1.0 ms, 0.75 ms (noise about ±0.5 ms) |
| Triangles per fan | 2 (a card) | 60 standing, 80 seated |
| Textures | 2.7 MB (14 files) | none |
| Tooling | Blender, MPFB 2, COCO ranking (`tools/people/`) | none |

## Known limits

- Sideways bending in the ribbon is about 7× stiffer than flat bending. For this band's cross-section the real ratio is about 50×. Past 7× it makes little visible difference to how the band lands.
- The band is drawn narrower than a real mini band (about 1% of its length, against 8%). At full width, track sections would sit about 300 m apart.
- Ground bounce and rubber-on-grass friction are estimates. I couldn't find measured values.
- Roads have no camber or banking. The distant ranges on the horizon cast no shadows on the circuit (the land round it does). A building on a slope stands at the height of its centre.
- As a circuit appears, its scenery grows out of the ground at the circuit's average height, so on a big hill some of it rises from inside the slope for a third of a second.
- Echoes come from the nearest wall each side and a deck overhead, not from every surface. Rivals don't echo.
- With some or no aids, even the careful test robot runs wide on a few corners (about 11 s off the road per lap with some aids), because it floors the throttle wherever the plan says and a grippier rear then pushes the front wide. A person lifts. The robots don't yet, so these off-road figures are a ceiling, not what you'll see.
- Rivals still get hit by a driver who brakes 10 m later than them into a corner: they move aside when there's room, but on a narrow entry there often isn't.

## Credits

- Sky: Preetham, Shirley & Smits, *A Practical Analytic Model for Daylight* (1999), via the three.js `Sky` example (MIT). Tone curve: Khronos PBR Neutral (2024). Colour chart: X-Rite ColorChecker reference values.
- Ribbon physics: Kugelstadt & Schömer, *Position and Orientation Based Cosserat Rods* (2016). XPBD: Macklin, Müller & Chentanez (2016).
- Photo-scanned textures, CC0 from [Poly Haven](https://polyhaven.com): Asphalt Track (Dimitrios Savva), Grass Ground (Charlotte Baglioni), Gravel Floor (Jenelle van Heerden, Matterfield), Bark Brown 02 (Rob Tuytel). Kept as fine detail over the measured colours. Photographed skies at dawn and sunset, CC0 from Poly Haven: Belfast Sunset (Dimitrios Savva, Greg Zaal, sky edits Jarod Guest) and Evening Road 01 (Sergej Majboroda, sky edits Jarod Guest). Scanned models, baked into impostors: Island Tree 02, Tree Small 02, Jacaranda Tree, Fir Tree 01, Quiver Tree 02, Searsia Lucida, Shrub 02, Grass Medium 01 and the Modular Urban Apartments facade kit.
- Mountain relief bump: Mikkelsen, *Bump Mapping Unparametrized Surfaces on the GPU* (2010). Copse layout: a Thomas cluster point process (Thomas, 1949), as used for tree patterns in forest ecology.
- People: [MakeHuman](https://static.makehumancommunity.org) figures, clothes and poses (CC0) via the MPFB 2 Blender add-on: system assets, shirts01, pants01, poses01 and poses03, and the MakeHuman system poses (poses by callharvey3d, DredNicolson and sohh). Pose statistics: COCO 2017 keypoints (Lin et al., *Microsoft COCO*, 2014; annotations CC BY 4.0).
- Helmet shape: ["F1 Helmet ZhouGuanyu 24"](https://sketchfab.com/3d-models/f1-helmet-zhouguanyu-24-1124fa1f754645d7b9d54de84009d463) by Miopass, [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/). Shape only: its paint and decals were dropped, and it was simplified with [meshoptimizer](https://github.com/zeux/meshoptimizer) (tools/helmet-convert.mjs).
- Engine synthesis approach: Baldan, Lachambre, Delle Monache & Boussard, *Physically informed car engine sound synthesis* (2015).

## Licence

[MIT](LICENSE).

# How Rubber Band GP is made

The full story behind the game: what each part does, the real-world numbers it was built from, and how each was checked. Start with the [README](../README.md) for the short version.

## Playing it in detail

### Throwing the band

Flick the red loop. You can also flick the **Drop the band** button. For a gentle drop, tap the band or hold it still before you let go.

The loop has the proportions of a [No. 33 rubber band](https://klrubber.com/resources-how-to-choose-rubber-band-size-strength/). The part you held springs back first. We slowed down the recoil so you can see it. We based the motion on [high-speed footage by Alexandros Oratis and James Bird](https://doi.org/10.1103/PhysRevLett.122.014102).

When two parts of the band touch, the game checks how each one twists to work out how much space to leave between them. The link saves where you held the loop, how far the other side trailed behind and how fast you let go.

### Friend challenges

After a clean **Knockout** run, choose **Share challenge** or **Copy challenge link**. A rewind, a reset, or a penalty rules out that run. A localhost link only works on the device hosting the game. Use the [published game](https://cameronspears.com/rubber-band-gp/) to play across devices.

Your friend races the same section with the same weather, time of day, and class of rivals. The blue ghost follows your path but can't hit anyone. Finish in a higher place than your friend to win. If you both finish first, the faster time wins. Equal times in first place or matching places below first count as a tie.

The link carries your finish and a sample of your car's position and heading every 200 ms. The game saves the last sample at the finish and records the time to the nearest millisecond. It checks the link before placing the ghost. The game needs no account or replay server.

### Race your best

Win a Knockout sprint in two minutes or less without a rewind, reset, or penalty.
The game saves your fastest winning run in this browser. Choose **Race your best**
to race that blue car again. Each section, weather setting, and class has its own record.
If you already had a best time, beat it to record your first ghost. A friend’s challenge
takes priority for the whole rematch.

### Rival radio

Drivers remember who passed whom and whether you've made contact before. Two rivals can argue if they squeeze each other near you. A driver can answer a pass by winning the place back. The game drops old reactions and remembers the last three calls across rematches.

We [counted calls in 24 simulated races](radio-counts.csv) across four tracks and three grip settings. Each run used the same steering program with both versions of the radio. We counted each speaker separately, including replies.

| Runs | First voice mix | Helmet radio |
| --- | ---: | ---: |
| First minute of 12 standard races | 61 | 18 |
| 12 Knockouts, including results | 66 | 22 |
| Total | 127 | 40 |

### The chase

Every band is new, so a lap time on its own means nothing. What does mean something is how far your lap is off the car's limit lap: the fastest the car could go round that band, in that weather, which the game works out for every track. That gap is your **pace**, and it reads the same on every band.

Seven rivals stand between you and the limit, from Lars Pimm (16% off) to Marta Snell (1.5% off). Beat a rival's pace on 3 different bands to pass them. The track screen shows the next rival's time on that band, and in Solo their ghost races you. Following the braking line perfectly gets you past the first two. After that you have to brake later than the line. Clean laps only, and rewound laps don't count. Your pace on the start screen is the average of your 5 best bands.

**Rivals.** Choose Club for an easier race or Pro for faster opponents. Open **Settings** on the start screen or **Race setup** after a standard drop. You can also change the gearbox and driving aids there.

**Today's band** is the same track for everyone each day. Set a clean lap and share your result: a row of squares showing which rivals you beat, with no spoilers.

### Time of day

Race at **dawn**, in the **day**, at **sunset** or at **night**. Pick it on the track screen, next to the weather. It changes how the race looks, never the lap times or medals, and the game remembers it.

![The same circuit at dawn, day, sunset and night](time-of-day-2026-12.jpg)

Each one is a fixed look, tuned once, like the time presets in Forza Horizon and Gran Turismo 7:
- **Dawn**: a low sun under a real photographed sky, lilac with pink high cloud, and mist lying in the valleys.
- **Day**: the measured afternoon light from [The light is measured](#the-light-is-measured).
- **Sunset**: a low 2,700 K sun under a real photographed sky of golden high cloud. Long shadows and walls that glow.
- **Night**: floodlit like Singapore's and Losail's night races. Poles 16 m tall stand behind the fences every 32 m, and their lamps glow and flare. The light falls in pools from those lamps, worked out once per track the way games bake lights into a lightmap, so it fades past the fences and up the walls. Where no pole fits, on a bridge or past the pits, lamps hang overhead instead, so no part of the lap is dark. Underpasses and the tunnel get their own bright lamps. The world beyond goes dark, windows light up one by one, and above it all is a navy sky with stars, a moon, and the glow of the lights near the horizon.

**Real skies when the sun is low.** Dawn and sunset use photographed skies (CC0 "pure sky" panoramas from Poly Haven) instead of the drawn one. The drawn sky could only tint one day's cumulus orange or pink, which looked painted: real low-sun skies are mostly blue or lilac, warm only round the sun, with different clouds. Each photo is turned so its sun sits where the game's sun is, set to the same total skylight as the drawn sky at that hour (measured), and the haze takes the photo's own horizon colour. The photo also lights the scene, since the paint, puddles and sky-light bake all read the sky. Each is a 2.6 to 3 MB lossless webp, loaded only when you pick that hour: log encoded over just its own range and dithered, as the first lossy 130 KB versions showed bands and blocks in smooth cloud. By day the drawn sky stays: a clear-sky photo lost to it (see [Judged against photos](#judged-against-photos)).

The sun, the clouds' shadows, the haze, the light baked into each track, and what the paint reflects all move together. A low sun needs the camera to open up, as a real one would: about 1.5 stops at dawn and 1.7 at sunset.

### The screen while you race

Borrowed from the best: a timing strip at the top like F1 TV's, with your position big (as Mario Kart does), the lap clock, three mini-sector bars and your gap to your best lap. Each sector flashes its split in words for 3 seconds: purple for a personal best, green for close, yellow for slower. The running order shows the leader and the cars either side of you, and the whole field for 8 seconds each time you start a lap. Speed and gear sit in a round rev dial in the bottom corner, out of the car's way, like Forza Horizon's. The key hints leave after 10 seconds of driving and come back for a while after you pause.

A white arrow to your left or right means a car is close on that side. Two red arrows mean you're side by side. Leave room until the red arrows on that side disappear.

### Controls

| Action | Keyboard | Controller (Xbox buttons) | Phone |
|---|---|---|---|
| Steer | Left / right or A / D | Left stick | Arrow buttons |
| Accelerate | Up or W | Right trigger, or A in Automatic and Manual | Gas |
| Brake and reverse | Down, S or Space | Left trigger (or B) | Brake |
| Shift up, down (manual gearboxes) | E, Q | Right bumper, left bumper | + and − |
| Move brake balance toward the rear or front | [ or ] | — | — |
| Clutch (hold, clutch gearbox) | Shift | A | Clutch |
| Rewind (hold) | Backspace | Y | Rewind button |
| Reset car | R | X | Pause → Reset car |
| Braking line on or off | L | Left bumper in Automatic, D-pad up in manual modes | Pause menu |
| Switch between Chase and Visor | C | View (all gearboxes) or right bumper (Automatic) | Camera button |
| Look around when stopped | Drag with the mouse | | Drag the view |
| Sound on or off (volume in the pause menu) | M | | Pause menu |
| Pause | Esc or P | Menu | Pause button |

**Gearbox.** Choose a gearbox on the track screen or in the pause menu.

- **Automatic** changes gears for you.
- **Manual** lets you shift without a clutch pedal. Ask for a lower gear while braking and the car shifts as soon as the engine can take it. A large 6 with a small ↓4 means you're in sixth and have asked for fourth. The car shifts through fifth on the way down.
- **Clutch** starts in neutral. Hold the clutch, shift into first and give it some gas. Release the clutch when the start lights go out. Hold it again each time you shift. If you stall, hold the clutch until the engine restarts.

In either manual mode, shift up when the lights above the gear turn blue. They learn how quickly you shift and light up a little earlier if you need more time.

**Reset car** puts you back on the road. You stay in the race, but the current lap or sprint won't count toward your best time.

**Controllers.** Press a button on your Xbox, PlayStation, Switch Pro, or 8BitDo controller. The game shows your button names. Press up or down to move through a menu and left or right to change a setting. On Xbox, press A to select and B to go back. On a keyboard, use the arrows, Enter, and Esc.

**On a phone.** Slide your right thumb from **Gas** to **Brake** and your left thumb from one arrow to the other. You can tap just outside a button. To switch while sliding, move 6 pixels into the next touch area. That way, a small wobble won’t swap pedals. Following [Apple’s guidance for game controls](https://developer.apple.com/videos/play/wwdc2024/10085/), we put a bright line above the button so you can see it while your thumb covers the label.

![The right arrow and Gas light up on a wet track. The speedometer sits beside the camera button.](iphone-controls.webp)

We checked the two arrows and both pedals in Chrome on a Mac at 888 × 378 pixels. We tested an 11 × 11 grid centered on each button, with 8 pixels between points. The intended button caught [180 of 484 points before and all 484 after](iphone-controls.csv). This measures where the buttons respond. We didn’t measure how often people miss.

On iPhone, the game uses [WebKit’s workaround](https://bugs.webkit.org/show_bug.cgi?id=231161#c2) for the magnifying glass that can appear when you tap a pedal, lift your thumb and press again. It applies during the countdown and race. On [phones and browsers that support vibration](https://developer.mozilla.org/en-US/docs/Web/API/Navigator/vibrate), you'll feel a tap when the start lights go out, the car changes gear, or you clip a curb. A longer pulse warns you when the tires start to slip.

**Rumble.** Choose **Full**, **Soft**, or **Off** in Settings or the pause menu. [Rumble support](https://developer.mozilla.org/en-US/docs/Web/API/GamepadHapticActuator/playEffect) varies by controller and browser. [Gran Turismo 7](https://www.playstation.com/en-us/editorial/how-gran-turismo-7-harnesses-the-power-of-ps5/) inspired the tire and brake feedback.

- **Front tires.** A fine buzz warns you when the car starts turning less than you want. Straighten the wheel a little to help the front tires grip again.
- **Rear tires.** A heavier pulse tells you the back is sliding. Ease off the gas and steer into the slide. If the rear swings left, steer left.
- **Track.** Clip a curb with a left tire and you'll feel it on the left side of the controller. Gravel hits harder than grass.
- **Start and gear changes.** Rev the engine on the grid and you’ll feel a light buzz as the revs climb. You’ll feel a thump when the lights go out, a kick on each upshift, and a lighter tap on downshifts.
- **Brakes.** You'll feel a pulse when the anti-lock brakes engage.

**PS5 triggers.** In Chrome or Edge, open **Settings** or pause the race. Turn on **PS5 triggers** and pick your DualSense. The brake gets firmer as you squeeze it. The gas trigger shakes when the rear tires spin, you hit the rev limit, or you shift up. Set **Rumble** to **Off** to release both triggers.

**Wheels and pedals.** Turn your wheel to start setup. Release the pedals and center the wheel. If the game keeps waiting, press a button to confirm. Follow the prompts for steering, pedals, and buttons. The game remembers your choices, even if your pedals plug in separately. To change them, pause and choose **Set up controller**.

Use the D-pad to move through menus. If your wheel has no D-pad, turn it to move, press a button to select, and use your pause button to go back. The game doesn't provide force feedback through the wheel.

Every track has a code like `m-204` (size and seed) in the page address. Send someone the link and they get the exact same drop, the same circuit and the same physics. Your best lap and a ghost of it are saved in your browser per track.

### Featured tracks

Try Valmont Circuit for close racing, Redmere Ring for a night race through the city, or Hollin Cross Ring for a short lap by the lake. On the start screen, open **Featured tracks** and choose a circuit. The race starts at the time of day in the photo unless you’ve set your own.

![All 12 featured circuits with maps, photos and driving tips](featured-tracks.jpg)

Select the heart to save a track in **Favorites**. For a track you found yourself, look for the heart after the band lands, on the pause menu or on the results screen. Select it again to remove the track. Your list stays in this browser. Removing a favorite keeps your best lap and ghost.

#### How the 12 made the list

We screened 27,600 new drops and ran races on 32 candidates. We compared them with 24 real road courses from the [Technical University of Munich racetrack database](https://github.com/TUMFTM/racetrack-database). For each lap we measured length, longest straight, average speed and the number of hard braking zones. We also measured corners, braking zones and total turning angle per kilometer. The game estimates speeds on both sets of tracks with the same car on a dry lap.

On all seven measures, each pick fell between the lowest and highest values we saw on the real courses. Eight computer drivers raced each circuit with the same three starting grids. We counted passes and time side by side after the first 20 seconds. Each pair of cars running alongside each other adds to that time. The new tracks averaged more passes and more hard contacts per race.

| Club races | Previous 11 | New 12 |
|---|---:|---:|
| Tracks within the real range on all seven measures | 8 of 11 | 12 of 12 |
| Races | 33 | 36 |
| Passes after 20 seconds | 322 | 491 |
| Passes per race after 20 seconds | 9.75 | 13.63 |
| Seconds side by side per race | 37.48 | 54.48 |
| Hard contacts over 4 m/s | 25 | 36 |
| Cars that finished | 264 of 264 | 288 of 288 |

See the [results for each circuit](featured-tracks.csv). At Valmont Circuit we counted 64 passes across three races, excluding the first 20 seconds of each race. The [barrier test](../tools/escape-bench.mjs) sent cars off both sides of the road at three angles every 12 meters. Across 24,138 attempts on the new tracks, no car escaped.

The first command checks the maps and photos offline. It also [replays five saved throws](../tools/seed-hunt.mjs), including the two examples in the [README](../README.md#whats-new), and checks each track’s length and corner count. The [GitHub workflow](../.github/workflows/featured-tracks.yml) runs this command. For example, if a photo is missing, the log names the circuit and says `missing photo`.

The second command downloads the 24 real layouts for comparison. The last command repeats the races.

```bash
node tools/seed-hunt.mjs check
node tools/seed-hunt.mjs compare
MODE=cpu TRACKS=featured node tools/race-bench.mjs
```

To look for replacements, run `node tools/seed-hunt.mjs --full`. It lists candidates by setting and keeps measurements in `tools/.seed-cache.json`. It leaves the featured list, driving tips and photos in place.

## Measured, not guessed

The rule for this project: if the real world has a number for it, use the number, then check the simulation against it.

### The band is real latex

We used the lightest band in a pack of five latex exercise bands to tune how easily the loop bends. The red band keeps that flexibility. Its shape and the space it takes up when it folds follow the narrower No. 33 band.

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

### Acceleration and braking

The car uses 2024 F1 figures where they exist: 798 kg minimum mass, about 1,000 hp from the V6 and hybrid system, and an 8-speed seamless gearbox that loses no drive on upshifts, as [Honda measured on its own](https://global.honda/en/technical-review/papers/10003657/). The power curve comes from the rule book: under 10,500 rpm an F1 engine may burn at most 0.009 × rpm + 5.5 kg of fuel an hour (100 kg/h above), so its power follows that line, and the hybrid motor adds a flat 120 kW. It was tuned on a virtual 8 km straight until the numbers landed inside published ranges:

| Test | Rubber Band GP | Real F1 |
|---|---|---|
| 0 to 100 km/h | 2.75 s | about 2.6 s |
| 0 to 200 km/h | 5.3 s | 4.5 to 5.5 s |
| 0 to 300 km/h | 9.0 s | 8.4 to 10.6 s |
| Top speed | 341 km/h (8th gear, 12,100 rpm) | about 345 km/h |

The same wings press the car down through corners and under braking. We use an effective wing area of 2.7 m². Once the load exceeds the car's resting weight, each extra newton adds 78% as much grip as it did below that point. We estimated that percentage.

Follow another car down a straight and you lose some of that downforce. The model uses [Formula 1's 2022 targets](https://www.formula1.com/en/latest/article/10-things-you-need-to-know-about-the-all-new-2022-f1-car.4OLg8DrXyzHzdoGrbqp6ye) of 18% less downforce at 10 m and 4% less at 20 m. Pull out of the slipstream and grip returns.

Run `node tools/brake-bench.mjs` to compare four stops with Brembo's figures. The game uses a flat, dry straight with full driving aids. We matched the entry and exit speeds. We didn't recreate each circuit's slope or wing settings.

| Stop | Game | Brembo |
|---|---|---|
| [Monza](https://www.conceptcarz.com/a47712/brembo-formula-1-monza-2022.aspx), 334 to 76 km/h | 133.7 m | 139 m |
| [Miami](https://www.conceptcarz.com/a46269/brembo-formula-1-brake-miami.aspx), 326 to 77 km/h | 129.1 m | 131 m |
| [Singapore](https://www.conceptcarz.com/a51549/brembo-formula-1-singapore-grand-prix.aspx), 289 to 90 km/h | 104.3 m | 96 m |
| [Austria](https://www.conceptcarz.com/a42513/brembo-brake-facts-formula-1-austria.aspx), 342 to 122 km/h | 119.9 m | 141 m |

Across these four stops, the average distance error fell from 19.38 m [in the previous version](https://github.com/cameronspears/rubber-band-gp/tree/a54d20c) to 9.15 m. We kept the same entry and exit speeds in both tests.

Austria is the biggest miss. The car reaches 122 km/h about 21 m sooner than Brembo reports. Singapore got worse after we tuned the car for Monza and Miami.

### Three gearboxes, one engine

Press the clutch and the engine can rev while the car stands still. As you release it, the engine starts turning the rear wheels. Release it too quickly at low revs and the engine can stall. Shift down too soon and the rear wheels can lock.

| Engine | Value | Why |
|---|---|---|
| Idle to limiter, clutch in | about 0.1 s | F1 engines carry almost no flywheel |
| Clutch grip | 1,400 Nm, 1.3× peak torque | Holds everything once it's home |
| Under 4,000 rpm | Power fades to nothing at 1,800 rpm | Turbo off boost, no hybrid help: lug a tall gear and it bogs, then stalls |
| Clutch on a key or button | In in 0.08 s, out in 0.25 s | A quick left foot |

The [gearbox test](../tools/gearbox-bench.mjs) uses the same computer driver for every gearbox. Run `node tools/gearbox-bench.mjs` to repeat it.

| Straight line | 0 to 100 km/h | 0 to 200 | 0 to 300 | Top speed |
|---|---|---|---|---|
| Automatic | 2.37 s | 4.82 s | 8.50 s | 341 km/h |
| Manual, shifting on the lights | 2.37 s | 4.82 s | 8.50 s | 341 km/h |
| Clutch, lifting to shift | 2.44 s | 5.51 s | 10.04 s | 341 km/h |
| Clutch, holding the gas down | 2.44 s | 5.17 s | 9.26 s | 341 km/h |

- **Aim to shift at 11,800 rpm.** The blue lights come on early to give you time to react. We tried eight shift points from 11,400 to 12,800 rpm. At 11,800 the car reached 300 km/h fastest. Automatic shifts there too.
- **Tap the gas when you shift down with the clutch.** It brings the engine up to the speed the lower gear needs. Shifting from third to first at 100 km/h locked the rear tires for 0.64 s without the tap. With it, the tires kept turning.
- **Pick the right gear.** Shifting from sixth to second at 250 km/h sent the engine to 15,500 rpm and locked the rear tires for 0.49 s. Manual makes you wait until the car slows down. Clutch lets you make that mistake.

| Gearbox | Median lap time compared with Automatic on 10 tracks |
|---|---|
| Manual, shifting on the lights | Same time |
| Clutch with a pedal, releasing it in 0.12 s | 0.60% slower |
| Clutch on a key, tapping the gas on downshifts | 1.16% slower |
| Clutch on a key, skipping the tap | 1.21% slower |

#### Shifting like a person

**Manual** remembers each downshift you ask for while braking. It shifts one gear at a time and gives you another 1.5 s after you release the brake. Shift up to cancel any remaining downshifts. On six tracks, a driver who tapped once every 0.12 s at the start of braking missed one shift every five laps. Leaving all the downshifts to the car's stall protection cost half a percent per lap.

The blue lights adapt to your reaction time. A driver who took 0.35 s to shift got 0.36 s of warning. At 0.5 s, the warning came 0.51 s early. The game saves that timing for your next visit. Shifting before the lights turn blue leaves it alone.

### Rain the car really feels

Pick **Dry**, **Showers** or **Storm** before a race. The weather is part of the track code (`m-204-storm`), so a shared link brings the same rain. Wet laps keep their own best time and ghost.

The water is simulated, then the tyres react to it:

- **Water on the track.** Rain is tracked in 1 m lanes every 4 m round the lap. Each lane fills to the depth road engineers measure on real roads ([Gallaway et al., 1971](https://tti.tamu.edu/tti-publication/effects-of-rainfall-intensity-pavement-cross-slope-surface-texture-and-drainage-length-on-pavement-water-depths)): deeper in heavier rain, on flatter ground and where water has further to run. The track leans 2% into each bend, so water lies deepest on the inside, and it pools at the foot of bridge ramps. No rain falls under a bridge, so the road there stays dry.
- **Damp, then wet.** Water first fills the asphalt's 0.7 mm grain, which makes a greasy damp track. More stands on top as a film. The rubbered racing line is slipperier when wet.
- **A dry line.** Tyres squeeze water out of their path, so when a shower stops, the line the cars drive dries first. You can see it: a lighter, rougher stripe on a dark, shiny road.
- **The right tyres.** Showers puts you on intermediates, Storm on full wets. Their treads pump water away at Pirelli's published rates (about 35 and 85 litres a second per tyre at 300 km/h), which clears a film up to 1.4 mm and 3.3 mm deep.
- **Aquaplaning.** Water can lift the front tires, the rear tires, or both. If the fronts lose grip, the car runs wide. If the rears lose grip, the back can swing out. The dashboard shows **Aquaplaning** in yellow as soon as either pair starts to float.
- **Everyone adapts.** The braking line, the CPU drivers and their lap plans all read the water ahead of them, so red chevrons come earlier in the rain and rivals slow for deep water in corners.

The weather runs 6x real time, so a 3.5 minute race sees what a real 20 minute stint would.

You see and hear it too: the cloud deck closes and darkens, the sun fades, distance greys out, rain streaks past the camera, every car throws a plume of spray, rear rain lights come on (an F1 rule on wet tyres), and you hear rain on the car and water hissing off the tyres.

The [weather test](../tools/weather-bench.mjs) compares the same driver on 12 tracks. It also measures how far the car travels when you hit the brakes at 200 km/h on a straight. Run `node tools/weather-bench.mjs` to repeat it.

| Conditions and tires | Median lap compared with dry slicks | Stopping distance |
|---|---|---|
| Dry, slicks | Baseline | 62 m |
| Damp, intermediates | 11.0% slower | 75 m |
| Rain at 8 mm/h, intermediates | 11.7% slower | 74 m |
| Rain at 25 mm/h, intermediates | 27.7% slower | 79 m |
| Storm at 50 mm/h, full wets | 29.5% slower | 85 m |
| Rain at 8 mm/h, slicks | 80.9% slower | 130 m |

At 8 mm/h of rain, the car on slicks took over 50 m more to stop than the car on intermediates.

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

### How to read the arrows

Watch the arrows just ahead of your car. **Accelerate on green. Coast on yellow. Brake on red.** When red changes to yellow, release the brake and wait for green before getting back on the gas.

The arrows turn yellow earlier if the corner tightens. Before switching back to green, the game checks whether you'll still have room to accelerate 0.2 seconds later.

If you're catching a slower car in your lane, the nearest arrows can turn yellow or red even on a straight. Pull out to pass and the arrows go back to showing the speed for the next corner.

Brake as soon as the arrows turn red. The game looks 0.6 seconds ahead to allow for your reaction time. If you usually squeeze the brake partway, it learns to warn you earlier. If the red arrows tilt up, you're already coming in too fast.

#### How we tested the timing

Six simulated drivers steer the racing line on 30 tracks. They wait 0.2 to 0.5 seconds before changing pedals. One uses only 60% of the brake.

On the same car, the old timing produced 3,014 green flashes shorter than 0.17 seconds. The new timing produced none. With both versions, all six drivers slowed enough for every corner we measured. A separate test with a 0.6-second delay still found missed corners.

Run `node tools/line-bench.mjs` to repeat the six-driver test. It counts flashes over two laps per track and compares lap times with a driver who knows the braking points in advance.

### Brakes that use every bit of grip

These figures come from an earlier brake test, before we changed tire grip and downforce. [See the current braking distances](#acceleration-and-braking).

- **Each axle brakes to its own limit.** When you brake, weight shifts to the front tires. The front brakes do more work. The test car used 97% of its tires' grip in a straight-line stop, up from 88%.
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

Watch the car ahead under braking. Its nose dips as weight shifts to the front tires. On a fast straight, downforce compresses the suspension at both ends. You can hear which side hits a kerb. The front wheels make a sharper knock than the rears.

Each tire sinks into gravel according to its load. Put only the right wheels in the trap and the extra drag pulls the car right. Follow the same grooves and the wheels meet less resistance, but the underside of the car can scrape the gravel sooner. The tires carry stones back onto the track, where another car can pick them up. The game estimates these forces and tracks groups of stones.

The [brake test](../tools/brake-bench.mjs) applies full brakes at 252 km/h on six tracks. The nose takes longer to dip. The nose comes back up sooner when you release the brake.

| Median across six tracks | [Before](https://github.com/cameronspears/rubber-band-gp/tree/b424630) | Now |
|---|---|---|
| Time from pressing the brake to a 3 px dip at 1080p | 100 ms | 150 ms |
| Deepest dip | 4.1 px (1.12°) | 3.2 px (0.87°) |
| Time for the nose to rise after release | 150 ms | 83 ms |

Run `node tools/brake-bench.mjs` to repeat the test.

Tried and dropped: brake discs that glow when hot. The heat model worked (discs at 650 to 820 °C into slow corners), but from the chase camera the glow is hidden behind the car, and up close it read as a painted ring.

### Speed you can see

Press **C** to switch between **Chase** and **Visor**. On a phone, tap the camera beside Pause. To change views while paused, select **Camera**. The game saves your choice in this browser for your next race.

**Chase** follows your car from behind. As you speed up, the view widens and the camera shakes and tilts slightly.

[Visor](https://cameronspears.com/rubber-band-gp/?visor#m-204) puts the camera beside the driver’s right eye. The driver looks into the bend as you turn. When a front tire hits a kerb, the steering wheel kicks before the view tilts.

We tested the old and new Visor cameras on the same 113-second drive around M-204 at sunset. In fast corners, we compared the direction the camera faced with the direction to the car’s position one second later. The average angle between them fell from 6.98° to 1.08°.

At 63 seconds, the car clipped a kerb. With the new camera, the steering wheel bounced 5.5 times as far on screen and the view tilted 70% less. [Compare the measurements frame by frame](visor-motion.csv).

<details>
<summary>How we measured it</summary>

We sampled 60 times a second. We counted turns at 80 km/h or faster with sideways acceleration above 10 m/s². To isolate the jolt, we compared each reading with the average of the readings 50 milliseconds before and after it. We included the first 200 milliseconds after the tires left the kerb.

</details>

Stop the car and drag to look around in either view. Let go to face forward again.

On WebGPU, the mirrors show nearby cars as simplified shapes. On WebGL, they show only the scenery.

If you saved T-cam, your next race starts in **Visor**. If you saved Far chase or Aerial, it starts in **Chase**.

<details>
<summary>Camera controls in the earlier five-view version</summary>

These instructions come from the [old guide](https://github.com/cameronspears/rubber-band-gp/blob/a782b8df80024f7f0067bf98e3073714ebed8e15/docs/how-its-made.md#controls). They only apply if you’re running that version.

| Action | Keyboard | Controller (Xbox buttons) | Phone |
|---|---|---|---|
| Camera (chase, T-cam, far chase, visor, aerial) | C | View, or right bumper in Automatic | Pause → Camera |
| Aerial camera height | Scroll | | |

**Aerial** follows the car from 72 meters up. Scroll to move between 22 and 185 meters. Stop the car and drag to look around in any view. Let go to face forward again.

</details>

From high above, the game sometimes drew grass over the asphalt even though the road sat six centimeters higher. The WebGPU renderer now uses [reversed depth](https://developer.nvidia.com/blog/visualizing-depth-precision/) to keep distant surfaces separate.

An earlier test used a computer driver to record the car's height on screen and how fast the track edges in the outer fifth of each side move. Here’s what it found at 270 km/h and above on the parkland track `m-204`.

| | Before | After |
|---|---|---|
| Car height on screen (slow → flat out) | 30% → 25% | 34% → 34% |
| Lens, slow → flat out | 65° → 71° | 62° → 91° |
| Edge flow (frame widths per frame) | 0.038 | 0.043 to 0.051 |
| Camera height | 2.9 m | 3.3 m |

Tried and dropped: a lens that bows lines outwards at speed. It squeezes the edges of the frame, which slows exactly the flow you read speed from. With reduced motion on, the lens stays fixed and there are no extra streaks or buffeting.

#### Drawing the road ahead

![The green car follows the curb into the first left turn on S-25. A pink car is alongside it in the spray.](chase-storm.jpg)

In **Chase**, the game uses the next bend to predict where you’ll look. It keeps more detail on rivals near that point. Cars within eight meters of the camera keep their detailed 3D models, even at the edge of the screen. The game doesn’t track your eyes.

Look at the reflections on the right side of the road. Water collects in low spots, while tires leave two paths through it. We used [Sébastien Lagarde’s work on wet surfaces](https://seblagarde.wordpress.com/2013/04/14/water-drop-3b-physically-based-wet-surfaces/) to vary how much light the asphalt absorbs and reflects.

On large 60 Hz Retina displays, the WebGPU version of Chase keeps four color samples per background pixel. Keeping them separate helps you see thin fences and distant lights. The camera measures motion once to blur the wheels and line up details from the previous frame. It saves each new picture for the next frame as it sends it to the screen.

We timed [five full laps](chase-lighting.csv) in offscreen Chrome on one M4 Mac with the 60 fps limit on. An automatic driver started last in a field of eight. For the first four laps, we used some driving aids and hid the racing line. For the last lap, we turned on full driving aids and the racing line.

| Course | Laps | Average fps | Fewest frames in one second | Longest gap between frames |
|---|---:|---:|---:|---:|
| S-25, storm | 2 | 60.00 | 59 | 23.77 ms |
| M-204, sunset | 2 | 60.00 | 58 | 40.83 ms |
| S-25, storm with full aids | 1 | 60.00 | 58 | 29.47 ms |

The game drew all 20,935 frames at 1396 × 908 and enlarged them to 2572 × 1673. At 60 Hz, a screen refreshes every 16.67 ms. Four gaps lasted longer than 25 ms. We measured when Chrome sent frames to macOS. The test can’t tell us exactly when you saw each one.

<details>
<summary>Earlier test with the frame limit off</summary>

In the [earlier release](https://github.com/cameronspears/rubber-band-gp/tree/a3e8fd3), we borrowed [NVIDIA’s idea of varying detail across the view](https://developer.nvidia.com/vrworks/graphics/variablerateshading). The camera drew the background at half the width and height of the road. It applied rain and lighting before enlarging the picture.

We ran three laps of S-25 at night in a storm with eight cars. We turned off the frame limit in Chrome on one Mac to measure how fast the game could draw. Your screen may show fewer frames.

| Chase camera | Time between completed frames | Frames per second |
|---|---:|---:|
| [Previous release](https://github.com/cameronspears/rubber-band-gp/tree/e4bfbec) | 14.98 ms | 66.75 |
| Updated effects | 11.56 ms | 86.43 |
| Updated effects, scenery and car detail | 10.85 ms | 92.08 |

We split the lap into 72 stretches and rotated the three versions so each drew every stretch once. We skipped the first three frames of each stretch and timed the rest on the graphics chip. The game drew the road at 1176 × 668 and sent a 2205 × 1254 picture to the browser. [See the timings for each stretch](chase.csv).

</details>

#### Tire spray on iPhone

Eight cars can throw up hundreds of overlapping clouds of spray. We borrowed [a technique from NVIDIA](https://developer.nvidia.com/gpugems/gpugems3/part-iv-image-effects/chapter-23-high-speed-screen-particles). On iPhones with a 3× display, the game draws the mist in a separate image at the same size as the road. At the highest setting in our test, this cut the number of pixels in the spray layer by 55%. The camera blends the mist into the enlarged picture. It checks how far away each car is so you can still see it when spray rises behind it.

![A green race car follows a rival through spray on S-25 at night.](iphone-storm.webp)

We captured this picture in Chrome on a Mac using the phone layout. We measured the frame rate on an iPhone 18 Pro Max.

We ran the same eight-car race twice on S-25 at night in a storm. An automatic driver raced for 25 seconds from the green light with the camera in **Chase**. Both versions had the sharper camera and shadows that follow the group of cars. The release also prepares the high-speed effects before the race starts.

| Measure | Earlier prototype | Release |
|---|---:|---:|
| Average frames per second | 59.0 | 60.0 |
| Frames at the highest scene resolution | 62% | 100% |
| Average scene pixels per frame | 344,000 | 461,163 |
| Gaps over 20 ms between frames | 24 | 8 |
| Longest gap | 28 ms | 28 ms |

The game drew the road and cars at up to 1041 × 443 pixels before enlarging the image to 1554 × 661. We timed the browser’s requests for frames. The release averaged 60 fps in [each five-second stretch](iphone-storm.csv). Its longest gap came 1.3 seconds after the start. The prototype ran first. One pair of runs can’t tell us whether running second helped, how much each change contributed or how a full race would go.

#### Seeing past the halo

Hold a finger in front of a distant object. Keep looking at the object. Close one eye, then switch which eye is open. Each eye sees past a different side of your finger.

A single cockpit camera can’t see around the post the way two eyes can. We borrowed the idea of a transparent post from [iRacing’s Mercedes W12](https://s100.iracing.com/wp-content/uploads/2023/10/UM-Mercedes-AMG-F1-W12-E-Performance-V2.pdf#page=10). In Visor, the [center post](../lib/cockpit.js) fades most at eye level. You can still see the team colors where it meets the arch and the nose. The post casts a shadow on the wheel and stays solid in Chase and replays.

We lined up a rival’s rear light behind the post on the M-204 grid in a storm. We kept the camera still and took three pictures in each graphics mode. We used the picture with the post hidden to locate the red pixels in the light. Then we checked the same pixels with the [solid post](halo-solid.webp) and the [faded post](halo-faded.webp).

**Red pixels visible in the rear light**

| Graphics mode | Post hidden | Solid post | Faded post |
|---|---:|---:|---:|
| WebGL | 48 | 0 | 41 |
| WebGPU | 56 | 0 | 55 |

[Check the pixel counts](halo.csv). We sampled an area 18 pixels wide and 15 tall in each uncompressed 1440 × 810 picture. A pixel counted as red if its red value exceeded both green and blue by more than 50 on a scale of 0 to 255. The linked pictures show the WebGPU test.

#### How the driver steers

You can turn the wheel half a turn either way. The steering wheel and front tires now turn together. Near the center, turning the wheel 10.5° turns the tires about 1°. At full lock, the wheel turns 180° and the tires turn about 22°.

![Overhead view of the driver in a blue suit turning the wheel to the right.](driver-motion.jpg)

The game starts with the [seated driver](../parts/seated-driver/Driver.glb). Each palm stays on its grip. The game [works out where the elbow goes](../lib/racer.js) from the position of the palm and shoulder. In a tight turn, one elbow rises so that arm can cross over the other.

We measured the angle between each forearm and hand in [194 steering poses](steering.csv). With the wheel straight, the first version bent the left wrist 30.4° and the right 28.1°. Both now stay within 0.01° of straight, even under braking. The measurements track the joints inside the gloves.

We used [Artec’s hand scan](https://www.artec3d.com/3d-models/hand) to shape the gloves. When the index finger pulls a paddle, the other fingers tighten their grip. Run [the grip test](../tools/hand-bench.mjs) with `node tools/hand-bench.mjs` to check both hands in 107 poses, including shifts and turns under braking.

The fingers pull the paddle 5 mm. The switch closes 25 milliseconds into the pull. The gearbox can delay a downshift to protect the engine. Run `node tools/gearbox-bench.mjs` to check the timing.

Press **[** to move brake pressure toward the rear or **]** to move it forward. Watch the left thumb turn the control marked BAL. Each click moves one percentage point of the braking force between axles, up to four either way. Tire grip limits the actual change. MAP and DIF are for show.

### Driving aids

Pick **Beginner** or **Experienced** on the track screen. To switch during a race, pause and change **Driving aids**.

- **Beginner** helps you hold a turn. Brake when the arrows turn red and keep the brake down as you turn. If you started too fast for the corner, the car eases the brakes as you approach the target speed. Below 54 km/h you have full control again. If you turn as far as you can and still drift wide, the car cuts power and brakes lightly.
- **Experienced** lets you slide. Squeeze the trigger or pedal as you straighten the wheel. If the rear tires spin, ease off the gas. If the back swings left, steer left. Holding the gas down can spin the car all the way around. Keys and touch buttons give you full traction control because you can't press them halfway.
- **Both** soften small steering movements on fast straights. Hold a key or an arrow for a tighter turn. Press the opposite direction to straighten the wheels quickly.

When you're braking behind a slower car, the brake assist keeps more of the pressure you apply. You still choose when to brake.

#### How quickly the car responds

The [handling test](../tools/handling-bench.mjs) starts at 80 km/h in Experienced. It holds the brake for a quarter of a second, then switches to full gas. The car starts accelerating after 25 ms, down from 112.5 ms. If the driver keeps braking instead, the car slows to walking speed in the same 12.48 m as before.

Tap the brake to inch away from a wall. Hold it to keep reversing, then release it to stop. The test car backs up 23 cm after a 175 ms tap on flat pavement. On a hill, holding both pedals keeps it still.

Run `node tools/handling-bench.mjs` to repeat the tests. The output calls Beginner `full` and Experienced `some`.

#### Earlier driving tests

The tests below cover older versions of the car. Some include a third setting, **Off**. If you saved that setting, the game now starts in **Experienced**.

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

### How the V10 changes as you rev

Hold the throttle through lights out. You can hear the engine slow as the clutch starts to turn the wheels. Once the clutch grips, rear wheel speed and the gear ratio set the revs. If the rear tires spin, you'll hear the revs climb before the car picks up speed. The rev counter, engine note and controller vibration all follow the same crankshaft speed.

On an upshift, the ignition cuts briefly. The pistons keep moving, so you still hear a low rumble through the chassis as the exhaust note breaks.

We split [seven real V10 recordings](../audio/README.md) into 1,694 cycles, two turns of the crankshaft each. As the revs change, the game lines up the exhaust pulses across recordings. The [engine model](https://core.ac.uk/download/53578982.pdf) adds the intake, pipes and vibration through the chassis. Lift after a long straight and you'll hear more exhaust pops than after a quick tap on the throttle.

Each team has its own mix of recordings. The car beside you stays audible as the chase camera pulls back. In replay, the sound takes time to reach the camera, so the engine note drops as the car goes by. Switch cameras and you'll still hear sounds that were already on their way. Rewinding clears echoes from later in the race.

At 12,500 rpm, each bank of five cylinders fires about 521 times per second. Listen for that note and the one an octave above it, where you hear both banks together. Run `node tools/sound-bench.mjs` to check the pitch, volume and echoes.

The game checks what's under each tire. Put your left wheels on a curb and you'll hear the rumble on the left. Steel sends back more treble than a tire wall. The game estimates how much each surface absorbs and calculates how far the sound travels from the car to the wall and back to the camera.

For a flat wall, [imagine a second car behind it](https://research.cs.aalto.fi/acoustics/virtual-acoustics/research/room-acoustics-modeling/69-geometrical-acoustics.html), as far behind the wall as your car is in front. In the test, the wall is 8 m to your right. The camera sits 10 m behind the engine and 2 m higher. The reflected sound travels 8.78 m farther than the direct sound. At 343 m/s, that puts the echo 25.58 ms after the direct sound. The game delivers it after 25.59 ms.

### Earlier sound tests

These measurements come from earlier versions of the game. The tests below cover the V8, the Lexus LFA and several early V10 mixes. For the current mix, run `node tools/sound-bench.mjs`.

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

**How we used to tell rivals apart.** We tried four variations on the LFA. Changing the pitch made some teams sound a gear higher than others at the same speed. We kept the differences in exhaust tone and dropped the pitch changes.

| Trait | Pitch | Share above 1.5 kHz | Centroid |
|---|---|---|---|
| Stock | 100% | 5.8% | 989 Hz |
| Rasp | 97% | 9.1% | 1,112 Hz |
| Blap | 94% | 5.0% | 825 Hz |
| Oomph | 90% | 4.0% | 615 Hz |

We compared all 28 pairs of the eight cars in that test. The median difference was 8.7 dB across third-octave bands, up from 4.1 dB when they all ran the same LFA. The version we called Blap produced 56 spikes in 1.2 seconds after the driver lifted. The others produced at most one.

#### Sound that tells you things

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

#### Revs you feel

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

#### How distance changes the sound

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

#### Impacts, shifts and starts

The loud moments used to have nowhere to go. Everything passed through one soft clip that capped the game at −8.9 dB, so a crash, a gearshift bark or a car screaming past was squashed into the same level as the engine. Now the master's ceiling is −1 dB, the true-peak limit of the loudness standard the game already follows (ASWG-R001), and the engine keeps its own clipping in its pipes. The hit itself skips both, and comes in after the raw squash, so it lands clean.

A hit is built from what a real one is made of, as [Codemasters](https://the-race.com/gaming/f1-24-how-sounds-are-recorded) records carbon fibre crushed against Armco for its F1 games and [BOOM's ROAD RAGE](https://www.podcastvideos.com/boom-library-road-rage-essential-vehicle-crash-sound-effects-for-film-and-games/) splits crashes into layers: the crunch of carbon breaking (a few big breaks inside one solid crunch; a thinning crackle of tiny fractures was tried and sounded like frying fat), the dull thump of the car's mass, a short bark from the steel barrier, shards skittering away and the grind of sliding along the wall. The hit also goes to the place, as the engine does: it bounces back off the stands, trees and hills, so it sits out at the car instead of at your ear. Game engines place a sound by how much of it is dry and how much comes back from the room ([Wwise](https://audiokinetic.com/a-wwise-approach-to-spatial-audio-part-1), [Unreal](https://dev.epicgames.com/documentation/en-us/unreal-engine/sound-attenuation-in-unreal-engine)); the hit used to be all dry. Now it stands out 10.9 dB over the car instead of 15.3, and rings on 1.6 s in the desert, 1.7 s at a typical track and 2.1 s in the mountains, where it used to stop at 0.8 s everywhere. A harder hit is longer and fuller, not only louder: a 5 m/s tap is a knock, a 25 m/s crash rings on for over a second. The old hit was mostly a sinking sine: 86% of it sat below 150 Hz and a quarter to two-fifths of it was pure tone, a kick drum more than a crash. Now about two-fifths is below 150 Hz, a third sits in the crunch's 150 Hz to 1 kHz, about 2% is above 4 kHz (no sizzle), and about a tenth is tone. In a crash everything else drops up to 10 dB and dulls to about 500 Hz, with a faint ring, then comes back over about a second. It's the stunned beat racing films use (*Rush*, *Ford v Ferrari*), and the idea behind DICE's HDR audio in Battlefield: for a moment the loudest, most important sound gets the room to itself.

Your own car sounds different from each camera, as Gran Turismo 7 and Forza remix by view. Onboard you hear the airbox over your head and the gearbox under you, with the dull front side of the exhaust. From outside, the pipes point at you from behind and sound brighter, and the gearbox fades with distance faster than the exhaust does. Racing slicks scrub before they squeal: a rough, rubbery tearing that comes in a third of the way to a squeal, so the first hint of a slide is felt as grit.

**Your car is raw; the rest sits where it's set.** The raw sound (after Battlefield's War Tapes: squashed and driven into lopsided clipping, like a camera on the pit wall) used to run on the whole master. Every time your engine dipped (a lift, a shift, a quieter view) the squash eased off and lifted everything else with it, so wind, rivals, whooshes and the place kept coming back up, and turning them down barely worked: a 5 dB cut to the rivals measured 1.6 dB. Now only your engine is squashed and driven (2.5:1, driven 5x), and everything else is laid under it at fixed levels; the master only has a ceiling for peaks. The same 5 dB cut now measures 5.0 dB. Rival traits are trimmed so each sounds different, not louder (loudest to quietest 2.6 dB; 6.4 dB untrimmed). With nothing lifting it, the tail after a rev is shorter (390 ms typical). Harder squash on the car (5:1 and up) was tried and dropped: it flattened the speed you hear. The rest of the rawness is in your engine: harder clipping (`RASPY`; raw noise on every pulse was tried and hissed like wind on the throttle), then a speaker's roll-off at 3.5 kHz (`CAB`), as a guitar cab tames a distorted amp, so it crunches without fizz.

**Exhaust pops.** We used to build each pop from three short pulses, followed by the sound of the pipe ringing. The current mix uses [recorded exhaust bursts](../audio/README.md#recordings).

**The place answers.** Engines used to sound in a void outdoors: when one stopped, all trace of it was gone in 190 ms. Now stands, trees and hills 15 to 65 m away send it back 90 to 380 ms later, dulled by the air and thinned of bass (distance implied by cutting highs and lows, after [BOOM Library's outdoor reverbs](https://www.audiokinetic.com/outdoor-impulse-responses-boom-library)), alternating sides, and feed a dark tail of about 2 s. How much comes back follows what's actually there: every few frames the game looks for stands, buildings and walls 15 to 70 m away on each side (more the taller, longer and nearer they are; trees a little), plus each setting's own terrain that isn't built as a solid (rock faces in the mountains, nothing in the desert), as hills shape outdoor sound first in [Hitman 2's reverb](https://www.intel.com/content/www/us/en/developer/articles/case-study/hitman-2-enhancing-reverb-on-modern-cpus.html). After a rev the place sounds on (to 30 dB down) for 200 ms in the open, 780 ms in a typical spot and 970 ms walled in by stands or rock; it was 690 ms everywhere. Measured around five real laps (median of the two sides): desert 0.22, parkland 0.31, forest 0.45, coast 0.51, alpine 0.70, so a desert's far echoes come back 7 dB quieter than before and a mountain valley's 3 dB louder. A longer tail (950 ms typical) was tried and was too wet. It's the open-air version of what Forza does with traced reflections and convolution; walls, decks and tunnels still add their own echoes and a longer tail on top.

**Revving on the grid revs like an engine.** In the automatic and paddle gearboxes the revs used to jump straight to the pedal (capped at 10,000) and drop just as fast. Now the engine revs free in neutral on the clutch car's own torque and drag, on a heavier flywheel: idle to 12,500 in 0.42 s (the LFA takes 0.6 s, as Lexus quotes), back to idle over 1.5 s, and held flat it sits on the limiter. The clutch car keeps its own, faster physics.

**Wind stays where it was.** It was turned down three times (to 10 dB under the engine at 300 km/h) while chasing a "wind on the throttle" that turned out to be raw noise on each engine pulse. With that gone, the wind came back, then settled 6 dB under its old level by ear: under the engine at 300 km/h, and 1.9 dB louder from 150 to 300 km/h. The place's own wind (gusts in the country and desert ambience) is 6 dB down too, and the city's random car horns are gone: they grated.

**Air rushes past what you pass.** The game hands the sound the eight nearest posts, trunks, signs and people within 30 m of the camera; each throws a burst of air that swells as it nears, sits on its side and drops in pitch as it goes, the onboard "zoom, zoom, zoom" past a row of trees. At 300 km/h past a post every 20 m, the air on that side swells 3.0 dB at each post, a hint rather than a gust: the whooshes were cut twice by ear, now about 16 dB under where they started.

**The start.** Early automatics fell to 4,000 rpm at lights out, so the whole grid went quiet at once. We tried holding the revs up until road speed caught up. The car kept revving even when you let go of the throttle. We now calculate how much torque reaches the flywheel as the clutch engages.

We recorded the following results with the earlier V10 mix and the launch system that held the revs up.

| Measure | Before | After |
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
- **Gravel drag.** Wheel load, speed, water and the grooves left by earlier cars affect how quickly the car slows.

Measured by firing the car off the road at 216 km/h, 25° out, from every other sample on both sides, with no aids, and counting how often it escapes the circuit:

| Track | Before | Now |
|---|---|---|
| l-110 (alpine) | 5.2% | 1.8% |
| s-572 (alpine) | 3.1% | 0.7% |
| m-55 (city) | 0.3% | 0.2% |

The escapes left are mostly where two parts of the lap sit close on a steep hillside.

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

The circuit sits on a level shelf 30 m either side of the road, which eases into the natural hillside by 118 m out. The start straight goes where the road is level, as real grids are: grids steeper than 3% fell from 93 to 17 of 180 drops. Everything beside the track stands on the ground where it's put: barriers, stands, trees, fans, towns, fields draped over the slopes in 14 m squares. A lake lies level in the lowest ground it covers, and at the coast the land comes down to the sea. As the circuit appears, the band's hill eases into the graded one.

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

### Where the grass meets the road

From a low camera angle, a dark gap made the road look like it was floating. A strip of soil hid the daylight underneath, so the old test passed even when the grass sat 8 cm below the tarmac.

The grass, run-off and pit lane now share their edges with the track. Each kerb rises in the middle and slopes down on both sides. Beyond the kerb, the grass follows the hillside. Bridges keep their clearance.

[The edge test](../tools/edge-bench.mjs) checks both ends of each join. Across five circuits, all 10,598 joins failed before the fix and none failed after it. To repeat the check, [start the game locally](../README.md#play-it) and run this command in a second terminal.

```bash
node tools/edge-bench.mjs http://localhost:8000 s-1990 s-25 m-204 s-572 l-77
```

On the M-204 track, Chrome could show the road before it drew the kerbs. The game now prepares the kerbs alongside the asphalt and lane markings. For this test, we put a purple strip under a kerb and checked the view when the game opened the track menu.

| Before | After |
| --- | --- |
| ![The purple strip is visible where the kerb should be.](kerb-before.webp) | ![The striped kerb covers the purple strip.](kerb-after.webp) |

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

## The car and the places

### The car model

The car is built in code from the 2024 FIA Technical Regulations, not downloaded. It has a 3.6 m wheelbase, is 2.0 m wide and 0.95 m tall, and runs 18-inch wheels on 720 mm tyres (305 mm wide at the front, 405 mm at the rear). It has a four-element front wing, halo, sidepods with cooling louvres, floor, diffuser, a rear wing with DRS flap, actuator pod and beam wing, rear brake ducts with their winglets, and working suspension. The details you stare at from the chase camera are there too: mirrors with real glass that shows the sky, on stalks with a vane; the T-camera and antenna on the airbox; padded headrest wings; and a real F1 helmet's shape (a modelled 2024 lid, credited below, simplified to 6,300 triangles), painted by the game in the team's colours: candy metallic under clearcoat, and covered as real lids are: the team's sponsors across the visor strip, crown top, brow, both cheeks, chin and back, the maker's oval, race numbers on the cheeks and back, a flag and the FIA hologram, over halftone fades, gold pinstripes and hatching, a smoked visor (an iridium mirror on some drivers) with a sponsor strip across its top, chrome pivot knobs, a clear chin guard and crown vents, and the rear spoiler. Hand-built shells, traced from photos, still read as a ball or a pod. The driver's head leans out in corners, nods under braking and turns where the wheel points. The rain light and the LED strips on the rear-wing endplates flash under heavy braking, as they do when a real car harvests energy. The tyres follow rFactor 2's tyre shader: rubber is a charcoal grey (sRGB 53), not black, which in warm light had read as brown. The tread is matte where it meets the road and darker at the shoulders, with only a trace of scuffing and shed rubber: more read as gunk from the chase camera. The sidewall is satin, lettered in the compound's colour as Pirelli marks it: yellow for the medium slick, green for intermediates, blue for full wets. Intermediates and wets carry their grooves.

**The suspension works.** Each corner is laid out like a 2024 car's, with the six members the rules allow ([Autosport](https://www.autosport.com/f1/news/how-does-a-formula-1-car-work-wings-diffusers-and-more-explained-4982275/4982275/)): upper and lower wishbones, a pushrod at the front and a pullrod at the rear (as Ferrari and Alpine ran them, per [Motorsport.com](https://www.motorsport.com/f1/news/f1-what-is-difference-pushrod-pullrod-suspension/10579614/)), a track rod that steers, a toe link, and the rear driveshafts. Every member is a slim carbon aerofoil, chord along the airflow, not a round stick. Inside each wheel sits a carbon brake drum, and the front ones carry an intake scoop. The rear brake-duct fences and their winglets now ride on the wheel, as on the real car. The wheels stay on the road while the body dives, squats and rolls on its springs above them. The arms are one skinned mesh: inboard ends ride the chassis and outboard ends ride the wheel, the same way [Unreal's double-wishbone rig](https://dev.epicgames.com/documentation/unreal-engine/how-to-build-a-double-wishbone-suspension-vehicle-in-unreal-engine) ties the arm tips to the wheel.

Before, the whole car tipped as one piece. Under hard braking the front wheels sank 145 mm into the road and the rears floated 128 mm above it. Now all four stay on the road (0 mm in both braking and cornering). The body still dips 1 degree per g so you can see a car brake, capped at 1 degree, since past that the front wing would touch the tarmac. Real cars run 30 to 35 mm of front ride height ([F1 Chronicle](https://f1chronicle.com/formula-1-car-ride-height)) and pitch about a quarter of that. Cost per car: 1 more draw call (27 to 28) and 4% more triangles.

Measured against those rule-book sizes (length, width, height, wheelbase, wheel size, both tyre widths), the old downloaded kit car was off by 55% on average: its wheels were 83% too big and it stood 70% too tall. The built car is off by 0.1%. It draws in the same time (3.5 ms a frame at 1280 × 720 on Apple M4, against 3.6 ms) and saves a 223 KB model download plus the loader script.

### The liveries

All eight cars on the grid have different paint designs, race numbers and title sponsors. There are 14 liveries in all. Your band’s color determines your car’s livery. Your rivals’ colors vary by circuit and stay the same when you restart.

![The 14 liveries seen from the front left, from the red and cream Octanis to the orange and plum Helix](grid-liveries.jpg)

In Chase, look for three yellow slashes on car 38, black checks on car 8 and turquoise rings on car 64. In Visor, the mirrors carry your team’s colors and the sponsor’s name sits above you on the halo.

[WebGPU](../lib/native-car.js) and [WebGL](../index.html) share the paint designs and the [decal sheet](../textures/livery.webp). The rear wing curves away from the camera. To keep the lettering upright, the game fits it separately to the top and back of the wing.

<details>
<summary>Earlier designs and test results</summary>

![Rival teams on the grid, each with its own design, patterns, partner logos and race number](liveries.jpg)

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

</details>

### Where to brake

The game plans a dry lap before it places the braking boards. It looks for corners where the car slows by at least 12 m/s. It tries to place a 100 m board for each stop before adding the 50 m and 150 m boards. On bridges and in tunnels the boards sit above the road on brackets.

Where the car runs wide on exit, the kerb follows it. A strip of flat pavement fills the space between kerbs. The heaviest tire marks follow the line under braking.

Run [the trackside check](../tools/trackside-bench.mjs) with `node tools/trackside-bench.mjs`. It covers the 12 featured circuits and the first 15 rubber band drops at each of three sizes. On those 57 laps, the car lost more than 24 m/s in 200 m at 265 points. Each point fell within 60 m of a planned braking zone. The check can’t tell you whether a driver can see every braking board.

### Where the pit crew stand

On sloping tracks, mechanics used to stand on the ground under the asphalt. At Monteverde Ring, one mechanic sank 53 cm into the pit lane. The game now puts each mechanic's feet on the pavement, even on a slope.

We checked [430 positions on 12 pit lanes](pit-positions.csv). All 430 were more than 2 cm below the pavement before the fix. All 430 now fall within 1 mm of it. The [edge check](../tools/edge-bench.mjs) flags gaps over 2 cm.

### Six settings, two of them street circuits

![The chase camera in each setting: parkland, pine forest, desert, a Mediterranean ocean town, a city street circuit, an alpine valley, the tunnel, and the ocean town from above](venues.jpg)

Every circuit is built in one of six settings, each made from what famous circuits of that kind have in common (researched from FIA safety standards, circuit guides and broadcast footage). The band's code picks it, so a shared link always gets the same one.

- **Parkland:** a patchwork of farms and hedgerows, a lake in the infield, a Ferris wheel by the main straight.
- **Forest:** pines from 45 m off the tarmac right up to the fences, and forested hills.
- **Desert:** a watered green verge, then sand and wind ripples, palms, scrub, low dunes and a viewing tower.
- **Ocean town (street circuit):** painted houses with shutters, balconies and tiled roofs line the road and fill a bay, as at Monaco or Menton: the hills close round it in headlands 300 to 440 m high, the town climbs the lower slopes and two ravines, and above it the hills stay wild, scrub and umbrella pines. The sea comes to within 70 m of the track. The harbour is laid out like Port Hercule's: a stone quay along the town front, a breakwater with rock armour and a green and a red harbour light at the entrance, pontoons with yachts moored stern-to (some sailing yachts, a few tenders crossing), mid-size yachts along the moles, and superyachts of 40 to 110 m backed onto the breakwater. Most hulls are white, some navy or grey, always with white decks. The boats are as mixed as a real Riviera marina's: open day boats, flybridges, sport yachts, sailing yachts with their masts, classic, sleek and explorer superyachts on the outer quay, and the fishermen's painted pointus in the old corner. The yachts have shaped hulls with a rising deck line, a raked bow and a dark band of hull windows, decks that step back to open aft decks (glass doors in the shade, a bulwark round them), a teak swim platform at the stern, and a radar arch, a tender-garage door and a flag on the big ones. A few more ride at anchor offshore, bows into the sea breeze. The water mirrors the hulls, quays, houses and hills through small moving ripples, deep Mediterranean blue going turquoise near the shore, stiller inside the harbour, with glassy patches. Past the breakwater a 50 to 60 m limestone headland carries an old town with a palace and a domed cathedral, as Monaco's Rock does, and a campanile with a tiled roof stands in the lower town. The houses wear louvred shutters, mostly forest green, and a quarter of them are shut. Replays add a long-lens shot from across the harbour, and the corners get up to six grandstands instead of three.
- **City (street circuit):** stone and brick blocks with shop fronts, signs and awnings, plane trees and lamp posts along the pavement, side streets, a downtown of glass and stone towers, and solid blocks out to the horizon.
- **Alpine** tracks run past chalets and conifers. Cable cars cross [Monteverde Ring](https://cameronspears.com/rubber-band-gp/?visor#l-14813). Look for a clock tower at [Redmere](https://cameronspears.com/rubber-band-gp/?visor#l-18667). Each circuit has its own skyline. The game sets the height of each pass and the slope on either side of each peak before it adds gullies and snow.

[The landmark materials](../tools/bake-landmarks.mjs) and [trackside surfaces](../tools/bake-edges.mjs) use two sheets of textures. Run each script with Node and `cwebp` installed to rebuild the sheets.

**Painted run-off.** Parkland and desert circuits use blue and red bands inspired by [Paul Ricard](https://en.wikipedia.org/wiki/Circuit_Paul_Ricard). The red paint slows the car more than the blue. Gravel can follow the paint. For each stretch of run-off, the game tries seven layouts. It varies how quickly the bed widens and narrows and how far a car travels before reaching gravel.

The game projects eight ways a car can leave the road. It favors layouts with fewer hits and lower speeds into the barrier. It counts a slide that runs past the end of the test against the layout. The ground and the final walls can still change the result.

Street circuits run between 1 m walls with the FIA's 6 m debris fence on top (homologated for 2025), fans along the pavement behind them, and no gravel. They're the city's own roads closed for the weekend, as at Monaco, Baku or Singapore: side streets with pavements, lane lines and traffic lights run off the circuit and stop at its barrier, and the circuit keeps the public road's worn centre line and zebra crossings. Every setting gets sponsor footbridges over the fastest straights, grandstands round the outside of the biggest braking zones, TV camera towers and a big screen showing the circuit map.

**The tunnel.** Ocean town, City and Alpine circuits get a tunnel of up to 360 m on a flat, gentle bend, no longer than Monaco's (about 360 m, measured on OpenStreetMap): cream tiled walls with a dark band, a two-rail steel barrier with sponsor banners, two rows of cool-white LED lamps on cable trays where the walls meet the roof, pairs of jet fans under the roof about every 100 m, green exit signs every 25 m and an SOS station every 150 m (the spacing the EU's tunnel directive sets), and in the ocean town the outside of the bend opens to daylight through a row of piers. Each mouth has a concrete portal. Buildings sit on top in town, rock in the mountains. The box casts the sun's shadow like any building, and inside a lighting mask shuts out sun and sky, so everything is lit by the lamps alone. The two dozen lamps nearest the car light as real lamps do, so light pools under each one and bands of light sweep over the car; the rest are an even fill. The camera's exposure opens up 1.6 stops over about a second in the tunnel and closes down faster at the exit, so the way out blazes white for a moment, as on a Monaco onboard. The engine sound booms: the roof answers like a deck overhead, the reverb tail runs about 4.9 s instead of under 1 (measured offline; it was 1.8 s), longer but no louder, as tiled tunnels ring for 5 to 10 s, and the jet fans roar overhead with their 200 Hz blade tone, a pair beating slowly.

**The place sounds like itself.** Under the engine each setting has its own soundscape: surf swelling every 7 s and gulls by the sea, traffic rumble and a far-off horn in the city, wind and birdsong in the country, cowbells in the mountains, desert wind. It starts as the circuit is revealed, sits 15 to 26 dB under a flat-out engine, and the tunnel shuts it out.

**Balconies and windows.** On [Monteverde Park](https://cameronspears.com/rubber-band-gp/?visor#l-21200), sliding doors meet the balcony floor. Some blinds sit halfway down. Others are wide open. As you pass, the door frames move across your view of the rooms behind them.

The game spaces floors and windows in meters. On houses and city blocks, the windows come from a scanned Poly Haven facade. The game removes the original shading so the sun can cast shadows under the sills and lintels. It uses [interior mapping](https://www.gamedeveloper.com/programming/interior-mapping-rendering-real-rooms-without-geometry) to show furniture, curtains, and lights behind the glass. On office towers, slight differences in the angle of each pane break up the reflection of the sky.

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

The game [builds the road as the band falls](#building-the-circuit-during-the-drop). WebGPU can keep preparing the scenery after the road appears. The browser decodes sheets of tree images in the background. The game sends one sheet to the GPU per frame. Only the setting you're in downloads its trees and building fronts: a desert circuit fetches 11.7 MB of textures instead of all 27.9 MB, a forest one 18.5 MB. Measured on l-993 in Chrome on an M4, the longest frame from pressing Drop to the finished circuit went from 3.1 s to 0.33 s on the first circuit of a visit, and from 1.9 s to 0.4 s on the next. The lighting calculation takes the same time per frame as before.

Still off: the city circuit reads about 0.3 stops too dark on its open road and walls, and single points can be off by up to half a stop, because 96 directions sometimes miss a small, bright, sunlit patch.

### Light that behaves like light

Four gaps between the game's light and real light, each closed by doing the physics rather than tuning the look.

- **The cars reflect the world.** Paint, carbon, rims and visors are curved mirrors. They used to reflect a sky baked once over a flat grey disc, so a car on the grid showed no road, barrier, grandstand or bridge in its bodywork. Now a 360° photo is taken from your car while you race, the way Forza Motorsport's cars reflect their surroundings: two of its six sides a frame, so all of it 20 times a second at 60 fps, blurred for each roughness and handed to every car. The floor and the undersides now reflect the shaded road beneath them and sit dark, instead of glowing with a grey that wasn't there. Phones keep the baked sky.
- **Concrete takes shadows.** Bridge pillars, decks, parapets, abutments, walls, barriers and boards had sun shadows switched off: they are two-sided, and two-sided surfaces shaded themselves in stripes. So a pillar standing in its bridge's shade glowed as if in full sun. The cause was three.js nudging each surface out of its own shadow along its stored normal, which for a face lit from behind is away from the sun. The nudge now always goes towards the sun, and every one of those surfaces takes shadows again.
- **Shadow edges are as soft as the sun makes them.** The sun is a disc 0.53° across, so an edge blurs by about 1 cm for every metre between the caster and the ground ([Fernando 2005](https://developer.download.nvidia.com/shaderlibrary/docs/shadow_PCSS.pdf)). three.js blurred every edge by the same 2 texels, about 15 cm round the car. Now each pixel finds how far above it the thing shading it is, and blurs by that much, down to three quarters of a texel: crisp where a tyre meets the road, softer under a grandstand roof. The sun's shadow map is 4,096 texels across, 3.9 cm each over the 160 m round the car (it was 8 cm), and each tap blends the four texels round it, so an outline runs smooth instead of in 8 cm steps. Deep shade skips the filter. Shadows cost about 11 to 16% of a frame.
- **Hills cast shadows.** The land never went into the sun's shadow map, so the valley behind a hill was lit as if the hill weren't there. At dawn the sun is 4° up, where a 40 m hill throws a shadow 570 m long. Once per circuit and hour, the graphics card marches from every point of the land towards the sun and keeps how high the sun's ray has to climb to clear the hills, and how far off the hill that sets it is. Ground, trees and buildings all read it, with the soft edge the sun's disc gives at that distance (about 5 m from a ridge 500 m away).

![The grid under the bridge, before and after: pillars in the deck's shade are now as dark as the grass round them](pillar-shade.jpg)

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

![Before and after: the race start, then parkland, forest, alpine, desert and city at road height](before-after-env.jpg)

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

- **Run-off.** The game estimates approach speeds and traces eight ways a car might leave the road, including brake failure and a slide in the rain. The paths help set the depth of each trap. The game narrows the trap to clear nearby roads and bridge approaches. It checks the final barrier line again to place impact blocks. Some layouts leave too little room to stop. [FIA Appendix O](https://api.fia.com/system/files/documents/appendix_o_2025_published_23122025_0.pdf#page=21) informed the design. The game cannot certify a circuit.
- **A bug hid most traps.** Before placing a trap the game checks that no other part of the lap is in the way. On any slope it mistook the same road 20 m further on for another one, so traps survived only on dead-flat corners.
- **Kerbs follow the racing line.** The game fills gaps shorter than 22 m between strips on the same side.
- **A pit lane you can see.** The ground under the pits is levelled twice: once for the road, then again once the pits are placed. The second pass reused the first one's work, so wherever the land beside the pits wasn't flat (all 3 tracks checked) the hillside stood over the pit lane, up to 3 m on l-53, and you saw grass. It also hid the tunnel's level ground. The pit straight now has what Appendix O asks for: tarmac up to the pit wall, a debris fence on the wall, an entry lane that peels off the track over 100 m and an exit that rejoins it (each built only where it's clear of the rest of the lap), the 80 km/h limit lines, a box marked out in front of every garage, and tarmac grip in the lane (it drove like grass).
- **Marshals at their posts.** Each marshal post has three marshals in orange overalls beside the hut, who turn to follow you but never cheer, and the three 6 kg extinguishers Appendix H asks of every post. A recovery crane, boom stowed, waits behind the barrier before each of the six biggest stops.
- **A service road behind the barriers.** 3.5 m of asphalt behind the marshal posts and floodlights, the way in for marshals, rescue and recovery, on about 90% of the barrier length (0% before). It follows the ground: on hilly l-53, 0.3% of points sit off it (worst 54 cm) where the road at track height had 43% of the road more than 15 cm off. The cranes park on it; fans, their fence and the grandstands stand behind it. Not on street circuits or beside the garages.
- **No way off the circuit.** `node tools/escape-bench.mjs` launches a car off the road every 12 m, both sides, three ways, on every featured track, and counts the ones that get behind the barrier or drop more than 1 m. On the previous 11 featured tracks and l-75961, escapes fell from 1,240 on The esses and 141 on Rollercoaster to 0 across all 12. What was open: the stretch where a tyre wall ends and the boards begin (a gap as deep as the trap), the 4 m between a barrier's end and a bridge's parapet or a tunnel's wall, every underpass, the far side of the pit lane at its entry and exit, and barriers whose wall was measured from ground that had fallen away under them. As road builders do it, the approach barrier now joins the bridge rail and matches its height ([Caltrans on guardrail-to-bridge-rail transitions](https://dot.ca.gov/-/media/dot-media/programs/local-assistance/documents/hsip/2017/techbrief5.pdf)).
- **The land keeps to the road that was built.** The ground is graded again once the service road is placed. That second pass could turn road on the ground into a bridge (a trench under it, no parapet: 229 samples on The esses) or dig a neighbouring road's verge into a ditch. The service road now gives way wherever that would happen, and the pass is checked to leave every bridge, trap and verge as built (0 samples changed on all 12 tracks).
- **Retaining walls where no bank fits.** Two parts of the lap can stand too close for the height between them (30 m of climb, 70 m apart), and the grading left a grass step steeper than grass stands. Road builders slope where a slope fits and wall where it doesn't, and stand the wall on level ground ([TxDOT Geotechnical Manual, ch. 6](https://www.txdot.gov/manuals/brg/geo/chapter-6--retaining-walls/section-3--design-considerations.html)). So a concrete wall now runs along each such step, following the road it faces, with the ground behind it level to its top. Over 6 m it is built in tiers 3 m apart with grass terraces, and it dies into the slope over its last 8 m. Cliffs (`node tools/terrain-bench.mjs`): 111 to 6 on the five worst maps, 34 to 3 on the 42 hard ones, still 0 on the 106 clean ones. On the game's final ground, three of those maps have 124 steep squares, 119 of them now behind a wall.
- **Road on a low fill is road, not a bridge.** Any road more than 25 cm above the land used to be built as a deck with parapets, so nearly a quarter of the fast corners (the ones on 0.3 to 4 m of fill, 1.6 m at the middle) had concrete where a circuit has gravel. A circuit just widens the fill. Now only road 2 m or more above the land, or on a span, is a deck (`DECK`); below that it gets barriers, kerbs and run-off as on the flat. Corner length with the FIA's 30 m of run-off: 37% to 47%. Corners over 180 km/h with none: 54% to 45% (what is left is mostly road on real bridges and tall fills).
- **Approach walls.** Behind a bridge's abutment the road is still raised, and on a skew crossing the ground under its edge can lie below its slab: the deck hung there with no pier (12 samples on 7 of 7,500 maps). Bridges on such ground get approach retaining walls, so each edge now has a wall down to the ground for as long as there is air under it. Floating decks: 12 to 0, with no change to the land.
- **Retaining walls beside bridges** as well as between roads: where a hill stands up beside a deck, a wall holds it back.
- **Braking boards** show the distance in meters to the turn. The game leaves at least 40 m between boards. Every corner has its number on a board where it begins, every marshal post its number over its light panel, a "PIT" board stands 100 m before the pit entry and the pit lane's 80 km/h limit at its line. No FIA rule requiring braking boards turned up; light signals at every marshal post are required ([Appendix H](https://www.fia.com/system/files/documents/appendix_h_2026_published_23062026.pdf)).
- **Nothing grows or parks in the run-off.** The check that keeps trees off what is built looked 40 m from the road; traps reach 80 m, so trees stood in the far half of the deep ones (82 on m-24), and a pond or the car park could land in one. All three now keep off traps, barriers and the service road. `tools/escape-bench.mjs` counts trees in traps.
- **The service road ends properly.** At each end, a turning head and a shut boom gate, not a strip that stops.
- **Tunnels where a city builds over the road.** Circuits have tunnels on street courses: Monaco's runs along the waterfront under a hotel's deck, open to the sea between piers. Ours were on the longest flat run, open on the outside of the bend. Now: in an ocean town, the flat run nearest the water, open on the side that faces the sea; in a city, the one nearest the centre, closed both sides. Purpose-built venues still have none, as real ones don't.
- **Fast corners.** At all 12,235 points where the racing line reached the edge of a bend, there was a kerb on that side. [See how we checked](#where-to-brake).
- **Painted run-off meets the track.** A run-off began 1.5 m out from the road to leave room for a kerb, so wherever its side has no kerb (65% of the run-off's length on m-204: the outside of every way in), a strip of grass showed between the road and the red and blue paint. Asphalt run-off comes up to the track's edge, as at Paul Ricard and Yas Marina, so on the painted venues it now starts at the white line where there is no kerb. Gravel keeps its strip of grass, as gravel traps have.
- **No deck's edge hangs.** The pass that fits the trackside in can lengthen a bridge after it is built (over s-1990's pit lane, by 12 m): the extra length was a slab on nothing. Any raised road built as a block, with air under its edge, now gets a wall under that edge down to the ground, behind an abutment or not.
- **Kerb ends slope down to the track.** [The grass meets both sides of each corner](#where-the-grass-meets-the-road), including the last 4 m of each kerb.
- **The pit lane keeps its ground.** Where the land beside the pits is tight, the pass that fits everything in could give up the pit lane's level ground, and the hill lay over the lane (up to 4 m on The esses, 0.86 m on s-1990). The lane's ground is now kept, from two samples before it to two after; a run-off trap beside it narrows to fit, as traps do elsewhere, and the game uses the final width to place the gravel and barrier. The garages and the team trucks behind them get level ground too where there is room. `tools/escape-bench.mjs` measures the ground over the pit lane.
- **Fans on the second line of protection.** Banks of fans and corner grandstands stand 4 m further back, behind a 2 m spectator fence, leaving a buffer behind the debris fence for marshals and their vehicles.

| 33 open-ground circuits, 124 km | Before | Now |
|---|---|---|
| Corner length with at least the FIA's 30 m of run-off | 1% | 43% |
| Corner length with the run-off its speed needs | 0% | 19% |
| Average run-off depth (71.7 m needed) | 9.5 m | 36.0 m |
| Corner length over 180 km/h with no run-off at all | 99% | 45% |
| Kerb length on the outside of a corner's way in | 25% | 1% |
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
- **Spectators.** In this test, we cut each distant spectator from 348 triangles to 126. The [current crowd](#fans-who-watch-the-race) uses two triangles per distant spectator.

**Sharp on a Retina screen.** The finished image used to be 1.5x and the browser stretched it to the screen's 2x, which softened everything. Now the last pass draws every screen pixel itself and sharpens as it upscales, with the contrast-adaptive sharpening from AMD's FSR 1 (RCAS): fine detail gets crisper, strong edges are left alone so nothing rings. The temporal pass keeps its history at 1.5x, since at full size it cost 3.4 ms more. Measured detail at screen size (mean edge contrast): 2.1 to 2.5 times higher, for about 1 ms (city 9.1 ms, parkland 8.5, forest 9.1, with the scanned scenery).

Triangles per frame fell from 4.4 to 5.2 million to 0.4 to 2.2 million. Still not tested: phones, and long sessions on a warm Air.

### Timing the throw

The game starts loading the race when you grab the band. Once you let go, a [web worker](https://web.dev/learn/performance/web-worker-overview) sends the first eight steps of the fall to the screen while it works out the rest. Changing the size now reshapes the band without building a track you might never race.

We [replayed the same throws](throw-timings.csv) before and after these changes in Chrome on a Mac with the browser cache off. In nine pairs of throws, the median time from release to the track map fell from 5.15 to 2.69 seconds. In the two pairs where we started a standard race, the median time from release to lights out fell from 14.79 to 7.12 seconds. We kept the full countdown for drivers who use the clutch.

The first six pairs tested the faster drop. The last three also tested the change to band sizing. We measured the time the game spent handling each size change separately. We turned off web workers for both pairs marked “fallback”. These are local tests. A phone on a mobile connection may take longer.

### Building the circuit during the drop

The band sometimes stopped in midair when the game asked WebGPU to prepare the whole scene at once. It could also sit on the grass waiting for the last graphics program to finish.

The game now starts with the road and its painted lines. It prepares up to eight scene programs at a time and keeps the band moving between batches. The walls and roofs rise together once their programs are ready. [See the Castlebrook timings](launch.md#when-the-band-lands).

On phones, the game decodes the tree images in a separate worker. When a lake or parking lot extends the map, the game can reuse the ground heights along the road. [See the M-204 drop times](launch.md#while-the-band-settles).

#### Earlier tests with preset drops

These measurements describe an earlier version that could predict a drop before you touched the band.

| What we timed | Before | After |
|---|---|---|
| Band lying still to circuit on screen, M4 (`m-204`, `l-1`, `l-2829`; dropped 3 s after the start screen appears) | 0.3 s, 4.0 s, 10.7 s | 0 s, 0 s, 0.3 s |
| The same on a computer a quarter as fast (Chrome's 4x CPU slowdown; `m-204`, `l-2829`, `l-993`) | 4.3 s, 22.4 s, 5.1 s | 0 s, 3.2 s, 0 s |
| **New band**: the freeze on the click (average of 9 clicks before and 12 now, small to large bands) | 554 ms | 71 ms |
| Longest single step of a seaside circuit's build (`l-993`: the band stuttered as it fell) | 396 ms | 80 ms |
| Building a circuit, start to finish, in Chrome (12 circuits) | 18.9 s | 10.2 s |
| The same code without the scenery, in Node (12 circuits: drop, road, racing line, ground) | 16.3 s | 6.8 s |

- **Built while you choose.** The game starts simulating the fall as soon as the menu opens. If you pick a race straight away, you see the band fall while the simulation finishes.
- **The next band is dropped ahead.** New band used to simulate the drop on the click. Now the start screen drops the next random band in its idle moments, so the click only has to show it.
- **Time for each frame.** The game spends 4 to 12 ms at a time building the circuit during the fall. Once the band settles, it allows 14 ms per frame to finish the work.
- **The ground grader does less.** Shaping the ground was half the build. Each stretch of road now reads its own numbers once instead of once per square of ground, the bank's square root is taken only where it could change the answer, and it is worked out with a multiply and a square root instead of `Math.hypot`, which browsers run as a slow general routine (same digits). When the ground is graded again because a gravel trap or the service road had to give way, the first pass is kept and only the squares near what changed are redone.
- **The run-off room check looks once per trap.** It used to search 300 m around every metre of every gravel trap. Now it lists the other parts of the lap near a trap once and tests each metre against that list.
- **The seaside hills build four rows a step** instead of in one go.

**Every circuit is the same as before, bit for bit.** 789 drops (600 across all three sizes, plus the 189 hard cases in `tools/land/`) give the same road, racing line and ground grid, compared by fingerprint, and 12 circuits built in Chrome end with the same ground after the scenery's regrading. A band dropped ahead is identical to the same band opened from its link. `escape-bench` passed on all 11 tracks featured at the time, and `edge-bench` reports the same as before on the six of its twelve tracks compared side by side: the same edges, and the same open kerb edges it already reported before this work. That is a fault this work did not make or fix: 9 of the 12 tracks have 3 to 8 kerb edges with daylight under them, and `s-1990` also has ground through a strip in 24 places. (Both since fixed, under "Kerb ends slope down to the track" and "The pit lane keeps its ground": all twelve tracks are now clear.)

The benches that drop thousands of bands got faster with it: `terrain-bench` on 16 large drops went from 25 s to 10 s with the same output.

Not changed: the frame rate (the frame is 85% waiting on the graphics card, and that work was already tuned above), and the textures' upload to the graphics card, which still costs about 30 ms a texture, one a frame, on the start screen. Not measured: real phones.


### Where a frame goes, measured by frames shown

The frame bench's back-to-back timings read about half of what a frame costs when each one is shown, so the numbers here are frames shown with the screen's 60 Hz cap off (`FB_FLAGS="--disable-frame-rate-limit --disable-gpu-vsync"`), old and new builds taking turns in one Chrome. Chrome's own trace shows its GPU thread waiting on the card for over half of each frame: the card is the limit, and what it draws on screen is the cost. Culling scenery that was off screen took 22 to 45% of the triangles away and changed nothing.

- **The car's reflections were a quarter to a third of the frame.** They are a photo of the surroundings in six directions, two a frame. Now one a frame, and the one that looks down (it sees the road within a metre of the car) leaves the scenery out. Frames shown, full size, best of 3 rounds, on a Mac that another job was loading at the time: parkland 33.8 to 29.6 ms, seaside 59.6 to 51.6 ms, city 46.8 to 35.3 ms (12 to 25% less).
- **The resolution governor could not see late frames.** It took the median of 30 frame times, and on a 60 Hz screen a frame is shown on the next refresh or the one after: with one in five late the median still read 16.7 ms, so it held full size at 50 fps. It now takes the mean. In a model of a 60 Hz screen, a scene that costs 20 ms at full size went from 50 to 56 fps and one that costs 24 ms from 42 to 57 fps, at a lower render scale.
- **WebGPU reuses the same graphics programs for day, night, and rain.** The game updates the light and water for each frame. It prepares the track and cars while the band falls. [See the Night and Storm tests](launch.md#night-and-storm).
- **The earlier WebGL test compiled four shaders at a time.** Asking Chrome to prepare them all at once froze the start screen for 4.5 to 6.2 seconds. With batches of four, we measured pauses after startup. The longest lasted about half a second.

Not measured on an idle Mac, and not on a phone.

### Fans who watch the race

Watch the front row as the cars approach. Some fans raise phones or cameras. Others lean forward, wave, or hold up scarves. In the pits, mechanics listen to the radio, check a tablet, or watch the track.

Up close, the game draws each person in 3D, down to the fingers around a phone. Farther away, it picks one of eight views of a model. A mechanic on the radio used to switch to a tablet as you drove away. We checked 1,000 crew assignments in each graphics mode. In both, the number of mechanics who changed tasks with distance fell from 240 to zero.

We compared [178 pairs of views on 13 circuits](track-views.csv). The [photo check](../tools/photo-score.py) asks a model to choose between descriptions of a photo and a game screenshot. Its average score for the photo descriptions rose from 20.3 to 20.5 out of 100. It scored the new view higher in 95 pairs. This small change tells us little about what drivers notice at speed.

### Turn one in a storm

We grouped the cars’ shadows and skipped terrain outside the camera’s view. We kept all eight cars, rain, spray and reflections. In Chrome on an M4 Mac, we drove from 80 to 280 metres on S-25 three times per version with the frame limit off.

The median gap between browser updates fell from 9.7 to 9.0 ms. The slow frames got worse. The 95th percentile rose from 15.7 to 16.6 ms. We missed the 8.33 ms target for 120 fps on 1,120 of 2,017 frames, down from 1,353 of 2,073.

[Read the city measurements](city-frames.csv), [compare the earlier lighting test](turn-one.csv) or [inspect the test](../tools/storm-drive.mjs).

#### Phone lighting

On iPhone, the game starts with WebGL because [the band could freeze during the drop](launch.md#starting-on-iphone). Other phones try WebGPU for desktop lighting and use WebGL if the browser can’t start it. Phones draw fewer pixels and use smaller shadow maps.

In Chrome on a Mac, we compared desktop and simulated phone views at 844 × 390. We split each picture into 32 columns and 16 rows and compared the average brightness of matching blocks on a scale of 0 to 255. Across [eight pairs of shots](mobile-lighting.csv), the average absolute difference fell from 18.43 to 6.45.

Run [`node tools/storm-drive.mjs mobile`](../tools/storm-drive.mjs) to check WebGPU lighting through the first corner on S-25. This test simulates a touchscreen in desktop Chrome.

#### Earlier lighting test

The game now stops resending lighting and position data that the graphics chip already has. We kept all eight cars, rain, spray, reflections and shadows.

In Chrome on an M4 Mac, we ran the same city corner three times per version at 1470 × 836 and 2× resolution. We measured the time between frames from 80 to 280 metres after the start on S-25. With the frame limit off, 95% of frames took at most 19.9 ms before the change and 17.4 ms after. The slowest took 30.8 ms before and 27.2 ms after.

After the change, with the frame limit off, we missed the 8.33 ms target for 120 fps on 1,227 of 2,137 frames. With normal browser settings, the median time between frames was still 16.7 ms. These intervals measure when the browser ran the game, not when the display showed each frame.

[Read every frame time](turn-one.csv) or [inspect the test](../tools/storm-drive.mjs).

### The title picture

The [camera tool](../tools/storm-drive.mjs) stops the cars on the wet city grid at night. It places the camera low in front of the car, brightens the exposure and renders 24 frames so the reflections settle. It saves the last frame at 3840 × 2160. The menu uses a still image.

To capture it on a Mac with Chrome and Node 23, run this from the project folder. Choose a new filename to avoid overwriting an earlier shot.

```sh
node tools/storm-drive.mjs grid grid.png
```

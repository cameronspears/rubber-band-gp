# Rubber Band GP

**Drop a rubber band. Race the shape it lands in.**

**[Play it in your browser](https://cameronspears.github.io/rubber-band-gp/)**

![Chase view of a green F1 car in a pack of rivals, braking into a corner under snowy mountains, with the circuit's map on a trackside board](docs/race-2026-12.jpg)

Hold up an exercise band, let go, and watch it fall. However it lands becomes a Formula 1 circuit, complete with kerbs, gravel traps, grandstands and a bridge wherever the band crossed itself. Then you race it.

Every drop is different. Every drop is a real physics simulation. Nothing about the track is designed by hand.

| The drop | Where it lands | The circuit |
|---|---|---|
| ![A green latex band tumbling as it hits the ground](docs/fall-2026-12.jpg) | ![The band at rest on the hills, looping back over itself](docs/landed-2026-12.jpg) | ![The finished circuit from above, the band's exact shape with a bridge where it crossed itself](docs/circuit-2026-12.jpg) |

## Play it

Play at **<https://cameronspears.github.io/rubber-band-gp/>**. It runs in any modern browser, on a computer or a phone. On an iPhone, sound plays even with the silent switch on.

To run it yourself, it's one HTML file with no build step:

```bash
git clone https://github.com/cameronspears/rubber-band-gp.git
```

```bash
cd rubber-band-gp && python3 -m http.server 8000
```

Then open <http://localhost:8000>.

The game rendered the [4K title picture](textures/grid-storm.webp) on the starting grid of S-25. [Recreate the shot](docs/how-its-made.md#the-title-picture).

## Race modes

Choose **Standard race** to race all seven rivals to the finish. In **Knockout**, finish in the top five, then the top two, then win the duel.

Streetlights now reflect in the wet city streets. The menus, race display and results use [Spears Sans](fonts/OFL.txt). [See the frame times for eight cars in a night storm](docs/how-its-made.md#turn-one-in-a-storm).

On a phone, tap **Race setup** after the band lands to change the weather, time of day or driving aids. Tap it again to see the track stats.

## The chase

Every band is new, so a lap time on its own means nothing. Instead the game works out the fastest the car could go round each band, in that weather. How far your lap is off that limit is your **pace**, and it reads the same on every band.

- **Seven rivals** stand between you and the limit, from Lars Pimm (16% off) to Marta Snell (1.5% off). Beat a rival's pace on 3 different bands to pass them. Clean laps only, and rewound laps don't count.
- **Today's band** is the same track for everyone each day. Set a clean lap and share a spoiler-free row of squares.
- **Share any track.** Every track has a code like `m-204` in the page address. Send the link and your friend gets the exact same drop, circuit and physics.
- **Featured tracks.** The start screen has 11 bands picked from 25,500 simulated drops, each shaped like a real F1 circuit and named after the one it's closest to.

Choose Club or Pro rivals in **Race setup**. Race at dawn, day, sunset or night, in the dry or the rain, in one of six settings: parkland, pine forest, desert, alpine valley, and two street circuits (an ocean town and a city).

![The same street circuit's starting grid at dawn, day, sunset and night](docs/time-of-day-2026-12.jpg)

## Controls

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

- **Controllers:** Xbox, PlayStation, Switch Pro, 8BitDo and most other pads work as soon as you press a button, with rumble modelled on Forza's and Gran Turismo 7's. In Chrome and Edge, PS5 adaptive triggers work too (turn them on in Settings).
- **Wheels and pedals:** a 20-second setup the first time. Browsers can't drive force feedback, so wheels stay light.
- **Gearbox:** automatic, manual (you shift, the car works the clutch) or full clutch, where you can stall it.
- **Driving aids:** learn on a steady car, then turn them down to race a real one.

[All the details on controls, rumble, gearboxes and aids.](docs/how-its-made.md#playing-it-in-detail)

## How a drop becomes a circuit

1. **Hang and drop.** The band hangs pinched from one point, then falls under gravity onto the setting's hills, with self-contact and ground friction, until it settles.
2. **Trace.** The band's centre line is smoothed and resampled every 4 m.
3. **Lay it out like a circuit.** Straights run along the band's straight stretches, and each corner is rounded with one arc, the way road engineers lay out a route. Every bend stays where the band put it. The track is 16 m wide.
4. **Read the shape.** Curvature decides corners, kerbs and gravel traps. The calmest, flattest stretch becomes the start straight and grid.
5. **Hills and bridges.** The road follows the ground the band lay on, no steeper than 18%. Crossings become bridges with decks, pillars and walls.
6. **Racing line.** The game practises the lap the way a driver learns a circuit, keeping each change that makes it quicker. Then it works out where you need to brake, shown as green, amber and red chevrons.
7. **Dress it.** One of six settings, maybe a tunnel, grandstands, footbridges, a start gantry with five red lights, and a name.

The grass now meets the tarmac and kerbs. [See how we checked the track edges](docs/how-its-made.md#where-the-grass-meets-the-road).

## Measured, not guessed

The rule for this project: if the real world has a number for it, use the number, then check the game against it. A few examples:

- **The band is real latex:** the lightest band in a typical 5-pack of mini exercise bands, 60 cm around and 0.35 mm thick, simulated as a ribbon that bends and twists.
- **The car is an F1 car:** built from the 2024 FIA rules, with working suspension. It laps Monza in 1:16.9, against a real pole of about 1:18.8.
- **Rivals drive the same car you do,** and follow, pass and defend like racers.
- **The engine is synthesised live** from a physical model of an engine, not played from recordings.
- **The light is measured,** and judges who didn't know which was which picked the new look in 12 of 14 pairs.
- **Every device drops the same band,** bit for bit, so a shared track is the same track.

[How it's made](docs/how-its-made.md) has the full story: every system, the numbers behind it and how it was checked. It's long.

## Project layout

```
index.html          The whole game: physics, track builder, car, rivals, sound, screens
docs/               README images and how-its-made.md, the full write-up
tools/              Benches that measure the game (braking, handling, races, frame rate, sound, light) and the featured-track hunt
textures/           Photo-scanned ground, road, gravel, bark and facades (CC0), and tree images
lib/three.min.js    three.js r187, served with the game, no CDN
lib/helmet.js       The driver's helmet shape (CC BY 4.0, see Credits)
```

Built with [three.js](https://threejs.org) and the Web Audio API. No other dependencies. The benches need only Node: for example, `node tools/seed-hunt.mjs check` checks the featured tracks after a change to the drop.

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

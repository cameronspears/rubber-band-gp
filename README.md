# Rubber Band GP

**Drop a rubber band. Race the shape it lands in.**

**[Play it in your browser](https://cameronspears.com/rubber-band-gp/)**

![Chase view of a green F1 car in a pack of rivals, braking into a corner under snowy mountains, with the circuit's map on a trackside board](docs/race-2026-12.jpg)

Flick the red band with your finger or mouse. For a gentle drop, tap it or press Enter. Where the band crosses itself, you’ll drive over a bridge.

| Grab the band | Watch it land | [Race this track](https://cameronspears.com/rubber-band-gp/#m-67192-temw93mfi0i0hzi0eu) |
|---|---|---|
| ![Pulling the red band on the grid](docs/throw.jpg) | ![One side of the loop rests on the other](docs/landing.jpg) | ![Larchfield Circuit with a bridge at the crossing](docs/map.jpg) |

## Play it

Play at **<https://cameronspears.com/rubber-band-gp/>**. It runs in any modern browser, on a computer or a phone. On an iPhone, sound plays even with the silent switch on.

To play without Chrome’s bars on iPhone, open the game in Chrome. Tap **Share**, then [**Add to Home Screen**](https://support.google.com/chrome/answer/9658361?co=GENIE.Platform%3DiOS&hl=en). Leave [**Open as Web App**](https://webkit.org/blog/17333/webkit-features-in-safari-26-0/) on if you see it. Tap **Add**, open the new **GP** icon on your Home Screen and turn your phone sideways. Your existing laps stay in Chrome. The Home Screen game may keep separate records.

Try [Castlebrook Grand Prix Circuit](https://cameronspears.com/rubber-band-gp/#m-56) in **Standard race**. The road can now unfold while the game finishes drawing the grandstands. [See how long the drop took](docs/launch.md#when-the-band-lands).

On a Mac with Python 3.9 or later, double-click [Play.command](Play.command) in the project folder. To start in the cockpit, double-click [Drive cockpit.command](Drive%20cockpit.command). Press Control-C in Terminal when you finish playing.

To run the game from a terminal, use these commands.

```bash
git clone https://github.com/cameronspears/rubber-band-gp.git
```

```bash
cd rubber-band-gp && python3 -m http.server 8000
```

Then open <http://localhost:8000>.

If you saved `rubber-band-gp.json`, [import your records](https://cameronspears.com/rubber-band-gp/records/). The game keeps any times you’ve already set on cameronspears.com.

The game rendered the [4K title picture](textures/grid-storm.webp) on the starting grid of S-25. [Recreate the shot](docs/how-its-made.md#the-title-picture).

## What's new

The steering arrows and pedals now press down and play a short click. Their [touch areas](docs/how-its-made.md#controls) extend past the edges. You can also tap **Pause** while holding **Gas**. On wide phones, the speedometer moves beside the camera button so you can see the road under the car.

On iPhones with a 3× display, the game now draws tire spray separately. In [one 25-second storm test](docs/how-its-made.md#tire-spray-on-iphone), the **Chase** camera behind the car held its highest resolution for the entire drive.

[Race S-25 in a storm](https://cameronspears.com/rubber-band-gp/#s-25-storm). Choose **View shared track**. In **Race setup**, set **Time of day** to **Night**, then choose **Start race**. In **Chase**, look for the red glow in the spray behind the cars and the streaks of light between the tire tracks. Press **C** or tap the camera beside Pause to change views. [See the corner and the results from five laps](docs/how-its-made.md#drawing-the-road-ahead).

Pull the loop and the far side trails behind your hand. Let go and the rubber springs back. Choose **Throw again** to try another flick.

The game builds the track as the band falls. We [replayed nine throws on the same Mac](docs/how-its-made.md#timing-the-throw) before and after the change. The median wait for the track map fell from 5.15 to 2.69 seconds.

Open either example and choose **Standard race** to watch it land. [A flick up and right](https://cameronspears.com/rubber-band-gp/#s-24757-t7nolpmmp7r0) makes three corners. [A drop from the same spot](https://cameronspears.com/rubber-band-gp/#s-24757-t7nolpmmi0i0) makes eight.

To race a friend, choose **Knockout sprint** after the band lands. Finish without a rewind, reset or penalty, then share the challenge link so your friend can race your blue ghost.

The seven rivals now drive and talk differently. Marta covers the inside. Kofi waits for you to run wide. Take a place from Lars and listen for him if he gets it back. You can [switch to captions](audio/README.md#team-radio) or turn off the radio and music separately.

On iPhone, the game now builds the cars in the background to keep the band moving as it drops. Try [Castlebrook International](https://cameronspears.com/rubber-band-gp/#l-2339) and tap **Standard race**. [See how we tested the drop](docs/launch.md#starting-on-iphone).

Try [M-204](https://cameronspears.com/rubber-band-gp/#m-204) on your phone. Tap **Standard race** as soon as the menu appears. The game now loads the trees in the background so the band keeps moving as it settles. [See the drop times](docs/launch.md#while-the-band-settles).

Try [Valmont Circuit](https://cameronspears.com/rubber-band-gp/#l-44802) in **Standard race**. It had the most passes of the [12 new featured tracks](docs/how-its-made.md#featured-tracks) in our simulations. Found a track you want to race again? Select the heart to save it in **Favorites**.

[Race M-204 in the rain](https://cameronspears.com/rubber-band-gp/?visor#m-204-storm). The halo is the protective frame around the cockpit. In **Visor**, its center post now fades so you can see the rear light of the car ahead. Press **C** to switch to **Chase**, where the post stays solid.

We lined up a rival’s rear light behind the post for [this comparison](docs/how-its-made.md#seeing-past-the-halo).

| Solid post | Faded post |
|---|---|
| ![The blue post hides the rear light](docs/halo-solid.webp) | ![The red light shows through the post](docs/halo-faded.webp) |

[Drive S-25 in Visor view](https://cameronspears.com/rubber-band-gp/?visor#s-25). Turn left, then right. The new driver keeps both hands on the wheel and each wrist in line with the forearm. Press **[** or **]** to watch the left thumb adjust the brake balance. [See how the arms move](docs/how-its-made.md#how-the-driver-steers).

[Drive the green No. 31 car on S-25](https://cameronspears.com/rubber-band-gp/#s-25). Press **C** to see the Nimbus name above the steering wheel. The eight cars on the grid now have different paint designs, race numbers and title sponsors. The lineup varies by circuit. [See all 14 liveries](docs/how-its-made.md#the-liveries).

[Start at Marlow Heath Ring](https://cameronspears.com/rubber-band-gp/?visor#s-7). Look left for the fabric roofs over the grandstands. Across the track, you can see the timing room above the garages and air hoses hanging over the pit lane.

![White fabric canopies shade the grandstands at Marlow Heath Ring](docs/marlow-heath.jpg)

Try [M-204](https://cameronspears.com/rubber-band-gp/#m-204) in **Standard race**. In **Race setup**, switch to **Night** and **Storm**. The rain and wet road now appear together. [See how long each change took](docs/launch.md#night-and-storm).

[Drive under the cable cars at Monteverde Ring](https://cameronspears.com/rubber-band-gp/?visor#l-14813). Follow the blue and white kerb downhill. Watch where the rubber marks fade as you straighten the wheel.

![Cable cars cross the downhill left turn at Monteverde Ring](docs/monteverde.jpg)

Choose **Featured tracks** and then **Guess the track**. Can you name the circuit by the third corner? Pause to check your guess or try the next track.

[Drive M-204 in Visor view](https://cameronspears.com/rubber-band-gp/?visor#m-204) and choose **Sunset** in **Race setup**. As you steer, the view turns toward the end of the bend. Clip a kerb and the steering wheel kicks up while the road stays in sight. [See what changed](docs/how-its-made.md#speed-you-can-see).

Press **C** to switch between **Chase** and **Visor**. On a phone, tap the camera beside Pause. You can keep your thumb on the gas.

Try [S-25 in a storm](https://cameronspears.com/rubber-band-gp/#s-25-storm). Tap **Standard race**, then **Race setup**. Set **Time of day** to **Night** and tap **Start race**. [Compare the lighting on phones](docs/how-its-made.md#phone-lighting).

On S-1990, run wide into the gravel and look back for the grooves each tire cut. [See how gravel affects grip](docs/how-its-made.md#braking-you-can-see-and-hear).

## Race modes

In **Standard race**, all seven rivals stay in until the finish. In **Knockout**, cross the first gate in the top five and the second in the top two. Then beat the last rival to the finish.

After the band lands, choose **Knockout sprint** to jump to a stretch of linked corners. The game compares ten possible starting points on each circuit. Hard braking, quick changes of direction and dips all count.

Win a clean sprint and choose **Race your best** to chase your fastest run on the same stretch.
The blue car follows your line and can’t bump you. Choose **Next sprint** to move on.
A friend’s link always puts their car on the grid instead.

[How friend challenges work](docs/how-its-made.md#friend-challenges) explains what goes in the link, how to win, and which runs count.

- With **Automatic** or **Manual**, everyone starts when you press the gas.
- With **Clutch**, hold the clutch, shift into first and give it some gas. Release the clutch when the lights go out.

When the rear tires spin, the engine revs climb faster than the car gains speed. In a turn, the outside tires carry more weight. You lose more grip when they hit grass than when the inside tires do. [See how the suspension responds under braking](docs/how-its-made.md#braking-you-can-see-and-hear).

Streetlights reflect in the wet city streets. The menus, race display and results use [Spears Sans](fonts/OFL.txt). Track names and the [records page title](docs/records-phone.png) use Spears Sans Heading Medium. [See the frame times for eight cars in a night storm](docs/how-its-made.md#turn-one-in-a-storm).

On a phone, tap **Race setup** after the band lands to change the weather, time of day or driving aids. Tap it again to see the track stats.

Choose **Daily Knockout** to face the same rival on the same circuit as everyone else that day. To try a tricky bend again, pause and choose **Practice this corner**. Practice won’t change your best lap.

Open **Tracks → Recent** to find your last ten circuits. Choose **Share track** to send someone the same throw and weather.

## The chase

Every band is new, so a lap time on its own means nothing. Instead the game works out the fastest the car could go round each band, in that weather. How far your lap is off that limit is your **pace**, and it reads the same on every band.

- **Seven rivals** stand between you and the limit, from Lars Pimm (16% off) to Marta Snell (1.5% off). Beat a rival's pace on 3 different bands to pass them. Clean laps only, and rewound laps don't count.
- **Today's band** is the same track for everyone each day. Set a clean lap and share a spoiler-free row of squares.
- **Share any track.** Every track has a code like `m-204` in the page address. Send the link and your friend gets the exact same drop, circuit and physics.
- **Featured tracks.** We picked [12 circuits](docs/how-its-made.md#featured-tracks) from 27,600 rubber band drops. Each has an in-game photo, a map and a driving tip.
- **Favorites.** Select the heart when the track appears, while paused or after the race. Open **Favorites** on the start screen to race it again. Your list stays in this browser.

Choose Club or Pro rivals in **Race setup**. Race at dawn, day, sunset or night, in the dry or the rain, in one of six settings: parkland, pine forest, desert, alpine valley, and two street circuits (an ocean town and a city).

![The same street circuit's starting grid at dawn, day, sunset and night](docs/time-of-day-2026-12.jpg)

## Controls

| Action | Keyboard | Controller (Xbox buttons) | Phone |
|---|---|---|---|
| Steer | Left / right or A / D | Left stick | Arrow buttons |
| Accelerate | Up or W | Right trigger, or A in Automatic and Manual | Gas |
| Brake and reverse | Down, S or Space | Left trigger (or B) | Brake |
| Shift up, down (manual gearboxes) | E, Q | Right bumper, left bumper | + and − |
| Clutch (hold, clutch gearbox) | Shift | A | Clutch |
| Rewind (hold) | Backspace | Y | Rewind button |
| Reset car | R | X | Pause → Reset car |
| Braking line on or off | L | Left bumper in Automatic, D-pad up in manual modes | Pause menu |
| Switch between Chase and Visor | C | View (all gearboxes) or right bumper (Automatic) | Camera button |
| Look around when stopped | Drag with the mouse | | Drag the view |
| Sound on or off (volume in the pause menu) | M | | Pause menu |
| Pause, including during the start lights | Esc or P | Menu | Pause button |

- Press a button to connect your **controller**. A fine buzz warns you when the front tires lose grip. A heavier pulse means the rear is sliding.
- Turn your **wheel** and press each pedal when the game asks. It remembers your setup. The wheel has no force feedback.
- Pick **Automatic** to let the car shift, **Manual** to shift yourself, or **Clutch** to control the clutch too.
- Start with **Beginner** to learn the turns. Try **Experienced** when you want to control a slide with the gas.

[All the details on controls, rumble, gearboxes and aids.](docs/how-its-made.md#playing-it-in-detail)

## How a drop becomes a circuit

1. **Hang and drop.** The band hangs pinched from one point, then falls under gravity onto the setting's hills, with self-contact and ground friction, until it settles.
2. **Trace.** The band's center line is smoothed and resampled every 4 m.
3. **Lay it out like a circuit.** Straights run along the band's straight stretches, and each corner is rounded with one arc, the way road engineers lay out a route. Every bend stays where the band put it. The track is 16 m wide.
4. **Read the shape.** The game chooses a straight for the starting grid, places kerbs and estimates where a car could leave each bend. Those paths help set the width of the run-off.
5. **Hills and bridges.** The road follows the ground the band lay on, no steeper than 18%. Crossings become bridges with decks, pillars and walls.
6. **Racing line.** The game tries different paths through each corner and keeps the quickest one. [Follow the arrows](docs/how-its-made.md#how-to-read-the-arrows). Accelerate on green, coast on yellow and brake on red.
7. **Build the surroundings.** The game picks one of six settings and uses a [dry lap](docs/how-its-made.md#where-to-brake) to place the kerbs, braking boards and tire marks.

The grass now meets the tarmac and kerbs. [See how we checked the track edges](docs/how-its-made.md#where-the-grass-meets-the-road).

## Measured, not guessed

The rule for this project: if the real world has a number for it, use the number, then check the game against it. A few examples:

- **The band bends and twists.** We used the [proportions of a No. 33 rubber band](https://klrubber.com/resources-how-to-choose-rubber-band-size-strength/) for the red loop. It gets thinner as you pull.
- **Braking from 326 to 77 km/h** takes 129.1 m in the game. Brembo reports 131 m at Miami. [Compare four stops](docs/how-its-made.md#acceleration-and-braking).
- **Rivals drive the same car you do,** and follow, pass and defend like racers.
- **Your car and your rivals blend a live engine model with [recordings of seven V10s](audio/README.md).** Each team has its own exhaust note. You'll hear a sharper echo from a steel rail than from a tire wall.
- **The light is measured,** and judges who didn't know which was which picked the new look in 12 of 14 pairs.
- **Watch the pit crew as you drive past.** A mechanic on the radio keeps a hand on the headset as you pull away. [See how the crew and crowd move](docs/how-its-made.md#fans-who-watch-the-race).
- **Every device drops the same band,** bit for bit, so a shared track is the same track.

[How it's made](docs/how-its-made.md) has the full story: every system, the numbers behind it and how it was checked. It's long.

## Project layout

```
index.html          Screens and styles
lib/start.js        First throw and game loading
lib/band.js         Band physics and shape
lib/game.js         Track, cars, controls, sound and racing
audio/              Engines, track sounds, team radio, music, and credits
docs/               README images and how-its-made.md, the full write-up
tools/              Benches that measure the game (braking, handling, races, frame rate, sound, light) and the featured-track hunt
textures/           Photo-scanned ground, road, gravel, bark and facades (CC0), and tree images
lib/three.min.js    three.js r187, served with the game, no CDN
lib/helmet.js       The other drivers' helmets (CC BY 4.0, see Credits)
lib/racer.js        The seated driver's shoulders, elbows and wrists
lib/driver.js       Gloves, paddles and thumb movements
```

Built with [three.js](https://threejs.org) and the Web Audio API. No other dependencies. The benchmarks need only Node.js.

GitHub [checks the featured tracks](https://github.com/cameronspears/rubber-band-gp/actions/workflows/featured-tracks.yml) when a pull request or a push to `main` changes the game page, track photos or files the check uses. Run `node tools/seed-hunt.mjs check` to [replay five saved throws and check all 12 tracks](docs/how-its-made.md#featured-tracks) offline.

## Known limits

- We slow down the recoil so you can see it. Older links keep the original physics to preserve the track and its lap times.
- Ground bounce and rubber-on-grass friction are estimates. I couldn't find measured values.
- Roads have no camber or banking. The distant ranges on the horizon cast no shadows on the circuit (the land round it does). A building on a slope stands at the height of its center.
- As a circuit appears, its scenery grows out of the ground at the circuit's average height, so on a big hill some of it rises from inside the slope for a third of a second.
- The game tracks up to eight sound reflections for your car and four for each nearby rival. How much sound each surface absorbs is an estimate.
- In the [handling test](tools/handling-bench.mjs), a driver who kept the gas down when the car slid spent 2 seconds off the road in 36 laps. The test used a simulated wheel and pedals in Experienced mode. The driver who eased off stayed on the road.
- Rivals still get hit by a driver who brakes 10 m later than them into a corner: they move aside when there's room, but on a narrow entry there often isn't.

## Credits

- Sky: Preetham, Shirley & Smits, *A Practical Analytic Model for Daylight* (1999), via the three.js `Sky` example (MIT). Tone curve: Khronos PBR Neutral (2024). Color chart: X-Rite ColorChecker reference values.
- Ribbon physics: Kugelstadt & Schömer, *Position and Orientation Based Cosserat Rods* (2016). XPBD: Macklin, Müller & Chentanez (2016).
- Daylight skies from Poly Haven (CC0) include [Rustig Koppie](https://polyhaven.com/a/rustig_koppie_puresky), [Kloofendal](https://polyhaven.com/a/kloofendal_38d_partly_cloudy_puresky), [Kloppenheim](https://polyhaven.com/a/kloppenheim_05_puresky) and [Syferfontein](https://polyhaven.com/a/syferfontein_18d_clear_puresky).
- Photo-scanned textures, CC0 from [Poly Haven](https://polyhaven.com): Asphalt Track (Dimitrios Savva), Grass Ground (Charlotte Baglioni), Gravel Floor (Jenelle van Heerden, Matterfield), Bark Brown 02 (Rob Tuytel). Kept as fine detail over the measured colors. Photographed skies at dawn and sunset, CC0 from Poly Haven: Belfast Sunset (Dimitrios Savva, Greg Zaal, sky edits Jarod Guest) and Evening Road 01 (Sergej Majboroda, sky edits Jarod Guest). Scanned models, baked into impostors: Island Tree 02, Tree Small 02, Jacaranda Tree, Fir Tree 01, Quiver Tree 02, Searsia Lucida, Shrub 02, Grass Medium 01 and the Modular Urban Apartments facade kit.
- Mountain relief bump: Mikkelsen, *Bump Mapping Unparametrized Surfaces on the GPU* (2010). Copse layout: a Thomas cluster point process (Thomas, 1949), as used for tree patterns in forest ecology.
- People: [MakeHuman](https://static.makehumancommunity.org) figures, clothes and poses (CC0) via the MPFB 2 Blender add-on: system assets, shirts01, pants01, poses01 and poses03, and the MakeHuman system poses (poses by callharvey3d, DredNicolson and sohh). Pose statistics: COCO 2017 keypoints (Lin et al., *Microsoft COCO*, 2014; annotations CC BY 4.0).
- Helmet shape: ["F1 Helmet ZhouGuanyu 24"](https://sketchfab.com/3d-models/f1-helmet-zhouguanyu-24-1124fa1f754645d7b9d54de84009d463) by Miopass, [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/). Shape only: its paint and decals were dropped, and it was simplified with [meshoptimizer](https://github.com/zeux/meshoptimizer) (tools/helmet-convert.mjs).
- Engine synthesis approach: Baldan, Lachambre, Delle Monache & Boussard, *Physically informed car engine sound synthesis* (2015).
- [Race recordings and edits](audio/README.md#recordings) include Edvvc's Goodwood V10s (CC BY-SA 3.0), Jonas Jocys's Audi R8 engine and exhaust (CC BY 4.0) and CC0 recordings from Suzuka, the Nürburgring and other locations.

## Licence

[MIT](LICENSE).

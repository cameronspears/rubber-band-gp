# Starting a race

Pick **Knockout** or **Standard race** as soon as the menu appears. The game remembers your choice while it loads the driver and builds the track.

## Starting on iPhone

On an iPhone, [Castlebrook International](https://cameronspears.github.io/rubber-band-gp/#l-2339) froze while the screen said **Dropping the band…** Switching to WebGL got the race started, but the band still paused for a couple of seconds.

The game now starts with WebGL on iPhone. It builds the cars, tire treads and spray in a background worker. It draws the signs and assembles the steering wheel over several frames.

We timed both versions in Chrome on a Mac simulating an iPhone. We haven’t timed the update on a physical iPhone.

| Median of three starts | [Before](https://github.com/cameronspears/rubber-band-gp/commit/488dbfe05cf6a9648be2ae0288e509a7554fd5d8) (WebGL) | After (WebGL) |
|---|---:|---:|
| Longest pause during the drop | 204.3 ms | 93.8 ms |
| Longest pause during **Settling** | 91.1 ms | 81.0 ms |
| Opening the page to race setup | 5,311.2 ms | 4,918.3 ms |

[See all six runs](iphone-drop.csv). We used an empty cache, a 393 × 690 touch screen and a 4× CPU slowdown. We served both versions locally and selected **Standard race** as soon as the button appeared. We measured the time between frames from the first draw until the band landed.

To check that the game selects WebGL on its own, [start the local server](../README.md#play-it) and run `node tools/frame-bench.mjs http://localhost:8000 l-2339 --iphone --drop --early`.

## When the band stops moving

When the game starts with WebGPU, it checks that the graphics processor has drawn the band. If the browser keeps running but the graphics processor stops replying for about 1.5 seconds during the drop, the game reloads the same band using WebGL.

We tested [Castlebrook International (L-2339)](https://cameronspears.github.io/rubber-band-gp/#l-2339) in portrait. In one test, we delayed three graphics replies by 3.8 seconds just as the band started to fall.

| Median of three drops | [Before](https://github.com/cameronspears/rubber-band-gp/commit/a7f301bbf4ba30bb7a5b9b96343a6364d90fca47) | After |
|---|---:|---:|
| Longest pause before Settling | 56 ms | 25 ms |
| Longest pause during Settling | 56 ms | 37 ms |
| Opening the page to race setup | 4,217 ms | 4,216 ms |
| Longest pause before Settling with delayed replies | 3,801 ms | 26 ms |

[See all 12 runs](castlebrook.csv). We measured gaps between draws in WebKit on a Mac simulating a 393 × 690 touchscreen. We ran both versions locally with an empty cache. The delayed replies simulate one way a drop can freeze. We haven't confirmed the cause on a physical iPhone.

To test what happens when three replies never arrive in Chrome, [start the local server](../README.md#play-it) and run `node tools/frame-bench.mjs http://localhost:8000 l-2339 --drop --native --phone --lost-replies`.

## While the band settles

On [M-204](https://cameronspears.github.io/rubber-band-gp/#m-204), we counted 21 pauses of at least 100 ms during **Settling** across three drops. After the change, no pause reached 100 ms.

Each figure is the median of three drops.

| What we timed | Before | After |
|---|---:|---:|
| Opening the page to the first frame of the drop | 565 ms | 340 ms |
| First frame to landing | 3,336 ms | 2,010 ms |
| Longest pause per drop during **Settling** | 195 ms | 57 ms |
| Opening the page to race setup | 5,551 ms | 3,740 ms |

[See all six runs](settling.csv). We measured gaps between frames from the moment **Settling** appeared until the band landed.

We ran the [previous version](https://github.com/cameronspears/rubber-band-gp/commit/ad40c0d5c4c9da147b90dc21b03dc8abe7c30276) and the update locally in WebKit on a Mac with touch controls and an 844 × 390 window. Each run started with an empty browser cache and selected **Standard race** as soon as the button accepted input. We haven't timed this on a physical iPhone or over a mobile connection.

To simulate a slower processor in Chrome, [start the local server](../README.md#play-it) and run `node tools/frame-bench.mjs http://localhost:8000 m-204 --drop --native --early --phone`.

## When the band lands

On [Castlebrook (M-56)](https://cameronspears.github.io/rubber-band-gp/#m-56), the road started to unfold on the same frame the band came to rest in all three runs of the new version. The game prepares the asphalt and paint first. Buildings can appear later, even during the countdown.

| What we timed | Before | After |
|---|---:|---:|
| Tap **Standard race** to first view of the band | 650 ms | 678 ms |
| Band at rest to start of the road animation | 721 ms | 0 ms |
| Tap **Standard race** to race setup | 6,956 ms | 5,127 ms |

[See all six runs](band-drop.csv). Each row above shows the middle time for each version. The first view took 28 ms longer. The time to race setup fell by 1,829 ms.

We ran the game locally in WebKit on a Mac with touch controls and a 393 × 690 window. We alternated between the [previous version](https://github.com/cameronspears/rubber-band-gp/commit/056a06870f3857ba9ec9d86ad7f8b85c0087fa81) and the fix. We varied the shader’s brightness limit by less than 0.001 to make WebGPU compile a fresh copy. These timings exclude downloads over the internet. We haven’t measured a physical phone.

To check the pause in Chrome, [start the local server](../README.md#play-it), then run `node tools/frame-bench.mjs http://localhost:8000 m-56 --drop --native` in another terminal. This check uses Chrome’s usual graphics cache.

## Night and Storm

On [M-204](https://cameronspears.github.io/rubber-band-gp/#m-204), the longest pause was 79 ms the first time we switched to **Night** and 78 ms the second time. When we picked **Storm**, the first frame showed rain, clouds, and a wet road. Showers still build and ease during a race.

| What we timed | Before | After |
|---|---:|---:|
| Longest pause on the first switch to Night | 17,691 ms | 79 ms |
| Longest pause on the first switch to Storm | 2,247 ms | 83 ms |
| Time for rain, clouds, and road water to match Storm | 12,180 ms | 87 ms |
| Start race to the countdown at night in a storm | 9,084 ms | 2,640 ms |

[See all three runs per version](conditions.csv). We tested two local builds in Chrome on a Mac with WebGPU. The table shows the middle result for each test. We timed frames as the graphics chip finished drawing them.

For the pauses and countdown, we made Chrome compile the graphics from scratch on each run. We changed the settings 11 times before starting each race. The old build compiled up to 56 more graphics programs during those changes. The new build compiled none.

For the weather test, we used Chrome’s normal cache. We stopped the clock when the road was wet and rain and cloud cover were within 5 percentage points of their targets.

We also timed each step from the moment the page opened, with a fresh compile each time. Race setup took 15.521 seconds, down from 16.889. The first frame of the falling band took 4.832 seconds, up from 4.635.

## Earlier menu test

On a simulated 10 Mbps connection, the menu accepted the first click after 0.172 seconds, down from 22.616 seconds. The countdown started after 5.706 seconds, down from 28.436 seconds.

[See the times for each run](launch.csv). We opened [M-204](https://cameronspears.github.io/rubber-band-gp/#m-204) in Chrome on a Mac and clicked **Knockout** as soon as the button appeared. We used WebGPU, added 40 ms of network delay, and cleared the browser’s file cache before each run. The numbers above are the middle times from three runs per version.

We measured both times from when the page opened. The countdown can start before you see the cars, especially on your first visit.

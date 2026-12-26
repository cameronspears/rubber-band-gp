# Rubber Band GP | Binocular Visor

Review of [76673517, December 25](https://github.com/cameronspears/rubber-band-gp/commit/76673517fc686189b3addef69a46be03b40cff01). Visor uses binocular optics by default. It works with a saved Visor preference, the camera switch and links that specify `?visor`. The starting camera preference is unchanged. Use `?visor&optics=0` for the full December view, including the 46 mm offset, original fade, seal and lens.

The display camera sits halfway between the eye mounts. Each eye receives a separate projection of the opaque post. At road height the eyes usually look around opposite sides, leaving a clear strip between two displaced images. Reducing the opacity of a single central image cannot reproduce that geometry.

## What the December result establishes

I counted the 540 records in `docs/halo.csv`. The clear mask is the set of pixels where R − max(G,B) > 50 at the original coordinates. Each renderer contributes its own 18 × 15 crop, x = 653…670 and y = 265…279.

| Archived capture | Clear mask | Solid retained | Fade retained | Fade lost | Newly red |
|---|---:|---:|---:|---:|---:|
| WebGL | 48 | 0 | 41 | 7 | 7 |
| WebGPU | 56 | 0 | 55 | 1 | 0 |

The fade retained 96/104 reference pixels. Counting all red pixels would hide the seven WebGL losses. The two crops are separate renderer observations of the same scene. They provide no estimate of the probability of seeing a rival. The CSV lacks camera matrices, a scene snapshot and full RGB data. It supports a recount, but it cannot reconstruct a new rendered frame. The original write-up says the camera stayed fixed. Running the public solid switch by itself also recentres the camera, so the new benchmark explicitly locks the matrices.

## Camera and halo

Chassis coordinates are in metres, with +X forward, +Y up and +Z right. The eye midpoint is (0.3522, 0.795, 0). Defaults use the existing ±32 mm mounts, a 3 mm pupil and a 35 m fixation and accommodation distance. These are adjustable reference conditions. The 35 m value follows the existing look target. Neither pupil diameter nor gaze is measured. The standard projection at 1440 × 810 has vertical FOV 59.647°, downward pitch 11.783° and focal length 706.5 px before lens distortion.

| Pinhole location | Eye-level azimuth blocked by the actual pillar mesh |
|---|---:|
| Left eye, −32 mm | +1.88° to +4.12° |
| Midpoint | −1.12° to +1.12° |
| Right eye, +32 mm | −4.12° to −1.88° |
| Original cheek camera, +46 mm | −5.44° to −3.19° |

The cheek camera is 14 mm outside the right eye. Its view shifts the pillar roughly 1.3° farther left than the right eye does. The patch keeps the existing longitudinal and vertical position, head rotation, ride motion and FOV. The seat and driver scan lack calibrated pupil landmarks, so the absolute eye position remains a design assumption.

For midpoint C, unit head-right R, IPD b and camera direction D, the pinholes are E = C ± bR/2. Place the common fixation plane at D·(Q−C) = F. Project each original pillar vertex P through each eye onto that plane.

    Q = E + (P−E) × (F − D·(E−C)) / (D·(P−E))

Reproject Q from C onto a chassis plane X = 0.96 m. The implementation cancels common factors before division. It rasterizes triangle edges into 160 horizontal rows, storing the leftmost and rightmost hit per eye. The shared GLSL/WGSL calculation interpolates those intervals and smooths each edge over the projected pupil footprint plus pixel coverage. A single painted plane carries the mask and preserves the background depth and motion channel. The actual arch, exterior paint, shadow caster and grip shadows remain geometric.

At F = 35 m the two eye-level images span approximately ±1.82° to ±4.08°, with a 3.65° clear centre before edge smoothing. At 0.9 m both rays hit the post for the central test point. A thin-strip check gives the same trend. For post width w at range z, a central target at distance L clears both sides when b(1−z/L) > w. With w ≈ 24 mm and z ≈ 0.61 m, the transition is near 0.98 m. The mesh test includes taper and depth.

The displayed opacity is (left coverage + right coverage)/2. Values 0, 0.5 and 1 encode zero, one and two occluded eyes away from edges. Equal weighting is a display convention. Human observers can experience suppression, double images or rivalry. The implementation does not predict a universal perceived opacity or provide stereoscopic output.

## Helmet and focus

The player swaps to a balaclava before racing. The existing visor seal is screen-space artwork. The optional close camera adds a separate brow. I used the separate helmet asset at its existing neck pivot and intersected rays with both sides of its triangles, treating the nearest visor material as open. At zero azimuth the first visor surface is 51.53 mm from the left eye and 51.25 mm from the right. The last open samples are +10° above and −38° to −39° below horizontal. The standard centre column covers roughly +18° to −42° before distortion. A visible upper band and a much smaller lower band are therefore plausible in this camera.

The standard optical seal interpolates the measured limits at 10° azimuth intervals and softens the edges with an approximate 51.4 mm pupil-to-visor distance. It uses the reference 64 mm IPD and neutral gaze even when the test IPD changes. Beyond ±50° it holds the last sample. The close view retains its own brow and legacy seal. Padding, eye relief, visor refraction and head-to-gaze motion would need a fitted helmet to calibrate further.

For pupil diameter p in metres, object distance z and accommodation distance A, the paraxial blur diameter is approximately p × |1/z − 1/A| radians. The film shaders use **radius** at 720 lines, then scale by height. Both receive aperture = 180 × projection[5] × p/A and focus = A. They multiply by |1−A/z|. The native and WebGL paths retain the existing gather, depth rejection, 32 px reference cap in optical mode and explicit photographic lens override.

| At 810 lines and 35 m focus | Model result |
|---|---:|
| Steering hub range / view-axis depth | 443 / 420 mm |
| Hub elevation | 30.2° down |
| Hub angular blur at 3 mm, using true range | 0.383° |
| Hub projected diameter at pupils 2 / 3 / 5 mm | 3.32 / 4.98 / 8.30 px |
| Wheel mesh diameter range at 3 mm, 51,308 vertices | 4.62–5.50 px |
| Nominal post diameter of blur at 3 mm | 3.43 px |

These are predicted diameters before tone mapping, temporal filtering, sharpening and barrel distortion. The renderer approximates off-axis range with axial depth. Changing focus to the hub depth drives its geometric blur to zero. Reading a dash involves a change of gaze and accommodation. Use the focus control to inspect that tradeoff.

## Checks and reproduction

Run from the patched repository root with Node 24. The geometry test uses the vendored Three.js, the actual car, helmet, controls and CSV. It has no package installation step.

```sh
node tools/optics-bench.mjs > optics-results.json
# Optional Linux check with Python 3, libEGL, libGLESv2 and Mesa
python3 tools/optics-es.py
```

**Executed.** All 192 silhouette edge comparisons passed against independent Three.js ray/triangle intersections. Maximum error was 0.0479 mm on the carrier plane, below the 0.5 mm test limit. The sample covers eight heights from 735 to 870 mm, both eyes, both edges and six conditions including IPDs 55/64/75 mm, fixes 0.9–100 m and opposing head rotations with ±22 mm ride. A rigid world transform gave the same mask. The Linux smoke test compiled the generated GLSL helpers and read back [0,128,0,0,128,0] across the post and [0,251,0] through the helmet on Mesa llvmpipe OpenGL ES 3.2.

The ray test also samples 18 × 15 points on the actual lamp dimensions, 120 × 60 mm, centred 10 m ahead at 310 mm above the chassis datum. Through the centre, both eyes see all 270 points past the post. At either ±0.5 m lateral displacement, one eye sees all 270 and one sees none. This is geometric coverage, separate from the archived RGB experiment.

**Pending hardware validation.** The full browser benchmark is supplied for both WebGL and WebGPU. Neither browser renderer was run here. The test uses the repository's macOS Google Chrome launcher and requires hardware WebGPU for the native pass. Start the local server, then run the benchmark in a second terminal.

```sh
python3 -m http.server 8765 --bind 127.0.0.1
```

```sh
node tools/optics-render.mjs optics-results
# To isolate one renderer, append webgl or webgpu to that command.
```

The benchmark forces each renderer, starts a seeded standard M-204 storm grid, pauses during countdown, aligns a real rival lamp and locks the camera at 1440 × 810, DPR 1. It disables barrel distortion for exact ROI prediction. It compares clear, solid, legacy fade, binocular and repeat-clear on the same optical camera with fixed 10 m fixation and 35 m focus. Each variant resets temporal history and settles for 16 draws. The script writes PNGs, per-pixel margins and a JSON summary including the matrices, browser and failures. It also switches to Chase. The crop follows the projected lamp centre in this new fixture. Its absolute coordinates can differ from the December crop.

The regression gates are engineering targets. Require at least five clear pixels, repeat drift within the larger of three pixels or 10%, below 25% solid retention and at least 90% binocular retention centrally. Require decreased summed red margin at both side positions. Inspect dated runs for rain, exposure and temporal variation. A missing backend or failed gate exits nonzero. Compare frame times on mobile and desktop and check the moving wheel, upper joints and camera cuts visually. The extra depth-of-field samples and large transparent footprint may be costly.

For manual driving, append `?visor#m-204-storm` to the served root. Add options before the hash. Use `&webgl` or `&webgpu` to force a backend, `&halo=clear`, `&halo=solid` or `&halo=legacy` for centred controls, or `&left` and `&right` for physical pinholes. Set `&ipd=64&pupil=3&fix=35&focus=35` in mm, mm, m and m. The post uses one fixation plane for all background objects. Its lighting and depth test use a flat carrier, and the extreme joints can depart from the one-interval-per-row assumption. Transparent edges retain the motion of what lies behind them.

## Evidence behind the assumptions

- [Dodgson, Variation and extrema of human interpupillary distance](https://www.neildodgson.com/pubs/EI5291A-05.pdf) supports varying IPD. The game's eye mounts determine the chosen default.
- [Cook and Gillam, Depth of monocular elements in a binocular scene](https://pubmed.ncbi.nlm.nih.gov/14769070/) explains why one-eye visibility carries depth information.
- [Strasburger et al., Blur Unblurred](https://pmc.ncbi.nlm.nih.gov/articles/PMC5946648/) derives the pupil and dioptre approximation and its limits.
- [Watson and Yellott, A unified formula for light-adapted pupil size](https://hsi.arc.nasa.gov/publications/watson_formula_pupilsize.pdf) explains the effects of luminance, field size and age. The game lacks calibrated retinal illumination.

"""Build the race recordings. See audio/README.md for sources and licenses."""
import base64
from pathlib import Path
import subprocess
import sys

import numpy as np
from scipy import signal
from scipy.ndimage import gaussian_filter1d, median_filter, uniform_filter1d

src = Path(sys.argv[1])
dest = Path(__file__).resolve().parents[1] / 'audio'
rate = 24000


def decode(name, start, length, channels):
    data = subprocess.check_output(['ffmpeg', '-v', 'error', '-ss', str(start), '-i', src / name,
                                    '-t', str(length), '-ac', str(channels), '-ar', str(rate), '-f', 'f32le', '-'])
    return np.frombuffer(data, '<f4').reshape(-1, channels)


def save(name, data, credit, loops=None):
    # Classic scripts also work when opening index.html directly from disk.
    layout = 'document.currentScript.loops=' + str(loops) + ';\n' if loops else ''
    (dest / (name + '.js')).write_text('// ' + credit + ' See audio/README.md.\n'
        + layout + 'document.currentScript.bank="' + base64.b64encode(data).decode() + '";\n')


def filter_audio(x, band, mode):
    return signal.sosfiltfilt(signal.butter(4, band, mode, fs=rate, output='sos'), x, axis=0)


def seam(x, n):
    t = np.linspace(0, np.pi, n)[:, None]
    x[-n:] += (x[:n] - x[-n:]) * (.5 - .5 * np.cos(t))
    return x[n:]


def driver_mic(mid, side):
    # In these trackside takes each car crosses the stereo field. Keep the
    # short pressure changes, but let the game's microphones place the engine.
    def average(x, cycles):
        width = int(320 * cycles)
        w = signal.windows.gaussian(8 * width + 1, width)
        return signal.fftconvolve(x, w / w.sum(), mode='same')

    def level(x):
        energy = average(x * x, 2)
        return x * np.clip(np.mean(x*x) / np.maximum(1e-8, energy), .14, 3)**.25

    def balance(x):
        # Separate the crank, the exhaust and the air over the microphones.
        lo = signal.sosfiltfilt(signal.butter(2, 4, fs=320, output='sos'), x)
        hi = x - signal.sosfiltfilt(signal.butter(2, 18, fs=320, output='sos'), x)
        return 1.08 * level(lo) + .88 * level(x - lo - hi) + 1.12 * level(hi)

    mid, side = balance(mid), balance(side)
    # Track the first few harmonics of a bank over a single crank turn.
    # Share some of each pulse across takes, retaining the recorded variations.
    aligned = mid.copy()
    for order, amount in enumerate([.295, .28, .23, .16, .11, .06, .03, .02], 1):
        angle = (2 * np.pi * 5 * order / 320) * np.arange(len(mid))
        wave = np.exp(1j * angle)
        tone = average(2 * wave.conj() * mid, .5)
        pressure = (.74 if order == 1 else 1) * abs(tone) * np.exp(-.39j * (order if order > 1 else 0))
        aligned += amount * ((pressure - tone) * wave).real

    # Remove local left/right bias without narrowing the stereo image.
    aligned /= np.std(aligned)
    side -= aligned * average(aligned * side, 3) / np.maximum(1e-8, average(aligned * aligned, 3))
    return np.column_stack([aligned, side * 1.14])


def crank(name, start, end, guide, band, width, blur, cycles, mono=False, mic=None):
    # Follow the tone of one exhaust bank. Demodulating along its measured
    # frequency curve isolates it from the other tones in a passing car.
    x = decode(name + ('.mp3' if mono else '.ogg'), start, end - start, 1 if mono and mic is None else 2)
    x = (x if mic is None else x[:, mic:mic+1]).astype(float)
    t = np.arange(len(x)) / rate + start
    ref = np.cumsum(np.interp(t, *zip(*guide))) / rate
    z = filter_audio(x.mean(axis=1) * np.exp(-2j * np.pi * ref), width, 'lowpass')
    phase = ref + np.unwrap(np.angle(z)) / (2 * np.pi)
    angle = (ref + gaussian_filter1d(phase - ref, blur)) / 5
    first = np.ceil(angle[0])
    if not np.all(np.diff(angle) > 0) or first + cycles > angle[-1]:
        raise ValueError(f'Cannot track all {cycles} cycles in {name} at {start}s')

    # The game supplies distance and volume. Keep variations within a rev.
    x = filter_audio(x, band, 'bandpass')
    envelope = uniform_filter1d(np.mean(x*x, axis=1), int(rate * (0.10 if mono else 0.23)))
    x /= np.sqrt(np.maximum(0.00008 if mono else 0.001, envelope[:, None]))

    # At 320 stereo frames per cycle each of the five pulses occupies 64.
    # Subtract part of the repeating tone to leave room for the live pipes.
    pos = first + np.arange(cycles * 320) / 320
    if mono:
        # The trackside cars carry the main firing tone themselves. Their
        # positions, air absorption and Doppler all come from the game.
        sample = np.interp(pos, angle, x[:, 0])
        if mic is not None:
            # Subtract the steady note of the close mic. Keep the changes
            # from one firing to the next as the driver lifts off.
            turns = (sample / np.std(sample)).reshape(-1, 320)
            sample = (turns - .96 * gaussian_filter1d(turns, 5, axis=0)).ravel()
        return sample / np.std(sample)
    left, right = [np.interp(pos, angle, c) for c in x.T]
    mid = (left + right) * 0.5
    pulses = mid.reshape(-1, 64)
    pulses -= 0.8 * pulses.mean(axis=0)
    return driver_mic(mid, (left - right) * .5)


def wake(passes):
    # Remove the narrow peaks of the passing engine. Air speed and angle
    # control the level of the remaining wash in the game.
    parts = []
    n = rate // 10
    for name, start, *_ in passes:
        x = decode(name + '.mp3', start + .05, .9, 1)[:, 0].astype(float)
        x = filter_audio(x, [670, 9350], 'bandpass')
        _, _, z = signal.stft(x, fs=rate, nperseg=480, noverlap=360)
        magnitude = abs(z)
        floor = median_filter(magnitude, size=(15, 3))
        z *= np.minimum(1, 1.15 * floor / np.maximum(1e-8, magnitude))
        y = signal.istft(z, fs=rate, nperseg=480, noverlap=360)[1]
        y /= np.sqrt(np.maximum(1e-8, uniform_filter1d(y * y, n)))
        parts.append(y)
    fade = np.linspace(0, np.pi / 2, n)
    for i, x in enumerate(parts):
        x[-n:] = np.cos(fade) * x[-n:] + np.sin(fade) * parts[(i + 1) % len(parts)][:n]
    return np.concatenate([x[n:] for x in parts])


def afterfires():
    # 80 ms each. Subtract the sustained engine note either side of the
    # attack so the game's crank still sets the pitch through a shift.
    def isolate(name, start, channel):
        shift = name == '350672'
        x = decode(name + '.mp3', start - .05, .16, 2)[:, channel].astype(float)
        x = filter_audio(x, [98 if shift else 84, 9500], 'bandpass')
        _, _, z = signal.stft(x, fs=rate, nperseg=240, noverlap=192)
        bed = np.median(abs(z[:, np.r_[0:19, 53:76]]), axis=1)
        ratio = bed[:, None] * (1.55 if shift else 1.28) / np.maximum(1e-10, abs(z))
        z *= np.clip(1 - ratio**2, 0, 1)
        y = signal.istft(z, fs=rate, nperseg=240, noverlap=192)[1][1200:3120]
        y[:75] *= np.sin(np.linspace(0, np.pi / 2, 75))**2
        y[-1250:] *= np.cos(np.linspace(0, np.pi / 2, 1250))**2
        return y * (.181 / max(abs(y).max() * .194, np.std(y[:480])))

    # Three shifts at the Nürburgring, then nine releases at the rear mic of the R8.
    shifts = [(1.625, 0), (10.359, 1), (38.826, 1)]
    lifts = [61.822, 6.116, 59.997, 60.173, 66.424, 66.702, 67.955, 68.486, 72.011]
    return np.concatenate([isolate('350672', t, c) for t, c in shifts]
                          + [isolate('457733', t, 1) for t in lifts])


def grid(takes, mono, wash, pops, upper, credit):
    # Short takes of every engine for slow connections. Stagger the lengths
    # so the engine recordings and air repeat at different times. Join on
    # whole crank cycles, keeping the same order and channels as engine.js.
    loops, data = [], []
    def add(x, short):
        loops.append([x.size, short.size])
        data.append(np.clip(np.rint(short.ravel() / 256), -128, 127).astype('i1'))

    def excerpt(x, at, count):
        a = at * 320
        clip = x[a:a + (count + 3) * 320].copy().reshape((count + 3) * 320, -1)
        add(x, seam(clip, 3 * 320) * 7500)

    for x, start, count in zip(takes, [76, 50, 169, 141], [13, 11, 19, 17]):
        excerpt(x, start, count)
    for x, count in zip(mono, [13, 17, 11, 19]):
        excerpt(x, 48, count)
    add(wash, seam(wash[:9600, None].copy(), 1920) * 7500)
    add(pops, pops * 32767)
    excerpt(upper, 54, 11)
    save('grid', np.concatenate(data).tobytes(), credit, loops)


def engine():
    # Times in the originals (s) and measured bank frequencies (Hz).
    takes = [
        crank('fw', 3.75, 6.24, [(3.75, 160), (3.95, 166), (4.25, 188), (4.55, 235),
              (4.85, 258), (5.15, 280), (5.65, 322), (5.95, 346), (6.3, 390)], [106, 4500], 22, 192, 132),
        crank('fw', 6.31, 7.93, [(6.31, 342), (6.65, 345), (7.33, 360), (7.9, 350)],
              [155, 6800], 19, 210, 113),
        crank('rb', 17.62, 21.26, [(17.62, 595), (18.2, 677), (18.76, 652), (19.78, 627),
              (20.45, 620), (20.87, 601), (21.26, 615)], [144, 8900], 72, 161, 462),
        crank('str', 18.18, 21.13, [(18.18, 645), (18.47, 680), (19.5, 680), (20.45, 650), (21.13, 632)],
              [110, 8300], 59, 146, 395),
    ]
    # The same microphone at Suzuka. Follow each bank through the pass so
    # the recording brings the timbre of the car without the pitch sweep.
    passes = [
        ('14830', 1.70, 2.87, [(1.65, 870), (1.88, 828), (2.02, 778), (2.16, 707),
                               (2.30, 646), (2.44, 612), (2.58, 592), (2.87, 584)]),
        ('14829', 1.28, 2.55, [(1.27, 969), (1.46, 945), (1.60, 893), (1.74, 735),
                               (1.88, 658), (2.02, 611), (2.16, 597), (2.44, 579), (2.70, 570)]),
        ('14832', 0.79, 1.97, [(0.79, 965), (0.90, 939), (1.04, 875), (1.18, 768),
                               (1.32, 700), (1.46, 663), (1.60, 644), (1.90, 622), (2.03, 610)]),
        ('14828', 1.45, 2.62, [(1.45, 865), (1.60, 847), (1.74, 810), (1.88, 727),
                               (2.02, 630), (2.16, 593), (2.30, 574), (2.58, 565)]),
    ]
    mono = [crank(*p, [200, 7500], 77, 93, 148, mono=True) for p in passes]
    upper = crank('457733', 48.1, 52.72, [(48.1, 170.4), (51.2, 169), (52.72, 170)],
                  [80, 3400], 12, 164, 138, mono=True, mic=0)
    wash, pops = wake(passes), afterfires()
    bank = np.concatenate([np.concatenate(takes).ravel(), *mono, wash])
    pcm = np.clip(np.concatenate([bank * 7500, pops * 32767, upper * 7500]), -32767, 32767).astype('<i2')
    credit = ('Goodwood V10s by Edvvc (adapted under CC BY-SA 3.0). '
              'Suzuka by Heigh-hoo and Nürburgring by Dominik_W (CC0). Audi R8 by Jonas Jocys (edited, CC BY 4.0).')
    save('engine', pcm.tobytes(), credit)
    grid(takes, mono, wash, pops, upper, credit)


def field():
    clips = []

    def loop(name, start, length, cutoff):
        x = decode(name + '.mp3', start, length + 1, 2)
        assert len(x) == rate * (length + 1), name
        x = filter_audio(x, cutoff, 'highpass')
        if name in ('puddles', 'circle'):
            # Remove the passing car's volume change. The game supplies its own.
            x /= np.sqrt(np.maximum(1e-8, uniform_filter1d(np.mean(x*x, axis=1), rate // 4)[:, None]))
        x = seam(x, rate)
        x *= .115 / np.std(x)
        clips.append(np.pad(np.tanh(x), ((3000, 3000), (0, 0)), mode="wrap"))

    for name, start in [('birds', 2), ('wind', 3), ('sea', 1), ('city', 2), ('rain', 8), ('crowd', 1)]:
        loop(name, start, 12, 60 if name == 'wind' else 95)

    # One more 12.25 s slot. The three shorter sounds each have their own guards.
    loop('gravel', 19, 7, 330)
    loop('puddles', 1.6, 3, 1100)
    hit = filter_audio(decode('metal.mp3', 0.10, 1.5, 2), [235, 7800], 'bandpass')
    hit[:120] *= np.linspace(0, 1, 120)[:, None]
    hit[-2400:] *= np.linspace(1, 0, 2400)[:, None]
    clips.append(np.pad(np.tanh(hit * (0.18 / np.std(hit))), ((3000, 3000), (0, 0))))
    loop('circle', 3.25, 6, 680)

    # Two parts rubbing. Keep the dry surface and the tire chatter
    # on separate channels so the game can move them at different speeds.
    def friction(name, t, duration, band):
        x = filter_audio(decode(name + '.mp3', t, duration, 1), band, 'bandpass')
        return x * (0.17 / np.std(x))

    dry = friction('640592', 8.88, 1.18, [460, 6500])
    hiss = friction('640592', 41.2, .92, [460, 6500])
    surface = seam(np.concatenate([dry, hiss]), 3600)
    surface = seam(np.roll(surface, 3600 - len(dry), axis=0), 3600)
    rubber = seam(friction('450257', 6.78, 1.18, [160, 5000]), 6720)
    body = np.tile(rubber, (2, 1))
    clips.append(np.pad(np.tanh(np.column_stack([surface, body])), ((3000, 3000), (0, 0)), mode="wrap"))

    data = subprocess.check_output(['ffmpeg', '-v', 'error', '-f', 'f32le', '-ar', str(rate), '-ac', '2',
        '-i', '-', '-b:a', '80k', '-f', 'mp3', '-'], input=np.concatenate(clips).astype('<f4').tobytes())
    save('field', data, 'Twelve CC0 recordings.')


engine()
if '--engine' not in sys.argv:
    field()

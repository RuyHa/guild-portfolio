"""Render an original 32-bar Christmas music-box waltz. Requires numpy and ffmpeg.
No recordings, samples, existing song melodies, or external services are used.
Run from the repository root: python3 scripts/audio/render-winter-bgm.py
"""
from pathlib import Path
import subprocess
import tempfile
import wave
import numpy as np

RATE = 44100
BEAT = 60 / 84
BARS = 32
LENGTH = BARS * 3 * BEAT
out = np.zeros((round(LENGTH * RATE), 2), dtype=np.float64)
rng = np.random.default_rng(1225)

def hz(midi):
    return 440 * 2 ** ((midi - 69) / 12)

def mix(sound, start, level, pan=0):
    index = int(round(start * RATE))
    # Wrap tails into the next repetition to preserve the natural reverb at the loop seam.
    indices = (np.arange(len(sound)) + index) % len(out)
    stereo = np.array([np.sqrt((1-pan)/2), np.sqrt((1+pan)/2)])
    for channel in range(2):
        np.add.at(out[:, channel], indices, sound * level * stereo[channel])

def note(midi, start, duration, level, instrument="bell", pan=0):
    t = np.arange(round(duration * RATE)) / RATE
    f = hz(midi)
    if instrument == "bell":
        tone = (np.sin(2*np.pi*f*t)*np.exp(-t/1.05)
                + .28*np.sin(2*np.pi*f*2*t)*np.exp(-t/.45)
                + .085*np.sin(2*np.pi*f*3.99*t)*np.exp(-t/.18))
        tone *= np.minimum(t/.008, 1)
    elif instrument == "harp":
        tone = (np.sin(2*np.pi*f*t)+.20*np.sin(2*np.pi*f*2*t)+.07*np.sin(2*np.pi*f*3*t))
        tone *= np.minimum(t/.015, 1) * np.exp(-t/.48)
    elif instrument == "pad":
        tone = .5*(np.sin(2*np.pi*f*t)+np.sin(2*np.pi*f*1.002*t)) + .08*np.sin(2*np.pi*f*2*t)
        tone *= np.minimum(t/.35, 1)*np.minimum((duration-t)/.65,1)
    else:
        tone = np.sin(2*np.pi*f*t) * np.minimum(t/.025,1) * np.exp(-t/.6)
    tone *= np.minimum((duration-t)/.025, 1)
    mix(tone, start, level, pan)
    if instrument in ("bell", "harp"):
        for delay, gain in [(.13,.12),(.27,.075),(.43,.04)]:
            mix(tone, start+delay, level*gain, -pan*.8)

# G-major: a lilting A theme, a higher answering phrase, a quiet bridge, then home.
# Each measure is explicitly composed here as (pitch, beat duration).
melody = [
 [(74,1),(79,.5),(78,.5),(76,1)], [(74,.5),(71,.5),(69,1),(74,1)],
 [(71,1),(74,1),(76,.5),(74,.5)], [(72,1),(71,.5),(69,.5),(67,1)],
 [(69,.5),(72,.5),(76,1),(74,1)], [(72,1),(69,1),(66,.5),(69,.5)],
 [(71,1),(74,.5),(79,.5),(78,1)], [(76,1),(74,1),(None,1)],
 [(79,1),(83,.5),(81,.5),(79,1)], [(78,.5),(76,.5),(74,1),(78,1)],
 [(76,1),(79,1),(83,.5),(81,.5)], [(79,1),(76,.5),(74,.5),(72,1)],
 [(74,.5),(76,.5),(79,1),(76,1)], [(78,1),(74,1),(69,1)],
 [(71,.5),(74,.5),(79,1),(76,.5),(74,.5)], [(71,1),(67,1),(None,1)],
 [(76,1),(74,.5),(71,.5),(69,1)], [(72,1),(76,1),(74,1)],
 [(71,.5),(74,.5),(78,1),(76,1)], [(74,1),(71,1),(None,1)],
 [(72,.5),(76,.5),(79,1),(76,1)], [(74,1),(72,.5),(69,.5),(66,1)],
 [(69,1),(74,.5),(78,.5),(76,1)], [(74,2),(None,1)],
 [(74,.5),(79,.5),(83,1),(81,.5),(79,.5)], [(78,1),(74,1),(69,1)],
 [(71,.5),(74,.5),(76,1),(79,1)], [(76,1),(72,.5),(71,.5),(69,1)],
 [(72,.5),(76,.5),(79,1),(76,1)], [(78,.5),(76,.5),(74,1),(69,1)],
 [(71,1),(74,.5),(79,.5),(78,.5),(76,.5)], [(74,1),(71,1),(69,1)],
]
chords = [
 (43,55,59,62),(38,54,57,62),(40,55,59,64),(36,55,60,64),
 (45,57,60,64),(38,54,57,62),(43,55,59,62),(38,54,57,62),
 (43,55,59,62),(38,54,57,62),(40,55,59,64),(36,55,60,64),
 (45,57,60,64),(38,54,57,62),(43,55,59,62),(43,55,59,62),
 (40,55,59,64),(36,55,60,64),(47,54,59,62),(40,55,59,64),
 (36,55,60,64),(45,57,60,64),(38,54,57,62),(38,54,57,62),
 (43,55,59,62),(38,54,57,62),(40,55,59,64),(36,55,60,64),
 (45,57,60,64),(38,54,57,62),(43,55,59,62),(38,54,57,62),
]
for bar, (phrase, chord) in enumerate(zip(melody, chords)):
    at = bar * 3 * BEAT
    beat = 0
    for pitch, beats in phrase:
        if pitch is not None:
            note(pitch, at+beat*BEAT, 2.7, .145 if bar<16 or bar>=24 else .12, pan=.12*np.sin(bar))
        beat += beats
    assert beat == 3
    note(chord[0],at,1.4,.11,"bass",-.12)
    for step,pitch in enumerate([chord[1],chord[2],chord[3],chord[2],chord[1],chord[3]]):
        note(pitch,at+step*.5*BEAT,1.2,.052,"harp",(-1 if step%2 else 1)*.30)
    if bar % 2 == 0:
        for pitch in chord[1:]:
            note(pitch,at,5.5*BEAT,.024,"pad",.12)
    # A soft sleigh-bell jingle on the offbeats, behind the melody.
    for beat in [1,2]:
        t=np.arange(round(.16*RATE))/RATE
        shimmer=sum(np.sin(2*np.pi*f*t+rng.random()*6.28) for f in [3400,4387,5931,7121])/4
        shimmer *= np.exp(-t/.032)*np.minimum(t/.003,1)*np.minimum((.16-t)/.01,1)
        mix(shimmer,at+beat*BEAT,.014,.45 if beat==1 else -.45)
    if bar in [7,15,23,31]:
        note(86,at+2.5*BEAT,2.1,.035,"bell",-.3)

out *= min(1, .82/np.max(np.abs(out)))
# A tiny seam smoothing avoids clicks without a noticeable pause between loops.
edge=round(.004*RATE)
out[:edge] *= np.linspace(.15,1,edge)[:,None]
out[-edge:] *= np.linspace(1,.15,edge)[:,None]
peak=float(np.max(np.abs(out))); rms=float(np.sqrt(np.mean(out*out)))
assert np.isfinite(out).all() and 0.02 < rms < .25 and peak < .95
root=Path(__file__).resolve().parents[2]
target=root/'frontend/src/islands/audio/winter-plaza.mp3'
target.parent.mkdir(parents=True,exist_ok=True)
with tempfile.TemporaryDirectory() as tmp:
    wav=Path(tmp)/'winter-plaza.wav'
    with wave.open(str(wav),'wb') as f:
        f.setnchannels(2);f.setsampwidth(2);f.setframerate(RATE)
        f.writeframes((out*32767).astype('<i2').tobytes())
    subprocess.run(['ffmpeg','-hide_banner','-loglevel','error','-y','-i',str(wav),'-codec:a','libmp3lame','-b:a','96k','-metadata','title=Winter Plaza — music box waltz',str(target)],check=True)
print(f'{target.name}: {LENGTH:.2f}s, {target.stat().st_size} bytes, peak={peak:.3f}, RMS={rms:.3f}')

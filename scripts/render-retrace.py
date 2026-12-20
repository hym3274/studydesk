"""Optional offline master for RE:TRACE. Uses NumPy, SciPy and ffmpeg.
Run from the repo root to regenerate flight.mp3. Other arrangements use
--boss (pursuit), --finale (orbital fight) or --home (return flight).
Never run by Vite or the game.
Tempo 192, 24 bars in E minor. Every gate falls on a four-bar boundary.
"""
from argparse import ArgumentParser
from pathlib import Path
import subprocess

import numpy as np
from scipy import signal
from scipy.ndimage import uniform_filter1d

parser = ArgumentParser()
version = parser.add_mutually_exclusive_group()
version.add_argument('--boss', action='store_true')
version.add_argument('--finale', action='store_true')
version.add_argument('--home', action='store_true')
args = parser.parse_args()
boss, finale, home = args.boss, args.finale, args.home
rate = 44100
step = 60 / 192 / 4  # sixteenths
rng = np.random.default_rng(429)
mix = np.zeros((int(32.5 * rate), 2))
kit, guitars, lead, bass = (np.zeros_like(mix) for _ in range(4))


def seconds(duration):
    return np.arange(round(rate * duration)) / rate


def gain_db(db):
    return 10 ** (db / 20)


def filt(x, kind, hz, poles=2):
    return signal.sosfilt(signal.butter(poles, hz, kind, fs=rate, output='sos'), x, axis=0)


def peak(x, hz, q, db):
    b, a = signal.iirpeak(hz, q, fs=rate)
    return x + (gain_db(db) - 1) * signal.lfilter(b, a, x, axis=0)


def put(bus, beat, x, level, pan=0):
    start = max(0, round(rate * beat * step))
    block = bus[start:start+len(x)]
    block += x[:len(block), None] * (level * np.sqrt([1-pan, 1+pan]))


def tune(midi):
    return 440 * 2 ** ((midi-69)/12)


def string(t, pitch, detune, mute=False, solo=False, slide=0, bend=0):
    # Model picked string partials, varying pick position, pitch scoop and damping.
    pick = rng.uniform(.115, .22)
    attack = (.46 if solo else .21) * np.exp(-t*58)
    delta = attack + detune + slide * np.exp(-t*42)
    if solo:
        delta += .19*np.sin(2*np.pi*6.2*t)*np.clip((t-.07)*6, 0, 1)
        delta += bend*np.clip((t-.032)*10, 0, 1)
    phase = np.cumsum(tune(pitch+delta)) * (2*np.pi/rate)
    wave = np.zeros_like(t)
    for i in range(1, min(32, int(8500/tune(pitch)))+1):
        decay = (.64 if solo else 1.2) + i*.51 + (23 if mute else 0)
        amp = np.sin(i*np.pi*pick)*np.cos(i*.099) / (i**1.21)
        wave += amp*np.sin(i*(1+.000005*i*i)*phase)*np.exp(-decay*t)
    wave += rng.normal(size=t.size)*.064*np.exp(-t*175)
    return wave*np.minimum(t*2100, 1)


def cabinet(x, solo=False):
    # Two gain stages and a closed cabinet response. Oversample before clipping.
    x = filt(x,'highpass',128 if solo else 89)
    x = peak(x,1140,.91,6)
    x = signal.resample_poly(x, 2, 1)
    x = np.tanh(x*6)
    x = np.tanh((x+.09*x*x)*2.8)
    x = signal.resample_poly(x, 1, 2)
    x = filt(x,'highpass',118 if solo else 80)
    x = peak(x,295,1.3,-4)
    x = peak(x,870,1.2,3 if solo else -1)
    x = peak(x,1680,1.8,3)
    x = peak(x,3210,2,1 if solo else 3)
    x = peak(x,4140,2.5,-6)
    return filt(x,'lowpass',4400 if solo else 5250,5)


def chord(pos, root, length, mute):
    for side in [-1,1]:
        t = seconds(length*step)
        raw = np.zeros_like(t)
        for j, note in enumerate([root,root+7,root+12]):
            offset = round(j*rate*rng.uniform(.001,.0037))
            raw[offset:] += string(t[:len(t)-offset],note,side*.035+rng.uniform(-.026,.026),mute)
        env = np.minimum((t[-1]-t)*55,1) * (np.exp(-t*7) if mute else 1)
        put(guitars,pos+rng.uniform(-.042,.047),cabinet(raw)*env,.139 if mute else .119,side*.89)


def melody(pos, note, length, slide=0, bend=0, harmony=False):
    t = seconds(length*step+.032)
    raw = string(t,note,.04 if harmony else -.012,solo=True,slide=slide,bend=bend)
    env = np.clip((t[-1]-t)*20,0,1)
    put(lead,pos+(.095 if harmony else 0),cabinet(raw,True)*env,
        .111 if harmony else .212,.39 if harmony else -.09)


def bass_note(pos, note, length):
    t = seconds(length*step+.01)
    phase = 2*np.pi*tune(note-12)*(t+.00042*(1-np.exp(-t*60)))
    x = np.sin(phase)+.41*np.sin(2*phase)+.19*np.sin(3*phase)+.16*np.sin(5*phase)
    env = np.minimum(t*1000,1)*np.minimum((t[-1]-t)*62,1)*np.exp(-1.6*t)
    put(bass,pos,np.tanh(1.8*x)*env,.24)


def drum(pos, kind, level=1, pan=0):
    t = seconds(1.64 if kind=='crash' else .55)
    noise = rng.normal(size=len(t))
    if kind=='kick':
        x = np.sin(2*np.pi*(54*t+.96*(1-np.exp(-t*108))))*np.exp(-t*13)
        x += .54*filt(noise,'bandpass',[2200,5200])*np.exp(-t*190)
        x = .74*np.tanh(x*2)
    elif kind=='snare':
        x = np.sin(2*np.pi*(185*t+.46*(1-np.exp(-t*83))))*np.exp(-t*22)
        x += .33*np.sin(2*np.pi*342*t)*np.exp(-t*32)
        x += .62*filt(noise,'bandpass',[1180,10500])*np.exp(-t*13.4)
        x = .56*np.tanh(2.3*x)
    elif kind.startswith('tom'):
        tone = int(kind[3:])
        x = .65*np.sin(2*np.pi*(tone*t+.64*(1-np.exp(-t*42))))*np.exp(-t*10)
        x += .22*noise*np.exp(-t*103)
    else:
        decay = {'crash':2.65, 'open':10, 'hat':37}[kind]
        x = filt(noise,'highpass',4800 if kind=='crash' else 6900,3)
        for hz in [4260,5103,6543,8548,10325,12764]:
            x = peak(x,hz,24,3.2)
        x = filt(x,'lowpass',14300)*np.exp(-decay*t)*(.155 if kind=='crash' else .127)
    put(kit,pos,x*np.minimum(1,130*(t[-1]-t)),level,pan)


# Each row holds eight bars. The second phrase answers the first a fifth higher.
roots = [40,36,43,38,40,36,38,35,36,38,40,43,36,33,35,35,40,36,43,38,36,38,35,35]
hooks = [
    [(76,3),(71,1),(74,2),(76,2),(79,4),(76,2),(74,2)],
    [(72,6),(71,2),(67,2),(69,2),(71,2),(72,2)],
    [(74,3),(71,1),(67,2),(71,2),(79,4),(78,2),(76,2)],
    [(74,7),(0,1),(69,2),(71,2),(74,2),(78,2)],
    [(76,2),(79,2),(83,4),(81,2),(79,2),(76,4)],
    [(79,6),(76,2),(72,2),(74,2),(76,2),(79,2)],
    [(78,3),(76,1),(74,4),(76,2),(78,2),(81,2),(79,2)],
    [(78,6),(75,2),(71,4),(0,2),(74,1),(75,1)],
    [(76,6),(74,2),(72,6),(67,2)],
    [(69,3),(71,1),(74,4),(78,4),(81,4)],
    [(83,8),(79,3),(78,1),(76,2),(74,2)],
    [(71,3),(74,1),(79,6),(78,2),(76,2),(74,2)],
    [(72,4),(76,4),(79,4),(83,2),(81,2)],
    [(81,3),(79,1),(76,4),(72,2),(74,2),(76,2),(79,2)],
    [(78,4),(75,4),(71,2),(75,2),(78,2),(81,2)],
    [(83,8),(0,4),(71,1),(74,1),(75,1),(78,1)]
]
hooks += hooks[:4] + [hooks[12],hooks[6],hooks[14],[(83,6),(81,2),(79,2),(78,2),(75,2),(71,2)]]
if boss:
    # Keep the original lead's opening interval. Answer it with a descending
    # harmonic-minor line, syncopated pedal notes and two bars of double kicks.
    roots = [40,40,36,35,40,43,36,35,33,36,38,35,33,36,35,35,40,36,33,35,40,36,38,35]
    hooks = [
        [(76,2),(71,1),(76,1),(79,2),(78,2),(76,2),(71,1),(76,1),(83,4)],
        [(81,2),(79,2),(78,3),(76,1),(75,4),(71,2),(75,2)],
        [(76,4),(72,2),(76,2),(79,3),(76,1),(72,2),(67,2)],
        [(71,6),(75,2),(78,2),(81,2),(83,2),(75,2)],
        [(76,2),(71,1),(76,1),(79,2),(78,2),(76,2),(71,1),(76,1),(88,4)],
        [(86,4),(83,2),(79,2),(74,3),(76,1),(79,2),(83,2)],
        [(84,6),(83,2),(79,4),(76,2),(72,2)],
        [(75,4),(71,2),(75,2),(78,2),(81,2),(83,1),(81,1),(78,1),(75,1)],
        [(76,8),(72,2),(76,2),(81,4)],
        [(79,6),(76,2),(72,2),(71,2),(72,2),(76,2)],
        [(81,8),(78,3),(76,1),(74,2),(78,2)],
        [(75,6),(71,2),(78,4),(75,4)],
        [(76,4),(81,4),(84,6),(83,2)],
        [(84,3),(83,1),(79,4),(76,2),(79,2),(84,4)],
        [(83,3),(81,1),(78,4),(75,2),(71,2),(75,2),(78,2)],
        [(83,6),(0,2),(83,1),(81,1),(78,1),(75,1),(71,2),(75,2)]
    ]
    hooks += [hooks[0], hooks[2], hooks[8], hooks[3], hooks[4], hooks[6], hooks[10], hooks[7]]

if finale:
    # The coast's first two bars return over double kicks. The second guitar
    # answers on the opposite side, then both climb in thirds over a B pedal.
    opening = hooks[:]
    roots = [40,36,43,38,40,36,38,35,33,36,43,38,33,36,38,35,40,36,43,38,36,38,35,35]
    hooks = opening[:2] + [
        [(74,2),(79,2),(83,4),(86,3),(83,1),(81,2),(79,2)],
        [(78,4),(81,2),(78,2),(74,4),(76,2),(78,2)],
        [(79,3),(76,1),(79,2),(83,2),(88,5),(86,1),(83,2)],
        [(84,4),(83,2),(79,2),(76,4),(79,2),(81,2)],
        [(81,3),(78,1),(74,2),(76,2),(78,2),(79,2),(81,2),(86,2)],
        [(83,6),(78,2),(75,2),(71,2),(78,2),(75,2)],
        [(76,8),(72,3),(76,1),(81,4)],
        [(79,6),(76,2),(72,4),(76,2),(79,2)],
        [(83,8),(86,4),(83,2),(79,2)],
        [(81,6),(78,2),(74,2),(78,2),(81,2),(86,2)],
        [(84,6),(83,2),(81,4),(76,4)],
        [(79,4),(76,4),(72,2),(76,2),(79,2),(84,2)],
        [(86,4),(81,4),(78,3),(79,1),(81,2),(84,2)],
        [(83,6),(78,2),(75,2),(71,2),(74,1),(75,1),(78,1),(83,1)],
    ] + opening[:4] + [
        [(76,2),(79,2),(84,4),(83,2),(79,2),(76,2),(79,2)],
        [(78,3),(79,1),(81,4),(86,4),(84,2),(81,2)],
        [(83,4),(81,2),(78,2),(75,3),(76,1),(78,2),(81,2)],
        [(83,6),(78,2),(75,4),(71,1),(74,1),(75,1),(78,1)],
    ]


def chime(pos, note, duration, volume, pan):
    # Soft electric piano and the pitched after-ring of a plucked string.
    t = seconds(duration)
    phase = 2*np.pi*tune(note)*t
    wave = (np.sin(phase)+.33*np.sin(phase*2.002)*np.exp(-1.1*t)
            +.16*np.sin(phase*3.006)*np.exp(-2.2*t)
            +.08*np.sin(phase*5.04)*np.exp(-9.5*t))
    env = np.minimum(t*71,1)*np.minimum((t[-1]-t)*9,1)*np.exp(-1.75*t/duration)
    put(lead, pos, wave*env, volume, pan)


if home:
    # Twelve bars at half tempo. No kit: leave room for the two returning
    # pilots, with the same opening fifth heard just after takeoff.
    for bar, root in enumerate(roots[:12]):
        pos = 32*bar
        for j, step_up in enumerate([0,7,12,19,24,19,12,7]):
            chime(pos+4*j, root+step_up, 2.1, .047, .48*(-1)**j)
        chime(pos,root-12,3.5,.081,.01)
        for note, length in hooks[bar]:
            if note:
                chime(pos,note-12,1.46+length*.125,.14,-.13)
                if bar>=4:
                    chime(pos+.1,note,1.3+length*.094,.044,.35)
            pos += length*2
    roots = []

for bar, root in enumerate(roots):
    start = bar*16
    fill = bar in (3,7,11,15,19,23)
    if bar % 4 == 0 or bar in (6,10,14,22):
        drum(start,'crash',1.07,(-1 if bar%8==0 else 1)*.57)
    for i in range(0,16,2):
        if fill and i>=12:
            break
        drum(start+i+.02,'open' if i%4==0 or bar>=16 else 'hat',.83 if i%4==0 else .54,-.37)
    kicks = [0,3,6,8,10,11,14] if bar%2==0 else [0,2,6,7,8,11,14]
    if boss:
        kicks = [0,1,2,3,6,7,8,9,10,11,14,15] if bar%4<2 else [0,2,3,6,8,9,11,14]
    if finale:
        kicks = [0,3,8,9,11,14] if 8<=bar<12 else [0,1,2,3,6,7,8,9,10,11,14,15]
        # Staggered snare and low tom reinforce the core's half-note pulse.
        drum(start,'tom90',.61,-.22)
        drum(start+8,'tom126',.53,.19)
    for i in kicks:
        if i<12 or not fill:
            drum(start+i,'kick',1 if i%4==0 else .83)
    drum(start+4,'snare')
    drum(start+12,'snare')
    if fill:
        for j, tom in enumerate(['snare','tom165','tom126','tom90']):
            drum(start+12.6+.84*j,tom,.84,-.45+.3*j)
    elif bar%2:
        drum(start+15,'snare',.23)
    for i in range(0,16,2):
        bass_note(start+i,root if i!=14 or bar%2 else root+7,1.96)
    pattern = [(0,3),(3,1),(4,2),(6,2),(8,3),(11,1),(12,2),(14,2)]
    if 8<=bar<14:
        pattern=[(0,6),(6,2),(8,6),(14,2)]
    elif boss or finale:
        pattern=[(0,2),(2,1),(3,1),(4,2),(6,1),(7,1),(8,3),(11,1),(12,2),(14,2)]
    for i,length in pattern:
        if fill and i>12:
            break
        chord(start+i,root,length,i in (3,4,10,11,14) or (boss and length==1))
    cursor=start
    for k,(note,length) in enumerate(hooks[bar]):
        if note:
            bend=2 if length>=6 and bar in [3,5,10,15,23] else 0
            melody(cursor,note-bend,length,-2 if k==0 and bar%2==0 else 0,bend)
            if finale and bar<8:
                melody(cursor,note-12,length,harmony=True)
            elif bar>=16 or (bar>5 and length>=4) or (boss and length>=3):
                third=4 if note%12 in [3,4,6,11] else 3
                harmony=note-third
                if bar in (7,14,15,22,23) and note%12==11:
                    harmony=note-5
                melody(cursor,harmony,length,harmony=True)
        cursor+=length
    assert cursor==start+16

# Final downbeat rings out over the results.
if home:
    for k,note in enumerate([40,47,52,59,64]):
        chime(384+k*.36,note,2.4,.1,.08*(k-2))
else:
    chord(384,40,22,False)
    bass_note(384,40,20)
    melody(384,76,21,-4)
    melody(384,83,20,harmony=True)
    drum(384,'kick')
    drum(384,'crash',1.2,.3)
for channel in (0,1):
    # Different early reflections in each ear, with a short live room on the kit.
    t=seconds(.58)
    room=rng.normal(size=len(t))*np.exp(-t*10)
    room[:int(.016*rate)]=0
    room=filt(room,'bandpass',[200,6400])
    room/=np.linalg.norm(room)
    wet=.36*kit[:,channel]+.18*guitars[:,channel]+.32*lead[:,channel]
    mix[:,channel]+=signal.fftconvolve(wet,room)[:len(mix)]
    for i in [1,2,3]:
        delay=round(step*rate*i*(3 if channel else 4))
        mix[delay:,channel]+=lead[:-delay,channel]*.25**i

mix+=kit+guitars+lead+bass
mix=filt(mix,'highpass',32)
mix=peak(mix,240,1.2,-1.6)
mix=peak(mix,2900,1,-1.3)
power=np.sqrt(np.maximum(0,uniform_filter1d(np.mean(mix**2,axis=1),int(.135*rate))))
mix/=np.maximum(1,power/.28)[:,None]**.55
mix=np.tanh(mix*1.04)*np.clip((32.5-seconds(32.5))*1.05,0,1)[:,None]
out=Path('src/games/retrace') / ('home.mp3' if home else 'finale.mp3' if finale else 'pursuit.mp3' if boss else 'flight.mp3')
subprocess.run(['ffmpeg','-loglevel','error','-f','f32le','-ar',str(rate),'-ac','2',
                '-i','pipe:0','-af','volume=-2dB','-c:a','libmp3lame','-b:a','160k',
                '-y',str(out)],input=mix.astype('<f4').tobytes(),check=True)

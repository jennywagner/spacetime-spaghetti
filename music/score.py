# Build: gcc -O3 -o synth synth.c -lm && python3 score.py > events.txt && ./synth 52 tarantella.wav < events.txt && ffmpeg -i tarantella.wav -b:a 96k ../audio/tarantella.mp3
# Tarantella Napoletana (Luigi Ricci, 1852; public domain). Notes of the melody from "The Tarantella", tune X:2 in Tarantella.abc,
# John Chambers' ABC Music Collection (see SOURCES.md), L:1/8, M:6/8, A minor.
# Arrangement (accompaniment chords, form, instruments): our own.
import re, sys, random
random.seed(7)
Q = 100                       # dotted quarters per minute
E = 60 / Q / 3                # one eighth note in seconds
BASE = {'C': 0, 'D': 2, 'E': 4, 'F': 5, 'G': 7, 'A': 9, 'B': 11}
def midi(tok):                # abc pitch -> MIDI number (C = middle C = 60, c = 72)
    m = re.fullmatch(r"(\^|_)?([A-Ga-g])([',]*)", tok)
    acc, l, octs = m.groups()
    n = 60 + BASE[l.upper()] + (12 if l.islower() else 0)
    n += 12 * octs.count("'") - 12 * octs.count(',')
    n += {'^': 1, '_': -1, None: 0}[acc]
    return n
def parse(s):                 # -> list of (midi or None, length in eighths)
    out = []
    for tok, ln in re.findall(r"((?:\^|_)?[A-Ga-gz][',]*)(\d*/?\d*)", s.replace('|', ' ')):
        if ln == '': L = 1
        elif ln == '/': L = 0.5
        elif ln.startswith('/'): L = 1 / int(ln[1:])
        elif '/' in ln: a, b = ln.split('/'); L = int(a) / int(b or 2)
        else: L = int(ln)
        out.append((None if tok == 'z' else midi(tok), L))
    return out
PICK_A = "a2a"
A_BODY = "e2e a2a|e2z e2e|f2f fgf|e2z f2e|d2d ded|c2c cdc|B2B BcB|"
A_END1, A_END2 = "A2z a2a", "A2z2 ef"
B = "g^fg a2g|f3 z de|fef g2f|e3 e2e|f/e/d2 d2d|e/d/c2 c2d|e2d c2B|A3 zGG"
C_BODY = "cBc e^de|a2g g^fg|bag fed|e3 cGG|cBc e^de|a2g g^fg|bag fed|"
C_END1, C_END2 = "c3 eGG", "c2z c'2z"
# chords per bar (our arrangement)
CH = {'Am': (45, [57, 60, 64], 52), 'Dm': (50, [57, 62, 65], 57), 'E7': (40, [56, 62, 64], 47),
      'C': (48, [55, 60, 64], 55), 'G7': (43, [55, 59, 65], 50)}
A_CH = ['Am', 'Am', 'Dm', 'Am', 'E7', 'Am', 'E7', 'Am']
B_CH = ['C', 'G7', 'G7', 'C', 'Dm', 'Am', 'E7', 'Am']
C_CH = ['C', 'C', 'G7', 'C', 'C', 'C', 'G7', 'C']
f = lambda m: 440 * 2 ** ((m - 69) / 12)
ev = []
def melody(s, t0, amp=0.9):
    t = t0
    for m, L in parse(s):
        if m is not None:
            d = L * E
            ev.append((0, t, d * 0.95, f(m), amp, 0.15, 1 if L >= 2 else 0))
        t += L * E
    return t
def accomp(chords, bar0, level, tamb):
    for k, c in enumerate(chords):
        t = (bar0 + k) * 6 * E
        root, tri, fifth = CH[c]
        ev.append((2, t, 2.5 * E, f(root), 0.9 * level, -0.1, 0))
        ev.append((2, t + 3 * E, 2.5 * E, f(fifth), 0.75 * level, -0.1, 0))
        for e8 in (1, 2, 4, 5):
            for j, m in enumerate(tri):
                ev.append((1, t + e8 * E + 0.008 * j, 0.9 * E, f(m), 0.42 * level, -0.35, 0))
        if tamb:
            for e8 in range(6):
                ev.append((3, t + e8 * E + random.uniform(-0.004, 0.004), 0.3, 0, (1.0 if e8 in (0, 3) else 0.45) * tamb, 0.4, 0))
# form: intro bar, A A, B, C C, final chord   (bar = 1.2 s; B starts at 20.4 s, where the demo moves into the app)
bar = 0
accomp(['Am'], 0, 0.55, 0)
melody(PICK_A, 3 * E)                                    # pickup in the second half of the intro bar
melody(A_BODY + A_END1, 1 * 6 * E); accomp(A_CH, 1, 0.55, 0)
melody(A_BODY + A_END2, 9 * 6 * E); accomp(A_CH, 9, 0.65, 0.35)
melody(B, 17 * 6 * E); accomp(B_CH, 17, 0.9, 0.8)
melody(C_BODY + C_END1, 25 * 6 * E); accomp(C_CH, 25, 0.9, 0.8)
melody(C_BODY + C_END2, 33 * 6 * E); accomp(C_CH, 33, 0.9, 0.8)
t = 41 * 6 * E                                           # final C chord, tremolo, tambourine shake
ev.append((0, t, 1.9, f(84), 0.8, 0.15, 1)); ev.append((0, t, 1.9, f(79), 0.5, 0.25, 1))
ev.append((2, t, 2.4, f(36), 1.0, -0.1, 0))
for j, m in enumerate([48, 55, 60, 64, 67]): ev.append((1, t + 0.02 * j, 2.4, f(m), 0.5, -0.35, 0))
for k in range(14): ev.append((3, t + k * 0.035, 0.3, 0, 0.5 * (1 - k / 14), 0.4, 0))
for e in ev: print(*[round(x, 5) if isinstance(x, float) else x for x in e])
print('B starts at %.2f s, C at %.2f s, final chord at %.2f s' % (17 * 6 * E, 25 * 6 * E, t), file=sys.stderr)

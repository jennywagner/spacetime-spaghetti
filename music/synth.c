// Tiny plucked-string synthesizer (Karplus-Strong with fractional tuning) + tambourine.
// Input lines: type start dur freq amp pan [tremolo]
//   type 0 mandolin (two strings per course, tremolo picks), 1 guitar, 2 bass, 3 tambourine hit
// Output: 16-bit stereo WAV at 44.1 kHz.
#include <stdio.h>
#include <stdlib.h>
#include <math.h>
#include <string.h>
#define SR 44100
static unsigned rng = 12345u;
static float frand(void) { rng = rng * 1664525u + 1013904223u; return (rng >> 8) * (1.0f / 8388608.0f) - 1.0f; }
typedef struct { float *buf; int N, i; float ap, apx, apy, lp, g; } KS;
static void ks_init(KS *k, float f, float bright, float g) {
  float D = SR / f + 0.5f;   /* loop: N samples - 0.5 (averaging) + all-pass fraction = SR/f */ int N = (int)floorf(D - 0.1f); float fr = D - N;
  k->N = N; k->buf = calloc(N, sizeof(float)); k->i = 0; k->ap = (1 - fr) / (1 + fr); k->apx = k->apy = 0; k->lp = 0; k->g = g;
  (void)bright;
}
static void ks_pluck(KS *k, float amp, float bright) {       // add a filtered noise burst into the string
  float s = 0;
  for (int n = 0; n < k->N; n++) { s = bright * frand() + (1 - bright) * s; k->buf[(k->i + n) % k->N] += amp * s; }
}
static float ks_tick(KS *k, float damp) {
  float y = k->buf[k->i];
  int j = (k->i + 1) % k->N;
  float avg = 0.5f * (y + k->buf[j]) * k->g * damp;           // loss and low-pass
  float o = k->ap * avg + k->apx - k->ap * k->apy;             // all-pass for fine tuning
  k->apx = avg; k->apy = o; k->buf[k->i] = o; k->i = j;
  return y;
}
int main(int argc, char **argv) {
  double T = atof(argv[1]); long NS = (long)(T * SR);
  float *L = calloc(NS, sizeof(float)), *R = calloc(NS, sizeof(float));
  char line[256];
  while (fgets(line, sizeof line, stdin)) {
    int type, trem = 0; double st, du; float f, amp, pan;
    if (sscanf(line, "%d %lf %lf %f %f %f %d", &type, &st, &du, &f, &amp, &pan, &trem) < 6) continue;
    long s0 = (long)(st * SR), s1 = (long)((st + du) * SR), rel = (long)(0.12 * SR);
    float gl = sqrtf(0.5f * (1 - pan)), gr = sqrtf(0.5f * (1 + pan));
    if (type == 3) {                                         // tambourine: noise through jingle resonators
      float b1[3] = {0}, b2[3] = {0}; const float fc[3] = {5200, 7400, 10100};
      long len = (long)(du * SR);
      for (long n = 0; n < len && s0 + n < NS; n++) {
        float env = expf(-n / (0.045f * SR)) + 0.25f * expf(-n / (0.16f * SR));
        float x = frand() * env, o = 0;
        for (int r = 0; r < 3; r++) {
          float w = 2 * M_PI * fc[r] / SR, rr = 0.995f, a1 = 2 * rr * cosf(w), a2 = -rr * rr;
          float y = x + a1 * b1[r] + a2 * b2[r]; b2[r] = b1[r]; b1[r] = y; o += y;
        }
        o *= 0.02f * amp;
        L[s0 + n] += gl * o; R[s0 + n] += gr * o;
      }
      continue;
    }
    int nstr = type == 0 ? 2 : 1; KS k[2];
    float bright = type == 0 ? 0.85f : type == 1 ? 0.45f : 0.25f;
    float g = type == 0 ? 0.9965f : type == 1 ? 0.9975f : 0.9985f;
    for (int s = 0; s < nstr; s++) { float det = nstr == 2 ? (s ? 1.0012f : 0.9988f) : 1; ks_init(&k[s], f * det, bright, g); }
    // pick times: one pick, or tremolo picks every 0.07 s
    double pick = st; int np = 0;
    for (long n = s0; n < s1 + rel && n < NS; n++) {
      double tn = (double)n / SR;
      if (tn >= pick && tn < st + du) {
        float a = np == 0 ? 1.0f : 0.55f + 0.1f * frand();
        for (int s = 0; s < nstr; s++) ks_pluck(&k[s], amp * a, bright);
        np++; pick = (trem && du > 0.25) ? st + np * 0.07 : 1e9;
      }
      float damp = n < s1 ? 1.0f : 0.985f;                      // damp after the note ends
      float y = 0; for (int s = 0; s < nstr; s++) y += ks_tick(&k[s], damp);
      y /= nstr;
      L[n] += gl * y; R[n] += gr * y;
    }
    for (int s = 0; s < nstr; s++) free(k[s].buf);
  }
  float pk = 1e-9f; for (long n = 0; n < NS; n++) { if (fabsf(L[n]) > pk) pk = fabsf(L[n]); if (fabsf(R[n]) > pk) pk = fabsf(R[n]); }
  float sc = 0.89f / pk;
  FILE *o = fopen(argv[2], "wb"); int datasz = NS * 4, v;
  fwrite("RIFF", 1, 4, o); v = 36 + datasz; fwrite(&v, 4, 1, o); fwrite("WAVEfmt ", 1, 8, o);
  v = 16; fwrite(&v, 4, 1, o); short sv = 1; fwrite(&sv, 2, 1, o); sv = 2; fwrite(&sv, 2, 1, o);
  v = SR; fwrite(&v, 4, 1, o); v = SR * 4; fwrite(&v, 4, 1, o); sv = 4; fwrite(&sv, 2, 1, o); sv = 16; fwrite(&sv, 2, 1, o);
  fwrite("data", 1, 4, o); fwrite(&datasz, 4, 1, o);
  for (long n = 0; n < NS; n++) {
    double fade = n > NS - 1.2 * SR ? (NS - n) / (1.2 * SR) : 1;
    short a = (short)(32767 * fmaxf(-1, fminf(1, L[n] * sc * fade))), b = (short)(32767 * fmaxf(-1, fminf(1, R[n] * sc * fade)));
    fwrite(&a, 2, 1, o); fwrite(&b, 2, 1, o);
  }
  fclose(o); printf("peak %.3f, %ld samples\n", pk, NS);
  return 0;
}

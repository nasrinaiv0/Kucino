// Vapour for the cards. Millions of fine drops leave the food in thin veils and are carried by air
// that rises (or sinks, over ice) and curls as it goes. Because the drops only follow the air and
// never blur into each other, the veils stay thin and fold, which is what makes steam look real.
//   g++ -O3 -march=native -std=c++20 steam.cpp -o steam && ./steam hot|cold <seed> <out.pgm>
// Writes moments of one stream side by side, as 16-bit grey. The air repeats itself after the last
// moment, so the first one follows on from it.
#include <algorithm>
#include <cmath>
#include <cstdint>
#include <cstdio>
#include <cstring>
#include <random>
#include <string>
#include <vector>
struct Vec { float x, y, z; };
static Vec operator+(Vec a, Vec b) { return {a.x + b.x, a.y + b.y, a.z + b.z}; }
static Vec operator*(Vec a, float k) { return {a.x * k, a.y * k, a.z * k}; }
// The picture is one unit tall. GRID points make one tile of curling air, KNOTS of them drawn.
constexpr int GRID = 64, KNOTS = 8, MOMENTS = 4, STEPS = 240, WIDE = 560, TALL = 760, DROPS = 2200;
constexpr float ASPECT = float(WIDE) / TALL, TURN = 6.2831853f;
static std::vector<Vec> tile(GRID *GRID *GRID);
static int cell(int x, int y, int z) { return (x & 63) + GRID * ((y & 63) + GRID * (z & 63)); }

/** Air that turns but is nowhere squeezed: the curl of smooth random values, the same on every side. */
static void whirl(std::mt19937 &dice) {
  std::normal_distribution<float> any(0, 1);
  std::vector<Vec> knot(KNOTS * KNOTS * KNOTS), soft(tile.size());
  for (Vec &k : knot) k = {any(dice), any(dice), any(dice)};
  const auto curve = [](float t, float *w) {
    const float s = 1 - t;
    w[0] = s * s * s / 6, w[1] = (3 * t * t * t - 6 * t * t + 4) / 6, w[2] = (3 * s * s * s - 6 * s * s + 4) / 6, w[3] = t * t * t / 6;
  };
  constexpr int GAP = GRID / KNOTS;
  for (int z = 0; z < GRID; z++) for (int y = 0; y < GRID; y++) for (int x = 0; x < GRID; x++) {
    float a[4], b[4], c[4];
    curve(float(x % GAP) / GAP, a), curve(float(y % GAP) / GAP, b), curve(float(z % GAP) / GAP, c);
    Vec sum{0, 0, 0};
    for (int k = 0; k < 4; k++) for (int j = 0; j < 4; j++) for (int i = 0; i < 4; i++)
      sum = sum + knot[(x / GAP + i) % KNOTS + KNOTS * ((y / GAP + j) % KNOTS + KNOTS * ((z / GAP + k) % KNOTS))] * (a[i] * b[j] * c[k]);
    soft[cell(x, y, z)] = sum;
  }
  double all = 0;
  for (int z = 0; z < GRID; z++) for (int y = 0; y < GRID; y++) for (int x = 0; x < GRID; x++) {
    const Vec &l = soft[cell(x - 1, y, z)], &r = soft[cell(x + 1, y, z)], &d = soft[cell(x, y - 1, z)], &u = soft[cell(x, y + 1, z)],
              &n = soft[cell(x, y, z - 1)], &f = soft[cell(x, y, z + 1)];
    const Vec v{(u.z - d.z) - (f.y - n.y), (f.x - n.x) - (r.z - l.z), (r.y - l.y) - (u.x - d.x)};
    tile[cell(x, y, z)] = v;
    all += v.x * v.x + v.y * v.y + v.z * v.z;
  }
  const float even = 1 / std::sqrt(all / tile.size());
  for (Vec &v : tile) v = v * even;
}
static Vec air(Vec p) {
  p = p * GRID;
  const float fx = std::floor(p.x), fy = std::floor(p.y), fz = std::floor(p.z);
  const int x = int(fx), y = int(fy), z = int(fz);
  const float a = p.x - fx, b = p.y - fy, c = p.z - fz;
  const auto line = [&](int j, int k) { return tile[cell(x, y + j, z + k)] * (1 - a) + tile[cell(x + 1, y + j, z + k)] * a; };
  return (line(0, 0) * (1 - b) + line(1, 0) * b) * (1 - c) + (line(0, 1) * (1 - b) + line(1, 1) * b) * c;
}
/** `time` runs from 0 to 1 and then begins again. */
static Vec wind(Vec p, float time, bool cold) {
  // How far the drop has come. Air is calm where it leaves the food and wilder further on.
  const float way = std::clamp(cold ? .8f - p.y : p.y - .04f, 0.f, 1.f);
  const float wild = .15f + .5f * std::min(1.f, way * 2.f), carried = cold ? time : -time;
  Vec v = air({p.x / 1.5f, p.y / 1.5f + carried, p.z / 1.5f}) * (.6f * wild) +
          air({p.x / .7f + .37f, p.y / .7f + carried * 2, p.z / .7f + .11f}) * (.42f * wild) +
          air({p.x / .3f + .71f, p.y / .3f + carried * 4, p.z / .3f + .53f}) * (.17f * wild);
  if (cold) {
    // Heavy air slides off the ice, meets the table and runs out over it.
    const float near = std::clamp((p.y - .12f) / .5f, 0.f, 1.f), low = 1 - near;
    return v * .55f + Vec{p.x * 1.1f * low + .06f * (p.x > 0 ? 1.f : -1.f) * low, -.62f * near - .02f, p.z * 1.1f * low};
  }
  // Warm air draws together over the plate and then opens out.
  const float draw = way < .3f ? -.9f * (1 - way / .3f) : .28f;
  return v + Vec{p.x * draw, .5f + .5f * std::min(1.f, way * 2.5f), p.z * draw};
}
struct Drop { Vec at; float age, life; };
int main(int count, char **words) {
  if (count < 4) return 1;
  const bool cold = !strcmp(words[1], "cold");
  std::mt19937 dice(std::stoul(words[2]));
  std::uniform_real_distribution<float> any(0, 1);
  std::normal_distribution<float> bell(0, 1);
  whirl(dice);
  // Each veil leaves the food along a short bent line that wanders about, thinner to both ends.
  struct Veil { float x, z, turn, length, late, bend, share; };
  std::vector<Veil> veils;
  for (int i = 0; i < 6; i++) {
    const float side = (i + .5f) / 6 * 2 - 1;
    veils.push_back({
        side * (cold ? .16f : .2f), (any(dice) - .5f) * .16f, any(dice) * TURN, .04f + .06f * any(dice), any(dice), any(dice) * 2 - 1, .35f + .65f * any(dice)});
  }
  std::vector<Drop> drops;
  std::vector<std::vector<float>> pictures;
  const float dt = 1.f / STEPS;
  for (int step = 0; step < STEPS * 3 && pictures.size() < MOMENTS; step++) {
    const float time = std::fmod(step * dt, 1.f);
    for (const Veil &v : veils) {
      const float beat = std::pow(.5f + .5f * std::sin(TURN * (time + v.late)), 1.4f) * v.share + .12f;
      const float turn = v.turn + .7f * std::sin(TURN * time + v.late * 9);
      for (int i = 0; i < int(DROPS * beat); i++) {
        const float s = std::clamp(bell(dice) * .42f, -1.4f, 1.4f), bent = v.bend * (s * s - .3f) * v.length;
        const Vec from{v.x + (std::cos(turn) * s * v.length - std::sin(turn) * bent), (cold ? .74f : .05f) + any(dice) * .004f,
                       v.z + (std::sin(turn) * s * v.length + std::cos(turn) * bent)};
        drops.push_back({from, 0, (.45f + .75f * any(dice)) * (cold ? 1.5f : 1)});
      }
    }
    for (Drop &d : drops) {
      const Vec half = d.at + wind(d.at, time, cold) * (dt * .5f);
      d.at = d.at + wind(half, time + dt * .5f, cold) * dt;
      d.age += dt;
    }
    std::erase_if(drops, [](const Drop &d) { return d.age > d.life || d.at.y > 1.02f; });
    if (step < STEPS * 2 || (step - STEPS * 2) % (STEPS / MOMENTS)) continue;
    std::vector<float> picture(WIDE * TALL);
    for (const Drop &d : drops) {
      // Vapour is clear at first and shows as it cools.
      const float left = 1 - d.age / d.life, fresh = std::min(1.f, d.age * 4.5f), haze = (.0012f + .010f * d.age) * TALL;
      for (int copy = 0; copy < 3; copy++) {
        const float px = (d.at.x / ASPECT + .5f) * WIDE + bell(dice) * haze, py = (1 - d.at.y) * TALL + bell(dice) * haze;
        const int x = int(px), y = int(py);
        if (px < 0 || py < 0 || x > WIDE - 1 || y > TALL - 1) continue;
        picture[x + WIDE * y] += left * fresh * fresh * (3 - 2 * fresh);
      }
    }
    pictures.push_back(picture);
    fprintf(stderr, "%zu drops\n", drops.size());
  }
  FILE *out = fopen(words[3], "wb");
  if (!out) return 1;
  fprintf(out, "P5\n%d %d\n65535\n", WIDE * MOMENTS, TALL);
  for (int y = 0; y < TALL; y++) for (const auto &picture : pictures) for (int x = 0; x < WIDE; x++) {
    const auto grey = uint16_t(std::min(65535.f, picture[x + WIDE * y] * 200));
    fputc(grey >> 8, out), fputc(grey & 255, out);
  }
  fclose(out);
}

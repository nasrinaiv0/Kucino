// Small vectors and repeatable noise. Lengths are centimetres, Y points up.
#pragma once
#include <algorithm>
#include <cmath>
#include <cstdint>

struct V3 {
    double x = 0, y = 0, z = 0;
    V3 operator+(V3 b) const { return {x + b.x, y + b.y, z + b.z}; }
    V3 operator-(V3 b) const { return {x - b.x, y - b.y, z - b.z}; }
    V3 operator*(double s) const { return {x * s, y * s, z * s}; }
    V3 operator*(V3 b) const { return {x * b.x, y * b.y, z * b.z}; }
    V3 operator-() const { return {-x, -y, -z}; }
    V3& operator+=(V3 b) { return *this = *this + b; }
    double operator[](int i) const { return i == 0 ? x : i == 1 ? y : z; }
};
inline double dot(V3 a, V3 b) { return a.x * b.x + a.y * b.y + a.z * b.z; }
inline V3 cross(V3 a, V3 b) { return {a.y * b.z - a.z * b.y, a.z * b.x - a.x * b.z, a.x * b.y - a.y * b.x}; }
inline double length(V3 a) { return std::sqrt(dot(a, a)); }
inline V3 unit(V3 a, V3 otherwise = {0, 1, 0}) {
    const double n = length(a);
    return n > 1e-14 ? a * (1 / n) : otherwise;
}
inline double mix(double a, double b, double t) { return a + (b - a) * t; }
inline V3 mix(V3 a, V3 b, double t) { return a + (b - a) * t; }
inline double smoothstep(double a, double b, double x) {
    const double t = std::clamp((x - a) / (b - a), 0., 1.);
    return t * t * (3 - 2 * t);
}

/** Two directions at right angles to n and to each other. */
struct Frame {
    V3 n, u, v;
    explicit Frame(V3 normal) : n(normal) {
        u = unit(cross(std::abs(n.y) < .9 ? V3{0, 1, 0} : V3{1, 0, 0}, n));
        v = cross(n, u);
    }
    V3 at(double a, double b, double c) const { return u * a + v * b + n * c; }
};

/** Same numbers on every machine, unlike the standard library's distributions. */
struct Random {
    uint64_t state;
    explicit Random(uint64_t seed) : state(seed * 0x9e3779b97f4a7c15ULL + 0x632be59bd9b4e019ULL) {}
    double next() {
        uint64_t z = (state += 0x9e3779b97f4a7c15ULL);
        z = (z ^ (z >> 30)) * 0xbf58476d1ce4e5b9ULL;
        z = (z ^ (z >> 27)) * 0x94d049bb133111ebULL;
        return double((z ^ (z >> 31)) >> 11) * 0x1.0p-53;
    }
    double in(double a, double b) { return a + (b - a) * next(); }
    V3 direction() {
        const double y = in(-1, 1), a = in(0, 2 * M_PI), r = std::sqrt(1 - y * y);
        return {r * std::cos(a), y, r * std::sin(a)};
    }
};

inline double lattice(int x, int y, int z, int seed) {
    uint32_t h = uint32_t(x) * 0x8da6b343u ^ uint32_t(y) * 0xd8163841u ^ uint32_t(z) * 0xcb1ab31fu ^ uint32_t(seed) * 0x9e3779b9u;
    h = (h ^ (h >> 15)) * 0x2c1b3c6du;
    h = (h ^ (h >> 12)) * 0x297a2d39u;
    return double((h ^ (h >> 15)) & 0xffffffu) / double(0xffffff) * 2 - 1;
}
/** Smooth noise from -1 to 1. */
inline double noise(V3 p, int seed) {
    const int i = int(std::floor(p.x)), j = int(std::floor(p.y)), k = int(std::floor(p.z));
    auto ease = [](double t) { return t * t * t * (t * (t * 6 - 15) + 10); };
    const double a = ease(p.x - i), b = ease(p.y - j), c = ease(p.z - k);
    double result = 0;
    for (int n = 0; n < 8; n++)
        result += lattice(i + (n & 1), j + (n >> 1 & 1), k + (n >> 2), seed) * (n & 1 ? a : 1 - a) *
                  (n & 2 ? b : 1 - b) * (n & 4 ? c : 1 - c);
    return result;
}
inline double fractal(V3 p, int octaves, int seed) {
    double sum = 0, share = .5;
    for (int i = 0; i < octaves; i++, share *= .5) {
        sum += noise(p, seed + i) * share;
        p = p * 2.03 + V3{3.1, 1.7, 4.3};
    }
    return sum;
}
/** Distance to the nearest point of a random set, about 0 to 1. Gives flakes and cells. */
inline double cells(V3 p, int seed) {
    const int i = int(std::floor(p.x)), j = int(std::floor(p.y)), k = int(std::floor(p.z));
    double best = 9;
    for (int a = -1; a < 2; a++)
        for (int b = -1; b < 2; b++)
            for (int c = -1; c < 2; c++) {
                const int x = i + a, y = j + b, z = k + c;
                const V3 q{x + .5 + .45 * lattice(x, y, z, seed), y + .5 + .45 * lattice(x, y, z, seed + 1),
                           z + .5 + .45 * lattice(x, y, z, seed + 2)};
                best = std::min(best, length(q - p));
            }
    return best;
}

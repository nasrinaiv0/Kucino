// Retouches the skin of a dish that was built piece by piece, spot by spot: the dark places between
// its pieces, the texture, the balance of its colours, and the surface of what is liquid.
#pragma once
#include "light.hpp"
#include "moist.hpp"

/** What the retoucher is told. Colours are shares of 1. */
struct Touch {
    /** How dark hollows become, how much fine and broad texture is brought out, and how much fat floats on broth (below 0: nothing is poured). */
    double depth = 1, fine = 0, broad = 0, fat = 0;
    /** Balance: how red, green and blue the dark, the middle and the light places are. Then colour and contrast. */
    V3 gain[3] = {{1, 1, 1}, {1, 1, 1}, {1, 1, 1}};
    double colour = 1, contrast = 1;
    int seed = 0;
};
/** One picture of the dish: its colour and its bumps, and at its own size how wet it is (see Moist). */
struct Sheet {
    uint32_t size = 0, less = 0;
    std::vector<V3> colour, bumps;
    std::vector<V3> shine;
};
enum class Worn : uint32_t { NOT, SHEET, CORNERS };
struct Garment {
    Mesh* mesh;
    Worn worn;
};

/** Where every spot of a picture lies on the dish. */
struct Places {
    uint32_t size;
    std::vector<V3> at, normal;
    std::vector<uint8_t> on;
};
inline Places placesOf(const std::vector<Garment>& all, uint32_t size) {
    Places r{size, std::vector<V3>(size_t(size) * size), std::vector<V3>(size_t(size) * size), std::vector<uint8_t>(size_t(size) * size)};
    for (const Garment& one : all) {
        if (one.worn != Worn::SHEET) continue;
        for (const auto& f : one.mesh->faces) {
            const Point &a = one.mesh->points[f[0]], &b = one.mesh->points[f[1]], &c = one.mesh->points[f[2]];
            const double ax = a.u * size - .5, ay = a.v * size - .5, bx = b.u * size - ax - .5, by = b.v * size - ay - .5,
                         cx = c.u * size - ax - .5, cy = c.v * size - ay - .5, area = bx * cy - by * cx;
            if (std::abs(area) < 1e-9) continue;
            const int left = std::max(0, int(std::floor(ax + std::min({0., bx, cx})))), right = std::min(int(size) - 1, int(std::ceil(ax + std::max({0., bx, cx}))));
            const int top = std::max(0, int(std::floor(ay + std::min({0., by, cy})))), low = std::min(int(size) - 1, int(std::ceil(ay + std::max({0., by, cy}))));
            for (int y = top; y <= low; y++)
                for (int x = left; x <= right; x++) {
                    const double s = ((x - ax) * cy - (y - ay) * cx) / area, t = (bx * (y - ay) - by * (x - ax)) / area;
                    if (s < -.02 || t < -.02 || s + t > 1.02) continue;
                    const size_t i = size_t(y) * size + size_t(x);
                    const V3 at = a.at * (1 - s - t) + b.at * s + c.at * t;
                    // The plate and the bed under the food share a picture. The one on top is the one that is seen.
                    if (r.on[i] && r.at[i].y > at.y) continue;
                    r.at[i] = at, r.normal[i] = unit(a.normal * (1 - s - t) + b.normal * s + c.normal * t), r.on[i] = 1;
                }
        }
    }
    return r;
}
/** Carries values a few spots past the edge of what is worn, so no seam shows. */
template <class T> void overEdge(std::vector<T>& field, std::vector<uint8_t> on, uint32_t size, int steps) {
    const int n = int(size);
    for (int pass = 0; pass < steps; pass++) {
        auto next = on;
        for (int y = 0; y < n; y++)
            for (int x = 0; x < n; x++) {
                const size_t i = size_t(y * n + x);
                if (on[i]) continue;
                for (const auto& [a, b] : {std::pair{1, 0}, {-1, 0}, {0, 1}, {0, -1}}) {
                    if (x + a < 0 || y + b < 0 || x + a >= n || y + b >= n) continue;
                    const size_t from = size_t((y + b) * n + x + a);
                    if (on[from]) {
                        field[i] = field[from], next[i] = 1;
                        break;
                    }
                }
            }
        on = std::move(next);
    }
}
template <class T> T between(const std::vector<T>& field, uint32_t size, double x, double y) {
    const double u = std::clamp(x * size - .5, 0., size - 1.001), v = std::clamp(y * size - .5, 0., size - 1.001);
    const size_t c = size_t(u), r = size_t(v), i = r * size + c;
    const double a = u - double(c), b = v - double(r);
    return (field[i] * (1 - a) + field[i + 1] * a) * (1 - b) + (field[i + size] * (1 - a) + field[i + size + 1] * a) * b;
}

/** How deep in a hollow a spot lies, from 0 to 1. Only what is near counts: the lamps throw the large shadows. */
inline double hollowAt(const Tree& tree, V3 at, V3 normal, uint32_t rays, double reach) {
    const Frame frame(normal);
    const double turn = (lattice(int(std::llround(at.x * 1e3)), int(std::llround(at.y * 1e3)), int(std::llround(at.z * 1e3)), 9) + 1) * M_PI;
    double lost = 0;
    for (uint32_t k = 0; k < rays; k++) {
        const V3 d = spread(k, rays, turn);
        const Hit hit = tree.cast(at + normal * .014, frame.at(d.x, d.y, d.z), reach);
        if (hit.face != UINT32_MAX) lost += std::pow(1 - hit.far / reach, 1.3);
    }
    return lost / rays;
}
/**
 * In a hollow light meets the food several times. Dark meat swallows it, pale cream throws it on, and
 * what comes out has more of the food's own colour (Jimenez and others, 2016).
 */
inline V3 inHollow(V3 colour, double hollow, double depth) {
    const double open = 1 - std::clamp((hollow - .05) * 1.3, 0., 1.) * std::min(depth, 1.2) * .8;
    auto one = [&](double c) {
        const double p = std::pow(std::clamp(c, .004, 1.), 2.2);
        const double a = 2.0404 * p - .3324, b = -4.7951 * p + .6417, d = 2.7552 * p + .6903;
        return c * std::pow(std::clamp(std::max(open, ((open * a + b) * open + d) * open), .02, 1.), 1 / 2.2);
    };
    return {one(colour.x), one(colour.y), one(colour.z)};
}

/**
 * Light that goes through potato, dough or pasta comes out warmer. Without it their shaded sides look olive.
 * `up` is 1 for a spot that faces the sky.
 */
inline V3 warmed(V3 c, double up) {
    const double most = std::max({c.x, c.y, c.z, 1e-3});
    const double yellow = std::clamp((c.y - c.z) / most * 1.6, 0., 1.) * smoothstep(1., 1.12, c.x / std::max(c.y, 1e-3)) * smoothstep(.25, .6, most);
    const double by = yellow * (1 - smoothstep(.05, .85, up));
    const double lit = 1 + .1 * by;
    return {std::min(1., c.x * lit), std::min(1., c.y * lit * (1 - .085 * by)), c.z * lit * (1 - .02 * by)};
}

inline V3 powered(V3 c, double by) { return {std::pow(std::max(c.x, 0.), by), std::pow(std::max(c.y, 0.), by), std::pow(std::max(c.z, 0.), by)}; }
/** The balance: dark, middle and light places each get their own share of red, green and blue. */
inline V3 balanced(V3 out, const Touch& touch, double middle) {
    const double light = lightness(out), dark = smoothstep(middle * .95, middle * .3, light), bright = smoothstep(middle, middle + (1 - middle) * .6, light);
    // White keeps out of it: cream turned green when it was balanced with the beetroot around it.
    const double white = smoothstep(.2, .08, 1 - std::min({out.x, out.y, out.z}) / std::max(1e-3, std::max({out.x, out.y, out.z}))) * smoothstep(.5, .75, light);
    const V3 gain = mix(touch.gain[0] * dark + touch.gain[2] * bright + touch.gain[1] * (1 - dark - bright), V3{1, 1, 1}, white);
    // Lighter without burning out: black stays black and white stays white.
    auto one = [](double c, double by) { return c * by / (1 + (by - 1) * c); };
    out = {one(out.x, gain.x), one(out.y, gain.y), one(out.z, gain.z)};
    const double level = lightness(out), curved = level + (touch.contrast - 1) * (level - middle) * 4 * level * (1 - level);
    const double strong = 1 - std::min({out.x, out.y, out.z}) / std::max(1e-3, std::max({out.x, out.y, out.z}));
    // What is strong already takes less, or tomato and egg yolk would lose their folds.
    const double colour = touch.colour > 1 ? 1 + (touch.colour - 1) * (1 - strong * .8) : touch.colour;
    out = (V3{level, level, level} + (out - V3{level, level, level}) * colour) * (curved / std::max(level, 1e-3));
    return {std::clamp(out.x, 0., 1.), std::clamp(out.y, 0., 1.), std::clamp(out.z, 0., 1.)};
}

/** Fat on broth: flat round lenses, most of them small, that gather in some places and leave others clear. */
struct Drop {
    double x, z, r;
};
struct Pond {
    std::vector<Drop> drops;
    std::unordered_map<int64_t, std::vector<uint32_t>> near;
    static constexpr double CELL = .5;
    static int64_t key(int x, int z) { return (int64_t(x) << 32) ^ uint32_t(z); }
    void add(Drop d) {
        for (int x = int(std::floor((d.x - d.r) / CELL)); x <= int(std::floor((d.x + d.r) / CELL)); x++)
            for (int z = int(std::floor((d.z - d.r) / CELL)); z <= int(std::floor((d.z + d.r) / CELL)); z++) near[key(x, z)].push_back(uint32_t(drops.size()));
        drops.push_back(d);
    }
    template <class See> void at(double x, double z, See see) const {
        const auto found = near.find(key(int(std::floor(x / CELL)), int(std::floor(z / CELL))));
        if (found != near.end())
            for (const uint32_t i : found->second) see(drops[i]);
    }
};

/** Retouches one picture and the corners of what is strewn. */
inline void retouch(const std::vector<Garment>& all, Sheet& sheet, const Touch& touch) {
    std::vector<std::array<V3, 3>> triangles;
    for (const Garment& one : all)
        for (const auto& f : one.mesh->faces) triangles.push_back({one.mesh->points[f[0]].at, one.mesh->points[f[1]].at, one.mesh->points[f[2]].at});
    const Tree tree(triangles);
    constexpr double REACH = 1.3;
    constexpr uint32_t RAYS = 40;
    const uint32_t size = sheet.size, half = std::min(size, 1024u);
    const Places small = placesOf(all, half);

    // Hollows, traced at up to 1024 spots a side and cleared of the noise of few rays.
    std::vector<double> hollow(small.at.size());
    share(hollow.size(), [&](size_t i) {
        if (small.on[i]) hollow[i] = hollowAt(tree, small.at[i], small.normal[i], RAYS, REACH);
    });
    std::vector<double> clean = hollow;
    share(half, [&](size_t row) {
        for (int x = 0; x < int(half); x++) {
            const size_t i = row * half + size_t(x);
            if (!small.on[i]) continue;
            double sum = 0, weight = 0;
            for (int b = -1; b <= 1; b++)
                for (int a = -1; a <= 1; a++) {
                    const int u = x + a, v = int(row) + b;
                    if (u < 0 || v < 0 || u >= int(half) || v >= int(half)) continue;
                    const size_t j = size_t(v) * half + size_t(u);
                    if (!small.on[j]) continue;
                    // Not across the edge of a piece, where neighbours on the picture are strangers on the plate.
                    const double w = std::exp(-dot(small.at[i] - small.at[j], small.at[i] - small.at[j]) / .004) * std::max(0., dot(small.normal[i], small.normal[j]));
                    sum += hollow[j] * w, weight += w;
                }
            clean[i] = weight > 0 ? sum / weight : hollow[i];
        }
    });
    overEdge(clean, small.on, half, 6);
    std::vector<double> up(small.at.size(), 1);
    for (size_t i = 0; i < up.size(); i++)
        if (small.on[i]) up[i] = small.normal[i].y;
    overEdge(up, small.on, half, 6);

    // Liquid: how far it is to the wall or the nearest piece, seen along its surface.
    const Places wet = placesOf(all, sheet.less);
    std::vector<double> liquid(wet.at.size()), shore(wet.at.size(), 9);
    std::vector<V3> lean(wet.at.size());
    share(wet.at.size(), [&](size_t i) {
        if (touch.fat < 0 || !wet.on[i] || sheet.shine[i].z < .02 || wet.normal[i].y < .8) return;
        liquid[i] = sheet.shine[i].z;
        const double turn = lattice(int(i % sheet.less), int(i / sheet.less), 0, 11);
        double sum = 0;
        for (int k = 0; k < 20; k++) {
            const double a = (k + turn) * M_PI / 10;
            const V3 way{std::cos(a), 0, std::sin(a)};
            const Hit hit = tree.cast(wet.at[i] + V3{0, .035, 0}, way, 2.5);
            if (hit.face == UINT32_MAX) continue;
            shore[i] = std::min(shore[i], hit.far);
            const double w = std::exp(-hit.far / .13);
            lean[i] += way * w, sum += w;
        }
        if (sum > 1e-9) lean[i] = unit(lean[i], {}) * std::min(1., sum);
    });
    std::vector<V3> lies = wet.at;
    std::vector<uint8_t> known = wet.on;
    overEdge(lies, known, sheet.less, 3);
    Pond pond;
    if (touch.fat > 0) {
        Random pick(uint64_t(touch.seed) + 77);
        std::vector<uint32_t> open;
        for (uint32_t i = 0; i < liquid.size(); i++)
            if (liquid[i] > .5) open.push_back(i);
        const double spot = [&] {   // Square centimetres that one spot of the picture covers.
            double sum = 0;
            size_t n = 0;
            for (const uint32_t i : open)
                if (i + 1 < wet.at.size() && wet.on[i + 1] && length(wet.at[i + 1] - wet.at[i]) < .3) sum += length(wet.at[i + 1] - wet.at[i]), n++;
            return n ? (sum / double(n)) * (sum / double(n)) : 0.;
        }();
        const int most = std::min(4000, int(double(open.size()) * spot * 9 * touch.fat));
        for (int k = 0; k < most && !open.empty(); k++) {
            const uint32_t i = open[size_t(pick.next() * double(open.size()))];
            const V3 at = wet.at[i];
            if (noise({at.x * .7, 0, at.z * .7}, 41) + pick.in(-.5, .5) < -.05) continue;
            const double r = .022 + .2 * std::pow(pick.next(), 3.2);
            if (shore[i] < r * 1.15) continue;
            bool room = true;
            for (const Drop& d : pond.drops) room = room && std::hypot(d.x - at.x, d.z - at.z) > (d.r + r) * .97;
            if (room) pond.add({at.x, at.z, r});
        }
    }

    // The texture: what a photograph loses when it is read small.
    std::vector<V3> done(sheet.colour.size());
    std::vector<double> parts[3];
    for (int k = 0; k < 3; k++) {
        std::vector<double> one(sheet.colour.size());
        for (size_t i = 0; i < one.size(); i++) one[i] = sheet.colour[i][k];
        parts[k] = std::move(one);
    }
    std::vector<double> soft[3], broad[3];
    {
        std::vector<std::thread> pool;
        for (int k = 0; k < 3; k++) pool.emplace_back([&, k] { soft[k] = soften(parts[k], size, 1), broad[k] = soften(parts[k], size, 5); });
        for (auto& t : pool) t.join();
    }
    double middle = 0, count = 0;
    for (size_t i = 0; i < small.at.size(); i += 7)
        if (small.on[i]) middle += lightness(sheet.colour[(i / half) * (size / half) * size + (i % half) * (size / half)]), count++;
    middle = count ? middle / count : .5;

    share(size, [&](size_t row) {
        for (size_t x = 0; x < size; x++) {
            const size_t i = row * size + x;
            const double u = (double(x) + .5) / size, v = (double(row) + .5) / size;
            const double pool = between(liquid, sheet.less, u, v);
            double c[3];
            for (int k = 0; k < 3; k++) {
                // Held in, so that no bright line runs along a dark edge.
                const double a = std::clamp(parts[k][i] - soft[k][i], -.09, .09), b = std::clamp(soft[k][i] - broad[k][i], -.12, .12);
                c[k] = std::clamp(parts[k][i] + (a * touch.fine + b * touch.broad) * (1 - .7 * pool), 0., 1.);
            }
            V3 out{c[0], c[1], c[2]};
            const double deep = between(clean, half, u, v);
            V3 bumps = sheet.bumps[i];
            if (pool > .02) {
                const V3 at = between(lies, sheet.less, u, v), way = between(lean, sheet.less, u, v);
                const double far = between(shore, sheet.less, u, v);
                // Broth climbs whatever it touches. It is thin and light there, and deeper in colour in the open.
                const double climb = std::exp(-far / .13);
                const double thick = 1 - std::exp(-far / .7);
                out = mix(out, out * V3{1 - .1 * thick, 1 - .17 * thick, 1 - .22 * thick}, pool);
                out = mix(out, mix(out, V3{1, 1, 1}, .1), pool * climb * .8);
                double a = -way.x * climb * .75, b = -way.z * climb * .75;
                // It is never quite still, and never quite flat.
                for (const double wide : {.9, 2.3}) {
                    const V3 p{at.x * wide, 0, at.z * wide};
                    const double here = noise(p, 51);
                    a += (here - noise(p + V3{.05, 0, 0}, 51)) / .05 * .035, b += (here - noise(p + V3{0, 0, .05}, 51)) / .05 * .035;
                }
                double floats = 0, ring = 0;
                pond.at(at.x, at.z, [&](const Drop& d) {
                    const double dx = at.x - d.x, dz = at.z - d.z, r = std::hypot(dx, dz) / d.r;
                    if (r >= 1) return;
                    const double slope = .5 * r * r * r;
                    a += dx / d.r * slope, b += dz / d.r * slope;
                    floats = std::max(floats, smoothstep(1, .8, r)), ring = std::max(ring, smoothstep(.72, .93, r) * smoothstep(1, .95, r));
                });
                out = mix(out, out * V3{1.1, 1.03, .86} + V3{.045, .028, .004}, pool * floats * .8);
                out = mix(out, out * .72, pool * ring * .75);
                const V3 calm = unit(V3{a, b, 1});
                bumps = unit(mix(bumps, calm, pool));
            }
            out = warmed(inHollow(out, deep, touch.depth), between(up, half, u, v));
            done[i] = balanced(out, touch, middle);
            sheet.bumps[i] = bumps;
        }
    });
    sheet.colour = std::move(done);
    for (size_t i = 0; i < liquid.size(); i++)
        if (liquid[i] > .02) {
            V3& s = sheet.shine[i];
            s = mix(s, {1, .07, s.z}, liquid[i]);
        }
    for (const Garment& one : all) {
        if (one.worn != Worn::CORNERS) continue;
        share(one.mesh->points.size(), [&](size_t i) {
            Point& p = one.mesh->points[i];
            // Colours in corners are kept as light, and those of a picture as the eye sees them.
            const V3 seen = warmed(inHollow(powered(p.color, 1 / 2.2), hollowAt(tree, p.at, p.normal, 24, REACH), touch.depth), p.normal.y);
            p.color = powered(balanced(seen, touch, middle), 2.2);
        });
    }
}

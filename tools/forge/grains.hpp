// Packs cooked grains the way they settle when a bowl of rice is turned out: each one
// pushes its neighbours aside until they all touch. Only grains that can be seen are kept.
#pragma once
#include "light.hpp"

struct Heap {
    V3 middle, size;
    /** Share of the mound that is left to the solid core. */
    double core = .74;
    /** Grains packed, and the most that are kept once the hidden ones are dropped. */
    uint32_t count = 0, keep = 0;
    /** Length and thickness of one grain, in centimetres. */
    double length = .7, girth = .22;
    uint32_t sides = 6, rings = 4;
    V3 color{1, 1, 1};
    /** Loose grains around the foot of the mound. */
    uint32_t loose = 0;
    double floor = 0;
    /** 1 for tapered rice, 0 for blunt chips of ice. */
    double taper = 1;
    double steps = 200;
};
constexpr int BEADS = 4;
struct Grain {
    V3 bead[BEADS];
    double half, radius;
    V3 middle() const { return (bead[0] + bead[1] + bead[2] + bead[3]) * .25; }
    V3 axis() const { return unit(bead[3] - bead[0]); }
};

/** Bumpy outline of the mound, as a share of its plain radius in this direction. */
inline double bulge(V3 way, int seed) { return 1 + .05 * noise(way * 2.1, seed) + .022 * noise(way * 6.3, seed + 1); }

inline std::vector<Grain> settle(const Heap& heap, int seed) {
    Random random(uint64_t(seed) + 77);
    std::vector<Grain> grains(heap.count);
    auto place = [&](Grain& g, V3 middle, V3 axis) {
        const double reach = g.half - g.radius;
        for (int k = 0; k < BEADS; k++) g.bead[k] = middle + axis * (reach * (k * 2. / (BEADS - 1) - 1));
    };
    for (auto& g : grains) {
        g.half = heap.length * .5 * random.in(.82, 1.14);
        g.radius = heap.girth * .5 * random.in(.92, 1.08);
        V3 way = random.direction();
        way.y = std::abs(way.y);
        const double r = std::cbrt(random.in(std::pow(heap.core, 3), 1));
        place(g, heap.middle + way * heap.size * r, random.direction());
    }
    const double cell = heap.girth * 1.2;
    auto key = [&](V3 p) {
        auto part = [&](double v) { return uint64_t(int64_t(std::floor(v / cell)) + (1 << 20)); };
        return part(p.x) << 42 | part(p.y) << 21 | part(p.z);
    };
    std::vector<V3> push(grains.size() * BEADS);
    std::vector<int> touches(push.size());
    for (int step = 0; step < int(heap.steps); step++) {
        // Sorted by cell, so looking up a cell is a short binary search over plain memory.
        std::vector<std::pair<uint64_t, uint32_t>> grid(push.size());
        for (uint32_t i = 0; i < push.size(); i++) grid[i] = {key(grains[i / BEADS].bead[i % BEADS]), i};
        std::sort(grid.begin(), grid.end());
        // Early on the grains slide past each other; later they press together.
        const double soft = mix(.7, .94, std::min(1., step / (heap.steps * .6)));
        share(push.size(), [&](size_t i) {
            const Grain& g = grains[i / BEADS];
            const V3 p = g.bead[i % BEADS];
            V3 sum;
            int count = 0;
            for (int a = -1; a < 2; a++)
                for (int b = -1; b < 2; b++)
                {
                    // Three cells in a row share the search, because z counts lowest in the key.
                    const V3 start = p + V3{a * cell, b * cell, -cell};
                    const uint64_t first = key(start), last = key(start + V3{0, 0, 2 * cell});
                    for (auto at = std::lower_bound(grid.begin(), grid.end(), std::pair{first, 0u}); at != grid.end() && at->first <= last; ++at) {
                        const uint32_t j = at->second;
                        if (j / BEADS == i / BEADS) continue;
                        const Grain& other = grains[j / BEADS];
                        const V3 away = p - other.bead[j % BEADS];
                        const double gap = length(away), need = (g.radius + other.radius) * soft;
                        if (gap >= need) continue;
                        sum += unit(away, {lattice(int(i), int(j), 0, 3), 1, 0}) * ((need - gap) * .5);
                        count++;
                    }
                }
            push[i] = sum, touches[i] = count;
        });
        for (size_t n = 0; n < grains.size(); n++) {
            Grain& g = grains[n];
            for (int k = 0; k < BEADS; k++) {
                V3& p = g.bead[k];
                const size_t i = n * BEADS + k;
                if (touches[i]) p += push[i] * (1.5 / touches[i]);
                p.y -= .0012;
                // The bowl holds the outside; the core holds the inside.
                const V3 local = (p - heap.middle) * V3{1 / heap.size.x, 1 / heap.size.y, 1 / heap.size.z};
                const double r = length(local);
                const V3 way = unit(local);
                const double inset = g.radius / heap.size.y, edge = bulge(way, seed);
                const double held = std::clamp(r, heap.core * edge + inset, edge - inset);
                if (held != r) p += way * heap.size * (held - r);
                p.y = std::max(p.y, heap.floor + g.radius);
            }
            // Beads move freely, then the grain snaps back to its own length.
            place(g, g.middle(), g.axis());
        }
    }
    return grains;
}

inline void addGrain(Mesh& mesh, const Grain& g, const Heap& heap, Random& random) {
    const uint32_t base = uint32_t(mesh.points.size()), sides = heap.sides, rings = heap.rings;
    const Frame frame(g.axis());
    const double turn = random.in(0, 2 * M_PI), bend = random.in(-.07, .07) * g.half, flat = random.in(.84, .96);
    const double swell = random.in(1.0, 1.1), bright = random.in(.93, 1.03);
    const V3 warm = mix(V3{1, 1, 1}, V3{1.0, .985, .94}, random.next());
    auto at = [&](double t, double a) {
        // t runs along the grain from -1 to 1. One end is a little blunter, as in real rice.
        const double blunt = mix(3.2, 2.35 + .5 * t, heap.taper);
        const double r = g.radius * swell * std::pow(std::max(0., 1 - std::pow(std::abs(t), blunt)), .52);
        // A shallow crease runs down one side.
        const double crease = 1 - .07 * heap.taper * std::exp(-std::pow(std::remainder(a - turn, 2 * M_PI) / .5, 2));
        return g.middle() + frame.at(r * std::cos(a) * crease + bend * (1 - t * t), r * flat * std::sin(a) * crease, t * g.half);
    };
    auto add = [&](double t, double a) {
        Point p;
        p.at = at(t, a);
        const double shade = bright * (1 + .035 * noise(p.at * 9, 21));
        p.color = heap.color * warm * shade;
        p.u = a / (2 * M_PI), p.v = t * .5 + .5;
        mesh.points.push_back(p);
    };
    add(-1, 0);
    for (uint32_t r = 0; r < rings; r++)
        for (uint32_t s = 0; s < sides; s++) add(-std::cos(M_PI * (r + 1) / (rings + 1)), 2 * M_PI * (s + .5 * (r % 2)) / sides + turn);
    add(1, 0);
    const uint32_t last = uint32_t(mesh.points.size()) - 1;
    auto ring = [&](uint32_t r, uint32_t s) { return base + 1 + r * sides + s % sides; };
    for (uint32_t s = 0; s < sides; s++) {
        mesh.faces.push_back({base, ring(0, s + 1), ring(0, s)});
        for (uint32_t r = 0; r + 1 < rings; r++) {
            // Rings are offset by half a side, so every triangle is close to even.
            const uint32_t a = ring(r, s), b = ring(r, s + 1), c = ring(r + 1, s), d = ring(r + 1, s + 1);
            if (r % 2 == 0) mesh.faces.push_back({a, b, c}), mesh.faces.push_back({b, d, c});
            else mesh.faces.push_back({a, b, d}), mesh.faces.push_back({a, d, c});
        }
        mesh.faces.push_back({last, ring(rings - 1, s), ring(rings - 1, s + 1)});
    }
}
inline void heapUp(Mesh& mesh, const Heap& heap, int seed) {
    Random random(uint64_t(seed) + 5);
    const auto grains = settle(heap, seed);
    Mesh all;
    std::vector<std::array<V3, 3>> triangles;
    std::vector<uint32_t> owner;
    for (uint32_t i = 0; i < grains.size(); i++) {
        const size_t start = all.faces.size();
        addGrain(all, grains[i], heap, random);
        for (size_t f = start; f < all.faces.size(); f++) {
            const auto& t = all.faces[f];
            triangles.push_back({all.points[t[0]].at, all.points[t[1]].at, all.points[t[2]].at});
            owner.push_back(i);
        }
    }
    // Keep a grain if enough of it can be seen from outside the mound.
    const Tree tree(triangles);
    std::vector<int> seen(grains.size());
    share(grains.size(), [&](size_t i) {
        int views = 0;
        for (int k = 0; k < BEADS; k++)
            for (int d = 0; d < 48; d++) {
                const double y = (d + .5) / 48, r = std::sqrt(1 - y * y), a = 2.39996322972865332 * d;
                const V3 way{r * std::cos(a), y, r * std::sin(a)};
                const V3 from = grains[i].bead[k] + way * (grains[i].radius * 1.15);
                views += tree.cast(from, way, 30).face == UINT32_MAX;
            }
        seen[i] = views;
    });
    auto ranked = seen;
    std::sort(ranked.rbegin(), ranked.rend());
    const int least = std::max(6, heap.keep < ranked.size() ? ranked[heap.keep] + 1 : 0);
    mesh = {};
    for (uint32_t i = 0; i < grains.size(); i++)
        if (seen[i] >= least) addGrain(mesh, grains[i], heap, random);
    for (uint32_t i = 0; i < heap.loose; i++) {
        const double a = random.in(0, 2 * M_PI), r = random.in(1.02, 1.2), lie = random.in(0, M_PI);
        Grain g{{}, heap.length * .5 * random.in(.85, 1.1), heap.girth * .5};
        const V3 middle{heap.middle.x + heap.size.x * r * std::cos(a), heap.floor + g.radius, heap.middle.z + heap.size.z * r * std::sin(a)};
        const V3 axis{std::cos(lie), 0, std::sin(lie)};
        for (int k = 0; k < BEADS; k++) g.bead[k] = middle + axis * ((g.half - g.radius) * (k * 2. / (BEADS - 1) - 1));
        addGrain(mesh, g, heap, random);
    }
    refreshNormals(mesh);
}

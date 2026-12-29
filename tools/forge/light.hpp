// Traces how light reaches each point: straight from the room, off neighbouring food,
// and through the food itself. The results travel with the model, so a phone pays nothing.
#pragma once
#include <numeric>
#include <thread>
#include "mesh.hpp"

struct Hit {
    double far;
    uint32_t face = UINT32_MAX;
    double b = 0, c = 0;
};
/** A box tree over triangles, split where rays are expected to do the least work. */
class Tree {
    struct Node {
        V3 low, high;
        uint32_t start, count, right;
    };
    struct Corner {
        V3 a, ab, ac;
    };
    std::vector<Node> nodes;
    std::vector<uint32_t> order;
    std::vector<Corner> corners;

    static double area(V3 low, V3 high) {
        const V3 s = high - low;
        return s.x < 0 ? 0 : s.x * s.y + s.y * s.z + s.z * s.x;
    }
    /** Tries sixteen cuts along each axis and takes the one with the smallest boxes. */
    uint32_t divide(uint32_t start, uint32_t end, const std::vector<V3>& middle) {
        constexpr int CUTS = 16;
        struct Bin {
            V3 low{1e9, 1e9, 1e9}, high{-1e9, -1e9, -1e9};
            uint32_t count = 0;
            void add(V3 a, V3 b, uint32_t n) {
                low = {std::min(low.x, a.x), std::min(low.y, a.y), std::min(low.z, a.z)};
                high = {std::max(high.x, b.x), std::max(high.y, b.y), std::max(high.z, b.z)};
                count += n;
            }
        };
        double best = 1e18, from = 0, scale = 0;
        int axis = -1, cut = 0;
        for (int k = 0; k < 3; k++) {
            double low = 1e9, high = -1e9;
            for (uint32_t i = start; i < end; i++) low = std::min(low, middle[order[i]][k]), high = std::max(high, middle[order[i]][k]);
            if (high - low < 1e-9) continue;
            const double size = CUTS / (high - low);
            Bin bins[CUTS];
            for (uint32_t i = start; i < end; i++) {
                const Corner& t = corners[order[i]];
                Bin& bin = bins[std::min(CUTS - 1, int((middle[order[i]][k] - low) * size))];
                bin.add(t.a, t.a, 0), bin.add(t.a + t.ab, t.a + t.ab, 0), bin.add(t.a + t.ac, t.a + t.ac, 1);
            }
            double after[CUTS] = {};
            Bin right, left;
            for (int i = CUTS - 1; i > 0; i--) right.add(bins[i].low, bins[i].high, bins[i].count), after[i] = area(right.low, right.high) * right.count;
            for (int i = 1; i < CUTS; i++) {
                left.add(bins[i - 1].low, bins[i - 1].high, bins[i - 1].count);
                const double cost = area(left.low, left.high) * left.count + after[i];
                if (left.count && left.count < end - start && cost < best) best = cost, axis = k, cut = i, from = low, scale = size;
            }
        }
        if (axis < 0) return (start + end) / 2;
        const auto split = std::stable_partition(order.begin() + start, order.begin() + end, [&](uint32_t i) {
            return std::min(CUTS - 1, int((middle[i][axis] - from) * scale)) < cut;
        });
        return uint32_t(split - order.begin());
    }
    uint32_t build(uint32_t start, uint32_t end, const std::vector<V3>& middle) {
        const uint32_t at = uint32_t(nodes.size());
        nodes.push_back({{1e9, 1e9, 1e9}, {-1e9, -1e9, -1e9}, start, end - start, 0});
        V3 low = nodes[at].low, high = nodes[at].high;
        for (uint32_t i = start; i < end; i++) {
            const Corner& t = corners[order[i]];
            for (const V3& p : {t.a, t.a + t.ab, t.a + t.ac}) {
                low = {std::min(low.x, p.x), std::min(low.y, p.y), std::min(low.z, p.z)};
                high = {std::max(high.x, p.x), std::max(high.y, p.y), std::max(high.z, p.z)};
            }
        }
        nodes[at].low = low, nodes[at].high = high;
        if (end - start <= 4) return at;
        const uint32_t half = divide(start, end, middle);
        nodes[at].count = 0;
        build(start, half, middle);
        const uint32_t right = build(half, end, middle);
        nodes[at].right = right;
        return at;
    }

public:
    explicit Tree(const std::vector<std::array<V3, 3>>& triangles) : order(triangles.size()) {
        std::iota(order.begin(), order.end(), 0u);
        std::vector<V3> middle;
        for (const auto& t : triangles) {
            corners.push_back({t[0], t[1] - t[0], t[2] - t[0]});
            middle.push_back((t[0] + t[1] + t[2]) * (1. / 3));
        }
        if (!triangles.empty()) build(0, uint32_t(order.size()), middle);
    }
    Hit cast(V3 from, V3 to, double far) const {
        Hit hit{far};
        if (nodes.empty()) return hit;
        const V3 inverse{1 / (std::abs(to.x) < 1e-12 ? 1e-12 : to.x), 1 / (std::abs(to.y) < 1e-12 ? 1e-12 : to.y),
                         1 / (std::abs(to.z) < 1e-12 ? 1e-12 : to.z)};
        uint32_t stack[128];
        int depth = 0;
        stack[depth++] = 0;
        while (depth) {
            const uint32_t at = stack[--depth];
            const Node& node = nodes[at];
            const V3 a = (node.low - from) * inverse, b = (node.high - from) * inverse;
            const double enter = std::max({std::min(a.x, b.x), std::min(a.y, b.y), std::min(a.z, b.z), 0.});
            const double leave = std::min({std::max(a.x, b.x), std::max(a.y, b.y), std::max(a.z, b.z), hit.far});
            if (enter > leave) continue;
            if (!node.count) {
                if (depth > 125) std::abort();
                stack[depth++] = node.right;
                stack[depth++] = at + 1;
                continue;
            }
            for (uint32_t i = node.start; i < node.start + node.count; i++) {
                const Corner& t = corners[order[i]];
                const V3 p = cross(to, t.ac);
                const double det = dot(t.ab, p);
                if (std::abs(det) < 1e-14) continue;
                const V3 s = from - t.a;
                const double u = dot(s, p) / det;
                if (u < 0 || u > 1) continue;
                const V3 q = cross(s, t.ab);
                const double v = dot(to, q) / det;
                if (v < 0 || u + v > 1) continue;
                const double d = dot(t.ac, q) / det;
                if (d > 0 && d < hit.far) hit = {d, order[i], u, v};
            }
        }
        return hit;
    }
};

struct Body {
    Mesh* mesh;
    /** Average colour of its texture, for light that bounces off it. */
    V3 paint;
    /** Whether it blocks light. Glass does not, nor does stock, which the app draws as clear. */
    bool solid;
    /** Whether to work out its own light. */
    bool lit;
    /** How fast light fades inside, per centimetre. Zero means none gets through. */
    double fade;
};
struct Bake {
    uint32_t rays = 0, inner = 0;
    double reach = 2.25;
};

template <class Work> void share(size_t count, Work work) {
    const size_t threads = std::max(1u, std::thread::hardware_concurrency());
    std::vector<std::thread> pool;
    for (size_t t = 0; t < threads; t++)
        pool.emplace_back([=] {
            for (size_t i = t; i < count; i += threads) work(i);
        });
    for (auto& thread : pool) thread.join();
}
/** Evenly spread directions, thicker around the middle, turned by a different amount per point. */
inline V3 spread(uint32_t i, uint32_t count, double turn) {
    const double r = std::sqrt((i + .5) / count), a = 2.39996322972865332 * i + turn;
    return {r * std::cos(a), r * std::sin(a), std::sqrt(std::max(0., 1 - r * r))};
}
/**
 * How much of the sky each spot of the table under a food loses, on a square grid. `seat` gathers
 * the shadow where the dish stands, from 0 to 1, and thins it out where the dish only hangs over.
 */
inline std::vector<float> ground(const std::vector<Body>& bodies, uint32_t size, uint32_t rays, double span, double seat = 0) {
    std::vector<std::array<V3, 3>> triangles;
    V3 low{1e9, 1e9, 1e9}, high{-1e9, -1e9, -1e9};
    // Glass throws no shadow here, but it still decides where the table is.
    for (const auto& body : bodies)
        for (const auto& t : body.mesh->faces) {
            const auto& p = body.mesh->points;
            if (body.solid) triangles.push_back({p[t[0]].at, p[t[1]].at, p[t[2]].at});
            for (const uint32_t i : t) {
                low = {std::min(low.x, p[i].at.x), std::min(low.y, p[i].at.y), std::min(low.z, p[i].at.z)};
                high = {std::max(high.x, p[i].at.x), std::max(high.y, p[i].at.y), std::max(high.z, p[i].at.z)};
            }
        }
    std::vector<float> shade(size_t(size) * size);
    if (triangles.empty()) return shade;
    const Tree tree(triangles);
    const double wide = std::max(high.x - low.x, high.z - low.z), half = wide * span;
    share(shade.size(), [&](size_t i) {
        const double x = (double(i % size) + .5) / size * 2 - 1, z = (double(i / size) + .5) / size * 2 - 1;
        const double rim = std::clamp((1 - std::hypot(x, z)) / .3, 0., 1.);
        if (rim <= 0) return;
        // A hair below the food, so what rests on the table does not hide its own shadow.
        const V3 from{(low.x + high.x) / 2 + x * half, low.y - wide * .002, (low.z + high.z) / 2 + z * half};
        const double turn = (lattice(int(i % size), int(i / size), 3, 5) + 1) * M_PI;
        double lost = 0, close = 0;
        for (uint32_t k = 0; k < rays; k++) {
            const V3 d = spread(k, rays, turn);
            const Hit hit = tree.cast(from, {d.x, d.z, d.y}, wide * 2);
            if (hit.face != UINT32_MAX) lost += 1 - .6 * hit.far / (wide * 2);
            if (seat > 0) close += std::exp(-hit.far / (wide * .045));
        }
        if (seat > 0) {
            const double thin = std::pow(lost / rays, 1.45) * .74 + .42 * std::min(1., close / rays * 1.5);
            lost = mix(lost, std::min(1., thin) * rays, seat);
        }
        shade[i] = float(lost / rays * rim * rim * (3 - 2 * rim));
    });
    return shade;
}
inline void bake(std::vector<Body>& bodies, const Bake& bake) {
    if (!bake.rays) return;
    std::vector<std::array<V3, 3>> triangles;
    std::vector<std::pair<uint32_t, uint32_t>> source;
    for (uint32_t b = 0; b < bodies.size(); b++)
        if (bodies[b].solid)
            for (uint32_t f = 0; f < bodies[b].mesh->faces.size(); f++) {
                const auto& t = bodies[b].mesh->faces[f];
                const auto& p = bodies[b].mesh->points;
                triangles.push_back({p[t[0]].at, p[t[1]].at, p[t[2]].at});
                source.emplace_back(b, f);
            }
    const Tree tree(triangles);
    for (auto& body : bodies) {
        if (!body.lit) continue;
        auto& points = body.mesh->points;
        std::vector<V3> tint(points.size(), V3{1, 1, 1});
        share(points.size(), [&](size_t i) {
            Point& p = points[i];
            const Frame frame(p.normal);
            const double turn = (lattice(int(std::llround(p.at.x * 1e3)), int(std::llround(p.at.y * 1e3)), int(std::llround(p.at.z * 1e3)), 5) + 1) * M_PI;
            const V3 from = p.at + p.normal * .012;
            double open = 0;
            V3 bounced;
            for (uint32_t k = 0; k < bake.rays; k++) {
                const V3 d = spread(k, bake.rays, turn);
                const Hit hit = tree.cast(from, frame.at(d.x, d.y, d.z), bake.reach);
                if (hit.face == UINT32_MAX) {
                    open += 1;
                    continue;
                }
                // Distant neighbours only shade a little; light finds its way round them.
                const double clear = std::pow(hit.far / bake.reach, .7);
                open += clear;
                const auto [b, f] = source[hit.face];
                const auto& t = bodies[b].mesh->faces[f];
                const auto& other = bodies[b].mesh->points;
                const V3 color = other[t[0]].color * (1 - hit.b - hit.c) + other[t[1]].color * hit.b + other[t[2]].color * hit.c;
                bounced += color * bodies[b].paint * (1 - clear);
            }
            const V3 sky = V3{1, 1, 1} * (open / bake.rays);
            // What a neighbour sends on was itself partly shaded.
            const V3 all = sky + bounced * (.62 / bake.rays);
            const double level = std::max(1e-4, dot(all, {.2126, .7152, .0722}));
            p.open = std::min(1., level);
            tint[i] = mix(V3{1, 1, 1}, all * (1 / level), .4);
            if (body.fade <= 0) return;
            double through = 0;
            const V3 inside = p.at - p.normal * .004;
            for (uint32_t k = 0; k < bake.inner; k++) {
                const V3 d = spread(k, bake.inner, turn), way = frame.at(d.x, d.y, -d.z);
                double depth = 0;
                V3 at = inside;
                // Follow the ray until it leaves the food, then see whether light can get in there.
                const Hit out = tree.cast(at, way, 6);
                depth += out.far;
                if (out.face == UINT32_MAX) continue;
                const Hit beyond = tree.cast(at + way * (out.far + .01), way, bake.reach);
                through += std::exp(-depth * body.fade) * (.2 + .8 * std::pow(beyond.far / bake.reach, .7));
            }
            // Light has to reach a point before it can shine through it.
            p.through = std::clamp(through / std::max(1u, bake.inner), 0., 1.) * p.open;
        });
        // Few rays leave a little noise between neighbours; one blend along the edges clears it.
        const Weld weld(*body.mesh);
        std::vector<double> sums(weld.size() * 5), weights(weld.size());
        auto gather = [&](uint32_t to, uint32_t from, double weight) {
            const double part[5] = {points[from].open, points[from].through, tint[from].x, tint[from].y, tint[from].z};
            for (int k = 0; k < 5; k++) sums[size_t(to) * 5 + k] += part[k] * weight;
            weights[to] += weight;
        };
        for (uint32_t i = 0; i < points.size(); i++) gather(weld.group[i], i, 2);
        for (const auto& f : body.mesh->faces)
            for (int k = 0; k < 3; k++) {
                const uint32_t a = f[k], b = f[(k + 1) % 3];
                const double weight = .5 / (1 + length(points[a].at - points[b].at) * 6);
                gather(weld.group[a], b, weight), gather(weld.group[b], a, weight);
            }
        for (size_t i = 0; i < points.size(); i++) {
            const double* sum = &sums[size_t(weld.group[i]) * 5];
            const double part = 1 / weights[weld.group[i]];
            points[i].open = sum[0] * part, points[i].through = sum[1] * part;
            points[i].color = points[i].color * V3{sum[2] * part, sum[3] * part, sum[4] * part};
        }
    }
}

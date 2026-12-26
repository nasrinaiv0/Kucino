// Turns a blocky model into one with rounded outlines and real surface relief.
#pragma once
#include <tuple>
#include "mesh.hpp"

enum class Relief : uint32_t { none, flesh, cream, skin, crystal };
struct Shape {
    /** Passes that relax spikes without shrinking the food. */
    uint32_t relax = 0;
    /** Edges longer than this are split, up to `rounds` times. */
    double edge = 0;
    uint32_t rounds = 0;
    Relief relief = Relief::none;
    /** Height and width of the relief, in centimetres. */
    double height = 0, width = 1;
};

inline void relax(Mesh& mesh, uint32_t passes) {
    if (!passes) return;
    const Weld weld(mesh);
    std::vector<std::pair<uint32_t, uint32_t>> edges;
    for (const auto& f : mesh.faces)
        for (int k = 0; k < 3; k++) {
            const uint32_t a = weld.group[f[k]], b = weld.group[f[(k + 1) % 3]];
            if (a < b) edges.emplace_back(a, b);
        }
    std::sort(edges.begin(), edges.end());
    edges.erase(std::unique(edges.begin(), edges.end()), edges.end());
    std::vector<V3> at(weld.size()), sum(weld.size());
    std::vector<int> count(weld.size());
    for (size_t i = 0; i < at.size(); i++) at[i] = mesh.points[weld.first[i]].at;
    // A forward step smooths and a slightly larger backward step restores the volume.
    for (uint32_t step = 0; step < passes * 2; step++) {
        std::fill(sum.begin(), sum.end(), V3{});
        std::fill(count.begin(), count.end(), 0);
        for (const auto& [a, b] : edges) {
            sum[a] += at[b], sum[b] += at[a];
            count[a]++, count[b]++;
        }
        const double share = step % 2 ? -.53 : .5;
        for (size_t i = 0; i < at.size(); i++)
            if (count[i]) at[i] += (sum[i] * (1. / count[i]) - at[i]) * share;
    }
    for (size_t i = 0; i < mesh.points.size(); i++) mesh.points[i].at = at[weld.group[i]];
    refreshNormals(mesh);
}

/**
 * Splits edges longer than `limit` allows for their two ends. New points bulge along the curve
 * the normals describe.
 */
template <class Limit> void split(Mesh& mesh, Limit limit) {
    std::map<std::pair<uint32_t, uint32_t>, uint32_t> middle;
    auto between = [&](uint32_t i, uint32_t j) -> uint32_t {
        // Copied, because adding a point can move the others. Ordered by place, so both
        // sides of a texture seam work out exactly the same middle.
        Point a = mesh.points[i], b = mesh.points[j];
        if (std::tie(b.at.x, b.at.y, b.at.z) < std::tie(a.at.x, a.at.y, a.at.z)) std::swap(a, b);
        if (length(a.at - b.at) <= limit(a, b)) return UINT32_MAX;
        const auto [found, fresh] = middle.try_emplace(std::minmax(i, j), uint32_t(mesh.points.size()));
        if (!fresh) return found->second;
        Point m;
        const V3 along = b.at - a.at;
        m.at = (a.at + b.at) * .5 - (a.normal * dot(along, a.normal) - b.normal * dot(along, b.normal)) * .125;
        m.normal = unit(a.normal + b.normal, a.normal);
        m.color = (a.color + b.color) * .5;
        m.u = (a.u + b.u) * .5, m.v = (a.v + b.v) * .5;
        m.tangent = unit(a.tangent + b.tangent, a.tangent);
        m.hand = a.hand;
        mesh.points.push_back(m);
        return found->second;
    };
    std::vector<Triangle> result;
    for (const Triangle f : std::vector<Triangle>(mesh.faces)) {
        const uint32_t m[3] = {between(f[0], f[1]), between(f[1], f[2]), between(f[2], f[0])};
        const int cuts = (m[0] != UINT32_MAX) + (m[1] != UINT32_MAX) + (m[2] != UINT32_MAX);
        if (cuts == 0) result.push_back(f);
        if (cuts == 3) {
            result.push_back({f[0], m[0], m[2]});
            result.push_back({m[0], f[1], m[1]});
            result.push_back({m[2], m[1], f[2]});
            result.push_back({m[0], m[1], m[2]});
        }
        if (cuts == 1)
            for (int k = 0; k < 3; k++)
                if (m[k] != UINT32_MAX) {
                    result.push_back({f[k], m[k], f[(k + 2) % 3]});
                    result.push_back({m[k], f[(k + 1) % 3], f[(k + 2) % 3]});
                }
        if (cuts == 2)
            for (int k = 0; k < 3; k++)
                if (m[k] == UINT32_MAX) {
                    // The two cut edges meet at the corner opposite the whole one.
                    const uint32_t a = f[k], b = f[(k + 1) % 3], tip = f[(k + 2) % 3];
                    const uint32_t mb = m[(k + 1) % 3], ma = m[(k + 2) % 3];
                    result.push_back({ma, mb, tip});
                    const V3 pa = mesh.points[a].at, pb = mesh.points[b].at;
                    if (length(pa - mesh.points[mb].at) < length(pb - mesh.points[ma].at)) {
                        result.push_back({a, b, mb});
                        result.push_back({a, mb, ma});
                    } else {
                        result.push_back({a, b, ma});
                        result.push_back({b, mb, ma});
                    }
                }
    }
    mesh.faces = std::move(result);
}

inline void split(Mesh& mesh, double limit) {
    split(mesh, [=](const Point&, const Point&) { return limit; });
}

/** The direction a piece is longest in, so fibres run along the meat. */
inline V3 grain(const std::vector<V3>& points, V3 middle) {
    double m[3][3] = {};
    for (const V3& p : points)
        for (int i = 0; i < 3; i++)
            for (int j = 0; j < 3; j++) m[i][j] += (p - middle)[i] * (p - middle)[j];
    V3 axis{.61, .23, .76};
    for (int i = 0; i < 40; i++)
        axis = unit({m[0][0] * axis.x + m[0][1] * axis.y + m[0][2] * axis.z,
                     m[1][0] * axis.x + m[1][1] * axis.y + m[1][2] * axis.z,
                     m[2][0] * axis.x + m[2][1] * axis.y + m[2][2] * axis.z}, axis);
    return axis;
}
inline double heightAt(Relief relief, V3 p, int seed) {
    switch (relief) {
    case Relief::flesh: {
        // Bundles of fibre, long in x, broken up by softer swelling.
        const V3 q{p.x * .16, p.y, p.z};
        const double strand = 1 - std::abs(noise(q * 1.9 + V3{0, noise(p * .5, seed + 4) * .7, 0}, seed));
        return .55 * fractal(p * .55, 3, seed + 7) + .5 * strand * strand - .22;
    }
    case Relief::cream: {
        // A cold scoop drags the cream into soft folds with a few torn edges.
        const V3 warp{noise(p * .5, seed) * .8, noise(p * .5, seed + 1) * .5, noise(p * .5, seed + 2) * .8};
        const V3 q = p + warp;
        const double fold = 1 - std::abs(noise({q.x * .45, q.y * 1.7, q.z * .45}, seed + 3));
        return .62 * fold * fold * fold + .3 * fractal(p * 1.6, 3, seed + 5) - .3;
    }
    case Relief::skin: return fractal(p, 3, seed);
    // Only cuts inwards, so ice never pokes through the glass that holds it.
    case Relief::crystal: return std::min(0., .3 - 1.5 * cells(p, seed) + .3 * fractal(p * 2.2, 2, seed + 5));
    default: return 0;
    }
}
inline void displace(Mesh& mesh, const Shape& shape, int seed) {
    if (shape.relief == Relief::none || shape.height == 0) return;
    const Weld weld(mesh);
    uint32_t count = 0;
    const auto piece = pieces(mesh, weld, count);
    std::vector<std::vector<V3>> clouds(count);
    for (size_t i = 0; i < mesh.points.size(); i++) clouds[piece[i]].push_back(mesh.points[i].at);
    std::vector<V3> middles(count), axes(count);
    std::vector<double> sizes(count);
    for (uint32_t i = 0; i < count; i++) {
        for (const V3& p : clouds[i]) middles[i] += p * (1. / double(clouds[i].size()));
        for (const V3& p : clouds[i]) sizes[i] += length(p - middles[i]) / double(clouds[i].size());
        axes[i] = grain(clouds[i], middles[i]);
    }
    std::vector<V3> moved(mesh.points.size());
    for (size_t i = 0; i < mesh.points.size(); i++) {
        const Point& p = mesh.points[i];
        const uint32_t n = piece[i];
        const Frame frame(axes[n]);
        const V3 local = p.at - middles[n];
        const V3 q{dot(local, frame.n), dot(local, frame.u), dot(local, frame.v)};
        const V3 shift{lattice(int(n), 1, 0, seed) * 40, lattice(int(n), 2, 0, seed) * 40, lattice(int(n), 3, 0, seed) * 40};
        // Small pieces take less relief, so chips keep their form.
        const double scale = std::min(1., sizes[n] / (shape.width * 1.2));
        moved[i] = p.at + p.normal * (shape.height * scale * heightAt(shape.relief, q * (1 / shape.width) + shift, seed));
    }
    for (size_t i = 0; i < mesh.points.size(); i++) mesh.points[i].at = moved[i];
    refreshNormals(mesh);
}
/** Drops triangles that lost their area, then points nothing uses. */
inline void tidy(Mesh& mesh) {
    std::vector<Triangle> kept;
    for (const auto& f : mesh.faces) {
        const V3 a = mesh.points[f[0]].at, b = mesh.points[f[1]].at, c = mesh.points[f[2]].at;
        if (length(cross(b - a, c - a)) > 1e-9) kept.push_back(f);
    }
    std::vector<uint32_t> number(mesh.points.size(), UINT32_MAX);
    std::vector<Point> points;
    for (auto& f : kept)
        for (auto& i : f) {
            if (number[i] == UINT32_MAX) {
                number[i] = uint32_t(points.size());
                points.push_back(mesh.points[i]);
            }
            i = number[i];
        }
    mesh.faces = std::move(kept);
    mesh.points = std::move(points);
}
inline void refine(Mesh& mesh, const Shape& shape, int seed) {
    relax(mesh, shape.relax);
    for (uint32_t i = 0; i < shape.rounds; i++) split(mesh, shape.edge);
    if (shape.rounds) refreshNormals(mesh);
    displace(mesh, shape, seed);
    tidy(mesh);
}

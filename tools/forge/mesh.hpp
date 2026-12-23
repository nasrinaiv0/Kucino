// One material's triangles, with every per-point value kept in step.
#pragma once
#include <array>
#include <map>
#include <unordered_map>
#include <vector>
#include "vec.hpp"

struct Point {
    V3 at, normal, color;
    /** Texture position, then the texture's direction and handedness. */
    double u = 0, v = 0;
    V3 tangent;
    double hand = 1;
    /** Share of the surrounding light that arrives, and how much crosses the food. */
    double open = 1, through = 0;
};
using Triangle = std::array<uint32_t, 3>;
struct Mesh {
    std::vector<Point> points;
    std::vector<Triangle> faces;
};

/** Points that share a place count as one, so texture seams never open into cracks. */
struct Weld {
    std::vector<uint32_t> group;
    std::vector<uint32_t> first;
    explicit Weld(const Mesh& mesh) : group(mesh.points.size()) {
        struct Hash {
            size_t operator()(const std::array<int64_t, 3>& k) const {
                return size_t(k[0] * 73856093LL ^ k[1] * 19349663LL ^ k[2] * 83492791LL);
            }
        };
        std::unordered_map<std::array<int64_t, 3>, uint32_t, Hash> seen;
        for (uint32_t i = 0; i < mesh.points.size(); i++) {
            const V3 p = mesh.points[i].at * 1e5;
            const auto [found, fresh] =
                seen.try_emplace({std::llround(p.x), std::llround(p.y), std::llround(p.z)}, uint32_t(first.size()));
            if (fresh) first.push_back(i);
            group[i] = found->second;
        }
    }
    size_t size() const { return first.size(); }
};

/** Separate pieces of food in one mesh: each cube of pork, each slice of root. */
inline std::vector<uint32_t> pieces(const Mesh& mesh, const Weld& weld, uint32_t& count) {
    std::vector<uint32_t> parent(weld.size());
    for (uint32_t i = 0; i < parent.size(); i++) parent[i] = i;
    auto root = [&](uint32_t i) {
        while (parent[i] != i) i = parent[i] = parent[parent[i]];
        return i;
    };
    for (const auto& f : mesh.faces)
        for (int k = 0; k < 2; k++) {
            const uint32_t a = root(weld.group[f[k]]), b = root(weld.group[f[k + 1]]);
            if (a != b) parent[std::max(a, b)] = std::min(a, b);
        }
    std::vector<uint32_t> number(weld.size(), UINT32_MAX), result(mesh.points.size());
    count = 0;
    for (size_t i = 0; i < mesh.points.size(); i++) {
        uint32_t& n = number[root(weld.group[i])];
        if (n == UINT32_MAX) n = count++;
        result[i] = n;
    }
    return result;
}

/** Smooth normals weighted by corner angle, then texture directions squared up to them. */
inline void refreshNormals(Mesh& mesh) {
    const Weld weld(mesh);
    std::vector<V3> sum(weld.size());
    for (const auto& f : mesh.faces) {
        const V3 p[3] = {mesh.points[f[0]].at, mesh.points[f[1]].at, mesh.points[f[2]].at};
        const V3 n = unit(cross(p[1] - p[0], p[2] - p[0]), {});
        for (int k = 0; k < 3; k++) {
            const V3 a = unit(p[(k + 1) % 3] - p[k], {}), b = unit(p[(k + 2) % 3] - p[k], {});
            sum[weld.group[f[k]]] += n * std::acos(std::clamp(dot(a, b), -1., 1.));
        }
    }
    for (size_t i = 0; i < mesh.points.size(); i++) {
        Point& p = mesh.points[i];
        p.normal = unit(sum[weld.group[i]], p.normal);
        p.tangent = unit(p.tangent - p.normal * dot(p.normal, p.tangent), Frame(p.normal).u);
    }
}

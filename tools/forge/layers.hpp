// What lies on top of a finished food: sauce that has run down it, crumbs that fell on it,
// and drops that cling to it. Each layer finds its own place by gravity and by touch.
#pragma once
#include "refine.hpp"
#include "light.hpp"

enum class Kind : uint32_t { film, crumbs, drops };
struct Layer {
    Kind kind = Kind::film;
    /** The mesh this layer is added to, and the meshes it may lie on. */
    uint32_t into = 0;
    std::vector<uint32_t> hosts;
    /** How many runs of sauce, crumbs or drops. */
    uint32_t count = 0;
    /** Smallest and largest: half the width of a run, or the radius of a crumb or drop. */
    double low = 0, high = 0;
    /** Thickness of a film in centimetres, or the height of a drop as a share of its radius. */
    double height = 0;
    /** How far a run flows. For the others, how strongly they gather in patches, 0 to 1. */
    double run = 0;
    /** The least a surface may face up to be landed on: 1 is level, -1 is any. */
    double up = 0;
    /** Sauce was poured on the top: 0 starts runs anywhere, more keeps them near the summit. */
    double crown = 0;
    /** Nothing lies below this height, such as the level of a stock. */
    double floor = -1e6;
    /** Kept to a ring around the middle of the food. */
    double inner = 0, outer = 1e6;
    /** Colour where it is thin and where it is deep. */
    V3 thin{1, 1, 1}, deep{1, 1, 1};
};

namespace layers {
using Triangles = std::vector<std::array<V3, 3>>;
struct Spot {
    V3 at, normal;
    uint32_t host = 0;
};
/** The meshes a layer lies on, as one surface that can be searched. */
struct Ground {
    const std::vector<Mesh>& meshes;
    // Filled while the triangles are gathered, so it has to be made before them.
    std::vector<std::pair<uint32_t, uint32_t>> source;
    Triangles triangles;
    std::vector<double> reach;
    Tree tree;
    Ground(const std::vector<Mesh>& all, const std::vector<uint32_t>& hosts)
        : meshes(all), triangles(gather(all, hosts, source)), tree(triangles) {
        double sum = 0;
        for (const auto& t : triangles) reach.push_back(sum += length(cross(t[1] - t[0], t[2] - t[0])));
    }
    static Triangles gather(const std::vector<Mesh>& all, const std::vector<uint32_t>& hosts,
                            std::vector<std::pair<uint32_t, uint32_t>>& source) {
        Triangles result;
        for (const uint32_t h : hosts)
            for (uint32_t f = 0; f < all[h].faces.size(); f++) {
                const auto& t = all[h].faces[f];
                const auto& p = all[h].points;
                result.push_back({p[t[0]].at, p[t[1]].at, p[t[2]].at});
                source.emplace_back(h, f);
            }
        return result;
    }
    Spot spot(uint32_t face, double b, double c) const {
        const auto [h, f] = source[face];
        const auto& t = meshes[h].faces[f];
        const auto& p = meshes[h].points;
        const auto& at = triangles[face];
        return {at[0] * (1 - b - c) + at[1] * b + at[2] * c,
                unit(p[t[0]].normal * (1 - b - c) + p[t[1]].normal * b + p[t[2]].normal * c), h};
    }
    /** A spot anywhere on the surface, every square centimetre as likely as the next. */
    Spot any(Random& random) const {
        const double pick = random.in(0, reach.back());
        const auto face = uint32_t(std::lower_bound(reach.begin(), reach.end(), pick) - reach.begin());
        double b = random.next(), c = random.next();
        if (b + c > 1) b = 1 - b, c = 1 - c;
        return spot(std::min<uint32_t>(face, uint32_t(triangles.size()) - 1), b, c);
    }
    /** The surface met on the way from here. */
    bool meet(V3 from, V3 way, double far, Spot& found) const {
        const Hit hit = tree.cast(from, way, far);
        if (hit.face == UINT32_MAX) return false;
        found = spot(hit.face, hit.b, hit.c);
        return true;
    }
};
/** Everything that takes up room, whether or not the layer may lie on it. */
inline Triangles solids(const std::vector<Mesh>& meshes, const std::vector<bool>& solid) {
    Triangles result;
    for (size_t m = 0; m < meshes.size(); m++)
        if (solid[m])
            for (const auto& t : meshes[m].faces)
                result.push_back({meshes[m].points[t[0]].at, meshes[m].points[t[1]].at, meshes[m].points[t[2]].at});
    return result;
}
inline V3 middleOf(const Ground& ground) {
    V3 low{1e9, 1e9, 1e9}, high{-1e9, -1e9, -1e9};
    for (const auto& t : ground.triangles)
        for (const V3& p : t) {
            low = {std::min(low.x, p.x), std::min(low.y, p.y), std::min(low.z, p.z)};
            high = {std::max(high.x, p.x), std::max(high.y, p.y), std::max(high.z, p.z)};
        }
    return (low + high) * .5;
}
inline bool within(const Layer& layer, V3 middle, V3 p) {
    const double away = std::hypot(p.x - middle.x, p.z - middle.z);
    return p.y >= layer.floor && away >= layer.inner && away <= layer.outer;
}
/** Nothing rests in this place already, as seen from just above it. */
inline bool clear(const Tree& all, const Spot& s, double room) {
    return all.cast(s.at + s.normal * .015, s.normal, room).face == UINT32_MAX;
}

/** One round patch of sauce. A run is a row of them, close enough to flow into one. */
struct Patch {
    V3 at, normal;
    double radius, height;
    uint32_t run;
};
/** Pours sauce on the food and lets it find its way down, thinning into a tail that ends in a drop. */
inline std::vector<Patch> pour(const Ground& ground, const Tree& all, const Layer& layer, Random& random) {
    std::vector<Patch> patches;
    const V3 middle = middleOf(ground);
    double top = -1e9, base = 1e9;
    for (const auto& t : ground.triangles) top = std::max(top, t[0].y), base = std::min(base, t[0].y);
    uint32_t run = 0;
    for (uint32_t tries = 0; run < layer.count && tries < layer.count * 400; tries++) {
        Spot s = ground.any(random);
        if (s.normal.y < layer.up || !within(layer, middle, s.at) || !clear(all, s, 1.2)) continue;
        if (random.next() > std::exp(-layer.crown * (top - s.at.y) / std::max(.1, top - base))) continue;
        const double wide = random.in(layer.low, layer.high), thick = layer.height * random.in(.75, 1.15);
        patches.push_back({s.at, s.normal, wide, thick, run});
        // It lands as an uneven splash, not a disc.
        for (int k = 0; k < 5; k++) {
            const Frame frame(s.normal);
            const double turn = random.in(0, 2 * M_PI), out = wide * random.in(.45, .95);
            Spot side;
            if (ground.meet(s.at + frame.at(std::cos(turn) * out, std::sin(turn) * out, .4), -s.normal, .9, side))
                patches.push_back({side.at, side.normal, wide * random.in(.4, .8), thick * random.in(.7, 1), run});
        }
        V3 heading{};
        const double way = layer.run * random.in(.35, 1.2), narrow = wide * random.in(.34, .5);
        double gone = 0;
        while (gone < way) {
            const V3 fall = V3{0, -1, 0} + s.normal * s.normal.y;
            const double slope = length(fall);
            if (slope < .12) break;
            const V3 side = cross(s.normal, unit(fall));
            heading = unit(unit(fall) + heading * .8 + side * (.5 * noise(s.at * 2.3, int(run) + 11)));
            const double step = narrow * .4;
            Spot next;
            const V3 ahead = s.at + heading * step;
            if (!ground.meet(ahead + s.normal * .22, -s.normal, .6, next) || dot(next.normal, s.normal) < .3) break;
            if (next.at.y < layer.floor) break;
            s = next, gone += step;
            const double left = 1 - gone / way;
            patches.push_back({s.at, s.normal, narrow * (.62 + .38 * left), thick * (.55 + .3 * left), run});
        }
        // What ran furthest gathers into a drop at the end of its tail.
        if (gone > wide) patches.push_back({s.at, s.normal, narrow * 1.12, thick * 1.05, run});
        run++;
    }
    return patches;
}
/**
 * How deep the sauce is at a point: above zero under it, below zero beside it. Patches of one
 * run share a channel. Two runs that meet flow together.
 */
class Depth {
    const std::vector<Patch>& patches;
    double cell = .1;
    std::unordered_map<uint64_t, std::vector<uint32_t>> grid;
    uint64_t key(int x, int y, int z) const {
        return uint64_t(x + (1 << 20)) << 42 | uint64_t(y + (1 << 20)) << 21 | uint64_t(z + (1 << 20));
    }

public:
    double most = 0;
    Depth(const std::vector<Patch>& all) : patches(all) {
        for (const Patch& p : patches) cell = std::max(cell, p.radius * 1.5), most = std::max(most, p.height);
        for (uint32_t i = 0; i < patches.size(); i++) {
            const V3 p = patches[i].at * (1 / cell);
            grid[key(int(std::floor(p.x)), int(std::floor(p.y)), int(std::floor(p.z)))].push_back(i);
        }
    }
    double at(V3 p, V3 normal) const {
        std::map<uint32_t, double> runs;
        const V3 c = p * (1 / cell);
        for (int x = -1; x < 2; x++)
            for (int y = -1; y < 2; y++)
                for (int z = -1; z < 2; z++) {
                    const auto found = grid.find(key(int(std::floor(c.x)) + x, int(std::floor(c.y)) + y, int(std::floor(c.z)) + z));
                    if (found == grid.end()) continue;
                    for (const uint32_t i : found->second) {
                        const Patch& patch = patches[i];
                        // A thin leaf wears sauce on one side only.
                        if (dot(normal, patch.normal) < .15) continue;
                        const V3 away = p - patch.at;
                        const double deep = patch.height * (1 - dot(away, away) / (patch.radius * patch.radius));
                        const auto [run, fresh] = runs.try_emplace(patch.run, deep);
                        if (!fresh) run->second = std::max(run->second, deep);
                    }
                }
        if (runs.empty()) return -most;
        const double soft = most * .16;
        double sum = 0, high = -1e9;
        for (const auto& [run, deep] : runs) high = std::max(high, deep);
        for (const auto& [run, deep] : runs) sum += std::exp((deep - high) / soft);
        return high + soft * std::log(sum) + most * .16 * noise(p * 2.7, 31);
    }
};
/** Lifts a copy of the surface under the sauce, rounded towards its edge like any wet drop. */
inline void film(std::vector<Mesh>& meshes, const std::vector<bool>& solid, const Layer& layer, Random& random) {
    const Ground ground(meshes, layer.hosts);
    if (ground.triangles.empty()) return;
    const auto patches = pour(ground, Tree(solids(meshes, solid)), layer, random);
    const Depth depth(patches);
    Mesh& target = meshes[layer.into];
    for (const uint32_t h : layer.hosts) {
        Mesh sheet;
        sheet.points = meshes[h].points;
        sheet.faces = meshes[h].faces;
        // Only the skin near a run is kept, and it is split finer as the search closes in.
        for (int pass = 0; pass < 3; pass++) {
            // The depth is kept in `open`, which nothing uses until the light is traced.
            share(sheet.points.size(), [&](size_t i) { sheet.points[i].open = depth.at(sheet.points[i].at, sheet.points[i].normal); });
            const double margin = depth.most * (pass == 0 ? 6 : pass == 1 ? 1.6 : .3);
            std::vector<Triangle> kept;
            for (const auto& f : sheet.faces) {
                const V3 a = sheet.points[f[0]].at, b = sheet.points[f[1]].at, c = sheet.points[f[2]].at;
                double best = std::max({sheet.points[f[0]].open, sheet.points[f[1]].open, sheet.points[f[2]].open});
                if (best <= -margin) {
                    const Point& p = sheet.points[f[0]];
                    best = depth.at((a + b + c) * (1. / 3), p.normal);
                }
                if (best > -margin) kept.push_back(f);
            }
            sheet.faces = std::move(kept);
            tidy(sheet);
            // Fine only where the sauce ends, because that line is what the eye follows.
            if (pass < 2)
                split(sheet, [&](const Point& a, const Point& b) {
                    const bool edge = std::min(a.open, b.open) < depth.most * .3 && std::max(a.open, b.open) > -depth.most * (pass ? .3 : 1);
                    return layer.low * (edge ? pass ? .75 : 1.1 : 1.6);
                });
        }
        // What lies well under the sauce can never be seen, so the food gives its triangles up.
        Mesh& under = meshes[h];
        std::vector<double> covered(under.points.size());
        share(covered.size(), [&](size_t i) { covered[i] = depth.at(under.points[i].at, under.points[i].normal); });
        std::erase_if(under.faces, [&](const Triangle& f) {
            return std::min({covered[f[0]], covered[f[1]], covered[f[2]]}) > depth.most * .3;
        });
        tidy(under);
        const uint32_t base = uint32_t(target.points.size());
        Mesh done;
        done.faces = sheet.faces;
        done.points.resize(sheet.points.size());
        share(sheet.points.size(), [&](size_t i) {
            const Point& from = sheet.points[i];
            const double deep = depth.at(from.at, from.normal), full = depth.most * .8;
            const double lift = deep > 0 ? full * std::pow(std::min(1.3, deep / full), .6) : std::max(deep * .7, -.035);
            Point p = from;
            p.open = 1;
            p.at = from.at + from.normal * lift;
            p.color = mix(layer.thin, layer.deep, smoothstep(0, .85, deep / full));
            done.points[i] = p;
        });
        refreshNormals(done);
        for (const Point& p : done.points) target.points.push_back(p);
        for (const auto& f : done.faces) target.faces.push_back({f[0] + base, f[1] + base, f[2] + base});
    }
}

/** Finds free places, the largest pieces first, so small ones fill the gaps as they do on a plate. */
template <class Lay>
void scatter(const Ground& ground, const Tree& all, const Layer& layer, Random& random, int seed, Lay lay) {
    const V3 middle = middleOf(ground);
    std::vector<double> sizes(layer.count);
    // Many small ones and a few large.
    for (double& size : sizes) size = layer.low + (layer.high - layer.low) * std::pow(random.next(), 2.6);
    std::sort(sizes.rbegin(), sizes.rend());
    std::vector<std::pair<V3, double>> laid;
    for (const double size : sizes)
        for (int tries = 0; tries < 60; tries++) {
            const Spot s = ground.any(random);
            if (s.normal.y < layer.up || !within(layer, middle, s.at)) continue;
            const double patch = .5 + .9 * noise(s.at * .55, seed + 3) + .4 * noise(s.at * 1.7, seed + 4);
            if (random.next() < layer.run && patch < random.next()) continue;
            bool free = true;
            for (const auto& [at, r] : laid)
                if (length(at - s.at) < (r + size) * 1.06) {
                    free = false;
                    break;
                }
            if (!free || !clear(all, s, std::max(.35, size * 3)) || !lay(s, size)) continue;
            laid.emplace_back(s.at, size);
            break;
        }
}
/** A broken crumb: a twenty-sided pebble with its corners knocked about, half sunk where it fell. */
inline bool crumb(Mesh& mesh, const Spot& s, double size, const Layer& layer, Random& random) {
    static constexpr double G = 1.618033988749895;
    static const V3 CORNERS[12] = {{-1, G, 0}, {1, G, 0}, {-1, -G, 0}, {1, -G, 0}, {0, -1, G}, {0, 1, G},
                                   {0, -1, -G}, {0, 1, -G}, {G, 0, -1}, {G, 0, 1}, {-G, 0, -1}, {-G, 0, 1}};
    static constexpr uint32_t SIDES[20][3] = {{0, 11, 5}, {0, 5, 1}, {0, 1, 7}, {0, 7, 10}, {0, 10, 11}, {1, 5, 9}, {5, 11, 4},
                                              {11, 10, 2}, {10, 7, 6}, {7, 1, 8}, {3, 9, 4}, {3, 4, 2}, {3, 2, 6}, {3, 6, 8},
                                              {3, 8, 9}, {4, 9, 5}, {2, 4, 11}, {6, 2, 10}, {8, 6, 7}, {9, 8, 1}};
    const uint32_t base = uint32_t(mesh.points.size());
    const Frame lie(unit(s.normal + random.direction() * .45));
    const double turn = random.in(0, 2 * M_PI), a = random.in(.7, 1.15), b = random.in(.6, 1), c = random.in(.45, .8);
    const V3 color = mix(layer.thin, layer.deep, random.next()) * random.in(.88, 1.08);
    const V3 at = s.at + s.normal * (size * c * .42);
    for (const V3& corner : CORNERS) {
        const V3 way = unit(corner) * (size * random.in(.8, 1.12));
        const double x = way.x * std::cos(turn) - way.z * std::sin(turn), z = way.x * std::sin(turn) + way.z * std::cos(turn);
        Point p;
        p.at = at + lie.at(x * a, z * b, way.y * c);
        p.normal = unit(p.at - at);
        p.color = color * (1 + .1 * lattice(int(base), int(mesh.points.size()), 0, 9));
        p.color = {std::min(1., p.color.x), std::min(1., p.color.y), std::min(1., p.color.z)};
        p.u = p.v = .5;
        p.tangent = Frame(p.normal).u;
        mesh.points.push_back(p);
    }
    for (const auto& f : SIDES) mesh.faces.push_back({base + f[0], base + f[1], base + f[2]});
    return true;
}
/**
 * A clear drop: a low dome whose rim follows the food under it. Drops on a slope hang a little
 * towards the ground. The colour holds the way the food faces there, which the app needs to
 * bend light through the drop.
 */
inline bool drop(Mesh& mesh, const Ground& ground, const Spot& s, double size, const Layer& layer, Random& random) {
    const uint32_t sides = size > (layer.low + layer.high) * .5 ? 12 : 8, base = uint32_t(mesh.points.size());
    const Frame frame(s.normal);
    const V3 fall = V3{0, -1, 0} + s.normal * s.normal.y;
    const double heavy = std::min(1., size / layer.high) * length(fall), turn = random.in(0, 2 * M_PI);
    const double tall = size * layer.height * random.in(.85, 1.15);
    const V3 sag = fall * (size * .3 * heavy);
    std::vector<Point> points;
    auto add = [&](V3 at, V3 normal) {
        Point p;
        p.at = at, p.normal = normal;
        p.color = (s.normal + V3{1, 1, 1}) * .5;
        p.u = p.v = .5;
        p.tangent = Frame(normal).u;
        points.push_back(p);
    };
    add(s.at + s.normal * tall + sag, s.normal);
    for (int ring = 0; ring < 2; ring++)
        for (uint32_t k = 0; k < sides; k++) {
            const double angle = turn + 2 * M_PI * k / sides, wobble = 1 + .12 * noise(V3{std::cos(angle), std::sin(angle), turn} * 1.3, 17);
            const V3 out = frame.at(std::cos(angle), std::sin(angle), 0);
            const double share = ring ? 1 : .62;
            const V3 flat = s.at + out * (size * share * wobble) + sag * share;
            if (!ring) {
                add(flat + s.normal * (tall * .76), unit(s.normal + out * (.9 * layer.height * 2)));
                continue;
            }
            Spot rim;
            if (!ground.meet(flat + s.normal * (size * .9 + .02), -s.normal, size * 1.9 + .04, rim)) return false;
            add(rim.at - s.normal * (size * .04), unit(s.normal * .35 + out * std::min(1., layer.height * 2.4)));
        }
    for (const Point& p : points) mesh.points.push_back(p);
    for (uint32_t k = 0; k < sides; k++) {
        const uint32_t next = (k + 1) % sides, a = base + 1 + k, b = base + 1 + next;
        mesh.faces.push_back({base, a, b});
        mesh.faces.push_back({a, a + sides, b + sides});
        mesh.faces.push_back({a, b + sides, b});
        // Closed underneath, where nobody looks, so the drop is a solid like every other piece.
        if (k > 0 && k + 1 < sides) mesh.faces.push_back({base + 1 + sides, b + sides, a + sides});
    }
    return true;
}
}  // namespace layers

inline void lay(std::vector<Mesh>& meshes, const std::vector<bool>& solid, const Layer& layer, int seed) {
    Random random(uint64_t(seed) + 9001);
    if (layer.kind == Kind::film) return layers::film(meshes, solid, layer, random);
    const layers::Ground ground(meshes, layer.hosts);
    if (ground.triangles.empty()) return;
    const Tree all(layers::solids(meshes, solid));
    Mesh made;
    layers::scatter(ground, all, layer, random, seed, [&](const layers::Spot& s, double size) {
        return layer.kind == Kind::crumbs ? layers::crumb(made, s, size, layer, random)
                                          : layers::drop(made, ground, s, size, layer, random);
    });
    Mesh& target = meshes[layer.into];
    const uint32_t base = uint32_t(target.points.size());
    if (layer.kind == Kind::crumbs) refreshNormals(made);
    for (const Point& p : made.points) target.points.push_back(p);
    for (const auto& f : made.faces) target.faces.push_back({f[0] + base, f[1] + base, f[2] + base});
}

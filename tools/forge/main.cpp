// Reads meshes on stdin and writes finished ones to stdout. It opens no files and no
// connections; tools/forge.ts does all reading, checking and writing of models.
#include <cstdio>
#include <cstdlib>
#include <cstring>
#include "grains.hpp"
#include "layers.hpp"

namespace {
constexpr uint32_t MAGIC = 0x3147464b, MOST = 420000;
[[noreturn]] void fail(const char* why) {
    std::fprintf(stderr, "forge: %s\n", why);
    std::exit(1);
}
template <class T> std::vector<T> read(size_t count) {
    std::vector<T> data(count);
    if (count && std::fread(data.data(), sizeof(T), count, stdin) != count) fail("input ends early");
    return data;
}
uint32_t whole(uint32_t most = MOST) {
    const uint32_t value = read<uint32_t>(1)[0];
    if (value > most) fail("a count is too large");
    return value;
}
double number() {
    const float value = read<float>(1)[0];
    if (!std::isfinite(value) || std::abs(value) > 1e6f) fail("a number is out of range");
    return value;
}
V3 vector() {
    const double x = number(), y = number(), z = number();
    return {x, y, z};
}
template <class T> void write(const std::vector<T>& data) {
    if (!data.empty() && std::fwrite(data.data(), sizeof(T), data.size(), stdout) != data.size()) fail("cannot write");
}
Heap heap() {
    Heap h;
    h.middle = vector(), h.size = vector();
    h.core = number(), h.count = whole(20000), h.keep = whole(20000), h.length = number(), h.girth = number();
    h.sides = whole(16), h.rings = whole(16), h.color = vector();
    h.loose = whole(500), h.floor = number(), h.taper = number();
    if (h.size.x <= 0 || h.size.y <= 0 || h.size.z <= 0 || h.girth <= 0 || h.length <= h.girth || h.sides < 3 || h.rings < 2)
        fail("impossible heap");
    return h;
}
Mesh mesh() {
    const uint32_t points = whole(), faces = whole();
    const auto values = read<float>(size_t(points) * 15);
    const auto corners = read<uint32_t>(size_t(faces) * 3);
    Mesh m;
    m.points.resize(points);
    for (uint32_t i = 0; i < points; i++) {
        const float* v = &values[size_t(i) * 15];
        for (int k = 0; k < 15; k++)
            if (!std::isfinite(v[k])) fail("a point is not a number");
        m.points[i] = {{v[0], v[1], v[2]}, {v[3], v[4], v[5]}, {v[6], v[7], v[8]}, v[9], v[10], {v[11], v[12], v[13]}, v[14]};
    }
    for (uint32_t i = 0; i < faces; i++) {
        const uint32_t* c = &corners[size_t(i) * 3];
        if (c[0] >= points || c[1] >= points || c[2] >= points) fail("a corner is missing");
        m.faces.push_back({c[0], c[1], c[2]});
    }
    return m;
}
Layer layer(uint32_t count) {
    Layer l;
    l.kind = Kind(whole(2)), l.into = whole(count - 1);
    const uint32_t hosts = whole(count);
    for (uint32_t i = 0; i < hosts; i++) l.hosts.push_back(whole(count - 1));
    l.count = whole(4000);
    l.low = number(), l.high = number(), l.height = number(), l.run = number(), l.up = number(), l.crown = number();
    l.floor = number(), l.inner = number(), l.outer = number();
    l.thin = vector(), l.deep = vector();
    // A drop finer than this would fill the memory with points nobody can see.
    if (l.low < .008 || l.high < l.low || l.high > 5 || l.height <= 0 || l.run < 0 || l.run > 60 || hosts == 0)
        fail("impossible layer");
    return l;
}
void send(const Mesh& m) {
    write(std::vector<uint32_t>{uint32_t(m.points.size()), uint32_t(m.faces.size())});
    std::vector<float> values;
    for (const Point& p : m.points)
        for (const double v : {p.at.x, p.at.y, p.at.z, p.normal.x, p.normal.y, p.normal.z, p.color.x, p.color.y, p.color.z,
                               p.u, p.v, p.tangent.x, p.tangent.y, p.tangent.z, p.hand, p.open, p.through})
            values.push_back(float(v));
    write(values);
    std::vector<uint32_t> corners;
    for (const auto& f : m.faces) corners.insert(corners.end(), f.begin(), f.end());
    write(corners);
}
}  // namespace

int main() {
    if (whole(UINT32_MAX) != MAGIC) fail("not a forge job");
    const int seed = int(whole());
    Bake light;
    light.rays = whole(4096), light.inner = whole(4096), light.reach = number();
    const uint32_t table = whole(256);
    const double span = number();
    const uint32_t count = whole(64);
    std::vector<Mesh> meshes(count);
    std::vector<Body> bodies;
    for (uint32_t i = 0; i < count; i++) {
        Body body{&meshes[i], {}, whole(1) != 0, whole(1) != 0, 0};
        body.paint = vector(), body.fade = number();
        Shape shape;
        shape.relax = whole(64), shape.edge = number(), shape.rounds = whole(4), shape.relief = Relief(whole(4));
        shape.height = number(), shape.width = number();
        if (shape.width <= 0) fail("impossible relief");
        const bool heaped = whole(1) != 0;
        const Heap pile = heaped ? heap() : Heap{};
        meshes[i] = mesh();
        if (heaped) heapUp(meshes[i], pile, seed + int(i) * 101);
        else refine(meshes[i], shape, seed + int(i) * 101);
        bodies.push_back(body);
    }
    std::vector<bool> solid;
    for (const Body& body : bodies) solid.push_back(body.solid);
    const uint32_t layers = whole(32);
    if (layers && !count) fail("a layer needs a food");
    for (uint32_t i = 0; i < layers; i++) lay(meshes, solid, layer(count), seed + int(i) * 211);
    bake(bodies, light);
    for (const Mesh& m : meshes) send(m);
    if (table) write(ground(bodies, table, light.rays, span));
    if (std::fflush(stdout)) fail("cannot write");
}

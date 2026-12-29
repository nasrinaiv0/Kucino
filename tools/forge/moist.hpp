// Works out where a dish raised from a photograph is wet, from the photograph on it: what is
// liquid, what glistens and what stays dry. The answer goes into the picture of its shine.
#pragma once
#include <vector>
#include "vec.hpp"

struct Skin {
    uint32_t size = 0;
    /** How moist the dish is as a whole: 0 for a dry crust, 1 for something under sauce. */
    double wet = 0;
    /** One value for each spot: its colour from 0 to 1, how rough it is, and how much of the wet it may take: 0 for the vessel. */
    std::vector<V3> colour;
    std::vector<double> rough;
    std::vector<uint8_t> food;
};
/** What each spot gets: how much of a wet film lies on it, how rough it is, and how much is liquid. */
struct Moist {
    double film = 0, rough = 1, liquid = 0;
};

inline double lightness(V3 c) { return dot(c, {.2126, .7152, .0722}); }
/** The average of a square around each spot, three times over, which comes close to a soft lens. */
inline std::vector<double> soften(std::vector<double> field, uint32_t size, int reach) {
    std::vector<double> next(field.size());
    const int n = int(size);
    for (int pass = 0; pass < 6; pass++) {
        const int along = pass % 2 ? n : 1, across = pass % 2 ? 1 : n;
        for (int row = 0; row < n; row++) {
            auto at = [&](int i) { return field[size_t(row * across + std::clamp(i, 0, n - 1) * along)]; };
            double sum = 0;
            for (int i = -reach; i <= reach; i++) sum += at(i);
            for (int i = 0; i < n; i++) {
                next[size_t(row * across + i * along)] = sum / (2 * reach + 1);
                sum += at(i + reach + 1) - at(i - reach);
            }
        }
        std::swap(field, next);
    }
    return field;
}
/** The colour of the plate itself, read where it still shows: just outside the food. */
inline V3 bare(const Skin& skin) {
    std::vector<double> found[3];
    const int n = int(skin.size), step = std::max(1, n / 40);
    for (int y = step; y < n - step; y++)
        for (int x = step; x < n - step; x++) {
            const size_t i = size_t(y * n + x);
            if (skin.food[i]) continue;
            const bool beside = skin.food[i - size_t(step)] || skin.food[i + size_t(step)] ||
                                skin.food[i - size_t(step * n)] || skin.food[i + size_t(step * n)];
            if (!beside) continue;
            for (int k = 0; k < 3; k++) found[k].push_back(skin.colour[i][k]);
        }
    double tone[3] = {-9, -9, -9};
    for (int k = 0; k < 3; k++)
        if (!found[k].empty()) {
            const auto half = found[k].begin() + long(found[k].size() / 2);
            std::nth_element(found[k].begin(), half, found[k].end());
            tone[k] = *half;
        }
    return {tone[0], tone[1], tone[2]};
}
inline std::vector<Moist> moisten(const Skin& skin) {
    const size_t count = skin.colour.size();
    const uint32_t unit_ = std::max(1u, skin.size / 512);
    std::vector<double> light(count);
    for (size_t i = 0; i < count; i++) light[i] = lightness(skin.colour[i]);
    const auto near = soften(light, skin.size, int(3 * unit_)), wide = soften(light, skin.size, int(9 * unit_));
    std::vector<double> busy(count);
    for (size_t i = 0; i < count; i++) busy[i] = std::abs(light[i] - near[i]);
    busy = soften(busy, skin.size, int(5 * unit_));
    const auto rough = soften(skin.rough, skin.size, int(unit_));
    const V3 plate = bare(skin);
    std::vector<Moist> result(count);
    for (size_t i = 0; i < count; i++) {
        if (!skin.food[i]) {
            result[i] = {0, skin.rough[i], 0};
            continue;
        }
        const V3 c = skin.colour[i];
        const double most = std::max({c.x, c.y, c.z}), least = std::min({c.x, c.y, c.z});
        const double strong = most > 1e-6 ? (most - least) / most : 0;
        // The studio in Python left what lies level in a soup smoother than all else.
        const double liquid = smoothstep(.275, .215, rough[i]);
        // Where the plate looks through between the food there is nothing wet.
        const double open = smoothstep(.16, .06, length(c - plate)) * smoothstep(.03, .012, busy[i]);
        // Rice, dough and flour are pale and without colour. Milk is too, but it lies smooth.
        const double pale = smoothstep(.5, .74, most) * smoothstep(.42, .16, strong) * smoothstep(.006, .022, busy[i]);
        // A spot lighter and greyer than what is around it is where a lamp was mirrored.
        const double glint = smoothstep(.03, .14, light[i] - wide[i]) * smoothstep(.75, .3, strong) * (1 - pale);
        const double wet = skin.wet * skin.food[i] / 255.;
        double film = wet * (1 - .8 * pale) * (1 + .5 * glint);
        // A film is never even: it gathers in the hollows and thins out over the tops.
        film *= 1 - .45 * smoothstep(-.02, .09, near[i] - wide[i]) * (1 - glint);
        film = std::clamp(std::max(film, liquid * (.35 + .65 * wet)), 0., 1.) * (1 - open * (1 - liquid));
        const double body = mix(.64, .34, film) - .12 * glint * wet;
        result[i] = {film, mix(mix(body, skin.rough[i], open * (1 - liquid)), .12, liquid * wet), liquid};
    }
    return result;
}

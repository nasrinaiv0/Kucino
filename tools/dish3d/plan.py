"""plan.py <dish>: puts together what was measured (plans/), what the builder wrote (bodies/) and the colours found so far.

The whole plan goes to .cache/dish3d/plans, where Blender and the forge read it. Prints `measure` when the
photograph has to be looked at (again), and a line that begins with CHECK for each slip it finds.
"""
import hashlib
import json
import sys

from here import HOME, MENU, WORK, numbers, outlines, read, write

import menu  # noqa: E402  (of tools/plated)

# What the outlines and their numbers depend on. Change one of these and the numbers change too.
MEASURED = "circle oval rim wide mend rect beyond".split()
KEPT = "parts measured outlines".split()        # where the numbered parts lie: see places.py
LOOSE = "strew threads paper cup pool".split()      # may share a part with what lies on them


def whole(dish):
    base, body = read(HOME / f"plans/{dish}.json"), read(HOME / f"bodies/{dish}.json", {})
    tones = WORK / "tones" / dish
    plan = {k: v for k, v in base.items() if k not in KEPT} | {"tint": [1, 1, 1]}
    if tones.with_suffix(".json").exists():
        plan["tones"] = read(tones.with_suffix(".json"))
    plan |= read(tones.with_suffix(".look"), {})
    plan |= {k: v for k, v in body.items() if k not in ("draft", "notes")}
    plan.setdefault("layers", [])
    plan.setdefault("wide", 1600)
    key = {k: plan[k] for k in MEASURED if k in plan} | {"photo": menu.digest(MENU, dish, 2), "way": 4}
    # The rim that was traced on the photograph is truer than any circle.
    if "oval" not in plan and "rect" not in plan and (WORK / "seen" / dish / "rim.json").exists() and plan.get("traced", 1):
        plan["oval"] = [*plan["circle"], plan["circle"][2], 0, 2]
    return plan, hashlib.sha256(json.dumps(key, sort_keys=True).encode()).hexdigest()


def slips(dish, plan):
    """A part in two entries, a large one in none, a number that does not exist."""
    masks = outlines(dish)
    if masks is None:
        return
    named = {}
    for one in plan.get("bodies", []):
        loose = one["kind"] in LOOSE or "mound" in one["kind"]
        for n in numbers(one.get("where", [])):
            named.setdefault(n, set()).update(() if loose else (one["name"],))
        for n in one.get("hollow", {}).get("parts", []):
            named.setdefault(n, set())
    for n, who in sorted(named.items()):
        if n >= len(masks) or not masks[n].any():
            print(f"CHECK {dish}: there is no part {n}")
        elif len(who) > 1:
            print(f"CHECK {dish}: part {n} is in {' and '.join(sorted(who))}. One of them is a mistake")
    drawn = any(not isinstance(place, (int, list)) for one in plan.get("bodies", []) for place in one.get("where", []))
    large = [(n, 100 * mask.mean()) for n, mask in enumerate(masks) if n not in named and mask.mean() > .012]
    if large:
        why = " (fine if you drew them yourself or they are dish or table)" if drawn else ""
        print(f"CHECK {dish}: large parts in no entry{why}: " + ", ".join(f"{n} ({a:.1f}% of the picture)" for n, a in large))


if __name__ == "__main__":
    name = sys.argv[1]
    plan, key = whole(name)
    write(WORK / f"plans/{name}.json", plan)
    if read(WORK / f"keys/{name}.json") != key:
        write(WORK / f"keys/{name}.next", key)
        print("measure")
    elif plan.get("bodies"):
        slips(name, plan)

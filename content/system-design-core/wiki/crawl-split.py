"""Links shared out to any machine, or by site."""

import hashlib

from visuals import at, column, scene, still

GROUPS, MACHINES = 3_000, 15
each = GROUPS // MACHINES
assert each == 200
SITES = ["fern-garden.example", "kettle-blog.example"]


def home(site):
    """The group of a site, from a hash of its name, and the machine that has the group."""
    group = int.from_bytes(hashlib.sha256(site.encode()).digest()) % GROUPS
    return group, group // each + 1


assert [home(site) for site in SITES] == [(36, 1), (1791, 9)]


def way(title, note, wires, badge, **marks):
    s = scene(wide=(310, 278))
    for i, machine in enumerate([1, 9]):
        s.part(f"m{i}", "server", at(46, 68 + i * 130), name=f"Machine {machine}")
    for i, site in enumerate(SITES):
        s.part(f"s{i}", "browser", at(224, 68 + i * 130, badge=(0, -46)), name=site)
    for id, a, b, points in wires:
        s.wire(id, a, b, points=points)
    return column(s.draw(badges=badge, **marks), title=title, note=note)


still(
    "Two machines, and a page of the garden site that is due at 0:05.",
    way(
        "Any machine, any site", "Both ask at 0:05. To prevent it, they need a shared lock for every fetch.",
        [("a", "m0", "s0", [(80, 68), (182, 68)]), ("b", "m1", "s0", [(80, 198), (134, 198), (134, 80), (182, 80)])],
        {"s0": ("2 at once", "bad")}, bad=["a", "b"],
    ),
    way(
        "One machine for each site", "A hash of the site's name picks one machine, and only that one keeps the pause.",
        [("a", "m0", "s0", [(80, 68), (182, 68)]), ("b", "m1", "s1", [(80, 198), (182, 198)])],
        {"s0": ("1 at a time", "done"), "s1": ("1 at a time", "done")}, now=["a", "b"],
    ),
)

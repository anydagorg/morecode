"""Maya and Jonas change the same playlist from the same version, and the versions show it."""

from visuals import at, go, scene, step

s = scene(wide=(680, 300), narrow=(340, 390))
s.part("maya", "phone", at(60, 60, badge=(86, -40)), at(76, 50, badge=(74, 0)), name="Maya")
s.part("jonas", "phone", at(60, 214, badge=(86, 0)), at(264, 50, badge=(0, -40)), name="Jonas")
s.part("m7", "database", at(440, 60, value=(122, -12), badge=(122, 18)), at(76, 260, value=(0, 74), badge=(0, 104)), name="Machine 7")
s.part("m3", "database", at(440, 214, value=(122, -12), badge=(122, 18)), at(264, 260, value=(0, 74), badge=(0, 104)), name="Machine 3")
s.wire("a", "maya", "m7", narrow={})
s.wire("b", "jonas", "m3", narrow={})
s.wire("sync", "m7", "m3", plain=True, narrow={})


def bump(version, machine):
    return version | {machine: version.get(machine, 0) + 1}


def show(version):
    return " ".join(f"{m}:{n}" for m, n in version.items())


def covers(a, b):
    """Whether version a has seen everything in b."""
    return all(a.get(m, 0) >= n for m, n in b.items())


base, songs = {7: 6}, {f"song {i}" for i in range(14)}
step(
    "Both phones show the same list: 14 songs, version `7:6`.",
    s.draw(values={"m7": show(base), "m3": show(base)}, badges={"m7": "14 songs", "m3": "14 songs"}, hidden="sync"),
)
one, ones = bump(base, 7), songs | {"Maya's"}
assert show(one) == "7:7" and len(ones) == 15
step(
    "Maya adds a song. Machine 7 takes it and **counts one up**: `7:7`.",
    s.draw(now="a", hidden="sync", values={"m7": (show(one), "now"), "m3": show(base)}, badges={"m7": "15 songs", "m3": "14 songs"}, moves=[go("a", tag="+1, saw 7:6")]),
)
two, twos = bump(base, 3), songs | {"Jonas's"}
assert show(two) == "7:6 3:1" and len(twos) == 15
step(
    "Jonas adds one at the same moment. Machine 3 starts **its own count**: `3:1`.",
    s.draw(now="b", hidden="sync", values={"m7": show(one), "m3": (show(two), "now")}, badges={"m7": "15 songs", "m3": "15 songs"}, moves=[go("b", tag="+1, saw 7:6")]),
)
kept = f"{show(one)} | {show(two)}"
assert not covers(one, two) and not covers(two, one) and covers(one, base)
step(
    "Neither version has seen the other's change. So the store **keeps both**.",
    s.draw(bad="sync", values={"m7": kept, "m3": kept}, badges={"m7": ("2 versions", "bad"), "m3": ("2 versions", "bad")}, moves=[go("sync"), go("-sync")]),
)
both = ones | twos
assert len(both) == 16
step(
    "Maya's app opens the list, gets both, and joins them: **16 songs**.",
    s.draw(now="a", back="a", values={"m7": kept, "m3": kept}, badges={"m7": ("2 versions", "bad"), "m3": ("2 versions", "bad"), "maya": ("16 songs", "done")}, moves=[go("-a", tag="both", ms=1500)]),
)
seen = {m: max(one.get(m, 0), two.get(m, 0)) for m in (7, 3)}
final = bump(seen, 7)
assert show(final) == "7:8 3:1" and covers(final, one) and covers(final, two)
step(
    "It saves them as `7:8 3:1`, which covers both. **No song is lost.**",
    s.draw(now=["a", "sync"], values={"m7": show(final), "m3": show(final)}, badges={"m7": ("16 songs", "done"), "m3": ("16 songs", "done")}, moves=[go("a", "sync", tag="16 songs", ms=2000)]),
)

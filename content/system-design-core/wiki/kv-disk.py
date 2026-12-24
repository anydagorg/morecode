"""One machine: a write goes to a log, to memory and to a file, and a read opens one file of three."""

import hashlib

from visuals import at, go, scene, step

BITS, HASHES = 64, 3


def places(key):
    digest = hashlib.sha256(key.encode()).digest()
    return {digest[i] % BITS for i in range(HASHES)}


FILES = {
    1: ["playlist:gym", "playlist:rain"],
    2: ["playlist:focus", "playlist:party"],
    3: ["playlist:trip", "playlist:sleep"],
}
filters = {n: set().union(*map(places, keys)) for n, keys in FILES.items()}


def maybe(n, key):
    """What a Bloom filter says: False is certain, True is a maybe."""
    return places(key) <= filters[n]


ASKED = "playlist:gym"
assert [maybe(n, ASKED) for n in (1, 2, 3)] == [True, False, False]
assert all(maybe(n, key) for n, keys in FILES.items() for key in keys)

box = (136, 56)
s = scene(wide=(680, 300), narrow=(340, 470))
s.part("call", "server", at(44, 88), at(44, 44, 0.9), name="Machine 7")
s.part("mem", "block", at(236, 88, size=box, badge=(0, -47)), at(236, 44, size=box, badge=(0, 47)), name="Memory")
s.part("log", "file", at(236, 222, 0.9), at(44, 214, 0.9), name="Log", note="on disk")
for i, n in enumerate((3, 2, 1)):
    s.part(f"f{n}", "block", at(476, 40 + i * 92, size=(140, 56), badge=(134, 0)), at(236, 176 + i * 106, size=box, badge=(0, 46)), name=f"File {n}")
s.wire("append", "call", "log", leave="bottom", enter="left", narrow={"points": [(44, 98), (44, 180)]})
s.wire("put", "call", "mem", narrow={})
s.wire("w3", "mem", "f3", points=[(312, 78), (348, 78), (348, 40), (398, 40)], narrow={"points": [(236, 80), (236, 140)]})
s.wire("w2", "mem", "f2", points=[(312, 88), (358, 88), (358, 132), (398, 132)], narrow={"points": [(160, 58), (138, 58), (138, 282), (160, 282)]})
s.wire("w1", "mem", "f1", points=[(312, 98), (348, 98), (348, 224), (398, 224)], narrow={"points": [(160, 68), (126, 68), (126, 388), (160, 388)]})

old = {"f1": "gym, rain", "f2": "focus, party"}
looks = ["w1", "w2", "w3"]
step(
    "Maya's change goes to the end of a **log** on disk, so a crash can't lose it.",
    s.draw(now="append", hidden=looks, values=old | {"mem": "sleep", "f3": "not there yet"}, moves=[go("append", tag="trip")]),
)
step(
    "Then it goes into **memory**, sorted by key. Now machine 7 can say yes.",
    s.draw(now=["put", "mem"], filled={"mem": 1}, hidden=looks, values=old | {"mem": "sleep, trip", "f3": "not there yet"}, moves=[go("put", tag="trip")]),
)
full = old | {"mem": "empty", "f3": "sleep, trip"}
step(
    "Memory is full, so all of it becomes a **sorted file** that never changes.",
    s.draw(now=["w3", "f3"], filled={"f3": 1}, hidden=["w1", "w2"], values=full, moves=[go("w3", tag="all of it")]),
)
step(
    "Later someone opens the `gym` list. It is not in memory. Which file has it?",
    s.draw(now="put", hidden=looks, values=full, badges={"mem": ("not here", "bad")}, moves=[go("put", tag="gym?")]),
)
no = {"f3": ("not here", "bad"), "f2": ("not here", "bad"), "f1": ("maybe", "now")}
step(
    "Each file has a **Bloom filter** in memory. Two say no, and one says maybe.",
    s.draw(open=looks, values=full, badges=no),
)
step(
    "Only that file is opened. **One look on disk in place of three.**",
    s.draw(now="w1", back="w1", hidden=["w2", "w3"], filled={"f1": 1}, values=full, badges={"f1": ("found", "done")}, moves=[go("-w1", tag="gym")]),
)

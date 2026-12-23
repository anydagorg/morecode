"""An LSM tree: one new value of `cpu` on its way from memory to a merged file."""

from visuals import at, go, scene, step

older, memory = {"cpu": 64}, {"req": 42}
full = dict(sorted((memory | {"cpu": 71}).items()))
merged = dict(sorted((older | full).items()))  # the newest value of a key wins


def show(of):
    return " · ".join(f"{key} {value}" for key, value in of.items())


assert show(merged) == "cpu 71 · req 42"
box = (132, 60)
s = scene(wide=(680, 268), narrow=(340, 436))
s.part("app", "server", (42, 100), at(42, 56, 0.9), name="Server")
s.part("mem", "block", at(200, 100, size=box, badge=(0, -46)), at(244, 56, size=box, badge=(0, -43)), name="memtable")
s.part("log", "file", at(200, 206, 0.9), at(42, 210, 0.9), name="Log")
s.part("new", "block", at(406, 66, size=box, badge=(0, -46)), at(244, 172, size=box, badge=(36, -46)), name="SSTable 2")
s.part("old", "block", at(406, 200, size=box, badge=(0, 46)), at(244, 284, size=box, badge=(36, -46)), name="SSTable 1")
s.part("one", "block", at(606, 133, size=box), at(244, 396, size=box), name="SSTable 3")
s.wire("append", "app", "log", leave="bottom", enter="left", narrow={"leave": "bottom", "enter": "top"})
s.wire("put", "app", "mem", narrow={"points": [(74, 44), (170, 44)]})
s.wire("flush", "mem", "new", shift=(-10, 0), bend=304, narrow={"points": [(206, 94), (206, 134)]})
s.wire("look", "mem", "old", shift=(10, 0), bend=304, narrow={"points": [(170, 68), (156, 68), (156, 284), (170, 284)]})
s.wire("m2", "new", "one", shift=(0, -10), bend=506, narrow={"points": [(318, 172), (330, 172), (330, 396), (318, 396)]})
s.wire("m1", "old", "one", shift=(0, 10), bend=506, narrow={"points": [(244, 322), (244, 358)]})

step(
    "A server reports `cpu 71`. It goes into a **log** first, in case of a crash.",
    s.draw(now="append", values={"mem": show(memory), "old": show(older)}, moves=[go("append", tag="cpu 71")]),
)
step(
    "Then into the **memtable**, sorted in memory. The write is done.",
    s.draw(now=["put", "mem"], filled={"mem": 1}, values={"mem": show(full), "old": show(older)}, moves=[go("put", tag="cpu 71")]),
)
step(
    "The memtable is full. It goes to disk in one go, as a sorted **SSTable**.",
    s.draw(now=["flush", "new"], filled={"new": 1}, values={"new": show(full), "old": show(older)}, moves=[go("flush", tag="all of it")]),
)
assert not any("net" in keys for keys in (full, older))
missing = ("not here", "bad")
step(
    "Reads pay for it: looking for `net` can mean searching **every file**.",
    s.draw(
        now=["put", "flush", "look"],
        values={"new": show(full), "old": show(older)},
        badges={"mem": missing, "new": missing, "old": missing},
        moves=[go("put", "flush", tag="net?"), go("put", "look", tag="net?")],
    ),
)
step(
    "**Compaction** merges the files and drops the old `cpu 64`. One file to search.",
    s.draw(now=["m1", "m2"], filled={"one": 1}, values={"one": show(merged)}, moves=[go("m2"), go("m1")]),
)

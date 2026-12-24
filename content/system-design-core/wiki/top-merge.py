"""Each counter sends its own top 3, one server merges them, and readers get the saved list."""

import heapq

from visuals import at, go, scene, step

LISTS = {"Counter 1": [850, 820, 810], "Counter 2": [300, 240, 120], "Counter 20": [280, 260, 110]}
best = heapq.nlargest(3, sum(LISTS.values(), []))
assert best == LISTS["Counter 1"]
assert 20 * 100 == 2_000  # entries to merge, when each of 20 counters sends 100

s = scene(wide=(680, 236), narrow=(340, 414))
for i, name in enumerate(LISTS):
    s.part(f"c{i}", "block", at(88, 38 + i * 80, size=(150, 58)), at(76, 38 + i * 80, size=(140, 58)), name=name)
s.part("merge", "server", at(310, 118, badge=(0, -54)), at(270, 118, badge=(0, -54)), name="Merger")
s.part("lists", "cache", at(476, 118, badge=(0, -54)), at(270, 304, badge=(0, 88)), name="Lists", note="in memory")
s.part("reader", "phone", at(630, 118, badge=(0, -54)), at(76, 304, badge=(0, -52)), name="Reader")
s.wire("w0", "c0", "merge", points=[(171, 38), (222, 38), (222, 104), (276, 104)], narrow={"points": [(154, 38), (190, 38), (190, 104), (236, 104)]})
s.wire("w1", "c1", "merge", points=[(171, 118), (276, 118)], narrow={"points": [(154, 118), (236, 118)]})
s.wire("w2", "c2", "merge", points=[(171, 198), (222, 198), (222, 132), (276, 132)], narrow={"points": [(154, 198), (190, 198), (190, 132), (236, 132)]})
s.wire("save", "merge", "lists", narrow={})
s.wire("ask", "reader", "lists", narrow={})
ALL = ["w0", "w1", "w2"]
OLD, NEW = {"lists": "15:05"}, {"lists": ("15:06", "now")}
values = {f"c{i}": " ".join(f"{n}k" for n in top) for i, top in enumerate(LISTS.values())}

step("At 15:06 each counter has the top 3 of **its own** videos.", s.draw(values=values, filled={"lists": 1}, badges=OLD))
step(
    "All 20 counters send their three to one server, the merger.",
    s.draw(now=ALL, values=values, filled={"lists": 1}, badges=OLD, moves=[go(w, tag="top 3", ms=1800) for w in ALL]),
)
step(
    "It keeps the best three. This time all of them come from counter 1.",
    s.draw(values=values, done="c0", filled={"lists": 1}, badges=OLD | {"merge": ("3 of 60", "done")}),
)
step(
    "It saves the finished list. The old one is replaced in one go.",
    s.draw(now="save", values=values, filled={"lists": 1}, badges=NEW, moves=[go("save", tag="15:06")]),
)
step(
    "Readers get the saved list. **Nobody waits for the counting.**",
    s.draw(now="ask", back="ask", values=values, filled={"lists": 1}, badges={"lists": "15:06", "reader": ("top 3", "done")}, moves=[go("ask", "-ask", tag="last hour?", ms=2000)]),
)

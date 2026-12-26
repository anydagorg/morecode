"""A heap that is kept from minute to minute goes wrong when a count falls. A new one is right."""

import heapq

from visuals import at, go, scene, step

totals = {"Penguin race": 900, "Night train": 850, "Paper rocket": 820, "One-pan ramen": 810}
names = list(totals)
heap = heapq.nlargest(3, totals, key=totals.get)
assert "One-pan ramen" not in heap

s = scene(wide=(680, 304), narrow=(340, 424))
SMALL = [(88, 64), (252, 64), (88, 156), (252, 156)]
for i, name in enumerate(names):
    s.part(f"v{i}", "block", at(100 + i * 160, 64, size=(136, 56), badge=(0, -46)), at(*SMALL[i], size=(140, 56), badge=(0, -46)), name=name)
s.part("h0", "block", at(340, 184, size=(136, 56), badge=(136, 0)), at(170, 296, size=(136, 56), badge=(118, 0)), name="Smallest")
s.part("h1", "block", at(240, 274, size=(136, 56)), at(90, 392, size=(136, 56)), name="Kept")
s.part("h2", "block", at(440, 274, size=(136, 56)), at(250, 392, size=(136, 56)), name="Kept")
s.wire("a", "h0", "h1", plain=True, points=[(306, 214), (306, 228), (240, 228), (240, 244)], narrow={"points": [(136, 326), (136, 344), (90, 344), (90, 362)]})
s.wire("b", "h0", "h2", plain=True, points=[(374, 214), (374, 228), (440, 228), (440, 244)], narrow={"points": [(204, 326), (204, 344), (250, 344), (250, 362)]})
s.wire("w3", "v3", "h0", points=[(580, 100), (580, 184), (416, 184)], narrow={"points": [(252, 192), (252, 226), (186, 226), (186, 260)]})
ALL = [f"v{i}" for i in range(4)]


def draw(**more):
    values = {f"v{i}": f"{totals[name]}k" for i, name in enumerate(names)}
    values |= {f"h{i}": f"{n}k" for i, n in enumerate(sorted(totals[name] for name in heap))}
    values = {f"h{i}": "empty" for i in range(3)} | values
    hidden = [] if more.get("bad") == "w3" else ["w3"]
    return s.draw(values=values, filled={f"h{i}": 1 for i in range(len(heap))}, hidden=hidden, **more)


step("The heap from 15:05 is kept. One-pan ramen is **turned away** by 820k.", draw(bad="w3", badges={"v3": ("too small", "bad")}, moves=[go("w3", "-w3", tag="810k", ms=2000)]))
totals["Penguin race"] = 700
step("Then Penguin race loses its big minute and falls to 700k.", draw(now=["v0", "h0"], badges={"v0": ("-200k", "bad")}))
assert min(totals[name] for name in heap) < totals["One-pan ramen"]
step("One-pan ramen has more now, but the heap has **forgotten** it.", draw(bad="h0", badges={"h0": ("wrong", "bad")}))
heap = []
step("So start each minute with an **empty** heap, and read all the totals.", draw(now=ALL))
heap = heapq.nlargest(3, totals, key=totals.get)
assert sorted(totals[name] for name in heap) == [810, 820, 850]
step("Now it's right. **When counts can fall, build the list again.**", draw(done=["h0", "h1", "h2"]))

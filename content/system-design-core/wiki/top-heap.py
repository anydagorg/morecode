"""Counter 1 at 15:06: it reads its totals one by one and keeps the best three in a heap."""

import heapq

from visuals import at, go, scene, step

READ = [("Night train", 850), ("Paper rocket", 820), ("Penguin race", 700), ("Kite storm", 90), ("One-pan ramen", 810)]
assert 40e6 / 20 == 2e6  # totals of one counter, for the last hour

s = scene(wide=(680, 304), narrow=(340, 424))
SMALL = [(58, 64), (170, 64), (282, 64), (104, 156), (236, 156)]
for i, (name, _) in enumerate(READ):
    s.part(f"v{i}", "block", at(72 + i * 134, 64, size=(120, 56), badge=(0, -46)), at(*SMALL[i], size=(108 if i < 3 else 122, 56), badge=(0, -46)), name=name)
s.part("h0", "block", at(340, 184, size=(136, 56), badge=(136, 0)), at(170, 296, size=(136, 56), badge=(118, 0)), name="Smallest")
s.part("h1", "block", at(240, 274, size=(136, 56)), at(90, 392, size=(136, 56)), name="Kept")
s.part("h2", "block", at(440, 274, size=(136, 56)), at(250, 392, size=(136, 56)), name="Kept")
s.wire("a", "h0", "h1", plain=True, points=[(306, 214), (306, 228), (240, 228), (240, 244)], narrow={"points": [(136, 326), (136, 344), (90, 344), (90, 362)]})
s.wire("b", "h0", "h2", plain=True, points=[(374, 214), (374, 228), (440, 228), (440, 244)], narrow={"points": [(204, 326), (204, 344), (250, 344), (250, 362)]})
s.wire("w3", "v3", "h0", points=[(474, 100), (474, 178), (416, 178)], narrow={"points": [(104, 192), (104, 226), (154, 226), (154, 260)]})
s.wire("w4", "v4", "h0", points=[(608, 100), (608, 190), (416, 190)], narrow={"points": [(236, 192), (236, 226), (186, 226), (186, 260)]})
heap = []


def draw(**more):
    values = {f"v{i}": f"{n}k" for i, (_, n) in enumerate(READ)}
    values |= {f"h{i}": f"{n}k" for i, n in enumerate(sorted(heap))}
    values = {f"h{i}": "empty" for i in range(3)} | values
    hidden = [w for w in ("w3", "w4") if w not in (more.get("now", ()), more.get("bad", ()))]
    return s.draw(values=values, filled={f"h{i}": 1 for i in range(len(heap))}, hidden=hidden, **more)


step("Counter 1 has a total for each of its videos. We want its **top 3**.", draw())
for _, n in READ[:3]:
    heapq.heappush(heap, n)
step("The first three go straight in. The heap keeps the **smallest** on top.", draw(now=["v0", "v1", "v2"]))
assert READ[3][1] < heap[0] == 700
step("Kite storm has 90k and the smallest has 700k. **One look**, and it's out.", draw(bad="w3", badges={"v3": ("too small", "bad")}, moves=[go("w3", "-w3", tag="90k", ms=2000)]))
assert READ[4][1] > heap[0]
assert heapq.heapreplace(heap, READ[4][1]) == 700
step("One-pan ramen has 810k, so it takes the place of Penguin race.", draw(now="w4", badges={"v4": ("in", "done"), "v2": ("out", "bad")}, moves=[go("w4", tag="810k", ms=1800)]))
assert sorted(heap) == [810, 820, 850]
step("After 2M totals the heap holds the top 3. **Most took a single look.**", draw(done=["h0", "h1", "h2"]))

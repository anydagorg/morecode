"""Three sites, one fetcher: each site has a queue and a time before which it is left alone."""

from visuals import at, go, scene, step

PAUSE, FETCH = 5, 2  # seconds: one page every 5 for each site, and a fetch takes about 2
SITES = ["fern-garden", "kettle-blog", "moor-trains"]


def clock(t):
    return f"0:{t:02}"


# The fetcher takes the site that may be asked first, and records what it did.
due, now, log = dict.fromkeys(SITES, 0), 0, []
while len(log) < 4:
    site = min(due, key=due.get)
    now = max(now, due[site])
    due[site] = now + PAUSE
    log.append((now, site, dict(due)))
    now += FETCH
assert [(t, site) for t, site, _ in log] == [(0, SITES[0]), (2, SITES[1]), (4, SITES[2]), (6, SITES[0])]
assert log[0][2][SITES[0]] == 5

s = scene(wide=(680, 250), narrow=(340, 398))
ways = {}
for i, site in enumerate(SITES):
    s.part(f"q{i}", "block", at(122, 44 + i * 81, size=(212, 62)), at(118, 38 + i * 78, size=(204, 62)), name=f"{site}.example")
    y, small = 44 + i * 81, 38 + i * 78
    into = 107 + i * 18
    way = [(236, y), (378, y)] if i == 1 else [(236, y), (310, y), (310, into), (378, into)]
    down = 306 - i * 16  # three ways that never meet
    ways[f"w{i}"] = (f"q{i}", way, {"points": [(228, small), (down, small), (down, 268)]})
s.part("worker", "server", at(412, 125, badge=(0, -52)), at(290, 308, badge=(-86, 0)), name="Fetcher")
s.part("time", "clock", at(590, 125, value=(0, 72)), at(76, 308, value=(0, 73)), name="Time")
for id, (start, way, small) in ways.items():
    s.wire(id, start, "worker", points=way, narrow=small)


def values(t, held):
    """What each queue says at a moment: ready, or resting until its time."""
    return {f"q{i}": "ready" if held[site] <= t else f"rests to {clock(held[site])}" for i, site in enumerate(SITES)} | {"time": clock(t)}


step(
    "Each site has its **own queue** and a time. All three sites are ready.",
    s.draw(values=values(0, dict.fromkeys(SITES, 0))),
)
PAGES = ["/roses", "/copper", "/route-9", "/tools"]
SAY = [
    "The garden's first page goes out. Now that site **rests until 0:05**.",
    "At 0:02 the fetcher is free. The garden still rests, so the kettle blog is next.",
    "At 0:04 two sites rest, and the third one gets its turn.",
    "At 0:06 the garden is ready again. **We stay busy, and no site is rushed.**",
]
for say, page, (t, site, held) in zip(SAY, PAGES, log):
    i = SITES.index(site)
    says = values(t, held)
    says[f"q{i}"] = (says[f"q{i}"], "now")
    step(say, s.draw(now=f"w{i}", values=says, badges={"worker": page}, moves=[go(f"w{i}", tag=page, ms=1400)]))

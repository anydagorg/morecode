"""A crawl of one small site: it starts with one link and finds the other five by itself."""

from collections import deque

from visuals import at, go, scene, step

SITE = "fern-garden.example"
WEB = {
    "/": ["/roses", "/tools", "/club"],
    "/roses": ["/", "/tools", "/tulips"],
    "/tools": ["/", "/roses"],
    "/club": ["/", "/events"],
    "/tulips": ["/roses"],
    "/events": ["/club"],
}


def crawl():
    """After each page: its address, its links, the new ones, how many wait and how many are kept."""
    waiting, known, kept, log = deque(["/"]), {"/"}, 0, []
    while waiting:
        page = waiting.popleft()
        new = [link for link in WEB[page] if link not in known]
        known.update(new)
        waiting.extend(new)
        kept += 1
        log.append((page, WEB[page], new, len(waiting), kept))
    return log


log = crawl()
(home, links, new, waiting, _), second = log[0], log[1]
assert len(links) == len(new) == waiting == 3
assert second[0] == "/roses" and len(second[1]) == 3 and second[2] == ["/tulips"] and second[3] == 3
assert len(log) == len(WEB) == 6 and log[-1][3] == 0

s = scene(wide=(680, 236), narrow=(340, 416))
s.part("links", "queue", at(84, 70, value=(0, -40)), at(76, 74, value=(0, -40)), name="Links to visit")
s.part("fetch", "browser", at(270, 70), at(264, 74), name="Fetch the page")
s.part("read", "file", at(446, 70, badge=(0, -46)), at(264, 210, badge=(-86, -40)), name="Read it")
s.part("kept", "database", at(612, 70, value=(0, -46)), at(264, 350, value=(-54, 0)), name="Texts kept")
s.wire("take", "links", "fetch")
s.wire("page", "fetch", "read")
s.wire("keep", "read", "kept")
s.wire(
    "back", "read", "links", label="new links", points=[(446, 136), (446, 202), (84, 202), (84, 136)], label_at=(230, 192),
    narrow={"points": [(236, 210), (76, 210), (76, 140)], "label_at": (96, 200)},
)

step(
    f"It starts with one known link: the home page of `{SITE}`.",
    s.draw(values={"links": "1 waiting", "kept": "0"}),
)
step(
    "The crawler fetches that page and reads it.",
    s.draw(now=["take", "page"], values={"links": "0 waiting", "kept": "0"}, moves=[go("take", "page", tag="/", ms=2000)]),
)
step(
    "It keeps the text. The page also has **3 links** that nobody told us about.",
    s.draw(now="keep", values={"links": "0 waiting", "kept": "1"}, badges={"read": "3 links"}, moves=[go("keep", tag="text")]),
)
step(
    "All three are new, so they join the queue.",
    s.draw(now="back", values={"links": ("3 waiting", "now"), "kept": "1"}, moves=[go("back", tag="3 new", ms=2000)]),
)
step(
    "`/roses` has 3 links too. Two are known already, so **only one** is added.",
    s.draw(now="back", values={"links": ("3 waiting", "now"), "kept": "2"}, badges={"read": "1 of 3 is new"}, moves=[go("back", tag="/tulips", ms=2000)]),
)
step(
    "After 6 pages no link is left. **The job found its own work.**",
    s.draw(values={"links": ("0 waiting", "done"), "kept": ("6", "done")}),
)

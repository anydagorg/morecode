"""Three ways to get a code for two links of one museum."""

import hashlib

from visuals import at, column, scene, still

DIGITS = "0123456789abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ"
SIX = 62**6


def code(number):
    """The number in base 62, in six digits."""
    return "".join(DIGITS[number // 62**i % 62] for i in reversed(range(6)))


LINKS = ["/opening", "/tour"]
urls = ["museum.example" + path for path in LINKS]
cut = [url[:6] for url in urls]
hashed = [code(int.from_bytes(hashlib.sha256(url.encode()).digest()) % SIX) for url in urls]
counted = [code(1_000_042_137 + i) for i in range(2)]
assert cut == ["museum", "museum"]
assert counted == ["15G4DT", "15G4DU"]
assert len({*hashed, *counted}) == 4

# How often a hashed code is taken once five years of links are stored, at a million a day.
stored = 1_000_000 * 365 * 5
assert round(SIX / stored) == 31


def ids_of(places):
    return [f"code{i}" for i in range(len(places))]


def way(title, note, codes, how, badge=None, bad=False, mark="now"):
    s = scene(wide=(220, 236))
    size = (102, 56)
    for i, path in enumerate(LINKS):
        s.part(f"link{i}", "block", at(55 + i * 110, 34, size=size), name=path)
    places = [110] if len(set(codes)) == 1 else [55, 165]
    for i, x in enumerate(places):
        s.part(f"code{i}", "block", at(x, 158, size=size, badge=(0, 50)), name=codes[i])
    for i in range(2):
        x = places[min(i, len(places) - 1)]
        start = 55 + i * 110
        end = x + (i * 40 - 20 if len(places) == 1 else 0)
        way = [(start, 70), (start, 96), (end, 96), (end, 122)] if start != end else [(start, 70), (start, 122)]
        s.wire(f"w{i}", f"link{i}", f"code{min(i, len(places) - 1)}", points=way)
    values = {"link0": "long link", "link1": "long link"} | dict(zip(ids_of(places), how))
    last = f"code{len(places) - 1}"
    ids = ids_of(places)
    marks = {"bad": [*ids, "w0", "w1"]} if bad else {mark: ["w0", "w1"]}
    return column(
        s.draw(values=values, filled=None if bad else {id: 1 for id in ids}, badges={last: badge} if badge else None, **marks),
        title=title, note=note,
    )


still(
    "Two links of one museum, and three ways to make their codes.",
    way("Cut the link", "Both links start the same way, so they get the same code.", cut, ["first six"], ("same code", "bad"), bad=True),
    way("Hash the link", "Looks random, but later 1 new code in 31 is taken. Check, then try again.", hashed, ["hashed", "hashed"], ("taken?", "bad"), mark="open"),
    way("Count", "Each link gets the next number, written in base 62. Never the same twice.", counted, ["…042,137", "…042,138"], ("unique", "done")),
)

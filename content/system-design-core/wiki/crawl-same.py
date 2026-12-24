"""Two links that lead to one page: caught by the address, by the text, or not at all."""

import hashlib

from visuals import at, column, scene, still

TEXT = "Prune roses in late winter, before the new buds open."


def print_of(text):
    """The start of the fingerprint of a text."""
    return hashlib.sha256(text.encode()).hexdigest()[:4]


def clean(address):
    """An address without the part after the #, which is never sent to a site."""
    return address.partition("#")[0]


assert clean("/roses") == clean("/roses#care") == "/roses"
TEXTS = {"/roses": TEXT, "/print/roses": TEXT, "/old/roses": TEXT + " Read 41 times."}
one, visits = print_of(TEXTS["/roses"]), print_of(TEXTS["/old/roses"])
assert print_of(TEXTS["/print/roses"]) == one != visits


def way(title, note, links, over, below, badge, bad=False):
    s = scene(wide=(220, 236))
    size = (104, 58)
    for i, link in enumerate(links):
        s.part(f"link{i}", "block", at(55 + i * 110, 34, size=size), name=link)
    places = [110] if len(below) == 1 else [55, 165]
    for i, x in enumerate(places):
        s.part(f"end{i}", "block", at(x, 158, size=size, badge=(110 - x, 54)), name=below[i][0])
    for i in range(2):
        start = 55 + i * 110
        end = start if len(places) == 2 else 110 + (i * 40 - 20)
        path = [(start, 71), (start, 121)] if start == end else [(start, 71), (start, 96), (end, 96), (end, 121)]
        s.wire(f"w{i}", f"link{i}", f"end{min(i, len(places) - 1)}", points=path)
    ends = [f"end{i}" for i in range(len(places))]
    values = dict(zip(["link0", "link1"], over)) | {id: how for id, (_, how) in zip(ends, below)}
    marks = {"bad": ["w0", "w1"]} if bad else {"now": ["w0", "w1"]}
    return column(s.draw(values=values, filled=None if bad else dict.fromkeys(ends, 1), badges={ends[0]: badge}, **marks), title=title, note=note)


still(
    "Two links to the same roses, three times. The checks catch the first two pairs.",
    way(
        "Two spellings", "Clean each address, then look it up. The page is fetched once.",
        ["/roses", "/roses#care"], ["link", "link"], [(clean("/roses#care"), "one address")], ("before the fetch", "done"),
    ),
    way(
        "Two addresses", "Both are fetched. Their texts have one fingerprint, so one is kept.",
        ["/roses", "/print/roses"], ["fetched", "fetched"], [(f"{one}…", "one text")], ("after the fetch", "done"),
    ),
    way(
        "Nearly the same", "One page also counts its visits. Its fingerprint differs, so both stay.",
        ["/roses", "/old/roses"], ["fetched", "fetched"], [(f"{one}…", "a text"), (f"{visits}…", "other text")], ("both are kept", "bad"), bad=True,
    ),
)

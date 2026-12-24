"""One long link, piece by piece, and the short one that stands for it."""

from visuals import at, column, scene, still

LONG = ["museum.example", "/exhibitions", "/2027", "/night-opening", "?from=berlin"]
SHORT = ["snip.example", "/15G4DT"]
assert (len("".join(LONG)), len("".join(SHORT))) == (57, 19)

# The narrow layout has the long link on two lines.
LINES = [LONG[:2], LONG[2:]]
GAP, HIGH = 6, 56
MEANS = ["site", "section", "year", "page", "source", "our site", "code"]


def width(piece):
    """A block as wide as its text."""
    return round(len(piece) * 7.8 + 16)


def row(pieces, middle):
    """The x of each piece of a row around its middle."""
    left = middle - (sum(map(width, pieces)) + GAP * (len(pieces) - 1)) / 2
    places = []
    for piece in pieces:
        places.append(left + width(piece) / 2)
        left += width(piece) + GAP
    return places


wide = dict(zip(LONG, [(x, 34) for x in row(LONG, 340)])) | dict(zip(SHORT, [(x, 150) for x in row(SHORT, 340)]))
narrow = {piece: (x, 34 + i * 62) for i, line in enumerate(LINES) for piece, x in zip(line, row(line, 170))}
narrow |= dict(zip(SHORT, [(x, 216) for x in row(SHORT, 170)]))

s = scene(wide=(680, 184), narrow=(340, 250))
ids = {piece: f"p{i}" for i, piece in enumerate([*LONG, *SHORT])}
for piece, id in ids.items():
    size = (width(piece), HIGH)
    s.part(id, "block", at(*wide[piece], size=size), at(*narrow[piece], size=size), name=piece)
s.wire("becomes", ids[LONG[2]], ids[SHORT[0]], points=[(340, 70), (340, 114)], narrow={"points": [(170, 132), (170, 180)]})
code = ids[SHORT[1]]
still(
    "57 characters become 19. The six at the end are the whole trick.",
    column(s.draw(now=["becomes", code], filled={code: 1}, values=dict(zip(ids.values(), MEANS)))),
)

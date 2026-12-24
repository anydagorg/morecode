"""40 bytes added near the start of the film: what has to be sent again, for two ways to cut."""

import hashlib
import random

from visuals import at, column, scene, still

# A small model of the film: 125 pieces of 80 bytes on average, and 4 bytes added near the start.
COUNT, SIZE = 125, 80
film = random.Random(7).randbytes(COUNT * SIZE)
edited = film[:20] + b"film" + film[20:]


def fixed(data):
    return [data[i : i + SIZE] for i in range(0, len(data), SIZE)]


def by_content(data, window=8, smallest=40):
    """Cuts where the last few bytes hash to a chosen value, so a cut depends on them alone."""
    found, start = [], 0
    for end in range(smallest, len(data) + 1):
        if end - start >= smallest and hashlib.sha256(data[end - window : end]).digest()[0] % 40 == 0:
            found.append(data[start:end])
            start = end
    return [*found, data[start:]]


def new(cut):
    """How many pieces of the edited film were not in the old one."""
    old = set(cut(film))
    return sum(piece not in old for piece in cut(edited))


assert new(fixed) == COUNT + 1  # all of them, and a last small one
assert new(by_content) == 1 and b"film" in by_content(edited)[0]
assert 40 / 1e6 < 8  # MB: the edit is far smaller than a piece


def way(title, note, widths, again, badge):
    s = scene(wide=(310, 252))
    s.part("old", "none", at(155, 14), name="Before")
    s.part("new", "none", at(155, 128), name="After the edit")
    left = (310 - sum(widths) - 5 * 4) / 2
    for i, width in enumerate(widths):
        x = left + width / 2
        left += width + 5
        s.part(f"a{i}", "block", at(x, 62, size=(width, 56)), name=str(i + 1))
        s.part(f"b{i}", "block", at(x, 176, size=(width, 56), badge=(155 - x, 52)), name=str(i + 1))
    values = {f"a{i}": "old" for i in range(5)} | {f"b{i}": "new" if i in again else "same" for i in range(5)}
    kept = {f"b{i}": 1 for i in range(5) if i not in again}
    return column(s.draw(values=values, filled=kept, badges={"b0": badge}), title=title, note=note)


still(
    "40 bytes are added near the start. These are the first five of the 125 pieces.",
    way("Cut every 8 MB", "Every later cut lands 40 bytes off, so every piece is new.", [54] * 5, range(5), ("1 GB to send", "bad")),
    way("Cut by content", "The cuts move with the bytes around them, so only one piece is new.", [50, 66, 46, 62, 48], [0], ("8 MB to send", "done")),
)

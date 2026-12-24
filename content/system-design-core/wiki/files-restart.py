"""The same broken upload twice: sent as one body, and sent in pieces."""

from visuals import at, column, scene, still

FILE, PIECE, SPEED = 1000, 8, 5  # MB, MB, MB a second: 40 megabits
BOX = 25 * PIECE
arrived = 75 * PIECE
assert FILE // PIECE == 125 and (BOX, arrived) == (200, 600)
assert FILE / SPEED == 200 and (FILE - arrived) / SPEED == 80


def boxes(id, width, words):
    """One row of boxes, as wide as the file."""
    each = (300 - 5 * (len(words) - 1)) / len(words)
    s = scene(wide=(310, 118))
    for i, name in enumerate(words):
        s.part(f"{id}{i}", "block", at(5 + each / 2 + i * (each + 5), 42, size=(each, 60), badge=(155 - (5 + each / 2 + i * (each + 5)), 54)), name=name)
    return s


whole = boxes("a", 300, ["1,000 MB"])
pieces = boxes("b", 300, ["200 MB"] * (FILE // BOX))
done, left = ["b0", "b1", "b2"], ["b3", "b4"]
assert len(done) * BOX == arrived
still(
    "The Wi-Fi drops after 600 MB of a 1 GB film. What is left to send?",
    column(
        whole.draw(bad="a0", values={"a0": "all of it, again"}, badges={"a0": ("1 GB to send", "bad")}),
        title="Sent as one body", note="3 minutes and 20 seconds more, if the Wi-Fi holds this time.",
    ),
    column(
        pieces.draw(filled={id: 1 for id in done}, values={id: "kept" for id in done} | {id: "send" for id in left}, badges={"b2": ("400 MB to send", "done")}),
        title="Sent in 125 pieces", note="80 seconds more. Each box is 25 pieces of 8 MB.",
    ),
)

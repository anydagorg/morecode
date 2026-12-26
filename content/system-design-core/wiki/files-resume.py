"""A 1 GB film goes up in pieces, the Wi-Fi drops, and only the missing pieces are sent again."""

from visuals import at, go, scene, step

FILE, PIECE, BOX = 1000, 8, 25
pieces = FILE // PIECE
here = 75
missing = pieces - here
assert (pieces, missing, missing * PIECE) == (125, 50, 400)

s = scene(wide=(680, 290), narrow=(340, 330))
s.part("app", "browser", at(66, 82, badge=(0, -46)), at(62, 62, badge=(0, -46)), name="Ines")
s.part("api", "server", at(453, 226, badge=(88, 0)), at(278, 62, badge=(0, -48)), name="Server")
s.part("title", "none", (453, 24), (170, 166), name="Storage")
boxes = []
for i in range(pieces // BOX):
    id = f"b{i}"
    boxes.append(id)
    s.part(
        id, "block", at(293 + i * 80, 82, size=(74, 60)), at(62 + i % 3 * 108, 222 + i // 3 * 68, size=(100, 60)),
        name=f"{i * BOX + 1}-{(i + 1) * BOX}",
    )
s.wire("send", "app", "b0", narrow={"points": [(62, 122), (62, 184)]})
s.wire("ask", "app", "api", points=[(66, 142), (66, 226), (419, 226)], narrow={"points": [(104, 62), (244, 62)]})
s.wire("list", "api", "b2", narrow={"points": [(278, 124), (278, 184)]})


def held(n, rest):
    """The pictures of the boxes once the first n have arrived."""
    return {"filled": {id: 1 for id in boxes[:n]}, "values": {id: "arrived" if i < n else rest for i, id in enumerate(boxes)}}


done = here // BOX
step(
    f"1 GB is cut into **{pieces} pieces of {PIECE} MB**. Each box stands for {BOX} of them.",
    s.draw(hidden=["ask", "list"], **held(0, "to send")),
)
step(
    f"Each piece goes up with its own signed link. **{here} have arrived.**",
    s.draw(now="send", hidden=["ask", "list"], moves=[go("send", tag="piece 75", ms=1800)], **held(done, "to send")),
)
step(
    f"The Wi-Fi drops in the middle of piece {here + 1}.",
    s.draw(bad="send", hidden=["ask", "list"], badges={"app": ("offline", "bad")}, **held(done, "missing")),
)
step(
    "Back online, the app asks which pieces are there. The server **asks the storage**.",
    s.draw(now=["ask", "list"], hidden="send", moves=[go("ask", "list", tag="which?", ms=2400)], **held(done, "missing")),
)
step(
    f"The storage's own list says 1 to {here}, so the app gets links for the rest.",
    s.draw(now=["ask", "list"], back=["ask", "list"], hidden="send", moves=[go("-list", "-ask", tag=f"1 to {here}", ms=2400)], **held(done, "missing")),
)
step(
    f"It sends **only the missing {missing}**: {missing * PIECE} MB, and the film is complete.",
    s.draw(now="send", hidden=["ask", "list"], badges={"app": ("complete", "done")}, moves=[go("send", tag=f"{here + 1} to {pieces}", ms=2000)], **held(5, "missing")),
)

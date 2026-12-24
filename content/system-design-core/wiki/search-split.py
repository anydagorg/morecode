"""The index on 40 servers: split by post, or by word."""

from visuals import at, column, scene, still

SERVERS, SEARCHES = 40, 10_000
assert SERVERS * SEARCHES == 400_000
XS = [51, 155, 259]
NAMES = ["Server 1", "Server 2", "Server 40"]


def split(title, note, holds, asked, badge, **marks):
    s = scene(wide=(310, 230))
    s.part("ask", "block", at(155, 34, size=(150, 58)), name="Search")
    for i, name in enumerate(NAMES):
        s.part(f"p{i}", "block", at(XS[i], 156, size=(94, 58), badge=(155 - XS[i], 52)), name=name)
    for i in asked:
        x = 155 + (i - 1) * 40
        points = [(155, 71), (155, 119)] if i == 1 else [(x, 71), (x, 95), (XS[i], 95), (XS[i], 119)]
        s.wire(f"w{i}", "ask", f"p{i}", points=points)
    values = {"ask": "meteor"} | {f"p{i}": hold for i, hold in enumerate(holds)}
    return column(s.draw(values=values, badges={"p1": badge}, **marks), title=title, note=note)


still(
    "One search for `meteor`, with the index on 40 servers.",
    split(
        "Split by post", "A new post goes to one server. But every server may hold a match, so every search asks all 40.",
        ["some posts"] * 3, [0, 1, 2], ("40 are asked", "bad"), bad=["w0", "w1", "w2"],
    ),
    split(
        "Split by word", "A search asks one server for each word. A new post goes to about 10 servers.",
        ["lake", "meteor", "tonight"], [1], ("1 is asked", "done"), now=["w1", "p1"],
    ),
)

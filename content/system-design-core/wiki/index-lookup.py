"""One lookup in a table of 125,000 pages: without an index, then with one."""

from visuals import at, go, scene, step

rows, per_page, fan_out, wanted = 10_000_000, 80, 300, 350
pages = rows // per_page
assert pages == 125_000 and per_page * 100 <= 8192  # rows of 100 bytes, pages of 8 KB
assert fan_out**2 < rows <= fan_out**3  # so the index is three levels deep
node = fan_out**2
leaf = (wanted - 1) // fan_out
assert (leaf * fan_out + 1, (leaf + 1) * fan_out) == (301, 600) and wanted <= node == 90_000

s = scene(wide=(680, 320), narrow=(340, 412))
s.part("q", "server", at(74, 204, badge=(0, 98)), at(42, 34, 0.8, beside=True, badge=(216, 0)), name="Query", note="id = 350")
HEAP = [
    ("p1", "page 1", 76, (182, 40), (62, 116)),
    ("p2", "page 2", 76, (272, 40), (170, 116)),
    ("p3", "page 3", 76, (362, 40), (278, 116)),
    ("more", f"{pages - 4:,} more", 110, (469, 40), (261, 186)),
    ("last", f"page {pages:,}", 120, (612, 40), (112, 186)),
]
TREE = [
    ("root", "root", 84, (220, 204), (56, 312)),
    ("n1", "node", 94, (352, 172), (167, 280)),
    ("n2", "node", 94, (352, 252), (167, 360)),
    ("l1", "leaf", 90, (484, 140), (278, 280)),
    ("l2", "leaf", 90, (484, 212), (278, 352)),
]
for id, name, w, wide, narrow in [*HEAP, *TREE]:
    s.part(id, "block", at(*wide, size=(w, 56)), at(*narrow, size=(w, 56)), name=name)
heap = [id for id, *_ in HEAP]
s.wire(
    "scan", "q", "last", through=heap, points=[(74, 164), (74, 40), (544, 40)],
    narrow={"points": [(42, 68), (42, 116), (328, 116), (328, 186), (180, 186)]},
)
s.wire("ask", "q", "root", narrow={"points": [(13, 34), (4, 34), (4, 312), (9, 312)]})
s.wire("r1", "root", "n1", shift=(-8, 0), narrow={"points": [(100, 304), (108, 304), (108, 280), (118, 280)]})
s.wire("r2", "root", "n2", plain=True, shift=(8, 0), narrow={"points": [(100, 320), (108, 320), (108, 360), (118, 360)]})
s.wire("e1", "n1", "l1", plain=True, shift=(-8, 0), narrow={"points": [(218, 272), (231, 272)]})
s.wire("e2", "n1", "l2", shift=(8, 0), narrow={"points": [(218, 288), (224, 288), (224, 352), (231, 352)]})
s.wire(
    "row", "l2", "last", points=[(537, 212), (612, 212), (612, 76)],
    narrow={"points": [(327, 352), (333, 352), (333, 234), (112, 234), (112, 222)]},
)
values = {
    "p1": "812 47", "p2": "93 6150", "p3": "2048 5", "more": "…", "last": "77 350",
    "root": "1 – 10M", "n1": "1 – 90k", "n2": "90k – 180k",
    "l1": "1 – 300", "l2": "301 – 600",
}


def look(say, **drawn):
    step(say, s.draw(values=values, **drawn))


look("A table of **10 million users**, in no order. Where is `id = 350`?")
look(
    "**No index**: it reads page after page, and the row can be on the last one.",
    bad=["scan", *heap], badges={"q": ("125,000 reads", "bad")}, moves=[go("scan", ms=3600)],
)
look("**With an index** it reads the root first, which says which way to go.", now=["ask", "root"], filled={"root": 1}, moves=[go("ask", tag="350?")])
look("350 is under 90,000, so it takes the first branch.", now=["ask", "r1", "n1"], filled={"n1": 1}, moves=[go("r1", tag="350?")])
look("The third page is the **leaf** with 350. It knows where the row is.", now=["ask", "r1", "e2", "l2"], filled={"l2": 1}, moves=[go("e2", tag="350?")])
look(
    "**3 index pages, not 125,000**, and then straight to the row.",
    now=["ask", "r1", "e2", "row"], filled={"last": 1}, badges={"q": ("3 reads + row", "done")}, moves=[go("row", tag="the row")],
)

"""The work of a feed done when a post is written, or when a page is read."""

from visuals import at, column, scene, still

DAY = 86_400
posts, pages, each = 6_000_000, 600_000_000, 200
early, late = posts * each / DAY, pages * each / DAY
assert round(early, -3) == 14_000 and round(late, -5) == 1_400_000 and pages == 100 * posts


def way(title, note, stores, left, right, **marks):
    s = scene(wide=(310, 264))
    s.part("lena", "person", at(32, 126), name="Lena")
    for i, name in enumerate(stores):
        s.part(f"c{i}", "table", at(155, 32 + i * 88, 0.8), name=name)
    s.part("noor", "phone", at(280, 126), name="Noor")
    for i in left:
        s.wire(f"write{i}", "lena", f"c{i}", points=[(58, 120 + (i - 1) * 12), (84, 120 + (i - 1) * 12), (84, 32 + i * 88), (119, 32 + i * 88)])
    for i in right:
        s.wire(f"read{i}", f"c{i}", "noor", points=[(191, 32 + i * 88), (226, 32 + i * 88), (226, 120 + (i - 1) * 12), (254, 120 + (i - 1) * 12)])
    many = [f"write{i}" for i in left] if len(left) > 1 else [f"read{i}" for i in right]
    return column(s.draw(now=many, **marks), title=title, note=note)


still(
    "Lena's post reaches Noor either way. The work is done early or late.",
    way(
        "Early: copy when posting", "200 writes for a post, 1 read for a page. In all, 14,000 copies a second.",
        ["Sam's feed", "Noor's feed", "Ivy's feed"], range(3), [1],
    ),
    way(
        "Late: collect when reading", "1 write for a post, 200 reads for a page. In all, 1.4M reads a second.",
        ["Marco's posts", "Lena's posts", "Ivy's posts"], [1], range(3),
    ),
)

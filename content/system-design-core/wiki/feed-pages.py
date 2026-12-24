"""Noor scrolls on while a new post arrives: the cursor holds the place in both lists."""

from visuals import records, step

SIZE, SHOWN = 3, 7
STORED, HUGE = [119, 118, 117, 116, 114, 113], [120, 115, 111]
NEW = 121
before = sorted(STORED + HUGE, reverse=True)[:SHOWN]
after = sorted([NEW, *STORED, *HUGE], reverse=True)[:SHOWN]


def draw(posts, *pages, **marks):
    """The two lists merged, and on which page Noor got each post."""
    rows = []
    for post in posts:
        on = [f"page {n}" for n, page in enumerate(pages, 1) if post in page]
        rows.append([post, "Owl Cam's list" if post in HUGE else "Noor's feed", *(on or [""])])
    return records(["post", "comes from", "read on"], rows, **marks)


page1 = before[:SIZE]
assert page1 == [120, 119, 118]
step("Page 1 is the newest 3 posts of both lists: 120, 119 and 118.", draw(before, page1, now=[0, 1, 2]))
cursor = page1[-1]
assert cursor == 118
step(
    "The phone remembers the last one it got, **118**. That is the cursor.",
    draw(before, page1, now=before.index(cursor), notes={before.index(cursor): "cursor"}),
)
at = after.index(cursor)
assert after[SIZE] == cursor  # skipping 3 rows would start with 118 again
step(
    "While Noor reads, Ivy posts **121**. Every row moves down by one.",
    draw(after, page1, now=0, notes={0: "new", at: "cursor"}),
)
page2 = sorted([p for p in STORED if p < cursor][:SIZE] + [p for p in HUGE if p < cursor][:SIZE], reverse=True)[:SIZE]
assert page2 == [117, 116, 115] and not set(page2) & set(page1)
step(
    "Page 2 asks **both lists** for posts before 118. It gets 117, 116 and 115.",
    draw(after, page1, page2, now=[after.index(p) for p in page2], notes={at: "cursor"}),
)
step(
    "Nothing comes twice. Post 121 waits at the top, behind a \"new posts\" button.",
    draw(after, page1, page2, open=0, done=[after.index(p) for p in page1 + page2], notes={0: "waits"}),
)

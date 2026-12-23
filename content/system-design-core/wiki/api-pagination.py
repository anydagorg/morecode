"""A new event arrives between two pages: an offset repeats a row, a cursor does not."""

from visuals import records, step

LIMIT, SHOWN = 3, 7
before = list(range(106, 99, -1))
after = [107, *before][:SHOWN]


def draw(events, *pages, **marks):
    """The list as it is now, and on which pages the reader got each event."""
    rows = []
    for i, id in enumerate(events):
        on = [str(n) for n, page in enumerate(pages, 1) if id in page]
        seen = f"page{'s' * (len(on) > 1)} {' and '.join(on)}" if on else ""
        rows.append([f"event {id}", i + 1, seen])
    return records(["event", "row", "read on"], rows, **marks)


page1 = before[:LIMIT]
assert page1 == [106, 105, 104]
step("Page 1, newest first, 3 rows a page: events 106, 105 and 104.", draw(before, page1, now=[0, 1, 2]))
step("A new event, **107**, comes in at the top. Every row moves down.", draw(after, page1, now=0, notes={0: "new"}))
page2 = after[LIMIT : 2 * LIMIT]
assert page2 == [104, 103, 102] and set(page2) & set(page1) == {104}
step(
    "With an **offset**, page 2 skips 3 rows. Event 104 comes **twice**.",
    draw(after, page1, page2, now=[4, 5], bad=3, notes={3: "again"}),
)
cursor = page1[-1]
assert cursor == 104 and after.index(cursor) == 3
step(
    "A **cursor** names the last event read, 104, wherever its row is now.",
    draw(after, page1, now=3, notes={3: "cursor"}),
)
rest = [id for id in after if id < cursor][:LIMIT]
assert rest == [103, 102, 101] and not set(rest) & set(page1)
step(
    "Page 2 goes on **after 104**: 103, 102 and 101. Nothing comes twice.",
    draw(after, page1, rest, now=[after.index(id) for id in rest], notes={3: "cursor"}),
)

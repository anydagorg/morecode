"""Which entries of an index on (user_id, created_at) three questions read."""

from visuals import at, column, scene, still

# Of each entry: the user and the day of December, in the order of the index.
ENTRIES = sorted([(17, 3), (17, 12), (42, 1), (42, 10), (42, 15), (99, 2), (99, 11)])


def question(title, note, asked):
    hits = [i for i, entry in enumerate(ENTRIES) if asked(*entry)]
    runs = sum(i - 1 not in hits for i in hits)
    s = scene(wide=(210, 270))
    for i, (user, day) in enumerate(ENTRIES):
        y = 20 + i * 30
        s.part(f"e{i}", "block", at(40, y, size=(30, 30), badge=(65, 230)))
        s.part(f"t{i}", "none", (122, y + 3), name=f"{user} · Dec {day:02}")
    badge = ("in one piece", "done") if runs == 1 else (f"in {runs} pieces", "bad")
    drawn = s.draw(filled={f"e{i}": 1 for i in hits}, now=[f"t{i}" for i in hits], badges={"e0": badge})
    return runs, column(drawn, title=title, note=note)


one, user = question("user_id = 42", "Jump to 42 and read on.", lambda u, d: u == 42)
two, both = question("user_id = 42 since Dec 10", "One user, then a range of dates.", lambda u, d: u == 42 and d >= 10)
many, dates = question("All users since Dec 10", "Dates are only sorted inside each user.", lambda u, d: d >= 10)
assert (one, two, many) == (1, 1, 3)

still(
    "An index on `(user_id, created_at)`, sorted by user, then by date. Full squares are the answer.",
    user,
    both,
    dates,
)

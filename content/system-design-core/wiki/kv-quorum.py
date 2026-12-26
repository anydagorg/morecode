"""Three ways to choose how many copies must answer, for one write and the read after it."""

from itertools import combinations

from visuals import at, column, scene, still

COPIES = ("7", "12", "3")


def always_meet(write, read):
    """Whether any `write` copies and any `read` copies have one in common."""
    return all(set(a) & set(b) for a in combinations(COPIES, write) for b in combinations(COPIES, read))


def way(write, read, wrote, asked, note):
    assert (len(wrote), len(asked)) == (write, read)
    assert always_meet(write, read) == (write + read > len(COPIES))
    both = [f"m{c}" for c in wrote if c in asked]
    s = scene(wide=(220, 286))
    s.part("w", "block", at(110, 34, size=(120, 60)), name="Write")
    s.part("r", "block", at(110, 252, size=(120, 60)), name="Read")
    for i, c in enumerate(COPIES):
        x = 36 + i * 74
        s.part(f"m{c}", "block", at(x, 143, size=(62, 54)), name=c)
        s.wire(f"w{c}", "w", f"m{c}", points=[(110 + (i - 1) * 40, 72), (110 + (i - 1) * 40, 89), (x, 89), (x, 108)] if i != 1 else [(110, 72), (110, 108)])
        s.wire(f"r{c}", "r", f"m{c}", points=[(110 + (i - 1) * 40, 214), (110 + (i - 1) * 40, 197), (x, 197), (x, 178)] if i != 1 else [(110, 214), (110, 178)])
    values = {f"m{c}": "new" if c in wrote else "old" for c in COPIES}
    values |= {"w": f"waits for {write}", "r": f"asks {read}"}
    missed = [] if both else [f"m{asked[0]}", f"r{asked[0]}"]
    return column(
        s.draw(
            now=[f"w{c}" for c in wrote] + [f"r{c}" for c in asked if both],
            open=[f"w{c}" for c in COPIES if c not in wrote],
            hidden=[f"r{c}" for c in COPIES if c not in asked],
            bad=missed, filled=dict.fromkeys(both, 1), values=values,
        ),
        title=f"W = {write}, R = {read}", note=note,
    )


still(
    "Machines 7, 12 and 3 all get the write. W says how many we wait for.",
    way(1, 1, ["7"], ["3"], "Fastest. But the read can ask a copy that doesn't have the write yet."),
    way(2, 2, ["7", "12"], ["12", "3"], "Any two and any two share a copy. One machine can be down."),
    way(3, 1, ["7", "12", "3"], ["12"], "Quick reads. But one dead machine stops every write."),
)

"""A hash index: one bucket for one age, and all of them for a range of ages."""

from visuals import at, column, scene, still

BUCKETS = 4


def bucket(age):
    """A hash that is easy to follow and scatters neighbours."""
    return age * 5 // 3 % BUCKETS


AGES = [26, 27, 28, 29]
assert len({bucket(age) for age in AGES}) == BUCKETS
X = [40, 120, 200, 280]
held = {bucket(age): age for age in AGES}
assert [held[b] for b in range(BUCKETS)] != AGES


def index(title, note, asked, wanted, mark):
    s = scene(wide=(320, 250))
    s.part("q", "block", at(160, 30, size=(130, 56)), name="Who has")
    s.part("hash", "key", at(160, 114, beside=True), name="hash")
    for b, x in enumerate(X):
        s.part(f"b{b}", "block", at(x, 216, size=(66, 56)), name=f"no. {b}")
    s.wire("in", "q", "hash")
    for b, x in enumerate(X):
        s.wire(f"to{b}", "hash", f"b{b}", points=[(160 + (b - 1.5) * 9, 136), (x, 180)])
    hit = [bucket(age) for age in wanted]
    return column(
        s.draw(
            **{mark: ["in", *(x for b in hit for x in (f"to{b}", f"b{b}"))]},
            values={"q": asked} | {f"b{b}": str(age) for b, age in held.items()},
            hidden=[f"to{b}" for b in range(BUCKETS) if b not in hit],
        ),
        title=title,
        note=note,
    )


still(
    "The hash of an age says which bucket holds it. The ages next to it are anywhere.",
    index("One value", "The hash gives the bucket: one place to look.", "age = 26", [26], "now"),
    index("A range", "A range has no hash, so every bucket has to be read.", "age > 25", AGES, "bad"),
)

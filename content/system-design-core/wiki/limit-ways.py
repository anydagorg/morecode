"""The same 120 requests in two seconds, counted in three ways. Each way is run here."""

from visuals import at, column, scene, still

LIMIT, SIZE, RATE = 60, 10, 1
BEFORE, AFTER = 9 * 3600 + 59, 9 * 3600 + 60  # 9:00:59 and 9:01:00
arrivals = [BEFORE] * 60 + [AFTER] * 60


def fixed():
    counts = {}
    for t in arrivals:
        window = t // 60
        if counts.get(window, 0) < LIMIT:
            counts[window] = counts.get(window, 0) + 1
            yield t


def log():
    times = []
    for t in arrivals:
        times = [x for x in times if x > t - 60]
        if len(times) < LIMIT:
            times.append(t)
            yield t


def two_counts():
    counts = {}
    for t in arrivals:
        window, into = divmod(t, 60)
        if counts.get(window - 1, 0) * (1 - into / 60) + counts.get(window, 0) < LIMIT:
            counts[window] = counts.get(window, 0) + 1
            yield t


def bucket():
    tokens, last = SIZE, arrivals[0]
    for t in arrivals:
        tokens, last = min(SIZE, tokens + (t - last) * RATE), t
        if tokens >= 1:
            tokens -= 1
            yield t


def let_in(way):
    got = list(way())
    return got.count(BEFORE), got.count(AFTER)


assert let_in(fixed) == (60, 60)
assert let_in(log) == let_in(two_counts) == (60, 0)
assert let_in(bucket) == (10, 1)


def way(title, note, counts, badge, **marks):
    s = scene(wide=(214, 226))
    for i, name in enumerate(["9:00:59", "9:01:00"]):
        s.part(f"at{i}", "block", at(52 + i * 110, 34, size=(98, 56)), name=name)
    s.part("sum", "block", at(107, 150, size=(208, 56), badge=(0, 52)), name=f"{sum(counts)} get in")
    for i in range(2):
        x = 52 + i * 110
        s.wire(f"w{i}", f"at{i}", "sum", points=[(x, 70), (x, 114)])
    values = {f"at{i}": f"{n} get in" for i, n in enumerate(counts)} | {"sum": "in 2 seconds"}
    return column(s.draw(values=values, badges={"sum": badge}, **marks), title=title, note=note)


still(
    "60 requests come at 9:00:59, and 60 more a second later. How many get in?",
    way("Fixed window", "One count, back to 0 each minute. Two full bursts fit around the edge.", let_in(fixed), ("twice the limit", "bad"), bad=["w0", "w1", "sum"]),
    way("Sliding window", "Looks back over the last 60 seconds, so no edge. Costs more to keep.", let_in(log), ("at the limit", "done")),
    way("Token bucket", "A burst is 10 at most, then one a second. Two small numbers to keep.", let_in(bucket), ("our pick", "done"), now=["w0", "w1"]),
)

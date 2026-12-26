"""A watermark follows the newest click, three minutes behind it, and closes a window."""

from visuals import at, scene, step

DELAY, END = 3, 5
ARRIVE = [1, 4, 2, 5, 8]  # event times, in minutes after 12:00, in the order they arrive


def mark(seen):
    return max(seen) - DELAY


assert [mark(ARRIVE[:n]) for n in (2, 3, 4, 5)] == [1, 1, 2, 5]
for n, t in enumerate(ARRIVE):
    assert n == 0 or t > mark(ARRIVE[:n])  # none of them is late


def x(minute):
    return 40 + minute * 60


def slim(minute):
    return 20 + minute * 30


s = scene(wide=(680, 324), narrow=(340, 324))
for t in (0, 5, 10):
    s.part(f"t{t}", "none", (x(t), 12), (slim(t) + (2 if not t else -2 if t == 10 else 0), 12), name=f"12:{t:02}")
for n, first in enumerate((0, END)):
    s.part(f"w{n}", "block", at(x(first + 2.5), 60, size=(296, 56)), at(slim(first + 2.5), 60, size=(146, 56)), name=f"12:{first:02} to 12:{first + 5:02}")
for i, t in enumerate(ARRIVE):
    s.part(f"c{i}", "block", at(x(t), 116 + i * 38, size=(84, 28)), at(max(slim(t), 41), 116 + i * 38, size=(80, 28)))
MARKS = sorted({mark(ARRIVE[:n]) for n in range(2, 6)})
for m in MARKS:
    s.wire(
        f"m{m}", "w0", f"c{len(ARRIVE) - 1}", plain=True, label=f"watermark 12:{m:02}", through=["w0", "w1", *(f"c{i}" for i in range(5))],
        points=[(x(m), 24), (x(m), 300)], label_at=(max(x(m) - 58, 4), 318),
        narrow={"points": [(slim(m), 24), (slim(m), 300)], "label_at": (max(slim(m) - 58, 4), 318)},
    )


def show(say, arrived, closed=False, **drawn):
    seen, m = ARRIVE[:arrived], mark(ARRIVE[:arrived])
    counts = [sum(first <= t < first + 5 for t in seen) for first in (0, END)]
    values = {"w0": f"{'closed' if closed else 'open'}: {counts[0]} clicks", "w1": f"open: {counts[1]} click{'s' * (counts[1] != 1)}"}
    assert not closed or m >= END
    badges = {f"c{i}": f"12:{t:02}" if i < arrived else "to come" for i, t in enumerate(ARRIVE)}
    full = {f"c{i}": 1 for i in range(arrived)} | ({"w0": 1} if closed else {})
    step(say, s.draw(values=values, badges=badges, filled=full, now=[f"m{m}"], hidden=[f"m{other}" for other in MARKS if other != m], **drawn))


show("Clicks on the pen. The newest is of 12:04. Three minutes before it is the **watermark**, 12:01.", 2)
show("A click of 12:02 arrives after the one of 12:04. Its window is open, so **it counts**.", 3)
show("A click of 12:05 goes into the next window. It moves the watermark on to 12:02.", 4)
show("A click of 12:08 moves the watermark to **12:05**, the end of the first window.", 5)
show("The window **closes**, and its result goes out: 3 clicks. The next window stays open.", 5, True)

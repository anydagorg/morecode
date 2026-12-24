"""A count-min sketch: a video adds to one box in each row, and its smallest box is the answer."""

from math import ceil, e, exp

from visuals import step, table

# The box of each video in the three rows, as three hashes might give them.
BOX = {"Night train": (0, 4, 2), "Paper rocket": (2, 1, 4), "Kite storm": (0, 3, 4), "Jam recipe": (3, 3, 0)}
VIEWS = {"Night train": 850, "Paper rocket": 820, "Kite storm": 90, "Jam recipe": 40}
boxes = [[0] * 5 for _ in range(3)]


def add(name):
    for row, col in enumerate(BOX[name]):
        boxes[row][col] += VIEWS[name]


def read(name):
    return min(boxes[row][col] for row, col in enumerate(BOX[name]))


def places(name):
    return list(enumerate(BOX[name]))


def draw(**marks):
    cells = [[str(n) for n in line] for line in boxes]
    return table(cells, rows=["1", "2", "3"], cols=["A", "B", "C", "D", "E"], **marks)


# The real one: 5 rows of 300,000 boxes of 4 bytes, for the 360M views of an hour.
ROWS, WIDTH, HOUR = 5, 300_000, 360_000_000
assert ROWS * WIDTH * 4 == 6_000_000
assert round(e / WIDTH * HOUR, -2) == 3_300 and exp(-ROWS) < 0.01
assert round(1.6e9 / 6e6, -1) == 270

step("A small table of boxes, with no names in it. We count in thousands.", draw())
add("Night train")
step("Night train adds its 850k to **one box in each row**. Hashes pick them.", draw(now=places("Night train")))
for name in list(VIEWS)[1:]:
    add(name)
step("Three more videos add theirs. **Some boxes are shared** now.", draw(bad=[(0, 0), (1, 3), (2, 4)]))
assert [boxes[r][c] for r, c in places("Night train")] == [940, 850, 850] and read("Night train") == 850
step("How many for Night train? The **smallest** of its boxes: 850k. Right.", draw(open=(0, 0), done=[(1, 4), (2, 2)]))
assert [boxes[r][c] for r, c in places("Kite storm")] == [940, 130, 910] and read("Kite storm") == 130
step("Kite storm reads 130k and has 90k. **Never too low, at times too high.**", draw(open=[(0, 0), (2, 4)], bad=(1, 3)))

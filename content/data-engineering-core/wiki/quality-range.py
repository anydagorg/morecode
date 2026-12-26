"""32,000 orders on a Monday: inside the range of all days, outside the range of Mondays."""

from datetime import date

from visuals import at, go, scene, step

assert date(2026, 11, 9).strftime("%A") == "Monday"
USUAL = {"Monday": 40_000, "Tuesday": 44_000, "Wednesday": 44_000, "Thursday": 43_000, "Friday": 41_000, "Saturday": 36_000, "Sunday": 32_000}
MARGIN, FILES = 10, 5  # percent either side, and the files a day comes in


def usual(day):
    return USUAL[day] * (100 - MARGIN) // 100, USUAL[day] * (100 + MARGIN) // 100


BANDS = {"all": (min(usual(day)[0] for day in USUAL), max(usual(day)[1] for day in USUAL)), "mon": usual("Monday"), "sun": usual("Sunday")}
assert BANDS == {"all": (28_800, 48_400), "mon": (36_000, 44_000), "sun": (28_800, 35_200)}
FIRST, WHOLE = USUAL["Monday"] * (FILES - 1) // FILES, USUAL["Monday"]
assert FIRST == 32_000
assert BANDS["all"][0] <= FIRST <= BANDS["all"][1] and BANDS["sun"][0] <= FIRST <= BANDS["sun"][1]
assert not BANDS["mon"][0] <= FIRST <= BANDS["mon"][1] and BANDS["mon"][0] <= WHOLE <= BANDS["mon"][1]

LOW, HIGH = 28_000, 50_000
WIDE, SLIM = (180, 660), (12, 328)


def x(count, ends):
    return round(ends[0] + (count - LOW) / (HIGH - LOW) * (ends[1] - ends[0]), 1)


s = scene(wide=(680, 262), narrow=(340, 330))
s.part("day", "block", at(86, 40, size=(160, 56)), at(170, 34, size=(200, 56)), name="Monday 9 Nov")
s.part("n32", "none", at(x(FIRST, WIDE), 40), at(x(FIRST, SLIM), 92), name=f"{FIRST:,}")
s.part("n40", "none", at(x(WHOLE, WIDE), 40), at(x(WHOLE, SLIM), 92), name=f"{WHOLE:,}")
ROWS = [("all", "Any day"), ("mon", "Mondays"), ("sun", "Sundays")]
for i, (id, name) in enumerate(ROWS):
    low, high = BANDS[id]
    y, slim = 104 + i * 60, 124 + i * 68
    s.part(id, "none", at(86, y - 8), at(266, slim), name=name, note=f"{low:,} to {high:,}")
    s.wire(f"{id}_band", id, "day", plain=True, width=22, points=[(x(low, WIDE), y), (x(high, WIDE), y)], narrow={"points": [(x(low, SLIM), slim + 36), (x(high, SLIM), slim + 36)]})
for id, count in (("n32", FIRST), ("n40", WHOLE)):
    s.wire(f"{id}_line", id, "sun", plain=True, points=[(x(count, WIDE), 56), (x(count, WIDE), 248)], narrow={"points": [(x(count, SLIM), 106), (x(count, SLIM), 318)]})


def show(say, loaded, line="n32", band=None, wrong=False, **drawn):
    marker = [line, f"{line}_line"]
    now = ([] if wrong else marker) + ([f"{band}_band"] if band else [])
    step(say, s.draw(values={"day": f"{loaded:,} orders"}, now=now, bad=marker if wrong else None, hidden=[f"{other}_line" for other in ("n32", "n40") if other != line], **drawn))


show("The run has loaded **32,000** orders for Monday 9 November. Is that all of them?", FIRST)
show("One range for **any day** has to fit a quiet Sunday and a busy Tuesday. 32,000 is inside, so it passes.", FIRST, band="all")
show("The range for **Mondays** begins at 36,000, 10% under the usual 40,000. So 32,000 stands out.", FIRST, band="mon", wrong=True)
show("A **Sunday** with 32,000 is normal. So compare a day with the same day of other weeks.", FIRST, band="sun")
show("Someone looks: one of the day's 5 files was not loaded. With it, Monday has **40,000**.", WHOLE, line="n40", band="mon", done="mon")

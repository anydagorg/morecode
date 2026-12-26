"""A change that is learned late: a version is cut in two, and sales are moved to the new row."""

from datetime import date

from visuals import at, go, scene, step

FIRST, CATEGORY, NEVER = date(2024, 1, 1), date(2026, 11, 1), date(9999, 12, 31)
SINCE, LEARNED = date(2026, 10, 1), date(2026, 11, 10)
OLD, LATER, ADDED = 92, 5003, 5004
rows = [[OLD, "Marsh", FIRST, CATEGORY], [LATER, "Marsh", CATEGORY, NEVER]]
SALES = {date(2026, 9, 20): OLD, date(2026, 10, 12): OLD}


def correct(rows, since, supplier, key):
    """`supplier` since a day in the past: the row that held then is cut there, and every row that
    begins on or after it takes the new supplier."""
    out = []
    for row in rows:
        old_key, was, start, end = row
        if start < since < end:
            out += [[old_key, was, start, since], [key, supplier, since, end]]
        else:
            out.append([old_key, supplier if start >= since else was, start, end])
    return out


fixed = correct(rows, SINCE, "Reed", ADDED)
assert fixed == [[OLD, "Marsh", FIRST, SINCE], [ADDED, "Reed", SINCE, CATEGORY], [LATER, "Reed", CATEGORY, NEVER]]


def version(day):
    found = [key for key, _, start, end in fixed if start <= day < end]
    assert len(found) == 1
    return found[0]


moved = {day: version(day) for day in SALES}
assert list(moved.values()) == [OLD, ADDED] and version(LEARNED) == LATER

s = scene(wide=(680, 312), narrow=(340, 420))
NAMES = ["key, supplier", "from", "to, not incl."]
for r in range(3):
    for c, name in enumerate(NAMES):
        s.part(f"v{r}{c}", "block", at([238, 408, 560][c], 44 + r * 70, size=([160, 130, 130][c], 58)), at([60, 166, 276][c], 40 + r * 66, size=([112, 92, 120][c], 58)), name=name)
s.part("s0", "block", at(238, 274, size=(160, 58)), at(84, 296, size=(150, 58)), name="sold 20 Sep")
s.part("s1", "block", at(408, 274, size=(160, 58)), at(256, 296, size=(150, 58)), name="sold 12 Oct")
s.part("news", "file", at(62, 114, badge=(0, -38)), at(86, 388, 0.8, beside=True, badge=(172, 0)), name="Invoices")


def shown(day):
    return "9999" if day == NEVER else f"{day.day} {day:%b %y}"


def cells(row):
    return [f"{row[0]}, {row[1]}", shown(row[2]), shown(row[3])] if row else ["no row", "—", "—"]


def show(say, table, sales, **drawn):
    values = {f"v{r}{c}": value for r, row in enumerate(table) for c, value in enumerate(cells(row))}
    values |= {"s0": f"key {sales[0]}", "s1": f"key {sales[1]}"}
    step(say, s.draw(values=values, **drawn))


first, later = rows
cut = [first[0], first[1], first[2], SINCE]
show("Gold ink has two rows, both with supplier **Marsh**. A move of category made the second one.", [first, None, later], [OLD, OLD])
show("10 November: the invoices show that **Reed** has supplied it since **1 October**.", [first, None, later], [OLD, OLD], badges={"news": "since 1 Oct"})
show("The first row now ends on **1 October**.", [cut, None, later], [OLD, OLD], filled={"v02": 1})
show("A new row, **5004**, holds Reed from 1 October until the next version begins.", [cut, fixed[1], later], [OLD, OLD], filled=dict.fromkeys(["v10", "v11", "v12"], 1))
show("The later row is wrong too: **Reed** is written into it.", [cut, fixed[1], fixed[2]], [OLD, OLD], filled={"v20": 1})
show("The sale of 12 October **moves to key 5004**. September's stays on 92.", fixed, [OLD, ADDED], filled={"s1": 1})

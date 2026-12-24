"""Rooms left at Hotel Alba, a count for each kind of room and night, and the three nights Ines wants."""

from visuals import at, column, scene, still

NIGHTS = ["Wed 3", "Thu 4", "Fri 5", "Sat 6", "Sun 7"]
LEFT = {"Garden double": [8, 5, 1, 3, 9], "Attic single": [6, 2, 0, 1, 4]}
STAY = [1, 2, 3]  # Thursday, Friday and Saturday night
assert [LEFT["Garden double"][n] for n in STAY] == [5, 1, 3]
assert LEFT["Attic single"][2] == 0 and all(LEFT["Attic single"][n] for n in (1, 3))


def say(count):
    return f"{count} left" if count else "full"


s = scene(wide=(680, 232), narrow=(340, 330))
values, marks, filled = {}, {"now": [], "bad": []}, {}
for r, (kind, counts) in enumerate(LEFT.items()):
    y, small = 40 + r * 152, 80 + r * 192
    s.part(f"kind{r}", "none", at(72, y - 8), at(170, small - 58), name=kind)
    for n, night in enumerate(NIGHTS):
        id = f"r{r}n{n}"
        s.part(id, "block", at(200 + n * 106, y, size=(98, 58)), at(34 + n * 68, small, size=(62, 56)), name=night)
        values[id] = say(counts[n])
        if not counts[n]:
            marks["bad"].append(id)
        elif r == 0 and n in STAY:
            filled[id] = 1
s.part("stay", "block", at(200 + 2 * 106, 116, size=(98 + 2 * 106, 58)), at(170, 148, size=(62 + 2 * 68, 58)), name="Ines's stay")
values["stay"] = "3 nights"
still(
    "Ines needs three nights. Friday has one garden double left, and no attic single.",
    column(s.draw(values=values, filled=filled, now="stay", bad=marks["bad"])),
)

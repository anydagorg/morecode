"""Five questions to ask of a table, each as a rule, and what the rule finds on Friday morning."""

from visuals import at, column, scene, still

CAME = [7101, 7102, 7102, 7104, 7105]  # what is there on Friday, after the run
SHOP = [7101, 7102, 7103, 7104, 7105, 7106]
assert sorted(set(SHOP) - set(CAME)) == [7103, 7106] and len(CAME) == 5 and len(set(CAME)) == 4

ASKED = [
    ("complete", "Complete", "is every order here?", "same ids as the shop", "compare 2 lists", "7103, 7106", "not here"),
    ("unique", "Unique", "is each here once?", "no order id twice", "count each id", "7102", "two rows"),
    ("valid", "Valid", "can the value be true?", "total is not below €0", "look at each row", "7104", "−€16"),
    ("agree", "Consistent", "do the tables agree?", "from is a warehouse", "look it up", "7105", "from 7"),
    ("fresh", "Fresh", "is it recent?", "newest one is today's", "look at the time", "none", "new orders came"),
]
s = scene(wide=(680, 340), narrow=(340, 472))
for i, (id, name, note, rule, _, found, _) in enumerate(ASKED):
    y, slim = 38 + i * 66, 18 + i * 93
    s.part(id, "none", at(100, y - 9), at(170, slim), name=name, note=note)
    s.part(f"{id}r", "block", at(330, y, size=(216, 54)), at(98, slim + 48, size=(182, 50)), name=rule)
    s.part(f"{id}f", "block", at(580, y, size=(180, 54)), at(264, slim + 48, size=(128, 50)), name=found)

still(
    "The same orders on Friday morning, after the run: five questions, the check for each, and what it finds.",
    column(s.draw(bad=[f"{id}f" for id, *_, found, _ in ASKED if found != "none"], done=["freshf"], values={f"{id}f": what for id, *_, what in ASKED} | {f"{id}r": how for id, _, _, _, how, *_ in ASKED})),
)

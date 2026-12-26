"""Five questions to ask of a table, each as a rule, and what the rule finds on Friday morning."""

from visuals import at, column, scene, still

CAME = [7101, 7102, 7102, 7104, 7105]  # what is there on Friday, after the run
SHOP = [7101, 7102, 7103, 7104, 7105, 7106]
assert sorted(set(SHOP) - set(CAME)) == [7103, 7106] and len(CAME) == 5 and len(set(CAME)) == 4

ASKED = [
    ("complete", "Complete", "is every order here?", "same ids as the shop", "7103, 7106"),
    ("unique", "Unique", "is each here once?", "no order id twice", "7102"),
    ("valid", "Valid", "can the value be true?", "total is not below €0", "7104"),
    ("agree", "Consistent", "do the tables agree?", "from is a warehouse", "7105"),
    ("fresh", "Fresh", "is it recent?", "newest order is today's", "nothing"),
]
s = scene(wide=(680, 352), narrow=(340, 474))
s.part("h1", "none", at(330, 14), at(98, 14), name="The check")
s.part("h2", "none", at(580, 14), at(272, 14), name="It finds")
for i, (id, name, note, rule, found) in enumerate(ASKED):
    y, slim = 62 + i * 63, 44 + i * 88
    s.part(id, "none", at(100, y - 9), at(170, slim), name=name, note=note)
    s.part(f"{id}r", "block", at(330, y, size=(216, 50)), at(98, slim + 48, size=(186, 40)), name=rule)
    s.part(f"{id}f", "block", at(580, y, size=(180, 50)), at(272, slim + 48, size=(120, 40)), name=found)

still(
    "The same Thursday's orders on Friday morning, right after the run. Five questions, five checks, and the orders each one finds.",
    column(s.draw(bad=[f"{id}f" for id, *_, found in ASKED if found != "nothing"], done=["freshf"])),
)

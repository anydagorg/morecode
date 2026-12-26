"""One key made into ten: a salt on each click, and a copy of the profile for each salt."""

from visuals import at, go, scene, step

CLICKS = 100 * 86_400 * 365
heavy_rows = CLICKS * 22 // 100
ROW, TASKS, SPEED, SALTS = 500, 200, 100e6, 10
usual = (CLICKS - heavy_rows) * ROW / TASKS
piece = heavy_rows // SALTS
assert round(heavy_rows / 1e6) == 694 and round(piece / 1e6) == 69
worst = usual + piece * ROW  # the ten keys in ten different tasks
assert round(worst / 1e9) == 41 and round(worst / SPEED / 60) == 7


def salted_join(clicks, profiles, salts):
    """A left join on (customer, salt); only `heavy` gets salts, and its profile is copied for each."""
    copied = [(who, salt, city) for who, city in profiles for salt in (range(salts) if who == "heavy" else [0])]
    found = []
    for who, number in clicks:
        salt = number % salts if who == "heavy" else 0  # a salt made from the click itself
        found += [(who, number, city) for other, s, city in copied if (other, s) == (who, salt)] or [(who, number, None)]
    return found


CHECK = [("heavy", n) for n in range(100)] + [("Ana", 1), ("Ben", 2), ("guest", 3)]
PROFILES = [("heavy", "Lyon"), ("Ana", "Berlin"), ("Ben", "Paris")]
plain = [(who, n, dict(PROFILES).get(who)) for who, n in CHECK]
assert sorted(salted_join(CHECK, PROFILES, SALTS), key=str) == sorted(plain, key=str)

s = scene(wide=(680, 290), narrow=(340, 440))
s.part("key", "block", at(96, 40, size=(170, 66)), at(84, 40, size=(150, 66)), name="clicks")
s.part("prof", "block", at(96, 240, size=(170, 66)), at(256, 40, size=(150, 66)), name="profile")
Y, SLIM = [40, 104, 168, 232], [150, 232, 314, 396]
for i, name in enumerate(["salt 0", "salt 1", "salt 2", "salts 3 to 9"]):
    s.part(f"t{i}", "block", at(510, Y[i], size=(270, 56)), at(170, SLIM[i], size=(240, 68)), name=name)
    s.wire(f"a{i}", "key", f"t{i}", points=[(189, 28 + i * 8), (262 - i * 12, 28 + i * 8), (262 - i * 12, Y[i] - 10), (367, Y[i] - 10)], narrow={"points": [(12 + i * 10, 77), (12 + i * 10, SLIM[i] - 14), (46, SLIM[i] - 14)]})
    s.wire(f"b{i}", "prof", f"t{i}", points=[(189, 250 - i * 8), (306 + i * 12, 250 - i * 8), (306 + i * 12, Y[i] + 10), (367, Y[i] + 10)], narrow={"points": [(328 - i * 10, 77), (328 - i * 10, SLIM[i] + 14), (294, SLIM[i] + 14)]})
A, B = [f"a{i}" for i in range(4)], [f"b{i}" for i in range(4)]


def show(say, key, prof, held, on=(), **drawn):
    values = {f"t{i}": text for i, text in enumerate(held)} | {"key": key, "prof": prof}
    step(say, s.draw(values=values, hidden=sorted(set(A + B) - set(on)), now=list(on), **drawn))


NONE = ["empty"] * 4
show("The reseller's **694 million clicks** have one key, so they go to one task: 353 GB.", "694 million", "1 row", ["all in one task", "empty", "empty", "empty"])
CLICKS_EACH = ["69M clicks"] * 3 + ["7 × 69M"]
show("Give each click a **salt**, 0 to 9, made from a hash of the click: now there are ten keys.", "694 million", "1 row", CLICKS_EACH, A, moves=[go(w, ms=1600) for w in A])
COPY = ["69M + 1 row"] * 3 + ["7 × (69M + 1)"]
show("Copy the reseller's profile **once for each salt**: 10 rows in place of 1.", "694 million", "10 rows", COPY, A + B, moves=[go(w, ms=1600) for w in B])
show("Join on customer **and salt**. Each click finds exactly one copy, so no row is lost or doubled.", "694 million", "10 rows", COPY, A + B, filled={f"t{i}": 1 for i in range(4)})
show("If the ten keys land in ten tasks, the largest is **41 GB**: about 7 minutes, not 59.", "694 million", "10 rows", ["41 GB, 7 minutes"] * 4, filled={f"t{i}": 1 for i in range(4)})

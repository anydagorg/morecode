"""The planner's guess of a size, and what adaptive execution does once it has measured."""

from visuals import at, go, scene, step

ROWS, GERMANY = 2_000_000, 10  # Germany is one customer in ten, assumed
LIMIT = 10 * 2**20  # spark.sql.autoBroadcastJoinThreshold
guess = 40e6  # two of the ten columns of `customers`, about 40 MB in memory: assumed
measured = guess / GERMANY
assert measured == 4e6 and measured < LIMIT < guess and ROWS // GERMANY == 200_000

s = scene(wide=(680, 214), narrow=(340, 390))
s.part("guess", "block", at(108, 62, size=(196, 70)), at(170, 46, size=(230, 66)), name="guessed before")
s.part("real", "block", at(108, 160, size=(196, 70)), at(170, 138, size=(230, 66)), name="measured")
s.part("limit", "block", at(340, 111, size=(160, 66)), at(170, 232, size=(230, 66)), name="copy if under")
s.part("plan", "block", at(572, 111, size=(196, 76)), at(170, 342, size=(250, 76)), name="the join")
s.wire("g", "guess", "plan", points=[(208, 62), (472, 62), (472, 96)], narrow={"points": [(287, 46), (316, 46), (316, 324), (297, 324)]})
s.wire("r", "real", "plan", points=[(208, 160), (472, 160), (472, 126)], narrow={"points": [(287, 138), (304, 138), (304, 354), (297, 354)]})


def show(say, guessed, real, plan, on=(), **drawn):
    values = {"guess": guessed, "real": real, "limit": "10 MB", "plan": plan}
    step(say, s.draw(values=values, hidden=sorted({"g", "r"} - set(on)), now=list(on), **drawn))


show("The query joins the clicks with `customers`, keeping only **German** customers.", "not yet", "not yet", "not planned")
show("From the files, Spark expects **40 MB** for two columns. It can't tell how many are German.", "about 40 MB", "not yet", "not planned")
show("40 MB is over the limit, so it plans a **sort-merge join**: shuffle both.", "about 40 MB", "not yet", "sort-merge", ["g"], moves=[go("g")])
show("It filters and shuffles the customers, and can now **measure**: 4 MB.", "about 40 MB", "4 MB", "sort-merge")
show("Under 10 MB, so **adaptive execution** changes the plan: broadcast, and no sorting.", "about 40 MB", "4 MB", "broadcast", ["r"], filled={"plan": 1}, moves=[go("r")])

"""A sort-merge join: both tables shuffled by customer, sorted, and walked down together."""

from visuals import at, scene, step

COUNTRY = {"Ana": "DE", "Ben": "FR", "Cleo": "IT", "Dan": "ES"}
CLICKS = [("Cleo", "ink"), ("Ana", "pen"), ("Dan", "pad"), ("Ana", "pad")]  # as they arrive
CUSTOMERS = [("Dan", "ES"), ("Ana", "DE"), ("Cleo", "IT"), ("Ben", "FR")]
left = sorted(CLICKS, key=lambda row: row[0])
right = sorted(CUSTOMERS, key=lambda row: row[0])


def merge(clicks, customers):
    """One pass down both lists; a customer is there once, so only the clicks repeat."""
    i = j = 0
    pairs = []
    while i < len(clicks) and j < len(customers):
        who, other = clicks[i][0], customers[j][0]
        if who == other:
            pairs.append((i, j))
            i += 1
        elif other < who:
            j += 1
        else:
            i += 1
    return pairs


PAIRS = merge(left, right)
assert PAIRS == [(0, 0), (1, 0), (2, 2), (3, 3)]
assert sorted((who, what, COUNTRY[who]) for who, what in CLICKS) == sorted((*left[i], right[j][1]) for i, j in PAIRS)

s = scene(wide=(680, 244), narrow=(340, 244))
Y = SLIM = [34, 94, 154, 214]
for i in range(4):
    s.part(f"c{i}", "block", at(100, Y[i], size=(150, 50)), at(54, SLIM[i], size=(96, 50)), name="click")
    s.part(f"p{i}", "block", at(320, Y[i], size=(130, 50)), at(166, SLIM[i], size=(96, 50)), name="customer")
    s.part(f"o{i}", "block", at(560, Y[i], size=(190, 50)), at(284, SLIM[i], size=(108, 50)), name="joined")
for i, j in PAIRS:
    s.wire(f"w{i}{j}", f"c{i}", f"p{j}", points=[(183, Y[i]), (247, Y[j])], narrow={"points": [(104, SLIM[i]), (116, SLIM[j])]}, plain=True)
WIRES = {f"w{i}{j}" for i, j in PAIRS}


def show(say, clicks, customers, found, now=(), **drawn):
    values = {f"c{i}": f"{who} {what}" for i, (who, what) in enumerate(clicks)}
    values |= {f"p{j}": f"{who} {where}" for j, (who, where) in enumerate(customers)}
    for k in range(4):
        values[f"o{k}"] = f"{left[PAIRS[k][0]][0]} {left[PAIRS[k][0]][1]} {right[PAIRS[k][1]][1]}" if k < found else "—"
    on = [f"w{i}{j}" for i, j in now]
    marked = [f"c{i}" for i, _ in now] + [f"p{j}" for _, j in now]
    step(say, s.draw(values=values, now=on + marked, done=[f"o{k}" for k in range(found)], hidden=sorted(WIRES - set(on)), **drawn))


show("The shuffle brought **one task** all rows of these customers, from both tables.", CLICKS, CUSTOMERS, 0)
show("The task **sorts** each side by customer.", left, right, 0)
show("Top of both lists: **Ana** and Ana. They match, so out comes a row.", left, right, 1, [PAIRS[0]])
show("The next click is Ana's too. The **same customer row** serves again.", left, right, 2, [PAIRS[1]])
show("The next click is **Cleo's**. Ben has no click, so the customers move on past Ben.", left, right, 3, [PAIRS[2]])
show("Dan matches Dan. Each list was read **once**, from top to bottom.", left, right, 4, [PAIRS[3]])

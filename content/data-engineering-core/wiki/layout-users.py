"""A folder for each customer: millions of tiny files, and no help for a query on a day."""

from visuals import at, go, scene, step

CUSTOMERS, LOAD, LOADS = 2_000_000, 30_000, 288  # customers, clicks a load, loads a day
seen = CUSTOMERS * (1 - (1 - 1 / CUSTOMERS) ** LOAD)  # different customers in one load, if spread evenly
assert round(seen, -2) == 29_800 and round(seen * LOADS / 1e6, 1) == 8.6
AS_DAYS = 10 * LOADS  # files a day with a folder for each day, ten a load
assert AS_DAYS == 2_880

s = scene(wide=(680, 270), narrow=(340, 470))
s.part("load", "block", at(108, 74, size=(196, 76)), at(170, 36, size=(260, 56)), name="one load")
s.part("q", "block", at(108, 196, size=(196, 76)), at(170, 106, size=(260, 56)), name="a query")
NAMES = ["customer=1", "customer=2", "customer=3", "the rest"]
Y, SLIM = [34, 98, 162, 226], [184, 260, 336, 412]
for i, name in enumerate(NAMES):
    s.part(f"d{i}", "block", at(510, Y[i], size=(270, 56)), at(200, SLIM[i], size=(260, 62)), name=name)
    s.wire(
        f"w{i}", "load", f"d{i}",
        points=[(209, 53 + i * 14), (330 - i * 16, 53 + i * 14), (330 - i * 16, Y[i]), (367, Y[i])],
        narrow={"points": [(39, 16 + i * 12), (32 - i * 8, 16 + i * 12), (32 - i * 8, SLIM[i]), (66, SLIM[i])]},
    )
WIRES = {f"w{i}" for i in range(4)}


def show(say, load, folders, on=(), query="none yet", **drawn):
    values = {f"d{i}": text for i, text in enumerate(folders)} | {"load": load, "q": query}
    step(say, s.draw(values=values, hidden=sorted(WIRES - set(on)), now=list(on), **drawn))


EMPTY = ["empty"] * 3 + ["2M folders"]
show("This time there is one folder **for each customer**: 2 million folders.", "30,000 clicks", EMPTY)
show("One load of five minutes has 30,000 clicks, from about **29,800 customers**.", "30,000 clicks", EMPTY, open="load")
show("So it writes about **29,800 tiny files**, one into the folder of each.", "29,800 files", ["1 tiny file", "1 tiny file", "1 tiny file", "1 file each"], ["w0", "w1", "w2", "w3"], moves=[go(f"w{i}", ms=1600) for i in range(4)])
show("A day has 288 loads: **8.6 million files**, where folders by day would have 2,880.", "8.6M files a day", ["many tiny files"] * 3 + ["millions"])
show("**One customer's** clicks are quick to find: Spark opens one folder.", "8.6M files a day", ["read", "skipped", "skipped", "skipped"], query="one customer", filled={"d0": 1})
show("A query for **one day** can't skip any folder: it has to look in all 2 million.", "8.6M files a day", ["searched", "searched", "searched", "all searched"], query="one day", filled={f"d{i}": 1 for i in range(4)})

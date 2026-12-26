"""A new customer's sale is loaded before the customer is: a placeholder row, filled in at night."""

from visuals import at, go, scene, step

KEY, NUMBER = 22, 931  # the warehouse's key and the shop's customer number

customers = {}  # by the shop's number


def key_for(number):
    """The customer's key; a row with nothing but the number is made when there is none."""
    if number not in customers:
        customers[number] = {"key": KEY, "name": None, "country": None}
    return customers[number]["key"]


def fill(number, name, country):
    customers[number].update(name=name, country=country)


sale = {"order": "8002", "key": key_for(NUMBER)}
fill(NUMBER, "Mia", "France")
assert sale["key"] == KEY and customers[NUMBER] == {"key": KEY, "name": "Mia", "country": "France"}

s = scene(wide=(680, 236), narrow=(340, 368))
s.part("sale", "block", at(98, 56, size=(176, 60)), at(84, 46, size=(156, 60)), name="order 8002")
s.part("list", "file", at(500, 56, 0.9, beside=True), at(206, 46, 0.9, beside=True), name="customer list")
NAMES = ["key", "shop's no.", "name", "country"]
for i, name in enumerate(NAMES):
    s.part(f"c{i}", "block", at(98 + i * 161, 176, size=(132, 60)), at(84 + i % 2 * 172, 190 + i // 2 * 92, size=(156, 60)), name=name)
s.wire("point", "sale", "c0", points=[(98, 94), (98, 138)], narrow={"points": [(84, 84), (84, 152)]})
s.wire("fill", "list", "c2", points=[(470, 70), (420, 70), (420, 138)], narrow={"points": [(196, 76), (196, 126), (170, 126), (170, 236), (84, 236), (84, 250)]})
s.wire("fill2", "list", "c3", points=[(420, 104), (581, 104), (581, 138)], narrow={"points": [(170, 236), (256, 236), (256, 250)]})


def show(say, sale, row, on=(), **drawn):
    values = {"sale": sale} | {f"c{i}": value for i, value in enumerate(row)}
    step(say, s.draw(values=values, hidden=[w for w in ("point", "fill", "fill2") if w not in on], now=list(on), **drawn))


NONE = ["no row", "931", "—", "—"]
EMPTY = [str(KEY), "931", "not known", "not known"]
FULL = [str(KEY), "931", "Mia", "France"]
show("Mia signs up and buys at once. Sales load all day, the customer list only **at night**.", "no. 931", NONE, badges={"list": "tonight"})
show("No row for customer 931 yet. The load adds one, a **placeholder**, with just the number.", "no. 931", EMPTY, filled={"c0": 1, "c1": 1}, badges={"list": "tonight"})
show("The sale goes in right away, with **key 22**.", "key 22", EMPTY, ["point"], filled={"c0": 1, "c1": 1}, moves=[go("point", tag="22")], badges={"list": "tonight"})
show("At night the list arrives and **fills in the same row**. It is not a new version.", "key 22", FULL, ["fill", "fill2"], moves=[go("fill", tag="Mia", ms=1400), go("fill2", tag="France", ms=1400)], filled={"c2": 1, "c3": 1})
show("The sale was never touched, and now reads **Mia, in France**.", "key 22", FULL, ["point"], filled={"sale": 1, "c2": 1, "c3": 1})

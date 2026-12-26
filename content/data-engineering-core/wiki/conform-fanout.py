"""Sales joined directly to tickets on the customer: every sale meets every ticket."""

from visuals import at, go, scene, step

SALES = [("pen", 30), ("ink", 8), ("pad", 12)]  # Ana's order 1042
TICKETS = ["T-501", "T-502"]  # Ana's tickets
JOINED = [(item, money, ticket) for item, money in SALES for ticket in TICKETS]
assert len(JOINED) == len(SALES) * len(TICKETS) == 6
assert sum(money for _, money, _ in JOINED) == 100 == 2 * sum(money for _, money in SALES)
assert len([ticket for *_, ticket in JOINED]) == 6 and len(set(ticket for *_, ticket in JOINED)) == 2

# Ben's one sale has no ticket, and Cleo's ticket no sale: an inner join loses both.
KEYS = [8, 8, 8, 7], [8, 8, 9]
inner = [(a, b) for a in KEYS[0] for b in KEYS[1] if a == b]
assert len(inner) == 6

s = scene(wide=(680, 330), narrow=(340, 402))
for i, (item, money) in enumerate(SALES):
    y = 116 + i * 68
    s.part(f"s{i}", "block", at(100, y, size=(150, 58)), at(52, y, size=(96, 58)), name="sale")
    for j in range(2):
        s.part(f"c{i}{j}", "block", at([290, 420][j], y, size=(110, 58)), at([164, 280][j], y, size=(104, 58)), name="joined row")
for j in range(2):
    s.part(f"t{j}", "block", at([290, 420][j], 36, size=(110, 58)), at([164, 280][j], 36, size=(104, 58)), name="ticket")
s.part("sum", "block", at(596, 136, size=(150, 58), badge=(0, -44)), at(84, 340, size=(152, 58), badge=(0, 42)), name="SUM(revenue)")
s.part("count", "block", at(596, 236, size=(150, 58), badge=(0, -44)), at(256, 340, size=(152, 58), badge=(0, 42)), name="COUNT(ticket)")
CELLS = [f"c{i}{j}" for i in range(3) for j in range(2)]


def show(say, joined, total=None, tickets=None, **drawn):
    values = {f"s{i}": f"{item} €{money}" for i, (item, money) in enumerate(SALES)}
    values |= {f"t{j}": ticket for j, ticket in enumerate(TICKETS)}
    values |= {f"c{i}{j}": f"€{money}" if joined else "empty" for i, (_, money) in enumerate(SALES) for j in range(2)}
    values |= {"sum": total or "not yet", "count": tickets or "not yet"}
    step(say, s.draw(values=values, **drawn))


show("Order 1042 is **3 rows** in `sales`, €50. Ana's two tickets are **2 rows** in `tickets`.", False)
show("Join them on the customer, and every sale meets every ticket: **3 × 2 = 6 rows**.", True, filled=dict.fromkeys(CELLS, 1))
show("`SUM(revenue)` over the 6 rows is **€100**. Each sale is counted twice.", True, "€100", filled=dict.fromkeys(CELLS, 1), badges={"sum": ("twice", "bad")})
show("`COUNT(ticket)` says **6**, for 2 tickets. Both are wrong, and no error says so.", True, "€100", "6", filled=dict.fromkeys(CELLS, 1), badges={"sum": ("twice", "bad"), "count": ("wrong", "bad")})

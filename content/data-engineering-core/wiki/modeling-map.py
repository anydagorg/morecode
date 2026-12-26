"""One question in plain words, and the table where each of its words is answered."""

from visuals import at, go, scene, step

ASKS = [
    ("much", "how much", "the number", "sales", "revenue", "100M rows"),
    ("ink", "ink", "which product", "product", "category", "5,000 rows"),
    ("german", "Germany", "which customer", "customer", "country", "2M rows"),
    ("month", "November", "which month", "date", "month", "3,653 rows"),
]
s = scene(wide=(680, 262), narrow=(340, 470))
X, Y = [86, 256, 426, 596], [30, 144, 258, 372]
for i, (id, word, asks, table, column, _) in enumerate(ASKS):
    s.part(id, "block", at(X[i], 34, size=(150, 54)), at(78, Y[i], size=(136, 54)), name=asks)
    s.part(f"t{i}", "table", at(X[i], 158, badge=(0, 82)), at(272, Y[i], 0.9, badge=(0, 79)), name=table, note=column)
    s.wire(f"w{i}", id, f"t{i}", points=[(X[i], 69), (X[i], 124)], narrow={"points": [(154, Y[i]), (230, Y[i])]})
WORDS = {id: word for id, word, *_ in ASKS}
wires = [f"w{i}" for i in range(4)]


def ask(say, lit, travels=(), **drawn):
    step(
        say,
        s.draw(
            now=[f"w{i}" for i in travels], filled={ASKS[i][0]: 1 for i in lit}, values=WORDS,
            hidden=[wire for i, wire in enumerate(wires) if i not in lit],
            moves=[go(f"w{i}", tag=ASKS[i][4]) for i in travels[:1]] + [go(f"w{i}") for i in travels[1:]], **drawn,
        ),
    )


ask("Someone at Quillby asks: **how much ink did Germany buy in November?**", [])
ask('"How much" is a number to add up. It is in the **fact table**, `sales`.', [0], [0])
ask("The other words say **which** sales. Each is a column of a **dimension**.", [0, 1, 2, 3], [1, 2, 3])
step(
    "One large table of numbers, and small tables of words: that is a **star schema**.",
    s.draw(now=["t0"], values=WORDS, badges={f"t{i}": rows for i, (*_, rows) in enumerate(ASKS)}),
)

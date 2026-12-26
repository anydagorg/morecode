"""The whole design: entries that are only added, balances with versions, holders, and a table for each kind."""

from visuals import at, column, scene, still

assert 1_500_000 * 2_000 == 3_000_000_000 and 800_000 * 2_000 == 1_600_000_000

s = scene(wide=(690, 330), narrow=(340, 480))
s.part("core", "database", at(62, 58), at(56, 46), name="Core system")
s.part("load", "server", at(222, 58), at(196, 46), name="Night load")
s.part("check", "shield", at(62, 230), at(56, 200), name="Check")
s.part("entries", "block", at(420, 58, size=(190, 64)), at(222, 164, size=(180, 60)), name="entries")
s.part("days", "block", at(420, 168, size=(190, 64)), at(222, 264, size=(180, 60)), name="daily_balances")
s.part("kinds", "block", at(420, 278, size=(190, 64)), at(222, 364, size=(180, 60)), name="kind tables")
s.part("holders", "block", at(222, 278, size=(150, 64)), at(222, 446, size=(180, 56)), name="account_holders")
s.part("report", "browser", at(624, 168), at(60, 330), name="Reports")
s.wire("read", "core", "load")
s.wire("add", "load", "entries", narrow={"points": [(196, 100), (196, 132)]})
s.wire("sum", "entries", "days", points=[(420, 92), (420, 133)], narrow={"points": [(222, 196), (222, 231)]})
s.wire("test", "days", "check", points=[(323, 168), (130, 168), (130, 224), (96, 224)], narrow={"points": [(130, 254), (110, 254), (110, 200), (90, 200)]})
s.wire("same", "core", "check", points=[(62, 114), (62, 190)], narrow={"points": [(56, 100), (56, 162)]})
s.wire("show", "days", "report", points=[(517, 168), (582, 168)], narrow={"points": [(130, 276), (60, 276), (60, 294)]})
s.wire("why", "entries", "report", points=[(517, 58), (624, 58), (624, 132)], narrow=False)
s.wire("more", "kinds", "report", points=[(517, 278), (624, 278), (624, 224)], narrow={"points": [(130, 364), (112, 364), (112, 336), (102, 336)]})
s.wire("who", "holders", "days", points=[(270, 244), (270, 184), (323, 184)], plain=True, narrow={"points": [(314, 446), (330, 446), (330, 264), (314, 264)]})
still(
    "Entries are only ever added. The balances are made from them, checked against the bank, and never written over.",
    column(
        s.draw(
            now=["read", "add", "sum"], filled={"entries": 1},
            values={"entries": "two days each", "days": "known on", "kinds": "one for each", "holders": "with shares"},
        )
    ),
)

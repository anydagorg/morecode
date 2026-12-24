"""Ines and Jonas want one seat, and paying takes minutes: three ways to keep others off it."""

from visuals import at, column, scene, still

CONNECTIONS, INSIDE = 100, 1_500
assert INSIDE > CONNECTIONS


def way(title, note, seat, ines, jonas, **marks):
    s = scene(wide=(220, 262))
    s.part("ines", "phone", at(50, 40, 0.8, badge=(0, 74)), name="Ines")
    s.part("jonas", "phone", at(162, 40, 0.8, badge=(0, 74)), name="Jonas")
    s.part("seat", "block", at(110, 220, size=(150, 58)), name="Seat B14")
    s.wire("a", "ines", "seat", points=[(50, 132), (50, 156), (84, 156), (84, 184)])
    s.wire("b", "jonas", "seat", points=[(162, 132), (162, 156), (136, 156), (136, 184)])
    return column(s.draw(values={"seat": seat}, badges={"ines": ines, "jonas": jonas}, **marks), title=title, note=note)


still(
    "Two people, one seat, and a payment that takes minutes.",
    way(
        "No hold", "Both type in their card. The slower one hears no after minutes of work.",
        "free for both", "paying", ("too late", "bad"), now="a", bad="b",
    ),
    way(
        "A lock kept open", "Each buyer keeps a database connection for minutes. Postgres has 100 by default.",
        "locked", "paying", ("no answer", "bad"), now="a", bad="b",
    ),
    way(
        "A hold with an end", "One short write. Jonas hears no at once, and can pick another seat.",
        "held to 10:14", ("10 min", "done"), "taken", now="a", open="b", filled={"seat": 1},
    ),
)

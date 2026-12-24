"""Clara's ride: asked for, offered to one driver and then to the next, until the car is there."""

from visuals import at, column, scene, still

ASKED, OFFER, YES, DRIVE = (22 * 60 + 40) * 60, 10, 5, 4 * 60
found = ASKED + OFFER + YES
there = found + DRIVE
assert found - ASKED == 15 < 60


def clock(seconds):
    return f"{seconds // 3600}:{seconds // 60 % 60:02}:{seconds % 60:02}"


assert (clock(ASKED), clock(found), clock(there)) == ("22:40:00", "22:40:15", "22:44:15")

s = scene(wide=(680, 150), narrow=(340, 360))
s.part("clara", "phone", at(60, 56, value=(0, 72)), at(80, 44, value=(80, 0)), name="Clara")
s.part("sana", "person", at(256, 56, value=(0, 72)), at(80, 154, value=(96, 0)), name="Sana")
s.part("viktor", "person", at(440, 56, value=(0, 72)), at(80, 264, value=(0, 72)), name="Viktor")
s.part("door", "block", at(606, 56, size=(124, 62)), at(264, 264, size=(124, 62)), name="Her door")
s.wire("first", "clara", "sana")
s.wire("next", "sana", "viktor")
s.wire("drive", "viktor", "door")
still(
    "Sana's phone is in her bag, so after 10 seconds the ride is offered to Viktor.",
    column(
        s.draw(
            now=["next", "drive"], filled={"door": 1},
            values={"clara": clock(ASKED), "sana": f"{OFFER} s, no answer", "viktor": f"yes after {YES} s", "door": clock(there)},
        )
    ),
)

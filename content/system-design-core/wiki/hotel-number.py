"""Two rooms and three stays: with the room number given at booking, and with it given at the desk."""

from visuals import at, column, scene, still

NIGHTS = ["Thu 4", "Fri 5", "Sat 6"]
STAYS = {"Mei": [0], "Jonas": [1, 2], "Ines": [0, 1, 2]}
BOOKED = {"Mei": 11, "Jonas": 12}  # any free room, on the day of the booking


def free(rooms, nights):
    """The rooms with nobody in them on any of these nights."""
    return [room for room in (11, 12) if not any(at == room and set(STAYS[who]) & set(nights) for who, at in rooms.items())]


# Each night has a free room, and no room is free for the three of them.
assert all(free(BOOKED, [night]) for night in range(3))
assert not free(BOOKED, STAYS["Ines"])

# At the desk, guests get a room in the order they arrive.
desk = {}
for who in sorted(STAYS, key=lambda who: STAYS[who][0]):
    desk[who] = free(desk, STAYS[who])[0]
assert desk == {"Mei": 11, "Ines": 12, "Jonas": 11}


def plan(title, note, rooms, last):
    s = scene(wide=(320, 262))
    values, x = {}, lambda nights: 118 + 78 * sum(nights) / len(nights)
    for r, room in enumerate((11, 12)):
        y = 38 + r * 74
        s.part(f"room{room}", "none", at(30, y - 8), name=f"Room {room}")
        taken = set()
        for who, where in rooms.items():
            if where == room:
                nights = STAYS[who]
                taken |= set(nights)
                s.part(who, "block", at(x(nights), y, size=(78 * len(nights) - 6, 58), badge=(0, 50)), name=who)
                values[who] = f"{len(nights)} night" + "s" * (len(nights) > 1)
        for n in range(3):
            if n not in taken:
                s.part(f"free{room}{n}", "block", at(x([n]), y, size=(72, 58)), name=NIGHTS[n])
                values[f"free{room}{n}"] = "free"
    return column(s.draw(values=values, **last(s, values, x)), title=title, note=note)


def refused(s, values, x):
    s.part("Ines", "block", at(x([0, 1, 2]), 196, size=(228, 58), badge=(0, 50)), name="Ines")
    values["Ines"] = "3 nights"
    return {"bad": "Ines", "badges": {"Ines": ("no room for her", "bad")}}


def welcome(s, values, x):
    return {"now": "Ines", "filled": {"Ines": 1}, "badges": {"Ines": ("all three fit", "done")}}


still(
    "Two rooms, three stays, and one room free every night when Ines asks.",
    plan("A number at booking", "One room is free every night, but never the same one for three nights.", BOOKED, refused),
    plan("A number at the desk", "Each arriving guest gets any room that is free that day, and it works out.", desk, welcome),
)

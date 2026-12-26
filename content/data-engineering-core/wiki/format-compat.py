"""A field with a default added to an order: the new reader reads old data, the old reader new data."""

from visuals import at, go, scene, step

V1 = {"order": None, "customer": None}
V2 = V1 | {"gift_wrap": False}  # each field with its default; None for none
OLD, NEW = {"order": 1042, "customer": "Ana"}, {"order": 4410, "customer": "Mia", "gift_wrap": True}


def read(record, schema):
    """What a reader of `schema` sees of a record written with another, matched by name."""
    return {field: record[field] if field in record else default for field, default in schema.items()}


assert read(OLD, V2) == {"order": 1042, "customer": "Ana", "gift_wrap": False}
assert read(NEW, V1) == {"order": 4410, "customer": "Mia"}

s = scene(wide=(680, 236), narrow=(340, 440))
s.part("old", "block", at(120, 60, size=(200, 66)), at(170, 40, size=(250, 62)), name="order 1042, v1")
s.part("newr", "block", at(540, 60, size=(240, 66), badge=(0, -44)), at(170, 148, size=(250, 62), badge=(94, -36)), name="new reader, v2")
s.part("new", "block", at(120, 176, size=(200, 66)), at(170, 280, size=(250, 62)), name="order 4410, v2")
s.part("oldr", "block", at(540, 176, size=(240, 66), badge=(0, 44)), at(170, 388, size=(250, 62), badge=(94, -36)), name="old reader, v1")
s.wire("back", "old", "newr", label="backward", points=[(224, 60), (416, 60)], label_at=(288, 48), narrow={"points": [(170, 75), (170, 113)], "label_at": (92, 98)})
s.wire("fore", "new", "oldr", label="forward", points=[(224, 176), (416, 176)], label_at=(292, 164), narrow={"points": [(170, 315), (170, 353)], "label_at": (98, 338)})


def show(say, new=True, back=False, fore=False, **drawn):
    values = {
        "old": "Ana",
        "new": "gift_wrap: true" if new else "not written",
        "newr": "gift_wrap: false" if back else "nothing yet",
        "oldr": "Mia" if fore else "nothing yet",
    }
    hidden = [wire for wire, on in (("back", back), ("fore", fore)) if not on]
    step(say, s.draw(values=values, hidden=hidden, **drawn))


show("Version 1 of an order has `order` and `customer`. Ana's order 1042 was written with it.", new=False)
show("In December, version 2 adds `gift_wrap` with the **default** `false`. Order 4410 uses it.", now="new")
show(
    "**Backward**: a new reader reads old data. Order 1042 has no `gift_wrap`, so it gets `false`.",
    back=True, now="back", moves=[go("back", tag="1042")],
)
show(
    "**Forward**: an old reader reads new data. It doesn't know `gift_wrap`, and skips it.",
    back=True, fore=True, now="fore", moves=[go("fore", tag="4410")],
)
show("Both ways work, so readers and writers can be upgraded **in any order**.", back=True, fore=True, badges={"newr": ("reads it", "done"), "oldr": ("reads it", "done")})

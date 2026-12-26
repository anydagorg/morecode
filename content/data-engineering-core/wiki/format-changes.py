"""Which changes to an Avro schema a new reader of old data, and an old reader of new data, survive."""

from visuals import column, records, still

PROMOTES = {("int", "long")}  # of those in the table, what Avro reads as what


def reads(writer, reader, aliases=()):
    """Whether a reader with these fields can read a record of the writer's. A field is
    name: (type, has a default)."""
    for name, (kind, default) in reader.items():
        source = name if name in writer else next((old for new, old in aliases if new == name and old in writer), None)
        if source is None:
            if not default:
                return False
        elif writer[source][0] != kind and (writer[source][0], kind) not in PROMOTES:
            return False
    return True


BASE = {"order": ("int", False)}
CHANGES = [
    ("add optional", BASE, BASE | {"wrap": ("bool", True)}, ()),
    ("drop optional", BASE | {"wrap": ("bool", True)}, BASE, ()),
    ("add required", BASE, BASE | {"wrap": ("bool", False)}, ()),
    ("drop required", BASE | {"wrap": ("bool", False)}, BASE, ()),
    ("rename, alias", {"zip": ("string", False)}, {"postcode": ("string", False)}, [("postcode", "zip")]),
    ("int to long", {"total": ("int", False)}, {"total": ("long", False)}, ()),
    ("text to int", {"zip": ("string", False)}, {"zip": ("int", False)}, ()),
]
found = [(name, reads(old, new, aliases), reads(new, old)) for name, old, new, aliases in CHANGES]
assert [(back, fore) for _, back, fore in found] == [
    (True, True), (True, True), (False, True), (True, False), (True, False), (True, False), (False, False),
]
rows = [[name, "yes" if back else "no", "yes" if fore else "no"] for name, back, fore in found]
safe = [i for i, (_, back, fore) in enumerate(found) if back and fore]
broken = [i for i, (_, back, fore) in enumerate(found) if not back and not fore]

still(
    "Changes to an Avro schema. Only an optional field, one with a default, is safe to add or drop.",
    column(
        records(
            ["change", "backward", "forward"], rows, done=safe, bad=broken,
            notes={i: "safe" for i in safe} | {i: "breaks" for i in broken},
        ),
        note="Backward: a new reader reads old data. Forward: an old reader reads new data.",
    ),
)

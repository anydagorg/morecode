"""“Delete my data”, followed through the source, the tables, the raw files, old versions and backups."""

from datetime import date, timedelta

from visuals import at, scene, step

ASKED = date(2027, 4, 5)
OLD_VERSIONS, BACKUPS = 7, 35  # days, as in Failure and recovery
CLEAN, LAST = ASKED + timedelta(OLD_VERSIONS), ASKED + timedelta(BACKUPS)
assert ASKED.strftime("%A") == "Monday"
assert (CLEAN.day, CLEAN.month, LAST.day, LAST.month) == (12, 4, 10, 5)

s = scene(wide=(680, 182), narrow=(340, 302))
BLOCKS = [("shop", "Shop"), ("wh", "Warehouse"), ("copies", "Copies"), ("raw", "Raw files"), ("old", "Old versions"), ("backups", "Backups")]
for i, (id, name) in enumerate(BLOCKS):
    s.part(
        id,
        "block",
        at(120 + 220 * (i % 3), 40 + 100 * (i // 3), size=(176, 54), value=(0, 48)),
        at(88 + 164 * (i % 2), 40 + 100 * (i // 2), size=(148, 52), value=(0, 46)),
        name=name,
    )


def show(say, gone=(), values=None, **drawn):
    held = {id: "has Mia" for id, _ in BLOCKS} | {id: "deleted" for id in gone} | (values or {})
    # A block is solid for as long as her data is in it.
    step(say, s.draw(values=held, filled={id: 1 for id, _ in BLOCKS if id not in gone}, **drawn))


show("**Monday 5 April**: Mia asks for her data to be deleted (ticket T-601). The catalog says where it is.")
show("First the **shop**, the source. If it kept her, the next load would bring her back.", ["shop"])
show("Then the **warehouse**, every version of her row, and the copies that support and others made.", ["shop", "wh", "copies"])
show("**Raw files** are written again without her: a file in object storage can't be edited.", ["shop", "wh", "copies", "raw"], {"raw": "rewritten"})
show(f"The tables no longer show her. Their **old files** still do, until the clean-up of **{CLEAN.day} April**.", ["shop", "wh", "copies", "raw"], {"raw": "rewritten", "old": f"until {CLEAN.day} April"})
show(f"**Backups** are kept {BACKUPS} days, so the last with her goes on **{LAST.day} May**. Restore one, and delete again.", ["shop", "wh", "copies", "raw", "old"], {"raw": "rewritten", "old": f"gone {CLEAN.day} April", "backups": f"until {LAST.day} May"})

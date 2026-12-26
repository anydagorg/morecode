"""A hashed email found again by hashing a list of emails, and why a secret key stops that."""

import hashlib
import hmac

from visuals import at, go, scene, step

KEY = b"kept by the pipeline, not by readers"


def plain(email):
    return hashlib.sha256(email.encode()).hexdigest()[:8] + "…"


def keyed(email):
    return hmac.new(KEY, email.encode(), hashlib.sha256).hexdigest()[:8] + "…"


BEN, CLEO, MIA = "ben@example.com", "cleo@example.com", "mia@example.com"
STORED = plain(MIA)
assert STORED == "99857fe1…" and STORED not in (plain(BEN), plain(CLEO)) and keyed(MIA) != STORED

s = scene(wide=(680, 148), narrow=(340, 390))
s.part("list", "block", at(112, 66, size=(180, 60), value=(0, 48)), at(170, 46, size=(220, 58), value=(0, 46)), name="A guess")
s.part("fn", "block", at(340, 66, size=(150, 60), value=(0, 48)), at(170, 172, size=(220, 58), value=(0, 46)), name="SHA-256")
s.part("stored", "block", at(568, 66, size=(180, 60), value=(0, 48), badge=(0, -46)), at(170, 298, size=(220, 58), value=(0, 46), badge=(62, -42)), name="Stored code")
s.wire("in", "list", "fn", points=[(206, 66), (261, 66)], narrow={"points": [(170, 109), (170, 139)]})
s.wire("cmp", "fn", "stored", points=[(419, 66), (474, 66)], narrow={"points": [(170, 235), (170, 265)]})


def show(say, guess, made, stored=STORED, **drawn):
    step(say, s.draw(values={"list": guess, "fn": made, "stored": stored}, **drawn))


show("The warehouse holds no email, only its hash. Somebody who has a list of emails wants to know whose it is.", "none yet", "not run", hidden=["in", "cmp"])
show(f"Hash the first email of the list, `{BEN}`, and compare: **no match**.", BEN, plain(BEN), now=["in", "cmp"], badges={"stored": ("no match", "bad")}, moves=[go("in", "cmp", tag="Ben?")])
show(f"Try the next, `{CLEO}`: no match either.", CLEO, plain(CLEO), now=["in", "cmp"], badges={"stored": ("no match", "bad")}, moves=[go("in", "cmp", tag="Cleo?")])
show(f"`{MIA}` gives the stored code. The row has an **owner** again.", MIA, plain(MIA), now=["in", "cmp"], done=["stored", "fn"], badges={"stored": ("match", "done")}, moves=[go("in", "cmp", tag="Mia?")])
show("Now store a **keyed** hash (HMAC). Even the right email gives no match without the secret key.", MIA, plain(MIA), keyed(MIA), now=["in", "cmp"], badges={"stored": ("no match", "bad")}, moves=[go("in", "cmp", tag="Mia?")])

"""The shop's customer and the help desk's contacts, matched into one list of keys."""

from visuals import records, step

SHOP = {"ana@web.example": 8}  # e-mail to the warehouse's key
NEXT = 10  # the next free key
WRITTEN = "Ana@Web.Example"


def clean(email):
    return email.strip().lower()


assert WRITTEN not in SHOP and clean(WRITTEN) == "ana@web.example" and SHOP[clean(WRITTEN)] == 8

COLS = ["record", "email", "key"]


def show(say, one, two, three, **drawn):
    rows = [["shop 8", "ana@web.example", "8"], one, two, three]
    step(say, records(COLS, rows, **drawn))


h31 = ["H-31", WRITTEN, "?"]
h77 = ["H-77 #1042", "ana@work.example", "?"]
h90 = ["H-90", "sam@post.example", "?"]
show("The shop knows customer 8. The help desk has three contacts, under numbers of its own.", h31, h77, h90)
show("An exact match on the address finds **none**: the address of `H-31` has capitals.", h31, h77, h90, bad=1, notes={1: "no match"})
h31 = ["H-31", clean(WRITTEN), "8"]
show("Write every address in lower case first. `H-31` now matches: **key 8**.", h31, h77, h90, now=1)
h77 = ["H-77 #1042", "ana@work.example", "8"]
show("`H-77` gave Ana's order 1042. A weaker clue: link to **key 8**, and note the rule.", h31, h77, h90, now=2)
h90 = ["H-90", "sam@post.example", str(NEXT)]
show("Nothing links `H-90` to anyone, so it gets a row of its own, **key 10**.", h31, h77, h90, now=3)

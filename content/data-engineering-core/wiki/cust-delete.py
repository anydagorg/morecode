"""Vera asks to be deleted: which records, in which order, and why she doesn't come back."""

from visuals import at, go, scene, step

s = scene(wide=(690, 300), narrow=(340, 476))
s.part("vera", "person", at(44, 66), at(44, 54), name="Vera")
s.part("links", "block", at(204, 66, size=(180, 70), badge=(0, -48)), at(244, 54, size=(168, 60)), name="links")
s.part("systems", "database", at(396, 66, badge=(0, -48)), at(60, 190, badge=(0, -46)), name="4 systems")
s.part("load", "server", at(560, 66, badge=(0, -48)), at(60, 316, badge=(12, 74)), name="Loader")
s.part("stop", "block", at(204, 216, size=(180, 70)), at(252, 164, size=(156, 60)), name="stop list")
s.part("rows", "block", at(560, 216, size=(190, 70), badge=(0, 50)), at(246, 316, size=(168, 60), badge=(-34, 46)), name="warehouse")
s.part("mail", "file", at(380, 208, badge=(0, -44)), at(290, 414, badge=(-80, 0)), name="Mailing list")
s.wire("ask", "vera", "links", points=[(70, 66), (107, 66)], narrow={"points": [(70, 54), (152, 54)]})
s.wire("find", "links", "systems", points=[(301, 66), (362, 66)], narrow={"points": [(164, 92), (164, 190), (94, 190)]})
s.wire("take", "systems", "load")
s.wire("put", "load", "rows", points=[(560, 124), (560, 174)], narrow={"points": [(94, 316), (154, 316)]})
s.wire("keep", "links", "stop", points=[(204, 108), (204, 174)], narrow={"points": [(252, 92), (252, 126)]})
s.wire("send", "rows", "mail", points=[(458, 216), (412, 216)], narrow={"points": [(290, 354), (290, 378)]})
VALUES = {"links": "4 records", "stop": "nothing of hers", "rows": "customer 40"}


def show(say, values=None, **drawn):
    VALUES.update(values or {})
    step(say, s.draw(values=VALUES, **drawn))


show("Monday 21 December. Vera asks to be deleted, and the links know her **four records**.", now="ask", moves=[go("ask", tag="T-703")])
show("**The four systems first**. As long as one has her, the next load brings her back.", now="find", badges={"systems": ("deleted", "done")}, moves=[go("find", tag="4 numbers")])
show("The numbers of her records go on a **stop list**. No name and no email, only numbers.", {"stop": "4 numbers"}, now="keep", moves=[go("keep", tag="4 numbers")])
show("Then the warehouse: her records, her profile with all its versions, and last **the links**.", {"links": "none of hers", "rows": "no customer 40"}, now=["rows", "links"], badges={"rows": ("deleted", "done")})
show("The copies are next. The mailing list is made again **from the warehouse**, without her.", now="send", badges={"mail": ("made again", "done")}, moves=[go("send", tag="new list")])
show("At night an old file with card 640 is loaded again. The loader finds it on the stop list, and **skips it**.", now=["take", "stop"], badges={"load": ("640 skipped", "done")}, moves=[go("take", tag="640")])

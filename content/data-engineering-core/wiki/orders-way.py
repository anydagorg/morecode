"""Order 9004 ships: the change goes from the shop's log to the two tables in less than ten minutes."""

from visuals import at, go, scene, step

SECONDS, EVERY, LOAD, PROMISE = 2, 5, 1, 10  # behind the log; minutes between loads; minutes a load takes
assert EVERY + LOAD + 1 < PROMISE

s = scene(wide=(680, 290), narrow=(340, 440))
s.part("shop", "database", at(60, 66), at(56, 64), name="Shop", note="its log")
s.part("reader", "server", at(214, 66), at(170, 64), name="Reader")
s.part("topic", "queue", at(372, 66, badge=(0, -48)), at(284, 64, badge=(0, -48)), name="Topic")
s.part("loader", "server", at(560, 66, badge=(0, -48)), at(262, 206, badge=(-86, -14)), name="Loader")
s.part("clock", "clock", at(60, 216, value=(0, 40)), at(56, 208, value=(0, 40)))
s.part("changes", "block", at(560, 216, size=(190, 64), badge=(0, 46)), at(238, 336, size=(180, 60), badge=(0, 44)), name="order_changes")
s.part("tables", "block", at(286, 216, size=(220, 64), badge=(0, 46)), at(66, 336, size=(126, 60), badge=(10, 44)), name="orders_now")
s.wire("follow", "shop", "reader")
s.wire("send", "reader", "topic")
s.wire("take", "topic", "loader", narrow={"points": [(272, 128), (272, 172)]})
s.wire("add", "loader", "changes", points=[(560, 122), (560, 182)], narrow={"points": [(262, 264), (262, 304)]})
s.wire("merge", "changes", "tables", points=[(463, 216), (398, 216)], narrow={"points": [(147, 336), (131, 336)]})
OLD = {"changes": "9004: up to 907", "tables": "9004: placed"}


def show(say, time, values=None, **drawn):
    step(say, s.draw(values=OLD | {"clock": time} | (values or {}), **drawn))


show("Monday. The shop marks **order 9004 as shipped**. Its database writes change **915** into its log.", "15:10:00", now="shop")
show("The reader follows the log, and sends the change on with the order's number as its **key**.", "15:10:02", now=["follow", "send"], badges={"topic": "915"}, moves=[go("follow", "send", tag="915: shipped", ms=2400)])
NEW = {"changes": "9004: up to 915"}
show("Every 5 minutes the loader takes what is new, and **adds it as it came**.", "15:15", NEW, now=["take", "add"], badges={"changes": ("915 added", "done")}, moves=[go("take", "add", tag="915", ms=2400)])
NEW |= {"tables": "9004: shipped"}
show("Then the last change of each order is **merged** into `orders_now`.", "15:16", NEW, now="merge", badges={"tables": ("6 minutes later", "done")}, moves=[go("merge", tag="shipped")])
show("Last, the loader **saves its place** in the topic. A crash before that means reading 915 again.", "15:16", NEW, now="loader", badges={"loader": ("read to 915", "done")})

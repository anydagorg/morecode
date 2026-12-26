"""Waiting for the courier's file: a sensor that looks every minute, or an event that says it is there."""

from visuals import at, go, scene, step

ARRIVES, LOADED, EVERY = 6, 10, 1  # minutes after 02:00, and the sensor's interval
assert ARRIVES + EVERY < LOADED

s = scene(wide=(680, 300), narrow=(340, 430))
s.part("courier", "person", at(60, 60), at(64, 44), name="Courier")
s.part("store", "file", at(230, 60, value=(0, 74)), at(64, 190, value=(0, 74)), name="Storage")
s.part("sensor", "block", at(500, 60, size=(170, 60), badge=(0, -42)), at(264, 190, size=(130, 60), badge=(0, -42)), name="sensor")
s.part("load", "block", at(500, 226, size=(170, 60)), at(264, 352, size=(130, 60)), name="load")
s.part("orch", "clock", at(230, 226), at(64, 352), name="Orchestrator")
s.wire("send", "courier", "store", points=[(92, 60), (196, 60)], narrow={"points": [(64, 108), (64, 156)]})
s.wire("look", "sensor", "store", points=[(413, 60), (264, 60)], narrow={"points": [(197, 190), (100, 190)]})
s.wire("then", "sensor", "load", points=[(500, 93), (500, 193)], narrow={"points": [(264, 223), (264, 319)]})
s.wire("tell", "store", "orch", label="it's here", points=[(176, 76), (150, 76), (150, 226), (186, 226)], label_at=(160, 180), narrow={"points": [(24, 190), (14, 190), (14, 352), (30, 352)], "label_at": (22, 300)})
s.wire("start", "orch", "load", points=[(276, 226), (412, 226)], narrow={"points": [(98, 352), (196, 352)]})

SENSOR, EVENT = {"tell", "start"}, {"look", "then"}


def show(say, hidden, store, sensor, load, **drawn):
    values = {"store": store, "sensor": sensor, "load": load}
    step(say, s.draw(values=values, hidden=sorted(hidden), **drawn))


show("02:00. The load of **deliveries** needs the courier's file. Tonight it isn't there yet.", SENSOR, "no file", "to start", "waits", now="load")
show("A **sensor** is a task that only looks: is the file there? If not, it looks again a minute later.", SENSOR, "no file", "looking", "waits", now="look", moves=[go("look", tag="there?")])
show("Between two looks it can still hold a worker's **slot**, one of the few places to run a task.", SENSOR, "no file", "sleeping", "waits", badges={"sensor": ("holds a slot", "bad")}, bad="sensor")
show("A **deferrable** sensor hands the waiting to a small helper program and gives the slot back.", SENSOR, "no file", "deferred", "waits", badges={"sensor": ("slot free", "done")}, open="sensor")
show(f"02:0{ARRIVES}: the file lands. The next look finds it, the sensor succeeds and the load runs.", SENSOR, "the file", "done", "running", done="sensor", now=["then", "load"], moves=[go("send", "-look", "then")])
show("With an **event** no task looks. The storage reports the file, and the orchestrator starts the load.", EVENT, "the file", "not needed", "running", now=["tell", "start", "load"], moves=[go("send", "tell", "start")])

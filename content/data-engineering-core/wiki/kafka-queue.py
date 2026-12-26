"""The same three clicks in a queue and in a log: one deletes what was read, the other keeps it."""

from visuals import at, go, scene, step

CLICKS = ["Ben: pen", "Cleo: ink", "Dan: pen"]

s = scene(wide=(680, 246), narrow=(340, 416))
s.part("queue", "none", at(42, 42, badge=(0, 26)), at(30, 14, badge=(76, 0)), name="Queue")
s.part("log", "none", at(42, 188, badge=(0, 26)), at(112, 332, badge=(76, 0)), name="Log")
for i in range(3):
    s.part(f"q{i}", "block", at(144 + i * 104, 52, size=(98, 54)), at(58 + i * 112, 62, size=(104, 54)), name=CLICKS[i].split(":")[0])
    s.part(f"l{i}", "block", at(144 + i * 104, 198, size=(98, 54)), at(58 + i * 112, 380, size=(104, 54)), name=f"offset {i}")
s.part("counter", "server", at(506, 118, 0.9), at(74, 190, 0.9), name="Counter")
s.part("new", "server", at(616, 118, 0.9), at(262, 190, 0.9), name="Suggestions")
s.wire("qc", "q2", "counter", points=[(407, 60), (506, 60), (506, 84)], narrow={"points": [(74, 95), (74, 156)]})
s.wire("qn", "q2", "new", points=[(407, 44), (616, 44), (616, 84)], narrow={"points": [(262, 95), (262, 156)]})
s.wire("lc", "l2", "counter", points=[(407, 192), (506, 192), (506, 176)], narrow={"points": [(74, 347), (74, 248)]})
s.wire("ln", "l2", "new", points=[(407, 208), (616, 208), (616, 176)], narrow={"points": [(262, 347), (262, 248)]})
WIRES = {"qc", "qn", "lc", "ln"}


def show(say, queued, on=(), bad=(), queue=None, log=None, **drawn):
    values = {f"q{i}": CLICKS[i].split(": ")[1] if queued else "deleted" for i in range(3)} | {f"l{i}": CLICKS[i] for i in range(3)}
    badges = {"queue": queue or ("3 clicks" if queued else "empty"), "log": log or "3 clicks"}
    full = {f"l{i}": 1 for i in range(3)} | ({f"q{i}": 1 for i in range(3)} if queued else {})
    step(say, s.draw(values=values, filled=full, badges=badges, now=list(on), bad=list(bad), hidden=sorted(WIRES - set(on) - set(bad)), **drawn))


show("The same three clicks are in a **queue** and in a **log**.", True)
show("The counter reads them from the queue and confirms each one. The queue **deletes** them.", False, ["qc"], moves=[go("qc", tag="3 clicks", ms=1600)])
show("From the log it reads the same three. They **stay**, and the counter notes how far it got.", False, ["lc"], moves=[go("lc", tag="3 clicks", ms=1600)])
show("The next day Quillby adds a second reader, for suggestions. The queue has **nothing** for it.", False, bad=["qn"], queue=("empty", "bad"))
show("The log still has all three. The new reader is told to start **at offset 0**, and does.", False, ["ln"], log=("3 kept", "done"), moves=[go("ln", tag="3 clicks", ms=1600)])

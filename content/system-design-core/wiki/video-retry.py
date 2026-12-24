"""A worker dies with a job in its hands. The queue gives the job to another one."""

from visuals import at, go, scene, step

HIDE, WORK, CRASH = 30, 8, 4  # seconds
assert CRASH < WORK < HIDE

s = scene(wide=(680, 292), narrow=(340, 416))
s.part("time", "none", at(80, 30, value=(0, 26)), at(50, 30, value=(0, 26)), name="Time")
s.part("queue", "queue", at(80, 146, value=(0, 66)), at(150, 40, value=(112, 0)), name="Queue")
s.part("a", "server", at(340, 58, badge=(0, 74)), at(70, 190, badge=(0, 74)), name="Worker A")
s.part("b", "server", at(340, 200, badge=(0, 74)), at(270, 190, badge=(0, 74)), name="Worker B")
s.part("store", "block", at(580, 129, size=(170, 64)), at(170, 370, size=(190, 64)), name="Storage")
s.wire("take_a", "queue", "a", points=[(124, 136), (210, 136), (210, 58), (306, 58)], narrow={"points": [(136, 98), (136, 122), (70, 122), (70, 150)]})
s.wire("take_b", "queue", "b", points=[(124, 156), (210, 156), (210, 200), (306, 200)], narrow={"points": [(164, 98), (164, 122), (270, 122), (270, 150)]})
s.wire("put_a", "a", "store", points=[(374, 58), (450, 58), (450, 119), (487, 119)], narrow={"points": [(70, 282), (70, 306), (130, 306), (130, 330)]})
s.wire("put_b", "b", "store", points=[(374, 200), (450, 200), (450, 139), (487, 139)], narrow={"points": [(270, 282), (270, 306), (210, 306), (210, 330)]})

NAME = "1080p/042"
step(
    f"Worker A takes segment 42. The queue **hides the job for {HIDE} seconds**.",
    s.draw(now="take_a", hidden=["take_b", "put_b"], values={"time": "0 s", "queue": "42 is hidden", "store": "no 042 yet"}, moves=[go("take_a", tag="42 in 1080p")]),
)
step(
    "Halfway through, A crashes. It can't tell anybody.",
    s.draw(bad="a", hidden=["take_b", "put_b"], values={"time": f"{CRASH} s", "queue": "42 is hidden", "store": "no 042 yet"}, badges={"a": ("crashed", "bad")}),
)
step(
    f"After {HIDE} seconds nobody has said \"done\". The job **comes back**, and B takes it.",
    s.draw(now="take_b", bad="a", values={"time": f"{HIDE} s", "queue": "42 is hidden", "store": "no 042 yet"}, badges={"a": ("crashed", "bad")}, moves=[go("take_b", tag="42 in 1080p")]),
)
step(
    "B saves the segment and removes the job. **Only this segment was made again.**",
    s.draw(now="put_b", bad="a", filled={"store": 1}, values={"time": f"{HIDE + WORK} s", "queue": "42 is done", "store": (NAME, "now")}, badges={"a": ("crashed", "bad"), "b": ("done", "done")}, moves=[go("put_b", tag=NAME)]),
)
step(
    "Was A only slow? Then it saves **the same name** again, which harms nothing.",
    s.draw(now="put_a", filled={"store": 1}, values={"time": "later", "queue": "42 is done", "store": NAME}, badges={"a": ("slow", "open"), "b": ("done", "done")}, moves=[go("put_a", tag=NAME)]),
)

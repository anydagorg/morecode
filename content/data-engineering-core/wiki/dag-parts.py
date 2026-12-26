"""The programs of an orchestrator: who decides, who runs, and where the states are kept."""

from visuals import at, column, scene, still

s = scene(wide=(680, 300), narrow=(340, 462))
s.part("scheduler", "clock", at(80, 70), at(60, 44), name="Scheduler")
s.part("one", "server", at(330, 56, value=(0, 72)), at(96, 190, value=(0, 74)), name="Worker 1")
s.part("two", "server", at(330, 176, value=(0, 72)), at(246, 190, value=(0, 74)), name="Worker 2")
s.part("api", "block", at(580, 116, size=(140, 62)), at(246, 318, size=(150, 60)), name="API server")
s.part("states", "database", at(80, 228), at(80, 340), name="States")
s.part("web", "browser", at(580, 242), at(246, 400), name="Web page")
s.wire("give1", "scheduler", "one", points=[(118, 58), (292, 58)], narrow={"points": [(96, 56), (110, 56), (110, 146)]})
s.wire("give2", "scheduler", "two", points=[(118, 84), (180, 84), (180, 176), (292, 176)], narrow={"points": [(96, 36), (246, 36), (246, 146)]})
s.wire("tell1", "one", "api", points=[(368, 56), (580, 56), (580, 83)], narrow={"points": [(96, 284), (96, 298), (169, 298)]})
s.wire("tell2", "two", "api", points=[(368, 176), (460, 176), (460, 130), (508, 130)], narrow={"points": [(246, 284), (246, 286)]})
s.wire("look", "scheduler", "states", plain=True, points=[(80, 130), (80, 190)], narrow={"points": [(24, 44), (12, 44), (12, 340), (44, 340)]})
s.wire("save", "api", "states", points=[(540, 150), (540, 166), (480, 166), (480, 262), (118, 262)], narrow={"points": [(169, 340), (118, 340)]})
s.wire("show", "api", "web", points=[(580, 149), (580, 212)], narrow={"points": [(246, 350), (246, 370)]})

still(
    "The scheduler decides what runs, workers run it, and each task's state is kept in a database.",
    column(s.draw(values={"one": "copy orders", "two": "copy payments"}, now=["one", "two"])),
)

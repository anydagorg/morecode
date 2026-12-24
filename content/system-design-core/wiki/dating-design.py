"""The whole dating app, with the parts the deep dives added."""

from visuals import at, column, scene, still

s = scene(wide=(690, 444), narrow=(340, 480))
s.part("app", "phone", (44, 206), (56, 62), name="App")
s.part("balancer", "balancer", (150, 206), (170, 62), name="Balancer")
s.part("stacks", "server", (290, 66), (56, 176), name="Stacks")
s.part("ready", "cache", (444, 66), (170, 176), name="Ready stacks")
s.part("builder", "server", (610, 66), (284, 176), name="Builder")
s.part("people", "database", (444, 206), (170, 290), name="People")
s.part("seen", "cache", (610, 206), (284, 290), name="Seen")
s.part("swipes", "server", (290, 346), (56, 290), name="Swipes")
s.part("pairs", "database", (444, 346), (56, 402), name="Pairs", note="16 databases")
s.part("worker", "server", (610, 346), (284, 402), name="Worker")
s.wire("in", "app", "balancer")
s.wire("to1", "balancer", "stacks", points=[(193, 198), (224, 198), (224, 66), (256, 66)], narrow={"points": [(146, 119), (146, 127), (106, 127), (106, 164), (90, 164)]})
s.wire("to2", "balancer", "swipes", points=[(193, 214), (224, 214), (224, 346), (256, 346)], narrow={"points": [(158, 119), (158, 136), (118, 136), (118, 290), (90, 290)]})
s.wire("next", "stacks", "ready", narrow={"points": [(90, 188), (132, 188)]})
s.wire("fill", "builder", "ready")
s.wire("check", "stacks", "people", points=[(290, 124), (290, 206), (410, 206)], narrow={"points": [(56, 234), (56, 243), (160, 243), (160, 251)]})
s.wire("find", "builder", "people", points=[(596, 124), (596, 150), (444, 150), (444, 167)], narrow={"points": [(270, 234), (270, 243), (180, 243), (180, 251)]})
s.wire("drop", "builder", "seen", points=[(624, 124), (624, 168)], narrow={"points": [(296, 234), (296, 252)]})
s.wire("save", "swipes", "pairs", narrow={})
s.wire("follow", "pairs", "worker", narrow={"points": [(90, 402), (250, 402)]})
s.wire("add", "worker", "seen", points=[(610, 306), (610, 265)], narrow={"points": [(284, 362), (284, 348)]})
s.wire(
    "push", "worker", "app", label="push", points=[(610, 404), (610, 428), (44, 428), (44, 264)], label_at=(310, 420),
    narrow={"points": [(318, 402), (332, 402), (332, 8), (56, 8), (56, 23)], "label_at": (230, 22)},
)
still(
    "Stacks are built before they are needed. Swipes meet in one row for each pair.",
    column(s.draw(now=["to2", "save"], filled={"ready": 3, "seen": 3})),
)

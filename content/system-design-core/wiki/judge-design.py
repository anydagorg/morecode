"""The whole judge, with the parts the deep dives added."""

from visuals import at, column, scene, still

s = scene(wide=(700, 440), narrow=(340, 476))
s.part("page", "browser", (46, 160), (50, 40), name="Page")
s.part("api", "server", (184, 160), (50, 176), name="Servers", note="save, answer")
s.part("line", "queue", (346, 100), (170, 142), name="Contest")
s.part("slow", "queue", (346, 226), (170, 248), name="Other work")
s.part("worker", "server", (504, 160), (284, 176), name="Workers", note="run, check")
s.part("box", "shield", (654, 160), (284, 316), name="Boxes", note="no network")
s.part("cases", "file", (504, 40), (284, 44), name="Test cases")
s.part("rows", "database", (504, 356), (170, 400), name="Submissions")
s.part("board", "cache", (184, 356), (50, 400), name="Board", note="10 s old")
s.wire("ask", "page", "api", narrow={})
s.wire("put", "api", "line", points=[(218, 146), (262, 146), (262, 100), (302, 100)], narrow={"points": [(84, 166), (104, 166), (104, 142), (126, 142)]})
s.wire("put2", "api", "slow", points=[(218, 174), (262, 174), (262, 226), (302, 226)], narrow={"points": [(84, 186), (104, 186), (104, 248), (126, 248)]})
s.wire("take", "line", "worker", points=[(390, 100), (430, 100), (430, 146), (470, 146)], narrow={"points": [(214, 142), (226, 142), (226, 166), (250, 166)]})
s.wire("take2", "slow", "worker", points=[(390, 226), (430, 226), (430, 174), (470, 174)], narrow={"points": [(214, 248), (226, 248), (226, 186), (250, 186)]})
s.wire("run", "worker", "box", narrow={})
s.wire("load", "cases", "worker", narrow={})
s.wire("tell", "worker", "rows", points=[(504, 235), (504, 317)], narrow={"points": [(250, 202), (236, 202), (236, 400), (204, 400)]})
s.wire("save", "api", "rows", points=[(202, 235), (202, 304), (490, 304), (490, 317)], narrow={"points": [(64, 251), (64, 330), (170, 330), (170, 361)]})
s.wire("score", "rows", "board", points=[(470, 356), (222, 356)], narrow={"points": [(136, 400), (88, 400)]})
s.wire("read", "board", "api", points=[(166, 318), (166, 235)], narrow={"points": [(36, 362), (36, 251)]})
still(
    "Servers save and answer. Workers judge, at their own pace.",
    column(s.draw(now=["put", "take", "run"], filled={"board": 3})),
)

"""Three calls: none of them carries the contents of a file."""

from visuals import at, column, scene, still

CALLS = [
    ("POST /v1/files", "name and size", "201 Created", "upload links"),
    ("GET /v1/files/f7", "which file", "200 OK", "a download link"),
    ("GET /v1/changes", "after=41", "200 OK", "what is new"),
]
s = scene(wide=(680, 268), narrow=(340, 282))
values = {}
for i, (ask, sent, answer, back) in enumerate(CALLS):
    y = 42 + i * 92
    small = 42 + i * 98
    s.part(f"ask{i}", "block", at(180, y, size=(190, 64)), at(76, small, size=(140, 64)), name=ask)
    s.part(f"answer{i}", "block", at(500, y, size=(190, 64)), at(264, small, size=(140, 64)), name=answer)
    s.wire(f"w{i}", f"ask{i}", f"answer{i}")
    values |= {f"ask{i}": sent, f"answer{i}": back}
still(
    "Our API answers with links and lists. The file itself never passes through it.",
    column(s.draw(now=["w0", "w1", "w2"], filled={"answer0": 1, "answer1": 1}, values=values)),
)

"""The one call, for two windows. Each list says until when it counts."""

from visuals import at, column, scene, still

CALLS = [("window=hour", "GET /v1/top", "Until 15:06", "850k is first"), ("window=day", "GET /v1/top", "Until 15:00", "9.2M is first")]
s = scene(wide=(680, 176), narrow=(340, 184))
values = {}
for i, (ask, sent, answer, back) in enumerate(CALLS):
    y = 42 + i * 92
    small = 42 + i * 98
    s.part(f"ask{i}", "block", at(180, y, size=(190, 64)), at(74, small, size=(136, 64)), name=ask)
    s.part(f"answer{i}", "block", at(500, y, size=(190, 64)), at(264, small, size=(142, 64)), name=answer)
    s.wire(f"w{i}", f"ask{i}", f"answer{i}")
    values |= {f"ask{i}": sent, f"answer{i}": back}
still(
    "Two calls at 15:06. The hour moves each minute, and the day moves each hour.",
    column(s.draw(now=["w0", "w1"], filled={"answer0": 1, "answer1": 1}, values=values)),
)

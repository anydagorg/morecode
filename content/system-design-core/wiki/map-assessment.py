"""The four things an interviewer grades."""

from visuals import at, column, scene, still

GRADES = [
    ("Problem navigation", "a system that works", "file"),
    ("Solution design", "a reason for each part", "table"),
    ("Technical excellence", "the right tool", "key"),
    ("Communication", "clear and open", "person"),
]
s = scene(wide=(680, 116), narrow=(340, 238))
for i, (name, note, icon) in enumerate(GRADES):
    s.part(f"g{i}", icon, at(86 + i * 169, 40), at(84 + i % 2 * 171, 40 + i // 2 * 122), name=name, note=note)
still("The system has to work, and so does the way you explain it.", column(s.draw()))

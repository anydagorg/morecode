"""What to say about a cache in an interview, in order."""

from visuals import at, column, scene, still

SAY = [
    ("Bottleneck", "200M reads/day", "database"),
    ("Key", "user:123", "key"),
    ("Pattern", "cache-aside", "cache"),
    ("Eviction", "LRU + TTL", "clock"),
    ("Freshness", "drop on write", "file"),
    ("Failure", "key expires", "shield"),
]
s = scene(wide=(690, 126), narrow=(340, 366))
for i, (name, note, icon) in enumerate(SAY):
    s.part(f"s{i}", icon, at(60 + i * 114, 40, 0.82), at(88 + i % 2 * 164, 40 + i // 2 * 126, 0.82), name=name, note=note, number=i + 1)
for i in range(1, len(SAY)):
    s.wire(f"w{i}", f"s{i - 1}", f"s{i}", plain=True, narrow=False)
still(
    "What the interviewer wants to hear about your cache, in order.",
    column(s.draw(bad="s0", filled={"s2": 1})),
)

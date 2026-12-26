"""What Noor sees: posts of the accounts Noor follows, in one list, the newest first."""

from visuals import at, column, scene, still

POSTS = [("Owl Cam", "browser", "An owlet has hatched", "9:52"), ("Lena", "person", "A kingfisher at the mill", "9:41"), ("Marco", "person", "Two storks on the roof", "9:30")]
assert [time for *_, time in POSTS] == sorted((time for *_, time in POSTS), reverse=True)

s = scene(wide=(680, 284), narrow=(340, 296))
values = {}
for i, (who, icon, says, time) in enumerate(POSTS):
    y, small = 44 + i * 88, 48 + i * 90
    s.part(f"who{i}", icon, at(130, y, 0.8), at(44, small, 0.8), name=who)
    s.part(f"post{i}", "block", at(450, y, size=(260, 62)), at(222, small, size=(212, 62)), name=says)
    s.wire(f"w{i}", f"who{i}", f"post{i}", narrow={})
    values[f"post{i}"] = time
still(
    "Noor follows 200 accounts and sees one list, the newest post first.",
    column(s.draw(now=[f"w{i}" for i in range(3)], filled={"post0": 1}, values=values)),
)

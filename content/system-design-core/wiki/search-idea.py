"""One word leads to its posts, and nothing else is read."""

from visuals import at, column, scene, still

POSTS = {
    310: ("Hugo", "Cold shower after the match", 90),
    322: ("Priya", "Missed the meteor, I was in the shower", 2_300),
    347: ("Theo", "My first meteor through a telescope", 1_250),
    358: ("Elin", "Meteor shower over the lake tonight", 1_900),
}


def words(text):
    return text.lower().replace(",", "").split()


hits = [post for post, (_, text, _) in POSTS.items() if "meteor" in words(text)]
hits.sort(key=lambda post: -POSTS[post][2])
assert hits == [322, 358, 347]

s = scene(wide=(680, 250), narrow=(340, 406))
s.part("maya", "phone", at(44, 118), at(170, 38, 0.8, beside=True), name="Maya", note="searches")
for i, word in enumerate(["lake", "meteor", "shower"]):
    s.part(word, "block", at(260, 46 + i * 78, size=(130, 56)), at(60 + i * 110, 140, size=(100, 56)), name=word)
for i, post in enumerate(hits):
    s.part(f"p{post}", "block", at(560, 46 + i * 78, size=(210, 56)), at(206, 240 + i * 66, size=(210, 56)), name=f"{POSTS[post][0]}'s post")
s.wire("ask", "maya", "meteor", points=[(74, 124), (187, 124)], narrow={"points": [(170, 72), (170, 104)]})
for i, post in enumerate(hits):
    y, small, out = 46 + i * 78, 240 + i * 66, 112 + i * 12
    points = [(333, 124), (447, 124)] if i == 1 else [(333, out), (390, out), (390, y), (447, y)]
    start, bend, lane = 190 - i * 20, 196 - i * 8, 82 - i * 23
    s.wire(f"to{post}", "meteor", f"p{post}", points=points, narrow={"points": [(start, 172), (start, bend), (lane, bend), (lane, small), (93, small)]})
values = {f"p{post}": f"{POSTS[post][2]:,} likes" for post in hits}
values |= {"lake": "its posts", "meteor": "3 posts", "shower": "its posts"}
still(
    "Maya searches for `meteor`, most liked first. Only the list of that word is read.",
    column(s.draw(now=["ask", "meteor", *(f"to{post}" for post in hits)], filled={"meteor": 1}, values=values)),
)

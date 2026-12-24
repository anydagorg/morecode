"""What a news feed has to do, and what to leave out."""

from visuals import ICONS, at, column, scene, still

DO = [
    ("Publish a post", "file", "text and a photo"),
    ("Follow an account", "person", "any number of readers"),
    ("Read the feed", "phone", "newest first"),
    ("Scroll to older posts", "clock", "page by page"),
]
LEAVE = [("Likes and comments", "table"), ("Private posts", "key"), ("Ranking by interest", "balancer")]


def rows(items, width, apart, scale=0.72):
    """The items under each other, with their words in line. A badge goes at the end of a row."""
    s = scene(wide=(width, 296))
    top = (296 - apart * (len(items) - 1)) / 2
    for i, (name, icon, *more) in enumerate(items):
        x = 72 - ICONS[icon][0] * scale
        s.part(f"r{i}", icon, at(x, top + i * apart, scale, beside=True, badge=(280 - x, 0)), name=name, note=more[0] if more else None)
    return s


still(
    "The first three are the product, and the fourth is where paging gets tricky.",
    column(rows(DO, 320, 72).draw(badges={f"r{i}": ("must", "done") for i in range(3)}), title="Users should be able to…"),
    column(rows(LEAVE, 290, 84).draw(), title="Say these are out"),
)

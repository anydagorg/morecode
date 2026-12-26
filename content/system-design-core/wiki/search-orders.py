"""The posts of one word: sorted when asked, or kept in two orders."""

from visuals import column, records, still

LISTED = {"Priya": (322, 2_100), "Theo": (347, 1_200), "Elin": (358, 1_000)}
newest = sorted(LISTED, key=lambda name: -LISTED[name][0])
liked = sorted(LISTED, key=lambda name: -LISTED[name][1])
assert newest == ["Elin", "Theo", "Priya"]
assert liked == ["Priya", "Theo", "Elin"]

still(
    "The word `meteor` has two lists. A search reads the top of one of them.",
    column(
        records(["Post", "Number"], [[f"{n}'s", LISTED[n][0]] for n in newest], focus="Number"),
        title="meteor, newest", note="A new post always goes on top, so nothing has to move.",
    ),
    column(
        records(["Post", "Likes"], [[f"{n}'s", f"{LISTED[n][1]:,}"] for n in liked], focus="Likes"),
        title="meteor, most liked", note="A post moves up as people like it. A post with fewer than 8 likes is not here yet.",
    ),
)

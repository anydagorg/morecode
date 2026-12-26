"""Merging the best one of each counter: right when a video has one counter, wrong when it has two."""

from visuals import column, records, still

TOTAL = {"Night train": 850, "Paper rocket": 820, "One-pan ramen": 810}
WHOLE = [TOTAL, {"Snow maze": 300, "Red panda nap": 240, "Jam recipe": 120}]
SPREAD = [
    {"Paper rocket": 500, "Night train": 430, "One-pan ramen": 300},
    {"One-pan ramen": 510, "Night train": 420, "Paper rocket": 320},
]
assert {name: SPREAD[0][name] + SPREAD[1][name] for name in TOTAL} == TOTAL


def answer(counters):
    """The best of what the counters send, when each sends its best."""
    sent = [max(counts.items(), key=lambda one: one[1]) for counts in counters]
    return max(sent, key=lambda one: one[1])


assert answer(WHOLE) == ("Night train", 850)
assert answer(SPREAD) == ("One-pan ramen", 510)


def tables(counters, **marks):
    return [
        records([f"Counter {i}", "Views"], [[name, f"{n}k"] for name, n in counts.items()], notes={0: "sent"}, **marks)
        for i, counts in enumerate(counters, 1)
    ]


still(
    "Each counter sends its best video. The true winner is Night train, with 850k.",
    column(*tables(WHOLE, done=0), title="One counter per video", note="850k beats 300k. Night train wins, and that's right."),
    column(*tables(SPREAD, bad=0), title="Views on both counters", note="510k beats 500k. Night train is never sent, though it has 430k + 420k."),
)

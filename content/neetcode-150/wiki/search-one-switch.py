"""A still drawing: answers that switch once can be halved, answers that go back and forth can't."""

from visuals import column, row, still

guesses = [1, 2, 3, 4, 5]
piles, hours, people = [5, 8, 3], 6, 8


def answers(fits, question, guess):
    """The answer for every guess."""
    good = [fits(x) for x in guesses]
    return good, row(
        ["yes" if ok else "no" for ok in good],
        question,
        guess,
        names=guesses,
        done=[i for i, ok in enumerate(good) if ok],
        bad=[i for i, ok in enumerate(good) if not ok],
    )


speed, once = answers(
    lambda speed: sum(-(-pile // speed) for pile in piles) <= hours,
    f"{hours} hours enough?",
    "speed",
)
size, often = answers(lambda size: people % size == 0, "nobody left over?", "group size")
assert speed == sorted(speed), "no, and then yes"
assert size == [True, True, False, True, False]

still(
    "Halving needs answers that switch once. Then one guess tells you about a whole side.",
    column(
        once,
        title="Eat faster: it can only help",
        note="A no at 2 is a no for 1 as well.",
    ),
    column(
        often,
        title=f"{people} people in larger groups: it may not",
        note="A no at 3 says nothing about 2 or 4.",
    ),
)

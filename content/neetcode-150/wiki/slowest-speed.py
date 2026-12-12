"""The table of one row: speeds to try, and only a few of them are."""

from math import ceil

from visuals import play, row, show


def slowest(piles, hours):
    low, high = 1, max(piles)
    show(
        f"Piles of {some(piles)}, one pile at a time, {hours} hours. Which is the slowest speed that is enough? "
        f"A speed of {high} always is: one hour for each pile.",
        draw(piles, low, high),
        at="low, high =",
        **facts(low, high),
    )
    while low < high:
        speed = (low + high) // 2
        need = sum(ceil(p / speed) for p in piles)
        tried[speed] = need  # hide
        each = " + ".join(str(ceil(pile / speed)) for pile in piles)  # hide
        show(
            f"Try {speed}, the middle of {low} and {high}. The piles take {each} = {need} hours, and there are {hours}.",
            draw(piles, low, high, speed),
            at=["speed =", "need ="],
            **facts(low, high),
        )
        if need <= hours:
            high = speed
            just = "Exactly enough is enough. " if need == hours else ""  # hide
            show(
                f"{just}A faster speed is enough too, in green, so the answer is {speed} or slower.",
                draw(piles, low, high),
                at=["if need", "high = speed"],
                **facts(low, high),
            )
        else:
            low = speed + 1
            show(
                f"Too slow, and so is every slower speed, in red. The answer is at least {low}.",
                draw(piles, low, high),
                at=["low = speed + 1"],
                **facts(low, high),
            )
    return low


tried = {}


def draw(piles, low, high, now=None):
    """What is known: too slow before `low`, enough from `high`."""
    speeds = range(1, max(piles) + 1)
    return row(
        [tried.get(speed) for speed in speeds],
        "hours",
        "speed",
        names=speeds,
        now=None if now is None else now - 1,
        bad=range(low - 1),
        done=range(high - 1, len(speeds)),
    )


def some(piles):
    *most, last = piles
    return f"{', '.join(map(str, most))} and {last}"


def facts(low, high):
    return {"low": low, "high": high}


piles, hours = [5, 8, 3], 6
answer = play(slowest, piles, hours)


def need(speed):
    return sum((pile + speed - 1) // speed for pile in piles)


assert need(answer) <= hours < need(answer - 1)
show(
    f"The slowest speed is {answer}. Only {len(tried)} of the {max(piles)} speeds were tried. Red and green meet at the answer, "
    "because more speed never takes more hours.",
    draw(piles, answer, answer),
    **facts(answer, answer),
)

"""The array with a stack: a day waits until a warmer one settles it."""

from visuals import array, play, show


def days_until_warmer(temps):
    days = [0] * len(temps)
    waiting = []
    show(
        "For each day: how many days until a warmer one? A day that has no answer yet waits on a stack, in blue.",
        array(temps),
        **facts(temps, waiting, []),
    )
    for i, x in enumerate(temps):
        settled = False  # hide
        while waiting and temps[waiting[-1]] < x:
            day = waiting.pop()
            days[day] = i - day
            gap = i - day  # hide
            show(
                f"{'' if settled else f'{x} degrees. '}The top, `{temps[day]}`, is colder, so this is its first warmer day, "
                f"{gap} day{'s' if gap > 1 else ''} later. It has its answer, in green, and leaves the stack.",
                draw(temps, i, waiting, done=day),
                at=["while waiting", "day =", "days[day] ="],
                **facts(temps, waiting, days[:i]),
            )
            settled = True  # hide
        top = temps[waiting[-1]] if waiting else None  # hide
        waiting.append(i)
        if top is None:  # hide
            say = "Nothing waits any more, so" if settled else "Nothing waits, so"  # hide
        elif settled:  # hide
            say = f"The top is now `{top}`, which is warmer, so"  # hide
        else:  # hide
            say = f"The top, `{top}`, is warmer, so nobody is settled and"  # hide
        show(
            f"{'' if settled else f'{x} degrees. '}{say} `{x}` {'waits too' if top else 'starts the stack'}.",
            draw(temps, i, waiting),
            at=["while waiting", "waiting.append"],
            **facts(temps, waiting, days[:i]),
        )
    return days


def draw(temps, i, waiting, done=None):
    """Those that wait are marked."""
    return array(temps, now=i, open=list(waiting), done=done)


def facts(temps, waiting, days):
    return {
        "stack": " ".join(str(temps[i]) for i in waiting) or "empty",
    }


temps = [22, 19, 15, 20, 17, 25, 24]
days = play(days_until_warmer, temps)
assert days == [
    next((j - i for j in range(i + 1, len(temps)) if temps[j] > x), 0) for i, x in enumerate(temps)
]
left = [i for i, d in enumerate(days) if not d]
show(
    f"The answers are {', '.join(map(str, days[:-1]))} and {days[-1]}. {temps[left[0]]} and {temps[left[1]]} still "
    "wait, in blue: no warmer day came, so they keep 0. Each day went on once and came off at most once.",
    array(temps, open=left, done=[i for i, d in enumerate(days) if d]),
    days=" ".join(map(str, days)),
)

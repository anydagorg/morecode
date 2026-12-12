"""The array: a window that grows on the right and shrinks on the left."""

from visuals import array, play, show


def longest(s):
    seen = set()
    left = best = 0
    show(
        "Start with an empty window. Nothing is in it yet.",
        array(s, left=left),
        window="empty",
        best=best,
    )
    for right, ch in enumerate(s):
        first = True  # hide
        while ch in seen:
            say = (
                f"Take in `{ch}`, but the window already has one."
                if first
                else f"There is still a `{ch}` in the window."
            )  # hide
            show(
                f"{say} The rule is broken, so shrink from the left.",
                picture(s, left, right),
                **facts(s, left, right, best),
            )
            first = False  # hide
            seen.remove(s[left])
            left += 1
            rest = "" if ch in seen else " Every letter is different again."  # hide
            show(
                f"`{s[left - 1]}` leaves the window.{rest}",
                picture(s, left, right),
                **facts(s, left, right, best),
            )
        seen.add(ch)
        before = best  # hide
        best = max(best, right - left + 1)
        say = f"Take in `{ch}`." if first else f"Keep the new `{ch}`."  # hide
        size = right - left + 1  # hide
        end = ", the longest so far" if best > before else f", and the best stays {best}"  # hide
        show(
            f"{say} The window has {size} letter{'s' if size > 1 else ''}{end}.",
            picture(s, left, right),
            **facts(s, left, right, best),
        )
        longest.window = (left, right) if best > before else longest.window  # hide
    return best


def picture(s, left, right):
    """The window is broken while the letter just taken in is in it twice."""
    twice = [i for i in range(left, right + 1) if s[i] == s[right]]
    broken = len(twice) > 1
    return array(s, (left, right), broken, left=left, right=right, bad=twice if broken else None)


def facts(s, left, right, best):
    return {"window": s[left : right + 1], "best": best}


s = "abcbad"
best = play(longest, s)
left, right = longest.window
show(
    f"The longest stretch without a repeat is `{s[left : right + 1]}`, in green: {best} letters. "
    "Each letter entered once and left at most once.",
    array(s, done=range(left, right + 1)),
    best=best,
)

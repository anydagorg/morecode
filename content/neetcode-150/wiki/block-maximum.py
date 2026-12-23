"""The array with a deque: only what can still be the largest waits."""

from collections import deque

from visuals import array, play, show


def largest(nums, k):
    waiting = deque()  # indices, largest in front
    found = []
    for right, x in enumerate(nums):
        out = []  # hide
        while waiting and nums[waiting[-1]] <= x:
            out.append(nums[waiting[-1]])  # hide
            waiting.pop()
        if out:  # hide
            show(
                f"`{x}` comes in. {some(out)} "
                f"{'are' if len(out) > 1 else 'is'} smaller and will leave sooner, so "
                f"{'they' if len(out) > 1 else 'it'} can no longer become the largest. Drop "
                f"{'them' if len(out) > 1 else 'it'} from the back.",
                draw(nums, k, right, waiting),
                at=["while waiting", "waiting.pop()"],
                **facts(nums, waiting, found),
            )
        before = len(waiting)  # hide
        waiting.append(right)
        late = waiting[0] == right - k  # hide
        if right < k - 1 or late:  # hide
            show(
                arrives(nums, x, before, late, nums[waiting[0]]),
                draw(nums, k, right, waiting),
                at=["waiting.append", "if waiting[0]"],
                **facts(nums, waiting, found),
            )
        if waiting[0] == right - k:
            waiting.popleft()
        if right >= k - 1:
            found.append(nums[waiting[0]])
            show(
                answers(nums, x, waiting, late, out),
                draw(nums, k, right, waiting, full=True),
                at=[
                    *(["waiting.append"] if not late else ["waiting.popleft"]),
                    "if right",
                    "found.append",
                ],
                **facts(nums, waiting, found),
            )
    return found


def some(values):
    *most, last = [f"`{value}`" for value in values]
    return f"{', '.join(most)} and {last}" if most else last


def arrives(nums, x, before, late, front):
    if late:
        return (
            f"`{x}` comes in and waits at the back. The front, `{front}`, is now outside the "
            "window: its time is over, so it leaves."
        )
    if before == 0:
        return f"`{x}` comes in and waits. What waits is marked. The window is not full yet."
    return (
        f"`{x}` comes in. It is smaller than `{front}`, but it will stay longer, so it waits behind: "
        "its turn may come."
    )


def answers(nums, x, waiting, late, out):
    front = nums[waiting[0]]
    if late:
        return f"The front is now `{front}`, the largest of this window."
    if len(waiting) == 1:
        return f"`{x}` waits alone, so it is the largest of this window."
    if out:
        return f"`{x}` waits behind `{front}`. The front, in green, is the largest of this window."
    return f"`{x}` comes in and waits at the back. The front, `{front}`, is still the largest."


def draw(nums, k, right, waiting, full=False):
    """Those that wait are marked; the front one as the answer once the window is full."""
    return array(
        nums,
        (max(0, right - k + 1), right),
        now=right,
        open=list(waiting),
        done=waiting[0] if full else None,
    )


def facts(nums, waiting, found):
    return {
        "waiting": " ".join(str(nums[i]) for i in waiting) or "none",
        "largest": " ".join(map(str, found)) or "none",
    }


nums, k = [6, 2, 4, 3, 5, 1], 3
found = play(largest, nums, k)
assert found == [max(nums[i : i + k]) for i in range(len(nums) - k + 1)]
show(
    f"The answers are {', '.join(map(str, found[:-1]))} and {found[-1]}. Only the green numbers were ever "
    "the largest. Each number joined the line once and left it at most once, which is what makes this fast.",
    array(nums, done=[i for i, x in enumerate(nums) if x in found]),
    largest=" ".join(map(str, found)),
)

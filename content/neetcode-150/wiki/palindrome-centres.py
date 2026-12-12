"""The array: a palindrome grows from its centre."""

from visuals import array, play, show


def longest(s):
    best = ""
    for centre in range(2 * len(s) - 1):
        left = centre // 2
        right = left + centre % 2
        start = ["for centre", "left = centre", "right = left"]  # hide
        while left >= 0 and right < len(s):
            if s[left] != s[right]:
                break
            more = right - left + 1 > len(best)  # hide
            if right - left + 1 > len(best):
                best = s[left:right + 1]
            if right > left:  # hide
                longest.window = (left, right) if more else longest.window  # hide
                show(
                    f"{same(s, left, right)} `{s[left : right + 1]}` is a palindrome of "
                    f"{right - left + 1} letters.",
                    array(s, (left, right), left=left, right=right),
                    at=[*start, "while left", "if s[left]", "best = s["],
                    best=best,
                )
                start = []  # hide
            left -= 1
            right += 1
        inside = left >= 0 and right < len(s)  # hide
        show(
            stopped(s, left, right),
            picture(s, left, right),
            at=[*start, "while left", *(["if s[left]", "break"] if inside else [])],
            best=best,
        )
    return best


def same(s, left, right):
    if right - left == 1:
        return f"The centre is between `{s[left]}` and `{s[right]}`, and they are the same."
    return f"Go one step out on each side: `{s[left]}` and `{s[right]}` are the same."


def stopped(s, left, right):
    inside = right - left - 1
    edge = left < 0 or right >= len(s)
    if inside == 0:
        return f"The centre is between `{s[left]}` and `{s[right]}`, and they are different. Stop."
    start = f"The centre is `{s[left + 1]}`, a palindrome of 1 letter. " if inside == 1 else ""
    if edge:
        return f"{start}On one side there is no next letter, so it can't grow. Stop."
    return f"{start}The letters around it, `{s[left]}` and `{s[right]}`, are different. Stop."


def picture(s, left, right):
    """The window is broken where its two ends differ."""
    if left < 0 or right >= len(s):
        return array(s, (left + 1, right - 1))
    return array(s, (left, right), True, left=left, right=right, bad=[left, right])


s = "abbac"
best = play(longest, s)
left, right = longest.window
assert best == s[left : right + 1] == best[::-1]
show(
    f"The longest is `{best}`, in green. Its centre is between two letters: trying only the letters "
    "themselves as centres would have missed it.",
    array(s, done=range(left, right + 1)),
    best=best,
)

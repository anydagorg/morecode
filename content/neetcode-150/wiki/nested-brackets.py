"""The array with a stack: each closing bracket must fit the one opened last."""

from visuals import array, play, show

closed, waits = [], []


def balanced(text):
    opener = {")": "(", "]": "[", "}": "{"}
    stack = []
    show(
        "Is every bracket closed by its own kind, the last one opened first? Nothing is open yet.",
        array(text),
        stack="empty",
    )
    for c in text:
        i = len(closed) + len(waits)  # hide
        if c not in opener:
            stack.append(c)
            waits.append(i)  # hide
            show(
                f"`{c}` opens. It waits on the stack, in blue, until it is closed.",
                draw(text),
                **facts(stack),
            )
        elif stack and stack[-1] == opener[c]:
            show(
                f"`{c}` can only close the bracket opened last, the top of the stack. That is `{stack[-1]}`, so "
                "they fit.",
                draw(text, now=[waits[-1], i]),
                at=["for c", "elif stack"],
                **facts(stack),
            )
            stack.pop()
            closed.extend([waits.pop(), i])  # hide
            show(
                f"Take it off. This pair is finished, in green. "
                f"{'Nothing is open now.' if not stack else f'The top is now `{stack[-1]}`.'}",
                draw(text),
                at=["stack.pop()"],
                **facts(stack),
            )
        else:
            show(
                f"`{c}` needs `{opener[c]}` on top, but the top is `{stack[-1]}`. It was opened later and is not "
                "closed yet, so the two pairs would cross.",
                draw(text, bad=[waits[-1], i]),
                at="return False",
                **facts(stack),
            )
            return False
    return not stack


def draw(text, **marks):
    return array(text, open=list(waits), done=list(closed), **marks)


def facts(stack):
    return {"stack": " ".join(stack) or "empty"}


text = "{()[(])}"
answer = play(balanced, text)
assert answer is False
assert all(text.count(pair[0]) == text.count(pair[1]) for pair in ("()", "[]", "{}"))
show(
    "Not balanced: the two red brackets belong to different pairs. Counting would miss it, as each kind "
    "is opened and closed equally often.",
    draw(text, bad=[waits[-1], len(closed) + len(waits)]),
)

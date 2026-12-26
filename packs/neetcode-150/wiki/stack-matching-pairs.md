+++
title = "Matching pairs"
topics = ["Stack"]
order = 1
problems = ["valid-parentheses", "generate-parentheses"]
+++

Something that opens has to wait until it is closed, and what opened last must close first. So keep
what is open on a stack.

![Checking a text in which two pairs of brackets cross](visuals/nested-brackets.json)

## Why only the top can close

![Closing the last open bracket, beside closing an earlier one with another still open inside](visuals/stack-last-one-closes.json)

A pair can't close around something that is still open. So you only ever look at the top. Each
bracket goes on once and comes off once: **O(n) time and space**.

## Use it when

- Things lie inside each other: brackets, tags, folders in a path, calls in a program.
- Something is undone in the reverse order: the last step first.
- You need every correct way to open and close, not only a check of one.

> **More detail.**
>
> With only **one** kind of bracket, all that waits is the same, so a number is enough: add 1 when one
> opens, take away 1 when one closes. It must never go below 0, and must end at 0.

## Template

`closers` says where each bracket closes, which you need to take a text apart. `all_balanced`
builds every correct text by the same rule.

```python
def closers(text: str) -> dict[int, int] | None:
    """The place where each opening bracket is closed, or None if they do not match."""
    opener = {")": "(", "]": "[", "}": "{"}
    closed_at = {}
    waiting = []  # the places of the open brackets
    for i, c in enumerate(text):
        if c in opener.values():
            waiting.append(i)
        elif c in opener:
            if not waiting or text[waiting[-1]] != opener[c]:
                return None
            closed_at[waiting.pop()] = i
    return None if waiting else closed_at  # what still waits is never closed


def all_balanced(n: int) -> list[str]:
    """Every balanced text of `n` pairs of round brackets."""
    found = []

    def add(text: str, opened: int, closed: int):
        if closed == n:
            found.append(text)
            return
        if opened < n:
            add(text + "(", opened + 1, closed)
        if closed < opened:  # something is open
            add(text + ")", opened, closed + 1)

    add("", 0, 0)
    return found
```

The text of the animation, and the same without the pair that crosses:

```python example
closers("{()[(])}")  # None
closers("{()[]}")  # {1: 2, 3: 4, 0: 5}: the outer pair closes last
```

> **More detail.**
>
> `all_balanced` never builds a wrong text and throws it away. Each bracket it adds keeps the text
> correct so far, so every path ends in an answer. Trying choices like this is
> [backtracking](wiki:backtracking).
>
> It takes as long as its answer is large, and that grows quickly: 5 pairs give 42 texts, 10 pairs give
> 16,796.

## Common mistakes

![Two pairs that cross, seen by a count of each kind and by a look at the top](visuals/stack-only-counting.json)

- Looking at the top of an empty stack, when the text starts with `)`.
- Saying yes at the end without looking at the stack. `((` breaks no rule until the text is over.

> **More detail.**
>
> The text in the animation has as many of each kind opened as closed, and is wrong all the same.

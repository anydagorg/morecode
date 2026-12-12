"""The array as its own stack: an operator takes the last two numbers and leaves one."""

from visuals import array, play, show

cells, waits = [], []


def evaluate(tokens):
    stack = []
    cells.extend(tokens)  # hide
    show(
        "Here an operator comes after its two numbers. A number waits on the stack until an operator needs it.",
        array(cells),
        stack="empty",
    )
    for token in tokens:
        i = evaluate.at = getattr(evaluate, "at", -1) + 1  # hide
        if token not in "+-*/":
            stack.append(int(token))
            waits.append(i)  # hide
            show(
                f"`{token}` is a number, so it waits, in blue.",
                array(cells, open=list(waits), now=i),
                at=["for token", "if token", "stack.append(int"],
                **facts(stack),
            )
            continue
        b = stack.pop()
        a = stack.pop()
        pair = [waits.pop(), waits.pop()]  # hide
        order = (
            " The top is the second number, so this is not " + f"{b} {token} {a}."
            if token in "-/"
            else ""
        )  # hide
        show(
            f"`{token}` takes two numbers off the stack: first `{b}`, then `{a}`. It works out {a} {sign(token)} {text(b)}."
            f"{order}",
            array(cells, open=list(waits), now=[*pair, i]),
            at=["b = stack", "a = stack"],
            **facts(stack),
        )
        stack.append(apply(token, a, b))
        for used in pair:  # hide
            cells[used] = ""  # hide
        cells[i] = stack[-1]  # hide
        waits.append(i)  # hide
        assert [
            cells[w] if isinstance(cells[w], int) else int(cells[w]) for w in waits
        ] == stack  # hide
        cut = ""  # hide
        if token == "/" and a % b:  # hide
            cut = f" {abs(a)} / {abs(b)} is {abs(a) / abs(b)}, and what comes after the point is dropped, towards 0."  # hide
        show(
            f"The result, `{stack[-1]}`, goes on the stack in their place.{cut}",
            array(cells, open=list(waits)),
            at=["stack.append(apply"],
            **facts(stack),
        )
    return stack.pop()


def apply(token, a, b):
    if token == "+":
        return a + b
    if token == "-":
        return a - b
    if token == "*":
        return a * b
    return int(a / b)


def sign(token):
    return {"*": "×", "/": "/"}.get(token, token)


def text(b):
    return f"({b})" if b < 0 else str(b)


def facts(stack):
    return {"stack": " ".join(map(str, stack)) or "empty"}


answer = play(evaluate, "6 1 8 - 2 / *".split())
assert answer == 6 * int((1 - 8) / 2) == -18
show(
    f"One number is left, {answer}, in green: the value of 6 × ((1 - 8) / 2). The order of the tokens "
    "says it all, so no brackets are needed.",
    array(cells, done=waits[-1]),
)

"""The table of one row: a power made of squares."""

from visuals import play, row, show


def power(base, exponent):
    square, result = base, 1
    squares, taken, whole = [square], [], exponent  # hide
    show(
        f"{base} to the power {exponent}. As {exponent} = 8 + 2 + 1, it is enough to multiply the powers 8, 2 and 1. "
        "Squaring gives them: each one is twice as high as the one before.",
        draw(squares, taken, now=0),
        **facts(exponent, result),
    )
    while exponent:
        i = len(squares) - 1  # hide
        odd = exponent % 2 == 1  # hide
        before = result  # hide
        if exponent % 2 == 1:
            result *= square
            taken.append(i)  # hide
        show(
            f"{exponent} is odd, so power {2**i} is needed: {before} × {square} = {result}."
            if odd
            else f"{exponent} is even, so power {2**i} is not needed. The result stays {result}.",
            draw(squares, taken, now=None if odd else i),
            at=["while", "if exponent", *(["result *="] if odd else [])],
            **facts(exponent, result),
        )
        square *= square
        exponent //= 2
        if exponent:  # hide
            squares.append(square)  # hide
            show(
                f"Square: {squares[-2]} × {squares[-2]} = {square}. Halve what is left of the exponent, rounded down: "
                f"{exponent}.",
                draw(squares, taken, now=i + 1, arrows=[(i, i + 1, "squared", "now")]),
                at=["square *=", "exponent //="],
                **facts(exponent, result),
            )
    assert sum(2**i for i in taken) == whole  # hide
    power.state = squares, taken  # hide
    return result


def draw(squares, taken, **state):
    cells = squares + [None] * (4 - len(squares))
    return row(cells, "value", "power", names=[1, 2, 4, 8], done=taken, **state)


def facts(exponent, result):
    return {"exponent left": exponent, "result": result}


base, exponent = 3, 11
answer = play(power, base, exponent)
assert answer == 3**11 == 3 * 9 * 6561
squares, taken = power.state
show(
    f"{answer}, from the green powers: {' × '.join(str(squares[i]) for i in taken)}. An exponent of a million takes only "
    "20 rounds like these, not a million.",
    draw(squares, taken),
    result=answer,
)
assert (10**6).bit_length() == 20

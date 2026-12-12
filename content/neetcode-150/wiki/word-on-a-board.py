"""The table: a word is spelled square by square, and a square is given back on the way out."""

from visuals import play, show, table

letters = ["lex", "ser", "ont"]
word = "eels"
tried = []


def sides(board, r, c):
    """The squares above, below, to the left and to the right."""
    for nr, nc in ((r - 1, c), (r + 1, c), (r, c - 1), (r, c + 1)):
        if 0 <= nr < len(board) and 0 <= nc < len(board[0]):
            yield nr, nc


def exists(board, word):
    path = []  # hide
    show(
        f"Can `{word}` be spelled by going from square to square, using each square once?",
        draw(path),
        at="def exists",
        spelled="nothing",
    )

    def explore(r, c, i):
        if board[r][c] != word[i]:
            return False
        path.append((r, c))  # hide
        if i == len(word) - 1:
            exists.path = path.copy()  # hide
            show(
                f"`{word[i]}` is there, and it is the last letter. The word is complete.",
                draw(path),
                at=["if i ==", "# complete"],
                spelled=word,
            )
            return True  # complete
        show(
            f"{begins(path, i)} Mark the square as in use, and look for `{word[i + 1]}` beside it.",
            draw(path),
            at=["if board[r][c]", 'board[r][c] = "#"', "for nr, nc"],
            spelled=word[: i + 1],
        )
        board[r][c] = "#"  # in use
        for nr, nc in sides(board, r, c):
            if explore(nr, nc, i + 1):
                return True
        board[r][c] = word[i]  # free again
        show(
            f"{fails(path, word[i + 1])} Dead end, in red: give the square back and turn round.",
            draw(path, dead=True),
            at=["board[r][c] = word", "return False  # dead"],
            spelled=word[: i + 1],
        )
        path.pop()  # hide
        return False  # dead end

    for r in range(len(board)):
        for c in range(len(board[0])):
            if explore(r, c, 0):
                return True
    return False


def begins(path, i):
    tried.append(path[-1])
    if i == 0:
        if len(tried) == 1:
            return "The first square with an `e`."
        return "Start again from the other `e`."
    if path[-1] in tried[:-1]:
        return f"This `{word[i]}` was used a moment ago, but it was given back."
    return f"Here is {article(word[i])} `{word[i]}`."


def fails(path, wanted):
    """Why no square beside the last one of `path` helps."""
    beside = [at for at in sides(letters, *path[-1]) if at not in path[:-1]]
    if not any(letters[r][c] == wanted for r, c in beside):
        return f"No free square beside it has {article(wanted)} `{wanted}`."
    assert all(at in tried for at in beside if letters[at[0]][at[1]] == wanted)
    return f"The only `{wanted}` beside it has just failed."


def article(letter):
    return "an" if letter in "aeilos" else "a"


def draw(path, dead=False):
    return table(
        [list(line) for line in letters],
        rows=range(3),
        cols=range(3),
        open=path,
        now=None if dead else path[-1:],
        bad=path[-1:] if dead else None,
    )


assert play(exists, [list(line) for line in letters], word) is True
path = exists.path
assert "".join(letters[r][c] for r, c in path) == word and len(set(path)) == len(word)
show(
    f"`{word}`, in green. It goes through the `e` of the first try. Had that square stayed marked, the "
    "word would have been missed.",
    table([list(line) for line in letters], rows=range(3), cols=range(3), done=path),
    spelled=word,
)

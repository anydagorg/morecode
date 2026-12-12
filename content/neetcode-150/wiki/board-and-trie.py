"""The table: a walk over a board of letters, where a trie says which letters may come next."""

from visuals import play, show, table

words = ["cat", "car", "cow", "cod", "rat"]
letters = ["car", "ote", "wsn"]
skipped = []


def sides(board, r, c):
    """The squares above, below, to the left and to the right."""
    for nr, nc in ((r - 1, c), (r + 1, c), (r, c - 1), (r, c + 1)):
        if 0 <= nr < len(board) and 0 <= nc < len(board[0]):
            yield nr, nc


def build(words):
    root = {}
    for word in words:
        node = root
        for letter in word:
            node = node.setdefault(letter, {})
        node["$"] = word
    return root


def find_words(board, root):
    found = []
    show(
        f"The words are {some(words)}, all in one trie. Only `c` and `r` begin a word.",
        draw([]),
        at="def find_words",
        **facts("", root, found),
    )
    path = []  # hide

    def explore(r, c, node):
        letter = board[r][c]
        if letter not in node:
            if not path:  # hide
                skipped.append(letter)  # hide
            return
        node = node[letter]
        path.append((r, c))  # hide
        word = node.pop("$", None)
        if word:
            found.append(word)
        more = any(key != "$" for key in node)  # hide
        show(
            enters(path, word, more, found),
            draw(path, word),
            at=["node = node[letter]", "found.append" if word else "word ="],
            **facts(spelled(path), node, found),
        )
        board[r][c] = "#"  # in use
        for nr, nc in sides(board, r, c):
            explore(nr, nc, node)
        board[r][c] = letter  # free again
        path.pop()  # hide
        if len(path) == 1 and path[0] == (0, 0) and letter == "o":  # hide
            show(
                "No square around `o` is a `d`, and `t` can't follow `co`. So go back to `c`. The "
                "`o` is free again.",
                draw(path),
                at="= letter",
                **facts(spelled(path), root["c"], found),
            )
        if not path and letter == "c":  # hide
            show(
                "Every way on from this `c` has been tried. One walk found three words, because they "
                "share their beginning.",
                draw(path),
                at="= letter",
                **facts("", root, found),
            )

    for r in range(len(board)):
        for c in range(len(board[0])):
            explore(r, c, root)
    return found


def enters(path, word, more, found):
    spelling = spelled(path)
    if word:
        again = (
            " The `a` and the `t` were used before, but they were given back."
            if word == "rat"
            else ""
        )
        return f"`{word}` is a word, in green. Nothing follows it in the trie, so turn back.{again}"
    if len(path) == 1:
        first = "" if spelling == "c" else "No word begins with `a`, so that square is done at once. "
        return f"{first}Start from `{spelling}`. The trie says which letters may follow."
    return f"`{spelling[-1]}` may follow, so go on to it. Some word begins with `{spelling}`."


def spelled(path):
    return "".join(letters[r][c] for r, c in path)


def some(words):
    *most, last = [f"`{word}`" for word in words]
    return f"{', '.join(most)} and {last}"


def draw(path, word=None):
    return table(
        [list(line) for line in letters],
        rows=range(3),
        cols=range(3),
        open=path,
        now=path[-1:],
        done=path if word else None,
    )


def facts(path, node, found):
    return {
        "path": path or "empty",
        "may follow": " ".join(key for key in node if key != "$") or "nothing",
        "found": " ".join(found) or "none",
    }


found = play(find_words, [list(line) for line in letters], build(words))
assert found == ["cow", "cat", "car", "rat"]
assert skipped == ["a", "o", "t", "e", "w", "s", "n"]
show(
    "No word begins with any of the other letters, so those squares cost one look each. Four words are "
    "found, and `cod` is not on the board.",
    draw([]),
    at="return found",
    found=" ".join(found),
)

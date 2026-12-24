"""A still drawing: what each of the two techniques is asked, about the same three words."""

from visuals import array, column, still, table

words, asked = ["cat", "car", "cow"], "ca"
board = ["car", "ote", "wsn"]
path = [(0, 0), (0, 1), (1, 1)]
assert [word for word in words if word.startswith(asked)] == ["cat", "car"]
assert "".join(board[r][c] for r, c in path) == "cat"

still(
    "Find the picture that looks like your question.",
    column(
        *(
            array(word, open=range(len(asked)) if word.startswith(asked) else None)
            for word in words
        ),
        title="Insert and search",
        note=f"Does any word begin with `{asked}`?",
    ),
    column(
        table([list(line) for line in board], rows=range(3), cols=range(3), done=path),
        title="Search a board",
        note="Which words hide in this grid?",
    ),
)

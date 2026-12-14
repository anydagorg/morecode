+++
title = "Search on a board"
topics = ["Backtracking"]
order = 3
problems = ["word-search", "n-queens"]
+++

Walk from square to square and mark those you are using. At a dead end, take the mark away as you
step back, because another path may need that square.

![Spelling eels on a board of nine letters](visuals/word-on-a-board.json)

The mark says "on **this** path", not "seen before". That is the difference to a
[flood fill](wiki:grids-and-flood-fill), which never comes back to a square and so never takes a mark
away.

## The example in code

```python example
def spells(board: list[list[str]], word: str) -> bool:
    """Whether some path from square to square spells `word`."""
    rows, cols = len(board), len(board[0])

    def explore(r: int, c: int, i: int) -> bool:
        if i == len(word):
            return True
        if not (0 <= r < rows and 0 <= c < cols):
            return False
        if board[r][c] != word[i]:
            return False
        board[r][c] = "#"  # in use
        sides = ((r - 1, c), (r + 1, c), (r, c - 1), (r, c + 1))
        found = any(explore(nr, nc, i + 1) for nr, nc in sides)
        board[r][c] = word[i]  # free again
        return found

    squares = [(r, c) for r in range(rows) for c in range(cols)]
    return any(explore(r, c, 0) for r, c in squares)


board = [list("lex"), list("ser"), list("ont")]
spells(board, "eels")  # True
```

## Use it when

- A path on a grid may not cross itself, and it matters which way it went.
- Pieces are placed on a board, and each one rules out squares for the others.

If the question is only which squares can be reached, use a
[flood fill](wiki:grids-and-flood-fill). If **many** words are searched for, put them in a
[trie](wiki:tries-search-a-board).

## Pieces that attack each other

Queens must not share a row, a column or a diagonal. Put one in each row, so the rows take care of
themselves. For the rest, don't look along the lines: give each line a number and keep a set of those
that are taken.

![The numbers of the two diagonals of a queen](visuals/queen-diagonals.json)

## Template

The other kind of board: one queen in each row.

```python
def queens(n: int):
    """Every way to place n queens, as the column of the queen in each row."""
    chosen = []
    cols, rising, falling = set(), set(), set()

    def explore(r: int):
        if r == n:
            yield chosen.copy()
            return
        for c in range(n):
            if c in cols or r + c in rising or r - c in falling:
                continue
            chosen.append(c)
            cols.add(c)
            rising.add(r + c)
            falling.add(r - c)
            yield from explore(r + 1)
            chosen.pop()  # undo all four
            cols.remove(c)
            rising.remove(r + c)
            falling.remove(r - c)

    yield from explore(0)
```

The first way to place four queens:

```python example
next(queens(4))  # [1, 3, 0, 2]: one column for each row
```

It gives one answer at a time, so `next(queens(8))` stops at the first.

## Cost

A word of L letters on a board: **O(squares × 3ᴸ) time**, as each step has three ways on besides the
one it came from. Queens: at most n! ways, as each row has a column fewer to choose from, and in fact
far less. Space is O(L) or O(n) for the path.

## Common mistakes

- Not giving a square back. In the animation, the word is then never found.
- Giving it back too early, before all its neighbours have been tried.
- A `return` between the mark and the undo. It is fine when the search is over, but not on a path that
  failed.
- Comparing the letter after marking the square. The mark has taken its place.

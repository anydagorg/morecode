+++
title = "Search a board"
topics = ["Tries", "Backtracking"]
order = 2
problems = ["word-search-ii"]
+++

To find many words in a grid of letters, put them all in one trie and walk the grid once. At each
square the trie says which letters may come next.

![Looking for five words on a board of nine letters](visuals/board-and-trie.json)

## Why one walk is enough

![Two words walked one by one, and both in one walk with a trie](visuals/tries-one-walk.json)

One walk looks for every word together. As soon as no word begins with the letters on the path, the
node has no such child, and the walk turns back. For words of at most L letters, that is
**O(squares × 3ᴸ) time** in the worst case.

> **More detail.**
>
> From each square the walk goes at most as deep as the longest word, L letters. After the first
> step there are three ways on, as the fourth is the way back.
>
> The trie cuts most of that. The number of words is not in it: their letters only count for
> building the trie, and for its space.

## Use it when

- **Many** words are searched for in one grid.
- A text is built letter by letter, and you want to stop as soon as no word can follow.
- The words may begin alike, so that a walk for each would go the same way again.

> **More detail.**
>
> For a single word you don't need a trie: the word itself says which letter comes next. See
> [Search on a board](wiki:backtracking-search-on-a-board), where the walk and the way back are
> explained.

## Template

The animation starts with the trie made. This is all of it, and it also cuts off the branches that
are used up, so the walk gets faster as words are found.

```python
def build(words: list[str]) -> dict:
    root: dict = {}
    for word in words:
        node = root
        for letter in word:
            node = node.setdefault(letter, {})
        node["$"] = word  # the word itself, so nobody has to spell it
    return root


def words_on(board: list[list[str]], words: list[str]) -> list[str]:
    rows, cols = len(board), len(board[0])
    root, found = build(words), []

    def explore(r: int, c: int, parent: dict) -> None:
        if not (0 <= r < rows and 0 <= c < cols):
            return
        letter = board[r][c]
        if letter not in parent:
            return
        node = parent[letter]
        if "$" in node:
            found.append(node.pop("$"))  # so that it is found only once
        board[r][c] = "#"  # in use
        for nr, nc in ((r - 1, c), (r + 1, c), (r, c - 1), (r, c + 1)):
            explore(nr, nc, node)
        board[r][c] = letter  # free again
        if not node:
            del parent[letter]  # no word is left below

    for r in range(rows):
        for c in range(cols):
            explore(r, c, root)
    return found
```

The board and the words of the animation:

```python example
board = [list("car"), list("ote"), list("wsn")]
words_on(board, ["cat", "car", "cow", "cod", "rat"])
# ["cow", "cat", "car", "rat"]
```

## Common mistakes

![A walk that turns back at car, and one that goes on to card](visuals/tries-stop-at-a-word.json)

- Searching the whole board again for each word. That is what the trie saves.
- Reporting a word twice when it can be spelled in two ways. Take its mark out when you find it.
- Not giving a square back. In the animation, `rat` needs two squares that `cat` used.

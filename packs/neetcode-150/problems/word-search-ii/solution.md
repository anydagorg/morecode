## One search per word

For each word, try every cell as the first letter and follow neighbours that match the next one,
marking the cells on the current path so they are not reused. This is correct, but it walks the
grid again for every word, even for words that share a long beginning.

- Time: O(w · m · n · 3^L) for `w` words of length up to `L`
- Space: O(L)

## Trie and backtracking

Insert all words into a trie and walk the grid and the trie together: a path is only extended while
it is the beginning of some word. When the walk reaches a node where a word ends, record it and
delete the mark. A node with no marks and no children left is cut from the trie, so found words
stop costing time.

```python
class Solution:
    def findWords(self, board: list[list[str]], words: list[str]) -> list[str]:
        root: dict = {}
        for word in words:
            node = root
            for letter in word:
                node = node.setdefault(letter, {})
            node["$"] = word

        rows, cols = len(board), len(board[0])
        found: list[str] = []

        def explore(r: int, c: int, parent: dict) -> None:
            letter = board[r][c]
            node = parent.get(letter)
            if node is None:
                return
            if "$" in node:
                found.append(node.pop("$"))
            board[r][c] = "#"
            for x, y in ((r - 1, c), (r + 1, c), (r, c - 1), (r, c + 1)):
                if 0 <= x < rows and 0 <= y < cols:
                    explore(x, y, node)
            board[r][c] = letter
            if not node:
                del parent[letter]

        for r in range(rows):
            for c in range(cols):
                explore(r, c, root)
        return found
```

- Time: O(m · n · 3^L + s), where `s` is the total length of the words
- Space: O(s)

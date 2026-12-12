class Solution:
    def findWords(self, board: list[list[str]], words: list[str]) -> list[str]:
        root: dict = {}
        for word in words:
            node = root
            for letter in word:
                node = node.setdefault(letter, {})
            node["$"] = word  # a word ends here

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
            if r > 0:
                explore(r - 1, c, node)
            if r + 1 < rows:
                explore(r + 1, c, node)
            if c > 0:
                explore(r, c - 1, node)
            if c + 1 < cols:
                explore(r, c + 1, node)
            board[r][c] = letter
            if not node:  # nothing left to find below this prefix
                del parent[letter]

        for r in range(rows):
            for c in range(cols):
                explore(r, c, root)
        return found

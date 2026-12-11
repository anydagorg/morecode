## Words by Length

Only words of the searched word's length can match, so group them by length and compare the
candidates letter by letter.

```python
class WordDictionary:
    def __init__(self):
        self.by_length = defaultdict(set)

    def addWord(self, word: str) -> None:
        self.by_length[len(word)].add(word)

    def search(self, word: str) -> bool:
        words = self.by_length.get(len(word), ())
        if "." not in word:
            return word in words
        return any(all(a in (".", b) for a, b in zip(word, other)) for other in words)
```

- Time: O(1) to add; O(m · n) to search, for `m` words of length `n`
- Space: O(m · n)

## Trie with Depth First Search

Keep the words in a trie. A search walks it letter by letter and, at a dot, tries every child. With
at most two dots, only a few branches are ever explored.

```python
class WordDictionary:
    def __init__(self):
        self.root = {}

    def addWord(self, word: str) -> None:
        node = self.root
        for letter in word:
            node = node.setdefault(letter, {})
        node["$"] = True

    def search(self, word: str) -> bool:
        def match(node, i):
            for i in range(i, len(word)):
                if word[i] == ".":
                    return any(
                        match(child, i + 1) for letter, child in node.items() if letter != "$"
                    )
                node = node.get(word[i])
                if node is None:
                    return False
            return "$" in node

        return match(self.root, 0)
```

- Time: O(n) to add; O(n) to search without dots, and O(26² · n) with two
- Space: O(t), where `t` is the number of nodes

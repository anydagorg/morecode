## Nodes with a Dictionary

Each node keeps a dictionary from a letter to the child node, and a flag saying that a word ends
there. All three methods walk down from the root, one letter at a time; `insert` creates the nodes
that are missing.

```python
class TrieNode:
    def __init__(self):
        self.children = {}
        self.is_word = False


class Trie:
    def __init__(self):
        self.root = TrieNode()

    def insert(self, word: str) -> None:
        node = self.root
        for letter in word:
            if letter not in node.children:
                node.children[letter] = TrieNode()
            node = node.children[letter]
        node.is_word = True

    def search(self, word: str) -> bool:
        node = self._walk(word)
        return node is not None and node.is_word

    def startsWith(self, prefix: str) -> bool:
        return self._walk(prefix) is not None

    def _walk(self, text: str) -> "TrieNode | None":
        node = self.root
        for letter in text:
            node = node.children.get(letter)
            if node is None:
                return None
        return node
```

- Time: O(n) per call, where `n` is the length of the word
- Space: O(t), where `t` is the number of nodes

## Nested Dictionaries

A node can be just a dictionary, with a key that no letter can be, such as `"$"`, to mark the end of
a word.

```python
class Trie:
    def __init__(self):
        self.root = {}

    def insert(self, word: str) -> None:
        node = self.root
        for letter in word:
            node = node.setdefault(letter, {})
        node["$"] = True

    def search(self, word: str) -> bool:
        node = self._walk(word)
        return node is not None and "$" in node

    def startsWith(self, prefix: str) -> bool:
        return self._walk(prefix) is not None

    def _walk(self, text: str) -> "dict | None":
        node = self.root
        for letter in text:
            node = node.get(letter)
            if node is None:
                return None
        return node
```

- Time: O(n) per call
- Space: O(t)

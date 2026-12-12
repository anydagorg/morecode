+++
title = "Tries"
topics = ["Tries"]
overview = "Words share their beginning"
problems = [
  "implement-trie-prefix-tree",
  "design-add-and-search-words-data-structure",
  "word-search-ii",
]
+++

A tree of letters: each path from the root spells a prefix, and words that share a beginning share
nodes. A nested `dict` is enough.

## Signals

- Many words are searched for at once.
- The question is about **prefixes**: autocomplete, "does any word start with this?".
- You build a candidate letter by letter and want to stop as soon as no word can follow.
- A search has wildcards that may match any letter.

If you only ask whether whole words exist, a `set` is simpler.

## Template

```python
END = "$"  # marks the end of a word; pick a key that no letter can be


def build(words: list[str]) -> dict:
    root: dict = {}
    for word in words:
        node = root
        for letter in word:
            node = node.setdefault(letter, {})
        node[END] = True
    return root


def walk(root: dict, text: str) -> dict | None:
    node = root
    for letter in text:
        if letter not in node:
            return None
        node = node[letter]
    return node


def has_word(root: dict, word: str) -> bool:
    node = walk(root, word)
    return node is not None and END in node


def has_prefix(root: dict, prefix: str) -> bool:
    return walk(root, prefix) is not None
```

## Cost

Inserting or finding a word of length L is **O(L)**, however many words there are. Space is at most
the total number of letters.

## Common mistakes

- No end marker, so every prefix looks like a word.
- Restarting from the root for each extra letter during a search: carry the node along.
- Reporting a word once per way of spelling it: remove its marker when you find it.
- Keeping dead branches. Deleting a node with nothing left below it prunes the rest of the search.

Searching a grid with a trie is [backtracking](wiki:backtracking) where the trie says when to stop.

+++
title = "Insert and search"
topics = ["Tries"]
order = 1
problems = ["implement-trie-prefix-tree", "design-add-and-search-words-data-structure"]
+++

To add a word, walk down from the root, letter by letter, and make only the nodes that are missing.
To find one, walk down in the same way and make nothing.

![Putting car, card, cat and do into a trie](visuals/trie-insert.json)

## Why more words don't slow it down

![The letters looked at in a list of words, and on one path of a trie](visuals/tries-one-path.json)

You only see the letters of the word you look for. Adding or finding a word of length L takes
**O(L) time**, however many words there are. Space is at most one node for each letter that was added.

## Use it when

- The question is about **prefixes**: completing what is typed, or "does any word start with this?"
- Many words are asked about, one letter at a time.
- A letter of the search may be any letter.

> **More detail.**
>
> If you only look up whole words, use a `set`. To look for the words in a grid, see
> [Search a board](wiki:tries-search-a-board).

## When a letter may be anything

The path can then split. Keep **all** the nodes you may be at, not one, and move them down together.

![Looking for c.t among four words](visuals/trie-any-letter.json)

> **More detail.**
>
> The O(L) is for a search without dots. A dot follows every child, so a search with dots may have
> to look at the whole trie.

## Template

```python
END = "$"  # marks the end of a word; no letter is equal to it


def insert(root: dict, word: str) -> None:
    node = root
    for letter in word:
        node = node.setdefault(letter, {})  # the next node, made if missing
    node[END] = True


def below(node: dict, letter: str) -> list[dict]:
    """The nodes that `letter` leads to from `node`; a dot leads to all."""
    if letter == ".":
        return [child for key, child in node.items() if key != END]
    return [node[letter]] if letter in node else []


def find(root: dict, text: str) -> list[dict]:
    """The nodes at the end of each path that spells `text`."""
    nodes = [root]
    for letter in text:
        nodes = [child for node in nodes for child in below(node, letter)]
    return nodes
```

A prefix is there when `find` gives any node. A word is there when one of those nodes has the mark:

```python example
def is_word(root: dict, text: str) -> bool:
    return any(END in node for node in find(root, text))


root = {}
for word in ["car", "card", "cat", "do"]:
    insert(root, word)

len(find(root, "ca"))  # 1: a prefix
is_word(root, "ca")  # False
is_word(root, "c.t")  # True: cat
```

## Common mistakes

![A prefix that passes for a word, and one that does not because the ends are marked](visuals/tries-no-end-mark.json)

- Saying yes at the last letter because a node is there. In the animation, `ca` has a node.
- Going down into the mark as if it were a letter. `below` leaves it out when the letter is a dot.
- Starting from the root again for each new letter. Keep the node you are at.

> **More detail.**
>
> The mark at the end is what tells a word from a prefix. Without it, `ca` would look like a word as
> soon as `cat` is in.

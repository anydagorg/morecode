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

A trie is a tree of letters. Each path from the root spells the beginning of a word, and words that
begin alike share that part of the path.

![Four words as a list and as a trie, with the letters that the trie writes only once](visuals/shared-letters.json)

## What does your problem ask?

- Whether a word, or any word with some beginning, is in a collection, also when a letter may be
  anything: [Insert and search](wiki:tries-insert-and-search)
- Which of many words are hidden in a grid of letters:
  [Search a board](wiki:tries-search-a-board)

A beginning of a word is called a **prefix**: `c`, `ca` and `cat` are the prefixes of `cat`.

## Why it is fast

You go down one letter at a time. Each step leaves out every word that begins differently, without
looking at any of them. So finding a word of length L takes **O(L) time**, whether the trie holds
ten words or a million.

It also remembers where you are. When you build a text letter by letter, one step down tells you
whether any word can still follow. With a plain list of words you would have to start again for
each letter.

## In the code

A nested `dict` is enough: each node is a dictionary from a letter to the next node. One extra key,
which can't be a letter, says that a word ends there. A class with two attributes works too, and is
only longer.

Here is the trie of the drawing, and the way down to `ca`:

```python example
trie = {
    "c": {"a": {"r": {"$": True, "d": {"$": True}}, "t": {"$": True}}},
    "d": {"o": {"g": {"$": True}}},
}
node = trie
for letter in "ca":
    node = node[letter]  # one step down

list(node)  # ["r", "t"]: what may come next
"$" in node  # False: no word ends here
"$" in node["r"]  # True: `car` is a word
```

Space is at most one node for each letter of all the words.

## When it does not help

If you only ask whether **whole** words are there, use a `set`: it is shorter, and just as fast. For
a single word and no prefixes, you don't need either.

A *trie*, or prefix tree, stores a set of words so that questions about their beginnings are quick
to answer: words that start the same way share the same path from the root.

Write the class `Trie`:

- `Trie()` creates an empty trie.
- `insert(word)` adds `word` to it.
- `search(word)` returns `True` when `word` itself has been inserted.
- `startsWith(prefix)` returns `True` when some inserted word begins with `prefix`.

## Examples

**Example 1**

```
Input: calls = [["insert", "river"], ["search", "river"], ["search", "riv"], ["startsWith", "riv"], ["insert", "riv"], ["search", "riv"]]
Output: [null, true, false, true, null, true]
```

Each call's result, in order; `null` for the calls that return nothing. `riv` is only the beginning
of a word until it is inserted itself.

**Example 2**

```
Input: calls = [["search", "a"], ["startsWith", "a"], ["insert", "a"], ["startsWith", "a"], ["startsWith", "ab"]]
Output: [false, false, null, true, false]
```

**Example 3**

```
Input: calls = [["insert", "cat"], ["insert", "car"], ["startsWith", "ca"], ["search", "cab"], ["search", "cars"]]
Output: [null, null, true, false, false]
```

## Constraints

- `1 <= len(word), len(prefix) <= 2000`
- Words and prefixes are made of lowercase English letters.
- At most `3 * 10^4` calls in total.

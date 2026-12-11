## Depth-first topological sort

Compare each word with the next one. Their first differing letters give an edge of a graph, "the
first letter comes before the second"; if there is no difference and the first word is longer, the
list cannot be sorted. A depth-first search then writes down each letter after all the letters that
must follow it, so reversing that list gives an order. Meeting a letter that is still on the search
path means the rules contradict each other.

```python
class Solution:
    def alienOrder(self, words: list[str]) -> str:
        follows: dict[str, set[str]] = {
            letter: set() for word in words for letter in word
        }
        for first, second in zip(words, words[1:]):
            for a, b in zip(first, second):
                if a != b:
                    follows[a].add(b)
                    break
            else:
                if len(first) > len(second):
                    return ""

        on_path: dict[str, bool] = {}
        order: list[str] = []

        def visit(letter: str) -> bool:
            if letter in on_path:
                return not on_path[letter]
            on_path[letter] = True
            if not all(visit(later) for later in follows[letter]):
                return False
            on_path[letter] = False
            order.append(letter)
            return True

        if not all(visit(letter) for letter in follows):
            return ""
        return "".join(reversed(order))
```

- Time: O(s), where `s` is the total length of the words
- Space: O(1), as the graph has at most 26 letters

## Kahn's algorithm

Build the same graph and count, for each letter, how many letters must come before it. Repeatedly
write down a letter with a count of zero and lower the counts of the letters after it. If some
letters are never freed, they are in a cycle.

```python
class Solution:
    def alienOrder(self, words: list[str]) -> str:
        follows: dict[str, list[str]] = {
            letter: [] for word in words for letter in word
        }
        waiting = dict.fromkeys(follows, 0)
        for first, second in zip(words, words[1:]):
            for a, b in zip(first, second):
                if a != b:
                    if b not in follows[a]:
                        follows[a].append(b)
                        waiting[b] += 1
                    break
            else:
                if len(first) > len(second):
                    return ""

        order = [letter for letter, count in waiting.items() if count == 0]
        for letter in order:  # the list grows while we walk it
            for later in follows[letter]:
                waiting[later] -= 1
                if waiting[later] == 0:
                    order.append(later)
        return "".join(order) if len(order) == len(follows) else ""
```

- Time: O(s)
- Space: O(1)

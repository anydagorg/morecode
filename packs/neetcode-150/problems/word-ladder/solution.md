## Comparing every pair

Link every two words that differ in exactly one letter, then run a breadth-first search from
`beginWord`. Building the links alone compares millions of pairs.

- Time: O(n² · m), for `n` words of length `m`
- Space: O(n²)

## Grouping by pattern

Replace one letter of a word with `*`: two words are neighbours exactly when they share such a
pattern. Index the words by their patterns once, and the search finds neighbours by looking them
up.

```python
from collections import defaultdict, deque


class Solution:
    def ladderLength(self, beginWord: str, endWord: str, wordList: list[str]) -> int:
        if endWord not in wordList:
            return 0
        groups: defaultdict[str, list[str]] = defaultdict(list)
        for word in wordList:
            for i in range(len(word)):
                groups[word[:i] + "*" + word[i + 1 :]].append(word)

        seen = {beginWord}
        queue = deque([(beginWord, 1)])
        while queue:
            word, length = queue.popleft()
            if word == endWord:
                return length
            for i in range(len(word)):
                for other in groups[word[:i] + "*" + word[i + 1 :]]:
                    if other not in seen:
                        seen.add(other)
                        queue.append((other, length + 1))
        return 0
```

- Time: O(n · m · (m + 26)): each of a word's `m` patterns costs O(m) to build and holds at most 26 words
- Space: O(n · m²)

## Trying every letter

No index is needed: change each position to each of the 26 letters and keep the results that are
still in the set of unvisited words.

```python
from string import ascii_lowercase


class Solution:
    def ladderLength(self, beginWord: str, endWord: str, wordList: list[str]) -> int:
        unvisited = set(wordList)
        if endWord not in unvisited:
            return 0
        unvisited.discard(beginWord)
        frontier = [beginWord]
        length = 1
        while frontier:
            length += 1
            following: list[str] = []
            for word in frontier:
                for i in range(len(word)):
                    head, tail = word[:i], word[i + 1 :]
                    for letter in ascii_lowercase:
                        candidate = head + letter + tail
                        if candidate not in unvisited:
                            continue
                        if candidate == endWord:
                            return length
                        unvisited.remove(candidate)
                        following.append(candidate)
            frontier = following
        return 0
```

- Time: O(26 · n · m²)
- Space: O(n · m)

Searching from both ends at once, always growing the smaller side, visits far fewer words in
practice.

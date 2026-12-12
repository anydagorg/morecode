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

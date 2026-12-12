from string import ascii_lowercase


class Solution:
    def ladderLength(self, beginWord: str, endWord: str, wordList: list[str]) -> int:
        words = set(wordList)

        def one_letter_away(word):
            for i in range(len(word)):
                for letter in ascii_lowercase:
                    other = word[:i] + letter + word[i + 1 :]
                    if other in words:
                        yield other

        steps = distances([beginWord], one_letter_away)
        return steps[endWord] + 1 if endWord in steps else 0

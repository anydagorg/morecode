from itertools import pairwise


class Solution:
    def alienOrder(self, words: list[str]) -> str:
        clues = []
        for first, then in pairwise(words):
            differ = [(a, b) for a, b in zip(first, then) if a != b]
            if differ:
                clues.append(differ[0])
            elif len(first) > len(then):
                return ""
        return "".join(in_order(set("".join(words)), clues))

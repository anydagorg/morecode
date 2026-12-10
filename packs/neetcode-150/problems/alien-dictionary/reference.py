import itertools


class Solution:
    def alienOrder(self, words: list[str]) -> str:
        # follows[a] holds the letters known to come after a.
        follows: dict[str, list[str]] = {
            letter: [] for word in words for letter in word
        }
        waiting = dict.fromkeys(follows, 0)
        for first, second in itertools.pairwise(words):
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

from collections import Counter


class Solution:
    def isNStraightHand(self, hand: list[int], groupSize: int) -> bool:
        if len(hand) % groupSize:
            return False
        count = Counter(hand)
        for x in sorted(hand):
            if count[x]:
                for y in range(x, x + groupSize):
                    if not count[y]:
                        return False
                    count[y] -= 1
        return True

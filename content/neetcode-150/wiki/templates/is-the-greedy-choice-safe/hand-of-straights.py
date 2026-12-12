class Solution:
    def isNStraightHand(self, hand: list[int], groupSize: int) -> bool:
        return can_group(hand, groupSize)

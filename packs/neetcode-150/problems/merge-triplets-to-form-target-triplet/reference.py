class Solution:
    def mergeTriplets(self, triplets: list[list[int]], target: list[int]) -> bool:
        x, y, z = target
        first = second = third = False
        for a, b, c in triplets:
            if a <= x and b <= y and c <= z:
                first = first or a == x
                second = second or b == y
                third = third or c == z
        return first and second and third

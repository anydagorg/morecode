from collections import Counter


class Solution:
    def topKFrequent(self, nums: list[int], k: int) -> list[int]:
        buckets: list[list[int]] = [[] for _ in range(len(nums) + 1)]
        for value, count in Counter(nums).items():
            buckets[count].append(value)
        top: list[int] = []
        for bucket in reversed(buckets):
            top.extend(bucket)
            if len(top) >= k:
                break
        return top

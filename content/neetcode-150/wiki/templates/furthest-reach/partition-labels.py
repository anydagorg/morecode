class Solution:
    def partitionLabels(self, s: str) -> list[int]:
        return block_sizes(s)

class Solution:
    def minWindow(self, s: str, t: str) -> str:
        wanted = Counter(t)
        best = shortest_valid(s, lambda window: window >= wanted)
        return s[best[0] : best[1] + 1] if best else ""

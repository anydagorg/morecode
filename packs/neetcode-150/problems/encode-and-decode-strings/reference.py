class Solution:
    def encode(self, strs: list[str]) -> str:
        return "".join(f"{len(s)}#{s}" for s in strs)

    def decode(self, s: str) -> list[str]:
        strs: list[str] = []
        i = 0
        while i < len(s):
            marker = s.index("#", i)
            end = marker + 1 + int(s[i:marker])
            strs.append(s[marker + 1 : end])
            i = end
        return strs

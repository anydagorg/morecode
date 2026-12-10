class Solution:
    def isInterleave(self, s1: str, s2: str, s3: str) -> bool:
        m, n = len(s1), len(s2)
        if m + n != len(s3):
            return False
        # can[i][j]: the first i characters of s1 and j of s2 can build the first i + j of s3.
        can = [[False] * (n + 1) for _ in range(m + 1)]
        can[0][0] = True
        for i in range(m + 1):
            for j in range(n + 1):
                if i and can[i - 1][j] and s1[i - 1] == s3[i + j - 1]:
                    can[i][j] = True
                if j and can[i][j - 1] and s2[j - 1] == s3[i + j - 1]:
                    can[i][j] = True
        return can[m][n]

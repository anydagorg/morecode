class Solution:
    def checkValidString(self, s: str) -> bool:
        n = len(s)
        # reach[k]: the characters read so far can leave k parentheses open.
        reach = [True] + [False] * n
        for c in s:
            after = [False] * (n + 1)
            for k in range(n + 1):
                if not reach[k]:
                    continue
                if c != ")" and k < n:
                    after[k + 1] = True
                if c != "(" and k > 0:
                    after[k - 1] = True
                if c == "*":
                    after[k] = True
            reach = after
        return reach[0]

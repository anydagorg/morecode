class Solution:
    def generateParenthesis(self, n: int) -> list[str]:
        strings: list[str] = []

        def extend(prefix: str, opened: int, closed: int) -> None:
            if closed == n:
                strings.append(prefix)
                return
            if opened < n:
                extend(prefix + "(", opened + 1, closed)
            if closed < opened:
                extend(prefix + ")", opened, closed + 1)

        extend("", 0, 0)
        return strings

class Solution:
    def multiply(self, num1: str, num2: str) -> str:
        places = [0] * (len(num1) + len(num2))
        for i in range(len(num1) - 1, -1, -1):
            for j in range(len(num2) - 1, -1, -1):
                total = places[i + j + 1] + int(num1[i]) * int(num2[j])
                places[i + j + 1] = total % 10
                places[i + j] += total // 10
        return "".join(map(str, places)).lstrip("0") or "0"

class DetectSquares:
    def __init__(self):
        self.points: list[tuple[int, int]] = []
        self.copies: dict[tuple[int, int], int] = {}

    def add(self, point: list[int]) -> None:
        x, y = point
        self.points.append((x, y))
        self.copies[x, y] = self.copies.get((x, y), 0) + 1

    def count(self, point: list[int]) -> int:
        qx, qy = point
        total = 0
        for x, y in self.points:
            # (x, y) is the corner opposite the query; it fixes the other two.
            if x != qx and abs(x - qx) == abs(y - qy):
                total += self.copies.get((x, qy), 0) * self.copies.get((qx, y), 0)
        return total

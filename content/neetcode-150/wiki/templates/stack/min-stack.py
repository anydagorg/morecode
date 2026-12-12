class MinStack(StackWithSmallest):
    def getMin(self) -> int:
        return self.smallest()

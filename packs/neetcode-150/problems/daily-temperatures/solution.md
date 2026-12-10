## Brute force

For every day, look at the following days until one is warmer.

```python
class Solution:
    def dailyTemperatures(self, temperatures: list[int]) -> list[int]:
        answer = [0] * len(temperatures)
        for i, temperature in enumerate(temperatures):
            for j in range(i + 1, len(temperatures)):
                if temperatures[j] > temperature:
                    answer[i] = j - i
                    break
        return answer
```

- Time: O(n²)
- Space: O(1) besides the answer

## Monotonic stack

Keep a stack of the days that have no answer yet. A new day answers every colder day on top of the
stack. The days left below are at least as warm, so the stack stays in non-increasing order of
temperature. Each day is pushed once and popped at most once.

```python
class Solution:
    def dailyTemperatures(self, temperatures: list[int]) -> list[int]:
        answer = [0] * len(temperatures)
        waiting: list[int] = []  # days still without a warmer one
        for day, temperature in enumerate(temperatures):
            while waiting and temperatures[waiting[-1]] < temperature:
                earlier = waiting.pop()
                answer[earlier] = day - earlier
            waiting.append(day)
        return answer
```

- Time: O(n)
- Space: O(n)

## Jump along earlier answers

Fill the answers from the last day backwards. To find a day warmer than day `i`, start at the next
day; if it is not warmer, jump straight to *its* next warmer day, which `answer` already holds. An
answer of `0` there means nothing warmer exists.

```python
class Solution:
    def dailyTemperatures(self, temperatures: list[int]) -> list[int]:
        n = len(temperatures)
        answer = [0] * n
        for i in range(n - 2, -1, -1):
            j = i + 1
            while temperatures[j] <= temperatures[i] and answer[j]:
                j += answer[j]
            if temperatures[j] > temperatures[i]:
                answer[i] = j - i
        return answer
```

- Time: O(n)
- Space: O(1) besides the answer

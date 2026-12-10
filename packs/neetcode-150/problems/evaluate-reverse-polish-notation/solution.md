## Reduce the list

Find the first operator, replace it and the two numbers before it with their result, and repeat until
one token is left. Each reduction searches and shifts the list again.

```python
class Solution:
    def evalRPN(self, tokens: list[str]) -> int:
        items = list(tokens)
        while len(items) > 1:
            i = next(i for i, t in enumerate(items) if t in ("+", "-", "*", "/"))
            a, b = int(items[i - 2]), int(items[i - 1])
            if items[i] == "+":
                value = a + b
            elif items[i] == "-":
                value = a - b
            elif items[i] == "*":
                value = a * b
            else:
                value = int(a / b)
            items[i - 2 : i + 1] = [str(value)]
        return int(items[0])
```

- Time: O(n²)
- Space: O(n)

## Recursion from the end

The last token is the root of the expression. If it is an operator, its right operand is the
expression just before it, and its left operand comes before that. Reading the tokens backwards, a
recursive function consumes exactly one expression per call. Deep expressions can hit Python's
recursion limit.

```python
class Solution:
    def evalRPN(self, tokens: list[str]) -> int:
        rest = list(tokens)

        def evaluate() -> int:
            token = rest.pop()
            if token not in ("+", "-", "*", "/"):
                return int(token)
            b = evaluate()
            a = evaluate()
            if token == "+":
                return a + b
            if token == "-":
                return a - b
            if token == "*":
                return a * b
            return int(a / b)

        return evaluate()
```

- Time: O(n)
- Space: O(n)

## Stack

Read the tokens once. Numbers go on a stack; an operator pops its right operand, then its left one,
and pushes the result. `int(a / b)` would also truncate toward zero here, since 32-bit values lose
nothing that matters as floats; the version below stays in integers.

```python
class Solution:
    def evalRPN(self, tokens: list[str]) -> int:
        stack: list[int] = []
        for token in tokens:
            if token not in ("+", "-", "*", "/"):
                stack.append(int(token))
                continue
            b = stack.pop()
            a = stack.pop()
            if token == "+":
                stack.append(a + b)
            elif token == "-":
                stack.append(a - b)
            elif token == "*":
                stack.append(a * b)
            else:
                quotient = abs(a) // abs(b)
                stack.append(quotient if (a < 0) == (b < 0) else -quotient)
        return stack[0]
```

- Time: O(n)
- Space: O(n)

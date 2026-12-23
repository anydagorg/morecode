"""A still drawing: the first number off the stack is the second one of the formula."""

from visuals import array, column, still

stack = [6, 1, 8]
top, under = 2, 1
assert stack[top] - stack[under] == 7 and stack[under] - stack[top] == -7

still(
    "The formula says `1 8 -`, so `1 - 8`. On the stack, `8` is on top.",
    column(
        array(stack, bad=[under, top], a=top, b=under),
        title="First one off is a",
        note="`a - b` is `8 - 1 = 7`.",
    ),
    column(
        array(stack, done=[under, top], a=under, b=top),
        title="First one off is b",
        note="`a - b` is `1 - 8 = -7`.",
    ),
)

"""A still drawing: one warm day settles two, so the stack is emptied in a `while`."""

from visuals import array, column, still

temps, new = [22, 19, 15, 20], 3


def settle(most):
    """The days settled when the new one comes in, `most` at a time, and those that wait then."""
    waiting, done = [0, 1, 2], []
    while waiting and temps[waiting[-1]] < temps[new] and len(done) < most:
        done.append(waiting.pop())
    return done, [*waiting, new]


one, after_if = settle(1)
both, after_while = settle(len(temps))
missed = [i for i in after_if if temps[i] < temps[new]]
assert (one, missed, both) == ([2], [1], [2, 1])

still(
    "`20` comes in, and two colder days wait for it. Below, the stack afterwards.",
    column(
        array(temps, now=new, done=one, bad=missed),
        array([temps[i] for i in after_if], bad=[after_if.index(i) for i in missed]),
        title="With if: one is settled",
        note="`19` still waits, though `20` is warmer.",
    ),
    column(
        array(temps, now=new, done=both),
        array([temps[i] for i in after_while]),
        title="With while: both are",
        note="Only `22` waits below `20`.",
    ),
)

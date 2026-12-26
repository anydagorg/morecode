"""Failures that the same call may get past a little later, and those it never will."""

from visuals import column, records, still

AGAIN = [["timeout", "no answer in time"], ["429", "too many requests"], ["503", "not available now"], ["locked", "another job has it"]]
NEVER = [["401", "the key is wrong"], ["400", "a bad request"], ["SQL error", "no such column"], ["check", "rows are bad"]]

still(
    "Try again when the same call may work later. When it would fail the same way, fix the cause first.",
    column(records(["failure", "it means"], AGAIN), title="Try again", note="Time may mend these."),
    column(records(["failure", "it means"], NEVER), title="Don't", note="Time changes nothing here."),
)

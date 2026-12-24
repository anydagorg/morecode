"""A still drawing: the three ways two pointers move over the same row, one to a column."""

from visuals import array, column, still

row = [""] * 6

still(
    "Find the picture that looks like your question.",
    column(
        *(array(row, left=left, right=right) for left, right in [(0, 5), (1, 4)]),
        title="From both ends",
        note="A pair in a sorted list, or two ends that belong together.",
    ),
    column(
        *(
            array(row, done=range(write), write=write, read=read)
            for write, read in [(1, 1), (2, 4)]
        ),
        title="Read and write in place",
        note="A list to clean up, without a second one.",
    ),
    column(
        *(
            array(row, open=held, left=left, right=right)
            for held, left, right in [(0, 1, 5), (0, 2, 4)]
        ),
        title="Fix one, move two",
        note="Three numbers with a given sum. One is held.",
    ),
)

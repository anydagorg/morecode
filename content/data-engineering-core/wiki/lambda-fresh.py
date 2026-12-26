"""Four of Quillby's questions, how old each answer may be, and what that asks for."""

from visuals import column, records, still

still(
    "Ask who reads the number and how old it may be. Then take the simplest way that is fresh enough.",
    column(
        records(
            ["who asks", "how old", "use"],
            [["finance", "a day", "batch"], ["dashboard", "minutes", "micro-batch"], ["shop page", "seconds", "stream"], ["alarm", "< 1 minute", "stream"]],
        )
    ),
)

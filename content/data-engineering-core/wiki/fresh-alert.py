"""The same failure in two messages: one that says a job failed, and one that says what to do."""

from visuals import column, records, still

ASKED = ["what", "who waits", "until", "first step", "owner"]
POOR = ["task 3 failed", "not said", "not said", "not said", "not said"]
GOOD = ["courier's file missing", "4 reports", "08:00 today", "ask the courier", "deliveries team"]

still(
    "The courier's file is missing, in two alerts. One sends you searching, and the other tells you what to do.",
    column(records(["question", "it says"], list(zip(ASKED, POOR)), bad=[1, 2, 3, 4]), title="An alert that a task sends", note="You open the logs and start to look."),
    column(records(["question", "it says"], list(zip(ASKED, GOOD)), done=[0, 1, 2, 3, 4]), title="An alert written for a person", note="You call the courier."),
)

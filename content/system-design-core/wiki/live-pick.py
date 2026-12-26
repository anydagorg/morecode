"""Comet Night gets 500 comments a second: which ones are shown, and what that saves."""

from visuals import bars, column, records, still

RATE, SHOWN, VIEWERS = 500, 5, 1_000_000
one_in = RATE // SHOWN
assert one_in == 100
ROWS = [(48_198, "Bo"), (48_199, "Lin"), (48_200, "Mina"), (48_201, "Ada"), (48_202, "the host")]
shown = [i for i, (number, who) in enumerate(ROWS) if number % one_in == 0 or who == "the host"]
assert shown == [2, 4]
assert (RATE * VIEWERS, SHOWN * VIEWERS) == (500_000_000, 5_000_000)

still(
    "Comet Night at its peak: 500 comments a second, and room for 5.",
    column(
        records(["comment", "from", "shown"], [(f"{n:,}", who, "yes" if i in shown else "no") for i, (n, who) in enumerate(ROWS)], now=shown),
        title="Every 100th, and the host", note="All servers follow the same rule, so all viewers see the same comments.",
    ),
    column(
        bars(
            ("All 500", RATE * VIEWERS, "500M a second"),
            ("Only 5", SHOWN * VIEWERS, "5M a second"),
            ("5 in one message", VIEWERS, "1M a second", None, "now"),
        ),
        title="Messages to 1M viewers", note="One message a second to each viewer is 50,000 a second for a server.",
    ),
)

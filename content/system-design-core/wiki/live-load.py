"""Comments written a second, against what it takes to send each one to all who watch its video."""

from visuals import bars, column, still

VIEWERS, COMET, VIDEOS = 4_000_000, 1_000_000, 20_000
each = (VIEWERS - COMET) / VIDEOS
assert each == 150
written, comet = 2_000, 500
small = (written - comet) * each
assert small == 225_000 and comet * COMET == 500_000_000
assert VIEWERS / written / 60 > 30  # a viewer writes about once in half an hour

still(
    "What it takes to send every comment to everyone who watches its video.",
    column(
        bars(
            ("Comments written", written, "2,000 a second", "file"),
            ("Sent, small videos", small, "225,000 a second", "phone"),
            ("Sent, Comet Night", comet * COMET, "500M a second", "phone", "now"),
        )
    ),
)

"""One message to a group of six: the text is stored once, and each member gets a line."""

from visuals import column, records, still

MESSAGE = 204
LINES = {"Farah": 1_872, "Jonas": 320, "Milo": 96, "Priya": 2_415, "Sven": 741, "Yuki": 58}
assert len(LINES) == 6

still(
    f'"Platform 7" is message {MESSAGE} of the Ski trip group, which has six people.',
    column(
        records(["number", "from", "text"], [(202, "Priya", "I'm here"), (203, "Yuki", "Two minutes"), (MESSAGE, "Farah", "Platform 7")], now=2),
        title="The text, once", note="The chat keeps its messages in order. Opening it reads the last few.",
    ),
    column(
        records(["inbox of", "line", "message"], [(who, f"{line:,}", f"Ski trip {MESSAGE}") for who, line in LINES.items()], focus="inbox of"),
        title="A line for each member", note="A line is small: which chat, and which number.",
    ),
)

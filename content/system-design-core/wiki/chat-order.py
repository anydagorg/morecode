"""Two messages of a group, in the order of the phones' clocks and in the order of the chat's numbers."""

from visuals import column, records, still

SLOW = 2  # minutes that Milo's clock is behind
sent = [("Farah", 9 * 60, 0, "Platform 7"), ("Milo", 9 * 60 + 1, SLOW, "No, 9!")]


def clock(minutes):
    return f"{minutes // 60}:{minutes % 60:02}"


by_clock = sorted((time - behind, who, text) for who, time, behind, text in sent)
by_number = [(204 + i, who, text) for i, (who, _, _, text) in enumerate(sent)]
assert [text for *_, text in by_clock] == ["No, 9!", "Platform 7"]
assert [text for *_, text in by_number] == ["Platform 7", "No, 9!"]

still(
    "Milo corrects Farah a minute later, but his clock is two minutes slow.",
    column(
        records(["clock", "from", "text"], [(clock(time), who, text) for time, who, text in by_clock], focus="clock", notes={1: "wrong"}, bad=1),
        title="By each phone's clock", note="The wrong platform comes last, and people go there.",
    ),
    column(
        records(["number", "from", "text"], by_number, focus="number", notes={1: "right"}, done=1),
        title="By the chat's number", note="Numbered as they are stored, so everyone sees one order.",
    ),
)

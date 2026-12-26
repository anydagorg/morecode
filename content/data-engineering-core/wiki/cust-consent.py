"""Each answer with its purpose and its time, and what follows for two days."""

from visuals import column, records, still

ANSWERS = [("2 Mar", "newsletter", "yes"), ("2 Mar", "post", "no"), ("16 Dec", "newsletter", "no")]
ORDER = {"2 Mar": 302, "12 Dec": 1212, "16 Dec": 1216, "17 Dec": 1217}


def may(purpose, day):
    """The last answer for this purpose by that day; without one it is no."""
    said = [answer for on, what, answer in ANSWERS if what == purpose and ORDER[on] <= ORDER[day]]
    return said[-1] if said else "no"


PURPOSES = {"newsletter": "newsletter", "post": "post", "phone": "phone"}
rows = [[name, may(p, "12 Dec"), may(p, "17 Dec")] for name, p in PURPOSES.items()]
assert rows == [["newsletter", "yes", "no"], ["post", "no", "no"], ["phone", "no", "no"]]

still(
    "Vera ended the newsletter on 16 December. She was never asked about calls, so the answer there is no.",
    column(records(["on", "offers by", "answer"], ANSWERS, now=2), title="What she said"),
    column(records(["offers by", "12 Dec", "17 Dec"], rows, focus="17 Dec"), title="So may we?"),
)

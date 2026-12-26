"""Five events of one minute: which of them are clicks by a person?"""

from visuals import records, step

EVENTS = [("811", "v-12", "ink"), ("811", "v-12", "ink"), ("812", "v-12", "ink"), ("813", "crawler", "pads"), ("814", "reseller", "pads")]
PROGRAMS = {"crawler", "reseller"}
seen, verdicts = set(), []
for number, who, _ in EVENTS:
    verdicts.append("sent again" if number in seen else "robot" if who in PROGRAMS else "counts")
    seen.add(number)
assert verdicts == ["counts", "sent again", "counts", "robot", "robot"]


def table(known=(), **marks):
    return records(["number", "who", "page", "verdict"], [[*event, verdicts[i] if i in known else "…"] for i, event in enumerate(EVENTS)], **marks)


step("Five events of Thursday, 20:15. Three of them say that visitor `v-12` opened the ink's page.", table())
step("Two have the **same number**: the app got no answer and sent the click again. It counts once.", table([0, 1], now=1))
step("Click 812 has a **number of its own**. The visitor went back and opened the page again, so it counts.", table([0, 1, 2], now=2))
step("A search engine's crawler **says what it is**. The reseller's program is known by its account.", table([0, 1, 2, 3, 4], now=[3, 4]))
step("Two of five count. The robots are **marked and kept**, as the rule may change one day.", table([0, 1, 2, 3, 4], done=[0, 2]))

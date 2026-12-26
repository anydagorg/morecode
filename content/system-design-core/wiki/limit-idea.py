"""300 requests a minute reach a limit of 60: a few go on, most are refused."""

from visuals import at, column, scene, still

sent, limit = 300, 60
refused = sent - limit
assert refused == 240

s = scene(wide=(680, 230), narrow=(340, 400))
s.part("app", "phone", at(38, 110, beside=True), at(96, 40, 0.9, beside=True), name=f"{sent}", note="requests a minute", big=True)
s.part("gate", "shield", at(330, 110), at(170, 182), name="Rate limiter", note=f"{limit} a minute")
s.part("api", "server", at(530, 58, beside=True), at(76, 326), name="Forecast API", note="does the work")
s.part("no", "file", at(530, 174, beside=True), at(264, 326), name="429", note="try again later")
s.wire("in", "app", "gate", width=30, points=[(204, 110), (290, 110)], narrow={"points": [(170, 84), (170, 126)]})
s.wire(
    "ok", "gate", "api", label=f"{limit}", width=6, points=[(366, 96), (440, 96), (440, 58), (488, 58)], label_at=(466, 44),
    narrow={"points": [(130, 182), (76, 182), (76, 284)], "label_at": (40, 236)},
)
s.wire(
    "bad", "gate", "no", label=f"{refused}", width=24, points=[(366, 128), (440, 128), (440, 174), (488, 174)], label_at=(462, 212),
    narrow={"points": [(210, 182), (264, 182), (264, 284)], "label_at": (286, 240)},
)
still(
    "The surf app may ask 60 times a minute. Today it asks 300 times.",
    column(s.draw(now=["in", "ok"])),
)

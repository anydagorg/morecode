"""Nadia shortens a link: a number, its code, a row, and only then the answer."""

from visuals import at, go, scene, step

DIGITS = "0123456789abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ"


def code(number):
    """The number in base 62."""
    digits = ""
    while number:
        number, digit = divmod(number, 62)
        digits = DIGITS[digit] + digits
    return digits


NUMBER = 1_000_042_137
CODE = code(NUMBER)
assert CODE == "15G4DT"

s = scene(wide=(680, 270), narrow=(340, 420))
s.part("nadia", "browser", at(70, 128, badge=(0, -48)), at(170, 44, badge=(84, 0)), name="Nadia")
s.part("api", "server", at(300, 128, badge=(0, -54)), at(170, 190, badge=(84, 0)), name="Server")
s.part("next", "block", at(562, 54, size=(160, 60)), at(84, 330, size=(148, 60)), name="Next number")
s.part("links", "database", at(530, 190, value=(76, 0)), at(264, 326, value=(0, 72)), name="Links")
s.wire("ask", "nadia", "api")
s.wire("take", "api", "next", shift=-10, bend=410, narrow={"shift": -14, "bend": 268})
s.wire("save", "api", "links", shift=10, bend=410, narrow={"shift": 14, "bend": 268})

before, after = {"next": f"{NUMBER:,}"}, {"next": f"{NUMBER + 1:,}"}
step(
    "Nadia pastes the museum's long link.",
    s.draw(now="ask", values=before | {"links": "empty"}, moves=[go("ask", tag="POST /v1/links")]),
)
step(
    "The server checks that it is a web address.",
    s.draw(values=before | {"links": "empty"}, badges={"api": ("valid", "done")}),
)
step(
    f"It takes the **next number**, {NUMBER:,}. No other link will have it.",
    s.draw(now="take", back="take", values=after | {"links": "empty"}, moves=[go("-take", tag=f"{NUMBER:,}")]),
)
step(
    f"Written in base 62, that is `{CODE}`. The server **stores the pair**.",
    s.draw(now="save", values=after | {"links": (CODE, "now")}, moves=[go("save", tag=CODE)]),
)
step(
    "Only then does it answer, so a code in Nadia's hands **always works**.",
    s.draw(
        now="ask", back="ask", values=after | {"links": CODE}, badges={"nadia": (CODE, "done")},
        moves=[go("-ask", tag=CODE)],
    ),
)

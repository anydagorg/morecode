"""The store is down: let requests in, or refuse them."""

from visuals import at, column, scene, still


def answer(title, note, who, icon, target, badge, passes):
    s = scene(wide=(310, 250))
    s.part("who", icon, at(42, 74, badge=(10, -50)), name=who)
    s.part("gate", "shield", (155, 74), name="Gateway")
    s.part("api", "server", at(268, 74, badge=(-4, -50)), name=target)
    s.part("store", "cache", at(155, 196, 0.86, badge=(64, 0)), name="Counts")
    s.wire("in", "who", "gate")
    s.wire("on", "gate", "api")
    s.wire("ask", "gate", "store", leave="bottom", enter="top")
    return column(
        s.draw(
            now=["in", "on"] if passes else "in", back=() if passes else "in", bad="ask", hidden=() if passes else "on",
            badges={"store": ("down", "bad"), "api" if passes else "who": badge},
        ),
        title=title, note=note,
    )


still(
    "The gateway gets no answer from the counts. The rule itself says what to do.",
    answer("Let them in", "For forecasts. A broken counter must not take the whole API down.", "Surf app", "phone", "Forecasts", ("in", "done"), True),
    answer("Refuse them", "For sign-in tries. No count would mean free guesses at a password.", "Someone", "person", "Sign-in", ("503", "bad"), False),
)

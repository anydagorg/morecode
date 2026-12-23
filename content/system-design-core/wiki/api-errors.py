"""Whose fault an error is: the first digit of its status code says it."""

from visuals import at, column, scene, still


def answer(title, codes, badge, note, **marks):
    s = scene(wide=(220, 212))
    s.part("client", "phone", at(42, 68, 0.9, badge=(14, -46)), name="Client")
    s.part("server", "server", at(176, 68, 0.9, badge=(-6, -46)), name="Server")
    s.wire("back", "server", "client")
    for i, (code, means) in enumerate(codes):
        s.part(f"code{i}", "none", at(110, 146 + i * 25), name=f"{code} {means}")
    return column(s.draw(badges=badge, **marks), title=title, note=note)


still(
    "The first digit of the status code says who has to fix it.",
    answer(
        "2xx: it worked",
        [["200", "success"], ["201", "created"]],
        {"client": ("ok", "done")},
        "A 201 brings back the new resource.",
        done="back",
    ),
    answer(
        "4xx: the client's mistake",
        [["400", "bad request"], ["401", "not logged in"], ["404", "not found"]],
        {"client": ("mistake", "bad")},
        "The request has to change.",
        bad="client",
    ),
    answer(
        "5xx: the server's mistake",
        [["500", "server error"]],
        {"server": ("mistake", "bad")},
        "The request may be fine.",
        bad="server",
    ),
)

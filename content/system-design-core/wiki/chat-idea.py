"""One message in two cases: Jonas is online, and Jonas is in a tunnel."""

from visuals import at, column, scene, still


def case(title, note, kept, arrived, **marks):
    s = scene(wide=(310, 148))
    s.part("farah", "phone", (44, 78), name="Farah")
    s.part("chat", "server", at(155, 78, badge=(0, -54)), name="Our servers")
    s.part("jonas", "phone", at(266, 78, badge=(-10, -54)), name="Jonas")
    s.wire("up", "farah", "chat")
    s.wire("down", "chat", "jonas")
    badges = {"jonas": arrived} | ({"chat": kept} if kept else {})
    return column(s.draw(badges=badges, **marks), title=title, note=note)


still(
    'Farah writes "On the train?" to Jonas. Two cases, and both must work.',
    case("Jonas is online", "It is on his screen in less than a second.", None, ("arrived", "done"), now=["up", "down"]),
    case("Jonas is in a tunnel", "It waits for him, and arrives when he is back.", ("kept", "now"), ("offline", "bad"), now="up", open="down"),
)

"""Three answers to GET /robots.txt, and what the crawler may fetch after each."""

from visuals import at, column, scene, still


def case(title, note, says, code, roses, members):
    s = scene(wide=(216, 200))
    s.part("file", "block", at(108, 36, size=(196, 60)), name=says)
    for i, path in enumerate(["/roses", "/members"]):
        x = 57 + i * 102
        s.part(f"p{i}", "block", at(x, 156, size=(94, 60)), name=path)
        s.wire(f"w{i}", "file", f"p{i}", points=[(x, 74), (x, 118)])
    words = {True: ("fetch", "done"), False: ("skip", "bad")}
    allowed = [roses, members]
    return column(
        s.draw(
            now=[f"w{i}" for i in range(2) if allowed[i]], bad=[f"w{i}" for i in range(2) if not allowed[i]],
            values={"file": code} | {f"p{i}": words[allowed[i]] for i in range(2)},
        ),
        title=title, note=note,
    )


still(
    "We ask for `/robots.txt` before anything else. Its answer decides the rest.",
    case("There are rules", "Follow them. The most exact rule that fits an address wins.", "Disallow: /members", "200", True, False),
    case("There is no file", "The site made no rules, so everything may be fetched.", "No robots.txt", "404", True, True),
    case("The site is in trouble", "We can't know the rules, so fetch nothing and ask again later.", "Server error", "503", False, False),
)

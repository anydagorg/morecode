"""Three ways to learn that piece 76 has arrived."""

from visuals import at, column, scene, still


def way(title, note, wires, there, badge, **marks):
    s = scene(wide=(220, 254))
    s.part("app", "browser", at(46, 46, 0.86), name="App")
    s.part("api", "server", at(172, 46, 0.86), name="Server")
    s.part("store", "block", at(110, 178, size=(190, 60), badge=(0, 54)), name="Storage")
    s.wire("put", "app", "store", points=[(46, 104), (46, 140)])
    if "say" in wires:
        s.wire("say", "app", "api")
    if "list" in wires:
        s.wire("list", "api", "store", points=[(172, 104), (172, 140)])
    if "tell" in wires:
        s.wire("tell", "store", "api", points=[(172, 140), (172, 104)])
    return column(
        s.draw(filled={"store": 1} if there else None, values={"store": "has piece 76" if there else "no piece 76"}, badges={"store": badge}, **marks),
        title=title, note=note,
    )


still(
    "Piece 76 goes from the app to the storage. How does our server know it is there?",
    way("The app says so", "A bug or a dishonest app can report a piece that never came.", ["say"], False, ("not checked", "bad"), bad="put", now="say"),
    way("We ask the storage", "Its list is the truth. It costs one more call.", ["list"], True, ("checked", "done"), now="list"),
    way("The storage tells us", "No need to ask, but the message can be late or come twice.", ["tell"], True, "maybe late", now="tell"),
)

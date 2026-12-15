"""A still drawing: a read the cache answers, and one it passes on to the database."""

from visuals import column, graph, still

g = graph({"app": (0, 0), "cache": (2, 0), "db": (4, 0)}, [("app", "cache"), ("cache", "db")])
still(
    "A hit: the cache has the value and answers. A miss: it asks the database, then keeps the "
    "answer for the next read.",
    column(g.draw(done=["cache", ("app", "cache")], labels={"cache": "has it"}), title="A hit"),
    column(
        g.draw(open=["cache"], done=["db", ("cache", "db")], labels={"cache": "missing"}),
        title="A miss",
    ),
)

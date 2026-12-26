"""Two shapes over the same log: Lambda computes the answer by two paths, Kappa by one."""

from visuals import at, column, scene, still


def drawn(*paths):
    """A log, the jobs that read it, their tables and the dashboard; `paths` are (name, x)."""
    s = scene(wide=(320, 392))
    s.part("log", "queue", at(160, 26), name="the log of clicks")
    s.part("dash", "browser", at(160, 344, 0.9, beside=True), name="Dashboard")
    for i, (name, x) in enumerate(paths):
        s.part(f"job{i}", "server", at(x, 140, 0.9), name=name)
        s.part(f"view{i}", "table", at(x, 250, 0.9), name="table")
        s.wire(f"in{i}", "log", f"job{i}", points=[(120 if x < 160 else 200 if x > 160 else 160, 26 if x != 160 else 82), (x, 26 if x != 160 else 90), (x, 103)] if x != 160 else [(160, 82), (160, 103)])
        s.wire(f"out{i}", f"job{i}", f"view{i}", points=[(x, 201), (x, 220)])
        s.wire(f"ask{i}", f"view{i}", "dash", points=[(x, 302), (x, 312), (160, 312), (160, 314)] if x != 160 else [(160, 302), (160, 314)])
    return s.draw()


still(
    "Both start from the log of clicks. **Lambda** has two paths to the answer, **Kappa** has one.",
    column(drawn(("batch job", 72), ("stream job", 248)), title="Lambda"),
    column(drawn(("stream job", 160)), title="Kappa"),
)

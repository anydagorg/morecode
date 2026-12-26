"""Five clients retry in lockstep, then with backoff, then with jitter."""

from visuals import at, go, scene, step

N = 5
s = scene(wide=(680, 270), narrow=(340, 300))
for i in range(N):
    y, x = 31 + i * 52, 34 + i * 68
    s.part(f"c{i}", "phone", at(130, y, 0.62, value=(-72, 0)), at(x, 66, 0.62, value=(0, -40)))
s.part("server", "server", at(560, 135, badge=(0, -54)), at(170, 232, badge=(84, -10)), name="Server")
for i in range(N):
    y, x = 31 + i * 52, 34 + i * 68
    end = (i - 2) * 11
    s.wire(
        f"w{i}", f"c{i}", "server", points=[(150, y), (330, y), (524, 135 + end)],
        narrow={"points": [(x, 94), (x, 130), (170 + end, 190)]},
    )
ways = [f"w{i}" for i in range(N)]
waits = [2**n for n in range(3)]
assert waits == [1, 2, 4]
# The random part each one adds, in seconds.
JITTER = [0.9, 0.1, 1.7, 0.5, 1.3]
delays = [waits[-1] + extra for extra in JITTER]
assert len(set(delays)) == N

step(
    "The server has a bad moment. `GET /users/42` fails for everyone.",
    s.draw(bad=["server", *ways], badges={"server": ("error", "bad")}, moves=[go(w, ms=1300) for w in ways]),
)
step(
    "They all **retry at once**, and knock it over again.",
    s.draw(bad=["server", *ways], badges={"server": ("overload", "bad")}, moves=[go(w, ms=900) for w in ways]),
)
step(
    f"**Backoff**: wait {waits[0]} s, then {waits[1]}, then {waits[2]}. But they still wait together.",
    s.draw(open=ways, values={f"c{i}": f"{waits[-1]} s" for i in range(N)}),
)
step(
    "**Jitter**: each one adds a random delay of its own.",
    s.draw(open=ways, values={f"c{i}": (f"{delay:.1f} s", "now") for i, delay in enumerate(delays)}),
)
step(
    "Now they come back **one by one**, and the server keeps up.",
    s.draw(
        now=ways, badges={"server": ("ok", "done")}, values={f"c{i}": f"{delay:.1f} s" for i, delay in enumerate(delays)},
        moves=[go(w, ms=round(900 + extra * 1500)) for w, extra in zip(ways, JITTER, strict=True)],
    ),
)

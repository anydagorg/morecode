"""One page of payments that doesn't come: ask again, after waits that double, with a random extra."""

from visuals import at, go, scene, step

PAGE, PAGES = 212, 40_000 // 100
TRIES = 5  # the first call and four more, at most
BASE = [2**n for n in range(TRIES - 1)]  # seconds: 1, 2, 4, 8
WAITS = [1.3, 2.4, 4.1]  # what the three waits came to, with their random part
assert PAGE <= PAGES == 400 and BASE == [1, 2, 4, 8]
assert all(base <= wait < 2 * base for base, wait in zip(BASE, WAITS))

s = scene(wide=(680, 200), narrow=(340, 384))
s.part("job", "server", at(110, 92, badge=(0, -52), value=(0, 76)), at(170, 62, badge=(0, -48), value=(0, 76)), name="Nightly job")
s.part("api", "server", at(560, 92, value=(0, 76)), at(170, 286, value=(0, 72)), name="Payments API")
s.wire("ask", "job", "api", points=[(150, 92), (522, 92)], narrow={"points": [(170, 162), (170, 252)]})


def show(say, nth, job, api, **drawn):
    step(say, s.draw(values={"job": job, "api": api} | ({} if nth is None else {}), **drawn))


ASK = f"page {PAGE}?"
show(f"**02:03**. The job asks the payments API for page {PAGE} of {PAGES}.", 1, "try 1", "slow today", now="ask", moves=[go("ask", tag=ASK)])
show(f"The connection drops. It waits about **{BASE[0]} second**, and a random bit more.", 1, "try 1", "no answer", bad="ask", badges={"job": (f"wait {WAITS[0]} s", "open")})
show(f"Try 2 gets no answer either. The wait **doubles**: about {BASE[1]} seconds.", 2, "try 2", "no answer", bad="ask", badges={"job": (f"wait {WAITS[1]} s", "open")}, moves=[go("ask", tag=ASK)])
show(f"Try 3 fails too, so now about {BASE[2]} seconds. A server in trouble gets room.", 3, "try 3", "no answer", bad="ask", badges={"job": (f"wait {WAITS[2]} s", "open")}, moves=[go("ask", tag=ASK)])
show(f"**Try 4** gets the page. With no answer by try {TRIES}, the task would fail.", 4, "try 4", "answers", done=["job", "ask"], badges={"job": (f"page {PAGE}", "done")}, moves=[go("ask", tag=ASK, round=True)])

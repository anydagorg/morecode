"""The run for Tuesday 3 November, with a data interval and with Airflow 3's default for a cron string."""

from datetime import datetime, timedelta

from visuals import at, scene, step

FIRST, NEXT = datetime(2026, 11, 3, 2), datetime(2026, 11, 4, 2)
assert FIRST.strftime("%A") == "Tuesday" and NEXT - FIRST == timedelta(days=1)

# A data-interval timetable: the run stands for the span, is dated its start and begins at its end.
SPAN_DATED, SPAN_STARTS = FIRST, NEXT
# Airflow 3's default: the run is dated the moment it begins, and its interval is empty.
TICK_DATED, TICK_STARTS = NEXT, NEXT
assert SPAN_STARTS == TICK_STARTS
assert SPAN_DATED.date() == (TICK_DATED - timedelta(days=1)).date() == FIRST.date()

s = scene(wide=(680, 304), narrow=(340, 390))
s.part("t3", "none", at(250, 18), at(76, 18), name="3 Nov 02:00")
s.part("t4", "none", at(520, 18), at(258, 18), name="4 Nov 02:00")
s.part("a", "none", at(92, 82), at(76, 72), name="Data interval")
s.part("b", "none", at(92, 250), at(96, 250), name="Airflow 3 default")
s.part("run_a", "block", at(520, 160, size=(170, 58)), at(258, 160, size=(148, 58)), name="the run")
s.part("run_b", "block", at(520, 250, size=(170, 58)), at(258, 296, size=(148, 58)), name="the run")
s.wire("span", "t3", "t4", plain=True, width=20, points=[(250, 82), (520, 82)], narrow={"points": [(76, 102), (258, 102)]})
s.wire("then", "t4", "run_a", points=[(520, 96), (520, 128)], narrow={"points": [(258, 116), (258, 128)]})


def show(say, a, b, hidden=(), **drawn):
    step(say, s.draw(values={"run_a": a, "run_b": b}, hidden=list(hidden), **drawn))


show("The schedule is every day at 02:00. With a **data interval**, a run stands for those 24 hours.", "not yet", "not yet", hidden=["then"], now="span")
show("It starts only when they are over. So the run of **3 November** starts on **4 November**.", "dated 3 Nov", "not yet", now=["then", "run_a"])
show("**Airflow 3's default** for a cron string differs: the run starting then is dated **4 November**.", "dated 3 Nov", "dated 4 Nov", now="run_b")
show("Both start at the same time and load 3 November. One reads that day off its date; the other takes the day before it.", "loads 3 Nov", "loads 3 Nov", done=["run_a", "run_b"], filled={"run_a": 1, "run_b": 1})

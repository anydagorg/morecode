"""Clicks become sessions by the time between them, and a late click joins two of them."""

from visuals import records, step

GAP = 30
CLICKS = ["19:02", "19:11", "19:35", "19:59", "20:03"]
LATE = "19:35"


def minutes(clock):
    return int(clock[:2]) * 60 + int(clock[3:])


def sessions(clicks):
    """For each click: the minutes since the one before, and the number of its session."""
    found, number, before = {}, 0, None
    for click in clicks:
        gap = None if before is None else minutes(click) - minutes(before)
        number += gap is None or gap >= GAP
        found[click], before = (gap, number), click
    return found


early = sessions([c for c in CLICKS if c != LATE])
assert early == {"19:02": (None, 1), "19:11": (9, 1), "19:59": (48, 2), "20:03": (4, 2)}
assert sessions(CLICKS) == {"19:02": (None, 1), "19:11": (9, 1), "19:35": (24, 1), "19:59": (24, 1), "20:03": (4, 1)}


def table(found, gaps=True, numbers=True, **marks):
    rows = []
    for click in CLICKS:
        gap, number = found.get(click, ("", ""))
        if click not in found:
            rows.append(["on the phone", "…", "…"])
        else:
            rows.append([click, ("first" if gap is None else f"{gap} min" if isinstance(gap, int) else gap) if gaps else "…", number if numbers else "…"])
    return records(["click at", "gap", "session"], rows, **marks)


step("Ella's clicks in the app, on Thursday evening. One is **still on her phone**, which had no network.", table(early, False, False))
step("For each click, take the time since **her click before it**.", table(early, True, False, now=[1, 3, 4]))
step("After **30 quiet minutes or more**, a new session begins. She has two of them.", table(early, now=3))
step("On Friday her phone sends the click of **19:35**. It is added to Thursday's clicks.", table(early | {LATE: ("…", "…")}, now=2))
step("That night Thursday is cut again. No gap is 30 minutes long now, so it was **one session**.", table(sessions(CLICKS), done=[0, 1, 2, 3, 4]))

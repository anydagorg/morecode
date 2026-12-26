"""Which value goes beside a basket: the newest that the shop could read at that moment."""

from datetime import datetime

from visuals import records, step


def december(day, clock="00:00"):
    return datetime(2026, 12, day, *map(int, clock.split(":")))


VALUES = [(6, 2), (7, 3), (8, 4)]  # the day it counts to, and Iris's orders of 90 days
KNOWN = {day: december(day + 1, "02:30") for day, _ in VALUES}


def as_of(moment):
    """The newest value known by then."""
    return [n for day, n in VALUES if KNOWN[day] <= moment][-1]


assert as_of(december(8, "14:20")) == 3 and as_of(december(8, "01:00")) == 2
assert dict(VALUES)[8] == 4  # joined by the day, with order 9302 in it


def table(**marks):
    rows = [[f"{december(d):%a} {d} Dec", n, f"{KNOWN[d]:%a} {KNOWN[d].day} Dec 02:30"] for d, n in VALUES]
    return records(["counts to", "orders", "known from"], rows, **marks)


step("Iris's orders of the last 90 days: a row each night, with the time **from which the shop could read it**.", table())
step("On Tuesday at 14:20 she opens her basket, and at 14:31 she orders. The **label** is yes.", table())
step("Which row goes beside it? The one of **Tuesday** says 4, and that counts the order we want to guess.", table(now=2))
step("It wasn't known at 14:20. The newest row that was **known by then** says 3.", table(now=1))
step("For a basket on Tuesday at 01:00 it is **2**. Monday was over, but its row wasn't there yet.", table(now=0))

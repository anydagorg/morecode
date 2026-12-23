"""A still drawing: the days looked at when each new day checks all of them, or only the stack."""

from visuals import array, column, still

temps = [22, 19, 15, 20, 17, 25, 24]
rows = range(4, 7)

looks, settled, waiting, gone = {}, {}, [], []
for i, x in enumerate(temps):
    settled[i] = list(gone)
    looks[i] = []
    while waiting:
        looks[i].append(waiting[-1])
        if temps[waiting[-1]] >= x:
            break
        gone.append(waiting.pop())
    waiting.append(i)

every = sum(i for i in rows)
few = sum(len(looks[i]) for i in rows)
assert (every, few) == (15, 5)
assert all(not set(looks[i]) & set(settled[i]) for i in rows)

still(
    f"`{temps[4]}`, `{temps[5]}` and `{temps[6]}` come in, one to a row. The marked days are the ones you look at.",
    column(
        *(array(temps, now=range(i), new=i) for i in rows),
        title="Every earlier day",
        note=f"{every} looks.",
    ),
    column(
        *(array(temps, now=looks[i], done=settled[i], new=i) for i in rows),
        title="Only the top of the stack",
        note=f"{few} looks. Green is settled.",
    ),
)

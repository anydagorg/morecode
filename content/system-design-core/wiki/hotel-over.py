"""24 rooms, and guests who don't come: how often one too many arrives, by how many rooms are sold."""

from math import comb

from visuals import bars, column, still

ROOMS, AWAY = 24, 0.08


def too_many(sold):
    """The chance that more guests arrive than there are rooms, each away or not by themselves."""
    return sum(comb(sold, k) * AWAY**k * (1 - AWAY) ** (sold - k) for k in range(sold - ROOMS))


chance = {sold: round(100 * too_many(sold)) for sold in range(24, 28)}
assert chance == {24: 0, 25: 12, 26: 37, 27: 63}
assert round(ROOMS * AWAY) == 2

still(
    "Full nights on which a guest finds no room: 24 rooms, 8% don't come.",
    column(bars(*(
        (f"Sell {sold}", share, f"{share}% of nights" if share else "never", None, "now" if sold == 25 else None)
        for sold, share in chance.items()
    ))),
)

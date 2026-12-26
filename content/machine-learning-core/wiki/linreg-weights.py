"""What a weight means, and why two features that say the same thing leave it with no meaning."""

from visuals import column, line, plot, point, records, still

AGES = [1, 2, 2, 3, 4, 5, 6, 7, 9, 11]  # years, x
PRICES = [570, 530, 475, 570, 515, 405, 430, 325, 215, 115]  # euros they sold for, y
NOW = 2026
YEARS = [NOW - age for age in AGES]  # the model year, which says the same as the age
W, B = -45, 640  # the least-squares line of the ten bikes


# Three sets of weights for age and model year, and one bias.
FITS = [(-45, 0, 640), (0, 45, -90_530), (55, 100, -201_960)]
for w_age, w_year, b in FITS:
    for age, year in zip(AGES, YEARS):
        assert w_age * age + w_year * year + b == W * age + B  # the same prediction for every bike

step_from, step_to = 7, 8  # one year more, from 7 to 8, where no bike is drawn
still(
    "Alone, age has the weight −45: one year more, €45 less. With model year beside it, which says the same, three sets of weights give the same price for every bike.",
    column(
        plot(
            ("age (years)", 0, 12),
            ("price (€)", 0, 800),
            points=[point(x, y) for x, y in zip(AGES, PRICES)] + [point(step_to, W * step_to + B, label="−€45", mark="now")],
            lines=[
                line(lambda x: W * x + B, name="ŷ"),
                line([(step_from, W * step_from + B), (step_to, W * step_from + B)], dashed=True),
                line([(step_to, W * step_from + B), (step_to, W * step_to + B)], dashed=True),
            ],
        ),
        title="Age alone",
        note="w = −45, b = 640",
    ),
    column(
        records(["w of age", "w of year", "b"], [[f"{a:,}".replace("-", "−"), f"{y:,}".replace("-", "−"), f"{b:,}".replace("-", "−")] for a, y, b in FITS], now=2),
        title="Age and model year",
        note="the same ŷ for all ten bikes",
    ),
)

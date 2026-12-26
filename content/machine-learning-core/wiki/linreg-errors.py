"""A line is tried on the ten bikes: its errors are the gaps, squared, added up and divided by ten."""

from visuals import line, plot, point, step

AGES = [1, 2, 2, 3, 4, 5, 6, 7, 9, 11]  # years, x
PRICES = [570, 530, 475, 570, 515, 405, 430, 325, 215, 115]  # euros they sold for, y
N = len(AGES)


def mse(w, b):
    """The mean squared error of the line ŷ = w·x + b on the ten bikes."""
    return sum((w * x + b - y) ** 2 for x, y in zip(AGES, PRICES)) / N


def picture(w, b, gaps=True, labels=None, name="ŷ"):
    labels = labels or {}
    points = [point(x, y, label=labels.get(i), mark="now" if i in labels else None) for i, (x, y) in enumerate(zip(AGES, PRICES))]
    drawn = [line([(x, y), (x, w * x + b)], dashed=True) for x, y in zip(AGES, PRICES)] if gaps else []
    return plot(("age (years)", 0, 12), ("price (€)", 0, 800), points=points, lines=[line(lambda x: w * x + b, name=name, mark="now"), *drawn])


average = sum(PRICES) / N
assert average == 415
errors = [average - y for y in PRICES]
far = max(range(N), key=lambda i: abs(errors[i]))
near = min(range(N), key=lambda i: abs(errors[i]))
assert (AGES[far], PRICES[far], errors[far]) == (11, 115, 300) and (AGES[near], errors[near]) == (5, 10)
assert mse(0, average) == 21_330 and mse(-35, 590) == 2_850
assert sum(errors) == 0  # the errors of the average cancel out: a plain sum says nothing

step("A first guess: every bike is worth the average price, **€415**. The line ŷ is flat.", picture(0, average, gaps=False))
step(
    "Each dashed gap is an error, ŷ − y. The ringed bike, 11 years old, sold for €115: the guess is €300 too high.",
    picture(0, average, labels={far: "+300"}),
)
step(
    "Squared, no error is below 0, and big ones count far more: 300 becomes 90,000, and 10 becomes 100.",
    picture(0, average, labels={far: "90,000", near: "100"}),
)
step(
    "The ten squared errors added up and divided by 10 are the **mean squared error**: 21,330 for the flat line.",
    picture(0, average, name="MSE 21,330"),
)
step(
    "Tilt the line to ŷ = 590 − 35x: the gaps get shorter, and the mean squared error falls to **2,850**.",
    picture(-35, 590),
)

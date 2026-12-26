"""MAE, RMSE and R² of the same predictions: the line's, and the average's to compare."""

from visuals import column, line, plot, point, records, still

AGES = [1, 2, 2, 3, 4, 5, 6, 7, 9, 11]  # years, x
PRICES = [570, 530, 475, 570, 515, 405, 430, 325, 215, 115]  # euros they sold for, y
N = len(AGES)
W, B, AVERAGE = -45, 640, 415


def measures(predict):
    errors = [predict(x) - y for x, y in zip(AGES, PRICES)]
    mae = sum(abs(e) for e in errors) / N
    mse = sum(e * e for e in errors) / N
    spread = sum((y - AVERAGE) ** 2 for y in PRICES) / N
    return mae, mse**0.5, 1 - mse / spread


line_mae, line_rmse, line_r2 = measures(lambda x: W * x + B)
flat_mae, flat_rmse, flat_r2 = measures(lambda x: AVERAGE)
assert (line_mae, round(line_rmse), round(line_r2, 2)) == (36, 43, 0.91)
assert (flat_mae, round(flat_rmse), flat_r2) == (120, 146, 0)
assert line_rmse >= line_mae  # always: a big error weighs more in RMSE

still(
    "The line's predictions for the ten bikes it was fitted to: off by €36 on average (MAE), €43 as RMSE, which weighs big errors more, and R² 0.91 against the average's 0.",
    column(
        plot(
            ("age (years)", 0, 12),
            ("price (€)", 0, 800),
            points=[point(x, y) for x, y in zip(AGES, PRICES)],
            lines=[line(lambda x: W * x + B, name="ŷ", mark="now")] + [line([(x, y), (x, W * x + B)], dashed=True) for x, y in zip(AGES, PRICES)],
        ),
        title="Errors of ŷ = 640 − 45x",
    ),
    column(
        records(
            ["measure", "the line", "the average"],
            [["MAE", f"€{line_mae:.0f}", f"€{flat_mae:.0f}"], ["RMSE", f"€{line_rmse:.0f}", f"€{flat_rmse:.0f}"], ["R²", f"{line_r2:.2f}", "0"]],
            focus="the line",
        ),
        title="On the training data",
    ),
)

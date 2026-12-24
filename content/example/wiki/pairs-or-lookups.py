"""Comparing every pair against looking each number up: how many steps each takes."""

from visuals import column, curves, still

still(
    "With 10 numbers, comparing every pair takes 100 steps. Looking each one up takes 10.",
    column(
        curves(
            ("items", 20),
            ("steps", 100),
            {"O(n²)": lambda n: n * n, "O(n)": lambda n: n},
            bad="O(n²)",
            done="O(n)",
        )
    ),
)

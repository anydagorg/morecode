"""One sale, the pen line of order 1042, as CSV, JSON, Avro and Parquet."""

import json
from datetime import date

from visuals import column, records, still

SALE = {"order": 1042, "day": "2026-11-02", "country": "DE", "product": "pen", "quantity": 2, "revenue": 30}


def number(n):
    """A whole number as Avro writes it: zig-zag, then 7 bits to a byte."""
    n, out = (n << 1) ^ (n >> 63), bytearray()
    while n > 0x7F:
        out.append(n & 0x7F | 0x80)
        n >>= 7
    return bytes(out + bytearray([n]))


def avro(value):
    """One value: a date is its days since 1970, a string its length and then its letters."""
    if isinstance(value, date):
        return number((value - date(1970, 1, 1)).days)
    if isinstance(value, str):
        return number(len(value)) + value.encode()
    return number(value)


csv_line = ",".join(str(v) for v in SALE.values()) + "\n"
json_line = json.dumps(SALE, separators=(",", ":")) + "\n"
avro_row = b"".join(avro(date.fromisoformat(v) if k == "day" else v) for k, v in SALE.items())
assert (len(csv_line), len(json_line), len(avro_row)) == (28, 91, 14)

still(
    "One sale of 6 values, the 2 pens of order 1042. The sizes are one row's, before any compression.",
    column(
        records(
            ["format", "CSV", "JSON"],
            [
                ["layout", "lines", "objects"],
                ["schema", "none", "names"],
                ["one sale", f"{len(csv_line)} B", f"{len(json_line)} B"],
                ["good for", "exports", "APIs, logs"],
            ],
        ),
        title="Text",
        note="Anyone can open and read it. A CSV value has no type.",
    ),
    column(
        records(
            ["format", "Avro", "Parquet"],
            [
                ["layout", "rows", "columns"],
                ["schema", "at start", "at end"],
                ["one sale", f"{len(avro_row)} B", "split up"],
                ["good for", "records", "analytics"],
            ],
        ),
        title="Binary",
        note="Smaller, and the file carries its own schema: the fields and their types.",
    ),
)

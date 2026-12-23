"""The same user as JSON and as protobuf, in bytes."""

import json

from visuals import bars, column, still

user = {"id": 42, "name": "Ada", "region": "London"}
as_json = json.dumps(user, separators=(",", ":"))


def field(number, value):
    """A field as protobuf writes it: a byte for its number and type, then the value, a text after
    its length. Every number here is under 128, so it takes one byte."""
    if isinstance(value, int):
        return bytes([number << 3, value])
    return bytes([number << 3 | 2, len(value)]) + value.encode()


as_protobuf = b"".join(field(n, value) for n, value in enumerate(user.values(), 1))
assert (len(as_json), len(as_protobuf)) == (40, 15)

still(
    f"User {user['id']}, `{user['name']}` from `{user['region']}`, in both formats.",
    column(
        bars(
            ("JSON: spells out every field name", len(as_json), f"{len(as_json)} bytes", "file"),
            ("protobuf: the schema knows the names", len(as_protobuf), f"{len(as_protobuf)} bytes", "file", "now"),
        )
    ),
)

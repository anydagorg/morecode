"""Clone Graph: `expected` is the given graph, and the copy may order neighbours as it likes.

The judge itself rejects a copy that reuses a node of the input, or does not start at node 1.
"""


def check(args, after, returned, expected):
    if len(returned) != len(expected):
        return f"the copy has {len(returned)} nodes, the graph has {len(expected)}"
    for value, (got, want) in enumerate(zip(returned, expected), 1):
        if sorted(got) != sorted(want):
            return f"node {value} of the copy has neighbours {got}, expected {want} in any order"
    return None


def expected(args, after, returned):
    return args[0]

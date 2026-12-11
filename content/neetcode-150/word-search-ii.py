"""Word Search II: the inputs of its cases (scripts/content/build_cases.py)."""

LETTERS = "abcdefghijklmnopqrstuvwxyz"

# The statement's examples, as JSON arguments in the signature's order: cases 1 to n.
EXAMPLES = [
    [
        [["c", "a", "t"], ["x", "r", "s"], ["d", "o", "g"]],
        ["cat", "car", "dog", "cow", "rat"],
    ],
    [[["a", "b"]], ["ab", "ba", "aba"]],
    [[["z"]], ["zz", "y"]],
]

# Inputs of our own: the edges no source covers.
CASES = [
    [[["a"]], ["a"]],
    # Every word is a beginning of the next one, in a grid of one letter.
    [[["a"] * 4 for _ in range(4)], ["a" * n for n in range(1, 11)]],
    # The longest word winds through the grid.
    [
        [["a", "b", "c", "d", "e"], ["j", "i", "h", "g", "f"]],
        ["abcdefghij", "abcdefghia"],
    ],
    # A word found along two different paths is listed once.
    [[["a", "b"], ["b", "a"]], ["ab", "abab", "abababab"]],
]


def valid(board, words) -> bool:
    """The constraints of problem.md. Arguments are JSON values (a ListNode or TreeNode is a list)."""
    letters = set(LETTERS)
    return (
        1 <= len(board) <= 12
        and 1 <= len(board[0]) <= 12
        and all(len(row) == len(board[0]) for row in board)
        and all(cell in letters for row in board for cell in row)
        and 1 <= len(words) <= 3 * 10**4
        and all(1 <= len(w) <= 10 and set(w) <= letters for w in words)
        and len(set(words)) == len(words)
    )


def walk(rng, board, length):
    """The letters along a random path of at most `length` cells."""
    r, c = rng.randrange(len(board)), rng.randrange(len(board[0]))
    seen, word = {(r, c)}, board[r][c]
    while len(word) < length:
        steps = [
            (x, y)
            for x, y in ((r - 1, c), (r + 1, c), (r, c - 1), (r, c + 1))
            if 0 <= x < len(board) and 0 <= y < len(board[0]) and (x, y) not in seen
        ]
        if not steps:
            break
        r, c = rng.choice(steps)
        seen.add((r, c))
        word += board[r][c]
    return word


def large(rng):
    """Inputs at the top of the constraints, from the seeded `rng`; each case under 128 KiB."""

    def word(alphabet, low, high):
        return "".join(rng.choice(alphabet) for _ in range(rng.randint(low, high)))

    def grid(alphabet):
        return [[rng.choice(alphabet) for _ in range(12)] for _ in range(12)]

    # Many words, few of them hidden: one search per word is far too slow.
    words = dict.fromkeys(word("abcde", 6, 10) for _ in range(6000))
    yield [grid("abcde"), list(words)]
    # Many words that are hidden, mixed with ones that are not.
    board = grid(LETTERS)
    words = dict.fromkeys(walk(rng, board, rng.randint(3, 10)) for _ in range(2500))
    words.update(dict.fromkeys(word(LETTERS, 3, 10) for _ in range(2000)))
    mixed = list(words)
    rng.shuffle(mixed)
    yield [board, mixed]

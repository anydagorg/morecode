"""The two newest posts of one user, found with an index on (user_id, created_at)."""

from visuals import records, step

ME, WANTED = 42, 2
# In the order they were saved: the id, who wrote it, and when.
POSTS = [
    (901, 42, "Dec 02"), (902, 7, "Dec 05"), (903, 42, "Dec 09"), (904, 99, "Dec 11"),
    (905, 42, "Dec 14"), (906, 7, "Dec 18"), (907, 42, "Dec 20"), (908, 99, "Dec 22"),
]
COLS = ["user_id", "created_at", "post"]


def rows(posts):
    return [(user, day, post) for post, user, day in posts]


index = sorted(POSTS, key=lambda post: (post[1], post[2]))
mine = [i for i, (_, user, _) in enumerate(index) if user == ME]
assert mine == list(range(mine[0], mine[0] + len(mine))), "their posts sit together"
newest = mine[-WANTED:]
answer = sorted((post for post in POSTS if post[1] == ME), key=lambda post: post[2])[-WANTED:]
assert [index[i] for i in newest] == answer and len(POSTS) == 8 and len(mine) == 4

step("The app wants the **2 newest posts of user 42**.", records(COLS, rows(POSTS)))
step(
    "With no index, the database reads **all 8 rows** to find them.",
    records(COLS, rows(POSTS), now=range(len(POSTS)), notes={i: "read" for i in range(len(POSTS))}),
)
step(
    "The index sorts by `user_id` first, so the posts of 42 sit **together**.",
    records(COLS, rows(index), focus="user_id", now=mine),
)
step(
    "Then by `created_at`, so the newest post of 42 is the **last of them**.",
    records(COLS, rows(index), focus="created_at", now=mine[-1]),
)
step(
    "It starts there and reads **2 rows**. The older ones are never touched.",
    records(COLS, rows(index), done=newest, notes={i: "read" for i in newest}),
)

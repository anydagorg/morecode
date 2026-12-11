"""Design Twitter: the inputs of its cases (scripts/content/build_cases.py). No source has any, so
they are all here. A case's one argument is its calls.
"""

import random

USERS, TOP_TWEET = 500, 10**4


def calls(text):
    """`"p:1:11 g:1 f:1:2 u:1:2"` as calls: postTweet, getNewsFeed, follow and unfollow."""
    names = {"p": "postTweet", "g": "getNewsFeed", "f": "follow", "u": "unfollow"}
    return [[names[kind], *map(int, args)] for kind, *args in (i.split(":") for i in text.split())]


def mixed(rng, count, users):
    """`count` calls among users 1 to `users`; tweet ids are unique and in no order."""
    ids = rng.sample(range(TOP_TWEET + 1), count)
    out = []
    for tweet in ids:
        kind = rng.choice(["post", "post", "post", "feed", "feed", "follow", "follow", "unfollow"])
        a, b = rng.sample(range(1, users + 1), 2)
        if kind == "post":
            out.append(["postTweet", a, tweet])
        elif kind == "feed":
            out.append(["getNewsFeed", a])
        else:
            out.append([kind, a, b])
    return out


# The statement's examples, as JSON arguments in the signature's order: cases 1 to n.
EXAMPLES = [
    [calls("p:1:11 g:1 p:2:22 f:1:2 g:1 u:1:2 g:1")],
    [calls("p:3:30 p:4:40 p:3:31 f:5:3 f:5:4 g:5 g:4")],
    [calls("g:7 f:7:8 g:7 u:7:9 p:8:5 g:7")],
]


def _edges():
    """Inputs of our own: more than ten tweets, merging, repeats of follow, and random calls."""
    yield [calls("g:1")]
    # Twelve of one's own tweets: only the ten newest.
    yield [calls(" ".join(f"p:1:{100 - i}" for i in range(12)) + " g:1")]
    # Twelve from one followed user, then they are gone.
    yield [calls(" ".join(f"p:2:{i}" for i in range(12)) + " f:1:2 g:1 u:1:2 g:1")]
    # Two users taking turns: the feed alternates between them.
    yield [calls("f:1:2 " + " ".join(f"p:{i % 2 + 1}:{i}" for i in range(15)) + " g:1 g:2")]
    # Following twice, then unfollowing once.
    yield [calls("p:2:9 f:1:2 f:1:2 g:1 u:1:2 g:1 u:1:2 g:1")]
    # An old tweet by one user among ten newer ones by another.
    yield [
        calls("p:3:99 f:1:2 f:1:3 " + " ".join(f"p:2:{i}" for i in range(10)) + " g:1 u:1:2 g:1")
    ]
    yield [calls(f"p:{USERS}:{TOP_TWEET} p:1:0 f:1:{USERS} g:1 g:{USERS}")]
    # Twelve users, one tweet each.
    yield [
        calls(
            " ".join(f"p:{i}:{i * 7}" for i in range(2, 14))
            + " "
            + " ".join(f"f:1:{i}" for i in range(2, 14))
            + " g:1"
        )
    ]
    rng = random.Random("morecode:twitter:small")
    for count, users in (
        (10, 2),
        (20, 3),
        (30, 3),
        (50, 4),
        (80, 6),
        (150, 5),
        (250, 15),
    ):
        for _ in range(3):
            yield [mixed(rng, count, users)]


CASES = list(_edges())


def valid(calls) -> bool:
    """The constraints of problem.md."""
    posted: set[int] = set()
    for name, *args in calls:
        users = args[:1] if name == "postTweet" else args
        if not all(1 <= user <= USERS for user in users):
            return False
        if name == "postTweet":
            tweet = args[1]
            if not 0 <= tweet <= TOP_TWEET or tweet in posted:
                return False
            posted.add(tweet)
        elif name != "getNewsFeed" and args[0] == args[1]:
            return False
    return len(calls) <= 3 * 10**4


def large(rng):
    """Many users, follows and feeds, each case under 128 KiB."""
    yield [mixed(rng, 2800, 20)]
    yield [mixed(rng, 3600, USERS)]
    # One reader following many users with long histories: slow for a feed that sorts them all.
    posts = [["postTweet", i % 100 + 1, i] for i in range(2000)]
    follows = [["follow", USERS, user] for user in range(1, 101)]
    yield [posts + follows + [["getNewsFeed", USERS]] * 650]
    # One user who posts a great deal, read by many.
    posts = [["postTweet", 1, i] for i in range(2000)]
    follows = [["follow", user, 1] for user in range(2, 302)]
    yield [posts + follows + [["getNewsFeed", rng.randint(2, 301)] for _ in range(500)]]


# A second solution of our own: one log of every post, read from the newest back.
ALTERNATIVE = """
class Twitter:
    def __init__(self):
        self.log = []
        self.follows = set()

    def postTweet(self, userId, tweetId):
        self.log.append((userId, tweetId))

    def getNewsFeed(self, userId):
        feed = []
        for author, tweet in reversed(self.log):
            if author == userId or (userId, author) in self.follows:
                feed.append(tweet)
                if len(feed) == 10:
                    break
        return feed

    def follow(self, followerId, followeeId):
        self.follows.add((followerId, followeeId))

    def unfollow(self, followerId, followeeId):
        self.follows.discard((followerId, followeeId))
"""

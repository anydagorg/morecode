from itertools import islice


class Twitter:
    def __init__(self):
        self.posted = 0
        self.tweets = {}
        self.following = {}

    def postTweet(self, userId: int, tweetId: int) -> None:
        self.posted += 1
        self.tweets.setdefault(userId, []).append((-self.posted, tweetId))

    def getNewsFeed(self, userId: int) -> list[int]:
        people = self.following.get(userId, set()) | {userId}
        newest_first = [reversed(self.tweets.get(person, [])) for person in people]
        return [tweet for _, tweet in islice(merged(newest_first), 10)]

    def follow(self, followerId: int, followeeId: int) -> None:
        self.following.setdefault(followerId, set()).add(followeeId)

    def unfollow(self, followerId: int, followeeId: int) -> None:
        self.following.get(followerId, set()).discard(followeeId)

from heapq import heapify, heappop, heappush


class Twitter:
    def __init__(self):
        self.posted = 0
        self.tweets: dict[int, list[tuple[int, int]]] = {}
        self.following: dict[int, set[int]] = {}

    def postTweet(self, userId: int, tweetId: int) -> None:
        # Newer posts get smaller numbers, so the heap gives them first.
        self.posted += 1
        self.tweets.setdefault(userId, []).append((-self.posted, tweetId))

    def getNewsFeed(self, userId: int) -> list[int]:
        heap = []
        for person in self.following.get(userId, set()) | {userId}:
            posts = self.tweets.get(person)
            if posts:
                heap.append((*posts[-1], posts, len(posts) - 1))
        heapify(heap)
        feed: list[int] = []
        while heap and len(feed) < 10:
            _, tweetId, posts, at = heappop(heap)
            feed.append(tweetId)
            if at:
                heappush(heap, (*posts[at - 1], posts, at - 1))
        return feed

    def follow(self, followerId: int, followeeId: int) -> None:
        self.following.setdefault(followerId, set()).add(followeeId)

    def unfollow(self, followerId: int, followeeId: int) -> None:
        self.following.get(followerId, set()).discard(followeeId)

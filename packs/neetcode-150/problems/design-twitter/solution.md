## Gather and Sort

Number every post as it arrives. A feed then collects the tweets of the user and of everyone they
follow, sorts them newest first and keeps ten.

```python
class Twitter:
    def __init__(self):
        self.posted = 0
        self.tweets = {}
        self.following = {}

    def postTweet(self, userId: int, tweetId: int) -> None:
        self.tweets.setdefault(userId, []).append((self.posted, tweetId))
        self.posted += 1

    def getNewsFeed(self, userId: int) -> list[int]:
        seen = list(self.tweets.get(userId, []))
        for other in self.following.get(userId, ()):
            seen += self.tweets.get(other, [])
        seen.sort(reverse=True)
        return [tweetId for _, tweetId in seen[:10]]

    def follow(self, followerId: int, followeeId: int) -> None:
        self.following.setdefault(followerId, set()).add(followeeId)

    def unfollow(self, followerId: int, followeeId: int) -> None:
        self.following.get(followerId, set()).discard(followeeId)
```

- Time: O(t log t) per feed, for `t` visible tweets; O(1) for the other calls
- Space: O(tweets + follows)

## Merge with a Heap

Every user's tweets are already in order, so the feed is a merge of sorted lists that can stop after
ten. The heap holds one candidate per person: their newest tweet not yet taken. Python's heap gives
the smallest first, so the time of a post is stored as a negative number.

```python
from heapq import heapify, heappop, heappush


class Twitter:
    def __init__(self):
        self.posted = 0
        self.tweets = {}
        self.following = {}

    def postTweet(self, userId: int, tweetId: int) -> None:
        self.posted += 1
        self.tweets.setdefault(userId, []).append((-self.posted, tweetId))

    def getNewsFeed(self, userId: int) -> list[int]:
        heap = []
        for person in self.following.get(userId, set()) | {userId}:
            posts = self.tweets.get(person)
            if posts:
                heap.append((*posts[-1], posts, len(posts) - 1))
        heapify(heap)
        feed = []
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
```

- Time: O(f + 10 log f) per feed, for `f` followed users; O(1) for the other calls
- Space: O(tweets + follows)

## Ten Tweets per User

A tweet with ten newer ones by the same person can never show up in a feed. A `deque` with a
maximum length drops it by itself, and then even gathering and sorting handles at most `10(f + 1)`
tweets.

```python
from collections import defaultdict, deque
from heapq import nlargest


class Twitter:
    def __init__(self):
        self.posted = 0
        self.tweets = defaultdict(lambda: deque(maxlen=10))
        self.following = defaultdict(set)

    def postTweet(self, userId: int, tweetId: int) -> None:
        self.posted += 1
        self.tweets[userId].append((self.posted, tweetId))

    def getNewsFeed(self, userId: int) -> list[int]:
        people = self.following[userId] | {userId}
        seen = (post for person in people for post in self.tweets.get(person, ()))
        return [tweetId for _, tweetId in nlargest(10, seen)]

    def follow(self, followerId: int, followeeId: int) -> None:
        self.following[followerId].add(followeeId)

    def unfollow(self, followerId: int, followeeId: int) -> None:
        self.following[followerId].discard(followeeId)
```

- Time: O(f) per feed; O(1) for the other calls
- Space: O(users + follows)

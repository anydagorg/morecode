Build the core of a small social network: people post, follow one another, and read a feed of what
is newest.

Write the class `Twitter`:

- `Twitter()` creates a network where nobody has posted or followed anyone.
- `postTweet(userId, tweetId)` records that the user posts the tweet `tweetId`.
- `getNewsFeed(userId)` returns the ids of the `10` most recent tweets posted by the user or by
  anyone the user follows, newest first. With fewer than `10` such tweets, it returns them all.
- `follow(followerId, followeeId)` makes the first user follow the second.
- `unfollow(followerId, followeeId)` makes the first user stop following the second.

Following someone already followed, or unfollowing someone not followed, changes nothing. A feed
shows all of a followed user's tweets, also those posted before the follow.

## Examples

**Example 1**

```
Input: calls = [["postTweet", 1, 11], ["getNewsFeed", 1], ["postTweet", 2, 22], ["follow", 1, 2], ["getNewsFeed", 1], ["unfollow", 1, 2], ["getNewsFeed", 1]]
Output: [null, [11], null, null, [22, 11], null, [11]]
```

Each call's result, in order; `null` for the calls that return nothing.

**Example 2**

```
Input: calls = [["postTweet", 3, 30], ["postTweet", 4, 40], ["postTweet", 3, 31], ["follow", 5, 3], ["follow", 5, 4], ["getNewsFeed", 5], ["getNewsFeed", 4]]
Output: [null, null, null, null, null, [31, 40, 30], [40]]
```

The order is that of posting, not of the ids. Following goes one way: user `4` does not see user
`3`'s tweets.

**Example 3**

```
Input: calls = [["getNewsFeed", 7], ["follow", 7, 8], ["getNewsFeed", 7], ["unfollow", 7, 9], ["postTweet", 8, 5], ["getNewsFeed", 7]]
Output: [[], null, [], null, null, [5]]
```

## Constraints

- `1 <= userId, followerId, followeeId <= 500`
- `0 <= tweetId <= 10^4`, and no two calls to `postTweet` use the same `tweetId`.
- `followerId != followeeId`
- At most `3 * 10^4` calls in total.

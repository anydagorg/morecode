## Hint 1

Keep two dictionaries: the tweets of each user, and the set of users each one follows. Tweet ids say
nothing about time, so number the posts yourself.

## Hint 2

Gathering every tweet a user can see and sorting them works. But the feed only needs `10`, and each
user's own list is already in order of time.

## Hint 3

Merge the lists from their newest ends with a heap: it starts with the latest tweet of each person,
and taking one from it adds the same person's next older tweet. Stop after `10`.

## Hint 4

No feed ever reaches past a user's `10` latest tweets, so the older ones can be thrown away.

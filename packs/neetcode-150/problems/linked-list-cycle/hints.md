## Hint 1

If you remember every node you have walked past, arriving at one of them again proves there is a
loop. Remember the nodes themselves, not their values, which may repeat. Can you do it without that
extra memory?

## Hint 2

Walk the list with two pointers at different speeds: one moves a node at a time, the other two.

## Hint 3

In a list that ends, the fast pointer reaches `None`. In a loop, it comes around and gains one node
on the slow pointer at every step, so the two must meet.

## Hint 1

There are only three values. Counting how many of each there are is already enough to rewrite the list, in two passes.

## Hint 2

Can you do it in one pass? Think of the list as three regions: zeros at the front, twos at the back, ones in between.

## Hint 3

Keep `low` (where the next `0` goes), `high` (where the next `2` goes) and `mid` (the item being looked at). Swap `0`s to `low`, `2`s to `high`.

## Hint 4

After swapping with `high`, do not advance `mid`: the item that arrived from the back has not been examined.

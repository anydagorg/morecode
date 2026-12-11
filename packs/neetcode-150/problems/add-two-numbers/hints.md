## Hint 1

Add the numbers the way you would on paper: from the ones digit upwards. The lists already start at
that end.

## Hint 2

Keep a `carry` between positions. A list that has run out counts as zeros from then on.

## Hint 3

Loop while either list has nodes **or** a carry is left, appending one digit each time behind a
dummy head.

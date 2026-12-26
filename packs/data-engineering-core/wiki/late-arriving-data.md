+++
title = "Late-arriving data and bridge tables"
topics = ["Data modeling"]
order = 6
+++

![Five things a plain load gets wrong: late, early and late-changed rows, shared orders and trees](visuals/latedim-cases.json)

A star is easy to load when everything arrives on time and has one owner. Real days are messier: a sale or a change comes late, a sale comes before its customer, or an order belongs to two classes.

## A late sale takes the old version

![A sale of 3 November arrives on 6 November and gets the customer's key of that day](visuals/latedim-sale.json)

A fact that arrives late is not a new event. Give it the keys of the versions that held when it happened, not of those that are current when it is loaded.

- **Look up by the event's day**, in every type 2 dimension.
- **The date key** is the day of the sale too, so it counts in the right month.
- **Numbers already reported change**, so tell the people who read them.

> **More detail.**
>
> - A closed month is another case: count the sale where finance books it, and keep the day it was made in a second date key.
> - A load that only rewrites today would miss it. Summaries of the old day have to be built again, with a [backfill](wiki:idempotency-and-backfills).
> - Events that come late in a stream are another matter: see [Event time, windows and late data](wiki:event-time-and-windows).

## A sale before its customer

![A sale of a new customer gets a placeholder row, which the nightly customer list later fills in](visuals/latedim-placeholder.json)

Sometimes the fact comes first. Rather than hold it back, add a row for that customer with nothing but the shop's number, and fill the row in when the details arrive.

- **A row for each missing customer**, unlike the one ["unknown" row](wiki:dimension-tables#a-row-for-unknown).
- **Filled in place**: not a new version, as "not known" was never a fact.
- **Flag it**, with a column such as `is_placeholder`, so that the next load fills it.

> **More detail.**
>
> - Microsoft's documentation for Fabric calls such a row an **inferred member**.
> - In a type 2 table, let its valid from be early enough to cover that first sale.
> - The next sale of customer 931 must find this row, or a second one is made.
> - A placeholder that is never filled points to a fault in the source. [Count them](wiki:data-quality-checks) and look.

## A correction splits a version

![A supplier's row is cut in two at 1 October, and a sale of 12 October moves to the new row](visuals/latedim-split.json)

A change can be learned long after it happened. Cut the version that held then, give the rest of its days to a new row, and move the facts of those days to the new key.

- **The old row ends** where the change began.
- **Later versions** take the new value too, if it was still true when they began.
- **Facts move**: those dated inside the new row's days get its key.
- **Not type 1**: the old supplier was right until 1 October, and stays until then.

> **More detail.**
>
> - Updating fact rows is the costly part, as a warehouse may have to rewrite large blocks of them.
> - Totals by supplier for those days have to be built again, those of row 5003 too.
> - To repeat an older report as it was, keep two pairs of dates, when a value was true and when you learned it (**bitemporal**), and the facts' old keys.
> - A dbt snapshot only closes the current version and adds a new one. Databricks' `AUTO CDC` can insert a late change into type 2 history, but the keys in facts are still yours to move.

## One order for two classes

![An order of €120 shared by two classes is joined once for each, and sums to €240](visuals/latedim-twice.json)

Sometimes one fact has several values of a dimension, such as an order that two classes share. A plain join repeats the fact once for each, and every sum counts it again.

- **Many-to-many**: an order has many classes, and a class has many orders.
- **`sales` keeps its grain**, with one key that stands for the group of classes.
- **A bridge table** lists the classes in each group.

> **More detail.**
>
> - Other cases: a gift that two people pay for, a parcel that two couriers carry.
> - Orders shared by the same classes can point to the same group.

## A bridge table with weights

![A bridge gives 4A a weight of 0.75 and 4B one of 0.25, so the €120 is shared as €90 and €30](visuals/latedim-weights.json)

Give each row of the bridge a weight, and make the weights of each group add up to 1. A sum of amount × weight then comes out at what was really sold.

```sql
SELECT b.class, SUM(s.revenue * b.weight) AS revenue
FROM sales s
JOIN class_bridge b ON b.group_key = s.group_key
GROUP BY b.class;
```

- **The business sets the weights**: equal parts, or by what each one took.
- **Test in the load** that the weights of every group add up to 1.
- **Without weights**, say that the report counts who took part, and don't total it.

> **More detail.**
>
> - If the members of a group change over time, the bridge needs valid-from and valid-to dates.
> - Power BI's guidance also uses a bridge table to relate two dimensions many-to-many.

## A bridge for a tree of any depth

![A tree of four categories, and a bridge with a row for each category and each one under it](visuals/latedim-tree.json)

Categories inside categories have no fixed depth. A bridge with a row for each category and each one under it lets one join find all that is below any of them.

```sql
SELECT SUM(s.revenue)
FROM sales s
JOIN product p ON p.product_key = s.product_key
JOIN category_bridge b ON b.below = p.category
WHERE b.above = 'Writing';
```

- **Pick one category above**, or a sale counts once for its own category and once for each one over it.
- **Any depth**, with the same query.
- **The pipeline rebuilds it** when the tree changes.
- **A fixed depth** needs no bridge: a column for each level is simpler.

> **More detail.**
>
> - `steps` says how far down: 0 for the category itself, 1 for those right under it. A filter on it gives one level.
> - Many databases can walk a tree at query time with a recursive `WITH` query. The bridge does that work once, when the data is loaded.

+++
title = "Design bank account balances"
topics = ["Case studies"]
order = 4
+++

![Account 3308 on four evenings: €500, €175, €175 on a day when nothing happened, and €2,075](visuals/bank-evenings.json)

A bank wants each account's balance at the end of any day, and totals it can defend to an auditor. **Lowmere Bank** is made up, and so are its customers and numbers. It has one currency, the euro, and 800,000 accounts.

## Requirements

![Four questions to answer, and three to leave out](visuals/bank-scope.json)

"Defend" is the word to ask about. Here it means three things: every total can be taken apart into its entries, it agrees with the bank's own system, and what was reported once can be shown again.

- **Exact**: to the cent, for every account.
- **Fresh**: yesterday evening, by 06:00.
- **Kept**: any evening of the last 2,000 days.

> **More detail.**
>
> - "May this card pay now?" is answered by the bank's **core system**, the database that books the payments. A copy from last night must not decide it.
> - Ask whose midnight ends a day. Lowmere has one time zone, so there is one.
> - How long to keep the data, and who may see it, are rules to ask for. Don't guess them.

## Sources and scale

![A day has 1.5 million entries and 800,000 balances, and 300,000 accounts move](visuals/bank-scale.json)

The core system has two things to read: the entries, and each account's balance now. An **entry** is one amount booked on one account. Six accounts in ten have none on a normal day.

- **Entries**: 3.0 billion in 2,000 days.
- **Balances**: 1.6 billion, one for each account and evening.
- **So a balance every evening** is not the larger table here.

> **More detail.**
>
> - 1.6 billion rows × 4 columns × 8 bytes = 51 GB before compression. That is little for a warehouse.
> - 500,000 are current accounts, 240,000 savings and 60,000 loans.
> - If only accounts that moved got a row, it would be 300,000 a day. Then "the balance on Wednesday" is the last row before it, and a missing row could also be a fault. [Inventory snapshots](wiki:design-inventory-snapshots#billions-of-rows-that-hardly-change) weighs the two.

## Data model

![Two pairs of entries that each add up to zero, and the balances of two accounts on Monday and Tuesday](visuals/bank-tables.json)

Money moves from one account to another, so each payment has at least two entries, and together they are zero. The bank has accounts too, such as the one for fees. The balances are what the entries add up to.

- **`entries`**: one row is one amount on one account. Rows are added, and never changed.
- **`daily_balances`**: one row is one account on one evening, as known on one day.
- **`account_holders`**: one row is one holder of one account.

> **More detail.**
>
> - They are a [transaction table and a periodic snapshot](wiki:fact-tables). A balance [adds up over accounts, and not over days](wiki:fact-tables#what-may-be-added-up).
> - Store amounts in an exact decimal type, such as `NUMERIC`, or as whole cents. In floating point, ten times 0.10 added one by one gives 0.9999999999999999.
> - A plus is what the bank owes the customer, a minus what the customer owes the bank. So a loan's balance is below zero.
> - An entry has two days, one on which it was **booked** and one for which it **counts**. They are mostly the same. The third deep dive needs both.

## Pipeline design

![Tuesday's entries are loaded, added to Monday's balances, compared with the core system and only then published](visuals/bank-night.json)

The night begins when the core system closes the day. Each evening is built from the one before it, compared, and then published as a whole.

- **Wait for the close**, and [not for a time on the clock](wiki:orchestration#waiting-for-a-file).
- **Compare first, publish second.** A late report is better than a wrong total.
- **Run again**: until it is published, the night's work is [replaced, not added to](wiki:idempotency-and-backfills).

> **More detail.**
>
> - "Closed" is a mark that Lowmere's core system sets, with the number of entries of that day. The load checks that number too.
> - Payments after midnight are booked on Wednesday, so the core's balance at 00:40 may hold some already. Take those entries off again before you compare it with Tuesday evening.
> - The new evening is written to a [staging table](wiki:loading-data#staging-then-swap) first.
> - Everything here is from one night's read. A [log of changes](wiki:change-data-capture) would be fresher, and nobody has asked for that.

## Quality and operations

![A gap of €20 is followed from the total to current accounts, to account 4417, to one missing card payment](visuals/bank-check.json)

The core system knows the right answer for every account, so compare every account. One total says that something is wrong, and the levels below it say where.

- **Entries add up to zero** over all accounts, the bank's own included.
- **Every account has a row** every evening, from the day it opened.
- **No gap is too small.** €20 can be one mistake, or a large plus and a large minus.

> **More detail.**
>
> - Keep the result of each night's comparison, with the time and the number of accounts. It is the evidence that somebody will ask for later.
> - Never repair a balance by hand. Load the entry that is missing, and build the day again. For a fault that is older than a night, see [Failure and recovery](wiki:failure-and-recovery#a-bad-deploy-a-week-later).
> - [Restrict](wiki:privacy-and-access#row-and-column-rules) who can read these tables, and note who did. They say a lot about people.

## Deep dives

### Do the entries and the balance agree?

![Entries read at 00:40:00 and a balance read at 00:40:20 are €60 apart, and in one transaction they agree](visuals/bank-read.json)

A bank doesn't stop while you read it. Two reads, one after the other, show two different moments, and the gap between them looks like a fault. Read both as of one moment.

- **In PostgreSQL**: one transaction at `REPEATABLE READ`. The default level gives each query a moment of its own.
- **Nobody has to wait**: there, reading doesn't block a payment.

> **More detail.**
>
> - `BEGIN ISOLATION LEVEL REPEATABLE READ, READ ONLY;` then both queries, then `COMMIT;`. The moment is that of the first query.
> - Another way: the core system gives each balance with the number of that account's last entry in it. One number for all accounts isn't safe, as [a lower one can be committed later](wiki:incremental-extraction#the-row-that-commits-late).
> - Read from a [replica](wiki:transactions-vs-analytics) if you can. It may be a little behind, and that does no harm once it has the close and both reads see the same moment.

### Joint accounts, counted once

![Three accounts with €1,400 become €3,200 when each is joined to its holders](visuals/bank-joint.json)

One account can have several holders, so the holders are in a table between the two. For a total of the bank, leave that table out. Every join to it repeats the balance once for each holder.

![Shares of a third each add up to €1,400, while what each person can use has no sum](visuals/bank-shares.json)

"What does Ida hold?" has two right answers. Her share adds up over people. What she can use doesn't. Put the word in the report, or somebody will add up the wrong one.

- **The money of one branch's customers?** Take each account once if any holder fits: `WHERE EXISTS`, and not a join.
- **Holders change**: keep from and to, and take those of the evening you ask about.

> **More detail.**
>
> - Equal shares are this bank's rule for its reports, and each holder may use the whole account. Who owns the money in it is a legal question.
> - This is a [bridge table with weights](wiki:late-arriving-data#a-bridge-table-with-weights). Test every night that the shares of each account add up to 1.
> - €100 for three people is €33.33 each, and a cent is left. Give it to one of them by a fixed rule, or the shares don't add up to the total.

### A correction to a closed day

![Friday's correction adds an entry for Tuesday to the account, and a second version of three evenings, beside the first ones](visuals/bank-correct.json)

A correction is a new pair of entries with two days: booked on Friday, counting for Tuesday. Every evening from Tuesday on gets a second version. Nothing is written over.

![Tuesday's balance is €175 as known until Thursday, and €200 as known on Friday](visuals/bank-asof.json)

So "Tuesday's balance" is two questions: what we said then, and what we know now. The difference between the two is a list of entries, and that list is what you show the auditor.

```sql
SELECT balance FROM daily_balances
WHERE account = 3308 AND day = DATE '2026-09-15'
  AND known_on <= DATE '2026-09-15'  -- as we said then
ORDER BY known_on DESC
LIMIT 1;
```

> **More detail.**
>
> - `known_on` is the last booking day that a version takes in. Tuesday's first version says Tuesday, though it is built after midnight.
> - Leave the line with `known_on` out for the balance as we know it now.
> - Friday's evening is Thursday's new version, plus Friday's entries that count for Friday. The +€25 is in Thursday's already.
> - Keeping both days is called **bitemporal**: when something was true, and when you learned it. [Inventory](wiki:design-inventory-snapshots#who-is-right-when-they-disagree) takes a simpler way: it builds the old day again, and uses the open month only once finance has closed that one.
> - A total "as known on Tuesday" takes, for each account, its last version of that day or earlier. A total over all versions would count some accounts twice.
> - Few accounts are corrected in a night, so second versions add little. Each needs a row for every evening since the day it counts for.

### Many kinds of accounts

![daily_balances with all accounts, and a table each for current accounts, savings and loans](visuals/bank-kinds.json)

A loan has a next payment, a savings account a rate, and neither has an overdraft limit. Keep what all of them share in one table, and give each kind a second one with the same account and day.

- **All accounts**: one question, one table.
- **One kind**: take one version of each balance, then join its table.
- **Mind the sign**: savings of €1,200 million and loans of €1,800 million owed are two totals, and not one.

> **More detail.**
>
> - The three kinds have 3, 2 and 4 columns of their own, so 9 in one wide table. A current account would fill 3 of them.
> - In a [column store](wiki:row-vs-column-storage) empty cells take little space. The trouble is their meaning: is an empty rate missing, or does the account have none?
> - What stays the same for months, such as a notice period, belongs with the account and not in a row for every day.
> - A new kind of account is a new table. The old ones, and the reports on them, stay as they are.

### The whole design

![The final design: entries, balances made from them and compared, holders, and a table for each kind](visuals/bank-design.json)

The entries are the truth, and a balance is a sum of them that has been checked.

> **More detail.**
>
> - **What to say in order**: entries that are only added, a balance for every evening, one moment for both reads, each account compared, and two days on every entry.
> - **Expect a follow-up on an average**: for the average balance of a month, divide by all its days. Days without an entry count too.
> - **Expect a follow-up on currencies**: keep the amount and its currency, and convert with the rate of that day in a column of its own. Never add up two currencies.
> - **Expect a follow-up on size**: ten times the accounts are ten times the rows, and one evening is one partition.

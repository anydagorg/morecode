+++
title = "Design a customer 360"
topics = ["Case studies"]
order = 7
+++

![Vera is 5521 in the web shop, card 640 in the shops, 302 in the newsletter and H-415 at the help desk; together that is one customer with €95 of purchases](visuals/cust-view.json)

Marketing, support and sales each know a different customer, and they want one. That is a **customer 360**: a person's whole story with the company in one place. The company is [Quillby](wiki:data-case-studies#the-shops-in-these-designs), whose shops now have a club card.

## Requirements

![Four questions to answer, and three to leave out](visuals/cust-scope.json)

Ask what will be done with a profile, since that says which mistake is worse. Here people read it and write to customers. So a wrong join shows one person's purchases to another, while a missed one only leaves a story in two halves.

- **Fresh**: yesterday, by 07:00. A "no" to a mailing counts at once.
- **Careful**: when in doubt, two customers and not one.
- **Reversible**: every join can be taken back.

> **More detail.**
>
> - If the profiles only fed a yearly count, a wrong join and a missed one would weigh about the same. A fraud team may even prefer to join too many.
> - The help desk can still ask "Is this card yours too?" That is the best match of all.
> - What may be collected and joined, and for what, is for the company's lawyers or its data protection officer to say. This page shows what a design makes possible.

## Sources and scale

![Two million accounts, 900,000 addresses, 800,000 cards and 300,000 contacts are 2.9 million customers](visuals/cust-scale.json)

Four systems, and each gives out numbers of its own. The records are few: 4.0 million of 500 bytes are 2 GB. The **pairs** are many. To compare each record with every other would be 8 million million comparisons.

- **So compare only likely pairs**: those with the same phone, or the same postcode and first letter of the name.
- **About ten for each record**, 40 million in all.

> **More detail.**
>
> - This is called **blocking**. A pair that shares none of these is never compared, so use several rules, each for another kind of mistake.
> - 4.0 million × 4.0 million ÷ 2 = 8 × 10¹².
> - A night brings 12,000 new or changed records, and only their pairs are compared again.
> - All of these numbers are assumptions, and so are the points and limits below.

## Data model

![source_people has a row for each record, links says whose it is, and customers has a row for each person; purchases go through links](visuals/cust-tables.json)

Keep three things apart: what the systems said, who we think it is, and the profile that follows. The middle one is a guess, so it has a table of its own.

- **`source_people`**: one row is one record of one system, as it came.
- **`links`**: one row says that a record belongs to a customer, from when, until when and why.
- **`customers`**: one row is one person, made from the two.
- **`consents`**: one row is what one record answered, for one purpose.

> **More detail.**
>
> - `purchases` puts web orders and receipts with a card under each other, each with its system and its number there.
> - **The other way** is to write the customer into each purchase. Queries are then simpler, and each corrected match means changing purchases. Here a view does the join. The current links take about 64 MB, small enough to [broadcast](wiki:joins-at-scale#broadcast-the-small-table) with a hint.
> - "Why" is the rule and its points, or who decided. When a rule turns out bad, that finds its links.
> - It is the [conformed customer](wiki:conformed-dimensions#matching-one-customer-in-two-systems) of the lessons, with a history of the matching.

## Pipeline design

![Card 880 is loaded at night, gets 8 points, and begins as customer 42 of its own](visuals/cust-night.json)

The profiles are made at night, from records and links. Nobody edits a profile, so making it [a second time](wiki:idempotency-and-backfills) gives the same. What people decide goes into `links`, and the next night respects it.

- **A person's decision wins** over a rule, also tomorrow.
- **A number stays**: customer 40 is 40 for good, even if records join or leave.

> **More detail.**
>
> - When two customers become one, keep the older number, and note where the other one went. Lists that people saved still find it.
> - Links are looked at again only for records that changed. A whole new round, after a new rule, is run beside the old one and compared first.
> - Whoever wants a match within minutes can compare each new record as it comes. The night is the simpler start.

## Quality and operations

![After a new rule there are 20,000 customers fewer than the night before, and one of them has 412 cards under 398 names](visuals/cust-check.json)

Bad matching makes no error. It shows in two places: the number of customers, which should grow a little each night, and the largest customers. Check both [before you publish](wiki:data-quality-checks#check-before-you-publish).

- **A sudden fall** means that people were joined.
- **One customer with hundreds of records** is a value that many share.
- **A sample**: each week someone looks at 200 new links and counts the wrong ones.

> **More detail.**
>
> - Keep a list of values that prove nothing: the shop's own phone, `none@none.example`, a birthday on 1 January 1900.
> - A sample of links finds wrong joins. For missed ones, sample pairs that were just below the limit.
> - Joins spread: if A fits B and B fits C, all three are one customer, even if A and C have nothing in common. Look at large groups for that too.

## Deep dives

### Matching people across systems

![An equal email joins two of Vera's records, but not Viktor's and Vera's, who share a family's address](visuals/cust-match.json)

Begin with **exact** matches on a cleaned value, such as an email in small letters. They settle most of it. But an address belongs to a mailbox and not to a person, so the names mustn't speak against it.

![Card 640 has 11 points and is joined, card 880 has 8 and is looked at, and card 655 has 2 and stays apart](visuals/cust-score.json)

For the rest, give **points** for what is equal, and take some off for what differs. Between "join" and "apart" leave a middle, for people to decide.

- **A street and a home phone** say household, not person.
- **A phone number** can be given to somebody new later. Note when each was last confirmed.

> **More detail.**
>
> - An equal field is worth more the rarer its value is: two people called Berg say less than two with the same mobile number. Tools such as **Splink** work weights out from the data and give a probability. That a rare value counts for more is a setting that you turn on there.
> - In the USA a home number may go to someone else 45 days after it was cut off. An old record and a new one with that number can be two people.
> - Clean with care. In `@gmail.com` addresses the dots before the @ don't count. In a company's addresses at Google, and elsewhere, they can. Don't make two addresses into one that aren't.
> - 655 is another Vera Berg, in Ghent.

### Undoing a wrong match

![Card 880 is linked to Vera for two days and then to Viktor, and every link stays in the table](visuals/cust-undo.json)

For two days Vera's profile showed the gold pen that Viktor had bought for her. The repair is one link that ends and one that begins. Also note "880 is **not** Vera", or the next one to look may join them again.

What we reported about persons changes: Vera falls from €154 to €95, and Viktor rises from €20 to €79. The shop's total stays. Since links have times, both answers can be given:

```sql
SELECT l.customer_id, SUM(p.amount) AS spent
FROM purchases p
JOIN links l ON l.system = p.system AND l.record_no = p.record_no
WHERE l.linked_on <= DATE '2026-12-17'     -- the links as they were then
  AND (l.ended_on > DATE '2026-12-17' OR l.ended_on IS NULL)
GROUP BY l.customer_id;
```

> **More detail.**
>
> - For the answer as we know it now, take the links with no end, also for old purchases. The card was Viktor's all along.
> - Take only purchases up to that day as well, if you want the old report again.
> - Tables made from the links, such as customers by spending, have to be made again. So do both profiles, with their history.
> - What has left the building can't be undone. Keep a list of which mail went to whom, so that you know whom to tell.
> - Had the two records been merged into one row, there would be nothing to go back to.

### A profile that changes often

![Each field has its source and its own rule for the old value; a version for each change of spending would be 51 million rows a year](visuals/cust-fields.json)

The systems disagree, so say for **each field** who wins. Take fields that belong together from one record. A phone number from one, and the day it was last confirmed from another, make an old number look fresh.

- **Few changes that reports need**: [a version each](wiki:slowly-changing-dimensions#type-2-add-a-row-for-each-version), such as the address.
- **Changes with every purchase**: leave it out of the versions, and store it once a month.

> **More detail.**
>
> - 70,000 purchases × 2 × 365 = 51.1 million: "bought in the last 90 days" changes when a purchase comes and again when it drops out.
> - Choose by how a field came about. An address to which a parcel was delivered last week is better than a newer one that somebody typed in at a till.
> - The profile's history is made from records and links too, so keep the versions of `source_people`. After an undo, both histories are made again.
> - "The address on that day" and "the address as we knew it on that day" are two questions, as in [late-arriving data](wiki:late-arriving-data#a-correction-splits-a-version).

### Personal data, consent and deletion

![Vera's answers on two dates for two purposes, and what they allow on 12 and on 17 December](visuals/cust-consent.json)

A consent is no field of a person. It is an **answer to one question, at one time**. Keep them all, let the last one count for its purpose only, and look just before you send. No answer is a no.

![Vera's four records are deleted in the systems, then in the warehouse and the copies, and card 640 isn't loaded again](visuals/cust-delete.json)

For a deletion, the links are the map: they say where the person is. It has to reach the sources, the warehouse, the links and every copy, and it has to hold when an old file is loaded again.

> **More detail.**
>
> - The links show only what the matching found. Before you delete, settle the person's doubtful pairs, and search for their email and phone.
> - **When two records are joined**, a yes doesn't move over. Vera's yes was for one address, and it isn't Viktor's.
> - The mailing's "stop" link writes to `consents` directly, not with the nightly run.
> - **Who decides**: whether orders have to be kept for the tax office, and in which form, is a question for lawyers. The design can do both: delete them, or keep them with nothing that leads to a person. Quillby is assumed to keep them, without the card or account number. Her rows in `consents` belong to the same question, as they may be the proof that a mail was allowed.
> - The GDPR gives a right to deletion in the cases that it lists, with exceptions, such as a legal duty to keep something. It asks for an answer within one month as a rule. For consent, the company has to be able to show it, and taking it back must be as easy as giving it.
> - A deleted row can live on in old versions of a table. In Delta Lake they stay until `VACUUM` runs, which by default removes only unused files older than 7 days. With deletion vectors on, the files have to be written again first (`REORG TABLE … APPLY (PURGE)`). Backups need a date of their own, and the stop list must be used after a restore.
> - A stop list of numbers lets the person come back: a new account has a new number. Even such a list may count as personal data, so it holds as little as it can.
> - The same links answer "What do you know about me?"

### The whole design

![The final design: records, matching, links and profiles, with doubts for people and consents apart](visuals/cust-design.json)

Records are facts, and links are beliefs. Keep them apart, and you may change your mind.

> **More detail.**
>
> - **What to say in order**: which mistake is worse, records and links apart, exact first and then points, doubts to a person, an undo with its dates, a rule for each field, consent for each purpose, and deletion by the links.
> - **Expect a follow-up on households**: that is another group of the same records, with links of its own. Don't join the people for it.
> - **Expect a follow-up on visits**: a [session](wiki:design-clickstream#a-visitor-who-signs-in-halfway) with a sign-in has the account's number, so it takes the same way. One without stays without a name.
> - **Expect a follow-up on models**: features for each customer come from here, in [a feature store](wiki:design-feature-store).

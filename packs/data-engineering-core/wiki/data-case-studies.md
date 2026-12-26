+++
title = "Case studies"
topics = ["Case studies"]
overview = "Whole data designs, from the questions people ask to the checks at night"
+++

![The six steps of a data case study, from the requirements to the deep dives](visuals/studies-map.json)

Each case study is one interview question: here is a business, design its data. They all take the same six steps, so after a few you only have to learn what is new in each.

- **Try it first.** Take 45 minutes and a blank page before you read on.
- **Say what one row is.** Do it aloud, before you name a tool or draw a column.
- **Look for the bad day.** Ask what happens when data comes late, comes twice or doesn't agree.

> **More detail.**
>
> - The case studies use what the other sections teach, and link back to them.
> - They differ from those of [System design](wiki:case-studies), which build the app itself. Here the app exists, and the question is what its data can tell.
> - Your design can differ from ours and still be right. Compare the reasons.

## The shops in these designs

![Quillby's web shop has 40,000 orders and €1.0M a day, and its 400 shops 100,000 receipts and €1.5M](visuals/studies-quillby.json)

[Quillby](wiki:data-foundations#the-shop-in-these-lessons), the made-up web shop of the lessons, gets bigger here: it also has 400 shops in the towns of its 10 countries. The web shop's numbers stay as they were.

- **A shop** has two tills and 250 receipts a day, with three lines each.
- **The same products**: all 5,000, on the web and in every shop.
- **The same months**: the examples are from November and December 2026.

> **More detail.**
>
> - 400 shops × 250 receipts × 3 lines = 300,000 lines a day. At €5 a line, that is €1.5M.
> - Stock lies in the two warehouses, Berlin and Lyon, and in the stock rooms of the shops.
> - Real shops are not all alike. Even numbers make the sums easy to follow.

## The designs

- [Design a retail sales warehouse](wiki:design-retail-sales): what one row is, what didn't sell, and a till that sends its day late.
- [Design inventory snapshots](wiki:design-inventory-snapshots): a number that can't be added up over days, in rows that hardly change.
- [Design an orders pipeline with CDC](wiki:design-orders-pipeline): every change of an order within minutes, in the right order, deletes too.
- [Design bank account balances](wiki:design-bank-balances): balances that agree with their entries, joint accounts, and a correction to a closed day.
- [Design clickstream analytics](wiki:design-clickstream): visits made out of single clicks, visitors who sign in halfway, robots, and where people leave.
- [Design a real-time dashboard](wiki:design-realtime-dashboard): the last hour within seconds, a minute that is still open, and the books that win the next day.
- [Design a customer 360](wiki:design-customer-360): one person in four systems, a wrong match taken back, consent, and a deletion that lasts.
- [Design a feature store](wiki:design-feature-store): numbers for a model, as they were known then and as they are now, from one definition.

+++
title = "Foundations"
topics = ["Foundations"]
overview = "The vocabulary and habits behind every system design interview"
+++

A system design interview asks you to take an open problem, such as "design a ticket booking
service", and turn it into a working architecture while talking through your choices. There is no
single right answer. The interviewer is watching how you gather requirements, shape a design, and
react when the problem moves.

Most questions sit in product design or infrastructure design. You decide what the product does,
which requirements matter, and how the servers, storage and network satisfy them. Low-level code
design, front-end detail, applied machine learning and ML infrastructure belong to other kinds of
interview, though the fundamentals here still help you talk about them.

## How the interview is assessed

Interviewers usually look for four things.

**Problem navigation.** Can you gather the requirements, cover the whole problem instead of
getting stuck on one component, unblock yourself when you are unsure, and finish with a system
that works?

**Solution design.** Is each decision justified? Do you see where the system needs to scale or
change for performance? Is the design organised enough for someone else to follow?

**Technical excellence.** Do you know the technologies and hardware available, and when to use
them? Can you recognise common patterns and apply the right one?

**Communication and collaboration.** Can you explain complex ideas plainly, take feedback without
getting defensive, and keep the interviewer involved?

## What this lesson covers

The parts move from the underlying technology upward, then back to the interview itself:

- [Networking](wiki:networking): layers, protocols, load balancing and failures.
- [API design](wiki:api-design): REST, GraphQL, RPC, pagination, security and versioning.
- [Data modeling](wiki:data-modeling): database models, schemas, normalization and how to choose.
- [Database indexing](wiki:database-indexing): why indexes help, what they cost, and the main
  index types.
- [Caching](wiki:caching-basics): where caches sit, how they stay fresh, and what goes wrong.
- [Sharding](wiki:sharding): splitting data across machines, choosing a key, and the hard parts.
- [Consistent hashing](wiki:consistent-hashing-basics): a hash ring that moves as little data as
  possible when servers change.
- [CAP theorem](wiki:cap-theorem): consistency against availability when the network splits.
- [Back-of-the-envelope estimation](wiki:back-of-the-envelope): the numbers that tell you whether
  a design will hold.
- [The interview guide](wiki:interview-guide): a step-by-step way to spend the interview time.

## How to practise

Do not try to memorise a single architecture. Practise asking what the system must do, saying out
loud what you are leaving out, and choosing the simplest design that meets the requirements. When
you name a component, say what it buys you and what it costs. That habit shows up in every part of
the assessment above.

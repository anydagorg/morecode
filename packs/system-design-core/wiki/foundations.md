+++
title = "Foundations"
topics = ["Foundations"]
overview = "The vocabulary and habits behind every system design interview"
+++

![One call goes from a browser to a database, and each stop names the parts of this topic about it](visuals/map-request.json)

A system design interview gives you an open problem, such as "design a ticket booking service". You turn it into a working architecture and talk through your choices.

- **No single right answer.** The interviewer watches how you work.
- **What they watch**: how you gather requirements, shape a design, and react when the problem moves.
- **What you decide**: what the product does, which requirements matter, and how the system meets them.

> **More detail.**
>
> - Most questions sit in product design or infrastructure design. The system that meets the requirements is made of servers, storage and network.
> - Low-level code design, front-end detail, applied machine learning and ML infrastructure belong to other kinds of interview. The fundamentals here still help you talk about them.

## How the interview is assessed

![Four things: problem navigation, solution design, technical excellence and communication](visuals/map-assessment.json)

Interviewers usually look for these four things. Each one is a question you can ask yourself while you practise.

- **Problem navigation**: do you cover the whole problem and finish with a system that works?
- **Solution design**: is each decision justified?
- **Technical excellence**: do you know the technologies, and when to use them?
- **Communication and collaboration**: can you explain complex ideas plainly?

> **More detail.**
>
> - **Problem navigation**: gather the requirements, do not get stuck on one component, and unblock yourself when you are unsure.
> - **Solution design**: see where the system needs to scale or change for performance. Keep the design organised enough for someone else to follow.
> - **Technical excellence**: know the hardware available as well as the technologies. Recognise common patterns and apply the right one.
> - **Communication and collaboration**: take feedback without getting defensive, and keep the interviewer involved.

## What this lesson covers

The parts move from the underlying technology upward, then back to the interview itself.

- [Networking](wiki:networking): layers, protocols, load balancing and failures.
- [API design](wiki:api-design): REST, GraphQL, RPC, pagination, security and versioning.
- [Data modeling](wiki:data-modeling): database models, schemas, normalization and how to choose.
- [Database indexing](wiki:database-indexing): why indexes help, what they cost, and the main index types.
- [Caching](wiki:caching-basics): where caches sit, how they stay fresh, and what goes wrong.
- [Sharding](wiki:sharding): splitting data across machines, choosing a key, and the hard parts.
- [Consistent hashing](wiki:consistent-hashing-basics): a hash ring that moves as little data as possible when servers change.
- [CAP theorem](wiki:cap-theorem): consistency against availability when the network splits.
- [Back-of-the-envelope estimation](wiki:back-of-the-envelope): the numbers that tell you whether a design will hold.
- [The interview guide](wiki:interview-guide): a step-by-step way to spend the interview time.

## How to practise

![A cache in a booking service: what it buys is speed, what it costs is an old copy and one more thing that can fail](visuals/map-tradeoff.json)

When you name a component, say what it buys you and what it costs. That habit shows up in every part of the assessment above.

- **Ask** what the system must do.
- **Say out loud** what you are leaving out.
- **Choose** the simplest design that meets the requirements.
- **Do not memorise** a single architecture.

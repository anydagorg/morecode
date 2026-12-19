+++
title = "The interview guide"
topics = ["Foundations"]
order = 10
+++

Most candidates who fail a system design interview never deliver a working system. Interviewers often call this weak time management; usually the hour went to the wrong places. A fixed sequence of steps with rough timings keeps attention on what is graded and gives you a route back when stuck. In a 45-minute interview these steps take about 40 minutes, leaving time for a wrap-up.

## Requirements (about 5 minutes)

The opening minutes establish what you are building. Talk to the interviewer as you would a product manager: ask targeted questions, check assumptions, and write down anything they ask you to assume.

### Functional requirements

Functional requirements are the core features, written as "Users should be able to..." statements, plus what shows up on screen. For Twitter: post tweets, follow other users, and see tweets from people you follow.

Keep the list short and prioritized. Three or four features is enough, and interviewers grade your ability to focus. Say which obvious features are out of scope, such as notifications or direct messages, and ask whether any need to be included.

### Non-functional requirements

Non-functional requirements are qualities, written as "The system should..." Quantify each and tie it to a part of the system: "low latency" says little, while "the feed renders in under 200 ms" gives a target. Pick the three to five that matter most from this checklist:

- **CAP**: does the system favor availability or consistency during a partition? Partition tolerance is a given in a distributed system. See [CAP theorem](wiki:cap-theorem).
- **Latency**: response time targets, especially for requests that do real work. An example target is under 200 ms on the main read path.
- **Scale**: users and growth, such as 1M active users today and the planned scale in 3, 6 and 12 months. Note the read/write ratio and any bursty traffic around specific times or events.
- **Environment and bandwidth**: limited clients such as mobile devices on low battery or a 3G connection.
- **Durability**: how much data loss is acceptable; a social network tolerates more than a bank.
- **Security**: authentication, access control and data protection.
- **Fault tolerance**: redundancy, failover and recovery when components fail.
- **Compliance**: data protection laws and industry regulations.

### Capacity check

You do not need a full estimation pass up front. Say you will do the math when a number can change a design choice. For a trending-topics TopK system, estimating the topic count decides whether one min-heap fits on a single instance or the work must be sharded. See [Back-of-the-envelope](wiki:back-of-the-envelope).

## Core entities (about 2 minutes)

List the main entities your system exchanges through the API and stores. Pull them from the functional requirements: who are the actors, and what nouns or resources does each feature touch? For Twitter the list is User, Tweet and Follow. Clear names become terms for the rest of the interview.

Do not build the full data model yet. You do not know which fields each request writes until you design the paths. A short bulleted list marked as a first draft is enough; the fields come later alongside the stores. See [Data modeling](wiki:data-modeling).

## API contract (about 5 minutes)

The API turns functional requirements into endpoints that the high-level design will walk through one at a time. Choose the protocol quickly.

REST is the default. Use HTTP verbs (`GET`, `POST`, `PUT`, `DELETE`) on plural resource names, and derive the current user from the auth token, never from the request body or path.

```text
POST /v1/tweets              body: {"text": string}
GET  /v1/tweets/{tweetId}    -> Tweet
POST /v1/follows             body: {"followee_id": string}
GET  /v1/feed                -> Tweet[]
```

Use WebSockets or Server-Sent Events for features that need the server to push updates in real time. Design the core REST API first, then add the real-time channel. Use gRPC for internal service-to-service calls where latency matters. See [API design](wiki:api-design) and [Networking](wiki:networking).

## Data flow (optional, about 5 minutes)

For data-processing systems, write the sequence that turns input into output. A web crawler runs: fetch seed URLs, parse HTML, extract URLs, store data, repeat. This list feeds the components you draw next. Skip the step when the system only answers CRUD requests.

## High-level design (10 to 15 minutes)

Here you satisfy the functional requirements. Start with the simplest design that supports the API, then address its limitations one by one. That keeps a working system on the board at all times: if time runs out during deep dives, something complete is still delivered.

Go endpoint by endpoint and draw only the components on that request's path: client, load balancer, service, cache, store, queue. Say what data moves and what state changes at each hop. When the request reaches the persistence layer, write the entity and its key properties next to the store. Skip obvious columns like `User.name` or `User.email`; record the keys and fields the design depends on, and ignore types.

When you spot a possible improvement, such as a cache or queue, note it on the board and keep going. Adding complexity early is a common way to run out of time with nothing finished. The deep dives use those notes; see [Caching](wiki:caching-basics) and [Sharding](wiki:sharding).

For Twitter, posting a tweet writes to the tweets store, following writes to the follows store, and `GET /v1/feed` reads tweets from everyone the user follows. That is a working design with a read path to optimize later.

## Deep dives (about 10 minutes)

Harden the design against the non-functional requirements. Go through your list and address each item, then look for bottlenecks and edge cases: hot keys, traffic spikes, node failure, duplicate writes. For Twitter, scaling past 100M daily active users leads to horizontal scaling, caches and [sharding](wiki:sharding); the feed latency target leads to fanout-on-read vs fanout-on-write.

How much you lead depends on seniority. Junior candidates can expect the interviewer to point at weak spots; senior candidates should raise them first. Either way, leave room for the interviewer's questions. They have specific signals to collect, and talking over them hurts your collaboration score. When they give feedback, work with it and state the tradeoff: what the change gains, what it costs, and when the other choice wins.

With a few minutes left, wrap up: recap the design, name remaining bottlenecks, mention failure handling, monitoring and rollout, and say what would change at ten times the scale. There is always something to improve; a design presented as perfect leaves no room to show judgment.

## How to run the interview

- State which step you are on and how long it will take; the interviewer should not have to pace you.
- Ask clarifying questions before proposing anything. Mobile or web, most important features, feed ordering, friend limits, DAU and media types all change a news feed design.
- Think out loud. The interviewer cannot evaluate silent reasoning, and the process counts for more than the final diagram.
- Treat the interviewer as a teammate. Offer alternatives, ask for feedback early and often, and ask for a hint when stuck.
- Avoid over-engineering. Every component has a cost; justify it from a requirement.
- Do not drill into one component early. Agree on the high-level design first, then go deep on critical parts. Details like Facebook's EdgeRank use time without showing design skill.
- Do not assume. If the interviewer asks you to assume, write it on the board.
- Check the whiteboard tool before the interview and practice with it.
- Do not stop once the design is on the board. Ask whether the interviewer has follow-up questions; the interview ends when they say so.

+++
title = "The interview guide"
topics = ["Foundations"]
order = 10
+++

![Where the 45 minutes go: high-level design takes the most, 10 to 15](visuals/interview-clock.json)

Most candidates who fail never deliver a working system. Follow the same steps every time, with a rough time for each, and you always know what comes next.

> **More detail.**
>
> Interviewers often call this weak time management. Usually the hour went to the wrong places. A fixed sequence keeps your attention on what is graded, and gives you a route back when you are stuck.

## Requirements (about 5 minutes)

### Functional requirements

![A wish list of seven features for Twitter, and the three to keep](visuals/interview-scope.json)

First agree on what you are building. Talk to the interviewer as you would to a product manager.

- **Write each feature** as "Users should be able to...", plus what shows up on screen.
- **Keep three or four**, the most important first.
- **Say what is out of scope**, and ask whether any of it must be included.
- **Ask targeted questions** and check your assumptions.

> **More detail.**
>
> - For Twitter: post tweets, follow other users, and see tweets from people you follow.
> - Obvious features to leave out are notifications and direct messages.
> - Write down anything the interviewer asks you to assume.

### Non-functional requirements

These are qualities, written as "The system should...". Give each one a number and tie it to a part of the system. Pick the three to five that matter most.

- **Latency**: "the feed renders in under 200 ms" gives a target. "Low latency" says little.
- **Scale**: 1M active users today, and the plan for 3, 6 and 12 months.
- **CAP**: during a partition, is it availability or consistency? See [CAP theorem](wiki:cap-theorem).
- **Durability**: how much data may be lost. A social network tolerates more than a bank.

> **More detail.**
>
> - **CAP**: partition tolerance is a given in a distributed system.
> - **Latency**: set response time targets, especially for requests that do real work. An example is under 200 ms on the main read path.
> - **Scale**: note the read/write ratio, and any bursty traffic around specific times or events.
>
> The rest of the checklist:
>
> - **Environment and bandwidth**: limited clients, such as mobile devices on low battery or a 3G connection.
> - **Security**: authentication, access control and data protection.
> - **Fault tolerance**: redundancy, failover and recovery when components fail.
> - **Compliance**: data protection laws and industry regulations.

### Capacity check

![100 topics fit in one min-heap; 100 million have to be sharded](visuals/interview-estimate.json)

Do the math only when a number can change a design choice, and tell the interviewer so. You do not need a full estimate up front.

> **More detail.**
>
> The example is a TopK system for trending topics. The topic count decides whether one min-heap fits on a single instance or the work must be sharded. See [Back-of-the-envelope](wiki:back-of-the-envelope).

## Core entities (about 2 minutes)

List the main things your system stores and sends through the API. For Twitter: **User**, **Tweet** and **Follow**.

- **Find them in the features**: who are the actors, and what nouns or resources does each one touch?
- **Name them clearly**: you will use these words for the rest of the interview.
- **Stop at a short list**, marked as a first draft. The fields come later.

> **More detail.**
>
> Do not build the full data model yet. You do not know which fields each request writes until you design the paths. The fields come alongside the stores. See [Data modeling](wiki:data-modeling).

## API contract (about 5 minutes)

Turn each feature into an endpoint. The high-level design then walks through them one at a time. Choose the protocol quickly.

- **REST** is the default: HTTP verbs on plural resource names.
- **WebSockets or Server-Sent Events**: when the server must push updates in real time.
- **gRPC**: for internal calls between services, where latency matters.
- **The current user** comes from the auth token, never from the request body or path.

> **More detail.**
>
> The verbs are `GET`, `POST`, `PUT` and `DELETE`. For Twitter:
>
> ```text
> POST /v1/tweets              body: {"text": string}
> GET  /v1/tweets/{tweetId}    -> Tweet
> POST /v1/follows             body: {"followee_id": string}
> GET  /v1/feed                -> Tweet[]
> ```
>
> Design the core REST API first, then add the real-time channel. See [API design](wiki:api-design) and [Networking](wiki:networking).

## Data flow (optional, about 5 minutes)

For a system that processes data, write the steps that turn input into output. They become the components you draw next.

- **A web crawler**: fetch seed URLs, parse HTML, extract URLs, store data, repeat.
- **Skip this step** when the system only answers CRUD requests.

## High-level design (10 to 15 minutes)

![The Twitter design grows: post a tweet, follow a user, then read the feed](visuals/interview-endpoints.json)

Start with the simplest design that supports the API. If time runs out in the deep dives, you have still delivered something complete.

- **Go endpoint by endpoint**, and draw only what is on that request's path.
- **At each hop**, say what data moves and what state changes.
- **At a store**, write the entity and the keys and fields the design depends on.
- **Note improvements on the board**, such as a cache or a queue, and keep going.

> **More detail.**
>
> - This step satisfies the functional requirements. Once the simple design works, address its limitations one by one, so a working system is on the board at all times.
> - The components to choose from: client, load balancer, service, cache, store, queue.
> - Skip obvious columns like `User.name` or `User.email`, and ignore types.
> - Adding complexity early is a common way to run out of time with nothing finished. The deep dives use your notes: see [Caching](wiki:caching-basics) and [Sharding](wiki:sharding).
> - For Twitter, posting a tweet writes to the tweets store and following writes to the follows store. `GET /v1/feed` reads tweets from everyone the user follows. That is a working design, with a read path to optimize later.

## Deep dives (about 10 minutes)

![A hot key overloads one cache node; copies on three nodes fix it](visuals/interview-deep-dive.json)

Now test the design against each non-functional requirement, and fix what falls short. For every fix, say what you gain and what it costs.

- **Look for bottlenecks and edge cases**: hot keys, traffic spikes, node failure, duplicate writes.
- **Senior candidates** raise the weak spots first. Juniors can expect the interviewer to point at them.
- **Leave room for questions**: the interviewer has specific signals to collect.
- **Wrap up** in the last few minutes: recap the design and name the bottlenecks that remain.

> **More detail.**
>
> - For Twitter, scaling past 100M daily active users leads to horizontal scaling, caches and [sharding](wiki:sharding). The feed latency target leads to fanout-on-read vs fanout-on-write.
> - Talking over the interviewer hurts your collaboration score. When they give feedback, work with it and state the tradeoff: what the change gains, what it costs, and when the other choice wins.
> - In the wrap-up, also mention failure handling, monitoring and rollout, and say what would change at ten times the scale.
> - There is always something to improve. A design presented as perfect leaves no room to show judgment.

## How to run the interview

The process counts for more than the final diagram. Treat the interviewer as a teammate.

- **Say which step you are on** and how long it will take.
- **Ask before you propose**: clarifying questions come first.
- **Think out loud**: nobody can evaluate silent reasoning.
- **Justify every component** from a requirement, since each one has a cost.

> **More detail.**
>
> - The interviewer should not have to pace you.
> - For a news feed, these all change the design: mobile or web, the most important features, feed ordering, friend limits, DAU and media types.
> - Offer alternatives, ask for feedback early and often, and ask for a hint when stuck.
> - Avoid over-engineering.
> - Do not drill into one component early. Agree on the high-level design first, then go deep on critical parts. Details like Facebook's EdgeRank use time without showing design skill.
> - Do not assume. If the interviewer asks you to assume, write it on the board.
> - Check the whiteboard tool before the interview and practice with it.
> - Do not stop once the design is on the board. Ask whether the interviewer has follow-up questions. The interview ends when they say so.

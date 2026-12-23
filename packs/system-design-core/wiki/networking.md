+++
title = "Networking"
topics = ["Foundations"]
order = 1
+++

![Three layers: L7 with HTTP, WebSocket, gRPC, WebRTC and DNS, on L4 with TCP, UDP and QUIC, on L3 with IP and InfiniBand](visuals/net-layers.json)

A distributed system is independent machines talking over a network. An interview tests whether you pick sensible defaults and can explain what you trade for them.

## Layers

Each layer relies on the one below it. Start from HTTP over TCP over IP, and say why when you leave it.

- **L7, application**: what your code speaks, such as HTTP. DNS lives here too.
- **L4, transport**: gets the bytes across. TCP is reliable, UDP is fast.
- **L3, network**: IP gives every machine an address and finds the way to it.

> **More detail.**
>
> - TCP adds reliability, ordering and flow control. UDP skips them for speed. QUIC builds a faster TCP-like transport over UDP.
> - IP handles addressing and routing, and is the most used at its layer. Some AI labs use InfiniBand for training clusters.

## The HTTP request journey

![DNS gives the address, SYN, SYN-ACK and ACK open the connection, then GET / brings the page](visuals/net-journey.json)

Several messages cross the network before the page is even asked for. Keep a connection open and the next request skips them.

- **DNS** turns a name into an IP address.
- **The TCP handshake** opens a connection: `SYN`, `SYN-ACK`, `ACK`.
- **The response** has a status code, headers and a body.

> **More detail.**
>
> - Between the request and the response, the server processes the request and builds its answer.
> - At the end, the TCP teardown closes both sides: `FIN`, `ACK`, `FIN`, `ACK`.
> - The connection is state that both sides keep. Without keep-alive or HTTP/2 multiplexing, each request repeats the handshake.

## Public and private addresses

A **public IP** can be reached from the whole internet. A **private IP** only means something inside its own network, and NAT translates between the two at the edge.

> **More detail.**
>
> - IPs are assigned at boot by DHCP. They mean something only because routing knows where they are.
> - Public IPs are allocated through a Regional Internet Registry. Backbone routing knows the ranges, so traffic to `17.x.x.x` goes to Apple's network.
> - IPv4 is the dominant public scheme. IPv6 has a far larger space, and is common internally and increasingly externally.

## Transport: TCP, UDP and QUIC

![Packet 2 is lost: TCP sends it again and keeps the order, UDP goes on without it](visuals/net-lost-packet.json)

Use TCP unless a late packet is useless. In a video call, nobody wants to see a frame from two seconds ago.

- **TCP**, the default: everything arrives, in order. The setup and the confirmations take time.
- **UDP**: no handshake and no promises. For realtime work: gaming, video calls, live video, telemetry.
- **QUIC**: like a faster TCP, built over UDP. It powers HTTP/3.

> **More detail.**
>
> - TCP is connection-oriented, with flow control and congestion control. Its acknowledgments add latency.
> - UDP is connectionless: no delivery guarantee and no ordering, in exchange for lower latency.
> - Browsers do not support UDP by default. WebRTC is the exception.
> - QUIC has a quicker setup and independent streams, but is less widely adopted.
> - A video call uses both: TCP and HTTP for signaling, then UDP and WebRTC for the media.

## Application protocols

### HTTP and HTTPS

An HTTP request is a verb, a URL, headers and sometimes a body. The verb matters: it tells every machine on the way whether the request can be cached or sent again.

- `GET` is safe: it can be cached and retried.
- `PUT` and `DELETE` are idempotent: they can be retried.
- `POST` generally cannot be retried.

> **More detail.**
>
> - The response is a status code, headers and a body. The other common verb is `PATCH`.
> - CDNs, caches, load balancers and retries all read the verb. It also enriches logs, for monitoring and firewall rules.
> - HTTP is stateless.
> - HTTPS encrypts the traffic. Still validate the body on the server.

### REST, GraphQL and gRPC

![User 42 takes 40 bytes in JSON and 15 in protobuf](visuals/net-protobuf.json)

Start with REST and JSON, the default for public APIs and for interviews. Bring in the others when you can name the problem they solve.

- **REST**: verbs on nouns, such as `GET /users/{id}`. See [API design](wiki:api-design).
- **GraphQL**: the client asks for exactly the fields it needs.
- **gRPC**: small, fast binary messages between your own services.

> **More detail.**
>
> **REST** uses HTTP, organized around verbs, URIs, and input and return types.
>
> - Resources are nouns: `GET /users/{id}`, `POST /users`.
> - `PUT /users/{id}` replaces the whole object. `PATCH /users/{id}` updates part of it.
> - `updateUser` is an operation, not a resource. It maps to `PUT /users/{id}`.
>
> **GraphQL** avoids over-fetching, and the extra round trips of under-fetching.
>
> - It fits frontends that change often, without a new endpoint for each screen.
> - The cost moves to the backend, where arbitrary queries are harder to resolve.
>
> **gRPC** is Google's RPC framework over HTTP/2 and Protocol Buffers (protobuf).
>
> - Services and messages are declared in a schema and encoded as binary, which is smaller and faster to serialize.
> - Most external clients and browsers do not support it, and binary payloads are hard to debug.
> - Use it internally, where performance matters.
>
> The user in the picture, as JSON and as the bytes of protobuf, which has numbers in place of the field names:
>
> ```text
> {"id":42,"name":"Ada","region":"London"}
> 08 2a 12 03 41 64 61 1a 06 4c 6f 6e 64 6f 6e
> ```

### SSE, WebSockets and WebRTC

![With SSE the server keeps talking, with WebSocket both sides do, with WebRTC two browsers talk directly](visuals/net-who-talks.json)

Ask who needs to talk first. If it is only the server, SSE is enough, and it is still plain HTTP.

- **SSE**: token streaming, status updates and progress. Server to client only.
- **WebSockets**: frequent messages both ways. Each open connection makes the server stateful.
- **WebRTC**: audio and video calls, from one browser to the other. Hard to get right.

> **More detail.**
>
> **SSE** (Server-Sent Events) is an HTTP extension: many messages in one response, each a line like `data: {...}`.
>
> - A connection lasts a limited time, 30 seconds for example, before a proxy closes it.
> - `EventSource` then reconnects with the last message ID, so the server resends the missed messages.
>
> **WebSockets** start with an HTTP upgrade that turns the TCP connection into a WebSocket.
>
> - Both sides then exchange binary blobs. The model is sent and received, rather than request and response.
> - Every proxy, firewall and load balancer on the way must support the upgrade.
>
> **WebRTC** is peer-to-peer over UDP. Clients rarely accept inbound connections and sit behind NAT, so:
>
> 1. They connect to a signaling server to register and find peers.
> 2. They contact a STUN server to learn their public IP and port.
> 3. They share that through the signaling server.
> 4. They connect directly. If that fails, a TURN server relays the traffic.

## Scaling

**Vertical scaling** is a bigger machine, and a fine default. **Horizontal scaling** is more machines, and then something has to choose one for each request.

> **More detail.**
>
> - Vertical scaling is simpler, and modern hardware goes far.
> - Horizontal scaling needs load balancing to route each request.

## Load balancing

### A dedicated load balancer

![A server stops answering its health check, and requests go to the other two](visuals/net-health-check.json)

It stands between the clients and your servers. The extra hop buys you control: a sick server stops getting requests, and a new one starts getting them.

- **Round robin** or **random**: the usual choice, spreads requests evenly.
- **Least connections**: for long-lived SSE and WebSocket connections.
- **Least response time**: picks the fastest server.
- **IP hashing**: the same client keeps reaching the same server.

> **More detail.**
>
> - Servers announce themselves as available, and the balancer learns of changes fast.
> - A **health check** opens a TCP connection, or sends an HTTP request and expects a `200`.
> - Round robin and random add new servers automatically.
> - IP hashing maps the client's IP to a server, for session persistence (sticky connections).
>
> **Client-side load balancing** does without the extra hop: the client picks a server from a registry, which it polls or which pushes updates to it.
>
> - Redis Cluster works this way. Nodes gossip their state, the client hashes the key to find the shard, and a wrong node returns `MOVED`.
> - DNS does it by rotating the IPs it returns. The TTL limits how fast a change is seen.
> - It suits internal services you control, or many clients that tolerate a stale list.

### L4 or L7

![An L4 balancer reads the IP address and port, an L7 one also the URL, headers and cookies](visuals/net-l4-l7.json)

Take L7 for HTTP, the default. Take L4 for WebSockets, or when raw speed matters more than smart routing.

> **More detail.**
>
> - **L4** routes by IP and port without inspecting packets, like a proxy that opens its own connection to the backend. A connection maps to one server for its lifetime.
> - **L7** expects an HTTP request, and routes on URL, headers or cookies. It terminates the client connection and opens a new one to the backend.
> - With L7, the backend loses the client's original address unless a header such as `X-Forwarded-For` is injected.

## CDNs and regionalization

![New York to London and back takes over 80 ms, a server nearby under 1 ms](visuals/net-distance.json)

No code makes the ocean smaller. To be fast far away, put a copy of the content, or the whole system, near the users.

- **A CDN** keeps copies on edge servers near users. For content that can be [cached](wiki:caching-basics).
- **Regions** run the whole system in several places, each with its own data.

> **More detail.**
>
> - Light in fiber moves about 200,000 km/s, and New York to London is roughly 5,600 km. So the floor for a round trip is near 56 ms.
> - A CDN caches most responses at the edge, or proxies to the origin. That cuts latency and the load on the origin.
> - **Regionalization** keeps servers and data collocated, and splits the workload geographically.
> - Uber is the example: a Miami ride never matches a New York driver. So cities group into regions like Northeast US, each with local data and servers.
> - Region partitioning is [sharding](wiki:sharding) on geography, with the [CAP theorem](wiki:cap-theorem) tradeoffs between regions.

## Timeouts, retries and backoff

![Five clients retry at the same moment, then spread out with backoff and jitter](visuals/net-backoff.json)

Networks drop packets and hang, so plan for it. The answer interviewers expect is **exponential backoff with jitter**.

- **Timeout** on every call, so a slow dependency does not block you forever.
- **Backoff**: wait longer after each failure, typically twice as long.
- **Jitter**: add a random delay, so clients do not retry in lockstep.
- **Idempotency key** on writes, so a duplicate is processed once.

> **More detail.**
>
> - Retry transient failures, those that pass by themselves, and only idempotent operations. `GET` is safe; charging a card twice is not. Writes with side effects need the idempotency key.
> - Retrying immediately makes an outage worse. A loaded server may just need time to get back.

## Cascading failures and circuit breakers

![A circuit breaker opens, waits, lets one trial call through and closes](visuals/net-circuit-breaker.json)

One dead service can take down everything in front of it, and retries make it worse. A circuit breaker gives it room to recover, and its callers a fast failure.

- **Put one around** third-party APIs, database calls and calls between services.
- **Page a human** when one opens.

> **More detail.**
>
> - The dead part can be a service, a database or an API. Each component only sees its immediate dependency as unavailable, while the root cause is several hops down.
> - Retries multiply the load at every hop. They can pin down a cold database before it has started.
> - The breaker opens after requests fail repeatedly. It then fails calls automatically until a timeout or another condition passes.
> - It lets a trial request through, and closes if that succeeds.

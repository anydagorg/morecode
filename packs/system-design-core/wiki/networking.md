+++
title = "Networking"
topics = ["Foundations"]
order = 1
+++

A distributed system is independent machines talking over a network. Interviews test whether you pick sensible defaults and can explain the tradeoffs.

## Layers

- **L3, network:** IP handles addressing and routing and is the most used. Some AI labs use InfiniBand for training clusters.
- **L4, transport:** TCP, UDP and QUIC run on IP. TCP adds reliability, ordering and flow control; UDP skips them for speed; QUIC builds a faster TCP-like transport over UDP.
- **L7, application:** HTTP, WebSockets, gRPC and WebRTC, plus DNS.

Each layer relies on the one below it.

## The HTTP request journey

Typing a URL into a browser:

1. **DNS** turns the domain, say `example.com`, into an IP address.
2. **TCP handshake:** the client sends `SYN`, the server replies `SYN-ACK`, the client sends `ACK`.
3. **HTTP request:** the client sends something like `GET /`.
4. **Server processing** builds the response.
5. **HTTP response:** status code, headers and body return.
6. **TCP teardown:** `FIN`, `ACK`, `FIN`, `ACK` close both sides.

The connection is state both sides keep; without keep-alive or HTTP/2 multiplexing, each request repeats the handshake.

## Public and private addresses

IPs are assigned at boot by DHCP and mean something only because routing knows where they are. A **public IP** is routable on the internet and allocated through a Regional Internet Registry; backbone routing knows the ranges, so traffic to `17.x.x.x` goes to Apple's network. A **private IP** only means something inside its own network, with NAT translating at the edge. IPv4 is the dominant public scheme. IPv6 has a far larger space and is common internally and increasingly externally.

## Transport: TCP, UDP and QUIC

- **TCP** is the default: connection-oriented, reliable and ordered, with flow and congestion control. Its setup and acknowledgments add latency.
- **UDP** is connectionless, with no handshake, delivery guarantee or ordering. Lower latency suits realtime work: gaming, video calls, live video, telemetry. Browsers do not support it by default; WebRTC is the exception.
- **QUIC** runs over UDP and behaves like a faster TCP, with quicker setup and independent streams. It powers HTTP/3 but is less widely adopted.

A video call uses TCP and HTTP for signaling, then UDP and WebRTC for media.

## Application protocols

### HTTP and HTTPS

A request is a verb, URL, headers and optional body; a response is a status code, headers and body. Verbs (`GET`, `POST`, `PUT`, `PATCH`, `DELETE`) matter beyond convention. CDNs, caches, load balancers and retries read them: safe methods such as `GET` can be cached or retried, idempotent `PUT` and `DELETE` can be retried, and `POST` generally cannot. Verbs also enrich logs for monitoring and firewall rules. HTTP is stateless. HTTPS encrypts traffic; still validate the body on the server.

### REST, GraphQL and gRPC

**REST** uses HTTP, organized around verbs, URIs and input and return types. Resources are nouns: `GET /users/{id}`, `POST /users`; `PUT /users/{id}` replaces the whole object, `PATCH /users/{id}` updates part of it. `updateUser` is an operation, not a resource; it maps to `PUT /users/{id}`. REST with JSON is the default for public APIs and interviews. See [API design](wiki:api-design).

**GraphQL** lets the client fetch exactly the fields it needs, avoiding over-fetching and the extra round trips of under-fetching. It fits frontends that change often without new endpoints per screen. The cost moves to the backend, where arbitrary queries are harder to resolve.

**gRPC** is Google's RPC framework over HTTP/2 and Protocol Buffers. Services and messages are declared in a schema and encoded as binary: 40 bytes of JSON becomes about 15 bytes of protobuf, faster to serialize and smaller. Most external clients and browsers do not support it, and binary payloads are hard to debug. Use it internally where performance matters.

### SSE, WebSockets and WebRTC

**SSE** is an HTTP extension where the server streams many messages in one response, each a line like `data: {...}`. It suits token streaming, status updates and progress. A connection lasts a limited time, 30 seconds for example, before a proxy closes it; `EventSource` reconnects with the last message ID, so the server resends missed messages. It is server-to-client only.

**WebSockets** give bidirectional traffic. An HTTP upgrade turns the TCP connection into a WebSocket, then both sides exchange binary blobs in a sent and received model rather than request and response. Open connections make servers stateful, and every proxy, firewall and load balancer must support the upgrade. Use them for high-frequency two-way traffic.

**WebRTC** is peer-to-peer over UDP, good for audio and video calls. Clients rarely accept inbound connections and sit behind NAT, so:

1. They connect to a signaling server to register and find peers.
2. They contact a STUN server to learn their public IP and port.
3. They share that through the signaling server.
4. They connect directly; if that fails, a TURN server relays traffic.

It is hard to get right, so keep it for calls.

## Scaling

**Vertical scaling** means a bigger machine: simpler, and modern hardware goes far, so it is a fine default. **Horizontal scaling** means more machines, and needs load balancing to route each request.

## Load balancing

**Client-side load balancing:** the client picks a server from a registry it polls or gets pushed updates from, with no extra hop. Redis Cluster works this way: nodes gossip state, the client hashes the key to find the shard, and a wrong node returns `MOVED`. DNS rotates returned IPs, bounded by TTL. This suits internal services you control, or many clients tolerant of stale lists.

A **dedicated load balancer** sits between clients and backends. The extra hop buys fast updates and routing control. Servers announce themselves as available, and the balancer runs **health checks** (TCP connect or HTTP expecting 200), so unhealthy servers leave rotation.

Algorithms: round robin and random spread evenly and add new servers automatically; least connections suits long-lived SSE and WebSocket connections; least response time picks the fastest; IP hashing maps client IP to a server for session persistence (sticky connections).

**L4** balancers route by IP and port without inspecting packets, like a proxy that opens its own connection to the backend. A connection maps to one server for its lifetime, which fits WebSockets. **L7** balancers expect an HTTP request and route on URL, headers or cookies, terminating the client connection and opening a new backend connection. The backend loses the original client address unless headers such as `X-Forwarded-For` are injected. L7 costs more CPU and is the default for HTTP.

## CDNs and regionalization

Distance costs latency: under 1ms nearby, over 80ms for a New York to London round trip, with a theoretical floor near 56ms from light in fiber moving about 200,000 km/s across roughly 5,600 km.

A **CDN** keeps edge servers near users and caches most responses there, or proxies to the origin, cutting latency and origin load. It suits cacheable content; see [Caching](wiki:caching-basics).

**Regionalization** runs the whole stack per region, keeping servers and data collocated and splitting the workload geographically. Uber is the example: a Miami ride never matches a New York driver, so cities group into regions like Northeast US, each with local data and servers. Region partitioning is [sharding](wiki:sharding) on geography, with the cross-region [CAP theorem](wiki:cap-theorem) tradeoffs.

## Timeouts, retries and backoff

Networks drop packets and hang. Set a **timeout** on every call so a slow dependency does not block forever. Retry transient failures, but only idempotent operations: `GET` is safe, charging a card twice is not. For writes with side effects, send an **idempotency key** so a duplicate is processed once.

Retrying immediately makes outages worse. **Backoff** waits longer after each failure, typically doubling, and **jitter** adds a random delay so clients do not retry in lockstep. A loaded server may just need time to get back. Exponential backoff with jitter is the expected answer.

## Cascading failures and circuit breakers

When components depend on each other, one dead service, database or API can take down everything in front of it. Each component only sees its immediate dependency as unavailable; the root cause is several hops down. Retries multiply load at every hop, and a cold database can be pinned by them before it starts.

A **circuit breaker** stops this. After requests to a dependency fail repeatedly, it opens and fails calls automatically until a timeout or another condition passes, then lets a trial request through and closes if it succeeds. This gives the dependency room to recover and callers fast failures. A human should be paged when one fires. Put them around third-party APIs, database calls and service-to-service calls.

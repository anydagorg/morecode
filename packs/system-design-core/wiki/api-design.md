+++
title = "API design"
topics = ["Foundations"]
order = 2
+++

![A request in four pieces: the verb GET, the resource /events, the id /123 and the nested resource /tickets](visuals/api-request.json)

An API is the contract clients use to reach your system. In an interview it is a short step: pick a protocol, model the resources, and say how data goes in and comes back.

> **More detail.**
>
> REST fits almost every problem. Reach for GraphQL or RPC only when there is a reason. The [interview guide](wiki:interview-guide) shows where this step comes.

## REST is the default

The entities in your [data model](wiki:data-modeling) become the addresses of the API. The HTTP verb says what to do with them.

- **Plural nouns**: Ticketmaster has events, venues, tickets and bookings.
- **Things, never actions**: `/bookings` is right, `/getUserBookings` is wrong.
- **Nest** a child when the request makes no sense without its parent: `/events/{id}/tickets`.
- **Keep it flat** when the parent is an optional filter: `/tickets?event_id=123`.

> **More detail.**
>
> The endpoints of Ticketmaster:
>
> ```http
> GET    /events                  # list events
> GET    /events/{id}             # one event
> GET    /venues/{id}             # one venue
> GET    /events/{id}/tickets     # tickets for an event
> POST   /events/{id}/bookings    # create a booking
> GET    /bookings/{id}           # one booking
> ```

## Methods and idempotency

![A booking is sent twice with the same idempotency key and charged once](visuals/api-idempotency.json)

Networks fail in the middle of a request, so clients send it again. A call is **idempotent** when sending it twice leaves the server in the same state as sending it once.

- **`GET`** reads and changes nothing. **`PUT`** replaces the whole resource. Both are safe to repeat.
- **`DELETE`** is safe to repeat too: the resource is gone either way.
- **`PATCH`** changes a part. Setting an email is safe to repeat, adding to a list is not.
- **`POST`** creates one more each time. Give it an **idempotency key**.

> **More detail.**
>
> - `PUT` creates the resource if it doesn't exist. The same body twice ends in the same state.
> - The first `DELETE` may return 204 and a retry 404. The server still ends in the same state.
> - When a booking or payment `POST` times out, the client does not know whether the server processed it.
> - The client makes one unique ID for each logical operation and sends it in a header. The server stores it with the result of the first request, and a retry gets that stored response. Stripe's payment API works this way.
>
> ```http
> POST /events/123/bookings?notify=true
> Idempotency-Key: <a new UUID for each booking>
> {
>   "tickets": [{"section": "VIP", "quantity": 2}]
> }
> ```

## Inputs, responses and errors

![Status codes by who has to act: 2xx worked, 4xx is the client's mistake, 5xx the server's](visuals/api-errors.json)

A response is a status code and a JSON body. Give every error the same shape, so that a client can handle all of them in one place.

- **Path parameter**: which resource. It is required, as in `/events/123`.
- **Query parameter**: an optional filter, order, page or behavior, as in `city=NYC`.
- **Body**: what to create or change, such as ticket counts and payment details.
- **Error**: a `code` for the program and a `message` for the person.

> **More detail.**
>
> - Pages are query parameters too: `page=2&limit=20`.
> - The body also holds anything too large or too sensitive for a URL.
> - 401 means not authenticated: the server does not know who is calling.
>
> ```json
> {
>   "error": {
>     "code": "SEAT_UNAVAILABLE",
>     "message": "Section VIP has only 1 seat remaining"
>   }
> }
> ```
>
> Clients branch on `code`, for example to open a seat picker. The `message` stays free to change.

## GraphQL for flexible fetching

![One screen takes three REST requests, or one GraphQL query](visuals/api-graphql.json)

A REST endpoint returns a fixed shape. With GraphQL there is one endpoint, and the client names exactly the fields it wants.

- **Over-fetching**: REST sends fields the client doesn't use.
- **Under-fetching**: one REST answer is not enough, so the client makes more calls.
- **Choose GraphQL** when clients differ, or frontend teams need new fields without a backend release.
- **It costs** query parsing, schema validation, harder caching and permission checks on each field.

> **More detail.**
>
> - Facebook built GraphQL in 2012 for its mobile and web apps, which needed different fields from the same data.
> - Every request is a `POST` whose body is the query:
>
> ```graphql
> query {
>   event(id: "123") {
>     name
>     date
>     venue { name }
>     tickets { section price }
>   }
> }
> ```
>
> - A mobile app can ask only for names and dates. A dashboard can get venue details and ticket availability in one round trip, which helps on slow networks.
> - A user may read an event's name and date but not its venue fields, so resolvers check permissions field by field.
> - Default to REST unless over-fetching, under-fetching or diverse clients come up.

### The N+1 problem

![100 events and their venues take 101 trips to the database, or 2 with batching](visuals/api-n-plus-one.json)

This is the common trap of GraphQL: one query for the list, then one more for each thing in it.

- **The fix** is batching: collect the child lookups and send them as one query.
- **DataLoader** is a library that does it.

## RPC for internal calls

RPC calls a named procedure on another service, as if it were a local function. Use REST for public APIs and gRPC between your own services, such as booking, payments and inventory.

- **It fits actions**: `checkPermission(userId, resource)`, `createBooking(...)`.
- **It is small and fast**: gRPC sends compact binary data in place of JSON.
- **It is typed**: a mistake in a call shows when the code is compiled.

> **More detail.**
>
> - RPC suits calls between services where an action is more natural than a resource.
> - gRPC sends Protocol Buffers over HTTP/2 instead of JSON over HTTP/1.1, which cuts payload size and latency. It has streaming too.
> - A `.proto` file defines the service and its messages once:
>
> ```protobuf
> service TicketService {
>   rpc GetEvent(GetEventRequest) returns (Event);
>   rpc CreateBooking(CreateBookingRequest) returns (Booking);
> }
> ```
>
> - From it, gRPC generates client and server code in many languages, so services written in different ones share the same types at compile time.

## Pagination, filtering and sorting

![A new event shifts page 2 with an offset, while a cursor goes on where it was](visuals/api-pagination.json)

Any list will one day be too long for one response. Paginate from day one, and cap the page size.

- **Page and limit** (an offset): simple. Good for lists that rarely change and most interviews.
- **Cursor and limit**: for large or fast-changing lists. Jumping to page 5 is harder.
- **Filter** with query parameters: `/events?city=NYC&status=upcoming`.
- **Sort** the same way: `/events?sort=-date` puts the newest first.

> **More detail.**
>
> - `/events?page=2&limit=20` skips 20 rows and returns the next 20. Records inserted while someone is paging shift the offsets, so rows can come twice or be skipped.
> - With a cursor, the response says which item was read last, and the next request passes that back: `/events?cursor=cmd9atj3p000007ky19w1dpy2&limit=20`. It is usually the last item's ID or sort key.
> - Keep parameter names the same across every endpoint, so `status` does not become `state` on another resource.

## Versioning and real-time

Public clients update when they want to, so old versions stay in use. A change that breaks them needs a new version of the API.

- **Safe**: adding a field.
- **Breaking**: renaming, removing or changing one.
- **URL version**, `/v1/events` and `/v2/events`: the usual choice, and the one for interviews.
- **Real-time** features need a connection that stays open.

> **More detail.**
>
> - A version in the URL is visible and easy to route. A version in a header (`Accept-Version: v2`) keeps URLs clean, but is less obvious and harder to test in a browser.
> - Chat, notifications and live updates do not fit request-response HTTP. Use WebSockets for two-way traffic and Server-Sent Events for streams the server pushes. [Networking essentials](wiki:networking) says how they work.

## Authentication and authorization

![An API key and a session token are looked up by the server; a JWT is checked with a key it already has](visuals/api-auth.json)

**Authentication** proves who is calling. **Authorization** decides whether they may act on this resource: John may cancel his own booking, and nobody else's.

- **API key**: for calls between servers and for outside developers.
- **JWT**: for stateless checks across many services.
- **Session token**: when you need to revoke access in one place.
- **Every endpoint** needs a valid token unless explicitly public. Then check permissions on the resource.

> **More detail.**
>
> - **API keys** are long random strings, issued per application and looked up on the server. They do not fit human sessions.
> - A **JWT** packs the user ID, permissions and an expiry into a token signed by the server. Any service with the verification key can verify the signature and read the claims without a database lookup, which suits a fleet spread across many machines.
> - A JWT stays valid until it expires, so revoking it is harder. JWTs usually have a short expiry or a revocation list.
> - A **session token** is a random string that looks up user info stored on the server. It is easy to revoke, keeps the user ID out of what the client holds, and fits a single backend.
> - **Role-based access control** (RBAC) gives permissions to roles, and roles to users:
>
> | Role | May |
> |---|---|
> | Customer | book tickets and view their own bookings |
> | Venue manager | create events for their venues |
> | Admin | do everything |

## Rate limiting

![The eleventh booking attempt in a minute stops at the gateway and gets a 429](visuals/api-rate-limit.json)

A limit protects the system from abuse and from floods nobody meant. In an interview, naming the limits and the 429 is enough.

- **Per user**: 1000 requests per hour when logged in.
- **Per IP**: 100 requests per hour when not.
- **Per endpoint**, for sensitive actions: 10 booking attempts per minute, to curb scalping.

> **More detail.**
>
> Limits usually sit at the API gateway or in middleware. A client over a limit gets `429 Too Many Requests`. Interviewers rarely ask for the algorithm.

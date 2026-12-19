+++
title = "API design"
topics = ["Foundations"]
order = 2
+++

An API is the contract clients use to reach your system. It is a short step in the [interview guide](wiki:interview-guide): pick a protocol, model the resources, and say how data goes in and comes back. REST fits almost every problem; reach for GraphQL or RPC only when there is a reason.

## REST is the default

REST centers on resources, named with plural nouns, with HTTP verbs for actions. The entities in your [data model](wiki:data-modeling) map straight to endpoints. For Ticketmaster: events, venues, tickets and bookings:

```http
GET    /events                  # list events
GET    /events/{id}             # one event
GET    /venues/{id}             # one venue
GET    /events/{id}/tickets     # tickets for an event
POST   /events/{id}/bookings    # create a booking
GET    /bookings/{id}           # one booking
```

Model things, not actions: expose `/bookings`, not `/getUserBookings`. Nest a child under its parent when the relationship is required for the request to make sense, as in `/events/{id}/tickets`; for an optional filter, keep the resource flat with a query parameter, as in `/tickets?event_id=123`.

## Methods and idempotency

`GET` reads without changing state. `POST` creates a new resource, and repeated calls create repeated resources. `PUT` replaces a whole resource, or creates it if it doesn't exist, so sending the same body twice ends in the same state. `PATCH` changes part of a resource: setting an email is idempotent, appending to a list is not. `DELETE` removes a resource; the first call may return 204 and a retry 404, but the server ends in the same state.

Idempotency matters because networks fail mid-request. If a booking or payment `POST` times out, the client does not know whether the server processed it. The fix is an **idempotency key**: the client generates a unique ID per logical operation and sends it in a header.

```http
POST /events/123/bookings?notify=true
Idempotency-Key: <a new UUID for each booking>
{
  "tickets": [{"section": "VIP", "quantity": 2}]
}
```

The server stores the key alongside the result of the first request. A retry with the same key returns the stored response instead of booking or charging again. Stripe's payment API works this way.

## Inputs, responses and errors

**Path parameters** identify a specific resource and are required, as in `/events/123`. **Query parameters** are optional modifiers for filtering, sorting, behavior or pagination, such as `city=NYC` or `page=2&limit=20`. The request **body** carries the payload to create or update, such as ticket counts and payment details, and holds anything too large or sensitive for a URL.

Responses pair a status code with a JSON body: 200 success, 201 created (return the new resource), 400 bad request, 401 not authenticated, 404 not found, 500 server error. 4xx is a client mistake, 5xx a server one. Give errors a consistent envelope with a machine-readable `code` and a human `message`:

```json
{
  "error": {
    "code": "SEAT_UNAVAILABLE",
    "message": "Section VIP has only 1 seat remaining"
  }
}
```

Clients branch on `code`, for example to open a seat picker, while `message` stays free to change.

## GraphQL for flexible fetching

REST endpoints return fixed shapes, so clients over-fetch data they don't use or under-fetch and make extra calls. Facebook built GraphQL in 2012 for its mobile and web apps, which needed different fields from the same data. GraphQL exposes one endpoint, and every request is a `POST` whose body is a query for exactly the fields the client wants:

```graphql
query {
  event(id: "123") {
    name
    date
    venue { name }
    tickets { section price }
  }
}
```

A mobile app can ask only for names and dates; a dashboard can pull venue details and ticket availability in one round trip, which helps on slow networks. Choose GraphQL when clients have diverse data needs or frontend teams need new fields without backend releases. The costs are query parsing, schema validation, harder caching, and per-field authorization. A user may read an event's name and date but not its venue fields; resolvers check permissions field by field.

The **N+1 problem** is its common trap: a query for 100 events and their venues can run one query for the events, then one query per event for its venue, 101 round trips. Fix it by batching the child lookups into one query, for example with DataLoader. Default to REST unless over-fetching, under-fetching or diverse clients come up.

## RPC for internal calls

RPC calls a named procedure on another service, as if it were a local function. It suits service-to-service work where an action is more natural than a resource: `checkPermission(userId, resource)`, `createBooking(...)`. gRPC sends compact binary Protocol Buffers over HTTP/2 instead of JSON over HTTP/1.1, which cuts payload size and latency. A `.proto` file defines the service and its messages once:

```protobuf
service TicketService {
  rpc GetEvent(GetEventRequest) returns (Event);
  rpc CreateBooking(CreateBookingRequest) returns (Booking);
}
```

gRPC generates client and server code in many languages, giving compile-time type safety across a polyglot fleet, plus streaming. Use REST for public APIs and gRPC between internal services such as booking, payments and inventory.

## Pagination, filtering and sorting

Any collection endpoint will eventually return too much, so paginate from day one and cap the page size. **Page and limit** (offset pagination) is simple: `/events?page=2&limit=20` skips 20 rows and returns the next 20. It fits static lists and most interviews, but can duplicate or skip rows when records are inserted mid-paging because offsets shift. **Cursor and limit** avoids that: the response includes a cursor identifying the last item read, and the next request passes it back, as in `/events?cursor=cmd9atj3p000007ky19w1dpy2&limit=20`. The cursor is usually the last item's ID or sort key. Use it for large or fast-changing datasets; jumping to page 5 is harder.

Filtering and sorting are query parameters: `/events?city=NYC&status=upcoming` and `/events?sort=-date` for newest first. Keep parameter names the same across every endpoint, so `status` does not become `state` on another resource.

## Versioning and real-time

Public clients update on their own schedule, so old versions persist. Adding a field is safe; renaming, removing or changing one breaks clients and needs a version. **URL versioning** (`/v1/events`, `/v2/events`) is the usual choice: visible and easy to route. Header versioning (`Accept-Version: v2`) keeps URLs clean but is less obvious and harder to test in a browser, so prefer URL versioning in interviews.

Real-time features such as chat, notifications and live updates do not fit request-response HTTP. They use persistent connections: WebSockets for two-way traffic, Server-Sent Events for server-push streams. See [Networking essentials](wiki:networking) for how they work.

## Authentication and authorization

Authentication proves who is calling; authorization decides whether that caller may act on this resource. John may cancel his own booking, not someone else's. **API keys** are long random strings issued per application and looked up on the server; they fit server-to-server calls and third-party developers, not human sessions. **JWT**s pack the user ID, permissions and an expiry into a token signed by the server. Any service with the verification key can verify the signature and read the claims without a database lookup, which suits a fleet spread across many machines. Revocation is harder because a token stays valid until it expires, so JWTs usually use short expiries or a revocation list. A **session token** is a random string that looks up user info stored on the server; it is easy to revoke and keeps the user ID out of the client payload, which fits a single backend. Pick JWTs for stateless verification across services, and session tokens when you need central revocation.

Require a valid token on every endpoint unless it is explicitly public, then check permissions on the specific resource. Role-based access control (RBAC) assigns permissions to roles and roles to users: a customer books tickets and views their own bookings, a venue manager creates events for their venues, an admin does everything.

## Rate limiting

Rate limits protect the system from abuse and accidental floods, usually at the API gateway or in middleware. Typical rules are per user (1000 requests per hour for an authenticated user), per IP (100 requests per hour unauthenticated), and per endpoint for sensitive actions (10 booking attempts per minute to curb scalping). Return `429 Too Many Requests` when a client exceeds a limit. The algorithm is rarely asked; naming the limits and the 429 is enough.

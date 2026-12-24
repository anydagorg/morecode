+++
title = "Design a chat service"
topics = ["Case studies"]
order = 12
+++

![A message arrives at once when Jonas is online, and is kept for him when he is in a tunnel](visuals/chat-idea.json)

WhatsApp and Messenger carry short texts between people. The interview is hard because phones come and go all day, and no message may be lost, repeated or out of order.

## Functional requirements

![Four features to offer and three to leave out](visuals/chat-scope.json)

Two features make the product: write to someone, and get what you missed. Ask early how large a group can be.

- **Small groups**: up to 200 people.
- **Several devices**: a phone and a laptop show the same chats.
- **History**: old messages stay, and a new device can read them.

> **More detail.**
>
> - Photos can use [signed links](wiki:design-file-storage#upload-a-file): the file goes straight to storage, and the message only carries its address.
> - Ask about end-to-end encryption, where the servers can't read the texts. We leave it out.

## Non-functional requirements

![10 million open connections at the peak, and 42,000 of them send something in one second](visuals/chat-load.json)

Nearly every connection is open and silent. The work is to hold 10 million of them, and to find the right one quickly.

- **Fast**: under a second when the other person is online.
- **Never lost**: "sent" means that it will arrive.
- **One order** in a chat, the same for everyone.
- **Available**: when a server fails, its users are back in a minute.

> **More detail.**
>
> - 1.2 billion messages a day are about 14,000 a second. We assume three times that at the peak. See [estimation](wiki:back-of-the-envelope).
> - At 250 bytes each, they take 300 GB a day and about 110 TB a year, so we have to [shard](wiki:sharding) them.
> - We plan 100,000 connections for each server, so 100 servers. Measure yours: memory is the usual limit.
> - Ports are no limit. All connections can share one port of the server, because each client has its own address and port.

## Core entities

The text belongs to the chat. Who still has to get it belongs to the person.

- **Chat**: its members and its last message number.
- **Message**: a chat, a number in it, the sender and the text.
- **Inbox line**: numbered for one person, and points to a message.
- **Device**: one phone or laptop, and the last inbox line it has.

> **More detail.**
>
> - A chat between two people is a group of two.
> - The key of a message is its chat, then its number. Opening a chat is then one short read. See [Database indexing](wiki:database-indexing).

## API design

![The app starts hello and send, and the server starts new, which the app answers with got](visuals/chat-api.json)

Everything new goes over one open connection, and either side can start. Reading old messages is a normal HTTP call.

- **`hello`**: the device says which line it has, and gets the rest.
- **`send`** gets a `sent` once the message is stored.
- **`new`** gets a `got` once the message is on the device.

> **More detail.**
>
> ```text
> app     hello  { "after": 317 }
> app     send   { "chat": "c12", "id": "f81", "text": "On the train?" }
> server  sent   { "id": "f81", "number": 57 }
> server  new    { "line": 318, "chat": "c12", "number": 57, "text": "..." }
> app     got    { "line": 318 }
>
> GET /v1/chats/c12/messages?before=57    older messages, a page at a time
> ```
>
> - `got 318` means "I have everything up to 318", so one answer can cover many lines.
> - `f81` stands for a long random id that the app makes itself.
> - Take the sender from the [login](wiki:api-design#authentication-and-authorization) of the connection, and check that they are in the chat.

## High-level design

### Keep a connection open

![Asking every 5 seconds is 2M requests a second, SSE lets the server start, WebSocket lets both](visuals/chat-open.json)

With plain HTTP only the phone can start, so it has to keep asking. A [WebSocket](wiki:networking#sse-websockets-and-webrtc) stays open, and the server writes to it the moment there is news.

- **Server-sent events (SSE)** work too, but people in a chat send as often as they receive.
- **The cost**: only one server can reach a phone, and you have to find it.

> **More detail.**
>
> - A balancer that picks the server with the [fewest connections](wiki:networking#load-balancing) suits connections that last for hours.
> - Balancers close a silent connection, after 60 seconds by default for an AWS Application Load Balancer. A ping every 30 seconds keeps it open.

### Store first, then deliver

![Farah's message is stored as number 57, then she sees sent, and then it goes to Jonas](visuals/chat-send.json)

"Sent" is a promise, so the server makes it only after the message is stored. Delivery comes second, and is allowed to fail.

- **Sent**: our database has it. The sender waits a few milliseconds for that.
- **Delivered**: a device of the other person has it, and said so.

### Keep it for a phone that is offline

![Line 319 waits in Jonas's inbox until his phone comes back and asks for everything after 318](visuals/chat-inbox.json)

Each person has an inbox, a numbered list of what to fetch. The server writes there every time, online or not, so nothing depends on a lucky connection.

- **Catching up** is one question: what came after the last line I have?
- **A notification** through Apple or Google wakes the person. The message is in the inbox.

> **More detail.**
>
> - A notification is only a hint. Apple calls its service best-effort, and keeps one notification for each app while a device is offline.
> - "Sent" waits for the message **and** its inbox lines. If a server crashes between the two, the app gets no answer and sends again, and the missing lines are added.
> - A device that connects enters the directory first and reads its inbox second. The other way round, a message could slip in between.

### Write to a small group

![Platform 7 is stored once, and each of the six members gets a line that points to it](visuals/chat-group.json)

Store the text once and give each member a line, the sender too, for their other devices. A message then costs one small write for each member, which is why we stop at 200.

> **More detail.**
>
> - With three members in an average chat, 42,000 messages a second are 126,000 lines. Shard the inboxes by person.
> - "Delivered" in a group means that every member has it.

## Deep dives

### How does a message find the right server?

![Server 8 stores the message, asks the directory for Jonas, and hands it to server 62](visuals/chat-route.json)

With 100 servers, the other person is nearly always on another one. A directory in memory says which server holds each device.

- **An old entry does no harm**: the message waits in the inbox.
- **No entry**: nobody is there, so send a notification.
- **A dead connection**: ping every 30 seconds, and close it if no answer comes.
- **A dead server**: 100,000 apps connect again, each after a random wait.

> **More detail.**
>
> - **Or publish to a channel** for each person, such as Redis Pub/Sub, which the right server listens to. No lookup, and delivery at most once, which is fine with an inbox.
> - **Or let a [hash](wiki:consistent-hashing-basics) of the person pick the server.** No directory, but adding a server moves about 100,000 connections.
> - 10M entries of about 100 bytes are 1 GB. If they are lost, the servers fill them in again from their open connections.
> - Keep a list of live servers, and ignore entries that name a dead one.
> - TCP is slow to notice a lost phone: Linux checks a silent connection after two hours by default, and only if asked to.

### How do you lose nothing and repeat nothing?

![The answer to message f81 is lost, the app sends it again, and the database keeps one row](visuals/chat-repeat.json)

Each side sends again until it gets an answer, so nothing is lost. A repeat is recognised and changes nothing, which is [idempotency](wiki:api-design#methods-and-idempotency).

- **App to server**: a repeat has the same id, and the database refuses it.
- **Server to app**: a repeat has the same line number, and the app ignores it.

> **More detail.**
>
> - The app keeps a message on the device until `sent` arrives.
> - A gap shows a lost delivery: if 320 comes after 318, the app asks for everything after 318.
> - If the last one is lost, there is no gap. So a connected app also asks every five minutes: 10M apps make about 33,000 small reads a second.

### Which message comes first?

![By the phones' clocks the correction comes first, and by the chat's numbers it comes last](visuals/chat-order.json)

A phone can have a wrong clock, so its time can't decide. The database gives each message the next number of its chat, and every device sorts by that.

- **One counter for each chat**: only messages of the same chat wait for each other.
- **The cost**: there is no order between two chats, and nobody needs one.

> **More detail.**
>
> - Raise the counter and add the message in one [transaction](wiki:design-local-delivery#a-lock-or-a-transaction), so no number is used twice.
> - To keep one sender's messages in order, the server handles each connection's messages one after the other.
> - The chat's number says where a message goes on screen. The inbox line says what a device still misses.

### What if Jonas has a phone and a laptop?

![One inbox with a bookmark for the phone and one for the laptop, which was closed at line 313](visuals/chat-devices.json)

Keep one inbox for the person, and a bookmark for each device: the last line it has. [File sync](wiki:design-file-storage#how-do-the-other-devices-find-out) uses the same idea.

- **The directory** has an entry for each device, so all of them can be reached.
- **Clean up**: a line goes when every device has it, or after 30 days.

> **More detail.**
>
> - A new device, or one that was away for longer, reads the recent messages of each chat instead.
> - The other way is an inbox for each device. It fits end-to-end encryption, which often makes a copy for each device, and it multiplies the writes.
> - "Read" works the same way: a number for each person and chat, which only goes up.

### The whole design

![The final design: chat servers store messages and inbox lines, then ask the directory who is where](visuals/chat-design.json)

The chat servers and the directory can fail, and no message is lost.

> **More detail.**
>
> - **What to say in order**: open connections, store first, an inbox for each person, the directory, ids against repeats, a number for each chat.
> - **Expect a follow-up on "who is online"**: the directory knows. Show it only in the chat that is open, or every connection tells hundreds of people.
> - **Expect a follow-up on huge groups**: a line for each of 100,000 members is too much. Members then read the chat's own list.

+++
title = "Design a file storage service"
topics = ["Case studies"]
order = 2
+++

![After a broken upload, one body starts again from zero, and pieces only send the missing 400 MB](visuals/files-restart.json)

Dropbox and Google Drive keep your files and show the same ones on all your devices. The interview is hard because files are big, and networks break in the middle of them.

## Functional requirements

![Four features to offer: upload, download, share and sync. Three to leave out](visuals/files-scope.json)

All four features belong to the product, so there is little to cut. Agree on the largest file early, because it decides how uploads work.

- **Upload and download**: any kind of file, up to 20 GB.
- **Share**: the owner picks people, who can then open the file.
- **Sync**: a change on one device reaches the others by itself.

> **More detail.**
>
> - Good questions to ask: how large can a file be? Do people work offline? Can two people change the same file?
> - This page answers: 20 GB, yes, and yes, but not together in one open document.
> - Keeping bytes safe on disks is a design of its own. Here we rent object storage, such as Amazon S3.

## Non-functional requirements

![50 GB a day of names, owners and lists against 100 TB a day of file contents](visuals/files-load.json)

What is in the files weighs 2,000 times more than the facts about them. So the two travel separately: facts through our servers, contents around them.

- **Never lose a file**: people delete their own copy once it is stored.
- **Survive a bad network**: a broken upload goes on from where it stopped.
- **Quick sync**: a change shows on other devices within seconds.
- **Private**: only the owner and the people they chose can open a file.

> **More detail.**
>
> - 100 TB a day is about 1.2 GB a second on average.
> - 50 GB of rows a day is 18 TB a year, so plan to [shard](wiki:sharding) them by owner. See [estimation](wiki:back-of-the-envelope).
> - S3 Standard is designed for 99.999999999% durability, with copies in at least three zones.
> - Availability wins over consistency: seeing a new file a few seconds late is fine. See the [CAP theorem](wiki:cap-theorem).

## Core entities

Keep the facts in a database and the contents in object storage. The database only holds where the contents are.

- **File**: name, owner, size, state and current version.
- **Piece**: its place in a version, its size and its fingerprint.
- **Share**: one person, one file, and what they may do.
- **Change**: a numbered line that says which file changed.

> **More detail.**
>
> - A **fingerprint** is a hash of the bytes, such as SHA-256. The same bytes always give the same one.
> - The file has a fingerprint too: the hash of its pieces' fingerprints, in order.

## API design

![Three calls that carry names, sizes and links, and never the contents of a file](visuals/files-api.json)

These calls stay small whatever the size of the file. The contents travel by the links in the answers.

- **`POST /v1/files`** starts an upload and returns signed links.
- **`GET /v1/files/{id}`** returns a link to download one file.
- **`GET /v1/changes`** lists what is new since a change you know.

> **More detail.**
>
> ```text
> POST /v1/files
>   { "name": "harbour.mov", "size": 1000000000, "fingerprint": "b41e..." }
>   201 { "id": "f7", "state": "uploading", "links": [...] }
>
> GET  /v1/files/f7/pieces     which pieces have arrived
> POST /v1/files/f7/complete   check them, then make the file ready
> POST /v1/files/f7/shares     { "person": "tomas", "may": "view" }
> GET  /v1/changes?after=41      200 { "changes": [...], "last": 42 }
> ```
>
> - Take the user from the [login token](wiki:api-design#authentication-and-authorization), never from the body.

## High-level design

### Upload a file

![Ines gets a signed link, sends 1 GB straight to storage, and the server checks before the file is ready](visuals/files-upload.json)

A **signed link** is an address that lets its holder do one thing, for a short time. With it, the app can write to our storage without going through us.

- **Row first**: an upload that stops halfway leaves a trace to clean up.
- **Check last**: the app can crash or lie, so the server asks the storage.

> **More detail.**
>
> - The price is less control: a virus check can only run after the upload.
> - If the app disappears before it says "done", a storage event can tell us that the file arrived.
> - Remove uploads that were never finished. S3 bills for their pieces until you do.

### Download a file

![Tomas's download fills the CDN, and Mia's comes from the copy](visuals/files-download.json)

A [CDN](wiki:networking#cdns-and-regionalization) keeps copies near the readers. It pays off for files many people open, and does little for a file only its owner reads.

> **More detail.**
>
> - Give each version its own address. A copy in the CDN is then never out of date.
> - A download can break too. With HTTP range requests, the app asks only for the bytes it doesn't have.

### Share a file

![A list in the file's row means reading every row, and a row for each share is found by its key](visuals/files-share.json)

Store each share as its own row, with the person first in the key. "Shared with me" is then one quick [lookup](wiki:database-indexing), and so is the check before a download.

> **More detail.**
>
> - To show who can open one file, add a second index with the file first.
> - A shared folder is one row too. The check then also looks at the folders above the file.

## Deep dives

### How do you resume a broken upload?

![A 1 GB film in 125 pieces: 75 arrive, the Wi-Fi drops, and only 50 are sent again](visuals/files-resume.json)

Cut the file on the device, before it is sent. Each piece is its own small upload, so a break costs one piece and the rest is safe.

- **Fingerprint per piece**: the storage refuses a piece that was damaged on the way.
- **Fingerprint for the file**: finds the unfinished upload again after a restart.
- **Several at once**: pieces can go up side by side, which fills a fast line.

> **More detail.**
>
> - S3 calls this a **multipart upload**: S3 joins the parts into one object when you complete it.
> - Its limits: 10,000 parts, each 5 MiB to 5 GiB, except the last. With 8 MB pieces, 20 GB is 2,500 parts.
> - Smaller pieces lose less in a break, but need more requests.
> - Ask for links in batches, or the last ones expire before a slow upload gets to them.

### Who says that a piece arrived?

![The app's word is not checked, the storage's list is true, and its messages can be late](visuals/files-confirm.json)

Let the app report its progress, for the progress bar only. Before the file becomes ready, the server compares the storage's list with the pieces it expects.

> **More detail.**
>
> - In S3 the list is `ListParts`: number, size and checksum of each part, up to 1,000 per answer. For 2,500 parts, that is three calls.
> - S3 can also send an event for each part, but the final check still reads the list.

### How do the other devices find out?

![The studio PC is told at once, and the phone asks for changes after 41 when it wakes](visuals/files-sync.json)

Give every change a number that only goes up. A device remembers the last one it saw, so one question is enough to catch up, after a second or a month.

- **Told**: over an open connection. [Server-Sent Events](wiki:networking#sse-websockets-and-webrtc) are enough, as only we talk.
- **Asks**: when it connects, and every 10 minutes as a safety net.
- **Two edits at once**: keep both files, and let the person choose.

> **More detail.**
>
> - Asking alone is expensive: 10M devices that ask every 10 seconds make 1M requests a second. Every 10 minutes, it is about 17,000.
> - Number the changes for each account. A time is weaker: two changes can share one, and clocks differ.
> - A change to a shared file is written to the list of each person who can open it.
> - To notice two edits at once, the app says which version it started from. Keeping only the last edit is simpler, but silently loses work.

### How do you send only what changed?

![Fixed cuts make all pieces new after a small edit, and cuts by content make one piece new](visuals/files-changed.json)

Compare fingerprints, and send only the pieces the server doesn't have. For that to work after an insert, the **content** has to decide where to cut.

- **How**: slide over the bytes, and cut where a hash of the last few matches a pattern.
- **The cost**: more work for the device, and pieces of different sizes.
- **Fixed cuts are enough** if files are only added to, or never change.

> **More detail.**
>
> - The storage copies the unchanged pieces from the old version itself: `UploadPartCopy` in S3.
> - Other devices compare the two lists of fingerprints, and download only the byte ranges that are new.
> - Or store each piece as an object named by its fingerprint. Versions then share pieces, which saves space, but the app has to join them after every download.

### How do you keep a signed link safe?

![A link works in time, and is refused when the file or the time is wrong](visuals/files-links.json)

A signed link works for **anyone** who has it. So check the person first, then give a link that ends after 5 minutes.

- **When you stop sharing**, links already given still work until they end.
- **A long download** may finish after the end. Only new requests are refused.

> **More detail.**
>
> - Use HTTPS everywhere, and encrypt in storage. S3 does that by default for new objects.
> - Block public access to the storage, so a file can only be read with a signed link.
> - Never hand out another person's file because a fingerprint matches. Fingerprints are not secrets.

### The whole design

![Contents go straight to storage and come back through the CDN, facts go through the servers](visuals/files-design.json)

Contents take one way and facts the other, so our servers stay small however large the files are. If you remember one drawing of this page, take this one.

> **More detail.**
>
> - **What to say in order**: signed links, pieces with fingerprints, the storage's list as the truth, numbered changes, cuts by content.
> - **If the notifier goes down**, sync gets slower and nothing is lost, because devices still ask.
> - **Expect a follow-up on old versions**: keep them for 30 days, for example, then delete them.

+++
title = "Design a video service"
topics = ["Case studies"]
order = 14
+++

![Five segments of a film in three sizes, and the one the player took each time](visuals/video-idea.json)

YouTube and Vimeo take one video and play it on every screen and network. It is hard because each upload is a lot of work, and each view is a lot of bytes.

## Functional requirements

![Four features to offer: upload, watch, watch on a train and jump. Three to leave out](visuals/video-scope.json)

People upload and watch, also on a bad network. Say early that **live video** is out: it leaves no time to prepare.

- **Any screen**: a phone or a TV, with no quality to choose.
- **Jump**: to any minute, without loading what comes before it.

> **More detail.**
>
> - Good questions to ask: how long is a video? How soon must it be ready? Are videos public?
> - This page answers: 10 minutes on average, within a few minutes, and yes.

## Non-functional requirements

![12 TB uploaded and 6 TB made from it a day, against 1,000 TB watched](visuals/video-load.json)

Over 80 bytes go out for each byte that comes in. So work done once, after the upload, pays off if it makes every view smaller.

- **Quick start**: the first picture within a second.
- **No stops**: a soft picture is better than a frozen one.
- **Available**: a new video may appear late, but play has to work.

> **More detail.**
>
> - We assume 10,000 uploads and 10M views a day. An average view is five minutes in 720p, about 100 MB.
> - 1,000 TB a day is 93 gigabits a second on average. See [estimation](wiki:back-of-the-envelope).
> - Storage grows by 18 TB a day, or 6.6 PB a year.
> - 10M views are only 116 questions a second to the database.
> - Availability wins over consistency here. See the [CAP theorem](wiki:cap-theorem).

## Core entities

The database holds small rows. Everything heavy is a file in object storage.

- **Video**: title, owner, state, and the address of its list.
- **Segment**: a file with 6 seconds of the video in one size.
- **List**: a small file that names the segments. Its usual name is **manifest**.
- **Job**: one piece of work, such as "segment 42 in 1080p".

> **More detail.**
>
> - The state goes from `uploading` to `processing` to `ready`, or to `failed`.
> - Videos are read by number, so [shard](wiki:sharding) them by it too.

## API design

![Two calls to our servers, and one to the CDN that returns the list](visuals/video-api.json)

Our servers never carry video. They only say where it is.

- **`POST /v1/videos`** starts an upload and returns signed links.
- **`GET /v1/videos/{id}`** returns the title and the address of the list.
- **`GET …/list.m3u8`** is a plain file from the CDN.

> **More detail.**
>
> ```text
> POST /v1/videos
>   { "title": "Fix a bicycle wheel", "size": 1200000000 }
>   201 { "id": "v31", "state": "uploading", "links": [...] }
>
> GET /v1/videos/v31
>   200 { "title": "Fix a bicycle wheel", "state": "ready",
>         "list": "https://cdn.example/v31/list.m3u8" }
> ```
>
> - `.m3u8` is the list of HLS (HTTP Live Streaming), which also plays recorded video. MPEG-DASH is the other common format, with an `.mpd` file.

## High-level design

### Upload a video

![Elif's film goes to storage, a job starts the workers, and the row says ready at the end](visuals/video-upload.json)

A queue keeps the upload and the work apart. Elif waits only for the upload, and a busy hour just makes the queue longer.

- **The upload itself**: in pieces that survive a break, as in [file storage](wiki:design-file-storage).
- **The original** is never changed, so any size can be made again.

> **More detail.**
>
> - Making a copy in another size or format is called **transcoding**.
> - S3 can send the event to the queue itself. It may report the same upload twice.

### Watch a video

![Jonas's app asks us once, then reads the list and the segments from the CDN](visuals/video-watch.json)

Each segment plays by itself, so the film starts after the first one. To jump, the player asks for the segment of that minute.

- **Plain files over HTTP**: any [CDN](wiki:networking#cdns-and-regionalization) can keep them.
- **If our servers stop**, films that are already playing go on.

> **More detail.**
>
> - For private videos, use a **signed cookie**: one opens all files of a video.

## Deep dives

### How do you make 300 files in a minute?

![A film is cut into 100 segments, and 20 workers make 300 files from them](visuals/video-cut.json)

Cut first, then do the slow part side by side. The machine time stays the same, so speed costs almost nothing extra.

- **Same cuts in all sizes**: segment 42 is the same 6 seconds everywhere, so a player can switch.
- **The price**: more parts to run, and a last step that waits for all others.

> **More detail.**
>
> - A video stores a whole picture now and then, a **key frame**, and only changes in between. Each segment has to start with one. Cut the original at key frames, about 6 seconds apart, which only copies bytes.
> - We assume 1, 3 and 8 seconds of work for a segment in 360p, 720p and 1080p. That is 20 minutes a film, and about 140 busy workers for 10,000 films a day.
> - Shorter segments let the player switch sooner, but mean more requests. Apple recommends 6 seconds.
> - Preview pictures, subtitles and a check for forbidden content are jobs too.

### What if a worker dies?

![A crashed worker's job comes back after 30 seconds, and another worker does it](visuals/video-retry.json)

A worker borrows a job and removes it only when the file is saved. Small jobs make a crash cheap: it loses seconds of work.

- **Same job, same file name**: doing it twice changes nothing.
- **A job that always fails**: after three tries, mark the video as failed.
- **All done?** Keep a mark for each segment, as a count would take a repeated job twice.

> **More detail.**
>
> - Amazon SQS calls this the **visibility timeout**, 30 seconds unless you change it. A worker with a long job can ask for more.
> - Jobs that failed three times go to a **dead-letter queue**.

### When can people watch it?

![20 minutes with one worker, 1 minute with 20 workers, 5 seconds when 360p comes first](visuals/video-ready.json)

As soon as one size is complete. Do the 360p jobs of every film first, publish, and add the larger sizes later.

- **The cost**: the first viewers see a soft picture for a minute.
- **On a busy day** the queue delays 1080p, and new films still appear.
- **Never publish half a size**, or the film stops in the middle.

> **More detail.**
>
> - YouTube does this: low quality comes first, and higher ones can take hours.
> - The upload is now the slow part. 1.2 GB on a line of 40 Mb/s take 4 minutes.
> - To save that time too, start on the first pieces while the rest arrives. Many MP4 files have their index at the end, so the app has to move it first.
> - Waiting for all sizes is simpler, and right for a film premiere.

### How does the player know what exists?

![One list with three sizes, and one list with the segments of 1080p](visuals/video-list.json)

It reads the list. We write that last, so it never names a file that is missing.

- **Segments never change**, so the CDN can keep them for a year.
- **The first list changes** when a size is added, so the CDN keeps it for a minute.

> **More detail.**
>
> - A new version of a film gets new names, so no old copy can get in between.
> - A player that is open keeps the list it has read, and sees a new size the next time.

### How does the player pick a size?

![The size drops to 360p when the train enters the hills, and goes up again after it](visuals/video-switch.json)

It measures how fast the last segments came, and takes the largest size that fits with some room to spare. Only the player knows its line.

- **Some seconds ready** give it time to react.
- **Up slowly, down at once**, or the size keeps changing.
- **A small screen** needs no 1080p, even on a fast line.

> **More detail.**
>
> - This is called **adaptive bitrate streaming**. The bitrate is the bits in one second of video. 8 megabits (Mb) are 1 megabyte (MB).
> - Room to spare: with a line of 5.5 Mb/s, 1080p at 5 Mb/s fits only just. Take 720p.
> - One middle size for everybody looks poor on a TV, and still stops in the hills.
> - Keep about 30 seconds ready. More is wasted when people leave.

### What does the CDN keep, and what does it cost?

![A video watched a lot is in the CDN, one watched now and then only in storage, and an old one in two sizes](visuals/video-keep.json)

The CDN keeps by itself what people watch, and you pay for what it sends. At $0.02 a GB, 1,000 TB cost $20,000 a day, far more than the workers.

- **Send fewer bytes**: make popular videos again in a newer format.
- **Store less**: keep the original in a cheap class, and drop 1080p of videos nobody watches.
- **Don't fill the CDN early**: most videos have few viewers in a region.

> **More detail.**
>
> - $0.02 is about what CloudFront asked in North America in December 2026, above 5 PB a month. Some regions cost four times as much, and large customers pay less.
> - The CDN keeps **segments**, not whole films. The first minute is there more often than the last.
> - The workers: 3,300 machine hours a day. At an assumed $0.20 an hour, that is under $700.
> - AV1 can need half the bytes of H.264, the usual format, but takes more work to make. Keep H.264 for old devices.
> - Netflix puts its own caches inside the networks of internet providers.

### The whole design

![The final design: uploads go through storage, a queue and workers, and views come from the CDN](visuals/video-design.json)

Uploads and views meet only in the stored data, so a flood of uploads never slows a film down.

> **More detail.**
>
> - **What to say in order**: 80 bytes out for each byte in, segments in three sizes, small jobs side by side, 360p first, a list, a player that picks, a CDN.
> - **Expect a follow-up on live video**: the same segments, made while the camera runs, and a list that the player reads again and again.
> - **Expect a follow-up on removing a video**: mark the row, delete the files, and tell the CDN to drop its copies.
> - **Watch** two numbers: how often films stop, and how old the oldest job in the queue is.

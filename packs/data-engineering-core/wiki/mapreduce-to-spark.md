+++
title = "From MapReduce to Spark"
topics = ["Batch processing"]
order = 1
+++

![Three machines count the words of three reviews: each notes its words, sends them to the word's machine, and adds up](visuals/spark-words.json)

To count something in more data than one machine can take, share the counting. **MapReduce** does it in three steps: **map**, **shuffle**, **reduce**. Spark came later and can do far more, but the same three steps are inside it.

- **Map**: each machine works on its own part, and waits for nobody.
- **Shuffle**: everything about one word comes together on one machine. A hash, a number worked out from the word, picks it.
- **Reduce**: each machine finishes its words alone.

> **More detail.**
>
> - You write two functions, map and reduce. Hadoop does the rest: it cuts up the files, starts the tasks, moves the pairs and tries again after a failure.
> - Every machine works out the same hash. So all of them send `good` to the same place without asking each other. The picture uses the hash of Hadoop itself.
> - Map writes its pairs to the local disk, and they are sorted by word. Reduce then gets each word with all its ones.
> - New jobs are rarely written in MapReduce today. You meet it in older systems, and in the words that Spark took over from it.

## Send the code to the data

![Moving 1.6 TB to one server takes 21 minutes on the network. Sending a program of 10 MB to ten machines is 100 MB](visuals/spark-local.json)

A program is small, and the data is not. So Hadoop keeps the files on the same machines that do the work, and starts each task where its part of the file is, when it can.

- **HDFS** is Hadoop's file system. It cuts files into blocks, and keeps three copies of each by default.
- **Spark does the same** when it reads from HDFS: it prefers a machine that has the block.
- **Object storage** (Amazon S3) is elsewhere, so the data does cross the network, but to many machines at once.

> **More detail.**
>
> - 1.6 TB ÷ 1.25 GB a second = 1,280 seconds. 1.25 GB a second is a network card of 10 gigabits.
> - Three copies also mean three machines to choose from. If all of them are busy, Spark waits a moment, 3 seconds by default, and then takes a machine further away.
> - Storage and machines that are apart can each grow on their own, and you can switch the machines off at night. Many teams in the cloud pay for that with the network.

## One job in place of two

![Two MapReduce jobs pass 154 GB through HDFS. One Spark job goes from shuffle to shuffle without it](visuals/spark-memory.json)

A MapReduce job has one shuffle. A question that needs two becomes two jobs, with files between them. Spark takes the whole question as **one job**, with no files in HDFS between its two shuffles.

- **MapReduce**: the result of each job goes to HDFS, and the next job reads it back.
- **Spark**: steps without a shuffle between them run in one go, row after row.
- **Both write shuffle files to local disks.** "Spark works only in memory" is wrong.
- **`cache()`** keeps a table in memory, for a program that needs it more than once.

> **More detail.**
>
> - The pairs: 3.2 billion × 16 bytes (assumed) = 51 GB. HDFS keeps three copies by default, so 154 GB are written.
> - Spark also keeps its processes running for the whole program. MapReduce normally starts a new one for each task.
> - A cached table that doesn't fit into memory is no error. Depending on the storage level, Spark works the missing parts out again, or keeps them on disk.
> - How much quicker Spark is depends on the job. A single pass with one shuffle gains the least.

## Nothing runs until an action

![Three lines of a program are only noted. The fourth asks for the answer, and Spark reads 2.4 GB in place of 16](visuals/spark-lazy.json)

Spark is **lazy**. A transformation only adds a step to a plan. An action asks for a result, and starts a job. Because Spark sees the whole plan first, it can leave out what nobody needs.

- **Transformations**: `select`, `where`, `join`, `groupBy` with a sum or a count.
- **Actions**: `count()` on a table, `collect()`, `show()`, writing a file.
- **An error in the data shows up late**, at the action, and not at the line that caused it.
- **Two actions are two jobs.** What both need may be worked out twice, unless you `cache()` it.

> **More detail.**
>
> - The `sales` are in a column format here, such as Parquet. That is why 3 of 20 columns are 2.4 GB of 16. See [row vs column storage](wiki:row-vs-column-storage).
> - With JSON text Spark would have to read the whole file, whatever the plan says. Without a given list of columns, it even reads the files at the first line, to learn them.
> - To learn the names and types of the columns, Spark looks at the end of a Parquet file as soon as you name it. That is a small job of its own, and it reads no sales.
> - `collect()` brings every row of the answer to the driver. For a large answer, write a table instead.

## Driver, executors, stages and tasks

![A driver hands tasks to ten executors. A job has two stages, of 12,000 tasks and 200 tasks, with a shuffle between them](visuals/spark-cluster.json)

The **driver** runs your program and makes the plan. **Executors** do the work, a task on each core. An action starts a **job**, a shuffle cuts it into **stages**, and a stage has one **task** for each part of the data.

- **Tasks of one stage don't wait for each other.** They do the same work on different parts.
- **The next stage waits** until all tasks of the stage before have finished.
- **[One slow task](wiki:data-skew)** can therefore hold up the whole job.

> **More detail.**
>
> - A cluster manager gives Spark its machines. That is Kubernetes, YARN, or the one that Spark brings along.
> - We use one large executor on each machine because it is easy to count. In practice a machine often has several smaller ones.
> - 200 is Spark's default for the parts after a shuffle. Spark may merge some of them while the job runs. [Partitions and shuffles](wiki:partitions-and-shuffles#how-many-partitions) says how to choose.
> - In Spark's own web page, at port 4040 of the driver, you see all of these: jobs, stages, tasks and their times.

## When a machine dies

![Machine 3 dies halfway through a job. The other nine run its 600 finished tasks again, and keep the 5,400 others](visuals/spark-lost.json)

Spark keeps no second copy of rows between steps, by default. It keeps the plan, so it can read a lost part's piece of the files again and run the same steps. That is called **lineage**. Only what the dead machine had is worked out again.

- **What is lost**: running tasks, cached parts, and the shuffle files on that machine's disk.
- **What it needs**: the source files must still be there, and give the same rows again.
- **The driver is different**: the plan lives there, so without it the whole job has to run again.

> **More detail.**
>
> - [Lineage](wiki:catalog-and-lineage) is also the word for which table was made from which. That one is about tables, and this one about the steps of one job.
> - MapReduce also runs lost tasks again. It has less to work out, as the result of each finished job is safe in HDFS.
> - If the machine dies in stage 2, its files of stage 1 are missing. Spark runs only the missing tasks of stage 1 again, and then goes on.
> - A task may fail 4 times by default. Then Spark gives up on the job, as the fault is probably in the code or the data.
> - A step that gives another result each time, such as one with random numbers, is a problem. Spark may have to run later stages again as well.
> - An **external shuffle service** hands out the shuffle files of an executor that crashed. It doesn't help when the whole machine is gone.

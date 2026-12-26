+++
title = "File formats and schema evolution"
topics = ["Foundations"]
order = 4
+++

![CSV and JSON are text, Avro and Parquet are binary. One sale of 6 values is 28 bytes as CSV, 91 as JSON and 14 as an Avro row](visuals/format-four.json)

Data between programs travels as files and messages. **CSV** and **JSON** are text that anyone can read. **Avro** and **Parquet** are binary, and their files carry their own **schema**: the list of fields and their types.

- **CSV**: a line for each row, values between commas. Exports and spreadsheets.
- **JSON**: every record names its fields, and can nest them. APIs, events and logs.
- **Avro**: binary rows, with the schema once at the start of the file. Moving records.
- **Parquet**: binary, [column by column](wiki:row-vs-column-storage), with the schema at the end. Analytics.

> **More detail.**
>
> - The sizes are of one row alone. Text compresses well, so whole files differ by less.
> - A file with one JSON object on each line is called **JSON Lines**. A large one can be read a line at a time, and split between machines.
> - An Avro row holds no field names, so a reader needs the writer's schema. A file has it at the start. Single messages often name it by a number kept in a **schema registry**.
> - **ORC** is another column format, much used with Hive. **Protocol Buffers** writes rows in binary, and tags each field with a number.

## CSV has no types

![A product name with a comma in it splits a CSV line into four values for three columns, until it is quoted](visuals/format-comma.json)

A CSV file is text and separators, nothing more. Write and read it with a CSV library, which quotes what needs quoting, and check it against a schema on the way in.

- **Quotes** go around a value that holds a comma, a quote or a line break.
- **No types**: `0042` may be a number or a code, `03/04` March or April.
- **A header line**, if there is one, names the columns. It says nothing about their types.

> **More detail.**
>
> - The common rules are written down in RFC 4180. A quote inside a quoted value is written twice.
> - Many files follow other rules, such as `;` between values where the comma marks decimals. Ask the sender which.
> - JSON tells a string from a number, `true`, `false` and `null`. It has no type for a date, and some readers round very large whole numbers.

## Inside a Parquet file

![A Parquet file holds four row groups and then a footer, which lists the lowest and highest day and country of each group](visuals/format-parquet.json)

Parquet cuts a table into **row groups**, and writes each one column by column. The **footer** at the end has the schema, where each piece lies, and often its lowest and highest value. A reader reads it first.

- **Row group**: a slice of the rows, with all their columns.
- **Column chunk**: one column of one row group, in one piece.
- **Page**: a chunk is cut into pages, each compressed on its own.
- **Footer last**: the writer notes what it wrote as it goes, then writes the footer once.

> **More detail.**
>
> - The Parquet project recommends row groups of 512 MB to 1 GB. Spark writes groups of 128 MB unless told otherwise.
> - The lowest and highest values, called **statistics**, are optional. The common writers record them.
> - A file starts and ends with the four bytes `PAR1`. Just before the closing `PAR1` stands the footer's length, which is how a reader finds it.
> - Adding rows later usually means writing a new file.

## Skipping row groups

![In a file sorted by day, a query for one day reads one row group of four. A query for one country reads all four](visuals/format-skip.json)

A reader compares the query's filter with the footer, and leaves out the row groups that can't match. That works well for the column the file is sorted by, and often not at all for the others.

- **Two savings**: only the named columns, and only the groups that may match.
- **Sorted by day**: each group covers its own days, so most are skipped.
- **Countries all mixed**: each group spans AT to PT, so none is skipped.
- **Sort by what queries filter on** most often.

> **More detail.**
>
> - Min and max only say what can't be there. A group that runs from AT to PT may hold no sale from IE, and is still read.
> - Parquet can also keep min and max for each page, in a **page index**. A reader that uses it skips pages inside a group.
> - Engines call this row group pruning, or predicate pushdown. It depends on the engine and on the file.
> - How to lay out many files for this: see [order inside the files](wiki:file-layout-and-tuning#order-inside-the-files).

## A new field

![A field with a default: a new reader fills it in for an old order, and an old reader skips it in a new one](visuals/format-compat.json)

Writers and readers are rarely upgraded on the same day, and old files stay. So a new schema should work with the old one both ways. A field with a **default** does.

- **Backward compatible**: new readers can read old data. Upgrade readers first.
- **Forward compatible**: old readers can read new data. Upgrade writers first.
- **Fully compatible**: both, so either side can be upgraded first.

> **More detail.**
>
> - An Avro reader takes two schemas: the writer's, and its own. It matches fields by name, ignores those it doesn't know, and fills in defaults for those it misses. A missing field with no default is an error.
> - A **schema registry** can refuse a new schema that breaks readers. Unless set otherwise, Confluent's checks that new readers can read data of the version before, not of older ones.

## Safe and breaking changes

![Adding or dropping a field with a default works both ways. Renaming a required field or retyping one does not](visuals/format-changes.json)

Before changing a schema, ask who still reads the old shape, and which old data is still around. A field with a default can come and go. A new name or type can break a reader.

- **Safe both ways**: add or drop a field that has a default.
- **One way only**: add or drop a required field (no default), widen a type, rename with an alias.
- **Neither way**: text that becomes a number.
- **To rename safely**, add the new field with a default, write both, and keep the old one until nothing reads it.

> **More detail.**
>
> - An **alias** tells an Avro reader the field's old name. A library may support aliases or not, so check yours.
> - Avro reads an `int` as a `long`, `float` or `double`, and never the other way round.
> - A [table format](wiki:warehouse-lake-lakehouse) such as Apache Iceberg gives each column a number, so that a renamed column keeps its values.
> - How teams agree on such changes: see [schema changes and data contracts](wiki:schema-changes-and-contracts).

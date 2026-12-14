import type { Module } from "@/types/curriculum";

export const module01Storage: Module = {
  id: "storage-formats",
  number: "01",
  title: "Storage & File Formats",
  subtitle: "How bytes are laid out on object storage and why format choice dictates 90% of query cost.",
  accentColor: "#7c3aed",
  lessons: [
    {
      slug: "row-vs-columnar",
      moduleId: "storage-formats",
      number: 1,
      title: "Row vs. Columnar (CSV vs. Parquet)",
      durationMin: 8,
      difficulty: "Beginner",
      scenario: "An analyst runs SELECT SUM(amount) FROM orders on a 40 GB daily dataset. Why does CSV take 38 seconds while Parquet finishes in 1.4 seconds?",
      youWillLearn: [
        "Why row-oriented formats (CSV/JSON) force full-file scans even for 1 column",
        "How Parquet splits data into Row Groups and Column Chunks",
        "Why columnar encoding (RLE, dictionary) shrinks storage by 5–10x",
      ],
      deepDive: {
        overview:
          "At petabyte scale on S3 or GCS, network I/O and object-store GET latency dominate query cost. Columnar formats like Apache Parquet co-locate values of the same column inside 128 MB Row Groups, allowing query engines to fetch only the requested byte ranges via HTTP Range GETs while achieving 5–10x compression through dictionary, RLE, and Zstd encoding.",
        productionCode: {
          title: "Convert raw CSV to Zstd-compressed Parquet with DuckDB",
          language: "sql",
          code: `COPY (
  SELECT order_id, customer_id, amount, created_at
  FROM read_csv('s3://raw-bucket/orders/*.csv', header = true)
)
TO 's3://lake-bucket/orders/'
(FORMAT PARQUET, COMPRESSION ZSTD, ROW_GROUP_SIZE 1000000, PER_THREAD_OUTPUT TRUE);`,
        },
        tradeoffs: [
          {
            option: "Parquet (Zstd / Snappy)",
            pros: "5–10x smaller on disk, column projection via Range GETs, vectorized SIMD decoding.",
            cons: "Expensive single-row updates/point lookups (SELECT * must stitch all column chunks).",
          },
          {
            option: "Row-Major (CSV / JSON / Avro)",
            pros: "Streaming append-friendly, fast full-row serialization for OLTP/Kafka.",
            cons: "Forces 100% column scan on analytical queries; poor compression across mixed types.",
          },
        ],
        pitfalls: [
          "Writing Row Groups that are too small (< 16 MB) inflates footer metadata and destroys compression ratios.",
          "Using SELECT * in BI dashboards against 200-column Parquet tables negates column projection completely.",
          "Choosing Gzip over Zstd/Snappy trades massive CPU decompression overhead for marginal space savings.",
        ],
      },
      steps: [
        {
          id: "s1",
          chapter: "problem",
          shortTitle: "Query Arrives",
          title: "The 38-Second Query",
          description: "The analytics engine parses SELECT SUM(amount) FROM orders. Only 1 out of 24 columns is needed.",
          body: [
            "An analyst runs a simple daily revenue total: SELECT SUM(amount) FROM orders. The table has 24 columns (customer_id, address, user_agent, timestamps, etc.) and 120 million rows.",
            "Even though the query only touches 1 column (amount), running it against CSV takes 38.2 seconds—while the exact same data in Parquet finishes in 1.4 seconds. To see why, we have to look at how bytes are laid out on disk.",
          ],
          callout: {
            kind: "insight",
            title: "WHY STORAGE LAYOUT MATTERS",
            text: "Analytical queries are usually wide-table, few-column aggregations. Your file format decides whether the engine reads 100% of the table or just the 4% you actually asked for.",
          },
          nodes: [
            { id: "client", label: "Analyst SQL", sublabel: "SUM(amount)", kind: "client", x: 14, y: 50, status: "active" },
            { id: "engine", label: "Query Engine", sublabel: "Trino / DuckDB", kind: "worker", x: 48, y: 50, status: "idle" },
            { id: "csv", label: "orders.csv", sublabel: "40 GB · Row-major", kind: "storage", x: 84, y: 28, status: "idle" },
            { id: "pq", label: "orders.parquet", sublabel: "4.8 GB · Columnar", kind: "storage", x: 84, y: 74, status: "idle" },
          ],
          edges: [
            { id: "e1", from: "client", to: "engine", label: "1 col needed", active: true, variant: "normal", packets: 2 },
            { id: "e2", from: "engine", to: "csv", active: false },
            { id: "e3", from: "engine", to: "pq", active: false },
          ],
          metrics: [
            { label: "Columns Needed", value: "1 / 24", tone: "neutral" },
            { label: "Bytes Scanned", value: "0 MB", tone: "neutral" },
            { label: "Elapsed", value: "0.0 s", tone: "neutral" },
            { label: "Compression", value: "Pending", tone: "neutral" },
          ],
        },
        {
          id: "s2",
          chapter: "walkthrough",
          shortTitle: "CSV Full Scan",
          title: "CSV Forces a Full Row Scan",
          changes: ["+ 40.0 GB S3 read", "~ 24/24 columns parsed", "− 38.2 s elapsed"],
          description: "Because CSV stores row 1 completely before row 2, the engine must read and parse every delimiter across all 24 columns just to extract amount.",
          body: [
            "Row-oriented formats like CSV and JSON write every column of row 1 contiguously, followed by a newline, then row 2. There is no byte-offset index telling the engine where column #17 (amount) starts.",
            "So the engine has no choice: it downloads all 40 GB from object storage, scans every byte for commas and quotes, parses 23 irrelevant columns into memory, and throws them away.",
          ],
          callout: {
            kind: "math",
            title: "WASTED I/O & CPU MATH",
            text: "At ~1.05 GB/s S3 + CPU CSV parsing throughput, reading 40 GB takes ~38 seconds—and 96% of those bytes were never used by SUM(amount).",
          },
          nodes: [
            { id: "client", label: "Analyst SQL", sublabel: "Waiting...", kind: "client", x: 14, y: 50, status: "idle" },
            { id: "engine", label: "Query Engine", sublabel: "Parsing 24 cols", kind: "worker", x: 48, y: 50, status: "warning", badge: "CPU Bound" },
            { id: "csv", label: "orders.csv", sublabel: "Reading 100%", kind: "storage", x: 84, y: 28, status: "error", badge: "40 GB" },
            { id: "pq", label: "orders.parquet", sublabel: "4.8 GB · Columnar", kind: "storage", x: 84, y: 74, status: "idle" },
          ],
          edges: [
            { id: "e1", from: "client", to: "engine", active: false },
            { id: "e2", from: "engine", to: "csv", label: "Full scan 40 GB", active: true, variant: "bottleneck", packets: 4 },
            { id: "e3", from: "engine", to: "pq", active: false },
          ],
          metrics: [
            { label: "Columns Parsed", value: "24 / 24", tone: "bad" },
            { label: "Bytes Scanned", value: "40.0 GB", tone: "bad" },
            { label: "Elapsed", value: "38.2 s", tone: "bad" },
            { label: "S3 GET Cost", value: "High", tone: "warn" },
          ],
        },
        {
          id: "s3",
          chapter: "walkthrough",
          shortTitle: "Parquet Footer",
          title: "Parquet Reads Footer Metadata First",
          changes: ["+ 64 KB range GET", "~ Byte offsets mapped", "− 23 unused cols skipped"],
          description: "Parquet stores a footer at the end of each file listing exact byte offsets for every Row Group and Column Chunk.",
          body: [
            "Parquet flips the layout: it groups rows into ~128 MB Row Groups, and inside each Row Group it stores every column's values contiguously as its own Column Chunk.",
            "At the very end of the file, Parquet writes a compact Footer containing the schema, exact byte offsets for every chunk, and min/max statistics. The engine issues a single 64 KB HTTP Range GET on the tail of the file to map out where 'amount' lives.",
          ],
          callout: {
            kind: "code",
            title: "HOW THE ENGINE READS THE FOOTER",
            text: "Instead of downloading the 4.8 GB file, the engine reads only the last 64 KB first—then jumps straight to the exact byte range of the 'amount' column.",
            code: `-- Parquet file layout on S3:
[Row Group 0: col1..col24 chunks]
[Row Group 1: col1..col24 chunks]
[Footer (64 KB): byte offsets + min/max stats]
[4-byte magic: "PAR1"]`,
          },
          nodes: [
            { id: "client", label: "Analyst SQL", sublabel: "SUM(amount)", kind: "client", x: 14, y: 50, status: "idle" },
            { id: "engine", label: "Query Engine", sublabel: "Read Footer", kind: "worker", x: 48, y: 50, status: "active" },
            { id: "csv", label: "orders.csv", sublabel: "Skipped", kind: "storage", x: 84, y: 28, status: "idle" },
            { id: "pq", label: "Parquet Footer", sublabel: "Col offsets + stats", kind: "storage", x: 84, y: 74, status: "active", badge: "64 KB" },
          ],
          edges: [
            { id: "e1", from: "client", to: "engine", active: false },
            { id: "e2", from: "engine", to: "csv", active: false },
            { id: "e3", from: "engine", to: "pq", label: "Range GET footer", active: true, variant: "normal", packets: 1 },
          ],
          metrics: [
            { label: "Columns Needed", value: "1 / 24", tone: "good" },
            { label: "Metadata Read", value: "64 KB", tone: "good" },
            { label: "Elapsed", value: "0.05 s", tone: "good" },
            { label: "Seek Ops", value: "1", tone: "good" },
          ],
        },
        {
          id: "s4",
          chapter: "walkthrough",
          shortTitle: "Col Projection",
          title: "Column Projection + RLE Compression",
          changes: ["− 39.8 GB I/O saved", "+ 180 MB amount chunk", "~ 27x faster"],
          description: "The engine issues HTTP Range GETs only for the 'amount' column chunks. Similar values compress tightly with dictionary + Zstd.",
          body: [
            "Armed with the footer offsets, the engine skips all 23 unused columns and fetches only the 'amount' column chunks across the Row Groups.",
            "Because all values in a chunk share the same data type (e.g., DECIMAL/INT64) and often repeat, encodings like Dictionary, Run-Length Encoding (RLE), and Zstd shrink the column from ~960 MB raw down to just 180 MB.",
          ],
          compare: {
            leftTitle: "CSV (Row-Major)",
            leftItems: [
              "Scans all 24 columns (40 GB)",
              "Text parsing overhead per field",
              "Poor compression across mixed types",
            ],
            rightTitle: "Parquet (Columnar)",
            rightItems: [
              "Reads 1 column chunk (180 MB)",
              "Binary, vectorized SIMD decoding",
              "5–10x smaller via RLE + Dictionary",
            ],
          },
          callout: {
            kind: "insight",
            title: "VECTORIZED SIMD EXECUTION",
            text: "Because a Column Chunk holds homogeneous typed values in contiguous memory, engines like DuckDB and Velox process 2,048 values per CPU cycle using SIMD instructions.",
          },
          nodes: [
            { id: "client", label: "Analyst SQL", sublabel: "Receiving result", kind: "client", x: 14, y: 50, status: "success" },
            { id: "engine", label: "Query Engine", sublabel: "Vectorized Sum", kind: "worker", x: 48, y: 50, status: "success" },
            { id: "csv", label: "orders.csv", sublabel: "40 GB", kind: "storage", x: 84, y: 28, status: "idle" },
            { id: "pq", label: "amount Chunk", sublabel: "Zstd Compressed", kind: "storage", x: 84, y: 74, status: "success", badge: "180 MB" },
          ],
          edges: [
            { id: "e1", from: "engine", to: "client", label: "Result: $14.2M", active: true, variant: "fast", packets: 2 },
            { id: "e2", from: "engine", to: "csv", active: false },
            { id: "e3", from: "pq", to: "engine", label: "180 MB only", active: true, variant: "fast", packets: 3 },
          ],
          metrics: [
            { label: "Columns Scanned", value: "1 / 24", tone: "good" },
            { label: "Bytes Scanned", value: "180 MB", tone: "good" },
            { label: "Elapsed", value: "1.4 s", tone: "good" },
            { label: "Speedup", value: "27x faster", tone: "good" },
          ],
        },
        {
          id: "s5",
          chapter: "edge-case",
          shortTitle: "SELECT * Trap",
          title: "When Columnar Hurts: SELECT * Point Lookups",
          changes: ["+ 24 range GETs", "− Column pruning lost", "~ 4.8 GB scanned"],
          description: "If a query reads all 24 columns for a single order_id, Parquet has to stitch 24 separate chunks together.",
          body: [
            "Columnar isn't free. If an API or debugging query runs SELECT * FROM orders WHERE order_id = 'ord_9912', the engine must issue 24 separate Range GETs (one per column) and reassemble the row.",
            "That's why transactional databases (Postgres, MySQL) stay row-major for OLTP point lookups, while data lakes and warehouses (DuckDB, Snowflake, BigQuery, Trino) use columnar storage for OLAP analytics.",
          ],
          callout: {
            kind: "warning",
            title: "AVOID SELECT * IN ANALYTICS",
            text: "Running SELECT * on a 200-column Parquet table defeats column projection and forces the engine to decode every chunk.",
          },
          nodes: [
            { id: "client", label: "SELECT *", sublabel: "All 24 columns", kind: "client", x: 14, y: 50, status: "warning" },
            { id: "engine", label: "Query Engine", sublabel: "24 Range GETs", kind: "worker", x: 48, y: 50, status: "warning", badge: "Row Assembly" },
            { id: "pq", label: "24 Column Chunks", sublabel: "Must read all", kind: "storage", x: 84, y: 50, status: "warning", badge: "4.8 GB" },
          ],
          edges: [
            { id: "e1", from: "client", to: "engine", label: "SELECT *", active: true, variant: "bottleneck", packets: 2 },
            { id: "e2", from: "pq", to: "engine", label: "24 chunks", active: true, variant: "bottleneck", packets: 4 },
          ],
          metrics: [
            { label: "Columns Needed", value: "24 / 24", tone: "warn" },
            { label: "Range GETs", value: "24x more", tone: "warn" },
            { label: "Bytes Scanned", value: "4.8 GB", tone: "warn" },
            { label: "Best Format", value: "Row (OLTP)", tone: "neutral" },
          ],
        },
        {
          id: "s6",
          chapter: "recap",
          shortTitle: "Recap",
          title: "Recap: Choosing Your Storage Layout",
          callout: {
            kind: "next",
            title: "COMING UP NEXT",
            text: "Even with Parquet, scanning 1,000 days of files still wastes I/O. Next, see how Partitioning & Pruning skip entire directories before opening a single footer.",
          },
          description: "Parquet cut this query from 40 GB to 180 MB (27x faster) by combining footer metadata, column projection, and type-specific compression.",
          body: [
            "Of the 38.2 seconds spent on CSV, almost all of it was wasted reading and parsing 23 columns the query never asked for. Parquet's footer + column chunks cut I/O by 99.5%.",
            "In production, aim for 128–512 MB Parquet files with ~128 MB Row Groups compressed with Zstd, and reserve row-major formats for transactional OLTP or streaming ingestion buffers.",
          ],
          takeaways: [
            "Use row-major (Postgres, JSON/CSV) for OLTP single-row reads/writes or streaming ingestion buffers.",
            "Use columnar (Parquet/ORC) for analytical scans, aggregations, and data lake storage.",
            "Target 128–512 MB Parquet files with ~128 MB Row Groups so footers stay compact and S3 Range GETs stay fast.",
            "Always project only the columns you need—avoid SELECT * in production analytics.",
          ],
          nodes: [
            { id: "client", label: "OLAP Query", sublabel: "Projected cols", kind: "client", x: 18, y: 50, status: "success" },
            { id: "engine", label: "Vector Engine", sublabel: "SIMD + Stats", kind: "worker", x: 50, y: 50, status: "success" },
            { id: "pq", label: "Parquet Lake", sublabel: "128 MB Row Groups", kind: "storage", x: 82, y: 50, status: "success", badge: "27x Faster" },
          ],
          edges: [
            { id: "e1", from: "client", to: "engine", active: true, variant: "fast", packets: 2 },
            { id: "e2", from: "pq", to: "engine", label: "180 MB / 1.4s", active: true, variant: "fast", packets: 2 },
          ],
          metrics: [
            { label: "I/O Reduction", value: "99.5%", tone: "good" },
            { label: "Compression", value: "8.3x", tone: "good" },
            { label: "Speedup", value: "27x", tone: "good" },
            { label: "File Target", value: "128–512 MB", tone: "good" },
          ],
        },
      ],
    },
    {
      slug: "partitioning-and-pruning",
      moduleId: "storage-formats",
      number: 2,
      title: "Partitioning & Pruning",
      durationMin: 7,
      difficulty: "Beginner",
      scenario: "A 5-year events table has 18,000 Parquet files. A dashboard only wants yesterday's metrics.",
      youWillLearn: [
        "How Hive-style directory partitioning (dt=YYYY-MM-DD) organizes files",
        "How partition pruning eliminates 99.9% of files before opening a single byte",
        "Why over-partitioning on high-cardinality columns (like user_id) backfires",
      ],
      deepDive: {
        overview:
          "Partitioning physically groups table files by low-cardinality filter columns (such as event date or region) so query planners can prune entire directories before touching object storage. At scale, effective partitioning cuts S3 LIST/GET API calls and planning latency from tens of seconds down to milliseconds, whereas over-partitioning on high-cardinality keys creates millions of tiny files that cripple metadata servers.",
        productionCode: {
          title: "Iceberg Hidden Partitioning by Day (No Extra Column Needed)",
          language: "sql",
          code: `CREATE TABLE prod.analytics.events (
  event_id STRING,
  user_id BIGINT,
  event_type STRING,
  event_ts TIMESTAMP,
  payload STRING
)
USING iceberg
PARTITIONED BY (days(event_ts), bucket(16, user_id))
TBLPROPERTIES ('write.parquet.compression-codec' = 'zstd');`,
        },
        tradeoffs: [
          {
            option: "Coarse Partitioning (days(ts) / month(ts))",
            pros: "Large 256 MB–1 GB files, fast S3 LIST/manifest planning, minimal metadata overhead.",
            cons: "Single-hour queries still scan a full day's partition unless paired with min/max sorting.",
          },
          {
            option: "Fine Partitioning (hour(ts) + country + platform)",
            pros: "Ultra-tight pruning for narrow slice queries.",
            cons: "Explodes file count by 24 x 200 x 5 = 24,000x, causing small-file fragmentation and driver OOM.",
          },
        ],
        pitfalls: [
          "Wrapping partition columns in functions in Hive-style SQL (e.g., WHERE YEAR(dt) = 2026) disables partition pruning completely.",
          "Partitioning by high-cardinality IDs (user_id, session_id) creates millions of 2 KB files where Parquet footers exceed the data size.",
          "Skewed partitions (e.g., country='US' = 80% of data) still leave one huge partition while 190 others are tiny.",
        ],
      },
      steps: [
        {
          id: "s1",
          chapter: "problem",
          title: "Unpartitioned Flat Bucket",
          description: "Without partitioning, all 18,000 files sit in s3://events/. Even for 1 day of data, the engine must list and inspect footers across all files.",
          body: [
            "Over 5 years, an events pipeline writes 10 Parquet files per day into a single flat prefix: s3://events/part-00001.parquet through part-18000.parquet. A morning dashboard runs SELECT COUNT(*) FROM events WHERE dt = '2026-12-12'.",
            "Because file names carry no date metadata, the query planner must issue 18 paginated S3 LIST calls (1,000 keys per call) and read 18,000 Parquet footers—spending 11.4 seconds on metadata alone before processing a single row.",
          ],
          callout: {
            kind: "warning",
            title: "THE O(N) METADATA BOTTLENECK",
            text: "Flat object-store layouts force O(N) LIST + footer GET operations on every query, regardless of how selective your WHERE clause is.",
          },
          nodes: [
            { id: "q", label: "Dashboard Query", sublabel: "WHERE dt='2026-12-12'", kind: "client", x: 16, y: 50, status: "active" },
            { id: "plan", label: "Query Planner", sublabel: "Listing 18,000 files", kind: "router", x: 50, y: 50, status: "warning" },
            { id: "s3", label: "s3://events/", sublabel: "18,000 files (5 yrs)", kind: "storage", x: 84, y: 50, status: "error", badge: "100% Listed" },
          ],
          edges: [
            { id: "e1", from: "q", to: "plan", active: true, variant: "normal", packets: 2 },
            { id: "e2", from: "plan", to: "s3", label: "Inspect 18k footers", active: true, variant: "bottleneck", packets: 4 },
          ],
          metrics: [
            { label: "Files Inspected", value: "18,000", tone: "bad" },
            { label: "Partitions Pruned", value: "0%", tone: "bad" },
            { label: "Planning Time", value: "11.4 s", tone: "bad" },
            { label: "S3 LIST Calls", value: "18", tone: "warn" },
          ],
        },
        {
          id: "s2",
          chapter: "walkthrough",
          title: "Partitioned by Event Date",
          description: "Data is written into folders by dt=YYYY-MM-DD. The planner matches WHERE dt='2026-12-12' against directory names.",
          body: [
            "By organizing writes into Hive-style prefixes (s3://events/dt=2026-12-12/part-*.parquet), the catalog tracks 1,825 date partitions instead of 18,000 undifferentiated files.",
            "When the dashboard filters on dt='2026-12-12', the planner prunes 1,824 partitions in 40 ms and opens only the 10 files (620 MB) belonging to yesterday—eliminating 99.94% of file I/O.",
          ],
          callout: {
            kind: "insight",
            title: "ZERO-BYTE PRUNING",
            text: "Partition pruning happens at the catalog/path level before a single Parquet footer is fetched from S3.",
          },
          nodes: [
            { id: "q", label: "Dashboard Query", sublabel: "WHERE dt='2026-12-12'", kind: "client", x: 15, y: 50, status: "active" },
            { id: "plan", label: "Catalog / Planner", sublabel: "Prunes 1,824 days", kind: "router", x: 48, y: 50, status: "success", badge: "Pruned 99.9%" },
            { id: "p1", label: "dt=2026-12-11/", sublabel: "Skipped", kind: "storage", x: 84, y: 22, status: "idle" },
            { id: "p2", label: "dt=2026-12-12/", sublabel: "10 files", kind: "storage", x: 84, y: 50, status: "success", badge: "Matched" },
            { id: "p3", label: "dt=2026-12-13/", sublabel: "Skipped", kind: "storage", x: 84, y: 78, status: "idle" },
          ],
          edges: [
            { id: "e1", from: "q", to: "plan", active: true, variant: "fast", packets: 2 },
            { id: "e2", from: "plan", to: "p2", label: "Read 10 files", active: true, variant: "fast", packets: 3 },
          ],
          metrics: [
            { label: "Files Inspected", value: "10", tone: "good" },
            { label: "Partitions Pruned", value: "99.94%", tone: "good" },
            { label: "Planning Time", value: "40 ms", tone: "good" },
            { label: "Bytes Scanned", value: "620 MB", tone: "good" },
          ],
        },
        {
          id: "s3",
          chapter: "walkthrough",
          title: "Hidden Partitioning & Transforms",
          description: "Modern formats like Iceberg derive partitions from event_ts automatically using days(event_ts) without exposing a separate dt string column.",
          body: [
            "In legacy Hive tables, analysts had to remember to filter on the derived string column dt='2026-12-12'—querying WHERE event_ts >= '2026-12-12 00:00:00' silently triggered a full 5-year table scan.",
            "Iceberg's hidden partitioning records the transform days(event_ts) in table metadata, so any timestamp predicate automatically prunes daily partitions without forcing users to know the physical folder layout.",
          ],
          callout: {
            kind: "code",
            title: "TRANSFORM-AWARE PREDICATE",
            text: "Even though the user filters on raw event_ts, Iceberg translates the range into partition bounds.",
            code: `-- Analyst writes natural SQL:
SELECT COUNT(*) FROM events
WHERE event_ts >= TIMESTAMP '2026-12-12 00:00:00';
-- Iceberg auto-prunes to partition: event_ts_day = 2026-12-12`,
          },
          nodes: [
            { id: "q", label: "Natural SQL", sublabel: "WHERE event_ts >= ...", kind: "client", x: 16, y: 50, status: "active" },
            { id: "ice", label: "Iceberg Transform", sublabel: "days(event_ts)", kind: "router", x: 50, y: 50, status: "success", badge: "Auto-Prune" },
            { id: "p2", label: "Day 2026-12-12", sublabel: "10 files", kind: "storage", x: 84, y: 50, status: "success" },
          ],
          edges: [
            { id: "e1", from: "q", to: "ice", label: "Timestamp filter", active: true, variant: "fast", packets: 2 },
            { id: "e2", from: "ice", to: "p2", label: "Partition match", active: true, variant: "fast", packets: 2 },
          ],
          metrics: [
            { label: "User Error Risk", value: "Eliminated", tone: "good" },
            { label: "Files Scanned", value: "10 / 18,000", tone: "good" },
            { label: "Planning Time", value: "35 ms", tone: "good" },
            { label: "Schema Evolution", value: "Zero rewrite", tone: "good" },
          ],
        },
        {
          id: "s4",
          chapter: "edge-case",
          title: "The Anti-Pattern: Over-Partitioning",
          description: "Partitioning by (dt, user_id) creates millions of tiny 2 KB folders. S3 LIST latency explodes and files become smaller than their Parquet footers.",
          body: [
            "A common mistake is partitioning by a high-cardinality column like (dt, user_id) with 200,000 daily active users. That creates 200,000 folders per day—1.4 million folders in a single week—with an average file size of 2 KB.",
            "At 2 KB per file, 85% of storage is Parquet footer overhead, S3 API costs skyrocket, and a 7-day query times out in the planner before reading any rows.",
          ],
          callout: {
            kind: "math",
            title: "PARTITION SIZING RULE OF THUMB",
            text: "Each partition should hold at least 256 MB–1 GB of data. If your daily volume is 500 MB, partition by month (15 GB/partition), not by hour (20 MB/partition).",
          },
          nodes: [
            { id: "q", label: "Query", sublabel: "7-day range", kind: "client", x: 15, y: 50, status: "active" },
            { id: "plan", label: "Planner", sublabel: "OOM on metadata", kind: "router", x: 50, y: 50, status: "error", badge: "1.4M Folders" },
            { id: "s3", label: "dt=.../user_id=*/", sublabel: "2 KB tiny files", kind: "storage", x: 85, y: 50, status: "error" },
          ],
          edges: [
            { id: "e1", from: "q", to: "plan", active: true, variant: "error", packets: 2 },
            { id: "e2", from: "plan", to: "s3", label: "1.4M LIST ops", active: true, variant: "error", packets: 5 },
          ],
          metrics: [
            { label: "Avg File Size", value: "2 KB", tone: "bad" },
            { label: "Metadata Overhead", value: "85%", tone: "bad" },
            { label: "Planning Time", value: "Timeout", tone: "bad" },
            { label: "Partition Key", value: "Too granular", tone: "warn" },
          ],
        },
        {
          id: "s5",
          chapter: "recap",
          title: "Recap: Designing Partition Keys",
          description: "Coarse time-based partitioning pruned 99.94% of files and dropped planning from 11.4s to 40ms without fragmenting storage.",
          body: [
            "Partitioning is your coarsest pruning lever: it eliminates whole directories at metadata time before any Parquet file is opened.",
            "Keep partition cardinality low so every partition stays in the 256 MB–1 GB+ sweet spot, and rely on sorting or bucketing for high-cardinality filters like user_id.",
          ],
          callout: {
            kind: "insight",
            title: "PARTITION + SORT SYNERGY",
            text: "Partition by coarse time (day/month) for macro pruning, then sort within partitions by high-cardinality IDs for micro pruning.",
          },
          takeaways: [
            "Partition on low-cardinality columns used in 80%+ of WHERE clauses (typically event date or month).",
            "Target at least 256 MB–1 GB per partition to avoid S3 LIST bottlenecks and small-file overhead.",
            "Use Iceberg hidden partitioning (days(ts)) so queries on raw timestamps prune automatically.",
            "Never partition directly on high-cardinality keys like user_id or order_id; use bucketing or Z-ordering instead.",
          ],
          nodes: [
            { id: "q", label: "Dashboard SQL", sublabel: "WHERE dt / event_ts", kind: "client", x: 18, y: 50, status: "success" },
            { id: "plan", label: "Iceberg Planner", sublabel: "Prunes 99.9%", kind: "router", x: 50, y: 50, status: "success" },
            { id: "s3", label: "Target Partition", sublabel: "620 MB / 10 files", kind: "storage", x: 82, y: 50, status: "success", badge: "40 ms Plan" },
          ],
          edges: [
            { id: "e1", from: "q", to: "plan", active: true, variant: "fast", packets: 2 },
            { id: "e2", from: "plan", to: "s3", label: "99.94% Pruned", active: true, variant: "fast", packets: 2 },
          ],
          metrics: [
            { label: "Files Pruned", value: "99.94%", tone: "good" },
            { label: "Planning Latency", value: "40 ms", tone: "good" },
            { label: "Target Partition", value: "256 MB–1 GB", tone: "good" },
            { label: "S3 LIST Calls", value: "0 (Manifest)", tone: "good" },
          ],
        },
      ],
    },
    {
      slug: "predicate-pushdown",
      moduleId: "storage-formats",
      number: 3,
      title: "Predicate Pushdown & Min/Max Stats",
      durationMin: 8,
      difficulty: "Intermediate",
      scenario: "You're searching for user_id = 98412 inside a single 1 GB Parquet partition. Can the engine skip 95% of that file without reading rows?",
      youWillLearn: [
        "How Parquet Row Groups store min/max statistics per column",
        "How engines push WHERE filters down to the storage reader",
        "Why sorting data (Z-Ordering / clustering) makes min/max pruning sharper",
      ],
      deepDive: {
        overview:
          "Even after partition pruning narrows a query to a single 1 GB Parquet file, scanning the entire file wastes I/O for selective point or range queries. Parquet and Iceberg store per-Row-Group min/max bounds and optional Bloom filters, allowing storage readers to skip irrelevant Row Groups and Pages entirely—provided the data is sorted or clustered on the filter column.",
        productionCode: {
          title: "Sort & Write Parquet with Bloom Filters in Spark",
          language: "sql",
          code: `ALTER TABLE prod.analytics.events
WRITE ORDERED BY (user_id, event_ts);

-- Enable Parquet Bloom filters on high-cardinality lookup columns
ALTER TABLE prod.analytics.events SET TBLPROPERTIES (
  'write.parquet.bloom-filter-enabled.column.user_id' = 'true',
  'write.parquet.bloom-filter-fpp.column.user_id' = '0.01'
);`,
        },
        tradeoffs: [
          {
            option: "Global Sort / Z-Order Clustering",
            pros: "Produces tight, disjoint min/max ranges so 90–99% of Row Groups are skipped with zero extra index storage.",
            cons: "Requires an expensive sort shuffle during batch writes or background compaction.",
          },
          {
            option: "Parquet Bloom Filters",
            pros: "Skips Row Groups on unsorted high-cardinality equality lookups (UUIDs, emails) with <1% false positives.",
            cons: "Adds ~1–2 MB of bitset overhead per Row Group and only accelerates equality (= / IN), not range (< / >) filters.",
          },
        ],
        pitfalls: [
          "Leaving data in random arrival order makes every Row Group's min/max span [1, 100000], rendering predicate pushdown useless.",
          "Applying SQL functions to the filtered column (e.g., CAST(user_id AS STRING) = '98412') blocks predicate pushdown to the Parquet reader.",
          "Enabling Bloom filters on every column bloats file footers and slows down writes; restrict them to high-cardinality join/lookup keys.",
        ],
      },
      steps: [
        {
          id: "s1",
          chapter: "problem",
          title: "Filter Without Sorting (Overlapping Ranges)",
          description: "If rows arrive in random order, every Row Group has min(user_id)=1 and max(user_id)=100000. The engine cannot skip any Row Group.",
          body: [
            "Suppose a 1 GB daily Parquet file contains 3 Row Groups of ~330 MB each, and an analyst queries WHERE user_id = 98412. Because events arrived in timestamp order, user_id values are scattered uniformly across all three Row Groups.",
            "When the reader inspects the Parquet footer, every Row Group reports min=1 and max=100,000. Since 98,412 falls inside [1, 100,000] for all three groups, predicate pushdown cannot skip anything—forcing a full 1.0 GB scan.",
          ],
          callout: {
            kind: "warning",
            title: "OVERLAPPING STATS DEFEAT PUSHDOWN",
            text: "Min/max statistics are always present in Parquet, but they only prune data when Row Group value ranges are narrow and disjoint.",
          },
          nodes: [
            { id: "eng", label: "Storage Reader", sublabel: "WHERE user_id=98412", kind: "worker", x: 18, y: 50, status: "active" },
            { id: "rg1", label: "Row Group 1", sublabel: "min:1 max:100k", kind: "storage", x: 56, y: 22, status: "warning", badge: "Read" },
            { id: "rg2", label: "Row Group 2", sublabel: "min:2 max:99.9k", kind: "storage", x: 56, y: 50, status: "warning", badge: "Read" },
            { id: "rg3", label: "Row Group 3", sublabel: "min:1 max:100k", kind: "storage", x: 56, y: 78, status: "warning", badge: "Read" },
          ],
          edges: [
            { id: "e1", from: "eng", to: "rg1", active: true, variant: "bottleneck", packets: 2 },
            { id: "e2", from: "eng", to: "rg2", active: true, variant: "bottleneck", packets: 2 },
            { id: "e3", from: "eng", to: "rg3", active: true, variant: "bottleneck", packets: 2 },
          ],
          metrics: [
            { label: "Row Groups Read", value: "3 / 3 (100%)", tone: "bad" },
            { label: "Predicate Pushdown", value: "Ineffective", tone: "warn" },
            { label: "Bytes Scanned", value: "1.0 GB", tone: "bad" },
            { label: "Latency", value: "3.2 s", tone: "warn" },
          ],
        },
        {
          id: "s2",
          chapter: "walkthrough",
          title: "Sorted / Clustered Row Groups",
          description: "When the table is sorted by user_id before writing, Row Group min/max bounds become disjoint: [1–33k], [33k–66k], [66k–100k].",
          body: [
            "By sorting (or Z-ordering) the partition by user_id before writing Parquet, each Row Group captures a tight, non-overlapping slice: RG1 [1–33k], RG2 [33k–66k], and RG3 [66k–100k].",
            "Now the reader checks the footer, immediately discards RG1 and RG2 because 98,412 > 66,000, and issues a single Range GET for RG3—cutting scanned bytes by 67% (and by 95%+ in a 30-group file).",
          ],
          callout: {
            kind: "insight",
            title: "SORTING CREATES FREE INDEXES",
            text: "Sorting turns Parquet's lightweight min/max footer metadata into an effective coarse B-tree index without maintaining a separate index file.",
          },
          nodes: [
            { id: "eng", label: "Storage Reader", sublabel: "WHERE user_id=98412", kind: "worker", x: 18, y: 50, status: "active" },
            { id: "rg1", label: "Row Group 1", sublabel: "min:1 max:33k", kind: "storage", x: 56, y: 22, status: "idle", badge: "Skipped" },
            { id: "rg2", label: "Row Group 2", sublabel: "min:33k max:66k", kind: "storage", x: 56, y: 50, status: "idle", badge: "Skipped" },
            { id: "rg3", label: "Row Group 3", sublabel: "min:66k max:100k", kind: "storage", x: 56, y: 78, status: "success", badge: "Matched" },
          ],
          edges: [
            { id: "e1", from: "eng", to: "rg1", active: false, variant: "dashed" },
            { id: "e2", from: "eng", to: "rg2", active: false, variant: "dashed" },
            { id: "e3", from: "eng", to: "rg3", label: "Range GET RG3", active: true, variant: "fast", packets: 3 },
          ],
          metrics: [
            { label: "Row Groups Read", value: "1 / 3 (33%)", tone: "good" },
            { label: "Predicate Pushdown", value: "Active", tone: "good" },
            { label: "Bytes Scanned", value: "330 MB", tone: "good" },
            { label: "Latency", value: "0.4 s", tone: "good" },
          ],
        },
        {
          id: "s3",
          chapter: "walkthrough",
          title: "Bloom Filters for Point Lookups",
          description: "Modern Parquet & Iceberg attach Bloom Filters to high-cardinality columns (UUIDs, emails), proving a value is definitely NOT in a Row Group.",
          body: [
            "You can only sort a table by one primary order, so queries filtering on a secondary high-cardinality column (like session_uuid or email) still see overlapping min/max ranges.",
            "Attaching a compact Parquet Bloom Filter bitset to each Row Group lets the reader hash the target value and prove with 99%+ certainty that a Row Group does not contain it—skipping straight to the single 4 MB page that does.",
          ],
          callout: {
            kind: "math",
            title: "BLOOM FILTER FALSE-POSITIVE BUDGET",
            text: "A 1% false-positive rate (fpp = 0.01) requires ~9.6 bits per distinct value—roughly 1.2 MB for 1 million unique IDs in a Row Group.",
          },
          nodes: [
            { id: "eng", label: "Query Engine", sublabel: "Check Bloom Filter", kind: "worker", x: 18, y: 50, status: "success" },
            { id: "bf", label: "Bloom Index", sublabel: "99% false-skip", kind: "cache", x: 52, y: 50, status: "active" },
            { id: "rg", label: "Target Page", sublabel: "Exact row found", kind: "storage", x: 84, y: 50, status: "success", badge: "4 MB" },
          ],
          edges: [
            { id: "e1", from: "eng", to: "bf", label: "Hash(98412)", active: true, variant: "fast", packets: 2 },
            { id: "e2", from: "bf", to: "rg", label: "1 Page Hit", active: true, variant: "fast", packets: 2 },
          ],
          metrics: [
            { label: "Pages Read", value: "1 / 256", tone: "good" },
            { label: "Bytes Scanned", value: "4 MB", tone: "good" },
            { label: "Latency", value: "110 ms", tone: "good" },
            { label: "False Positives", value: "< 1%", tone: "good" },
          ],
        },
        {
          id: "s4",
          chapter: "edge-case",
          title: "When Pushdown Breaks: Functions & Unsorted Strings",
          description: "Wrapping a column in LOWER(email) or having a single outlier row (user_id=999999999) widens min/max bounds and disables skipping.",
          body: [
            "Storage readers can only push down raw column predicates like user_id = 98412. If a query writes WHERE CAST(user_id AS VARCHAR) = '98412' or WHERE COALESCE(user_id, 0) = 98412, the engine must decode every row before evaluating the expression.",
            "Similarly, Parquet truncates string min/max stats to 16 bytes by default and a single late-arriving outlier row can stretch a Row Group's max from 33,000 to 100,000, forcing extra scans until compaction re-sorts the data.",
          ],
          callout: {
            kind: "warning",
            title: "KEEP FILTER COLUMNS BARE",
            text: "Never wrap filtered columns in casts or functions in WHERE clauses; transform the literal on the right-hand side instead.",
          },
          nodes: [
            { id: "sql", label: "Wrapped Filter", sublabel: "CAST(user_id) = '98412'", kind: "client", x: 18, y: 50, status: "warning" },
            { id: "eng", label: "Storage Reader", sublabel: "Pushdown Disabled", kind: "worker", x: 52, y: 50, status: "error", badge: "Full Decode" },
            { id: "rg", label: "All Row Groups", sublabel: "1.0 GB scanned", kind: "storage", x: 84, y: 50, status: "error" },
          ],
          edges: [
            { id: "e1", from: "sql", to: "eng", label: "Opaque expr", active: true, variant: "error", packets: 2 },
            { id: "e2", from: "eng", to: "rg", label: "Scan 100%", active: true, variant: "bottleneck", packets: 4 },
          ],
          metrics: [
            { label: "Pushdown Status", value: "Bypassed", tone: "bad" },
            { label: "Bytes Scanned", value: "1.0 GB", tone: "bad" },
            { label: "CPU Decode", value: "100% rows", tone: "bad" },
            { label: "Latency", value: "3.4 s", tone: "bad" },
          ],
        },
        {
          id: "s5",
          chapter: "recap",
          title: "Recap: Sub-File Pruning Stack",
          description: "Combining sorting/Z-ordering with Parquet min/max stats and Bloom filters cuts intra-file scans from 1.0 GB down to 4 MB (110 ms).",
          body: [
            "Partitioning prunes folders, while predicate pushdown prunes inside files at the Row Group and Page level.",
            "By ordering your hottest filter columns during writes/compaction and adding Bloom filters on secondary lookup keys, analytical engines achieve near-index lookup speeds on immutable object storage.",
          ],
          callout: {
            kind: "insight",
            title: "THREE LAYERS OF PRUNING",
            text: "1) Partition pruning skips folders → 2) Min/Max stats skip sorted Row Groups → 3) Bloom filters & Page indexes skip individual 1–4 MB pages.",
          },
          takeaways: [
            "Sort or Z-Order partitions by your most selective range/equality filter columns so min/max stats stay disjoint.",
            "Enable Parquet Bloom filters on high-cardinality secondary keys (UUIDs, emails) for fast equality lookups.",
            "Keep filtered columns bare in WHERE clauses (avoid CAST/LOWER on the column side) so pushdown stays active.",
            "Use Parquet Page Indexes (v2) to skip down to 1 MB pages inside a matched Row Group.",
          ],
          nodes: [
            { id: "part", label: "1. Partition Prune", sublabel: "Skip folders", kind: "router", x: 18, y: 50, status: "success" },
            { id: "rg", label: "2. Min/Max + Bloom", sublabel: "Skip Row Groups", kind: "cache", x: 52, y: 50, status: "success" },
            { id: "pg", label: "3. Target Page", sublabel: "4 MB / 110 ms", kind: "storage", x: 84, y: 50, status: "success", badge: "99.6% Saved" },
          ],
          edges: [
            { id: "e1", from: "part", to: "rg", active: true, variant: "fast", packets: 2 },
            { id: "e2", from: "rg", to: "pg", active: true, variant: "fast", packets: 2 },
          ],
          metrics: [
            { label: "Bytes Scanned", value: "4 MB", tone: "good" },
            { label: "I/O Reduction", value: "99.6%", tone: "good" },
            { label: "Lookup Latency", value: "110 ms", tone: "good" },
            { label: "Speedup", value: "29x faster", tone: "good" },
          ],
        },
      ],
    },
    {
      slug: "small-file-problem",
      moduleId: "storage-formats",
      number: 4,
      title: "The Small-File Problem",
      durationMin: 7,
      difficulty: "Intermediate",
      scenario: "A streaming job flushes to S3 every 30 seconds, creating 2,880 tiny 400 KB files per day. Overnight batch jobs start timing out.",
      youWillLearn: [
        "Why thousands of small files bottleneck object-store LIST/GET APIs and driver memory",
        "How asynchronous compaction (bin-packing) merges small files into 256 MB–512 MB targets",
        "Why separating streaming ingestion from compaction keeps both SLAs healthy",
      ],
      deepDive: {
        overview:
          "Low-latency streaming pipelines flush micro-batches every 10–60 seconds, producing thousands of sub-megabyte Parquet files per day. Because object stores incur ~20–50 ms of fixed HTTP overhead per GET and query engines typically spawn one task per file, small files cause massive read amplification, driver memory exhaustion, and 100x higher S3 API bills.",
        productionCode: {
          title: "Apache Iceberg Asynchronous Bin-Pack Compaction",
          language: "sql",
          code: `CALL prod.system.rewrite_data_files(
  table => 'analytics.clickstream',
  strategy => 'binpack',
  options => map(
    'target-file-size-bytes', '268435456', -- 256 MB
    'min-input-files', '10',
    'max-concurrent-file-group-rewrites', '20'
  ),
  where => 'dt >= current_date() - INTERVAL 1 DAY'
);`,
        },
        tradeoffs: [
          {
            option: "Streaming Micro-Batch + Async Compaction",
            pros: "Preserves 30-second data freshness for real-time dashboards while keeping analytical scans fast on 256 MB files.",
            cons: "Requires running and monitoring a scheduled compaction job (extra compute cost).",
          },
          {
            option: "Longer Streaming Trigger Intervals (e.g., 15 min)",
            pros: "Fewer files written upfront without separate compaction infrastructure.",
            cons: "Breaks low-latency SLAs and increases Kafka consumer lag/memory pressure during traffic spikes.",
          },
        ],
        pitfalls: [
          "Running compaction synchronously inside the streaming writer stalls ingestion whenever a large merge runs.",
          "Forgetting to run expire_snapshots / VACUUM after compaction doubles storage costs by keeping both tiny and compacted files.",
          "Compacting already-optimal 256 MB files wastes compute; always set min-file-size and min-input-files thresholds.",
        ],
      },
      steps: [
        {
          id: "s1",
          chapter: "problem",
          title: "Streaming Flushes Tiny Files",
          description: "Kafka consumer commits micro-batches every 30s to keep latency low, writing 400 KB Parquet files per partition.",
          body: [
            "To keep a real-time dashboard fresh within 30 seconds, a Kafka Connect or Flink job commits a new Parquet file every half minute. At ~1.1 GB/day, that creates 2,880 tiny 400 KB files every 24 hours.",
            "On the write side, everything looks green: write latency is 30 seconds and Kafka lag is zero. But over a month, that single table accumulates nearly 90,000 tiny objects.",
          ],
          callout: {
            kind: "insight",
            title: "WRITE FRESHNESS VS. READ EFFICIENCY",
            text: "Streaming jobs optimize for low commit latency, which naturally produces small files—creating technical debt for downstream analytical readers.",
          },
          nodes: [
            { id: "k", label: "Kafka Stream", sublabel: "30s micro-batch", kind: "queue", x: 16, y: 50, status: "active" },
            { id: "s3", label: "Data Lake S3", sublabel: "2,880 files / day", kind: "storage", x: 52, y: 50, status: "warning", badge: "400 KB avg" },
            { id: "q", label: "Nightly Spark", sublabel: "Waiting to read", kind: "worker", x: 84, y: 50, status: "idle" },
          ],
          edges: [
            { id: "e1", from: "k", to: "s3", label: "96 writes/hr", active: true, variant: "bottleneck", packets: 4 },
            { id: "e2", from: "s3", to: "q", active: false },
          ],
          metrics: [
            { label: "File Count / Day", value: "2,880", tone: "warn" },
            { label: "Avg File Size", value: "400 KB", tone: "bad" },
            { label: "Driver Overhead", value: "Growing", tone: "warn" },
            { label: "Write Latency", value: "30 s", tone: "good" },
          ],
        },
        {
          id: "s2",
          chapter: "walkthrough",
          title: "Read Amplification Hits Analytics",
          description: "Spark spends 4 minutes just opening 2,880 HTTP connections and parsing 2,880 footers for 1.1 GB of actual data.",
          body: [
            "When the nightly Spark job reads that 1.1 GB day, it opens 2,880 separate HTTP connections to S3, fetches 2,880 footers, and schedules 2,880 tasks—spending 240 seconds on metadata and task scheduling overhead alone.",
            "Worse, Parquet compression degrades on tiny 400 KB batches because dictionary and RLE encoders don't have enough rows per Row Group to build compact dictionaries.",
          ],
          callout: {
            kind: "math",
            title: "HTTP OVERHEAD MATH",
            text: "At ~40 ms per S3 GET + footer parse, 2,880 files = 115 seconds of pure network round-trips even if each file were 0 bytes.",
          },
          nodes: [
            { id: "k", label: "Kafka Stream", sublabel: "Still writing", kind: "queue", x: 16, y: 50, status: "idle" },
            { id: "s3", label: "Data Lake S3", sublabel: "2,880 HTTP GETs", kind: "storage", x: 52, y: 50, status: "error" },
            { id: "q", label: "Nightly Spark", sublabel: "Driver OOM risk", kind: "worker", x: 84, y: 50, status: "error", badge: "2,880 Tasks" },
          ],
          edges: [
            { id: "e1", from: "k", to: "s3", active: false },
            { id: "e2", from: "s3", to: "q", label: "2,880 tasks", active: true, variant: "error", packets: 5 },
          ],
          metrics: [
            { label: "Spark Tasks", value: "2,880", tone: "bad" },
            { label: "Metadata Time", value: "240 s", tone: "bad" },
            { label: "Actual Data", value: "1.1 GB", tone: "neutral" },
            { label: "S3 API Cost", value: "100x higher", tone: "bad" },
          ],
        },
        {
          id: "s3",
          chapter: "walkthrough",
          title: "Background Compaction (Bin-Packing)",
          description: "An Iceberg/Delta compaction job reads the 2,880 small files, rewrites them into 4 x 280 MB Parquet files, and atomically swaps metadata.",
          body: [
            "Instead of slowing down Kafka, an asynchronous Iceberg/Delta compaction job runs hourly in the background. It bin-packs the 2,880 tiny files into 4 optimal 280 MB Parquet files (optionally Z-ordering them at the same time).",
            "Because the compaction commits a new atomic metadata snapshot, live BI queries never see half-merged files—they smoothly switch from reading 2,880 files to 4 files, dropping query time from 240s to 3.1s.",
          ],
          callout: {
            kind: "insight",
            title: "DECOUPLE INGESTION FROM COMPACTION",
            text: "Writers stay fast with 30s micro-batches; background compaction keeps readers fast with 256–512 MB files.",
          },
          nodes: [
            { id: "small", label: "2,880 Tiny Files", sublabel: "Marked expired", kind: "storage", x: 18, y: 50, status: "idle" },
            { id: "comp", label: "Compaction Job", sublabel: "Bin-pack + Z-Order", kind: "worker", x: 52, y: 50, status: "active" },
            { id: "big", label: "4 Target Files", sublabel: "280 MB each", kind: "storage", x: 84, y: 50, status: "success", badge: "Optimal" },
          ],
          edges: [
            { id: "e1", from: "small", to: "comp", label: "Merge", active: true, variant: "normal", packets: 3 },
            { id: "e2", from: "comp", to: "big", label: "4 x 280 MB", active: true, variant: "fast", packets: 2 },
          ],
          metrics: [
            { label: "File Count / Day", value: "4", tone: "good" },
            { label: "Avg File Size", value: "280 MB", tone: "good" },
            { label: "Query Time", value: "3.1 s", tone: "good" },
            { label: "Speedup", value: "77x faster", tone: "good" },
          ],
        },
        {
          id: "s4",
          chapter: "edge-case",
          title: "Compaction Concurrency & Orphan Files",
          description: "If compaction runs while streaming is actively appending to the same partition, optimistic concurrency conflicts or uncleaned old files can pile up.",
          body: [
            "If you compact a partition that a streaming job is actively writing to, a naive rewrite can collide on commit. Iceberg handles this via snapshot isolation: compaction only rewrites older committed data files and allows concurrent appends to commit cleanly.",
            "However, compaction leaves the old 2,880 files on S3 for Time Travel until expire_snapshots / VACUUM runs. Forgetting scheduled snapshot expiration silently doubles your S3 storage bill.",
          ],
          callout: {
            kind: "warning",
            title: "COMPACTION WITHOUT VACUUM = 2X STORAGE",
            text: "Always pair rewrite_data_files with expire_snapshots (e.g., 3–7 day retention) so replaced small files are actually deleted from S3.",
          },
          nodes: [
            { id: "stream", label: "Streaming Writer", sublabel: "Concurrent append", kind: "queue", x: 18, y: 26, status: "active" },
            { id: "comp", label: "Compaction + Vacuum", sublabel: "Rewrite + GC > 7d", kind: "worker", x: 52, y: 50, status: "success" },
            { id: "s3", label: "Clean S3 Lake", sublabel: "No orphan files", kind: "storage", x: 84, y: 50, status: "success", badge: "1x Storage" },
          ],
          edges: [
            { id: "e1", from: "stream", to: "comp", label: "Isolated append", active: true, variant: "normal", packets: 2 },
            { id: "e2", from: "comp", to: "s3", label: "GC expired", active: true, variant: "fast", packets: 2 },
          ],
          metrics: [
            { label: "Write Conflicts", value: "0 (OCC)", tone: "good" },
            { label: "Orphan Files", value: "Cleaned", tone: "good" },
            { label: "Storage Footprint", value: "1x (Optimal)", tone: "good" },
            { label: "Retention Window", value: "7 days", tone: "neutral" },
          ],
        },
        {
          id: "s5",
          chapter: "recap",
          title: "Recap: Solving the Small-File Problem",
          description: "Asynchronous bin-packing merged 2,880 tiny 400 KB files into 4 x 280 MB files, cutting query latency by 77x without slowing streaming.",
          body: [
            "Small files are an inevitable side effect of low-latency streaming and over-partitioning. Trying to fix them in the writer breaks freshness SLAs.",
            "The production pattern is decoupled: let streaming commit small files fast, then run scheduled bin-pack compaction + snapshot expiration to maintain 256–512 MB files for analytics.",
          ],
          callout: {
            kind: "insight",
            title: "TARGET FILE SIZE SWEET SPOT",
            text: "256 MB–512 MB per Parquet file balances high compression, fast S3 Range GETs, and parallel task distribution across workers.",
          },
          takeaways: [
            "Target 256–512 MB Parquet files for analytical tables; anything under 16 MB degrades S3 and Spark performance.",
            "Decouple streaming ingestion from file layout using asynchronous bin-pack compaction.",
            "Use Iceberg/Delta atomic commits so compaction never blocks or corrupts concurrent readers.",
            "Schedule expire_snapshots / VACUUM after compaction to reclaim storage from replaced small files.",
          ],
          nodes: [
            { id: "k", label: "30s Streaming", sublabel: "Freshness preserved", kind: "queue", x: 18, y: 50, status: "success" },
            { id: "comp", label: "Hourly Compaction", sublabel: "Bin-pack + Expire", kind: "worker", x: 52, y: 50, status: "success" },
            { id: "q", label: "Fast Analytics", sublabel: "4 files / 3.1s", kind: "analytics", x: 84, y: 50, status: "success", badge: "77x Faster" },
          ],
          edges: [
            { id: "e1", from: "k", to: "comp", active: true, variant: "fast", packets: 2 },
            { id: "e2", from: "comp", to: "q", active: true, variant: "fast", packets: 2 },
          ],
          metrics: [
            { label: "Files / Day", value: "2,880 → 4", tone: "good" },
            { label: "Avg File Size", value: "280 MB", tone: "good" },
            { label: "Query Time", value: "3.1 s", tone: "good" },
            { label: "Speedup", value: "77x", tone: "good" },
          ],
        },
      ],
    },
    {
      slug: "lakehouse-metadata",
      moduleId: "storage-formats",
      number: 5,
      title: "Lakehouse Metadata (Iceberg / Delta)",
      durationMin: 9,
      difficulty: "Intermediate",
      scenario: "Two Spark jobs write to the same S3 table while a BI dashboard is querying it. How do Apache Iceberg and Delta Lake prevent corrupt reads?",
      youWillLearn: [
        "Why raw S3 directories lack atomic multi-file commits",
        "How snapshot manifests track exact active files per version",
        "How Time Travel and Optimistic Concurrency Control (OCC) work",
      ],
      deepDive: {
        overview:
          "Object stores like S3 only guarantee atomicity for single-object PUTs, not multi-file overwrites or directory renames. Lakehouse table formats (Apache Iceberg, Delta Lake) add an ACID metadata layer—a snapshot tree of manifest lists and manifest files—updated via an atomic Compare-And-Swap (CAS) pointer in a catalog, enabling snapshot isolation, instant time travel, and safe concurrent writers.",
        productionCode: {
          title: "Iceberg Atomic MERGE + Time Travel & Rollback",
          language: "sql",
          code: `-- Atomic upsert (creates new snapshot without mutating live Parquet files)
MERGE INTO prod.sales.orders t
USING staging.orders_delta s
ON t.order_id = s.order_id
WHEN MATCHED THEN UPDATE SET t.status = s.status, t.updated_at = s.updated_at
WHEN NOT MATCHED THEN INSERT *;

-- Query previous state or instantly roll back a bad deploy
SELECT COUNT(*) FROM prod.sales.orders TIMESTAMP AS OF '2026-12-12 08:00:00';
CALL prod.system.rollback_to_snapshot('sales.orders', 849201948271);`,
        },
        tradeoffs: [
          {
            option: "Iceberg / Delta Lakehouse Table",
            pros: "ACID snapshot isolation, zero S3 LIST planning, instant time travel, safe schema evolution.",
            cons: "Requires a catalog (REST/Glue/HMS) and periodic snapshot expiration + orphan cleanup.",
          },
          {
            option: "Raw Hive-Style S3 Directories",
            pros: "Zero metadata service required; every tool can read raw Parquet folders.",
            cons: "No atomic overwrites (readers hit FileNotFoundException), slow O(N) S3 LIST planning, risky schema changes.",
          },
        ],
        pitfalls: [
          "Running external scripts that delete or overwrite Parquet files directly in S3 corrupts Iceberg/Delta manifests.",
          "Using Copy-on-Write (CoW) for frequent single-row UPDATE/DELETEs rewrites entire 256 MB files; use Merge-on-Read (MoR) deletion vectors for heavy mutations.",
          "Never expiring snapshots causes manifest lists to grow unboundedly, slowing down query planning.",
        ],
      },
      steps: [
        {
          id: "s1",
          chapter: "problem",
          title: "Raw S3: No Atomic Commits",
          description: "In Hive tables, overwriting a partition deletes old files while readers are mid-scan, causing FileNotFoundException or partial results.",
          body: [
            "In a traditional Hive-style S3 table, overwriting a partition means issuing DELETE on the old Parquet files and PUT on the new ones. Because S3 has no multi-object transaction primitive, those operations are visible one file at a time.",
            "If a BI dashboard starts scanning at 09:00:01 while an ETL job is halfway through replacing 20 files, the dashboard reads 10 old files, hits FileNotFoundException on 5 deleted files, or silently double-counts rows.",
          ],
          callout: {
            kind: "warning",
            title: "OBJECT STORES LACK MULTI-FILE ACID",
            text: "S3 guarantees single-object consistency, not multi-object transactions. Directory-based tables cannot isolate readers from concurrent writers.",
          },
          nodes: [
            { id: "w", label: "ETL Writer", sublabel: "DELETE + PUT", kind: "worker", x: 18, y: 30, status: "warning" },
            { id: "s3", label: "Raw S3 Folder", sublabel: "Half-written state", kind: "storage", x: 54, y: 50, status: "error" },
            { id: "r", label: "BI Dashboard", sublabel: "FileNotFound!", kind: "client", x: 18, y: 74, status: "error" },
          ],
          edges: [
            { id: "e1", from: "w", to: "s3", label: "Overwrite", active: true, variant: "bottleneck", packets: 2 },
            { id: "e2", from: "s3", to: "r", label: "Corrupt read", active: true, variant: "error", packets: 2 },
          ],
          metrics: [
            { label: "ACID Isolation", value: "None", tone: "bad" },
            { label: "Time Travel", value: "Impossible", tone: "bad" },
            { label: "Read Safety", value: "Broken", tone: "bad" },
            { label: "Listing Cost", value: "O(Files)", tone: "warn" },
          ],
        },
        {
          id: "s2",
          chapter: "walkthrough",
          title: "Iceberg Snapshot Tree",
          description: "Writers never delete live files. They write new Parquet files + a new Manifest List, then atomically swap the Catalog pointer from v1 to v2.",
          body: [
            "Apache Iceberg and Delta Lake solve this with immutable data files and a versioned metadata tree. When an ETL job updates a partition, it writes brand-new Parquet files alongside a new Manifest List (v2) without touching v1's files.",
            "Once all files are safely on S3, the writer performs a single atomic Compare-And-Swap (CAS) in the Catalog to move current_snapshot from v1 to v2. Readers that started before the swap finish cleanly on v1; new readers see v2.",
          ],
          callout: {
            kind: "insight",
            title: "ZERO S3 LIST CALLS",
            text: "Because the Manifest List enumerates every active Parquet file and its min/max stats, the planner never calls S3 LIST at query time.",
          },
          nodes: [
            { id: "cat", label: "Iceberg Catalog", sublabel: "current -> v2", kind: "database", x: 20, y: 50, status: "success", badge: "Atomic CAS" },
            { id: "m1", label: "Snapshot v1", sublabel: "Old manifest", kind: "storage", x: 54, y: 26, status: "idle" },
            { id: "m2", label: "Snapshot v2", sublabel: "New manifest", kind: "storage", x: 54, y: 74, status: "active" },
            { id: "pq", label: "Parquet Files", sublabel: "Immutable objects", kind: "storage", x: 86, y: 50, status: "success" },
          ],
          edges: [
            { id: "e1", from: "cat", to: "m2", label: "Atomic pointer", active: true, variant: "fast", packets: 2 },
            { id: "e2", from: "m2", to: "pq", label: "Exact file list", active: true, variant: "fast", packets: 3 },
          ],
          metrics: [
            { label: "ACID Isolation", value: "Snapshot", tone: "good" },
            { label: "Time Travel", value: "VERSION AS OF", tone: "good" },
            { label: "S3 LIST Calls", value: "0", tone: "good" },
            { label: "Concurrent Reads", value: "100% Safe", tone: "good" },
          ],
        },
        {
          id: "s3",
          chapter: "walkthrough",
          title: "Time Travel & Vacuum",
          description: "Analysts can query AS OF TIMESTAMP 'yesterday' using v1's manifest. A scheduled expire_snapshots job cleans up unreferenced files later.",
          body: [
            "Because v1's manifest and underlying Parquet files remain untouched on S3, analysts can audit historical states with SELECT ... AS OF v1—and engineers can roll back a bad pipeline deploy in under 100 ms by flipping the catalog pointer back to v1.",
            "A separate maintenance job (expire_snapshots / VACUUM) runs on a schedule to drop snapshots older than 7 days and garbage-collect unreferenced Parquet files.",
          ],
          callout: {
            kind: "code",
            title: "INSTANT ROLLBACK WITHOUT DATA COPY",
            text: "Rolling back a 10 TB table only updates a single metadata pointer in the catalog.",
            code: `-- Instant metadata-only rollback
CALL prod.system.rollback_to_snapshot('sales.orders', 849201948271);`,
          },
          nodes: [
            { id: "bi", label: "Audit Query", sublabel: "AS OF v1", kind: "client", x: 18, y: 30, status: "active" },
            { id: "m1", label: "Snapshot v1", sublabel: "Preserved 7d", kind: "storage", x: 54, y: 30, status: "success" },
            { id: "vac", label: "Vacuum / Expire", sublabel: "GC > 7 days", kind: "worker", x: 54, y: 74, status: "idle" },
            { id: "pq", label: "Data Files", sublabel: "Safe cleanup", kind: "storage", x: 86, y: 50, status: "success" },
          ],
          edges: [
            { id: "e1", from: "bi", to: "m1", label: "Time travel", active: true, variant: "normal", packets: 2 },
            { id: "e2", from: "m1", to: "pq", active: true, variant: "fast", packets: 2 },
          ],
          metrics: [
            { label: "Rollback Time", value: "< 100 ms", tone: "good" },
            { label: "Storage Overhead", value: "7d retention", tone: "neutral" },
            { label: "Zero-Copy Clone", value: "Supported", tone: "good" },
            { label: "Schema Evolution", value: "Safe (ID-based)", tone: "good" },
          ],
        },
        {
          id: "s4",
          chapter: "edge-case",
          title: "Optimistic Concurrency Conflicts (OCC)",
          description: "When two writers modify the same partition simultaneously, the second writer's CAS fails and must retry against the new snapshot.",
          body: [
            "Suppose Job A (streaming append) and Job B (GDPR row delete) both read Snapshot v1 and prepare commits. Job A wins the Catalog CAS and advances current to v2.",
            "When Job B attempts CAS(expected=v1 -> v2), the Catalog rejects it. With Optimistic Concurrency Control, Job B checks whether Job A's new files overlap its delete filter—if disjoint, it retries metadata-only in milliseconds; if overlapping, it re-runs the affected partition.",
          ],
          callout: {
            kind: "warning",
            title: "WRITE AMPLIFICATION ON FREQUENT MERGES",
            text: "Running Copy-on-Write MERGE every 5 minutes on 256 MB files rewrites entire files for 10 changed rows. Use Merge-on-Read delete files for high-churn tables.",
          },
          nodes: [
            { id: "ja", label: "Job A (Append)", sublabel: "CAS v1 -> v2 OK", kind: "worker", x: 18, y: 26, status: "success" },
            { id: "jb", label: "Job B (Delete)", sublabel: "CAS v1 -> Retry!", kind: "worker", x: 18, y: 74, status: "warning", badge: "OCC Retry" },
            { id: "cat", label: "Iceberg Catalog", sublabel: "Serializes commits", kind: "database", x: 56, y: 50, status: "active" },
            { id: "v3", label: "Snapshot v3", sublabel: "Cleanly merged", kind: "storage", x: 86, y: 50, status: "success" },
          ],
          edges: [
            { id: "e1", from: "ja", to: "cat", label: "Wins CAS", active: true, variant: "fast", packets: 2 },
            { id: "e2", from: "jb", to: "cat", label: "Retry on v2", active: true, variant: "bottleneck", packets: 2 },
            { id: "e3", from: "cat", to: "v3", active: true, variant: "fast", packets: 2 },
          ],
          metrics: [
            { label: "Data Corruption", value: "0%", tone: "good" },
            { label: "Conflict Handling", value: "OCC Retry", tone: "good" },
            { label: "Retry Latency", value: "50 ms (disjoint)", tone: "good" },
            { label: "Mutation Mode", value: "CoW vs MoR", tone: "neutral" },
          ],
        },
        {
          id: "s5",
          chapter: "recap",
          title: "Recap: Lakehouse ACID Guarantees",
          description: "Snapshot manifests + atomic catalog CAS bring full warehouse ACID transactions, time travel, and safe concurrency to immutable S3 storage.",
          body: [
            "Raw object storage is cheap and durable, but without a metadata layer it breaks under concurrent reads and writes.",
            "Iceberg and Delta Lake decouple immutable data files from atomic metadata pointers—giving you snapshot isolation, zero-copy rollbacks, and ID-based schema evolution.",
          ],
          callout: {
            kind: "insight",
            title: "IMMUTABLE DATA + ATOMIC POINTERS",
            text: "Never mutate or delete live Parquet files in place; always write new files and atomically swap the catalog's snapshot pointer.",
          },
          takeaways: [
            "Use Iceberg or Delta Lake instead of raw Hive directories whenever multiple jobs read/write concurrently.",
            "Rely on Snapshot Isolation so BI dashboards never hit FileNotFoundException during ETL overwrites.",
            "Use Time Travel and rollback_to_snapshot for instant (<100 ms) recovery from bad pipeline runs.",
            "Schedule expire_snapshots + orphan file cleanup, and choose Merge-on-Read for high-frequency UPDATE/DELETEs.",
          ],
          nodes: [
            { id: "w", label: "Concurrent Writers", sublabel: "OCC + Atomic CAS", kind: "worker", x: 18, y: 50, status: "success" },
            { id: "cat", label: "Lakehouse Catalog", sublabel: "Snapshot Tree", kind: "database", x: 52, y: 50, status: "success" },
            { id: "r", label: "Consistent Reads", sublabel: "ACID + Time Travel", kind: "client", x: 84, y: 50, status: "success", badge: "100% Safe" },
          ],
          edges: [
            { id: "e1", from: "w", to: "cat", active: true, variant: "fast", packets: 2 },
            { id: "e2", from: "cat", to: "r", active: true, variant: "fast", packets: 2 },
          ],
          metrics: [
            { label: "ACID Isolation", value: "Snapshot", tone: "good" },
            { label: "S3 LIST Calls", value: "0", tone: "good" },
            { label: "Rollback Speed", value: "< 100 ms", tone: "good" },
            { label: "Schema Evolution", value: "Column-ID Safe", tone: "good" },
          ],
        },
      ],
    },
  ],
};

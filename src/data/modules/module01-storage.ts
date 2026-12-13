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
      steps: [
        {
          id: "s1",
          chapter: "problem",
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
          title: "CSV Forces a Full Row Scan",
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
          title: "Parquet Reads Footer Metadata First",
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
          title: "Column Projection + RLE Compression",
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
          title: "When Columnar Hurts: SELECT * Point Lookups",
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
          title: "Recap: Choosing Your Storage Layout",
          description: "Parquet cut this query from 40 GB to 180 MB (27x faster) by combining footer metadata, column projection, and type-specific compression.",
          body: [
            "Of the 38.2 seconds spent on CSV, almost all of it was wasted reading and parsing 23 columns the query never asked for. Parquet's footer + column chunks cut I/O by 99.5%.",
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
      steps: [
        {
          id: "s1",
          title: "Unpartitioned Flat Bucket",
          description: "Without partitioning, all 18,000 files sit in s3://events/. Even for 1 day of data, the engine must list and inspect footers across all files.",
          keyIdea: "Flat layouts force O(N) file footer checks on every query.",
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
          title: "Partitioned by Event Date",
          description: "Data is written into folders by dt=YYYY-MM-DD. The planner matches WHERE dt='2026-12-12' against directory names.",
          keyIdea: "Partition pruning happens at metadata/path level before any file I/O.",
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
          title: "The Anti-Pattern: Over-Partitioning",
          description: "Partitioning by (dt, user_id) creates millions of tiny 2 KB folders. S3 LIST latency explodes and files become smaller than their Parquet footers.",
          keyIdea: "Rule of thumb: each partition should hold at least 256 MB–1 GB of data.",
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
      steps: [
        {
          id: "s1",
          title: "Filter Without Sorting (Overlapping Ranges)",
          description: "If rows arrive in random order, every Row Group has min(user_id)=1 and max(user_id)=100000. The engine cannot skip any Row Group.",
          keyIdea: "Unsorted data ruins min/max stats because every group spans the full range.",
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
          title: "Sorted / Clustered Row Groups",
          description: "When the table is sorted by user_id before writing, Row Group min/max bounds become disjoint: [1–33k], [33k–66k], [66k–100k].",
          keyIdea: "Sorting turns random I/O into tight, non-overlapping min/max ranges.",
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
          title: "Bloom Filters for Point Lookups",
          description: "Modern Parquet & Iceberg attach Bloom Filters to high-cardinality columns (UUIDs, emails), proving a value is definitely NOT in a Row Group.",
          keyIdea: "Bloom filters skip Row Groups even when min/max ranges overlap.",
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
      steps: [
        {
          id: "s1",
          title: "Streaming Flushes Tiny Files",
          description: "Kafka consumer commits micro-batches every 30s to keep latency low, writing 400 KB Parquet files per partition.",
          keyIdea: "Low-latency streaming naturally produces small files.",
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
          title: "Read Amplification Hits Analytics",
          description: "Spark spends 4 minutes just opening 2,880 HTTP connections and parsing 2,880 footers for 1.1 GB of actual data.",
          keyIdea: "Object stores have ~20–50ms per-request overhead; 3,000 requests = minutes wasted.",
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
          title: "Background Compaction (Bin-Packing)",
          description: "An Iceberg/Delta compaction job reads the 2,880 small files, rewrites them into 4 x 280 MB Parquet files, and atomically swaps metadata.",
          keyIdea: "Readers never see half-compacted state thanks to atomic snapshot swaps.",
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
      steps: [
        {
          id: "s1",
          title: "Raw S3: No Atomic Commits",
          description: "In Hive tables, overwriting a partition deletes old files while readers are mid-scan, causing FileNotFoundException or partial results.",
          keyIdea: "Object storage has no multi-object transaction primitive.",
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
          title: "Iceberg Snapshot Tree",
          description: "Writers never delete live files. They write new Parquet files + a new Manifest List, then atomically swap the Catalog pointer from v1 to v2.",
          keyIdea: "Snapshot isolation gives readers a frozen, consistent view of files.",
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
          title: "Time Travel & Vacuum",
          description: "Analysts can query AS OF TIMESTAMP 'yesterday' using v1's manifest. A scheduled expire_snapshots job cleans up unreferenced files later.",
          keyIdea: "Decoupling file deletion from logical commits enables instant rollbacks.",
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
      ],
    },
  ],
};

import type { Module } from "@/types/curriculum";

export const module02Compute: Module = {
  id: "distributed-compute",
  number: "02",
  title: "Distributed Compute",
  subtitle: "Inside Spark, Trino, and Flink: how logical plans become stages, shuffles, and memory spills.",
  accentColor: "#059669",
  lessons: [
    {
      slug: "query-plans-and-execution",
      moduleId: "distributed-compute",
      number: 6,
      title: "How a Query Plans & Executes",
      durationMin: 8,
      difficulty: "Beginner",
      scenario: "You submit a 15-line SQL query. How does the engine turn text into parallel tasks running across 32 worker nodes?",
      youWillLearn: [
        "The 4 phases: Parse → Logical Plan → Cost-Based Optimizer → Physical Plan",
        "How CBO reorders joins and pushes filters down",
        "How a DAG is split into Stages at shuffle boundaries",
      ],
      deepDive: {
        overview:
          "Distributed SQL engines like Spark, Trino, and Snowflake never execute SQL text top-to-bottom. Instead, they compile queries through a 4-stage pipeline—Parser, Logical Analyzer, Cost-Based Optimizer (CBO), and Physical DAG Planner—before scheduling parallel tasks onto worker nodes where each partition becomes a task.",
        productionCode: {
          title: "Inspect Spark Catalyst Physical Plan & Table Statistics",
          language: "sql",
          code: `-- Refresh table & column statistics so the Cost-Based Optimizer picks optimal join order
ANALYZE TABLE prod.sales.orders COMPUTE STATISTICS FOR COLUMNS order_id, customer_id, order_date;

-- View the Logical, Optimized, and Physical execution plans
EXPLAIN FORMATTED
SELECT c.segment, SUM(o.amount)
FROM prod.sales.orders o
JOIN prod.sales.customers c ON o.customer_id = c.customer_id
WHERE o.order_date >= DATE '2026-12-01'
GROUP BY c.segment;`,
        },
        tradeoffs: [
          {
            option: "Cost-Based Optimization (CBO + Table Stats)",
            pros: "Picks optimal join order and broadcast thresholds, cutting intermediate rows by 10–100x.",
            cons: "Requires fresh ANALYZE TABLE stats; stale stats can mislead the planner into bad join choices.",
          },
          {
            option: "Adaptive Query Execution (AQE)",
            pros: "Re-optimizes the physical plan at runtime using actual shuffle byte counts from finished stages.",
            cons: "Adds slight stage-barrier coordination overhead and cannot fix bad initial filter/partition pruning.",
          },
        ],
        pitfalls: [
          "Running without table statistics (NDV, row count) forces the optimizer to fall back to naive heuristics.",
          "Writing non-deterministic UDFs or opaque Python lambdas prevents Catalyst/Trino from pushing filters below joins.",
          "Using ORDER BY without LIMIT forces a single-partition global sort at the final stage, bottlenecking 32 workers down to 1.",
        ],
      },
      steps: [
        {
          id: "s1",
          chapter: "problem",
          title: "SQL Parsing → Logical Plan",
          description: "The parser checks syntax and builds an AST, then the Catalog resolves table names and column types.",
          body: [
            "When you submit a 15-line SQL query, the engine first parses the text into an Abstract Syntax Tree (AST) and checks for syntax errors. Next, the Analyzer queries the Catalog (Iceberg, Glue, or Hive Metastore) to verify that tables and columns exist and types match.",
            "The output is an Unoptimized Logical Plan—a tree of relational algebra operators (Scan → Join → Filter → Aggregate). Zero bytes of data have been read yet; the engine is purely reasoning about the query structure.",
          ],
          callout: {
            kind: "insight",
            title: "DECLARATIVE SQL MEANS THE ENGINE CHOOSES HOW",
            text: "SQL states what result you want, not how to compute it. Even if your WHERE clause is written at the bottom, the optimizer is free to run it first.",
          },
          nodes: [
            { id: "sql", label: "SQL Text", sublabel: "SELECT ... JOIN ...", kind: "client", x: 16, y: 50, status: "active" },
            { id: "parse", label: "Parser + Catalog", sublabel: "Resolve schema", kind: "router", x: 50, y: 50, status: "active" },
            { id: "opt", label: "Optimizer (CBO)", sublabel: "Waiting", kind: "worker", x: 84, y: 50, status: "idle" },
          ],
          edges: [
            { id: "e1", from: "sql", to: "parse", label: "AST", active: true, variant: "normal", packets: 2 },
            { id: "e2", from: "parse", to: "opt", active: false },
          ],
          metrics: [
            { label: "Phase", value: "1 / 4 Parse", tone: "neutral" },
            { label: "Data Moved", value: "0 B", tone: "good" },
            { label: "Plan Cost", value: "Unoptimized", tone: "warn" },
            { label: "Elapsed", value: "12 ms", tone: "good" },
          ],
        },
        {
          id: "s2",
          chapter: "walkthrough",
          title: "Cost-Based Optimizer (CBO)",
          description: "CBO uses table statistics (row counts, NDV) to push WHERE filters below JOINs and pick the smallest table as the build side.",
          body: [
            "The Catalyst/CBO optimizer applies rule-based rewrites first: it pushes WHERE filters and column projections directly into the storage scan, eliminating 95% of rows before any join happens.",
            "Then CBO consults table statistics—row count, byte size, and Number of Distinct Values (NDV)—to estimate intermediate cardinalities, reorder multi-way joins, and decide between Broadcast Hash Join vs. Sort-Merge Join.",
          ],
          callout: {
            kind: "math",
            title: "FILTER PUSHDOWN MULTIPLIER",
            text: "Filtering 120M order rows down to 6M recent rows before joining saves 95% of hash-table memory and network shuffle.",
          },
          nodes: [
            { id: "parse", label: "Logical Plan", sublabel: "Join -> Filter", kind: "router", x: 18, y: 50, status: "idle" },
            { id: "opt", label: "CBO Rewrites", sublabel: "Filter -> Join", kind: "worker", x: 52, y: 50, status: "success", badge: "95% smaller" },
            { id: "phys", label: "Physical DAG", sublabel: "Stages & Tasks", kind: "analytics", x: 84, y: 50, status: "active" },
          ],
          edges: [
            { id: "e1", from: "parse", to: "opt", label: "Table stats", active: true, variant: "normal", packets: 2 },
            { id: "e2", from: "opt", to: "phys", label: "Optimal plan", active: true, variant: "fast", packets: 2 },
          ],
          metrics: [
            { label: "Phase", value: "2–3 Optimize", tone: "good" },
            { label: "Est. Rows", value: "120M → 6M", tone: "good" },
            { label: "Join Order", value: "Reordered", tone: "good" },
            { label: "Elapsed", value: "45 ms", tone: "good" },
          ],
        },
        {
          id: "s3",
          chapter: "walkthrough",
          title: "Stage & Task Dispatch to Workers",
          description: "The Coordinator splits the Physical DAG into Stages at shuffle boundaries and dispatches parallel Tasks to Worker executors.",
          body: [
            "The Physical Planner converts the optimized tree into a Directed Acyclic Graph (DAG) of Stages. Every narrow pipeline (Scan → Filter → Project) stays fused inside a single Stage; whenever data must be redistributed across keys (GROUP BY, JOIN), the DAG cuts a new Stage boundary.",
            "Inside each Stage, the Coordinator creates one Task per input partition (e.g., 24 tasks across 3 workers) and schedules them onto CPU cores via the cluster manager, keeping CPU utilization near 88%.",
          ],
          callout: {
            kind: "code",
            title: "READING AN EXPLAIN PLAN",
            text: "Look for Exchange (Spark) or RemoteExchange (Trino)—every Exchange operator marks a network shuffle and a new Stage boundary.",
            code: `== Physical Plan ==
*(2) HashAggregate(keys=[segment#12], functions=[sum(amount#4)])
+- Exchange hashpartitioning(segment#12, 200)  <-- Stage boundary!
   +- *(1) HashAggregate(partial_sum(amount#4))
      +- *(1) Filter (order_date >= 2026-12-01)
         +- *(1) FileScan parquet orders[amount, order_date]`,
          },
          nodes: [
            { id: "coord", label: "Coordinator", sublabel: "Schedules Stage 1", kind: "router", x: 18, y: 50, status: "active" },
            { id: "w1", label: "Worker 1", sublabel: "Tasks 1–8", kind: "worker", x: 58, y: 22, status: "success" },
            { id: "w2", label: "Worker 2", sublabel: "Tasks 9–16", kind: "worker", x: 58, y: 50, status: "success" },
            { id: "w3", label: "Worker 3", sublabel: "Tasks 17–24", kind: "worker", x: 58, y: 78, status: "success" },
            { id: "out", label: "Result", sublabel: "Aggregated", kind: "client", x: 88, y: 50, status: "success" },
          ],
          edges: [
            { id: "e1", from: "coord", to: "w1", active: true, variant: "fast", packets: 2 },
            { id: "e2", from: "coord", to: "w2", active: true, variant: "fast", packets: 2 },
            { id: "e3", from: "coord", to: "w3", active: true, variant: "fast", packets: 2 },
            { id: "e4", from: "w2", to: "out", label: "Collect", active: true, variant: "fast", packets: 2 },
          ],
          metrics: [
            { label: "Phase", value: "4 Execute", tone: "good" },
            { label: "Parallel Tasks", value: "24", tone: "good" },
            { label: "Total Time", value: "1.8 s", tone: "good" },
            { label: "CPU Utilization", value: "88%", tone: "good" },
          ],
        },
        {
          id: "s4",
          chapter: "edge-case",
          title: "Stale Stats & Opaque UDFs Break CBO",
          description: "If table stats are missing or a Python UDF wraps a filter column, CBO guesses wrong and picks a catastrophic plan.",
          body: [
            "Suppose a table grew from 10 MB to 80 GB overnight, but ANALYZE TABLE hasn't run. CBO still thinks the table is 10 MB and broadcasts it to every worker—triggering instant executor OutOfMemoryError.",
            "Likewise, wrapping a column in an opaque Python UDF prevents Catalyst from inspecting the predicate, blocking filter pushdown and forcing a full 120M-row scan before filtering.",
          ],
          callout: {
            kind: "warning",
            title: "ENABLE AQE + AVOID OPAQUE UDFS",
            text: "Enable Adaptive Query Execution (spark.sql.adaptive.enabled=true) so runtime byte counts can correct stale stats, and prefer built-in SQL functions over row-by-row Python UDFs.",
          },
          nodes: [
            { id: "stat", label: "Stale Stats", sublabel: "Says 10 MB (is 80 GB)", kind: "database", x: 18, y: 50, status: "warning" },
            { id: "cbo", label: "CBO Misled", sublabel: "Picks Broadcast", kind: "router", x: 52, y: 50, status: "error", badge: "Bad Plan" },
            { id: "w", label: "Workers", sublabel: "OOM Crash", kind: "worker", x: 84, y: 50, status: "error" },
          ],
          edges: [
            { id: "e1", from: "stat", to: "cbo", label: "Wrong size", active: true, variant: "error", packets: 2 },
            { id: "e2", from: "cbo", to: "w", label: "80 GB broadcast", active: true, variant: "error", packets: 4 },
          ],
          metrics: [
            { label: "Stats Accuracy", value: "Stale (8000x off)", tone: "bad" },
            { label: "Plan Choice", value: "Broadcast OOM", tone: "bad" },
            { label: "Filter Pushdown", value: "Blocked by UDF", tone: "bad" },
            { label: "Fix", value: "AQE + ANALYZE", tone: "good" },
          ],
        },
        {
          id: "s5",
          chapter: "recap",
          title: "Recap: From SQL Text to Parallel Tasks",
          description: "SQL compiles through Parse → Logical Plan → CBO → Physical Stages, turning 15 lines of SQL into 24 parallel tasks in 1.8 seconds.",
          body: [
            "Understanding the 4-phase query lifecycle makes EXPLAIN plans easy to read: you can immediately spot whether filters were pushed into FileScan, which join strategy CBO picked, and where Exchange shuffles split Stages.",
            "Keep table statistics fresh, enable AQE, and use native SQL expressions so the optimizer can do its job.",
          ],
          callout: {
            kind: "insight",
            title: "ONE PARTITION = ONE TASK",
            text: "Cluster parallelism is bounded by partition count: too few partitions leave CPU cores idle; too many create scheduling overhead.",
          },
          takeaways: [
            "Always read EXPLAIN FORMATTED from bottom to top: FileScan → Filter → Exchange → Aggregate/Join.",
            "Every Exchange operator marks a network shuffle and a Stage boundary.",
            "Keep CBO statistics fresh with ANALYZE TABLE (or Iceberg column metrics) and enable AQE for runtime safety.",
            "Avoid opaque Python UDFs and un-limited ORDER BY clauses that collapse parallelism.",
          ],
          nodes: [
            { id: "sql", label: "1. Parse + Resolve", sublabel: "AST → Logical", kind: "client", x: 16, y: 50, status: "success" },
            { id: "cbo", label: "2. CBO + AQE", sublabel: "Pushdown + Reorder", kind: "router", x: 50, y: 50, status: "success" },
            { id: "dag", label: "3. Physical DAG", sublabel: "24 Tasks / 1.8s", kind: "worker", x: 84, y: 50, status: "success", badge: "88% CPU" },
          ],
          edges: [
            { id: "e1", from: "sql", to: "cbo", active: true, variant: "fast", packets: 2 },
            { id: "e2", from: "cbo", to: "dag", active: true, variant: "fast", packets: 2 },
          ],
          metrics: [
            { label: "Plan Phases", value: "4", tone: "good" },
            { label: "Rows Pruned", value: "95%", tone: "good" },
            { label: "Total Time", value: "1.8 s", tone: "good" },
            { label: "CPU Utilization", value: "88%", tone: "good" },
          ],
        },
      ],
    },
    {
      slug: "narrow-vs-wide-shuffle",
      moduleId: "distributed-compute",
      number: 7,
      title: "Narrow vs. Wide Transformations (Shuffle)",
      durationMin: 8,
      difficulty: "Beginner",
      scenario: "Why does .filter().map() finish in 2 seconds while adding .groupBy() spikes network traffic to 80 GB and takes 45 seconds?",
      youWillLearn: [
        "Why narrow transformations stay in-memory on the same worker",
        "What happens during a Wide Shuffle (disk write, hash partition, network transfer)",
        "How to minimize shuffles with map-side pre-aggregation",
      ],
      deepDive: {
        overview:
          "In distributed engines, the single biggest performance cliff is the difference between a narrow transformation (1-to-1 partition mapping, pipelined in CPU registers/RAM) and a wide shuffle (N-to-M all-to-all exchange). A wide shuffle serializes rows, writes hash-partitioned temp files to local NVMe, transfers gigabytes over the network, and deserializes on reducers—making shuffle reduction the #1 optimization lever.",
        productionCode: {
          title: "Prefer Reduce-By-Key / Built-in Aggregations Over groupByKey",
          language: "python",
          code: `# BAD: groupByKey() shuffles every raw row across the network (80 GB)
# rdd.groupByKey().mapValues(sum)

# GOOD: Spark SQL / DataFrame agg() performs map-side partial aggregation first (12 MB)
df.filter("status = 'PAID'") \\
  .groupBy("country") \\
  .agg(F.sum("amount").alias("total_revenue"))`,
        },
        tradeoffs: [
          {
            option: "Map-Side Partial Aggregation (HashAggregate)",
            pros: "Collapses 80 GB of raw rows into 12 MB of partial sums before touching the network.",
            cons: "Only works for associative/commutative ops (SUM, COUNT, MIN, MAX)—not exact COUNT(DISTINCT) or MEDIAN.",
          },
          {
            option: "Full Row Shuffle (Sort / Repartition / DISTINCT)",
            pros: "Supports arbitrary non-associative window functions, exact medians, and global deduplication.",
            cons: "Writes and transfers 100% of intermediate rows over disk and network.",
          },
        ],
        pitfalls: [
          "Calling df.repartition(200) unnecessarily inserts a full 80 GB network shuffle; use coalesce(N) when only reducing partitions.",
          "Using COUNT(DISTINCT user_id) disables simple map-side partial aggregation and forces heavy shuffles (consider APPROX_COUNT_DISTINCT).",
          "Setting spark.sql.shuffle.partitions to the default 200 on a 500 GB shuffle creates 2.5 GB partitions that spill to disk.",
        ],
      },
      steps: [
        {
          id: "s1",
          chapter: "problem",
          title: "Narrow Transformation (Pipelined)",
          description: "filter() and select() only need rows from the local partition. Each worker processes its slice independently with zero network traffic.",
          body: [
            "Narrow transformations—such as filter(), withColumn(), and select()—have a strict 1-to-1 dependency: each output partition depends on at most one input partition.",
            "Modern engines fuse consecutive narrow ops into a single whole-stage codegen loop in RAM. Workers stream rows straight from Parquet decode into CPU cache and finish in 2.1 seconds with 0 MB of network I/O.",
          ],
          callout: {
            kind: "insight",
            title: "WHOLE-STAGE CODEGEN FUSION",
            text: "Consecutive narrow ops compile into a single tight Java/C++ loop in memory—no intermediate arrays, no disk writes, zero network traffic.",
          },
          nodes: [
            { id: "w1", label: "Worker 1", sublabel: "Part 1 -> Filter", kind: "worker", x: 25, y: 26, status: "success" },
            { id: "w2", label: "Worker 2", sublabel: "Part 2 -> Filter", kind: "worker", x: 25, y: 52, status: "success" },
            { id: "w3", label: "Worker 3", sublabel: "Part 3 -> Filter", kind: "worker", x: 25, y: 78, status: "success" },
            { id: "m1", label: "Local RAM", sublabel: "Pipelined", kind: "cache", x: 75, y: 26, status: "success" },
            { id: "m2", label: "Local RAM", sublabel: "Pipelined", kind: "cache", x: 75, y: 52, status: "success" },
            { id: "m3", label: "Local RAM", sublabel: "Pipelined", kind: "cache", x: 75, y: 78, status: "success" },
          ],
          edges: [
            { id: "e1", from: "w1", to: "m1", label: "Local", active: true, variant: "fast", packets: 2 },
            { id: "e2", from: "w2", to: "m2", label: "Local", active: true, variant: "fast", packets: 2 },
            { id: "e3", from: "w3", to: "m3", label: "Local", active: true, variant: "fast", packets: 2 },
          ],
          metrics: [
            { label: "Network I/O", value: "0 MB", tone: "good" },
            { label: "Shuffle Spill", value: "0 MB", tone: "good" },
            { label: "Stage Count", value: "1", tone: "good" },
            { label: "Latency", value: "2.1 s", tone: "good" },
          ],
        },
        {
          id: "s2",
          chapter: "walkthrough",
          title: "Wide Transformation: All-to-All Shuffle",
          description: "groupBy(country) requires all rows with country='IN' to land on the same worker. Every worker sends hashed buckets to every other worker.",
          body: [
            "Adding .groupBy('country') creates a wide dependency: rows for country='IN' are scattered across all map workers and must be co-located on a single reduce worker.",
            "To survive worker crashes, map workers serialize and write 80 GB of hash-partitioned shuffle files to local disk, then reducers pull those 80 GB over the network—jumping total latency from 2.1s to 45.0s.",
          ],
          callout: {
            kind: "warning",
            title: "THE HIDDEN COST OF SHUFFLE",
            text: "A shuffle isn't just network bandwidth—it's serialization CPU, local NVMe disk write, network transfer, and deserialization CPU.",
          },
          nodes: [
            { id: "w1", label: "Map Worker 1", sublabel: "Hash(country)", kind: "worker", x: 20, y: 26, status: "warning" },
            { id: "w2", label: "Map Worker 2", sublabel: "Hash(country)", kind: "worker", x: 20, y: 74, status: "warning" },
            { id: "net", label: "Network Fabric", sublabel: "80 GB Exchange", kind: "router", x: 50, y: 50, status: "error", badge: "Bottleneck" },
            { id: "r1", label: "Reduce Worker 1", sublabel: "country='US'", kind: "worker", x: 82, y: 26, status: "active" },
            { id: "r2", label: "Reduce Worker 2", sublabel: "country='IN'", kind: "worker", x: 82, y: 74, status: "active" },
          ],
          edges: [
            { id: "e1", from: "w1", to: "net", active: true, variant: "bottleneck", packets: 3 },
            { id: "e2", from: "w2", to: "net", active: true, variant: "bottleneck", packets: 3 },
            { id: "e3", from: "net", to: "r1", active: true, variant: "bottleneck", packets: 3 },
            { id: "e4", from: "net", to: "r2", active: true, variant: "bottleneck", packets: 3 },
          ],
          metrics: [
            { label: "Network I/O", value: "80 GB", tone: "bad" },
            { label: "Shuffle Disk", value: "80 GB", tone: "bad" },
            { label: "Stage Count", value: "2", tone: "warn" },
            { label: "Latency", value: "45.0 s", tone: "bad" },
          ],
        },
        {
          id: "s3",
          chapter: "walkthrough",
          title: "Map-Side Partial Aggregation",
          description: "For associative ops like SUM/COUNT, workers pre-aggregate locally before shuffling—shrinking network transfer from 80 GB to 12 MB.",
          body: [
            "Because SUM() and COUNT() are associative, each map worker doesn't need to send 40 million raw rows for country='US'. Instead, it runs a local partial HashAggregate in RAM first.",
            "Each worker emits just 1 summary row per country (~6 MB per worker, 12 MB total across the cluster), cutting network I/O by 99.98% and bringing total query time down to 3.4 seconds.",
          ],
          callout: {
            kind: "math",
            title: "99.98% SHUFFLE REDUCTION",
            text: "Pre-aggregating 80 GB of raw events by 200 countries reduces shuffle payload from ~1 billion rows to ~200 rows per map task (12 MB total).",
          },
          nodes: [
            { id: "w1", label: "Map Worker 1", sublabel: "Partial SUM()", kind: "worker", x: 20, y: 26, status: "success" },
            { id: "w2", label: "Map Worker 2", sublabel: "Partial SUM()", kind: "worker", x: 20, y: 74, status: "success" },
            { id: "net", label: "Network Fabric", sublabel: "12 MB only", kind: "router", x: 50, y: 50, status: "success" },
            { id: "r1", label: "Reduce Worker", sublabel: "Final SUM()", kind: "worker", x: 82, y: 50, status: "success" },
          ],
          edges: [
            { id: "e1", from: "w1", to: "net", label: "6 MB", active: true, variant: "fast", packets: 1 },
            { id: "e2", from: "w2", to: "net", label: "6 MB", active: true, variant: "fast", packets: 1 },
            { id: "e3", from: "net", to: "r1", label: "Final merge", active: true, variant: "fast", packets: 1 },
          ],
          metrics: [
            { label: "Network I/O", value: "12 MB", tone: "good" },
            { label: "Shuffle Reduction", value: "99.98%", tone: "good" },
            { label: "Latency", value: "3.4 s", tone: "good" },
            { label: "Stability", value: "High", tone: "good" },
          ],
        },
        {
          id: "s4",
          chapter: "edge-case",
          title: "When Partial Aggregation Can't Help: COUNT(DISTINCT)",
          description: "Non-associative operations like exact COUNT(DISTINCT user_id) or MEDIAN still force full-data shuffles unless approximated.",
          body: [
            "Unlike SUM(), you cannot compute an exact COUNT(DISTINCT user_id) by adding two workers' local distinct counts—the same user might appear on both workers.",
            "So the engine must shuffle every unique (country, user_id) pair across the network. On 100M users, that's still gigabytes of shuffle unless you substitute APPROX_COUNT_DISTINCT (HyperLogLog), which merges compact 16 KB sketches.",
          ],
          callout: {
            kind: "code",
            title: "HYPERLOGLOG SKETCH FOR FAST DISTINCTS",
            text: "APPROX_COUNT_DISTINCT uses ~16 KB per group with ~1–2% error, restoring full map-side partial aggregation.",
            code: `-- Slow: shuffles all (country, user_id) pairs
SELECT country, COUNT(DISTINCT user_id) FROM events GROUP BY country;
-- Fast: shuffles 16 KB HyperLogLog sketches
SELECT country, APPROX_COUNT_DISTINCT(user_id) FROM events GROUP BY country;`,
          },
          nodes: [
            { id: "w1", label: "Map Workers", sublabel: "COUNT(DISTINCT)", kind: "worker", x: 18, y: 50, status: "warning" },
            { id: "net", label: "Heavy Shuffle", sublabel: "All (key, user_id)", kind: "router", x: 52, y: 50, status: "error", badge: "No Partial Sum" },
            { id: "hll", label: "HLL Alternative", sublabel: "16 KB sketch", kind: "cache", x: 84, y: 50, status: "success", badge: "10x Faster" },
          ],
          edges: [
            { id: "e1", from: "w1", to: "net", label: "Exact distinct", active: true, variant: "bottleneck", packets: 4 },
            { id: "e2", from: "net", to: "hll", label: "Approx HLL", active: true, variant: "fast", packets: 1 },
          ],
          metrics: [
            { label: "Exact Distinct", value: "Full Shuffle", tone: "bad" },
            { label: "HLL Sketch Size", value: "16 KB / group", tone: "good" },
            { label: "HLL Error", value: "~1–2%", tone: "neutral" },
            { label: "Speedup", value: "10x+", tone: "good" },
          ],
        },
        {
          id: "s5",
          chapter: "recap",
          title: "Recap: Taming Distributed Shuffles",
          description: "Map-side partial aggregation cut shuffle traffic from 80 GB to 12 MB, bringing a 45-second groupBy down to 3.4 seconds.",
          body: [
            "Narrow ops are cheap because they stay in local RAM; wide shuffles are expensive because they hit disk, serialization, and network.",
            "Filter early, rely on built-in associative aggregations, use coalesce() instead of repartition() when shrinking partitions, and consider HyperLogLog for massive distinct counts.",
          ],
          callout: {
            kind: "insight",
            title: "THE #1 DISTRIBUTED COMPUTE RULE",
            text: "Every optimization in Spark/Trino boils down to one goal: move as few bytes across the network as possible.",
          },
          takeaways: [
            "Narrow transformations (filter, map, select) are 1-to-1 and run pipelined in local RAM with 0 network I/O.",
            "Wide transformations (groupBy, join, distinct) trigger N-to-M shuffles with disk writes and network transfer.",
            "Built-in aggregations (SUM, COUNT, MIN, MAX) pre-aggregate on map workers, cutting shuffle by 99%+.",
            "Use APPROX_COUNT_DISTINCT for high-cardinality distincts and coalesce() instead of repartition() to avoid unnecessary shuffles.",
          ],
          nodes: [
            { id: "nar", label: "Narrow Ops", sublabel: "Filter + Partial Agg", kind: "worker", x: 18, y: 50, status: "success" },
            { id: "net", label: "Tiny Shuffle", sublabel: "12 MB on wire", kind: "router", x: 52, y: 50, status: "success" },
            { id: "red", label: "Final Result", sublabel: "3.4 s total", kind: "analytics", x: 84, y: 50, status: "success", badge: "99.98% Saved" },
          ],
          edges: [
            { id: "e1", from: "nar", to: "net", active: true, variant: "fast", packets: 1 },
            { id: "e2", from: "net", to: "red", active: true, variant: "fast", packets: 1 },
          ],
          metrics: [
            { label: "Network I/O", value: "12 MB", tone: "good" },
            { label: "Shuffle Saved", value: "99.98%", tone: "good" },
            { label: "Latency", value: "3.4 s", tone: "good" },
            { label: "Speedup", value: "13x", tone: "good" },
          ],
        },
      ],
    },
    {
      slug: "broadcast-vs-sort-merge-join",
      moduleId: "distributed-compute",
      number: 8,
      title: "Broadcast vs. Sort-Merge Joins",
      durationMin: 9,
      difficulty: "Intermediate",
      scenario: "Joining a 500 GB fact_orders table with a 25 MB dim_stores table takes 18 minutes with Sort-Merge Join. Why?",
      youWillLearn: [
        "How Sort-Merge Join shuffles and sorts BOTH tables across the network",
        "How Broadcast Hash Join replicates the small table to every worker",
        "When Broadcast Join causes Driver or Executor OOM",
      ],
      deepDive: {
        overview:
          "Choosing the right physical join strategy is the difference between a 52-second query and an 18-minute cluster bottleneck. Sort-Merge Join scales to terabyte-by-terabyte joins by shuffling and sorting both sides, whereas Broadcast Hash Join eliminates the fact-table shuffle completely by replicating a small dimension table (< 100 MB) into every worker's RAM.",
        productionCode: {
          title: "Explicit Broadcast Hint & AQE Broadcast Threshold in Spark",
          language: "sql",
          code: `-- Configure auto-broadcast threshold (default 10 MB; often raised to 50-100 MB)
SET spark.sql.autoBroadcastJoinThreshold = 104857600; -- 100 MB

-- Or use an explicit BROADCAST hint when joining a 500 GB fact with a 25 MB dim
SELECT /*+ BROADCAST(d) */
  f.order_id, f.amount, d.store_region
FROM prod.sales.fact_orders f
JOIN prod.sales.dim_stores d
  ON f.store_id = d.store_id;`,
        },
        tradeoffs: [
          {
            option: "Broadcast Hash Join",
            pros: "Zero shuffle on the 500 GB fact table; O(1) hash lookups in local RAM; 20x faster.",
            cons: "Small table must fit in Driver AND every Executor's RAM; explodes memory if overestimated.",
          },
          {
            option: "Sort-Merge Join",
            pros: "Handles arbitrarily large tables (TB x TB) safely by spilling sorted partitions to disk.",
            cons: "Shuffles and sorts BOTH tables over the network—extremely slow for fact-to-dimension joins.",
          },
        ],
        pitfalls: [
          "Forgetting that Parquet compression expands 5–10x in memory: a 25 MB Parquet dim table can become 200 MB of JVM objects.",
          "Using BROADCAST() on the large table by mistake—or on a table that grows past executor RAM—crashes the Driver with OOM.",
          "Broadcast Hash Join does not support FULL OUTER JOIN (only inner, left-outer when broadcasting right, right-outer when broadcasting left).",
        ],
      },
      steps: [
        {
          id: "s1",
          chapter: "problem",
          title: "Sort-Merge Join: Shuffles Both Tables",
          description: "If stats are missing, the engine shuffles and sorts both the 500 GB fact table and 25 MB dim table by store_id.",
          body: [
            "When table statistics are missing or dim_stores exceeds the default 10 MB broadcast threshold, the engine falls back to Sort-Merge Join.",
            "To co-locate matching store_id keys, the engine shuffles all 500 GB of fact_orders and 25 MB of dim_stores across the network, sorts both streams (spilling 120 GB to disk), and merges them—taking 18 minutes.",
          ],
          callout: {
            kind: "warning",
            title: "500 GB OF WASTED SHUFFLE",
            text: "Shuffling 500 GB of immutable fact rows just to look up 25 MB of store metadata wastes 99.99% of your network and disk I/O.",
          },
          nodes: [
            { id: "fact", label: "fact_orders", sublabel: "500 GB", kind: "storage", x: 16, y: 28, status: "error" },
            { id: "dim", label: "dim_stores", sublabel: "25 MB", kind: "storage", x: 16, y: 72, status: "idle" },
            { id: "shuf", label: "Shuffle + Sort", sublabel: "500 GB over wire", kind: "router", x: 52, y: 50, status: "error", badge: "Expensive" },
            { id: "w", label: "Join Workers", sublabel: "Merge sorted streams", kind: "worker", x: 84, y: 50, status: "warning" },
          ],
          edges: [
            { id: "e1", from: "fact", to: "shuf", label: "500 GB", active: true, variant: "error", packets: 5 },
            { id: "e2", from: "dim", to: "shuf", label: "25 MB", active: true, variant: "normal", packets: 1 },
            { id: "e3", from: "shuf", to: "w", active: true, variant: "bottleneck", packets: 4 },
          ],
          metrics: [
            { label: "Fact Shuffled", value: "500 GB", tone: "bad" },
            { label: "Sort Spill", value: "120 GB", tone: "bad" },
            { label: "Join Time", value: "18 min", tone: "bad" },
            { label: "Strategy", value: "Sort-Merge", tone: "warn" },
          ],
        },
        {
          id: "s2",
          chapter: "walkthrough",
          title: "Broadcast Hash Join",
          description: "The coordinator broadcasts the 25 MB dim_stores hash table to every worker's RAM. fact_orders stays completely local!",
          body: [
            "With Broadcast Hash Join, the Coordinator collects the 25 MB dim_stores table, builds a compact hash map in memory, and sends a read-only copy to every worker node.",
            "Each worker streams its local partitions of the 500 GB fact_orders table and probes the in-memory hash table in O(1) time. Zero bytes of fact_orders cross the network, dropping runtime from 18 minutes to 52 seconds.",
          ],
          callout: {
            kind: "insight",
            title: "ZERO FACT-TABLE SHUFFLE",
            text: "Broadcast turns a wide join into a narrow, map-only pipeline: each worker joins its local fact partitions against the in-memory dimension copy.",
          },
          nodes: [
            { id: "dim", label: "dim_stores", sublabel: "25 MB", kind: "storage", x: 16, y: 24, status: "success" },
            { id: "fact", label: "fact_orders", sublabel: "500 GB (Local)", kind: "storage", x: 16, y: 74, status: "success" },
            { id: "w1", label: "Worker 1 + Hash", sublabel: "25 MB in RAM", kind: "worker", x: 64, y: 30, status: "success", badge: "O(1) Lookup" },
            { id: "w2", label: "Worker 2 + Hash", sublabel: "25 MB in RAM", kind: "worker", x: 64, y: 70, status: "success", badge: "O(1) Lookup" },
          ],
          edges: [
            { id: "e1", from: "dim", to: "w1", label: "Broadcast 25 MB", active: true, variant: "fast", packets: 2 },
            { id: "e2", from: "dim", to: "w2", label: "Broadcast 25 MB", active: true, variant: "fast", packets: 2 },
            { id: "e3", from: "fact", to: "w2", label: "Local scan", active: true, variant: "fast", packets: 3 },
          ],
          metrics: [
            { label: "Fact Shuffled", value: "0 GB", tone: "good" },
            { label: "Broadcast Size", value: "25 MB", tone: "good" },
            { label: "Join Time", value: "52 s", tone: "good" },
            { label: "Speedup", value: "20x faster", tone: "good" },
          ],
        },
        {
          id: "s3",
          chapter: "edge-case",
          title: "When Broadcast Backfires: Driver & Executor OOM",
          description: "Broadcasting a table that expands to 4 GB in memory crashes the Driver or starves Executor RAM across 32 workers.",
          body: [
            "Broadcast isn't free: the small table must be collected on the Driver first, then replicated in RAM on every single Executor. Furthermore, a 300 MB compressed Parquet file can decompress into 2.5 GB of in-memory hash table objects.",
            "If you force a BROADCAST() hint on a 2 GB table, the Driver throws OutOfMemoryError or triggers a broadcast timeout. That's why engines cap auto-broadcast at 10–100 MB and fall back to Sort-Merge for large-by-large joins.",
          ],
          callout: {
            kind: "math",
            title: "MEMORY AMPLIFICATION FACTOR",
            text: "Compressed Parquet (1x) → Deserialized Hash Map in JVM/Arrow RAM (4x–8x). Always size broadcast thresholds against uncompressed in-memory footprint.",
          },
          nodes: [
            { id: "big", label: "2 GB Dim Table", sublabel: "Expands to 8 GB RAM", kind: "storage", x: 18, y: 50, status: "warning" },
            { id: "drv", label: "Driver Collect", sublabel: "OOM / Timeout!", kind: "router", x: 52, y: 50, status: "error", badge: "Crash" },
            { id: "exec", label: "Executors", sublabel: "Starved RAM", kind: "worker", x: 84, y: 50, status: "error" },
          ],
          edges: [
            { id: "e1", from: "big", to: "drv", label: "Collect 8 GB", active: true, variant: "error", packets: 5 },
            { id: "e2", from: "drv", to: "exec", label: "Replicate", active: true, variant: "error", packets: 3 },
          ],
          metrics: [
            { label: "In-Memory Size", value: "8 GB", tone: "bad" },
            { label: "Driver Status", value: "OOM Error", tone: "bad" },
            { label: "Safe Threshold", value: "< 100 MB", tone: "good" },
            { label: "Fallback", value: "Sort-Merge", tone: "neutral" },
          ],
        },
        {
          id: "s4",
          chapter: "recap",
          title: "Recap: Picking the Right Join Strategy",
          description: "Broadcast Hash Join eliminated a 500 GB shuffle and cut join time from 18 minutes to 52 seconds (20x faster).",
          body: [
            "Every distributed join trades network shuffle against RAM replication: Broadcast replicates the small side to avoid shuffling the large side; Sort-Merge shuffles both sides to bound RAM.",
            "Use Broadcast Hash Join for fact-to-dimension joins under ~100 MB, and let AQE or Sort-Merge handle large-to-large joins safely.",
          ],
          callout: {
            kind: "insight",
            title: "RULE OF THUMB FOR JOINS",
            text: "Small (<100 MB) × Large → Broadcast Hash Join. Large × Large → Sort-Merge (or Bucketed) Join.",
          },
          takeaways: [
            "Broadcast Hash Join replicates the small table to every worker, eliminating the shuffle on the large fact table.",
            "Sort-Merge Join shuffles and sorts both tables—use it when both sides exceed executor RAM.",
            "Remember the 4x–8x memory expansion from compressed Parquet to an in-memory hash table before raising broadcast thresholds.",
            "Enable AQE so Spark can dynamically switch from Sort-Merge to Broadcast if a filter shrinks one side below the threshold at runtime.",
          ],
          nodes: [
            { id: "dim", label: "Small Dim (<100 MB)", sublabel: "Broadcast to RAM", kind: "storage", x: 18, y: 30, status: "success" },
            { id: "fact", label: "500 GB Fact", sublabel: "0 GB Shuffled", kind: "storage", x: 18, y: 70, status: "success" },
            { id: "w", label: "Local Hash Join", sublabel: "52 s (20x faster)", kind: "worker", x: 70, y: 50, status: "success", badge: "Optimal" },
          ],
          edges: [
            { id: "e1", from: "dim", to: "w", active: true, variant: "fast", packets: 2 },
            { id: "e2", from: "fact", to: "w", active: true, variant: "fast", packets: 3 },
          ],
          metrics: [
            { label: "Fact Shuffled", value: "0 GB", tone: "good" },
            { label: "Join Time", value: "52 s", tone: "good" },
            { label: "Speedup", value: "20x", tone: "good" },
            { label: "OOM Risk", value: "None", tone: "good" },
          ],
        },
      ],
    },
    {
      slug: "data-skew-and-salting",
      moduleId: "distributed-compute",
      number: 9,
      title: "Data Skew & Salting",
      durationMin: 9,
      difficulty: "Advanced",
      scenario: "199 of 200 Spark tasks finish in 8 seconds, but Task #147 hangs for 25 minutes and crashes with OutOfMemoryError.",
      youWillLearn: [
        "How hot keys (NULL or mega-merchant) overload a single reducer",
        "How Salting splits a hot key across N buckets using random prefixes",
        "How Spark AQE automatically splits skewed partitions",
      ],
      deepDive: {
        overview:
          "Hash partitioning assumes keys are roughly uniform. In real-world datasets—where 80% of events have NULL user_id or one mega-merchant accounts for 40% of orders—hashing routes all rows for that hot key to a single reducer task, creating a straggler that hangs at 99% and crashes with OOM. Salting and Adaptive Query Execution (AQE) skew-join splitting restore parallelism across the cluster.",
        productionCode: {
          title: "Enable Spark AQE Skew Join + Manual 2-Stage Salting",
          language: "sql",
          code: `-- 1. Automatic skew handling in Spark 3+ AQE
SET spark.sql.adaptive.enabled = true;
SET spark.sql.adaptive.skewJoin.enabled = true;
SET spark.sql.adaptive.skewJoin.skewedPartitionFactor = 5;
SET spark.sql.adaptive.skewJoin.skewedPartitionThresholdInBytes = 268435456; -- 256 MB

-- 2. Manual 2-stage salting for skewed GROUP BY aggregations
WITH salted AS (
  SELECT CONCAT(COALESCE(merchant_id, 'NULL'), '_', CAST(FLOOR(RAND() * 10) AS INT)) AS salted_key,
         amount
  FROM prod.sales.events
),
partial_agg AS (
  SELECT salted_key, SUM(amount) AS partial_sum
  FROM salted
  GROUP BY salted_key
)
SELECT SPLIT(salted_key, '_')[0] AS merchant_id, SUM(partial_sum) AS total_amount
FROM partial_agg
GROUP BY SPLIT(salted_key, '_')[0];`,
        },
        tradeoffs: [
          {
            option: "AQE Skew Join (Automatic)",
            pros: "Zero SQL changes; automatically detects oversized shuffle partitions and splits them across sub-tasks.",
            cons: "Only handles skewed JOINs in Spark 3+, not arbitrary skewed GROUP BYs or custom UDF aggregations.",
          },
          {
            option: "Manual Key Salting (2-Stage)",
            pros: "Works on any engine (Spark, Trino, Flink) and fixes both skewed GROUP BYs and skewed JOINs.",
            cons: "Adds a second tiny aggregation stage (or requires exploding the dimension side N times for salted joins).",
          },
        ],
        pitfalls: [
          "Leaving NULL join keys unfiltered—joining two tables on NULL=NULL or aggregating NULLs creates an instant hot partition.",
          "Salting a join key on only one side breaks the join; for a salted join you must salt the fact side with rand(0..N-1) AND explode the matching dim rows N times.",
          "Throwing bigger executors at a skew problem rarely helps; 199 executors sit idle while 1 executor still chokes on 80% of the data.",
        ],
      },
      steps: [
        {
          id: "s1",
          chapter: "problem",
          title: "The Straggler Task (99% Done, Stuck)",
          description: "80% of events have merchant_id = NULL. Hashing routes all of them to Partition 147 on Worker 3.",
          body: [
            "A 200-task Spark stage races through 199 tasks in 8 seconds, then stalls at 199/200 for 25 minutes. Looking at the Spark UI, median partition size is 100 MB, but Task #147 is chewing through 32 GB.",
            "The culprit is data skew: 80 million unattributed events have merchant_id = NULL (or a single mega-merchant). Standard hash(merchant_id) % 200 sends every single one of those 80M rows to the exact same reducer.",
          ],
          callout: {
            kind: "warning",
            title: "99% DONE = 0% DONE",
            text: "A distributed stage cannot finish until its slowest straggler task completes. Adding more worker nodes won't speed up a single hot partition.",
          },
          nodes: [
            { id: "in", label: "100M Events", sublabel: "80% NULL key", kind: "storage", x: 16, y: 50, status: "active" },
            { id: "w1", label: "Task 1–199", sublabel: "0.1% rows each", kind: "worker", x: 56, y: 25, status: "success", badge: "Done 8s" },
            { id: "w2", label: "Task 147", sublabel: "80M rows!", kind: "worker", x: 56, y: 74, status: "error", badge: "OOM / 25m" },
          ],
          edges: [
            { id: "e1", from: "in", to: "w1", label: "20M rows", active: true, variant: "fast", packets: 1 },
            { id: "e2", from: "in", to: "w2", label: "80M rows", active: true, variant: "error", packets: 6 },
          ],
          metrics: [
            { label: "Completed Tasks", value: "199 / 200", tone: "warn" },
            { label: "Max Partition", value: "32 GB", tone: "bad" },
            { label: "Median Partition", value: "100 MB", tone: "good" },
            { label: "Job Status", value: "Straggler OOM", tone: "bad" },
          ],
        },
        {
          id: "s2",
          chapter: "walkthrough",
          title: "Salting the Hot Key (2-Stage Aggregation)",
          description: "Append a random salt 0..9 to the key (NULL_0..NULL_9). Stage 1 aggregates across 10 workers; Stage 2 strips the salt.",
          body: [
            "To break up the 80M-row monolith, we append a random integer suffix 0..9 to the key: NULL_0, NULL_1, ..., NULL_9. Now hash(salted_key) spreads the 80M rows evenly into 10 buckets of 8M rows (3.2 GB) each.",
            "Stage 1 computes partial sums across 10 parallel workers in seconds. Stage 2 strips the '_0..9' suffix and merges those 10 partial rows into the final answer—cutting total job time from 25+ minutes (OOM) to 28 seconds.",
          ],
          callout: {
            kind: "math",
            title: "SKEW FACTOR REDUCTION",
            text: "A salt factor of N=10 divides the hot partition's memory footprint and CPU work by 10x, while adding only 10 tiny rows to Stage 2.",
          },
          nodes: [
            { id: "in", label: "Salted Keys", sublabel: "key + '_' + rand(0..9)", kind: "router", x: 18, y: 50, status: "active" },
            { id: "w1", label: "Bucket 0..3", sublabel: "8M rows", kind: "worker", x: 52, y: 24, status: "success" },
            { id: "w2", label: "Bucket 4..7", sublabel: "8M rows", kind: "worker", x: 52, y: 50, status: "success" },
            { id: "w3", label: "Bucket 8..9", sublabel: "8M rows", kind: "worker", x: 52, y: 76, status: "success" },
            { id: "fin", label: "Final Merge", sublabel: "Strip salt", kind: "analytics", x: 85, y: 50, status: "success" },
          ],
          edges: [
            { id: "e1", from: "in", to: "w1", active: true, variant: "fast", packets: 2 },
            { id: "e2", from: "in", to: "w2", active: true, variant: "fast", packets: 2 },
            { id: "e3", from: "in", to: "w3", active: true, variant: "fast", packets: 2 },
            { id: "e4", from: "w2", to: "fin", label: "10 rows", active: true, variant: "fast", packets: 1 },
          ],
          metrics: [
            { label: "Max Partition", value: "3.2 GB", tone: "good" },
            { label: "Skew Ratio", value: "1.1x (Balanced)", tone: "good" },
            { label: "Job Time", value: "28 s", tone: "good" },
            { label: "OOM Errors", value: "0", tone: "good" },
          ],
        },
        {
          id: "s3",
          chapter: "edge-case",
          title: "Skewed Joins: Filter NULLs & Explode Dim Keys",
          description: "Unlike GROUP BY, salting a JOIN requires exploding the matching dimension table rows N times—or letting Spark AQE split the skew.",
          body: [
            "If you salt a JOIN key on the fact table (NULL_0..NULL_9), the dimension table won't match unless you also duplicate each hot dimension row N times (or replicate the whole small table via AQE skewJoin).",
            "Even simpler: if NULL keys shouldn't join at all, filter WHERE key IS NOT NULL before the join (or handle NULLs in a separate branch) so 80% of rows never enter the shuffle.",
          ],
          callout: {
            kind: "insight",
            title: "FILTER OUT NULLS BEFORE SHUFFLING",
            text: "In SQL, NULL = NULL never matches in an INNER JOIN—yet un-filtered NULLs still get hashed and shuffled into one giant partition before being discarded.",
          },
          nodes: [
            { id: "fact", label: "Fact (80% NULL)", sublabel: "Filter IS NOT NULL", kind: "storage", x: 18, y: 28, status: "success" },
            { id: "aqe", label: "AQE Skew Split", sublabel: "Splits > 256 MB", kind: "router", x: 52, y: 50, status: "success", badge: "Auto-Split" },
            { id: "dim", label: "Dim Replicated", sublabel: "Matched slices", kind: "worker", x: 84, y: 50, status: "success" },
          ],
          edges: [
            { id: "e1", from: "fact", to: "aqe", label: "Clean keys", active: true, variant: "fast", packets: 2 },
            { id: "e2", from: "aqe", to: "dim", label: "Balanced join", active: true, variant: "fast", packets: 2 },
          ],
          metrics: [
            { label: "NULLs Shuffled", value: "0", tone: "good" },
            { label: "AQE Skew Split", value: "Active", tone: "good" },
            { label: "Task Variance", value: "< 1.2x", tone: "good" },
            { label: "Join Latency", value: "31 s", tone: "good" },
          ],
        },
        {
          id: "s4",
          chapter: "recap",
          title: "Recap: Defeating Data Skew",
          description: "Salting and AQE skew splitting turned a 25-minute OOM crash into a balanced 28-second parallel execution.",
          body: [
            "Whenever a job hangs at 99% completion, check task max vs. median partition size in the Spark/Trino UI—a 10x+ gap means data skew.",
            "Eliminate NULL/default keys before joins, enable AQE skewJoin for automatic join splitting, and use 2-stage salting for skewed aggregations.",
          ],
          callout: {
            kind: "insight",
            title: "DIAGNOSING SKEW IN 5 SECONDS",
            text: "Look at the Stage summary percentiles: if Median = 100 MB (8s) and Max = 32 GB (25m), you have a hot-key skew problem, not a cluster-size problem.",
          },
          takeaways: [
            "Diagnose skew by comparing Max vs. Median task duration and shuffle read bytes in the query UI.",
            "Filter out NULL or sentinel keys ('N/A', -1) before joins and aggregations when they aren't needed.",
            "Enable Spark AQE (skewJoin.enabled = true) to automatically split oversized join partitions at runtime.",
            "Use 2-stage salting (key + '_' + rand(0..N-1)) to fan out hot keys across N workers for skewed GROUP BYs.",
          ],
          nodes: [
            { id: "in", label: "Skewed Input", sublabel: "Max 32 GB", kind: "storage", x: 18, y: 50, status: "warning" },
            { id: "salt", label: "Salt / AQE Split", sublabel: "10x Fan-Out", kind: "router", x: 52, y: 50, status: "success" },
            { id: "out", label: "Balanced Stage", sublabel: "28 s / 0 OOM", kind: "worker", x: 84, y: 50, status: "success", badge: "1.1x Skew" },
          ],
          edges: [
            { id: "e1", from: "in", to: "salt", active: true, variant: "fast", packets: 2 },
            { id: "e2", from: "salt", to: "out", active: true, variant: "fast", packets: 2 },
          ],
          metrics: [
            { label: "Max Partition", value: "3.2 GB", tone: "good" },
            { label: "Skew Ratio", value: "1.1x", tone: "good" },
            { label: "Job Time", value: "28 s", tone: "good" },
            { label: "OOM Errors", value: "0", tone: "good" },
          ],
        },
      ],
    },
    {
      slug: "memory-vs-disk-spill",
      moduleId: "distributed-compute",
      number: 10,
      title: "Memory Execution vs. Disk Spill",
      durationMin: 8,
      difficulty: "Intermediate",
      scenario: "A warehouse query suddenly slows down 10x without throwing an error. Metrics show 'Remote Disk Spill: 42 GB'.",
      youWillLearn: [
        "How execution memory holds hash tables and sort buffers in RAM",
        "What happens when working set exceeds executor RAM (serialize → spill)",
        "How to fix spill via partition sizing or memory-per-core tuning",
      ],
      deepDive: {
        overview:
          "Stateful operators—hash aggregations, hash joins, and external sorts—need to keep their working set in executor execution memory for ~40 GB/s RAM bandwidth. When a partition's working set exceeds available execution memory, the engine avoids an OOM crash by serializing buffers and spilling them to local NVMe or remote object storage, causing a 10–15x latency cliff due to serialization CPU and disk I/O.",
        productionCode: {
          title: "Tune Shuffle Partitions & Memory Per Core to Eliminate Spill",
          language: "sql",
          code: `-- Target ~128-200 MB per partition after shuffle so per-task hash tables fit in RAM
SET spark.sql.shuffle.partitions = 800;

-- Enable AQE partition coalescing so small partitions don't stay fragmented
SET spark.sql.adaptive.enabled = true;
SET spark.sql.adaptive.coalescePartitions.enabled = true;
SET spark.sql.adaptive.advisoryPartitionSizeInBytes = 134217728; -- 128 MB`,
        },
        tradeoffs: [
          {
            option: "More Partitions (Smaller Working Set per Task)",
            pros: "Halves per-task hash table/sort buffer size so every task stays 100% in RAM without changing hardware.",
            cons: "Slightly higher task scheduling and shuffle-file metadata overhead if pushed too far (> 4,000 partitions).",
          },
          {
            option: "Higher Memory-Per-Core Executors",
            pros: "Supports huge per-task working sets (e.g., wide window functions or large hash builds) in RAM.",
            cons: "Costs more per node and can trigger longer JVM garbage collection pauses if heap grows past 32 GB.",
          },
        ],
        pitfalls: [
          "Over-subscribing CPU cores per executor (e.g., 16 cores sharing 16 GB RAM = 1 GB/task) guarantees constant disk spill.",
          "Confusing 'Memory Spill' (deserialized size in JVM/Arrow) with 'Disk Spill' (serialized/compressed bytes on disk); 42 GB disk spill often means 150 GB+ of uncompressed working set.",
          "Ignoring spill in Trino/DuckDB/Snowflake—Snowflake calls this 'Bytes spilled to remote storage' in Query Profile and it is the #1 sign of an undersized warehouse.",
        ],
      },
      steps: [
        {
          id: "s1",
          chapter: "problem",
          title: "In-Memory Hash Aggregation",
          description: "As long as the hash table fits in executor RAM (8 GB), lookups and updates run at ~40 GB/s memory bandwidth.",
          body: [
            "During a GROUP BY or Hash Join, each task maintains an in-memory hash table or sort buffer inside the executor's Execution Memory pool (here 8.0 GB per core).",
            "When the working set sits comfortably at 6.4 GB (80% of RAM), every lookup hits L3 cache or main memory at ~40 GB/s, completing the stage in 4.2 seconds with zero disk activity.",
          ],
          callout: {
            kind: "math",
            title: "RAM VS. DISK BANDWIDTH GAP",
            text: "Main memory bandwidth (~40 GB/s) is ~80–100x faster than serialized disk spill (~450 MB/s) and ~500x faster than remote S3 spill.",
          },
          nodes: [
            { id: "task", label: "Executor Task", sublabel: "Processing rows", kind: "worker", x: 20, y: 50, status: "active" },
            { id: "ram", label: "Execution RAM", sublabel: "6.4 / 8.0 GB used", kind: "cache", x: 56, y: 50, status: "success", badge: "80% RAM" },
            { id: "disk", label: "Local NVMe / S3", sublabel: "Idle", kind: "storage", x: 86, y: 50, status: "idle" },
          ],
          edges: [
            { id: "e1", from: "task", to: "ram", label: "40 GB/s", active: true, variant: "fast", packets: 3 },
            { id: "e2", from: "ram", to: "disk", active: false },
          ],
          metrics: [
            { label: "RAM Used", value: "6.4 / 8 GB", tone: "good" },
            { label: "Disk Spill", value: "0 GB", tone: "good" },
            { label: "Throughput", value: "40 GB/s", tone: "good" },
            { label: "Query Time", value: "4.2 s", tone: "good" },
          ],
        },
        {
          id: "s2",
          chapter: "walkthrough",
          title: "Memory Limit Hit → Spill to Disk",
          description: "High-cardinality GROUP BY exceeds 8 GB. Rather than crashing with OOM, the engine serializes buffers and writes them to disk.",
          body: [
            "When a high-cardinality GROUP BY (e.g., grouping by session_id) pushes the hash table past 8.0 GB, the memory manager refuses further allocations to prevent an OutOfMemoryError.",
            "Instead, the task sorts and serializes its in-memory buffers, writes 42 GB of spill files to NVMe/S3, frees RAM, and later performs an external multi-way merge—burning CPU on serde and stretching query time from 4.2s to 68.0s.",
          ],
          callout: {
            kind: "warning",
            title: "SILENT 15X SLOWDOWN",
            text: "Disk spill rarely throws an error—the query still succeeds, but it silently burns 10–15x more compute time and cloud credits.",
          },
          nodes: [
            { id: "task", label: "Executor Task", sublabel: "CPU burning on serde", kind: "worker", x: 20, y: 50, status: "warning" },
            { id: "ram", label: "Execution RAM", sublabel: "8.0 / 8.0 GB FULL", kind: "cache", x: 54, y: 50, status: "error", badge: "100% FULL" },
            { id: "disk", label: "Spill Storage", sublabel: "Writing & merging", kind: "storage", x: 86, y: 50, status: "warning", badge: "42 GB Spill" },
          ],
          edges: [
            { id: "e1", from: "task", to: "ram", active: true, variant: "bottleneck", packets: 2 },
            { id: "e2", from: "ram", to: "disk", label: "Serialize + Spill", active: true, variant: "error", packets: 4 },
          ],
          metrics: [
            { label: "RAM Used", value: "8.0 / 8 GB", tone: "bad" },
            { label: "Disk Spill", value: "42 GB", tone: "bad" },
            { label: "Throughput", value: "450 MB/s", tone: "bad" },
            { label: "Query Time", value: "68.0 s", tone: "bad" },
          ],
        },
        {
          id: "s3",
          chapter: "walkthrough",
          title: "Fix: Increase Partitions or Memory/Core",
          description: "Doubling shuffle partitions halves the working set per task (4 GB < 8 GB), keeping every task safely in RAM.",
          body: [
            "You don't always need bigger machines to fix spill. Doubling spark.sql.shuffle.partitions (e.g., from 200 to 400 or 800) cuts the rows—and hash table size—per task in half, from ~8.2 GB down to 4.1 GB.",
            "Every task now stays comfortably below the 8.0 GB ceiling with 0 GB of disk spill, restoring full 40 GB/s memory speed and finishing in 5.1 seconds (13x faster).",
          ],
          callout: {
            kind: "insight",
            title: "TARGET 128–200 MB PER SHUFFLE PARTITION",
            text: "Sizing shuffle partitions to ~128–200 MB each ensures per-task hash tables and sort buffers fit easily inside typical 4–8 GB/core executor memory.",
          },
          nodes: [
            { id: "task", label: "2x Tasks", sublabel: "Half rows per task", kind: "worker", x: 20, y: 50, status: "success" },
            { id: "ram", label: "Execution RAM", sublabel: "4.1 / 8.0 GB used", kind: "cache", x: 56, y: 50, status: "success", badge: "51% RAM" },
            { id: "disk", label: "Spill Storage", sublabel: "0 GB", kind: "storage", x: 86, y: 50, status: "idle" },
          ],
          edges: [
            { id: "e1", from: "task", to: "ram", label: "In-memory", active: true, variant: "fast", packets: 3 },
            { id: "e2", from: "ram", to: "disk", active: false },
          ],
          metrics: [
            { label: "RAM Used", value: "4.1 / 8 GB", tone: "good" },
            { label: "Disk Spill", value: "0 GB", tone: "good" },
            { label: "Query Time", value: "5.1 s", tone: "good" },
            { label: "Speedup", value: "13x faster", tone: "good" },
          ],
        },
        {
          id: "s4",
          chapter: "edge-case",
          title: "Unbounded Window Functions & Skewed Spill",
          description: "A single-partition window (OVER (ORDER BY ts)) or skewed key forces all rows onto one core, spilling even with 2,000 shuffle partitions.",
          body: [
            "Increasing shuffle partitions only helps when rows can be spread across partitions. If you write ROW_NUMBER() OVER (ORDER BY created_at) without a PARTITION BY clause, the engine must route 100% of rows to 1 task—guaranteeing spill or OOM.",
            "Similarly, if one skewed key holds 32 GB, adding partitions won't split that single key; you must fix the skew (salting) or add a PARTITION BY clause to the window.",
          ],
          callout: {
            kind: "warning",
            title: "ALWAYS PARTITION BY IN WINDOW FUNCTIONS",
            text: "An unpartitioned window OVER (ORDER BY ...) forces a single-task bottleneck regardless of cluster size.",
          },
          nodes: [
            { id: "win", label: "OVER (ORDER BY ts)", sublabel: "No PARTITION BY", kind: "client", x: 18, y: 50, status: "warning" },
            { id: "t1", label: "Single Task", sublabel: "100% of table", kind: "worker", x: 52, y: 50, status: "error", badge: "Spills 100%" },
            { id: "disk", label: "Remote Spill", sublabel: "30x slower", kind: "storage", x: 84, y: 50, status: "error" },
          ],
          edges: [
            { id: "e1", from: "win", to: "t1", label: "1 partition", active: true, variant: "error", packets: 4 },
            { id: "e2", from: "t1", to: "disk", label: "Massive spill", active: true, variant: "error", packets: 4 },
          ],
          metrics: [
            { label: "Active Cores", value: "1 / 64", tone: "bad" },
            { label: "Disk Spill", value: "100% of rows", tone: "bad" },
            { label: "Fix", value: "Add PARTITION BY", tone: "good" },
            { label: "Parallelism", value: "Restored", tone: "good" },
          ],
        },
        {
          id: "s5",
          chapter: "recap",
          title: "Recap: Keeping Execution in RAM",
          description: "Sizing shuffle partitions so per-task working sets fit in RAM eliminated 42 GB of disk spill and sped up the query 13x.",
          body: [
            "Spill is a graceful fallback that trades speed for stability—watching for 'Spill (Memory/Disk)' in Spark UI or 'Bytes spilled' in Snowflake/Trino is one of the fastest ways to find hidden 10x speedups.",
            "Increase shuffle partitions to shrink per-task memory, give executors healthy RAM-to-core ratios (4–8 GB/core), and never leave window functions unpartitioned.",
          ],
          callout: {
            kind: "insight",
            title: "RAM IS KING IN OLAP",
            text: "Zero spill = 40 GB/s RAM speed. Any spill = serialization CPU + disk/network bottlenecks.",
          },
          takeaways: [
            "Monitor 'Disk Spill' (Spark) or 'Bytes spilled to remote storage' (Snowflake/Trino) to catch silent 10x slowdowns.",
            "Increase shuffle partitions (targeting 128–200 MB/partition) to halve per-task hash/sort memory without scaling hardware.",
            "Maintain 4–8 GB of execution memory per CPU core; too many cores per executor starves every task.",
            "Always include a PARTITION BY clause in window functions and fix hot-key skew before tuning memory.",
          ],
          nodes: [
            { id: "part", label: "Sized Partitions", sublabel: "128 MB each", kind: "router", x: 18, y: 50, status: "success" },
            { id: "ram", label: "Execution RAM", sublabel: "51% Used (0 Spill)", kind: "cache", x: 52, y: 50, status: "success" },
            { id: "res", label: "Fast Completion", sublabel: "5.1 s (13x faster)", kind: "analytics", x: 84, y: 50, status: "success", badge: "0 GB Spill" },
          ],
          edges: [
            { id: "e1", from: "part", to: "ram", active: true, variant: "fast", packets: 2 },
            { id: "e2", from: "ram", to: "res", active: true, variant: "fast", packets: 2 },
          ],
          metrics: [
            { label: "Disk Spill", value: "0 GB", tone: "good" },
            { label: "RAM Usage", value: "51%", tone: "good" },
            { label: "Query Time", value: "5.1 s", tone: "good" },
            { label: "Speedup", value: "13x", tone: "good" },
          ],
        },
      ],
    },
  ],
};

import type { Blueprint, Cheatsheet, PracticeQuestion } from "@/types/curriculum";

export const PRACTICE_QUESTIONS: PracticeQuestion[] = [
  {
    id: "pq-1",
    title: "The Small-File Storm",
    moduleTitle: "01. Storage",
    difficulty: "Intermediate",
    durationMin: 3,
    scenario: "Your streaming job writes 50,000 tiny 150 KB Parquet files per day into s3://events/dt=2026-12-13/. Morning BI queries take 6 minutes just in planning.",
    question: "What is the cleanest fix that preserves low-latency ingestion?",
    options: [
      {
        id: "a",
        label: "Switch from Parquet to gzipped CSV",
        detail: "CSV is row-oriented, non-splittable when gzipped, and forces full-table scans.",
        outcome: {
          badge: "WORSE: FULL SCAN",
          metrics: [
            { label: "Bytes Scanned", value: "100% (10x)", tone: "bad" },
            { label: "Parallelism", value: "1 Thread", tone: "bad" },
            { label: "Query Time", value: "14 min", tone: "bad" },
            { label: "CPU", value: "99% Gzip", tone: "bad" },
          ],
          nodes: [
            { id: "csv", label: "events.csv.gz", sublabel: "Non-splittable", kind: "storage", x: 22, y: 50, status: "error", badge: "99% CPU" },
            { id: "bi", label: "Single Reader", sublabel: "Decompressing all cols", kind: "worker", x: 74, y: 50, status: "error", badge: "14 min" },
          ],
          edges: [{ id: "e1", from: "csv", to: "bi", label: "Full row scan", active: true, variant: "error", packets: 5 }],
        },
      },
      { id: "b", label: "Run asynchronous Iceberg/Delta compaction into 256–512 MB files", detail: "Bin-packs small files in the background with atomic snapshot swaps." },
      {
        id: "c",
        label: "Partition further by user_id",
        detail: "Creates millions of tiny 2 KB folders and explodes S3 LIST latency.",
        outcome: {
          badge: "WORSE: 1.4M FOLDERS",
          metrics: [
            { label: "File Count", value: "1,400,000", tone: "bad" },
            { label: "Avg File Size", value: "2 KB", tone: "bad" },
            { label: "Planning Time", value: "Timeout", tone: "bad" },
            { label: "S3 LIST", value: "Throttled", tone: "bad" },
          ],
          nodes: [
            { id: "s3", label: "user_id=*/", sublabel: "1.4M tiny dirs", kind: "storage", x: 25, y: 50, status: "error", badge: "2 KB avg" },
            { id: "bi", label: "Query Planner", sublabel: "Driver OOM!", kind: "analytics", x: 75, y: 50, status: "error" },
          ],
          edges: [{ id: "e1", from: "s3", to: "bi", label: "1.4M LISTs", active: true, variant: "error", packets: 6 }],
        },
      },
      {
        id: "d",
        label: "Disable Parquet footer statistics",
        detail: "Breaks min/max predicate pushdown so every query reads 100% of row groups.",
        outcome: {
          badge: "NO PUSHDOWN",
          metrics: [
            { label: "Row Groups Read", value: "100%", tone: "bad" },
            { label: "Pushdown", value: "Disabled", tone: "bad" },
            { label: "Planning Time", value: "5.5 min", tone: "bad" },
            { label: "I/O Cost", value: "8x Higher", tone: "warn" },
          ],
          nodes: [
            { id: "s3", label: "50k Files", sublabel: "No min/max stats", kind: "storage", x: 25, y: 50, status: "warning" },
            { id: "bi", label: "BI Engine", sublabel: "Reads all bytes", kind: "analytics", x: 75, y: 50, status: "error" },
          ],
          edges: [{ id: "e1", from: "s3", to: "bi", label: "Zero skipping", active: true, variant: "bottleneck", packets: 4 }],
        },
      },
    ],
    correctOptionId: "b",
    explanation: "Streaming writers naturally produce small files. Asynchronous bin-packing compaction merges them into 256–512 MB files and atomically swaps the table snapshot so readers never see partial state.",
    beforeMetrics: [
      { label: "File Count", value: "50,000", tone: "bad" },
      { label: "Avg File Size", value: "150 KB", tone: "bad" },
      { label: "Planning Time", value: "360 s", tone: "bad" },
      { label: "S3 LIST Cost", value: "100x", tone: "warn" },
    ],
    beforeNodes: [
      { id: "k", label: "Kafka Stream", sublabel: "30s flush", kind: "queue", x: 18, y: 50, status: "active" },
      { id: "s3", label: "s3://events/", sublabel: "50k tiny files", kind: "storage", x: 52, y: 50, status: "error", badge: "150 KB avg" },
      { id: "bi", label: "Morning BI", sublabel: "6 min planning!", kind: "analytics", x: 85, y: 50, status: "error", badge: "Timeout Risk" },
    ],
    beforeEdges: [
      { id: "e1", from: "k", to: "s3", label: "Tiny writes", active: true, variant: "bottleneck", packets: 4 },
      { id: "e2", from: "s3", to: "bi", label: "50k GETs", active: true, variant: "error", packets: 5 },
    ],
    afterMetrics: [
      { label: "File Count", value: "18", tone: "good" },
      { label: "Avg File Size", value: "410 MB", tone: "good" },
      { label: "Planning Time", value: "0.4 s", tone: "good" },
      { label: "Speedup", value: "900x", tone: "good" },
    ],
    afterNodes: [
      { id: "s3", label: "Compacted Lake", sublabel: "18 x 410 MB", kind: "storage", x: 22, y: 50, status: "success", badge: "Bin-Packed" },
      { id: "cat", label: "Iceberg Catalog", sublabel: "Atomic snapshot", kind: "database", x: 54, y: 50, status: "success" },
      { id: "bi", label: "Morning BI", sublabel: "0.4s planning", kind: "analytics", x: 85, y: 50, status: "success", badge: "Fast" },
    ],
    afterEdges: [
      { id: "e1", from: "s3", to: "cat", label: "18 files", active: true, variant: "fast", packets: 2 },
      { id: "e2", from: "cat", to: "bi", label: "Sub-second", active: true, variant: "fast", packets: 3 },
    ],
  },
  {
    id: "pq-2",
    title: "The Straggler Task (99% Stuck)",
    moduleTitle: "02. Compute",
    difficulty: "Advanced",
    durationMin: 4,
    scenario: "199 of 200 Spark tasks finish in 10 seconds during a JOIN on customer_id, while 1 task hangs for 22 minutes and throws OutOfMemoryError.",
    question: "What is the root cause and best fix?",
    options: [
      { id: "a", label: "Data skew on a hot key (e.g., NULL/guest); use Salting or AQE skew join", detail: "Spreads the overloaded key across multiple reducers." },
      {
        id: "b",
        label: "Increase driver memory to 64 GB",
        detail: "The OOM is on Executor Task #147, not the Spark Driver.",
        outcome: {
          badge: "STILL OOM ON TASK #147",
          metrics: [
            { label: "Driver RAM", value: "5% Used", tone: "neutral" },
            { label: "Task #147 RAM", value: "100% OOM", tone: "bad" },
            { label: "Cost", value: "+$40/hr", tone: "warn" },
            { label: "Job Status", value: "Failed", tone: "bad" },
          ],
          nodes: [
            { id: "drv", label: "64 GB Driver", sublabel: "Mostly idle", kind: "router", x: 20, y: 30, status: "idle", badge: "5% RAM" },
            { id: "w2", label: "Task #147", sublabel: "80M NULL rows", kind: "worker", x: 72, y: 65, status: "error", badge: "100% OOM" },
          ],
          edges: [{ id: "e1", from: "drv", to: "w2", label: "Still skewed", active: true, variant: "error", packets: 4 }],
        },
      },
      {
        id: "c",
        label: "Switch to CSV format",
        detail: "File format doesn't fix hash-partition skew during shuffles.",
        outcome: {
          badge: "SLOWER + STILL OOM",
          metrics: [
            { label: "Scan Speed", value: "10x Slower", tone: "bad" },
            { label: "Task #147 RAM", value: "100% OOM", tone: "bad" },
            { label: "Max Partition", value: "32 GB", tone: "bad" },
            { label: "Job Status", value: "Failed", tone: "bad" },
          ],
          nodes: [
            { id: "csv", label: "CSV Input", sublabel: "Slow row scan", kind: "storage", x: 20, y: 50, status: "warning" },
            { id: "w2", label: "Task #147", sublabel: "Still gets 80M", kind: "worker", x: 74, y: 50, status: "error", badge: "100% OOM" },
          ],
          edges: [{ id: "e1", from: "csv", to: "w2", label: "80M skewed", active: true, variant: "error", packets: 5 }],
        },
      },
      {
        id: "d",
        label: "Reduce shuffle partitions to 1",
        detail: "Forces ALL 100M rows onto 1 single worker, guaranteeing an immediate OOM.",
        outcome: {
          badge: "TOTAL CLUSTER OOM",
          metrics: [
            { label: "Active Workers", value: "1 / 200", tone: "bad" },
            { label: "Partition Size", value: "100 GB", tone: "bad" },
            { label: "Parallelism", value: "None", tone: "bad" },
            { label: "Job Status", value: "Crashed", tone: "bad" },
          ],
          nodes: [
            { id: "in", label: "All 100M Rows", sublabel: "1 partition", kind: "storage", x: 22, y: 50, status: "error" },
            { id: "w1", label: "Single Worker", sublabel: "199 others idle", kind: "worker", x: 75, y: 50, status: "error", badge: "100% CRASH" },
          ],
          edges: [{ id: "e1", from: "in", to: "w1", label: "100% traffic", active: true, variant: "error", packets: 6 }],
        },
      },
    ],
    correctOptionId: "a",
    explanation: "Hash partitioning sends all rows with the same key (like NULL or a mega-tenant) to one reducer. Salting the key or enabling Spark AQE skew join splits that hot partition across multiple tasks.",
    beforeMetrics: [
      { label: "Tasks Done", value: "199 / 200", tone: "warn" },
      { label: "Task #147 RAM", value: "100% OOM", tone: "bad" },
      { label: "Max Partition", value: "32 GB", tone: "bad" },
      { label: "Job Time", value: "22 min+", tone: "bad" },
    ],
    beforeNodes: [
      { id: "in", label: "100M Events", sublabel: "80% NULL key", kind: "storage", x: 18, y: 50, status: "active" },
      { id: "w1", label: "Tasks 1–199", sublabel: "Done in 10s", kind: "worker", x: 68, y: 26, status: "success", badge: "12% RAM" },
      { id: "w2", label: "Task #147", sublabel: "80M rows!", kind: "worker", x: 68, y: 74, status: "error", badge: "100% OOM" },
    ],
    beforeEdges: [
      { id: "e1", from: "in", to: "w1", label: "20M rows", active: true, variant: "fast", packets: 1 },
      { id: "e2", from: "in", to: "w2", label: "80M skewed", active: true, variant: "error", packets: 5 },
    ],
    afterMetrics: [
      { label: "Tasks Done", value: "200 / 200", tone: "good" },
      { label: "Peak Task RAM", value: "38% OK", tone: "good" },
      { label: "Max Partition", value: "3.2 GB", tone: "good" },
      { label: "Job Time", value: "28 s", tone: "good" },
    ],
    afterNodes: [
      { id: "in", label: "Salted Keys", sublabel: "rand(0..9) split", kind: "router", x: 18, y: 50, status: "active" },
      { id: "w1", label: "Workers 1–10", sublabel: "Balanced 8M ea", kind: "worker", x: 54, y: 50, status: "success", badge: "38% RAM" },
      { id: "out", label: "Final Merge", sublabel: "28s total", kind: "analytics", x: 85, y: 50, status: "success" },
    ],
    afterEdges: [
      { id: "e1", from: "in", to: "w1", label: "Even spread", active: true, variant: "fast", packets: 3 },
      { id: "e2", from: "w1", to: "out", label: "Clean merge", active: true, variant: "fast", packets: 2 },
    ],
  },
  {
    id: "pq-3",
    title: "The 400 GB Join Shuffle",
    moduleTitle: "02. Compute",
    difficulty: "Intermediate",
    durationMin: 3,
    scenario: "You are joining a 400 GB fact_clicks table with an 18 MB dim_campaigns table, and Sort-Merge Join is shuffling 400 GB across the network.",
    question: "Which join strategy minimizes network I/O?",
    options: [
      {
        id: "a",
        label: "Sort-Merge Join",
        detail: "Still shuffles and sorts all 400 GB across the network.",
        outcome: {
          badge: "NO CHANGE: 400 GB SHUFFLE",
          metrics: [
            { label: "Fact Shuffled", value: "400 GB", tone: "bad" },
            { label: "Disk Spill", value: "95 GB", tone: "bad" },
            { label: "Join Time", value: "16 min", tone: "bad" },
            { label: "Network", value: "Saturated", tone: "bad" },
          ],
          nodes: [
            { id: "fact", label: "fact_clicks", sublabel: "400 GB", kind: "storage", x: 20, y: 50, status: "error" },
            { id: "shuf", label: "Sort-Merge", sublabel: "Still shuffling", kind: "router", x: 74, y: 50, status: "error", badge: "95% Net" },
          ],
          edges: [{ id: "e1", from: "fact", to: "shuf", label: "400 GB", active: true, variant: "error", packets: 5 }],
        },
      },
      { id: "b", label: "Broadcast Hash Join", detail: "Replicates the 18 MB dim table to all workers; fact_clicks stays local." },
      {
        id: "c",
        label: "Cross Join",
        detail: "Multiplies 400 GB by every campaign row—exploding into petabytes!",
        outcome: {
          badge: "CARTESIAN EXPLOSION",
          metrics: [
            { label: "Output Rows", value: "1000x!", tone: "bad" },
            { label: "Disk Spill", value: "Out of Disk", tone: "bad" },
            { label: "Join Time", value: "Timeout", tone: "bad" },
            { label: "Correctness", value: "Wrong", tone: "bad" },
          ],
          nodes: [
            { id: "fact", label: "400 GB x Dim", sublabel: "Cartesian", kind: "storage", x: 22, y: 50, status: "error" },
            { id: "w", label: "Workers", sublabel: "Disk 100% Full", kind: "worker", x: 75, y: 50, status: "error", badge: "100% FULL" },
          ],
          edges: [{ id: "e1", from: "fact", to: "w", label: "PB explosion", active: true, variant: "error", packets: 6 }],
        },
      },
      {
        id: "d",
        label: "Nested Loop Join",
        detail: "O(N * M) scans dim_campaigns for every single click row.",
        outcome: {
          badge: "O(N*M) FREEZE",
          metrics: [
            { label: "Complexity", value: "O(N × M)", tone: "bad" },
            { label: "CPU", value: "100% Pegged", tone: "bad" },
            { label: "Join Time", value: "Hours", tone: "bad" },
            { label: "Progress", value: "0.2%", tone: "bad" },
          ],
          nodes: [
            { id: "fact", label: "fact_clicks", sublabel: "Row-by-row", kind: "storage", x: 22, y: 50, status: "warning" },
            { id: "w", label: "Workers", sublabel: "100% CPU loop", kind: "worker", x: 75, y: 50, status: "error", badge: "100% CPU" },
          ],
          edges: [{ id: "e1", from: "fact", to: "w", label: "Nested scan", active: true, variant: "bottleneck", packets: 5 }],
        },
      },
    ],
    correctOptionId: "b",
    explanation: "Broadcasting the 18 MB dimension table to every executor eliminates the 400 GB shuffle completely, turning the join into a local O(1) hash lookup.",
    beforeMetrics: [
      { label: "Fact Shuffled", value: "400 GB", tone: "bad" },
      { label: "Disk Spill", value: "95 GB", tone: "bad" },
      { label: "Network", value: "Saturated", tone: "bad" },
      { label: "Join Time", value: "16 min", tone: "bad" },
    ],
    beforeNodes: [
      { id: "fact", label: "fact_clicks", sublabel: "400 GB", kind: "storage", x: 16, y: 28, status: "error" },
      { id: "dim", label: "dim_campaigns", sublabel: "18 MB", kind: "storage", x: 16, y: 74, status: "idle" },
      { id: "shuf", label: "Sort-Merge", sublabel: "Shuffling 400 GB", kind: "router", x: 54, y: 50, status: "error", badge: "95% Net" },
      { id: "w", label: "Join Workers", sublabel: "Spilling", kind: "worker", x: 85, y: 50, status: "warning" },
    ],
    beforeEdges: [
      { id: "e1", from: "fact", to: "shuf", label: "400 GB", active: true, variant: "error", packets: 5 },
      { id: "e2", from: "dim", to: "shuf", active: true, variant: "normal", packets: 1 },
      { id: "e3", from: "shuf", to: "w", active: true, variant: "bottleneck", packets: 3 },
    ],
    afterMetrics: [
      { label: "Fact Shuffled", value: "0 GB", tone: "good" },
      { label: "Broadcast", value: "18 MB", tone: "good" },
      { label: "Network", value: "5% Load", tone: "good" },
      { label: "Join Time", value: "42 s", tone: "good" },
    ],
    afterNodes: [
      { id: "dim", label: "dim_campaigns", sublabel: "18 MB", kind: "storage", x: 18, y: 28, status: "success" },
      { id: "fact", label: "fact_clicks", sublabel: "400 GB (Local)", kind: "storage", x: 18, y: 74, status: "success" },
      { id: "w", label: "Workers + Hash", sublabel: "O(1) RAM lookup", kind: "worker", x: 72, y: 50, status: "success", badge: "Zero Shuffle" },
    ],
    afterEdges: [
      { id: "e1", from: "dim", to: "w", label: "Broadcast 18MB", active: true, variant: "fast", packets: 2 },
      { id: "e2", from: "fact", to: "w", label: "Local scan", active: true, variant: "fast", packets: 3 },
    ],
  },
  {
    id: "pq-4",
    title: "The 12 Idle Kafka Pods",
    moduleTitle: "03. Streaming",
    difficulty: "Intermediate",
    durationMin: 3,
    scenario: "A Kafka topic has 6 partitions. Consumer lag grows rapidly, so you scale your consumer group from 6 pods to 18 pods—yet lag keeps climbing.",
    question: "What happened to throughput?",
    options: [
      {
        id: "a",
        label: "Throughput triples immediately",
        detail: "In reality, 12 pods sit idle because 6 partitions can only feed 6 consumers.",
        outcome: {
          badge: "12 PODS SIT IDLE",
          metrics: [
            { label: "Partitions", value: "6", tone: "warn" },
            { label: "Idle Pods", value: "12 / 18", tone: "bad" },
            { label: "Consumer Lag", value: "+2.4M", tone: "bad" },
            { label: "Throughput", value: "Unchanged", tone: "bad" },
          ],
          nodes: [
            { id: "k", label: "6 Partitions", sublabel: "Hard cap", kind: "queue", x: 22, y: 50, status: "error" },
            { id: "c1", label: "6 Active Pods", sublabel: "Maxed out", kind: "worker", x: 75, y: 28, status: "warning", badge: "98% Busy" },
            { id: "c2", label: "12 Idle Pods", sublabel: "Zero work", kind: "worker", x: 75, y: 74, status: "idle", badge: "0% Idle" },
          ],
          edges: [
            { id: "e1", from: "k", to: "c1", label: "Max 6", active: true, variant: "error", packets: 4 },
            { id: "e2", from: "k", to: "c2", active: false, variant: "dashed" },
          ],
        },
      },
      { id: "b", label: "Throughput stays the same; 12 pods sit idle", detail: "A partition can only be assigned to 1 consumer in a group." },
      {
        id: "c",
        label: "Kafka auto-splits the topic into 18 partitions",
        detail: "Kafka never auto-splits partitions—you must alter partition count manually.",
        outcome: {
          badge: "STILL 6 PARTITIONS",
          metrics: [
            { label: "Partitions", value: "6 (Static)", tone: "warn" },
            { label: "Idle Pods", value: "12 / 18", tone: "bad" },
            { label: "Consumer Lag", value: "Climbing", tone: "bad" },
            { label: "K8s Bill", value: "3x Cost", tone: "warn" },
          ],
          nodes: [
            { id: "k", label: "6 Partitions", sublabel: "No auto-split", kind: "queue", x: 22, y: 50, status: "warning" },
            { id: "c", label: "18 Pods", sublabel: "12 idle", kind: "worker", x: 75, y: 50, status: "error", badge: "67% Wasted" },
          ],
          edges: [{ id: "e1", from: "k", to: "c", label: "6 active only", active: true, variant: "bottleneck", packets: 3 }],
        },
      },
      {
        id: "d",
        label: "Messages are duplicated 3x",
        detail: "Consumer group rebalancing prevents duplicate partition ownership.",
        outcome: {
          badge: "REBALANCE ONLY",
          metrics: [
            { label: "Duplicates", value: "0", tone: "good" },
            { label: "Idle Pods", value: "12 / 18", tone: "bad" },
            { label: "Consumer Lag", value: "Still Growing", tone: "bad" },
            { label: "Throughput", value: "1x", tone: "warn" },
          ],
          nodes: [
            { id: "k", label: "6 Partitions", sublabel: "1:1 lock", kind: "queue", x: 22, y: 50, status: "warning" },
            { id: "c", label: "6 Active / 12 Idle", sublabel: "No duplicates", kind: "worker", x: 75, y: 50, status: "warning" },
          ],
          edges: [{ id: "e1", from: "k", to: "c", label: "Single group", active: true, variant: "bottleneck", packets: 3 }],
        },
      },
    ],
    correctOptionId: "b",
    explanation: "In Kafka, partition count is the hard upper bound on active consumers within a single consumer group. Scaling pods past 6 leaves 12 pods idle.",
    beforeMetrics: [
      { label: "Partitions", value: "6", tone: "warn" },
      { label: "Idle Pods", value: "12 / 18", tone: "bad" },
      { label: "Consumer Lag", value: "+2.4M", tone: "bad" },
      { label: "Throughput", value: "Stuck", tone: "bad" },
    ],
    beforeNodes: [
      { id: "k", label: "6 Partitions", sublabel: "Lag climbing", kind: "queue", x: 22, y: 50, status: "error", badge: "6 Max" },
      { id: "c1", label: "6 Active Pods", sublabel: "100% CPU", kind: "worker", x: 75, y: 28, status: "warning", badge: "98% Busy" },
      { id: "c2", label: "12 Idle Pods", sublabel: "0 partitions!", kind: "worker", x: 75, y: 74, status: "idle", badge: "0% Idle" },
    ],
    beforeEdges: [
      { id: "e1", from: "k", to: "c1", label: "Max 6", active: true, variant: "error", packets: 4 },
      { id: "e2", from: "k", to: "c2", active: false, variant: "dashed" },
    ],
    afterMetrics: [
      { label: "Partitions", value: "18", tone: "good" },
      { label: "Active Pods", value: "18 / 18", tone: "good" },
      { label: "Consumer Lag", value: "0 msgs", tone: "good" },
      { label: "Throughput", value: "3x Higher", tone: "good" },
    ],
    afterNodes: [
      { id: "k", label: "18 Partitions", sublabel: "Topic scaled", kind: "queue", x: 22, y: 50, status: "success", badge: "18 Parts" },
      { id: "c1", label: "18 Active Pods", sublabel: "1:1 assigned", kind: "worker", x: 75, y: 50, status: "success", badge: "55% Balanced" },
    ],
    afterEdges: [
      { id: "e1", from: "k", to: "c1", label: "18 parallel streams", active: true, variant: "fast", packets: 4 },
    ],
  },
  {
    id: "pq-5",
    title: "The Hammered Postgres Primary",
    moduleTitle: "03. Streaming",
    difficulty: "Beginner",
    durationMin: 3,
    scenario: "Polling production Postgres every 60 seconds with SELECT * WHERE updated_at > ? is spiking OLTP CPU to 92% and missing hard DELETEs.",
    question: "Which ingestion pattern should you switch to?",
    options: [
      {
        id: "a",
        label: "Poll every 10 seconds instead",
        detail: "6x more frequent polling drives Postgres CPU to 100% and takes down checkout!",
        outcome: {
          badge: "OUTAGE: DB 100% CPU",
          metrics: [
            { label: "Prod DB CPU", value: "100%", tone: "bad" },
            { label: "Checkout p99", value: "Timeout", tone: "bad" },
            { label: "Deletes", value: "Still Missed", tone: "bad" },
            { label: "Status", value: "P0 Down", tone: "bad" },
          ],
          nodes: [
            { id: "app", label: "Checkout API", sublabel: "504 Timeouts!", kind: "client", x: 18, y: 26, status: "error" },
            { id: "pg", label: "Prod Postgres", sublabel: "Deadlocked", kind: "database", x: 54, y: 50, status: "error", badge: "100% CPU" },
            { id: "etl", label: "10s Poller", sublabel: "6x query load", kind: "worker", x: 85, y: 74, status: "error" },
          ],
          edges: [
            { id: "e1", from: "app", to: "pg", active: true, variant: "error", packets: 2 },
            { id: "e2", from: "etl", to: "pg", label: "6x flood", active: true, variant: "error", packets: 6 },
          ],
        },
      },
      { id: "b", label: "Log-based CDC (Debezium tailing Postgres WAL → Kafka)", detail: "Sequential WAL read with <2% CPU impact and full delete capture." },
      {
        id: "c",
        label: "pg_dump every hour",
        detail: "Full table dumps every hour lock tables/I/O and give 1-hour stale data.",
        outcome: {
          badge: "I/O SPIKE + 1H STALE",
          metrics: [
            { label: "Sync Latency", value: "60 min", tone: "bad" },
            { label: "Disk I/O", value: "Saturated", tone: "bad" },
            { label: "Network", value: "Full DB/hr", tone: "warn" },
            { label: "Deletes", value: "Batch only", tone: "warn" },
          ],
          nodes: [
            { id: "pg", label: "Prod Postgres", sublabel: "Heavy pg_dump", kind: "database", x: 24, y: 50, status: "warning", badge: "85% I/O" },
            { id: "s3", label: "Hourly Dump", sublabel: "1h stale", kind: "storage", x: 75, y: 50, status: "warning" },
          ],
          edges: [{ id: "e1", from: "pg", to: "s3", label: "Full snapshot", active: true, variant: "bottleneck", packets: 4 }],
        },
      },
      {
        id: "d",
        label: "Dual-write from the app without an outbox",
        detail: "If Kafka succeeds and Postgres rolls back (or vice versa), data drifts permanently.",
        outcome: {
          badge: "DATA DRIFT / GHOST ORDERS",
          metrics: [
            { label: "Consistency", value: "Broken", tone: "bad" },
            { label: "Ghost Events", value: "1.2%", tone: "bad" },
            { label: "Prod DB CPU", value: "22%", tone: "good" },
            { label: "Audit", value: "Fails", tone: "bad" },
          ],
          nodes: [
            { id: "app", label: "Checkout App", sublabel: "Partial fail", kind: "client", x: 18, y: 50, status: "warning" },
            { id: "pg", label: "Postgres", sublabel: "Rolled back", kind: "database", x: 74, y: 28, status: "error" },
            { id: "k", label: "Kafka", sublabel: "Ghost order!", kind: "queue", x: 74, y: 74, status: "error", badge: "Out of Sync" },
          ],
          edges: [
            { id: "e1", from: "app", to: "pg", label: "Rollback", active: true, variant: "error", packets: 2 },
            { id: "e2", from: "app", to: "k", label: "Committed!", active: true, variant: "bottleneck", packets: 2 },
          ],
        },
      },
    ],
    correctOptionId: "b",
    explanation: "Log-based CDC reads Postgres's sequential Write-Ahead Log (WAL) via a replication slot, capturing every insert, update, and delete with minimal OLTP impact.",
    beforeMetrics: [
      { label: "Prod DB CPU", value: "92%", tone: "bad" },
      { label: "Deletes Captured", value: "0%", tone: "bad" },
      { label: "Checkout p99", value: "1,400 ms", tone: "bad" },
      { label: "Sync Latency", value: "60 s", tone: "warn" },
    ],
    beforeNodes: [
      { id: "app", label: "Checkout App", sublabel: "Slowed down", kind: "client", x: 18, y: 26, status: "warning" },
      { id: "pg", label: "Prod Postgres", sublabel: "Index scans", kind: "database", x: 54, y: 50, status: "error", badge: "92% CPU" },
      { id: "etl", label: "JDBC Poller", sublabel: "WHERE updated_at", kind: "worker", x: 85, y: 74, status: "warning" },
    ],
    beforeEdges: [
      { id: "e1", from: "app", to: "pg", active: true, variant: "bottleneck", packets: 2 },
      { id: "e2", from: "etl", to: "pg", label: "Heavy poll", active: true, variant: "error", packets: 4 },
    ],
    afterMetrics: [
      { label: "Prod DB CPU", value: "18%", tone: "good" },
      { label: "Deletes Captured", value: "100%", tone: "good" },
      { label: "Checkout p99", value: "24 ms", tone: "good" },
      { label: "Sync Latency", value: "150 ms", tone: "good" },
    ],
    afterNodes: [
      { id: "pg", label: "Prod Postgres", sublabel: "WAL append", kind: "database", x: 18, y: 50, status: "success", badge: "18% CPU" },
      { id: "deb", label: "Debezium CDC", sublabel: "Tails WAL slot", kind: "worker", x: 52, y: 50, status: "success" },
      { id: "k", label: "Kafka Topic", sublabel: "I/U/D events", kind: "queue", x: 85, y: 50, status: "success" },
    ],
    afterEdges: [
      { id: "e1", from: "pg", to: "deb", label: "WAL stream", active: true, variant: "fast", packets: 3 },
      { id: "e2", from: "deb", to: "k", label: "150 ms", active: true, variant: "fast", packets: 3 },
    ],
  },
  {
    id: "pq-6",
    title: "The Poison Pill Crash Loop",
    moduleTitle: "05. Quality",
    difficulty: "Intermediate",
    durationMin: 3,
    scenario: "One malformed JSON event ('poison pill') arrives in Kafka and crashes your consumer in an infinite restart loop, halting 50k valid events/sec.",
    question: "How do you restore throughput while still catching systemic bugs?",
    options: [
      {
        id: "a",
        label: "Silently drop all failed records with try/except pass",
        detail: "Throughput resumes, but if a bad deploy breaks 40% of events, you silently lose millions of rows!",
        outcome: {
          badge: "SILENT DATA LOSS",
          metrics: [
            { label: "Throughput", value: "50k / s", tone: "good" },
            { label: "Dropped Rows", value: "Silent Loss!", tone: "bad" },
            { label: "Alerting", value: "None", tone: "bad" },
            { label: "Revenue Audit", value: "Wrong", tone: "bad" },
          ],
          nodes: [
            { id: "k", label: "Kafka Topic", sublabel: "Bad + Good", kind: "queue", x: 18, y: 50, status: "active" },
            { id: "con", label: "try/except pass", sublabel: "Silently drops", kind: "worker", x: 52, y: 50, status: "warning", badge: "No Alerts" },
            { id: "dw", label: "Warehouse", sublabel: "Missing data!", kind: "database", x: 85, y: 50, status: "error" },
          ],
          edges: [
            { id: "e1", from: "k", to: "con", active: true, variant: "normal", packets: 3 },
            { id: "e2", from: "con", to: "dw", label: "Incomplete", active: true, variant: "bottleneck", packets: 2 },
          ],
        },
      },
      { id: "b", label: "Route bad records to a Dead Letter Queue (DLQ) + Circuit Breaker if error rate > 5%", detail: "Isolates single poison pills while halting on systemic bugs." },
      {
        id: "c",
        label: "Delete the Kafka topic and recreate it",
        detail: "Wipes out all queued valid events and causes permanent data loss.",
        outcome: {
          badge: "DATA WIPED",
          metrics: [
            { label: "Events Lost", value: "100% Queue", tone: "bad" },
            { label: "Consumer Lag", value: "0 (Wiped)", tone: "bad" },
            { label: "Recovery", value: "Impossible", tone: "bad" },
            { label: "SLA", value: "Violated", tone: "bad" },
          ],
          nodes: [
            { id: "k", label: "Recreated Topic", sublabel: "History wiped", kind: "queue", x: 25, y: 50, status: "error", badge: "Data Lost" },
            { id: "dw", label: "Warehouse", sublabel: "Missing gap", kind: "database", x: 75, y: 50, status: "error" },
          ],
          edges: [{ id: "e1", from: "k", to: "dw", label: "Empty", active: false, variant: "dashed" }],
        },
      },
      {
        id: "d",
        label: "Increase container RAM to 128 GB",
        detail: "Malformed JSON throws a syntax exception regardless of how much RAM you give it.",
        outcome: {
          badge: "STILL CRASHING",
          metrics: [
            { label: "RAM Used", value: "1% / 128 GB", tone: "neutral" },
            { label: "Throughput", value: "0 msg/s", tone: "bad" },
            { label: "Restarts", value: "43", tone: "bad" },
            { label: "Cost", value: "8x Higher", tone: "warn" },
          ],
          nodes: [
            { id: "k", label: "Kafka Topic", sublabel: "Msg #901", kind: "queue", x: 22, y: 50, status: "error" },
            { id: "con", label: "128 GB Pod", sublabel: "JSONDecodeError!", kind: "worker", x: 75, y: 50, status: "error", badge: "CrashLoop" },
          ],
          edges: [{ id: "e1", from: "k", to: "con", label: "Still crashes", active: true, variant: "error", packets: 4 }],
        },
      },
    ],
    correctOptionId: "b",
    explanation: "A DLQ isolates individual malformed messages so valid traffic flows, while a Circuit Breaker trips if error rates spike above a threshold (indicating a broken deploy or upstream schema break).",
    beforeMetrics: [
      { label: "Throughput", value: "0 msg/s", tone: "bad" },
      { label: "Restarts", value: "42", tone: "bad" },
      { label: "Consumer Lag", value: "+3M / min", tone: "bad" },
      { label: "Isolation", value: "None", tone: "bad" },
    ],
    beforeNodes: [
      { id: "k", label: "Kafka Topic", sublabel: "Msg #901 bad", kind: "queue", x: 18, y: 50, status: "error", badge: "Poison Pill" },
      { id: "con", label: "Consumer", sublabel: "CrashLoop", kind: "worker", x: 54, y: 50, status: "error" },
      { id: "dw", label: "Warehouse", sublabel: "Starved", kind: "database", x: 85, y: 50, status: "idle" },
    ],
    beforeEdges: [
      { id: "e1", from: "k", to: "con", label: "Retry #901", active: true, variant: "error", packets: 4 },
      { id: "e2", from: "con", to: "dw", active: false },
    ],
    afterMetrics: [
      { label: "Throughput", value: "49,999 / s", tone: "good" },
      { label: "DLQ Isolated", value: "1 msg", tone: "warn" },
      { label: "Consumer Lag", value: "0", tone: "good" },
      { label: "Breaker", value: "Closed (<5%)", tone: "good" },
    ],
    afterNodes: [
      { id: "k", label: "Kafka Topic", sublabel: "50k msg/s", kind: "queue", x: 18, y: 50, status: "active" },
      { id: "con", label: "Validator + CB", sublabel: "0.01% error", kind: "worker", x: 52, y: 50, status: "success" },
      { id: "dw", label: "Warehouse", sublabel: "49,999/s", kind: "database", x: 85, y: 28, status: "success" },
      { id: "dlq", label: "DLQ Topic", sublabel: "#901 isolated", kind: "alert", x: 85, y: 74, status: "warning" },
    ],
    afterEdges: [
      { id: "e1", from: "k", to: "con", active: true, variant: "fast", packets: 3 },
      { id: "e2", from: "con", to: "dw", label: "Valid", active: true, variant: "fast", packets: 3 },
      { id: "e3", from: "con", to: "dlq", label: "Bad msg", active: true, variant: "bottleneck", packets: 1 },
    ],
  },
];

export const BLUEPRINTS: Blueprint[] = [
  {
    id: "bp-realtime-ride",
    title: "Real-Time Ride & Delivery Event Pipeline",
    subtitle: "Sub-5s surge pricing + ML lakehouse from 200k GPS pings/sec",
    scale: "200k events/sec · ~17B rows/day",
    latencyTarget: "< 5s Hot Path · 5m Lakehouse",
    stack: ["Protobuf", "Kafka (64 partitions)", "Apache Flink", "Redis", "Apache Iceberg", "S3"],
    flow: [
      "Driver Apps → API Gateway (Protobuf)",
      "Kafka partitioned by H3 geo-cell",
      "Hot Path: Flink 30s sliding window → Redis surge cache",
      "Cold Path: Iceberg Sink → S3 + hourly compaction",
    ],
    tradeoffs: [
      { decision: "Key Kafka by H3 geo-cell instead of driver_id", why: "Co-locates nearby drivers in the same Flink task for spatial supply/demand windows." },
      { decision: "Serve surge multipliers from Redis, not Iceberg", why: "App checkout needs <5ms lookups; analytical stores cannot serve 50k QPS point reads." },
    ],
    relatedLessonSlug: "realtime-ride-delivery-pipeline",
  },
  {
    id: "bp-ecommerce-lakehouse",
    title: "E-Commerce Medallion Lakehouse",
    subtitle: "Unifying OLTP CDC, clickstream, and billing into governed BI marts",
    scale: "50 TB total · 200M events/day",
    latencyTarget: "15-min freshness",
    stack: ["Postgres WAL", "Debezium", "Kafka", "Apache Iceberg", "dbt", "Trino / Snowflake"],
    flow: [
      "Postgres CDC + Clickstream + Stripe → Bronze Iceberg (immutable)",
      "dbt incremental deduplication + SCD Type 2 → Silver Star Schema",
      "dbt quality tests (not_null, unique, relationships)",
      "Pre-joined Gold OBT marts → BI Dashboards",
    ],
    tradeoffs: [
      { decision: "Star Schema in Silver, OBT in Gold", why: "Star Schema keeps business logic DRY; Gold OBT eliminates runtime JOINs for fast BI." },
      { decision: "Log-based CDC instead of JDBC polling", why: "Captures hard DELETEs and keeps production Postgres CPU <2%." },
    ],
    relatedLessonSlug: "ecommerce-lakehouse",
  },
  {
    id: "bp-migration",
    title: "Zero-Downtime Warehouse Migration",
    subtitle: "Moving 80 TB and 400 dbt models with 0 minutes of BI downtime",
    scale: "80 TB · 400 dbt models · 200 dashboards",
    latencyTarget: "0s Cutover Downtime",
    stack: ["Dual-Write Ingest", "dbt", "Data-Diff Parity", "Connection Alias / Views"],
    flow: [
      "Phase 1: Dual-write ingestion to Legacy + New Warehouse",
      "Phase 2: Backfill 80 TB historical partitions",
      "Phase 3: Run 7-day automated row-count & hash parity diffs",
      "Phase 4: Flip BI connection alias (10s rollback ready)",
    ],
    tradeoffs: [
      { decision: "7-day shadow parity before cutover", why: "Catches subtle timezone, rounding, and NULL-handling differences before users see them." },
      { decision: "Keep Legacy warm for 14 days post-cutover", why: "Makes emergency rollback a 10-second alias flip instead of a multi-day restore." },
    ],
    relatedLessonSlug: "zero-downtime-migration",
  },
  {
    id: "bp-finops",
    title: "FinOps Warehouse Cost Optimization",
    subtitle: "Cutting cloud warehouse compute bills by 60%+ without hurting SLAs",
    scale: "$52k/mo → $19.5k/mo (-62%)",
    latencyTarget: "2.1x faster median query",
    stack: ["Auto-Suspend (60s)", "dbt Incremental MERGE", "Clustering Keys", "Query Timeouts"],
    flow: [
      "Audit query_history for top 10% expensive scans & idle clusters",
      "Enable 60s auto-suspend + separate BI vs. ETL warehouses",
      "Convert top full-refresh models to incremental + 3-day lookback",
      "Add clustering keys on high-filter columns (dt, tenant_id)",
    ],
    tradeoffs: [
      { decision: "Separate BI and ETL virtual warehouses", why: "Prevents heavy nightly ETL from queuing interactive analyst dashboards." },
      { decision: "60s auto-suspend with warm result cache", why: "Eliminates 70% idle burn while metadata/result caches stay intact." },
    ],
    relatedLessonSlug: "finops-cutting-warehouse-costs",
  },
];

export const CHEATSHEETS: Cheatsheet[] = [
  {
    id: "cs-formats",
    title: "Storage & File Formats",
    category: "Storage",
    summary: "Quick comparison of row vs. columnar vs. lakehouse table formats.",
    columns: ["Format", "Orientation", "Predicate Pushdown", "ACID / Time Travel", "Best For"],
    rows: [
      ["CSV / JSON", "Row-major", "None (full scan)", "No", "Human inspection, tiny payloads"],
      ["Avro", "Row-major (binary)", "Minimal", "No", "Kafka event streaming & schemas"],
      ["Parquet", "Columnar", "Min/Max + Bloom", "No (file-level only)", "Analytics & lakehouse data files"],
      ["Iceberg / Delta", "Columnar (Parquet)", "Partition + File + RowGroup", "Yes (Snapshots)", "Production data lakes & warehouses"],
    ],
    formulas: [
      { label: "Target Parquet File Size", value: "256 MB – 512 MB (avoids small-file LIST overhead)" },
      { label: "Target Row Group Size", value: "128 MB (sweet spot for S3 Range GETs)" },
    ],
  },
  {
    id: "cs-joins",
    title: "Distributed Join Strategies",
    category: "Compute",
    summary: "How Spark & Trino choose between Broadcast, Shuffle Hash, and Sort-Merge.",
    columns: ["Strategy", "Network Shuffle", "Memory Requirement", "When to Use"],
    rows: [
      ["Broadcast Hash Join", "Small table only", "Small table must fit in Worker RAM", "Fact (TB) ⋈ Dim (< 100 MB)"],
      ["Shuffle Hash Join", "Both tables", "1 partition of build side in RAM", "Medium ⋈ Medium (unsorted)"],
      ["Sort-Merge Join", "Both tables + Sort", "Low (can spill to disk)", "Large (TB) ⋈ Large (TB)"],
    ],
    formulas: [
      { label: "Spark Broadcast Threshold", value: "spark.sql.autoBroadcastJoinThreshold = 10MB (often tuned to 50–100MB)" },
      { label: "Skew Rule of Thumb", value: "If max_partition > 3x median_partition → Enable AQE or Salt keys" },
    ],
  },
  {
    id: "cs-oltp-olap",
    title: "OLTP vs. OLAP vs. Streaming",
    category: "Architecture",
    summary: "Choosing the right engine for the workload.",
    columns: ["System Type", "Examples", "Access Pattern", "Latency", "Concurrency"],
    rows: [
      ["OLTP", "Postgres, MySQL", "Point reads/writes by PK", "1–10 ms", "10,000+ QPS"],
      ["OLAP", "Snowflake, ClickHouse, DuckDB", "Columnar scans & GROUP BY", "0.2–10 s", "10–500 QPS"],
      ["Stream", "Kafka + Flink", "Continuous stateful windows", "10–500 ms", "Millions msg/s"],
    ],
  },
  {
    id: "cs-napkin",
    title: "Data Engineering Napkin Math",
    category: "Interviews",
    summary: "Numbers worth memorizing for architecture interviews and capacity planning.",
    columns: ["Metric", "Typical Value", "Implication"],
    rows: [
      ["S3 Standard Storage", "~$23 / TB / month", "Storage is cheap; scans & compute dominate bills"],
      ["S3 GET / LIST Request", "~20–50 ms overhead", "10,000 tiny files = minutes wasted just opening files"],
      ["Parquet + Zstd Compression", "5x – 10x smaller than CSV", "1 TB raw JSON ≈ 120–200 GB Parquet"],
      ["1 GB/s Network NIC", "~8 Gbps", "Shuffling 100 GB takes ≥ 100s on a single link"],
    ],
    formulas: [
      { label: "Daily Volume", value: "events/sec × 86,400 × avg_bytes = daily raw bytes" },
      { label: "Kafka Partitions", value: "target_throughput / single_partition_throughput (usually 10–30 MB/s)" },
    ],
  },
];

import type { Module } from "@/types/curriculum";

export const module03Ingestion: Module = {
  id: "ingestion-streaming",
  number: "03",
  title: "Ingestion & Streaming",
  subtitle: "From Postgres WAL to Kafka partitions, watermarks, and exactly-once delivery.",
  accentColor: "#0284c7",
  lessons: [
    {
      slug: "batch-microbatch-streaming",
      moduleId: "ingestion-streaming",
      number: 11,
      title: "Batch vs. Micro-Batch vs. Streaming",
      durationMin: 7,
      difficulty: "Beginner",
      scenario: "Product wants fraud alerts in under 2 seconds, while Finance only needs daily revenue at 6 AM. Should everything be streaming?",
      youWillLearn: [
        "Latency vs. cost & operational complexity across Batch, Micro-Batch, and True Streaming",
        "Why sub-second streaming requires continuous stateful compute",
        "How to match ingestion SLA to business value",
      ],
      steps: [
        {
          id: "s1",
          title: "Hourly / Daily Batch",
          description: "Compute spins up on a schedule, processes a bounded slice of files, writes output, and shuts down.",
          keyIdea: "Batch has the lowest compute cost and simplest recovery (just re-run).",
          nodes: [
            { id: "src", label: "App Logs", sublabel: "Accumulates 1 hr", kind: "storage", x: 18, y: 50, status: "idle" },
            { id: "job", label: "Scheduled Job", sublabel: "Runs 5 min / hr", kind: "worker", x: 52, y: 50, status: "success", badge: "$0.20/hr" },
            { id: "dw", label: "Warehouse", sublabel: "Updated hourly", kind: "database", x: 84, y: 50, status: "success" },
          ],
          edges: [
            { id: "e1", from: "src", to: "job", label: "Bounded read", active: true, variant: "normal", packets: 2 },
            { id: "e2", from: "job", to: "dw", label: "Bulk load", active: true, variant: "fast", packets: 2 },
          ],
          metrics: [
            { label: "Data Freshness", value: "1 hr – 24 hr", tone: "warn" },
            { label: "Compute Cost", value: "Lowest ($)", tone: "good" },
            { label: "Ops Complexity", value: "Low", tone: "good" },
            { label: "Throughput", value: "Very High", tone: "good" },
          ],
        },
        {
          id: "s2",
          title: "Micro-Batch (Spark Structured Streaming)",
          description: "Every 10–30 seconds, the engine polls Kafka for new offsets and runs a mini-batch.",
          keyIdea: "Great sweet spot: near-real-time freshness with batch-like throughput.",
          nodes: [
            { id: "k", label: "Kafka Topic", sublabel: "Continuous events", kind: "queue", x: 18, y: 50, status: "active" },
            { id: "job", label: "Micro-Batch", sublabel: "Trigger every 15s", kind: "worker", x: 52, y: 50, status: "active", badge: "15s tick" },
            { id: "dw", label: "Lakehouse", sublabel: "Fresh every 15s", kind: "database", x: 84, y: 50, status: "success" },
          ],
          edges: [
            { id: "e1", from: "k", to: "job", label: "15s slice", active: true, variant: "normal", packets: 3 },
            { id: "e2", from: "job", to: "dw", label: "Append", active: true, variant: "normal", packets: 2 },
          ],
          metrics: [
            { label: "Data Freshness", value: "5–30 sec", tone: "good" },
            { label: "Compute Cost", value: "Medium ($$)", tone: "neutral" },
            { label: "Ops Complexity", value: "Medium", tone: "neutral" },
            { label: "Small Files", value: "Needs Compaction", tone: "warn" },
          ],
        },
        {
          id: "s3",
          title: "Continuous Streaming (Flink)",
          description: "Events are processed record-by-record as they arrive, keeping state in local RocksDB/RAM for millisecond fraud alerts.",
          keyIdea: "Use true streaming only when sub-second latency directly drives value.",
          nodes: [
            { id: "k", label: "Kafka Event", sublabel: "Per-record", kind: "queue", x: 18, y: 50, status: "active" },
            { id: "fl", label: "Flink Operator", sublabel: "Stateful RAM", kind: "worker", x: 52, y: 50, status: "success", badge: "20 ms SLA" },
            { id: "al", label: "Fraud Alert", sublabel: "Instant block", kind: "alert", x: 84, y: 50, status: "success" },
          ],
          edges: [
            { id: "e1", from: "k", to: "fl", label: "Event stream", active: true, variant: "fast", packets: 4 },
            { id: "e2", from: "fl", to: "al", label: "< 50 ms", active: true, variant: "fast", packets: 4 },
          ],
          metrics: [
            { label: "Data Freshness", value: "10–100 ms", tone: "good" },
            { label: "Compute Cost", value: "24/7 Cluster ($$$)", tone: "warn" },
            { label: "Ops Complexity", value: "High", tone: "warn" },
            { label: "Best For", value: "Fraud / Pricing", tone: "good" },
          ],
        },
      ],
    },
    {
      slug: "change-data-capture",
      moduleId: "ingestion-streaming",
      number: 12,
      title: "Change Data Capture (WAL → Debezium → Kafka)",
      durationMin: 9,
      difficulty: "Intermediate",
      scenario: "Running SELECT * FROM orders WHERE updated_at > ? every 5 minutes is hammering production Postgres CPU and missing hard deletes.",
      youWillLearn: [
        "Why polling production OLTP tables hurts app latency and misses DELETEs",
        "How log-based CDC tails the database Write-Ahead Log (WAL) with near-zero impact",
        "How Debezium emits before/after row envelopes into Kafka",
      ],
      steps: [
        {
          id: "s1",
          title: "Anti-Pattern: JDBC Polling",
          description: "The ETL job queries Postgres every 5 minutes. It misses rows that were deleted between polls and competes with checkout traffic.",
          keyIdea: "Polling adds read load to OLTP and cannot capture DELETEs.",
          nodes: [
            { id: "app", label: "Checkout App", sublabel: "Slowed down", kind: "client", x: 16, y: 26, status: "warning" },
            { id: "pg", label: "Prod Postgres", sublabel: "CPU 92%", kind: "database", x: 52, y: 50, status: "error", badge: "Contention" },
            { id: "etl", label: "JDBC Poller", sublabel: "SELECT WHERE updated_at", kind: "worker", x: 84, y: 74, status: "warning" },
          ],
          edges: [
            { id: "e1", from: "app", to: "pg", active: true, variant: "bottleneck", packets: 2 },
            { id: "e2", from: "etl", to: "pg", label: "Heavy scan", active: true, variant: "error", packets: 3 },
          ],
          metrics: [
            { label: "Prod DB CPU", value: "92%", tone: "bad" },
            { label: "Deletes Captured", value: "0% (Missed)", tone: "bad" },
            { label: "Sync Latency", value: "5 min", tone: "warn" },
            { label: "Schema Changes", value: "Breaks Poller", tone: "bad" },
          ],
        },
        {
          id: "s2",
          title: "Log-Based CDC via WAL",
          description: "Postgres already writes every INSERT/UPDATE/DELETE sequentially to its Write-Ahead Log (WAL). Debezium reads the WAL stream passively.",
          keyIdea: "Reading the WAL is sequential I/O — zero SQL queries on prod tables.",
          nodes: [
            { id: "pg", label: "Prod Postgres", sublabel: "Normal OLTP", kind: "database", x: 16, y: 35, status: "success" },
            { id: "wal", label: "WAL Stream", sublabel: "Append-only log", kind: "storage", x: 16, y: 75, status: "active" },
            { id: "deb", label: "Debezium", sublabel: "Reads WAL slot", kind: "worker", x: 52, y: 55, status: "active", badge: "< 2% CPU" },
            { id: "k", label: "Kafka Topic", sublabel: "db.public.orders", kind: "queue", x: 86, y: 55, status: "success" },
          ],
          edges: [
            { id: "e1", from: "pg", to: "wal", label: "Commits", active: true, variant: "fast", packets: 2 },
            { id: "e2", from: "wal", to: "deb", label: "Replication slot", active: true, variant: "normal", packets: 3 },
            { id: "e3", from: "deb", to: "k", label: "before/after JSON", active: true, variant: "fast", packets: 3 },
          ],
          metrics: [
            { label: "Prod DB Impact", value: "< 2% CPU", tone: "good" },
            { label: "Deletes Captured", value: "100% (op: 'd')", tone: "good" },
            { label: "Sync Latency", value: "150 ms", tone: "good" },
            { label: "Ordering", value: "LSN Guaranteed", tone: "good" },
          ],
        },
      ],
    },
    {
      slug: "partitions-and-consumer-lag",
      moduleId: "ingestion-streaming",
      number: 13,
      title: "Partitions & Consumer Lag",
      durationMin: 8,
      difficulty: "Intermediate",
      scenario: "Kafka traffic spikes 3x during a flash sale. You scale consumers from 4 to 12 pods, yet 8 of the new pods sit completely idle!",
      youWillLearn: [
        "Why Kafka partition count is the hard ceiling on consumer group parallelism",
        "How partition keys (e.g., order_id) preserve ordering per entity",
        "How to monitor consumer lag and avoid hot partitions",
      ],
      steps: [
        {
          id: "s1",
          title: "4 Partitions, 4 Consumers (1:1)",
          description: "Each partition in a topic is assigned to at most one consumer inside a consumer group to guarantee message order.",
          keyIdea: "Max active consumers in a group = number of partitions.",
          nodes: [
            { id: "p0", label: "Partition 0–1", sublabel: "Balanced", kind: "queue", x: 24, y: 30, status: "active" },
            { id: "p2", label: "Partition 2–3", sublabel: "Balanced", kind: "queue", x: 24, y: 70, status: "active" },
            { id: "c1", label: "Consumer 1–2", sublabel: "Active", kind: "worker", x: 74, y: 30, status: "success" },
            { id: "c2", label: "Consumer 3–4", sublabel: "Active", kind: "worker", x: 74, y: 70, status: "success" },
          ],
          edges: [
            { id: "e1", from: "p0", to: "c1", active: true, variant: "fast", packets: 2 },
            { id: "e2", from: "p2", to: "c2", active: true, variant: "fast", packets: 2 },
          ],
          metrics: [
            { label: "Partitions", value: "4", tone: "neutral" },
            { label: "Active Consumers", value: "4 / 4", tone: "good" },
            { label: "Consumer Lag", value: "120 msgs", tone: "good" },
            { label: "Throughput", value: "40k msg/s", tone: "good" },
          ],
        },
        {
          id: "s2",
          title: "Scaling Pods Past Partition Count Fails",
          description: "You add 8 more consumer pods (12 total), but with only 4 partitions, 8 pods sit idle doing nothing while lag keeps climbing.",
          keyIdea: "You cannot scale a consumer group beyond its partition count.",
          nodes: [
            { id: "p0", label: "4 Partitions", sublabel: "Lagging 2.4M", kind: "queue", x: 24, y: 50, status: "error", badge: "Lag +2.4M" },
            { id: "c1", label: "4 Active Pods", sublabel: "Maxed out", kind: "worker", x: 74, y: 28, status: "warning" },
            { id: "c2", label: "8 Idle Pods", sublabel: "0 partitions!", kind: "worker", x: 74, y: 74, status: "idle", badge: "Wasted" },
          ],
          edges: [
            { id: "e1", from: "p0", to: "c1", label: "4x bottleneck", active: true, variant: "error", packets: 5 },
            { id: "e2", from: "p0", to: "c2", active: false, variant: "dashed" },
          ],
          metrics: [
            { label: "Partitions", value: "4", tone: "warn" },
            { label: "Idle Consumers", value: "8 / 12", tone: "bad" },
            { label: "Consumer Lag", value: "2.4M msgs", tone: "bad" },
            { label: "Lag Trend", value: "Growing", tone: "bad" },
          ],
        },
        {
          id: "s3",
          title: "12 Partitions + 12 Consumers",
          description: "With 12 partitions, all 12 consumer pods read in parallel, draining the backlog.",
          keyIdea: "Size partitions upfront for peak expected parallelism (e.g., 12–32).",
          nodes: [
            { id: "p0", label: "Partitions 0–5", sublabel: "Draining", kind: "queue", x: 24, y: 30, status: "success" },
            { id: "p1", label: "Partitions 6–11", sublabel: "Draining", kind: "queue", x: 24, y: 70, status: "success" },
            { id: "c1", label: "Consumers 1–6", sublabel: "100% utilized", kind: "worker", x: 74, y: 30, status: "success" },
            { id: "c2", label: "Consumers 7–12", sublabel: "100% utilized", kind: "worker", x: 74, y: 70, status: "success" },
          ],
          edges: [
            { id: "e1", from: "p0", to: "c1", active: true, variant: "fast", packets: 3 },
            { id: "e2", from: "p1", to: "c2", active: true, variant: "fast", packets: 3 },
          ],
          metrics: [
            { label: "Partitions", value: "12", tone: "good" },
            { label: "Active Consumers", value: "12 / 12", tone: "good" },
            { label: "Consumer Lag", value: "0 msgs", tone: "good" },
            { label: "Throughput", value: "120k msg/s", tone: "good" },
          ],
        },
      ],
    },
    {
      slug: "watermarks-late-data",
      moduleId: "ingestion-streaming",
      number: 14,
      title: "Watermarks & Late-Arriving Data",
      durationMin: 9,
      difficulty: "Advanced",
      scenario: "A mobile user rides through a subway tunnel at 10:03 AM and regains signal at 10:12 AM. Which tumbling window should count their purchase?",
      youWillLearn: [
        "Event Time (when it happened) vs. Processing Time (when server saw it)",
        "How a Watermark (max_event_time - allowed_lateness) decides when to close a window",
        "How side-outputs route extremely late events without corrupting closed aggregates",
      ],
      steps: [
        {
          id: "s1",
          title: "Event Time vs. Processing Time",
          description: "An event occurred at 10:03 (Event Time) while offline, but arrives at Kafka at 10:12 (Processing Time).",
          keyIdea: "Always window by Event Time for accurate business metrics.",
          nodes: [
            { id: "mob", label: "Mobile App", sublabel: "Event: 10:03", kind: "client", x: 16, y: 50, status: "warning", badge: "Offline 9m" },
            { id: "k", label: "Kafka Broker", sublabel: "Arrived: 10:12", kind: "queue", x: 52, y: 50, status: "active" },
            { id: "win", label: "10:00–10:05 Window", sublabel: "Already 10:12!", kind: "analytics", x: 84, y: 50, status: "warning" },
          ],
          edges: [
            { id: "e1", from: "mob", to: "k", label: "9 min late", active: true, variant: "bottleneck", packets: 2 },
            { id: "e2", from: "k", to: "win", active: true, variant: "normal", packets: 2 },
          ],
          metrics: [
            { label: "Event Time", value: "10:03:00", tone: "neutral" },
            { label: "Processing Time", value: "10:12:00", tone: "warn" },
            { label: "Lateness", value: "9 min", tone: "warn" },
            { label: "Window State", value: "Needs Watermark", tone: "neutral" },
          ],
        },
        {
          id: "s2",
          title: "Watermark Holds Window Open (5m Grace)",
          description: "With a 5-minute watermark, the 10:00–10:05 window closes when watermark reaches 10:05 (at ~10:10 processing time).",
          keyIdea: "Watermark = 'I believe no more events older than T will arrive.'",
          nodes: [
            { id: "wm", label: "Watermark: 10:07", sublabel: "10:12 - 5m grace", kind: "router", x: 20, y: 50, status: "active" },
            { id: "w1", label: "10:00–10:05", sublabel: "CLOSED at 10:10", kind: "database", x: 56, y: 30, status: "idle", badge: "Closed" },
            { id: "side", label: "Late Side-Output", sublabel: "Reconcile table", kind: "storage", x: 56, y: 74, status: "success", badge: "Captured" },
          ],
          edges: [
            { id: "e1", from: "wm", to: "w1", active: false, variant: "dashed" },
            { id: "e2", from: "wm", to: "side", label: "Too late (9m > 5m)", active: true, variant: "normal", packets: 2 },
          ],
          metrics: [
            { label: "Allowed Lateness", value: "5 min", tone: "neutral" },
            { label: "Main Window", value: "Closed Cleanly", tone: "good" },
            { label: "Late Event", value: "Saved to Side-Output", tone: "good" },
            { label: "Data Loss", value: "0%", tone: "good" },
          ],
        },
      ],
    },
    {
      slug: "idempotency-exactly-once",
      moduleId: "ingestion-streaming",
      number: 15,
      title: "Idempotency & Exactly-Once Semantics",
      durationMin: 8,
      difficulty: "Advanced",
      scenario: "A network blip causes a consumer to crash after writing to the database but before committing its Kafka offset. When it restarts, it processes the same payment twice!",
      youWillLearn: [
        "Why distributed systems default to At-Least-Once delivery",
        "How deterministic idempotency keys + MERGE/UPSERT prevent duplicate rows",
        "How transactional outbox & Kafka transactions achieve end-to-end exactly-once",
      ],
      steps: [
        {
          id: "s1",
          title: "Crash Before Offset Commit (Duplicate!)",
          description: "Consumer inserts $50 payment, then crashes before committing offset 402. Restarting replays offset 402 → $100 charged!",
          keyIdea: "At-least-once delivery without idempotency creates duplicate records.",
          nodes: [
            { id: "k", label: "Kafka Offset 402", sublabel: "Uncommitted", kind: "queue", x: 18, y: 50, status: "warning" },
            { id: "con", label: "Consumer", sublabel: "Crashed & Restarted", kind: "worker", x: 52, y: 50, status: "error", badge: "Replay!" },
            { id: "db", label: "Payments Table", sublabel: "INSERT twice", kind: "database", x: 84, y: 50, status: "error", badge: "2x Rows!" },
          ],
          edges: [
            { id: "e1", from: "k", to: "con", label: "Re-read #402", active: true, variant: "error", packets: 3 },
            { id: "e2", from: "con", to: "db", label: "Duplicate INSERT", active: true, variant: "error", packets: 3 },
          ],
          metrics: [
            { label: "Delivery", value: "At-Least-Once", tone: "warn" },
            { label: "Rows Written", value: "2 (Duplicate)", tone: "bad" },
            { label: "Total Amount", value: "$100 (Wrong)", tone: "bad" },
            { label: "Idempotent", value: "No", tone: "bad" },
          ],
        },
        {
          id: "s2",
          title: "Idempotency Key + MERGE (Upsert)",
          description: "Every event carries a deterministic event_id. The sink runs MERGE ON target.event_id = source.event_id — replaying offset 402 is a safe no-op.",
          keyIdea: "f(f(x)) = f(x). At-least-once + idempotent sink = Effectively Exactly-Once.",
          nodes: [
            { id: "k", label: "Kafka Offset 402", sublabel: "event_id: pay_991", kind: "queue", x: 18, y: 50, status: "active" },
            { id: "con", label: "Consumer", sublabel: "Replays #402", kind: "worker", x: 52, y: 50, status: "success" },
            { id: "db", label: "Payments Table", sublabel: "MERGE / ON CONFLICT", kind: "database", x: 84, y: 50, status: "success", badge: "1 Row Only" },
          ],
          edges: [
            { id: "e1", from: "k", to: "con", label: "event_id: pay_991", active: true, variant: "fast", packets: 2 },
            { id: "e2", from: "con", to: "db", label: "Idempotent MERGE", active: true, variant: "fast", packets: 2 },
          ],
          metrics: [
            { label: "Semantics", value: "Exactly-Once Effect", tone: "good" },
            { label: "Rows Written", value: "1", tone: "good" },
            { label: "Total Amount", value: "$50 (Exact)", tone: "good" },
            { label: "Recovery", value: "Safe Retry", tone: "good" },
          ],
        },
      ],
    },
  ],
};


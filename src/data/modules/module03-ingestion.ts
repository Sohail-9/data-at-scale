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
      deepDive: {
        overview:
          "At scale, ingestion architecture is an economic decision between data freshness, compute utilization, and operational surface area. Batch engines amortize startup overhead across millions of rows and shut down when idle, whereas true streaming engines like Apache Flink hold stateful operators in memory/RocksDB 24/7 to hit sub-100 ms SLAs.",
        productionCode: {
          title: "Spark Structured Streaming — Micro-Batch vs. Trigger.AvailableNow",
          language: "python",
          code: `query = (
    spark.readStream.format("kafka")
    .option("kafka.bootstrap.servers", "broker-1:9092,broker-2:9092")
    .option("subscribe", "orders.events.v1")
    .option("maxOffsetsPerTrigger", 500_000)
    .load()
    .writeStream
    .format("delta")
    .option("checkpointLocation", "s3://lakehouse-checkpoints/orders/")
    # Use processingTime="15 seconds" for near-RT, or availableNow=True for scheduled batch
    .trigger(processingTime="15 seconds")
    .toTable("bronze.orders_events")
)`,
        },
        tradeoffs: [
          {
            option: "Micro-Batch (Spark Structured Streaming)",
            pros: "Unified batch/streaming API, high throughput per core, easy backfills using Trigger.AvailableNow.",
            cons: "5–30s minimum latency floor; frequent triggers create thousands of tiny Parquet files requiring background compaction.",
          },
          {
            option: "Continuous Streaming (Apache Flink)",
            pros: "10–100 ms end-to-end latency, fine-grained event-time timers, native RocksDB incremental checkpointing.",
            cons: "24/7 cluster cost even during off-peak hours; requires dedicated on-call for state size, backpressure, and savepoint upgrades.",
          },
        ],
        pitfalls: [
          "Running 24/7 Flink clusters for dashboards that stakeholders only check once every morning at 9 AM.",
          "Setting a 5-second micro-batch trigger directly to S3/Iceberg without auto-compaction, exploding metadata lists to 17,280 files/day.",
          "Building a dual-codebase Lambda architecture (Spark batch + Flink streaming) where business logic silently diverges between paths.",
        ],
      },
      steps: [
        {
          id: "s1",
          title: "Hourly / Daily Batch",
          chapter: "walkthrough",
          description: "Compute spins up on a schedule, processes a bounded slice of files, writes output, and shuts down.",
          keyIdea: "Batch has the lowest compute cost and simplest recovery (just re-run).",
          body: [
            "In scheduled batch ingestion, an orchestrator (Airflow, Dagster) launches ephemeral compute every hour or day to read a bounded partition—such as 50 GB of yesterday's JSON logs—and bulk-loads it into the warehouse as large, well-compressed 256 MB Parquet files.",
            "Because the cluster terminates immediately after the 5-minute run, you pay only for active compute (~8% of the hour). Recovery is trivial: fix the bug and re-run the idempotent partition backfill.",
          ],
          callout: {
            kind: "math",
            title: "Compute Utilization Math",
            text: "A 10-node batch job running 5 min/hr consumes 2.0 node-hours/day. Keeping an equivalent streaming cluster warm 24/7 consumes 240 node-hours/day—a 120x cost difference if latency isn't monetized.",
          },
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
          chapter: "walkthrough",
          description: "Every 10–30 seconds, the engine polls Kafka for new offsets and runs a mini-batch.",
          keyIdea: "Great sweet spot: near-real-time freshness with batch-like throughput.",
          body: [
            "Micro-batch engines treat a continuous Kafka stream as a sequence of tiny, bounded tables. Every 15 seconds, the driver records the start and end offsets across all partitions, dispatches tasks to executors, and atomically commits the resulting files to the checkpoint log.",
            "This model gives operations teams 15-second freshness for inventory and logistics dashboards while retaining Spark's vectorized execution and straightforward fault recovery.",
          ],
          callout: {
            kind: "warning",
            title: "Small-File Tax",
            text: "Writing 1 file per partition every 15 seconds across 16 partitions generates 92,160 small files per day. Always pair micro-batch sinks with asynchronous OPTIMIZE/compaction jobs.",
          },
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
          chapter: "walkthrough",
          description: "Events are processed record-by-record as they arrive, keeping state in local RocksDB/RAM for millisecond fraud alerts.",
          keyIdea: "Use true streaming only when sub-second latency directly drives value.",
          body: [
            "In true record-at-a-time streaming, long-lived Flink operators stay resident in memory, pushing each deserialized event immediately through stateful joins, velocity counters, and CEP rules without waiting for a global batch barrier.",
            "To survive node crashes without losing rolling 10-minute fraud counters, Flink asynchronously snapshots local RocksDB state to S3 every 60 seconds using Chandy-Lamport checkpoint barriers.",
          ],
          callout: {
            kind: "insight",
            title: "When Streaming Pays for Itself",
            text: "Sub-second latency is justified when an automated system acts on the output immediately—fraud blocking, dynamic surge pricing, or real-time ad bidding—not when a human reads a chart.",
          },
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
        {
          id: "s4",
          title: "Edge Case: Reprocessing 90 Days of History",
          chapter: "edge-case",
          description: "A bug in your fraud feature calculation requires replaying 90 days of historical Kafka/S3 events without overwhelming downstream sinks.",
          keyIdea: "Design streaming jobs with a Kappa-style bounded backfill mode so one codebase handles both live and historical replays.",
          body: [
            "If you replay 90 days (e.g., 8 billion events) through a live 20 ms streaming topology, historical events mix with live traffic, triggering false fraud alerts and saturating RocksDB state I/O.",
            "Production teams isolate backfills by reading archived Parquet from S3 using the exact same transformation code in bounded/batch mode (e.g., Spark `availableNow=True` or Flink Hybrid Source) while suppressing real-time alert sinks.",
          ],
          callout: {
            kind: "warning",
            title: "Never Replay Into Live Alerting Sinks",
            text: "Always gate external side-effects (webhooks, emails, card blocks) on `event_age < SLA` or route backfill runs to a shadow topic/table.",
          },
          nodes: [
            { id: "arch", label: "S3 Archive", sublabel: "90d Parquet", kind: "storage", x: 18, y: 50, status: "active" },
            { id: "job", label: "Same Transform", sublabel: "Bounded mode", kind: "worker", x: 52, y: 50, status: "warning", badge: "8B rows" },
            { id: "tbl", label: "Shadow Table", sublabel: "Alerts muted", kind: "database", x: 84, y: 50, status: "success" },
          ],
          edges: [
            { id: "e1", from: "arch", to: "job", label: "Parallel scan", active: true, variant: "fast", packets: 4 },
            { id: "e2", from: "job", to: "tbl", label: "Bulk backfill", active: true, variant: "normal", packets: 3 },
          ],
          metrics: [
            { label: "Live Alert Impact", value: "0 False Alerts", tone: "good" },
            { label: "Backfill Speed", value: "10x Faster", tone: "good" },
            { label: "Codebase", value: "Single (Kappa)", tone: "good" },
            { label: "State Pressure", value: "Isolated", tone: "good" },
          ],
        },
        {
          id: "s5",
          title: "Recap: Match SLA to Business Value",
          chapter: "recap",
          description: "Use a tiered ingestion strategy: Flink for sub-second automated decisions, micro-batch for operational dashboards, and batch for finance.",
          keyIdea: "The best architecture is the simplest one that meets the true latency SLA.",
          body: [
            "You rarely need one engine for the entire company. Fraud detection justifies 24/7 Flink clusters because catching a stolen card in 50 ms saves real dollars; daily revenue reconciliation belongs on scheduled batch because 6 AM accuracy matters more than 6 PM speed.",
            "Start with batch or 30-second micro-batch by default, and graduate individual pipelines to continuous streaming only when sub-second latency unlocks measurable product or revenue value.",
          ],
          callout: {
            kind: "insight",
            title: "Rule of Thumb",
            text: "Every order-of-magnitude reduction in latency (1 hr → 15 s → 50 ms) roughly doubles operational complexity and halves batch compression efficiency.",
          },
          takeaways: [
            "Default to hourly/daily batch for finance, ML training, and executive reporting.",
            "Use micro-batch (10–30s) for operational dashboards, paired with table compaction.",
            "Reserve continuous streaming (Flink) for sub-second automated actions like fraud or dynamic pricing.",
            "Keep one transformation codebase that supports both live streams and bounded S3 backfills.",
          ],
          nodes: [
            { id: "b", label: "Batch (1h–24h)", sublabel: "Finance & ML", kind: "storage", x: 20, y: 24, status: "success" },
            { id: "mb", label: "Micro-Batch (15s)", sublabel: "Ops Dashboards", kind: "worker", x: 20, y: 76, status: "success" },
            { id: "st", label: "Streaming (50ms)", sublabel: "Fraud & Pricing", kind: "alert", x: 54, y: 50, status: "success" },
            { id: "biz", label: "Right-Sized SLA", sublabel: "Optimal $/Value", kind: "analytics", x: 86, y: 50, status: "success" },
          ],
          edges: [
            { id: "e1", from: "b", to: "biz", active: true, variant: "normal", packets: 2 },
            { id: "e2", from: "mb", to: "biz", active: true, variant: "normal", packets: 2 },
            { id: "e3", from: "st", to: "biz", active: true, variant: "fast", packets: 3 },
          ],
          metrics: [
            { label: "Cost Efficiency", value: "Optimal", tone: "good" },
            { label: "Fraud SLA", value: "< 100 ms", tone: "good" },
            { label: "Finance SLA", value: "6:00 AM Exact", tone: "good" },
            { label: "Ops Burden", value: "Minimal", tone: "good" },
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
      deepDive: {
        overview:
          "Log-based CDC decouples analytical ingestion from OLTP query execution by tapping into the database's native replication protocol (Postgres pgoutput, MySQL binlog). Instead of executing expensive index/table scans every few minutes, Debezium registers as a logical replication consumer and streams every committed row mutation in exact LSN order.",
        productionCode: {
          title: "Debezium PostgreSQL Connector Config (pgoutput + Heartbeat)",
          language: "json",
          code: `{
  "name": "pg-orders-cdc-v1",
  "config": {
    "connector.class": "io.debezium.connector.postgresql.PostgresConnector",
    "database.hostname": "prod-orders-ro.internal",
    "database.dbname": "orders_prod",
    "plugin.name": "pgoutput",
    "slot.name": "debezium_orders_slot",
    "publication.name": "dbz_orders_pub",
    "table.include.list": "public.orders,public.order_items",
    "tombstones.on.delete": "true",
    "heartbeat.interval.ms": "10000",
    "heartbeat.action.query": "INSERT INTO public.debezium_heartbeat (id, ts) VALUES (1, now()) ON CONFLICT (id) DO UPDATE SET ts = EXCLUDED.ts;",
    "decimal.handling.mode": "double"
  }
}`,
        },
        tradeoffs: [
          {
            option: "Log-Based CDC (Debezium + WAL)",
            pros: "< 2% OLTP CPU overhead, captures 100% of hard DELETEs, sub-second latency, preserves exact commit ordering (LSN).",
            cons: "Requires replication slot management, WAL disk monitoring, and Schema Registry for DDL changes.",
          },
          {
            option: "Query-Based Polling (JDBC updated_at)",
            pros: "Zero database configuration; works on any SQL database without replication privileges.",
            cons: "Misses hard DELETEs and intermediate updates; causes read contention and requires an indexed updated_at column.",
          },
        ],
        pitfalls: [
          "Leaving an orphaned replication slot when a Debezium connector is paused—Postgres retains all WAL segments indefinitely until the primary disk hits 100% and crashes.",
          "Running the initial multi-terabyte snapshot directly against the primary writer instead of a read replica or using incremental chunked snapshots.",
          "Forgetting `heartbeat.interval.ms` on low-traffic tables: Postgres cannot advance the slot's LSN if the replicated table has no writes, pinning WAL files from high-traffic unrelated tables.",
        ],
      },
      steps: [
        {
          id: "s1",
          title: "Anti-Pattern: JDBC Polling",
          chapter: "problem",
          description: "The ETL job queries Postgres every 5 minutes. It misses rows that were deleted between polls and competes with checkout traffic.",
          keyIdea: "Polling adds read load to OLTP and cannot capture DELETEs.",
          body: [
            "Every 5 minutes, the ingestion worker executes `SELECT * FROM orders WHERE updated_at >= '2026-12-13 10:00:00'`. As the `orders` table grows to 400M rows, even an indexed range scan pulls cold pages into Postgres's shared_buffers, evicting hot checkout pages.",
            "Worse, if a user cancels an order and the app executes `DELETE FROM orders WHERE id = 991`, that row vanishes before the next poll—leaving phantom orders in your warehouse forever.",
          ],
          callout: {
            kind: "warning",
            title: "Silent Data Corruption",
            text: "JDBC polling also misses intermediate state transitions: if an order goes `pending → paid → refunded` within 2 minutes, a 5-minute poll only sees `refunded` and loses the `paid` event.",
          },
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
          chapter: "walkthrough",
          description: "Postgres already writes every INSERT/UPDATE/DELETE sequentially to its Write-Ahead Log (WAL). Debezium reads the WAL stream passively.",
          keyIdea: "Reading the WAL is sequential I/O — zero SQL queries on prod tables.",
          body: [
            "Every OLTP database already writes every committed mutation sequentially to its Write-Ahead Log for crash recovery. With `wal_level = logical`, Debezium attaches to a Postgres replication slot using `pgoutput` and decodes committed transactions in exact Log Sequence Number (LSN) order.",
            "Each row change is emitted to Kafka as a structured envelope containing `before`, `after`, `op` (`c`, `u`, `d`, `r`), and `ts_ms`, capturing 100% of inserts, updates, and hard deletes within ~150 ms.",
          ],
          callout: {
            kind: "code",
            title: "Debezium Delete Envelope",
            text: "Hard deletes emit both a `before` payload with `op: \"d\"` and a null-value Kafka tombstone for log compaction.",
            code: `{ "before": { "id": 991, "status": "paid" }, "after": null, "op": "d", "source": { "lsn": 48291044 } }`,
          },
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
        {
          id: "s3",
          title: "Edge Case: Stalled Replication Slot Fills WAL Disk",
          chapter: "edge-case",
          description: "If Debezium crashes or a low-traffic table never advances its LSN, Postgres refuses to recycle old WAL segments until disk hits 100%.",
          keyIdea: "Always bound WAL retention with max_slot_wal_keep_size and enable Debezium heartbeats.",
          body: [
            "A Postgres replication slot is a promise from the primary database: 'I will not delete any WAL segment until the consumer confirms it has flushed that LSN.' If Debezium goes down for 48 hours on a busy cluster writing 50 GB/hr of WAL, Postgres retains 2.4 TB of WAL and crashes when the volume fills.",
            "Even when Debezium is healthy, if it only subscribes to a low-traffic `config` table, Postgres won't advance the slot's LSN while high-traffic tables churn WAL. Configuring `heartbeat.interval.ms` and `max_slot_wal_keep_size` prevents both outages.",
          ],
          callout: {
            kind: "warning",
            title: "Production Guardrail",
            text: "Set `max_slot_wal_keep_size = '50GB'` in Postgres and alert when `pg_wal_lsn_diff(pg_current_wal_lsn(), confirmed_flush_lsn) > 10GB`.",
          },
          nodes: [
            { id: "pg", label: "Prod Postgres", sublabel: "pg_wal 98% FULL!", kind: "database", x: 18, y: 50, status: "error", badge: "Disk Alert" },
            { id: "slot", label: "Pinned WAL Slot", sublabel: "LSN stuck 48h", kind: "storage", x: 52, y: 50, status: "error" },
            { id: "deb", label: "Debezium Down", sublabel: "No ACK sent", kind: "worker", x: 84, y: 50, status: "idle" },
          ],
          edges: [
            { id: "e1", from: "pg", to: "slot", label: "Retains 2.4 TB", active: true, variant: "error", packets: 4 },
            { id: "e2", from: "slot", to: "deb", active: false, variant: "dashed" },
          ],
          metrics: [
            { label: "WAL Disk Usage", value: "98% (Critical)", tone: "bad" },
            { label: "Slot Lag", value: "48 hours", tone: "bad" },
            { label: "Fix", value: "max_slot_wal_keep_size", tone: "good" },
            { label: "Prevention", value: "Heartbeat Table", tone: "good" },
          ],
        },
        {
          id: "s4",
          title: "Recap: Production CDC Architecture",
          chapter: "recap",
          description: "Streamline OLTP-to-Lakehouse replication using logical WAL slots, Schema Registry, and guarded slot retention.",
          keyIdea: "CDC turns every database mutation into an immutable event stream without touching OLTP query capacity.",
          body: [
            "Replacing 5-minute JDBC polls with Debezium + Kafka drops OLTP CPU overhead from >90% to under 2%, captures hard deletes via `op: 'd'`, and delivers sub-second freshness.",
            "Pair every connector with a Schema Registry (Avro/Protobuf) so upstream `ALTER TABLE` statements evolve schemas safely instead of crashing downstream warehouse loaders.",
          ],
          callout: {
            kind: "insight",
            title: "Downstream Merge Pattern",
            text: "Land raw Debezium envelopes into a Bronze append log, then compact into Silver tables using `QUALIFY ROW_NUMBER() OVER (PARTITION BY id ORDER BY lsn DESC) = 1`.",
          },
          takeaways: [
            "Never poll high-throughput OLTP tables with `SELECT ... WHERE updated_at > ?`.",
            "Use log-based CDC (Debezium + pgoutput/binlog) to capture inserts, updates, and hard deletes in LSN order.",
            "Configure `heartbeat.interval.ms` and `max_slot_wal_keep_size` so a stalled consumer never fills prod disk.",
            "Use `REPLICA IDENTITY FULL` only on tables where downstream consumers truly need all `before` column values on updates/deletes.",
          ],
          nodes: [
            { id: "pg", label: "Prod Postgres", sublabel: "< 2% CPU", kind: "database", x: 16, y: 50, status: "success" },
            { id: "deb", label: "Debezium + Heartbeat", sublabel: "LSN tracked", kind: "worker", x: 50, y: 50, status: "success" },
            { id: "k", label: "Kafka + Registry", sublabel: "Orders CDC", kind: "queue", x: 84, y: 50, status: "success" },
          ],
          edges: [
            { id: "e1", from: "pg", to: "deb", label: "WAL pgoutput", active: true, variant: "fast", packets: 3 },
            { id: "e2", from: "deb", to: "k", label: "Avro + LSN", active: true, variant: "fast", packets: 3 },
          ],
          metrics: [
            { label: "OLTP Overhead", value: "< 2% CPU", tone: "good" },
            { label: "Deletes", value: "100% Captured", tone: "good" },
            { label: "WAL Safety", value: "Bounded + Heartbeat", tone: "good" },
            { label: "Latency", value: "~150 ms", tone: "good" },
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
      deepDive: {
        overview:
          "A Kafka topic's partition count is its unit of parallelism and ordering. Within a single consumer group, Kafka guarantees that each partition is read by at most one consumer instance at any time so message order is preserved—meaning scaling consumers past the partition count leaves extra pods completely idle.",
        productionCode: {
          title: "Kafka Topic & Consumer Group Parallelism Config",
          language: "properties",
          code: `# Topic configuration (sized for peak flash-sale parallelism)
num.partitions=24
replication.factor=3
min.insync.replicas=2

# Consumer configuration (prevents stop-the-world rebalancing & poll timeouts)
partition.assignment.strategy=org.apache.kafka.clients.consumer.CooperativeStickyAssignor
max.poll.records=500
max.poll.interval.ms=300000
session.timeout.ms=45000`,
        },
        tradeoffs: [
          {
            option: "High Partition Count (e.g., 24–48 upfront)",
            pros: "Allows seamless horizontal scaling of consumer pods during 3x–10x traffic spikes without downtime.",
            cons: "Increases broker open file handles, end-to-end replication latency slightly, and produces smaller files in S3 sink connectors.",
          },
          {
            option: "Low Partition Count (e.g., 4–6)",
            pros: "Lower broker memory/ZK/KRaft metadata overhead and larger batch sizes per partition.",
            cons: "Hard ceiling on consumer parallelism; adding partitions later breaks Murmur2 key hashing for existing keys.",
          },
        ],
        pitfalls: [
          "Increasing a topic's partition count in-place while stateful consumers rely on `hash(order_id) % N`—new events for an existing order will land on a different partition and process out of order.",
          "Using `tenant_id` as the partition key when one enterprise whale generates 60% of all events, creating a single hot partition while 11 other partitions sit near idle.",
          "Exceeding `max.poll.interval.ms` during a slow downstream DB write, causing Kafka to kick the consumer out of the group and trigger a rebalance storm.",
        ],
      },
      steps: [
        {
          id: "s1",
          title: "4 Partitions, 4 Consumers (1:1)",
          chapter: "walkthrough",
          description: "Each partition in a topic is assigned to at most one consumer inside a consumer group to guarantee message order.",
          keyIdea: "Max active consumers in a group = number of partitions.",
          body: [
            "Kafka guarantees strict FIFO ordering only within a single partition. To preserve that ordering during consumption, the consumer group coordinator assigns each partition exclusively to one consumer thread/pod at a time.",
            "With 4 partitions and 4 consumer pods, each pod owns 1 partition, processing 10k msg/s each for 40k msg/s total throughput with minimal consumer lag (~120 messages).",
          ],
          callout: {
            kind: "math",
            title: "Parallelism Ceiling Formula",
            text: "Max Active Consumers = min(Consumer Pods, Topic Partitions). Ordering is scoped per partition key: `partition = murmur2(key) % num_partitions`.",
          },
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
          chapter: "problem",
          description: "You add 8 more consumer pods (12 total), but with only 4 partitions, 8 pods sit idle doing nothing while lag keeps climbing.",
          keyIdea: "You cannot scale a consumer group beyond its partition count.",
          body: [
            "During a flash sale, producer throughput jumps to 120k msg/s, but your 4 consumers max out at 40k msg/s combined. Your Kubernetes HPA dutifully scales the deployment from 4 pods to 12 pods.",
            "Because Kafka cannot split a single partition across two consumers in the same group without breaking ordering, 8 of the 12 pods receive zero partition assignments and sit completely idle while lag climbs past 2.4M messages.",
          ],
          callout: {
            kind: "warning",
            title: "Kubernetes HPA Trap",
            text: "Never autoscale Kafka consumers on CPU alone above `num_partitions`. Scaling past partition count wastes compute and triggers needless group rebalances.",
          },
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
          chapter: "walkthrough",
          description: "With 12 partitions, all 12 consumer pods read in parallel, draining the backlog.",
          keyIdea: "Size partitions upfront for peak expected parallelism (e.g., 12–32).",
          body: [
            "When the topic is provisioned with 12 (or 24) partitions upfront, each of the 12 consumer pods claims 1 partition (or 2 each), unlocking 120k msg/s of aggregate consumption.",
            "During normal off-peak hours, 3 pods can comfortably handle 4 partitions each; during flash sales, HPA scales cleanly from 3 → 6 → 12 pods with zero idle workers.",
          ],
          callout: {
            kind: "insight",
            title: "Divisible Partition Counts",
            text: "Choose partition counts with many divisors (12, 24, 36, 48) so consumer pod counts (e.g., 2, 3, 4, 6, 8, 12) divide partitions evenly without skew.",
          },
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
        {
          id: "s4",
          title: "Edge Case: Hot Partition Key Skew",
          chapter: "edge-case",
          description: "You have 24 partitions, yet Partition 7 alone has 1.8M lag because one enterprise whale tenant shares a single partition key.",
          keyIdea: "Even with 24 partitions, a skewed key collapses throughput to 1 consumer.",
          body: [
            "If you partition by `tenant_id` and Acme Corp generates 65% of all platform traffic, every Acme event hashes to Partition 7. Eleven consumer pods finish their partitions in milliseconds while Consumer 7 drowns.",
            "Fix hot keys by choosing a finer-grained key (`order_id` instead of `tenant_id`) or salting the key (`tenant_id + '_' + (hash(event_id) % 4)`) when strict per-tenant global ordering isn't required.",
          ],
          callout: {
            kind: "warning",
            title: "Never Use Null or Constant Keys for High-Volume Streams",
            text: "In older Kafka clients with sticky partitioners, a `null` key can stick to one broker/partition for an entire batch. Always inspect per-partition lag, not just topic-wide lag.",
          },
          nodes: [
            { id: "p7", label: "Partition 7 (Whale)", sublabel: "65% of traffic", kind: "queue", x: 24, y: 28, status: "error", badge: "1.8M Lag" },
            { id: "p_rest", label: "Partitions 0–23", sublabel: "Balanced 35%", kind: "queue", x: 24, y: 74, status: "success" },
            { id: "c7", label: "Consumer 7", sublabel: "CPU 100%", kind: "worker", x: 74, y: 28, status: "error" },
            { id: "c_rest", label: "Consumers 1–23", sublabel: "CPU 12%", kind: "worker", x: 74, y: 74, status: "idle" },
          ],
          edges: [
            { id: "e1", from: "p7", to: "c7", label: "Hot key skew", active: true, variant: "error", packets: 5 },
            { id: "e2", from: "p_rest", to: "c_rest", active: true, variant: "normal", packets: 1 },
          ],
          metrics: [
            { label: "Partition 7 Lag", value: "1.8M msgs", tone: "bad" },
            { label: "Other 23 Parts", value: "0 lag", tone: "good" },
            { label: "Fix", value: "Salted / Entity Key", tone: "good" },
            { label: "Ordering Scope", value: "Per Order ID", tone: "neutral" },
          ],
        },
        {
          id: "s5",
          title: "Recap: Partition & Lag Playbook",
          chapter: "recap",
          description: "Size partitions for peak parallelism, pick high-cardinality keys, and monitor per-partition lag.",
          keyIdea: "Partitions cap parallelism; partition keys govern skew.",
          body: [
            "Size topic partitions based on `(peak target throughput) / (single consumer throughput)` with a 2x buffer, using highly divisible counts like 12, 24, or 48.",
            "Monitor both consumer lag time (seconds behind head) and per-partition skew, and use `CooperativeStickyAssignor` so scaling pods doesn't pause the entire group.",
          ],
          callout: {
            kind: "insight",
            title: "Lag in Seconds > Lag in Messages",
            text: "100,000 messages of lag means 100 seconds behind at 1k msg/s, but only 1 second behind at 100k msg/s. Alert on estimated time-to-drain.",
          },
          takeaways: [
            "Max active consumers in a consumer group equals the topic's partition count.",
            "Size partitions upfront for peak traffic; adding partitions later changes `hash(key) % N`.",
            "Choose high-cardinality partition keys (`order_id`, `user_id`) to prevent hot partitions.",
            "Use `CooperativeStickyAssignor` to avoid stop-the-world rebalances during autoscaling.",
          ],
          nodes: [
            { id: "key", label: "High-Card Key", sublabel: "order_id / salted", kind: "router", x: 18, y: 50, status: "success" },
            { id: "parts", label: "24 Partitions", sublabel: "Evenly balanced", kind: "queue", x: 52, y: 50, status: "success" },
            { id: "pods", label: "Autoscale Pods", sublabel: "3 → 12 → 24", kind: "worker", x: 84, y: 50, status: "success" },
          ],
          edges: [
            { id: "e1", from: "key", to: "parts", label: "Uniform hash", active: true, variant: "fast", packets: 3 },
            { id: "e2", from: "parts", to: "pods", label: "0 lag", active: true, variant: "fast", packets: 3 },
          ],
          metrics: [
            { label: "Skew", value: "< 5%", tone: "good" },
            { label: "Max Scale", value: "24x Pods", tone: "good" },
            { label: "Rebalance Pause", value: "Incremental", tone: "good" },
            { label: "Lag SLA", value: "< 2 sec", tone: "good" },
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
      deepDive: {
        overview:
          "Distributed streams arrive out of order due to mobile offline queues, network retries, and Kafka partition skew. Stream engines like Apache Flink track progress using Event-Time Watermarks (`max_seen_event_time - out_of_orderness_bound`) so windows close deterministically without waiting forever for stragglers.",
        productionCode: {
          title: "Flink SQL — Event-Time Watermark & 5-Minute Tumbling Window",
          language: "sql",
          code: `CREATE TABLE orders_stream (
  order_id STRING,
  amount_cents BIGINT,
  event_ts TIMESTAMP(3),
  -- Allow up to 5 minutes of out-of-order / offline delay
  WATERMARK FOR event_ts AS event_ts - INTERVAL '5' MINUTE
) WITH (
  'connector' = 'kafka',
  'topic' = 'orders.events.v1',
  'scan.startup.mode' = 'latest-offset'
);

SELECT
  window_start,
  window_end,
  COUNT(*) AS order_count,
  SUM(amount_cents) / 100.0 AS revenue_usd
FROM TABLE(
  TUMBLE(TABLE orders_stream, DESCRIPTOR(event_ts), INTERVAL '5' MINUTES)
)
GROUP BY window_start, window_end;`,
        },
        tradeoffs: [
          {
            option: "Short Watermark Grace (e.g., 30 seconds)",
            pros: "Low end-to-end window emission latency and tiny RocksDB state footprint.",
            cons: "Drops or side-outputs any mobile/retry event delayed by > 30 seconds.",
          },
          {
            option: "Long Watermark Grace (e.g., 15 minutes) + Side-Output",
            pros: "Captures 99.9% of out-of-order events directly in the primary window and preserves ultra-late events for reconciliation.",
            cons: "Delays final window emission by 15 minutes and keeps 3x more open windows in state memory.",
          },
        ],
        pitfalls: [
          "Leaving a single Kafka partition idle (0 events): Flink computes the operator's watermark as `min(partition_watermarks)`, so one quiet partition freezes all windows globally unless `withIdleness()` is configured.",
          "Trusting untrusted client clocks: a mobile phone with a clock set to year 2030 will jump `max_event_time` forward by years and instantly close/drop every real user's window.",
          "Dropping late events silently instead of routing them to a side-output reconciliation table, causing Finance totals to drift from raw logs.",
        ],
      },
      steps: [
        {
          id: "s1",
          title: "Event Time vs. Processing Time",
          chapter: "problem",
          description: "An event occurred at 10:03 (Event Time) while offline, but arrives at Kafka at 10:12 (Processing Time).",
          keyIdea: "Always window by Event Time for accurate business metrics.",
          body: [
            "If you aggregate by Processing Time (when the Flink worker reads the Kafka message), a 9-minute subway outage shifts 10:03 AM purchases into the 10:10–10:15 AM bucket—creating fake revenue spikes whenever cellular towers reconnect.",
            "Using Event Time assigns the purchase to its true 10:00–10:05 AM window. However, because the engine cannot wait forever for every possible offline phone, it needs a heuristic to know when 10:05 AM is 'done.'",
          ],
          callout: {
            kind: "insight",
            title: "Three Clocks in Streaming",
            text: "1) Event Time (on device), 2) Ingestion Time (Kafka broker append), 3) Processing Time (Flink operator). Business metrics belong on Event Time; operational SLAs belong on Processing Time.",
          },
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
          chapter: "walkthrough",
          description: "With a 5-minute watermark, the 10:00–10:05 window closes when watermark reaches 10:05 (at ~10:10 processing time).",
          keyIdea: "Watermark = 'I believe no more events older than T will arrive.'",
          body: [
            "A bounded-out-of-orderness watermark advances as `max_event_time - 5 minutes`. When live traffic reaches `10:10`, the watermark hits `10:05`, triggering the `10:00–10:05` window to emit its aggregate and purge its state.",
            "When the subway rider reconnects at `10:12` (watermark is now `10:07`), their `10:03` event is 2 minutes behind the watermark. Instead of silently dropping it or corrupting the already-emitted window, Flink routes it to a Late Side-Output.",
          ],
          callout: {
            kind: "math",
            title: "Watermark Trigger Condition",
            text: "Window `[10:00, 10:05)` fires when `Watermark >= 10:05`. With `Watermark = max_ts - 5m`, that happens as soon as any event with `ts >= 10:10` arrives.",
          },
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
        {
          id: "s3",
          title: "Edge Case: Idle Partition Freezes All Windows",
          chapter: "edge-case",
          description: "Partition 3 receives zero events overnight, stalling the global watermark at 02:00 AM while Partitions 0–2 buffer hours of unemitted windows.",
          keyIdea: "Configure source idle timeouts (withIdleness) so quiet partitions don't stall global watermarks.",
          body: [
            "Because downstream window operators take the minimum watermark across all upstream Kafka partitions, a single idle partition whose last event was at `02:00` pins the entire job's watermark at `02:00`.",
            "Meanwhile, Partitions 0–2 keep ingesting millions of events into RocksDB windows that never close or purge, eventually causing an OutOfMemoryError or disk full crash. Setting `withIdleness(Duration.ofMinutes(1))` marks quiet partitions idle so the global watermark advances.",
          ],
          callout: {
            kind: "warning",
            title: "Clock-Skew Defense",
            text: "Clamp incoming `event_ts` against `processing_ts + 60s` at ingestion so a misconfigured client device from the future cannot jump the global watermark ahead.",
          },
          nodes: [
            { id: "p0", label: "Partitions 0–2", sublabel: "WM: 06:00 AM", kind: "queue", x: 18, y: 28, status: "active" },
            { id: "p3", label: "Partition 3 (Idle)", sublabel: "WM stuck: 02:00", kind: "queue", x: 18, y: 74, status: "error", badge: "0 events" },
            { id: "op", label: "Flink Window Op", sublabel: "min(06:00, 02:00)", kind: "worker", x: 56, y: 50, status: "error", badge: "State OOM!" },
            { id: "fix", label: "withIdleness(1m)", sublabel: "Ignores P3", kind: "router", x: 86, y: 50, status: "success" },
          ],
          edges: [
            { id: "e1", from: "p0", to: "op", active: true, variant: "normal", packets: 3 },
            { id: "e2", from: "p3", to: "op", label: "Stalls min()", active: true, variant: "error", packets: 2 },
            { id: "e3", from: "op", to: "fix", label: "Unblocked", active: true, variant: "fast", packets: 2 },
          ],
          metrics: [
            { label: "Global WM (Broken)", value: "02:00 AM", tone: "bad" },
            { label: "RocksDB State", value: "Growing Unbounded", tone: "bad" },
            { label: "With Idleness", value: "06:00 AM", tone: "good" },
            { label: "State Purge", value: "Healthy", tone: "good" },
          ],
        },
        {
          id: "s4",
          title: "Recap: Balancing Latency & Completeness",
          chapter: "recap",
          description: "Combine event-time watermarks, partition idleness, and late side-outputs for deterministic yet lossless stream aggregations.",
          keyIdea: "Watermarks trade emission latency for completeness; side-outputs guarantee zero data loss.",
          body: [
            "Measure your actual p99 event-arrival lag (`processing_time - event_time`) before picking a watermark delay. Most web/mobile pipelines settle on 1–5 minutes of grace.",
            "Route anything older than the watermark to a side-output table so real-time dashboards stay fast while nightly batch reconciliation or upsert jobs fold stragglers into the final warehouse.",
          ],
          callout: {
            kind: "insight",
            title: "Two-Speed Reconciliation",
            text: "Streaming emits fast 99.5% accurate windows at `watermark + 5m`; late side-outputs trigger incremental `MERGE` updates for the remaining 0.5%.",
          },
          takeaways: [
            "Always window business metrics by Event Time, never Processing Time.",
            "Set `Watermark = max_event_time - p99_lateness` to balance freshness and completeness.",
            "Route events arriving after the watermark to a side-output instead of dropping them.",
            "Enable `withIdleness()` on Kafka sources and clamp future-dated client timestamps.",
          ],
          nodes: [
            { id: "ev", label: "Event Stream", sublabel: "Clamped Event Time", kind: "queue", x: 18, y: 50, status: "active" },
            { id: "wm", label: "Watermark + Idleness", sublabel: "5m Grace", kind: "router", x: 52, y: 50, status: "success" },
            { id: "out", label: "Window + Side-Output", sublabel: "100% Captured", kind: "analytics", x: 84, y: 50, status: "success" },
          ],
          edges: [
            { id: "e1", from: "ev", to: "wm", active: true, variant: "fast", packets: 3 },
            { id: "e2", from: "wm", to: "out", active: true, variant: "fast", packets: 3 },
          ],
          metrics: [
            { label: "Accuracy", value: "100% Event Time", tone: "good" },
            { label: "Data Loss", value: "0%", tone: "good" },
            { label: "Idle Safe", value: "Yes", tone: "good" },
            { label: "Window Latency", value: "Predictable", tone: "good" },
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
      deepDive: {
        overview:
          "True exactly-once network delivery is impossible in distributed systems (Two Generals' Problem). Production data pipelines achieve 'Effectively Exactly-Once' semantics by pairing At-Least-Once transport (Kafka retries + offset commits) with deterministic idempotency keys and atomic MERGE/UPSERT or Two-Phase Commit (2PC) sinks.",
        productionCode: {
          title: "Snowflake / Warehouse Idempotent MERGE with Partition Pruning",
          language: "sql",
          code: `MERGE INTO prod.fact_payments AS tgt
USING (
  SELECT event_id, order_id, amount_cents, paid_at
  FROM staging.payments_batch
  -- Deduplicate within the micro-batch itself first!
  QUALIFY ROW_NUMBER() OVER (PARTITION BY event_id ORDER BY ingested_at DESC) = 1
) AS src
ON tgt.event_id = src.event_id
  -- Prune target micro-partitions so MERGE doesn't scan 5 years of history
  AND tgt.paid_at >= DATEADD('day', -7, CURRENT_DATE())
WHEN MATCHED THEN UPDATE SET
  tgt.amount_cents = src.amount_cents
WHEN NOT MATCHED THEN INSERT (event_id, order_id, amount_cents, paid_at)
  VALUES (src.event_id, src.order_id, src.amount_cents, src.paid_at);`,
        },
        tradeoffs: [
          {
            option: "At-Least-Once + Idempotent MERGE Sink",
            pros: "Works across heterogeneous systems (Kafka → Snowflake/Postgres/S3); simple to debug and replay.",
            cons: "Requires a deterministic `event_id` from the producer and target-side deduplication/MERGE compute.",
          },
          {
            option: "Kafka Transactions (EOS / 2PC)",
            pros: "Atomic read-process-write within Kafka-to-Kafka or Flink-to-Iceberg topologies with `read_committed` isolation.",
            cons: "Higher latency due to transaction coordinator commits; cannot span arbitrary external REST APIs or non-transactional databases.",
          },
        ],
        pitfalls: [
          "Generating `UUID()` inside the consumer instead of at the origin producer—retrying a failed message generates a brand-new UUID and defeats deduplication.",
          "Running `MERGE` without deduplicating the incoming staging batch first, which throws `Nondeterministic MERGE` errors or inserts duplicates in a single batch.",
          "Running unpruned `MERGE ON tgt.event_id = src.event_id` on a 10-TB table, forcing a full-table scan on every 1-minute micro-batch.",
        ],
      },
      steps: [
        {
          id: "s1",
          title: "Crash Before Offset Commit (Duplicate!)",
          chapter: "problem",
          description: "Consumer inserts $50 payment, then crashes before committing offset 402. Restarting replays offset 402 → $100 charged!",
          keyIdea: "At-least-once delivery without idempotency creates duplicate records.",
          body: [
            "A consumer reads offset `402` (`$50` payment), executes `INSERT INTO payments`, and receives a `200 OK` from Postgres. Milliseconds later, before the consumer can send `CommitOffset(402)` to Kafka, the pod is OOM-killed.",
            "When Kubernetes restarts the pod, it resumes from the last committed offset `401`, re-reads offset `402`, and executes a second `INSERT`—double-counting revenue or double-charging the customer.",
          ],
          callout: {
            kind: "warning",
            title: "Committing Offsets First Isn't Safe Either",
            text: "If you commit offset `402` *before* writing to the DB and crash in between, you get At-Most-Once delivery—silently losing the $50 payment forever.",
          },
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
          chapter: "walkthrough",
          description: "Every event carries a deterministic event_id. The sink runs MERGE ON target.event_id = source.event_id — replaying offset 402 is a safe no-op.",
          keyIdea: "f(f(x)) = f(x). At-least-once + idempotent sink = Effectively Exactly-Once.",
          body: [
            "The producer attaches a deterministic `event_id` (such as `pay_991` or `sha256(order_id + step)`). The consumer still delivers At-Least-Once, but replaces blind `INSERT` with `INSERT ... ON CONFLICT (event_id) DO NOTHING` (OLTP) or partition-pruned `MERGE` (OLAP).",
            "If the pod crashes before committing offset `402`, replaying offset `402` hits the existing `pay_991` key and becomes a safe no-op—leaving exactly 1 row and `$50` in the table.",
          ],
          callout: {
            kind: "code",
            title: "Postgres Idempotent Write",
            text: "Use a unique constraint on `event_id` so retries are atomically ignored by the storage engine.",
            code: `INSERT INTO payments (event_id, amount_cents) VALUES ('pay_991', 5000) ON CONFLICT (event_id) DO NOTHING;`,
          },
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
        {
          id: "s3",
          title: "Edge Case: Dual-Write Drift & Transactional Outbox",
          chapter: "edge-case",
          description: "An API service commits an order to Postgres and tries to publish to Kafka—but crashes before the Kafka publish succeeds.",
          keyIdea: "Never dual-write to DB and Kafka separately; use the Transactional Outbox pattern.",
          body: [
            "Idempotency protects the consumer, but what about the producer? If your checkout service commits a row to Postgres and then calls `kafka.send()`, a crash between those two calls leaves the order in Postgres while Kafka never hears about it.",
            "The Transactional Outbox pattern writes both the `orders` row and an `outbox_events` row inside the *same* ACID Postgres transaction. Debezium then tails `outbox_events` from the WAL and publishes to Kafka with guaranteed atomicity.",
          ],
          callout: {
            kind: "insight",
            title: "Why Outbox + CDC Wins",
            text: "You get atomic database + Kafka publishing without distributed Two-Phase Commit (XA) locks across Postgres and Kafka brokers.",
          },
          nodes: [
            { id: "api", label: "Checkout API", sublabel: "1 ACID Tx", kind: "client", x: 16, y: 50, status: "active" },
            { id: "pg", label: "Postgres", sublabel: "orders + outbox", kind: "database", x: 50, y: 50, status: "success", badge: "Atomic" },
            { id: "k", label: "Debezium → Kafka", sublabel: "Guaranteed publish", kind: "queue", x: 84, y: 50, status: "success" },
          ],
          edges: [
            { id: "e1", from: "api", to: "pg", label: "BEGIN..COMMIT", active: true, variant: "fast", packets: 2 },
            { id: "e2", from: "pg", to: "k", label: "WAL Outbox", active: true, variant: "fast", packets: 3 },
          ],
          metrics: [
            { label: "Dual-Write Loss", value: "0%", tone: "good" },
            { label: "2PC Lock Overhead", value: "None", tone: "good" },
            { label: "Producer Key", value: "Deterministic UUID", tone: "good" },
            { label: "End-to-End", value: "Effectively EOS", tone: "good" },
          ],
        },
        {
          id: "s4",
          title: "Recap: End-to-End Exactly-Once Formula",
          chapter: "recap",
          description: "Pair Transactional Outbox on the producer, At-Least-Once delivery in Kafka, and deterministic MERGE on the sink.",
          keyIdea: "At-Least-Once transport + Idempotent sink = Effectively Exactly-Once.",
          body: [
            "End-to-end reliability doesn't require fragile distributed transactions across every service. Give every event a deterministic `event_id` at its origin, publish atomically via an Outbox/WAL, and deduplicate on write.",
            "In data warehouses, always combine `MERGE` with a partition filter (e.g., last 7 days) and pre-deduplicate the staging batch with `QUALIFY ROW_NUMBER() = 1`.",
          ],
          callout: {
            kind: "math",
            title: "The Idempotency Invariant",
            text: "An operation `f` is idempotent if `f(f(x)) = f(x)`. Replaying offset 402 ten times must produce the exact same database state as processing it once.",
          },
          takeaways: [
            "Distributed pipelines default to At-Least-Once delivery; never rely on At-Most-Once.",
            "Generate deterministic `event_id` keys at the origin producer, never inside the consumer.",
            "Use `ON CONFLICT` (OLTP) or partition-pruned `MERGE` (OLAP) to make sinks idempotent.",
            "Use the Transactional Outbox pattern with CDC to eliminate producer dual-write loss.",
          ],
          nodes: [
            { id: "out", label: "Outbox + Event ID", sublabel: "Origin", kind: "database", x: 18, y: 50, status: "success" },
            { id: "k", label: "Kafka", sublabel: "At-Least-Once", kind: "queue", x: 52, y: 50, status: "active" },
            { id: "dw", label: "Idempotent Sink", sublabel: "Pruned MERGE", kind: "storage", x: 84, y: 50, status: "success" },
          ],
          edges: [
            { id: "e1", from: "out", to: "k", label: "WAL CDC", active: true, variant: "fast", packets: 3 },
            { id: "e2", from: "k", to: "dw", label: "f(f(x)) = f(x)", active: true, variant: "fast", packets: 3 },
          ],
          metrics: [
            { label: "Data Loss", value: "0%", tone: "good" },
            { label: "Duplicates", value: "0%", tone: "good" },
            { label: "Retry Safe", value: "Always", tone: "good" },
            { label: "Architecture", value: "Production EOS", tone: "good" },
          ],
        },
      ],
    },
  ],
};

import type { Module } from "@/types/curriculum";

export const module06Pipelines: Module = {
  id: "whole-pipelines",
  number: "06",
  title: "Whole Pipelines",
  subtitle: "End-to-end architecture walkthroughs for interviews, real-time systems, migrations, and FinOps.",
  accentColor: "#4f46e5",
  lessons: [
    {
      slug: "realtime-ride-delivery-pipeline",
      moduleId: "whole-pipelines",
      number: 23,
      title: "Design a Real-Time Ride / Delivery Pipeline",
      durationMin: 11,
      difficulty: "Advanced",
      scenario: "Design a pipeline ingesting 200k GPS pings/sec from drivers to power live surge pricing (5s SLA) and historical trip analytics.",
      youWillLearn: [
        "Dual-path Lambda/Kappa architecture: hot path for surge, cold path for Iceberg",
        "Geo-hashing (H3) partitioning in Flink for regional surge windows",
        "Compacting streaming writes into the lakehouse for ML training",
      ],
      deepDive: {
        overview:
          "High-frequency telemetry pipelines like Uber/DoorDash GPS ingestion (200k+ events/sec, ~16 MB/s raw Protobuf) use a Kappa architecture where a single partitioned Kafka backbone feeds both a stateful Flink hot path (<5s surge SLA) and an Iceberg cold path (5-min lakehouse freshness). Spatial indexing via H3 hexagonal cells co-locates nearby drivers on the same Kafka partition and Flink RocksDB task slot, eliminating expensive cross-node shuffles.",
        productionCode: {
          title: "Flink SQL Sliding Window Surge Aggregation by H3 Cell",
          language: "sql",
          code: `INSERT INTO redis_surge_sink
SELECT
    h3_cell,
    HOP_END(event_ts, INTERVAL '5' SECOND, INTERVAL '30' SECOND) AS window_end,
    COUNT(DISTINCT CASE WHEN role = 'RIDER_REQ' THEN user_id END) AS demand,
    COUNT(DISTINCT CASE WHEN role = 'DRIVER_PING' THEN user_id END) AS supply,
    LEAST(3.5, GREATEST(1.0,
        ROUND(COUNT(DISTINCT CASE WHEN role = 'RIDER_REQ' THEN user_id END) * 1.0
        / NULLIF(COUNT(DISTINCT CASE WHEN role = 'DRIVER_PING' THEN user_id END), 0), 2)
    )) AS surge_multiplier
FROM kafka_gps_pings
GROUP BY
    h3_cell,
    HOP(event_ts, INTERVAL '5' SECOND, INTERVAL '30' SECOND);`,
        },
        tradeoffs: [
          {
            option: "Kappa Architecture (Single Kafka Log -> Flink Hot + Iceberg Sink)",
            pros: "One ingestion pipeline and one source of truth; replayable from Kafka or Iceberg without maintaining separate batch ingestion code.",
            cons: "Requires careful Kafka retention sizing and Flink RocksDB state management during traffic spikes.",
          },
          {
            option: "Write Directly to Warehouse (Snowflake/BigQuery) & Poll for Surge",
            pros: "Simpler stack with no Flink or Redis cluster to operate.",
            cons: "Warehouse query p99 (500ms–3s) and per-query compute costs collapse under 50k rider app pricing lookups/sec.",
          },
        ],
        pitfalls: [
          "Partitioning Kafka by `driver_id` instead of `h3_cell`, forcing Flink to shuffle 200k events/sec across the network to compute regional supply.",
          "Writing 1-minute streaming Parquet files directly to Iceberg without hourly compaction, creating millions of tiny files that stall ML training.",
          "Using processing time instead of event time with watermarks, causing tunnels/offline phones to distort surge when buffered pings flush.",
        ],
      },
      steps: [
        {
          id: "s1",
          chapter: "problem",
          title: "Edge Ingestion (200k GPS Pings/sec)",
          description: "Driver apps send Protobuf GPS pings to an API Gateway, which produces into a 64-partition Kafka topic keyed by city_h3_cell.",
          body: [
            "At 200,000 GPS pings/sec, JSON payloads (~400 bytes) would burn 80 MB/s of mobile bandwidth and CPU parsing overhead. Serializing pings with Protobuf shrinks each message to ~80 bytes (16 MB/s aggregate), cutting network egress and broker disk I/O by 80%.",
            "The Ingest Gateway maps `(lat, lon)` to an H3 resolution-7 hexagon (`h3_cell`, ~5 km²) and uses it as the Kafka partition key across 64 partitions (~3,125 msg/s per partition). Because all drivers in the same neighborhood land in the same partition, downstream Flink workers compute local supply without a global shuffle.",
          ],
          keyIdea: "Keying by H3 geo-cell co-locates nearby drivers for fast spatial windows.",
          callout: {
            kind: "math",
            title: "Bandwidth & Partition Math",
            text: "200,000 pings/s * 80 B (Protobuf) = 16 MB/s. Across 64 Kafka partitions, each partition handles ~3,125 msg/s (250 KB/s)—well within a single broker's sweet spot.",
          },
          nodes: [
            { id: "drv", label: "Driver Apps", sublabel: "200k pings/s", kind: "client", x: 15, y: 50, status: "active" },
            { id: "gw", label: "Ingest Gateway", sublabel: "Protobuf -> Kafka", kind: "router", x: 48, y: 50, status: "active" },
            { id: "k", label: "Kafka (64 Parts)", sublabel: "Key: h3_cell", kind: "queue", x: 82, y: 50, status: "success", badge: "200k/s" },
          ],
          edges: [
            { id: "e1", from: "drv", to: "gw", active: true, variant: "fast", packets: 4 },
            { id: "e2", from: "gw", to: "k", active: true, variant: "fast", packets: 4 },
          ],
          metrics: [
            { label: "Ingest Rate", value: "200,000 / s", tone: "good" },
            { label: "Partitions", value: "64", tone: "neutral" },
            { label: "Payload", value: "Protobuf (80 B)", tone: "good" },
            { label: "Ingest p99", value: "18 ms", tone: "good" },
          ],
        },
        {
          id: "s2",
          chapter: "walkthrough",
          title: "Hot Path: Flink Surge + Redis",
          description: "Flink computes 30s sliding windows of supply vs. demand per H3 cell and writes surge multipliers to Redis for <5ms app reads.",
          body: [
            "Apache Flink consumes the 64-partition Kafka stream and maintains a 30-second sliding window (sliding every 5 seconds) keyed by `h3_cell` in its local RocksDB state backend. Every 5 seconds, each window emits a fresh `demand / supply` ratio.",
            "Flink upserts `surge:<h3_cell> -> 1.8x` into a Redis Cluster with a 60-second TTL. When a rider opens the app to request a ride, the pricing service reads Redis in ~3 ms instead of hitting an analytical database, easily meeting the 5-second end-to-end surge SLA.",
          ],
          keyIdea: "Never query an analytical warehouse for live user-facing pricing.",
          callout: {
            kind: "insight",
            title: "TTL as a Safety Net",
            text: "Setting a 60s TTL on Redis surge keys guarantees that if Flink ever stalls, pricing gracefully falls back to 1.0x instead of serving stale 3.0x surge for hours.",
          },
          nodes: [
            { id: "k", label: "Kafka (64 Parts)", sublabel: "Stream source", kind: "queue", x: 16, y: 50, status: "active" },
            { id: "fl", label: "Apache Flink", sublabel: "30s sliding window", kind: "worker", x: 50, y: 30, status: "success", badge: "Stateful" },
            { id: "red", label: "Redis Cluster", sublabel: "Surge multipliers", kind: "cache", x: 84, y: 30, status: "success", badge: "< 5ms read" },
            { id: "ice", label: "Iceberg Lakehouse", sublabel: "Cold path", kind: "storage", x: 84, y: 74, status: "idle" },
          ],
          edges: [
            { id: "e1", from: "k", to: "fl", active: true, variant: "fast", packets: 3 },
            { id: "e2", from: "fl", to: "red", label: "Update H3", active: true, variant: "fast", packets: 3 },
          ],
          metrics: [
            { label: "Surge SLA", value: "2.4 s", tone: "good" },
            { label: "Pricing Lookup", value: "3 ms", tone: "good" },
            { label: "Window Type", value: "30s Sliding", tone: "neutral" },
            { label: "State Backend", value: "RocksDB", tone: "good" },
          ],
        },
        {
          id: "s3",
          chapter: "walkthrough",
          title: "Cold Path: Lakehouse + Compaction",
          description: "In parallel, Kafka Connect / Flink sinks raw events into Iceberg on S3, compacted hourly for ETA ML model training.",
          body: [
            "A second independent consumer group reads the exact same Kafka topic and flushes micro-batches every 5 minutes as Zstd-compressed Parquet files into Apache Iceberg on S3, partitioned by `event_date` and `city_id`.",
            "Because 5-minute flushes across 64 writers generate ~18,000 small Parquet files per day, an hourly Iceberg `rewrite_data_files` compaction job merges them into optimal 256–512 MB files. This keeps ETA ML training scans fast and storage costs near $0.023/GB-month.",
          ],
          keyIdea: "Single Kafka backbone serves both real-time serving and batch ML.",
          callout: {
            kind: "code",
            title: "Hourly Iceberg Compaction",
            text: "Merge small streaming Parquet files into 512 MB blocks without blocking readers:",
            code: "CALL system.rewrite_data_files(table => 'lake.gps_pings', options => map('target-file-size-bytes', '536870912'));",
          },
          nodes: [
            { id: "k", label: "Kafka (64 Parts)", sublabel: "Same stream", kind: "queue", x: 16, y: 50, status: "active" },
            { id: "red", label: "Redis (Hot)", sublabel: "Live pricing", kind: "cache", x: 84, y: 26, status: "success" },
            { id: "sink", label: "Iceberg Sink", sublabel: "5m flush + compact", kind: "worker", x: 50, y: 74, status: "active" },
            { id: "ice", label: "S3 Iceberg", sublabel: "ETA ML Training", kind: "storage", x: 84, y: 74, status: "success" },
          ],
          edges: [
            { id: "e1", from: "k", to: "red", label: "Flink hot", active: true, variant: "fast", packets: 2 },
            { id: "e2", from: "k", to: "sink", active: true, variant: "normal", packets: 2 },
            { id: "e3", from: "sink", to: "ice", label: "Parquet + Compact", active: true, variant: "fast", packets: 2 },
          ],
          metrics: [
            { label: "Hot SLA", value: "2.4 s", tone: "good" },
            { label: "Lakehouse SLA", value: "5 min", tone: "good" },
            { label: "Storage Cost", value: "$0.023 / GB", tone: "good" },
            { label: "Architecture", value: "Kappa", tone: "good" },
          ],
        },
        {
          id: "s4",
          chapter: "edge-case",
          title: "Edge Case: Hot-City Skew & Late Tunnel Pings",
          description: "What happens when 40% of your global pings come from one dense city (Manhattan) or drivers emerge from tunnels with 2-minute-old GPS pings?",
          body: [
            "Keying by a coarse city ID would overload 1 of 64 Kafka partitions with Manhattan traffic. Keying by fine-grained `h3_cell` distributes a mega-city across dozens of hexagons, and adding a salt suffix (`h3_cell + '_' + (driver_id % 4)`) for ultra-dense airports prevents single-partition hot spots in Flink.",
            "For drivers losing signal in tunnels, Flink uses `event_time` with a 10-second bounded out-of-orderness watermark. Pings arriving 2 minutes late are dropped from the live surge window (so stale supply doesn't corrupt current pricing) while still being persisted to Iceberg on the cold path for accurate trip distance billing.",
          ],
          keyIdea: "Use fine-grained H3 keys + salting for skew, and watermarks to protect live windows from late pings.",
          callout: {
            kind: "warning",
            title: "Late Data Split",
            text: "Route Flink `sideOutputLateData` to Iceberg so historical trip routes remain 100% accurate even when late pings are excluded from live surge.",
          },
          nodes: [
            { id: "man", label: "Dense Airport Cell", sublabel: "Salted % 4", kind: "router", x: 18, y: 28, status: "warning", badge: "Skew Guard" },
            { id: "tun", label: "Tunnel Late Pings", sublabel: "> 10s watermark", kind: "client", x: 18, y: 74, status: "warning" },
            { id: "fl", label: "Flink Watermark", sublabel: "Drops stale from surge", kind: "worker", x: 54, y: 50, status: "active" },
            { id: "ice", label: "Iceberg (All Pings)", sublabel: "100% trip history", kind: "storage", x: 86, y: 50, status: "success" },
          ],
          edges: [
            { id: "e1", from: "man", to: "fl", active: true, variant: "fast", packets: 3 },
            { id: "e2", from: "tun", to: "fl", label: "Late side-output", active: true, variant: "bottleneck", packets: 1 },
            { id: "e3", from: "fl", to: "ice", active: true, variant: "normal", packets: 2 },
          ],
          metrics: [
            { label: "Partition Skew", value: "< 1.4x", tone: "good" },
            { label: "Watermark Lag", value: "10 s", tone: "neutral" },
            { label: "Surge Accuracy", value: "Protected", tone: "good" },
            { label: "Trip Completeness", value: "100%", tone: "good" },
          ],
        },
        {
          id: "s5",
          chapter: "recap",
          title: "Real-Time Kappa Architecture Recap",
          description: "A single Kafka log powers both sub-5-second Redis serving and compacted Iceberg analytics.",
          body: [
            "By combining Protobuf serialization, H3 spatial partitioning, Flink RocksDB sliding windows, and Redis serving on the hot path with compacted Iceberg tables on the cold path, the pipeline hits a 2.4s surge SLA while keeping historical ML storage at $0.023/GB.",
            "In system design interviews, always highlight the separation between the serving store (Redis, <5ms) and the analytical store (Iceberg, 5-min freshness), plus how you handle small files and late tunnel events.",
          ],
          keyIdea: "One Kafka log, two consumer speeds: millisecond Redis serving and hourly compacted Iceberg.",
          callout: {
            kind: "insight",
            title: "Interview Golden Rule",
            text: "Explicitly call out Protobuf sizing (80 B), H3 co-location, RocksDB state, Redis TTLs, and Iceberg compaction—these 5 details separate senior answers from generic ones.",
          },
          takeaways: [
            "Use Protobuf + H3 geo-cell partitioning in Kafka to cut bandwidth 5x and co-locate spatial windows.",
            "Serve live surge from Flink -> Redis (<5ms) with a short TTL; never query the warehouse on the user hot path.",
            "Sink the same Kafka stream to Iceberg and run hourly compaction to avoid the small-files problem for ML training.",
          ],
          nodes: [
            { id: "k", label: "Kafka (H3 Keyed)", sublabel: "200k Protobuf/s", kind: "queue", x: 18, y: 50, status: "success" },
            { id: "hot", label: "Flink -> Redis", sublabel: "2.4s SLA (<5ms read)", kind: "cache", x: 56, y: 28, status: "success" },
            { id: "cold", label: "Sink -> Iceberg", sublabel: "Compacted ML lake", kind: "storage", x: 56, y: 74, status: "success" },
          ],
          edges: [
            { id: "e1", from: "k", to: "hot", active: true, variant: "fast", packets: 3 },
            { id: "e2", from: "k", to: "cold", active: true, variant: "fast", packets: 2 },
          ],
          metrics: [
            { label: "End-to-End Hot", value: "2.4 s", tone: "good" },
            { label: "Cold Freshness", value: "5 min", tone: "good" },
            { label: "App Read p99", value: "3 ms", tone: "good" },
            { label: "Single Source", value: "Kafka", tone: "good" },
          ],
        },
      ],
    },
    {
      slug: "ecommerce-lakehouse",
      moduleId: "whole-pipelines",
      number: 24,
      title: "Design an E-Commerce Lakehouse",
      durationMin: 10,
      difficulty: "Intermediate",
      scenario: "Unify Postgres order transactions, clickstream events, and Stripe webhooks into a single governed Medallion Lakehouse.",
      youWillLearn: [
        "Bronze (raw immutable), Silver (cleaned/conformed), Gold (OBT business marts)",
        "Combining CDC streams with batch webhook reconciliation",
        "Serving BI dashboards directly from Gold Iceberg tables via Trino/Snowflake",
      ],
      deepDive: {
        overview:
          "Modern e-commerce platforms combine transactional OLTP databases (Postgres), high-volume behavioral clickstreams, and third-party SaaS webhooks (Stripe). A Medallion Lakehouse (Bronze -> Silver -> Gold) on Apache Iceberg decouples raw ingestion from business logic: Bronze preserves an immutable audit log for 100% replayability, Silver deduplicates CDC and conforms entities, and Gold serves pre-joined One Big Table (OBT) marts for sub-second BI.",
        productionCode: {
          title: "dbt Incremental Silver Deduplication & Gold Revenue Mart",
          language: "sql",
          code: `-- models/silver/stg_orders.sql
{{ config(materialized='incremental', unique_key='order_id', incremental_strategy='merge') }}

SELECT
    order_id,
    user_id,
    status,
    amount_cents / 100.0 AS gross_usd,
    _cdc_ts AS updated_at
FROM {{ source('bronze', 'pg_orders_cdc') }}
{% if is_incremental() %}
  WHERE _ingested_at >= DATEADD(hour, -2, CURRENT_TIMESTAMP())
{% endif %}
QUALIFY ROW_NUMBER() OVER (
    PARTITION BY order_id
    ORDER BY _cdc_lsn DESC
) = 1`,
        },
        tradeoffs: [
          {
            option: "Medallion (Bronze -> Silver -> Gold) with Incremental MERGE",
            pros: "Full lineage and replayability from immutable Bronze; clean separation between engineering conformance (Silver) and business KPIs (Gold).",
            cons: "Adds 2–3 transformation hops (10–15 min end-to-end latency) compared to querying raw tables directly.",
          },
          {
            option: "Direct ETL Straight into Gold Reporting Tables",
            pros: "Fewer tables and faster initial setup for a small startup.",
            cons: "Any bug in revenue logic destroys raw history; no reusable Silver entities for ML or other teams.",
          },
        ],
        pitfalls: [
          "Transforming or dropping columns in Bronze, making it impossible to recover when a downstream Silver bug is discovered weeks later.",
          "Using `ORDER BY updated_at` instead of the database WAL Log Sequence Number (`_cdc_lsn`) to deduplicate CDC events, breaking ties when two updates happen in the same millisecond.",
          "Exposing Silver tables directly to BI tools, causing analysts to re-implement inconsistent `refund` and `net_revenue` joins.",
        ],
      },
      steps: [
        {
          id: "s1",
          chapter: "problem",
          title: "Bronze: Raw Immutable Landing",
          description: "Debezium CDC (orders) + Snowplow (clicks) + Stripe webhooks land in Bronze Iceberg tables with zero transformation.",
          body: [
            "E-commerce data arrives at wildly different velocities and shapes: Debezium streams Postgres WAL changes (`INSERT`/`UPDATE`/`DELETE`) for orders, Snowplow emits 5,000 clickstream events/sec, and Stripe pushes asynchronous refund webhooks.",
            "All three land untouched into append-only Bronze Iceberg tables (Zstd-compressed Parquet) with metadata columns `_ingested_at` and `_source_file`. Because Bronze never drops rows or mutates types, if a finance analyst discovers a bug in Silver three months later, you can fix the SQL and replay from Bronze with 100% fidelity.",
          ],
          keyIdea: "Never transform in Bronze — if a bug happens downstream, you can always replay Bronze.",
          callout: {
            kind: "insight",
            title: "Immutable Audit Trail",
            text: "Append-only Bronze Iceberg tables double as a compliance audit log: you can time-travel to see the exact raw payload Stripe or Postgres emitted on any date.",
          },
          nodes: [
            { id: "pg", label: "Postgres CDC", sublabel: "Orders/Users", kind: "database", x: 16, y: 24, status: "active" },
            { id: "clk", label: "Clickstream", sublabel: "Pageviews", kind: "queue", x: 16, y: 52, status: "active" },
            { id: "str", label: "Stripe API", sublabel: "Refunds", kind: "server", x: 16, y: 80, status: "active" },
            { id: "brz", label: "Bronze Layer", sublabel: "Raw Iceberg", kind: "storage", x: 56, y: 52, status: "success", badge: "Append-Only" },
          ],
          edges: [
            { id: "e1", from: "pg", to: "brz", active: true, variant: "normal", packets: 2 },
            { id: "e2", from: "clk", to: "brz", active: true, variant: "normal", packets: 2 },
            { id: "e3", from: "str", to: "brz", active: true, variant: "normal", packets: 1 },
          ],
          metrics: [
            { label: "Layer", value: "Bronze (Raw)", tone: "neutral" },
            { label: "Replayability", value: "100%", tone: "good" },
            { label: "Format", value: "Iceberg + Zstd", tone: "good" },
            { label: "Schema", value: "Source-aligned", tone: "neutral" },
          ],
        },
        {
          id: "s2",
          chapter: "walkthrough",
          title: "Silver & Gold: dbt Conformance -> Marts",
          description: "dbt deduplicates CDC events into Silver Star Schema, runs data quality tests, and builds Gold OBT marts for Finance & Growth.",
          body: [
            "Every 15 minutes, dbt reads only the last 2 hours of Bronze arrivals, deduplicates CDC records using `QUALIFY ROW_NUMBER() OVER (PARTITION BY order_id ORDER BY _cdc_lsn DESC) = 1`, and merges them into Silver tables (`stg_orders`, `dim_users_scd2`). Automated dbt tests verify `unique`, `not_null`, and referential integrity before promoting.",
            "Gold then joins Silver orders, Stripe refunds, and session attribution into wide One Big Table (OBT) marts (`obt_net_revenue`, `obt_conversion_funnel`). BI tools query Gold Iceberg tables directly via Trino or Snowflake with <800 ms latency and zero ad-hoc join bugs.",
          ],
          keyIdea: "Medallion layers isolate raw ingestion noise from executive metrics.",
          callout: {
            kind: "code",
            title: "CDC Tie-Breaker",
            text: "Always order CDC deduplication by the database LSN (`_cdc_lsn`), not wall-clock timestamps, to preserve exact transaction order:",
            code: "QUALIFY ROW_NUMBER() OVER (PARTITION BY order_id ORDER BY _cdc_lsn DESC) = 1",
          },
          nodes: [
            { id: "brz", label: "Bronze", sublabel: "Raw", kind: "storage", x: 16, y: 50, status: "idle" },
            { id: "sil", label: "Silver (dbt)", sublabel: "Dedup + SCD2 + Tests", kind: "worker", x: 50, y: 50, status: "active", badge: "Quality Gate" },
            { id: "gld", label: "Gold Marts", sublabel: "obt_revenue / funnel", kind: "analytics", x: 84, y: 50, status: "success", badge: "BI Ready" },
          ],
          edges: [
            { id: "e1", from: "brz", to: "sil", label: "Incremental", active: true, variant: "normal", packets: 2 },
            { id: "e2", from: "sil", to: "gld", label: "Tested & Certified", active: true, variant: "fast", packets: 3 },
          ],
          metrics: [
            { label: "Freshness", value: "15 min", tone: "good" },
            { label: "dbt Tests", value: "48 Passing", tone: "good" },
            { label: "BI Latency", value: "< 800 ms", tone: "good" },
            { label: "Governance", value: "Column Lineage", tone: "good" },
          ],
        },
        {
          id: "s3",
          chapter: "edge-case",
          title: "Edge Case: Late Stripe Webhooks & Hard Deletes",
          description: "What happens when a Stripe refund webhook arrives 14 days after the order, or a GDPR user deletion arrives as a CDC tombstone?",
          body: [
            "Refunds can happen weeks after an order is placed. If your Gold incremental model only looks back 2 hours on `order_created_at`, late refunds are missed! Instead, drive incremental Silver/Gold merges off `_ingested_at` (or Stripe's `refund_created_at`) and update the matching `order_id` partition in Gold.",
            "For GDPR erasure or Postgres `DELETE` events (`_cdc_op = 'd'`), Debezium emits a tombstone record. Silver must either hard-delete the PII row or set `is_deleted = true` and null out PII columns, while Gold preserves anonymized aggregate revenue so historical financial totals don't shift.",
          ],
          keyIdea: "Drive incremental lookbacks by ingestion timestamp for late webhooks, and separate PII erasure from financial totals.",
          callout: {
            kind: "warning",
            title: "Never Filter Incremental Runs by Business Date",
            text: "Filtering `WHERE order_date >= CURRENT_DATE - 1` misses refunds on 2-week-old orders. Always filter Bronze by `_ingested_at`.",
          },
          nodes: [
            { id: "ref", label: "Late Refund (Day +14)", sublabel: "Stripe webhook", kind: "server", x: 18, y: 28, status: "warning" },
            { id: "gdpr", label: "CDC Delete Tombstone", sublabel: "_cdc_op = 'd'", kind: "database", x: 18, y: 74, status: "warning" },
            { id: "sil", label: "Silver MERGE", sublabel: "By _ingested_at", kind: "worker", x: 54, y: 50, status: "active", badge: "Handles Late" },
            { id: "gld", label: "Gold Net Revenue", sublabel: "Accurate + Anonymized", kind: "analytics", x: 86, y: 50, status: "success" },
          ],
          edges: [
            { id: "e1", from: "ref", to: "sil", active: true, variant: "bottleneck", packets: 1 },
            { id: "e2", from: "gdpr", to: "sil", active: true, variant: "normal", packets: 1 },
            { id: "e3", from: "sil", to: "gld", active: true, variant: "fast", packets: 2 },
          ],
          metrics: [
            { label: "Late Refunds", value: "Captured", tone: "good" },
            { label: "GDPR Deletes", value: "Compliant", tone: "good" },
            { label: "Finance Drift", value: "$0.00", tone: "good" },
            { label: "Lookback Key", value: "_ingested_at", tone: "neutral" },
          ],
        },
        {
          id: "s4",
          chapter: "recap",
          title: "E-Commerce Medallion Recap",
          description: "Bronze for replayability, Silver for conformed quality, Gold for fast self-serve BI.",
          body: [
            "A well-structured Medallion Lakehouse turns chaotic multi-source ingestion (CDC, clickstream, SaaS webhooks) into certified, single-source-of-truth business metrics every 15 minutes.",
            "Keeping Bronze immutable, deduplicating Silver by `_cdc_lsn`, driving incremental merges by `_ingested_at`, and serving OBT Gold marts gives both Finance and Growth teams fast, trustworthy dashboards.",
          ],
          keyIdea: "Immutable Bronze + LSN-deduped Silver + OBT Gold = governed, replayable analytics.",
          callout: {
            kind: "insight",
            title: "Write-Audit-Publish (WAP)",
            text: "In Iceberg, run dbt Silver/Gold writes on a staging branch, execute your 48 quality tests, and fast-forward `main` only when all tests pass.",
          },
          takeaways: [
            "Keep Bronze append-only and untransformed so any downstream bug can be replayed cleanly.",
            "Deduplicate CDC in Silver using `_cdc_lsn` and drive incremental lookbacks by `_ingested_at` to catch late webhooks.",
            "Serve BI from tested Gold OBT marts so every dashboard shares one definition of `net_revenue`.",
          ],
          nodes: [
            { id: "brz", label: "Bronze (Immutable)", sublabel: "CDC + Clicks + Stripe", kind: "storage", x: 18, y: 50, status: "success" },
            { id: "sil", label: "Silver (Conformed)", sublabel: "LSN Dedup + Tests", kind: "worker", x: 52, y: 50, status: "success" },
            { id: "gld", label: "Gold (OBT Marts)", sublabel: "< 800ms BI", kind: "analytics", x: 84, y: 50, status: "success", badge: "Certified" },
          ],
          edges: [
            { id: "e1", from: "brz", to: "sil", active: true, variant: "fast", packets: 2 },
            { id: "e2", from: "sil", to: "gld", active: true, variant: "fast", packets: 2 },
          ],
          metrics: [
            { label: "Freshness", value: "15 min", tone: "good" },
            { label: "Replayable", value: "100%", tone: "good" },
            { label: "BI Latency", value: "< 800 ms", tone: "good" },
            { label: "Quality Gates", value: "48/48 Pass", tone: "good" },
          ],
        },
      ],
    },
    {
      slug: "zero-downtime-migration",
      moduleId: "whole-pipelines",
      number: 25,
      title: "Zero-Downtime Warehouse Migration",
      durationMin: 10,
      difficulty: "Advanced",
      scenario: "You must migrate 400 dbt models and 80 TB of data from a legacy Redshift cluster to Snowflake/Iceberg without breaking 200 daily dashboards.",
      youWillLearn: [
        "The 4-phase Dual-Write -> Backfill -> Shadow Parity -> Cutover playbook",
        "Automated row-count and aggregate hash parity checks",
        "Using views/DNS aliases for instant rollback during cutover",
      ],
      deepDive: {
        overview:
          "Migrating an 80 TB production warehouse with 400 dbt models and 200 live dashboards fails whenever teams attempt a 'big bang' weekend cutover—subtle SQL dialect differences (e.g., Redshift `DATE_TRUNC` vs. Snowflake timezone defaults or float precision) inevitably break executive reports. The industry-standard playbook runs both warehouses in parallel via dual-write, automates column-level parity diffs across every model, and cuts over via connection aliases with a 10-second rollback path.",
        productionCode: {
          title: "Automated Cross-Warehouse Parity Verification Query",
          language: "sql",
          code: `-- Executed nightly by parity-checker across all 400 models
SELECT
    'fct_daily_orders' AS model_name,
    COUNT(*) AS row_count,
    SUM(COALESCE(net_revenue_cents, 0)) AS total_revenue_cents,
    BIT_XOR(HASH(order_id, status, net_revenue_cents)) AS order_independent_checksum
FROM analytics.fct_daily_orders
WHERE order_date BETWEEN '2026-01-01' AND CURRENT_DATE - 1;`,
        },
        tradeoffs: [
          {
            option: "4-Phase Shadow Migration (Dual-Write -> Backfill -> Parity -> Alias Cutover)",
            pros: "Zero BI downtime; catches 100% of SQL dialect and rounding bugs before a single user sees the new warehouse.",
            cons: "Requires paying for both Redshift and Snowflake compute simultaneously for 3–6 weeks during shadow validation.",
          },
          {
            option: "Big-Bang Weekend Cutover",
            pros: "No dual-compute cost and simpler orchestration.",
            cons: "Any missed dialect bug or permission error breaks 200 dashboards on Monday morning with no warm fallback.",
          },
        ],
        pitfalls: [
          "Checking only `COUNT(*)` for parity—row counts can match while `SUM(revenue)` or timezone-shifted timestamps are wrong.",
          "Decommissioning the legacy cluster the day after cutover instead of keeping it warm (read-only) for a 14-day rollback window.",
          "Forgetting non-dbt consumers like reverse-ETL tools (Census/Hightouch), ad-hoc Python notebooks, and service accounts.",
        ],
      },
      steps: [
        {
          id: "s1",
          chapter: "problem",
          title: "Dual-Write + Historical Backfill",
          description: "Keep Legacy Redshift live for BI while mirroring ingestion to the New Warehouse and backfilling 80 TB of history.",
          body: [
            "All 200 BI dashboards remain pointed at Legacy Redshift so analysts experience zero disruption. Meanwhile, your ingestion layer (Kafka Connect / Fivetran / Airbyte) dual-writes new incremental data to both Redshift and the New Warehouse (S3 + Snowflake/Iceberg).",
            "For the 80 TB of historical data, Redshift `UNLOAD` exports Parquet files to S3 in parallel (~4 hours at 5 GB/s), and the New Warehouse bulk-loads them via `COPY INTO` or Iceberg `add_files`. Once caught up, dbt runs the translated 400 models on the New Warehouse in shadow mode on the same schedule.",
          ],
          keyIdea: "Never do a 'big bang' weekend cutover without shadow validation.",
          callout: {
            kind: "math",
            title: "80 TB Backfill Timing",
            text: "Unloading 80 TB as Zstd Parquet (~25 TB compressed) over 10 Gbps+ S3 links takes ~6 hours, followed by ~3 hours for bulk warehouse registration.",
          },
          nodes: [
            { id: "ing", label: "Ingestion", sublabel: "Dual-write", kind: "queue", x: 16, y: 50, status: "active" },
            { id: "old", label: "Legacy Redshift", sublabel: "Serving BI (Live)", kind: "database", x: 56, y: 26, status: "success", badge: "Live" },
            { id: "new", label: "New Warehouse", sublabel: "Backfilling 80 TB", kind: "database", x: 56, y: 74, status: "active", badge: "Shadow" },
            { id: "bi", label: "200 Dashboards", sublabel: "Uninterrupted", kind: "analytics", x: 88, y: 26, status: "success" },
          ],
          edges: [
            { id: "e1", from: "ing", to: "old", active: true, variant: "fast", packets: 2 },
            { id: "e2", from: "ing", to: "new", active: true, variant: "normal", packets: 2 },
            { id: "e3", from: "old", to: "bi", active: true, variant: "fast", packets: 3 },
          ],
          metrics: [
            { label: "BI Downtime", value: "0 min", tone: "good" },
            { label: "Backfill", value: "80 TB Synced", tone: "good" },
            { label: "Risk Level", value: "Low", tone: "good" },
            { label: "Phase", value: "1–2 Shadow", tone: "neutral" },
          ],
        },
        {
          id: "s2",
          chapter: "walkthrough",
          title: "Automated Parity Diff -> Alias Cutover",
          description: "Data-diff compares row counts and SUM() hashes across all 400 models. Once 100% match for 7 days, flip the BI connection alias.",
          body: [
            "An automated parity runner (e.g., `data-diff` or SQLMedley) compares `COUNT(*)`, `SUM()` on numeric metrics, and order-independent row checksums across all 400 dbt models every night. Any discrepancy flags the exact dialect bug—such as Redshift integer division (`5 / 2 = 2`) vs. Snowflake decimal division (`2.5`).",
            "After 7 consecutive days of 400/400 parity matches, you cut over BI dashboards and reverse-ETL jobs in waves by updating the connection alias/CNAME. Legacy Redshift stays warm (dual-write paused or read-only) for 14 days so any unforeseen edge case can be rolled back in 10 seconds.",
          ],
          keyIdea: "Keep Legacy warm for 14 days so rollback is a 10-second alias flip.",
          callout: {
            kind: "warning",
            title: "Watch Out for Dialect Traps",
            text: "Integer division (`a / b`), `NULL` sorting order (`NULLS FIRST` vs `LAST`), and default session timezones are the top 3 causes of silent parity mismatches.",
          },
          nodes: [
            { id: "old", label: "Legacy Redshift", sublabel: "Warm standby", kind: "database", x: 22, y: 28, status: "idle" },
            { id: "diff", label: "Parity Checker", sublabel: "400 / 400 Match!", kind: "worker", x: 22, y: 72, status: "success", badge: "100% Parity" },
            { id: "new", label: "New Warehouse", sublabel: "Promoted Primary", kind: "database", x: 58, y: 50, status: "success", badge: "Active" },
            { id: "bi", label: "200 Dashboards", sublabel: "Switched seamlessly", kind: "analytics", x: 88, y: 50, status: "success" },
          ],
          edges: [
            { id: "e1", from: "diff", to: "new", label: "Verified", active: true, variant: "fast", packets: 2 },
            { id: "e2", from: "new", to: "bi", label: "Cutover", active: true, variant: "fast", packets: 3 },
          ],
          metrics: [
            { label: "Parity Match", value: "400 / 400", tone: "good" },
            { label: "BI Downtime", value: "0 sec", tone: "good" },
            { label: "Rollback SLA", value: "10 sec", tone: "good" },
            { label: "Query Speed", value: "3.2x faster", tone: "good" },
          ],
        },
        {
          id: "s3",
          chapter: "edge-case",
          title: "Edge Case: In-Flight Writes & Floating-Point Drift",
          description: "Why do parity checks sometimes fail by $0.01 or 12 rows even when the SQL translation is 100% identical?",
          body: [
            "During shadow mode, Legacy and New warehouses ingest streaming CDC slightly asynchronously—one might be 45 seconds ahead of the other. Always bound parity queries with a strict watermark (`WHERE updated_at < DATE_TRUNC('hour', CURRENT_TIMESTAMP) - INTERVAL '1 hour'`) so in-flight rows don't trigger false alarms.",
            "Second, `FLOAT`/`DOUBLE` sums across 100M rows are non-associative in IEEE-754 arithmetic, causing `$0.0002` drift depending on parallel scan order. Cast financial columns to `DECIMAL(18, 2)` or `BIGINT` cents before computing parity sums and checksums.",
          ],
          keyIdea: "Use closed-hour watermarks and fixed-point DECIMAL/cents to eliminate false parity noise.",
          callout: {
            kind: "code",
            title: "Deterministic Parity Bounds",
            text: "Exclude the open in-flight hour and compare fixed-point cents:",
            code: "WHERE order_ts < DATE_TRUNC('hour', CURRENT_TIMESTAMP()) - INTERVAL '1 hour'",
          },
          nodes: [
            { id: "wm", label: "Watermark Guard", sublabel: "T - 1 hour cutoff", kind: "router", x: 20, y: 28, status: "active" },
            { id: "dec", label: "DECIMAL(18,2)", sublabel: "No IEEE-754 drift", kind: "worker", x: 20, y: 74, status: "active" },
            { id: "diff", label: "Clean Parity Diff", sublabel: "Zero false positives", kind: "worker", x: 58, y: 50, status: "success", badge: "Exact Match" },
            { id: "cut", label: "Confident Cutover", sublabel: "400/400 verified", kind: "analytics", x: 88, y: 50, status: "success" },
          ],
          edges: [
            { id: "e1", from: "wm", to: "diff", active: true, variant: "fast", packets: 2 },
            { id: "e2", from: "dec", to: "diff", active: true, variant: "fast", packets: 2 },
            { id: "e3", from: "diff", to: "cut", active: true, variant: "fast", packets: 2 },
          ],
          metrics: [
            { label: "False Positives", value: "0", tone: "good" },
            { label: "Precision", value: "Exact (Cents)", tone: "good" },
            { label: "Cutoff Window", value: "T - 1 hr", tone: "neutral" },
            { label: "Confidence", value: "100%", tone: "good" },
          ],
        },
        {
          id: "s4",
          chapter: "recap",
          title: "Zero-Downtime Migration Playbook",
          description: "Dual-write, backfill, prove parity for 7 days, flip the alias, and keep a 14-day warm rollback.",
          body: [
            "Successful warehouse migrations treat cutover as a non-event. By the time you flip the BI alias, both systems have already produced identical numbers across all 400 models for a full week.",
            "Only decommission Legacy Redshift after 14 days of clean production operation and after verifying via query logs that zero stray Python scripts or service accounts are still connecting to the old endpoint.",
          ],
          keyIdea: "Shadow parity turns a high-risk migration into a reversible 10-second DNS/alias flip.",
          callout: {
            kind: "insight",
            title: "Audit Stray Connections Before Shutdown",
            text: "Revoke BI/user permissions on Legacy Redshift 48 hours before terminating the cluster to catch any forgotten cron jobs while the data is still intact.",
          },
          takeaways: [
            "Follow the 4-phase playbook: Dual-Write -> 80 TB Bulk Backfill -> 7-Day Automated Parity -> Alias Cutover.",
            "Compare `COUNT(*)`, `SUM()` in `DECIMAL`/cents, and row checksums bounded by a closed-hour watermark.",
            "Keep the legacy warehouse warm for 14 days post-cutover for a 10-second rollback safety net.",
          ],
          nodes: [
            { id: "p1", label: "1. Dual-Write + Backfill", sublabel: "80 TB synced", kind: "queue", x: 18, y: 50, status: "success" },
            { id: "p2", label: "2. 7-Day Parity", sublabel: "400/400 match", kind: "worker", x: 52, y: 50, status: "success" },
            { id: "p3", label: "3. Alias Cutover", sublabel: "0s BI downtime", kind: "analytics", x: 84, y: 50, status: "success", badge: "Complete" },
          ],
          edges: [
            { id: "e1", from: "p1", to: "p2", active: true, variant: "fast", packets: 2 },
            { id: "e2", from: "p2", to: "p3", active: true, variant: "fast", packets: 2 },
          ],
          metrics: [
            { label: "BI Downtime", value: "0 sec", tone: "good" },
            { label: "Models Verified", value: "400 / 400", tone: "good" },
            { label: "Rollback Time", value: "10 sec", tone: "good" },
            { label: "Query Speedup", value: "3.2x", tone: "good" },
          ],
        },
      ],
    },
    {
      slug: "finops-cutting-warehouse-costs",
      moduleId: "whole-pipelines",
      number: 26,
      title: "FinOps: Cutting Warehouse Costs by 60%",
      durationMin: 9,
      difficulty: "Intermediate",
      scenario: "Your monthly cloud warehouse bill jumped from $18k to $52k. Where is the money going, and how do you cut it by 60% without slowing teams down?",
      youWillLearn: [
        "How auto-suspend, warehouse right-sizing, and query timeouts stop idle burn",
        "Converting full-refresh dbt models to incremental + clustering keys",
        "Separating ad-hoc BI compute from scheduled ETL compute",
      ],
      deepDive: {
        overview:
          "In cloud data warehouses (Snowflake, BigQuery, Databricks SQL), storage is cheap (~$23/TB-month) while compute and full-table scans dominate 85–95% of the bill. FinOps engineering relies on profiling `QUERY_HISTORY` to eliminate the top 10% of wasteful workloads—typically oversized clusters idling between hourly runs, full-refresh dbt models rescanning multi-terabyte tables, and unclustered tables missing partition pruning.",
        productionCode: {
          title: "Snowflake FinOps: Auto-Suspend, Statement Timeout & Clustered Incremental",
          language: "sql",
          code: `-- 1. Right-size & auto-suspend ETL warehouse (cuts ~70% idle burn)
ALTER WAREHOUSE etl_wh SET
    WAREHOUSE_SIZE = 'MEDIUM'
    AUTO_SUSPEND = 60
    AUTO_RESUME = TRUE
    STATEMENT_TIMEOUT_IN_SECONDS = 300;

-- 2. Add clustering key so BI date-range filters prune 95% of micro-partitions
ALTER TABLE analytics.fct_events CLUSTER BY (TO_DATE(event_ts), tenant_id);

-- 3. Top 5 costliest queries in the last 7 days
SELECT query_text, warehouse_name,
       SUM(total_elapsed_time) / 1000 AS total_sec,
       SUM(bytes_scanned) / 1e12 AS tb_scanned
FROM snowflake.account_usage.query_history
WHERE start_time >= DATEADD(day, -7, CURRENT_TIMESTAMP())
GROUP BY 1, 2
ORDER BY total_sec DESC
LIMIT 5;`,
        },
        tradeoffs: [
          {
            option: "Aggressive Auto-Suspend (60s) + Separate BI & ETL Warehouses",
            pros: "Eliminates idle compute burn while isolating scheduled ETL from ad-hoc BI spikes.",
            cons: "First query after suspend pays a ~1–3 second cold-start, and its local SSD disk cache is cleared.",
          },
          {
            option: "Convert Top Models to Incremental + Clustering Keys",
            pros: "Cuts bytes scanned per run by 85–95% and speeds up downstream dashboards simultaneously.",
            cons: "Adds incremental `MERGE` complexity and background automatic clustering credits on high-churn tables.",
          },
        ],
        pitfalls: [
          "Setting `AUTO_SUSPEND = 60` on a high-frequency BI warehouse that gets a query every 50 seconds—it never suspends, or worse, clears SSD cache right before dashboards refresh.",
          "Clustering a table on a high-cardinality UUID column instead of `(event_date, tenant_id)`, wasting clustering credits with zero pruning benefit.",
          "Using `SELECT *` in scheduled dbt models or BI extracts on wide 200-column Parquet/Snowflake tables, defeating columnar projection.",
        ],
      },
      steps: [
        {
          id: "s1",
          chapter: "problem",
          title: "Audit: The 3 Biggest Money Leaks",
          description: "Profiling query history reveals: (1) XL cluster left running 24/7 for 5-min hourly jobs, (2) full-refresh dbt scans, (3) unclustered 10 TB tables.",
          body: [
            "Querying `ACCOUNT_USAGE.QUERY_HISTORY` shows that storage is only $2,400/mo of the $52,000 bill—compute is $49,600/mo. An X-Large warehouse (16 credits/hr) was configured with `AUTO_SUSPEND = 3600` (1 hour), so a 5-minute hourly dbt job keeps the XL cluster billed for 100% of the day ($22k/mo).",
            "Meanwhile, 15 `materialized='table'` dbt models run full-refresh `SELECT`s across an unclustered 10 TB events table every hour, scanning 840 GB per query on average ($19k/mo). Ad-hoc BI queries with no timeout occasionally run 4-hour cross-joins.",
          ],
          keyIdea: "80% of warehouse spend usually comes from 10% of poorly configured jobs.",
          callout: {
            kind: "math",
            title: "Idle Burn Math",
            text: "An XL warehouse (16 credits/hr at ~$3/credit = $48/hr) running 24/7 costs $34,560/mo even if actual queries only use 12% of that time.",
          },
          nodes: [
            { id: "idle", label: "24/7 XL Cluster", sublabel: "Idle 70% of day", kind: "worker", x: 20, y: 26, status: "error", badge: "$22k/mo" },
            { id: "full", label: "Full-Refresh dbt", sublabel: "Rescans 10 TB/hr", kind: "database", x: 20, y: 74, status: "error", badge: "$19k/mo" },
            { id: "bill", label: "Monthly Bill", sublabel: "$52,000 / mo", kind: "alert", x: 76, y: 50, status: "error", badge: "Over Budget" },
          ],
          edges: [
            { id: "e1", from: "idle", to: "bill", active: true, variant: "error", packets: 3 },
            { id: "e2", from: "full", to: "bill", active: true, variant: "error", packets: 3 },
          ],
          metrics: [
            { label: "Monthly Spend", value: "$52,000", tone: "bad" },
            { label: "Idle Compute", value: "70%", tone: "bad" },
            { label: "Bytes / Query", value: "840 GB avg", tone: "bad" },
            { label: "Runaway Queries", value: "No timeout", tone: "warn" },
          ],
        },
        {
          id: "s2",
          chapter: "walkthrough",
          title: "Apply the 3 FinOps Levers",
          description: "1) Auto-suspend after 60s. 2) Convert top 15 models to incremental + cluster by date. 3) Enforce 5-min statement timeout on ad-hoc BI.",
          body: [
            "First, downsize the ETL warehouse from XL to Medium (4x fewer credits/hr) and set `AUTO_SUSPEND = 60`. Because hourly jobs finish in ~6 minutes, the cluster now bills for ~7 minutes/hour instead of 60 minutes/hour—an immediate 88% drop in idle spend.",
            "Second, convert the top 15 full-refresh dbt models to `incremental` with a 3-day lookback and cluster the 10 TB events table by `(TO_DATE(event_ts), tenant_id)`. Partition pruning drops average bytes scanned from 840 GB to 42 GB (-95%), making queries 2.1x faster while cutting the bill from $52k to $19.5k/mo (-62%).",
          ],
          keyIdea: "Storage is cheap ($23/TB); compute & unnecessary scans are where bills explode.",
          callout: {
            kind: "insight",
            title: "Separate BI and ETL Compute",
            text: "Put scheduled dbt on `etl_wh` (60s auto-suspend) and dashboards on `bi_wh` (5-min auto-suspend to keep SSD cache warm during business hours).",
          },
          nodes: [
            { id: "auto", label: "Auto-Suspend 60s", sublabel: "Right-sized M", kind: "worker", x: 20, y: 26, status: "success", badge: "-70% Idle" },
            { id: "inc", label: "Incremental + Cluster", sublabel: "Prunes 95% bytes", kind: "storage", x: 20, y: 74, status: "success", badge: "-85% Scan" },
            { id: "bill", label: "New Monthly Bill", sublabel: "$19,500 / mo", kind: "analytics", x: 76, y: 50, status: "success", badge: "-62% Saved" },
          ],
          edges: [
            { id: "e1", from: "auto", to: "bill", active: true, variant: "fast", packets: 2 },
            { id: "e2", from: "inc", to: "bill", active: true, variant: "fast", packets: 2 },
          ],
          metrics: [
            { label: "Monthly Spend", value: "$19,500", tone: "good" },
            { label: "Savings", value: "62% ($32.5k/mo)", tone: "good" },
            { label: "Query Speed", value: "2.1x faster", tone: "good" },
            { label: "SLA Impact", value: "Improved", tone: "good" },
          ],
        },
        {
          id: "s3",
          chapter: "edge-case",
          title: "Edge Case: Over-Suspending Cache & Disk Spilling",
          description: "When can shrinking a warehouse or setting a 60-second auto-suspend actually increase your bill instead of lowering it?",
          body: [
            "Downsizing too aggressively (e.g., from Large to X-Small for a 500 GB join) causes the query to run out of RAM and spill intermediate hash tables to remote S3/blob storage. Remote disk spilling can slow a 2-minute query into a 25-minute crawl—costing 3x more credits on a smaller cluster than running it cleanly in RAM on a Medium or Large.",
            "Similarly, setting `AUTO_SUSPEND = 60` on a user-facing BI warehouse wipes the local NVMe SSD cache every time analysts take a 2-minute coffee break, forcing the next dashboard load to re-read Parquet files from S3.",
          ],
          keyIdea: "Watch remote disk spill and SSD cache hit rate—smaller is only cheaper when data fits in memory.",
          callout: {
            kind: "warning",
            title: "The Spill Trap",
            text: "Check `BYTES_SPILLED_TO_REMOTE_STORAGE` in `QUERY_HISTORY`. If it's >0 on a scheduled job, scale that specific job's warehouse up one size—it will often finish 4x faster and cost less.",
          },
          nodes: [
            { id: "xs", label: "Too-Small XS", sublabel: "Spills to S3 (25m)", kind: "worker", x: 20, y: 28, status: "error", badge: "3x Costlier" },
            { id: "med", label: "Right-Sized M", sublabel: "In-memory (2m)", kind: "worker", x: 20, y: 74, status: "success", badge: "Optimal" },
            { id: "bi", label: "BI Warehouse", sublabel: "5m suspend (cache warm)", kind: "cache", x: 60, y: 50, status: "success" },
            { id: "mon", label: "Resource Monitor", sublabel: "Alerts at 80% quota", kind: "alert", x: 88, y: 50, status: "active" },
          ],
          edges: [
            { id: "e1", from: "xs", to: "bi", label: "Avoid spill", active: false, variant: "error" },
            { id: "e2", from: "med", to: "bi", active: true, variant: "fast", packets: 2 },
            { id: "e3", from: "bi", to: "mon", active: true, variant: "normal", packets: 1 },
          ],
          metrics: [
            { label: "Remote Spill", value: "0 GB", tone: "good" },
            { label: "SSD Cache Hit", value: "88%", tone: "good" },
            { label: "Budget Guard", value: "Resource Monitor", tone: "good" },
            { label: "Cost / Query", value: "Minimized", tone: "good" },
          ],
        },
        {
          id: "s4",
          chapter: "recap",
          title: "Warehouse FinOps Recap",
          description: "Cut bills by 60%+ by attacking idle compute, full-table scans, and runaway queries—with telemetry to prove it.",
          body: [
            "Warehouse FinOps is a continuous loop: profile `QUERY_HISTORY` weekly to rank workloads by `credits_used` and `bytes_spilled_to_remote_storage`, then apply targeted fixes rather than blanket restrictions.",
            "Combining 60s auto-suspend on ETL, incremental + clustered dbt models, statement timeouts, and Resource Monitors keeps monthly spend predictable without slowing down product or analytics teams.",
          ],
          keyIdea: "Eliminate idle burn and unnecessary scans first; never sacrifice in-memory execution just to use a smaller tier.",
          callout: {
            kind: "insight",
            title: "Tag Every Query",
            text: "Use `QUERY_TAG` in dbt and Airflow (`team:growth`, `model:fct_orders`) so you can attribute every dollar of warehouse spend to a specific team and DAG.",
          },
          takeaways: [
            "Profile `QUERY_HISTORY` to find the top 10% of queries driving 80% of compute and bytes scanned.",
            "Set `AUTO_SUSPEND = 60` on ETL warehouses, enforce `STATEMENT_TIMEOUT`, and separate BI compute to keep SSD caches warm.",
            "Convert full-refresh dbt models to incremental, cluster by `(date, tenant_id)`, and watch `BYTES_SPILLED_TO_REMOTE_STORAGE`.",
          ],
          nodes: [
            { id: "prof", label: "Query History Audit", sublabel: "Top 10% offenders", kind: "analytics", x: 18, y: 50, status: "active" },
            { id: "fix", label: "Auto-Suspend + Cluster", sublabel: "No spill, 95% pruned", kind: "worker", x: 52, y: 50, status: "success" },
            { id: "save", label: "$19.5k / mo Bill", sublabel: "62% cost reduction", kind: "database", x: 84, y: 50, status: "success", badge: "-$32.5k/mo" },
          ],
          edges: [
            { id: "e1", from: "prof", to: "fix", active: true, variant: "fast", packets: 2 },
            { id: "e2", from: "fix", to: "save", active: true, variant: "fast", packets: 2 },
          ],
          metrics: [
            { label: "Cost Reduction", value: "62%", tone: "good" },
            { label: "Monthly Savings", value: "$32,500", tone: "good" },
            { label: "Query Speed", value: "2.1x faster", tone: "good" },
            { label: "Attribution", value: "100% Tagged", tone: "good" },
          ],
        },
      ],
    },
  ],
};

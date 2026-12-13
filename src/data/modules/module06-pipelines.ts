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
      steps: [
        {
          id: "s1",
          title: "Edge Ingestion (200k GPS Pings/sec)",
          description: "Driver apps send Protobuf GPS pings to an API Gateway, which produces into a 64-partition Kafka topic keyed by city_h3_cell.",
          keyIdea: "Keying by H3 geo-cell co-locates nearby drivers for fast spatial windows.",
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
          title: "Hot Path: Flink Surge + Redis",
          description: "Flink computes 30s sliding windows of supply vs. demand per H3 cell and writes surge multipliers to Redis for <5ms app reads.",
          keyIdea: "Never query an analytical warehouse for live user-facing pricing.",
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
          title: "Cold Path: Lakehouse + Compaction",
          description: "In parallel, Kafka Connect / Flink sinks raw events into Iceberg on S3, compacted hourly for ETA ML model training.",
          keyIdea: "Single Kafka backbone serves both real-time serving and batch ML.",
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
      steps: [
        {
          id: "s1",
          title: "Bronze: Raw Immutable Landing",
          description: "Debezium CDC (orders) + Snowplow (clicks) + Stripe webhooks land in Bronze Iceberg tables with zero transformation.",
          keyIdea: "Never transform in Bronze — if a bug happens downstream, you can always replay Bronze.",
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
          title: "Silver & Gold: dbt Conformance → Marts",
          description: "dbt deduplicates CDC events into Silver Star Schema, runs data quality tests, and builds Gold OBT marts for Finance & Growth.",
          keyIdea: "Medallion layers isolate raw ingestion noise from executive metrics.",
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
        "The 4-phase Dual-Write → Backfill → Shadow Parity → Cutover playbook",
        "Automated row-count and aggregate hash parity checks",
        "Using views/DNS aliases for instant rollback during cutover",
      ],
      steps: [
        {
          id: "s1",
          title: "Dual-Write + Historical Backfill",
          description: "Keep Legacy Redshift live for BI while mirroring ingestion to the New Warehouse and backfilling 80 TB of history.",
          keyIdea: "Never do a 'big bang' weekend cutover without shadow validation.",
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
          title: "Automated Parity Diff → Alias Cutover",
          description: "Data-diff compares row counts and SUM() hashes across all 400 models. Once 100% match for 7 days, flip the BI connection alias.",
          keyIdea: "Keep Legacy warm for 14 days so rollback is a 10-second alias flip.",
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
      steps: [
        {
          id: "s1",
          title: "Audit: The 3 Biggest Money Leaks",
          description: "Profiling query history reveals: (1) XL cluster left running 24/7 for 5-min hourly jobs, (2) full-refresh dbt scans, (3) unclustered 10 TB tables.",
          keyIdea: "80% of warehouse spend usually comes from 10% of poorly configured jobs.",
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
          title: "Apply the 3 FinOps Levers",
          description: "1) Auto-suspend after 60s. 2) Convert top 15 models to incremental + cluster by date. 3) Enforce 5-min statement timeout on ad-hoc BI.",
          keyIdea: "Storage is cheap ($23/TB); compute & unnecessary scans are where bills explode.",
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
      ],
    },
  ],
};


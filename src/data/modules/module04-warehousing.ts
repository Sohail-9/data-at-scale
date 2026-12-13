import type { Module } from "@/types/curriculum";

export const module04Warehousing: Module = {
  id: "warehousing-modeling",
  number: "04",
  title: "Warehousing & Modeling",
  subtitle: "OLAP engines, dimensional modeling vs. OBT, dbt incremental merges, and SCD Type 2 history.",
  accentColor: "#d97706",
  lessons: [
    {
      slug: "oltp-vs-olap",
      moduleId: "warehousing-modeling",
      number: 16,
      title: "OLTP vs. OLAP Engines",
      durationMin: 7,
      difficulty: "Beginner",
      scenario: "Product engineers run an annual revenue query on production Postgres and take down checkout for 4 minutes. Why?",
      youWillLearn: [
        "Why OLTP (Postgres/MySQL) optimizes for single-row B-Tree lookups and ACID writes",
        "Why OLAP (Snowflake/ClickHouse/DuckDB) optimizes for vectorized columnar scans",
        "Why separating OLTP and OLAP workloads is non-negotiable at scale",
      ],
      steps: [
        {
          id: "s1",
          title: "OLTP: B-Tree Point Lookups",
          description: "Postgres excels at 'SELECT * FROM orders WHERE id = 8821' using B-Tree indexes in < 2 ms, locking only 1 row.",
          keyIdea: "OLTP = High concurrency, tiny row-level reads & writes.",
          nodes: [
            { id: "app", label: "Checkout API", sublabel: "10k QPS", kind: "client", x: 18, y: 50, status: "active" },
            { id: "oltp", label: "Postgres (OLTP)", sublabel: "Row-store + B-Tree", kind: "database", x: 54, y: 50, status: "success", badge: "1.8 ms" },
            { id: "disk", label: "WAL + Heap", sublabel: "Random 8KB pages", kind: "storage", x: 86, y: 50, status: "success" },
          ],
          edges: [
            { id: "e1", from: "app", to: "oltp", label: "Point lookup", active: true, variant: "fast", packets: 3 },
            { id: "e2", from: "oltp", to: "disk", active: true, variant: "fast", packets: 2 },
          ],
          metrics: [
            { label: "Query Type", value: "Point Lookup", tone: "good" },
            { label: "Rows Touched", value: "1", tone: "good" },
            { label: "Latency", value: "1.8 ms", tone: "good" },
            { label: "Concurrency", value: "10,000+ QPS", tone: "good" },
          ],
        },
        {
          id: "s2",
          title: "Analytical Scan Starves OLTP",
          description: "Running SUM(amount) GROUP BY country forces Postgres to sequentially read 500M rows, evicting hot checkout pages from buffer pool RAM.",
          keyIdea: "Never run full-table analytical scans on your transactional primary.",
          nodes: [
            { id: "app", label: "Checkout API", sublabel: "Timing out!", kind: "client", x: 18, y: 26, status: "error" },
            { id: "bi", label: "BI Report", sublabel: "500M row scan", kind: "analytics", x: 18, y: 74, status: "warning" },
            { id: "oltp", label: "Postgres (OLTP)", sublabel: "Buffer cache thrash", kind: "database", x: 64, y: 50, status: "error", badge: "99% I/O" },
          ],
          edges: [
            { id: "e1", from: "app", to: "oltp", active: true, variant: "error", packets: 2 },
            { id: "e2", from: "bi", to: "oltp", label: "Full table scan", active: true, variant: "bottleneck", packets: 4 },
          ],
          metrics: [
            { label: "Buffer Hit Rate", value: "12% (Thrashed)", tone: "bad" },
            { label: "Checkout p99", value: "4,800 ms", tone: "bad" },
            { label: "Report Time", value: "4 min", tone: "bad" },
            { label: "Isolation", value: "Broken", tone: "bad" },
          ],
        },
        {
          id: "s3",
          title: "OLAP Warehouse: Vectorized Columnar",
          description: "Offload analytics via CDC to an OLAP engine (Snowflake/ClickHouse/BigQuery). Columnar SIMD execution scans 500M rows in 1.1s.",
          keyIdea: "OLAP = Low concurrency, massive columnar scans & aggregations.",
          nodes: [
            { id: "bi", label: "BI Report", sublabel: "500M row agg", kind: "analytics", x: 18, y: 50, status: "active" },
            { id: "olap", label: "OLAP Engine", sublabel: "Vectorized SIMD", kind: "worker", x: 54, y: 50, status: "success", badge: "1.1 s" },
            { id: "col", label: "Columnar Storage", sublabel: "S3 Parquet/Blocks", kind: "storage", x: 86, y: 50, status: "success" },
          ],
          edges: [
            { id: "e1", from: "bi", to: "olap", label: "SQL", active: true, variant: "fast", packets: 2 },
            { id: "e2", from: "olap", to: "col", label: "2 cols only", active: true, variant: "fast", packets: 3 },
          ],
          metrics: [
            { label: "Prod OLTP Impact", value: "0%", tone: "good" },
            { label: "Scan Speed", value: "500M rows / s", tone: "good" },
            { label: "Report Time", value: "1.1 s", tone: "good" },
            { label: "Compression", value: "8x", tone: "good" },
          ],
        },
      ],
    },
    {
      slug: "star-schema-vs-obt",
      moduleId: "warehousing-modeling",
      number: 17,
      title: "Star Schema vs. One Big Table (OBT)",
      durationMin: 8,
      difficulty: "Intermediate",
      scenario: "Your BI tool joins 6 normalized tables on every dashboard filter, costing $4,000/month. Should you keep Star Schema or denormalize into One Big Table?",
      youWillLearn: [
        "How Star Schema separates immutable Facts from mutable Dimensions",
        "Why OBT eliminates runtime JOINs for faster BI queries on columnar warehouses",
        "The storage & update trade-off between Star Schema and OBT",
      ],
      steps: [
        {
          id: "s1",
          title: "Star Schema: Normalized Facts + Dims",
          description: "fact_orders stores only foreign keys (customer_id, product_id, date_id). Updating a customer's tier touches 1 row in dim_customers.",
          keyIdea: "Star Schema minimizes duplication and makes dimension updates cheap.",
          nodes: [
            { id: "d1", label: "dim_customers", sublabel: "1M rows", kind: "database", x: 20, y: 24, status: "active" },
            { id: "d2", label: "dim_products", sublabel: "50k rows", kind: "database", x: 20, y: 76, status: "active" },
            { id: "fact", label: "fact_orders", sublabel: "500M rows", kind: "storage", x: 56, y: 50, status: "active" },
            { id: "bi", label: "BI Dashboard", sublabel: "Runtime JOINs", kind: "analytics", x: 88, y: 50, status: "warning" },
          ],
          edges: [
            { id: "e1", from: "d1", to: "fact", label: "Join", active: true, variant: "normal", packets: 2 },
            { id: "e2", from: "d2", to: "fact", label: "Join", active: true, variant: "normal", packets: 2 },
            { id: "e3", from: "fact", to: "bi", active: true, variant: "bottleneck", packets: 3 },
          ],
          metrics: [
            { label: "Storage Size", value: "Smallest (1x)", tone: "good" },
            { label: "Dim Update", value: "1 row", tone: "good" },
            { label: "BI Query Time", value: "6.8 s (Joins)", tone: "warn" },
            { label: "Governance", value: "Single Source", tone: "good" },
          ],
        },
        {
          id: "s2",
          title: "One Big Table (OBT): Pre-Joined Mart",
          description: "dbt pre-joins fact_orders + dimensions into obt_orders during ETL. BI dashboards query 1 flat wide table with zero JOINs.",
          keyIdea: "Modern pattern: model in Star Schema (Silver), serve OBT marts (Gold) to BI.",
          nodes: [
            { id: "dbt", label: "dbt Silver → Gold", sublabel: "Pre-joins once", kind: "worker", x: 20, y: 50, status: "active" },
            { id: "obt", label: "obt_orders", sublabel: "45 cols · Zstd", kind: "storage", x: 56, y: 50, status: "success", badge: "0 Runtime Joins" },
            { id: "bi", label: "BI Dashboard", sublabel: "Sub-second!", kind: "analytics", x: 88, y: 50, status: "success" },
          ],
          edges: [
            { id: "e1", from: "dbt", to: "obt", label: "Materialize", active: true, variant: "normal", packets: 2 },
            { id: "e2", from: "obt", to: "bi", label: "Direct scan", active: true, variant: "fast", packets: 3 },
          ],
          metrics: [
            { label: "Storage Size", value: "1.4x (Compressed)", tone: "neutral" },
            { label: "Runtime Joins", value: "0", tone: "good" },
            { label: "BI Query Time", value: "0.7 s", tone: "good" },
            { label: "Warehouse Cost", value: "-55%", tone: "good" },
          ],
        },
      ],
    },
    {
      slug: "incremental-merges",
      moduleId: "warehousing-modeling",
      number: 18,
      title: "Incremental Merges (dbt Style)",
      durationMin: 8,
      difficulty: "Intermediate",
      scenario: "Rebuilding a 2-billion-row orders model from scratch every hour takes 45 minutes and burns $1,200/day.",
      youWillLearn: [
        "Full-refresh vs. Incremental materialization",
        "How lookback windows (e.g., last 3 days) catch late-updating records",
        "Why partition-filtered MERGE prevents full-table scans on the target",
      ],
      steps: [
        {
          id: "s1",
          title: "Full Refresh: Rebuilds Entire History",
          description: "Every hourly run executes CREATE OR REPLACE TABLE, scanning and rewriting all 2 billion rows even though 99.9% didn't change.",
          keyIdea: "Full refresh scales linearly O(Total History) — eventually it breaks.",
          nodes: [
            { id: "src", label: "2B Raw Rows", sublabel: "All 5 years", kind: "storage", x: 18, y: 50, status: "error" },
            { id: "dbt", label: "dbt Full Refresh", sublabel: "Rewrites 100%", kind: "worker", x: 52, y: 50, status: "error", badge: "45 min / run" },
            { id: "tgt", label: "fct_orders", sublabel: "2B rows replaced", kind: "database", x: 84, y: 50, status: "warning" },
          ],
          edges: [
            { id: "e1", from: "src", to: "dbt", label: "400 GB", active: true, variant: "error", packets: 5 },
            { id: "e2", from: "dbt", to: "tgt", label: "400 GB", active: true, variant: "error", packets: 5 },
          ],
          metrics: [
            { label: "Bytes Processed", value: "400 GB / hr", tone: "bad" },
            { label: "Run Time", value: "45 min", tone: "bad" },
            { label: "Daily Cost", value: "$1,200", tone: "bad" },
            { label: "Scaling", value: "O(Total)", tone: "bad" },
          ],
        },
        {
          id: "s2",
          title: "Incremental MERGE + Lookback Window",
          description: "Filter source to updated_at >= MAX(updated_at) - 3 days. Prune target partitions to only those 3 days, then MERGE by order_id.",
          keyIdea: "Incremental scales O(Daily Delta) instead of O(Total History).",
          nodes: [
            { id: "src", label: "3-Day Delta", sublabel: "2M changed rows", kind: "storage", x: 18, y: 50, status: "success" },
            { id: "dbt", label: "dbt Incremental", sublabel: "Partitioned MERGE", kind: "worker", x: 52, y: 50, status: "success", badge: "35 sec" },
            { id: "tgt", label: "fct_orders", sublabel: "Only 3 parts touched", kind: "database", x: 84, y: 50, status: "success" },
          ],
          edges: [
            { id: "e1", from: "src", to: "dbt", label: "450 MB", active: true, variant: "fast", packets: 2 },
            { id: "e2", from: "dbt", to: "tgt", label: "Upsert 3 days", active: true, variant: "fast", packets: 2 },
          ],
          metrics: [
            { label: "Bytes Processed", value: "450 MB / hr", tone: "good" },
            { label: "Run Time", value: "35 sec", tone: "good" },
            { label: "Daily Cost", value: "$18 (-98%)", tone: "good" },
            { label: "Scaling", value: "O(Delta)", tone: "good" },
          ],
        },
      ],
    },
    {
      slug: "scd-type-2",
      moduleId: "warehousing-modeling",
      number: 19,
      title: "Slowly Changing Dimensions (SCD Type 2)",
      durationMin: 8,
      difficulty: "Intermediate",
      scenario: "A customer upgrades from Free to Enterprise in June. Finance asks: 'How much revenue came from Free vs. Enterprise users in May?'",
      youWillLearn: [
        "Why Type 1 (overwrite) destroys historical accuracy",
        "How Type 2 preserves full history using valid_from, valid_to, and is_current",
        "How point-in-time joins match orders to the customer's tier at order time",
      ],
      steps: [
        {
          id: "s1",
          title: "SCD Type 1: Overwrites History (Wrong!)",
          description: "Overwriting tier='Enterprise' in place makes all of May's orders retroactively look like Enterprise revenue.",
          keyIdea: "Type 1 loses the past whenever a dimension attribute changes.",
          nodes: [
            { id: "chg", label: "June Upgrade", sublabel: "Free -> Enterprise", kind: "client", x: 18, y: 50, status: "warning" },
            { id: "dim", label: "dim_customer", sublabel: "tier = Enterprise", kind: "database", x: 52, y: 50, status: "error", badge: "History Lost" },
            { id: "fin", label: "May Audit", sublabel: "Shows Enterprise!", kind: "analytics", x: 84, y: 50, status: "error" },
          ],
          edges: [
            { id: "e1", from: "chg", to: "dim", label: "UPDATE in place", active: true, variant: "error", packets: 2 },
            { id: "e2", from: "dim", to: "fin", label: "Wrong May tier", active: true, variant: "error", packets: 2 },
          ],
          metrics: [
            { label: "May Accuracy", value: "Corrupted", tone: "bad" },
            { label: "History Kept", value: "0 versions", tone: "bad" },
            { label: "Row Count", value: "1", tone: "neutral" },
            { label: "Audit Safe", value: "No", tone: "bad" },
          ],
        },
        {
          id: "s2",
          title: "SCD Type 2: Close Old Row, Insert New Row",
          description: "Set valid_to='2026-06-01', is_current=false on the Free row, and insert a new row with valid_from='2026-06-01', is_current=true.",
          keyIdea: "Point-in-time join: order_ts BETWEEN valid_from AND valid_to.",
          nodes: [
            { id: "v1", label: "Row v1: Free", sublabel: "May 1 → Jun 1 (false)", kind: "storage", x: 35, y: 30, status: "idle", badge: "Historical" },
            { id: "v2", label: "Row v2: Enterprise", sublabel: "Jun 1 → ∞ (true)", kind: "storage", x: 35, y: 72, status: "success", badge: "is_current" },
            { id: "fin", label: "May Query", sublabel: "Matches Row v1", kind: "analytics", x: 80, y: 50, status: "success" },
          ],
          edges: [
            { id: "e1", from: "v1", to: "fin", label: "May -> Free", active: true, variant: "fast", packets: 2 },
            { id: "e2", from: "v2", to: "fin", active: false, variant: "dashed" },
          ],
          metrics: [
            { label: "May Accuracy", value: "100% Exact", tone: "good" },
            { label: "History Kept", value: "Full Lineage", tone: "good" },
            { label: "dbt Tool", value: "dbt snapshots", tone: "good" },
            { label: "Audit Safe", value: "Yes", tone: "good" },
          ],
        },
      ],
    },
  ],
};


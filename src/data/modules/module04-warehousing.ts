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
      deepDive: {
        overview:
          "Row-oriented OLTP engines (Postgres, MySQL) store all columns of a row together in 8–16 KB heap pages so single-row inserts and B-Tree lookups touch minimal disk blocks. Columnar OLAP engines (Snowflake, BigQuery, ClickHouse, DuckDB) transpose data so each column sits contiguously on disk—enabling 8–10x dictionary/RLE compression, zone-map min/max pruning, and SIMD vectorized scans.",
        productionCode: {
          title: "ClickHouse / DuckDB Columnar Aggregation vs. OLTP Row Scan",
          language: "sql",
          code: `-- In OLAP (Snowflake/ClickHouse/DuckDB), reading 2 of 80 columns
-- skips 97.5% of disk I/O and prunes micro-partitions via min/max metadata.
SELECT
  country_code,
  DATE_TRUNC('month', created_at) AS revenue_month,
  SUM(amount_cents) / 100.0 AS gross_revenue_usd,
  COUNT(*) AS order_count
FROM analytics.fact_orders
WHERE created_at >= DATE '2026-01-01'
  AND created_at <  DATE '2027-01-01'
GROUP BY 1, 2
ORDER BY 3 DESC;`,
        },
        tradeoffs: [
          {
            option: "Dedicated OLAP Warehouse (Snowflake / BigQuery / ClickHouse)",
            pros: "Vectorized columnar scans, zero impact on production OLTP, elastic compute scaling for multi-TB aggregations.",
            cons: "Requires CDC or batch ELT pipeline (seconds to minutes of sync lag) and separate storage/compute billing.",
          },
          {
            option: "OLTP Read Replica for Analytics",
            pros: "Zero ETL code; queries run against familiar Postgres SQL with sub-second replication lag.",
            cons: "Still row-oriented (reads all 80 columns), suffers replication lag/VACUUM conflicts on long queries, and hits a single-node ceiling.",
          },
        ],
        pitfalls: [
          "Running `SELECT *` in BI tools against a 120-column Snowflake or BigQuery table—destroying column pruning and multiplying scan cost by 20x.",
          "Using an OLAP warehouse like Snowflake or BigQuery for 5,000 QPS user-facing point lookups (`WHERE user_id = ?`), where query compilation overhead yields 200–800 ms latency.",
          "Pointing Metabase/Looker at a Postgres read replica with `max_standby_streaming_delay = 30s`, causing BI queries to either get killed mid-flight or stall WAL replay.",
        ],
      },
      steps: [
        {
          id: "s1",
          title: "OLTP: B-Tree Point Lookups",
          chapter: "walkthrough",
          description: "Postgres excels at 'SELECT * FROM orders WHERE id = 8821' using B-Tree indexes in < 2 ms, locking only 1 row.",
          keyIdea: "OLTP = High concurrency, tiny row-level reads & writes.",
          body: [
            "In a row-oriented engine like Postgres, all 40 columns of order `#8821` live side-by-side inside a single 8 KB heap page. Traversing a 4-level B-Tree index takes ~3–4 page lookups (often cached in RAM) and returns the full order record in 1.8 ms.",
            "This layout is ideal for 10,000+ QPS transactional workloads—checkout, inventory decrements, and user profile updates—where each request touches 1 to 10 rows with strict ACID row-level locking.",
          ],
          callout: {
            kind: "insight",
            title: "Why Row-Stores Win Single-Row Reads",
            text: "Reconstructing a 40-column row in a columnar store requires 40 separate column-block seeks; in Postgres, all 40 columns come back in a single 8 KB page read.",
          },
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
          chapter: "problem",
          description: "Running SUM(amount) GROUP BY country forces Postgres to sequentially read 500M rows, evicting hot checkout pages from buffer pool RAM.",
          keyIdea: "Never run full-table analytical scans on your transactional primary.",
          body: [
            "When an engineer runs `SELECT country, SUM(amount) FROM orders GROUP BY 1`, Postgres has no choice but to scan all 500M rows. Because columns are interleaved in row pages, Postgres must read every column—including `shipping_notes` and `metadata_json`—pulling ~400 GB through its `shared_buffers`.",
            "That 400 GB sequential flood evicts the hot B-Tree index pages and active customer rows that checkout needs, collapsing buffer cache hit rate from 99% to 12% and spiking checkout p99 latency to 4.8 seconds.",
          ],
          callout: {
            kind: "warning",
            title: "Buffer Pool Thrashing",
            text: "Even if the analytical query is read-only, saturating disk IOPS and evicting `shared_buffers` RAM causes immediate write/checkout timeouts for every live user.",
          },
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
          chapter: "walkthrough",
          description: "Offload analytics via CDC to an OLAP engine (Snowflake/ClickHouse/BigQuery). Columnar SIMD execution scans 500M rows in 1.1s.",
          keyIdea: "OLAP = Low concurrency, massive columnar scans & aggregations.",
          body: [
            "Columnar warehouses store `country` and `amount` in separate, homogeneous files/blocks. Because all values in a block share the same data type, dictionary and RLE encoding compress 400 GB of raw rows down to ~50 GB, and the query touches only the 2 requested columns (~2.5 GB total).",
            "Modern OLAP engines process data in CPU-cache-friendly vectors of 1,024–4,096 values at a time using SIMD instructions, aggregating 500M rows in 1.1 seconds with zero impact on production Postgres.",
          ],
          callout: {
            kind: "math",
            title: "Column Pruning + Compression Math",
            text: "Reading 2 of 40 columns cuts I/O by 20x. Adding 8x columnar compression cuts disk/S3 bytes read by 160x (400 GB → 2.5 GB).",
          },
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
        {
          id: "s4",
          title: "Edge Case: SELECT * & Point Lookups on OLAP",
          chapter: "edge-case",
          description: "An app team points a high-QPS user-profile API at Snowflake, or runs SELECT * FROM events, causing 800 ms latency and huge bills.",
          keyIdea: "Columnar engines pay a steep penalty for SELECT * and high-concurrency single-row lookups.",
          body: [
            "OLAP engines are not drop-in replacements for OLTP. Every query sent to Snowflake or BigQuery incurs 100–300 ms of distributed planning, metadata lookup, and worker scheduling—making 5,000 QPS point lookups slow and expensive.",
            "Similarly, running `SELECT *` on a 150-column Parquet table forces the engine to decompress and stitch all 150 column streams back into rows, erasing the columnar I/O advantage.",
          ],
          callout: {
            kind: "warning",
            title: "Reverse Anti-Pattern",
            text: "Keep OLTP serving live app lookups (or use Redis/DynamoDB/Postgres); keep OLAP serving multi-million-row aggregations. Use ClickHouse/Pinot if you need high-QPS low-latency analytical serving.",
          },
          nodes: [
            { id: "api", label: "Profile API", sublabel: "5,000 QPS", kind: "client", x: 18, y: 50, status: "error" },
            { id: "olap", label: "Cloud Warehouse", sublabel: "250 ms planner", kind: "worker", x: 52, y: 50, status: "error", badge: "Queueing!" },
            { id: "col", label: "150 Columns", sublabel: "SELECT * stitch", kind: "storage", x: 84, y: 50, status: "warning" },
          ],
          edges: [
            { id: "e1", from: "api", to: "olap", label: "5k point queries", active: true, variant: "error", packets: 5 },
            { id: "e2", from: "olap", to: "col", label: "Reads all 150 cols", active: true, variant: "bottleneck", packets: 4 },
          ],
          metrics: [
            { label: "Point Lookup p99", value: "850 ms", tone: "bad" },
            { label: "Concurrency", value: "Throttled", tone: "bad" },
            { label: "Column Pruning", value: "0% (SELECT *)", tone: "bad" },
            { label: "Fix", value: "Route to OLTP/Cache", tone: "good" },
          ],
        },
        {
          id: "s5",
          title: "Recap: Right Engine for Each Workload",
          chapter: "recap",
          description: "Isolate transactional OLTP from analytical OLAP via CDC, and project only the columns each query needs.",
          keyIdea: "OLTP optimizes for row-level ACID speed; OLAP optimizes for columnar scan throughput.",
          body: [
            "Separating OLTP and OLAP protects live customer checkout from analytical scans while giving analysts sub-second aggregations over billions of rows.",
            "Stream changes from Postgres to your warehouse via CDC (Debezium/Fivetran), project explicit columns instead of `SELECT *`, and serve any user-facing analytics via pre-aggregated tables or a low-latency serving store.",
          ],
          callout: {
            kind: "insight",
            title: "Hybrid Transactional/Analytical (HTAP) Reality",
            text: "Even with modern lakehouse tables or DuckDB extensions, isolating compute pools between live OLTP traffic and ad-hoc BI remains essential for predictable p99 latency.",
          },
          takeaways: [
            "OLTP (Postgres/MySQL) uses row-oriented storage and B-Trees for < 5 ms point lookups and ACID writes.",
            "OLAP (Snowflake/BigQuery/ClickHouse) uses columnar storage and SIMD vectorization for billion-row scans.",
            "Never run unisolated BI scans on your transactional primary; replicate via CDC to an OLAP warehouse.",
            "Avoid `SELECT *` and high-QPS single-row lookups on cloud data warehouses.",
          ],
          nodes: [
            { id: "oltp", label: "Postgres (OLTP)", sublabel: "Checkout < 2ms", kind: "database", x: 20, y: 30, status: "success" },
            { id: "cdc", label: "CDC Pipeline", sublabel: "Zero-impact sync", kind: "queue", x: 52, y: 50, status: "active" },
            { id: "olap", label: "OLAP Warehouse", sublabel: "BI 1.1s scans", kind: "analytics", x: 84, y: 70, status: "success" },
          ],
          edges: [
            { id: "e1", from: "oltp", to: "cdc", label: "WAL", active: true, variant: "fast", packets: 2 },
            { id: "e2", from: "cdc", to: "olap", label: "Columnar", active: true, variant: "fast", packets: 3 },
          ],
          metrics: [
            { label: "OLTP p99", value: "1.8 ms", tone: "good" },
            { label: "BI Scan", value: "1.1 s", tone: "good" },
            { label: "Workload Isolation", value: "100%", tone: "good" },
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
      deepDive: {
        overview:
          "Kimball Star Schema normalizes entities into central Fact tables (events/transactions) and surrounding Dimension tables (customers, products), keeping updates cheap and governance clean. One Big Table (OBT) pre-joins those dimensions into wide denormalized marts during dbt runs—trading cheap columnar storage (1.3–1.5x after Zstd/RLE) to eliminate expensive distributed shuffle JOINs at BI query time.",
        productionCode: {
          title: "dbt Gold Mart — Pre-Joined OBT Model (Silver Star → Gold OBT)",
          language: "sql",
          code: `{{ config(
    materialized='incremental',
    unique_key='order_id',
    cluster_by=['order_date', 'customer_country']
) }}

SELECT
  f.order_id,
  f.order_date,
  f.net_revenue_usd,
  -- Pre-joined customer attributes (point-in-time or current)
  c.customer_id,
  c.customer_tier,
  c.customer_country,
  -- Pre-joined product attributes
  p.product_id,
  p.product_category,
  p.brand_name
FROM {{ ref('fct_orders') }} AS f
LEFT JOIN {{ ref('dim_customers') }} AS c ON f.customer_sk = c.customer_sk
LEFT JOIN {{ ref('dim_products') }}  AS p ON f.product_sk  = p.product_sk
{% if is_incremental() %}
WHERE f.order_date >= DATEADD('day', -3, CURRENT_DATE())
{% endif %}`,
        },
        tradeoffs: [
          {
            option: "Star Schema (Facts + Dimensions)",
            pros: "Single source of truth for dimensions; updating a customer attribute touches 1 row; zero grain ambiguity.",
            cons: "Every BI dashboard filter triggers multi-table runtime JOINs, network shuffles, and higher warehouse compute bills.",
          },
          {
            option: "One Big Table (OBT Marts)",
            pros: "Zero runtime JOINs in BI; 5–10x faster dashboard loads; columnar RLE/dictionary compression keeps storage overhead low (~1.4x).",
            cons: "Updating a historical dimension attribute requires rebuilding affected OBT partitions; easy to accidentally double-count metrics across mixed grains.",
          },
        ],
        pitfalls: [
          "Joining `fact_orders` (order grain) with `fact_order_items` (line-item grain) into one OBT and letting analysts run `SUM(order_shipping_fee)`—causing 3x fan-out double counting.",
          "Deleting the Silver Star Schema completely and building raw → OBT directly, leaving no clean, reusable `dim_customers` for other domains.",
          "Rebuilding an entire 500M-row OBT every hour instead of incrementally updating recent partitions or scheduling full OBT refreshes nightly.",
        ],
      },
      steps: [
        {
          id: "s1",
          title: "Star Schema: Normalized Facts + Dims",
          chapter: "problem",
          description: "fact_orders stores only foreign keys (customer_id, product_id, date_id). Updating a customer's tier touches 1 row in dim_customers.",
          keyIdea: "Star Schema minimizes duplication and makes dimension updates cheap.",
          body: [
            "In a classic Star Schema, `fact_orders` (500M rows) stays narrow—storing only numeric measures (`amount`, `tax`) and foreign keys (`customer_id`, `product_id`). When a customer changes their address or tier, you update 1 row in `dim_customers`.",
            "The bottleneck appears in BI tools (Looker, Tableau, PowerBI): every time 50 analysts slice revenue by `customer_tier` and `product_category`, the warehouse re-executes distributed hash joins across 500M fact rows—burning $4,000/month in repeated join shuffles.",
          ],
          callout: {
            kind: "insight",
            title: "Why Runtime Joins Hurt BI Concurrency",
            text: "Columnar storage compresses `customer_country` to almost nothing, but joining `fact_orders` to `dim_customers` at query time forces hash-table builds and network shuffles on every dashboard refresh.",
          },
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
          chapter: "walkthrough",
          description: "dbt pre-joins fact_orders + dimensions into obt_orders during ETL. BI dashboards query 1 flat wide table with zero JOINs.",
          keyIdea: "Modern pattern: model in Star Schema (Silver), serve OBT marts (Gold) to BI.",
          body: [
            "Instead of paying for the same 6-way join thousands of times a day in BI, dbt executes the join *once* during the pipeline run and materializes `obt_orders`—a 45-column flat table sorted/clustered by `order_date`.",
            "Because columnar engines use Run-Length Encoding (RLE) and dictionary encoding on repeated strings like `'United States'` or `'Enterprise'`, the denormalized OBT only grows storage by ~1.4x while cutting BI query latency from 6.8 s to 0.7 s and warehouse compute by 55%.",
          ],
          callout: {
            kind: "math",
            title: "Amortized Join Cost",
            text: "1 ETL join ($0.80) + 1,000 flat BI scans ($0.02 each) = $20.80 vs. 1,000 runtime 6-way joins ($0.15 each) = $150.00.",
          },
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
        {
          id: "s3",
          title: "Edge Case: Grain Fan-Out & Dimension Backfills",
          chapter: "edge-case",
          description: "Joining order-level facts with item-level rows in one OBT causes SUM(shipping_fee) to triple-count multi-item orders.",
          keyIdea: "Every OBT must have one explicit, documented grain (e.g., 1 row per order_item).",
          body: [
            "If an order with `$10` shipping contains 3 line items and you denormalize `order_shipping_fee` onto an `obt_order_items` table, `SUM(order_shipping_fee)` reports `$30` instead of `$10`—a classic fan-out bug.",
            "Additionally, if `dim_products` reclassifies a category retroactively, an incremental OBT won't automatically update 2-year-old rows unless you either join point-in-time SCD Type 2 dimensions (so history shouldn't change) or run a nightly/weekly OBT partition refresh.",
          ],
          callout: {
            kind: "warning",
            title: "One Grain Per OBT",
            text: "Never mix parent-level additive metrics (order shipping) into a child-grain OBT (`order_items`). Either allocate shipping per item or publish separate `obt_orders` and `obt_order_items` marts.",
          },
          nodes: [
            { id: "ord", label: "1 Order ($10 ship)", sublabel: "Parent grain", kind: "database", x: 18, y: 28, status: "active" },
            { id: "itm", label: "3 Line Items", sublabel: "Child grain", kind: "database", x: 18, y: 74, status: "active" },
            { id: "fan", label: "Mixed-Grain OBT", sublabel: "3x $10 = $30!", kind: "storage", x: 56, y: 50, status: "error", badge: "Fan-Out Bug" },
            { id: "fix", label: "Separate Marts", sublabel: "obt_orders / items", kind: "analytics", x: 86, y: 50, status: "success" },
          ],
          edges: [
            { id: "e1", from: "ord", to: "fan", active: true, variant: "error", packets: 2 },
            { id: "e2", from: "itm", to: "fan", active: true, variant: "error", packets: 3 },
            { id: "e3", from: "fan", to: "fix", label: "Enforce 1 grain", active: true, variant: "fast", packets: 2 },
          ],
          metrics: [
            { label: "Mixed Grain", value: "3x Overcount", tone: "bad" },
            { label: "Strict Grain", value: "100% Exact", tone: "good" },
            { label: "Dim Backfill", value: "SCD2 or Nightly", tone: "neutral" },
            { label: "BI Trust", value: "High", tone: "good" },
          ],
        },
        {
          id: "s4",
          title: "Recap: Star in Silver, OBT in Gold",
          chapter: "recap",
          description: "Combine the governance of Star Schema in your Silver layer with the query speed of OBT in your Gold BI marts.",
          keyIdea: "Star Schema and OBT are complementary layers, not mutually exclusive.",
          body: [
            "Model your core business entities as normalized `fct_*` and `dim_*` tables in the Silver layer so data engineers have a single, DRY source of truth with clean unit tests.",
            "Then materialize wide, single-grain `obt_*` tables in the Gold layer for your BI tools—eliminating runtime joins, slashing query latency by 10x, and cutting warehouse compute bills in half.",
          ],
          callout: {
            kind: "insight",
            title: "Semantic Layer Synergy",
            text: "Modern semantic layers (dbt MetricFlow, LookML, Cube) work cleanly on both, and pointing them at Gold OBTs keeps interactive dashboard filters sub-second.",
          },
          takeaways: [
            "Use Star Schema (Facts + Dimensions) in Silver for clean governance and cheap dimension updates.",
            "Materialize One Big Table (OBT) marts in Gold to eliminate runtime BI joins.",
            "Columnar compression keeps OBT storage overhead modest (~1.3–1.5x) while cutting compute by >50%.",
            "Strictly enforce one grain per OBT to prevent fan-out double counting.",
          ],
          nodes: [
            { id: "sil", label: "Silver Star Schema", sublabel: "fct_* + dim_*", kind: "database", x: 18, y: 50, status: "active" },
            { id: "dbt", label: "dbt Gold Layer", sublabel: "Pre-join once", kind: "worker", x: 52, y: 50, status: "success" },
            { id: "bi", label: "Gold OBT + BI", sublabel: "0.7s dashboards", kind: "analytics", x: 84, y: 50, status: "success" },
          ],
          edges: [
            { id: "e1", from: "sil", to: "dbt", active: true, variant: "normal", packets: 2 },
            { id: "e2", from: "dbt", to: "bi", active: true, variant: "fast", packets: 3 },
          ],
          metrics: [
            { label: "BI Latency", value: "0.7 s", tone: "good" },
            { label: "Compute Savings", value: "55%", tone: "good" },
            { label: "Governance", value: "Silver Star", tone: "good" },
            { label: "Double Counting", value: "0%", tone: "good" },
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
      deepDive: {
        overview:
          "Full-refresh models scale as O(Total History), which inevitably blows through hourly SLAs and budgets once tables pass hundreds of millions of rows. Incremental materializations process only new or recently updated rows—O(Daily Delta)—using a lookback window for late arrivals and `incremental_predicates` so the warehouse MERGE prunes untouched partitions.",
        productionCode: {
          title: "dbt Incremental Model with Partition Pruning & Lookback Window",
          language: "sql",
          code: `{{ config(
    materialized='incremental',
    unique_key='order_id',
    incremental_strategy='merge',
    partition_by={'field': 'order_date', 'data_type': 'date'},
    -- Crucial: limits target table scan during MERGE to recent partitions!
    incremental_predicates=["DBT_INTERNAL_DEST.order_date >= DATEADD('day', -3, CURRENT_DATE())"],
    on_schema_change='append_new_columns'
) }}

SELECT
  order_id,
  order_date,
  customer_id,
  status,
  amount_cents,
  updated_at
FROM {{ ref('stg_orders') }}
{% if is_incremental() %}
  -- 3-day lookback catches late-arriving payments and status updates
  WHERE updated_at >= (SELECT DATEADD('day', -3, MAX(updated_at)) FROM {{ this }})
{% endif %}`,
        },
        tradeoffs: [
          {
            option: "Incremental `merge` (with `incremental_predicates`)",
            pros: "Row-level upsert precision; handles updates to older partitions if they fall within the lookback predicate.",
            cons: "Requires a `unique_key`; without partition predicates, `MERGE` scans the entire target table.",
          },
          {
            option: "Partition `delete+insert` / `insert_overwrite`",
            pros: "Extremely fast on BigQuery/Spark/Snowflake for append-heavy date partitions; zero row-level join overhead.",
            cons: "Rewrites whole day partitions even if only 10 rows changed; requires aligning source filter to full partition boundaries.",
          },
        ],
        pitfalls: [
          "Omitting `incremental_predicates` on a 2-billion-row Snowflake/BigQuery table: dbt reads only 450 MB from source, but the `MERGE` still scans all 400 GB of the target table to match `order_id`.",
          "Using `WHERE updated_at > MAX(updated_at)` with zero lookback window—silently missing late-arriving events or long-running transactions that committed out of order.",
          "Forgetting `on_schema_change='append_new_columns'`, causing hourly incremental runs to fail or silently drop newly added upstream columns.",
        ],
      },
      steps: [
        {
          id: "s1",
          title: "Full Refresh: Rebuilds Entire History",
          chapter: "problem",
          description: "Every hourly run executes CREATE OR REPLACE TABLE, scanning and rewriting all 2 billion rows even though 99.9% didn't change.",
          keyIdea: "Full refresh scales linearly O(Total History) — eventually it breaks.",
          body: [
            "With `materialized='table'`, dbt runs `CREATE OR REPLACE TABLE fct_orders AS SELECT ...` every hour. Even though only 2 million rows changed in the last 3 days, the warehouse scans, joins, sorts, and rewrites all 2 billion historical rows (400 GB).",
            "At 45 minutes per hourly run, the pipeline barely finishes before the next hour's trigger fires—burning $1,200/day in warehouse credits and queuing downstream BI models.",
          ],
          callout: {
            kind: "math",
            title: "The O(N) Wall",
            text: "If your table grows by 100M rows/month, a full-refresh job that takes 10 min in January will take 60+ min by June and miss every hourly SLA.",
          },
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
          chapter: "walkthrough",
          description: "Filter source to updated_at >= MAX(updated_at) - 3 days. Prune target partitions to only those 3 days, then MERGE by order_id.",
          keyIdea: "Incremental scales O(Daily Delta) instead of O(Total History).",
          body: [
            "Switching to `materialized='incremental'` wraps the source filter in `{% if is_incremental() %}`. A 3-day lookback window (`DATEADD('day', -3, MAX(updated_at))`) reads just 2M changed rows (450 MB)—safely catching late-arriving webhooks and delayed order refunds.",
            "Adding `incremental_predicates` restricts the target side of the `MERGE` to only the last 3 days of `order_date` partitions, dropping run time from 45 minutes to 35 seconds and cutting daily cost by 98% ($1,200 → $18).",
          ],
          callout: {
            kind: "code",
            title: "Why Lookback Beats Strict `> MAX(updated_at)`",
            text: "A 3-day lookback makes the model self-healing against late-arriving data and transient upstream delays.",
            code: `WHERE updated_at >= (SELECT DATEADD('day', -3, MAX(updated_at)) FROM {{ this }})`,
          },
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
        {
          id: "s3",
          title: "Edge Case: Unpruned MERGE & Late Refund > 3 Days",
          chapter: "edge-case",
          description: "An order from 60 days ago gets refunded, or MERGE lacks a partition predicate and scans all 2B target rows anyway.",
          keyIdea: "Always pair MERGE with incremental_predicates and plan for rare >3-day updates.",
          body: [
            "Two subtle traps hit incremental models in production: first, if you omit `incremental_predicates`, the warehouse must scan all 400 GB of `fct_orders` to check whether `order_id` exists—wiping out most of your savings.",
            "Second, if a chargeback updates an order from 60 days ago (`order_date` = 60 days ago, `updated_at` = today), a target predicate on `order_date >= -3 days` won't find the old row and will insert a duplicate! Fix this by pruning on the *actual* `order_date` values present in the delta batch (`DBT_INTERNAL_DEST.order_date IN (SELECT DISTINCT order_date FROM DBT_INTERNAL_SOURCE)`), or running a weekly full-refresh.",
          ],
          callout: {
            kind: "warning",
            title: "Partition-Key vs. Update-Timestamp Mismatch",
            text: "When a table is partitioned by `order_date` but filtered by `updated_at`, static `CURRENT_DATE - 3` predicates miss old-order updates. Prune dynamically using the delta batch's `order_date` set.",
          },
          nodes: [
            { id: "chg", label: "60-Day-Old Refund", sublabel: "updated_at = today", kind: "client", x: 18, y: 50, status: "warning" },
            { id: "bad", label: "Static -3d Predicate", sublabel: "Misses old partition!", kind: "worker", x: 52, y: 28, status: "error", badge: "Duplicate!" },
            { id: "good", label: "Dynamic Date Pruning", sublabel: "Touches exact parts", kind: "worker", x: 52, y: 74, status: "success", badge: "Exact" },
            { id: "tgt", label: "fct_orders", sublabel: "100% consistent", kind: "database", x: 84, y: 50, status: "success" },
          ],
          edges: [
            { id: "e1", from: "chg", to: "bad", active: true, variant: "error", packets: 2 },
            { id: "e2", from: "chg", to: "good", active: true, variant: "fast", packets: 2 },
            { id: "e3", from: "good", to: "tgt", active: true, variant: "fast", packets: 2 },
          ],
          metrics: [
            { label: "Unpruned Scan", value: "400 GB (Slow)", tone: "bad" },
            { label: "Dynamic Prune", value: "2 GB (Fast)", tone: "good" },
            { label: "60d Chargeback", value: "Updated Cleanly", tone: "good" },
            { label: "Schema Drift", value: "append_new_columns", tone: "good" },
          ],
        },
        {
          id: "s4",
          title: "Recap: Incremental Model Checklist",
          chapter: "recap",
          description: "Scale pipelines from O(Total History) to O(Daily Delta) with lookback windows, partition pruning, and schema evolution.",
          keyIdea: "Incremental models must be both fast (pruned) and self-healing (lookback).",
          body: [
            "Never accept a 45-minute full-refresh on a growing fact table. Switch to `incremental` with a 2–3 day lookback window so late events are absorbed automatically.",
            "Always verify the warehouse query plan after deploying an incremental model to confirm partition pruning is firing on *both* the source scan and the target `MERGE`.",
          ],
          callout: {
            kind: "insight",
            title: "Verify in Query Profile",
            text: "Check 'Partitions Scanned vs. Partitions Total' in Snowflake/BigQuery. A healthy hourly incremental `MERGE` should touch < 2% of total partitions.",
          },
          takeaways: [
            "Replace `materialized='table'` with `incremental` once fact tables exceed tens of millions of rows.",
            "Include a 1–3 day lookback window (`MAX(updated_at) - 3 days`) to catch late-arriving records.",
            "Use `incremental_predicates` (or `insert_overwrite`) so `MERGE` prunes untouched target partitions.",
            "Set `on_schema_change='append_new_columns'` and schedule periodic `--full-refresh` validations if needed.",
          ],
          nodes: [
            { id: "lb", label: "3-Day Lookback", sublabel: "Catches late data", kind: "storage", x: 18, y: 50, status: "active" },
            { id: "pr", label: "Pruned MERGE", sublabel: "< 2% partitions", kind: "worker", x: 52, y: 50, status: "success" },
            { id: "dw", label: "fct_orders", sublabel: "35s · $18/day", kind: "database", x: 84, y: 50, status: "success" },
          ],
          edges: [
            { id: "e1", from: "lb", to: "pr", active: true, variant: "fast", packets: 2 },
            { id: "e2", from: "pr", to: "dw", active: true, variant: "fast", packets: 3 },
          ],
          metrics: [
            { label: "Cost Reduction", value: "-98%", tone: "good" },
            { label: "Run Time", value: "35 sec", tone: "good" },
            { label: "Scaling", value: "O(Delta)", tone: "good" },
            { label: "Late Data", value: "Self-Healing", tone: "good" },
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
      deepDive: {
        overview:
          "Slowly Changing Dimensions (SCD) govern how warehouses track mutable entity attributes over time. While SCD Type 1 overwrites rows in place—corrupting historical attribution—SCD Type 2 closes the previous version (`valid_to = change_ts, is_current = false`) and inserts a new version row, enabling exact point-in-time joins via `dbt snapshots`.",
        productionCode: {
          title: "dbt Snapshot (SCD Type 2) + Point-in-Time Fact Join",
          language: "sql",
          code: `-- snapshots/snap_customers.sql
{% snapshot snap_customers %}
{{ config(
    target_schema='snapshots',
    unique_key='customer_id',
    strategy='timestamp',
    updated_at='updated_at',
    invalidate_hard_deletes=True
) }}
SELECT customer_id, plan_tier, country, updated_at
FROM {{ source('app_pg', 'customers') }}
{% endsnapshot %}

-- Point-in-time join in fct_orders (use >= and < to avoid boundary overlaps!)
SELECT o.order_id, o.amount_usd, c.plan_tier AS tier_at_order_time
FROM {{ ref('stg_orders') }} o
LEFT JOIN {{ ref('snap_customers') }} c
  ON o.customer_id = c.customer_id
 AND o.order_ts >= c.dbt_valid_from
 AND o.order_ts <  COALESCE(c.dbt_valid_to, TIMESTAMP '9999-12-31 00:00:00');`,
        },
        tradeoffs: [
          {
            option: "SCD Type 2 (`valid_from` / `valid_to` ranges)",
            pros: "Compact storage (only writes a row when an attribute actually changes); exact sub-second change lineage.",
            cons: "Requires range-based point-in-time joins (`>= valid_from AND < valid_to`), which can be slower than equality joins on huge tables.",
          },
          {
            option: "Daily Dimension Snapshots (`ds` partition per day)",
            pros: "Simple equality join (`ON f.customer_id = d.customer_id AND f.order_date = d.ds`); easy to understand and backfill.",
            cons: "Duplicates the entire dimension table every day (365x storage) and misses intra-day tier changes.",
          },
        ],
        pitfalls: [
          "Using inclusive `BETWEEN valid_from AND valid_to`: if an order occurs at the exact timestamp a version flipped, it matches *both* rows and duplicates the order in `fct_orders`.",
          "Including high-churn columns like `last_login_at` or `session_count` in an SCD Type 2 `check_cols` list, exploding a 1M-row dimension into 200M versions.",
          "Forgetting `invalidate_hard_deletes=True` in dbt snapshots—leaving deleted customers marked `is_current = true` forever.",
        ],
      },
      steps: [
        {
          id: "s1",
          title: "SCD Type 1: Overwrites History (Wrong!)",
          chapter: "problem",
          description: "Overwriting tier='Enterprise' in place makes all of May's orders retroactively look like Enterprise revenue.",
          keyIdea: "Type 1 loses the past whenever a dimension attribute changes.",
          body: [
            "In SCD Type 1, your ETL runs `UPDATE dim_customer SET tier = 'Enterprise' WHERE customer_id = 42` on June 1. The table stays 1 row per customer, which looks tidy—until Finance runs a May vs. June cohort report.",
            "Because May's orders join to `dim_customer` on `customer_id = 42`, all `$50,000` of May's Free-tier revenue suddenly appears under Enterprise—making May's Enterprise revenue look inflated and breaking audit reproducibility.",
          ],
          callout: {
            kind: "warning",
            title: "Non-Reproducible Dashboards",
            text: "With Type 1 dimensions, running the exact same Q2 revenue query on June 2 vs. May 31 returns two different numbers for May.",
          },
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
          chapter: "walkthrough",
          description: "Set valid_to='2026-06-01', is_current=false on the Free row, and insert a new row with valid_from='2026-06-01', is_current=true.",
          keyIdea: "Point-in-time join: order_ts >= valid_from AND order_ts < valid_to.",
          body: [
            "SCD Type 2 treats dimension changes as immutable version intervals. On June 1, `dbt snapshots` closes Row v1 (`Free`, `valid_from = 2026-05-01`, `valid_to = 2026-06-01`, `is_current = false`) and inserts Row v2 (`Enterprise`, `valid_from = 2026-06-01`, `valid_to = NULL`, `is_current = true`).",
            "Each version gets a unique surrogate key (`customer_sk`). When building `fct_orders`, a point-in-time join (`order_ts >= valid_from AND order_ts < COALESCE(valid_to, '9999-12-31')`) stamps every May order with Row v1 (`Free`) and every June order with Row v2 (`Enterprise`).",
          ],
          callout: {
            kind: "code",
            title: "Half-Open Interval `[valid_from, valid_to)`",
            text: "Always use `>= valid_from AND < valid_to` instead of `BETWEEN` so an order at the exact transition timestamp never matches two rows.",
            code: `ON o.customer_id = d.customer_id AND o.order_ts >= d.valid_from AND o.order_ts < COALESCE(d.valid_to, '9999-12-31')`,
          },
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
        {
          id: "s3",
          title: "Edge Case: High-Churn Columns & Boundary Overlaps",
          chapter: "edge-case",
          description: "Tracking last_login_at in an SCD Type 2 snapshot creates 50M redundant versions, while BETWEEN joins duplicate boundary orders.",
          keyIdea: "Track only slow, business-relevant attributes in SCD Type 2; keep fast-changing counters separate.",
          body: [
            "If you configure `strategy='check'` with `check_cols='all'` on a user table that includes `last_login_at` or `api_calls_today`, every single user login closes the old row and inserts a new row—bloating a 1M-customer table to 100M+ rows and slowing every join.",
            "Keep high-churn behavioral fields in a separate Type 1 or fact table, and restrict SCD Type 2 to slow-moving attributes like `plan_tier`, `account_owner`, or `billing_country`. Also enable `invalidate_hard_deletes=True` so deleted accounts close cleanly.",
          ],
          callout: {
            kind: "warning",
            title: "Never Snapshot High-Churn Columns",
            text: "List explicit `check_cols=['plan_tier', 'country', 'account_owner']` or use an `updated_at` timestamp that only bumps on meaningful profile changes.",
          },
          nodes: [
            { id: "log", label: "last_login_at", sublabel: "Changes 10x/day", kind: "client", x: 18, y: 28, status: "error" },
            { id: "tier", label: "plan_tier", sublabel: "Changes 1x/yr", kind: "client", x: 18, y: 74, status: "success" },
            { id: "bloat", label: "100M Row Bloat", sublabel: "If check_cols='all'", kind: "database", x: 56, y: 28, status: "error", badge: "Slow!" },
            { id: "clean", label: "1.2M Row SCD2", sublabel: "Explicit check_cols", kind: "database", x: 56, y: 74, status: "success", badge: "Lean" },
          ],
          edges: [
            { id: "e1", from: "log", to: "bloat", active: true, variant: "error", packets: 4 },
            { id: "e2", from: "tier", to: "clean", active: true, variant: "fast", packets: 2 },
          ],
          metrics: [
            { label: "With last_login", value: "100M rows (Bad)", tone: "bad" },
            { label: "Explicit Cols", value: "1.2M rows (Good)", tone: "good" },
            { label: "Join Operator", value: ">= and <", tone: "good" },
            { label: "Hard Deletes", value: "Closed via valid_to", tone: "good" },
          ],
        },
        {
          id: "s4",
          title: "Recap: Point-in-Time Historical Integrity",
          chapter: "recap",
          description: "Use SCD Type 2 for auditable historical attribution, and stamp surrogate keys onto fact tables at ETL time.",
          keyIdea: "SCD Type 2 ensures yesterday's metrics never silently rewrite themselves today.",
          body: [
            "Whenever Finance, Sales, or Compliance asks 'what was true at the moment this transaction occurred?', SCD Type 2 is mandatory. Use `dbt snapshots` with explicit `check_cols` or `updated_at` and `invalidate_hard_deletes=True`.",
            "To keep BI queries fast, resolve the half-open interval join (`>= valid_from AND < valid_to`) once during your dbt `fct_orders` build and store `customer_sk` (or `tier_at_order_time`) directly on the fact/OBT table.",
          ],
          callout: {
            kind: "insight",
            title: "Current-State Convenience",
            text: "Analysts querying *current* customer attributes simply add `WHERE is_current = TRUE` (or `valid_to IS NULL`)—getting Type 1 simplicity alongside Type 2 history.",
          },
          takeaways: [
            "Use SCD Type 1 only when historical values truly do not matter (e.g., fixing a typo).",
            "Use SCD Type 2 (`valid_from`, `valid_to`, `is_current`) for auditable attributes like `plan_tier` and `owner`.",
            "Join using half-open intervals (`>= valid_from AND < COALESCE(valid_to, '9999-12-31')`) to prevent boundary duplicates.",
            "Exclude high-churn columns like `last_login_at` from SCD Type 2 tracking to avoid row explosion.",
          ],
          nodes: [
            { id: "snap", label: "dbt snapshot", sublabel: "Tracks tier changes", kind: "worker", x: 18, y: 50, status: "active" },
            { id: "scd", label: "dim_customer_scd2", sublabel: "valid_from / valid_to", kind: "storage", x: 52, y: 50, status: "success" },
            { id: "fct", label: "fct_orders", sublabel: "Exact May vs. June", kind: "analytics", x: 84, y: 50, status: "success" },
          ],
          edges: [
            { id: "e1", from: "snap", to: "scd", active: true, variant: "fast", packets: 2 },
            { id: "e2", from: "scd", to: "fct", label: ">= and < join", active: true, variant: "fast", packets: 3 },
          ],
          metrics: [
            { label: "Audit Accuracy", value: "100% Exact", tone: "good" },
            { label: "Boundary Overlap", value: "0", tone: "good" },
            { label: "Current Filter", value: "is_current = true", tone: "good" },
            { label: "Row Growth", value: "Controlled", tone: "good" },
          ],
        },
      ],
    },
  ],
};

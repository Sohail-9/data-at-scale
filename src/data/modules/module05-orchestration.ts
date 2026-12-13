import type { Module } from "@/types/curriculum";

export const module05Orchestration: Module = {
  id: "orchestration-quality",
  number: "05",
  title: "Orchestration & Quality",
  subtitle: "DAG scheduling, backfills, schema contracts, dead letter queues, and circuit breakers.",
  accentColor: "#e11d48",
  lessons: [
    {
      slug: "dag-dependencies-backfills",
      moduleId: "orchestration-quality",
      number: 20,
      title: "DAG Dependencies & Backfills",
      durationMin: 7,
      difficulty: "Beginner",
      scenario: "You fix a revenue bug from 14 days ago. How do you safely recompute the last 14 days without corrupting downstream tables or triggering race conditions?",
      youWillLearn: [
        "How orchestrators (Airflow, Dagster, Prefect) resolve task dependencies as a DAG",
        "Why tasks must use logical execution_date (ds) instead of datetime.now()",
        "How idempotent partition overwrites make parallel backfills safe",
      ],
      deepDive: {
        overview:
          "Production orchestrators like Airflow and Dagster model pipelines as Directed Acyclic Graphs (DAGs) where each task execution is bound to a logical data interval (`ds` or partition key) rather than wall-clock time. At scale—thousands of daily partitions across terabytes of data—determinism and idempotent partition replacement are what allow teams to backfill weeks of history in parallel without double-counting or corrupting downstream marts.",
        productionCode: {
          title: "Airflow TaskFlow DAG with Idempotent Partition Overwrite",
          language: "python",
          code: `from airflow.decorators import dag, task
from airflow.providers.snowflake.operators.snowflake import SnowflakeOperator
from datetime import datetime

@dag(
    dag_id="daily_revenue_mart",
    schedule="@daily",
    start_date=datetime(2026, 1, 1),
    catchup=True,
    max_active_runs=7,  # bound parallel backfill concurrency
    tags=["finance", "idempotent"],
)
def daily_revenue_mart():
    recompute_partition = SnowflakeOperator(
        task_id="overwrite_revenue_partition",
        sql="""
        DELETE FROM analytics.daily_revenue WHERE dt = '{{ ds }}';
        INSERT INTO analytics.daily_revenue
        SELECT
            '{{ ds }}'::DATE AS dt,
            currency,
            SUM(amount_cents) / 100.0 AS revenue_usd
        FROM raw.orders
        WHERE order_ts >= '{{ data_interval_start }}'
          AND order_ts <  '{{ data_interval_end }}'
        GROUP BY 1, 2;
        """,
    )

daily_revenue_mart()`,
        },
        tradeoffs: [
          {
            option: "Atomic Partition Overwrite (INSERT OVERWRITE / DELETE+INSERT in transaction)",
            pros: "100% idempotent on retries and parallel backfills; zero duplicate rows even if a worker crashes mid-run.",
            cons: "Requires partitioning by the exact logical date key; late-arriving events outside the interval need a lookback window.",
          },
          {
            option: "Sequential Catchup (max_active_runs=1, depends_on_past=True)",
            pros: "Preserves strict chronological state when today's output depends on yesterday's cumulative state (e.g., running balances).",
            cons: "A 30-day backfill takes 30x longer because runs cannot execute in parallel; one failure stalls the entire queue.",
          },
        ],
        pitfalls: [
          "Using `CURRENT_DATE()` or `datetime.now()` inside SQL/Python transforms, which silently writes today's data into historical partitions during a backfill.",
          "Running unthrottled parallel backfills (`max_active_runs=100`) that saturate warehouse connection pools or starve production SLAs.",
          "Forgetting downstream dependencies (`ExternalTaskSensor` / Dagster Asset checks), causing downstream marts to run before upstream backfills finish.",
        ],
      },
      steps: [
        {
          id: "s1",
          chapter: "problem",
          title: "Anti-Pattern: Using datetime.now()",
          description: "If a task queries WHERE dt = CURRENT_DATE(), re-running yesterday's failed job today overwrites yesterday with today's data!",
          body: [
            "When an engineer writes `WHERE order_date = CURRENT_DATE()` inside a scheduled batch job, the query is coupled to the wall clock at execution time. If the job for December 12 fails at 02:00 UTC and an on-call engineer retries it on December 13, the task queries December 13 orders and writes them into the December 12 slot.",
            "Worse, during a 14-day backfill after a bug fix, every single historical run queries `CURRENT_DATE()`, overwriting 14 separate partitions with identical copies of today's numbers. At 50M rows/day, this silently corrupts 700M rows of financial reporting without throwing a single SQL error.",
          ],
          keyIdea: "Never use wall-clock time inside a batch transform.",
          callout: {
            kind: "warning",
            title: "Silent Data Corruption",
            text: "Non-idempotent queries return exit code 0 even when they write the wrong day's data. Automated alerts won't fire unless you have row-level date-bound assertions.",
          },
          nodes: [
            { id: "sched", label: "Backfill Day -3", sublabel: "Re-running today", kind: "router", x: 18, y: 50, status: "warning" },
            { id: "sql", label: "WHERE dt=NOW()", sublabel: "Reads today!", kind: "worker", x: 52, y: 50, status: "error", badge: "Non-idempotent" },
            { id: "tbl", label: "Daily Revenue", sublabel: "Corrupted!", kind: "database", x: 84, y: 50, status: "error" },
          ],
          edges: [
            { id: "e1", from: "sched", to: "sql", active: true, variant: "error", packets: 2 },
            { id: "e2", from: "sql", to: "tbl", label: "Wrong date", active: true, variant: "error", packets: 2 },
          ],
          metrics: [
            { label: "Determinism", value: "Broken", tone: "bad" },
            { label: "Backfill Safe", value: "No", tone: "bad" },
            { label: "Max Parallelism", value: "1 (Unsafe)", tone: "warn" },
            { label: "Auditability", value: "Low", tone: "bad" },
          ],
        },
        {
          id: "s2",
          chapter: "walkthrough",
          title: "Parameterized by Logical Date (ds)",
          description: "Each DAG run injects its logical partition date (ds). Multiple backfill days execute in parallel, each atomically replacing only its own partition.",
          body: [
            "Instead of reading the system clock, the orchestrator injects `{{ data_interval_start }}` and `{{ data_interval_end }}` (or `{{ ds }}`) into every task instance. A run for `2026-12-01` will always read `[2026-12-01 00:00, 2026-12-02 00:00)` no matter whether it executes on December 2 or six months later.",
            "To make writes idempotent, each task wraps `DELETE WHERE dt = '{{ ds }}'` and `INSERT` inside a single transaction—or uses `INSERT OVERWRITE PARTITION (dt='{{ ds }}')` in Spark/Iceberg. Because each run touches a disjoint partition, 14 backfill days can run concurrently (`max_active_runs=7`), cutting a 2-hour sequential backfill down to ~12 minutes.",
          ],
          keyIdea: "Deterministic inputs + partition overwrite = safe parallel backfills.",
          callout: {
            kind: "code",
            title: "Templated Interval Filter",
            text: "Bind both the read window and the target partition to the orchestrator's logical interval:",
            code: "WHERE event_ts >= '{{ data_interval_start }}' AND event_ts < '{{ data_interval_end }}'",
          },
          nodes: [
            { id: "d1", label: "Run ds=Dec-01", sublabel: "Parallel", kind: "worker", x: 22, y: 26, status: "success" },
            { id: "d2", label: "Run ds=Dec-02", sublabel: "Parallel", kind: "worker", x: 22, y: 52, status: "success" },
            { id: "d3", label: "Run ds=Dec-03", sublabel: "Parallel", kind: "worker", x: 22, y: 78, status: "success" },
            { id: "tbl", label: "Partitioned Table", sublabel: "Atomic replace per ds", kind: "database", x: 76, y: 52, status: "success", badge: "14x Faster" },
          ],
          edges: [
            { id: "e1", from: "d1", to: "tbl", label: "ds=Dec-01", active: true, variant: "fast", packets: 2 },
            { id: "e2", from: "d2", to: "tbl", label: "ds=Dec-02", active: true, variant: "fast", packets: 2 },
            { id: "e3", from: "d3", to: "tbl", label: "ds=Dec-03", active: true, variant: "fast", packets: 2 },
          ],
          metrics: [
            { label: "Determinism", value: "100% Pure", tone: "good" },
            { label: "Backfill Time", value: "14 days in 6m", tone: "good" },
            { label: "Side Effects", value: "Zero", tone: "good" },
            { label: "Retries", value: "Safe", tone: "good" },
          ],
        },
        {
          id: "s3",
          chapter: "edge-case",
          title: "Edge Case: Stateful & Concurrency-Throttled Backfills",
          description: "What if downstream marts depend on yesterday's cumulative state, or 14 parallel warehouse jobs overwhelm your compute pool?",
          body: [
            "Not every table is partition-independent. Cumulative models like `user_lifetime_value` or SCD Type 2 history tables depend on the prior day's output (`ds - 1`). Running 14 days in parallel causes race conditions where `Dec-05` reads an incomplete `Dec-04`. For stateful DAGs, set `depends_on_past=True` and `max_active_runs=1` so partitions execute strictly in order.",
            "Even for stateless tables, unbounded parallelism during a 90-day backfill can exhaust database connection pools (e.g., 200 concurrent Snowflake queries queuing) and starve live BI dashboards. Use orchestrator pools (e.g., `pool='warehouse_backfill'`, `slots=4`) to cap backfill concurrency while keeping daily SLAs isolated.",
          ],
          keyIdea: "Throttle backfill concurrency with pools and serialize stateful DAGs with depends_on_past.",
          callout: {
            kind: "math",
            title: "Backfill Wall-Clock Formula",
            text: "With N=14 days, T=4 min/partition, and pool concurrency P=4, total backfill time is ceil(14 / 4) * 4 min = 16 min instead of 56 min sequential, while capping warehouse load at 4 slots.",
          },
          nodes: [
            { id: "pool", label: "Backfill Pool", sublabel: "Max 4 slots", kind: "router", x: 18, y: 50, status: "active", badge: "Throttled" },
            { id: "seq", label: "Stateful SCD2", sublabel: "depends_on_past=True", kind: "worker", x: 52, y: 28, status: "warning", badge: "Serial" },
            { id: "par", label: "Stateless Fact", sublabel: "4 parallel runs", kind: "worker", x: 52, y: 74, status: "success", badge: "Parallel" },
            { id: "dw", label: "Warehouse", sublabel: "BI SLA protected", kind: "database", x: 84, y: 50, status: "success" },
          ],
          edges: [
            { id: "e1", from: "pool", to: "seq", label: "1 at a time", active: true, variant: "bottleneck", packets: 1 },
            { id: "e2", from: "pool", to: "par", label: "4 concurrent", active: true, variant: "fast", packets: 3 },
            { id: "e3", from: "seq", to: "dw", active: true, variant: "normal", packets: 1 },
            { id: "e4", from: "par", to: "dw", active: true, variant: "fast", packets: 3 },
          ],
          metrics: [
            { label: "Warehouse Queue", value: "0 s", tone: "good" },
            { label: "Stateful Safety", value: "Ordered", tone: "good" },
            { label: "Pool Limit", value: "4 slots", tone: "neutral" },
            { label: "BI SLA Impact", value: "None", tone: "good" },
          ],
        },
        {
          id: "s4",
          chapter: "recap",
          title: "Production Checklist for Safe Backfills",
          description: "Combine logical date parameterization, atomic partition writes, and pool-based throttling to make backfills routine and boring.",
          body: [
            "Every batch pipeline should behave like a pure function `f(ds) -> partition[ds]`. When inputs are bounded by `[data_interval_start, data_interval_end)` and outputs atomically replace only the target partition, retries and backfills become indistinguishable from normal daily runs.",
            "Before triggering a multi-week backfill, verify whether downstream DAGs need `Clear` / asset re-materialization, cap concurrency with dedicated pools, and run a single-day canary (`ds = yesterday`) to confirm row counts before fanning out.",
          ],
          keyIdea: "Pure function semantics per partition turn scary backfills into routine operations.",
          callout: {
            kind: "insight",
            title: "Canary Before Fan-Out",
            text: "Always backfill 1 partition first and check row count + NULL rates before unleashing a 30-day parallel backfill.",
          },
          takeaways: [
            "Parameterize all reads and writes with `ds` / `data_interval_start`, never `CURRENT_DATE()` or `datetime.now()`.",
            "Use transactional `DELETE + INSERT` or `INSERT OVERWRITE` per partition so retries are 100% idempotent.",
            "Set `depends_on_past=True` for cumulative/SCD2 tables; use `max_active_runs` + pools to protect warehouse SLAs.",
          ],
          nodes: [
            { id: "ds", label: "Logical Date (ds)", sublabel: "Pure input window", kind: "router", x: 18, y: 50, status: "success" },
            { id: "tx", label: "Atomic Overwrite", sublabel: "DELETE + INSERT", kind: "worker", x: 52, y: 50, status: "success" },
            { id: "dw", label: "Clean Partitions", sublabel: "14 days verified", kind: "database", x: 84, y: 50, status: "success", badge: "Idempotent" },
          ],
          edges: [
            { id: "e1", from: "ds", to: "tx", active: true, variant: "fast", packets: 2 },
            { id: "e2", from: "tx", to: "dw", active: true, variant: "fast", packets: 2 },
          ],
          metrics: [
            { label: "Idempotency", value: "100%", tone: "good" },
            { label: "Backfill Risk", value: "Minimal", tone: "good" },
            { label: "Recovery Time", value: "Minutes", tone: "good" },
            { label: "Audit Trail", value: "Complete", tone: "good" },
          ],
        },
      ],
    },
    {
      slug: "schema-evolution-data-contracts",
      moduleId: "orchestration-quality",
      number: 21,
      title: "Schema Evolution & Data Contracts",
      durationMin: 8,
      difficulty: "Intermediate",
      scenario: "An app developer renames 'price_cents' to 'amount_usd' in a microservice, silently breaking 12 downstream ML features and finance dashboards.",
      youWillLearn: [
        "Backward vs. Forward vs. Full schema compatibility in a Schema Registry",
        "How Data Contracts enforce typed SLAs at the producer boundary",
        "Why additive-only changes + deprecation windows prevent downstream outages",
      ],
      deepDive: {
        overview:
          "Data Contracts shift schema ownership left to the software engineering team that produces the data, treating event schemas like public APIs. Backed by a Schema Registry (Confluent, Buf, or AWS Glue) and CI checks, contracts validate types, nullability, and compatibility rules before a microservice PR can even merge—preventing silent NULLs and broken downstream feature stores.",
        productionCode: {
          title: "Protobuf Event Contract with Backward-Compatible Additive Evolution",
          language: "protobuf",
          code: `syntax = "proto3";
package checkout.v1;

// Enforced via Buf / Confluent Schema Registry (BACKWARD_TRANSITIVE)
message OrderCompleted {
  string order_id = 1;
  int64 user_id = 2;

  // Deprecated: keep populated for 90-day migration window
  int64 price_cents = 3 [deprecated = true];

  // Additive field: optional/defaulted so older consumers ignore safely
  double amount_usd = 4;
  string currency = 5;
}`,
        },
        tradeoffs: [
          {
            option: "Schema Registry with BACKWARD Compatibility + Additive Evolution",
            pros: "New consumers can read both old and new events seamlessly; CI blocks destructive renames or type changes automatically.",
            cons: "Requires a 30–90 day dual-populate deprecation window where producers emit both `price_cents` and `amount_usd`.",
          },
          {
            option: "Schema-on-Read (JSON blobs) with Downstream dbt Tests",
            pros: "Zero friction for app developers to ship new event attributes quickly.",
            cons: "Breaking changes are discovered hours later in warehouse tests after bad data has already landed in Bronze/Silver.",
          },
        ],
        pitfalls: [
          "Reusing a Protobuf field tag number (e.g., deleting tag `3` and assigning `amount_usd = 3`), which corrupts binary deserialization.",
          "Enforcing only syntax without semantic contracts (e.g., keeping `price_cents` as `int64` but changing its unit from cents to dollars).",
          "Allowing producers to bypass the Schema Registry by publishing raw JSON strings during hotfixes.",
        ],
      },
      steps: [
        {
          id: "s1",
          chapter: "problem",
          title: "Unchecked Breaking Change",
          description: "Producer drops price_cents and emits amount_usd. Downstream consumers crash or silently populate NULLs.",
          body: [
            "During a routine refactor, the Checkout Service team renames `price_cents` (integer) to `amount_usd` (decimal) and deploys to production. Because Kafka only transports opaque bytes, the broker accepts the new payload without complaint.",
            "Three hours later, the hourly Spark feature job throws a `KeyError` on `price_cents`, while a Snowflake `COPY INTO` with `MATCH_BY_COLUMN_NAME` silently writes `NULL` into `price_cents` for 1.8M orders. Twelve downstream ML models and executive revenue dashboards report $0 for the morning.",
          ],
          keyIdea: "Without a contract, upstream refactors become downstream P0 incidents.",
          callout: {
            kind: "warning",
            title: "Silent NULLs Are Worse Than Crashes",
            text: "A hard crash stops the pipeline immediately. A schema-on-read job that casts missing fields to NULL corrupts aggregates silently until Finance notices.",
          },
          nodes: [
            { id: "app", label: "Checkout Service", sublabel: "Renamed column", kind: "server", x: 18, y: 50, status: "warning" },
            { id: "k", label: "Kafka Topic", sublabel: "No validation", kind: "queue", x: 52, y: 50, status: "error" },
            { id: "ml", label: "ML + Finance", sublabel: "KeyError / NULLs!", kind: "analytics", x: 84, y: 50, status: "error", badge: "P0 Outage" },
          ],
          edges: [
            { id: "e1", from: "app", to: "k", label: "Breaking change", active: true, variant: "error", packets: 3 },
            { id: "e2", from: "k", to: "ml", label: "Pipeline crash", active: true, variant: "error", packets: 3 },
          ],
          metrics: [
            { label: "Compatibility", value: "Broken", tone: "bad" },
            { label: "Detection", value: "3 hrs later (Slack)", tone: "bad" },
            { label: "Affected Models", value: "12", tone: "bad" },
            { label: "Data Quality", value: "Corrupted", tone: "bad" },
          ],
        },
        {
          id: "s2",
          chapter: "walkthrough",
          title: "Schema Registry + CI Contract Gate",
          description: "CI checks Protobuf/Avro compatibility against the Schema Registry. Breaking renames are blocked before deploy; additive fields are allowed.",
          body: [
            "With a Data Contract in place, event schemas live in a versioned repo (e.g., `contracts/checkout/v1/order.proto`) with `BACKWARD_TRANSITIVE` compatibility enabled in the Schema Registry. Every pull request runs `buf breaking` or a Confluent Registry dry-run against the latest registered schema.",
            "When the developer tries to delete `price_cents`, CI fails in 12 seconds with a clear error: `Field 3 (price_cents) was removed`. Instead, the developer adds `amount_usd = 4`, marks `price_cents` as `deprecated = true`, and dual-populates both fields for a 30-day migration window while all 12 downstream consumers migrate safely.",
          ],
          keyIdea: "Catch breaking schema changes in CI, not in production at 3 AM.",
          callout: {
            kind: "insight",
            title: "Backward vs. Forward Compatibility",
            text: "BACKWARD means new consumers can read old data (add optional fields, never delete required ones). FULL compatibility means old and new consumers can read both old and new data.",
          },
          nodes: [
            { id: "ci", label: "PR + Schema Check", sublabel: "Backward compat?", kind: "router", x: 18, y: 50, status: "active" },
            { id: "reg", label: "Schema Registry", sublabel: "v2 must keep old field", kind: "database", x: 52, y: 50, status: "success", badge: "Contract Gate" },
            { id: "ml", label: "ML + Finance", sublabel: "Zero downtime", kind: "analytics", x: 84, y: 50, status: "success" },
          ],
          edges: [
            { id: "e1", from: "ci", to: "reg", label: "Verify v2", active: true, variant: "fast", packets: 2 },
            { id: "e2", from: "reg", to: "ml", label: "Safe evolution", active: true, variant: "fast", packets: 2 },
          ],
          metrics: [
            { label: "Compatibility", value: "Backward Safe", tone: "good" },
            { label: "Detection", value: "At PR time", tone: "good" },
            { label: "Downtime", value: "0 min", tone: "good" },
            { label: "SLA", value: "Enforced", tone: "good" },
          ],
        },
        {
          id: "s3",
          chapter: "edge-case",
          title: "Edge Case: Semantic Drift & Major Version Bumps",
          description: "What happens when a type stays identical—e.g., an integer field—but its unit or meaning changes, or a breaking v2 is truly unavoidable?",
          body: [
            "Schema Registries only validate structural types, not business semantics. If `price_cents` remains an `int64` but an engineer accidentally passes dollars (`49` instead of `4900`), structural checks pass while revenue drops 100x. Semantic data contracts solve this by embedding range assertions (`price_cents >= 0`, `currency IN ('USD','EUR')`) that run at the stream validator or ingestion boundary.",
            "When a clean break is genuinely needed (e.g., restructuring nested arrays), publish to a new major topic/namespace (`checkout.v2.orders`) rather than mutating `v1`. Run `v1` and `v2` side-by-side until consumer lag and read metrics on `v1` drop to zero.",
          ],
          keyIdea: "Pair structural schema checks with semantic invariants, and use new topics for breaking v2 schemas.",
          callout: {
            kind: "code",
            title: "Semantic Contract Assertion (YAML)",
            text: "Enforce domain invariants alongside types in your data contract:",
            code: "columns:\n  - name: price_cents\n    type: int64\n    checks: [\"not_null\", \"value >= 0\", \"value < 10000000\"]",
          },
          nodes: [
            { id: "v1", label: "Topic v1 (Legacy)", sublabel: "Dual-write 30d", kind: "queue", x: 20, y: 28, status: "idle" },
            { id: "v2", label: "Topic v2 (New)", sublabel: "Clean schema", kind: "queue", x: 20, y: 74, status: "active" },
            { id: "sem", label: "Semantic Gate", sublabel: "Range + enum checks", kind: "worker", x: 56, y: 50, status: "success", badge: "Invariants" },
            { id: "dw", label: "Lakehouse", sublabel: "Zero silent drift", kind: "analytics", x: 86, y: 50, status: "success" },
          ],
          edges: [
            { id: "e1", from: "v1", to: "sem", active: true, variant: "dashed", packets: 1 },
            { id: "e2", from: "v2", to: "sem", active: true, variant: "fast", packets: 3 },
            { id: "e3", from: "sem", to: "dw", active: true, variant: "fast", packets: 3 },
          ],
          metrics: [
            { label: "Semantic Drift", value: "Blocked", tone: "good" },
            { label: "v1 Sunset", value: "30-day window", tone: "neutral" },
            { label: "Contract Coverage", value: "100%", tone: "good" },
            { label: "Consumer Breaks", value: "0", tone: "good" },
          ],
        },
        {
          id: "s4",
          chapter: "recap",
          title: "Data Contracts in Practice",
          description: "Treat internal event streams with the same API discipline as external REST/gRPC endpoints.",
          body: [
            "A resilient schema strategy combines three layers: a Schema Registry enforcing `BACKWARD_TRANSITIVE` compatibility in CI, additive-only field evolution with explicit deprecation windows, and semantic range/enum checks at ingestion.",
            "With these guardrails in place, microservice teams can ship features multiple times a day without ever needing to coordinate Slack announcements with 12 downstream analytics and ML teams.",
          ],
          keyIdea: "Automated contract gates replace fragile tribal knowledge and Slack coordination.",
          callout: {
            kind: "insight",
            title: "Producer Accountability",
            text: "Every contracted topic should have a `CODEOWNERS` team and a freshness/schema SLA—just like a production microservice.",
          },
          takeaways: [
            "Enforce `BACKWARD_TRANSITIVE` compatibility in CI via Schema Registry before any producer PR merges.",
            "Evolve schemas additively: add new fields, mark old ones `deprecated`, and dual-populate during a 30–90 day window.",
            "Pair structural types with semantic invariants (non-null, min/max, enums) and use new topics (`v2`) for true breaking changes.",
          ],
          nodes: [
            { id: "pr", label: "Producer PR", sublabel: "CI Contract Check", kind: "router", x: 18, y: 50, status: "success" },
            { id: "reg", label: "Schema Registry", sublabel: "Type + Semantics", kind: "database", x: 52, y: 50, status: "success" },
            { id: "cons", label: "12 Consumers", sublabel: "Safe & Decoupled", kind: "analytics", x: 84, y: 50, status: "success", badge: "Zero P0s" },
          ],
          edges: [
            { id: "e1", from: "pr", to: "reg", active: true, variant: "fast", packets: 2 },
            { id: "e2", from: "reg", to: "cons", active: true, variant: "fast", packets: 2 },
          ],
          metrics: [
            { label: "Breaking Deploys", value: "0", tone: "good" },
            { label: "PR Feedback", value: "< 15 sec", tone: "good" },
            { label: "Team Autonomy", value: "High", tone: "good" },
            { label: "Data Trust", value: "99.99%", tone: "good" },
          ],
        },
      ],
    },
    {
      slug: "dlq-and-circuit-breakers",
      moduleId: "orchestration-quality",
      number: 22,
      title: "Dead Letter Queues & Circuit Breakers",
      durationMin: 8,
      difficulty: "Intermediate",
      scenario: "One malformed JSON record ('poison pill') crashes your streaming consumer in an infinite restart loop, halting 50,000 valid events/sec.",
      youWillLearn: [
        "How a poison-pill message stalls an entire Kafka partition",
        "How Dead Letter Queues (DLQs) isolate bad records without blocking good traffic",
        "How Circuit Breakers halt a pipeline if >5% of rows fail (bad deploy vs. 1 bad row)",
      ],
      deepDive: {
        overview:
          "In ordered streaming systems like Kafka, a single unparseable record ('poison pill') at offset N blocks the consumer from ever committing offset N+1, stalling the entire partition. Production pipelines pair Dead Letter Queues (DLQs) to quarantine isolated bad records with sliding-window Circuit Breakers that trip and halt ingestion if error rates spike—distinguishing one corrupt payload from a systemic bug or bad deploy.",
        productionCode: {
          title: "Kafka Consumer with DLQ Routing & Sliding-Window Circuit Breaker",
          language: "python",
          code: `from collections import deque

class StreamProcessor:
    def __init__(self, dlq_producer, window_size=1000, error_threshold=0.05):
        self.dlq = dlq_producer
        self.window = deque(maxlen=window_size)
        self.threshold = error_threshold

    def process_batch(self, records):
        for msg in records:
            try:
                parsed = validate_and_transform(msg.value)
                self.window.append(0)
                write_to_sink(parsed)
            except (ValueError, KeyError) as exc:
                self.window.append(1)
                self.dlq.send(
                    topic="orders.dlq",
                    value=msg.value,
                    headers=[("error", str(exc)), ("offset", str(msg.offset))],
                )
                if len(self.window) == self.window.maxlen:
                    err_rate = sum(self.window) / len(self.window)
                    if err_rate > self.threshold:
                        raise RuntimeError(f"Circuit breaker tripped: {err_rate:.1%} errors")`,
        },
        tradeoffs: [
          {
            option: "Route Bad Records to DLQ + Continue Processing",
            pros: "Maintains 99.99% throughput and low consumer lag even when occasional malformed events arrive.",
            cons: "Breaks strict per-key ordering for the quarantined record until it is fixed and replayed from the DLQ.",
          },
          {
            option: "Fail-Fast / Halt Partition on Any Error",
            pros: "Guarantees zero out-of-order or missing records in financial ledgers.",
            cons: "A single bad payload triggers an immediate outage and pages on-call engineers at 3 AM.",
          },
        ],
        pitfalls: [
          "Writing to a DLQ without attaching metadata headers (original topic, partition, offset, stacktrace, timestamp), making replay impossible.",
          "Having no monitoring or automated replay runbook for the DLQ—turning it into a silent 'data graveyard' where millions of events rot.",
          "Setting a Circuit Breaker without a minimum sample size (e.g., tripping on 1 error out of 1 total message = 100% error rate at startup).",
        ],
      },
      steps: [
        {
          id: "s1",
          chapter: "problem",
          title: "Poison Pill Blocks Partition",
          description: "Message #901 fails JSON parsing. Consumer crashes, restarts, re-reads #901, and crashes forever. Lag skyrockets.",
          body: [
            "Kafka consumers track progress by committing the offset of the last successfully processed message. When message #901 arrives with a truncated JSON payload or unexpected `NaN` string, an unhandled `JSONDecodeError` crashes the consumer pod.",
            "Kubernetes restarts the pod in `CrashLoopBackOff`. Because offset #901 was never committed, the restarted consumer fetches #901 again and crashes immediately. Within 60 seconds, consumer lag on that partition grows by 3,000,000 messages while 49,999 valid events/sec sit stuck behind one bad record.",
          ],
          keyIdea: "Never let 1 malformed record block 1,000,000 valid records.",
          callout: {
            kind: "warning",
            title: "Head-of-Line Blocking",
            text: "In a 64-partition topic, 1 poison pill stalls 1/64th of your traffic (~780 msg/s); if it's a schema bug affecting all partitions, 100% of your 50,000 msg/s pipeline halts.",
          },
          nodes: [
            { id: "k", label: "Kafka Partition", sublabel: "Msg #901 (Bad)", kind: "queue", x: 18, y: 50, status: "error", badge: "Poison Pill" },
            { id: "con", label: "Consumer", sublabel: "CrashLoopBackOff", kind: "worker", x: 52, y: 50, status: "error" },
            { id: "dw", label: "Warehouse", sublabel: "0 rows arriving", kind: "database", x: 84, y: 50, status: "idle" },
          ],
          edges: [
            { id: "e1", from: "k", to: "con", label: "Infinite retry", active: true, variant: "error", packets: 4 },
            { id: "e2", from: "con", to: "dw", active: false },
          ],
          metrics: [
            { label: "Throughput", value: "0 msg/s", tone: "bad" },
            { label: "Consumer Lag", value: "+3M / min", tone: "bad" },
            { label: "Restarts", value: "42", tone: "bad" },
            { label: "Isolation", value: "None", tone: "bad" },
          ],
        },
        {
          id: "s2",
          chapter: "walkthrough",
          title: "DLQ + Circuit Breaker",
          description: "Bad record #901 + stacktrace are routed to a DLQ topic so valid messages keep flowing. If error rate exceeds 5%, the Circuit Breaker trips and alerts.",
          body: [
            "Wrapping deserialization and schema validation in a try/catch block allows the consumer to divert message #901 to an `orders.dlq` topic—preserving the raw bytes, original offset, timestamp, and exception message in Kafka headers—and then commit offset #901 so the partition moves on.",
            "However, blindly sending records to a DLQ can hide a catastrophic bug (e.g., a broken producer deploy causing 100% parse failures). A sliding-window Circuit Breaker tracks the error ratio over the last 1,000 messages: isolated 0.01% errors go to the DLQ silently, while >5% errors trip the breaker and pause consumption before 10M records are misrouted.",
          ],
          keyIdea: "DLQ handles isolated bad rows; Circuit Breakers catch systemic bugs.",
          callout: {
            kind: "math",
            title: "Sliding Window Threshold",
            text: "Over a 1,000-message window with a 5% threshold, up to 50 isolated bad records are quarantined to the DLQ without halting traffic; the 51st trips the Circuit Breaker.",
          },
          nodes: [
            { id: "k", label: "Kafka Partition", sublabel: "50k msg/s", kind: "queue", x: 16, y: 50, status: "active" },
            { id: "con", label: "Validator + CB", sublabel: "Error rate: 0.01%", kind: "worker", x: 50, y: 50, status: "success", badge: "Healthy" },
            { id: "dw", label: "Warehouse", sublabel: "49,999 valid/s", kind: "database", x: 84, y: 28, status: "success" },
            { id: "dlq", label: "DLQ Topic", sublabel: "Msg #901 + error", kind: "alert", x: 84, y: 74, status: "warning", badge: "1 Isolated" },
          ],
          edges: [
            { id: "e1", from: "k", to: "con", active: true, variant: "fast", packets: 3 },
            { id: "e2", from: "con", to: "dw", label: "Valid stream", active: true, variant: "fast", packets: 3 },
            { id: "e3", from: "con", to: "dlq", label: "Bad record", active: true, variant: "bottleneck", packets: 1 },
          ],
          metrics: [
            { label: "Throughput", value: "49,999 msg/s", tone: "good" },
            { label: "Consumer Lag", value: "0", tone: "good" },
            { label: "DLQ Count", value: "1", tone: "warn" },
            { label: "Circuit Breaker", value: "Closed (<5%)", tone: "good" },
          ],
        },
        {
          id: "s3",
          chapter: "edge-case",
          title: "Edge Case: DLQ Replay & Poison-Pill Storms",
          description: "How do you safely replay 50,000 DLQ messages after fixing a parser bug without creating an infinite DLQ loop or out-of-order overwrites?",
          body: [
            "Once an engineer fixes the bug that sent records to `orders.dlq`, replaying them blindly back into the main `orders` topic can overwrite newer state (e.g., an older `ORDER_CREATED` event overwriting a newer `ORDER_CANCELLED` row). Always include an `event_version` or `updated_at` watermark in your sink's `MERGE` condition so stale replayed events never clobber newer records.",
            "Additionally, tag every replayed message with a `retry_count` header. If a record still fails after 3 replay attempts, move it to a permanent `orders.dlq.archive` bucket in S3 for manual inspection rather than looping it through the main topic.",
          ],
          keyIdea: "Replay DLQs with `retry_count` caps and `updated_at` watermarks to prevent stale overwrites.",
          callout: {
            kind: "code",
            title: "Idempotent Replay Guard",
            text: "Prevent replayed DLQ events from overwriting newer warehouse rows:",
            code: "MERGE INTO orders t USING dlq_replay s ON t.id = s.id WHEN MATCHED AND s.updated_at > t.updated_at THEN UPDATE ...",
          },
          nodes: [
            { id: "dlq", label: "orders.dlq", sublabel: "50k fixed msgs", kind: "queue", x: 18, y: 50, status: "warning" },
            { id: "rep", label: "Replay Worker", sublabel: "retry_count <= 3", kind: "worker", x: 52, y: 50, status: "active", badge: "Throttled" },
            { id: "dw", label: "Warehouse MERGE", sublabel: "Checks updated_at", kind: "database", x: 84, y: 28, status: "success" },
            { id: "arc", label: "S3 Quarantine", sublabel: "Unrecoverable", kind: "storage", x: 84, y: 74, status: "idle" },
          ],
          edges: [
            { id: "e1", from: "dlq", to: "rep", active: true, variant: "normal", packets: 2 },
            { id: "e2", from: "rep", to: "dw", label: "Valid + newer", active: true, variant: "fast", packets: 2 },
            { id: "e3", from: "rep", to: "arc", label: "retry > 3", active: true, variant: "dashed", packets: 1 },
          ],
          metrics: [
            { label: "Stale Overwrites", value: "0", tone: "good" },
            { label: "Max Retries", value: "3", tone: "neutral" },
            { label: "Replay Rate", value: "5,000 / s", tone: "good" },
            { label: "Data Loss", value: "0%", tone: "good" },
          ],
        },
        {
          id: "s4",
          chapter: "recap",
          title: "Resilient Error Handling Recap",
          description: "Separate isolated data defects from systemic outages using DLQs, Circuit Breakers, and safe replay.",
          body: [
            "A production streaming consumer should never crash on bad user input. By routing malformed records with full error headers to a DLQ, 99.99% of valid traffic continues flowing with zero lag.",
            "Pairing the DLQ with a sliding-window Circuit Breaker ensures that if a bad deploy breaks >5% of incoming events, the pipeline trips and pages on-call immediately instead of quietly dumping millions of events into a graveyard.",
          ],
          keyIdea: "Quarantine the 0.01%, trip the breaker on the 5%, and always build a safe replay path.",
          callout: {
            kind: "insight",
            title: "Monitor DLQ Velocity",
            text: "Alert on DLQ message rate (msgs/min), not just total count, so you catch silent schema regressions within minutes.",
          },
          takeaways: [
            "Never crash a Kafka consumer on a single deserialization error—quarantine it to a DLQ with offset + stacktrace headers.",
            "Use a sliding-window Circuit Breaker (e.g., >5% errors over 1,000 msgs) to halt systemic failures before data loss compounds.",
            "Protect DLQ replays with `retry_count` limits and `updated_at` watermarks so old events never overwrite newer state.",
          ],
          nodes: [
            { id: "in", label: "Kafka Stream", sublabel: "50k msg/s", kind: "queue", x: 18, y: 50, status: "active" },
            { id: "cb", label: "DLQ + Breaker", sublabel: "0.01% quarantined", kind: "worker", x: 52, y: 50, status: "success" },
            { id: "out", label: "Warehouse + Replay", sublabel: "Zero lag, zero loss", kind: "database", x: 84, y: 50, status: "success", badge: "Resilient" },
          ],
          edges: [
            { id: "e1", from: "in", to: "cb", active: true, variant: "fast", packets: 3 },
            { id: "e2", from: "cb", to: "out", active: true, variant: "fast", packets: 3 },
          ],
          metrics: [
            { label: "Uptime", value: "99.99%", tone: "good" },
            { label: "Consumer Lag", value: "0", tone: "good" },
            { label: "Systemic Guard", value: "5% CB", tone: "good" },
            { label: "Replayability", value: "100%", tone: "good" },
          ],
        },
      ],
    },
  ],
};

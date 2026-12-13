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
      steps: [
        {
          id: "s1",
          title: "Anti-Pattern: Using datetime.now()",
          description: "If a task queries WHERE dt = CURRENT_DATE(), re-running yesterday's failed job today overwrites yesterday with today's data!",
          keyIdea: "Never use wall-clock time inside a batch transform.",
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
          title: "Parameterized by Logical Date (ds)",
          description: "Each DAG run injects its logical partition date (ds). Multiple backfill days execute in parallel, each atomically replacing only its own partition.",
          keyIdea: "Deterministic inputs + partition overwrite = safe parallel backfills.",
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
      steps: [
        {
          id: "s1",
          title: "Unchecked Breaking Change",
          description: "Producer drops price_cents and emits amount_usd. Downstream consumers crash or silently populate NULLs.",
          keyIdea: "Without a contract, upstream refactors become downstream P0 incidents.",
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
          title: "Schema Registry + CI Contract Gate",
          description: "CI checks Protobuf/Avro compatibility against the Schema Registry. Breaking renames are blocked before deploy; additive fields are allowed.",
          keyIdea: "Catch breaking schema changes in CI, not in production at 3 AM.",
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
      steps: [
        {
          id: "s1",
          title: "Poison Pill Blocks Partition",
          description: "Message #901 fails JSON parsing. Consumer crashes, restarts, re-reads #901, and crashes forever. Lag skyrockets.",
          keyIdea: "Never let 1 malformed record block 1,000,000 valid records.",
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
          title: "DLQ + Circuit Breaker",
          description: "Bad record #901 + stacktrace are routed to a DLQ topic so valid messages keep flowing. If error rate exceeds 5%, the Circuit Breaker trips and alerts.",
          keyIdea: "DLQ handles isolated bad rows; Circuit Breakers catch systemic bugs.",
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
      ],
    },
  ],
};


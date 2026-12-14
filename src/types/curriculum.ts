export type Difficulty = "Beginner" | "Intermediate" | "Advanced";

export type NodeKind =
  | "client"
  | "server"
  | "database"
  | "storage"
  | "queue"
  | "worker"
  | "cache"
  | "router"
  | "analytics"
  | "alert";

export type NodeStatus = "idle" | "active" | "success" | "warning" | "error";

export interface DiagramNode {
  id: string;
  label: string;
  sublabel?: string;
  kind: NodeKind;
  /** Percentage coordinates (0–100) on the canvas */
  x: number;
  y: number;
  status?: NodeStatus;
  /** Optional small pill badge on the node, e.g. "64 MB" or "3x Lag" */
  badge?: string;
}

export interface DiagramEdge {
  id: string;
  from: string;
  to: string;
  label?: string;
  active?: boolean;
  /** Visual packet style when active */
  variant?: "normal" | "fast" | "bottleneck" | "error" | "dashed";
  /** Number of animated packets along the edge */
  packets?: number;
}

export interface StepMetric {
  label: string;
  value: string;
  tone?: "neutral" | "good" | "warn" | "bad";
}

export type StepChapter = "problem" | "walkthrough" | "edge-case" | "recap";

export interface StepCallout {
  kind: "insight" | "warning" | "math" | "code" | "next";
  title?: string;
  text: string;
  code?: string;
}

export interface StepCompare {
  leftTitle: string;
  leftItems: string[];
  rightTitle: string;
  rightItems: string[];
}

export interface LessonStep {
  id: string;
  title: string;
  shortTitle?: string;
  description: string;
  chapter?: StepChapter;
  body?: string[];
  changes?: string[];
  keyIdea?: string;
  callout?: StepCallout;
  compare?: StepCompare;
  takeaways?: string[];
  nodes: DiagramNode[];
  edges: DiagramEdge[];
  metrics: StepMetric[];
}

export interface LessonDeepDive {
  overview: string;
  productionCode?: {
    title: string;
    language?: string;
    code: string;
  };
  tradeoffs?: { option: string; pros: string; cons: string }[];
  pitfalls?: string[];
}

export interface Lesson {
  slug: string;
  moduleId: string;
  number: number; // 1..26
  title: string;
  durationMin: number;
  difficulty: Difficulty;
  scenario: string;
  youWillLearn: string[];
  deepDive?: LessonDeepDive;
  steps: LessonStep[];
}

export interface Module {
  id: string;
  number: string; // "01".."06"
  title: string;
  subtitle: string;
  accentColor: string;
  lessons: Lesson[];
}

export interface PracticeQuestion {
  id: string;
  title: string;
  moduleTitle: string;
  difficulty: Difficulty;
  durationMin: number;
  scenario: string;
  question: string;
  options: {
    id: string;
    label: string;
    detail: string;
    outcome?: {
      badge: string;
      nodes: DiagramNode[];
      edges: DiagramEdge[];
      metrics: StepMetric[];
    };
  }[];
  correctOptionId: string;
  explanation: string;
  hint?: string;
  relatedLessonSlug?: string;
  beforeNodes: DiagramNode[];
  beforeEdges: DiagramEdge[];
  beforeMetrics: StepMetric[];
  afterNodes: DiagramNode[];
  afterEdges: DiagramEdge[];
  afterMetrics: StepMetric[];
}

export interface SpotWeakPointExercise {
  id: string;
  title: string;
  moduleTitle: string;
  difficulty: Difficulty;
  durationMin: number;
  scenario: string;
  prompt: string;
  weakNodeIds: string[];
  explanation: string;
  nodes: DiagramNode[];
  edges: DiagramEdge[];
  metrics: StepMetric[];
}

export interface MathExercise {
  id: string;
  title: string;
  moduleTitle: string;
  difficulty: Difficulty;
  durationMin: number;
  summary: string;
  kind: "parquet-sizing" | "kafka-partitions" | "warehouse-scan";
}

export interface QuickCheckQuestion {
  id: string;
  prompt: string;
  options: string[];
  correctIndex: number;
  reason: string;
}

export interface QuickCheckExercise {
  id: string;
  title: string;
  moduleTitle: string;
  difficulty: Difficulty;
  durationMin: number;
  summary: string;
  questions: QuickCheckQuestion[];
}

export interface BlueprintStage {
  label: string;
  scale: string;
  summary: string;
  nodes: DiagramNode[];
  edges: DiagramEdge[];
  metrics: StepMetric[];
}

export interface Blueprint {
  id: string;
  title: string;
  subtitle: string;
  scale: string;
  latencyTarget: string;
  stack: string[];
  flow: string[];
  tradeoffs: { decision: string; why: string }[];
  costEstimate?: string;
  failureMode?: string;
  stages?: BlueprintStage[];
  relatedLessonSlug: string;
}

export interface CheatsheetCardItem {
  title: string;
  table?: { headers: string[]; rows: string[][] };
  bullets?: string[];
  orderedSteps?: string[];
  callout?: { tone: "tip" | "warn"; text: string };
  seeSteps?: { label: string; href: string }[];
}

export interface CheatsheetSection {
  lessonTitle: string;
  lessonSlug?: string;
  cards: CheatsheetCardItem[];
}

export interface Cheatsheet {
  id: string;
  title: string;
  category: string;
  group?: "module" | "course";
  badgeLabel?: string;
  metaText?: string;
  summary: string;
  columns: string[];
  rows: string[][];
  gotcha?: string;
  relatedLessonSlug?: string;
  formulas?: { label: string; value: string }[];
  snippets?: { label: string; code: string }[];
  progression?: {
    title: string;
    subtitle: string;
    steps: { num: string; title: string; detail: string }[];
  };
  sections?: CheatsheetSection[];
}


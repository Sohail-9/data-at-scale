"use client";

import React, {
  useCallback,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import { LocateFixed, Maximize2, Minimize2, RotateCcw, X } from "lucide-react";
import type { DiagramEdge, DiagramNode, NodeKind, NodeStatus } from "@/types/curriculum";

interface StepDiagramProps {
  nodes: DiagramNode[];
  edges: DiagramEdge[];
  stepKey: string;
  onNodeClick?: (nodeId: string) => void;
  fillHeight?: boolean;
}

const VIEW_W = 1000;
const VIEW_H = 540;
const INK = "#1e1b2e";
const ISO_SLOPE = 0.57735; // tan(30deg)

const DROP_MS = 280;
const EDGE_DRAW_MS = 240;
const SIBLING_STAGGER_MS = 100;
const PILL_POP_MS = 200;
const MAX_CASCADE_MS = 1800;

interface TilePalette {
  top: string;
  topShade: string;
  side: string;
  rim: string;
  accent: string;
  glow: string;
  pillBg: string;
  pillText: string;
}

function easeOutCubic(t: number): number {
  const c = Math.max(0, Math.min(1, t));
  return 1 - Math.pow(1 - c, 3);
}

function easeOutBack(t: number): number {
  const c = Math.max(0, Math.min(1, t));
  const c1 = 1.70158;
  const c3 = c1 + 1;
  return 1 + c3 * Math.pow(c - 1, 3) + c1 * Math.pow(c - 1, 2);
}

function getTilePalette(status: NodeStatus = "idle", kind: NodeKind): TilePalette {
  if (status === "error") {
    return {
      top: "#ffe4e6",
      topShade: "#fecdd3",
      side: "#fda4af",
      rim: "#fff1f2",
      accent: "#be123c",
      glow: "rgba(244, 63, 94, 0.28)",
      pillBg: "#ffe4e6",
      pillText: "#9f1239",
    };
  }
  if (status === "warning") {
    return {
      top: "#fef3c7",
      topShade: "#fde68a",
      side: "#fcd34d",
      rim: "#fffbeb",
      accent: "#b45309",
      glow: "rgba(245, 158, 11, 0.28)",
      pillBg: "#fef3c7",
      pillText: "#92400e",
    };
  }
  if (status === "success") {
    return {
      top: "#d8f3dc",
      topShade: "#bfe9c7",
      side: "#95d5a7",
      rim: "#eefbf1",
      accent: "#059669",
      glow: "rgba(34, 197, 94, 0.26)",
      pillBg: "#d8f3dc",
      pillText: "#134e32",
    };
  }
  if (status === "active") {
    return {
      top: "#dbeafe",
      topShade: "#bfdbfe",
      side: "#93c5fd",
      rim: "#eff6ff",
      accent: "#1d4ed8",
      glow: "rgba(59, 130, 246, 0.26)",
      pillBg: "#ffffff",
      pillText: "#1e1b2e",
    };
  }

  switch (kind) {
    case "database":
    case "storage":
      return {
        top: "#ede9fe",
        topShade: "#ddd6fe",
        side: "#c4b5fd",
        rim: "#f5f3ff",
        accent: "#6d28d9",
        glow: "rgba(139, 92, 246, 0.18)",
        pillBg: "#ffffff",
        pillText: "#1e1b2e",
      };
    case "queue":
    case "cache":
      return {
        top: "#fef3c7",
        topShade: "#fde68a",
        side: "#fcd34d",
        rim: "#fffbeb",
        accent: "#b45309",
        glow: "rgba(245, 158, 11, 0.18)",
        pillBg: "#ffffff",
        pillText: "#1e1b2e",
      };
    case "client":
    case "router":
      return {
        top: "#dbeafe",
        topShade: "#bfdbfe",
        side: "#93c5fd",
        rim: "#eff6ff",
        accent: "#1d4ed8",
        glow: "rgba(59, 130, 246, 0.18)",
        pillBg: "#ffffff",
        pillText: "#1e1b2e",
      };
    default:
      return {
        top: "#f3f0fa",
        topShade: "#e6e0f5",
        side: "#d1c7ec",
        rim: "#faf8ff",
        accent: "#4c1d95",
        glow: "rgba(109, 40, 217, 0.16)",
        pillBg: "#ffffff",
        pillText: "#1e1b2e",
      };
  }
}

function getTileSize(kind: NodeKind): { w: number; h: number; depth: number } {
  switch (kind) {
    case "worker":
    case "server":
    case "database":
      return { w: 128, h: 128, depth: 15 };
    case "queue":
    case "storage":
      return { w: 124, h: 120, depth: 13 };
    case "client":
    case "analytics":
      return { w: 122, h: 118, depth: 13 };
    default:
      return { w: 118, h: 116, depth: 12 };
  }
}

function wrapSublabel(text: string, maxChars = 16): string[] {
  if (text.length <= maxChars) return [text];
  const breakChars = [" ", "=", ",", "·", "/"];
  let splitIdx = -1;
  for (let i = Math.min(maxChars, text.length - 1); i >= 6; i--) {
    if (breakChars.includes(text[i])) {
      splitIdx = text[i] === " " ? i : i + 1;
      break;
    }
  }
  if (splitIdx === -1) {
    const line1 = text.slice(0, maxChars);
    const rest = text.slice(maxChars);
    const line2 = rest.length > maxChars - 2 ? `${rest.slice(0, maxChars - 3)}…` : rest;
    return [line1, line2];
  }
  const line1 = text.slice(0, splitIdx).trim();
  const rest = text.slice(splitIdx).trim();
  const line2 = rest.length > maxChars - 2 ? `${rest.slice(0, maxChars - 3)}…` : rest;
  return line2 ? [line1, line2] : [line1];
}

function getEdgeStyle(edge: DiagramEdge) {
  if (!edge.active) {
    return {
      stroke: "#b8b0c4",
      width: 1.6,
      dash: "5 5",
      speed: 0,
      dotColor: "#8b5cf6",
    };
  }
  switch (edge.variant) {
    case "fast":
      return {
        stroke: INK,
        width: 2,
        dash: undefined,
        speed: 0.36,
        dotColor: "#22c55e",
      };
    case "bottleneck":
      return {
        stroke: "#b45309",
        width: 2,
        dash: undefined,
        speed: 0.16,
        dotColor: "#f59e0b",
      };
    case "error":
      return {
        stroke: "#be123c",
        width: 2,
        dash: "6 4",
        speed: 0.24,
        dotColor: "#f43f5e",
      };
    case "dashed":
      return {
        stroke: "#6d28d9",
        width: 1.8,
        dash: "5 4",
        speed: 0.26,
        dotColor: "#8b5cf6",
      };
    default:
      return {
        stroke: INK,
        width: 2,
        dash: undefined,
        speed: 0.28,
        dotColor: "#f59e0b",
      };
  }
}

/**
 * Compute topological flow-order reveal timestamps for nodes, edges, pills, and packets.
 */
function computeRevealTimeline(nodes: DiagramNode[], edges: DiagramEdge[]) {
  const nodeRevealMs = new Map<string, number>();
  const edgeRevealMs = new Map<string, number>();
  const pillRevealMs = new Map<string, number>();
  const edgePacketStartMs = new Map<string, number>();

  if (nodes.length === 0) {
    return { nodeRevealMs, edgeRevealMs, pillRevealMs, edgePacketStartMs };
  }

  const nodeById = new Map(nodes.map((n) => [n.id, n]));
  const inDegree = new Map<string, number>(nodes.map((n) => [n.id, 0]));
  const outEdges = new Map<string, DiagramEdge[]>(nodes.map((n) => [n.id, []]));

  for (const e of edges) {
    if (!nodeById.has(e.from) || !nodeById.has(e.to)) continue;
    inDegree.set(e.to, (inDegree.get(e.to) ?? 0) + 1);
    outEdges.get(e.from)!.push(e);
  }

  for (const list of outEdges.values()) {
    list.sort((a, b) => {
      const na = nodeById.get(a.to)!;
      const nb = nodeById.get(b.to)!;
      return na.y !== nb.y ? na.y - nb.y : na.x - nb.x;
    });
  }

  let roots = nodes
    .filter((n) => (inDegree.get(n.id) ?? 0) === 0)
    .sort((a, b) => (a.x !== b.x ? a.x - b.x : a.y - b.y));

  if (roots.length === 0) {
    const sorted = [...nodes].sort((a, b) => (a.x !== b.x ? a.x - b.x : a.y - b.y));
    roots = [sorted[0]];
  }

  const queue: string[] = [];
  roots.forEach((r, idx) => {
    nodeRevealMs.set(r.id, idx * SIBLING_STAGGER_MS);
    queue.push(r.id);
  });

  const visited = new Set<string>();
  while (queue.length > 0) {
    queue.sort((a, b) => (nodeRevealMs.get(a) ?? 0) - (nodeRevealMs.get(b) ?? 0));
    const u = queue.shift()!;
    if (visited.has(u)) continue;
    visited.add(u);

    const tU = nodeRevealMs.get(u) ?? 0;
    const outgoing = outEdges.get(u) ?? [];

    outgoing.forEach((edge, idx) => {
      const tEdge = tU + DROP_MS * 0.78 + idx * SIBLING_STAGGER_MS;
      const prevEdgeT = edgeRevealMs.get(edge.id);
      if (prevEdgeT === undefined || tEdge < prevEdgeT) {
        edgeRevealMs.set(edge.id, tEdge);
      }

      const tTarget = tEdge + EDGE_DRAW_MS * 0.85;
      const prevTargetT = nodeRevealMs.get(edge.to);
      if (prevTargetT === undefined || tTarget < prevTargetT) {
        nodeRevealMs.set(edge.to, tTarget);
        if (!visited.has(edge.to)) {
          queue.push(edge.to);
        }
      }
    });
  }

  const maxReached = Math.max(0, ...Array.from(nodeRevealMs.values()));
  const unreached = nodes
    .filter((n) => !nodeRevealMs.has(n.id))
    .sort((a, b) => (a.x !== b.x ? a.x - b.x : a.y - b.y));
  unreached.forEach((n, idx) => {
    nodeRevealMs.set(n.id, maxReached + (idx + 1) * SIBLING_STAGGER_MS);
  });

  for (const e of edges) {
    if (!edgeRevealMs.has(e.id)) {
      const tFrom = nodeRevealMs.get(e.from) ?? 0;
      edgeRevealMs.set(e.id, tFrom + DROP_MS * 0.78);
    }
  }

  let rawEnd = 0;
  for (const t of nodeRevealMs.values()) {
    rawEnd = Math.max(rawEnd, t + DROP_MS + 100);
  }
  for (const t of edgeRevealMs.values()) {
    rawEnd = Math.max(rawEnd, t + EDGE_DRAW_MS);
  }
  const scale = rawEnd > MAX_CASCADE_MS ? MAX_CASCADE_MS / rawEnd : 1;

  if (scale < 1) {
    for (const [id, t] of nodeRevealMs.entries()) {
      nodeRevealMs.set(id, t * scale);
    }
    for (const [id, t] of edgeRevealMs.entries()) {
      edgeRevealMs.set(id, t * scale);
    }
  }

  for (const [id, t] of nodeRevealMs.entries()) {
    pillRevealMs.set(id, t + DROP_MS * scale + 100 * scale);
  }

  for (const e of edges) {
    const tFromDone = (nodeRevealMs.get(e.from) ?? 0) + DROP_MS * scale;
    const tEdgeDone = (edgeRevealMs.get(e.id) ?? 0) + EDGE_DRAW_MS * scale;
    const tToDone = (nodeRevealMs.get(e.to) ?? 0) + DROP_MS * scale;
    edgePacketStartMs.set(e.id, Math.max(tFromDone, tEdgeDone, tToDone));
  }

  return { nodeRevealMs, edgeRevealMs, pillRevealMs, edgePacketStartMs };
}

function projectIsoPoint(xPct: number, yPct: number) {
  const dx = (xPct - 50) / 17.5;
  const dy = (yPct - 50) / 15.2;
  const u = dx + dy;
  const v = -dx + dy;
  const step = 108;
  const sx = VIEW_W / 2 + (u - v) * step * 0.866;
  const sy = VIEW_H / 2 + (u + v) * step * 0.5;
  return { sx, sy, depth: u + v + dx * 0.01 };
}

/**
 * Clean isometric trunk-and-branch routing with Q-rounded bends,
 * ±8px bidirectional parallel offset, and ~3px clearance outside tile borders.
 */
function buildIsoTracePath(
  x1: number,
  y1: number,
  x2: number,
  y2: number,
  fromW: number,
  toW: number,
  parallelOffset = 0
) {
  const dx = x2 - x1;
  const dy = y2 - y1;
  const fromHalfW = (fromW / 2) * Math.SQRT2;
  const toHalfW = (toW / 2) * Math.SQRT2;

  if (dx > 60) {
    const sx = x1 + fromHalfW + 3;
    const sy = y1 + parallelOffset;
    const ex = x2 - toHalfW - 4;
    const ey = y2 + parallelOffset;
    const spanX = ex - sx;
    const spanY = ey - sy;

    if (spanX <= 12 || Math.abs(spanY) < 8) {
      return {
        d: `M ${sx.toFixed(1)} ${sy.toFixed(1)} L ${ex.toFixed(1)} ${ey.toFixed(1)}`,
        mx: (sx + ex) / 2,
        my: (sy + ey) / 2,
      };
    }

    const idealIsoRun = Math.abs(spanY) / ISO_SLOPE;
    const availForDiag = Math.max(18, spanX - 42);
    const diagRun = Math.min(availForDiag, idealIsoRun);
    const trunkLen = Math.max(18, (spanX - diagRun) * 0.42);

    const bx = sx + trunkLen;
    const kx = bx + diagRun;
    const r1 = Math.min(12, trunkLen * 0.55, Math.abs(spanY) * 0.35);
    const r2 = Math.min(12, (ex - kx) * 0.55, Math.abs(spanY) * 0.35);

    const dDiag = Math.hypot(kx - bx, spanY) || 1;
    const ux = (kx - bx) / dDiag;
    const uy = spanY / dDiag;

    const p1x = bx - r1;
    const p1y = sy;
    const p2x = bx + ux * r1;
    const p2y = sy + uy * r1;

    const p3x = kx - ux * r2;
    const p3y = ey - uy * r2;
    const p4x = kx + r2;
    const p4y = ey;

    return {
      d: [
        `M ${sx.toFixed(1)} ${sy.toFixed(1)}`,
        `L ${p1x.toFixed(1)} ${p1y.toFixed(1)}`,
        `Q ${bx.toFixed(1)} ${sy.toFixed(1)} ${p2x.toFixed(1)} ${p2y.toFixed(1)}`,
        `L ${p3x.toFixed(1)} ${p3y.toFixed(1)}`,
        `Q ${kx.toFixed(1)} ${ey.toFixed(1)} ${p4x.toFixed(1)} ${p4y.toFixed(1)}`,
        `L ${ex.toFixed(1)} ${ey.toFixed(1)}`,
      ].join(" "),
      mx: (bx + kx) / 2,
      my: (sy + ey) / 2,
    };
  }

  // Vertical or reverse-direction path with perpendicular offset and 3px tile clearance
  const dist = Math.hypot(dx, dy) || 1;
  const ux = dx / dist;
  const uy = dy / dist;
  const nx = -uy;
  const ny = ux;

  const trimStart = Math.min(fromHalfW * 0.85 + 3, dist * 0.32);
  const trimEnd = Math.min(toHalfW * 0.85 + 4, dist * 0.32);

  const sx = x1 + ux * trimStart + nx * parallelOffset;
  const sy = y1 + uy * trimStart + ny * parallelOffset;
  const ex = x2 - ux * trimEnd + nx * parallelOffset;
  const ey = y2 - uy * trimEnd + ny * parallelOffset;

  return {
    d: `M ${sx.toFixed(1)} ${sy.toFixed(1)} L ${ex.toFixed(1)} ${ey.toFixed(1)}`,
    mx: (sx + ex) / 2,
    my: (sy + ey) / 2,
  };
}

function isBatchEdge(edge: DiagramEdge, toNode?: DiagramNode): boolean {
  const lbl = (edge.label ?? "").toLowerCase();
  if (
    lbl.includes("batch") ||
    lbl.includes("parquet") ||
    lbl.includes("flush") ||
    lbl.includes("etl") ||
    lbl.includes("load")
  ) {
    return true;
  }
  return toNode?.kind === "storage" || toNode?.kind === "analytics";
}

function TileGlyph({ kind, color }: { kind: NodeKind; color: string }) {
  switch (kind) {
    case "database":
      return (
        <g stroke={color} strokeWidth="1.8" fill="none" strokeLinecap="round" strokeLinejoin="round">
          <ellipse cx="0" cy="-6" rx="9" ry="3.4" />
          <path d="M -9 -6 L -9 5 C -9 7.2 9 7.2 9 5 L 9 -6" />
          <path d="M -9 -0.5 C -9 1.6 9 1.6 9 -0.5" />
        </g>
      );
    case "storage":
      return (
        <g stroke={color} strokeWidth="1.8" fill="none" strokeLinecap="round" strokeLinejoin="round">
          <rect x="-9" y="-8" width="18" height="16" rx="3" />
          <line x1="-3" y1="-8" x2="-3" y2="8" />
          <line x1="3" y1="-8" x2="3" y2="8" />
        </g>
      );
    case "queue":
      return (
        <g stroke={color} strokeWidth="1.8" fill="none" strokeLinecap="round" strokeLinejoin="round">
          <rect x="-10" y="-7" width="20" height="14" rx="2.5" />
          <line x1="-4" y1="-7" x2="-4" y2="7" />
          <line x1="4" y1="-7" x2="4" y2="7" />
        </g>
      );
    case "cache":
      return (
        <g stroke={color} strokeWidth="1.8" fill="none" strokeLinecap="round" strokeLinejoin="round">
          <polygon points="1,-9 -7,1 0,1 -2,9 7,-1 0,-1" />
        </g>
      );
    case "client":
      return (
        <g stroke={color} strokeWidth="1.8" fill="none" strokeLinecap="round" strokeLinejoin="round">
          <circle cx="0" cy="-5" r="4" />
          <path d="M -8 7 C -8 2 8 2 8 7" />
        </g>
      );
    case "router":
      return (
        <g stroke={color} strokeWidth="1.8" fill="none" strokeLinecap="round" strokeLinejoin="round">
          <circle cx="0" cy="0" r="3" />
          <path d="M 0 -9 L 0 -3 M -7 6 L -2 2 M 7 6 L 2 2" />
        </g>
      );
    case "analytics":
      return (
        <g stroke={color} strokeWidth="1.8" fill="none" strokeLinecap="round" strokeLinejoin="round">
          <line x1="-7" y1="6" x2="-7" y2="1" />
          <line x1="0" y1="6" x2="0" y2="-5" />
          <line x1="7" y1="6" x2="7" y2="-2" />
        </g>
      );
    case "alert":
      return (
        <g stroke={color} strokeWidth="1.8" fill="none" strokeLinecap="round" strokeLinejoin="round">
          <path d="M 0 -8 L 9 7 L -9 7 Z" />
          <line x1="0" y1="-3" x2="0" y2="2" />
          <circle cx="0" cy="4.8" r="0.6" fill={color} />
        </g>
      );
    default:
      return (
        <g stroke={color} strokeWidth="1.8" fill="none" strokeLinecap="round" strokeLinejoin="round">
          <rect x="-9" y="-7" width="18" height="6" rx="2" />
          <rect x="-9" y="1" width="18" height="6" rx="2" />
          <circle cx="-5" cy="-4" r="0.8" fill={color} />
          <circle cx="-5" cy="4" r="0.8" fill={color} />
        </g>
      );
  }
}

export default function StepDiagram({
  nodes,
  edges,
  stepKey,
  onNodeClick,
  fillHeight = false,
}: StepDiagramProps) {
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [zoom, setZoom] = useState(1);
  const [pan, setPan] = useState({ x: 0, y: 0 });
  const [isDragging, setIsDragging] = useState(false);
  const [replayNonce, setReplayNonce] = useState(0);
  const dragRef = useRef<{ x: number; y: number; px: number; py: number } | null>(null);
  const [selection, setSelection] = useState<{ key: string; id: string } | null>(null);
  const selectedNodeId = selection?.key === stepKey ? selection.id : null;

  const svgRef = useRef<SVGSVGElement | null>(null);
  const sceneGroupRef = useRef<SVGGElement | null>(null);

  // Edge animation & reveal refs
  const edgeGroupRefs = useRef<Map<string, SVGGElement>>(new Map());
  const pathRefs = useRef<Map<string, SVGPathElement>>(new Map());
  const edgeLabelRefs = useRef<Map<string, SVGGElement>>(new Map());
  const packetGroupRefs = useRef<Map<string, SVGGElement>>(new Map());
  const packetRefs = useRef<Map<string, SVGElement>>(new Map());
  const trailRefs = useRef<Map<string, SVGCircleElement>>(new Map());

  // Node animation & reveal refs
  const nodeDropRefs = useRef<Map<string, SVGGElement>>(new Map());
  const nodeShadowRefs = useRef<Map<string, SVGGElement>>(new Map());
  const nodeGlowRefs = useRef<Map<string, SVGGElement>>(new Map());
  const nodePressRefs = useRef<Map<string, SVGGElement>>(new Map());
  const nodePillRefs = useRef<Map<string, SVGGElement>>(new Map());
  const rimRefs = useRef<Map<string, SVGRectElement>>(new Map());

  // Diff-based transition & timeline refs
  const prevStepKeyRef = useRef<string | null>(null);
  const prevNodeIdsRef = useRef<Set<string>>(new Set());
  const prevEdgeIdsRef = useRef<Set<string>>(new Set());
  const prevBadgesRef = useRef<Map<string, string | undefined>>(new Map());
  const existingNodesRef = useRef<Set<string>>(new Set());
  const existingEdgesRef = useRef<Set<string>>(new Set());
  const existingPillsRef = useRef<Set<string>>(new Set());

  const revealStartRef = useRef<number>(0);
  const snappedRef = useRef<boolean>(false);
  const reducedMotionRef = useRef<boolean>(false);
  const phaseRef = useRef<Map<string, number>>(new Map());
  const impactUntilRef = useRef<Map<string, number>>(new Map());

  const snapRevealToSettled = useCallback(() => {
    snappedRef.current = true;
  }, []);

  const projectedMap = useMemo(() => {
    const map = new Map<
      string,
      { node: DiagramNode; sx: number; sy: number; depth: number; size: { w: number; h: number; depth: number } }
    >();
    for (const n of nodes) {
      const { sx, sy, depth } = projectIsoPoint(n.x, n.y);
      map.set(n.id, { node: n, sx, sy, depth, size: getTileSize(n.kind) });
    }
    return map;
  }, [nodes]);

  const sortedProjected = useMemo(
    () => Array.from(projectedMap.values()).sort((a, b) => a.depth - b.depth),
    [projectedMap]
  );

  // Bidirectional edge offset (±8px parallel separation when opposite edges share a node pair)
  const edgeOffsetMap = useMemo(() => {
    const offsets = new Map<string, number>();
    const pairMap = new Map<string, DiagramEdge[]>();
    for (const e of edges) {
      const key = e.from < e.to ? `${e.from}::${e.to}` : `${e.to}::${e.from}`;
      const list = pairMap.get(key) ?? [];
      list.push(e);
      pairMap.set(key, list);
    }
    for (const list of pairMap.values()) {
      if (list.length < 2) continue;
      const hasForward = list.some((e) => e.from < e.to);
      const hasBackward = list.some((e) => e.from > e.to);
      if (hasForward && hasBackward) {
        for (const e of list) {
          offsets.set(e.id, e.from < e.to ? -8 : 8);
        }
      } else {
        list.forEach((e, idx) => {
          offsets.set(e.id, (idx - (list.length - 1) / 2) * 14);
        });
      }
    }
    return offsets;
  }, [edges]);

  const timeline = useMemo(
    () => computeRevealTimeline(nodes, edges),
    [nodes, edges]
  );

  const selectedNode = selectedNodeId
    ? projectedMap.get(selectedNodeId)?.node ?? null
    : null;
  const hasAnyActiveNode = nodes.some((n) => n.status && n.status !== "idle");

  // Tight viewport framing around settled bounding box (~40px padding)
  const fitViewport = useCallback(() => {
    const grp = sceneGroupRef.current;
    if (!grp) {
      setZoom(1);
      setPan({ x: 0, y: 0 });
      return;
    }
    try {
      const bbox = grp.getBBox();
      if (bbox.width <= 0 || bbox.height <= 0) {
        setZoom(1);
        setPan({ x: 0, y: 0 });
        return;
      }
      const paddedW = bbox.width + 80;
      const paddedH = bbox.height + 80;
      const scaleX = VIEW_W / paddedW;
      const scaleY = VIEW_H / paddedH;
      const nextZoom = Math.min(1.65, Math.max(0.55, Math.min(scaleX, scaleY)));
      const cx = bbox.x + bbox.width / 2;
      const cy = bbox.y + bbox.height / 2;
      setZoom(Number(nextZoom.toFixed(3)));
      setPan({
        x: Math.round((VIEW_W / 2 - cx) * nextZoom),
        y: Math.round((VIEW_H / 2 - cy) * nextZoom),
      });
    } catch {
      setZoom(1);
      setPan({ x: 0, y: 0 });
    }
  }, []);

  // Diff-based step transition + Replay trigger + tight camera framing
  useLayoutEffect(() => {
    const prefersReduced =
      typeof window !== "undefined" &&
      window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    reducedMotionRef.current = prefersReduced;

    const isReplay = prevStepKeyRef.current === stepKey && replayNonce > 0;
    const isInitial = prevStepKeyRef.current === null;

    if (isInitial || isReplay) {
      existingNodesRef.current = new Set();
      existingEdgesRef.current = new Set();
      existingPillsRef.current = new Set();
    } else {
      existingNodesRef.current = new Set(
        nodes.filter((n) => prevNodeIdsRef.current.has(n.id)).map((n) => n.id)
      );
      existingEdgesRef.current = new Set(
        edges.filter((e) => prevEdgeIdsRef.current.has(e.id)).map((e) => e.id)
      );
      existingPillsRef.current = new Set(
        nodes
          .filter(
            (n) =>
              prevNodeIdsRef.current.has(n.id) &&
              prevBadgesRef.current.get(n.id) === n.badge
          )
          .map((n) => n.id)
      );
    }

    prevStepKeyRef.current = stepKey;
    prevNodeIdsRef.current = new Set(nodes.map((n) => n.id));
    prevEdgeIdsRef.current = new Set(edges.map((e) => e.id));
    prevBadgesRef.current = new Map(nodes.map((n) => [n.id, n.badge]));

    for (const n of nodes) {
      const dropEl = nodeDropRefs.current.get(n.id);
      if (dropEl) {
        dropEl.setAttribute("transform", "translate(0, 0)");
      }
    }

    snappedRef.current = prefersReduced;
    revealStartRef.current = performance.now();
    phaseRef.current.clear();
    impactUntilRef.current.clear();

    const raf = window.requestAnimationFrame(() => {
      for (const n of nodes) {
        const dropEl = nodeDropRefs.current.get(n.id);
        if (dropEl) {
          dropEl.setAttribute("transform", "translate(0, 0)");
        }
      }
      fitViewport();
      revealStartRef.current = performance.now();
    });
    return () => window.cancelAnimationFrame(raf);
  }, [stepKey, nodes, edges, replayNonce, fitViewport]);

  const edgesMeta = useMemo(
    () =>
      edges.map((e) => {
        const toNode = nodes.find((n) => n.id === e.to);
        const style = getEdgeStyle(e);
        const markerId = !e.active
          ? "url(#iso-arrow-idle)"
          : e.variant === "bottleneck"
          ? "url(#iso-arrow-warn)"
          : e.variant === "error"
          ? "url(#iso-arrow-err)"
          : "url(#iso-arrow-ink)";
        return {
          id: e.id,
          to: e.to,
          active: Boolean(e.active),
          count: e.active ? e.packets ?? 3 : 0,
          speed: style.speed,
          dash: style.dash,
          markerId,
          batch: isBatchEdge(e, toNode),
        };
      }),
    [edges, nodes]
  );

  // Unified 60fps loop: diff-based reveal + packet trails + keycap impact physics
  useEffect(() => {
    let rafId = 0;
    let lastTs = performance.now();

    const tick = (now: number) => {
      const dt = Math.min(0.05, (now - lastTs) / 1000);
      lastTs = now;
      const elapsed = snappedRef.current
        ? Number.POSITIVE_INFINITY
        : Math.max(0, now - revealStartRef.current);

      // Compute earliest new element offset so diff-only reveals start immediately at t=0
      let minNewOffset = Number.POSITIVE_INFINITY;
      for (const n of nodes) {
        if (!existingNodesRef.current.has(n.id)) {
          minNewOffset = Math.min(minNewOffset, timeline.nodeRevealMs.get(n.id) ?? 0);
        }
      }
      for (const meta of edgesMeta) {
        if (!existingEdgesRef.current.has(meta.id)) {
          minNewOffset = Math.min(minNewOffset, timeline.edgeRevealMs.get(meta.id) ?? 0);
        }
      }
      const timeShift = Number.isFinite(minNewOffset) ? minNewOffset : 0;

      // 1. Nodes: keep existing anchored, drop-in newly added only
      for (const n of nodes) {
        const isExisting = existingNodesRef.current.has(n.id);
        const startMs = Math.max(0, (timeline.nodeRevealMs.get(n.id) ?? 0) - timeShift);
        const p = isExisting ? 1 : Math.max(0, Math.min(1, (elapsed - startMs) / DROP_MS));
        const eased = easeOutCubic(p);

        const isActive = Boolean(n.status && n.status !== "idle");
        const targetOpacity = hasAnyActiveNode && !isActive ? 0.35 : 1;

        const dropEl = nodeDropRefs.current.get(n.id);
        if (dropEl) {
          const dy = -14 * (1 - eased);
          dropEl.setAttribute("transform", `translate(0, ${dy.toFixed(2)})`);
          dropEl.setAttribute("opacity", (targetOpacity * eased).toFixed(3));
        }

        const shadowEl = nodeShadowRefs.current.get(n.id);
        if (shadowEl) {
          const sScale = 0.72 + 0.28 * eased;
          shadowEl.setAttribute("opacity", (targetOpacity * eased).toFixed(3));
          shadowEl.setAttribute("transform", `scale(${sScale.toFixed(3)})`);
        }

        const glowEl = nodeGlowRefs.current.get(n.id);
        if (glowEl) {
          glowEl.setAttribute("opacity", eased.toFixed(3));
        }

        const pillEl = nodePillRefs.current.get(n.id);
        if (pillEl) {
          const pillSettled = existingPillsRef.current.has(n.id);
          const pillStart = isExisting
            ? 40
            : Math.max(0, (timeline.pillRevealMs.get(n.id) ?? startMs + DROP_MS + 100) - timeShift);
          const pp = pillSettled
            ? 1
            : Math.max(0, Math.min(1, (elapsed - pillStart) / PILL_POP_MS));
          const pScale = 0.85 + 0.15 * easeOutBack(pp);
          pillEl.setAttribute("opacity", easeOutCubic(pp).toFixed(3));
          pillEl.setAttribute("transform", `scale(${pScale.toFixed(3)})`);
        }
      }

      // 2. Edges: draw-on newly added only, then start continuous packets
      for (const meta of edgesMeta) {
        const isExisting = existingEdgesRef.current.has(meta.id);
        const edgeStart = Math.max(0, (timeline.edgeRevealMs.get(meta.id) ?? 0) - timeShift);
        const ep = isExisting
          ? 1
          : Math.max(0, Math.min(1, (elapsed - edgeStart) / EDGE_DRAW_MS));
        const easedEdge = easeOutCubic(ep);

        const edgeGrp = edgeGroupRefs.current.get(meta.id);
        if (edgeGrp) {
          const targetEdgeOpacity = meta.active ? 1 : 0.35;
          edgeGrp.setAttribute("opacity", (ep > 0 ? targetEdgeOpacity : 0).toFixed(3));
        }

        const pathEl = pathRefs.current.get(meta.id);
        if (!pathEl) continue;
        const len = pathEl.getTotalLength();
        if (len <= 0) continue;

        if (ep < 1) {
          pathEl.style.strokeDasharray = `${len} ${len}`;
          pathEl.style.strokeDashoffset = `${(len * (1 - easedEdge)).toFixed(1)}`;
          if (ep >= 0.86) {
            pathEl.setAttribute("marker-end", meta.markerId);
          } else {
            pathEl.removeAttribute("marker-end");
          }
        } else {
          pathEl.style.strokeDasharray = meta.dash ?? "none";
          pathEl.style.strokeDashoffset = "0";
          pathEl.setAttribute("marker-end", meta.markerId);
        }

        const lblEl = edgeLabelRefs.current.get(meta.id);
        if (lblEl) {
          const lp = isExisting ? 1 : Math.max(0, Math.min(1, (ep - 0.65) / 0.35));
          const targetLblOpacity = meta.active ? 1 : 0.35;
          lblEl.setAttribute("opacity", (targetLblOpacity * easeOutCubic(lp)).toFixed(3));
        }

        const packetStart = isExisting
          ? 0
          : Math.max(0, (timeline.edgePacketStartMs.get(meta.id) ?? 0) - timeShift);
        const packetsReady = !reducedMotionRef.current && elapsed >= packetStart;
        const pktGrp = packetGroupRefs.current.get(meta.id);
        if (pktGrp) {
          pktGrp.setAttribute("opacity", packetsReady ? "1" : "0");
        }

        if (!meta.active || !packetsReady) continue;

        const prevPhase = phaseRef.current.get(meta.id) ?? 0;
        const nextPhase = (prevPhase + dt * meta.speed) % 1;
        phaseRef.current.set(meta.id, nextPhase);

        for (let i = 0; i < meta.count; i++) {
          const jitter = ((i * 37) % 11) * 0.008;
          const t = (nextPhase + i / Math.max(meta.count, 1) + jitter) % 1;
          if (t >= 0.96) {
            impactUntilRef.current.set(meta.to, now + 180);
          }

          const headEl = packetRefs.current.get(`${meta.id}-p-${i}`);
          if (headEl) {
            const pt = pathEl.getPointAtLength(t * len);
            if (meta.batch) {
              headEl.setAttribute(
                "transform",
                `translate(${pt.x.toFixed(1)}, ${pt.y.toFixed(1)}) scale(1, 0.57735) rotate(45)`
              );
            } else {
              headEl.setAttribute("cx", pt.x.toFixed(1));
              headEl.setAttribute("cy", pt.y.toFixed(1));
            }
          }

          for (let tr = 1; tr <= 3; tr++) {
            const trailEl = trailRefs.current.get(`${meta.id}-p-${i}-t-${tr}`);
            if (!trailEl) continue;
            const tTrail = Math.max(0, t - tr * 0.022);
            const ptTrail = pathEl.getPointAtLength(tTrail * len);
            trailEl.setAttribute("cx", ptTrail.x.toFixed(1));
            trailEl.setAttribute("cy", ptTrail.y.toFixed(1));
            trailEl.setAttribute(
              "opacity",
              t < tr * 0.022 ? "0" : String(0.62 - tr * 0.16)
            );
          }
        }
      }

      // 3. Keycap impact depression + rim flash (skipped under reduced motion)
      for (const [nodeId, pressEl] of nodePressRefs.current.entries()) {
        if (reducedMotionRef.current) {
          pressEl.setAttribute("transform", "translate(0, 0)");
          continue;
        }
        const until = impactUntilRef.current.get(nodeId) ?? 0;
        const remaining = until - now;
        const isImpacted = remaining > 0;
        const pressY = isImpacted ? (2.5 * Math.min(1, remaining / 120)).toFixed(2) : "0";
        pressEl.setAttribute("transform", `translate(0, ${pressY})`);

        const rimEl = rimRefs.current.get(nodeId);
        if (rimEl) {
          rimEl.setAttribute("stroke-width", isImpacted ? "2.4" : "1.2");
          rimEl.setAttribute("stroke-opacity", isImpacted ? "1" : "0.75");
        }
      }

      rafId = window.requestAnimationFrame(tick);
    };

    rafId = window.requestAnimationFrame(tick);
    return () => window.cancelAnimationFrame(rafId);
  }, [nodes, edgesMeta, timeline, hasAnyActiveNode, replayNonce]);

  return (
    <div
      className={
        isFullscreen
          ? "fixed inset-0 z-50 w-screen h-screen overflow-hidden select-none cursor-grab active:cursor-grabbing"
          : fillHeight
          ? "clay-card relative w-full h-[300px] lg:h-full overflow-hidden select-none cursor-grab active:cursor-grabbing"
          : "clay-card relative w-full h-[clamp(260px,40vh,440px)] overflow-hidden select-none cursor-grab active:cursor-grabbing"
      }
      style={{ background: "#f8f5ef" }}
      onWheel={(e) => {
        if (!e.ctrlKey && !e.metaKey) return;
        e.preventDefault();
        snapRevealToSettled();
        setZoom((z) => Math.min(2.2, Math.max(0.5, Number((z - e.deltaY * 0.002).toFixed(2)))));
      }}
      onPointerDown={(e) => {
        if ((e.target as HTMLElement).closest("button")) return;
        snapRevealToSettled();
        dragRef.current = { x: e.clientX, y: e.clientY, px: pan.x, py: pan.y };
        setIsDragging(true);
      }}
      onPointerMove={(e) => {
        if (!dragRef.current) return;
        const rect = svgRef.current?.getBoundingClientRect();
        const scale = rect && rect.width > 0 ? VIEW_W / rect.width : 1;
        setPan({
          x: dragRef.current.px + (e.clientX - dragRef.current.x) * scale,
          y: dragRef.current.py + (e.clientY - dragRef.current.y) * scale,
        });
      }}
      onPointerUp={() => {
        dragRef.current = null;
        setIsDragging(false);
      }}
      onPointerLeave={() => {
        dragRef.current = null;
        setIsDragging(false);
      }}
    >
      <style>{`
        @keyframes isoGlowPulse {
          0%, 100% {
            opacity: 0.45;
            transform: scale(1);
          }
          50% {
            opacity: 0.85;
            transform: scale(1.045);
          }
        }
        .iso-glow-pulse {
          animation: isoGlowPulse 2.4s ease-in-out infinite;
          transform-origin: center;
        }
        .iso-node-lift {
          transition: transform 180ms ease-out;
        }
        .iso-node:hover .iso-node-lift {
          transform: translateY(-4px);
        }
        .iso-node-shadow {
          transition: opacity 180ms ease-out;
        }
        .iso-node:hover .iso-node-shadow {
          opacity: 0.55;
        }
        @media (prefers-reduced-motion: reduce) {
          .iso-glow-pulse {
            animation: none;
          }
          .iso-node-lift,
          .iso-node-shadow,
          .iso-camera-group {
            transition: none !important;
          }
        }
      `}</style>

      {/* Bottom-left Packet Choreography Legend synced with palette */}
      <div className="pointer-events-none absolute bottom-3 left-3 z-30 hidden sm:flex items-center gap-3 rounded-full bg-[#fbf9f4]/90 border border-[#dad3c6] px-3 py-1 text-[10px] font-mono text-[#1e1b2e]">
        <span className="inline-flex items-center gap-1.5">
          <span className="w-2 h-2 rounded-full bg-[#f59e0b] border border-[#1e1b2e]" />
          request
        </span>
        <span className="inline-flex items-center gap-1.5">
          <span className="w-2 h-2 rounded-full bg-[#22c55e] border border-[#1e1b2e]" />
          fast / hit
        </span>
        <span className="inline-flex items-center gap-1.5">
          <span className="w-2 h-2 rounded-full bg-[#8b5cf6] border border-[#1e1b2e]" />
          async / event
        </span>
        <span className="inline-flex items-center gap-1.5">
          <span className="w-2 h-2 rounded-full bg-[#f43f5e] border border-[#1e1b2e]" />
          error / drop
        </span>
      </div>

      {/* Top-right Replay + Fit + Fullscreen Controls */}
      <div className="absolute top-3 right-3 z-30 flex items-center gap-1.5">
        <button
          type="button"
          onClick={() => setReplayNonce((c) => c + 1)}
          className="clay-btn inline-flex items-center gap-1 px-2.5 py-1.5 text-[11px] font-mono font-bold text-[#1e1b2e] cursor-pointer"
          title="Replay step animation"
        >
          <RotateCcw className="w-3.5 h-3.5" />
          Replay
        </button>
        <button
          type="button"
          onClick={() => {
            snapRevealToSettled();
            fitViewport();
          }}
          className="clay-btn inline-flex items-center gap-1 px-2.5 py-1.5 text-[11px] font-mono font-bold text-[#1e1b2e] cursor-pointer"
          title="Fit diagram to viewport"
        >
          <LocateFixed className="w-3.5 h-3.5" />
          Fit
        </button>
        <button
          type="button"
          onClick={() => {
            snapRevealToSettled();
            setIsFullscreen((f) => !f);
          }}
          className="clay-btn p-2 text-[#1e1b2e] cursor-pointer"
          title={isFullscreen ? "Exit fullscreen" : "Expand diagram fullscreen"}
        >
          {isFullscreen ? <Minimize2 className="w-4 h-4" /> : <Maximize2 className="w-4 h-4" />}
        </button>
      </div>

      {/* Unified 30° 2.5D Isometric SVG Scene */}
      <svg
        ref={svgRef}
        viewBox={`0 0 ${VIEW_W} ${VIEW_H}`}
        preserveAspectRatio="xMidYMid meet"
        className="w-full h-full"
      >
        <defs>
          <pattern id="iso-draft-grid" width="48" height="27.71" patternUnits="userSpaceOnUse">
            <path
              d="M 24 0 L 48 13.855 L 24 27.71 L 0 13.855 Z"
              fill="none"
              stroke="rgba(30,27,46,0.055)"
              strokeWidth="0.9"
            />
          </pattern>

          <marker id="iso-arrow-idle" viewBox="0 0 10 10" refX="7.5" refY="5" markerWidth="6" markerHeight="6" orient="auto-start-reverse">
            <path d="M 0 2 L 8 5 L 0 8 z" fill="#b8b0c4" />
          </marker>
          <marker id="iso-arrow-ink" viewBox="0 0 10 10" refX="7.5" refY="5" markerWidth="6" markerHeight="6" orient="auto-start-reverse">
            <path d="M 0 2 L 8 5 L 0 8 z" fill={INK} />
          </marker>
          <marker id="iso-arrow-warn" viewBox="0 0 10 10" refX="7.5" refY="5" markerWidth="6" markerHeight="6" orient="auto-start-reverse">
            <path d="M 0 2 L 8 5 L 0 8 z" fill="#b45309" />
          </marker>
          <marker id="iso-arrow-err" viewBox="0 0 10 10" refX="7.5" refY="5" markerWidth="6" markerHeight="6" orient="auto-start-reverse">
            <path d="M 0 2 L 8 5 L 0 8 z" fill="#be123c" />
          </marker>
        </defs>

        <rect width={VIEW_W} height={VIEW_H} fill="url(#iso-draft-grid)" />

        {/* SVG-space Camera Transform (exact 1:1 with getBBox) */}
        <g
          className="iso-camera-group"
          transform={`translate(${VIEW_W / 2 + pan.x}, ${VIEW_H / 2 + pan.y}) scale(${zoom}) translate(${-VIEW_W / 2}, ${-VIEW_H / 2})`}
          style={{
            transition: isDragging
              ? "none"
              : "transform 220ms cubic-bezier(0.22, 1, 0.36, 1)",
          }}
        >
          <g ref={sceneGroupRef}>
            {/* Connectors & Post-Reveal Packet Trails */}
            {edges.map((edge) => {
              const fromP = projectedMap.get(edge.from);
              const toP = projectedMap.get(edge.to);
              if (!fromP || !toP) return null;

              const offset = edgeOffsetMap.get(edge.id) ?? 0;
              const { d } = buildIsoTracePath(
                fromP.sx,
                fromP.sy,
                toP.sx,
                toP.sy,
                fromP.size.w,
                toP.size.w,
                offset
              );
              const style = getEdgeStyle(edge);
              const packetCount = edge.active ? edge.packets ?? 3 : 0;
              const batch = isBatchEdge(edge, toP.node);

              return (
                <g
                  key={edge.id}
                  ref={(el) => {
                    if (el) edgeGroupRefs.current.set(edge.id, el);
                    else edgeGroupRefs.current.delete(edge.id);
                  }}
                  opacity={0}
                >
                  <path
                    ref={(el) => {
                      if (el) pathRefs.current.set(edge.id, el);
                      else pathRefs.current.delete(edge.id);
                    }}
                    d={d}
                    fill="none"
                    stroke={style.stroke}
                    strokeWidth={style.width}
                    strokeLinecap="round"
                    strokeLinejoin="round"
                  />

                  <g
                    ref={(el) => {
                      if (el) packetGroupRefs.current.set(edge.id, el);
                      else packetGroupRefs.current.delete(edge.id);
                    }}
                    opacity={0}
                    className="pointer-events-none"
                  >
                    {Array.from({ length: packetCount }).map((_, idx) => {
                      const pKey = `${edge.id}-p-${idx}`;
                      return (
                        <g key={pKey}>
                          {[3, 2, 1].map((tr) => {
                            const tKey = `${pKey}-t-${tr}`;
                            return (
                              <circle
                                key={tKey}
                                ref={(el) => {
                                  if (el) trailRefs.current.set(tKey, el);
                                  else trailRefs.current.delete(tKey);
                                }}
                                cx={fromP.sx}
                                cy={fromP.sy}
                                r={4.2 - tr * 0.9}
                                fill={style.dotColor}
                                opacity={0}
                              />
                            );
                          })}

                          {batch ? (
                            <rect
                              ref={(el) => {
                                if (el) packetRefs.current.set(pKey, el);
                                else packetRefs.current.delete(pKey);
                              }}
                              x={-4.5}
                              y={-4.5}
                              width={9}
                              height={9}
                              rx={2}
                              fill={style.dotColor}
                              stroke={INK}
                              strokeWidth="1.2"
                            />
                          ) : (
                            <circle
                              ref={(el) => {
                                if (el) packetRefs.current.set(pKey, el);
                                else packetRefs.current.delete(pKey);
                              }}
                              cx={fromP.sx}
                              cy={fromP.sy}
                              r={4.6}
                              fill={style.dotColor}
                              stroke={INK}
                              strokeWidth="1.3"
                            />
                          )}
                        </g>
                      );
                    })}
                  </g>
                </g>
              );
            })}

            {/* Unified 2.5D Extruded Slabs */}
            {sortedProjected.map(({ node, sx, sy, size }) => {
              const palette = getTilePalette(node.status, node.kind);
              const isActive = Boolean(node.status && node.status !== "idle");
              const gradId = `tile-top-${node.id}`;
              const labelText =
                node.label.length > 18 ? `${node.label.slice(0, 17)}…` : node.label;
              const subLines = node.sublabel ? wrapSublabel(node.sublabel, 16) : [];
              const topVertexY = (size.h / 2) * Math.SQRT2 * ISO_SLOPE;
              const pillY = -(topVertexY + 25);

              return (
                <g
                  key={node.id}
                  transform={`translate(${sx}, ${sy})`}
                  onClick={() => {
                    snapRevealToSettled();
                    if (onNodeClick) {
                      onNodeClick(node.id);
                      return;
                    }
                    setSelection((prev) =>
                      prev?.key === stepKey && prev.id === node.id
                        ? null
                        : { key: stepKey, id: node.id }
                    );
                  }}
                  className="iso-node cursor-pointer"
                >
                  <defs>
                    <linearGradient id={gradId} x1="0%" y1="0%" x2="100%" y2="100%">
                      <stop offset="0%" stopColor={palette.top} />
                      <stop offset="100%" stopColor={palette.topShade} />
                    </linearGradient>
                  </defs>

                  {/* Ambient floor pulse ring for active nodes */}
                  {isActive && (
                    <g
                      ref={(el) => {
                        if (el) nodeGlowRefs.current.set(node.id, el);
                        else nodeGlowRefs.current.delete(node.id);
                      }}
                      opacity={0}
                    >
                      <g transform={`translate(0, ${size.depth + 4}) scale(1, 0.57735) rotate(45)`}>
                        <rect
                          x={-size.w / 2 - 7}
                          y={-size.h / 2 - 7}
                          width={size.w + 14}
                          height={size.h + 14}
                          rx={20}
                          fill="none"
                          stroke={palette.glow}
                          strokeWidth="5"
                          className="iso-glow-pulse"
                        />
                      </g>
                    </g>
                  )}

                  {/* Ground contact shadow */}
                  <g
                    ref={(el) => {
                      if (el) nodeShadowRefs.current.set(node.id, el);
                      else nodeShadowRefs.current.delete(node.id);
                    }}
                    opacity={0}
                  >
                    <g
                      className="iso-node-shadow"
                      transform={`translate(2, ${size.depth + 8}) scale(1, 0.57735) rotate(45)`}
                    >
                      <rect
                        x={-size.w / 2}
                        y={-size.h / 2}
                        width={size.w}
                        height={size.h}
                        rx={16}
                        fill="rgba(30,27,46,0.11)"
                      />
                    </g>
                  </g>

                  {/* Sequential Drop-In Layer (-14px -> 0) */}
                  <g
                    ref={(el) => {
                      if (el) nodeDropRefs.current.set(node.id, el);
                      else nodeDropRefs.current.delete(node.id);
                    }}
                    opacity={0}
                  >
                    <g className="iso-node-lift">
                      <g
                        ref={(el) => {
                          if (el) nodePressRefs.current.set(node.id, el);
                          else nodePressRefs.current.delete(node.id);
                        }}
                      >
                        {Array.from({ length: size.depth }).map((_, dIdx) => {
                          const dy = size.depth - dIdx;
                          const isBottom = dIdx === 0;
                          return (
                            <g
                              key={dIdx}
                              transform={`translate(0, ${dy}) scale(1, 0.57735) rotate(45)`}
                            >
                              <rect
                                x={-size.w / 2}
                                y={-size.h / 2}
                                width={size.w}
                                height={size.h}
                                rx={16}
                                fill={palette.side}
                                stroke={isBottom ? INK : "none"}
                                strokeWidth={isBottom ? "1.6" : "0"}
                                style={{ transition: "fill 280ms ease" }}
                              />
                            </g>
                          );
                        })}

                        <g transform="scale(1, 0.57735) rotate(45)">
                          <rect
                            x={-size.w / 2}
                            y={-size.h / 2}
                            width={size.w}
                            height={size.h}
                            rx={16}
                            fill={`url(#${gradId})`}
                            stroke={selectedNodeId === node.id ? "#7c3aed" : INK}
                            strokeWidth={selectedNodeId === node.id ? "2.4" : "1.6"}
                            style={{ transition: "fill 280ms ease, stroke 200ms ease" }}
                          />
                          <rect
                            ref={(el) => {
                              if (el) rimRefs.current.set(node.id, el);
                              else rimRefs.current.delete(node.id);
                            }}
                            x={-size.w / 2 + 2.5}
                            y={-size.h / 2 + 2.5}
                            width={size.w - 5}
                            height={size.h - 5}
                            rx={14}
                            fill="none"
                            stroke={palette.rim}
                            strokeWidth="1.2"
                            strokeOpacity="0.75"
                          />
                        </g>

                        {/* Crisp Upright 0° Icon + Title + High-Contrast Subtitle */}
                        <g className="pointer-events-none">
                          <g transform="translate(0, -25) scale(0.92)">
                            <TileGlyph kind={node.kind} color={INK} />
                          </g>
                          <text
                            x="0"
                            y="-3"
                            textAnchor="middle"
                            fontSize="13.5"
                            fontWeight="700"
                            fontFamily="system-ui, -apple-system, sans-serif"
                            fill={INK}
                          >
                            {labelText}
                          </text>
                          {subLines.map((line, li) => (
                            <text
                              key={li}
                              x="0"
                              y={11 + li * 10.5}
                              textAnchor="middle"
                              fontSize="9"
                              fontWeight="600"
                              fontFamily="ui-monospace, SFMono-Regular, Menlo, monospace"
                              fill={INK}
                              opacity="0.85"
                            >
                              {line}
                            </text>
                          ))}
                        </g>

                        {/* Floating pill */}
                        {node.badge && (() => {
                          const pw = Math.max(72, node.badge.length * 6.5 + 22);
                          return (
                            <g transform={`translate(0, ${pillY.toFixed(1)})`}>
                              <g
                                ref={(el) => {
                                  if (el) nodePillRefs.current.set(node.id, el);
                                  else nodePillRefs.current.delete(node.id);
                                }}
                                opacity={0}
                                className="pointer-events-none"
                              >
                                <rect
                                  x={-pw / 2}
                                  y="-9"
                                  width={pw}
                                  height="22"
                                  rx="11"
                                  fill={INK}
                                />
                                <rect
                                  x={-pw / 2}
                                  y="-11"
                                  width={pw}
                                  height="22"
                                  rx="11"
                                  fill={palette.pillBg}
                                  stroke={INK}
                                  strokeWidth="1.25"
                                />
                                <text
                                  x="0"
                                  y="3"
                                  textAnchor="middle"
                                  fontSize="10"
                                  fontWeight="700"
                                  fontFamily="ui-monospace, SFMono-Regular, Menlo, monospace"
                                  fill={palette.pillText}
                                >
                                  {node.badge}
                                </text>
                              </g>
                            </g>
                          );
                        })()}
                      </g>
                    </g>
                  </g>
                </g>
              );
            })}

            {/* Minimal Edge Labels */}
            {edges.map((edge) => {
              if (!edge.label) return null;
              const fromP = projectedMap.get(edge.from);
              const toP = projectedMap.get(edge.to);
              if (!fromP || !toP) return null;

              const offset = edgeOffsetMap.get(edge.id) ?? 0;
              const { mx, my } = buildIsoTracePath(
                fromP.sx,
                fromP.sy,
                toP.sx,
                toP.sy,
                fromP.size.w,
                toP.size.w,
                offset
              );
              const w = Math.max(66, edge.label.length * 6.6 + 16);

              return (
                <g
                  key={`lbl-${edge.id}`}
                  transform={`translate(${mx}, ${my - 13})`}
                >
                  <g
                    ref={(el) => {
                      if (el) edgeLabelRefs.current.set(edge.id, el);
                      else edgeLabelRefs.current.delete(edge.id);
                    }}
                    opacity={0}
                  >
                    <rect
                      x={-w / 2}
                      y="-10"
                      width={w}
                      height="19"
                      rx="9.5"
                      fill="#fbf9f4"
                      stroke={edge.active ? INK : "#b8b0c4"}
                      strokeWidth="1.1"
                    />
                    <text
                      x="0"
                      y="3"
                      textAnchor="middle"
                      fontSize="9.5"
                      fontWeight="700"
                      fontFamily="ui-monospace, SFMono-Regular, Menlo, monospace"
                      fill={edge.active ? INK : "#6a608a"}
                    >
                      {edge.label}
                    </text>
                  </g>
                </g>
              );
            })}
          </g>
        </g>
      </svg>

      {/* Quiet Node Inspector on Click */}
      {selectedNode && (
        <div className="clay-card absolute bottom-3 right-3 z-30 w-64 p-3.5 text-xs">
          <div className="flex items-start justify-between gap-2">
            <div>
              <div className="text-[10px] font-mono uppercase tracking-wider text-[#5b21b6] font-bold">
                {selectedNode.kind} · {selectedNode.status ?? "idle"}
              </div>
              <div className="font-bold text-sm text-[#1e1b2e] mt-0.5">
                {selectedNode.label}
              </div>
            </div>
            <button
              type="button"
              onClick={() => setSelection(null)}
              className="p-1 rounded-lg text-[#6a608a] hover:bg-[#ebe6f7] cursor-pointer"
              title="Close inspector"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
          {selectedNode.sublabel && (
            <p className="text-[11px] font-mono text-[#4a4263] mt-1">
              {selectedNode.sublabel}
            </p>
          )}
          {selectedNode.badge && (
            <span className="inline-block mt-2 clay-pill px-2.5 py-0.5 bg-[#ede9fe] text-[#5b21b6] text-[10px] font-mono font-bold">
              {selectedNode.badge}
            </span>
          )}
        </div>
      )}
    </div>
  );
}

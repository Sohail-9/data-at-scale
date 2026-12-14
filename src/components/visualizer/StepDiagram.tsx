"use client";

import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { LocateFixed, Maximize2, Minimize2, X } from "lucide-react";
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

interface NodePalette {
  top: string;
  left: string;
  right: string;
  accent: string;
  pillBg: string;
  pillText: string;
  glow: string;
}

function getPalette(status: NodeStatus = "idle", kind: NodeKind): NodePalette {
  if (status === "error") {
    return {
      top: "#ffe4e6",
      left: "#fda4af",
      right: "#f43f5e",
      accent: "#be123c",
      pillBg: "#ffe4e6",
      pillText: "#9f1239",
      glow: "rgba(225, 29, 72, 0.22)",
    };
  }
  if (status === "warning") {
    return {
      top: "#fef3c7",
      left: "#fcd34d",
      right: "#f59e0b",
      accent: "#b45309",
      pillBg: "#fef3c7",
      pillText: "#92400e",
      glow: "rgba(217, 119, 6, 0.20)",
    };
  }
  if (status === "success") {
    return {
      top: "#dcfce7",
      left: "#86efac",
      right: "#34d399",
      accent: "#059669",
      pillBg: "#dcfce7",
      pillText: "#065f46",
      glow: "rgba(16, 185, 129, 0.20)",
    };
  }
  if (status === "active") {
    return {
      top: "#ede9fe",
      left: "#c4b5fd",
      right: "#8b5cf6",
      accent: "#6d28d9",
      pillBg: "#ede9fe",
      pillText: "#5b21b6",
      glow: "rgba(124, 58, 237, 0.20)",
    };
  }

  switch (kind) {
    case "database":
    case "storage":
      return {
        top: "#eef2ff",
        left: "#dce3fc",
        right: "#c3cdf7",
        accent: "#4f46e5",
        pillBg: "#f4f4f5",
        pillText: "#27272a",
        glow: "transparent",
      };
    case "queue":
    case "cache":
      return {
        top: "#ecfeff",
        left: "#cffafe",
        right: "#a5f3fc",
        accent: "#0891b2",
        pillBg: "#f4f4f5",
        pillText: "#27272a",
        glow: "transparent",
      };
    default:
      return {
        top: "#ffffff",
        left: "#f1edf9",
        right: "#dfd7f3",
        accent: "#7c3aed",
        pillBg: "#f4f4f5",
        pillText: "#27272a",
        glow: "transparent",
      };
  }
}

function getEdgeStyle(edge: DiagramEdge) {
  if (!edge.active) {
    return {
      stroke: "#c7c0d8",
      width: 1.8,
      dash: edge.variant === "dashed" ? "6 6" : undefined,
      speed: 0,
      packetColor: "#7c3aed",
    };
  }
  switch (edge.variant) {
    case "fast":
      return {
        stroke: "#059669",
        width: 2.6,
        dash: undefined,
        speed: 0.44,
        packetColor: "#10b981",
      };
    case "bottleneck":
      return {
        stroke: "#d97706",
        width: 2.8,
        dash: undefined,
        speed: 0.17,
        packetColor: "#f59e0b",
      };
    case "error":
      return {
        stroke: "#e11d48",
        width: 2.8,
        dash: "7 5",
        speed: 0.26,
        packetColor: "#f43f5e",
      };
    case "dashed":
      return {
        stroke: "#7c3aed",
        width: 2.2,
        dash: "6 5",
        speed: 0.3,
        packetColor: "#8b5cf6",
      };
    default:
      return {
        stroke: INK,
        width: 2.3,
        dash: undefined,
        speed: 0.32,
        packetColor: "#7c3aed",
      };
  }
}

/**
 * 1. Reusable Isometric Primitive Kit
 */
function IsoBox({
  w = 34,
  d = 34,
  h = 24,
  palette,
  microHardware = false,
}: {
  w?: number;
  d?: number;
  h?: number;
  palette: NodePalette;
  microHardware?: boolean;
}) {
  const dx = w * 0.866;
  const dy = w * 0.5;
  const ex = d * 0.866;
  const ey = d * 0.5;

  const top = `0,${-h - dy} ${ex},${-h - dy + ey} 0,${-h - dy + ey + dy} ${-dx},${-h - dy + dy}`;
  const left = `${-dx},${-h} 0,${-h + dy} 0,${dy} ${-dx},0`;
  const right = `0,${-h + dy} ${ex},${-h} ${ex},0 0,${dy}`;
  const shadow = `4,${dy + 6} ${ex + 6},${6} 4,${-dy + 6} ${-dx + 4},${6}`;

  return (
    <g>
      <polygon points={shadow} fill="rgba(30,27,46,0.10)" />
      {palette.glow !== "transparent" && (
        <ellipse cx="0" cy="0" rx={w + 14} ry={d * 0.8 + 8} fill={palette.glow} />
      )}
      <polygon
        points={left}
        fill={palette.left}
        stroke={INK}
        strokeWidth="1.5"
        strokeLinejoin="round"
      />
      <polygon
        points={right}
        fill={palette.right}
        stroke={INK}
        strokeWidth="1.5"
        strokeLinejoin="round"
      />
      <polygon
        points={top}
        fill={palette.top}
        stroke={INK}
        strokeWidth="1.5"
        strokeLinejoin="round"
      />
      {microHardware && (
        <g>
          {/* Status LED on left face */}
          <circle
            cx={-dx * 0.55}
            cy={-h * 0.45 + dy * 0.5}
            r="2.6"
            fill={palette.accent}
            stroke={INK}
            strokeWidth="1"
          />
          {/* Two horizontal vent slits on right face */}
          <line
            x1={ex * 0.25}
            y1={-h * 0.45 + ey * 0.25}
            x2={ex * 0.72}
            y2={-h * 0.45 + ey * 0.72 * -0.1}
            stroke={INK}
            strokeWidth="1.5"
            strokeLinecap="round"
            opacity="0.5"
          />
          <line
            x1={ex * 0.25}
            y1={-h * 0.2 + ey * 0.25}
            x2={ex * 0.72}
            y2={-h * 0.2 + ey * 0.72 * -0.1}
            stroke={INK}
            strokeWidth="1.5"
            strokeLinecap="round"
            opacity="0.5"
          />
        </g>
      )}
    </g>
  );
}

function IsoCylinder({
  r = 32,
  h = 34,
  palette,
  uid,
}: {
  r?: number;
  h?: number;
  palette: NodePalette;
  uid: string;
}) {
  const ry = Math.round(r * 0.34);
  const gradId = `cyl-${uid}`;
  return (
    <g>
      <defs>
        <linearGradient id={gradId} x1="0%" y1="0%" x2="100%" y2="0%">
          <stop offset="0%" stopColor={palette.left} />
          <stop offset="65%" stopColor={palette.left} />
          <stop offset="100%" stopColor={palette.right} />
        </linearGradient>
      </defs>
      <ellipse cx="4" cy={h * 0.45 + 6} rx={r + 4} ry={ry + 2} fill="rgba(30,27,46,0.11)" />
      {palette.glow !== "transparent" && (
        <ellipse cx="0" cy="0" rx={r + 12} ry={h * 0.8} fill={palette.glow} />
      )}
      <path
        d={`M ${-r} ${-h * 0.45} L ${-r} ${h * 0.45} C ${-r} ${h * 0.45 + ry} ${r} ${h * 0.45 + ry} ${r} ${h * 0.45} L ${r} ${-h * 0.45} Z`}
        fill={`url(#${gradId})`}
        stroke={INK}
        strokeWidth="1.5"
        strokeLinejoin="round"
      />
      {/* Stacked disk rings */}
      <path
        d={`M ${-r} ${-h * 0.12} C ${-r} ${-h * 0.12 + ry} ${r} ${-h * 0.12 + ry} ${r} ${-h * 0.12}`}
        fill="none"
        stroke={INK}
        strokeWidth="1.2"
        opacity="0.35"
      />
      <path
        d={`M ${-r} ${h * 0.16} C ${-r} ${h * 0.16 + ry} ${r} ${h * 0.16 + ry} ${r} ${h * 0.16}`}
        fill="none"
        stroke={INK}
        strokeWidth="1.2"
        opacity="0.35"
      />
      <ellipse
        cx="0"
        cy={-h * 0.45}
        rx={r}
        ry={ry}
        fill={palette.top}
        stroke={INK}
        strokeWidth="1.5"
      />
    </g>
  );
}

function IsoLayer({
  w = 38,
  d = 38,
  palette,
}: {
  w?: number;
  d?: number;
  palette: NodePalette;
}) {
  return (
    <g>
      <IsoBox w={w} d={d} h={8} palette={palette} />
      <g transform="translate(0, -12)">
        <IsoBox w={w} d={d} h={8} palette={palette} />
      </g>
      <circle cx="-10" cy="-22" r="2.2" fill={palette.accent} />
      <circle cx="0" cy="-22" r="2.2" fill={palette.accent} />
      <circle cx="10" cy="-22" r="2.2" fill={palette.accent} />
    </g>
  );
}

function IsoPartitionLog({
  w = 38,
  d = 38,
  palette,
}: {
  w?: number;
  d?: number;
  palette: NodePalette;
}) {
  return (
    <g>
      <IsoBox w={w} d={d} h={14} palette={palette} />
      {/* 3 divided partition lanes (P0, P1, P2) along the isometric top face */}
      {[-10, 0, 10].map((offset, i) => (
        <g key={offset}>
          <line
            x1={-18 + offset * 0.6}
            y1={-22 - offset * 0.35}
            x2={14 + offset * 0.6}
            y2={-38 - offset * 0.35}
            stroke={INK}
            strokeWidth="1.2"
            opacity="0.5"
          />
          <circle
            cx={-2 + offset * 0.7}
            cy={-29 - offset * 0.35}
            r="2.2"
            fill={i === 1 ? palette.accent : "#fffdf8"}
            stroke={INK}
            strokeWidth="0.9"
          />
        </g>
      ))}
    </g>
  );
}

function IsometricNodeArt({
  kind,
  palette,
  uid,
}: {
  kind: NodeKind;
  palette: NodePalette;
  uid: string;
}) {
  // 1. Database (Warehouse / Postgres): Multi-tier 2.5D cylinder with glowing data rings
  if (kind === "database") {
    return <IsoCylinder r={32} h={36} palette={palette} uid={uid} />;
  }

  // 2. Storage (S3 / Parquet Lake): 2.5D isometric bucket/crate with Parquet column stripes
  if (kind === "storage") {
    return (
      <g>
        <IsoBox w={34} d={34} h={24} palette={palette} />
        {/* Columnar Parquet stripes on top face */}
        <polygon points="-14,-34 -6,-38 14,-28 6,-24" fill={palette.accent} opacity="0.75" stroke={INK} strokeWidth="0.9" />
        <polygon points="-4,-39 4,-43 24,-33 16,-29" fill="#ffffff" opacity="0.85" stroke={INK} strokeWidth="0.9" />
        {/* Bucket handle / label plate on front-left */}
        <polygon points="-24,-10 -6,-1 -6,7 -24,-2" fill="#ffffff" opacity="0.85" stroke={INK} strokeWidth="1" />
      </g>
    );
  }

  // 3. Queue (Kafka / Kinesis): 3-lane partitioned log with message blocks
  if (kind === "queue") {
    return <IsoPartitionLog w={40} d={36} palette={palette} />;
  }

  // 4. Cache (Redis / Memory): Stacked high-speed memory plates with pins
  if (kind === "cache") {
    return (
      <g>
        <IsoLayer w={36} d={36} palette={palette} />
        {/* Memory pins along front-left edge */}
        {[-18, -10, -2, 6].map((px, i) => (
          <line
            key={px}
            x1={px}
            y1={2 + i * 3.5}
            x2={px}
            y2={7 + i * 3.5}
            stroke={INK}
            strokeWidth="1.6"
            strokeLinecap="round"
          />
        ))}
      </g>
    );
  }

  // 5. Client (Laptop / SQL Editor): True 2.5D isometric laptop
  if (kind === "client") {
    return (
      <g>
        <ellipse cx="4" cy="24" rx="34" ry="11" fill="rgba(30,27,46,0.11)" />
        {palette.glow !== "transparent" && (
          <ellipse cx="0" cy="0" rx="42" ry="30" fill={palette.glow} />
        )}
        {/* Isometric keyboard base */}
        <polygon
          points="0,2 34,16 0,30 -34,16"
          fill={palette.right}
          stroke={INK}
          strokeWidth="1.5"
          strokeLinejoin="round"
        />
        <polygon
          points="0,5 24,15 0,25 -24,15"
          fill={palette.left}
          stroke={INK}
          strokeWidth="0.9"
          opacity="0.7"
        />
        {/* Angled laptop screen */}
        <polygon
          points="-32,12 -32,-22 2,-36 2,-2"
          fill={palette.top}
          stroke={INK}
          strokeWidth="1.6"
          strokeLinejoin="round"
        />
        <polygon
          points="-27,7 -27,-17 -3,-28 -3,-4"
          fill="#1e1b2e"
          stroke={INK}
          strokeWidth="1"
        />
        {/* SQL lines on screen */}
        <line x1="-22" y1="-13" x2="-8" y2="-19" stroke="#34d399" strokeWidth="2.2" strokeLinecap="round" />
        <line x1="-22" y1="-6" x2="-10" y2="-11" stroke="#a78bfa" strokeWidth="2" strokeLinecap="round" />
        <line x1="-22" y1="1" x2="-13" y2="-3" stroke="#e2e8f0" strokeWidth="1.6" strokeLinecap="round" />
      </g>
    );
  }

  // 6. Router (Gateway / Load Balancer): 2.5D network switch with dual antennas
  if (kind === "router") {
    return (
      <g>
        <IsoBox w={36} d={26} h={12} palette={palette} />
        {/* Dual antennas */}
        <line x1="-14" y1="-26" x2="-14" y2="-44" stroke={INK} strokeWidth="2" strokeLinecap="round" />
        <circle cx="-14" cy="-46" r="2.8" fill={palette.accent} stroke={INK} strokeWidth="1.1" />
        <line x1="12" y1="-28" x2="12" y2="-46" stroke={INK} strokeWidth="2" strokeLinecap="round" />
        <circle cx="12" cy="-48" r="2.8" fill={palette.accent} stroke={INK} strokeWidth="1.1" />
      </g>
    );
  }

  // 7. Analytics (BI / Dashboard): 2.5D monitor with bar chart
  if (kind === "analytics") {
    return (
      <g>
        <ellipse cx="3" cy="25" rx="32" ry="10" fill="rgba(30,27,46,0.11)" />
        {palette.glow !== "transparent" && (
          <ellipse cx="0" cy="0" rx="42" ry="30" fill={palette.glow} />
        )}
        {/* Stand */}
        <polygon points="-8,18 8,18 14,26 -14,26" fill={palette.right} stroke={INK} strokeWidth="1.4" />
        {/* Display */}
        <rect x="-30" y="-24" width="60" height="40" rx="6" fill={palette.top} stroke={INK} strokeWidth="1.6" />
        <rect x="-24" y="-18" width="48" height="28" rx="3" fill="#ffffff" stroke={INK} strokeWidth="1" />
        {/* Bar chart */}
        <rect x="-17" y="-2" width="7" height="10" rx="1.5" fill="#c4b5fd" stroke={INK} strokeWidth="0.9" />
        <rect x="-5" y="-9" width="7" height="17" rx="1.5" fill={palette.accent} stroke={INK} strokeWidth="0.9" />
        <rect x="7" y="-14" width="7" height="22" rx="1.5" fill="#34d399" stroke={INK} strokeWidth="0.9" />
      </g>
    );
  }

  // 8. Alert (DLQ / Circuit Breaker): 2.5D warning beacon
  if (kind === "alert") {
    return (
      <g>
        <ellipse cx="3" cy="24" rx="30" ry="9" fill="rgba(225,29,72,0.16)" />
        <polygon
          points="0,-28 32,18 -32,18"
          fill={palette.top}
          stroke={INK}
          strokeWidth="1.8"
          strokeLinejoin="round"
        />
        <line x1="0" y1="-11" x2="0" y2="4" stroke={palette.accent} strokeWidth="3.5" strokeLinecap="round" />
        <circle cx="0" cy="11" r="2.4" fill={palette.accent} />
      </g>
    );
  }

  // 9. Worker / Server: 2.5D compute rack with 3 blades & status LEDs
  return (
    <g>
      <IsoBox w={34} d={34} h={28} palette={palette} microHardware />
      {/* Rack blade seam */}
      <path d="M -29 -14 L 0 0 L 29 -14" fill="none" stroke={INK} strokeWidth="1.1" opacity="0.45" />
    </g>
  );
}

/**
 * 2. Snap Links to the Isometric Grid (30° and 150° axes + quadratic Q corner curves)
 */
function buildIsoTracePath(
  x1: number,
  y1: number,
  x2: number,
  y2: number,
  trimStart = 46,
  trimEnd = 50
) {
  const dx = x2 - x1;
  const dy = y2 - y1;
  const dist = Math.hypot(dx, dy) || 1;
  const ux = dx / dist;
  const uy = dy / dist;

  const sx = x1 + ux * Math.min(trimStart, dist * 0.34);
  const sy = y1 + uy * Math.min(trimStart, dist * 0.34);
  const ex = x2 - ux * Math.min(trimEnd, dist * 0.34);
  const ey = y2 - uy * Math.min(trimEnd, dist * 0.34);

  const sdx = ex - sx;
  const sdy = ey - sy;

  // Already aligned closely to horizontal or 30° iso axis
  if (Math.abs(sdy) < 18) {
    return {
      d: `M ${sx.toFixed(1)} ${sy.toFixed(1)} L ${ex.toFixed(1)} ${ey.toFixed(1)}`,
      mx: (sx + ex) / 2,
      my: (sy + ey) / 2,
    };
  }

  // Solve intersection of 30° ray from start and 150° ray to end:
  // x_c = (sx + ex)/2 + (ey - sy)/(2*tan30), y_c = (sy + ey)/2 + (ex - sx)*tan30/2
  const xc = (sx + ex) / 2 + (ey - sy) / (2 * ISO_SLOPE);
  const yc = (sy + ey) / 2 + (ex - sx) * (ISO_SLOPE / 2);

  // Clamp bend if it overshoots canvas bounds; fall back to clean dog-leg
  const useIso =
    xc > 20 && xc < VIEW_W - 20 && yc > 20 && yc < VIEW_H - 20 && Math.abs(sdx) > 30;
  const cx = useIso ? xc : sx + sdx * 0.55;
  const cy = useIso ? yc : sy;

  const d1 = Math.hypot(cx - sx, cy - sy) || 1;
  const d2 = Math.hypot(ex - cx, ey - cy) || 1;
  const r = Math.min(16, d1 * 0.35, d2 * 0.35);

  const p1x = cx - ((cx - sx) / d1) * r;
  const p1y = cy - ((cy - sy) / d1) * r;
  const p2x = cx + ((ex - cx) / d2) * r;
  const p2y = cy + ((ey - cy) / d2) * r;

  return {
    d: `M ${sx.toFixed(1)} ${sy.toFixed(1)} L ${p1x.toFixed(1)} ${p1y.toFixed(1)} Q ${cx.toFixed(1)} ${cy.toFixed(1)} ${p2x.toFixed(1)} ${p2y.toFixed(1)} L ${ex.toFixed(1)} ${ey.toFixed(1)}`,
    mx: (cx + ex) / 2,
    my: (cy + ey) / 2,
  };
}

function parsePct(badge?: string): number | null {
  if (!badge) return null;
  const m = badge.match(/(\d{1,3})\s*%/);
  if (!m) return null;
  const n = Number(m[1]);
  return Number.isFinite(n) ? Math.min(100, Math.max(0, n)) : null;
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
  const dragRef = useRef<{ x: number; y: number; px: number; py: number } | null>(null);
  const [selection, setSelection] = useState<{ key: string; id: string } | null>(null);
  const selectedNodeId = selection?.key === stepKey ? selection.id : null;

  const sceneGroupRef = useRef<SVGGElement | null>(null);
  const pathRefs = useRef<Map<string, SVGPathElement>>(new Map());
  const packetRefs = useRef<Map<string, SVGElement>>(new Map());
  const nodeRefs = useRef<Map<string, SVGGElement>>(new Map());
  const phaseRef = useRef<Map<string, number>>(new Map());
  const impactUntilRef = useRef<Map<string, number>>(new Map());

  const nodeMap = useMemo(() => new Map(nodes.map((n) => [n.id, n])), [nodes]);
  const selectedNode = selectedNodeId ? nodeMap.get(selectedNodeId) ?? null : null;
  const hasAnyActiveNode = nodes.some((n) => n.status && n.status !== "idle");

  // Distinguish streaming edges (3-dot trails) vs. batch/Parquet edges (isometric mini-blocks)
  const isStreamingEdge = useCallback(
    (edge: DiagramEdge) => {
      const fromKind = nodeMap.get(edge.from)?.kind;
      const toKind = nodeMap.get(edge.to)?.kind;
      if (fromKind === "queue" || toKind === "queue") return true;
      const lbl = (edge.label ?? "").toLowerCase();
      return /cdc|stream|event|\/s|ping|kafka|flink|wal/.test(lbl);
    },
    [nodeMap]
  );

  // 5. Painter's sorting: back-to-front by isometric depth (x + y)
  const sortedNodes = useMemo(
    () => [...nodes].sort((a, b) => a.x + a.y - (b.x + b.y)),
    [nodes]
  );

  // 5. getBBox() Fit helper with ~14% padding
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
      const pad = 1.14;
      const scaleX = VIEW_W / (bbox.width * pad);
      const scaleY = VIEW_H / (bbox.height * pad);
      const nextZoom = Math.min(1.25, Math.max(0.75, Math.min(scaleX, scaleY)));
      const cx = bbox.x + bbox.width / 2;
      const cy = bbox.y + bbox.height / 2;
      setZoom(Number(nextZoom.toFixed(2)));
      setPan({
        x: Math.round((VIEW_W / 2 - cx) * nextZoom * 0.45),
        y: Math.round((VIEW_H / 2 - cy) * nextZoom * 0.45),
      });
    } catch {
      setZoom(1);
      setPan({ x: 0, y: 0 });
    }
  }, []);

  const activeEdgesMeta = useMemo(
    () =>
      edges
        .filter((e) => e.active)
        .map((e) => ({
          id: e.id,
          to: e.to,
          count: e.packets ?? 3,
          speed: getEdgeStyle(e).speed,
          streaming: isStreamingEdge(e),
        })),
    [edges, isStreamingEdge]
  );

  // 3. Impact Physics inside requestAnimationFrame (stagger + visual trails + target bump)
  useEffect(() => {
    let rafId = 0;
    let lastTs = performance.now();

    const tick = (now: number) => {
      const dt = Math.min(0.05, (now - lastTs) / 1000);
      lastTs = now;

      for (const meta of activeEdgesMeta) {
        const pathEl = pathRefs.current.get(meta.id);
        if (!pathEl) continue;
        const len = pathEl.getTotalLength();
        if (len <= 0) continue;

        const prevPhase = phaseRef.current.get(meta.id) ?? 0;
        const nextPhase = (prevPhase + dt * meta.speed) % 1;
        phaseRef.current.set(meta.id, nextPhase);

        for (let i = 0; i < meta.count; i++) {
          const jitter = ((i * 37) % 11) * 0.008;
          const t = (nextPhase + i / Math.max(meta.count, 1) + jitter) % 1;

          if (t >= 0.96) {
            impactUntilRef.current.set(meta.to, now + 180);
          }

          if (meta.streaming) {
            for (let trail = 0; trail < 3; trail++) {
              const circleEl = packetRefs.current.get(`${meta.id}-p-${i}-t-${trail}`);
              if (!circleEl) continue;
              const tt = (t - trail * 0.025 + 1) % 1;
              const pt = pathEl.getPointAtLength(tt * len);
              circleEl.setAttribute("cx", pt.x.toFixed(1));
              circleEl.setAttribute("cy", pt.y.toFixed(1));
            }
          } else {
            const blockEl = packetRefs.current.get(`${meta.id}-b-${i}`);
            if (!blockEl) continue;
            const pt = pathEl.getPointAtLength(t * len);
            blockEl.setAttribute(
              "transform",
              `translate(${pt.x.toFixed(1)}, ${pt.y.toFixed(1)})`
            );
          }
        }
      }

      // Apply brief 180ms lift/flash on receiving nodes
      for (const [nodeId, nodeEl] of nodeRefs.current.entries()) {
        const until = impactUntilRef.current.get(nodeId) ?? 0;
        const node = nodeMap.get(nodeId);
        if (!node) continue;
        const cx = (node.x / 100) * VIEW_W;
        const cy = (node.y / 100) * VIEW_H;
        const lift = until > now ? -3 : 0;
        nodeEl.setAttribute("transform", `translate(${cx}, ${cy + lift})`);
      }

      rafId = window.requestAnimationFrame(tick);
    };

    rafId = window.requestAnimationFrame(tick);
    return () => window.cancelAnimationFrame(rafId);
  }, [activeEdgesMeta, nodeMap]);

  return (
    <div
      className={
        isFullscreen
          ? "fixed inset-0 z-50 w-screen h-screen overflow-hidden select-none cursor-grab active:cursor-grabbing"
          : fillHeight
          ? "clay-card relative w-full h-[300px] lg:h-full overflow-hidden select-none cursor-grab active:cursor-grabbing"
          : "clay-card relative w-full h-[clamp(260px,40vh,440px)] overflow-hidden select-none cursor-grab active:cursor-grabbing"
      }
      style={{ background: "linear-gradient(145deg, #fbf9f5, #f4f0e8)" }}
      onWheel={(e) => {
        if (!e.ctrlKey && !e.metaKey) return;
        e.preventDefault();
        setZoom((z) => Math.min(2, Math.max(0.65, Number((z - e.deltaY * 0.002).toFixed(2)))));
      }}
      onPointerDown={(e) => {
        if ((e.target as HTMLElement).closest("button")) return;
        dragRef.current = { x: e.clientX, y: e.clientY, px: pan.x, py: pan.y };
        setIsDragging(true);
      }}
      onPointerMove={(e) => {
        if (!dragRef.current) return;
        setPan({
          x: dragRef.current.px + (e.clientX - dragRef.current.x),
          y: dragRef.current.py + (e.clientY - dragRef.current.y),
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
      {/* Bottom-left Explicit Packet Choreography Legend */}
      <div className="pointer-events-none absolute bottom-3 left-3 z-30 hidden sm:flex items-center gap-3 rounded-full bg-white/90 border border-[#1e1b2e]/15 px-3 py-1 text-[10px] font-mono text-[#3b3355] shadow-[0_2px_0_rgba(30,27,46,0.12)]">
        <span className="inline-flex items-center gap-1">
          <span className="w-2 h-2 rounded-full bg-[#7c3aed]" />
          Request
        </span>
        <span className="inline-flex items-center gap-1">
          <span className="w-2 h-2 rounded-full bg-[#059669]" />
          Fast / Hit
        </span>
        <span className="inline-flex items-center gap-1">
          <span className="w-2 h-2 rounded-full bg-[#d97706]" />
          Bottleneck
        </span>
        <span className="inline-flex items-center gap-1">
          <span className="w-2 h-2 rounded-full bg-[#e11d48]" />
          Error / Drop
        </span>
      </div>

      {/* Top-right Fit + Fullscreen Controls */}
      <div className="absolute top-3 right-3 z-30 flex items-center gap-1.5">
        <button
          type="button"
          onClick={fitViewport}
          className="clay-btn inline-flex items-center gap-1 px-2.5 py-1.5 text-[11px] font-mono font-bold text-[#3b3355] cursor-pointer"
          title="Fit diagram to viewport"
        >
          <LocateFixed className="w-3.5 h-3.5" />
          Fit
        </button>
        <button
          type="button"
          onClick={() => setIsFullscreen((f) => !f)}
          className="clay-btn p-2 text-[#3b3355] cursor-pointer"
          title={isFullscreen ? "Exit fullscreen" : "Expand diagram fullscreen"}
        >
          {isFullscreen ? <Minimize2 className="w-4 h-4" /> : <Maximize2 className="w-4 h-4" />}
        </button>
      </div>

      {/* Unified 2.5D Isometric SVG Scene */}
      <svg
        viewBox={`0 0 ${VIEW_W} ${VIEW_H}`}
        preserveAspectRatio="xMidYMid meet"
        className="w-full h-full"
        style={{
          transform: `translate(${pan.x}px, ${pan.y}px) scale(${zoom})`,
          transition: isDragging ? "none" : "transform 180ms ease-out",
        }}
      >
        <defs>
          {/* 5. Faint 30-degree isometric drafting grid */}
          <pattern id="iso-draft-grid" width="48" height="28" patternUnits="userSpaceOnUse">
            <path
              d="M 24 0 L 48 14 L 24 28 L 0 14 Z"
              fill="none"
              stroke="rgba(30,27,46,0.06)"
              strokeWidth="0.9"
            />
            <circle cx="24" cy="14" r="0.9" fill="rgba(30,27,46,0.12)" />
          </pattern>

          <marker id="iso-arrow-idle" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="6" markerHeight="6" orient="auto-start-reverse">
            <path d="M 0 1.5 L 9 5 L 0 8.5 z" fill="#b5ad9e" />
          </marker>
          <marker id="iso-arrow-ink" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="6" markerHeight="6" orient="auto-start-reverse">
            <path d="M 0 1.5 L 9 5 L 0 8.5 z" fill={INK} />
          </marker>
          <marker id="iso-arrow-warn" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="6" markerHeight="6" orient="auto-start-reverse">
            <path d="M 0 1.5 L 9 5 L 0 8.5 z" fill="#b45309" />
          </marker>
          <marker id="iso-arrow-err" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="6" markerHeight="6" orient="auto-start-reverse">
            <path d="M 0 1.5 L 9 5 L 0 8.5 z" fill="#be123c" />
          </marker>
        </defs>

        <rect width={VIEW_W} height={VIEW_H} fill="url(#iso-draft-grid)" />

        <g ref={sceneGroupRef}>
          {/* 2. Isometric-Snapped Links + Packet Trails */}
          {edges.map((edge) => {
            const fromNode = nodeMap.get(edge.from);
            const toNode = nodeMap.get(edge.to);
            if (!fromNode || !toNode) return null;

            const x1 = (fromNode.x / 100) * VIEW_W;
            const y1 = (fromNode.y / 100) * VIEW_H;
            const x2 = (toNode.x / 100) * VIEW_W;
            const y2 = (toNode.y / 100) * VIEW_H;

            const { d } = buildIsoTracePath(x1, y1, x2, y2);
            const style = getEdgeStyle(edge);
            const markerId = !edge.active
              ? "url(#iso-arrow-idle)"
              : edge.variant === "bottleneck"
              ? "url(#iso-arrow-warn)"
              : edge.variant === "error"
              ? "url(#iso-arrow-err)"
              : "url(#iso-arrow-ink)";

            const packetCount = edge.active ? edge.packets ?? 3 : 0;

            return (
              <g
                key={edge.id}
                style={{
                  opacity: edge.active ? 1 : 0.32,
                  transition: "opacity 280ms ease",
                }}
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
                  strokeDasharray={style.dash}
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  markerEnd={markerId}
                  style={{ transition: "stroke 280ms ease, stroke-width 280ms ease" }}
                />

                {Array.from({ length: packetCount }).map((_, idx) =>
                  isStreamingEdge(edge) ? (
                    [0, 1, 2].map((trail) => {
                      const pKey = `${edge.id}-p-${idx}-t-${trail}`;
                      const radius = trail === 0 ? 5.2 : trail === 1 ? 3.5 : 2.2;
                      const opacity = trail === 0 ? 1 : trail === 1 ? 0.5 : 0.22;
                      return (
                        <circle
                          key={pKey}
                          ref={(el) => {
                            if (el) packetRefs.current.set(pKey, el);
                            else packetRefs.current.delete(pKey);
                          }}
                          cx={x1}
                          cy={y1}
                          r={radius}
                          fill={style.packetColor}
                          stroke={trail === 0 ? INK : "none"}
                          strokeWidth={trail === 0 ? "1.4" : "0"}
                          opacity={opacity}
                        />
                      );
                    })
                  ) : (
                    <g
                      key={`${edge.id}-b-${idx}`}
                      ref={(el) => {
                        const bKey = `${edge.id}-b-${idx}`;
                        if (el) packetRefs.current.set(bKey, el);
                        else packetRefs.current.delete(bKey);
                      }}
                      transform={`translate(${x1}, ${y1})`}
                    >
                      {/* Tiny isometric mini-block representing Parquet / micro-batch */}
                      <polygon
                        points="0,-6 6,-3 0,0 -6,-3"
                        fill="#ffffff"
                        stroke={INK}
                        strokeWidth="1.1"
                        strokeLinejoin="round"
                      />
                      <polygon
                        points="-6,-3 0,0 0,5 -6,2"
                        fill={style.packetColor}
                        stroke={INK}
                        strokeWidth="1.1"
                        strokeLinejoin="round"
                      />
                      <polygon
                        points="0,0 6,-3 6,2 0,5"
                        fill={style.stroke}
                        stroke={INK}
                        strokeWidth="1.1"
                        strokeLinejoin="round"
                      />
                    </g>
                  )
                )}
              </g>
            );
          })}

          {/* 5. Back-to-Front Painter's Sorted Nodes */}
          {sortedNodes.map((node, idx) => {
            const cx = (node.x / 100) * VIEW_W;
            const cy = (node.y / 100) * VIEW_H;
            const palette = getPalette(node.status, node.kind);
            const pct = parsePct(node.badge);
            const isDimmed = hasAnyActiveNode && (!node.status || node.status === "idle");

            return (
              <g
                key={node.id}
                ref={(el) => {
                  if (el) nodeRefs.current.set(node.id, el);
                  else nodeRefs.current.delete(node.id);
                }}
                transform={`translate(${cx}, ${cy})`}
                style={{
                  opacity: isDimmed ? 0.36 : 1,
                  transition: "transform 180ms ease-out, opacity 280ms ease",
                }}
                onClick={() => {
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
                className="cursor-pointer"
              >
                {selectedNodeId === node.id && (
                  <circle
                    cx="0"
                    cy="2"
                    r="50"
                    fill="none"
                    stroke="#7c3aed"
                    strokeWidth="2"
                    strokeDasharray="6 4"
                  />
                )}

                {/* 4. Neo-Brutalist Status Pill (1px --ink border, 2px hard bottom shadow) */}
                {node.badge && (
                  <g transform="translate(0, -56)">
                    <rect
                      x="-54"
                      y="-10"
                      width="108"
                      height="21"
                      rx="6"
                      fill={INK}
                    />
                    <rect
                      x="-54"
                      y="-12"
                      width="108"
                      height="21"
                      rx="6"
                      fill={palette.pillBg}
                      stroke={INK}
                      strokeWidth="1.1"
                    />
                    {pct !== null ? (
                      <g transform="translate(-45, -5.5)">
                        <rect x="0" y="0" width="36" height="8" rx="3" fill="#e5e7eb" stroke={INK} strokeWidth="0.9" />
                        <rect
                          x="0.5"
                          y="0.5"
                          width={Math.max(4, (35 * pct) / 100)}
                          height="7"
                          rx="2.5"
                          fill={pct > 85 ? "#e11d48" : pct > 65 ? "#d97706" : "#059669"}
                        />
                        <text
                          x="42"
                          y="7.5"
                          fontSize="9.5"
                          fontWeight="700"
                          fontFamily="monospace"
                          fill={palette.pillText}
                        >
                          {node.badge}
                        </text>
                      </g>
                    ) : (
                      <text
                        x="0"
                        y="2"
                        textAnchor="middle"
                        fontSize="10"
                        fontWeight="700"
                        fontFamily="monospace"
                        fill={palette.pillText}
                      >
                        {node.badge}
                      </text>
                    )}
                  </g>
                )}

                <IsometricNodeArt
                  kind={node.kind}
                  palette={palette}
                  uid={`${node.id}-${idx}`}
                />

                {/* Neo-Brutalist Bottom Node Label Pill */}
                <g transform="translate(0, 44)">
                  <rect
                    x="-70"
                    y="-10"
                    width="140"
                    height="22"
                    rx="7"
                    fill={INK}
                  />
                  <rect
                    x="-70"
                    y="-12"
                    width="140"
                    height="22"
                    rx="7"
                    fill="#fffdf8"
                    stroke={INK}
                    strokeWidth="1.2"
                  />
                  <text
                    x="0"
                    y="2.5"
                    textAnchor="middle"
                    fontSize="11"
                    fontWeight="700"
                    fontFamily="monospace"
                    fill={INK}
                  >
                    {node.label.length > 19 ? `${node.label.slice(0, 18)}…` : node.label}
                  </text>
                </g>

                {node.sublabel && (
                  <text
                    x="0"
                    y="69"
                    textAnchor="middle"
                    fontSize="10"
                    fontWeight="600"
                    fontFamily="monospace"
                    fill="#57534e"
                  >
                    {node.sublabel}
                  </text>
                )}
              </g>
            );
          })}

          {/* Edge Pill Labels */}
          {edges.map((edge) => {
            if (!edge.label) return null;
            const fromNode = nodeMap.get(edge.from);
            const toNode = nodeMap.get(edge.to);
            if (!fromNode || !toNode) return null;

            const x1 = (fromNode.x / 100) * VIEW_W;
            const y1 = (fromNode.y / 100) * VIEW_H;
            const x2 = (toNode.x / 100) * VIEW_W;
            const y2 = (toNode.y / 100) * VIEW_H;
            const { mx, my } = buildIsoTracePath(x1, y1, x2, y2);

            const bg = !edge.active
              ? "#fffdf8"
              : edge.variant === "fast"
              ? "#dcfce7"
              : edge.variant === "bottleneck"
              ? "#fef3c7"
              : edge.variant === "error"
              ? "#ffe4e6"
              : "#fffdf8";

            const fg = !edge.active
              ? "#71717a"
              : edge.variant === "fast"
              ? "#065f46"
              : edge.variant === "bottleneck"
              ? "#92400e"
              : edge.variant === "error"
              ? "#9f1239"
              : INK;

            const w = Math.max(74, edge.label.length * 7 + 16);

            return (
              <g
                key={`lbl-${edge.id}`}
                transform={`translate(${mx}, ${my - 14})`}
                style={{
                  opacity: edge.active ? 1 : 0.35,
                  transition: "opacity 280ms ease",
                }}
              >
                <rect x={-w / 2} y="-9" width={w} height="20" rx="6" fill={INK} />
                <rect
                  x={-w / 2}
                  y="-11"
                  width={w}
                  height="20"
                  rx="6"
                  fill={bg}
                  stroke={edge.active ? INK : "#a1a1aa"}
                  strokeWidth="1.1"
                />
                <text
                  x="0"
                  y="2.5"
                  textAnchor="middle"
                  fontSize="10"
                  fontWeight="700"
                  fontFamily="monospace"
                  fill={fg}
                >
                  {edge.label}
                </text>
              </g>
            );
          })}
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
              <div className="font-bold text-sm text-[#241e38] mt-0.5">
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

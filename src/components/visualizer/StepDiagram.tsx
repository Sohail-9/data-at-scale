"use client";

import React, { useEffect, useMemo, useRef, useState } from "react";
import { LocateFixed, Maximize2, Minimize2, X } from "lucide-react";
import type { DiagramEdge, DiagramNode, NodeKind, NodeStatus } from "@/types/curriculum";

interface StepDiagramProps {
  nodes: DiagramNode[];
  edges: DiagramEdge[];
  stepKey: string;
}

const VIEW_W = 1000;
const VIEW_H = 540;
const INK = "#3b3355";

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
      right: "#fb7185",
      accent: "#e11d48",
      pillBg: "#ffe4e6",
      pillText: "#9f1239",
      glow: "rgba(225, 29, 72, 0.24)",
    };
  }
  if (status === "warning") {
    return {
      top: "#fef3c7",
      left: "#fcd34d",
      right: "#f59e0b",
      accent: "#d97706",
      pillBg: "#fef3c7",
      pillText: "#92400e",
      glow: "rgba(217, 119, 6, 0.22)",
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
      glow: "rgba(16, 185, 129, 0.22)",
    };
  }
  if (status === "active") {
    return {
      top: "#ede9fe",
      left: "#c4b5fd",
      right: "#a78bfa",
      accent: "#7c3aed",
      pillBg: "#ede9fe",
      pillText: "#5b21b6",
      glow: "rgba(124, 58, 237, 0.22)",
    };
  }

  switch (kind) {
    case "database":
    case "storage":
      return {
        top: "#eef2ff",
        left: "#e0e7ff",
        right: "#c7d2fe",
        accent: "#6366f1",
        pillBg: "#f3f4f6",
        pillText: "#3f3f46",
        glow: "transparent",
      };
    case "queue":
    case "cache":
      return {
        top: "#ecfeff",
        left: "#cffafe",
        right: "#a5f3fc",
        accent: "#0891b2",
        pillBg: "#f3f4f6",
        pillText: "#3f3f46",
        glow: "transparent",
      };
    default:
      return {
        top: "#ffffff",
        left: "#f3effb",
        right: "#e4dcf7",
        accent: "#7c3aed",
        pillBg: "#f3f4f6",
        pillText: "#3f3f46",
        glow: "transparent",
      };
  }
}

function getEdgeStyle(edge: DiagramEdge) {
  if (!edge.active) {
    return {
      stroke: "#c4bddb",
      width: 2,
      dash: edge.variant === "dashed" ? "6 6" : undefined,
      speed: 0,
      packetColors: ["#7c3aed"],
    };
  }
  switch (edge.variant) {
    case "fast":
      return {
        stroke: "#059669",
        width: 2.8,
        dash: undefined,
        speed: 0.42,
        packetColors: ["#34d399", "#a7f3d0"],
      };
    case "bottleneck":
      return {
        stroke: "#d97706",
        width: 3,
        dash: undefined,
        speed: 0.16,
        packetColors: ["#fbbf24", "#fde68a"],
      };
    case "error":
      return {
        stroke: "#e11d48",
        width: 3,
        dash: "6 5",
        speed: 0.24,
        packetColors: ["#fb7185", "#fecdd3"],
      };
    case "dashed":
      return {
        stroke: "#7c3aed",
        width: 2.2,
        dash: "6 5",
        speed: 0.28,
        packetColors: ["#a78bfa", "#ddd6fe"],
      };
    default:
      return {
        stroke: INK,
        width: 2.5,
        dash: undefined,
        speed: 0.3,
        packetColors: ["#a78bfa", "#6ee7b7"],
      };
  }
}

function buildIsoPath(
  x1: number,
  y1: number,
  x2: number,
  y2: number,
  trimStart = 48,
  trimEnd = 52
) {
  const dx = x2 - x1;
  const dy = y2 - y1;
  const dist = Math.hypot(dx, dy) || 1;
  const ux = dx / dist;
  const uy = dy / dist;

  const sx = x1 + ux * Math.min(trimStart, dist * 0.35);
  const sy = y1 + uy * Math.min(trimStart, dist * 0.35);
  const ex = x2 - ux * Math.min(trimEnd, dist * 0.35);
  const ey = y2 - uy * Math.min(trimEnd, dist * 0.35);

  if (Math.abs(ey - sy) < 22) {
    return {
      d: `M ${sx.toFixed(1)} ${sy.toFixed(1)} L ${ex.toFixed(1)} ${ey.toFixed(1)}`,
      mx: (sx + ex) / 2,
      my: (sy + ey) / 2,
      elbow: null as null | { x: number; y: number },
    };
  }

  const elbowX = sx + (ex - sx) * 0.55;
  const elbowY = sy;
  return {
    d: `M ${sx.toFixed(1)} ${sy.toFixed(1)} L ${elbowX.toFixed(1)} ${elbowY.toFixed(1)} L ${ex.toFixed(1)} ${ey.toFixed(1)}`,
    mx: (elbowX + ex) / 2,
    my: (elbowY + ey) / 2,
    elbow: { x: elbowX, y: elbowY },
  };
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
  if (kind === "database" || kind === "storage") {
    const gradId = `cyl-${uid}`;
    return (
      <g>
        <defs>
          <linearGradient id={gradId} x1="0%" y1="0%" x2="0%" y2="100%">
            <stop offset="0%" stopColor={palette.left} />
            <stop offset="62%" stopColor={palette.left} />
            <stop offset="100%" stopColor={palette.right} />
          </linearGradient>
        </defs>
        <ellipse cx="0" cy="30" rx="38" ry="13" fill="rgba(30,27,24,0.12)" />
        {palette.glow !== "transparent" && (
          <ellipse cx="0" cy="4" rx="44" ry="34" fill={palette.glow} />
        )}
        <path
          d="M -34 -16 L -34 18 C -34 29 34 29 34 18 L 34 -16 Z"
          fill={`url(#${gradId})`}
          stroke={INK}
          strokeWidth="2.2"
          strokeLinejoin="round"
        />
        <path
          d="M -22 -8 L -22 22"
          stroke="rgba(255,255,255,0.55)"
          strokeWidth="4"
          strokeLinecap="round"
        />
        <ellipse
          cx="0"
          cy="-16"
          rx="34"
          ry="11"
          fill={palette.top}
          stroke={INK}
          strokeWidth="2.2"
        />
        <path
          d="M -34 1 C -34 10 34 10 34 1"
          fill="none"
          stroke={INK}
          strokeWidth="1.2"
          opacity="0.35"
        />
      </g>
    );
  }

  if (kind === "queue" || kind === "cache") {
    return (
      <g>
        <polygon points="0,33 44,13 0,-5 -44,13" fill="rgba(30,27,24,0.11)" />
        {palette.glow !== "transparent" && (
          <ellipse cx="0" cy="2" rx="46" ry="32" fill={palette.glow} />
        )}
        {[0, 1, 2].map((i) => {
          const dy = -i * 10;
          return (
            <g key={i} transform={`translate(0, ${dy})`}>
              <polygon
                points="-36,6 0,21 0,13 -36,-2"
                fill={palette.left}
                stroke={INK}
                strokeWidth="1.8"
                strokeLinejoin="round"
              />
              <polygon
                points="0,21 36,6 36,-2 0,13"
                fill={palette.right}
                stroke={INK}
                strokeWidth="1.8"
                strokeLinejoin="round"
              />
              <polygon
                points="0,-16 36,-2 0,13 -36,-2"
                fill={palette.top}
                stroke={INK}
                strokeWidth="1.8"
                strokeLinejoin="round"
              />
            </g>
          );
        })}
        <circle cx="-12" cy="-21" r="2.6" fill={palette.accent} />
        <circle cx="0" cy="-21" r="2.6" fill={palette.accent} />
        <circle cx="12" cy="-21" r="2.6" fill={palette.accent} />
      </g>
    );
  }

  if (kind === "client") {
    return (
      <g>
        <ellipse cx="0" cy="28" rx="34" ry="11" fill="rgba(30,27,24,0.11)" />
        {palette.glow !== "transparent" && (
          <ellipse cx="0" cy="2" rx="42" ry="30" fill={palette.glow} />
        )}
        <polygon
          points="-32,18 32,18 24,27 -24,27"
          fill={palette.right}
          stroke={INK}
          strokeWidth="2"
          strokeLinejoin="round"
        />
        <rect
          x="-28"
          y="-22"
          width="56"
          height="38"
          rx="5"
          fill={palette.top}
          stroke={INK}
          strokeWidth="2.2"
        />
        <rect
          x="-22"
          y="-16"
          width="44"
          height="26"
          rx="3"
          fill={palette.left}
          stroke={INK}
          strokeWidth="1.2"
        />
        <line x1="-14" y1="-7" x2="10" y2="-7" stroke={palette.accent} strokeWidth="2.6" strokeLinecap="round" />
        <line x1="-14" y1="1" x2="15" y2="1" stroke={INK} strokeWidth="1.8" opacity="0.45" strokeLinecap="round" />
      </g>
    );
  }

  if (kind === "alert") {
    return (
      <g>
        <ellipse cx="0" cy="28" rx="32" ry="10" fill="rgba(225,29,72,0.18)" />
        <polygon
          points="0,-28 34,20 -34,20"
          fill={palette.top}
          stroke={INK}
          strokeWidth="2.4"
          strokeLinejoin="round"
        />
        <line x1="0" y1="-11" x2="0" y2="5" stroke={palette.accent} strokeWidth="3.8" strokeLinecap="round" />
        <circle cx="0" cy="12" r="2.6" fill={palette.accent} />
      </g>
    );
  }

  // Server / Worker / Router / Analytics: 3D Isometric Cube
  return (
    <g>
      <polygon points="0,33 42,14 0,-4 -42,14" fill="rgba(30,27,24,0.12)" />
      {palette.glow !== "transparent" && (
        <ellipse cx="0" cy="3" rx="46" ry="34" fill={palette.glow} />
      )}
      <polygon
        points="-34,-10 0,6 0,30 -34,14"
        fill={palette.left}
        stroke={INK}
        strokeWidth="2.2"
        strokeLinejoin="round"
      />
      <polygon
        points="0,6 34,-10 34,14 0,30"
        fill={palette.right}
        stroke={INK}
        strokeWidth="2.2"
        strokeLinejoin="round"
      />
      <polygon
        points="0,-26 34,-10 0,6 -34,-10"
        fill={palette.top}
        stroke={INK}
        strokeWidth="2.2"
        strokeLinejoin="round"
      />
      <circle cx="-18" cy="3" r="3" fill={palette.accent} stroke={INK} strokeWidth="1.1" />
      <line x1="-24" y1="12" x2="-8" y2="20" stroke={INK} strokeWidth="1.6" opacity="0.45" strokeLinecap="round" />
      <line x1="10" y1="9" x2="26" y2="1" stroke={INK} strokeWidth="1.8" opacity="0.5" strokeLinecap="round" />
      <line x1="10" y1="16" x2="26" y2="8" stroke={INK} strokeWidth="1.8" opacity="0.5" strokeLinecap="round" />
    </g>
  );
}

function parsePct(badge?: string): number | null {
  if (!badge) return null;
  const m = badge.match(/(\d{1,3})\s*%/);
  if (!m) return null;
  const n = Number(m[1]);
  return Number.isFinite(n) ? Math.min(100, Math.max(0, n)) : null;
}

export default function StepDiagram({ nodes, edges, stepKey }: StepDiagramProps) {
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [zoom, setZoom] = useState(1);
  const [pan, setPan] = useState({ x: 0, y: 0 });
  const [isDragging, setIsDragging] = useState(false);
  const dragRef = useRef<{ x: number; y: number; px: number; py: number } | null>(null);
  const [selection, setSelection] = useState<{ key: string; id: string } | null>(null);
  const selectedNodeId = selection?.key === stepKey ? selection.id : null;

  const resetViewport = () => {
    setZoom(1);
    setPan({ x: 0, y: 0 });
  };

  const nodeMap = useMemo(() => new Map(nodes.map((n) => [n.id, n])), [nodes]);
  const selectedNode = selectedNodeId ? nodeMap.get(selectedNodeId) ?? null : null;

  const hasAnyActiveNode = nodes.some((n) => n.status && n.status !== "idle");

  // Refs for zero-rerender 60fps requestAnimationFrame packet engine
  const pathRefs = useRef<Map<string, SVGPathElement>>(new Map());
  const packetRefs = useRef<Map<string, SVGCircleElement>>(new Map());
  const phaseRef = useRef<Map<string, number>>(new Map());

  const activeEdgesMeta = useMemo(
    () =>
      edges
        .filter((e) => e.active)
        .map((e) => ({
          id: e.id,
          count: e.packets ?? 3,
          speed: getEdgeStyle(e).speed,
        })),
    [edges]
  );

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
          const circleEl = packetRefs.current.get(`${meta.id}-p-${i}`);
          if (!circleEl) continue;
          const t = (nextPhase + i / Math.max(meta.count, 1)) % 1;
          const pt = pathEl.getPointAtLength(t * len);
          circleEl.setAttribute("cx", pt.x.toFixed(1));
          circleEl.setAttribute("cy", pt.y.toFixed(1));
        }
      }

      rafId = window.requestAnimationFrame(tick);
    };

    rafId = window.requestAnimationFrame(tick);
    return () => window.cancelAnimationFrame(rafId);
  }, [activeEdgesMeta]);

  return (
    <div
      className={
        isFullscreen
          ? "fixed inset-0 z-50 w-screen h-screen overflow-hidden select-none cursor-grab active:cursor-grabbing"
          : "clay-card relative w-full h-[clamp(320px,54vh,680px)] overflow-hidden select-none cursor-grab active:cursor-grabbing"
      }
      style={{ background: "linear-gradient(145deg, #fcfbff, #f3effb)" }}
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
      {/* Top-left Explicit Packet Choreography Legend */}
      <div className="pointer-events-none absolute top-3 left-3 z-30 hidden sm:flex items-center gap-3 rounded-full bg-white/85 border border-[#e5e0f5] px-3 py-1 text-[10px] font-mono text-[#4a4263] shadow-xs">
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
        {(zoom !== 1 || pan.x !== 0 || pan.y !== 0) && (
          <button
            type="button"
            onClick={resetViewport}
            className="clay-btn inline-flex items-center gap-1 px-2.5 py-1.5 text-[11px] font-mono font-bold text-[#3b3355] cursor-pointer"
            title="Reset pan/zoom to fit container"
          >
            <LocateFixed className="w-3.5 h-3.5" />
            Fit
          </button>
        )}
        <button
          type="button"
          onClick={() => setIsFullscreen((f) => !f)}
          className="clay-btn p-2 text-[#3b3355] cursor-pointer"
          title={isFullscreen ? "Exit fullscreen" : "Expand diagram fullscreen"}
        >
          {isFullscreen ? <Minimize2 className="w-4 h-4" /> : <Maximize2 className="w-4 h-4" />}
        </button>
      </div>

      {/* Unified Isometric SVG Scene */}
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
          <pattern id="iso-diamond-grid" width="44" height="26" patternUnits="userSpaceOnUse">
            <path
              d="M 22 0 L 44 13 L 22 26 L 0 13 Z"
              fill="none"
              stroke="#e9e2f8"
              strokeWidth="1"
            />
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

        <rect width={VIEW_W} height={VIEW_H} fill="url(#iso-diamond-grid)" />

        {/* Persistent Edges + rAF Packets */}
        {edges.map((edge) => {
          const fromNode = nodeMap.get(edge.from);
          const toNode = nodeMap.get(edge.to);
          if (!fromNode || !toNode) return null;

          const x1 = (fromNode.x / 100) * VIEW_W;
          const y1 = (fromNode.y / 100) * VIEW_H;
          const x2 = (toNode.x / 100) * VIEW_W;
          const y2 = (toNode.y / 100) * VIEW_H;

          const { d, elbow } = buildIsoPath(x1, y1, x2, y2);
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
                opacity: edge.active ? 1 : 0.35,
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

              {elbow && edge.active && (
                <rect
                  x={elbow.x - 3.5}
                  y={elbow.y - 3.5}
                  width="7"
                  height="7"
                  rx="1.5"
                  fill="#64748b"
                  stroke={INK}
                  strokeWidth="1.2"
                />
              )}

              {Array.from({ length: packetCount }).map((_, idx) => {
                const pKey = `${edge.id}-p-${idx}`;
                const pColor = style.packetColors[idx % style.packetColors.length];
                return (
                  <circle
                    key={pKey}
                    ref={(el) => {
                      if (el) packetRefs.current.set(pKey, el);
                      else packetRefs.current.delete(pKey);
                    }}
                    cx={x1}
                    cy={y1}
                    r={5.5}
                    fill={pColor}
                    stroke={INK}
                    strokeWidth="1.6"
                  />
                );
              })}
            </g>
          );
        })}

        {/* Persistent 2.5D Isometric Nodes with Focus Dimming */}
        {nodes.map((node, idx) => {
          const cx = (node.x / 100) * VIEW_W;
          const cy = (node.y / 100) * VIEW_H;
          const palette = getPalette(node.status, node.kind);
          const pct = parsePct(node.badge);
          const isDimmed = hasAnyActiveNode && (!node.status || node.status === "idle");

          return (
            <g
              key={node.id}
              transform={`translate(${cx}, ${cy})`}
              style={{
                opacity: isDimmed ? 0.38 : 1,
                transition: "transform 420ms cubic-bezier(0.22, 1, 0.36, 1), opacity 280ms ease",
              }}
              onClick={() =>
                setSelection((prev) =>
                  prev?.key === stepKey && prev.id === node.id
                    ? null
                    : { key: stepKey, id: node.id }
                )
              }
              className="cursor-pointer"
            >
              {selectedNodeId === node.id && (
                <circle
                  cx="0"
                  cy="4"
                  r="50"
                  fill="none"
                  stroke="#7c3aed"
                  strokeWidth="2.5"
                  strokeDasharray="6 4"
                />
              )}

              {node.badge && (
                <g transform="translate(0, -54)">
                  <rect
                    x="-54"
                    y="-12"
                    width="108"
                    height="22"
                    rx="11"
                    fill={palette.pillBg}
                    stroke={INK}
                    strokeWidth="1.5"
                  />
                  {pct !== null ? (
                    <g transform="translate(-44, -5)">
                      <rect x="0" y="0" width="38" height="8" rx="4" fill="#e5e7eb" stroke={INK} strokeWidth="0.9" />
                      <rect
                        x="0.5"
                        y="0.5"
                        width={Math.max(4, (37 * pct) / 100)}
                        height="7"
                        rx="3.5"
                        fill={pct > 85 ? "#ef4444" : pct > 65 ? "#f59e0b" : "#22c55e"}
                      />
                      <text
                        x="44"
                        y="7.5"
                        fontSize="10"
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
                      y="3"
                      textAnchor="middle"
                      fontSize="10.5"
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

              <g transform="translate(0, 48)">
                <rect
                  x="-72"
                  y="-12"
                  width="144"
                  height="24"
                  rx="12"
                  fill="#fffdf8"
                  stroke={INK}
                  strokeWidth="1.6"
                />
                <text
                  x="0"
                  y="3.5"
                  textAnchor="middle"
                  fontSize="11.5"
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
                  y="73"
                  textAnchor="middle"
                  fontSize="10.5"
                  fontWeight="500"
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
          const { mx, my } = buildIsoPath(x1, y1, x2, y2);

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

          const w = Math.max(76, edge.label.length * 7.2 + 18);

          return (
            <g
              key={`lbl-${edge.id}`}
              transform={`translate(${mx}, ${my - 14})`}
              style={{
                opacity: edge.active ? 1 : 0.35,
                transition: "opacity 280ms ease",
              }}
            >
              <rect
                x={-w / 2}
                y="-11"
                width={w}
                height="22"
                rx="11"
                fill={bg}
                stroke={edge.active ? INK : "#a1a1aa"}
                strokeWidth="1.4"
              />
              <text
                x="0"
                y="3.5"
                textAnchor="middle"
                fontSize="10.5"
                fontWeight="700"
                fontFamily="monospace"
                fill={fg}
              >
                {edge.label}
              </text>
            </g>
          );
        })}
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

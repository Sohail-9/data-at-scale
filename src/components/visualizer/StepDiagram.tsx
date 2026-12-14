"use client";

import React, { useState } from "react";
import { Maximize2, Minimize2, X } from "lucide-react";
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
      glow: "rgba(225, 29, 72, 0.25)",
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
      glow: "rgba(245, 158, 11, 0.25)",
    };
  }
  if (status === "success") {
    return {
      top: "#dcfce7",
      left: "#bbf7d0",
      right: "#86efac",
      accent: "#059669",
      pillBg: "#dcfce7",
      pillText: "#065f46",
      glow: "rgba(16, 185, 129, 0.22)",
    };
  }
  if (status === "active") {
    return {
      top: "#f3e8ff",
      left: "#ddd6fe",
      right: "#c4b5fd",
      accent: "#7c3aed",
      pillBg: "#f3e8ff",
      pillText: "#5b21b6",
      glow: "rgba(124, 58, 237, 0.22)",
    };
  }

  switch (kind) {
    case "database":
    case "storage":
      return {
        top: "#ede9fe",
        left: "#ddd6fe",
        right: "#bbf7d0",
        accent: "#6d28d9",
        pillBg: "#fffdf8",
        pillText: "#1e1b18",
        glow: "transparent",
      };
    case "server":
    case "worker":
      return {
        top: "#dbeafe",
        left: "#bfdbfe",
        right: "#93c5fd",
        accent: "#2563eb",
        pillBg: "#fffdf8",
        pillText: "#1e1b18",
        glow: "transparent",
      };
    case "router":
    case "cache":
    case "queue":
      return {
        top: "#ffedd5",
        left: "#fed7aa",
        right: "#fdba74",
        accent: "#ea580c",
        pillBg: "#fffdf8",
        pillText: "#1e1b18",
        glow: "transparent",
      };
    default:
      return {
        top: "#f5f0e6",
        left: "#e6dfd1",
        right: "#d5ccb9",
        accent: "#57534e",
        pillBg: "#fffdf8",
        pillText: "#1e1b18",
        glow: "transparent",
      };
  }
}

function getEdgeStyle(edge: DiagramEdge) {
  if (!edge.active) {
    return {
      stroke: "#b5ad9e",
      width: 1.75,
      dash: edge.variant === "dashed" ? "6 5" : undefined,
      duration: 2.4,
      packetColors: ["#d6cfc2"],
    };
  }
  switch (edge.variant) {
    case "fast":
      return {
        stroke: INK,
        width: 2.1,
        dash: undefined,
        duration: 1.35,
        packetColors: ["#34d399", "#fb923c", "#a78bfa"],
      };
    case "bottleneck":
      return {
        stroke: "#b45309",
        width: 2.5,
        dash: "7 4",
        duration: 2.7,
        packetColors: ["#f59e0b", "#fb923c", "#fde047"],
      };
    case "error":
      return {
        stroke: "#be123c",
        width: 2.3,
        dash: "5 4",
        duration: 1.9,
        packetColors: ["#fb7185", "#f43f5e"],
      };
    case "dashed":
      return {
        stroke: INK,
        width: 1.9,
        dash: "6 5",
        duration: 1.9,
        packetColors: ["#a78bfa", "#34d399"],
      };
    default:
      return {
        stroke: INK,
        width: 2.1,
        dash: undefined,
        duration: 1.6,
        packetColors: ["#34d399", "#fb923c", "#a78bfa"],
      };
  }
}

/**
 * Computes a clean isometric-style path between two node centers,
 * trimmed by `trimStart` and `trimEnd` so arrowheads stop at the node's perimeter.
 */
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

  // Use a 30-degree isometric dog-leg when vertical delta is significant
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

/** Renders rich 3D isometric SVG artwork centered at (0, 0) */
function IsometricNodeArt({
  kind,
  palette,
  uid,
}: {
  kind: NodeKind;
  palette: NodePalette;
  uid: string;
}) {
  // 1. Database / Storage: Shaded Isometric Cylinder with lavender->mint sheen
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
        {/* Floor shadow */}
        <ellipse cx="0" cy="30" rx="38" ry="13" fill="rgba(30,27,24,0.12)" />
        {/* Status halo */}
        {palette.glow !== "transparent" && (
          <ellipse cx="0" cy="4" rx="44" ry="34" fill={palette.glow} />
        )}
        {/* Cylinder body */}
        <path
          d="M -34 -16 L -34 18 C -34 29 34 29 34 18 L 34 -16 Z"
          fill={`url(#${gradId})`}
          stroke={INK}
          strokeWidth="2.2"
          strokeLinejoin="round"
        />
        {/* Vertical sheen highlight */}
        <path
          d="M -22 -8 L -22 22"
          stroke="rgba(255,255,255,0.55)"
          strokeWidth="4"
          strokeLinecap="round"
        />
        {/* Storage ring band for 'storage' */}
        {kind === "storage" && (
          <path
            d="M -34 1 C -34 11 34 11 34 1"
            fill="none"
            stroke={INK}
            strokeWidth="1.5"
            strokeDasharray="4 3"
            opacity="0.5"
          />
        )}
        {/* Top ellipse */}
        <ellipse
          cx="0"
          cy="-16"
          rx="34"
          ry="13"
          fill={palette.top}
          stroke={INK}
          strokeWidth="2.2"
        />
        {/* Inner rim highlight */}
        <ellipse
          cx="0"
          cy="-16"
          rx="27"
          ry="9.5"
          fill="none"
          stroke="rgba(255,255,255,0.65)"
          strokeWidth="1.5"
        />
        {/* Front mini-DB glyph */}
        <g transform="translate(-7, 5)">
          <ellipse cx="7" cy="3" rx="7" ry="2.8" fill="#fffdf8" stroke={INK} strokeWidth="1.5" />
          <path d="M 0 3 L 0 11 C 0 13.5 14 13.5 14 11 L 14 3" fill="none" stroke={INK} strokeWidth="1.5" />
          <path d="M 0 7 C 0 9.5 14 9.5 14 7" fill="none" stroke={INK} strokeWidth="1.2" />
        </g>
      </g>
    );
  }

  // 2. Client / Analytics: Isometric Laptop on Beveled Cream Platform Tile
  if (kind === "client" || kind === "analytics") {
    const scrId = `scr-${uid}`;
    return (
      <g>
        <defs>
          <linearGradient id={scrId} x1="0%" y1="0%" x2="100%" y2="100%">
            <stop offset="0%" stopColor="#8b5cf6" />
            <stop offset="100%" stopColor="#3b82f6" />
          </linearGradient>
        </defs>
        {/* Floor shadow */}
        <ellipse cx="0" cy="32" rx="46" ry="15" fill="rgba(30,27,24,0.12)" />
        {palette.glow !== "transparent" && (
          <ellipse cx="0" cy="4" rx="48" ry="34" fill={palette.glow} />
        )}
        {/* Platform Tile */}
        <path
          d="M -46 10 L 0 -10 L 46 10 L 0 30 Z"
          fill="#f5f0e6"
          stroke={INK}
          strokeWidth="2"
          strokeLinejoin="round"
        />
        <path
          d="M -46 10 L 0 30 L 0 36 L -46 16 Z"
          fill="#e2dacb"
          stroke={INK}
          strokeWidth="2"
          strokeLinejoin="round"
        />
        <path
          d="M 46 10 L 0 30 L 0 36 L 46 16 Z"
          fill="#cfc5b2"
          stroke={INK}
          strokeWidth="2"
          strokeLinejoin="round"
        />
        {/* Laptop Lid */}
        <path
          d="M -22 -24 L 18 -38 L 18 -4 L -22 10 Z"
          fill="#2d2926"
          stroke={INK}
          strokeWidth="2"
          strokeLinejoin="round"
        />
        {/* Glowing Screen */}
        <path
          d="M -18 -20 L 14 -32 L 14 -7 L -18 5 Z"
          fill={`url(#${scrId})`}
          stroke="#fffdf8"
          strokeWidth="1"
        />
        {/* Screen UI bars */}
        <path d="M -14 -14 L 8 -22" stroke="rgba(255,255,255,0.85)" strokeWidth="2.5" strokeLinecap="round" />
        <path d="M -14 -8 L 4 -15" stroke="rgba(255,255,255,0.55)" strokeWidth="2" strokeLinecap="round" />
        {/* Keyboard deck */}
        <path
          d="M -22 10 L 18 -4 L 36 8 L -4 22 Z"
          fill="#faf7f0"
          stroke={INK}
          strokeWidth="1.9"
          strokeLinejoin="round"
        />
        {/* Keyboard keys lines */}
        <path d="M -12 9 L 15 0 M -7 13 L 20 4 M -2 17 L 25 8" stroke="#a8a29e" strokeWidth="1.3" />
      </g>
    );
  }

  // 3. Queue / Cache: Stacked Isometric Layers / Partitioned Stream
  if (kind === "queue" || kind === "cache") {
    return (
      <g>
        <ellipse cx="0" cy="30" rx="38" ry="13" fill="rgba(30,27,24,0.12)" />
        {palette.glow !== "transparent" && (
          <ellipse cx="0" cy="4" rx="44" ry="34" fill={palette.glow} />
        )}
        {/* Bottom slice */}
        <path d="M -34 10 L 0 -5 L 34 10 L 0 25 Z" fill={palette.right} stroke={INK} strokeWidth="2" strokeLinejoin="round" />
        {/* Middle slice */}
        <path d="M -34 -1 L 0 -16 L 34 -1 L 0 14 Z" fill={palette.left} stroke={INK} strokeWidth="2" strokeLinejoin="round" />
        {/* Top slice */}
        <path d="M -34 -12 L 0 -27 L 34 -12 L 0 3 Z" fill={palette.top} stroke={INK} strokeWidth="2" strokeLinejoin="round" />
        {/* Top glyph: 3 message blocks for queue or bolt for cache */}
        {kind === "queue" ? (
          <g>
            <rect x="-12" y="-16" width="6" height="6" rx="1.5" fill={INK} />
            <rect x="-3" y="-16" width="6" height="6" rx="1.5" fill={palette.accent} />
            <rect x="6" y="-16" width="6" height="6" rx="1.5" fill="#10b981" />
          </g>
        ) : (
          <path d="M 2 -21 L -5 -12 L 0 -12 L -2 -5 L 6 -14 L 1 -14 Z" fill={INK} />
        )}
      </g>
    );
  }

  // 4. Server / Worker / Router / Alert: Rounded Isometric 3D Cube with Specular Top
  return (
    <g>
      <ellipse cx="0" cy="30" rx="38" ry="13" fill="rgba(30,27,24,0.12)" />
      {palette.glow !== "transparent" && (
        <ellipse cx="0" cy="4" rx="44" ry="34" fill={palette.glow} />
      )}
      {/* Top face */}
      <path
        d="M 0 -30 L 34 -14 L 0 2 L -34 -14 Z"
        fill={palette.top}
        stroke={INK}
        strokeWidth="2.2"
        strokeLinejoin="round"
      />
      {/* Left face */}
      <path
        d="M -34 -14 L 0 2 L 0 28 L -34 12 Z"
        fill={palette.left}
        stroke={INK}
        strokeWidth="2.2"
        strokeLinejoin="round"
      />
      {/* Right face */}
      <path
        d="M 34 -14 L 0 2 L 0 28 L 34 12 Z"
        fill={palette.right}
        stroke={INK}
        strokeWidth="2.2"
        strokeLinejoin="round"
      />
      {/* Specular highlight on top edge */}
      <path
        d="M -26 -14 L 0 -26 L 26 -14"
        fill="none"
        stroke="rgba(255,255,255,0.65)"
        strokeWidth="2"
        strokeLinecap="round"
      />
      {/* Front server rack / chip indicator */}
      <g transform="translate(-24, 1)">
        <rect x="0" y="0" width="14" height="4" rx="1.5" fill="#fffdf8" stroke={INK} strokeWidth="1.2" />
        <rect x="0" y="6" width="14" height="4" rx="1.5" fill="#fffdf8" stroke={INK} strokeWidth="1.2" />
      </g>
      {/* Top face icon */}
      {kind === "alert" ? (
        <path d="M 0 -21 L 7 -9 L -7 -9 Z" fill="#ffe4e6" stroke={INK} strokeWidth="1.5" strokeLinejoin="round" />
      ) : (
        <g transform="translate(-7, -19)">
          <rect x="0" y="0" width="14" height="10" rx="2" fill="#fffdf8" stroke={INK} strokeWidth="1.4" />
          <circle cx="4" cy="5" r="1.2" fill={INK} />
          <circle cx="10" cy="5" r="1.2" fill={palette.accent} />
        </g>
      )}
    </g>
  );
}

/** Parses percentage from badge like "80% RAM" to render a mini progress gauge */
function parsePct(badge?: string): number | null {
  if (!badge) return null;
  const m = badge.match(/(\d{1,3})\s*%/);
  if (!m) return null;
  const n = Number(m[1]);
  return Number.isFinite(n) ? Math.min(100, Math.max(0, n)) : null;
}

export default function StepDiagram({ nodes, edges, stepKey }: StepDiagramProps) {
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [selection, setSelection] = useState<{ key: string; id: string } | null>(null);
  const selectedNodeId = selection?.key === stepKey ? selection.id : null;
  const nodeMap = new Map(nodes.map((n) => [n.id, n]));
  const selectedNode = selectedNodeId ? nodeMap.get(selectedNodeId) ?? null : null;

  return (
    <div
      className={
        isFullscreen
          ? "fixed inset-0 z-50 w-screen h-screen overflow-hidden select-none"
          : "clay-card relative w-full h-[clamp(320px,54vh,680px)] overflow-hidden select-none"
      }
      style={{ background: "linear-gradient(145deg, #fcfbff, #f3effb)" }}
    >
      {/* Fullscreen Toggle */}
      <button
        type="button"
        onClick={() => setIsFullscreen((f) => !f)}
        className="clay-btn absolute top-3 right-3 z-30 p-2 text-[#3b3355] cursor-pointer"
        title={isFullscreen ? "Exit fullscreen" : "Expand diagram fullscreen"}
      >
        {isFullscreen ? <Minimize2 className="w-4 h-4" /> : <Maximize2 className="w-4 h-4" />}
      </button>

      {/* Unified Isometric SVG Scene */}
      <svg
        viewBox={`0 0 ${VIEW_W} ${VIEW_H}`}
        preserveAspectRatio="xMidYMid meet"
        className="w-full h-full"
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

        {/* Isometric Grid Background */}
        <rect width={VIEW_W} height={VIEW_H} fill="url(#iso-diamond-grid)" />

        {/* Edges + Junction Dots + Outlined Packets */}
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
            <g key={`${stepKey}-${edge.id}`}>
              <path
                d={d}
                fill="none"
                stroke={style.stroke}
                strokeWidth={style.width}
                strokeDasharray={style.dash}
                strokeLinecap="round"
                strokeLinejoin="round"
                markerEnd={markerId}
                opacity={edge.active ? 0.95 : 0.65}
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
                const pColor = style.packetColors[idx % style.packetColors.length];
                return (
                  <circle
                    key={`${stepKey}-${edge.id}-p-${idx}`}
                    r={5.5}
                    fill={pColor}
                    stroke={INK}
                    strokeWidth="1.6"
                  >
                    <animateMotion
                      dur={`${style.duration}s`}
                      repeatCount="indefinite"
                      begin={`${(idx * style.duration) / Math.max(packetCount, 1)}s`}
                      path={d}
                    />
                  </circle>
                );
              })}
            </g>
          );
        })}

        {/* Isometric 3D Nodes */}
        {nodes.map((node, idx) => {
          const cx = (node.x / 100) * VIEW_W;
          const cy = (node.y / 100) * VIEW_H;
          const palette = getPalette(node.status, node.kind);
          const pct = parsePct(node.badge);

          return (
            <g
              key={node.id}
              transform={`translate(${cx}, ${cy})`}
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
              {/* Top Gauge / Status Pill */}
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
                      {/* Mini gauge bar */}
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

              {/* 3D Artwork */}
              <IsometricNodeArt
                kind={node.kind}
                palette={palette}
                uid={`${stepKey}-${node.id}-${idx}`}
              />

              {/* Bottom Ink-Outlined Label Pill */}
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

        {/* Edge Pill Labels (rendered last so they sit above lines) */}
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
            <g key={`lbl-${edge.id}`} transform={`translate(${mx}, ${my - 14})`}>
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

      {/* Node Inspector Popover or Discoverability Hint */}
      {selectedNode ? (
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
      ) : (
        <div className="pointer-events-none absolute bottom-3 right-3 z-20 hidden sm:block rounded-full bg-white/80 border border-[#e5e0f5] px-3 py-1 text-[10px] font-mono text-[#6a608a] shadow-xs">
          Click any node to inspect
        </div>
      )}
    </div>
  );
}

"use client";

import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";

import type { InsightData } from "@/lib/types";

// Mark specs (dataviz skill): bars <= 24px, 4px rounded data-end, square at the baseline,
// hairline recessive grid, text in text tokens (never the series colour), hover tooltip.
const AXIS = { fontSize: 12, fill: "var(--muted-foreground)" };
const GRID = "var(--border)";

function TooltipBox({ title, lines }: { title: string; lines: string[] }) {
  return (
    <div className="bg-popover text-popover-foreground rounded-md border px-2.5 py-1.5 text-xs shadow-sm">
      <p className="font-medium">{title}</p>
      {lines.map((l) => (
        <p key={l} className="text-muted-foreground">
          {l}
        </p>
      ))}
    </div>
  );
}

export function SkillBars({ data }: { data: InsightData["topSkills"] }) {
  const height = Math.max(160, data.length * 30 + 20);
  return (
    <div style={{ height }}>
      <ResponsiveContainer width="100%" height="100%">
        <BarChart
          data={data}
          layout="vertical"
          margin={{ top: 0, right: 32, bottom: 0, left: 0 }}
          barCategoryGap={6}
        >
          <CartesianGrid horizontal={false} stroke={GRID} />
          <XAxis
            type="number"
            allowDecimals={false}
            tick={AXIS}
            axisLine={false}
            tickLine={false}
          />
          <YAxis
            type="category"
            dataKey="skill"
            width={118}
            tick={AXIS}
            axisLine={false}
            tickLine={false}
          />
          <Tooltip
            cursor={{ fill: "var(--muted)", opacity: 0.6 }}
            content={({ active, payload }) =>
              active && payload?.[0] ? (
                <TooltipBox
                  title={payload[0].payload.skill}
                  lines={[
                    `${payload[0].payload.count} lowongan`,
                    payload[0].payload.inProfile
                      ? "Sudah ada di profilmu"
                      : "Belum ada di profilmu",
                  ]}
                />
              ) : null
            }
          />
          <Bar
            dataKey="count"
            fill="var(--chart-1)"
            maxBarSize={20}
            radius={[0, 4, 4, 0]}
            label={{ position: "right", fontSize: 12, fill: "var(--muted-foreground)" }}
            isAnimationActive={false}
          />
        </BarChart>
      </ResponsiveContainer>
    </div>
  );
}

const shortDate = (iso: string) =>
  new Intl.DateTimeFormat("id-ID", {
    day: "numeric",
    month: "short",
    timeZone: "Asia/Jakarta",
  }).format(new Date(iso.length === 10 ? `${iso}T00:00:00+07:00` : iso));

export function WeeklyColumns({ data }: { data: InsightData["weekly"] }) {
  return (
    <div className="h-48">
      <ResponsiveContainer width="100%" height="100%">
        <BarChart data={data} margin={{ top: 16, right: 8, bottom: 0, left: -16 }}>
          <CartesianGrid vertical={false} stroke={GRID} />
          <XAxis
            dataKey="week"
            tickFormatter={shortDate}
            tick={AXIS}
            axisLine={false}
            tickLine={false}
          />
          <YAxis allowDecimals={false} tick={AXIS} axisLine={false} tickLine={false} />
          <Tooltip
            cursor={{ fill: "var(--muted)", opacity: 0.6 }}
            content={({ active, payload }) =>
              active && payload?.[0] ? (
                <TooltipBox
                  title={`Minggu ${shortDate(payload[0].payload.week)}`}
                  lines={[`${payload[0].payload.count} lowongan baru`]}
                />
              ) : null
            }
          />
          <Bar
            dataKey="count"
            fill="var(--chart-1)"
            maxBarSize={24}
            radius={[4, 4, 0, 0]}
            isAnimationActive={false}
          />
        </BarChart>
      </ResponsiveContainer>
    </div>
  );
}

export const RUN_STATUS_COLOR: Record<string, string> = {
  success: "var(--status-good)",
  partial: "var(--status-warning)",
  failed: "var(--status-critical)",
  running: "var(--muted-foreground)",
};
const RUN_LABEL: Record<string, string> = {
  success: "Sukses",
  partial: "Sebagian",
  failed: "Gagal",
  running: "Berjalan",
};

export function RunColumns({ data }: { data: InsightData["runs"] }) {
  // Failed runs have 0 new jobs; give them a stub so the status stays visible.
  const rows = data.map((r) => ({ ...r, plotted: Math.max(r.jobsNew, 1) }));
  return (
    <div className="h-40">
      <ResponsiveContainer width="100%" height="100%">
        <BarChart
          data={rows}
          margin={{ top: 8, right: 8, bottom: 0, left: -16 }}
          barCategoryGap={2}
        >
          <CartesianGrid vertical={false} stroke={GRID} />
          <XAxis
            dataKey="startedAt"
            tickFormatter={shortDate}
            tick={AXIS}
            axisLine={false}
            tickLine={false}
            minTickGap={24}
          />
          <YAxis allowDecimals={false} tick={AXIS} axisLine={false} tickLine={false} />
          <Tooltip
            cursor={{ fill: "var(--muted)", opacity: 0.6 }}
            content={({ active, payload }) => {
              const r = payload?.[0]?.payload as (typeof rows)[number] | undefined;
              if (!active || !r) return null;
              return (
                <TooltipBox
                  title={new Intl.DateTimeFormat("id-ID", {
                    dateStyle: "medium",
                    timeStyle: "short",
                    timeZone: "Asia/Jakarta",
                  }).format(new Date(r.startedAt))}
                  lines={[
                    RUN_LABEL[r.status],
                    `${r.jobsNew} lowongan baru`,
                    r.durationSec != null ? `${Math.round(r.durationSec / 60)} menit` : "",
                  ].filter(Boolean)}
                />
              );
            }}
          />
          <Bar dataKey="plotted" maxBarSize={24} radius={[4, 4, 0, 0]} isAnimationActive={false}>
            {rows.map((r) => (
              <Cell key={r.startedAt} fill={RUN_STATUS_COLOR[r.status]} />
            ))}
          </Bar>
        </BarChart>
      </ResponsiveContainer>
    </div>
  );
}

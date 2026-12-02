"use client";
import { useState } from "react";

/**
 * Lightweight, dependency-free charts for the overview pages. Callers pass
 * pre-formatted display strings (server components cannot pass formatter
 * functions to client components). Every chart carries a visually hidden
 * table so the figures are never available through colour alone.
 */

import { CHART_COLORS } from "./colors";
import { T } from "../../i18n/t";


const compact = new Intl.NumberFormat("en", { notation: "compact", maximumFractionDigits: 1 });

function niceMax(value: number) {
  if (value <= 0) return 1;
  const raw = value / 4;
  const magnitude = 10 ** Math.floor(Math.log10(raw));
  const step = [1, 2, 2.5, 5, 10].map((multiple) => multiple * magnitude).find((candidate) => candidate >= raw) ?? raw;
  return step * 4;
}

export type DonutSegment = { label: string; value: number; color: string; display?: string };

/** SVG units per category slot; bars take GROUP_WIDTH of it, centred. */
const SLOT = 100;
const GROUP_WIDTH = 72;
const BAR_GAP = 12;

export type BarSeries ={ label: string; color: string; values: number[]; displays?: string[] };

export function BarChart({ categories, series, ariaLabel, height = 200, emptyMessage = "No data yet.", showValues = false }: {
  categories: string[];
  series: BarSeries[];
  ariaLabel: string;
  height?: number;
  emptyMessage?: string;
  /** Print a compact value above every non-zero bar. */
  showValues?: boolean;
}) {
  const [active, setActive] = useState<number | null>(null);
  const max = niceMax(Math.max(0, ...series.flatMap((item) => item.values.map((value) => Number(value) || 0))));
  const hasData = series.some((item) => item.values.some((value) => (Number(value) || 0) > 0));
  const ticks = [0, 0.25, 0.5, 0.75, 1].map((fraction) => fraction * max);
  const barWidth = (GROUP_WIDTH - BAR_GAP * (series.length - 1)) / Math.max(1, series.length);
  const barHeightFor = (value: number) => Math.max(3, (value / max) * height);
  const display = (item: BarSeries, index: number) => item.displays?.[index] ?? item.values[index]?.toLocaleString() ?? "0";
  return <div className="chart-bars">
    {series.length > 1 && <ul className="chart-legend chart-legend--inline" aria-hidden="true">
      {series.map((item) => <li key={item.label}><span className="chart-legend-label"><i style={{ background: item.color }} />{item.label}</span></li>)}
    </ul>}
    <div className="chart-bars-plot" style={{ height }} aria-hidden="true">
      <div className="chart-bars-axis">
        {ticks.slice().reverse().map((tick) => <span key={tick}>{compact.format(tick)}</span>)}
      </div>
      <div className="chart-bars-area">
        {ticks.map((tick) => <i className="chart-bars-gridline" key={tick} style={{ bottom: `${(tick / max) * 100}%` }} />)}
        {!hasData && <p className="chart-bars-empty"><T text={emptyMessage} /></p>}
        {/* Bars are drawn in SVG with explicit coordinates so they never depend on CSS layout. */}
        <svg className="chart-bars-svg" viewBox={`0 0 ${Math.max(1, categories.length) * SLOT} ${height}`} preserveAspectRatio="none">
          {categories.map((category, index) => series.map((item, seriesIndex) => {
            const value = Math.max(0, Number(item.values[index]) || 0);
            if (value <= 0) return null;
            const barHeight = barHeightFor(value);
            const x = index * SLOT + (SLOT - GROUP_WIDTH) / 2 + seriesIndex * (barWidth + BAR_GAP);
            return <rect key={`${category}-${index}-${item.label}`} x={x} y={height - barHeight} width={barWidth} height={barHeight} fill={item.color} opacity={active === null || active === index ? 1 : 0.55} />;
          }))}
        </svg>
        <div className="chart-bars-columns">
          {categories.map((category, index) => <div
            className={`chart-bars-column${active === index ? " is-active" : ""}`}
            key={`${category}-${index}`}
            onMouseEnter={() => setActive(index)}
            onMouseLeave={() => setActive(null)}
          >
            {showValues && series.map((item, seriesIndex) => {
              const value = Math.max(0, Number(item.values[index]) || 0);
              if (value <= 0) return null;
              const centre = ((SLOT - GROUP_WIDTH) / 2 + seriesIndex * (barWidth + BAR_GAP) + barWidth / 2) / SLOT * 100;
              return <span className="chart-bars-value" key={item.label} style={{ left: `${centre}%`, bottom: barHeightFor(value) + 3 }}>{compact.format(value)}</span>;
            })}
            {active === index && <div className={`chart-tooltip${index > categories.length / 2 ? " chart-tooltip--left" : ""}`}>
              <strong>{category}</strong>
              {series.map((item) => <span key={item.label}><i style={{ background: item.color }} />{item.label}<b>{display(item, index)}</b></span>)}
            </div>}
          </div>)}
        </div>
      </div>
    </div>
    <div className="chart-bars-labels" aria-hidden="true">
      {categories.map((category, index) => <span key={`${category}-${index}`} className={active === index ? "is-active" : undefined}>{category}</span>)}
    </div>
    <table className="visually-hidden">
      <caption>{ariaLabel}</caption>
      <thead><tr><th scope="col"><T text="Period" /></th>{series.map((item) => <th scope="col" key={item.label}>{item.label}</th>)}</tr></thead>
      <tbody>{categories.map((category, index) => <tr key={`${category}-${index}`}><th scope="row">{category}</th>{series.map((item) => <td key={item.label}>{display(item, index)}</td>)}</tr>)}</tbody>
    </table>
  </div>;
}

/* ---------- Compact visuals that sit inside existing summary tiles ---------- */

/** A thin part-of-whole bar with its percentage, for inside a metric tile. */
export function MiniMeter({ value, total, color = CHART_COLORS.blue, label }: { value: number; total: number; color?: string; label: string }) {
  const percent = total > 0 ? Math.min(100, Math.max(0, (value / total) * 100)) : 0;
  return <div className="chart-mini-meter" role="meter" aria-label={label} aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(percent)}>
    <span className="chart-mini-meter-track"><i style={{ width: `${percent}%`, background: color }} /></span>
    <b>{Math.round(percent)}%</b>
    <em>{label}</em>
  </div>;
}

/** A thin split bar with a compact legend, for inside a metric tile. */
export function MiniSplit({ segments, ariaLabel }: { segments: DonutSegment[]; ariaLabel: string }) {
  const total = segments.reduce((sum, segment) => sum + Math.max(0, segment.value), 0);
  return <div className="chart-mini-split" role="img" aria-label={`${ariaLabel}: ${segments.map((segment) => `${segment.label} ${segment.display ?? segment.value}`).join(", ")}`}>
    <span className="chart-mini-split-track">
      {total > 0 ? segments.filter((segment) => segment.value > 0).map((segment) => <i key={segment.label} title={`${segment.label}: ${segment.display ?? segment.value}`} style={{ flexGrow: segment.value, background: segment.color }} />) : <i style={{ flexGrow: 1, background: "var(--chart-track)" }} />}
    </span>
    <span className="chart-mini-split-legend" aria-hidden="true">
      {segments.map((segment) => <span key={segment.label}><i style={{ background: segment.color }} />{segment.label} <b>{segment.display ?? segment.value.toLocaleString()}</b></span>)}
    </span>
  </div>;
}

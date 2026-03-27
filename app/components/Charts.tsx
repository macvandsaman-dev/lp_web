"use client";

import React from "react";
import {
  ResponsiveContainer,
  ScatterChart,
  Scatter,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  Legend,
  LineChart,
  Line,
} from "recharts";

type AnyPoint = Record<string, any>;

function getAprEff(d: AnyPoint) {
  // API may return apr_eff_% (most common), or apr_eff, or apr_eff_pct
  const v =
    d?.["apr_eff_%"] ??
    d?.apr_eff ??
    d?.apr_eff_pct ??
    d?.["apr_eff"];
  const n = Number(v);
  return Number.isFinite(n) ? n : NaN;
}


function pct(x: any, digits = 1) {
  const n = Number(x);
  if (!isFinite(n)) return "—";
  return `${n.toFixed(digits)}%`;
}

function num(x: any, digits = 2) {
  const n = Number(x);
  if (!isFinite(n)) return "—";
  return n.toFixed(digits);
}

// ---------- Chart 1: Risk–Return Frontier ----------
export function EfficientFrontier({ points }: { points: AnyPoint[] }) {
  // x = tail loss magnitude (positive, easier to read)
  // y = expected net (%) for the week
  const data = (points || [])
    .map((d) => {
      const worst5 = Number(d.Worst_5pct); // usually < 1 as ratio, or already in ratio form?
      // In your API, Worst_5pct is ratio (e.g., 0.97xx) OR percentage? In screenshots it was around 0.96-0.99 ratio.
      // In your "scan" output, Worst_5pct is ~0.96 (ratio). Convert to weekly % vs 1.0:
      const worst5_pct = (worst5 - 1) * 100; // negative number
      const tail_loss = Math.max(0, -worst5_pct); // positive magnitude

      const eNet = Number(d.E_net);
      const eNet_pct = (eNet - 1) * 100;

      return {
        tail_loss,          // positive, e.g. 3.2
        eNet_pct,           // e.g. 0.8
        w_down: d.w_down,
        w_up: d.w_up,
        apr_eff: getAprEff(d),
        p_pos: Number(d.P_net_positive),
        rebs: Number(d.E_rebalances),
      };
    })
    .filter((r) => isFinite(r.tail_loss) && isFinite(r.eNet_pct));

  return (
    <div className="bg-white rounded-2xl shadow-sm border border-neutral-200 p-5">
      <div className="text-lg font-semibold">Risk–Return Frontier (Interactive)</div>
      <div className="text-sm text-neutral-600 mt-1">
        Each dot is a candidate range. <span className="font-semibold">Left = worse tail loss</span>.{" "}
        <span className="font-semibold">Up = higher expected net</span>.
      </div>

      <div className="h-[360px] mt-4">
        <ResponsiveContainer width="100%" height="100%">
          <ScatterChart margin={{ top: 10, right: 18, bottom: 30, left: 10 }}>
            <CartesianGrid strokeDasharray="3 3" strokeOpacity={0.25} />
            <XAxis
              type="number"
              dataKey="tail_loss"
              domain={["auto", "auto"]}
              tickFormatter={(v) => pct(v, 1)}
              tickCount={6}
              label={{
                value: "Worst 5% tail loss (higher is worse)",
                position: "bottom",
                offset: 12,
              }}
            />
            <YAxis
              type="number"
              dataKey="eNet_pct"
              domain={["auto", "auto"]}
              tickFormatter={(v) => pct(v, 1)}
              tickCount={6}
              label={{
                value: "Expected net (weekly, %)",
                angle: -90,
                position: "insideLeft",
              }}
            />
            <Tooltip
              formatter={(value: any, name: any) => {
                if (name === "tail_loss") return [pct(value, 2), "Tail loss (worst 5%)"];
                if (name === "eNet_pct") return [pct(value, 2), "Expected net (weekly)"];
                return [String(value), name];
              }}
              labelFormatter={() => ""}
              contentStyle={{ borderRadius: 12 }}
            />
            <Legend
              verticalAlign="top"
              height={28}
              formatter={() => "Candidate ranges"}
            />
            <Scatter
              name="Candidate ranges"
              data={data}
              fill="#111827"
              opacity={0.9}
            />
          </ScatterChart>
        </ResponsiveContainer>
      </div>

      <div className="text-xs text-neutral-500 mt-2">
        Notes: “Expected net” is the simulated weekly net outcome (fees − IL − costs) vs a 1.00 baseline. Tail loss uses the 5th percentile outcome.
      </div>
    </div>
  );
}

// ---------- Chart 2: Width vs Fee Intensity ----------
export function WidthVsAPR({ points }: { points: AnyPoint[] }) {
  // Use average width as a clearer range label
  const data = (points || [])
    .map((d) => {
      const wDown = Number(d.w_down);
      const wUp = Number(d.w_up);
      const avgWidth = ((wDown + wUp) / 2) * 100;

      const aprEff = getAprEff(d); // annualized %
      const eNet = Number(d.E_net);
      const eNet_pct = (eNet - 1) * 100; // weekly %

      return {
        width_pct: avgWidth,
        apr_eff: aprEff,       // annualized %
        eNet_pct: eNet_pct,    // weekly %
      };
    })
    .filter((r) => isFinite(r.width_pct) && isFinite(r.apr_eff) && isFinite(r.eNet_pct))
    .sort((a, b) => a.width_pct - b.width_pct);

  return (
    <div className="bg-white rounded-2xl shadow-sm border border-neutral-200 p-5">
      <div className="text-lg font-semibold">Range Width vs Fee Intensity</div>
      <div className="text-sm text-neutral-600 mt-1">
        Narrower ranges earn a bigger share of fees (higher effective APR), but tend to exit more often.
      </div>

      <div className="h-[360px] mt-4">
        <ResponsiveContainer width="100%" height="100%">
          <LineChart data={data} margin={{ top: 10, right: 28, bottom: 30, left: 10 }}>
            <CartesianGrid strokeDasharray="3 3" strokeOpacity={0.22} />

            <XAxis
              dataKey="width_pct"
              tickFormatter={(v) => pct(v, 0)}
              tickCount={7}
              label={{
                value: "Range width (mean of down/up, %)",
                position: "bottom",
                offset: 12,
              }}
            />

            {/* Left axis: Effective APR (annualized) */}
            <YAxis
              yAxisId="left"
              tickFormatter={(v) => pct(v, 0)}
              tickCount={6}
              label={{
                value: "Effective APR (annualized, %)",
                angle: -90,
                position: "insideLeft",
              }}
            />

            {/* Right axis: Expected net (weekly) */}
            <YAxis
              yAxisId="right"
              orientation="right"
              tickFormatter={(v) => pct(v, 2)}
              tickCount={6}
              label={{
                value: "Expected net (weekly, %)",
                angle: -90,
                position: "insideRight",
              }}
            />

            <Tooltip
              formatter={(value: any, name: any) => {
                if (name === "apr_eff") return [pct(value, 1), "Effective APR (annualized)"];
                if (name === "eNet_pct") return [pct(value, 2), "Expected net (weekly)"];
                return [String(value), name];
              }}
              labelFormatter={(label) => `Width: ${pct(label, 0)}`}
              contentStyle={{ borderRadius: 12 }}
            />

            <Legend
              verticalAlign="bottom"
              height={34}
              formatter={(value) => {
                if (value === "apr_eff") return "Effective APR (annualized)";
                if (value === "eNet_pct") return "Expected net (weekly)";
                return value;
              }}
            />

            {/* APR line: marker every few points -> less clutter */}
            <Line
              yAxisId="left"
              type="monotone"
              dataKey="apr_eff"
              name="apr_eff"
              strokeWidth={2}
              dot={{ r: 3 }}
              activeDot={{ r: 5 }}
            />

            {/* E_net line: no dots (cleaner) */}
            <Line
              yAxisId="right"
              type="monotone"
              dataKey="eNet_pct"
              name="eNet_pct"
              strokeWidth={2}
              dot={false}
            />
          </LineChart>
        </ResponsiveContainer>
      </div>

      <div className="text-xs text-neutral-500 mt-2">
        APR is annualized (from pool volume/liquidity + fee share). Expected net is the simulated weekly net result including exits/rebalances/costs.
      </div>
    </div>
  );
}

// ---------- Chart 3: Gate / Calibration ----------
export function GateBrierBars({ report }: { report: AnyPoint }) {
  const down = report?.touch_down || {};
  const up = report?.touch_up || {};

  const data = [
    {
      side: "Downside",
      model: Number(down.brier_model),
      baseline: Number(down.brier_baseline),
      event_rate: Number(down.event_rate) * 100,
    },
    {
      side: "Upside",
      model: Number(up.brier_model),
      baseline: Number(up.brier_baseline),
      event_rate: Number(up.event_rate) * 100,
    },
  ].filter((r) => isFinite(r.model) && isFinite(r.baseline));

  return (
    <div className="bg-white rounded-2xl shadow-sm border border-neutral-200 p-5">
      <div className="text-lg font-semibold">Calibration / Gate Check</div>
      <div className="text-sm text-neutral-600 mt-1">
        Lower Brier score is better. If the model can’t beat the baseline, the “Model Gate” switches it OFF.
      </div>

      <div className="mt-3 grid grid-cols-1 md:grid-cols-2 gap-3">
        {data.map((d) => {
          const better = d.model <= d.baseline;
          return (
            <div key={d.side} className="bg-neutral-50 rounded-xl p-4 border border-neutral-200">
              <div className="flex items-center justify-between">
                <div className="font-semibold">{d.side}</div>
                <div className={"text-sm font-semibold " + (better ? "text-green-600" : "text-neutral-700")}>
                  {better ? "Model beats baseline" : "Baseline wins"}
                </div>
              </div>

              <div className="mt-3 space-y-2 text-sm">
                <div className="flex justify-between">
                  <span className="text-neutral-600">Brier (model)</span>
                  <span className="font-mono">{num(d.model, 4)}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-neutral-600">Brier (baseline)</span>
                  <span className="font-mono">{num(d.baseline, 4)}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-neutral-600">Event rate</span>
                  <span className="font-mono">{pct(d.event_rate, 1)}</span>
                </div>
              </div>

              <div className="text-xs text-neutral-500 mt-3">
                Baseline = always predict the historical event rate.
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}

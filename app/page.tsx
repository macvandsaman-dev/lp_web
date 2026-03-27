"use client";

import { useState } from "react";
import { EfficientFrontier, WidthVsAPR, GateBrierBars } from "./components/Charts";
import { apiGet, HEAVY_API_TIMEOUT_MS } from "./lib/api";

const presets = [
  { name: "Aggressive", lambda: 0.01 },
  { name: "Balanced", lambda: 0.02 },
  { name: "Conservative", lambda: 0.05 },
];

function fmt(x: any) {
  if (x === null || x === undefined) return "-";
  const n = Number(x);
  if (!isFinite(n)) return "-";
  return n.toLocaleString(undefined, { maximumFractionDigits: 2 });
}

function fmtPct(x: any) {
  if (x === null || x === undefined) return "-";
  const n = Number(x);
  if (!isFinite(n)) return "-";
  return ((n - 1) * 100).toFixed(2) + "%";
}

/** Probability or score in [0, 1] shown as percent */
function fmt01(x: any) {
  if (x === null || x === undefined) return "-";
  const n = Number(x);
  if (!isFinite(n)) return "-";
  return (n * 100).toFixed(1) + "%";
}

function Card({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <div className="bg-white rounded-2xl shadow-sm border border-neutral-200 p-4">
      <div className="text-sm font-semibold text-neutral-900">{title}</div>
      <div className="mt-3">{children}</div>
    </div>
  );
}

function KPI({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex items-center justify-between py-1">
      <div className="text-sm text-neutral-600">{label}</div>
      <div className="text-sm font-semibold text-neutral-900">{value}</div>
    </div>
  );
}

function Field({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <label className="block">
      <div className="text-xs text-neutral-600 mb-1">{label}</div>
      {children}
    </label>
  );
}

export default function Home() {
  const [H, setH] = useState(7);
  const [riskBudget, setRiskBudget] = useState(0.25);
  const [alpha, setAlpha] = useState(0.5);
  const [lambdaRisk, setLambdaRisk] = useState(0.02);
  const [nPaths, setNPaths] = useState(800);

  const [loading, setLoading] = useState(false);
  const [data, setData] = useState<any>(null);
  const [err, setErr] = useState<string>("");
  const [scanData, setScanData] = useState<any>(null);
  const [calReport, setCalReport] = useState<any>(null);
  /** Gate from dedicated /gate call (when /recommend uses baseline, debug.gate is null) */
  const [gateOverride, setGateOverride] = useState<any>(null);
  const [loadingGateCal, setLoadingGateCal] = useState(false);
  const [loadingScan, setLoadingScan] = useState(false);
  const [errHeavy, setErrHeavy] = useState<string>("");


  async function run() {
    setLoading(true);
    setErr("");
    try {
      const q = new URLSearchParams({
        objective: "E_net_hybrid",
        prob_mode: "auto",
        H: String(H),
        alpha: String(alpha),
        risk_budget: String(riskBudget),
        lambda_risk: String(lambdaRisk),
        N_paths: String(nPaths),
      });
      const j = await apiGet(`/recommend?${q.toString()}`);
      setData(j);
      setGateOverride(null);
      setCalReport(null);
      setScanData(null);
      setErrHeavy("");
    } catch (e: any) {
      setErr(e?.message || "Unknown error");
      setData(null);
    } finally {
      setLoading(false);
    }
  }

  /** Gate + Brier calibration (sequential; long timeout). Does not run automatically. */
  async function loadGateAndCalibration() {
    setLoadingGateCal(true);
    setErrHeavy("");
    try {
      const gq = new URLSearchParams({
        H: String(H),
        alpha: String(alpha),
        risk_budget: String(riskBudget),
        objective: "E_net_hybrid",
      });
      const gate = await apiGet(`/gate?${gq.toString()}`, { timeoutMs: HEAVY_API_TIMEOUT_MS });
      setGateOverride(gate);

      const cq = new URLSearchParams({
        weeks: "26",
        H: String(H),
        alpha: String(alpha),
        risk_budget: String(riskBudget),
        objective: "E_net_hybrid",
        N_paths: "800",
      });
      const cal = await apiGet(`/calibration?${cq.toString()}`, { timeoutMs: HEAVY_API_TIMEOUT_MS });
      setCalReport(cal);
    } catch (e: any) {
      setErrHeavy(e?.message || "Failed to load gate/calibration");
    } finally {
      setLoadingGateCal(false);
    }
  }

  async function loadScanCharts() {
    setLoadingScan(true);
    setErrHeavy("");
    try {
      const sq = new URLSearchParams({
        H: String(H),
        alpha: String(alpha),
        risk_budget: String(riskBudget),
        objective: "E_net_hybrid",
        lambda_risk: String(lambdaRisk),
        capital_usd: "10000",
        rebal_cost_usd: "0.5",
        N_paths: "800",
        prob_mode: "auto",
        top_k: "10",
      });
      const scan = await apiGet(`/scan?${sq.toString()}`, { timeoutMs: HEAVY_API_TIMEOUT_MS });
      setScanData(scan);
    } catch (e: any) {
      setErrHeavy(e?.message || "Failed to load scan");
    } finally {
      setLoadingScan(false);
    }
  }

  const spot = data?.debug?.spot_price;
  const wDown = data?.recommended_range?.w_down;
  const wUp = data?.recommended_range?.w_up;

  const pLow = spot && wDown ? spot * (1 - wDown) : null;
  const pHigh = spot && wUp ? spot * (1 + wUp) : null;

  const gate = data?.debug?.gate ?? gateOverride;
  const okDown = gate?.ok_down;
  const okUp = gate?.ok_up;
  const probMode = data?.prob_mode as string | undefined;
  const gateCached = gate?.cached === true;

  return (
    <main className="min-h-screen p-6 bg-neutral-50 text-neutral-900">
      <div className="max-w-5xl mx-auto space-y-6">
        <header className="flex items-start justify-between gap-4">
          <div>
            <h1 className="text-2xl font-semibold">LP Range Recommender</h1>
            <p className="text-sm text-neutral-600">
              ETH/USDC • 7-day engine • Hybrid objective (fees + IL + costs)
            </p>
          </div>

          <button
            onClick={run}
            disabled={loading}
            className="px-4 py-2 rounded-xl bg-black text-white disabled:opacity-50"
          >
            {loading ? "Running..." : "Run Engine"}
          </button>
        </header>

        {/* Trust section */}
        <section className="bg-white rounded-2xl shadow-sm border border-neutral-200 p-5 space-y-3">
          <h2 className="text-lg font-semibold">A no-BS range recommendation engine</h2>

          <p className="text-sm text-neutral-700">
            We don’t guess one future. We test thousands of possible 7-day price paths, score real LP outcomes (fees,
            impermanent loss, rebalances), and recommend a range that matches your risk settings.
          </p>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            <div className="bg-neutral-50 rounded-xl p-3">
              <div className="text-sm font-semibold">What you get</div>
              <ul className="list-disc pl-5 text-sm text-neutral-700 mt-1 space-y-1">
                <li><span className="font-semibold">Recommended Range</span> (can be asymmetric)</li>
                <li><span className="font-semibold">E_net</span> (expected net outcome)</li>
                <li><span className="font-semibold">P_net_positive</span> (chance of a positive week)</li>
                <li><span className="font-semibold">Worst 5%</span> (bad-week estimate)</li>
                <li><span className="font-semibold">E_rebalances</span> (expected rebalances)</li>
              </ul>
            </div>

            <div className="bg-neutral-50 rounded-xl p-3">
              <div className="text-sm font-semibold">Why you can trust it</div>
              <ul className="list-disc pl-5 text-sm text-neutral-700 mt-1 space-y-1">
                <li>We show the trade-offs (fees vs exits vs rebalances), not hype.</li>
                <li>
                  <span className="font-semibold">Model Gate:</span> if a probability model can’t beat a baseline on
                  backtests, we don’t use it. Click <strong>Load gate &amp; Brier</strong> below to refresh this (not run
                  automatically — it’s CPU-heavy).
                </li>
                <li>It’s a decision tool, not a promise. Markets can surprise any model.</li>
              </ul>
            </div>
          </div>
        </section>


        <section className="bg-white rounded-2xl shadow-sm border border-neutral-200 p-4 space-y-4">
          <div className="flex flex-wrap gap-2">
            {presets.map((p) => (
              <button
                key={p.name}
                onClick={() => setLambdaRisk(p.lambda)}
                className={
                  "px-3 py-1.5 rounded-xl border text-sm " +
                  (lambdaRisk === p.lambda
                    ? "bg-black text-white border-black"
                    : "bg-white border-neutral-300")
                }
              >
                {p.name} (λ={p.lambda})
              </button>
            ))}
          </div>

          <div className="grid grid-cols-1 md:grid-cols-4 gap-3">
            <Field label="Horizon (days)">
              <input
                type="number"
                value={H}
                min={2}
                max={30}
                onChange={(e) => setH(Number(e.target.value))}
                className="w-full border rounded-xl px-3 py-2 rounded-xl"
              />
            </Field>

            <Field label="Risk budget (per side)">
              <input
                type="number"
                value={riskBudget}
                step={0.01}
                min={0.01}
                max={0.99}
                onChange={(e) => setRiskBudget(Number(e.target.value))}
                className="w-full border rounded-xl px-3 py-2 rounded-xl"
              />
            </Field>

            <Field label="Alpha (fee boost)">
              <input
                type="number"
                value={alpha}
                step={0.1}
                min={0}
                max={2}
                onChange={(e) => setAlpha(Number(e.target.value))}
                className="w-full border rounded-xl px-3 py-2 rounded-xl"
              />
            </Field>

            <Field label="Paths (speed/quality)">
              <input
                type="number"
                value={nPaths}
                step={100}
                min={500}
                max={20000}
                onChange={(e) => setNPaths(Number(e.target.value))}
                className="w-full border rounded-xl px-3 py-2 rounded-xl"
              />
            </Field>
          </div>
        </section>

        {err && (
          <div className="bg-red-50 border border-red-200 text-red-800 rounded-2xl p-4">
            {err}
          </div>
        )}

        {data && (
          <>
          <section className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-4 gap-4">
            <Card title="Recommended Range">
              <div className="text-sm text-neutral-600">Spot</div>
              <div className="text-xl font-semibold">{fmt(spot)}</div>

              <div className="mt-3 grid grid-cols-2 gap-3">
                <div className="bg-neutral-50 rounded-xl p-3">
                  <div className="text-xs text-neutral-600">Down</div>
                  <div className="text-lg font-semibold">{Math.round(wDown * 100)}%</div>
                  <div className="text-xs text-neutral-600">≈ {fmt(pLow)}</div>
                </div>
                <div className="bg-neutral-50 rounded-xl p-3">
                  <div className="text-xs text-neutral-600">Up</div>
                  <div className="text-lg font-semibold">{Math.round(wUp * 100)}%</div>
                  <div className="text-xs text-neutral-600">≈ {fmt(pHigh)}</div>
                </div>
              </div>
            </Card>

            <Card title="Performance (Sim)">
              <KPI label="E_net" value={fmtPct(data.lp_metrics?.E_net)} />
              <KPI label="Hybrid score" value={fmtPct(data.lp_metrics?.hybrid_score)} />
              <KPI label="P(net positive)" value={(Number(data.lp_metrics?.P_net_positive) * 100).toFixed(1) + "%"} />
              <KPI label="Worst 5%" value={fmtPct(data.lp_metrics?.Worst_5pct)} />
              <KPI label="Median" value={fmtPct(data.lp_metrics?.Median_net)} />
              <KPI label="E[rebalances/week]" value={fmt(data.lp_metrics?.E_rebalances)} />
            </Card>

            <Card title="Barrier model (API)">
              {data.predicted_barrier_probs && (
                <>
                  <KPI label="P(touch down)" value={fmt01(data.predicted_barrier_probs.p_touch_down)} />
                  <KPI label="P(touch up)" value={fmt01(data.predicted_barrier_probs.p_touch_up)} />
                  <KPI label="risk_touch down" value={fmt01(data.predicted_barrier_probs.risk_touch_down)} />
                  <KPI label="risk_touch up" value={fmt01(data.predicted_barrier_probs.risk_touch_up)} />
                  {data.predicted_barrier_probs.risk_note && (
                    <p className="text-xs text-neutral-500 mt-2 leading-snug">{data.predicted_barrier_probs.risk_note}</p>
                  )}
                </>
              )}
              {data.debug?.barrier_settings && (
                <div className="mt-3 pt-3 border-t border-neutral-100 text-xs text-neutral-600 space-y-1">
                  <div>
                    <span className="text-neutral-500">label_mode:</span>{" "}
                    <code className="bg-neutral-100 px-1 rounded">{String(data.debug.barrier_settings.label_mode)}</code>
                  </div>
                  <div>
                    <span className="text-neutral-500">prob_shrink_to_baseline:</span>{" "}
                    <code className="bg-neutral-100 px-1 rounded">
                      {String(data.debug.barrier_settings.prob_shrink_to_baseline)}
                    </code>
                  </div>
                </div>
              )}
              {data.debug?.hybrid_penalty && (
                <div className="mt-2 text-xs text-neutral-600">
                  <span className="text-neutral-500">Hybrid penalty uses complement risk:</span>{" "}
                  <strong>{data.debug.hybrid_penalty.uses_complement_risk_for_lambda ? "yes" : "no"}</strong>
                </div>
              )}
            </Card>

            <Card title="Model Gate (No-BS)">
              {probMode && (
                <div className="text-xs text-neutral-600 mb-2">
                  Effective <code className="bg-neutral-100 px-1 rounded">prob_mode</code>:{" "}
                  <strong>{probMode}</strong>
                  {probMode === "baseline" && (
                    <span className="block mt-1 text-amber-800">
                      API maps <code>auto</code> → <code>baseline</code> for stability. Gate from{" "}
                      <code>/recommend</code> may be empty — use &quot;Load gate &amp; Brier&quot;.
                    </span>
                  )}
                </div>
              )}
              <div className="text-sm text-neutral-600">Downside model</div>
              <div className={"text-lg font-semibold " + (okDown ? "text-green-600" : "text-neutral-700")}>
                {okDown != null ? okDown ? "ON" : "OFF" : "—"}
              </div>
              <div className="mt-2 text-sm text-neutral-600">Upside model</div>
              <div className={"text-lg font-semibold " + (okUp ? "text-green-600" : "text-neutral-700")}>
                {okUp != null ? okUp ? "ON" : "OFF" : "—"}
              </div>
              {gateCached && (
                <div className="mt-2 text-xs text-neutral-500">Gate response was cached (server-side).</div>
              )}

              <div className="mt-4 space-y-2">
                <button
                  type="button"
                  onClick={loadGateAndCalibration}
                  disabled={loadingGateCal}
                  className="w-full px-3 py-2 rounded-xl border border-neutral-300 text-sm font-medium hover:bg-neutral-50 disabled:opacity-50"
                >
                  {loadingGateCal ? "Loading gate & Brier…" : "Load gate & Brier (slow)"}
                </button>
                <button
                  type="button"
                  onClick={loadScanCharts}
                  disabled={loadingScan}
                  className="w-full px-3 py-2 rounded-xl border border-neutral-300 text-sm font-medium hover:bg-neutral-50 disabled:opacity-50"
                >
                  {loadingScan ? "Loading scan…" : "Load scan charts (slow)"}
                </button>
              </div>

              <div className="mt-4 text-xs text-neutral-500">
                Gate compares model vs baseline using Brier score on a fixed barrier over recent weeks. First load can
                take 1–2 minutes on small hosts.
              </div>
            </Card>
          </section>

          {errHeavy && (
            <div className="bg-amber-50 border border-amber-200 text-amber-900 rounded-2xl p-4 text-sm">{errHeavy}</div>
          )}

          {/* Academic charts */}
          {scanData?.top && (
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-4 mt-4">
              <EfficientFrontier points={scanData.top} />
              <WidthVsAPR points={scanData.top} />
            </div>
          )}

          {calReport && (
            <div className="mt-4">
              <GateBrierBars report={calReport} />
            </div>
          )}

          </>
        )}
      </div>
    </main>
  );
}

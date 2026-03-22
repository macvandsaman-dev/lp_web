# LP Range Recommender — Project review & weaknesses

_Last updated: 2026-03 — high-level engineering / product view._

## Architecture (short)

| Layer | Role |
|-------|------|
| **lp_web** | Next.js UI → calls `NEXT_PUBLIC_API_BASE` (FastAPI on Render). |
| **lp-api** | FastAPI: ETH price history → features → ML barrier probs → Monte Carlo LP sim → recommendation JSON. |
| **Render** | Hosts API; cold start / CPU limits affect latency. |

## Strengths

- Clear separation: UI vs compute API.
- Honest simulation framing (paths, fees, rebalances) vs single-point price prediction.
- Defensive API choices: timeouts, optional baseline mode, lazy imports for deploy, complement risk scores when eval shows inverted ranking.
- Walk-forward evaluation script (`evaluate_model.py`) for barrier models.

## Weaknesses & risks (priority)

### High

1. **Barrier labels use daily close only** — Real LP ranges are touched on **intraday** highs/lows; model **underestimates** touch risk vs production.
2. **ML OOS metrics** (Brier vs baseline, AUC &lt; 0.5 on small samples) — Barrier model is **weak** on published eval; treat `p` as **rough** or use **baseline** in production until metrics improve.
3. **Single-threaded CPU** on small Render instances — `/recommend` + concurrent `/scan`/`/calibration` can **starve** each other; UI now loads heavy endpoints **on demand** only.

### Medium

4. **`prob_mode=auto` → `baseline`** on public API — Stability tradeoff; **gate** is not computed inside that `/recommend` path; use **`GET /gate`** or **`prob_mode=model`** when testing.
5. **CORS** — Defaults to localhost; production frontends must set **`CORS_ALLOW_ORIGINS`** on the API (comma-separated), e.g. `https://your-app.vercel.app`.
6. **Hybrid score** depends on **risk / complement** semantics — If calibration drifts, ranking can shift; monitor with offline metrics.
7. **No auth / rate limits** on public API — Abuse or scraping could spike cost; add API keys or edge rate limits if exposed broadly.

### Lower

8. **Pool APR from 24h volume** — Rough; not a full AMM fee model.
9. **Block bootstrap** for paths — Simplified dependence structure vs full GARCH/regime models.
10. **Frontend state** — Gate/calibration loaded manually; no persistence across sessions.

## Suggested roadmap

- Short term: keep **heavy calls on demand**; set **CORS** for prod; monitor **`/health`** and p95 latency.
- Medium: **intraday** or **wider effective barriers** for labels; **shrink** ML toward baseline when `n` is small.
- Long: **job queue** for heavy endpoints; **authenticated** tier with higher `N_paths` caps.

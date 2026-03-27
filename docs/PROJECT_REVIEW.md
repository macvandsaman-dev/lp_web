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

## Weaknesses & mitigations (updated)

### Addressed in code (lp-api)

| Issue | Mitigation |
|-------|------------|
| Close-only barriers | Default **`BARRIER_LABEL_MODE=ohlc`**: labels & realized touches use daily **Low/High** where available. |
| Weak calibrated `p` | **`PROB_SHRINK_TO_BASELINE`** (default 0.35) blends model output with training prevalence. |
| No rate limiting | In-memory **per-IP** limit on heavy routes (`RATE_LIMIT_*` env). Disable with `RATE_LIMIT_ENABLED=0`. |
| CORS for prod | **`CORS_ALLOW_ORIGINS`** (comma-separated). |

### Remaining risks

1. **ML still limited** — Features + HGB are not magic; run `evaluate_model.py` periodically; AUC can stay &lt; 0.5 on small OOS.
2. **Daily bars** — OHLC is better than Close-only, but still not tick-level liquidity.
3. **`prob_mode=auto` → `baseline`** on public `/recommend` — Intentional for stability; use **`GET /gate`** or **`prob_mode=model`** for tests.
4. **Monte Carlo** — Block bootstrap is simplified vs regime-switching vol.
5. **Pool APR** — Still estimated from 24h volume, not on-chain fees only.

## Suggested roadmap

- Short term: set **CORS** + optional **rate limits** on Render; monitor 429s.
- Medium: improve **features** and model; optional **API key** tier for higher `N_paths`.
- Long: **async jobs** for `/scan` / large backtests.

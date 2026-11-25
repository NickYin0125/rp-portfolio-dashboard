# 07 — Decision Matrix

Scores run from 1 (poor) to 5 (strong), against the **deployed 5.15.6** instance. Untested items are marked **Unknown** rather than given a neutral score. Confidence is **H** (E2 observed), **M** (E1 source/docs) or **L** (inference).

## Gate: security and authorization (must pass before scoring counts)

| Option | Gate | Evidence | Confidence |
|---|---|---|---|
| **A-full** (PF4J backend + plugin UI) | **FAIL (unproven, structural)** | Plugin commands get `projectId/projectName` + params only, with **no caller identity** (EV39). Cross-project reads would go through in-process DAO access that bypasses API permission checks (EV26). The only non-project page (`adminPage`) is ADMIN_ACCESS, so exposing it to managers would require privilege escalation (EV10) | M |
| **B** (BFF, delegated viewer token, same-origin) | **PASS by design** | RP enforces membership on every launch read with the viewer's own token (EV26). Viewer scope comes from `GET /api/users` (EV13). No browser-held admin token and no collector credential in the MVP. The filter runs before aggregation (05 §7 logic) | M (E1+E2 shape) — **E4 live non-admin test pending (G1)** |
| **B2 collector add-on** | Conditional | No read-only RP credential exists (EV28, EV29), so it needs a scoped account, Secret, GET-only egress and approval | M |
| **Hybrid thin entry** (REMOTE `projectPages`) | PASS (UI only) | Holds no data or credentials; renders same-origin BFF output, subject to the same gate as B | L–M (EV31; schema unverified) |

## Weighted scores

| Criterion (weight) | A score | B score | Hybrid entry UI* | Evidence | Key risk | Conf. | Open question |
|---|---:|---:|---:|---|---|---|---|
| Local version + extension compatibility (20%) | **2** | **4** | Unknown (3?) | A: no 5.15-matched template (Java 25 / 6.0-line pin, older 5.12); React 18.2 vs 18.3 MF. B: uses only GETs observed live; same-origin ingress path feasible (EV06, EV16–EV19, EV32, EV33) | A: build drift; B: `localStorage.token` adapter | A M · B H | REMOTE manifest schema at 5.15.x (PoC-A1) |
| Manager UX / discoverability (20%) | **3** | **3** | **4** if it works | A: native sidebar but only inside one project; no org page (EV10, EV11). B: separate path, verified deep link (EV24) | B: two navigation surfaces | M | Does the REMOTE page render for non-admins (PoC-A2)? |
| Implementation effort / MVP speed (15%) | **2** | **3** | 4 (small) | A: Java plugin + MF UI + admin upload per change. B: one service + static UI + one ingress rule; rules engine already prototyped (`tools/latest_rules.py`) | A: plugin dev loop requires admin | M | Team's preferred BFF stack |
| Maintainability / upgrade resilience (15%) | **2** | **4** | 3 | 26.1 moves routes to `/organizations/:org/projects/:project/…`, adds orgs and roles, and rebases the template on Java 25 (EV11, EV32). B is coupled only to REST + link format + token key | B: link builder must track 26.1 | M | Upgrade timeline to 26.1 |
| Scalability / query performance (10%) | **2** | **4** | n/a | A runs inside the ingest JVM. B: 115 ms targeted query, 2.8 s full scan, per-project breaker (EV16, EV36) | B: viewer fan-out (cache mitigates) | H | Real project/stream count |
| Deployment / operational footprint (10%) | **4** | **2** | 3 | A: no new service. B: +1 Deployment / Service / Ingress / NetworkPolicy | B: one more thing to run | M | Who operates it |
| Extensibility (10%) | **2** | **4** | n/a | B can add trends, exports and acks with its own store (Phase 2). A is limited by plugin contract and DB access | — | M | Persistent store approval |
| **Weighted total** | **2.40** | **3.45** | — | | | | |

\* The hybrid entry is scored separately, as the brief requires. Aggregation in the hybrid **is** Option B; only the entry UI differs.

## Reading the matrix

* **A-full is rejected at the gate.** Its lower score is secondary. The hard criterion in brief §8 applies.
* **B wins on evidence strength as well as score.** Every data path it needs was exercised live (E2), except non-admin permission behaviour.
* The **hybrid entry** looks attractive for UX, but three of its key facts are unverified (schema, non-admin rendering, MF sharing). It must not be committed to before PoC-A1–A3.
* Critical unknown remaining for B: **G1, live non-admin visibility**. This blocks production, not the PoC.

# Test Report — PipelineMind AI

## 1. Automated Backend Tests (`pytest`)

**Command executed:** `backend\.venv\Scripts\python.exe -m pytest backend\tests -v`  
**Result:** **9 passed, 0 failed** (3.80s)

| Test Name | Scope | Status | Notes |
|---|---|---|---|
| `test_health_endpoint` | `/api/health` DB, Hindsight, LLM, Band status | PASSED | Verified with stateful Hindsight SDK double |
| `test_log_upload_and_invalid_file_handling` | Multipart `.log` upload, log parsing, `.exe`/empty rejection | PASSED | Validates extension & size limits |
| `test_unknown_incident_and_classification_boundaries` | 404 handling, `UNKNOWN` classification, secret redaction, prompt injection detection | PASSED | Ensures untrusted logs cannot leak keys or override prompts |
| `test_log_parser_extracts_fields` | Pipeline name, task name, timestamp, HTTP 429 parsing | PASSED | Regex verified against realistic logs |
| `test_hindsight_unavailable_error_handling` | Real `HindsightMemoryAdapter` against closed port | PASSED | Confirms `memory_retained=False`, 502 on retain, `FAILED` logged, DB data preserved |
| `test_simulator_scenarios_and_human_approval_gate` | Scenarios 2 & 3, 403 rejection when `human_approved=false` | PASSED | Verifies NFR-08 human approval gate |
| `test_band_collaboration_workflow` | `/api/band/status`, `/api/band/message` incident + correction retention | PASSED | Verifies `band-sdk` installed and local Band bridge -> Hindsight retention |
| `test_critical_two_incident_demo_and_restart_persistence` | Full Phase 8 Two-Incident Demo across simulated backend restart + Memory OFF vs ON | PASSED | Uses stateful `StatefulHindsightTestClient` double matching `hindsight-client==1.3.2` |
| `test_changed_condition_knowledge_evolution` | Scenario 4 API v2 contract break detection + `CORRECTION` feedback preserving original rec | PASSED | Verifies FR-13 & BR-08 |

---

## 2. Automated Frontend Tests & Build (`vitest`, `tsc`, `vite`, `oxlint`)

**Commands executed in `frontend/`:**
- `npm test` (`vitest run`): **3 passed, 0 failed** (1 test file)
- `npm run build` (`tsc -b && vite build`): **PASSED** (0 TypeScript or bundle errors)
- `npm run lint` (`oxlint`): **PASSED** (0 errors, 11 non-blocking React hook warnings)

| Test Name | Scope | Status |
|---|---|---|
| `loads Dashboard with real metrics and shows error state on failure` | Real backend state rendering + error alert recovery | PASSED |
| `supports log upload, incident analysis rendering, and feedback submission` | Multipart upload UI, Hindsight evidence display, prior failed attempts, feedback submission | PASSED |
| `updates and displays Incident History` | Incident History table rendering & navigation | PASSED |

---

## 3. Live FastAPI Server Smoke Test

**Verified on `http://127.0.0.1:8011` (`uvicorn app.main:app`):**
- `GET /api/health` -> `200 OK` (`database.available=true`, `hindsight.available=false` honestly reported because no Hindsight server was running on port 8888, `llm.configured=false`, `band.sdk_installed=true`)
- `GET /api/dashboard` -> `200 OK` (5 simulated pipelines seeded cleanly)
- `GET /api/scenarios` -> `200 OK` (5 scenarios returned)

---

## 4. Known Limitations & External Dependencies Not Running in Local Environment

1. **Live Hindsight Server (`HINDSIGHT_BASE_URL`):** Docker is not installed on this machine and no Hindsight server or Hindsight Cloud API key was supplied in `.env`. Therefore, automated E2E memory tests verified the `HindsightMemoryAdapter` contract using a stateful `hindsight-client==1.3.2` test double (`StatefulHindsightTestClient`), while `test_hindsight_unavailable_error_handling` and the live server smoke test verified real `HindsightMemoryAdapter` error handling when Hindsight is unreachable. Running `scripts/run_two_incident_demo.py` against a live Hindsight instance is required once `HINDSIGHT_BASE_URL` / `HINDSIGHT_API_KEY` are configured.
2. **External LLM API Keys (`OPENAI_API_KEY` / `GEMINI_API_KEY`):** No LLM API keys are configured in `.env`. The `LLMAdapter` implements real OpenAI, Gemini, and Ollama integrations and falls back to the clearly labeled deterministic evidence-based heuristic engine (`analysis_source="heuristic"` / `"heuristic+hindsight"`) when keys are absent.
3. **Band AI Desktop Credentials (`BAND_AGENT_ID` / `BAND_API_KEY`):** `band-sdk==9.3.1` is installed and `backend/run_band_agent.py` implements `PipelineMindBandAdapter(SimpleAdapter)`, while the UI/API local bridge verifies the end-to-end Band message -> backend -> Hindsight workflow. Connecting to a live Band Desktop room requires registering an agent in Band and populating `BAND_ENABLED=true`, `BAND_AGENT_ID`, and `BAND_API_KEY` in `.env`.

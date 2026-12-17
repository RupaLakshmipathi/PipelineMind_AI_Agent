# System Architecture — PipelineMind AI

## 1. High-Level Architecture

```text
  Data Engineer (Browser UI)              Data Engineer (Band Desktop Room)
             |                                           |
             v                                           v
   React + Vite Frontend                     Band AI Runner (band-sdk)
             |                                           |
             +-------------------+-----------------------+
                                 |
                                 v
                     FastAPI Backend (/api/*)
                                 |
       +-------------------------+-------------------------+
       |                         |                         |
       v                         v                         v
 Incident & Simulation     Troubleshooting            Band Adapter
   Services + Parser            Agent             (band_adapter.py)
       |                     /         \
       v                    v           v
 Relational DB        LLM Adapter     Hindsight Memory Adapter
(SQLite/Postgres)  (OpenAI/Gemini/    (hindsight-client 1.3.2)
                    Ollama/Fallback)         |
                                             v
                                      Hindsight Server
                                 (retain / recall / reflect)
```

---

## 2. Component Responsibilities

| Component | Module | Responsibility |
|---|---|---|
| **API Layer** | `backend/app/api/routes.py` | Validates requests & uploads, routes incident lifecycle, evaluation, simulation, Band bridge, and health checks. |
| **Security & Logging** | `backend/app/core/security.py`, `logging.py` | Enforces file extension/size limits, redacts secrets in logs & untrusted inputs, detects prompt-injection attempts. |
| **Database Layer** | `backend/app/db/database.py`, `models.py` | Authoritative relational store for incidents, attempts, resolutions, recommendations, feedback, retention logs, evaluations, and simulated pipelines. |
| **Log Parser & Classifier** | `backend/app/services/log_parser.py`, `classifier.py` | Extracts pipeline/task/error/timestamp/column/HTTP metadata and classifies into the 8 SRS failure categories (`UNKNOWN` when insufficient). |
| **Hindsight Adapter** | `backend/app/memory/hindsight_adapter.py` | Wraps `hindsight_client.Hindsight` (`create_bank`, `retain`, `recall`, `reflect`, `list_memories`, `get_version`). Reports explicit errors when Hindsight is unreachable—never fakes retention or recall. |
| **LLM Adapter** | `backend/app/agent/llm_adapter.py` | Provider-agnostic JSON analysis for OpenAI, Gemini, or Ollama. Wraps untrusted logs in `<UNTRUSTED_DATA>` delimiters. |
| **Troubleshooting Agent** | `backend/app/agent/troubleshooting_agent.py` | Orchestrates parsing, classification, Hindsight recall/reflection (when Memory ON), failed-attempt extraction, changed-condition detection, and structured recommendation generation. |
| **Simulator Engine** | `backend/app/simulator/scenarios.py`, `engine.py` | Reproducible ETL/ELT pipelines (`[SIMULATED]`) with deterministic failure scenarios and human-approval-gated actions. |
| **Band Adapter** | `backend/app/integrations/band_adapter.py`, `backend/run_band_agent.py` | Connects to Band Desktop rooms via `band-sdk` (`SimpleAdapter`) and routes questions/corrections to FastAPI + Hindsight. |
| **Frontend SPA** | `frontend/src/*` | React + TypeScript UI for Dashboard, Simulated Pipelines, Incident Submission/Upload, Incident Workspace, Memory OFF/ON Comparison, Memory Insights, Band Collaboration, and Settings. |

---

## 3. Data Flow & Hindsight Memory Lifecycle

1. **Incident Ingestion:** Engineer submits text, uploads a log file, triggers a simulated scenario, or reports an error in a Band room. Logs are sanitized and parsed, and an `Incident` row is persisted in SQL.
2. **Investigation (`Memory OFF` vs `Memory ON`):**
   - When `memory_mode == "OFF"`, `TroubleshootingAgent` skips Hindsight entirely and reasons only over current logs.
   - When `memory_mode == "ON"`, `HindsightMemoryAdapter.recall_relevant_experiences()` queries Hindsight `recall()` (and `reflect()` when matches exist). Retrieved incidents, prior failed attempts, and prior verified fixes are extracted and checked for changed conditions before generating the recommendation.
3. **Attempt, Feedback & Resolution Retention:**
   - Every recorded troubleshooting attempt (`FAILED` or `SUCCESS`), engineer feedback (`ACCEPT`, `REJECT`, `CORRECTION`), and verified resolution is persisted in SQL and retained in Hindsight via `retain()` with structured metadata (`incident_id`, `pipeline_id`, `failure_category`, `failed_attempts_json`, `successful_fixes_json`), tags, and an idempotent `document_id`.
   - Every retention attempt is logged in `memory_retention_logs` with exact `RETAINED` or `FAILED` status.
4. **Persistence Across Restarts:** Structured records live in SQLite/PostgreSQL and contextual experiences live in the external Hindsight bank, so restarting the backend or frontend preserves all learned experiences.

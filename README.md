# PipelineMind AI

**Remember what broke. Learn what fixed it. Stop debugging the same problem twice.**

PipelineMind AI is a self-learning ETL/ELT data pipeline incident troubleshooting assistant powered by **FastAPI**, **React**, **Hindsight** persistent memory, configurable **LLMs** (OpenAI / Gemini / Ollama), and **Band AI Desktop & SDK** collaboration.

Unlike conventional stateless chatbots, PipelineMind preserves the full troubleshooting journey—not only what resolved an incident, but also what diagnostic steps were attempted, **which attempts failed**, under what conditions a fix worked, and when upstream changes invalidate an earlier lesson.

---

## Problem Statement

When ETL/ELT pipelines fail (due to renamed source columns, missing upstream partitions, API rate limits, database outages, or contract changes), engineering teams often lose the context of how an incident was debugged:

- Engineers repeat failed actions (such as blindly restarting a pipeline on a schema mismatch).
- Verified fixes lack context and conditions.
- Tribal knowledge stays trapped in chat threads or personal notes.

---

## Solution & Core Features

- **Log Parsing & Failure Classification:** Parses uploaded `.log`/`.txt`/`.json`/`.csv` files or pasted logs, redacts secrets, guards against prompt injection, and classifies failures across 8 SRS categories (`SCHEMA_MISMATCH`, `MISSING_DATA`, `DATABASE_CONNECTION`, `API_FAILURE`, `TRANSFORMATION_ERROR`, `PERMISSION_ERROR`, `DEPENDENCY_FAILURE`, and `UNKNOWN`).
- **Hindsight Persistent Memory (`hindsight-client`):** Retains structured incident experiences (symptoms, root cause, failed attempts, verified fixes, engineer feedback) and recalls relevant history + reflections during future investigations.
- **Evidence-Backed Recommendations:** Distinguishes confirmed log facts, recalled historical observations, prior failed attempts to avoid, verified fixes, safety cautions, verification steps, and confidence levels. Always requires human engineer approval before any action.
- **Knowledge Evolution:** Detects changed upstream conditions (e.g., API v2 nested JSON contract changes) that contradict prior simple fixes and lowers applicability confidence rather than blindly repeating stale advice.
- **Memory OFF vs Memory ON Evaluation:** Side-by-side comparison proving how Hindsight memory changes troubleshooting recommendations on identical incidents.
- **Controlled ETL/ELT Simulator:** 5 clearly labeled `[SIMULATED]` pipelines and reproducible failure scenarios (Schema Mismatch, Missing Data, API Rate Limit 429, Changed Condition).
- **Band AI Collaboration:** Integrates `band-sdk` (`SimpleAdapter` runner + REST bridge) so engineers can report incidents, review recommendations, and submit corrections from Band rooms into PipelineMind and Hindsight.

---

## Technology Stack

- **Backend:** Python 3.11+, FastAPI, SQLAlchemy, Pydantic v2, Uvicorn
- **Database:** SQLite (default MVP) or PostgreSQL via `DATABASE_URL`
- **Persistent Memory:** Hindsight (`hindsight-client==1.3.2`)
- **AI / LLM:** Configurable `OpenAI`, `Google Gemini`, or `Ollama`, with clearly labeled deterministic evidence-engine fallback when unconfigured
- **Collaboration:** Band AI Desktop & `band-sdk==9.3.1`
- **Frontend:** React 19, TypeScript, Vite, Lucide Icons
- **Testing:** `pytest` (backend & E2E) and `vitest` + `@testing-library/react` (frontend)

---

## Architecture

See [ARCHITECTURE.md](./ARCHITECTURE.md) for component responsibilities, data flow, and Hindsight memory lifecycle, and [docs/REQUIREMENTS_CHECKLIST.md](./docs/REQUIREMENTS_CHECKLIST.md) for full SRS traceability.

---

## Quick Start

For full prerequisites, Hindsight setup, and Band Desktop configuration, see [SETUP.md](./SETUP.md).

### 1. Environment Configuration
```bash
cp .env.example .env
# Edit .env with your HINDSIGHT_BASE_URL, LLM API key (OPENAI_API_KEY / GEMINI_API_KEY), and optional Band credentials.
```

### 2. Run Backend
```bash
cd backend
.venv\Scripts\python.exe -m uvicorn app.main:app --reload --port 8000
```

### 3. Run Frontend
```bash
cd frontend
npm run dev
```
Open `http://localhost:5173`.

### 4. Run Band Desktop Agent (Optional, when Band credentials are configured)
```bash
cd backend
.venv\Scripts\python.exe run_band_agent.py
```

---

## Screenshots

- **Dashboard:** Live database incident metrics, simulated pipeline health, failure categories, and Hindsight status.
- **Incident Workspace:** Log viewer, AI classification, recalled Hindsight experiences, prior failed attempts warning, simulated action runner (with human-approval gate), attempt/resolution forms, and feedback retention.
- **Memory OFF vs ON Comparison:** Side-by-side evaluation view comparing baseline vs Hindsight-assisted recommendations.
- **Memory Insights:** Live Hindsight memory bank viewer, failed attempts ledger, verified fixes, and Hindsight `reflect()` console.

---

## Executing the Two-Incident Demo

Follow [DEMO_GUIDE.md](./DEMO_GUIDE.md) or run the automated demo script against a running backend + Hindsight server:
```bash
backend\.venv\Scripts\python.exe scripts\run_two_incident_demo.py --base-url http://127.0.0.1:8000
```

---

## Testing

```bash
# Backend unit, integration, security, and two-incident E2E tests
backend\.venv\Scripts\python.exe -m pytest backend\tests -v

# Frontend component tests & production build
cd frontend
npm test
npm run build
```

See [TEST_REPORT.md](./TEST_REPORT.md) for full executed test results and known limitations.

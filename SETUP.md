# Setup Guide — PipelineMind AI

## 1. Prerequisites

- **Python:** 3.11 or newer
- **Node.js & npm:** Node 20+ and npm 10+
- **Hindsight Memory Service:** Either:
  - Self-hosted Hindsight server (via Docker `ghcr.io/vectorize-io/hindsight:latest` or `hindsight-api` / `hindsight-embed`), **or**
  - Hindsight Cloud (`https://api.hindsight.ai` with API key)
- **LLM Provider (Optional but recommended):** OpenAI API key, Google Gemini API key, or local Ollama instance. If no LLM key is set and `LLM_ALLOW_HEURISTIC_FALLBACK=true`, PipelineMind falls back to its deterministic evidence engine and clearly labels the output as non-LLM.
- **Band AI Desktop (Optional for live room collaboration):** Band Desktop app + Band Agent ID & API key from the Band web dashboard (`https://app.band.ai`).

---

## 2. Environment Configuration

Copy `.env.example` to `.env` in the repository root and set your values:

```bash
cp .env.example .env
```

Key environment variables:
- `DATABASE_URL`: Defaults to `sqlite:///./backend/data/pipelinemind.db`. Set a PostgreSQL URL if preferred.
- `HINDSIGHT_BASE_URL`: e.g., `http://localhost:8888` (or `https://api.hindsight.ai`).
- `HINDSIGHT_API_KEY`: Your Hindsight API key (leave blank if local self-hosted without auth).
- `HINDSIGHT_BANK_ID`: Memory bank ID (default `pipelinemind-incidents`).
- `LLM_PROVIDER`: `openai`, `gemini`, or `ollama`.
- `LLM_MODEL`: e.g., `gpt-4o-mini`, `gemini-2.5-flash`, or `llama3.1`.
- `OPENAI_API_KEY` / `GEMINI_API_KEY`: Provider API key (never commit `.env` to Git).
- `BAND_ENABLED`: Set `true` to enable live Band Desktop WebSocket/REST integration.
- `BAND_AGENT_ID` & `BAND_API_KEY`: Credentials from Band Desktop/Web dashboard.

---

## 3. Hindsight Setup

### Option A: Docker (Self-Hosted)
```bash
docker run -it -p 8888:8888 -e HINDSIGHT_API_LLM_API_KEY=your-llm-key ghcr.io/vectorize-io/hindsight:latest
```

### Option B: Hindsight Cloud
Set in `.env`:
```env
HINDSIGHT_BASE_URL=https://api.hindsight.ai
HINDSIGHT_API_KEY=your-hindsight-cloud-api-key
```

### Option C: Local Python Hindsight (`hindsight-api` / `hindsight-embed`)
```bash
pip install hindsight-api
set HINDSIGHT_API_LLM_API_KEY=your-llm-key
uvicorn hindsight_api.main:app --port 8888
```

---

## 4. Backend Installation & Startup

```bash
python -m venv backend\.venv
backend\.venv\Scripts\pip.exe install -r backend\requirements.txt
cd backend
.venv\Scripts\python.exe -m uvicorn app.main:app --reload --port 8000
```

Verify backend health at `http://localhost:8000/api/health`.

---

## 5. Frontend Installation & Startup

```bash
cd frontend
npm install
npm run dev
```

Open `http://localhost:5173` in your browser. Vite automatically proxies `/api/*` requests to `http://127.0.0.1:8000`.

---

## 6. Band AI Desktop Runner Setup

1. Install and sign in to **Band Desktop**, create a room (e.g., `data-eng-oncall`), and register a remote Python agent in the Band dashboard to obtain `BAND_AGENT_ID` and `BAND_API_KEY`.
2. Add the agent to your Band room and update `.env`:
   ```env
   BAND_ENABLED=true
   BAND_AGENT_ID=your-agent-uuid
   BAND_API_KEY=band_live_your_key
   ```
3. Start the Band agent runner alongside the FastAPI backend:
   ```bash
   cd backend
   .venv\Scripts\python.exe run_band_agent.py
   ```
4. Mention `@<your-agent>` in the Band room to investigate incidents or submit feedback/corrections.

---

## 7. Troubleshooting

- **Hindsight shows Unavailable in Settings / Dashboard:** Verify `HINDSIGHT_BASE_URL` is running and reachable on port `8888` (or cloud URL + valid `HINDSIGHT_API_KEY`). PipelineMind will never silently pretend memory was saved or retrieved while Hindsight is offline.
- **LLM Provider shows Unconfigured:** Add a valid `OPENAI_API_KEY` or `GEMINI_API_KEY` in `.env`, or switch `LLM_PROVIDER=ollama`.
- **Band shows Local Bridge / Unconfigured:** Set `BAND_ENABLED=true`, `BAND_AGENT_ID`, and `BAND_API_KEY` in `.env` and run `backend/run_band_agent.py`.

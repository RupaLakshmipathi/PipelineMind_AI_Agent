# Demonstration Guide — PipelineMind AI

This guide walks through the exact end-to-end demonstration proving Hindsight persistent memory, failed-attempt awareness, Memory OFF vs Memory ON comparison, knowledge evolution, and Band collaboration.

---

## Prerequisites

1. Backend running on `http://127.0.0.1:8000`
2. Frontend running on `http://localhost:5173`
3. Hindsight service running and healthy (verify green status in **Settings & Status** or `GET /api/health`)

*(Or run the automated CLI script: `backend\.venv\Scripts\python.exe scripts\run_two_incident_demo.py`)*

---

## Part 1: First Incident — Teach the Agent (Customer ETL)

1. Open **Pipelines (Simulated)** in the sidebar.
2. Locate **Demo Incident 1: Customer ETL Schema Mismatch (Teach Agent)** and click **Simulate Failure & Investigate**.
   - PipelineMind creates an incident for `Customer ETL Pipeline` with error:
     `ColumnNotFoundException: customer_email does not exist.`
   - Classification automatically identifies `SCHEMA_MISMATCH`.
3. In the Incident Workspace:
   - Check the **Engineer Approval** box under **Controlled ETL Simulator Actions**.
   - Click **Attempt 1: Restart Customer ETL Pipeline**.
   - **Observed Output:** Simulator returns `FAILED` with the same `ColumnNotFoundException`. Attempt is recorded as `FAILED` and retained in Hindsight.
4. Next, click **Attempt 2: Update column mapping (customer_email -> email_address)**.
   - **Observed Output:** Simulator updates `column_mapping` and returns `SUCCESS` (1,420 rows loaded).
5. Under **Resolution & Verification**, enter:
   - Root Cause: `Source column customer_email was renamed to email_address in crm.customers.`
   - Fix Applied: `Updated source-to-target column mapping to email_address.`
   - Verification Status: `ENGINEER_VERIFIED`
   - Click **Record Verified Resolution & Retain**, then click **Retain to Hindsight**.
   - **Observed Output:** Retention Audit Log records `RETAINED` with `document_id`.

*(Optional restart check: Stop and restart the FastAPI backend to confirm both SQLite records and Hindsight memory persist across restarts.)*

---

## Part 2: Second Incident — Show That the Agent Remembers (Orders ETL)

1. Return to **Pipelines (Simulated)** and trigger **Demo Incident 2: Orders ETL Schema Mismatch (Recall Memory)**.
   - Pipeline: `Orders ETL Pipeline`
   - Error: `SchemaMismatchError: Expected order_email but received email_address.`
2. Click **Compare Memory OFF vs ON** in the Incident Workspace (or open **Memory OFF vs ON** in the sidebar).
3. Select the Orders ETL incident and click **Run OFF vs ON Evaluation**.
4. **Expected Output:**
   - **Memory OFF:** Sees only current logs; `memory_retrieved: false`; `evidence_references: []`; generic schema inspection advice with no awareness of prior failed restarts.
   - **Memory ON:** Queries Hindsight, retrieves the **Customer ETL** incident (`memory_retrieved: true`), surfaces the **prior failed restart**, surfaces the **verified column-mapping fix**, and recommends:
     `Inspect source schema and update the source-to-target column mapping (align 'order_email' to 'email_address') BEFORE attempting a pipeline restart.`
5. In the Orders ETL Incident Workspace, check **Engineer Approval**, execute **Update Orders ETL column mapping**, submit `ACCEPT` feedback, and record the `ENGINEER_VERIFIED` resolution to retain Incident 2 in Hindsight.

---

## Part 3: Changed Conditions — Knowledge Evolution

1. Trigger **Scenario 4: Changed Condition — Upstream API v2 Contract Break**.
2. Click **Analyse (Memory ON)**.
3. **Expected Output:** PipelineMind detects `changed_condition_detected: true` (nested `customer.contact.email` in API v2 despite mapping already set), lowers applicability confidence, and warns against blindly repeating the old simple column-rename fix.

---

## Part 4: Additional Required Scenarios

- **Scenario 2 (Missing Data):** Trigger `Billing Sync ELT` (`0 rows extracted`), verify `MISSING_DATA` classification, test failing restart vs passing extraction window expansion.
- **Scenario 3 (API Rate Limit 429):** Trigger `Inventory API Ingest` (`HTTP 429`), verify `API_FAILURE` classification, test failing immediate retry vs passing exponential backoff + concurrency cap (`4`).

---

## Part 5: Band Collaboration Workflow

1. Open **Band Collaboration** (or mention your configured agent in Band Desktop).
2. Send an incident report (`Investigate Orders ETL failure: SchemaMismatchError...`) and observe the agent response with `REC-...`.
3. Reply with `<REC-ID> CORRECTION: Upstream schema confirmed; updated mapping.` and verify in **Memory Insights** that feedback was persisted and retained in Hindsight.

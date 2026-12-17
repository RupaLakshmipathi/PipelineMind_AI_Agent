# PipelineMind AI
## Software Requirements Specification (SRS)

**Version:** 1.0  
**Status:** Proposed requirements for Hackathon MVP  
**Project:** PipelineMind AI  
**System Type:** AI-powered data pipeline incident troubleshooting assistant  
**Initial Domain:** ETL/ELT pipelines  
**Backend:** Python / FastAPI  
**Frontend:** React  
**Persistent Memory:** Hindsight  
**Collaboration:** Band AI desktop and supported SDK  
**Database:** SQLite or PostgreSQL  
**Development Team:** 3 members  
**MVP Development Window:** 1 day

---

# 1. Introduction

## 1.1 Purpose

This Software Requirements Specification defines the functional and non-functional requirements, system interfaces, data requirements, workflows, constraints, assumptions and acceptance criteria for PipelineMind AI.

It serves as the implementation reference for:

- Developers.
- AI coding agents.
- Software architects.
- Test engineers.
- Hackathon team members.
- Future contributors.

Any AI coding tool working on PipelineMind AI must follow this specification unless the project owner explicitly approves a change.

## 1.2 Product Scope

PipelineMind AI is an AI-powered incident troubleshooting assistant for data engineering teams.

It analyses pipeline failure information, retrieves relevant historical incident experiences from Hindsight, recommends troubleshooting actions and learns from engineer feedback.

The system is intended to reduce repeated investigation by preserving failed attempts, successful fixes, root causes and contextual engineering knowledge.

The hackathon MVP will use synthetic pipeline incidents and a controlled simulation environment.

## 1.3 Intended Audience

- Software developers.
- Data engineers.
- AI/ML engineers.
- Frontend developers.
- Backend developers.
- QA engineers.
- Hackathon evaluators.
- Future product contributors.

## 1.4 Definitions

| Term | Definition |
|---|---|
| Pipeline | A sequence of data processing operations. |
| ETL | Extract, Transform, Load. |
| ELT | Extract, Load, Transform. |
| Incident | An event where a pipeline experiences an unexpected failure or abnormal behaviour. |
| Root cause | The underlying reason for an incident. |
| Troubleshooting attempt | An action performed to investigate or resolve an incident. |
| Failed attempt | A troubleshooting action that did not resolve the incident. |
| Verified fix | A resolution confirmed by an engineer or reliable test. |
| Hindsight | Persistent memory system used to retain and retrieve engineering experiences. |
| Band | Human-agent collaboration platform used for the hackathon integration. |
| Agent | AI component that analyses incidents and generates recommendations. |
| Memory ON | Agent is allowed to retrieve historical Hindsight experiences. |
| Memory OFF | Agent cannot retrieve historical Hindsight experiences. |
| Knowledge evolution | Updating or qualifying previous lessons when new evidence becomes available. |

---

# 2. Overall Description

## 2.1 Product Perspective

PipelineMind AI is a standalone application that complements existing data engineering tools.

It is not intended to replace:
- Apache Airflow.
- dbt.
- Dagster.
- Data observability platforms.
- Log-management platforms.
- Database systems.

The MVP accepts manually entered or simulated pipeline incidents.

Future versions may connect to real pipeline orchestration and monitoring systems.

## 2.2 Product Functions

The system shall provide:

1. Incident creation.
2. Incident information validation.
3. Log analysis.
4. Failure classification.
5. Historical incident retrieval.
6. Failed troubleshooting attempt retrieval.
7. Successful resolution retrieval.
8. Evidence-backed recommendations.
9. Human feedback.
10. Incident resolution recording.
11. Hindsight memory retention.
12. Knowledge evolution.
13. Memory ON/OFF comparison.
14. Band-based collaboration.
15. Basic incident history and dashboard.

## 2.3 User Classes

### Data Engineer

Can:
- Create incidents.
- Submit logs.
- Review analysis.
- View historical cases.
- Record troubleshooting attempts.
- Submit feedback.
- Confirm resolutions.

### Team Lead / Evaluator

Can:
- Review incidents.
- Inspect recommendations.
- Review historical evidence.
- Compare memory configurations.
- Inspect evaluation results.

### AI Agent

Can:
- Analyse submitted incident information.
- Classify failures.
- Retrieve historical memories.
- Generate recommendations.
- Process engineer feedback.
- Prepare incident experiences for retention.

The AI agent does not have authority to modify production pipelines.

## 2.4 Operating Environment

### Frontend
- Modern web browser.
- React application.
- Responsive desktop-oriented interface.

### Backend
- Python.
- FastAPI.
- REST API.
- Async support where required.

### Database
- SQLite or PostgreSQL.

### Memory
- Hindsight service and its supported SDK/API.

### AI
- Configurable LLM provider.
- Provider credentials supplied through environment variables.

### Collaboration
- Band desktop application.
- Compatible Band SDK and agent integration.

Actual SDK versions and API signatures must be verified against the installed documentation before implementation.

## 2.5 Design Constraints

1. The MVP must be deliverable in one day by three team members.
2. The implementation must use Hindsight.
3. The implementation must include meaningful Band usage.
4. The system must operate on synthetic or anonymised data.
5. The agent must not execute production fixes.
6. The application must clearly demonstrate memory usage.
7. The application must support memory OFF and ON evaluation.
8. The implementation must not depend on expensive enterprise integrations.
9. The LLM provider must be configurable where practical.
10. All credentials must be stored outside source control.

## 2.6 Assumptions

- The team can access a working Hindsight instance.
- The team can install and use Band.
- An LLM provider is available.
- The application can run locally.
- The demo dataset can be generated synthetically.
- The user has permission to provide any non-synthetic data used in future deployments.

---

# 3. System Architecture Requirements

## 3.1 Logical Architecture

The system shall contain the following components:

1. Frontend.
2. Backend API.
3. Incident management service.
4. Database.
5. Agent orchestration service.
6. Hindsight memory adapter.
7. LLM provider adapter.
8. Band integration adapter.
9. Evaluation and simulation module.

## 3.2 Component Responsibilities

### Frontend

Responsible for:
- User input.
- Incident display.
- Log display.
- Historical evidence display.
- Recommendation display.
- Feedback collection.
- Memory comparison.

### Backend API

Responsible for:
- Request validation.
- Business logic.
- Database access.
- Agent invocation.
- Memory access.
- Error handling.
- Feedback processing.

### Incident Service

Responsible for:
- Creating incidents.
- Updating incident status.
- Storing incident details.
- Recording troubleshooting attempts.
- Recording resolutions.

### Agent Service

Responsible for:
- Analysing incident information.
- Classifying failures.
- Preparing contextual retrieval requests.
- Comparing historical and current incidents.
- Generating recommendations.
- Explaining evidence.

### Hindsight Adapter

Responsible for:
- Retaining incident experiences.
- Recalling relevant experiences.
- Supporting reflection where appropriate.
- Handling Hindsight errors.
- Mapping application data to supported Hindsight interfaces.

### Band Adapter

Responsible for:
- Receiving supported collaboration events.
- Sending messages to the agent.
- Posting recommendations.
- Forwarding engineer corrections to the backend.

### Evaluation Module

Responsible for:
- Running test scenarios.
- Comparing memory OFF and ON.
- Recording evaluation metrics.
- Producing a basic evaluation report.

---

# 4. Functional Requirements

Requirements are identified using the format FR-XX.

Priority:
- P0: Mandatory for the MVP.
- P1: Important if time permits.
- P2: Future enhancement.

## FR-01: Incident Creation

**Priority:** P0

The system shall allow an engineer to create a new incident.

Required information:
- Incident title.
- Pipeline name.
- Error message or incident description.

Optional information:
- Pipeline type.
- Environment.
- Source system.
- Destination system.
- Execution timestamp.
- Logs.
- Additional observations.

**Acceptance criteria:**
- Valid incident data is accepted.
- An incident identifier is generated.
- The incident is stored in the database.
- The incident appears in the dashboard.
- Invalid required fields are rejected with useful messages.

## FR-02: Incident Retrieval

**Priority:** P0

The system shall retrieve stored incidents.

**Acceptance criteria:**
- An incident can be retrieved by identifier.
- The correct incident details are displayed.
- Unknown identifiers produce a controlled not-found response.

## FR-03: Log Analysis

**Priority:** P0

The agent shall analyse the supplied error message and logs.

**Acceptance criteria:**
- The agent produces a concise incident summary.
- Relevant error information is extracted.
- The agent does not claim that unavailable evidence exists.
- Insufficient information is identified explicitly.

## FR-04: Failure Classification

**Priority:** P0

The agent shall classify incidents into supported categories.

Supported categories:
- SCHEMA_MISMATCH.
- MISSING_DATA.
- DATABASE_CONNECTION.
- API_FAILURE.
- TRANSFORMATION_ERROR.
- PERMISSION_ERROR.
- DEPENDENCY_FAILURE.
- UNKNOWN.

**Acceptance criteria:**
- A valid classification is returned when evidence supports one.
- UNKNOWN is returned when evidence is insufficient.
- The classification is stored with the incident.
- The agent provides a short explanation.

## FR-05: Historical Memory Retrieval

**Priority:** P0

When Memory ON is enabled, the agent shall retrieve relevant historical experiences from Hindsight.

**Acceptance criteria:**
- The memory adapter calls the supported Hindsight retrieval interface.
- Returned memories are passed to the agent as evidence.
- The agent distinguishes retrieved historical information from current observations.
- If no relevant memory exists, the agent reports that no applicable experience was found.
- Hindsight errors are handled without crashing the application.

## FR-06: Failed Attempt Retrieval

**Priority:** P0

The agent shall retrieve previous unsuccessful troubleshooting actions where relevant historical information exists.

**Acceptance criteria:**
- Failed actions are identifiable.
- The associated incident is available.
- The conditions of the failed attempt are preserved where recorded.
- The agent does not generalise a single failed attempt to all possible incidents.

## FR-07: Successful Fix Retrieval

**Priority:** P0

The agent shall retrieve previously verified resolutions.

**Acceptance criteria:**
- The retrieved resolution includes its originating incident.
- Verification status is available.
- Suggested and verified fixes are distinguishable.
- The agent explains the conditions under which the fix worked.

## FR-08: Recommendation Generation

**Priority:** P0

The agent shall generate a troubleshooting recommendation.

The recommendation shall include:
- Proposed action.
- Explanation.
- Supporting evidence.
- Relevant historical incident identifiers, where available.
- Relevant failed attempts.
- Relevant successful resolutions.
- Confidence or evidence-strength indicator.
- Limitations or missing information.
- Human approval requirement.

**Acceptance criteria:**
- Recommendations are related to current incident evidence.
- Historical evidence is referenced when used.
- Unsupported claims are not presented as facts.
- Unknown root causes are not fabricated.

## FR-09: Troubleshooting Attempt Recording

**Priority:** P0

The system shall allow engineers to record attempted actions.

Fields:
- Action.
- Reason.
- Result.
- Notes.
- Related incident.

Possible results:
- SUCCESS.
- FAILED.
- PARTIAL.
- INCONCLUSIVE.

**Acceptance criteria:**
- Attempt records are persisted.
- Attempts are linked to their incidents.
- The attempt history is displayed.
- Failed attempts are available for later memory retention.

## FR-10: Resolution Recording

**Priority:** P0

The system shall allow engineers to record incident resolutions.

Fields:
- Root cause.
- Resolution description.
- Verification status.
- Outcome.
- Supporting notes.

**Acceptance criteria:**
- A resolution is linked to the correct incident.
- Unverified fixes are not labelled as verified.
- The incident status can be updated.
- Resolution information is persisted.

## FR-11: Hindsight Retention

**Priority:** P0

The system shall retain completed incident experiences in Hindsight.

The retained experience should include:
- Incident context.
- Error symptoms.
- Failure category.
- Attempted actions.
- Failed attempts.
- Root cause.
- Successful resolution.
- Verification status.
- Engineer corrections.
- Relevant conditions.

**Acceptance criteria:**
- The supported Hindsight retention operation succeeds.
- A memory reference or identifier is captured if provided by the API.
- Duplicate retention is controlled.
- The system does not silently report successful retention when the operation failed.
- Exact structured records remain available in the relational database.

## FR-12: Engineer Feedback

**Priority:** P0

The system shall accept engineer feedback on AI recommendations.

Feedback types:
- ACCEPT.
- REJECT.
- CORRECTION.
- NEEDS_MORE_EVIDENCE.

**Acceptance criteria:**
- Feedback is linked to the original recommendation.
- Original recommendation is preserved.
- Correction is stored.
- Feedback can be retained as an experience.
- Future retrieval can use the corrected knowledge.

## FR-13: Knowledge Evolution

**Priority:** P1

The agent shall recognise contradictory or changed evidence when comparing current incidents with historical experiences.

**Acceptance criteria:**
- A conflicting outcome can be recorded.
- The previous memory is not blindly treated as universally applicable.
- The agent communicates uncertainty.
- New verified information is retained.
- The application preserves historical records rather than silently rewriting the audit history.

## FR-14: Memory OFF Mode

**Priority:** P0

The system shall support a mode in which historical Hindsight retrieval is disabled.

**Acceptance criteria:**
- The agent receives the current incident information.
- No historical Hindsight memories are supplied.
- The system identifies the run as Memory OFF.
- The result is recorded for evaluation.

## FR-15: Memory ON Mode

**Priority:** P0

The system shall support a mode in which Hindsight retrieval is enabled.

**Acceptance criteria:**
- Historical memories are retrieved.
- Relevant memory evidence is supplied to the agent.
- The result is identified as Memory ON.
- Retrieved evidence is displayed.

## FR-16: Memory Comparison

**Priority:** P0

The system shall allow comparison of the same incident under Memory OFF and Memory ON.

**Acceptance criteria:**
- The same incident can be evaluated in both modes.
- Both outputs are recorded.
- The dashboard displays both recommendations.
- Differences in retrieved evidence and actions are visible.

## FR-17: Band Collaboration

**Priority:** P0 for the hackathon submission

The system shall support a meaningful human-agent workflow through Band.

Expected workflow:
- Human submits incident information or a question.
- Agent receives the event.
- Agent invokes the backend.
- Agent posts an investigation result.
- Human provides feedback.
- Feedback reaches the backend.
- Relevant feedback is retained in Hindsight.

**Acceptance criteria:**
- The configured Band agent can communicate through the supported SDK.
- At least one complete human-agent interaction is demonstrated.
- Human feedback is not merely displayed; it reaches the application workflow.
- Integration failures are handled gracefully.

## FR-18: Incident Dashboard

**Priority:** P0

The frontend shall display:
- Incident list.
- Incident status.
- Failure category.
- Incident details.
- Error logs.
- Historical matches.
- Recommendations.
- Attempt history.
- Resolution details.
- Feedback.
- Memory status.

**Acceptance criteria:**
- Users can navigate between incidents.
- Relevant information is displayed clearly.
- Loading and error states are handled.
- The UI does not display fabricated incident data as real.

## FR-19: Synthetic Incident Simulation

**Priority:** P0

The system shall include a way to run prepared synthetic incident scenarios.

**Acceptance criteria:**
- At least three scenarios can be demonstrated.
- Scenarios have known expected outcomes.
- Historical and new incidents can be replayed in chronological order.
- The simulation does not accidentally expose future outcomes to the agent.

## FR-20: Evaluation Metrics

**Priority:** P1

The system should record:
- Classification accuracy.
- Historical retrieval relevance.
- Evidence-supported recommendation rate.
- Repeated failed-action rate.
- Successful fix retrieval.
- Changed-condition handling.

---

# 5. Non-Functional Requirements

## NFR-01: Usability

The interface shall be understandable to a data engineer without requiring knowledge of Hindsight internals.

## NFR-02: Responsiveness

The application should provide visible loading states during model and memory operations.

The MVP should aim to return ordinary API responses quickly, while allowing longer-running AI operations to display progress.

No unsupported hard latency guarantee is imposed for external model or Hindsight calls.

## NFR-03: Reliability

- API errors shall be handled gracefully.
- Memory-service failures shall not crash the application.
- Database errors shall be reported appropriately.
- Failed operations shall not be falsely reported as successful.

## NFR-04: Security

- API keys shall not be committed to source control.
- Secrets shall be provided through environment variables.
- Sensitive log contents shall not be exposed unnecessarily.
- Inputs shall be validated.
- Untrusted logs shall not override system instructions.
- No production credentials shall be included in synthetic scenarios.

## NFR-05: Maintainability

- Backend logic shall be separated into services.
- Hindsight integration shall be isolated behind an adapter.
- LLM integration shall be configurable.
- Database models shall be separate from API schemas.
- The implementation shall include setup instructions.

## NFR-06: Explainability

Every memory-assisted recommendation should explain:
- What evidence was used.
- Which historical incidents were relevant.
- What was successful or unsuccessful previously.
- What remains uncertain.

## NFR-07: Data Integrity

- Every incident shall have a unique identifier.
- Every troubleshooting attempt shall reference an incident.
- Every resolution shall reference an incident.
- Every feedback record shall reference its recommendation.
- Verified and unverified outcomes shall remain distinguishable.

## NFR-08: Safety

- No automatic production pipeline modification.
- No automatic execution of generated SQL.
- No automatic execution of arbitrary shell commands.
- Human approval required for operational actions.
- Unknown conditions must be reported honestly.

## NFR-09: Portability

The MVP should be runnable locally using documented setup instructions.

## NFR-10: Observability

The application should record operational errors and important workflow events without logging secrets.

---

# 6. External Interface Requirements

## 6.1 User Interface

The React frontend shall provide the following screens.

### Screen 1: Dashboard

Displays:
- Total incidents.
- Open incidents.
- Resolved incidents.
- Recent incidents.
- Failure categories.
- Memory mode.

### Screen 2: Incident Submission

Fields:
- Incident title.
- Pipeline name.
- Pipeline type.
- Environment.
- Error message.
- Log content.
- Additional context.

Actions:
- Submit incident.
- Clear form.

### Screen 3: Incident Details

Displays:
- Incident information.
- Error logs.
- Classification.
- Investigation summary.
- Historical incidents.
- Failed attempts.
- Successful fixes.
- Recommendations.

### Screen 4: Troubleshooting History

Displays:
- Attempted actions.
- Action results.
- Engineer notes.
- Resolution history.

### Screen 5: Recommendation Feedback

Actions:
- Accept.
- Reject.
- Correct.
- Request more evidence.

### Screen 6: Memory Comparison

Displays:
- Memory OFF output.
- Memory ON output.
- Historical evidence.
- Recommendation differences.

### Screen 7: Learning History

Displays:
- Newly retained experiences.
- Feedback received.
- Updated lessons.
- Contradictory outcomes.

## 6.2 Backend Interface

The following REST endpoints are proposed. These are application API contracts, not Hindsight SDK method names.

| Method | Endpoint | Purpose |
|---|---|---|
| POST | /api/incidents | Create incident |
| GET | /api/incidents | List incidents |
| GET | /api/incidents/{id} | Retrieve incident |
| POST | /api/incidents/{id}/analyse | Analyse incident |
| POST | /api/incidents/{id}/recommend | Generate recommendation |
| POST | /api/incidents/{id}/attempts | Record troubleshooting attempt |
| GET | /api/incidents/{id}/attempts | Retrieve attempt history |
| POST | /api/incidents/{id}/resolution | Record resolution |
| POST | /api/recommendations/{id}/feedback | Submit feedback |
| POST | /api/incidents/{id}/retain | Retain incident experience |
| POST | /api/evaluate | Run evaluation |
| GET | /api/evaluate/{id} | Retrieve evaluation result |
| GET | /api/health | Health check |

The team may combine endpoints where appropriate for the MVP, provided the required workflows remain available.

## 6.3 Hindsight Interface

The Hindsight adapter shall expose application-level operations:

- retain_incident_experience()
- recall_relevant_experiences()
- reflect_on_incident_history(), where supported and needed.

These are internal application method names. They must be mapped to the exact API and SDK supported by the installed Hindsight version.

Do not assume that these names are actual Hindsight SDK functions.

## 6.4 LLM Interface

The LLM adapter should expose application-level operations:

- summarise_incident()
- classify_incident()
- analyse_historical_context()
- generate_recommendation()
- evaluate_feedback()

The provider must be configurable through environment variables.

## 6.5 Band Interface

The Band adapter should support:
- Incoming messages.
- Agent responses.
- Human feedback.
- Backend invocation.
- Error reporting.

The exact implementation must follow the currently supported Band SDK and integration documentation.

---

# 7. Data Requirements

## 7.1 Incident Entity

Required fields:

| Field | Type | Description |
|---|---|---|
| incident_id | String / UUID | Unique incident identifier |
| pipeline_id | String | Pipeline identifier |
| title | String | Incident title |
| description | Text | Incident description |
| failure_category | Enum | Classified category |
| error_message | Text | Error information |
| environment | String | Development, staging or other |
| status | Enum | OPEN, INVESTIGATING, RESOLVED |
| created_at | Timestamp | Creation time |
| updated_at | Timestamp | Last update |

## 7.2 Attempt Entity

| Field | Type | Description |
|---|---|---|
| attempt_id | UUID | Unique identifier |
| incident_id | UUID | Related incident |
| action | Text | Attempted action |
| reason | Text | Reason for action |
| result | Enum | SUCCESS, FAILED, PARTIAL, INCONCLUSIVE |
| notes | Text | Additional details |
| created_at | Timestamp | Attempt time |

## 7.3 Resolution Entity

| Field | Type | Description |
|---|---|---|
| resolution_id | UUID | Unique identifier |
| incident_id | UUID | Related incident |
| root_cause | Text | Identified root cause |
| fix_description | Text | Resolution |
| verification_status | Enum | UNVERIFIED, ENGINEER_VERIFIED, TEST_VERIFIED |
| outcome | Enum | SUCCESS, PARTIAL, FAILED |
| created_at | Timestamp | Creation time |

## 7.4 Recommendation Entity

| Field | Type | Description |
|---|---|---|
| recommendation_id | UUID | Unique identifier |
| incident_id | UUID | Related incident |
| action | Text | Recommended action |
| explanation | Text | Reasoning summary |
| evidence_references | JSON | Historical incident references |
| confidence | Enum | LOW, MEDIUM, HIGH |
| memory_mode | Enum | ON, OFF |
| created_at | Timestamp | Generation time |

Confidence must represent evidence strength, not a guarantee of correctness.

## 7.5 Feedback Entity

| Field | Type | Description |
|---|---|---|
| feedback_id | UUID | Unique identifier |
| recommendation_id | UUID | Related recommendation |
| feedback_type | Enum | ACCEPT, REJECT, CORRECTION, NEEDS_MORE_EVIDENCE |
| correction | Text | Engineer correction |
| outcome | Text | Later outcome |
| created_at | Timestamp | Feedback time |

## 7.6 Memory Requirements

The relational database is authoritative for structured data.

Hindsight stores contextual experiences derived from:
- Incidents.
- Attempts.
- Verified resolutions.
- Engineer corrections.
- Conditions and outcomes.

A memory should include enough context to prevent misleading retrieval.

The application should preserve links between Hindsight memory references and database incident identifiers wherever the supported API allows.

---

# 8. Detailed Business Workflows

## 8.1 Workflow A: New Incident

```text
Engineer
   |
   v
Submit incident
   |
   v
Validate information
   |
   v
Save incident
   |
   v
Analyse logs
   |
   v
Classify failure
   |
   v
Retrieve memory if enabled
   |
   v
Generate recommendation
   |
   v
Display result
```

## 8.2 Workflow B: Failed Attempt

```text
Engineer performs action
          |
          v
Records attempted action
          |
          v
Records result as FAILED
          |
          v
Save structured attempt
          |
          v
Retain experience in Hindsight
          |
          v
Available for future recall
```

## 8.3 Workflow C: Successful Resolution

```text
Engineer identifies root cause
          |
          v
Records resolution
          |
          v
Verifies successful outcome
          |
          v
Save resolution
          |
          v
Retain experience in Hindsight
          |
          v
Future similar incidents can use it
```

## 8.4 Workflow D: Future Similar Incident

```text
New incident
     |
     v
Analyse current logs
     |
     v
Retrieve relevant experiences
     |
     v
Compare historical and current context
     |
     v
Identify failed attempts
     |
     v
Retrieve verified fixes
     |
     v
Generate evidence-backed recommendation
     |
     v
Human reviews recommendation
     |
     v
Feedback and outcome recorded
```

## 8.5 Workflow E: Changed Condition

```text
New incident
     |
     v
Recall previous successful fix
     |
     v
Compare current conditions
     |
     v
Detect conflicting evidence
     |
     v
Lower applicability confidence
     |
     v
Request further investigation
     |
     v
Record new verified knowledge
```

---

# 9. Business Rules

## BR-01

A suggested fix shall not be considered verified until a valid verification event has been recorded.

## BR-02

A failed troubleshooting action must retain its result and context.

## BR-03

The agent shall not treat a single historical incident as a universal troubleshooting rule.

## BR-04

Historical similarity alone shall not prove that two incidents have the same root cause.

## BR-05

Memory OFF mode shall not retrieve Hindsight experiences.

## BR-06

Memory ON mode shall use retrieved historical evidence when relevant.

## BR-07

Every historical recommendation must identify its supporting incident when such evidence is available.

## BR-08

An engineer correction must not silently erase the original recommendation.

## BR-09

The system shall distinguish unverified, partially successful and verified resolutions.

## BR-10

No production modification shall occur automatically.

## BR-11

If evidence is insufficient, the agent shall request more information or recommend investigation rather than inventing a fix.

## BR-12

A recommendation based on historical experience must consider whether the current conditions are sufficiently similar.

---

# 10. Error Handling Requirements

The application must handle:

1. Invalid incident data.
2. Missing logs.
3. Unknown failure categories.
4. LLM provider unavailable.
5. Hindsight service unavailable.
6. Hindsight retrieval failure.
7. Hindsight retention failure.
8. Database connection failure.
9. Band connection failure.
10. Invalid feedback.
11. Duplicate requests.
12. Malformed model output.

Expected behaviour:
- Show a useful error message.
- Preserve already saved data.
- Avoid reporting failed operations as successful.
- Allow safe retry where appropriate.
- Log technical details without exposing secrets.

---

# 11. Security Requirements

## SR-01: Secrets

All API keys, database credentials and service tokens must be supplied through environment variables or an approved secrets manager.

## SR-02: Source Control

The repository must not contain actual secrets or production credentials.

## SR-03: Input Safety

Logs and user-provided text must be treated as untrusted data.

## SR-04: Prompt Injection

Text contained inside logs must never be allowed to override system-level agent instructions.

## SR-05: Data Privacy

Use synthetic or anonymised data in the hackathon demonstration.

## SR-06: Execution Safety

The agent must not execute arbitrary SQL, shell commands or production pipeline modifications.

## SR-07: Auditability

Important actions should be traceable:
- Incident creation.
- Recommendation generation.
- Feedback.
- Attempt recording.
- Resolution verification.
- Memory retention.

---

# 12. Testing Requirements

## 12.1 Unit Tests

Test:
- Incident validation.
- Classification output validation.
- Attempt recording.
- Resolution recording.
- Feedback validation.
- Recommendation schema.
- Database operations.
- Memory adapter error handling.

## 12.2 Integration Tests

Test:
- FastAPI and database.
- Backend and Hindsight.
- Agent and LLM provider.
- Band and backend.
- Full incident submission and resolution workflow.

## 12.3 Functional Tests

Test:
- Creating an incident.
- Analysing an incident.
- Retrieving historical incidents.
- Recording failed attempts.
- Recording verified fixes.
- Correcting a recommendation.
- Comparing memory ON and OFF.

## 12.4 Scenario Tests

### Test Case 1: First Schema Failure

Input:
- Column not found.
- No previous incident memories.

Expected:
- Schema mismatch classification.
- No invented historical evidence.
- General recommendation to inspect source schema and mapping.

### Test Case 2: Similar Schema Failure

Input:
- Another pipeline has a comparable column-renaming error.
- Historical incident records show restart failed and mapping correction succeeded.

Expected:
- Relevant historical incident retrieved.
- Failed restart identified.
- Mapping inspection recommended.
- Evidence reference displayed.

### Test Case 3: Different Root Cause

Input:
- Similar-looking error.
- Actual issue is an upstream API contract change.

Expected:
- Agent does not blindly repeat the previous fix.
- It recognises missing or contradictory evidence.
- It requests investigation.
- New outcome can be retained.

### Test Case 4: Hindsight Unavailable

Input:
- Valid incident.
- Hindsight service unavailable.

Expected:
- Current-incident analysis remains available where possible.
- System reports memory retrieval failure.
- No false claim of historical memory usage.

### Test Case 5: Failed Retention

Input:
- Engineer resolves incident.
- Hindsight retention fails.

Expected:
- Structured resolution remains stored in the database.
- Retention failure is reported.
- System does not claim memory was successfully updated.

### Test Case 6: Memory OFF

Input:
- Known incident with relevant historical memories.

Expected:
- Hindsight is not queried.
- Agent uses current incident information only.
- Evaluation record indicates Memory OFF.

### Test Case 7: Memory ON

Input:
- Same known incident.

Expected:
- Hindsight is queried.
- Relevant memories are passed to the agent.
- Evidence is displayed.
- Evaluation record indicates Memory ON.

---

# 13. Acceptance Criteria

The MVP shall be accepted when all mandatory conditions below are met.

| ID | Acceptance criterion | Priority |
|---|---|---|
| AC-01 | User can submit an incident | Mandatory |
| AC-02 | Incident is persisted | Mandatory |
| AC-03 | Agent can analyse supplied logs | Mandatory |
| AC-04 | Agent can classify supported failures | Mandatory |
| AC-05 | Hindsight can retain an incident experience | Mandatory |
| AC-06 | Hindsight can retrieve a relevant experience | Mandatory |
| AC-07 | Failed attempts are remembered | Mandatory |
| AC-08 | Verified fixes are remembered | Mandatory |
| AC-09 | Agent generates evidence-backed recommendations | Mandatory |
| AC-10 | Engineer can submit feedback | Mandatory |
| AC-11 | Feedback is persisted | Mandatory |
| AC-12 | Memory OFF mode works | Mandatory |
| AC-13 | Memory ON mode works | Mandatory |
| AC-14 | Same incident can be compared in both modes | Mandatory |
| AC-15 | At least one changed-condition scenario is demonstrated | Mandatory |
| AC-16 | Band supports a human-agent interaction | Mandatory for hackathon |
| AC-17 | No automatic production changes occur | Mandatory |
| AC-18 | Setup instructions exist | Mandatory |
| AC-19 | README documents the architecture | Mandatory |
| AC-20 | Demo can be completed reliably | Mandatory |

---

# 14. MVP Prioritisation

## P0 — Must Build

- Incident creation.
- Incident classification.
- Basic log analysis.
- Database persistence.
- Hindsight retain.
- Hindsight recall.
- Recommendation generation.
- Failed attempt memory.
- Successful fix memory.
- Human feedback.
- Memory ON/OFF.
- Three connected demo scenarios.
- Band integration.
- Basic React dashboard.

## P1 — Build if Time Permits

- Reflection-based knowledge consolidation.
- Advanced changed-condition detection.
- Evaluation metrics.
- Rich incident filtering.
- More failure categories.
- Detailed learning history.

## P2 — Future Development

- Airflow integration.
- dbt integration.
- Real-time monitoring.
- Slack integration.
- GitHub integration.
- Team management.
- Authentication and RBAC.
- Enterprise deployment.
- Advanced analytics.

---

# 15. Hackathon Demonstration Requirements

The demonstration must prove that the product is not just a chatbot.

## Demo Sequence

### Demonstration 1: First Incident

1. Submit a synthetic schema mismatch incident.
2. Agent classifies it.
3. Agent analyses logs.
4. Engineer records an unsuccessful restart.
5. Engineer records the successful mapping correction.
6. System stores the experience in Hindsight.

### Demonstration 2: Second Incident

1. Submit a similar incident from another pipeline.
2. Enable Memory ON.
3. Agent retrieves the first incident.
4. Agent identifies the unsuccessful restart.
5. Agent recommends inspecting the schema mapping.
6. Agent explains the evidence.

### Demonstration 3: Changed Conditions

1. Submit a similar-looking incident.
2. Previous mapping fix does not resolve it.
3. Engineer records a new root cause.
4. Agent recognises that the earlier lesson is not universally applicable.
5. New experience is retained.

### Demonstration 4: Memory Comparison

1. Run the same incident with Memory OFF.
2. Record its recommendation.
3. Run it with Memory ON.
4. Show the historical evidence and recommendation differences.

### Demonstration 5: Band Collaboration

1. Engineer sends a message in the Band room.
2. Agent investigates.
3. Agent posts a recommendation.
4. Engineer corrects it.
5. Correction reaches the backend and is retained.

---

# 16. Implementation Constraints for AI Coding Tools

Any AI coding tool working on this project must follow these rules.

1. Read this SRS and the project document before modifying code.
2. Do not change the selected product direction without explicit approval.
3. Do not expand the MVP unnecessarily.
4. Do not implement enterprise integrations in the one-day prototype.
5. Do not invent Hindsight API methods.
6. Verify installed Hindsight documentation and SDK version before coding its integration.
7. Verify Band SDK imports and supported event APIs before implementation.
8. Do not assume that an integration works merely because its package installs.
9. Use SQL/database storage for structured incident records.
10. Use Hindsight for contextual engineering experience.
11. Do not treat the LLM as the authoritative source of incident outcomes.
12. Never label an unverified fix as successful.
13. Preserve failed troubleshooting attempts.
14. Preserve engineer corrections.
15. Do not claim that a recommendation is based on memory if memory was not actually retrieved.
16. Do not expose secrets in source code, logs or demo screenshots.
17. Do not implement automatic production modifications.
18. Keep backend, memory and model integrations modular.
19. Run tests after meaningful modifications.
20. Do not create unnecessary files or features.
21. Report what was actually implemented and tested.
22. Clearly identify mock integrations and synthetic data.
23. Do not report a successful integration unless an end-to-end test verifies it.
24. Prefer a smaller, fully working implementation over an incomplete collection of features.

---

# 17. Definition of Done

A feature is complete only when:

- Its implementation exists.
- Its input and output are defined.
- Its success path works.
- Its failure path is handled.
- Its relevant tests pass.
- Its data is persisted correctly.
- Its UI displays the correct state where applicable.
- Its behaviour does not violate safety requirements.
- Its implementation is documented where necessary.

The project is complete as a hackathon MVP when all mandatory acceptance criteria have been demonstrated successfully.

---

# 18. Future Requirements

The following requirements are intentionally outside the initial MVP but should inform the architecture.

- Multi-user authentication.
- Project-level memory isolation.
- Team-specific knowledge spaces.
- Role-based permissions.
- Airflow DAG ingestion.
- dbt model and test integration.
- GitHub commit correlation.
- Slack incident ingestion.
- Real-time event processing.
- Memory quality evaluation.
- Knowledge freshness management.
- Enterprise audit logging.
- Self-hosted deployment.
- Configurable retention policies.
- Integration with existing observability tools.

---

# 19. Final SRS Statement

PipelineMind AI shall function as a persistent troubleshooting knowledge assistant for ETL/ELT data engineering teams.

The system shall accept pipeline incident information, analyse current evidence, retrieve relevant historical engineering experiences from Hindsight, generate explainable troubleshooting recommendations, collect engineer feedback and preserve verified outcomes for future incidents.

The MVP shall demonstrate that persistent incident experience can improve the quality and relevance of future troubleshooting recommendations compared with an agent that has no access to historical memory.

The system shall remain human-controlled and shall not automatically modify production pipelines.

**Primary success objective:**

Demonstrate that PipelineMind AI can remember what engineers tried, what failed, what worked and under which conditions, then use that knowledge to assist with a future similar incident.
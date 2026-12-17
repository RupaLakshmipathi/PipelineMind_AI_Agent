# SRS Requirement-to-Implementation & Test Mapping

| SRS / Prompt ID | Requirement | Implementation Location | Verification / Test |
|---|---|---|---|
| FR-01 | Incident Creation & Validation | `backend/app/api/routes.py` (`POST /api/incidents`, `POST /api/incidents/upload`), `backend/app/schemas/incident.py` | `test_log_upload_and_invalid_file_handling` |
| FR-02 | Incident Retrieval | `backend/app/api/routes.py` (`GET /api/incidents`, `GET /api/incidents/{id}`) | `test_unknown_incident_and_classification_boundaries` |
| FR-03 | Log Analysis & Metadata Parsing | `backend/app/services/log_parser.py` | `test_log_parser_extracts_fields` |
| FR-04 | Failure Classification (8 categories incl. UNKNOWN) | `backend/app/services/classifier.py` | `test_unknown_incident_and_classification_boundaries` |
| FR-05 | Historical Memory Retrieval via Hindsight | `backend/app/memory/hindsight_adapter.py` (`recall_relevant_experiences`) | `test_critical_two_incident_demo_and_restart_persistence` |
| FR-06 | Failed Attempt Retrieval | `backend/app/agent/troubleshooting_agent.py` (`_extract_historical_insights`) | `test_critical_two_incident_demo_and_restart_persistence` |
| FR-07 | Successful Fix Retrieval | `backend/app/agent/troubleshooting_agent.py` (`_extract_historical_insights`) | `test_critical_two_incident_demo_and_restart_persistence` |
| FR-08 | Evidence-Backed Recommendation Generation | `backend/app/agent/troubleshooting_agent.py`, `backend/app/agent/llm_adapter.py` | `test_critical_two_incident_demo_and_restart_persistence` |
| FR-09 | Troubleshooting Attempt Recording | `backend/app/api/routes.py` (`POST /api/incidents/{id}/attempts`) | `test_critical_two_incident_demo_and_restart_persistence` |
| FR-10 | Resolution Recording & Verification Status | `backend/app/api/routes.py` (`POST /api/incidents/{id}/resolution`) | `test_critical_two_incident_demo_and_restart_persistence` |
| FR-11 | Hindsight Retention & Audit Log | `backend/app/memory/hindsight_adapter.py`, `MemoryRetentionLog` | `test_hindsight_unavailable_error_handling`, `test_critical_two_incident_demo_and_restart_persistence` |
| FR-12 | Engineer Feedback & Corrections (BR-08) | `backend/app/api/routes.py` (`POST /api/recommendations/{id}/feedback`) | `test_changed_condition_knowledge_evolution` |
| FR-13 | Knowledge Evolution / Changed Conditions | `backend/app/agent/troubleshooting_agent.py` (`_detect_changed_conditions`) | `test_changed_condition_knowledge_evolution` |
| FR-14/15/16 | Memory OFF / ON / Comparison | `backend/app/api/routes.py` (`POST /api/evaluate`) | `test_critical_two_incident_demo_and_restart_persistence` |
| FR-17 | Band Collaboration | `backend/app/integrations/band_adapter.py`, `backend/run_band_agent.py`, `BandCollaborationPage.tsx` | `test_band_collaboration_workflow` |
| FR-18 | React Incident Dashboard & Screens | `frontend/src/pages/*`, `frontend/src/App.tsx` | Frontend Vitest suite + Vite production build |
| FR-19 | Synthetic ETL Simulation (3+ Scenarios) | `backend/app/simulator/scenarios.py`, `backend/app/simulator/engine.py` | `test_simulator_scenarios_and_human_approval_gate` |
| FR-20 | Evaluation Metrics | `EvaluationRun` model & `/api/evaluate` | `test_critical_two_incident_demo_and_restart_persistence` |
| NFR-04 / SR-01..06 | Security, Redaction, Prompt Injection, No Auto-Exec | `backend/app/core/security.py`, `backend/app/core/logging.py`, `execute_simulated_action` | `test_unknown_incident_and_classification_boundaries`, `test_simulator_scenarios_and_human_approval_gate` |

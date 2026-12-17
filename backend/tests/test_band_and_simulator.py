"""Tests for all 3+ simulation scenarios, human approval gate, and Band workflow bridge."""


def test_simulator_scenarios_and_human_approval_gate(test_env):
    client = test_env["client"]

    scenarios = client.get("/api/scenarios").json()["scenarios"]
    assert len(scenarios) >= 5

    # Human approval gate (NFR-08 / BR-10): must reject when human_approved=False
    denied = client.post(
        "/api/pipelines/billing_elt/actions",
        json={"action_id": "adjust_extraction_window", "human_approved": False},
    )
    assert denied.status_code == 403

    # Scenario 2: Missing Data
    sc2 = client.post("/api/scenarios/scenario_2_missing_data/trigger").json()
    inc2 = sc2["incident"]
    assert inc2["failure_category"] == "MISSING_DATA"
    rec2 = client.post(f"/api/incidents/{inc2['incident_id']}/analyse", json={"memory_mode": "ON"}).json()
    assert "window" in rec2["action"].lower() or "partition" in rec2["action"].lower()
    fix2 = client.post(
        "/api/pipelines/billing_elt/actions",
        params={"scenario_id": "scenario_2_missing_data", "incident_id": inc2["incident_id"]},
        json={"action_id": "adjust_extraction_window", "human_approved": True},
    ).json()
    assert fix2["status"] == "SUCCESS"

    # Scenario 3: API Rate Limit 429
    sc3 = client.post("/api/scenarios/scenario_3_api_rate_limit/trigger").json()
    inc3 = sc3["incident"]
    assert inc3["failure_category"] == "API_FAILURE"
    rec3 = client.post(f"/api/incidents/{inc3['incident_id']}/analyse", json={"memory_mode": "ON"}).json()
    assert "backoff" in rec3["action"].lower() or "concurrency" in rec3["action"].lower()
    fail3 = client.post(
        "/api/pipelines/inventory_api_ingest/actions",
        params={"scenario_id": "scenario_3_api_rate_limit", "incident_id": inc3["incident_id"]},
        json={"action_id": "immediate_retry", "human_approved": True},
    ).json()
    assert fail3["status"] == "FAILED"
    fix3 = client.post(
        "/api/pipelines/inventory_api_ingest/actions",
        params={"scenario_id": "scenario_3_api_rate_limit", "incident_id": inc3["incident_id"]},
        json={"action_id": "enable_backoff", "human_approved": True},
    ).json()
    assert fix3["status"] == "SUCCESS"


def test_band_collaboration_workflow(test_env):
    client = test_env["client"]

    # Band status reports honest unconfigured state when disabled
    status_resp = client.get("/api/band/status").json()
    assert status_resp["sdk_installed"] is True
    assert status_resp["enabled"] is False
    assert status_resp["connected"] is False

    # Engineer submits incident through Band message bridge
    msg1 = client.post(
        "/api/band/message",
        json={
            "room_id": "data-eng-oncall",
            "sender": "alice_de",
            "message": "Investigate Customer ETL failure: ColumnNotFoundException: customer_email does not exist.",
        },
    )
    assert msg1.status_code == 200
    d1 = msg1.json()
    assert d1["action"] == "investigated"
    assert d1["failure_category"] == "SCHEMA_MISMATCH"
    rec_id = d1["recommendation_id"]

    # Engineer sends correction in Band room -> reaches backend & retained in Hindsight
    msg2 = client.post(
        "/api/band/message",
        json={
            "room_id": "data-eng-oncall",
            "sender": "alice_de",
            "message": f"{rec_id} CORRECTION: Column was renamed to email_address; mapping updated and verified.",
        },
    )
    assert msg2.status_code == 200
    d2 = msg2.json()
    assert d2["action"] == "feedback_recorded"
    assert d2["retained_in_hindsight"] is True

    # Dashboard & Memory Insights reflect real persisted records
    dash = client.get("/api/dashboard").json()
    assert dash["incidents"]["total"] >= 1
    insights = client.get("/api/memory/insights").json()
    assert len(insights["feedback_history"]) >= 1

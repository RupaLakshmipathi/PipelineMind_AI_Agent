"""End-to-end Hindsight memory tests, restart persistence, changed conditions, and Two-Incident Demo."""


def test_critical_two_incident_demo_and_restart_persistence(test_env):
    """
    Phase 8 End-to-End Verification:
    1. Incident 1 (Customer ETL): ColumnNotFoundException: customer_email does not exist.
       - Attempt 1: Restart pipeline -> FAILED
       - Attempt 2: Update column mapping -> SUCCESS + ENGINEER_VERIFIED resolution
       - Retained in Hindsight
    2. Simulated Application Restart (new FastAPI app + new SQLite session + same Hindsight store)
    3. Incident 2 (Orders ETL): SchemaMismatchError: Expected order_email but received email_address.
       - Memory OFF vs Memory ON comparison
       - Memory ON recalls Incident 1 from Hindsight, surfaces failed restart, recommends mapping inspection before restart
       - Mapping correction applied in simulator -> SUCCESS, retained in Hindsight
    """
    client = test_env["client"]

    # --- FIRST INCIDENT: TEACH THE AGENT ---
    trig1 = client.post("/api/scenarios/demo_incident_1_customer_schema/trigger")
    assert trig1.status_code == 201
    inc1 = trig1.json()["incident"]
    inc1_id = inc1["incident_id"]
    assert inc1["failure_category"] == "SCHEMA_MISMATCH"

    # Initial analysis (Memory ON, empty bank) -> no historical incidents
    rec1 = client.post(f"/api/incidents/{inc1_id}/analyse", json={"memory_mode": "ON"}).json()
    assert rec1["memory_retrieved"] is False
    assert rec1["evidence_references"] == []

    # Attempt 1: Restart pipeline in simulator -> FAILS
    sim_restart = client.post(
        "/api/pipelines/customer_etl/actions",
        params={"scenario_id": "demo_incident_1_customer_schema", "incident_id": inc1_id},
        json={"action_id": "restart_pipeline", "human_approved": True},
    )
    assert sim_restart.status_code == 200
    assert sim_restart.json()["status"] == "FAILED"

    att1 = client.post(
        f"/api/incidents/{inc1_id}/attempts",
        json={
            "action": "Restart Customer ETL Pipeline",
            "reason": "Check if failure was transient",
            "conditions": "Column mapping unchanged",
            "result": "FAILED",
            "notes": "ColumnNotFoundException: customer_email does not exist persisted after restart.",
            "retain_to_memory": True,
        },
    )
    assert att1.status_code == 201
    assert att1.json()["retained_in_hindsight"] is True

    # Attempt 2: Update column mapping in simulator -> SUCCEEDS
    sim_fix = client.post(
        "/api/pipelines/customer_etl/actions",
        params={"scenario_id": "demo_incident_1_customer_schema", "incident_id": inc1_id},
        json={"action_id": "update_mapping", "human_approved": True},
    )
    assert sim_fix.status_code == 200
    assert sim_fix.json()["status"] == "SUCCESS"

    att2 = client.post(
        f"/api/incidents/{inc1_id}/attempts",
        json={
            "action": "Update source-to-target column mapping (customer_email -> email_address)",
            "reason": "Source column was renamed in crm.customers",
            "result": "SUCCESS",
            "notes": "Extracted and loaded 1,420 customer rows cleanly.",
            "retain_to_memory": False,
        },
    )
    assert att2.status_code == 201

    res1 = client.post(
        f"/api/incidents/{inc1_id}/resolution",
        json={
            "root_cause": "Source column customer_email was renamed to email_address in crm.customers.",
            "fix_description": "Updated source-to-target column mapping from customer_email to email_address.",
            "verification_status": "ENGINEER_VERIFIED",
            "outcome": "SUCCESS",
            "supporting_notes": "Verified 1,420 rows loaded cleanly.",
            "retain_to_memory": True,
        },
    )
    assert res1.status_code == 201
    assert res1.json()["retained_in_hindsight"] is True

    # Explicit full experience retention
    ret1 = client.post(f"/api/incidents/{inc1_id}/retain")
    assert ret1.status_code == 200
    assert ret1.json()["success"] is True

    # --- SIMULATE APPLICATION RESTART ---
    restarted_client, _, _ = test_env["make_client"](test_env["settings"])

    # Verify Incident 1 persisted in DB across restart
    inc1_after_restart = restarted_client.get(f"/api/incidents/{inc1_id}").json()
    assert inc1_after_restart["status"] == "RESOLVED"
    assert inc1_after_restart["memory_retained"] is True

    # --- SECOND INCIDENT: SHOW THAT THE AGENT REMEMBERS ---
    trig2 = restarted_client.post("/api/scenarios/demo_incident_2_orders_schema/trigger")
    assert trig2.status_code == 201
    inc2_id = trig2.json()["incident"]["incident_id"]

    # Run Memory OFF vs Memory ON comparison
    eval_resp = restarted_client.post("/api/evaluate", json={"incident_id": inc2_id})
    assert eval_resp.status_code == 200
    ev = eval_resp.json()

    rec_off = ev["memory_off"]
    rec_on = ev["memory_on"]

    # Memory OFF must NOT retrieve historical memories (BR-05)
    assert rec_off["memory_mode"] == "OFF"
    assert rec_off["memory_retrieved"] is False
    assert rec_off["evidence_references"] == []

    # Memory ON MUST recall Incident 1, failed restart, and verified mapping fix
    assert rec_on["memory_mode"] == "ON"
    assert rec_on["memory_retrieved"] is True
    assert inc1_id in rec_on["evidence_references"]
    assert len(rec_on["prior_failed_attempts"]) >= 1
    assert any("restart" in f["action"].lower() for f in rec_on["prior_failed_attempts"])
    assert len(rec_on["prior_successful_fixes"]) >= 1
    assert "mapping" in rec_on["action"].lower()
    assert "before attempting a pipeline restart" in rec_on["action"].lower()
    assert ev["comparison_summary"]["recommendations_differ"] is True

    # Engineer accepts recommendation, applies mapping fix in simulator, and stores Incident 2 in Hindsight
    fb = restarted_client.post(
        f"/api/recommendations/{rec_on['recommendation_id']}/feedback",
        json={
            "feedback_type": "ACCEPT",
            "outcome": "SUCCESS",
            "notes": "Followed recalled lesson, skipped restart, updated Orders ETL mapping.",
            "retain_to_memory": True,
        },
    )
    assert fb.status_code == 201
    assert fb.json()["retained_in_hindsight"] is True

    sim2_fix = restarted_client.post(
        "/api/pipelines/orders_etl/actions",
        params={"scenario_id": "demo_incident_2_orders_schema", "incident_id": inc2_id},
        json={"action_id": "update_mapping", "human_approved": True},
    )
    assert sim2_fix.status_code == 200
    assert sim2_fix.json()["status"] == "SUCCESS"

    res2 = restarted_client.post(
        f"/api/incidents/{inc2_id}/resolution",
        json={
            "root_cause": "Source column order_email was renamed to email_address.",
            "fix_description": "Updated Orders ETL source-to-target column mapping to email_address.",
            "verification_status": "ENGINEER_VERIFIED",
            "outcome": "SUCCESS",
            "retain_to_memory": True,
        },
    )
    assert res2.status_code == 201
    assert res2.json()["retained_in_hindsight"] is True


def test_changed_condition_knowledge_evolution(test_env):
    """Verify agent detects changed upstream conditions and qualifies historical mapping fix (FR-13)."""
    client = test_env["client"]

    # Seed Incident 1 memory first
    inc1 = client.post("/api/scenarios/demo_incident_1_customer_schema/trigger").json()["incident"]
    client.post(
        f"/api/incidents/{inc1['incident_id']}/resolution",
        json={
            "root_cause": "Renamed column customer_email",
            "fix_description": "Updated column mapping",
            "verification_status": "ENGINEER_VERIFIED",
            "outcome": "SUCCESS",
            "retain_to_memory": True,
        },
    )

    # Trigger Changed Condition Scenario (API v2 nested payload)
    inc4 = client.post("/api/scenarios/scenario_4_changed_condition/trigger").json()["incident"]
    rec4 = client.post(f"/api/incidents/{inc4['incident_id']}/analyse", json={"memory_mode": "ON"}).json()
    assert rec4["changed_condition_detected"] is True
    assert "api v2" in rec4["changed_condition_notes"].lower() or "nested" in rec4["changed_condition_notes"].lower()
    assert "flattener" in rec4["action"].lower() or "contract" in rec4["action"].lower()
    assert rec4["confidence"] != "HIGH"

    # Engineer submits correction preserving original recommendation (BR-08)
    fb = client.post(
        f"/api/recommendations/{rec4['recommendation_id']}/feedback",
        json={
            "feedback_type": "CORRECTION",
            "correction": "Confirmed API v2 moved email into nested customer.contact.email; updated staging flattener.",
            "outcome": "SUCCESS",
            "retain_to_memory": True,
        },
    )
    assert fb.status_code == 201
    assert fb.json()["original_recommendation"] == rec4["action"]

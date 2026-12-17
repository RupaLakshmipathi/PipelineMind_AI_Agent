"""
End-to-End Two-Incident Demonstration Runner against a live PipelineMind API + Hindsight.

Usage:
    backend\.venv\Scripts\python.exe scripts\run_two_incident_demo.py --base-url http://127.0.0.1:8000
"""

import argparse
import sys
import httpx


def main() -> int:
    parser = argparse.ArgumentParser(description="Run PipelineMind AI Two-Incident Hindsight Demo")
    parser.add_argument("--base-url", default="http://127.0.0.1:8000")
    args = parser.parse_args()
    base = args.base_url.rstrip("/")

    with httpx.Client(base_url=base, timeout=30.0) as client:
        health = client.get("/api/health").json()
        print("Health:", health["status"], "| Hindsight available:", health["hindsight"]["available"])
        if not health["hindsight"]["available"]:
            print("WARNING: Hindsight is NOT available at", health["hindsight"]["base_url"])
            print("Error:", health["hindsight"]["error"])
            return 1

        # 1. Trigger Incident 1 (Customer ETL)
        t1 = client.post("/api/scenarios/demo_incident_1_customer_schema/trigger")
        t1.raise_for_status()
        inc1_id = t1.json()["incident"]["incident_id"]
        print(f"\n[1] Triggered Incident 1 (Customer ETL): {inc1_id}")

        # 2. Simulate Attempt 1: Restart -> FAILED
        r1 = client.post(
            "/api/pipelines/customer_etl/actions",
            params={"scenario_id": "demo_incident_1_customer_schema", "incident_id": inc1_id},
            json={"action_id": "restart_pipeline", "human_approved": True},
        ).json()
        print("[2] Simulated Restart Result:", r1["status"])
        client.post(
            f"/api/incidents/{inc1_id}/attempts",
            json={
                "action": "Restart Customer ETL Pipeline",
                "reason": "Check whether failure is transient",
                "result": "FAILED",
                "notes": r1["error_message"] or "Restart failed again",
                "retain_to_memory": True,
            },
        ).raise_for_status()

        # 3. Simulate Attempt 2: Update mapping -> SUCCESS
        r2 = client.post(
            "/api/pipelines/customer_etl/actions",
            params={"scenario_id": "demo_incident_1_customer_schema", "incident_id": inc1_id},
            json={"action_id": "update_mapping", "human_approved": True},
        ).json()
        print("[3] Simulated Mapping Update Result:", r2["status"])
        client.post(
            f"/api/incidents/{inc1_id}/resolution",
            json={
                "root_cause": "Source column customer_email was renamed to email_address.",
                "fix_description": "Updated source-to-target column mapping to email_address.",
                "verification_status": "ENGINEER_VERIFIED",
                "outcome": "SUCCESS",
                "retain_to_memory": True,
            },
        ).raise_for_status()
        client.post(f"/api/incidents/{inc1_id}/retain").raise_for_status()
        print(f"[4] Retained Incident 1 ({inc1_id}) in Hindsight.")

        # 4. Trigger Incident 2 (Orders ETL)
        t2 = client.post("/api/scenarios/demo_incident_2_orders_schema/trigger")
        t2.raise_for_status()
        inc2_id = t2.json()["incident"]["incident_id"]
        print(f"\n[5] Triggered Incident 2 (Orders ETL): {inc2_id}")

        # 5. Evaluate Memory OFF vs Memory ON
        ev = client.post("/api/evaluate", json={"incident_id": inc2_id}).json()
        print("\n=== MEMORY OFF ===")
        print("Action:", ev["memory_off"]["action"])
        print("Retrieved:", ev["memory_off"]["memory_retrieved"])
        print("\n=== MEMORY ON (Hindsight) ===")
        print("Action:", ev["memory_on"]["action"])
        print("Retrieved:", ev["memory_on"]["memory_retrieved"])
        print("Evidence Refs:", ev["memory_on"]["evidence_references"])
        print("Prior Failed Attempts:", ev["memory_on"]["prior_failed_attempts"])
        print("Reason:", ev["memory_on"]["reason"])

    return 0


if __name__ == "__main__":
    sys.exit(main())

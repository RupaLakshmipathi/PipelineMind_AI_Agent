"""Reproducible ETL/ELT simulation engine with human-approval safety gate."""

import uuid
from datetime import datetime, timezone
from typing import Any, Dict, List, Optional

from sqlalchemy.orm import Session

from app.db.models import SimulatedPipeline, SimulatedPipelineRun
from app.simulator.scenarios import SCENARIOS, SIMULATED_PIPELINES_SEED


def _utcnow() -> datetime:
    return datetime.now(timezone.utc)


def seed_simulated_pipelines(db: Session) -> None:
    """Idempotently seed simulated ETL/ELT pipelines without overwriting existing run history."""
    for item in SIMULATED_PIPELINES_SEED:
        existing = db.get(SimulatedPipeline, item["pipeline_id"])
        if existing is None:
            db.add(
                SimulatedPipeline(
                    pipeline_id=item["pipeline_id"],
                    pipeline_name=item["pipeline_name"],
                    pipeline_type=item["pipeline_type"],
                    environment=item["environment"],
                    source_system=item["source_system"],
                    destination_system=item["destination_system"],
                    status=item["status"],
                    config_state=dict(item["config_state"]),
                    total_runs=item["total_runs"],
                    successful_runs=item["successful_runs"],
                    failed_runs=item["failed_runs"],
                    last_run_at=_utcnow(),
                    is_simulated=True,
                )
            )
    db.commit()


def list_scenarios() -> List[Dict[str, Any]]:
    """Return all deterministic failure scenarios."""
    return list(SCENARIOS.values())


def get_scenario(scenario_id: str) -> Optional[Dict[str, Any]]:
    return SCENARIOS.get(scenario_id)


def record_simulated_failure_run(
    db: Session,
    scenario_id: str,
    incident_id: str,
) -> Optional[SimulatedPipelineRun]:
    """Record a simulated failing run for a scenario."""
    scenario = SCENARIOS.get(scenario_id)
    if not scenario:
        return None
    seed_simulated_pipelines(db)
    pipeline = db.get(SimulatedPipeline, scenario["pipeline_id"])
    if not pipeline:
        return None

    now = _utcnow()
    pipeline.status = "FAILED"
    pipeline.total_runs += 1
    pipeline.failed_runs += 1
    pipeline.last_run_at = now
    pipeline.last_error = scenario["error_message"]

    # Reset config state to failing initial state for reproducible demos
    for seed_item in SIMULATED_PIPELINES_SEED:
        if seed_item["pipeline_id"] == pipeline.pipeline_id:
            pipeline.config_state = dict(seed_item["config_state"])
            break

    run = SimulatedPipelineRun(
        run_id=f"RUN-{uuid.uuid4().hex[:8].upper()}",
        pipeline_id=pipeline.pipeline_id,
        scenario_id=scenario_id,
        status="FAILED",
        log_output=scenario["log_content"],
        error_message=scenario["error_message"],
        incident_id=incident_id,
        is_simulated=True,
        started_at=now,
        finished_at=now,
    )
    db.add(run)
    db.commit()
    db.refresh(run)
    return run


def execute_simulated_action(
    db: Session,
    pipeline_id: str,
    action_id: str,
    human_approved: bool,
    scenario_id: Optional[str] = None,
    incident_id: Optional[str] = None,
) -> Dict[str, Any]:
    """
    Execute a deterministic troubleshooting or remediation action on a simulated pipeline.
    Requires explicit human_approved=True (Safety NFR-08 / BR-10).
    """
    if not human_approved:
        raise PermissionError(
            "Explicit engineer approval (human_approved=true) is required before executing simulated actions."
        )

    seed_simulated_pipelines(db)
    pipeline = db.get(SimulatedPipeline, pipeline_id)
    if not pipeline:
        raise KeyError(f"Simulated pipeline '{pipeline_id}' not found.")

    now = _utcnow()
    cfg = dict(pipeline.config_state or {})
    status_result = "FAILED"
    error_message: Optional[str] = None
    log_lines: List[str] = []

    if pipeline_id == "customer_etl":
        if action_id == "restart_pipeline" and not cfg.get("mapping_fixed"):
            status_result = "FAILED"
            error_message = "ColumnNotFoundException: customer_email does not exist."
            log_lines = [
                f"{now.isoformat()} INFO  pipeline=customer_etl action=restart_pipeline Re-running with mapping {cfg.get('column_mapping')}",
                f"{now.isoformat()} ERROR pipeline=customer_etl {error_message}",
                f"{now.isoformat()} ERROR pipeline=customer_etl status=FAILED (restart did not resolve schema mismatch)",
            ]
        elif action_id == "update_mapping":
            cfg["column_mapping"] = {"email_address": "email"}
            cfg["mapping_fixed"] = True
            pipeline.config_state = cfg
            status_result = "SUCCESS"
            log_lines = [
                f"{now.isoformat()} INFO  pipeline=customer_etl action=update_mapping Updated mapping to {{'email_address': 'email'}}",
                f"{now.isoformat()} INFO  pipeline=customer_etl task=extract_customer_records Extracted 1,420 rows from crm.customers",
                f"{now.isoformat()} INFO  pipeline=customer_etl task=load_warehouse Loaded 1,420 rows into warehouse_customers",
                f"{now.isoformat()} INFO  pipeline=customer_etl status=SUCCESS",
            ]
        else:
            raise ValueError(f"Unsupported action '{action_id}' for pipeline '{pipeline_id}'.")

    elif pipeline_id == "orders_etl":
        if action_id == "restart_pipeline" and not cfg.get("mapping_fixed"):
            status_result = "FAILED"
            error_message = "SchemaMismatchError: Expected order_email but received email_address."
            log_lines = [
                f"{now.isoformat()} INFO  pipeline=orders_etl action=restart_pipeline Re-running with mapping {cfg.get('column_mapping')}",
                f"{now.isoformat()} ERROR pipeline=orders_etl {error_message}",
                f"{now.isoformat()} ERROR pipeline=orders_etl status=FAILED (restart did not resolve schema mismatch)",
            ]
        elif action_id == "update_mapping":
            cfg["column_mapping"] = {"email_address": "customer_email"}
            cfg["mapping_fixed"] = True
            pipeline.config_state = cfg
            status_result = "SUCCESS"
            log_lines = [
                f"{now.isoformat()} INFO  pipeline=orders_etl action=update_mapping Updated mapping to {{'email_address': 'customer_email'}}",
                f"{now.isoformat()} INFO  pipeline=orders_etl task=validate_orders_schema Schema validation passed",
                f"{now.isoformat()} INFO  pipeline=orders_etl task=load_warehouse Loaded 3,890 rows into warehouse_orders",
                f"{now.isoformat()} INFO  pipeline=orders_etl status=SUCCESS",
            ]
        else:
            raise ValueError(f"Unsupported action '{action_id}' for pipeline '{pipeline_id}'.")

    elif pipeline_id == "billing_elt":
        if action_id == "restart_pipeline" and not cfg.get("upstream_ready"):
            status_result = "FAILED"
            error_message = "DataValidationError: 0 rows extracted from billing_s3_export partition 2026-12-17 (expected >= 500)."
            log_lines = [
                f"{now.isoformat()} INFO  pipeline=billing_elt action=restart_pipeline Window={cfg.get('partition_window')}",
                f"{now.isoformat()} ERROR pipeline=billing_elt {error_message}",
            ]
        elif action_id == "adjust_extraction_window":
            cfg["partition_window"] = "00:00Z-03:00Z"
            cfg["upstream_ready"] = True
            pipeline.config_state = cfg
            status_result = "SUCCESS"
            log_lines = [
                f"{now.isoformat()} INFO  pipeline=billing_elt action=adjust_extraction_window Expanded window to 00:00Z-03:00Z",
                f"{now.isoformat()} INFO  pipeline=billing_elt task=extract_billing_partition Extracted 1,140 billing records",
                f"{now.isoformat()} INFO  pipeline=billing_elt status=SUCCESS",
            ]
        else:
            raise ValueError(f"Unsupported action '{action_id}' for pipeline '{pipeline_id}'.")

    elif pipeline_id == "inventory_api_ingest":
        if action_id == "immediate_retry" and not cfg.get("backoff_enabled"):
            status_result = "FAILED"
            error_message = "HTTPError 429: Too Many Requests - API rate limit exceeded (Retry-After: 60)."
            log_lines = [
                f"{now.isoformat()} INFO  pipeline=inventory_api_ingest action=immediate_retry Concurrency={cfg.get('concurrency')}",
                f"{now.isoformat()} ERROR pipeline=inventory_api_ingest {error_message}",
            ]
        elif action_id == "enable_backoff":
            cfg["concurrency"] = 4
            cfg["backoff_enabled"] = True
            pipeline.config_state = cfg
            status_result = "SUCCESS"
            log_lines = [
                f"{now.isoformat()} INFO  pipeline=inventory_api_ingest action=enable_backoff Set concurrency=4 and exponential backoff=True",
                f"{now.isoformat()} INFO  pipeline=inventory_api_ingest task=fetch_inventory_batches Ingested 840 SKU updates with 0 rate-limit failures",
                f"{now.isoformat()} INFO  pipeline=inventory_api_ingest status=SUCCESS",
            ]
        else:
            raise ValueError(f"Unsupported action '{action_id}' for pipeline '{pipeline_id}'.")

    elif pipeline_id == "analytics_dbt":
        if action_id == "update_mapping" and not cfg.get("flattener_updated"):
            status_result = "FAILED"
            error_message = "SchemaMismatchError: Column customer_email still missing; upstream API v2 payload nested at customer.contact.email."
            log_lines = [
                f"{now.isoformat()} INFO  pipeline=analytics_dbt action=update_mapping Column mapping already set",
                f"{now.isoformat()} ERROR pipeline=analytics_dbt {error_message}",
            ]
        elif action_id == "update_api_v2_flattener":
            cfg["flattener_updated"] = True
            pipeline.config_state = cfg
            status_result = "SUCCESS"
            log_lines = [
                f"{now.isoformat()} INFO  pipeline=analytics_dbt action=update_api_v2_flattener Updated JSON path to customer.contact.email",
                f"{now.isoformat()} INFO  pipeline=analytics_dbt task=dbt_run Built mart_revenue (2,650 rows, all schema tests passed)",
                f"{now.isoformat()} INFO  pipeline=analytics_dbt status=SUCCESS",
            ]
        else:
            raise ValueError(f"Unsupported action '{action_id}' for pipeline '{pipeline_id}'.")

    else:
        raise ValueError(f"No simulation actions registered for pipeline '{pipeline_id}'.")

    pipeline.total_runs += 1
    pipeline.last_run_at = now
    if status_result == "SUCCESS":
        pipeline.status = "HEALTHY"
        pipeline.successful_runs += 1
        pipeline.last_error = None
    else:
        pipeline.status = "FAILED"
        pipeline.failed_runs += 1
        pipeline.last_error = error_message

    run = SimulatedPipelineRun(
        run_id=f"RUN-{uuid.uuid4().hex[:8].upper()}",
        pipeline_id=pipeline_id,
        scenario_id=scenario_id,
        status=status_result,
        log_output="\n".join(log_lines),
        error_message=error_message,
        incident_id=incident_id,
        is_simulated=True,
        started_at=now,
        finished_at=now,
    )
    db.add(run)
    db.commit()
    db.refresh(run)

    return {
        "run_id": run.run_id,
        "pipeline_id": pipeline_id,
        "action_id": action_id,
        "status": status_result,
        "error_message": error_message,
        "log_output": run.log_output,
        "pipeline_status": pipeline.status,
        "config_state": pipeline.config_state,
        "is_simulated": True,
    }

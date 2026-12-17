"""Deterministic, reproducible ETL/ELT failure scenarios for PipelineMind AI."""

from typing import Any, Dict, List

SIMULATED_PIPELINES_SEED: List[Dict[str, Any]] = [
    {
        "pipeline_id": "customer_etl",
        "pipeline_name": "Customer ETL Pipeline",
        "pipeline_type": "ETL",
        "environment": "development",
        "source_system": "crm_postgres",
        "destination_system": "warehouse_customers",
        "status": "HEALTHY",
        "config_state": {
            "source_table": "crm.customers",
            "expected_source_column": "customer_email",
            "actual_source_columns": ["customer_id", "full_name", "email_address", "updated_at"],
            "column_mapping": {"customer_email": "email"},
            "mapping_fixed": False,
        },
        "total_runs": 14,
        "successful_runs": 14,
        "failed_runs": 0,
    },
    {
        "pipeline_id": "orders_etl",
        "pipeline_name": "Orders ETL Pipeline",
        "pipeline_type": "ETL",
        "environment": "development",
        "source_system": "orders_postgres",
        "destination_system": "warehouse_orders",
        "status": "HEALTHY",
        "config_state": {
            "source_table": "sales.orders",
            "expected_source_column": "order_email",
            "actual_source_columns": ["order_id", "email_address", "order_total", "created_at"],
            "column_mapping": {"order_email": "customer_email"},
            "mapping_fixed": False,
        },
        "total_runs": 22,
        "successful_runs": 22,
        "failed_runs": 0,
    },
    {
        "pipeline_id": "billing_elt",
        "pipeline_name": "Billing Sync ELT",
        "pipeline_type": "ELT",
        "environment": "staging",
        "source_system": "billing_s3_export",
        "destination_system": "warehouse_billing",
        "status": "HEALTHY",
        "config_state": {
            "partition_window": "00:00Z-01:00Z",
            "upstream_ready": False,
            "min_expected_rows": 500,
        },
        "total_runs": 19,
        "successful_runs": 19,
        "failed_runs": 0,
    },
    {
        "pipeline_id": "inventory_api_ingest",
        "pipeline_name": "Inventory API Ingest",
        "pipeline_type": "API_INGEST",
        "environment": "staging",
        "source_system": "vendor_inventory_rest_api",
        "destination_system": "staging_inventory",
        "status": "HEALTHY",
        "config_state": {
            "concurrency": 16,
            "backoff_enabled": False,
            "rate_limit_rpm": 60,
        },
        "total_runs": 31,
        "successful_runs": 31,
        "failed_runs": 0,
    },
    {
        "pipeline_id": "analytics_dbt",
        "pipeline_name": "Analytics Transform dbt",
        "pipeline_type": "DBT",
        "environment": "staging",
        "source_system": "orders_api_v2_staging",
        "destination_system": "mart_revenue",
        "status": "HEALTHY",
        "config_state": {
            "api_contract_version": "v2_nested",
            "flattener_updated": False,
            "column_mapping": {"email_address": "customer_email"},
        },
        "total_runs": 18,
        "successful_runs": 18,
        "failed_runs": 0,
    },
]


SCENARIOS: Dict[str, Dict[str, Any]] = {
    "demo_incident_1_customer_schema": {
        "scenario_id": "demo_incident_1_customer_schema",
        "name": "Demo Incident 1: Customer ETL Schema Mismatch (Teach Agent)",
        "pipeline_id": "customer_etl",
        "pipeline_name": "Customer ETL Pipeline",
        "pipeline_type": "ETL",
        "environment": "development",
        "source_system": "crm_postgres",
        "destination_system": "warehouse_customers",
        "title": "Customer ETL failed: ColumnNotFoundException customer_email",
        "description": (
            "Synthetic Demo Incident 1: Customer ETL Pipeline failed during extraction "
            "because source column customer_email was renamed to email_address."
        ),
        "error_message": "ColumnNotFoundException: customer_email does not exist.",
        "expected_category": "SCHEMA_MISMATCH",
        "expected_root_cause": "Source column customer_email was renamed to email_address in crm.customers.",
        "log_content": (
            "2026-12-17T09:14:02Z INFO  pipeline=customer_etl task=extract_customer_records Starting extraction from crm.customers\n"
            "2026-12-17T09:14:03Z INFO  pipeline=customer_etl task=extract_customer_records Loading column mapping: {'customer_email': 'email'}\n"
            "2026-12-17T09:14:04Z ERROR pipeline=customer_etl task=extract_customer_records ColumnNotFoundException: customer_email does not exist.\n"
            "2026-12-17T09:14:04Z DEBUG pipeline=customer_etl task=extract_customer_records Available source columns detected: ['customer_id', 'full_name', 'email_address', 'updated_at']\n"
            "2026-12-17T09:14:04Z ERROR pipeline=customer_etl status=FAILED exit_code=1"
        ),
        "available_actions": [
            {
                "action_id": "restart_pipeline",
                "label": "Attempt 1: Restart Customer ETL Pipeline",
                "description": "Re-run the pipeline without modifying the source-to-target column mapping.",
                "requires_approval": True,
                "expected_outcome": "FAILED",
            },
            {
                "action_id": "update_mapping",
                "label": "Attempt 2: Update column mapping (customer_email -> email_address)",
                "description": "Update source-to-target field mapping to read email_address and re-run pipeline.",
                "requires_approval": True,
                "expected_outcome": "SUCCESS",
            },
        ],
    },
    "demo_incident_2_orders_schema": {
        "scenario_id": "demo_incident_2_orders_schema",
        "name": "Demo Incident 2: Orders ETL Schema Mismatch (Recall Memory)",
        "pipeline_id": "orders_etl",
        "pipeline_name": "Orders ETL Pipeline",
        "pipeline_type": "ETL",
        "environment": "development",
        "source_system": "orders_postgres",
        "destination_system": "warehouse_orders",
        "title": "Orders ETL failed: SchemaMismatchError order_email vs email_address",
        "description": (
            "Synthetic Demo Incident 2: Orders ETL Pipeline failed with a schema mismatch "
            "similar to the earlier Customer ETL incident."
        ),
        "error_message": "SchemaMismatchError: Expected order_email but received email_address.",
        "expected_category": "SCHEMA_MISMATCH",
        "expected_root_cause": "Source column order_email was renamed to email_address in sales.orders.",
        "log_content": (
            "2026-12-17T11:30:11Z INFO  pipeline=orders_etl task=validate_orders_schema Inspecting sales.orders source schema\n"
            "2026-12-17T11:30:12Z INFO  pipeline=orders_etl task=validate_orders_schema Configured mapping expects source column 'order_email'\n"
            "2026-12-17T11:30:12Z ERROR pipeline=orders_etl task=validate_orders_schema SchemaMismatchError: Expected order_email but received email_address.\n"
            "2026-12-17T11:30:12Z DEBUG pipeline=orders_etl task=validate_orders_schema Source columns present: ['order_id', 'email_address', 'order_total', 'created_at']\n"
            "2026-12-17T11:30:12Z ERROR pipeline=orders_etl status=FAILED exit_code=1"
        ),
        "available_actions": [
            {
                "action_id": "restart_pipeline",
                "label": "Restart Orders ETL Pipeline (unchanged config)",
                "description": "Re-run Orders ETL without updating mapping.",
                "requires_approval": True,
                "expected_outcome": "FAILED",
            },
            {
                "action_id": "update_mapping",
                "label": "Update Orders ETL column mapping (order_email -> email_address)",
                "description": "Align source-to-target mapping to email_address and re-run pipeline.",
                "requires_approval": True,
                "expected_outcome": "SUCCESS",
            },
        ],
    },
    "scenario_2_missing_data": {
        "scenario_id": "scenario_2_missing_data",
        "name": "Scenario 2: Missing Data in Billing Sync ELT",
        "pipeline_id": "billing_elt",
        "pipeline_name": "Billing Sync ELT",
        "pipeline_type": "ELT",
        "environment": "staging",
        "source_system": "billing_s3_export",
        "destination_system": "warehouse_billing",
        "title": "Billing Sync ELT failed: 0 rows extracted from source partition",
        "description": (
            "Synthetic Scenario 2: Billing Sync ELT extracted 0 records because the "
            "upstream export partition arrived after the scheduled extraction window."
        ),
        "error_message": "DataValidationError: 0 rows extracted from billing_s3_export partition 2026-12-17 (expected >= 500).",
        "expected_category": "MISSING_DATA",
        "expected_root_cause": "Upstream billing export partition arrived late outside the 00:00Z-01:00Z extraction window.",
        "log_content": (
            "2026-12-17T01:05:00Z INFO  pipeline=billing_elt task=extract_billing_partition Scanning s3://synthetic-billing/dt=2026-12-17/\n"
            "2026-12-17T01:05:02Z WARN  pipeline=billing_elt task=extract_billing_partition Row count 0 in window 00:00Z-01:00Z\n"
            "2026-12-17T01:05:03Z ERROR pipeline=billing_elt task=validate_row_count DataValidationError: 0 rows extracted; missing data in source partition 2026-12-17 (expected >= 500).\n"
            "2026-12-17T01:05:03Z ERROR pipeline=billing_elt status=FAILED exit_code=2"
        ),
        "available_actions": [
            {
                "action_id": "restart_pipeline",
                "label": "Restart Billing Sync immediately",
                "description": "Re-run with the same narrow extraction window.",
                "requires_approval": True,
                "expected_outcome": "FAILED",
            },
            {
                "action_id": "adjust_extraction_window",
                "label": "Widen extraction window & validate upstream partition",
                "description": "Validate partition readiness and re-run with expanded window 00:00Z-03:00Z.",
                "requires_approval": True,
                "expected_outcome": "SUCCESS",
            },
        ],
    },
    "scenario_3_api_rate_limit": {
        "scenario_id": "scenario_3_api_rate_limit",
        "name": "Scenario 3: Inventory API Rate Limit (HTTP 429)",
        "pipeline_id": "inventory_api_ingest",
        "pipeline_name": "Inventory API Ingest",
        "pipeline_type": "API_INGEST",
        "environment": "staging",
        "source_system": "vendor_inventory_rest_api",
        "destination_system": "staging_inventory",
        "title": "Inventory API Ingest failed: HTTP 429 Too Many Requests",
        "description": (
            "Synthetic Scenario 3: External REST API returned HTTP 429 due to high "
            "worker concurrency without exponential backoff."
        ),
        "error_message": "HTTPError 429: Too Many Requests - API rate limit exceeded (Retry-After: 60).",
        "expected_category": "API_FAILURE",
        "expected_root_cause": "High concurrency (16 workers) exceeded 60 RPM API quota without exponential backoff.",
        "log_content": (
            "2026-12-17T04:12:18Z INFO  pipeline=inventory_api_ingest task=fetch_inventory_batches Starting sync with concurrency=16\n"
            "2026-12-17T04:12:20Z WARN  pipeline=inventory_api_ingest task=fetch_inventory_batches HTTP 429 received on batch 4/20; Retry-After: 60\n"
            "2026-12-17T04:12:21Z ERROR pipeline=inventory_api_ingest task=fetch_inventory_batches HTTPError 429: Too Many Requests - API rate limit exceeded without backoff policy.\n"
            "2026-12-17T04:12:21Z ERROR pipeline=inventory_api_ingest status=FAILED exit_code=429"
        ),
        "available_actions": [
            {
                "action_id": "immediate_retry",
                "label": "Retry API ingest immediately at concurrency=16",
                "description": "Re-run without changing concurrency or adding backoff.",
                "requires_approval": True,
                "expected_outcome": "FAILED",
            },
            {
                "action_id": "enable_backoff",
                "label": "Enable exponential backoff & cap concurrency to 4",
                "description": "Configure Retry-After honoring, exponential backoff, and concurrency=4.",
                "requires_approval": True,
                "expected_outcome": "SUCCESS",
            },
        ],
    },
    "scenario_4_changed_condition": {
        "scenario_id": "scenario_4_changed_condition",
        "name": "Scenario 4: Changed Condition — Upstream API v2 Contract Break",
        "pipeline_id": "analytics_dbt",
        "pipeline_name": "Analytics Transform dbt",
        "pipeline_type": "DBT",
        "environment": "staging",
        "source_system": "orders_api_v2_staging",
        "destination_system": "mart_revenue",
        "title": "Analytics dbt failed: customer_email missing despite mapping update (API v2 contract change)",
        "description": (
            "Synthetic Knowledge Evolution Scenario: Error looks like a simple renamed column, "
            "but column mapping is already updated; upstream API v2 moved email into a nested JSON object."
        ),
        "error_message": "SchemaMismatchError: Column customer_email not found; upstream API v2 contract changed to nested payload customer.contact.email.",
        "expected_category": "SCHEMA_MISMATCH",
        "expected_root_cause": "Upstream API v2 changed JSON contract from flat field to nested object customer.contact.email; simple column rename mapping does not fix it.",
        "log_content": (
            "2026-12-17T13:02:44Z INFO  pipeline=analytics_dbt task=flatten_orders_v2 Reading orders_api_v2_staging\n"
            "2026-12-17T13:02:45Z INFO  pipeline=analytics_dbt task=flatten_orders_v2 Column mapping already includes {'email_address': 'customer_email'}\n"
            "2026-12-17T13:02:45Z ERROR pipeline=analytics_dbt task=flatten_orders_v2 SchemaMismatchError: Column customer_email not found in flattened staging table.\n"
            "2026-12-17T13:02:45Z WARN  pipeline=analytics_dbt task=flatten_orders_v2 Upstream API v2 contract change detected: email moved to nested customer.contact.email\n"
            "2026-12-17T13:02:45Z ERROR pipeline=analytics_dbt status=FAILED exit_code=1"
        ),
        "available_actions": [
            {
                "action_id": "update_mapping",
                "label": "Apply simple column rename mapping",
                "description": "Try applying the previous column-rename mapping fix.",
                "requires_approval": True,
                "expected_outcome": "FAILED",
            },
            {
                "action_id": "update_api_v2_flattener",
                "label": "Update staging JSON flattener for API v2 nested contract",
                "description": "Extract customer.contact.email in the staging parser after contract review.",
                "requires_approval": True,
                "expected_outcome": "SUCCESS",
            },
        ],
    },
}

"""
AWS Lambda Auto-Start Function for Momento Worker (Phase 4).

Triggered by Supabase Database Webhook (public.jobs INSERT) and a 10-minute
pg_cron safety net via Lambda Function URL.

Security & Idempotency:
- Verifies constant-time HMAC match on the `x-wake-secret` HTTP header.
- Requires only ec2:DescribeInstances and ec2:StartInstances (scoped to INSTANCE_ID ARN).
- Starts the instance only when current state == "stopped".
"""
import hmac
import json
import os
from typing import Any, Dict

import boto3
from botocore.exceptions import ClientError


def _json_response(status_code: int, payload: Dict[str, Any]) -> Dict[str, Any]:
    return {
        "statusCode": status_code,
        "headers": {"Content-Type": "application/json"},
        "body": json.dumps(payload),
    }


def _get_header_ci(headers: Dict[str, Any], target_name: str) -> str:
    target_lower = target_name.lower()
    for key, value in headers.items():
        if str(key).lower() == target_lower and value is not None:
            return str(value)
    return ""


def lambda_handler(event: Dict[str, Any], _context: Any) -> Dict[str, Any]:
    expected_secret = os.environ.get("WAKE_SECRET", "")
    instance_id = os.environ.get("INSTANCE_ID", "")
    region = os.environ.get("AWS_REGION", "ap-southeast-2")

    if not expected_secret or not instance_id:
        return _json_response(
            500,
            {"error": "lambda_misconfigured", "detail": "WAKE_SECRET and INSTANCE_ID must be set"},
        )

    headers = event.get("headers") or {}
    provided_secret = _get_header_ci(headers, "x-wake-secret")
    if not provided_secret or not hmac.compare_digest(provided_secret, expected_secret):
        return _json_response(401, {"error": "unauthorized"})

    ec2 = boto3.client("ec2", region_name=region)

    try:
        desc = ec2.describe_instances(InstanceIds=[instance_id])
        reservations = desc.get("Reservations") or []
        if not reservations or not reservations[0].get("Instances"):
            return _json_response(404, {"error": "instance_not_found", "instance_id": instance_id})

        state = reservations[0]["Instances"][0]["State"]["Name"]

        if state == "stopped":
            ec2.start_instances(InstanceIds=[instance_id])
            return _json_response(
                200,
                {
                    "action": "started",
                    "previous_state": state,
                    "instance_id": instance_id,
                },
            )

        if state == "stopping":
            return _json_response(
                202,
                {
                    "action": "retry_needed",
                    "state": state,
                    "instance_id": instance_id,
                },
            )

        return _json_response(
            200,
            {
                "action": "noop",
                "state": state,
                "instance_id": instance_id,
            },
        )
    except ClientError as exc:
        code = exc.response.get("Error", {}).get("Code", "ClientError")
        return _json_response(500, {"error": code, "message": str(exc)})

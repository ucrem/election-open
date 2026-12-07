"""Shared validation and reporting for offline publication gates."""

from dataclasses import dataclass, field
from datetime import date
import json
import math
import re
import unicodedata


def canonical_label(value):
    return "".join(
        character for character in unicodedata.normalize("NFKD", value.casefold())
        if character.isalnum()
    )


def iso_date(value):
    if isinstance(value, str) and re.fullmatch(r"[0-9]{4}-[0-9]{2}-[0-9]{2}", value):
        return date.fromisoformat(value)
    raise ValueError(f"Expected an ISO calendar date, got {value!r}")


def percent(value):
    return type(value) in (float, int) and 0 <= value <= 100


def positive_integer(value):
    return type(value) is int and value > 0


def valid_total(values, tolerance):
    return bool(values) and all(map(percent, values)) and abs(math.fsum(values) - 100) <= tolerance


@dataclass
class QualityReport:
    as_of: date
    counts: dict = field(default_factory=dict)
    findings: list = field(default_factory=list)

    def add(self, severity, code, location, message):
        self.findings.append(dict(severity=severity, code=code, location=location, message=message))

    def require(self, condition, code, location, message):
        if not condition:
            self.add("error", code, location, message)
        return condition

    def warn(self, code, location, message):
        self.add("warning", code, location, message)

    @property
    def valid(self):
        return all(item["severity"] != "error" for item in self.findings)

    def to_json(self):
        return json.dumps({
            "schemaVersion": 1, "asOf": self.as_of.isoformat(), "valid": self.valid,
            "counts": self.counts, "findings": self.findings,
        }, ensure_ascii=False, indent=2) + "\n"

    def to_markdown(self):
        errors = sum(item["severity"] == "error" for item in self.findings)
        lines = [
            "## Publication data quality",
            "",
            f"{self.as_of.isoformat()} · {errors} errors · {len(self.findings) - errors} warnings",
            "",
            *(f"- {key}: {value}" for key, value in self.counts.items()),
            "",
        ]
        for item in self.findings:
            message = " ".join(item["message"].split())
            lines.append(f"- **{item['severity']} · {item['code']}** ({item['location']}) — {message}")
        return "\n".join(lines) + "\n"

"""Validate the IFC teaching examples against the IFC 4.3 schema with IfcOpenShell.

Usage: python scripts/validate-ifc.py public/examples/*.ifc
Requires: pip install ifcopenshell
Checks schema conformance (types, attribute counts, mandatory attributes, inverse
cardinalities, WHERE rules) and that every GlobalId is unique.
"""

import sys

import ifcopenshell
import ifcopenshell.validate


def check(path: str) -> int:
    f = ifcopenshell.open(path)
    logger = ifcopenshell.validate.json_logger()
    ifcopenshell.validate.validate(f, logger, express_rules=True)
    problems = list(logger.statements)
    ids = [e.GlobalId for e in f.by_type("IfcRoot")]
    if len(ids) != len(set(ids)):
        problems.append({"message": "Duplicate GlobalId"})
    status = "OK" if not problems else f"{len(problems)} problem(s)"
    print(f"{path}: schema {f.schema_identifier}, {len(list(f))} entities - {status}")
    for p in problems:
        print("   ", p.get("message"), p.get("instance", ""))
    return len(problems)


if __name__ == "__main__":
    total = sum(check(p) for p in sys.argv[1:])
    sys.exit(1 if total else 0)

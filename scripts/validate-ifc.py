"""Validate the IFC and IDS teaching examples with IfcOpenShell.

Usage:
    python scripts/validate-ifc.py                 # checks everything in public/examples
    python scripts/validate-ifc.py a.ifc b.ifc     # checks the given IFC files only

Requires: pip install ifcopenshell ifctester pytest
(ifcopenshell's full validation imports pytest internals.)

For each IFC file it checks schema conformance (types, attribute counts,
mandatory attributes, inverse cardinalities and EXPRESS WHERE rules) and that
every GlobalId is unique. Each IDS file is then checked against the IFC file
named in IDS_TARGETS, and must pass.
"""

import glob
import os
import sys

import ifcopenshell
import ifcopenshell.validate

EXAMPLES = os.path.join(os.path.dirname(__file__), "..", "public", "examples")
IDS_TARGETS = {"beams-loadbearing.ids": "minimal-bridge.ifc"}


def check_ifc(path: str) -> int:
    f = ifcopenshell.open(path)
    logger = ifcopenshell.validate.json_logger()
    ifcopenshell.validate.validate(f, logger, express_rules=True)
    problems = list(logger.statements)
    ids = [e.GlobalId for e in f.by_type("IfcRoot")]
    if len(ids) != len(set(ids)):
        problems.append({"message": "Duplicate GlobalId"})
    status = "OK" if not problems else f"{len(problems)} problem(s)"
    print(f"{os.path.basename(path)}: schema {f.schema_identifier}, {len(list(f))} entities - {status}")
    for p in problems:
        print("   ", p.get("message"), p.get("instance", ""))
    return len(problems)


def check_ids(ids_path: str, ifc_path: str) -> int:
    from ifctester import ids

    spec = ids.open(ids_path, validate=True)  # validates the XML against the IDS schema
    spec.validate(ifcopenshell.open(ifc_path))
    failed = 0
    for s in spec.specifications:
        print(f"{os.path.basename(ids_path)} on {os.path.basename(ifc_path)}: '{s.name}' - {'PASS' if s.status else 'FAIL'}")
        failed += 0 if s.status else 1
    return failed


if __name__ == "__main__":
    if len(sys.argv) > 1:
        total = sum(check_ifc(p) for p in sys.argv[1:])
    else:
        total = sum(check_ifc(p) for p in sorted(glob.glob(os.path.join(EXAMPLES, "*.ifc"))))
        for ids_file, ifc_file in IDS_TARGETS.items():
            total += check_ids(os.path.join(EXAMPLES, ids_file), os.path.join(EXAMPLES, ifc_file))
    sys.exit(1 if total else 0)

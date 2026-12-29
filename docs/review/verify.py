"""Reproduce the static counts in the repository review with two local Git clones.

No network, imports from either project, database access or output files.
Usage: python docs/review/verify.py ../wtt_refactored
"""
from __future__ import annotations

import argparse
import ast
import csv
import io
import json
import re
import subprocess
from collections import Counter
from pathlib import Path

A = "d89026fac563b65101842f3f8f39ee6e61904b71"
B21 = "ef53738f2dcfc69915d54f799d2c4ba72aabb9ae"
B22 = "313c843975f97388f932a5b6cd4ddef4ad36f5e0"


class Snapshot:
    def __init__(self, root: Path, sha: str):
        self.root, self.sha = root.resolve(), sha

    def read(self, path: str) -> bytes:
        result = subprocess.run(
            ["git", "--no-lazy-fetch", "-C", str(self.root),
             "cat-file", "blob", self.sha + ":" + path],
            capture_output=True, check=False,
        )
        if result.returncode:
            raise SystemExit(
                f"Cannot read {self.sha[:8]}:{path}. Check the repository, "
                "local history and Git support for --no-lazy-fetch."
            )
        return result.stdout

    def text(self, path: str) -> str:
        return self.read(path).decode("utf-8-sig")

    def data(self, path: str):
        return json.loads(self.text("data/" + path + ".json"))

    def tables(self, paths: list[str]) -> int:
        # Count distinct declared business tables, excluding temporary migration tables.
        return len({
            name for path in paths
            for name in re.findall(r"CREATE TABLE IF NOT EXISTS (\w+)", self.text(path))
        })


def inspect_a(repo: Snapshot):
    paths = json.loads(repo.text("tests/baseline/openapi-baseline.json"))["paths"]
    methods = {"get", "post", "delete", "put", "patch", "options", "head", "trace"}
    api_paths = [p for p in paths if p.startswith("/api/")]
    print("A OpenAPI paths / API paths / HTTP operations (including pages):",
          len(paths), len(api_paths), sum(len(methods.intersection(v)) for v in paths.values()))
    print("A other paths:", sorted(set(paths) - set(api_paths)))
    print("A distinct table declarations:", repo.tables([
        "app/core/db.py", "app/services/agent_testbench.py",
        "app/services/long_term_memory.py", "app/services/source_feedback.py",
    ]))
    for name in ("test_frontend_contract", "test_openapi_contract"):
        tests = ast.parse(repo.text(f"tests/{name}.py"))
        print("A", name, "test functions:", sum(
            isinstance(n, ast.FunctionDef) and n.name.startswith("test_") for n in tests.body
        ))
    rows = list(csv.DictReader(io.StringIO(repo.text("data/city-packs/chengdu/attractions.csv"))))
    print("A Chengdu rows / rows with both coordinates:", len(rows),
          sum(bool(r["lon"].strip() and r["lat"].strip()) for r in rows))

    # Parse the two literal declarations only. Never run the other project's code.
    declarations = {n.targets[0].id: n.value
                    for n in ast.parse(repo.text("app/services/city_pack.py")).body
                    if isinstance(n, ast.Assign) and isinstance(n.targets[0], ast.Name)}
    fields = ast.literal_eval(declarations["_MANDATORY_ROW_FIELDS"])["attractions"]
    levels = declarations["LEVELS"]
    if not (isinstance(levels, ast.Call) and isinstance(levels.func, ast.Name)
            and levels.func.id == "frozenset" and len(levels.args) == 1):
        raise SystemExit("Unexpected city pack definition")
    valid = ast.literal_eval(levels.args[0])
    print("A required fields / allowed levels:", fields, sorted(valid))
    return fields, valid


def inspect_b(repo: Snapshot, fields, valid):
    print("\nB", repo.sha[:8])
    routes = set(re.findall(r"path === '(/api/[^']+)'", repo.text("server/main.mjs")))
    print("B explicit API paths / business tables:", len(routes), repo.tables(["server/store.mjs"]))
    print("B offline bytes:", len(repo.read("行遇-离线体验.html")))
    places, photos = repo.data("beijing"), repo.data("photos")
    ids = {row["id"] for row in places}
    if len(ids) != len(places) or ids != photos.keys():
        raise SystemExit("Place/photo IDs do not match")
    print("B unique place IDs / districts / stations:", len(ids),
          len({x["area"] for x in places}), len({x["station"] for x in places}))
    print("B photo metadata:", dict(sorted(Counter(p["license"] for p in photos.values()).items())))
    # Necessary condition only. An absent level does not prove a POI has no official rating.
    if "level" in fields:
        print("B rows with a usable level in the unmodified source:",
              sum(row.get("level") in valid for row in places), "/", len(places))
    evidence = repo.data("evidence")
    print("B direct evidence keys / records / IDs to resolve via catalog:",
          len(evidence), sum(map(len, evidence.values())), sorted(ids - evidence.keys()))
    if repo.sha == B22:
        reviews = repo.data("review-snapshots")
        sizes = [len(r["scores"]) for r in reviews["rows"].values()]
        print("B scored / records / two scores / unavailable:",
              len(sizes), sum(sizes), sizes.count(2), len(reviews["unavailable"]))


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("repo_a", type=Path, help="Local wtt_refactored clone")
    args = parser.parse_args()
    required, accepted = inspect_a(Snapshot(args.repo_a, A))
    for version in (B21, B22):
        inspect_b(Snapshot(Path(__file__).resolve().parents[2], version), required, accepted)

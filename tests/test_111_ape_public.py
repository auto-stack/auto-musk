"""PLAN-111 T-01 acceptance suite for the public APE execution probe.

Consumes the artifacts bound by the probe's own preparation stage only: no case
builds, compiles or links anything. Missing or stale preparation is a failure
that names the preparation command. Every case must finish within 10 seconds
including setup, child work and cleanup.

The probe (`harness/probes/ape-public/`) is NOT part of `harness/prepare.py`:
PLAN-111 §5 T-01 builds it with its own cargo command against the auto-lang
main checkout. The explicit pre-test build stage is (Windows):

    cargo build --offline --manifest-path harness/probes/ape-public/Cargo.toml ^
        --target-dir D:/autostack/plan-artifacts/plan-111/target
    D:/autostack/plan-artifacts/plan-111/target/debug/musk-ape-public-probe.exe ^
        prepare --out D:/autostack/plan-artifacts/plan-111/packages

The prepared `prepare.json` binds the probe binary sha256, the A/B Auto sources
and ABC bytes, the manifests and the control `.apepkg` by hash; `verify` refuses
stale inputs, and the cases here re-check those bindings against the files.
Default locations can be overridden with `MUSK_APE_PUBLIC_PROBE` and
`MUSK_APE_PUBLIC_PACKAGES`.

Expected outcome, decided by the upstream the probe was built against: since
auto-lang PLAN-1333 (commit `b5b5ae729d817535ca14157203bb02dff2cbd9f2`, which
admits `harness.tool/v1`) the full four-stage **pass** receipt is REQUIRED —
`verify` exits 0 with every stage ok. On an upstream older than that commit
the required outcome is instead the named block `ape_public_path_blocked` at
stage `new_point_admission` with the raw diagnostic
`Error::Compatibility("harness.tool/v1")`. The suite resolves which branch is
required by reading the upstream commit recorded in the receipt and checking
its ancestry over the admitting commit with `git merge-base --is-ancestor`
against the auto-lang checkout; when ancestry cannot be determined the case
fails with a clear message instead of silently accepting either branch. The
`tool.command/v1` control and the stage-1 bytecode execution must have
succeeded inside every receipt. Anything else fails.

Run:  python tests/test_111_ape_public.py -v
"""

from __future__ import annotations

import hashlib
import json
import os
import pathlib
import shutil
import subprocess
import sys
import tempfile
import time
import unittest

REPO_ROOT = pathlib.Path(__file__).resolve().parent.parent
SCRATCH = pathlib.Path(r"D:/autostack/plan-artifacts/plan-111")
DEFAULT_PROBE = SCRATCH / "target" / "debug" / "musk-ape-public-probe.exe"
DEFAULT_PACKAGES = SCRATCH / "packages"
LIMIT_SECONDS = 10.0
PREPARE_COMMAND = (
    "cargo build --offline --manifest-path harness/probes/ape-public/Cargo.toml "
    "--target-dir D:/autostack/plan-artifacts/plan-111/target && "
    "D:/autostack/plan-artifacts/plan-111/target/debug/musk-ape-public-probe.exe "
    "prepare --out D:/autostack/plan-artifacts/plan-111/packages"
)

PROBE = pathlib.Path(os.environ.get("MUSK_APE_PUBLIC_PROBE", DEFAULT_PROBE))
PACKAGES = pathlib.Path(os.environ.get("MUSK_APE_PUBLIC_PACKAGES", DEFAULT_PACKAGES))

PACKAGE_A = "musk-probe-a"
PACKAGE_B = "musk-probe-b"
PACKAGE_CONTROL = "musk-probe-control"
TOOL_POINT = "harness.tool/v1"
CONTROL_POINT = "tool.command/v1"
HOST_ID = "musk-harness"
BLOCK_DEBUG_PREFIX = "Compatibility("
APEPKG_MAGIC = b"APEPKG\x00\x02"
# The upstream commit that admitted the point (auto-lang PLAN-1333). A probe
# built against this commit or a descendant MUST produce the pass branch.
UPSTREAM_REPO = pathlib.Path("D:/autostack/auto-lang")
ADMIT_COMMIT = "b5b5ae729d817535ca14157203bb02dff2cbd9f2"


def upstream_requires_pass(test: unittest.TestCase, receipt_commit: str) -> bool:
    """True when the receipt's upstream commit admits `harness.tool/v1`.

    Ancestor-or-equal of ADMIT_COMMIT means the point is admitted and the
    pass branch is required. Not an ancestor means an older upstream and the
    named block is required. Anything undeterminable fails the case with a
    clear message — it never defaults to accepting both branches.
    """
    if not UPSTREAM_REPO.is_dir():
        test.fail(f"upstream auto-lang checkout missing: {UPSTREAM_REPO}")
    for commit, label in ((ADMIT_COMMIT, "the admitting commit"),
                          (receipt_commit, "the receipt's upstream commit")):
        proc = subprocess.run(
            ["git", "-C", str(UPSTREAM_REPO), "rev-parse", "--verify", f"{commit}^{{commit}}"],
            capture_output=True)
        if proc.returncode != 0:
            test.fail(f"cannot resolve {label} ({commit}) in {UPSTREAM_REPO}: "
                      f"{proc.stderr.decode(errors='replace').strip()}")
    proc = subprocess.run(
        ["git", "-C", str(UPSTREAM_REPO), "merge-base", "--is-ancestor",
         ADMIT_COMMIT, receipt_commit], capture_output=True)
    if proc.returncode == 0:
        return True
    if proc.returncode == 1:
        return False
    test.fail(f"ancestry of {receipt_commit} over the admitting commit is "
              f"undeterminable in {UPSTREAM_REPO}: "
              f"{proc.stderr.decode(errors='replace').strip()}")


def sha256_file(path: pathlib.Path) -> str:
    digest = hashlib.sha256()
    with path.open("rb") as handle:
        for chunk in iter(lambda: handle.read(1 << 20), b""):
            digest.update(chunk)
    return digest.hexdigest()


def parse_apepkg(path: pathlib.Path) -> dict:
    """Independent `.apepkg` reader: header JSON + payload entries by hash."""
    data = path.read_bytes()
    if data[:8] != APEPKG_MAGIC:
        raise AssertionError(f"{path.name}: wrong magic {data[:8]!r}")
    header_len = int.from_bytes(data[8:12], "little")
    header = json.loads(data[12:12 + header_len])
    entries = {}
    cursor = 12 + header_len
    for entry in header["entries"]:
        blob = data[cursor:cursor + entry["size"]]
        entries[entry["path"]] = blob
        assert hashlib.sha256(blob).hexdigest() == entry["sha256"], entry["path"]
        cursor += entry["size"]
    assert cursor == len(data), "trailing bytes in apepkg"
    return {"schema": header["schema"], "entries": entries}


class TimedCase(unittest.TestCase):
    """Records wall time per test (setup, body, assertions and cleanup)."""

    timings: dict[str, float] = {}

    def run(self, result=None):
        started = time.perf_counter()
        try:
            return super().run(result)
        finally:
            elapsed = time.perf_counter() - started
            type(self).timings[self.id().rsplit(".", 1)[-1]] = round(elapsed, 3)


class ProbeCase(TimedCase):
    """Cases consume the prepared probe binary and packages directory only."""

    @classmethod
    def setUpClass(cls):
        cls.preparation_error = None
        if not PROBE.is_file() or not PACKAGES.is_dir():
            cls.preparation_error = (
                f"prepared probe missing ({PROBE} or {PACKAGES}); run: {PREPARE_COMMAND}")
            return
        cls.prepare_json = json.loads(
            (PACKAGES / "prepare.json").read_text(encoding="utf-8"))
        if sha256_file(PROBE) != cls.prepare_json.get("probe_binary_sha256"):
            cls.preparation_error = (
                f"stale preparation: probe binary sha256 differs from prepare.json; "
                f"rerun: {PREPARE_COMMAND}")

    def setUp(self):
        if self.preparation_error:
            self.fail(f"preparation failure: {self.preparation_error}")
        self.tmp = pathlib.Path(tempfile.mkdtemp(prefix="plan111-"))

    def tearDown(self):
        shutil.rmtree(self.tmp, ignore_errors=True)

    def verify(self, packages: pathlib.Path | None = None) -> tuple[int, dict, str]:
        """Runs the prepared probe binary `verify` against a fresh home."""
        root = self.tmp / "home"
        cmd = [str(PROBE), "verify", "--root", str(root),
               "--packages", str(packages or PACKAGES)]
        proc = subprocess.run(cmd, capture_output=True, text=True,
                              encoding="utf-8", errors="replace", timeout=9)
        stdout = proc.stdout
        try:
            receipt = json.loads(stdout)
        except ValueError as exc:
            self.fail(f"verify did not print a receipt JSON: {exc}\n{stdout}{proc.stderr}")
        return proc.returncode, receipt, (root / "ape_public_receipt.json").read_text(
            encoding="utf-8")


class Receipt(ProbeCase):

    def test_v01_verify_reports_the_expected_public_path_outcome(self):
        """The probe's verdict matches exactly the branch the upstream requires."""
        code, receipt, file_text = self.verify()
        stages = receipt["stages"]
        outcome = receipt["outcome"]
        # Stage 1 must always hold: real generation, distinct bytes, executed
        # through the public bounded path with the fixture input.
        self.assertEqual(stages["real_generation"]["abc_a"]["output"], '{"text":"M1-A"}')
        self.assertEqual(stages["real_generation"]["abc_b"]["output"], '{"text":"M1-B"}')
        self.assertNotEqual(receipt["artifacts"]["abc_musk-probe-a_sha256"],
                            receipt["artifacts"]["abc_musk-probe-b_sha256"])
        # The receipt file carries the same JSON document as stdout.
        self.assertEqual(json.loads(file_text), receipt)

        # Which branch the contract requires is decided by the upstream the
        # probe recorded, not accepted loosely: at/after the admitting commit
        # the pass branch is mandatory, a regression to the block fails here.
        requires_pass = upstream_requires_pass(self, receipt["upstream"]["commit"])
        if requires_pass and outcome != "pass":
            self.fail(f"upstream {receipt['upstream']['commit']} admits "
                      f"{TOOL_POINT} (at/after {ADMIT_COMMIT}) but the probe did "
                      f"not pass: outcome={outcome} failing_stage="
                      f"{receipt['failing_stage']} diagnostic={receipt['diagnostic_debug']}")
        if not requires_pass and outcome != "ape_public_path_blocked":
            self.fail(f"upstream {receipt['upstream']['commit']} predates "
                      f"{ADMIT_COMMIT}, so the named block is required, got "
                      f"outcome={outcome}")

        if outcome == "pass":
            # Full-chain branch: every stage and every rejection criterion.
            self.assertEqual(code, 0, f"pass must exit 0, got {code}")
            for stage in ("real_generation", "new_point_admission",
                          "install_retrieve", "real_execution", "tool_command_control"):
                self.assertTrue(stages[stage], f"pass receipt missing stage {stage}")
            # Admission itself must have actually accepted both packages.
            for key in ("pack_a", "pack_b"):
                self.assertTrue(stages["new_point_admission"][key]["ok"],
                                f"{key} unexpectedly rejected on an admitting upstream")
            self.assertEqual(stages["real_execution"]["a"]["output"], '{"text":"M1-A"}')
            self.assertEqual(stages["real_execution"]["b"]["output"], '{"text":"M1-B"}')
            self.assertEqual(stages["real_execution"]["executions"],
                             {"musk-probe-a": 1, "musk-probe-b": 1})
            self.assertTrue(stages["real_execution"]["invalid_payload"]["ok"])
            self.assertTrue(stages["real_execution"]["dispatch_after_revoke"]["ok"])
            self.assertTrue(stages["install_retrieve"]["fresh"]["a"]["payload_matches_prepared"])
            self.assertTrue(stages["install_retrieve"]["fresh"]["b"]["payload_matches_prepared"])
            return

        # Blocked branch: exactly the named block, nothing else.
        self.assertEqual(outcome, "ape_public_path_blocked")
        self.assertEqual(code, 3, f"blocked must exit 3, got {code}")
        self.assertEqual(receipt["failing_stage"], "new_point_admission")
        debug = receipt["diagnostic_debug"]
        self.assertTrue(debug.startswith(BLOCK_DEBUG_PREFIX),
                        f"raw diagnostic kind unexpected: {debug}")
        self.assertIn(TOOL_POINT, debug)
        self.assertEqual(receipt["diagnostic_display"],
                         f"ape.compatibility: {TOOL_POINT}")
        # The minimal manifest in the receipt is the real A manifest.
        manifest = receipt["minimal_manifest"]
        self.assertIn(f'id: "{PACKAGE_A}"', manifest)
        self.assertIn(f'point: "{TOOL_POINT}"', manifest)
        self.assertIn(f'host: "{HOST_ID}"', manifest)
        self.assertIn('payload: "abc"', manifest)
        self.assertIn('"probe"', manifest)
        self.assertIn('"musk-probe-a"', manifest)
        # Stage 2: host-side registration succeeded; the packer rejected both.
        admission = stages["new_point_admission"]
        self.assertTrue(admission["register_ok"])
        for key in ("pack_a", "pack_b"):
            self.assertFalse(admission[key]["ok"], f"{key} unexpectedly packed")
            self.assertIn(TOOL_POINT, admission[key]["error_debug"])
            self.assertEqual(admission[key]["error_debug"], debug)
        # No partial pass: stages 3/4 must be absent in the blocked branch.
        self.assertIsNone(stages["install_retrieve"])
        self.assertIsNone(stages["real_execution"])
        # The control proves the package API works and can never close the block.
        control = stages["tool_command_control"]
        self.assertTrue(control["ok"])
        self.assertEqual(control["package_id"], PACKAGE_CONTROL)
        self.assertEqual(control["contribution_id"], "probe")
        self.assertEqual(control["repack_matches_prepared"], True)
        # Package digests in the receipt match the prepared evidence.
        prepared = self.prepare_json
        self.assertEqual(receipt["artifacts"]["abc_musk-probe-a_sha256"],
                         prepared["abc"][PACKAGE_A]["sha256"])
        self.assertEqual(receipt["artifacts"]["abc_musk-probe-b_sha256"],
                         prepared["abc"][PACKAGE_B]["sha256"])
        self.assertEqual(receipt["artifacts"]["control_apepkg_prepared_sha256"],
                         prepared["packages"][PACKAGE_CONTROL]["sha256"])
        self.assertEqual(receipt["artifacts"]["probe_binary_sha256"],
                         sha256_file(PROBE))
        # Upstream identity is recorded (structural; the commit is dynamic).
        upstream = receipt["upstream"]
        self.assertRegex(upstream["commit"], r"^[0-9a-f]{40}$")
        self.assertIsInstance(upstream["crate_dirty_files"], list)
        self.assertEqual(upstream["root"], "D:/autostack/auto-lang")

    def test_v02_stale_probe_binary_is_refused(self):
        """A tampered prepare.json makes verify refuse with a named reason."""
        stale = self.tmp / "stale-packages"
        shutil.copytree(PACKAGES, stale)
        target = stale / "prepare.json"
        data = json.loads(target.read_text(encoding="utf-8"))
        data["probe_binary_sha256"] = "0" * 64
        target.write_text(json.dumps(data, indent=2), encoding="utf-8")
        code, receipt, _ = self.verify(packages=stale)
        self.assertEqual(code, 3)
        self.assertEqual(receipt["outcome"], "failed")
        self.assertIn("stale preparation", receipt["reason"])
        self.assertIn("probe binary sha256", receipt["reason"])


class Artifacts(ProbeCase):

    def test_v03_prepared_artifacts_match_prepare_json(self):
        """Sources, payloads, manifests and the control package are bound by hash."""
        prepared = self.prepare_json
        for package in (PACKAGE_A, PACKAGE_B, PACKAGE_CONTROL):
            entry = prepared["abc"][package]
            payload = PACKAGES / entry["path"]
            self.assertTrue(payload.is_file(), f"missing {payload}")
            self.assertEqual(sha256_file(payload), entry["sha256"],
                             f"stale payload {payload}")
        self.assertNotEqual(prepared["abc"][PACKAGE_A]["sha256"],
                            prepared["abc"][PACKAGE_B]["sha256"],
                            "A and B ABC bytes must differ")
        # Only A and B have Auto sources; the control consumes A's bytes.
        for package in (PACKAGE_A, PACKAGE_B):
            entry = prepared["sources"][package]
            self.assertEqual(sha256_file(PACKAGES / entry["path"]), entry["sha256"])
        for package in (PACKAGE_A, PACKAGE_B, PACKAGE_CONTROL):
            manifest = (PACKAGES / prepared["manifests"][package]["path"]).read_text(
                encoding="utf-8")
            self.assertIn('schema: "ape.plugin/v2"', manifest)
            self.assertIn(f'id: "{package}"', manifest)
            self.assertIn(f'host: "{HOST_ID}"', manifest)
            self.assertIn('payload: "abc"', manifest)
            self.assertIn('"probe"', manifest)
        self.assertIn(f'point: "{TOOL_POINT}"',
                      (PACKAGES / prepared["manifests"][PACKAGE_A]["path"]).read_text(
                          encoding="utf-8"))
        self.assertIn(f'point: "{CONTROL_POINT}"',
                      (PACKAGES / prepared["manifests"][PACKAGE_CONTROL]["path"]).read_text(
                          encoding="utf-8"))
        # The recorded pack attempts match the branch the upstream requires:
        # rejected with the named diagnostic before the admitting commit,
        # successful afterwards.
        requires_pass = upstream_requires_pass(self, prepared["upstream"]["commit"])
        for package in (PACKAGE_A, PACKAGE_B):
            attempt = prepared["pack_attempts"][package]
            if requires_pass:
                self.assertTrue(attempt["ok"],
                                f"{package} pack rejected on an admitting upstream: "
                                f"{attempt.get('error_debug')}")
            else:
                self.assertFalse(attempt["ok"])
                self.assertTrue(attempt["error_debug"].startswith(BLOCK_DEBUG_PREFIX))
                self.assertIn(TOOL_POINT, attempt["error_debug"])
        # The control .apepkg is independently well-formed and carries the
        # prepared ABC bytes (sha256 from the archive header, checked here).
        control_path = PACKAGES / prepared["packages"][PACKAGE_CONTROL]["path"]
        self.assertEqual(sha256_file(control_path),
                         prepared["packages"][PACKAGE_CONTROL]["sha256"])
        control = parse_apepkg(control_path)
        self.assertEqual(control["schema"], "ape.pkg/v2")
        self.assertIn("plugin.atom", control["entries"])
        self.assertIn("probe.abc", control["entries"])
        self.assertEqual(hashlib.sha256(control["entries"]["probe.abc"]).hexdigest(),
                         prepared["abc"][PACKAGE_A]["sha256"])


def report_timings() -> None:
    """Per-case wall time (setup, body, assertions, cleanup) against the gate."""
    rows = sorted(TimedCase.timings.items(), key=lambda kv: -kv[1])
    print()
    print("case                                    seconds  gate")
    for name, seconds in rows:
        print(f"{name:<40}{seconds:>7.3f}  {'OK' if seconds <= LIMIT_SECONDS else 'OVER 10s'}")


if __name__ == "__main__":
    program = unittest.main(verbosity=2, exit=False)
    report_timings()
    sys.exit(0 if program.result.wasSuccessful() else 1)

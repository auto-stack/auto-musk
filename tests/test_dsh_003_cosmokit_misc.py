import json
import os
import pathlib
import shutil
import subprocess
import sys
import tempfile
import unittest


REPO_ROOT = pathlib.Path(__file__).resolve().parents[1]
VERIFY_PY = REPO_ROOT / "tools" / "dsh" / "verify.py"
DSH_REPO = pathlib.Path(r"D:\github\deepseek-harness")
DEFAULT_AUTO_BIN = pathlib.Path(r"D:\autostack\auto-man\target\debug\auto.exe")


def run_verify(args: list[str]) -> subprocess.CompletedProcess[str]:
    return subprocess.run(
        [sys.executable, "-B", str(VERIFY_PY), *args],
        cwd=str(REPO_ROOT),
        capture_output=True,
        text=True,
        encoding="utf-8",
        errors="replace",
    )


def make_isolated_root(tmp: pathlib.Path) -> pathlib.Path:
    root = tmp / "root"
    shutil.copytree(REPO_ROOT / "upstream", root / "upstream")
    shutil.copytree(REPO_ROOT / "vendor", root / "vendor")
    shutil.copytree(REPO_ROOT / "tools", root / "tools")
    return root


def compile_auto_package(tmp: pathlib.Path, main_source: str) -> subprocess.CompletedProcess[str]:
    pkg_dir = tmp / "pkg"
    src_dir = pkg_dir / "src"
    src_dir.mkdir(parents=True, exist_ok=True)
    (pkg_dir / "pac.at").write_text('name: "dsh-misc-probe"\nversion: "0.1.0"\napi: "rust"\n', encoding="utf-8")
    (src_dir / "misc.at").write_bytes((REPO_ROOT / "vendor" / "cosmokit" / "src" / "misc.at").read_bytes())
    (src_dir / "misc_consumer.at").write_bytes(
        (REPO_ROOT / "vendor" / "cosmokit" / "tests" / "misc_consumer.at").read_bytes()
    )
    (src_dir / "main.at").write_text(main_source, encoding="utf-8")
    env = dict(os.environ)
    env["AUTO_ACE_RUST"] = "ace"
    env["AUTO_ACE_RUST_PROOF"] = str(tmp / "proof.json")
    return subprocess.run(
        [str(DEFAULT_AUTO_BIN), "rust", "src/main.at"],
        cwd=str(pkg_dir),
        env=env,
        capture_output=True,
        text=True,
        encoding="utf-8",
        errors="replace",
    )


class Plan003CosmokitMiscVerificationTest(unittest.TestCase):
    def test_v01_check_source_positive(self) -> None:
        with tempfile.TemporaryDirectory(prefix="dsh003-src-") as td:
            out_dir = pathlib.Path(td) / "out"
            proc = run_verify(["check-source", "003", "--repo", str(DSH_REPO), "--out-dir", str(out_dir)])
            self.assertEqual(proc.returncode, 0, msg=f"{proc.stdout}\n{proc.stderr}")
            check = json.loads((out_dir / "source-check.json").read_text(encoding="utf-8"))
            graph = json.loads((out_dir / "workspace-graph.json").read_text(encoding="utf-8"))
            self.assertEqual(check["total_manifests"], 397)
            self.assertEqual(check["vendor_manifests"], 9)
            self.assertEqual(graph["leaves"]["003"]["static_imports"], [])
            self.assertEqual(graph["leaves"]["003"]["manifest_edges"]["runtime"], [])

    def test_v01_negative_wrong_commit_rejected(self) -> None:
        with tempfile.TemporaryDirectory(prefix="dsh003-neg-commit-") as td:
            proc = run_verify(
                ["check-source", "003", "--repo", str(DSH_REPO), "--commit", "HEAD", "--out-dir", str(pathlib.Path(td) / "out")]
            )
            self.assertNotEqual(proc.returncode, 0)
            self.assertIn("wrong upstream commit", proc.stderr)

    def test_v01_negative_tampered_source_blob_rejected(self) -> None:
        with tempfile.TemporaryDirectory(prefix="dsh003-neg-blob-") as td:
            tmp = pathlib.Path(td)
            root = make_isolated_root(tmp)
            lock_path = root / "upstream" / "dsh.lock"
            lock_text = lock_path.read_text(encoding="utf-8")
            tampered = lock_text.replace(
                "11ed0a8597b12314f99cf39db10fec71cede8067",
                "0000000000000000000000000000000000000000",
            )
            self.assertNotEqual(lock_text, tampered)
            lock_path.write_text(tampered, encoding="utf-8")
            proc = run_verify(
                ["check-source", "003", "--repo", str(DSH_REPO), "--root", str(root), "--out-dir", str(tmp / "out")]
            )
            self.assertNotEqual(proc.returncode, 0)
            self.assertIn("blob mismatch", proc.stderr)

    def test_v01_negative_tampered_license_rejected(self) -> None:
        with tempfile.TemporaryDirectory(prefix="dsh003-neg-lic-") as td:
            tmp = pathlib.Path(td)
            root = make_isolated_root(tmp)
            lic_path = root / "upstream" / "licenses" / "cosmokit-LICENSE"
            lic_path.write_text("tampered license\n", encoding="utf-8")
            proc = run_verify(
                ["check-source", "003", "--repo", str(DSH_REPO), "--root", str(root), "--out-dir", str(tmp / "out")]
            )
            self.assertNotEqual(proc.returncode, 0)
            self.assertIn("license", proc.stderr)

    def test_v01_negative_deleted_symbol_rejected(self) -> None:
        with tempfile.TemporaryDirectory(prefix="dsh003-neg-sym-") as td:
            tmp = pathlib.Path(td)
            root = make_isolated_root(tmp)
            misc_path = root / "vendor" / "cosmokit" / "src" / "misc.at"
            src = misc_path.read_text(encoding="utf-8")
            self.assertIn("define_property", src)
            misc_path.write_text(src.replace("define_property", "removed_define_prop"), encoding="utf-8")
            proc = run_verify(
                ["check-source", "003", "--repo", str(DSH_REPO), "--root", str(root), "--out-dir", str(tmp / "out")]
            )
            self.assertNotEqual(proc.returncode, 0)
            self.assertIn("define_property", proc.stderr)

    def test_auto_compile_time_type_utilities_positive_and_negative(self) -> None:
        with tempfile.TemporaryDirectory(prefix="dsh003-ty-ok-") as td:
            ok_proc = compile_auto_package(
                pathlib.Path(td),
                """
use misc.Dict
use misc.JsKey
use misc.Never
use misc.ExtractResult
use misc.MaybeArray
use misc.Promisify
use misc.Awaitable
use misc.IntersectPair
use misc.accept_intersect

type SampleRec {
    host Str
    port int
}

fn check_extract(e ExtractResult<int>) int {
    is e {
        Matched(v) -> { return v }
        NoMatch(_) -> { return -1 }
    }
}

fn main() int {
    var d = Dict<int>.new()
    d.set(JsKey.str("k"), 10)
    var r = SampleRec { host: "localhost", port: 80 }
    var ex = check_extract(ExtractResult<int>.Matched(r.port))
    var ma = MaybeArray<int>.One(3)
    var pr = Promisify<int>.resolve(5)
    var aw = Awaitable<int>.Pending(6)
    var ip = IntersectPair { l: "L", r: 9 }
    var tag = accept_intersect(ip)
    if d.has_key(JsKey.str("k")) && ex == 80 && ma.to_list().len() == 1 && pr.await_val() == 5 && aw.resolve() == 6 && tag == "L:9" {
        print("TYPES_OK")
    }
    return 0
}
""",
            )
            self.assertEqual(ok_proc.returncode, 0, msg=f"{ok_proc.stdout}\n{ok_proc.stderr}")

        negatives = [
            (
                "dict-wrong-value-type",
                """
use misc.Dict
use misc.JsKey
fn main() int {
    var d = Dict<int>.new()
    d.set(JsKey.str("k"), "wrong")
    return 0
}
""",
            ),
            (
                "missing-record-field",
                """
type SampleRec {
    host Str
    port int
}
fn main() int {
    var r = SampleRec { host: "a", port: 1 }
    var bad = r.missing_field
    return 0
}
""",
            ),
            (
                "maybe-array-wrong-elem-type",
                """
use misc.MaybeArray
fn main() int {
    var ma = MaybeArray<int>.One("wrong")
    return 0
}
""",
            ),
            (
                "awaitable-wrong-type",
                """
use misc.Awaitable
fn main() int {
    var aw = Awaitable<int>.Ready("wrong")
    return 0
}
""",
            ),
            (
                "partial-intersect-fails-spec",
                """
use misc.IntersectLeft
use misc.accept_intersect
type LeftOnly as IntersectLeft {
    l Str
    fn left_tag() Str { return .l.clone() }
}
fn main() int {
    var lo = LeftOnly { l: "only" }
    var bad = accept_intersect(lo)
    return 0
}
""",
            ),
        ]
        for label, bad_src in negatives:
            with self.subTest(case=label):
                with tempfile.TemporaryDirectory(prefix="dsh003-ty-bad-") as td:
                    bad_proc = compile_auto_package(pathlib.Path(td), bad_src)
                    self.assertNotEqual(
                        bad_proc.returncode,
                        0,
                        msg=f"expected compile failure for {label}, got success:\n{bad_proc.stdout}",
                    )

    def test_v02_v03_v04_compare_parity_passes(self) -> None:
        with tempfile.TemporaryDirectory(prefix="dsh003-cmp-") as td:
            out_dir = pathlib.Path(td) / "out"
            proc = run_verify(["compare", "003", "--repo", str(DSH_REPO), "--out-dir", str(out_dir)])
            self.assertEqual(proc.returncode, 0, msg=f"{proc.stdout}\n{proc.stderr}")
            receipt = json.loads((out_dir / "compare-receipt.json").read_text(encoding="utf-8"))
            self.assertEqual(receipt["exits"]["compare"], 0)
            self.assertEqual(receipt["exits"]["type_probe"], 0)
            self.assertIsNone(receipt["exits"]["vitest"])
            self.assertEqual(receipt["ts_cases"], receipt["auto_cases"])
            self.assertEqual(len(receipt["auto_cases"]), 5)
            self.assertIsNone(receipt["first_diff"])
            self.assertEqual(receipt["proof"]["engine"], "a2r")
            self.assertGreaterEqual(len(receipt["binary_sha256"]), 64)

    def test_v04_mutation_negative_controls(self) -> None:
        mutations = [
            (
                "filter-keys-swapped-callback-arg",
                "        if filter(key, item_val) {",
                '        var bad_k = "wrong_key".clone()\n        if filter(bad_k, item_val) {',
            ),
            (
                "pick-dropped-forced",
                "        if forced || item_val.tag() != JS_UNDEFINED {",
                "        if item_val.tag() != JS_UNDEFINED {",
            ),
            (
                "is-plain-object-bool-on-falsy",
                "    if data.is_falsy() {\n        return data",
                "    if data.is_falsy() {\n        return JsVal.of_bool(false)",
            ),
            (
                "define-property-enumerable-true",
                '        "enumerable": false,',
                '        "enumerable": true,',
            ),
        ]
        for label, needle, replacement in mutations:
            with self.subTest(mutation=label):
                with tempfile.TemporaryDirectory(prefix="dsh003-mut-") as td:
                    tmp = pathlib.Path(td)
                    root = make_isolated_root(tmp)
                    misc_path = root / "vendor" / "cosmokit" / "src" / "misc.at"
                    src = misc_path.read_text(encoding="utf-8")
                    self.assertIn(needle, src)
                    misc_path.write_text(src.replace(needle, replacement, 1), encoding="utf-8")
                    proc = run_verify(
                        ["compare", "003", "--repo", str(DSH_REPO), "--root", str(root), "--out-dir", str(tmp / "out")]
                    )
                    self.assertNotEqual(proc.returncode, 0, msg=proc.stderr)
                    self.assertTrue(
                        "Auto verify binary failed" in proc.stderr
                        or "divergence" in proc.stderr
                        or "spec cases incomplete" in proc.stderr,
                        msg=proc.stderr,
                    )


if __name__ == "__main__":
    unittest.main()

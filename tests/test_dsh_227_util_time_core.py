"""End-to-end verification tests for PLAN-227 (@deepseek-ai/dsh-util-time Batch 1)."""

from __future__ import annotations

from concurrent.futures import ThreadPoolExecutor
from pathlib import Path
import shutil
import subprocess
import sys
import tempfile
import unittest

ROOT = Path(__file__).resolve().parents[1]
UPSTREAM = Path("D:/github/deepseek-harness")
COMMIT = "9c2670d3bce5275e0d1610272958121af87787bb"
VERIFY = ROOT / "tools" / "dsh" / "verify.py"

FORBIDDEN_MARKERS = ('extern "C"', "use.rs", "prop_own_value")


def _run_verify(*args: str, root: Path = ROOT) -> subprocess.CompletedProcess[str]:
    return subprocess.run(
        [sys.executable, "-B", str(VERIFY), *args],
        cwd=str(root),
        capture_output=True,
        text=True,
        encoding="utf-8",
        errors="replace",
    )


def _make_isolated_root(dest: Path) -> Path:
    def ignore(_dir: str, names: list[str]) -> set[str]:
        return {n for n in names if n in {".git", ".worktrees", ".wt", "target", "__pycache__", "node_modules"}}

    for name in ("upstream", "vendor", "packages", "tools"):
        src = ROOT / name
        if src.exists():
            shutil.copytree(src, dest / name, ignore=ignore)
    return dest


class Plan227UtilTimeCoreTest(unittest.TestCase):
    def test_01_check_source_and_purity(self) -> None:
        res = _run_verify(
            "check-source",
            "227",
            "--repo",
            str(UPSTREAM),
            "--commit",
            COMMIT,
            "--root",
            str(ROOT),
        )
        self.assertEqual(res.returncode, 0, f"{res.stdout}\n{res.stderr}")
        self.assertIn("check-source PASS plan=227", res.stdout)

        checked = [
            ROOT / "packages/util/time/pac.at",
            ROOT / "packages/util/time/src/instant.at",
            ROOT / "packages/util/time/src/duration.at",
            ROOT / "packages/util/time/src/recurrence.at",
            ROOT / "packages/util/time/src/index.at",
            ROOT / "packages/util/time/tests/dsh_util_time_core.spec.at",
            ROOT / "tools/dsh/probes/dsh-util-time-core.ts",
            ROOT / "tools/dsh/probes/dsh-util-time-core-types.ts",
            ROOT / "upstream/maps/packages/util/time/src/instant.toml",
            ROOT / "upstream/maps/packages/util/time/src/duration.toml",
            ROOT / "upstream/maps/packages/util/time/src/recurrence.toml",
            ROOT / "upstream/maps/packages/util/time/src/index.toml",
        ]
        for p in checked:
            raw = p.read_bytes()
            self.assertNotIn(b"\r\n", raw, f"CRLF detected in {p}")
            text = raw.decode("utf-8")
            for marker in FORBIDDEN_MARKERS:
                self.assertNotIn(marker, text, f"forbidden marker {marker!r} in {p}")
        rs_files = list((ROOT / "packages/util/time").rglob("*.rs"))
        self.assertEqual(rs_files, [], f"unexpected .rs files: {rs_files}")

    def test_02_negative_tamper_rejected(self) -> None:
        with tempfile.TemporaryDirectory(prefix="dsh-227-neg-") as td:
            tmp_root = _make_isolated_root(Path(td) / "repo")
            lock_path = tmp_root / "upstream" / "dsh.lock"
            txt = lock_path.read_text(encoding="utf-8")
            needle = 'source_blob = "ee63803fd667fcc2a918c5926b1d8431f4d92863"'
            self.assertEqual(txt.count(needle), 1)
            lock_path.write_text(txt.replace(needle, 'source_blob = "0000000000000000000000000000000000000000"', 1), encoding="utf-8")
            res = _run_verify(
                "check-source",
                "227",
                "--repo",
                str(UPSTREAM),
                "--commit",
                COMMIT,
                "--root",
                str(tmp_root),
            )
            self.assertNotEqual(res.returncode, 0, "tampered source_blob must be rejected")

    def test_03_mutations_killed(self) -> None:
        mutations = [
            (
                "instant_parse_local_skip_calendar_check",
                "packages/util/time/src/instant.at",
                '    if !ut_is_valid_calendar(year, month, day, hour, minute, second, millisecond) {\n        return ut_rejected("not_a_calendar_date")\n    }\n\n    var parts = JsVal.of_object()',
                "    var parts = JsVal.of_object()",
            ),
            (
                "instant_parse_offset_allow_neg_zero",
                "packages/util/time/src/instant.at",
                'if off_hour > 23 || off_min > 59 || (sign == -1 && off_hour == 0 && off_min == 0) {',
                "if off_hour > 23 || off_min > 59 {",
            ),
            (
                "instant_four_digit_year_allow_wrong_len",
                "packages/util/time/src/instant.at",
                '    if value.len() != 24 {\n        return ut_rejected("not_rfc3339")\n    }',
                '    if value.len() < 10 {\n        return ut_rejected("not_rfc3339")\n    }',
            ),
            (
                "instant_canonicalize_skip_alias_chongqing",
                "packages/util/time/src/instant.at",
                'if value == "Asia/Chongqing" { return "Asia/Shanghai" }',
                'if value == "Asia/Chongqing" { return "Asia/Chongqing" }',
            ),
            (
                "instant_resolve_local_skip_dst_gap",
                "packages/util/time/src/instant.at",
                "    if local_ms >= start_ms && local_ms < gap_end_ms {\n        return -9999\n    }",
                "    if false {\n        return -9999\n    }",
            ),
            (
                "duration_allow_negative_decompose",
                "packages/util/time/src/duration.at",
                '    if span < 0.0d {\n        throw_js_val(dur_make_err("RangeError", "a negative duration has no whole-part decomposition"))\n    }',
                "    if false {\n        var _x = 0\n    }",
            ),
            (
                "recurrence_decision_allow_before_target",
                "packages/util/time/src/recurrence.at",
                "    if acc_i64 < ep_i64 {",
                "    if false {",
            ),
            (
                "index_canonical_client_tz_return_raw",
                "packages/util/time/src/index.at",
                '    if kind_v.tag() == TAG_STR && kind_v.as_str() == "accepted" {\n        return proxy_get(resolved.share(), JsKey.str("timeZone"), resolved)\n    }',
                '    if kind_v.tag() == TAG_STR && kind_v.as_str() == "accepted" {\n        return JsVal.of_str(value)\n    }',
            ),
        ]

        def run_one(mut: tuple[str, str, str, str]) -> tuple[str, int, str]:
            name, rel, old, new = mut
            with tempfile.TemporaryDirectory(prefix=f"dsh-227-mut-{name}-") as td:
                tmp_root = _make_isolated_root(Path(td) / "repo")
                target = tmp_root / rel
                txt = target.read_text(encoding="utf-8")
                self.assertEqual(txt.count(old), 1, f"anchor for {name} must be unique")
                target.write_text(txt.replace(old, new, 1), encoding="utf-8")
                out_dir = Path(td) / "out"
                res = _run_verify(
                    "compare",
                    "227",
                    "--repo",
                    str(UPSTREAM),
                    "--commit",
                    COMMIT,
                    "--root",
                    str(tmp_root),
                    "--out-dir",
                    str(out_dir),
                )
                return name, res.returncode, f"{res.stdout}\n{res.stderr}"

        with ThreadPoolExecutor(max_workers=1) as pool:
            results = list(pool.map(run_one, mutations))

        for name, rc, output in results:
            self.assertNotEqual(rc, 0, f"mutation {name} survived!\n{output}")
            self.assertIn("TS vs Auto divergence", output, f"mutation {name} wrong error:\n{output}")

    def test_04_compare_full_pass(self) -> None:
        with tempfile.TemporaryDirectory(prefix="dsh-227-cmp-") as td:
            res = _run_verify(
                "compare",
                "227",
                "--repo",
                str(UPSTREAM),
                "--commit",
                COMMIT,
                "--root",
                str(ROOT),
                "--out-dir",
                str(Path(td) / "out"),
            )
            self.assertEqual(res.returncode, 0, f"{res.stdout}\n{res.stderr}")
            self.assertIn("compare PASS plan=227", res.stdout)


if __name__ == "__main__":
    unittest.main()

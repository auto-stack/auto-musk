"""Verification harness for PLAN-163: @deepseek-ai/dsh-session-log-deepseek (2/2 complete)."""

from __future__ import annotations

import shutil
import subprocess
import sys
import tempfile
import unittest
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
VERIFY = ROOT / "tools" / "dsh" / "verify.py"
UPSTREAM = Path("D:/github/deepseek-harness")
COMMIT = "9c2670d3bce5275e0d1610272958121af87787bb"
ISO_ROOT_DIRS = ("upstream", "vendor", "packages", "tools")


def _make_isolated_root(dest: Path) -> Path:
    for rel in ISO_ROOT_DIRS:
        shutil.copytree(
            ROOT / rel,
            dest / rel,
            ignore=shutil.ignore_patterns("__pycache__", ".tmp-*", "target"),
        )
    return dest


def _run_verify(*args: str) -> subprocess.CompletedProcess[str]:
    return subprocess.run(
        [sys.executable, "-B", str(VERIFY), *args],
        cwd=ROOT,
        capture_output=True,
        text=True,
        encoding="utf-8",
        errors="replace",
    )


class Plan163SessionLogDeepSeekTest(unittest.TestCase):
    def test_01_check_source_and_purity(self) -> None:
        with tempfile.TemporaryDirectory(prefix="dsh-163-src-") as td:
            res = _run_verify(
                "check-source",
                "163",
                "--repo",
                str(UPSTREAM),
                "--commit",
                COMMIT,
                "--out-dir",
                td,
            )
            self.assertEqual(res.returncode, 0, f"stdout={res.stdout}\nstderr={res.stderr}")
            self.assertIn("check-source PASS plan=163", res.stdout)

        pkg_root = ROOT / "packages" / "session" / "session-log-deepseek"
        self.assertEqual(list(pkg_root.rglob("*.rs")), [])
        for p in pkg_root.rglob("*.at"):
            raw = p.read_bytes()
            self.assertNotIn(b"\r\n", raw, f"CRLF in {p}")
            text = raw.decode("utf-8")
            self.assertNotIn("use.rs", text)
            self.assertNotIn('extern "C"', text)
            self.assertNotIn("prop_own_value", text)

    def test_02_negative_tamper_rejected(self) -> None:
        with tempfile.TemporaryDirectory(prefix="dsh-163-tamper-") as td:
            tmp_root = _make_isolated_root(Path(td) / "repo")
            lock_p = tmp_root / "upstream" / "dsh.lock"
            lock_txt = lock_p.read_text(encoding="utf-8")
            tampered = lock_txt.replace(
                'source_blob = "20d5dcf1383d98ace3f8476c5815685e55225af3"',
                'source_blob = "0000000000000000000000000000000000000000"',
                1,
            )
            self.assertNotEqual(tampered, lock_txt)
            lock_p.write_text(tampered, encoding="utf-8")
            out_dir = Path(td) / "out"
            res = _run_verify(
                "check-source",
                "163",
                "--repo",
                str(UPSTREAM),
                "--commit",
                COMMIT,
                "--root",
                str(tmp_root),
                "--out-dir",
                str(out_dir),
            )
            self.assertNotEqual(res.returncode, 0, "tampered blob must be rejected")

    def test_03_mutations_killed(self) -> None:
        mutations = [
            (
                "skip_enabled_check",
                "packages/session/session-log-deepseek/src/index.at",
                "var en_b = enabled_v.as_bool()\n        if !en_b {\n            return JsVal.of_undefined()\n        }",
                "if false {\n            return JsVal.of_undefined()\n        }",
            ),
            (
                "skip_exclusion_check",
                "packages/session/session-log-deepseek/src/index.at",
                "if skip.tag() == TAG_BOOL && skip.as_bool() {\n            return JsVal.of_undefined()\n        }",
                "if false {\n            return JsVal.of_undefined()\n        }",
            ),
            (
                "skip_accept_update",
                "packages/session/session-log-deepseek/src/index.at",
                "if acc_seq > through_seq {\n            through_seq = acc_seq\n        }",
                "if false {\n            through_seq = acc_seq\n        }",
            ),
            (
                "skip_max_bytes_break",
                "packages/session/session-log-deepseek/src/index.at",
                "if c_b > max_bytes {\n            break\n        }",
                "if false {\n            break\n        }",
            ),
            (
                "skip_malformed_fmt_throw",
                "packages/session/session-log-deepseek/src/index.at",
                'throw_plain_error("Error", "session-log-deepseek: malformed acceptance format version at seq " + ev_seq.to(Str))',
                "idx = idx + 1\n            continue",
            ),
        ]

        def run_one(mut: tuple[str, str, str, str]) -> tuple[str, int, str]:
            name, rel, old, new = mut
            with tempfile.TemporaryDirectory(prefix=f"dsh-163-mut-{name}-") as td:
                tmp_root = _make_isolated_root(Path(td) / "repo")
                target = tmp_root / rel
                txt = target.read_text(encoding="utf-8")
                self.assertEqual(txt.count(old), 1, f"anchor for {name} must be unique")
                target.write_text(txt.replace(old, new, 1), encoding="utf-8")
                out_dir = Path(td) / "out"
                res = _run_verify(
                    "compare",
                    "163",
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

    def test_04_compare_passes(self) -> None:
        with tempfile.TemporaryDirectory(prefix="dsh-163-cmp-") as td:
            res = _run_verify(
                "compare",
                "163",
                "--repo",
                str(UPSTREAM),
                "--commit",
                COMMIT,
                "--out-dir",
                td,
            )
            self.assertEqual(res.returncode, 0, f"stdout={res.stdout}\nstderr={res.stderr}")
            self.assertIn("compare PASS plan=163", res.stdout)


if __name__ == "__main__":
    unittest.main()

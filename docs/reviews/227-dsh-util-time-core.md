# Independent Review: PLAN-227 (`@deepseek-ai/dsh-util-time` Batch 1)

- **Reviewer**: Independent read-only subagent (`a2f157b0-9a3b-4c1a-aced-0ca317dab48c`)
- **Upstream Commit**: `9c2670d3bce5275e0d1610272958121af87787bb`
- **Final Verdict**: `VERDICT: PASS` (`blocking_findings: 0`)

## Round 1 (`NEEDS_FIX`, `blocking_findings: 1`)
- Blocking: Mutation #3 (`instant_four_digit_year_allow_wrong_len`) lacked a length `>24` probe input with a valid 24-char prefix, so it would have survived.
- Fixed by adding `eTrailing: fourDigitYearEpoch('2026-03-08T02:30:00.000Zx')` to both `tools/dsh/probes/dsh-util-time-core.ts` and `packages/util/time/tests/dsh_util_time_core.spec.at`.
- Also hardened `ut_read_cal_int` in `packages/util/time/src/instant.at` to accept `TAG_NEG_ZERO` -> `0` and reject non-finite / out-of-range floats with `RangeError`, and removed `tools/dsh/__pycache__/`.

## Round 2 (`PASS`, `blocking_findings: 0`)
- Verified mutation #3 is now strictly killed (`"not_rfc3339"` vs `"not_a_calendar_date"`).
- Verified `ut_read_cal_int` hardening, LF-only line endings, zero forbidden markers, zero `.rs`, and `wt-guard.ps1` clean.
- Verified 106/106 aliases, 443/443 listed canonical names, 0/418 `Intl` canonical zones missing, and 2026 DST transition moments match Node ICU.

## Non-Blocking Notes (tracked)
- `canonicalize_time_zone` optional hook exceptions are uncaught and `""` falls through to `ut_canonical_iana_zone`.
- `Duration.fromMilliseconds(-0).decompose()` normalizes `-0` to `+0.0d`.
- `new_recurrence_input_error` omits own `cause` when `{ cause: undefined }` (while `parseRecurrence` matches upstream by stripping `cause === undefined`).

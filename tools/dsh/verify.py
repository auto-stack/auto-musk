#!/usr/bin/env python3
"""DSH -> Auto Musk source verification and differential comparison driver.

Supports PLAN-001 (`001` DSH Deque) and PLAN-002 (`002` DSH HarnessError), and
is structured so subsequent R1 plans (`003`..`004`) register their specs in
`PLAN_SPECS` without duplicating git, pnpm/vitest, Auto A2R build, binary
provenance, or trace-diff logic.
"""

from __future__ import annotations

import argparse
import hashlib
import io
import json
import os
import pathlib
import re
import shutil
import subprocess
import sys
import tarfile
import tempfile
import tomllib
from collections.abc import Mapping, Sequence
from dataclasses import dataclass
import math
from typing import Any


DEFAULT_AUTO_BIN = pathlib.Path(r"D:\autostack\auto-man\target\debug\auto.exe")
REPO_ROOT = pathlib.Path(__file__).resolve().parents[2]


class VerifyError(RuntimeError):
    """Structured failure with non-zero CLI exit."""


@dataclass(frozen=True)
class PlanSpec:
    plan_id: str
    lock_key: str
    map_rel: str
    target_module: str
    target_rel: str
    test_rel: str
    upstream_filter: str
    upstream_spec_rel: str
    tsconfig_pkg_name: str
    tsconfig_expected_path: str
    expected_vitest_count: int
    expected_auto_cases: int
    expected_vitest_pending: int = 0
    extra_auto_modules: tuple[tuple[str, str], ...] = ()
    forbidden_tokens: tuple[str, ...] = ()
    driver_kind: str = ""
    probe_rel: str = ""
    type_probe_rel: str = ""
    upstream_license_rel: str = ""
    pnpm_filters: tuple[str, ...] = ()
    vitest_name_pattern: str = ""
    vitest_name_patterns: tuple[str, ...] = ()
    expected_vitest_total_count: int | None = None
    ts_node_flags: tuple[str, ...] = ()
    ts_use_rc_loader: bool = False
    ts_typeprobe_relaxed_any: bool = False
    ts_typeprobe_node_types: bool = False
    ts_typeprobe_exact_optional: bool = False
    ts_typeprobe_cordis_dts: bool = False
    ts_typeprobe_dts_refs: tuple[tuple[str, str, str], ...] = ()
    extra_ts_probe_files: tuple[tuple[str, str], ...] = ()
    auto_pac_deps: tuple[tuple[str, str], ...] = ()
    expected_case_steps: tuple[tuple[str, tuple[int, ...]], ...] = ()
    expected_aux_trace_cases: tuple[str, ...] = ()
    required_trace_keys: tuple[str, ...] = ("op",)
    extra_upstream_specs: tuple[str, ...] = ()
    vitest_exclude_names: tuple[str, ...] = ()
    vitest_extra_args: tuple[str, ...] = ()
    auto_rt_budget: int | None = None


PLAN_SPECS: dict[str, PlanSpec] = {
    "001": PlanSpec(
        plan_id="001",
        lock_key="001",
        map_rel="upstream/maps/packages/util/deque/src/index.toml",
        target_module="deque",
        target_rel="packages/util/deque/src/index.at",
        test_rel="packages/util/deque/tests/deque.spec.at",
        upstream_filter="@deepseek-ai/dsh-deque...",
        upstream_spec_rel="packages/util/deque/tests/deque.spec.ts",
        tsconfig_pkg_name="@deepseek-ai/dsh-deque",
        tsconfig_expected_path="./packages/util/deque/src",
        expected_vitest_count=7,
        expected_auto_cases=8,
        forbidden_tokens=("VecDeque",),
        driver_kind="deque",
        expected_case_steps=(
            ("test_01_fifo", (1, 2, 3, 4, 5)),
            ("test_02_push_front", (1, 2, 3, 4, 5, 6)),
            ("test_03_wrap_without_growing", tuple(range(1, 35))),
            ("test_04_wrap_grow_shrink_boundary", tuple(range(1, 14))),
            ("test_v03_nonzero_head_growth", (1, 2, 3, 4, 5)),
            ("t02_equal_content_trace", (1, 2, 3, 4, 5)),
            ("test_05_release_removed_ref", (1, 2, 3)),
            ("test_06_clear_and_reuse", (1, 2, 3, 4, 5)),
            ("test_07_explicit_undefined", (1, 2, 3)),
        ),
        expected_aux_trace_cases=("t02_equal_content_trace",),
    ),
    "002": PlanSpec(
        plan_id="002",
        lock_key="002",
        map_rel="upstream/maps/packages/util/error/src/index.toml",
        target_module="error",
        target_rel="packages/util/error/src/index.at",
        test_rel="packages/util/error/tests/error.spec.at",
        upstream_filter="@deepseek-ai/dsh-error...",
        upstream_spec_rel="packages/util/error/tests/error.spec.ts",
        tsconfig_pkg_name="@deepseek-ai/dsh-error",
        tsconfig_expected_path="./packages/util/error/src",
        expected_vitest_count=2,
        expected_auto_cases=5,
        extra_auto_modules=(
            ("reexport_consumer.at", "packages/util/error/tests/reexport_consumer.at"),
        ),
        forbidden_tokens=("use.rs", "extern \"C\""),
        driver_kind="error",
        expected_case_steps=(
            ("test_01_sample_error_identity_and_cause", (1,)),
            ("test_02_direct_instance_and_strings", (1, 2, 3)),
            ("test_03_second_derived_and_code_dispatch", (1, 2, 3, 4)),
            ("test_04_all_cause_states_and_chain", (1, 2, 3, 4, 5, 6, 7)),
            ("test_05_cross_module_reexport_and_readonly_read", (1,)),
        ),
    ),
    "003": PlanSpec(
        plan_id="003",
        lock_key="003",
        map_rel="upstream/maps/vendor/cosmokit/src/misc.toml",
        target_module="misc",
        target_rel="vendor/cosmokit/src/misc.at",
        test_rel="vendor/cosmokit/tests/misc.spec.at",
        upstream_filter="@deepseek-ai/cosmokit...",
        upstream_spec_rel="",
        tsconfig_pkg_name="@deepseek-ai/cosmokit",
        tsconfig_expected_path="./vendor/cosmokit/src",
        expected_vitest_count=0,
        expected_auto_cases=5,
        extra_auto_modules=(
            ("misc_consumer.at", "vendor/cosmokit/tests/misc_consumer.at"),
        ),
        forbidden_tokens=("use.rs", "extern \"C\""),
        driver_kind="cosmokit-misc",
        probe_rel="tools/dsh/probes/cosmokit-misc.ts",
        type_probe_rel="tools/dsh/probes/cosmokit-misc-types.ts",
        upstream_license_rel="vendor/cosmokit/LICENSE",
        expected_case_steps=(
            ("case_1_nullish_noop_and_is_plain_object", tuple(range(1, 12))),
            ("case_2_filter_keys_order_and_abort", (1, 2)),
            ("case_3_map_values_and_value_map_alias", (1, 2)),
            ("case_4_pick_and_omit_shallow_copy_and_forced", (1, 2, 3, 4, 5)),
            ("case_5_define_property_hidden_symbol_and_redefine", (1, 2, 3, 4, 5)),
        ),
    ),
    "004": PlanSpec(
        plan_id="004",
        lock_key="004",
        map_rel="upstream/maps/vendor/cosmokit/src/volatile.toml",
        target_module="volatile",
        target_rel="vendor/cosmokit/src/volatile.at",
        test_rel="vendor/cosmokit/tests/volatile.spec.at",
        upstream_filter="@deepseek-ai/cosmokit...",
        upstream_spec_rel="scripts/volatile-config.spec.ts",
        tsconfig_pkg_name="@deepseek-ai/cosmokit",
        tsconfig_expected_path="./vendor/cosmokit/src",
        expected_vitest_count=1,
        expected_auto_cases=5,
        extra_auto_modules=(
            ("misc.at", "vendor/cosmokit/src/misc.at"),
            ("volatile_consumer.at", "vendor/cosmokit/tests/volatile_consumer.at"),
        ),
        forbidden_tokens=("use.rs", "extern \"C\""),
        driver_kind="cosmokit-volatile",
        probe_rel="tools/dsh/probes/cosmokit-volatile.ts",
        type_probe_rel="tools/dsh/probes/cosmokit-volatile-types.ts",
        upstream_license_rel="vendor/cosmokit/LICENSE",
        pnpm_filters=(
            "@deepseek-ai/cosmokit...",
            "@deepseek-ai/schemastery...",
            "@deepseek-ai/cordis...",
        ),
        vitest_name_pattern="enumerates references through shared config containers",
        expected_case_steps=(
            ("case_1_v01_shared_containers_cycles_and_root", (1, 2)),
            ("case_2_v02_snapshot_deep_copy_freeze_and_shared_subtrees", (1, 2)),
            ("case_3_v02_snapshot_rejections_exact_errors", (1,)),
            ("case_4_v03_update_identity_old_snapshot_and_rejected_candidate", (1, 2)),
            ("case_5_v03_cross_module_protocol_and_spoof_rejection", (1,)),
        ),
    ),
    "005": PlanSpec(
        plan_id="005",
        lock_key="005",
        map_rel="upstream/maps/vendor/cosmokit/src/array.toml",
        target_module="array",
        target_rel="vendor/cosmokit/src/array.at",
        test_rel="vendor/cosmokit/tests/array.spec.at",
        upstream_filter="@deepseek-ai/cosmokit...",
        upstream_spec_rel="",
        tsconfig_pkg_name="@deepseek-ai/cosmokit",
        tsconfig_expected_path="./vendor/cosmokit/src",
        expected_vitest_count=0,
        expected_auto_cases=4,
        extra_auto_modules=(
            ("misc.at", "vendor/cosmokit/src/misc.at"),
            ("array_consumer.at", "vendor/cosmokit/tests/array_consumer.at"),
        ),
        forbidden_tokens=("use.rs", "extern \"C\""),
        driver_kind="probe",
        probe_rel="tools/dsh/probes/cosmokit-array.ts",
        type_probe_rel="tools/dsh/probes/cosmokit-array-types.ts",
        upstream_license_rel="vendor/cosmokit/LICENSE",
        expected_case_steps=(
            ("case_1_v01_set_ops_order_duplicates_and_refs", (1, 2)),
            ("case_2_v02_nan_neg_zero_and_type_distinction", (1,)),
            ("case_3_v03_sparse_holes_in_place_remove_and_frozen", (1, 2)),
            ("case_4_v04_make_array_identity_and_nullish", (1,)),
        ),
    ),
    "006": PlanSpec(
        plan_id="006",
        lock_key="006",
        map_rel="upstream/maps/vendor/cosmokit/src/string.toml",
        target_module="string",
        target_rel="vendor/cosmokit/src/string.at",
        test_rel="vendor/cosmokit/tests/string.spec.at",
        upstream_filter="@deepseek-ai/cosmokit...",
        upstream_spec_rel="",
        tsconfig_pkg_name="@deepseek-ai/cosmokit",
        tsconfig_expected_path="./vendor/cosmokit/src",
        expected_vitest_count=0,
        expected_auto_cases=4,
        extra_auto_modules=(
            ("misc.at", "vendor/cosmokit/src/misc.at"),
            ("string_consumer.at", "vendor/cosmokit/tests/string_consumer.at"),
        ),
        forbidden_tokens=("use.rs", "extern \"C\""),
        driver_kind="probe",
        probe_rel="tools/dsh/probes/cosmokit-string.ts",
        type_probe_rel="tools/dsh/probes/cosmokit-string-types.ts",
        upstream_license_rel="vendor/cosmokit/LICENSE",
        ts_node_flags=("--experimental-transform-types",),
        expected_case_steps=(
            ("case_1_v01_case_tokenize_and_camel", (1,)),
            ("case_2_v02_utf16_capitalize_aliases_and_divergence", (1,)),
            ("case_3_v03_format_property_and_paths", (1,)),
            ("case_4_v04_logger_consumer_and_edge_cases", (1,)),
        ),
    ),
    "007": PlanSpec(
        plan_id="007",
        lock_key="007",
        map_rel="upstream/maps/vendor/cosmokit/src/time.toml",
        target_module="time",
        target_rel="vendor/cosmokit/src/time.at",
        test_rel="vendor/cosmokit/tests/time.spec.at",
        upstream_filter="@deepseek-ai/cosmokit...",
        upstream_spec_rel="",
        tsconfig_pkg_name="@deepseek-ai/cosmokit",
        tsconfig_expected_path="./vendor/cosmokit/src",
        expected_vitest_count=0,
        expected_auto_cases=4,
        extra_auto_modules=(
            ("time_consumer.at", "vendor/cosmokit/tests/time_consumer.at"),
        ),
        forbidden_tokens=("use.rs", "extern \"C\""),
        driver_kind="probe",
        probe_rel="tools/dsh/probes/cosmokit-time.ts",
        type_probe_rel="tools/dsh/probes/cosmokit-time-types.ts",
        upstream_license_rel="vendor/cosmokit/LICENSE",
        ts_node_flags=("--experimental-transform-types",),
        expected_case_steps=(
            ("case_1_v01_constants_tz_and_date_number", (1,)),
            ("case_2_v02_parse_time_and_fixed_clock_parse_date", (1,)),
            ("case_3_v03_format_rounding_digits_and_template", (1,)),
            ("case_4_v04_logger_console_real_and_fixed_clock", (1,)),
        ),
    ),
    "008": PlanSpec(
        plan_id="008",
        lock_key="008",
        map_rel="upstream/maps/vendor/cosmokit/src/types.toml",
        target_module="types",
        target_rel="vendor/cosmokit/src/types.at",
        test_rel="vendor/cosmokit/tests/binary.spec.at",
        upstream_filter="@deepseek-ai/cosmokit...",
        upstream_spec_rel="",
        tsconfig_pkg_name="@deepseek-ai/cosmokit",
        tsconfig_expected_path="./vendor/cosmokit/src",
        expected_vitest_count=0,
        expected_auto_cases=4,
        extra_auto_modules=(
            ("misc.at", "vendor/cosmokit/src/misc.at"),
            ("volatile.at", "vendor/cosmokit/src/volatile.at"),
            ("binary_consumer.at", "vendor/cosmokit/tests/binary_consumer.at"),
        ),
        forbidden_tokens=("use.rs", "extern \"C\""),
        driver_kind="probe",
        probe_rel="tools/dsh/probes/cosmokit-binary.ts",
        type_probe_rel="tools/dsh/probes/cosmokit-binary-types.ts",
        upstream_license_rel="vendor/cosmokit/LICENSE",
        ts_node_flags=("--experimental-transform-types",),
        expected_case_steps=(
            ("case_1_is_predicates", (1,)),
            ("case_2_binary_source_and_views", (1,)),
            ("case_3_base64_hex_and_env_branches", (1,)),
            ("case_4_schemastery_arraybuffer_consumer", (1,)),
        ),
    ),
    "009": PlanSpec(
        plan_id="009",
        lock_key="009",
        map_rel="upstream/maps/vendor/cosmokit/src/types.toml",
        target_module="types",
        target_rel="vendor/cosmokit/src/types.at",
        test_rel="vendor/cosmokit/tests/clone-equality.spec.at",
        upstream_filter="@deepseek-ai/cosmokit...",
        upstream_spec_rel="scripts/volatile-config.spec.ts",
        tsconfig_pkg_name="@deepseek-ai/cosmokit",
        tsconfig_expected_path="./vendor/cosmokit/src",
        expected_vitest_count=2,
        expected_auto_cases=4,
        extra_auto_modules=(
            ("misc.at", "vendor/cosmokit/src/misc.at"),
            ("volatile.at", "vendor/cosmokit/src/volatile.at"),
            ("clone_equality_consumer.at", "vendor/cosmokit/tests/clone_equality_consumer.at"),
        ),
        forbidden_tokens=("use.rs", "extern \"C\""),
        driver_kind="probe",
        probe_rel="tools/dsh/probes/cosmokit-clone-equality.ts",
        type_probe_rel="tools/dsh/probes/cosmokit-clone-equality-types.ts",
        upstream_license_rel="vendor/cosmokit/LICENSE",
        pnpm_filters=(
            "@deepseek-ai/cosmokit...",
            "@deepseek-ai/schemastery...",
            "@deepseek-ai/cordis...",
        ),
        vitest_name_patterns=(
            "ignores reference contents while retaining ordinary differences",
            "compares sparse array slots as undefined in both directions",
        ),
        expected_vitest_total_count=17,
        ts_node_flags=("--experimental-transform-types",),
        expected_case_steps=(
            ("case_1_v01_clone_graph_descriptors_and_specials", (1, 2)),
            ("case_2_v02_sparse_arrays_nullable_and_undefined_keys", (1,)),
            ("case_3_v03_volatile_cycles_dag_and_specials", (1, 2)),
            ("case_4_v04_loader_two_layer_and_schemastery_clone", (1,)),
        ),
    ),
    "010": PlanSpec(
        plan_id="010",
        lock_key="010",
        map_rel="upstream/maps/vendor/cosmokit/src/index.toml",
        target_module="index",
        target_rel="vendor/cosmokit/src/index.at",
        test_rel="vendor/cosmokit/tests/index.spec.at",
        upstream_filter="@deepseek-ai/cosmokit...",
        upstream_spec_rel="",
        tsconfig_pkg_name="@deepseek-ai/cosmokit",
        tsconfig_expected_path="./vendor/cosmokit/src",
        expected_vitest_count=0,
        expected_auto_cases=4,
        extra_auto_modules=(
            ("misc.at", "vendor/cosmokit/src/misc.at"),
            ("volatile.at", "vendor/cosmokit/src/volatile.at"),
            ("array.at", "vendor/cosmokit/src/array.at"),
            ("string.at", "vendor/cosmokit/src/string.at"),
            ("time.at", "vendor/cosmokit/src/time.at"),
            ("types.at", "vendor/cosmokit/src/types.at"),
            ("consumer_cordis_logger.at", "vendor/cosmokit/tests/consumer_cordis_logger.at"),
            ("consumer_loader_schema.at", "vendor/cosmokit/tests/consumer_loader_schema.at"),
        ),
        forbidden_tokens=("use.rs", "extern \"C\""),
        driver_kind="probe",
        probe_rel="tools/dsh/probes/cosmokit-index.ts",
        type_probe_rel="tools/dsh/probes/cosmokit-index-types.ts",
        upstream_license_rel="vendor/cosmokit/LICENSE",
        ts_node_flags=("--experimental-transform-types",),
        expected_case_steps=(
            ("case_1_v01_barrel_40_runtime_exports", (1,)),
            ("case_2_v02_shared_state_across_consumers", (1,)),
            ("case_3_v03_long_process_heap_lifecycle", (1,)),
            ("case_4_v04_downstream_consumer_flows", (1,)),
        ),
    ),
    "018": PlanSpec(
        plan_id="018",
        lock_key="018",
        map_rel="upstream/maps/vendor/schemastery/src/index.toml",
        target_module="index",
        target_rel="vendor/schemastery/src/index.at",
        test_rel="vendor/schemastery/tests/schema-core.spec.at",
        upstream_filter="@deepseek-ai/schemastery...",
        upstream_spec_rel="",
        tsconfig_pkg_name="@deepseek-ai/schemastery",
        tsconfig_expected_path="./vendor/schemastery/src",
        expected_vitest_count=0,
        expected_auto_cases=3,
        extra_auto_modules=(
            ("schema_core_consumer_b.at", "vendor/schemastery/tests/schema_core_consumer_b.at"),
        ),
        auto_pac_deps=(
            ("cosmokit", "vendor/cosmokit"),
            ("schemastery", "vendor/schemastery"),
        ),
        forbidden_tokens=("use.rs", "extern \"C\""),
        driver_kind="probe",
        probe_rel="tools/dsh/probes/schema-core.ts",
        extra_ts_probe_files=(
            ("schema-core-consumer-b.ts", "tools/dsh/probes/schema-core-consumer-b.ts"),
        ),
        type_probe_rel="tools/dsh/probes/schema-core-types.ts",
        upstream_license_rel="vendor/schemastery/LICENSE",
        pnpm_filters=(
            "@deepseek-ai/cosmokit...",
            "@deepseek-ai/schemastery...",
        ),
        ts_use_rc_loader=True,
        expected_case_steps=(
            ("case_1_v01_callable_uid_tostring_and_tuple", (1, 2, 3, 4)),
            ("case_2_v02_default_clone_ignore_required_standard", (1, 2, 3, 4)),
            ("case_3_v03_error_paths_spoof_and_loose_boundaries", (1, 2, 3, 4, 5)),
        ),
    ),
    "019": PlanSpec(
        plan_id="019",
        lock_key="019",
        map_rel="upstream/maps/vendor/schemastery/src/index.toml",
        target_module="index",
        target_rel="vendor/schemastery/src/index.at",
        test_rel="vendor/schemastery/tests/schema-primitives.spec.at",
        upstream_filter="@deepseek-ai/schemastery...",
        upstream_spec_rel="",
        tsconfig_pkg_name="@deepseek-ai/schemastery",
        tsconfig_expected_path="./vendor/schemastery/src",
        expected_vitest_count=0,
        expected_auto_cases=3,
        auto_pac_deps=(
            ("cosmokit", "vendor/cosmokit"),
            ("schemastery", "vendor/schemastery"),
        ),
        forbidden_tokens=("use.rs", "extern \"C\""),
        driver_kind="probe",
        probe_rel="tools/dsh/probes/schema-primitives.ts",
        type_probe_rel="tools/dsh/probes/schema-primitives-types.ts",
        upstream_license_rel="vendor/schemastery/LICENSE",
        pnpm_filters=(
            "@deepseek-ai/cosmokit...",
            "@deepseek-ai/schemastery...",
        ),
        ts_use_rc_loader=True,
        expected_case_steps=(
            ("case_1_v01_from_never_const_is_and_formatters", (1, 2, 3, 4)),
            ("case_2_v02_number_step_range_and_string_pattern", (1, 2, 3, 4)),
            ("case_3_v03_bitset_and_const_identity", (1, 2, 3)),
        ),
    ),
    "020": PlanSpec(
        plan_id="020",
        lock_key="020",
        map_rel="upstream/maps/vendor/schemastery/src/index.toml",
        target_module="index",
        target_rel="vendor/schemastery/src/index.at",
        test_rel="vendor/schemastery/tests/schema-compose.spec.at",
        upstream_filter="@deepseek-ai/schemastery...",
        upstream_spec_rel="",
        tsconfig_pkg_name="@deepseek-ai/schemastery",
        tsconfig_expected_path="./vendor/schemastery/src",
        expected_vitest_count=0,
        expected_auto_cases=4,
        auto_pac_deps=(
            ("cosmokit", "vendor/cosmokit"),
            ("schemastery", "vendor/schemastery"),
        ),
        forbidden_tokens=("use.rs", "extern \"C\""),
        driver_kind="probe",
        probe_rel="tools/dsh/probes/schema-compose.ts",
        type_probe_rel="tools/dsh/probes/schema-compose-types.ts",
        upstream_license_rel="vendor/schemastery/LICENSE",
        pnpm_filters=(
            "@deepseek-ai/cosmokit...",
            "@deepseek-ai/schemastery...",
        ),
        ts_use_rc_loader=True,
        expected_case_steps=(
            ("case_1_v01_array_dict_tuple_and_in_place_set_push", (1, 2, 3, 4)),
            ("case_2_v02_transform_writeback_and_callback_counts", (1, 2, 3)),
            ("case_3_v03_object_autofix_union_and_intersect", (1, 2, 3, 4)),
            ("case_4_v04_date_regexp_and_arraybuffer", (1, 2, 3)),
        ),
    ),
    "021": PlanSpec(
        plan_id="021",
        lock_key="021",
        map_rel="upstream/maps/vendor/schemastery/src/index.toml",
        target_module="index",
        target_rel="vendor/schemastery/src/index.at",
        test_rel="vendor/schemastery/tests/schema-roundtrip.spec.at",
        upstream_filter="@deepseek-ai/schemastery...",
        upstream_spec_rel="",
        tsconfig_pkg_name="@deepseek-ai/schemastery",
        tsconfig_expected_path="./vendor/schemastery/src",
        expected_vitest_count=0,
        expected_auto_cases=4,
        auto_pac_deps=(
            ("cosmokit", "vendor/cosmokit"),
            ("schemastery", "vendor/schemastery"),
        ),
        forbidden_tokens=("use.rs", "extern \"C\""),
        driver_kind="probe",
        probe_rel="tools/dsh/probes/schema-roundtrip.ts",
        type_probe_rel="tools/dsh/probes/schema-roundtrip-types.ts",
        upstream_license_rel="vendor/schemastery/LICENSE",
        pnpm_filters=(
            "@deepseek-ai/cosmokit...",
            "@deepseek-ai/schemastery...",
        ),
        ts_use_rc_loader=True,
        expected_case_steps=(
            ("case_1_v01_tojson_refs_two_pass_and_callbacks", (1, 2, 3)),
            ("case_2_v02_i18n_merge_desc_badges_and_meta", (1, 2)),
            ("case_3_v03_lazy_evaluation_and_cycles", (1, 2)),
            ("case_4_v04_simplify_all_branches", (1, 2)),
        ),
    ),
    "022": PlanSpec(
        plan_id="022",
        lock_key="022",
        map_rel="upstream/maps/vendor/schemastery/src/index.toml",
        target_module="index",
        target_rel="vendor/schemastery/src/index.at",
        test_rel="vendor/schemastery/tests/schema-volatile.spec.at",
        upstream_filter="@deepseek-ai/schemastery...",
        upstream_spec_rel="scripts/volatile-config.spec.ts",
        tsconfig_pkg_name="@deepseek-ai/schemastery",
        tsconfig_expected_path="./vendor/schemastery/src",
        expected_vitest_count=17,
        expected_auto_cases=4,
        auto_pac_deps=(
            ("cosmokit", "vendor/cosmokit"),
            ("schemastery", "vendor/schemastery"),
        ),
        forbidden_tokens=("use.rs", "extern \"C\""),
        driver_kind="probe",
        probe_rel="tools/dsh/probes/schema-volatile.ts",
        type_probe_rel="tools/dsh/probes/schema-volatile-types.ts",
        upstream_license_rel="vendor/schemastery/LICENSE",
        pnpm_filters=(
            "@deepseek-ai/cosmokit...",
            "@deepseek-ai/schemastery...",
            "@deepseek-ai/cordis...",
        ),
        ts_use_rc_loader=True,
        expected_case_steps=(
            ("case_1_v01_config_defaults_simplify_autofix_and_freeze", (1, 2)),
            ("case_2_v02_seven_placements_and_shared_node_seen", (1, 2)),
            ("case_3_v03_repeat_lazy_metafree_date_and_role", (1, 2)),
            ("case_4_v04_line99_config_deep_equal_and_121_133", (1,)),
        ),
    ),
    "023": PlanSpec(
        plan_id="023",
        lock_key="023",
        map_rel="upstream/maps/packages/settings/settings/src/redact.toml",
        target_module="redact",
        target_rel="packages/settings/settings/src/redact.at",
        test_rel="packages/settings/settings/tests/settings-redact.spec.at",
        upstream_filter="@deepseek-ai/dsh-settings...",
        upstream_spec_rel="packages/settings/settings/tests/redact.spec.ts",
        tsconfig_pkg_name="@deepseek-ai/dsh-settings",
        tsconfig_expected_path="./packages/settings/settings/src",
        expected_vitest_count=9,
        expected_auto_cases=4,
        auto_pac_deps=(
            ("cosmokit", "vendor/cosmokit"),
            ("schemastery", "vendor/schemastery"),
            ("cordis", "vendor/cordis"),
            ("loader", "vendor/loader"),
            ("include", "vendor/include"),
            ("group", "vendor/group"),
            ("atomic_write", "packages/util/atomic-write"),
            ("native_command", "packages/util/native-command"),
            ("home_paths", "packages/util/home-paths"),
            ("package_manifest", "packages/util/package-manifest"),
            ("official_bundles", "packages/util/official-bundles"),
            ("launch_environment", "packages/util/launch-environment"),
            ("brand", "packages/util/brand"),
            ("util_values", "packages/util/values"),
            ("app_boot", "packages/boot/app-boot"),
            ("config_editor", "packages/boot/config-editor"),
            ("settings", "packages/settings/settings"),
        ),
        forbidden_tokens=("use.rs", "extern \"C\""),
        driver_kind="probe",
        probe_rel="tools/dsh/probes/settings-redact.ts",
        type_probe_rel="tools/dsh/probes/settings-redact-types.ts",
        pnpm_filters=(
            "@deepseek-ai/cosmokit...",
            "@deepseek-ai/schemastery...",
            "@deepseek-ai/dsh-settings...",
        ),
        ts_use_rc_loader=True,
        expected_case_steps=(
            ("case_1_v01_adapter_containers_unset_and_falsy_values", (1, 2)),
            ("case_2_v02_immutability_unknown_keys_and_malformed", (1,)),
            ("case_3_v02_union_intersect_transform_and_dedup", (1,)),
            ("case_4_v03_line67_volatile_roundtrip_and_barrel", (1,)),
        ),
    ),
    "024": PlanSpec(
        plan_id="024",
        lock_key="024",
        map_rel="upstream/maps/vendor/cordis/src/utils.toml",
        target_module="utils",
        target_rel="vendor/cordis/src/utils.at",
        test_rel="vendor/cordis/tests/utils.spec.at",
        upstream_filter="@deepseek-ai/cordis...",
        upstream_spec_rel="",
        tsconfig_pkg_name="@deepseek-ai/cordis",
        tsconfig_expected_path="./vendor/cordis/src",
        expected_vitest_count=0,
        expected_auto_cases=4,
        auto_pac_deps=(
            ("cosmokit", "vendor/cosmokit"),
            ("cordis", "vendor/cordis"),
        ),
        forbidden_tokens=("use.rs", "extern \"C\""),
        driver_kind="probe",
        probe_rel="tools/dsh/probes/cordis-utils.ts",
        type_probe_rel="tools/dsh/probes/cordis-utils-types.ts",
        upstream_license_rel="vendor/cordis/LICENSE",
        pnpm_filters=(
            "@deepseek-ai/cosmokit...",
            "@deepseek-ai/cordis...",
        ),
        ts_use_rc_loader=True,
        ts_typeprobe_relaxed_any=True,
        expected_case_steps=(
            ("case_1_v01_disposable_list_and_symbols", (1, 2)),
            ("case_2_v02_constructors_objects_and_prototypes", (1, 2)),
            ("case_3_v03_with_props_traceable_shadow_and_callable", (1, 2)),
            ("case_4_v04_stack_splicing_and_compose_error", (1, 2)),
        ),
    ),
    "025": PlanSpec(
        plan_id="025",
        lock_key="025",
        map_rel="upstream/maps/vendor/cordis/src/context.toml",
        target_module="context",
        target_rel="vendor/cordis/src/context.at",
        test_rel="vendor/cordis/tests/core.spec.at",
        upstream_filter="@deepseek-ai/cordis...",
        upstream_spec_rel="",
        tsconfig_pkg_name="@deepseek-ai/cordis",
        tsconfig_expected_path="./vendor/cordis/src",
        expected_vitest_count=0,
        expected_auto_cases=4,
        auto_pac_deps=(
            ("cosmokit", "vendor/cosmokit"),
            ("cordis", "vendor/cordis"),
        ),
        forbidden_tokens=("use.rs", "extern \"C\""),
        driver_kind="probe",
        probe_rel="tools/dsh/probes/cordis-core.ts",
        type_probe_rel="tools/dsh/probes/cordis-core-types.ts",
        upstream_license_rel="vendor/cordis/LICENSE",
        pnpm_filters=(
            "@deepseek-ai/cosmokit...",
            "@deepseek-ai/cordis...",
        ),
        ts_use_rc_loader=True,
        ts_typeprobe_relaxed_any=True,
        expected_case_steps=(
            ("case_1_v01_context_brand_extend_isolate_intercept", (1, 2)),
            ("case_2_v02_reflect_provide_accessor_mixin_proxy", (1, 2)),
            ("case_3_v03_events_modes_symbols_filter_and_errors", (1, 2)),
            ("case_4_v04_logger_format_color_levels_errors_and_buffer", (1, 2)),
        ),
    ),
    "026": PlanSpec(
        plan_id="026",
        lock_key="026",
        map_rel="upstream/maps/vendor/cordis/src/fiber.toml",
        target_module="fiber",
        target_rel="vendor/cordis/src/fiber.at",
        test_rel="vendor/cordis/tests/lifecycle.spec.at",
        upstream_filter="@deepseek-ai/cordis...",
        upstream_spec_rel="scripts/cordis-core-lifecycle.spec.ts",
        tsconfig_pkg_name="@deepseek-ai/cordis",
        tsconfig_expected_path="./vendor/cordis/src",
        expected_vitest_count=12,
        expected_auto_cases=4,
        auto_pac_deps=(
            ("cosmokit", "vendor/cosmokit"),
            ("cordis", "vendor/cordis"),
        ),
        forbidden_tokens=("use.rs", "extern \"C\""),
        driver_kind="probe",
        probe_rel="tools/dsh/probes/cordis-lifecycle.ts",
        type_probe_rel="tools/dsh/probes/cordis-lifecycle-types.ts",
        upstream_license_rel="vendor/cordis/LICENSE",
        pnpm_filters=(
            "@deepseek-ai/cosmokit...",
            "@deepseek-ai/cordis...",
        ),
        ts_use_rc_loader=True,
        ts_typeprobe_relaxed_any=True,
        expected_case_steps=(
            ("case_1_v01_registry_inject_validation_and_effects", (1, 2)),
            ("case_2_v02_coalesced_updates_and_superseded_failure", (1, 2)),
            ("case_3_v03_isolated_provider_teardown_and_own_provisions", (1, 2)),
            ("case_4_v04_retained_updates_race_guards_and_config_identity", (1, 2)),
        ),
    ),
    "027": PlanSpec(
        plan_id="027",
        lock_key="027",
        map_rel="upstream/maps/vendor/cordis/src/index.toml",
        target_module="index",
        target_rel="vendor/cordis/src/index.at",
        test_rel="vendor/cordis/tests/service_index.spec.at",
        upstream_filter="@deepseek-ai/cordis...",
        upstream_spec_rel="",
        tsconfig_pkg_name="@deepseek-ai/cordis",
        tsconfig_expected_path="./vendor/cordis/src",
        expected_vitest_count=0,
        expected_auto_cases=4,
        auto_pac_deps=(
            ("cosmokit", "vendor/cosmokit"),
            ("cordis", "vendor/cordis"),
        ),
        forbidden_tokens=("use.rs", "extern \"C\""),
        driver_kind="probe",
        probe_rel="tools/dsh/probes/cordis-service-index.ts",
        type_probe_rel="tools/dsh/probes/cordis-service-index-types.ts",
        upstream_license_rel="vendor/cordis/LICENSE",
        pnpm_filters=(
            "@deepseek-ai/cosmokit...",
            "@deepseek-ai/cordis...",
        ),
        ts_use_rc_loader=True,
        ts_typeprobe_relaxed_any=True,
        ts_node_flags=("--experimental-transform-types",),
        expected_case_steps=(
            ("case_1_v01_service_provide_check_tracker_and_lifecycle", (1, 2)),
            ("case_2_v02_service_callable_extend_and_filter", (1, 2)),
            ("case_3_v03_service_resolve_config_and_has_instance", (1, 2)),
            ("case_4_v04_package_barrel_and_cross_package_flow", (1, 2)),
        ),
    ),
    "028": PlanSpec(
        plan_id="028",
        lock_key="028",
        map_rel="upstream/maps/vendor/loader/src/config/diff.toml",
        target_module="config_diff",
        target_rel="vendor/loader/src/config_diff.at",
        test_rel="vendor/loader/tests/config_diff.spec.at",
        upstream_filter="@deepseek-ai/cordis-plugin-loader...",
        upstream_spec_rel="scripts/loader-config-diff.spec.ts",
        tsconfig_pkg_name="@deepseek-ai/cordis-plugin-loader",
        tsconfig_expected_path="./vendor/loader/src",
        expected_vitest_count=11,
        expected_auto_cases=4,
        auto_pac_deps=(
            ("cosmokit", "vendor/cosmokit"),
            ("schemastery", "vendor/schemastery"),
            ("cordis", "vendor/cordis"),
            ("loader", "vendor/loader"),
        ),
        forbidden_tokens=("use.rs", "extern \"C\""),
        driver_kind="probe",
        probe_rel="tools/dsh/probes/loader-config-diff.ts",
        type_probe_rel="tools/dsh/probes/loader-config-diff-types.ts",
        upstream_license_rel="vendor/loader/LICENSE",
        pnpm_filters=(
            "@deepseek-ai/cosmokit...",
            "@deepseek-ai/schemastery...",
            "@deepseek-ai/cordis...",
            "@deepseek-ai/cordis-plugin-loader...",
        ),
        ts_use_rc_loader=True,
        ts_typeprobe_relaxed_any=True,
        ts_node_flags=("--experimental-transform-types",),
        expected_case_steps=(
            ("case_1_v01_utils_is_js_expr_evaluate_and_interpolate", (1, 2)),
            ("case_2_v02_volatile_frozen_nested_and_roundtrip", (1, 2)),
            ("case_3_v03_non_schemastery_strict_raw_and_defaults", (1, 2)),
            ("case_4_v04_recursive_shared_sparse_proto_and_meta_free", (1, 2)),
        ),
    ),
    "029": PlanSpec(
        plan_id="029",
        lock_key="029",
        map_rel="upstream/maps/vendor/loader/src/config/entry.toml",
        target_module="config_entry",
        target_rel="vendor/loader/src/config_entry.at",
        test_rel="vendor/loader/tests/config_tree.spec.at",
        upstream_filter="@deepseek-ai/cordis-plugin-loader...",
        upstream_spec_rel="",
        tsconfig_pkg_name="@deepseek-ai/cordis-plugin-loader",
        tsconfig_expected_path="./vendor/loader/src",
        expected_vitest_count=0,
        expected_auto_cases=4,
        auto_pac_deps=(
            ("cosmokit", "vendor/cosmokit"),
            ("schemastery", "vendor/schemastery"),
            ("cordis", "vendor/cordis"),
            ("loader", "vendor/loader"),
        ),
        forbidden_tokens=("use.rs", "extern \"C\""),
        driver_kind="probe",
        probe_rel="tools/dsh/probes/loader-config-tree.ts",
        type_probe_rel="tools/dsh/probes/loader-config-tree-types.ts",
        upstream_license_rel="vendor/loader/LICENSE",
        pnpm_filters=(
            "@deepseek-ai/cosmokit...",
            "@deepseek-ai/schemastery...",
            "@deepseek-ai/cordis...",
            "@deepseek-ai/cordis-plugin-loader...",
        ),
        ts_use_rc_loader=True,
        ts_typeprobe_relaxed_any=True,
        ts_typeprobe_node_types=True,
        ts_node_flags=("--experimental-transform-types",),
        expected_case_steps=(
            ("case_1_v01_entry_options_sort_disabled_and_group_crud", (1, 2)),
            ("case_2_v02_tree_resolve_move_collision_and_commit_log", (1, 2)),
            ("case_3_v03_volatile_hot_commit_fallback_and_listener_isolation", (1, 2)),
            ("case_4_v04_isolate_realms_service_migration_intercept_and_gc", (1, 2)),
        ),
    ),
    "030": PlanSpec(
        plan_id="030",
        lock_key="030",
        map_rel="upstream/maps/vendor/loader/src/index.toml",
        target_module="index",
        target_rel="vendor/loader/src/index.at",
        test_rel="vendor/loader/tests/loader_index_group.spec.at",
        upstream_filter="@deepseek-ai/cordis-plugin-loader...",
        upstream_spec_rel="scripts/cordis-loader-resolve.spec.ts",
        tsconfig_pkg_name="@deepseek-ai/cordis-plugin-loader",
        tsconfig_expected_path="./vendor/loader/src",
        expected_vitest_count=5,
        expected_auto_cases=4,
        auto_pac_deps=(
            ("cosmokit", "vendor/cosmokit"),
            ("schemastery", "vendor/schemastery"),
            ("cordis", "vendor/cordis"),
            ("loader", "vendor/loader"),
            ("group", "vendor/group"),
        ),
        forbidden_tokens=("use.rs", "extern \"C\""),
        driver_kind="probe",
        probe_rel="tools/dsh/probes/loader-index-group.ts",
        type_probe_rel="tools/dsh/probes/loader-index-group-types.ts",
        upstream_license_rel="vendor/loader/LICENSE",
        pnpm_filters=(
            "@deepseek-ai/cosmokit...",
            "@deepseek-ai/schemastery...",
            "@deepseek-ai/cordis...",
            "@deepseek-ai/cordis-plugin-loader...",
            "@deepseek-ai/cordis-plugin-group...",
        ),
        ts_use_rc_loader=True,
        ts_typeprobe_relaxed_any=True,
        ts_typeprobe_node_types=True,
        ts_node_flags=("--experimental-transform-types",),
        expected_case_steps=(
            ("case_1_v01_loader_setup_locate_unwrap_and_group_package", (1, 2)),
            ("case_2_v02_config_interpolate_commit_update_and_service_check", (1, 2)),
            ("case_3_v03_internal_plugin_eight_branches_and_volatile_e2e", (1, 2)),
            ("case_4_v04_resolve_cache_fallback_and_internal_module_loader", (1, 2)),
        ),
    ),
    "031": PlanSpec(
        plan_id="031",
        lock_key="031",
        map_rel="upstream/maps/vendor/timer/src/index.toml",
        target_module="index",
        target_rel="vendor/timer/src/index.at",
        test_rel="vendor/timer/tests/timer_logger_console.spec.at",
        upstream_filter="@deepseek-ai/cordis-plugin-timer...",
        upstream_spec_rel="scripts/cordis-timer.spec.ts",
        tsconfig_pkg_name="@deepseek-ai/cordis-plugin-timer",
        tsconfig_expected_path="./vendor/timer/src",
        expected_vitest_count=7,
        expected_auto_cases=4,
        auto_pac_deps=(
            ("cosmokit", "vendor/cosmokit"),
            ("schemastery", "vendor/schemastery"),
            ("cordis", "vendor/cordis"),
            ("timer", "vendor/timer"),
            ("logger_console", "vendor/logger-console"),
        ),
        forbidden_tokens=("use.rs", "extern \"C\""),
        driver_kind="probe",
        probe_rel="tools/dsh/probes/timer-logger-console.ts",
        type_probe_rel="tools/dsh/probes/timer-logger-console-types.ts",
        upstream_license_rel="vendor/timer/LICENSE",
        pnpm_filters=(
            "@deepseek-ai/cosmokit...",
            "@deepseek-ai/schemastery...",
            "@deepseek-ai/cordis...",
            "@deepseek-ai/cordis-plugin-timer...",
            "@deepseek-ai/cordis-plugin-logger-console...",
        ),
        ts_use_rc_loader=True,
        ts_typeprobe_relaxed_any=True,
        ts_typeprobe_node_types=True,
        ts_node_flags=("--experimental-transform-types",),
        expected_case_steps=(
            ("case_1_v01_timer_mixin_and_timeout_modes", (1, 2)),
            ("case_2_v02_interval_async_iter_throttle_debounce", (1, 2)),
            ("case_3_v03_logger_console_shared_and_node", (1, 2)),
            ("case_4_v04_logger_console_browser_and_lifecycle", (1, 2)),
        ),
    ),
    "032": PlanSpec(
        plan_id="032",
        lock_key="032",
        map_rel="upstream/maps/vendor/include/src/index.toml",
        target_module="index",
        target_rel="vendor/include/src/index.at",
        test_rel="vendor/include/tests/include.spec.at",
        upstream_filter="@deepseek-ai/cordis-plugin-include...",
        upstream_spec_rel="scripts/cordis-include-journal.spec.ts",
        tsconfig_pkg_name="@deepseek-ai/cordis-plugin-include",
        tsconfig_expected_path="./vendor/include/src",
        expected_vitest_count=11 if sys.platform == "win32" else 12,
        expected_vitest_pending=1 if sys.platform == "win32" else 0,
        expected_vitest_total_count=12,
        expected_auto_cases=4,
        auto_pac_deps=(
            ("cosmokit", "vendor/cosmokit"),
            ("schemastery", "vendor/schemastery"),
            ("cordis", "vendor/cordis"),
            ("loader", "vendor/loader"),
            ("include", "vendor/include"),
        ),
        forbidden_tokens=("use.rs", "extern \"C\""),
        driver_kind="probe",
        probe_rel="tools/dsh/probes/include.ts",
        type_probe_rel="tools/dsh/probes/include-types.ts",
        upstream_license_rel="vendor/include/LICENSE",
        pnpm_filters=(
            "@deepseek-ai/cosmokit...",
            "@deepseek-ai/schemastery...",
            "@deepseek-ai/cordis...",
            "@deepseek-ai/cordis-plugin-loader...",
            "@deepseek-ai/cordis-plugin-include...",
        ),
        ts_use_rc_loader=True,
        ts_typeprobe_relaxed_any=True,
        ts_typeprobe_node_types=True,
        ts_node_flags=("--experimental-transform-types",),
        expected_case_steps=(
            ("case_1_v01_journal_diff_merge_flatten_apply_reconcile", (1, 2)),
            ("case_2_v02_patch_ensure_apply_index_and_route", (1, 2)),
            ("case_3_v03_include_lifecycle_merge_conflict_and_recovery", (1, 2)),
            ("case_4_v04_include_patches_anon_ids_and_cross_tree_move", (1, 2)),
        ),
    ),
    "033": PlanSpec(
        plan_id="033",
        lock_key="033",
        map_rel="upstream/maps/packages/boot/cmdline/src/index.toml",
        target_module="index",
        target_rel="packages/boot/cmdline/src/index.at",
        test_rel="packages/boot/cmdline/tests/cmdline.spec.at",
        upstream_filter="@deepseek-ai/dsh-cmdline...",
        upstream_spec_rel="packages/boot/cmdline/tests/cmdline.spec.ts",
        tsconfig_pkg_name="@deepseek-ai/dsh-cmdline",
        tsconfig_expected_path="./packages/boot/cmdline/src",
        expected_vitest_count=20,
        expected_auto_cases=4,
        auto_pac_deps=(
            ("cosmokit", "vendor/cosmokit"),
            ("schemastery", "vendor/schemastery"),
            ("cordis", "vendor/cordis"),
            ("loader", "vendor/loader"),
            ("include", "vendor/include"),
            ("cmdline", "packages/boot/cmdline"),
        ),
        forbidden_tokens=("use.rs", "extern \"C\""),
        driver_kind="probe",
        probe_rel="tools/dsh/probes/cmdline.ts",
        type_probe_rel="tools/dsh/probes/cmdline-types.ts",
        pnpm_filters=(
            "@deepseek-ai/cosmokit...",
            "@deepseek-ai/schemastery...",
            "@deepseek-ai/cordis...",
            "@deepseek-ai/cordis-plugin-loader...",
            "@deepseek-ai/cordis-plugin-include...",
            "@deepseek-ai/dsh-cmdline...",
        ),
        ts_use_rc_loader=True,
        ts_typeprobe_relaxed_any=True,
        ts_typeprobe_node_types=True,
        ts_node_flags=("--experimental-transform-types",),
        expected_case_steps=(
            ("case_1_v01_loader_include_boot_and_inject_forms", (1, 2)),
            ("case_2_v02_provide_cmdline_snapshot_and_guards", (1, 2)),
            ("case_3_v03_error_rethrow_and_structural_detection", (1, 2)),
            ("case_4_v04_exit_on_stdin_end_lifecycle_and_readiness", (1, 2)),
        ),
    ),
    "034": PlanSpec(
        plan_id="034",
        lock_key="034",
        map_rel="upstream/maps/packages/util/official-bundles/src/index.toml",
        target_module="index",
        target_rel="packages/util/official-bundles/src/index.at",
        test_rel="packages/util/official-bundles/tests/boot_util_core.spec.at",
        upstream_filter="@deepseek-ai/dsh-official-bundles...",
        upstream_spec_rel="packages/util/official-bundles/tests/official-bundles.spec.ts",
        extra_upstream_specs=(
            "packages/util/brand/tests/brand.spec.ts",
            "packages/util/launch-environment/tests/launch-environment.spec.ts",
        ),
        tsconfig_pkg_name="@deepseek-ai/dsh-official-bundles",
        tsconfig_expected_path="./packages/util/official-bundles/src",
        expected_vitest_count=18,
        expected_auto_cases=4,
        auto_pac_deps=(
            ("cosmokit", "vendor/cosmokit"),
            ("schemastery", "vendor/schemastery"),
            ("cordis", "vendor/cordis"),
            ("package_manifest", "packages/util/package-manifest"),
            ("official_bundles", "packages/util/official-bundles"),
            ("brand", "packages/util/brand"),
            ("launch_environment", "packages/util/launch-environment"),
        ),
        forbidden_tokens=("use.rs", "extern \"C\""),
        driver_kind="probe",
        probe_rel="tools/dsh/probes/boot-util-core.ts",
        type_probe_rel="tools/dsh/probes/boot-util-core-types.ts",
        pnpm_filters=(
            "@deepseek-ai/cosmokit...",
            "@deepseek-ai/cordis...",
            "@deepseek-ai/dsh-package-manifest...",
            "@deepseek-ai/dsh-official-bundles...",
            "@deepseek-ai/dsh-brand...",
            "@deepseek-ai/dsh-launch-environment...",
        ),
        ts_use_rc_loader=True,
        ts_typeprobe_relaxed_any=True,
        ts_typeprobe_node_types=True,
        ts_node_flags=("--experimental-transform-types",),
        expected_case_steps=(
            ("case_1_v01_official_bundles_templates_and_sets", (1, 2)),
            ("case_2_v02_on_demand_catalog_and_package_manifest", (1, 2)),
            ("case_3_v03_brand_string_and_number_identity", (1, 2)),
            ("case_4_v04_launch_environment_layers_ssh_and_context", (1, 2)),
        ),
    ),
    "035": PlanSpec(
        plan_id="035",
        lock_key="035",
        map_rel="upstream/maps/packages/util/home-paths/src/index.toml",
        target_module="index",
        target_rel="packages/util/home-paths/src/index.at",
        test_rel="packages/util/home-paths/tests/boot_util_fs.spec.at",
        upstream_filter="@deepseek-ai/dsh-home-paths...",
        upstream_spec_rel="packages/util/home-paths/tests/home-paths.spec.ts",
        extra_upstream_specs=(
            "packages/util/atomic-write/tests/atomic-write.spec.ts",
        ),
        vitest_exclude_names=(
            ("replaces a symlinked target itself without writing through to the referent",)
            if sys.platform == "win32"
            else ()
        ),
        tsconfig_pkg_name="@deepseek-ai/dsh-home-paths",
        tsconfig_expected_path="./packages/util/home-paths/src",
        expected_vitest_count=51 if sys.platform == "win32" else 53,
        expected_vitest_pending=2 if sys.platform == "win32" else 0,
        expected_vitest_total_count=53,
        expected_auto_cases=4,
        auto_pac_deps=(
            ("cosmokit", "vendor/cosmokit"),
            ("schemastery", "vendor/schemastery"),
            ("cordis", "vendor/cordis"),
            ("home_paths", "packages/util/home-paths"),
            ("atomic_write", "packages/util/atomic-write"),
        ),
        forbidden_tokens=("use.rs", "extern \"C\""),
        driver_kind="probe",
        probe_rel="tools/dsh/probes/boot-util-fs.ts",
        type_probe_rel="tools/dsh/probes/boot-util-fs-types.ts",
        pnpm_filters=(
            "@deepseek-ai/cosmokit...",
            "@deepseek-ai/cordis...",
            "@deepseek-ai/dsh-home-paths...",
            "@deepseek-ai/dsh-atomic-write...",
        ),
        ts_use_rc_loader=True,
        ts_typeprobe_relaxed_any=True,
        ts_typeprobe_node_types=True,
        ts_node_flags=("--experimental-transform-types",),
        expected_case_steps=(
            ("case_1_v01_home_paths_expand_resolve_display", (1, 2)),
            ("case_2_v02_home_paths_cache_and_canonicalize", (1, 2)),
            ("case_3_v03_atomic_write_binary_nested_and_lock_lifecycle", (1, 2)),
            ("case_4_v04_atomic_lock_contention_takeover_and_claim_sha256", (1, 2)),
        ),
    ),
    "036": PlanSpec(
        plan_id="036",
        lock_key="036",
        map_rel="upstream/maps/packages/util/values/src/index.toml",
        target_module="index",
        target_rel="packages/util/values/src/index.at",
        test_rel="packages/util/values/tests/util_values.spec.at",
        upstream_filter="@deepseek-ai/dsh-util-values...",
        upstream_spec_rel="packages/util/values/tests/partial-json.spec.ts",
        extra_upstream_specs=(
            "packages/util/values/tests/weak-map-with-values.spec.ts",
        ),
        tsconfig_pkg_name="@deepseek-ai/dsh-util-values",
        tsconfig_expected_path="./packages/util/values/src",
        expected_vitest_count=102,
        expected_vitest_pending=0,
        expected_vitest_total_count=102,
        expected_auto_cases=4,
        auto_pac_deps=(
            ("cosmokit", "vendor/cosmokit"),
            ("schemastery", "vendor/schemastery"),
            ("cordis", "vendor/cordis"),
            ("util_values", "packages/util/values"),
        ),
        forbidden_tokens=("use.rs", "extern \"C\""),
        driver_kind="probe",
        probe_rel="tools/dsh/probes/util-values.ts",
        type_probe_rel="tools/dsh/probes/util-values-types.ts",
        pnpm_filters=(
            "@deepseek-ai/cosmokit...",
            "@deepseek-ai/schemastery...",
            "@deepseek-ai/cordis...",
            "@deepseek-ai/dsh-util-values...",
        ),
        ts_use_rc_loader=True,
        ts_typeprobe_relaxed_any=True,
        ts_typeprobe_node_types=True,
        ts_node_flags=("--experimental-transform-types",),
        expected_case_steps=(
            ("case_1_v01_json_snapshot_validate_equal_and_freeze", (1, 2)),
            ("case_2_v02_weak_map_with_values_lifecycle", (1, 2)),
            ("case_3_v03_partial_arguments_streaming_strings_and_escapes", (1, 2)),
            ("case_4_v04_partial_arguments_values_objects_and_invalid_recovery", (1, 2)),
        ),
    ),
    "037": PlanSpec(
        plan_id="037",
        lock_key="037",
        map_rel="upstream/maps/packages/util/native-command/src/index.toml",
        target_module="index",
        target_rel="packages/util/native-command/src/index.at",
        test_rel="packages/util/native-command/tests/native_command.spec.at",
        upstream_filter="@deepseek-ai/dsh-native-command...",
        upstream_spec_rel="packages/util/native-command/tests/path-opener.spec.ts",
        extra_upstream_specs=(
            "packages/util/native-command/tests/host-environment.spec.ts",
            "packages/util/native-command/tests/native-command.spec.ts",
            "packages/util/native-command/tests/file-applications.spec.ts",
            "packages/util/native-command/tests/file-applications-linux.spec.ts",
            "packages/util/native-command/tests/file-applications-windows.spec.ts",
            "packages/util/native-command/tests/file-applications-linux-native.spec.ts",
        ),
        tsconfig_pkg_name="@deepseek-ai/dsh-native-command",
        tsconfig_expected_path="./packages/util/native-command/src",
        expected_vitest_count=95 if sys.platform != "linux" else 96,
        expected_vitest_pending=1 if sys.platform != "linux" else 0,
        expected_vitest_total_count=96,
        expected_auto_cases=4,
        auto_pac_deps=(
            ("cosmokit", "vendor/cosmokit"),
            ("schemastery", "vendor/schemastery"),
            ("cordis", "vendor/cordis"),
            ("native_command", "packages/util/native-command"),
        ),
        forbidden_tokens=("use.rs", "extern \"C\""),
        driver_kind="probe",
        probe_rel="tools/dsh/probes/native-command.ts",
        type_probe_rel="tools/dsh/probes/native-command-types.ts",
        pnpm_filters=(
            "@deepseek-ai/cosmokit...",
            "@deepseek-ai/schemastery...",
            "@deepseek-ai/cordis...",
            "@deepseek-ai/dsh-native-command...",
        ),
        ts_use_rc_loader=True,
        ts_typeprobe_relaxed_any=True,
        ts_typeprobe_node_types=True,
        ts_node_flags=("--experimental-transform-types",),
        expected_case_steps=(
            ("case_1_v01_host_env_and_path_opener_intents", (1, 2)),
            ("case_2_v02_explorer_encoding_reveal_and_abort", (1, 2)),
            ("case_3_v03_desktop_entry_linux_and_types_validation", (1, 2)),
            ("case_4_v04_file_applications_mac_dedupe_windows_and_open", (1, 2)),
        ),
    ),
    "038": PlanSpec(
        plan_id="038",
        lock_key="038",
        map_rel="upstream/maps/packages/boot/app-boot/src/bundle-platform.toml",
        target_module="bundle_platform",
        target_rel="packages/boot/app-boot/src/bundle_platform.at",
        test_rel="packages/boot/app-boot/tests/app_boot_foundation.spec.at",
        upstream_filter="@deepseek-ai/dsh-app-boot...",
        upstream_spec_rel="packages/boot/app-boot/tests/bundle-platform.spec.ts",
        extra_upstream_specs=(
            "packages/boot/app-boot/tests/plugin-compatibility.spec.ts",
            "packages/boot/app-boot/tests/profile-compatibility.spec.ts",
            "packages/boot/app-boot/tests/startup-diagnostics.spec.ts",
        ),
        tsconfig_pkg_name="@deepseek-ai/dsh-app-boot",
        tsconfig_expected_path="./packages/boot/app-boot/src",
        expected_vitest_count=140,
        expected_vitest_pending=0,
        expected_vitest_total_count=140,
        expected_auto_cases=4,
        auto_pac_deps=(
            ("cosmokit", "vendor/cosmokit"),
            ("schemastery", "vendor/schemastery"),
            ("cordis", "vendor/cordis"),
            ("loader", "vendor/loader"),
            ("include", "vendor/include"),
            ("group", "vendor/group"),
            ("atomic_write", "packages/util/atomic-write"),
            ("native_command", "packages/util/native-command"),
            ("home_paths", "packages/util/home-paths"),
            ("package_manifest", "packages/util/package-manifest"),
            ("official_bundles", "packages/util/official-bundles"),
            ("launch_environment", "packages/util/launch-environment"),
            ("app_boot", "packages/boot/app-boot"),
        ),
        forbidden_tokens=("use.rs", "extern \"C\""),
        driver_kind="probe",
        probe_rel="tools/dsh/probes/app-boot-foundation.ts",
        type_probe_rel="tools/dsh/probes/app-boot-foundation-types.ts",
        pnpm_filters=(
            "@deepseek-ai/cosmokit...",
            "@deepseek-ai/schemastery...",
            "@deepseek-ai/cordis...",
            "@deepseek-ai/cordis-plugin-loader...",
            "@deepseek-ai/dsh-atomic-write...",
            "@deepseek-ai/dsh-native-command...",
            "@deepseek-ai/dsh-app-boot...",
        ),
        ts_use_rc_loader=True,
        ts_typeprobe_relaxed_any=True,
        ts_typeprobe_node_types=True,
        ts_node_flags=("--experimental-transform-types",),
        expected_case_steps=(
            ("case_1_v01_bundle_platform_and_wsl_admission", (1, 2)),
            ("case_2_v02_plugin_compatibility_semver_and_warning", (1, 2)),
            ("case_3_v03_profile_compatibility_read_grant_revoke_and_repair", (1, 2)),
            ("case_4_v04_startup_diagnostics_scopes_caps_and_order", (1, 2)),
        ),
    ),
    "039": PlanSpec(
        plan_id="039",
        lock_key="039",
        map_rel="upstream/maps/packages/boot/app-boot/src/config-schema/document.toml",
        target_module="config_schema_document",
        target_rel="packages/boot/app-boot/src/config_schema_document.at",
        test_rel="packages/boot/app-boot/tests/app_boot_config_schema.spec.at",
        upstream_filter="@deepseek-ai/dsh-app-boot...",
        upstream_spec_rel="packages/boot/app-boot/tests/schemastery-json-schema.spec.ts",
        extra_upstream_specs=(
            "packages/boot/app-boot/tests/config-pattern.spec.ts",
        ),
        tsconfig_pkg_name="@deepseek-ai/dsh-app-boot",
        tsconfig_expected_path="./packages/boot/app-boot/src",
        expected_vitest_count=117,
        expected_vitest_pending=0,
        expected_vitest_total_count=117,
        expected_auto_cases=4,
        auto_pac_deps=(
            ("cosmokit", "vendor/cosmokit"),
            ("schemastery", "vendor/schemastery"),
            ("cordis", "vendor/cordis"),
            ("loader", "vendor/loader"),
            ("include", "vendor/include"),
            ("group", "vendor/group"),
            ("atomic_write", "packages/util/atomic-write"),
            ("native_command", "packages/util/native-command"),
            ("home_paths", "packages/util/home-paths"),
            ("package_manifest", "packages/util/package-manifest"),
            ("official_bundles", "packages/util/official-bundles"),
            ("launch_environment", "packages/util/launch-environment"),
            ("app_boot", "packages/boot/app-boot"),
        ),
        forbidden_tokens=("use.rs", "extern \"C\""),
        driver_kind="probe",
        probe_rel="tools/dsh/probes/app-boot-config-schema.ts",
        type_probe_rel="tools/dsh/probes/app-boot-config-schema-types.ts",
        pnpm_filters=(
            "@deepseek-ai/cosmokit...",
            "@deepseek-ai/schemastery...",
            "@deepseek-ai/cordis...",
            "@deepseek-ai/cordis-plugin-loader...",
            "@deepseek-ai/dsh-atomic-write...",
            "@deepseek-ai/dsh-native-command...",
            "@deepseek-ai/dsh-app-boot...",
        ),
        ts_use_rc_loader=True,
        ts_typeprobe_relaxed_any=True,
        ts_typeprobe_node_types=True,
        ts_node_flags=("--experimental-transform-types",),
        expected_case_steps=(
            ("case_1_v01_native_and_pattern_portability", (1, 2)),
            ("case_2_v02_projector_primitives_containers_and_constants", (1, 2)),
            ("case_3_v03_projector_lazy_volatile_recursive_and_strict_dict", (1, 2)),
            ("case_4_v04_document_composition_entry_patch_and_diagnostics", (1, 2)),
        ),
    ),
    "040": PlanSpec(
        plan_id="040",
        lock_key="040",
        map_rel="upstream/maps/packages/boot/app-boot/src/compatibility-preflight.toml",
        target_module="compatibility_preflight",
        target_rel="packages/boot/app-boot/src/compatibility_preflight.at",
        test_rel="packages/boot/app-boot/tests/app_boot_resolution.spec.at",
        upstream_filter="@deepseek-ai/dsh-app-boot...",
        upstream_spec_rel="packages/boot/app-boot/tests/compatibility-preflight.spec.ts",
        extra_upstream_specs=(
            "packages/boot/app-boot/tests/profile-resolution.spec.ts",
            "packages/boot/app-boot/tests/profile-resolution-worker-bootstrap.spec.ts",
            "packages/boot/app-boot/tests/package-meta.spec.ts",
        ),
        vitest_exclude_names=(
            (
                "excludes profile symlinks to files from linked roots",
                "refuses a manifest icon file symlink owned by another package",
                "refuses a export icon file symlink owned by another package",
                "refuses a row whose a module path that loops cannot be read",
            )
            if sys.platform == "win32"
            else ()
        ),
        tsconfig_pkg_name="@deepseek-ai/dsh-app-boot",
        tsconfig_expected_path="./packages/boot/app-boot/src",
        expected_vitest_count=363 if sys.platform == "win32" else 368,
        expected_vitest_pending=5 if sys.platform == "win32" else 0,
        expected_vitest_total_count=368,
        expected_auto_cases=4,
        auto_pac_deps=(
            ("cosmokit", "vendor/cosmokit"),
            ("schemastery", "vendor/schemastery"),
            ("cordis", "vendor/cordis"),
            ("loader", "vendor/loader"),
            ("include", "vendor/include"),
            ("group", "vendor/group"),
            ("atomic_write", "packages/util/atomic-write"),
            ("native_command", "packages/util/native-command"),
            ("home_paths", "packages/util/home-paths"),
            ("package_manifest", "packages/util/package-manifest"),
            ("official_bundles", "packages/util/official-bundles"),
            ("launch_environment", "packages/util/launch-environment"),
            ("app_boot", "packages/boot/app-boot"),
        ),
        forbidden_tokens=("use.rs", "extern \"C\""),
        driver_kind="probe",
        probe_rel="tools/dsh/probes/app-boot-resolution.ts",
        type_probe_rel="tools/dsh/probes/app-boot-resolution-types.ts",
        pnpm_filters=(
            "@deepseek-ai/cosmokit...",
            "@deepseek-ai/schemastery...",
            "@deepseek-ai/cordis...",
            "@deepseek-ai/cordis-plugin-loader...",
            "@deepseek-ai/cordis-plugin-include...",
            "@deepseek-ai/dsh-atomic-write...",
            "@deepseek-ai/dsh-native-command...",
            "@deepseek-ai/dsh-package-manifest...",
            "@deepseek-ai/dsh-official-bundles...",
            "@deepseek-ai/dsh-app-boot...",
        ),
        ts_use_rc_loader=True,
        ts_typeprobe_relaxed_any=True,
        ts_typeprobe_node_types=True,
        ts_node_flags=("--experimental-transform-types",),
        expected_case_steps=(
            ("case_1_v01_legacy_links_and_bare_package_name", (1, 2)),
            ("case_2_v02_resolver_routing_replace_and_workers", (1, 2)),
            ("case_3_v03_package_meta_locales_and_icons", (1, 2)),
            ("case_4_v04_compatibility_preflight_entries_and_patches", (1, 2)),
        ),
    ),
    "041": PlanSpec(
        plan_id="041",
        lock_key="041",
        map_rel="upstream/maps/packages/boot/app-boot/src/index.toml",
        target_module="index",
        target_rel="packages/boot/app-boot/src/index.at",
        test_rel="packages/boot/app-boot/tests/app_boot_index.spec.at",
        upstream_filter="@deepseek-ai/dsh-app-boot...",
        upstream_spec_rel="packages/boot/app-boot/tests/app-boot.spec.ts",
        extra_upstream_specs=(
            "packages/boot/app-boot/tests/profile.spec.ts",
            "packages/boot/app-boot/tests/config-schema.spec.ts",
            "packages/boot/app-boot/tests/user-patches.spec.ts",
            "packages/boot/app-boot/tests/profile-resolution-service.spec.ts",
            "packages/boot/app-boot/tests/config-reload.spec.ts",
            "packages/boot/app-boot/tests/profile-plugins.spec.ts",
            "packages/boot/app-boot/tests/config-dump.spec.ts",
            "packages/boot/app-boot/tests/profile-sanitize.spec.ts",
            "packages/boot/app-boot/tests/loader-shape.compat.spec.ts",
        ),
        tsconfig_pkg_name="@deepseek-ai/dsh-app-boot",
        tsconfig_expected_path="./packages/boot/app-boot/src",
        expected_vitest_count=250,
        expected_vitest_pending=0,
        expected_vitest_total_count=250,
        expected_auto_cases=4,
        auto_pac_deps=(
            ("cosmokit", "vendor/cosmokit"),
            ("schemastery", "vendor/schemastery"),
            ("cordis", "vendor/cordis"),
            ("loader", "vendor/loader"),
            ("include", "vendor/include"),
            ("group", "vendor/group"),
            ("atomic_write", "packages/util/atomic-write"),
            ("native_command", "packages/util/native-command"),
            ("home_paths", "packages/util/home-paths"),
            ("package_manifest", "packages/util/package-manifest"),
            ("official_bundles", "packages/util/official-bundles"),
            ("launch_environment", "packages/util/launch-environment"),
            ("app_boot", "packages/boot/app-boot"),
        ),
        forbidden_tokens=("use.rs", "extern \"C\""),
        driver_kind="probe",
        probe_rel="tools/dsh/probes/app-boot-index.ts",
        type_probe_rel="tools/dsh/probes/app-boot-index-types.ts",
        pnpm_filters=(
            "@deepseek-ai/cosmokit...",
            "@deepseek-ai/schemastery...",
            "@deepseek-ai/cordis...",
            "@deepseek-ai/cordis-plugin-loader...",
            "@deepseek-ai/cordis-plugin-include...",
            "@deepseek-ai/cordis-plugin-group...",
            "@deepseek-ai/dsh-atomic-write...",
            "@deepseek-ai/dsh-native-command...",
            "@deepseek-ai/dsh-home-paths...",
            "@deepseek-ai/dsh-package-manifest...",
            "@deepseek-ai/dsh-official-bundles...",
            "@deepseek-ai/dsh-launch-environment...",
            "@deepseek-ai/dsh-app-boot...",
        ),
        ts_use_rc_loader=True,
        ts_typeprobe_relaxed_any=True,
        ts_typeprobe_node_types=True,
        ts_node_flags=("--experimental-transform-types",),
        expected_case_steps=(
            ("case_1_v01_env_patches_and_config_dump", (1, 2)),
            ("case_2_v02_profile_lifecycle_plugins_and_sanitize", (1, 2)),
            ("case_3_v03_plugin_packages_service_and_config_schema", (1, 2)),
            ("case_4_v04_boot_lifecycle_and_fail_loud", (1, 2)),
        ),
    ),
    "042": PlanSpec(
        plan_id="042",
        lock_key="042",
        map_rel="upstream/maps/packages/settings/settings/src/index.toml",
        target_module="index",
        target_rel="packages/settings/settings/src/index.at",
        test_rel="packages/settings/settings/tests/config_editor_settings.spec.at",
        upstream_filter="@deepseek-ai/dsh-settings...",
        upstream_spec_rel="packages/settings/settings/tests/configuration.spec.ts",
        extra_upstream_specs=(
            "packages/settings/settings/tests/schema.spec.ts",
            "packages/settings/settings/tests/editor-failures.spec.ts",
            "packages/settings/settings/tests/configuration-inheritance.spec.ts",
        ),
        tsconfig_pkg_name="@deepseek-ai/dsh-settings",
        tsconfig_expected_path="./packages/settings/settings/src",
        expected_vitest_count=37,
        expected_vitest_pending=0,
        expected_vitest_total_count=37,
        expected_auto_cases=4,
        auto_pac_deps=(
            ("cosmokit", "vendor/cosmokit"),
            ("schemastery", "vendor/schemastery"),
            ("cordis", "vendor/cordis"),
            ("loader", "vendor/loader"),
            ("include", "vendor/include"),
            ("group", "vendor/group"),
            ("atomic_write", "packages/util/atomic-write"),
            ("native_command", "packages/util/native-command"),
            ("home_paths", "packages/util/home-paths"),
            ("package_manifest", "packages/util/package-manifest"),
            ("official_bundles", "packages/util/official-bundles"),
            ("launch_environment", "packages/util/launch-environment"),
            ("brand", "packages/util/brand"),
            ("util_values", "packages/util/values"),
            ("app_boot", "packages/boot/app-boot"),
            ("config_editor", "packages/boot/config-editor"),
            ("settings", "packages/settings/settings"),
        ),
        forbidden_tokens=("use.rs", "extern \"C\""),
        driver_kind="probe",
        probe_rel="tools/dsh/probes/config-editor-settings.ts",
        type_probe_rel="tools/dsh/probes/config-editor-settings-types.ts",
        pnpm_filters=(
            "@deepseek-ai/cosmokit...",
            "@deepseek-ai/schemastery...",
            "@deepseek-ai/cordis...",
            "@deepseek-ai/cordis-plugin-loader...",
            "@deepseek-ai/cordis-plugin-include...",
            "@deepseek-ai/cordis-plugin-group...",
            "@deepseek-ai/dsh-atomic-write...",
            "@deepseek-ai/dsh-native-command...",
            "@deepseek-ai/dsh-home-paths...",
            "@deepseek-ai/dsh-package-manifest...",
            "@deepseek-ai/dsh-official-bundles...",
            "@deepseek-ai/dsh-launch-environment...",
            "@deepseek-ai/dsh-brand...",
            "@deepseek-ai/dsh-util-values...",
            "@deepseek-ai/dsh-app-boot...",
            "@deepseek-ai/dsh-config-editor...",
            "@deepseek-ai/dsh-settings...",
        ),
        ts_use_rc_loader=True,
        ts_typeprobe_relaxed_any=True,
        ts_typeprobe_node_types=True,
        ts_node_flags=("--experimental-transform-types",),
        expected_case_steps=(
            ("case_1_v01_schema_forms_and_volatile_projection", (1, 2)),
            ("case_2_v02_config_editor_entries_configuration_and_edit", (1, 2)),
            ("case_3_v03_editor_inheritance_overrides_and_rollback", (1, 2)),
            ("case_4_v04_settings_forms_layers_conflict_and_import", (1, 2)),
        ),
    ),
    "043": PlanSpec(
        plan_id="043",
        lock_key="043",
        map_rel="upstream/maps/packages/core/scope/src/index.toml",
        target_module="index",
        target_rel="packages/core/scope/src/index.at",
        test_rel="packages/core/scope/tests/r4_core_leaves.spec.at",
        upstream_filter="@deepseek-ai/dsh-scope...",
        upstream_spec_rel="packages/core/scope/tests/scope.spec.ts",
        extra_upstream_specs=(
            "packages/core/scope/tests/store.spec.ts",
            "packages/util/crypto/tests/uuid.spec.ts",
            "packages/util/timeout/tests/timeout.spec.ts",
            "packages/llm/deepseek-llm-api-extensions/tests/registry.spec.ts",
        ),
        tsconfig_pkg_name="@deepseek-ai/dsh-scope",
        tsconfig_expected_path="./packages/core/scope/src",
        expected_vitest_count=60,
        expected_vitest_pending=0,
        expected_vitest_total_count=60,
        expected_auto_cases=4,
        auto_pac_deps=(
            ("cosmokit", "vendor/cosmokit"),
            ("schemastery", "vendor/schemastery"),
            ("cordis", "vendor/cordis"),
            ("util_crypto", "packages/util/crypto"),
            ("dsh_timeout", "packages/util/timeout"),
            ("dsh_scope", "packages/core/scope"),
            ("dsh_deepseek_llm_api_extensions", "packages/llm/deepseek-llm-api-extensions"),
        ),
        forbidden_tokens=("use.rs", "extern \"C\""),
        driver_kind="probe",
        probe_rel="tools/dsh/probes/r4-core-leaves.ts",
        type_probe_rel="tools/dsh/probes/r4-core-leaves-types.ts",
        pnpm_filters=(
            "@deepseek-ai/cosmokit...",
            "@deepseek-ai/cordis...",
            "@deepseek-ai/dsh-util-crypto...",
            "@deepseek-ai/dsh-timeout...",
            "@deepseek-ai/dsh-scope...",
            "@deepseek-ai/dsh-deepseek-llm-api-extensions...",
        ),
        ts_use_rc_loader=True,
        ts_typeprobe_relaxed_any=True,
        ts_typeprobe_node_types=True,
        ts_node_flags=("--experimental-transform-types",),
        expected_case_steps=(
            ("case_1_v01_crypto_uuid_and_base64", (1, 2)),
            ("case_2_v02_timeout_clamp_deadline_and_watchdog", (1, 2)),
            ("case_3_v03_scope_chain_target_and_layers", (1, 2)),
            ("case_4_v04_deepseek_extensions_registry_prepare_and_accept", (1, 2)),
        ),
    ),
    "044": PlanSpec(
        plan_id="044",
        lock_key="044",
        map_rel="upstream/maps/packages/typert/protocol/src/index.toml",
        target_module="index",
        target_rel="packages/typert/protocol/src/index.at",
        test_rel="packages/typert/protocol/tests/typert_protocol.spec.at",
        upstream_filter="@deepseek-ai/dsh-typert-protocol...",
        upstream_spec_rel="packages/typert/protocol/tests/protocol.spec.ts",
        extra_upstream_specs=(
            "packages/typert/protocol/tests/owned-value.spec.ts",
            "packages/typert/protocol/tests/remote-access.spec.ts",
            "packages/typert/protocol/tests/remote-info.spec.ts",
        ),
        tsconfig_pkg_name="@deepseek-ai/dsh-typert-protocol",
        tsconfig_expected_path="./packages/typert/protocol/src/index.ts",
        expected_vitest_count=37,
        expected_vitest_pending=0,
        expected_vitest_total_count=37,
        expected_auto_cases=4,
        auto_pac_deps=(
            ("cosmokit", "vendor/cosmokit"),
            ("cordis", "vendor/cordis"),
            ("dsh_brand", "packages/util/brand"),
            ("dsh_typert_protocol", "packages/typert/protocol"),
        ),
        forbidden_tokens=("use.rs", "extern \"C\""),
        driver_kind="probe",
        probe_rel="tools/dsh/probes/typert-protocol.ts",
        type_probe_rel="tools/dsh/probes/typert-protocol-types.ts",
        pnpm_filters=(
            "@deepseek-ai/cosmokit...",
            "@deepseek-ai/cordis...",
            "@deepseek-ai/dsh-brand...",
            "@deepseek-ai/dsh-typert-protocol...",
        ),
        ts_use_rc_loader=True,
        ts_typeprobe_relaxed_any=True,
        ts_typeprobe_node_types=True,
        ts_node_flags=("--experimental-transform-types",),
        expected_case_steps=(
            ("case_1_v01_error_owned_value_and_principal", (1, 2)),
            ("case_2_v02_json_value_and_uplink_item", (1, 2)),
            ("case_3_v03_remote_info_lazy_input_and_invoke", (1, 2)),
            ("case_4_v04_decorators_bindings_and_invocation_accessor", (1, 2)),
        ),
    ),
    "045": PlanSpec(
        plan_id="045",
        lock_key="045",
        map_rel="upstream/maps/packages/session/session-format/src/index.toml",
        target_module="index",
        target_rel="packages/session/session-format/src/index.at",
        test_rel="packages/session/session-format/tests/session_format.spec.at",
        upstream_filter="@deepseek-ai/dsh-session-format...",
        upstream_spec_rel="packages/session/session-format/tests/catalog.spec.ts",
        extra_upstream_specs=(
            "packages/session/session-format/tests/chain.spec.ts",
            "packages/session/session-format/tests/filename.spec.ts",
            "packages/session/session-format/tests/json.spec.ts",
        ),
        tsconfig_pkg_name="@deepseek-ai/dsh-session-format",
        tsconfig_expected_path="./packages/session/session-format/src",
        expected_vitest_count=31,
        expected_vitest_pending=0,
        expected_vitest_total_count=31,
        expected_auto_cases=4,
        auto_pac_deps=(
            ("cosmokit", "vendor/cosmokit"),
            ("schemastery", "vendor/schemastery"),
            ("cordis", "vendor/cordis"),
            ("util_values", "packages/util/values"),
            ("dsh_session_format", "packages/session/session-format"),
        ),
        forbidden_tokens=("use.rs", "extern \"C\""),
        driver_kind="probe",
        probe_rel="tools/dsh/probes/session-format.ts",
        type_probe_rel="tools/dsh/probes/session-format-types.ts",
        pnpm_filters=(
            "@deepseek-ai/cosmokit...",
            "@deepseek-ai/cordis...",
            "@deepseek-ai/dsh-util-values...",
            "@deepseek-ai/dsh-session-format...",
        ),
        ts_use_rc_loader=True,
        ts_typeprobe_relaxed_any=True,
        ts_typeprobe_node_types=True,
        ts_typeprobe_exact_optional=True,
        ts_node_flags=("--experimental-transform-types",),
        expected_case_steps=(
            ("case_1_v01_json_guards_snapshots_and_filenames", (1, 2)),
            ("case_2_v02_event_collector_and_migration_declarations", (1, 2)),
            ("case_3_v03_chain_streaming_multi_stage_and_refusals", (1, 2)),
            ("case_4_v04_catalog_header_restore_and_encode", (1, 2)),
        ),
    ),
    "046": PlanSpec(
        plan_id="046",
        lock_key="046",
        map_rel="upstream/maps/packages/llm/llm/src/retry-policy.toml",
        target_module="retry_policy",
        target_rel="packages/llm/llm/src/retry_policy.at",
        test_rel="packages/llm/llm/tests/llm_foundation.spec.at",
        upstream_filter="@deepseek-ai/dsh-llm...",
        upstream_spec_rel="packages/llm/llm/tests/retry-policy.spec.ts",
        extra_upstream_specs=(
            "packages/llm/llm/tests/adapter-failure.spec.ts",
            "packages/llm/llm/tests/attribution.spec.ts",
            "packages/llm/llm/tests/call-config.spec.ts",
        ),
        tsconfig_pkg_name="@deepseek-ai/dsh-llm",
        tsconfig_expected_path="./packages/llm/llm/src",
        expected_vitest_count=50,
        expected_vitest_pending=0,
        expected_vitest_total_count=50,
        expected_auto_cases=4,
        auto_pac_deps=(
            ("cosmokit", "vendor/cosmokit"),
            ("schemastery", "vendor/schemastery"),
            ("cordis", "vendor/cordis"),
            ("dsh_brand", "packages/util/brand"),
            ("dsh_error", "packages/util/error"),
            ("dsh_timeout", "packages/util/timeout"),
            ("util_values", "packages/util/values"),
            ("util_crypto", "packages/util/crypto"),
            ("dsh_typert_protocol", "packages/typert/protocol"),
            ("dsh_llm", "packages/llm/llm"),
        ),
        forbidden_tokens=("use.rs", "extern \"C\""),
        driver_kind="probe",
        probe_rel="tools/dsh/probes/llm-foundation.ts",
        type_probe_rel="tools/dsh/probes/llm-foundation-types.ts",
        pnpm_filters=(
            "@deepseek-ai/cosmokit...",
            "@deepseek-ai/schemastery...",
            "@deepseek-ai/cordis...",
            "@deepseek-ai/dsh-error...",
            "@deepseek-ai/dsh-brand...",
            "@deepseek-ai/dsh-util-values...",
            "@deepseek-ai/dsh-timeout...",
            "@deepseek-ai/dsh-attachment...",
            "@deepseek-ai/dsh-package-manifest...",
            "@deepseek-ai/dsh-llm...",
        ),
        ts_use_rc_loader=True,
        ts_typeprobe_relaxed_any=True,
        ts_typeprobe_node_types=True,
        # Disabled on 046 because llm-foundation-types.ts transitively pulls in
        # vendor/cordis/src/{events,logger,reflect,registry}.ts and vendor/schemastery/src/index.ts,
        # which fail TS2322/TS2375/TS2379/TS2412 under exactOptionalPropertyTypes: true.
        ts_typeprobe_exact_optional=False,
        ts_node_flags=("--experimental-transform-types",),
        expected_case_steps=(
            ("case_1_v01_brand_api_key_and_attribution", (1, 2)),
            ("case_2_v02_call_config_and_agent_loop_identity", (1, 2)),
            ("case_3_v03_error_codes_patterns_chain_and_adapter_failure", (1, 2)),
            ("case_4_v04_retry_policy_schema_and_resolve", (1, 2)),
        ),
    ),
    "047": PlanSpec(
        plan_id="047",
        lock_key="047",
        map_rel="upstream/maps/packages/llm/llm/src/assistant-stream.toml",
        target_module="assistant_stream",
        target_rel="packages/llm/llm/src/assistant_stream.at",
        test_rel="packages/llm/llm/tests/llm_streaming.spec.at",
        upstream_filter="@deepseek-ai/dsh-llm...",
        upstream_spec_rel="packages/llm/llm/tests/assistant-stream.spec.ts",
        extra_upstream_specs=(
            "packages/llm/llm/tests/assembler.spec.ts",
            "packages/llm/llm/tests/content.spec.ts",
            "packages/llm/llm/tests/message.spec.ts",
            "packages/llm/llm/tests/properties.spec.ts",
        ),
        tsconfig_pkg_name="@deepseek-ai/dsh-llm",
        tsconfig_expected_path="./packages/llm/llm/src",
        expected_vitest_count=112,
        expected_vitest_pending=0,
        expected_vitest_total_count=112,
        expected_auto_cases=4,
        auto_pac_deps=(
            ("cosmokit", "vendor/cosmokit"),
            ("schemastery", "vendor/schemastery"),
            ("cordis", "vendor/cordis"),
            ("dsh_brand", "packages/util/brand"),
            ("dsh_error", "packages/util/error"),
            ("dsh_timeout", "packages/util/timeout"),
            ("util_values", "packages/util/values"),
            ("util_crypto", "packages/util/crypto"),
            ("dsh_typert_protocol", "packages/typert/protocol"),
            ("dsh_llm", "packages/llm/llm"),
        ),
        forbidden_tokens=("use.rs", "extern \"C\""),
        driver_kind="probe",
        probe_rel="tools/dsh/probes/llm-streaming.ts",
        type_probe_rel="tools/dsh/probes/llm-streaming-types.ts",
        pnpm_filters=(
            "@deepseek-ai/cosmokit...",
            "@deepseek-ai/schemastery...",
            "@deepseek-ai/cordis...",
            "@deepseek-ai/dsh-error...",
            "@deepseek-ai/dsh-brand...",
            "@deepseek-ai/dsh-util-values...",
            "@deepseek-ai/dsh-util-crypto...",
            "@deepseek-ai/dsh-timeout...",
            "@deepseek-ai/dsh-attachment...",
            "@deepseek-ai/dsh-package-manifest...",
            "@deepseek-ai/dsh-llm...",
        ),
        ts_use_rc_loader=True,
        ts_typeprobe_relaxed_any=True,
        ts_typeprobe_node_types=True,
        # Disabled on 047 for the same transitive cordis/schemastery TS2322/TS2375/TS2379/TS2412
        # failures under exactOptionalPropertyTypes: true as PLAN_SPECS["046"].
        ts_typeprobe_exact_optional=False,
        ts_node_flags=("--experimental-transform-types",),
        expected_case_steps=(
            ("case_1_v01_message_construction_freeze_and_summary", (1, 2)),
            ("case_2_v02_content_image_file_and_tool_projections", (1, 2)),
            ("case_3_v03_block_assembler_replay_and_interruption", (1, 2)),
            ("case_4_v04_assistant_stream_compaction_validation_and_readers", (1, 2)),
        ),
    ),
    "048": PlanSpec(
        plan_id="048",
        lock_key="048",
        map_rel="upstream/maps/packages/llm/llm/src/index.toml",
        target_module="index",
        target_rel="packages/llm/llm/src/index.at",
        test_rel="packages/llm/llm/tests/llm_index.spec.at",
        upstream_filter="@deepseek-ai/dsh-llm...",
        upstream_spec_rel="packages/llm/llm/tests/service.spec.ts",
        extra_upstream_specs=(
            "packages/llm/llm/tests/api-key.spec.ts",
            "packages/llm/llm/tests/topology.spec.ts",
        ),
        tsconfig_pkg_name="@deepseek-ai/dsh-llm",
        tsconfig_expected_path="./packages/llm/llm/src",
        expected_vitest_count=139,
        expected_vitest_pending=0,
        expected_vitest_total_count=139,
        expected_auto_cases=4,
        auto_pac_deps=(
            ("cosmokit", "vendor/cosmokit"),
            ("schemastery", "vendor/schemastery"),
            ("cordis", "vendor/cordis"),
            ("dsh_brand", "packages/util/brand"),
            ("dsh_error", "packages/util/error"),
            ("dsh_timeout", "packages/util/timeout"),
            ("util_values", "packages/util/values"),
            ("util_crypto", "packages/util/crypto"),
            ("dsh_typert_protocol", "packages/typert/protocol"),
            ("dsh_llm", "packages/llm/llm"),
        ),
        forbidden_tokens=("use.rs", "extern \"C\""),
        driver_kind="probe",
        probe_rel="tools/dsh/probes/llm-index.ts",
        type_probe_rel="tools/dsh/probes/llm-index-types.ts",
        pnpm_filters=(
            "@deepseek-ai/cosmokit...",
            "@deepseek-ai/schemastery...",
            "@deepseek-ai/cordis...",
            "@deepseek-ai/dsh-error...",
            "@deepseek-ai/dsh-brand...",
            "@deepseek-ai/dsh-util-values...",
            "@deepseek-ai/dsh-util-crypto...",
            "@deepseek-ai/dsh-timeout...",
            "@deepseek-ai/dsh-typert-protocol...",
            "@deepseek-ai/dsh-attachment...",
            "@deepseek-ai/dsh-package-manifest...",
            "@deepseek-ai/dsh-llm...",
        ),
        ts_use_rc_loader=True,
        ts_typeprobe_relaxed_any=True,
        ts_typeprobe_node_types=True,
        # Disabled on 048 for the same transitive cordis/schemastery TS2322/TS2375/TS2379/TS2412
        # failures under exactOptionalPropertyTypes: true as PLAN_SPECS["046"] and ["047"].
        ts_typeprobe_exact_optional=False,
        ts_node_flags=("--experimental-transform-types",),
        expected_case_steps=(
            ("case_1_v01_llm_error_api_key_and_barrel_reexports", (1, 2)),
            ("case_2_v02_topology_adapters_directory_and_discovery", (1, 2)),
            ("case_3_v03_catalog_model_resolution_and_prepare_call", (1, 2)),
            ("case_4_v04_stream_waterfall_projections_replay_and_errors", (1, 2)),
        ),
    ),
    "049": PlanSpec(
        plan_id="049",
        lock_key="049",
        map_rel="upstream/maps/packages/core/system-prompt/src/index.toml",
        target_module="index",
        target_rel="packages/core/system-prompt/src/index.at",
        test_rel="packages/core/system-prompt/tests/system_prompt.spec.at",
        upstream_filter="@deepseek-ai/dsh-system-prompt...",
        upstream_spec_rel="packages/core/system-prompt/tests/system-prompt.spec.ts",
        extra_upstream_specs=(
            "packages/core/system-prompt/tests/scoped.spec.ts",
            "packages/core/system-prompt/tests/tool-order.spec.ts",
        ),
        tsconfig_pkg_name="@deepseek-ai/dsh-system-prompt",
        tsconfig_expected_path="./packages/core/system-prompt/src",
        expected_vitest_count=87,
        expected_vitest_pending=0,
        expected_vitest_total_count=87,
        expected_auto_cases=4,
        auto_pac_deps=(
            ("cosmokit", "vendor/cosmokit"),
            ("schemastery", "vendor/schemastery"),
            ("cordis", "vendor/cordis"),
            ("dsh_scope", "packages/core/scope"),
            ("dsh_system_prompt", "packages/core/system-prompt"),
        ),
        forbidden_tokens=("use.rs", "extern \"C\""),
        driver_kind="probe",
        probe_rel="tools/dsh/probes/system-prompt.ts",
        type_probe_rel="tools/dsh/probes/system-prompt-types.ts",
        pnpm_filters=(
            "@deepseek-ai/cosmokit...",
            "@deepseek-ai/schemastery...",
            "@deepseek-ai/cordis...",
            "@deepseek-ai/dsh-scope...",
            "@deepseek-ai/dsh-llm...",
            "@deepseek-ai/dsh-system-prompt...",
        ),
        ts_use_rc_loader=True,
        ts_typeprobe_relaxed_any=True,
        ts_typeprobe_node_types=True,
        # Disabled on 049 for the same transitive cordis/schemastery TS2322/TS2375/TS2379/TS2412
        # failures under exactOptionalPropertyTypes: true as PLAN_SPECS["046"]..["048"].
        ts_typeprobe_exact_optional=False,
        ts_node_flags=("--experimental-transform-types",),
        expected_case_steps=(
            ("case_1_v01_builtin_sections_orders_and_interpolation", (1, 2)),
            ("case_2_v02_registry_lifecycle_rollback_and_waterfall", (1, 2)),
            ("case_3_v03_tool_order_validation_and_restriction", (1, 2)),
            ("case_4_v04_scoped_shadowing_suppression_and_refresh", (1, 2)),
        ),
    ),
    "050": PlanSpec(
        plan_id="050",
        lock_key="050",
        map_rel="upstream/maps/packages/core/session/src/repair.toml",
        target_module="repair",
        target_rel="packages/core/session/src/repair.at",
        test_rel="packages/core/session/tests/session_core.spec.at",
        upstream_filter="@deepseek-ai/dsh-session...",
        upstream_spec_rel="packages/core/session/tests/repair.spec.ts",
        extra_upstream_specs=(
            "packages/core/session/tests/seq-ranges.spec.ts",
        ),
        tsconfig_pkg_name="@deepseek-ai/dsh-session",
        tsconfig_expected_path="./packages/core/session/src",
        expected_vitest_count=41,
        expected_vitest_pending=0,
        expected_vitest_total_count=41,
        expected_auto_cases=4,
        auto_pac_deps=(
            ("cosmokit", "vendor/cosmokit"),
            ("schemastery", "vendor/schemastery"),
            ("cordis", "vendor/cordis"),
            ("dsh_brand", "packages/util/brand"),
            ("dsh_error", "packages/util/error"),
            ("dsh_timeout", "packages/util/timeout"),
            ("util_values", "packages/util/values"),
            ("util_crypto", "packages/util/crypto"),
            ("dsh_typert_protocol", "packages/typert/protocol"),
            ("dsh_llm", "packages/llm/llm"),
            ("dsh_scope", "packages/core/scope"),
            ("dsh_session", "packages/core/session"),
        ),
        forbidden_tokens=("use.rs", "extern \"C\""),
        driver_kind="probe",
        probe_rel="tools/dsh/probes/session-core.ts",
        type_probe_rel="tools/dsh/probes/session-core-types.ts",
        pnpm_filters=(
            "@deepseek-ai/cosmokit...",
            "@deepseek-ai/schemastery...",
            "@deepseek-ai/cordis...",
            "@deepseek-ai/dsh-brand...",
            "@deepseek-ai/dsh-util-values...",
            "@deepseek-ai/dsh-typert-protocol...",
            "@deepseek-ai/dsh-llm...",
            "@deepseek-ai/dsh-session...",
        ),
        ts_use_rc_loader=True,
        ts_typeprobe_relaxed_any=True,
        ts_typeprobe_node_types=True,
        # Disabled on 050 for the same transitive cordis/schemastery TS2322/TS2375/TS2379/TS2412
        # failures under exactOptionalPropertyTypes: true as PLAN_SPECS["046"]..["049"].
        ts_typeprobe_exact_optional=False,
        ts_node_flags=("--experimental-transform-types",),
        expected_case_steps=(
            ("case_1_v01_known_events_and_brand_types", (1, 2)),
            ("case_2_v02_seq_ranges_encode_decode", (1, 2)),
            ("case_3_v03_request_header_and_tool_history", (1, 2)),
            ("case_4_v04_repair_recovery_and_fork_seed", (1, 2)),
        ),
    ),
    "051": PlanSpec(
        plan_id="051",
        lock_key="051",
        map_rel="upstream/maps/packages/core/session/src/surface.toml",
        target_module="surface",
        target_rel="packages/core/session/src/surface.at",
        test_rel="packages/core/session/tests/session_surface.spec.at",
        upstream_filter="@deepseek-ai/dsh-session...",
        upstream_spec_rel="packages/core/session/tests/surface.spec.ts",
        extra_upstream_specs=(
            "packages/core/session/tests/message-projections.spec.ts",
        ),
        tsconfig_pkg_name="@deepseek-ai/dsh-session",
        tsconfig_expected_path="./packages/core/session/src",
        expected_vitest_count=75,
        expected_vitest_pending=0,
        expected_vitest_total_count=75,
        expected_auto_cases=4,
        auto_pac_deps=(
            ("cosmokit", "vendor/cosmokit"),
            ("schemastery", "vendor/schemastery"),
            ("cordis", "vendor/cordis"),
            ("dsh_brand", "packages/util/brand"),
            ("dsh_error", "packages/util/error"),
            ("dsh_timeout", "packages/util/timeout"),
            ("util_values", "packages/util/values"),
            ("util_crypto", "packages/util/crypto"),
            ("dsh_typert_protocol", "packages/typert/protocol"),
            ("dsh_llm", "packages/llm/llm"),
            ("dsh_scope", "packages/core/scope"),
            ("dsh_session", "packages/core/session"),
        ),
        forbidden_tokens=("use.rs", "extern \"C\""),
        driver_kind="probe",
        probe_rel="tools/dsh/probes/session-surface.ts",
        type_probe_rel="tools/dsh/probes/session-surface-types.ts",
        pnpm_filters=(
            "@deepseek-ai/cosmokit...",
            "@deepseek-ai/schemastery...",
            "@deepseek-ai/cordis...",
            "@deepseek-ai/dsh-brand...",
            "@deepseek-ai/dsh-util-values...",
            "@deepseek-ai/dsh-typert-protocol...",
            "@deepseek-ai/dsh-llm...",
            "@deepseek-ai/dsh-session...",
        ),
        ts_use_rc_loader=True,
        ts_typeprobe_relaxed_any=True,
        ts_typeprobe_node_types=True,
        # Disabled on 051 for the same transitive cordis/schemastery TS2322/TS2375/TS2379/TS2412
        # failures under exactOptionalPropertyTypes: true as PLAN_SPECS["046"]..["050"].
        ts_typeprobe_exact_optional=False,
        ts_node_flags=("--experimental-transform-types",),
        expected_case_steps=(
            ("case_1_v01_predicates_and_derive_event_message", (1, 2)),
            ("case_2_v02_validate_event_data_and_metadata", (1, 2)),
            ("case_3_v03_fold_surface_and_replacement_guards", (1, 2)),
            ("case_4_v04_surface_manager_and_projections", (1, 2)),
        ),
    ),
    "052": PlanSpec(
        plan_id="052",
        lock_key="052",
        map_rel="upstream/maps/packages/core/session/src/index.toml",
        target_module="index",
        target_rel="packages/core/session/src/index.at",
        test_rel="packages/core/session/tests/session_index.spec.at",
        upstream_filter="@deepseek-ai/dsh-session...",
        upstream_spec_rel="packages/core/session/tests/session.spec.ts",
        extra_upstream_specs=(
            "packages/core/session/tests/append.spec.ts",
            "packages/core/session/tests/canonical-envelopes.spec.ts",
            "packages/core/session/tests/derived-cache.spec.ts",
            "packages/core/session/tests/developer-header.spec.ts",
            "packages/core/session/tests/fork.spec.ts",
            "packages/core/session/tests/plugin-records.spec.ts",
            "packages/core/session/tests/preparation.spec.ts",
            "packages/core/session/tests/properties.spec.ts",
            "packages/core/session/tests/request-header.spec.ts",
            "packages/core/session/tests/scoped.spec.ts",
            "packages/core/session/tests/sequence-types.spec.ts",
            "packages/core/session/tests/store-membership.spec.ts",
            "packages/core/session/tests/tool-history.spec.ts",
            "packages/core/session/tests/typert.spec.ts",
        ),
        tsconfig_pkg_name="@deepseek-ai/dsh-session",
        tsconfig_expected_path="./packages/core/session/src",
        expected_vitest_count=475,
        expected_vitest_pending=0,
        expected_vitest_total_count=475,
        expected_auto_cases=4,
        auto_pac_deps=(
            ("cosmokit", "vendor/cosmokit"),
            ("schemastery", "vendor/schemastery"),
            ("cordis", "vendor/cordis"),
            ("dsh_brand", "packages/util/brand"),
            ("dsh_error", "packages/util/error"),
            ("dsh_timeout", "packages/util/timeout"),
            ("util_values", "packages/util/values"),
            ("util_crypto", "packages/util/crypto"),
            ("dsh_typert_protocol", "packages/typert/protocol"),
            ("dsh_llm", "packages/llm/llm"),
            ("dsh_scope", "packages/core/scope"),
            ("dsh_session", "packages/core/session"),
        ),
        forbidden_tokens=("use.rs", "extern \"C\""),
        driver_kind="probe",
        probe_rel="tools/dsh/probes/session-index.ts",
        type_probe_rel="tools/dsh/probes/session-index-types.ts",
        pnpm_filters=(
            "@deepseek-ai/cosmokit...",
            "@deepseek-ai/schemastery...",
            "@deepseek-ai/cordis...",
            "@deepseek-ai/dsh-brand...",
            "@deepseek-ai/dsh-util-values...",
            "@deepseek-ai/dsh-scope...",
            "@deepseek-ai/dsh-typert-protocol...",
            "@deepseek-ai/dsh-typert-registry...",
            "@deepseek-ai/dsh-llm...",
            "@deepseek-ai/dsh-session...",
        ),
        ts_use_rc_loader=True,
        ts_typeprobe_relaxed_any=True,
        ts_typeprobe_node_types=True,
        # Disabled on 052 for the same transitive cordis/schemastery TS2322/TS2375/TS2379/TS2412
        # failures under exactOptionalPropertyTypes: true as PLAN_SPECS["046"]..["051"].
        ts_typeprobe_exact_optional=False,
        ts_node_flags=("--experimental-transform-types",),
        expected_case_steps=(
            ("case_1_v01_session_create_restore_and_preparation", (1, 2)),
            ("case_2_v02_append_plugin_records_and_derived_caches", (1, 2)),
            ("case_3_v03_store_lifecycle_rollback_and_flush", (1, 2)),
            ("case_4_v04_fork_errors_and_message_projections", (1, 2)),
        ),
    ),
    "053": PlanSpec(
        plan_id="053",
        lock_key="053",
        map_rel="upstream/maps/packages/session/session-projection/src/index.toml",
        target_module="index",
        target_rel="packages/session/session-projection/src/index.at",
        test_rel="packages/session/session-projection/tests/session_projection.spec.at",
        upstream_filter="@deepseek-ai/dsh-session-projection...",
        upstream_spec_rel="packages/session/session-projection/tests/registry.spec.ts",
        extra_upstream_specs=(
            "packages/session/session-projection/tests/registration-reader.spec.ts",
            "packages/session/session-projection/tests/summary.spec.ts",
            "packages/session/session-projection/tests/compatibility.spec.ts",
        ),
        tsconfig_pkg_name="@deepseek-ai/dsh-session-projection",
        tsconfig_expected_path="./packages/session/session-projection/src",
        expected_vitest_count=81,
        expected_vitest_pending=0,
        expected_vitest_total_count=81,
        expected_auto_cases=4,
        auto_pac_deps=(
            ("cosmokit", "vendor/cosmokit"),
            ("schemastery", "vendor/schemastery"),
            ("cordis", "vendor/cordis"),
            ("dsh_brand", "packages/util/brand"),
            ("dsh_error", "packages/util/error"),
            ("dsh_timeout", "packages/util/timeout"),
            ("util_values", "packages/util/values"),
            ("util_crypto", "packages/util/crypto"),
            ("dsh_typert_protocol", "packages/typert/protocol"),
            ("dsh_llm", "packages/llm/llm"),
            ("dsh_scope", "packages/core/scope"),
            ("dsh_session", "packages/core/session"),
            ("dsh_session_projection", "packages/session/session-projection"),
        ),
        forbidden_tokens=("use.rs", "extern \"C\""),
        driver_kind="probe",
        probe_rel="tools/dsh/probes/session-projection.ts",
        type_probe_rel="tools/dsh/probes/session-projection-types.ts",
        pnpm_filters=(
            "@deepseek-ai/cosmokit...",
            "@deepseek-ai/schemastery...",
            "@deepseek-ai/cordis...",
            "@deepseek-ai/dsh-brand...",
            "@deepseek-ai/dsh-util-values...",
            "@deepseek-ai/dsh-scope...",
            "@deepseek-ai/dsh-typert-protocol...",
            "@deepseek-ai/dsh-typert-registry...",
            "@deepseek-ai/dsh-llm...",
            "@deepseek-ai/dsh-session...",
            "@deepseek-ai/dsh-session-projection...",
        ),
        ts_use_rc_loader=True,
        ts_typeprobe_relaxed_any=True,
        ts_typeprobe_node_types=True,
        ts_typeprobe_exact_optional=False,
        ts_node_flags=("--experimental-transform-types",),
        expected_case_steps=(
            ("case_1_v01_register_drive_snapshot_and_listeners", (1, 2)),
            ("case_2_v02_summary_keys_refcount_and_retained_handle", (1, 2)),
            ("case_3_v03_checkpoint_restore_floor_view_and_hydrate", (1, 2)),
            ("case_4_v04_callable_promise_compat_and_fiber_unmount", (1, 2)),
        ),
    ),
    "054": PlanSpec(
        plan_id="054",
        lock_key="054",
        map_rel="upstream/maps/packages/session/session-persistence/src/index.toml",
        target_module="index",
        target_rel="packages/session/session-persistence/src/index.at",
        test_rel="packages/session/session-persistence/tests/session_persistence.spec.at",
        upstream_filter="@deepseek-ai/dsh-session-persistence...",
        upstream_spec_rel="packages/session/session-persistence/tests/storage-contract.spec.ts",
        tsconfig_pkg_name="@deepseek-ai/dsh-session-persistence",
        tsconfig_expected_path="./packages/session/session-persistence/src",
        expected_vitest_count=18,
        expected_vitest_pending=0,
        expected_vitest_total_count=18,
        expected_auto_cases=4,
        auto_pac_deps=(
            ("cosmokit", "vendor/cosmokit"),
            ("schemastery", "vendor/schemastery"),
            ("cordis", "vendor/cordis"),
            ("dsh_brand", "packages/util/brand"),
            ("dsh_error", "packages/util/error"),
            ("dsh_timeout", "packages/util/timeout"),
            ("util_values", "packages/util/values"),
            ("util_crypto", "packages/util/crypto"),
            ("dsh_typert_protocol", "packages/typert/protocol"),
            ("dsh_llm", "packages/llm/llm"),
            ("dsh_scope", "packages/core/scope"),
            ("dsh_session", "packages/core/session"),
            ("dsh_session_persistence", "packages/session/session-persistence"),
        ),
        forbidden_tokens=("use.rs", "extern \"C\""),
        driver_kind="probe",
        probe_rel="tools/dsh/probes/session-persistence.ts",
        type_probe_rel="tools/dsh/probes/session-persistence-types.ts",
        pnpm_filters=(
            "@deepseek-ai/cosmokit...",
            "@deepseek-ai/schemastery...",
            "@deepseek-ai/cordis...",
            "@deepseek-ai/dsh-brand...",
            "@deepseek-ai/dsh-util-values...",
            "@deepseek-ai/dsh-scope...",
            "@deepseek-ai/dsh-typert-protocol...",
            "@deepseek-ai/dsh-typert-registry...",
            "@deepseek-ai/dsh-llm...",
            "@deepseek-ai/dsh-session...",
            "@deepseek-ai/dsh-session-persistence...",
        ),
        ts_use_rc_loader=True,
        ts_typeprobe_relaxed_any=True,
        ts_typeprobe_node_types=True,
        ts_typeprobe_exact_optional=False,
        ts_node_flags=("--experimental-transform-types",),
        expected_case_steps=(
            ("case_1_v01_revision_and_errors", (1, 2)),
            ("case_2_v02_stored_id_and_version_gates", (1, 2)),
            ("case_3_v03_validate_stored_events_contract", (1, 2)),
            ("case_4_v04_materialize_and_contiguity", (1, 2)),
        ),
    ),
    "055": PlanSpec(
        plan_id="055",
        lock_key="055",
        map_rel="upstream/maps/packages/core/agent/src/model-selection.toml",
        target_module="model_selection",
        target_rel="packages/core/agent/src/model_selection.at",
        test_rel="packages/core/agent/tests/agent_core.spec.at",
        upstream_filter="@deepseek-ai/dsh-agent...",
        upstream_spec_rel="packages/core/agent/tests/model-selection.spec.ts",
        extra_upstream_specs=(
            "packages/core/agent/tests/consumed-work.spec.ts",
            "packages/core/agent/tests/archive-admission.spec.ts",
        ),
        tsconfig_pkg_name="@deepseek-ai/dsh-agent",
        tsconfig_expected_path="./packages/core/agent/src",
        expected_vitest_count=22,
        expected_vitest_pending=0,
        expected_vitest_total_count=22,
        expected_auto_cases=4,
        auto_pac_deps=(
            ("cosmokit", "vendor/cosmokit"),
            ("schemastery", "vendor/schemastery"),
            ("cordis", "vendor/cordis"),
            ("dsh_brand", "packages/util/brand"),
            ("dsh_error", "packages/util/error"),
            ("dsh_timeout", "packages/util/timeout"),
            ("util_values", "packages/util/values"),
            ("util_crypto", "packages/util/crypto"),
            ("dsh_typert_protocol", "packages/typert/protocol"),
            ("dsh_llm", "packages/llm/llm"),
            ("dsh_scope", "packages/core/scope"),
            ("dsh_session", "packages/core/session"),
            ("dsh_agent", "packages/core/agent"),
        ),
        forbidden_tokens=("use.rs", "extern \"C\""),
        driver_kind="probe",
        probe_rel="tools/dsh/probes/agent-core.ts",
        type_probe_rel="tools/dsh/probes/agent-core-types.ts",
        pnpm_filters=(
            "@deepseek-ai/cosmokit...",
            "@deepseek-ai/schemastery...",
            "@deepseek-ai/cordis...",
            "@deepseek-ai/dsh-brand...",
            "@deepseek-ai/dsh-util-values...",
            "@deepseek-ai/dsh-scope...",
            "@deepseek-ai/dsh-typert-protocol...",
            "@deepseek-ai/dsh-typert-registry...",
            "@deepseek-ai/dsh-llm...",
            "@deepseek-ai/dsh-session...",
            "@deepseek-ai/dsh-session-projection...",
            "@deepseek-ai/dsh-workspace...",
            "@deepseek-ai/dsh-agent...",
        ),
        ts_use_rc_loader=True,
        ts_typeprobe_relaxed_any=True,
        ts_typeprobe_node_types=True,
        ts_typeprobe_exact_optional=False,
        ts_node_flags=("--experimental-transform-types",),
        expected_case_steps=(
            ("case_1_v01_consumed_work_fold", (1, 2)),
            ("case_2_v02_archive_admission_and_dispatch", (1, 2)),
            ("case_3_v03_turn_boundary_and_model_selection_projection", (1, 2)),
            ("case_4_v04_agent_model_and_switch_notice", (1, 2)),
        ),
    ),
    "056": PlanSpec(
        plan_id="056",
        lock_key="056",
        map_rel="upstream/maps/packages/core/agent/src/index.toml",
        target_module="index",
        target_rel="packages/core/agent/src/index.at",
        test_rel="packages/core/agent/tests/agent_index.spec.at",
        upstream_filter="@deepseek-ai/dsh-agent...",
        upstream_spec_rel="packages/core/agent/tests/agent.spec.ts",
        extra_upstream_specs=(
            "packages/core/agent/tests/agent-initiator.spec.ts",
        ),
        tsconfig_pkg_name="@deepseek-ai/dsh-agent",
        tsconfig_expected_path="./packages/core/agent/src",
        expected_vitest_count=28,
        expected_vitest_pending=0,
        expected_vitest_total_count=28,
        expected_auto_cases=4,
        auto_pac_deps=(
            ("cosmokit", "vendor/cosmokit"),
            ("schemastery", "vendor/schemastery"),
            ("cordis", "vendor/cordis"),
            ("dsh_brand", "packages/util/brand"),
            ("dsh_error", "packages/util/error"),
            ("dsh_timeout", "packages/util/timeout"),
            ("util_values", "packages/util/values"),
            ("util_crypto", "packages/util/crypto"),
            ("dsh_typert_protocol", "packages/typert/protocol"),
            ("dsh_llm", "packages/llm/llm"),
            ("dsh_scope", "packages/core/scope"),
            ("dsh_session", "packages/core/session"),
            ("dsh_session_projection", "packages/session/session-projection"),
            ("dsh_agent", "packages/core/agent"),
        ),
        forbidden_tokens=("use.rs", "extern \"C\""),
        driver_kind="probe",
        probe_rel="tools/dsh/probes/agent-index.ts",
        type_probe_rel="tools/dsh/probes/agent-index-types.ts",
        pnpm_filters=(
            "@deepseek-ai/cosmokit...",
            "@deepseek-ai/schemastery...",
            "@deepseek-ai/cordis...",
            "@deepseek-ai/dsh-brand...",
            "@deepseek-ai/dsh-util-values...",
            "@deepseek-ai/dsh-scope...",
            "@deepseek-ai/dsh-typert-protocol...",
            "@deepseek-ai/dsh-typert-registry...",
            "@deepseek-ai/dsh-llm...",
            "@deepseek-ai/dsh-session...",
            "@deepseek-ai/dsh-session-projection...",
            "@deepseek-ai/dsh-workspace...",
            "@deepseek-ai/dsh-agent...",
        ),
        ts_use_rc_loader=True,
        ts_typeprobe_relaxed_any=True,
        ts_typeprobe_node_types=True,
        ts_typeprobe_exact_optional=False,
        ts_node_flags=("--experimental-transform-types",),
        expected_case_steps=(
            ("case_1_v01_registry_projection_and_typert", (1, 2)),
            ("case_2_v02_factory_create_resume_and_errors", (1, 2)),
            ("case_3_v03_register_enter_announce_and_dispose", (1, 2)),
            ("case_4_v04_initiator_scope_overlap_and_teardown", (1, 2)),
        ),
    ),
    "057": PlanSpec(
        plan_id="057",
        lock_key="057",
        map_rel="upstream/maps/packages/core/tools/src/schema.toml",
        target_module="schema",
        target_rel="packages/core/tools/src/schema.at",
        test_rel="packages/core/tools/tests/tools_schema.spec.at",
        upstream_filter="@deepseek-ai/dsh-tools...",
        upstream_spec_rel="packages/core/tools/tests/schema.spec.ts",
        extra_upstream_specs=(
            "packages/core/tools/tests/json-schema.spec.ts",
            "packages/core/tools/tests/execution-signal-types.spec.ts",
        ),
        tsconfig_pkg_name="@deepseek-ai/dsh-tools",
        tsconfig_expected_path="./packages/core/tools/src",
        expected_vitest_count=36,
        expected_vitest_pending=0,
        expected_vitest_total_count=36,
        expected_auto_cases=4,
        auto_pac_deps=(
            ("cosmokit", "vendor/cosmokit"),
            ("schemastery", "vendor/schemastery"),
            ("cordis", "vendor/cordis"),
            ("dsh_brand", "packages/util/brand"),
            ("dsh_error", "packages/util/error"),
            ("dsh_timeout", "packages/util/timeout"),
            ("util_values", "packages/util/values"),
            ("util_crypto", "packages/util/crypto"),
            ("dsh_typert_protocol", "packages/typert/protocol"),
            ("dsh_llm", "packages/llm/llm"),
            ("dsh_scope", "packages/core/scope"),
            ("dsh_tools", "packages/core/tools"),
        ),
        forbidden_tokens=("use.rs", "extern \"C\""),
        driver_kind="probe",
        probe_rel="tools/dsh/probes/tools-schema.ts",
        type_probe_rel="tools/dsh/probes/tools-schema-types.ts",
        pnpm_filters=(
            "@deepseek-ai/cosmokit...",
            "@deepseek-ai/schemastery...",
            "@deepseek-ai/cordis...",
            "@deepseek-ai/dsh-brand...",
            "@deepseek-ai/dsh-util-values...",
            "@deepseek-ai/dsh-scope...",
            "@deepseek-ai/dsh-typert-protocol...",
            "@deepseek-ai/dsh-typert-registry...",
            "@deepseek-ai/dsh-llm...",
            "@deepseek-ai/dsh-session...",
            "@deepseek-ai/dsh-session-projection...",
            "@deepseek-ai/dsh-agent...",
            "@deepseek-ai/dsh-system-prompt...",
            "@deepseek-ai/dsh-user-approval...",
            "@deepseek-ai/dsh-tool-executor-native...",
            "@deepseek-ai/dsh-tool-testkit...",
            "@deepseek-ai/dsh-agent-loop-testkit...",
            "@deepseek-ai/dsh-tools...",
        ),
        ts_use_rc_loader=True,
        ts_typeprobe_relaxed_any=True,
        ts_typeprobe_node_types=True,
        ts_typeprobe_exact_optional=False,
        ts_node_flags=("--experimental-transform-types",),
        expected_case_steps=(
            ("case_1_v01_error_codes_contracts_and_executor_errors", (1, 2)),
            ("case_2_v02_json_schema_subset_and_record_guards", (1, 2)),
            ("case_3_v03_json_schema_value_validation_and_oneof", (1, 2)),
            ("case_4_v04_schema_dsl_validate_args_and_define_tool", (1, 2)),
        ),
    ),
    "058": PlanSpec(
        plan_id="058",
        lock_key="058",
        map_rel="upstream/maps/packages/core/tools/src/index.toml",
        target_module="index",
        target_rel="packages/core/tools/src/index.at",
        test_rel="packages/core/tools/tests/tools_index.spec.at",
        upstream_filter="@deepseek-ai/dsh-tools...",
        upstream_spec_rel="packages/core/tools/tests/tools.spec.ts",
        extra_upstream_specs=(
            "packages/core/tools/tests/activation.spec.ts",
            "packages/core/tools/tests/execution-mode.spec.ts",
            "packages/core/tools/tests/properties.spec.ts",
            "packages/core/tools/tests/scoped.spec.ts",
        ),
        tsconfig_pkg_name="@deepseek-ai/dsh-tools",
        tsconfig_expected_path="./packages/core/tools/src",
        expected_vitest_count=208,
        expected_vitest_pending=0,
        expected_vitest_total_count=208,
        expected_auto_cases=4,
        auto_pac_deps=(
            ("cosmokit", "vendor/cosmokit"),
            ("schemastery", "vendor/schemastery"),
            ("cordis", "vendor/cordis"),
            ("dsh_brand", "packages/util/brand"),
            ("dsh_error", "packages/util/error"),
            ("dsh_timeout", "packages/util/timeout"),
            ("util_values", "packages/util/values"),
            ("util_crypto", "packages/util/crypto"),
            ("dsh_typert_protocol", "packages/typert/protocol"),
            ("dsh_llm", "packages/llm/llm"),
            ("dsh_scope", "packages/core/scope"),
            ("dsh_session", "packages/core/session"),
            ("dsh_session_projection", "packages/session/session-projection"),
            ("dsh_system_prompt", "packages/core/system-prompt"),
            ("dsh_agent", "packages/core/agent"),
            ("dsh_tools", "packages/core/tools"),
        ),
        forbidden_tokens=("use.rs", "extern \"C\""),
        driver_kind="probe",
        probe_rel="tools/dsh/probes/tools-index.ts",
        type_probe_rel="tools/dsh/probes/tools-index-types.ts",
        pnpm_filters=(
            "@deepseek-ai/cosmokit...",
            "@deepseek-ai/schemastery...",
            "@deepseek-ai/cordis...",
            "@deepseek-ai/dsh-brand...",
            "@deepseek-ai/dsh-util-values...",
            "@deepseek-ai/dsh-scope...",
            "@deepseek-ai/dsh-typert-protocol...",
            "@deepseek-ai/dsh-typert-registry...",
            "@deepseek-ai/dsh-llm...",
            "@deepseek-ai/dsh-session...",
            "@deepseek-ai/dsh-session-projection...",
            "@deepseek-ai/dsh-agent...",
            "@deepseek-ai/dsh-system-prompt...",
            "@deepseek-ai/dsh-user-approval...",
            "@deepseek-ai/dsh-tool-executor-native...",
            "@deepseek-ai/dsh-tool-testkit...",
            "@deepseek-ai/dsh-agent-loop-testkit...",
            "@deepseek-ai/dsh-agent-loop...",
            "@deepseek-ai/dsh-tools...",
        ),
        ts_use_rc_loader=True,
        ts_typeprobe_relaxed_any=True,
        ts_typeprobe_node_types=True,
        ts_typeprobe_exact_optional=False,
        ts_node_flags=("--experimental-transform-types",),
        expected_case_steps=(
            ("case_1_v01_registry_scoping_restrictions_and_executor", (1, 2)),
            ("case_2_v02_pipeline_prepare_guards_approval_and_post_execute", (1, 2)),
            ("case_3_v03_pipeline_cancellation_fusion_and_output_contracts", (1, 2)),
            ("case_4_v04_batch_scheduling_barriers_abort_and_session_log", (1, 2)),
        ),
    ),
    "059": PlanSpec(
        plan_id="059",
        lock_key="059",
        map_rel="upstream/maps/packages/core/agent-loop/src/inbox.toml",
        target_module="inbox",
        target_rel="packages/core/agent-loop/src/inbox.at",
        test_rel="packages/core/agent-loop/tests/agent_loop_core.spec.at",
        upstream_filter="@deepseek-ai/dsh-agent-loop...",
        upstream_spec_rel="packages/core/agent-loop/tests/inbox.spec.ts",
        extra_upstream_specs=(
            "packages/core/agent-loop/tests/runtime-context.spec.ts",
            "packages/core/agent-loop/tests/system-prompt-projection.spec.ts",
        ),
        tsconfig_pkg_name="@deepseek-ai/dsh-agent-loop",
        tsconfig_expected_path="./packages/core/agent-loop/src",
        expected_vitest_count=28,
        expected_vitest_pending=0,
        expected_vitest_total_count=28,
        expected_auto_cases=4,
        auto_pac_deps=(
            ("cosmokit", "vendor/cosmokit"),
            ("schemastery", "vendor/schemastery"),
            ("cordis", "vendor/cordis"),
            ("dsh_brand", "packages/util/brand"),
            ("dsh_error", "packages/util/error"),
            ("dsh_timeout", "packages/util/timeout"),
            ("util_values", "packages/util/values"),
            ("util_crypto", "packages/util/crypto"),
            ("dsh_typert_protocol", "packages/typert/protocol"),
            ("dsh_llm", "packages/llm/llm"),
            ("dsh_scope", "packages/core/scope"),
            ("dsh_session", "packages/core/session"),
            ("dsh_session_projection", "packages/session/session-projection"),
            ("dsh_session_persistence", "packages/session/session-persistence"),
            ("dsh_system_prompt", "packages/core/system-prompt"),
            ("dsh_agent", "packages/core/agent"),
            ("dsh_tools", "packages/core/tools"),
            ("dsh_agent_loop", "packages/core/agent-loop"),
        ),
        forbidden_tokens=("use.rs", "extern \"C\""),
        driver_kind="probe",
        probe_rel="tools/dsh/probes/agent-loop-core.ts",
        type_probe_rel="tools/dsh/probes/agent-loop-core-types.ts",
        pnpm_filters=(
            "@deepseek-ai/cosmokit...",
            "@deepseek-ai/schemastery...",
            "@deepseek-ai/cordis...",
            "@deepseek-ai/dsh-brand...",
            "@deepseek-ai/dsh-util-values...",
            "@deepseek-ai/dsh-scope...",
            "@deepseek-ai/dsh-typert-protocol...",
            "@deepseek-ai/dsh-typert-registry...",
            "@deepseek-ai/dsh-llm...",
            "@deepseek-ai/dsh-session...",
            "@deepseek-ai/dsh-session-projection...",
            "@deepseek-ai/dsh-session-persistence...",
            "@deepseek-ai/dsh-system-prompt...",
            "@deepseek-ai/dsh-agent...",
            "@deepseek-ai/dsh-tools...",
            "@deepseek-ai/dsh-tool-testkit...",
            "@deepseek-ai/dsh-agent-loop-testkit...",
            "@deepseek-ai/dsh-agent-loop...",
        ),
        ts_use_rc_loader=True,
        ts_typeprobe_relaxed_any=True,
        ts_typeprobe_node_types=True,
        ts_typeprobe_exact_optional=False,
        ts_node_flags=("--experimental-transform-types",),
        expected_case_steps=(
            ("case_1_v01_constants_and_assistant_stream_attempt", (1, 2)),
            ("case_2_v02_system_prompt_projection", (1, 2)),
            ("case_3_v03_runtime_context_projection", (1, 2)),
            ("case_4_v04_inbox_projection_and_react_loop_inbox", (1, 2)),
        ),
    ),
    "060": PlanSpec(
        plan_id="060",
        lock_key="060",
        map_rel="upstream/maps/packages/core/agent-loop/src/index.toml",
        target_module="index",
        target_rel="packages/core/agent-loop/src/index.at",
        test_rel="packages/core/agent-loop/tests/agent_loop_index.spec.at",
        upstream_filter="@deepseek-ai/dsh-agent-loop...",
        upstream_spec_rel="packages/core/agent-loop/tests/loop.spec.ts",
        extra_upstream_specs=(
            "packages/core/agent-loop/tests/agent-initiator.spec.ts",
            "packages/core/agent-loop/tests/agent.spec.ts",
            "packages/core/agent-loop/tests/cancel.spec.ts",
            "packages/core/agent-loop/tests/config-session-id.spec.ts",
            "packages/core/agent-loop/tests/contract-regressions.spec.ts",
            "packages/core/agent-loop/tests/coverage-edges.spec.ts",
            "packages/core/agent-loop/tests/input-lifecycle.spec.ts",
            "packages/core/agent-loop/tests/interception.spec.ts",
            "packages/core/agent-loop/tests/model.spec.ts",
            "packages/core/agent-loop/tests/properties.spec.ts",
            "packages/core/agent-loop/tests/request-error.spec.ts",
            "packages/core/agent-loop/tests/request-freeze.spec.ts",
            "packages/core/agent-loop/tests/request-reconstruction.spec.ts",
            "packages/core/agent-loop/tests/resource-lifecycle.spec.ts",
            "packages/core/agent-loop/tests/resume.spec.ts",
            "packages/core/agent-loop/tests/scope-lifecycle.spec.ts",
            "packages/core/agent-loop/tests/serial-listener-review.spec.ts",
            "packages/core/agent-loop/tests/settings.spec.ts",
            "packages/core/agent-loop/tests/shutdown-drain.spec.ts",
            "packages/core/agent-loop/tests/system-prompt-admission.spec.ts",
            "packages/core/agent-loop/tests/tool-calls.spec.ts",
            "packages/core/agent-loop/tests/tool-executors.spec.ts",
            "packages/core/agent-loop/tests/tool-order.spec.ts",
            "packages/core/agent-loop/tests/tool-updates.spec.ts",
        ),
        tsconfig_pkg_name="@deepseek-ai/dsh-agent-loop",
        tsconfig_expected_path="./packages/core/agent-loop/src",
        expected_vitest_count=479,
        expected_vitest_pending=1,
        expected_vitest_total_count=480,
        expected_auto_cases=4,
        auto_rt_budget=33_554_432,
        auto_pac_deps=(
            ("cosmokit", "vendor/cosmokit"),
            ("schemastery", "vendor/schemastery"),
            ("cordis", "vendor/cordis"),
            ("dsh_brand", "packages/util/brand"),
            ("dsh_error", "packages/util/error"),
            ("dsh_timeout", "packages/util/timeout"),
            ("util_values", "packages/util/values"),
            ("util_crypto", "packages/util/crypto"),
            ("dsh_typert_protocol", "packages/typert/protocol"),
            ("dsh_llm", "packages/llm/llm"),
            ("dsh_scope", "packages/core/scope"),
            ("dsh_session", "packages/core/session"),
            ("dsh_session_projection", "packages/session/session-projection"),
            ("dsh_session_persistence", "packages/session/session-persistence"),
            ("dsh_system_prompt", "packages/core/system-prompt"),
            ("dsh_agent", "packages/core/agent"),
            ("dsh_tools", "packages/core/tools"),
            ("dsh_agent_loop", "packages/core/agent-loop"),
        ),
        forbidden_tokens=("use.rs", "extern \"C\""),
        driver_kind="probe",
        probe_rel="tools/dsh/probes/agent-loop-index.ts",
        type_probe_rel="tools/dsh/probes/agent-loop-index-types.ts",
        pnpm_filters=(
            "@deepseek-ai/cosmokit...",
            "@deepseek-ai/schemastery...",
            "@deepseek-ai/cordis...",
            "@deepseek-ai/dsh-brand...",
            "@deepseek-ai/dsh-util-values...",
            "@deepseek-ai/dsh-scope...",
            "@deepseek-ai/dsh-typert-protocol...",
            "@deepseek-ai/dsh-typert-registry...",
            "@deepseek-ai/dsh-llm...",
            "@deepseek-ai/dsh-llm-pi-ai...",
            "@deepseek-ai/dsh-session...",
            "@deepseek-ai/dsh-session-projection...",
            "@deepseek-ai/dsh-session-persistence...",
            "@deepseek-ai/dsh-session-persistence-jsonl...",
            "@deepseek-ai/dsh-session-checkpoint-policy...",
            "@deepseek-ai/dsh-system-prompt...",
            "@deepseek-ai/dsh-agent...",
            "@deepseek-ai/dsh-subagent...",
            "@deepseek-ai/dsh-subagent-spawn-in-process...",
            "@deepseek-ai/dsh-tools...",
            "@deepseek-ai/dsh-tool-executor-native...",
            "@deepseek-ai/dsh-tool-executor-ptc...",
            "@deepseek-ai/dsh-tool-subagent...",
            "@deepseek-ai/dsh-tool-testkit...",
            "@deepseek-ai/dsh-ptc-runtime...",
            "@deepseek-ai/dsh-file-reference-local...",
            "@deepseek-ai/dsh-jobs-local...",
            "@deepseek-ai/dsh-agent-loop-testkit...",
            "@deepseek-ai/dsh-agent-loop...",
        ),
        ts_use_rc_loader=True,
        ts_typeprobe_relaxed_any=True,
        ts_typeprobe_node_types=True,
        ts_typeprobe_exact_optional=False,
        ts_node_flags=("--experimental-transform-types",),
        expected_case_steps=(
            ("case_1_v01_config_identities_validation_and_options", (1, 2)),
            ("case_2_v02_loop_turns_tools_headers_and_prompts", (1, 2)),
            ("case_3_v03_interception_retry_errors_and_cancellation", (1, 2)),
            ("case_4_v04_factory_lifecycle_persistence_resume_and_teardown", (1, 2)),
        ),
    ),
    "061": PlanSpec(
        plan_id="061",
        lock_key="061",
        map_rel="upstream/maps/packages/llm/llm-retry/src/index.toml",
        target_module="index",
        target_rel="packages/llm/llm-retry/src/index.at",
        test_rel="packages/llm/llm-retry/tests/llm_retry.spec.at",
        upstream_filter="@deepseek-ai/dsh-llm-retry...",
        upstream_spec_rel="packages/llm/llm-retry/tests/retry.spec.ts",
        extra_upstream_specs=(
            "packages/llm/llm-retry/tests/initialization.spec.ts",
            "packages/llm/llm-retry/tests/loader-composition.spec.ts",
            "packages/llm/llm-retry/tests/persistence.spec.ts",
            "packages/llm/llm-retry/tests/transport-recovery.spec.ts",
        ),
        tsconfig_pkg_name="@deepseek-ai/dsh-llm-retry",
        tsconfig_expected_path="./packages/llm/llm-retry/src",
        expected_vitest_count=46,
        expected_vitest_pending=0,
        expected_vitest_total_count=46,
        expected_auto_cases=4,
        auto_pac_deps=(
            ("cosmokit", "vendor/cosmokit"),
            ("schemastery", "vendor/schemastery"),
            ("cordis", "vendor/cordis"),
            ("dsh_brand", "packages/util/brand"),
            ("dsh_error", "packages/util/error"),
            ("dsh_timeout", "packages/util/timeout"),
            ("util_values", "packages/util/values"),
            ("util_crypto", "packages/util/crypto"),
            ("dsh_typert_protocol", "packages/typert/protocol"),
            ("dsh_llm", "packages/llm/llm"),
            ("dsh_scope", "packages/core/scope"),
            ("dsh_session", "packages/core/session"),
            ("dsh_session_projection", "packages/session/session-projection"),
            ("dsh_agent", "packages/core/agent"),
            ("dsh_llm_retry", "packages/llm/llm-retry"),
        ),
        forbidden_tokens=("use.rs", "extern \"C\""),
        driver_kind="probe",
        probe_rel="tools/dsh/probes/llm-retry.ts",
        type_probe_rel="tools/dsh/probes/llm-retry-types.ts",
        pnpm_filters=(
            "@deepseek-ai/cosmokit...",
            "@deepseek-ai/schemastery...",
            "@deepseek-ai/cordis...",
            "@deepseek-ai/dsh-brand...",
            "@deepseek-ai/dsh-util-values...",
            "@deepseek-ai/dsh-timeout...",
            "@deepseek-ai/dsh-typert-protocol...",
            "@deepseek-ai/dsh-typert-registry...",
            "@deepseek-ai/dsh-llm...",
            "@deepseek-ai/dsh-llm-deepseek...",
            "@deepseek-ai/dsh-llm-deepseek-api-key...",
            "@deepseek-ai/dsh-llm-mock-server...",
            "@deepseek-ai/dsh-session...",
            "@deepseek-ai/dsh-session-projection...",
            "@deepseek-ai/dsh-session-persistence...",
            "@deepseek-ai/dsh-session-persistence-jsonl...",
            "@deepseek-ai/dsh-agent...",
            "@deepseek-ai/dsh-agent-loop...",
            "@deepseek-ai/dsh-agent-loop-testkit...",
            "@deepseek-ai/dsh-system-prompt...",
            "@deepseek-ai/dsh-tools...",
            "@deepseek-ai/dsh-tool-executor-native...",
            "@deepseek-ai/dsh-tool-testkit...",
            "@deepseek-ai/cordis-plugin-loader...",
            "@deepseek-ai/cordis-plugin-include...",
            "@deepseek-ai/dsh-llm-retry...",
        ),
        ts_use_rc_loader=True,
        ts_typeprobe_relaxed_any=True,
        ts_typeprobe_node_types=True,
        ts_typeprobe_exact_optional=False,
        ts_node_flags=("--experimental-transform-types",),
        expected_case_steps=(
            ("case_1_v01_config_validation_and_projection_idempotence", (1, 2)),
            ("case_2_v02_normal_retry_backoff_budget_and_retry_after", (1, 2)),
            ("case_3_v03_always_mode_downstream_delegation_and_over_cap", (1, 2)),
            ("case_4_v04_cancellation_and_plugin_disposal_drain", (1, 2)),
        ),
    ),
    "062": PlanSpec(
        plan_id="062",
        lock_key="062",
        map_rel="upstream/maps/packages/fs/fs-patch/src/index.toml",
        target_module="index",
        target_rel="packages/fs/fs-patch/src/index.at",
        test_rel="packages/fs/fs-patch/tests/fs_patch.spec.at",
        upstream_filter="@deepseek-ai/dsh-fs-patch...",
        upstream_spec_rel="packages/fs/fs-patch/tests/parse.spec.ts",
        extra_upstream_specs=(
            "packages/fs/fs-patch/tests/apply.spec.ts",
        ),
        tsconfig_pkg_name="@deepseek-ai/dsh-fs-patch",
        tsconfig_expected_path="./packages/fs/fs-patch/src",
        expected_vitest_count=147,
        expected_vitest_pending=0,
        expected_vitest_total_count=147,
        expected_auto_cases=4,
        auto_pac_deps=(
            ("cosmokit", "vendor/cosmokit"),
            ("schemastery", "vendor/schemastery"),
            ("cordis", "vendor/cordis"),
            ("dsh_fs_patch", "packages/fs/fs-patch"),
        ),
        forbidden_tokens=("use.rs", "extern \"C\""),
        driver_kind="probe",
        probe_rel="tools/dsh/probes/fs-patch.ts",
        type_probe_rel="tools/dsh/probes/fs-patch-types.ts",
        pnpm_filters=(
            "@deepseek-ai/cordis...",
            "@deepseek-ai/dsh-fs-patch...",
        ),
        ts_use_rc_loader=True,
        ts_typeprobe_relaxed_any=True,
        ts_typeprobe_node_types=True,
        ts_typeprobe_exact_optional=False,
        ts_node_flags=("--experimental-transform-types",),
        expected_case_steps=(
            ("case_1_v01_parse_ops_heredoc_and_whitespace", (1, 2)),
            ("case_2_v02_parse_eof_markers_and_diagnostics", (1, 2)),
            ("case_3_v03_apply_passes_eof_and_sentinel", (1, 2)),
            ("case_4_v04_apply_ordering_and_failure_detachment", (1, 2)),
        ),
    ),
    "063": PlanSpec(
        plan_id="063",
        lock_key="063",
        map_rel="upstream/maps/packages/core/agent-default-model/src/index.toml",
        target_module="index",
        target_rel="packages/core/agent-default-model/src/index.at",
        test_rel="packages/core/agent-default-model/tests/agent_default_model.spec.at",
        upstream_filter="@deepseek-ai/dsh-agent-default-model...",
        upstream_spec_rel="packages/core/agent-default-model/tests/agent-default-model.spec.ts",
        tsconfig_pkg_name="@deepseek-ai/dsh-agent-default-model",
        tsconfig_expected_path="./packages/core/agent-default-model/src",
        expected_vitest_count=3,
        expected_vitest_pending=0,
        expected_vitest_total_count=3,
        expected_auto_cases=4,
        auto_pac_deps=(
            ("cosmokit", "vendor/cosmokit"),
            ("schemastery", "vendor/schemastery"),
            ("cordis", "vendor/cordis"),
            ("dsh_brand", "packages/util/brand"),
            ("dsh_error", "packages/util/error"),
            ("dsh_timeout", "packages/util/timeout"),
            ("util_values", "packages/util/values"),
            ("util_crypto", "packages/util/crypto"),
            ("dsh_typert_protocol", "packages/typert/protocol"),
            ("dsh_llm", "packages/llm/llm"),
            ("dsh_agent_default_model", "packages/core/agent-default-model"),
        ),
        forbidden_tokens=("use.rs", "extern \"C\""),
        driver_kind="probe",
        probe_rel="tools/dsh/probes/agent-default-model.ts",
        type_probe_rel="tools/dsh/probes/agent-default-model-types.ts",
        pnpm_filters=(
            "@deepseek-ai/cosmokit...",
            "@deepseek-ai/schemastery...",
            "@deepseek-ai/cordis...",
            "@deepseek-ai/cordis-plugin-loader...",
            "@deepseek-ai/cordis-plugin-include...",
            "@deepseek-ai/cordis-plugin-group...",
            "@deepseek-ai/dsh-atomic-write...",
            "@deepseek-ai/dsh-native-command...",
            "@deepseek-ai/dsh-home-paths...",
            "@deepseek-ai/dsh-package-manifest...",
            "@deepseek-ai/dsh-official-bundles...",
            "@deepseek-ai/dsh-launch-environment...",
            "@deepseek-ai/dsh-brand...",
            "@deepseek-ai/dsh-util-values...",
            "@deepseek-ai/dsh-timeout...",
            "@deepseek-ai/dsh-typert-protocol...",
            "@deepseek-ai/dsh-typert-registry...",
            "@deepseek-ai/dsh-app-boot...",
            "@deepseek-ai/dsh-config-editor...",
            "@deepseek-ai/dsh-settings...",
            "@deepseek-ai/dsh-llm...",
            "@deepseek-ai/dsh-agent...",
            "@deepseek-ai/dsh-agent-default-model...",
        ),
        ts_use_rc_loader=True,
        ts_typeprobe_relaxed_any=True,
        ts_typeprobe_node_types=True,
        ts_typeprobe_exact_optional=False,
        ts_node_flags=("--experimental-transform-types",),
        expected_case_steps=(
            ("case_1_v01_schema_and_volatile_current_selection", (1, 2)),
            ("case_2_v02_standalone_save_noop", (1, 2)),
            ("case_3_v03_persist_and_clear_reasoning_effort", (1, 2)),
            ("case_4_v04_serialized_saves_mutation_and_rejection_isolation", (1, 2)),
        ),
    ),
    "064": PlanSpec(
        plan_id="064",
        lock_key="064",
        map_rel="upstream/maps/packages/session/session-checkpoint-policy/src/index.toml",
        target_module="index",
        target_rel="packages/session/session-checkpoint-policy/src/index.at",
        test_rel="packages/session/session-checkpoint-policy/tests/session_checkpoint_policy.spec.at",
        upstream_filter="@deepseek-ai/dsh-session-checkpoint-policy...",
        upstream_spec_rel="packages/session/session-checkpoint-policy/tests/session-checkpoint-policy.spec.ts",
        tsconfig_pkg_name="@deepseek-ai/dsh-session-checkpoint-policy",
        tsconfig_expected_path="./packages/session/session-checkpoint-policy/src",
        expected_vitest_count=11,
        expected_vitest_pending=0,
        expected_vitest_total_count=11,
        expected_auto_cases=4,
        auto_pac_deps=(
            ("cosmokit", "vendor/cosmokit"),
            ("schemastery", "vendor/schemastery"),
            ("cordis", "vendor/cordis"),
            ("dsh_brand", "packages/util/brand"),
            ("dsh_error", "packages/util/error"),
            ("dsh_timeout", "packages/util/timeout"),
            ("util_values", "packages/util/values"),
            ("util_crypto", "packages/util/crypto"),
            ("dsh_typert_protocol", "packages/typert/protocol"),
            ("dsh_llm", "packages/llm/llm"),
            ("dsh_scope", "packages/core/scope"),
            ("dsh_tools", "packages/core/tools"),
            ("dsh_session_checkpoint_policy", "packages/session/session-checkpoint-policy"),
        ),
        forbidden_tokens=("use.rs", "extern \"C\""),
        driver_kind="probe",
        probe_rel="tools/dsh/probes/session-checkpoint-policy.ts",
        type_probe_rel="tools/dsh/probes/session-checkpoint-policy-types.ts",
        pnpm_filters=(
            "@deepseek-ai/cosmokit...",
            "@deepseek-ai/schemastery...",
            "@deepseek-ai/cordis...",
            "@deepseek-ai/cordis-plugin-loader...",
            "@deepseek-ai/dsh-brand...",
            "@deepseek-ai/dsh-util-values...",
            "@deepseek-ai/dsh-timeout...",
            "@deepseek-ai/dsh-typert-protocol...",
            "@deepseek-ai/dsh-typert-registry...",
            "@deepseek-ai/dsh-llm...",
            "@deepseek-ai/dsh-session...",
            "@deepseek-ai/dsh-session-projection...",
            "@deepseek-ai/dsh-session-persistence...",
            "@deepseek-ai/dsh-agent...",
            "@deepseek-ai/dsh-system-prompt...",
            "@deepseek-ai/dsh-tools...",
            "@deepseek-ai/dsh-tool-executor-native...",
            "@deepseek-ai/dsh-tool-testkit...",
            "@deepseek-ai/dsh-session-checkpoint-policy...",
        ),
        ts_use_rc_loader=True,
        ts_typeprobe_relaxed_any=True,
        ts_typeprobe_node_types=True,
        ts_typeprobe_exact_optional=False,
        ts_node_flags=("--experimental-transform-types",),
        expected_case_steps=(
            ("case_1_v01_meta_and_stream_passthrough", (1, 2)),
            ("case_2_v02_stream_checkpoint_and_fail_closed", (1, 2)),
            ("case_3_v03_tool_execute_checkpoint_nested_and_abort", (1, 2)),
            ("case_4_v04_pre_step_tool_rejection_and_dispose", (1, 2)),
        ),
    ),
    "065": PlanSpec(
        plan_id="065",
        lock_key="065",
        map_rel="upstream/maps/packages/sandbox/sandbox/src/index.toml",
        target_module="index",
        target_rel="packages/sandbox/sandbox/src/index.at",
        test_rel="packages/sandbox/sandbox/tests/sandbox.spec.at",
        upstream_filter="@deepseek-ai/dsh-sandbox...",
        upstream_spec_rel="packages/sandbox/sandbox/tests/vocabulary.spec.ts",
        extra_upstream_specs=(
            "packages/sandbox/sandbox/tests/diagnostics.spec.ts",
            "packages/sandbox/sandbox/tests/escalation.spec.ts",
            "packages/sandbox/sandbox/tests/roots.spec.ts",
        ),
        tsconfig_pkg_name="@deepseek-ai/dsh-sandbox",
        tsconfig_expected_path="./packages/sandbox/sandbox/src",
        vitest_exclude_names=(
            ("workspace-write deduplicates physical extra directories and rejects symlink aliases",)
            if sys.platform == "win32"
            else ()
        ),
        expected_vitest_count=53 if sys.platform == "win32" else 54,
        expected_vitest_pending=1 if sys.platform == "win32" else 0,
        expected_vitest_total_count=54,
        expected_auto_cases=4,
        auto_pac_deps=(
            ("cosmokit", "vendor/cosmokit"),
            ("schemastery", "vendor/schemastery"),
            ("cordis", "vendor/cordis"),
            ("dsh_brand", "packages/util/brand"),
            ("dsh_error", "packages/util/error"),
            ("dsh_timeout", "packages/util/timeout"),
            ("util_values", "packages/util/values"),
            ("util_crypto", "packages/util/crypto"),
            ("dsh_typert_protocol", "packages/typert/protocol"),
            ("dsh_llm", "packages/llm/llm"),
            ("dsh_sandbox", "packages/sandbox/sandbox"),
        ),
        forbidden_tokens=("use.rs", "extern \"C\""),
        driver_kind="probe",
        probe_rel="tools/dsh/probes/sandbox.ts",
        type_probe_rel="tools/dsh/probes/sandbox-types.ts",
        pnpm_filters=(
            "@deepseek-ai/cosmokit...",
            "@deepseek-ai/schemastery...",
            "@deepseek-ai/cordis...",
            "@deepseek-ai/dsh-brand...",
            "@deepseek-ai/dsh-error...",
            "@deepseek-ai/dsh-util-values...",
            "@deepseek-ai/dsh-util-crypto...",
            "@deepseek-ai/dsh-timeout...",
            "@deepseek-ai/dsh-typert-protocol...",
            "@deepseek-ai/dsh-llm...",
            "@deepseek-ai/dsh-session...",
            "@deepseek-ai/dsh-sandbox...",
        ),
        ts_use_rc_loader=True,
        ts_typeprobe_relaxed_any=True,
        ts_typeprobe_node_types=True,
        ts_typeprobe_exact_optional=False,
        ts_node_flags=("--experimental-transform-types",),
        expected_case_steps=(
            ("case_1_v01_vocabulary_and_provider", (1, 2)),
            ("case_2_v02_ladder_markers_and_validate", (1, 2)),
            ("case_3_v03_approve_escalation_matrix", (1, 2)),
            ("case_4_v04_diagnostics_and_roots", (1, 2)),
        ),
    ),
    "066": PlanSpec(
        plan_id="066",
        lock_key="066",
        map_rel="upstream/maps/packages/fs/fs/src/index.toml",
        target_module="index",
        target_rel="packages/fs/fs/src/index.at",
        test_rel="packages/fs/fs/tests/fs.spec.at",
        upstream_filter="@deepseek-ai/dsh-fs...",
        upstream_spec_rel="packages/fs/fs/tests/service.spec.ts",
        extra_upstream_specs=(
            "packages/fs/fs/tests/errno.spec.ts",
        ),
        tsconfig_pkg_name="@deepseek-ai/dsh-fs",
        tsconfig_expected_path="./packages/fs/fs/src",
        expected_vitest_count=24,
        expected_vitest_pending=0,
        expected_vitest_total_count=24,
        expected_auto_cases=4,
        auto_pac_deps=(
            ("cosmokit", "vendor/cosmokit"),
            ("schemastery", "vendor/schemastery"),
            ("cordis", "vendor/cordis"),
            ("dsh_brand", "packages/util/brand"),
            ("dsh_error", "packages/util/error"),
            ("dsh_timeout", "packages/util/timeout"),
            ("util_values", "packages/util/values"),
            ("util_crypto", "packages/util/crypto"),
            ("dsh_typert_protocol", "packages/typert/protocol"),
            ("dsh_llm", "packages/llm/llm"),
            ("dsh_fs_patch", "packages/fs/fs-patch"),
            ("dsh_sandbox", "packages/sandbox/sandbox"),
            ("dsh_fs", "packages/fs/fs"),
        ),
        forbidden_tokens=("use.rs", "extern \"C\""),
        driver_kind="probe",
        probe_rel="tools/dsh/probes/fs.ts",
        type_probe_rel="tools/dsh/probes/fs-types.ts",
        pnpm_filters=(
            "@deepseek-ai/cosmokit...",
            "@deepseek-ai/schemastery...",
            "@deepseek-ai/cordis...",
            "@deepseek-ai/dsh-brand...",
            "@deepseek-ai/dsh-error...",
            "@deepseek-ai/dsh-util-values...",
            "@deepseek-ai/dsh-util-crypto...",
            "@deepseek-ai/dsh-timeout...",
            "@deepseek-ai/dsh-typert-protocol...",
            "@deepseek-ai/dsh-llm...",
            "@deepseek-ai/dsh-fs-patch...",
            "@deepseek-ai/dsh-sandbox...",
            "@deepseek-ai/dsh-fs...",
        ),
        ts_use_rc_loader=True,
        ts_typeprobe_relaxed_any=True,
        ts_typeprobe_node_types=True,
        ts_typeprobe_exact_optional=False,
        ts_node_flags=("--experimental-transform-types",),
        expected_case_steps=(
            ("case_1_v01_branders_and_fs_error", (1, 2)),
            ("case_2_v02_errno_classification", (1, 2)),
            ("case_3_v03_file_system_service_and_defaults", (1, 2)),
            ("case_4_v04_events_and_lifecycle", (1, 2)),
        ),
    ),
    "067": PlanSpec(
        plan_id="067",
        lock_key="067",
        map_rel="upstream/maps/packages/sandbox/sandbox-policy/src/index.toml",
        target_module="index",
        target_rel="packages/sandbox/sandbox-policy/src/index.at",
        test_rel="packages/sandbox/sandbox-policy/tests/sandbox_policy.spec.at",
        upstream_filter="@deepseek-ai/dsh-sandbox-policy...",
        upstream_spec_rel="packages/sandbox/sandbox-policy/tests/policy.spec.ts",
        tsconfig_pkg_name="@deepseek-ai/dsh-sandbox-policy",
        tsconfig_expected_path="./packages/sandbox/sandbox-policy/src",
        expected_vitest_count=29 if sys.platform == "win32" else 30,
        expected_vitest_pending=1 if sys.platform == "win32" else 0,
        expected_vitest_total_count=30,
        expected_auto_cases=4,
        auto_pac_deps=(
            ("cosmokit", "vendor/cosmokit"),
            ("schemastery", "vendor/schemastery"),
            ("cordis", "vendor/cordis"),
            ("dsh_brand", "packages/util/brand"),
            ("dsh_error", "packages/util/error"),
            ("dsh_timeout", "packages/util/timeout"),
            ("util_values", "packages/util/values"),
            ("util_crypto", "packages/util/crypto"),
            ("dsh_typert_protocol", "packages/typert/protocol"),
            ("dsh_llm", "packages/llm/llm"),
            ("dsh_scope", "packages/core/scope"),
            ("dsh_session", "packages/core/session"),
            ("dsh_session_projection", "packages/session/session-projection"),
            ("dsh_system_prompt", "packages/core/system-prompt"),
            ("dsh_sandbox", "packages/sandbox/sandbox"),
            ("dsh_sandbox_policy", "packages/sandbox/sandbox-policy"),
        ),
        forbidden_tokens=("use.rs", "extern \"C\""),
        driver_kind="probe",
        probe_rel="tools/dsh/probes/sandbox-policy.ts",
        type_probe_rel="tools/dsh/probes/sandbox-policy-types.ts",
        pnpm_filters=(
            "@deepseek-ai/cosmokit...",
            "@deepseek-ai/schemastery...",
            "@deepseek-ai/cordis...",
            "@deepseek-ai/dsh-brand...",
            "@deepseek-ai/dsh-error...",
            "@deepseek-ai/dsh-util-values...",
            "@deepseek-ai/dsh-util-crypto...",
            "@deepseek-ai/dsh-timeout...",
            "@deepseek-ai/dsh-typert-protocol...",
            "@deepseek-ai/dsh-llm...",
            "@deepseek-ai/dsh-scope...",
            "@deepseek-ai/dsh-session...",
            "@deepseek-ai/dsh-session-projection...",
            "@deepseek-ai/dsh-system-prompt...",
            "@deepseek-ai/dsh-agent...",
            "@deepseek-ai/dsh-sandbox...",
            "@deepseek-ai/dsh-sandbox-policy...",
        ),
        ts_use_rc_loader=True,
        ts_typeprobe_relaxed_any=True,
        ts_typeprobe_node_types=True,
        ts_typeprobe_exact_optional=False,
        ts_node_flags=("--experimental-transform-types",),
        expected_case_steps=(
            ("case_1_v01_defaults_config_and_validation", (1, 2)),
            ("case_2_v02_session_mode_projection_and_resolve", (1, 2)),
            ("case_3_v03_writable_root_registrations", (1, 2)),
            ("case_4_v04_policy_context_and_hmr", (1, 2)),
        ),
    ),
    "068": PlanSpec(
        plan_id="068",
        lock_key="068",
        map_rel="upstream/maps/packages/storage/storage/src/index.toml",
        target_module="index",
        target_rel="packages/storage/storage/src/index.at",
        test_rel="packages/storage/storage/tests/storage.spec.at",
        upstream_filter="@deepseek-ai/dsh-storage...",
        upstream_spec_rel="packages/storage/storage/tests/registry.spec.ts",
        tsconfig_pkg_name="@deepseek-ai/dsh-storage",
        tsconfig_expected_path="./packages/storage/storage/src",
        expected_vitest_count=5,
        expected_vitest_pending=0,
        expected_vitest_total_count=5,
        expected_auto_cases=4,
        auto_pac_deps=(
            ("cosmokit", "vendor/cosmokit"),
            ("schemastery", "vendor/schemastery"),
            ("cordis", "vendor/cordis"),
            ("dsh_storage", "packages/storage/storage"),
        ),
        forbidden_tokens=("use.rs", "extern \"C\""),
        driver_kind="probe",
        probe_rel="tools/dsh/probes/storage.ts",
        type_probe_rel="tools/dsh/probes/storage-types.ts",
        pnpm_filters=(
            "@deepseek-ai/cosmokit...",
            "@deepseek-ai/schemastery...",
            "@deepseek-ai/cordis...",
            "@deepseek-ai/dsh-storage...",
        ),
        ts_use_rc_loader=True,
        ts_typeprobe_relaxed_any=True,
        ts_typeprobe_node_types=True,
        ts_typeprobe_exact_optional=False,
        ts_node_flags=("--experimental-transform-types",),
        expected_case_steps=(
            ("case_1_v01_error_and_unit_name_re", (1, 2)),
            ("case_2_v02_backend_registry_lifecycle", (1, 2)),
            ("case_3_v03_storage_service_and_forms", (1, 2)),
            ("case_4_v04_stale_disposer_isolation", (1, 2)),
        ),
    ),
    "069": PlanSpec(
        plan_id="069",
        lock_key="069",
        map_rel="upstream/maps/packages/session/working-directory/src/index.toml",
        target_module="index",
        target_rel="packages/session/working-directory/src/index.at",
        test_rel="packages/session/working-directory/tests/working_directory.spec.at",
        upstream_filter="@deepseek-ai/dsh-working-directory...",
        upstream_spec_rel="packages/session/working-directory/tests/working-directory.spec.ts",
        extra_upstream_specs=(
            "packages/session/working-directory/tests/admission.spec.ts",
        ),
        tsconfig_pkg_name="@deepseek-ai/dsh-working-directory",
        tsconfig_expected_path="./packages/session/working-directory/src",
        expected_vitest_count=26,
        expected_vitest_pending=0,
        expected_vitest_total_count=26,
        expected_auto_cases=4,
        auto_pac_deps=(
            ("cosmokit", "vendor/cosmokit"),
            ("schemastery", "vendor/schemastery"),
            ("cordis", "vendor/cordis"),
            ("dsh_brand", "packages/util/brand"),
            ("dsh_error", "packages/util/error"),
            ("dsh_timeout", "packages/util/timeout"),
            ("util_values", "packages/util/values"),
            ("util_crypto", "packages/util/crypto"),
            ("dsh_typert_protocol", "packages/typert/protocol"),
            ("dsh_llm", "packages/llm/llm"),
            ("dsh_scope", "packages/core/scope"),
            ("dsh_session", "packages/core/session"),
            ("dsh_session_projection", "packages/session/session-projection"),
            ("dsh_system_prompt", "packages/core/system-prompt"),
            ("dsh_fs_patch", "packages/fs/fs-patch"),
            ("dsh_sandbox", "packages/sandbox/sandbox"),
            ("dsh_fs", "packages/fs/fs"),
            ("dsh_working_directory", "packages/session/working-directory"),
        ),
        forbidden_tokens=("use.rs", "extern \"C\""),
        driver_kind="probe",
        probe_rel="tools/dsh/probes/working-directory.ts",
        type_probe_rel="tools/dsh/probes/working-directory-types.ts",
        pnpm_filters=(
            "@deepseek-ai/cosmokit...",
            "@deepseek-ai/schemastery...",
            "@deepseek-ai/cordis...",
            "@deepseek-ai/dsh-brand...",
            "@deepseek-ai/dsh-error...",
            "@deepseek-ai/dsh-util-values...",
            "@deepseek-ai/dsh-util-crypto...",
            "@deepseek-ai/dsh-timeout...",
            "@deepseek-ai/dsh-typert-protocol...",
            "@deepseek-ai/dsh-llm...",
            "@deepseek-ai/dsh-scope...",
            "@deepseek-ai/dsh-session...",
            "@deepseek-ai/dsh-session-projection...",
            "@deepseek-ai/dsh-system-prompt...",
            "@deepseek-ai/dsh-agent...",
            "@deepseek-ai/dsh-fs-patch...",
            "@deepseek-ai/dsh-sandbox...",
            "@deepseek-ai/dsh-fs...",
            "@deepseek-ai/dsh-working-directory...",
        ),
        ts_use_rc_loader=True,
        ts_typeprobe_relaxed_any=True,
        ts_typeprobe_node_types=True,
        ts_typeprobe_exact_optional=False,
        ts_node_flags=("--experimental-transform-types",),
        expected_case_steps=(
            ("case_1_v01_defaults_validation_and_get", (1, 2)),
            ("case_2_v02_set_serialize_and_notices", (1, 2)),
            ("case_3_v03_ensure_recovery_and_waterfall", (1, 2)),
            ("case_4_v04_system_prompt_cancel_and_dispose", (1, 2)),
        ),
    ),
    "070": PlanSpec(
        plan_id="070",
        lock_key="070",
        map_rel="upstream/maps/packages/util/chunked-list/src/index.toml",
        target_module="index",
        target_rel="packages/util/chunked-list/src/index.at",
        test_rel="packages/util/chunked-list/tests/chunked_list.spec.at",
        upstream_filter="@deepseek-ai/dsh-chunked-list...",
        upstream_spec_rel="packages/util/chunked-list/tests/chunked-list.spec.ts",
        tsconfig_pkg_name="@deepseek-ai/dsh-chunked-list",
        tsconfig_expected_path="./packages/util/chunked-list/src",
        expected_vitest_count=12,
        expected_vitest_pending=0,
        expected_vitest_total_count=12,
        expected_auto_cases=4,
        auto_pac_deps=(
            ("cosmokit", "vendor/cosmokit"),
            ("schemastery", "vendor/schemastery"),
            ("cordis", "vendor/cordis"),
            ("dsh_chunked_list", "packages/util/chunked-list"),
        ),
        forbidden_tokens=("use.rs", "extern \"C\""),
        driver_kind="probe",
        probe_rel="tools/dsh/probes/chunked-list.ts",
        type_probe_rel="tools/dsh/probes/chunked-list-types.ts",
        pnpm_filters=(
            "@deepseek-ai/cosmokit...",
            "@deepseek-ai/schemastery...",
            "@deepseek-ai/cordis...",
            "@deepseek-ai/dsh-chunked-list...",
        ),
        ts_use_rc_loader=True,
        ts_typeprobe_relaxed_any=True,
        ts_typeprobe_node_types=True,
        ts_typeprobe_exact_optional=False,
        ts_node_flags=("--experimental-transform-types",),
        expected_case_steps=(
            ("case_1_v01_empty_undefined_and_reference", (1, 2)),
            ("case_2_v02_rollover_and_persistent_prefixes", (1, 2)),
            ("case_3_v03_checkpoint_roundtrip_and_rollover", (1, 2)),
            ("case_4_v04_schema_rejects_invalid_checkpoints", (1, 2)),
        ),
    ),
    "071": PlanSpec(
        plan_id="071",
        lock_key="071",
        map_rel="upstream/maps/packages/storage/storage-domain/src/index.toml",
        target_module="index",
        target_rel="packages/storage/storage-domain/src/index.at",
        test_rel="packages/storage/storage-domain/tests/storage_domain.spec.at",
        upstream_filter="@deepseek-ai/dsh-storage-domain...",
        upstream_spec_rel="packages/storage/storage-domain/tests/domain.spec.ts",
        tsconfig_pkg_name="@deepseek-ai/dsh-storage-domain",
        tsconfig_expected_path="./packages/storage/storage-domain/src",
        expected_vitest_count=32,
        expected_vitest_pending=0,
        expected_vitest_total_count=32,
        expected_auto_cases=4,
        auto_pac_deps=(
            ("cosmokit", "vendor/cosmokit"),
            ("schemastery", "vendor/schemastery"),
            ("cordis", "vendor/cordis"),
            ("dsh_storage", "packages/storage/storage"),
            ("dsh_storage_domain", "packages/storage/storage-domain"),
        ),
        forbidden_tokens=("use.rs", "extern \"C\""),
        driver_kind="probe",
        probe_rel="tools/dsh/probes/storage-domain.ts",
        type_probe_rel="tools/dsh/probes/storage-domain-types.ts",
        pnpm_filters=(
            "@deepseek-ai/cosmokit...",
            "@deepseek-ai/schemastery...",
            "@deepseek-ai/cordis...",
            "@deepseek-ai/dsh-storage...",
            "@deepseek-ai/dsh-storage-domain...",
        ),
        ts_use_rc_loader=True,
        ts_typeprobe_relaxed_any=True,
        ts_typeprobe_node_types=True,
        ts_typeprobe_exact_optional=False,
        ts_node_flags=("--experimental-transform-types",),
        expected_case_steps=(
            ("case_1_v01_spec_validation_and_descriptor", (1, 2)),
            ("case_2_v02_open_reads_writes_and_events", (1, 2)),
            ("case_3_v03_validation_backup_and_routes", (1, 2)),
            ("case_4_v04_quarantine_close_and_unmount", (1, 2)),
        ),
    ),
    "072": PlanSpec(
        plan_id="072",
        lock_key="072",
        map_rel="upstream/maps/packages/interaction/user-approval/src/index.toml",
        target_module="index",
        target_rel="packages/interaction/user-approval/src/index.at",
        test_rel="packages/interaction/user-approval/tests/user_approval.spec.at",
        upstream_filter="@deepseek-ai/dsh-user-approval...",
        upstream_spec_rel="packages/interaction/user-approval/tests/approval.spec.ts",
        extra_upstream_specs=(
            "packages/interaction/user-approval/tests/projection.spec.ts",
        ),
        tsconfig_pkg_name="@deepseek-ai/dsh-user-approval",
        tsconfig_expected_path="./packages/interaction/user-approval/src",
        expected_vitest_count=41,
        expected_vitest_pending=0,
        expected_vitest_total_count=41,
        expected_auto_cases=4,
        auto_pac_deps=(
            ("cosmokit", "vendor/cosmokit"),
            ("schemastery", "vendor/schemastery"),
            ("cordis", "vendor/cordis"),
            ("dsh_brand", "packages/util/brand"),
            ("dsh_error", "packages/util/error"),
            ("dsh_timeout", "packages/util/timeout"),
            ("util_values", "packages/util/values"),
            ("util_crypto", "packages/util/crypto"),
            ("dsh_typert_protocol", "packages/typert/protocol"),
            ("dsh_llm", "packages/llm/llm"),
            ("dsh_scope", "packages/core/scope"),
            ("dsh_session", "packages/core/session"),
            ("dsh_session_projection", "packages/session/session-projection"),
            ("dsh_system_prompt", "packages/core/system-prompt"),
            ("dsh_user_approval", "packages/interaction/user-approval"),
        ),
        forbidden_tokens=("use.rs", "extern \"C\""),
        driver_kind="probe",
        probe_rel="tools/dsh/probes/user-approval.ts",
        type_probe_rel="tools/dsh/probes/user-approval-types.ts",
        pnpm_filters=(
            "@deepseek-ai/cosmokit...",
            "@deepseek-ai/schemastery...",
            "@deepseek-ai/cordis...",
            "@deepseek-ai/dsh-brand...",
            "@deepseek-ai/dsh-error...",
            "@deepseek-ai/dsh-util-values...",
            "@deepseek-ai/dsh-util-crypto...",
            "@deepseek-ai/dsh-timeout...",
            "@deepseek-ai/dsh-typert-protocol...",
            "@deepseek-ai/dsh-llm...",
            "@deepseek-ai/dsh-scope...",
            "@deepseek-ai/dsh-session...",
            "@deepseek-ai/dsh-session-projection...",
            "@deepseek-ai/dsh-system-prompt...",
            "@deepseek-ai/dsh-agent...",
            "@deepseek-ai/dsh-user-approval...",
        ),
        ts_use_rc_loader=True,
        ts_typeprobe_relaxed_any=True,
        ts_typeprobe_node_types=True,
        ts_typeprobe_exact_optional=False,
        ts_node_flags=("--experimental-transform-types",),
        expected_case_steps=(
            ("case_1_v01_vocabulary_policy_and_projection", (1, 2)),
            ("case_2_v02_service_prompt_context_and_config", (1, 2)),
            ("case_3_v03_request_audit_waterfall_and_containment", (1, 2)),
            ("case_4_v04_abort_signal_and_lifecycle", (1, 2)),
        ),
    ),
    "073": PlanSpec(
        plan_id="073",
        lock_key="073",
        map_rel="upstream/maps/packages/attachment/attachment/src/index.toml",
        target_module="index",
        target_rel="packages/attachment/attachment/src/index.at",
        test_rel="packages/attachment/attachment/tests/attachment.spec.at",
        upstream_filter="@deepseek-ai/dsh-attachment...",
        upstream_spec_rel="packages/attachment/attachment/tests/index.spec.ts",
        extra_upstream_specs=(
            "packages/attachment/attachment/tests/admission.spec.ts",
            "packages/attachment/attachment/tests/request-projection.spec.ts",
        ),
        tsconfig_pkg_name="@deepseek-ai/dsh-attachment",
        tsconfig_expected_path="./packages/attachment/attachment/src",
        expected_vitest_count=31,
        expected_vitest_pending=0,
        expected_vitest_total_count=31,
        expected_auto_cases=4,
        auto_pac_deps=(
            ("cosmokit", "vendor/cosmokit"),
            ("schemastery", "vendor/schemastery"),
            ("cordis", "vendor/cordis"),
            ("dsh_brand", "packages/util/brand"),
            ("dsh_error", "packages/util/error"),
            ("dsh_timeout", "packages/util/timeout"),
            ("util_values", "packages/util/values"),
            ("util_crypto", "packages/util/crypto"),
            ("dsh_typert_protocol", "packages/typert/protocol"),
            ("dsh_llm", "packages/llm/llm"),
            ("dsh_attachment", "packages/attachment/attachment"),
        ),
        forbidden_tokens=("use.rs", "extern \"C\""),
        driver_kind="probe",
        probe_rel="tools/dsh/probes/attachment.ts",
        type_probe_rel="tools/dsh/probes/attachment-types.ts",
        pnpm_filters=(
            "@deepseek-ai/cosmokit...",
            "@deepseek-ai/schemastery...",
            "@deepseek-ai/cordis...",
            "@deepseek-ai/dsh-brand...",
            "@deepseek-ai/dsh-error...",
            "@deepseek-ai/dsh-attachment...",
        ),
        ts_use_rc_loader=True,
        ts_typeprobe_relaxed_any=True,
        ts_typeprobe_node_types=True,
        ts_typeprobe_exact_optional=False,
        ts_node_flags=("--experimental-transform-types",),
        expected_case_steps=(
            ("case_1_v01_brands_and_error_classification", (1, 2)),
            ("case_2_v02_request_projection_geometry", (1, 2)),
            ("case_3_v03_base64_admission_and_batch_order", (1, 2)),
            ("case_4_v04_prompt_content_and_default_rejections", (1, 2)),
        ),
    ),
    "074": PlanSpec(
        plan_id="074",
        lock_key="074",
        map_rel="upstream/maps/packages/interaction/commands/src/index.toml",
        target_module="index",
        target_rel="packages/interaction/commands/src/index.at",
        test_rel="packages/interaction/commands/tests/commands.spec.at",
        upstream_filter="@deepseek-ai/dsh-commands...",
        upstream_spec_rel="packages/interaction/commands/tests/commands.spec.ts",
        extra_upstream_specs=(
            "packages/interaction/commands/tests/builtin.spec.ts",
        ),
        tsconfig_pkg_name="@deepseek-ai/dsh-commands",
        tsconfig_expected_path="./packages/interaction/commands/src",
        expected_vitest_count=62,
        expected_vitest_pending=0,
        expected_vitest_total_count=62,
        expected_auto_cases=4,
        auto_pac_deps=(
            ("cosmokit", "vendor/cosmokit"),
            ("schemastery", "vendor/schemastery"),
            ("cordis", "vendor/cordis"),
            ("dsh_brand", "packages/util/brand"),
            ("dsh_error", "packages/util/error"),
            ("dsh_timeout", "packages/util/timeout"),
            ("util_values", "packages/util/values"),
            ("util_crypto", "packages/util/crypto"),
            ("dsh_typert_protocol", "packages/typert/protocol"),
            ("dsh_llm", "packages/llm/llm"),
            ("dsh_scope", "packages/core/scope"),
            ("dsh_session", "packages/core/session"),
            ("dsh_attachment", "packages/attachment/attachment"),
            ("dsh_commands", "packages/interaction/commands"),
        ),
        forbidden_tokens=("use.rs", "extern \"C\""),
        driver_kind="probe",
        probe_rel="tools/dsh/probes/commands.ts",
        type_probe_rel="tools/dsh/probes/commands-types.ts",
        pnpm_filters=(
            "@deepseek-ai/cosmokit...",
            "@deepseek-ai/schemastery...",
            "@deepseek-ai/cordis...",
            "@deepseek-ai/dsh-brand...",
            "@deepseek-ai/dsh-error...",
            "@deepseek-ai/dsh-util-crypto...",
            "@deepseek-ai/dsh-typert-protocol...",
            "@deepseek-ai/dsh-llm...",
            "@deepseek-ai/dsh-scope...",
            "@deepseek-ai/dsh-session...",
            "@deepseek-ai/dsh-attachment...",
            "@deepseek-ai/dsh-commands...",
        ),
        ts_use_rc_loader=True,
        ts_typeprobe_relaxed_any=True,
        ts_typeprobe_node_types=True,
        ts_typeprobe_exact_optional=False,
        ts_node_flags=("--experimental-transform-types",),
        expected_case_steps=(
            ("case_1_v01_brand_builtin_and_parse", (1, 2)),
            ("case_2_v02_registry_scoping_and_observers", (1, 2)),
            ("case_3_v03_execute_lifecycle_abort_and_errors", (1, 2)),
            ("case_4_v04_command_attachments_and_receipts", (1, 2)),
        ),
    ),
    "075": PlanSpec(
        plan_id="075",
        lock_key="075",
        map_rel="upstream/maps/packages/workspace/workspace/src/index.toml",
        target_module="index",
        target_rel="packages/workspace/workspace/src/index.at",
        test_rel="packages/workspace/workspace/tests/workspace.spec.at",
        upstream_filter="@deepseek-ai/dsh-workspace...",
        upstream_spec_rel="packages/workspace/workspace/tests/workspace.spec.ts",
        tsconfig_pkg_name="@deepseek-ai/dsh-workspace",
        tsconfig_expected_path="./packages/workspace/workspace/src",
        vitest_exclude_names=(
            (
                "bootstraps once from list headers only, in workspace/session createdAt order",
                "creates newest-first and idempotently reuses a canonical path without retitling",
                "titles the Workspace after the requested directory when that path is a symlink",
            )
            if sys.platform == "win32"
            else ()
        ),
        expected_vitest_count=81 if sys.platform == "win32" else 84,
        expected_vitest_pending=3 if sys.platform == "win32" else 0,
        expected_vitest_total_count=84,
        expected_auto_cases=4,
        auto_pac_deps=(
            ("cosmokit", "vendor/cosmokit"),
            ("schemastery", "vendor/schemastery"),
            ("cordis", "vendor/cordis"),
            ("dsh_brand", "packages/util/brand"),
            ("util_crypto", "packages/util/crypto"),
            ("dsh_storage", "packages/storage/storage"),
            ("dsh_storage_domain", "packages/storage/storage-domain"),
            ("dsh_workspace", "packages/workspace/workspace"),
        ),
        forbidden_tokens=("use.rs", "extern \"C\""),
        driver_kind="probe",
        probe_rel="tools/dsh/probes/workspace.ts",
        type_probe_rel="tools/dsh/probes/workspace-types.ts",
        pnpm_filters=(
            "@deepseek-ai/cosmokit...",
            "@deepseek-ai/schemastery...",
            "@deepseek-ai/cordis...",
            "@deepseek-ai/dsh-brand...",
            "@deepseek-ai/dsh-util-crypto...",
            "@deepseek-ai/dsh-storage...",
            "@deepseek-ai/dsh-storage-domain...",
            "@deepseek-ai/dsh-workspace...",
        ),
        ts_use_rc_loader=True,
        ts_typeprobe_relaxed_any=True,
        ts_typeprobe_node_types=True,
        ts_typeprobe_exact_optional=False,
        ts_node_flags=("--experimental-transform-types",),
        expected_case_steps=(
            ("case_1_v01_paths_and_status", (1, 2)),
            ("case_2_v02_bootstrap_create_order_and_delete", (1, 2)),
            ("case_3_v03_sessions_and_default_workspace", (1, 2)),
            ("case_4_v04_archive_pin_and_recovery", (1, 2)),
        ),
    ),
    "076": PlanSpec(
        plan_id="076",
        lock_key="076",
        map_rel="upstream/maps/packages/util/http-proxy/src/index.toml",
        target_module="index",
        target_rel="packages/util/http-proxy/src/index.at",
        test_rel="packages/util/http-proxy/tests/http_proxy.spec.at",
        upstream_filter="@deepseek-ai/dsh-http-proxy...",
        upstream_spec_rel="packages/util/http-proxy/tests/policy.spec.ts",
        extra_upstream_specs=(
            "packages/util/http-proxy/tests/install.spec.ts",
            "packages/util/http-proxy/tests/install-http1.spec.ts",
            "packages/util/http-proxy/tests/matcher-parity.spec.ts",
        ),
        tsconfig_pkg_name="@deepseek-ai/dsh-http-proxy",
        tsconfig_expected_path="./packages/util/http-proxy/src",
        expected_vitest_count=96,
        expected_vitest_pending=0,
        expected_vitest_total_count=96,
        expected_auto_cases=4,
        auto_pac_deps=(
            ("cosmokit", "vendor/cosmokit"),
            ("schemastery", "vendor/schemastery"),
            ("cordis", "vendor/cordis"),
            ("dsh_http_proxy", "packages/util/http-proxy"),
        ),
        forbidden_tokens=("use.rs", "extern \"C\""),
        driver_kind="probe",
        probe_rel="tools/dsh/probes/http-proxy.ts",
        type_probe_rel="tools/dsh/probes/http-proxy-types.ts",
        pnpm_filters=(
            "@deepseek-ai/cosmokit...",
            "@deepseek-ai/schemastery...",
            "@deepseek-ai/cordis...",
            "@deepseek-ai/dsh-http-proxy...",
        ),
        ts_use_rc_loader=True,
        ts_typeprobe_relaxed_any=True,
        ts_typeprobe_node_types=True,
        ts_typeprobe_exact_optional=False,
        ts_node_flags=("--experimental-transform-types",),
        expected_case_steps=(
            ("case_1_v01_loopback_and_bypass", (1, 2)),
            ("case_2_v02_resolve_precedence_and_diagnostics", (1, 2)),
            ("case_3_v03_child_env_and_cleared_overlay", (1, 2)),
            ("case_4_v04_layered_install_and_dispatcher", (1, 2)),
        ),
    ),
    "077": PlanSpec(
        plan_id="077",
        lock_key="077",
        map_rel="upstream/maps/packages/session/session-title/src/index.toml",
        target_module="index",
        target_rel="packages/session/session-title/src/index.at",
        test_rel="packages/session/session-title/tests/session_title.spec.at",
        upstream_filter="@deepseek-ai/dsh-session-title...",
        upstream_spec_rel="packages/session/session-title/tests/session-title.spec.ts",
        extra_upstream_specs=(
            "packages/session/session-title/tests/initialization.spec.ts",
            "packages/session/session-title/tests/persistence.spec.ts",
            "packages/session/session-title/tests/projection.spec.ts",
            "packages/session/session-title/tests/provider.spec.ts",
            "packages/session/session-title/tests/rename.spec.ts",
            "packages/session/session-title/tests/service-contracts.spec.ts",
        ),
        tsconfig_pkg_name="@deepseek-ai/dsh-session-title",
        tsconfig_expected_path="./packages/session/session-title/src",
        expected_vitest_count=57,
        expected_vitest_pending=0,
        expected_vitest_total_count=57,
        expected_auto_cases=4,
        auto_pac_deps=(
            ("cosmokit", "vendor/cosmokit"),
            ("schemastery", "vendor/schemastery"),
            ("cordis", "vendor/cordis"),
            ("dsh_brand", "packages/util/brand"),
            ("dsh_error", "packages/util/error"),
            ("dsh_timeout", "packages/util/timeout"),
            ("util_values", "packages/util/values"),
            ("util_crypto", "packages/util/crypto"),
            ("dsh_typert_protocol", "packages/typert/protocol"),
            ("dsh_llm", "packages/llm/llm"),
            ("dsh_scope", "packages/core/scope"),
            ("dsh_session", "packages/core/session"),
            ("dsh_session_projection", "packages/session/session-projection"),
            ("dsh_agent", "packages/core/agent"),
            ("dsh_session_title", "packages/session/session-title"),
        ),
        forbidden_tokens=("use.rs", "extern \"C\""),
        driver_kind="probe",
        probe_rel="tools/dsh/probes/session-title.ts",
        type_probe_rel="tools/dsh/probes/session-title-types.ts",
        pnpm_filters=(
            "@deepseek-ai/cosmokit...",
            "@deepseek-ai/schemastery...",
            "@deepseek-ai/cordis...",
            "@deepseek-ai/dsh-brand...",
            "@deepseek-ai/dsh-util-values...",
            "@deepseek-ai/dsh-timeout...",
            "@deepseek-ai/dsh-llm...",
            "@deepseek-ai/dsh-session...",
            "@deepseek-ai/dsh-session-projection...",
            "@deepseek-ai/dsh-session-persistence-jsonl...",
            "@deepseek-ai/dsh-agent...",
            "@deepseek-ai/dsh-agent-loop...",
            "@deepseek-ai/dsh-session-title...",
        ),
        ts_use_rc_loader=True,
        ts_typeprobe_relaxed_any=True,
        ts_typeprobe_node_types=True,
        ts_typeprobe_exact_optional=False,
        ts_node_flags=("--experimental-transform-types",),
        expected_case_steps=(
            ("case_1_v01_normalize_utf8_and_fold", (1, 2)),
            ("case_2_v02_fallback_rename_and_refresh_unpin", (1, 2)),
            ("case_3_v03_provider_registration_and_validation", (1, 2)),
            ("case_4_v04_config_abort_and_disposal", (1, 2)),
        ),
    ),
    "078": PlanSpec(
        plan_id="078",
        lock_key="078",
        map_rel="upstream/maps/packages/session/session-projection-cache/src/index.toml",
        target_module="index",
        target_rel="packages/session/session-projection-cache/src/index.at",
        test_rel="packages/session/session-projection-cache/tests/session_projection_cache.spec.at",
        upstream_filter="@deepseek-ai/dsh-session-projection-cache...",
        upstream_spec_rel="packages/session/session-projection-cache/tests/cache.spec.ts",
        extra_upstream_specs=(
            "packages/session/session-projection-cache/tests/fixtures.spec.ts",
        ),
        tsconfig_pkg_name="@deepseek-ai/dsh-session-projection-cache",
        tsconfig_expected_path="./packages/session/session-projection-cache/src",
        expected_vitest_count=48,
        expected_vitest_pending=0,
        expected_vitest_total_count=48,
        expected_auto_cases=4,
        auto_pac_deps=(
            ("cosmokit", "vendor/cosmokit"),
            ("schemastery", "vendor/schemastery"),
            ("cordis", "vendor/cordis"),
            ("dsh_brand", "packages/util/brand"),
            ("dsh_error", "packages/util/error"),
            ("dsh_timeout", "packages/util/timeout"),
            ("util_values", "packages/util/values"),
            ("util_crypto", "packages/util/crypto"),
            ("dsh_typert_protocol", "packages/typert/protocol"),
            ("dsh_llm", "packages/llm/llm"),
            ("dsh_scope", "packages/core/scope"),
            ("dsh_session", "packages/core/session"),
            ("dsh_session_projection", "packages/session/session-projection"),
            ("dsh_storage", "packages/storage/storage"),
            ("dsh_storage_domain", "packages/storage/storage-domain"),
            ("dsh_session_projection_cache", "packages/session/session-projection-cache"),
        ),
        forbidden_tokens=("use.rs", "extern \"C\""),
        driver_kind="probe",
        probe_rel="tools/dsh/probes/session-projection-cache.ts",
        type_probe_rel="tools/dsh/probes/session-projection-cache-types.ts",
        pnpm_filters=(
            "@deepseek-ai/cosmokit...",
            "@deepseek-ai/schemastery...",
            "@deepseek-ai/cordis...",
            "@deepseek-ai/dsh-util-values...",
            "@deepseek-ai/dsh-session...",
            "@deepseek-ai/dsh-session-projection...",
            "@deepseek-ai/dsh-storage...",
            "@deepseek-ai/dsh-storage-domain...",
            "@deepseek-ai/dsh-storage-json...",
            "@deepseek-ai/dsh-session-projection-cache...",
        ),
        ts_use_rc_loader=True,
        ts_typeprobe_relaxed_any=True,
        ts_typeprobe_node_types=True,
        ts_typeprobe_exact_optional=False,
        ts_node_flags=("--experimental-transform-types",),
        expected_case_steps=(
            ("case_1_v01_spec_schema_and_opaque_json", (1, 2)),
            ("case_2_v02_write_policy_and_fail_soft", (1, 2)),
            ("case_3_v03_listing_identity_and_predecessor", (1, 2)),
            ("case_4_v04_hydrate_retry_and_cold_snapshot", (1, 2)),
        ),
    ),
    "079": PlanSpec(
        plan_id="079",
        lock_key="079",
        map_rel="upstream/maps/packages/todo/tool-todo/src/index.toml",
        target_module="index",
        target_rel="packages/todo/tool-todo/src/index.at",
        test_rel="packages/todo/tool-todo/tests/tool_todo.spec.at",
        upstream_filter="@deepseek-ai/dsh-tool-todo...",
        upstream_spec_rel="packages/todo/tool-todo/tests/tool-todo.spec.ts",
        extra_upstream_specs=(
            "packages/todo/tool-todo/tests/projection.spec.ts",
            "packages/todo/tool-todo/tests/integration.spec.ts",
            "packages/todo/tool-todo/tests/loader-composition.spec.ts",
        ),
        tsconfig_pkg_name="@deepseek-ai/dsh-tool-todo",
        tsconfig_expected_path="./packages/todo/tool-todo/src",
        expected_vitest_count=33,
        expected_vitest_pending=0,
        expected_vitest_total_count=33,
        expected_auto_cases=4,
        auto_pac_deps=(
            ("cosmokit", "vendor/cosmokit"),
            ("schemastery", "vendor/schemastery"),
            ("cordis", "vendor/cordis"),
            ("dsh_brand", "packages/util/brand"),
            ("dsh_error", "packages/util/error"),
            ("dsh_timeout", "packages/util/timeout"),
            ("util_values", "packages/util/values"),
            ("util_crypto", "packages/util/crypto"),
            ("dsh_typert_protocol", "packages/typert/protocol"),
            ("dsh_llm", "packages/llm/llm"),
            ("dsh_scope", "packages/core/scope"),
            ("dsh_session", "packages/core/session"),
            ("dsh_system_prompt", "packages/core/system-prompt"),
            ("dsh_session_projection", "packages/session/session-projection"),
            ("dsh_agent", "packages/core/agent"),
            ("dsh_tools", "packages/core/tools"),
            ("dsh_tool_todo", "packages/todo/tool-todo"),
        ),
        forbidden_tokens=("use.rs", "extern \"C\""),
        driver_kind="probe",
        probe_rel="tools/dsh/probes/tool-todo.ts",
        type_probe_rel="tools/dsh/probes/tool-todo-types.ts",
        pnpm_filters=(
            "@deepseek-ai/cosmokit...",
            "@deepseek-ai/schemastery...",
            "@deepseek-ai/cordis...",
            "@deepseek-ai/dsh-session...",
            "@deepseek-ai/dsh-system-prompt...",
            "@deepseek-ai/dsh-session-projection...",
            "@deepseek-ai/dsh-agent...",
            "@deepseek-ai/dsh-tools...",
            "@deepseek-ai/dsh-tool-todo...",
        ),
        ts_use_rc_loader=True,
        ts_typeprobe_relaxed_any=True,
        ts_typeprobe_node_types=True,
        ts_typeprobe_exact_optional=False,
        ts_node_flags=("--experimental-transform-types",),
        expected_case_steps=(
            ("case_1_v01_plugin_shape_and_schema", (1, 2)),
            ("case_2_v02_trim_counts_render_and_present", (1, 2)),
            ("case_3_v03_validation_and_parallel_policy", (1, 2)),
            ("case_4_v04_projection_fold_and_disposal", (1, 2)),
        ),
    ),
    "080": PlanSpec(
        plan_id="080",
        lock_key="080",
        map_rel="upstream/maps/packages/credentials/credentials/src/index.toml",
        target_module="index",
        target_rel="packages/credentials/credentials/src/index.at",
        test_rel="packages/credentials/credentials/tests/credentials.spec.at",
        upstream_filter="@deepseek-ai/dsh-credentials...",
        upstream_spec_rel="packages/credentials/credentials/tests/credentials.spec.ts",
        tsconfig_pkg_name="@deepseek-ai/dsh-credentials",
        tsconfig_expected_path="./packages/credentials/credentials/src",
        expected_vitest_count=8,
        expected_vitest_pending=0,
        expected_vitest_total_count=8,
        expected_auto_cases=4,
        auto_pac_deps=(
            ("cosmokit", "vendor/cosmokit"),
            ("schemastery", "vendor/schemastery"),
            ("cordis", "vendor/cordis"),
            ("dsh_brand", "packages/util/brand"),
            ("dsh_credentials", "packages/credentials/credentials"),
        ),
        forbidden_tokens=("use.rs", "extern \"C\""),
        driver_kind="probe",
        probe_rel="tools/dsh/probes/credentials.ts",
        type_probe_rel="tools/dsh/probes/credentials-types.ts",
        pnpm_filters=(
            "@deepseek-ai/cosmokit...",
            "@deepseek-ai/schemastery...",
            "@deepseek-ai/cordis...",
            "@deepseek-ai/dsh-brand...",
            "@deepseek-ai/dsh-credentials...",
        ),
        ts_use_rc_loader=True,
        ts_typeprobe_relaxed_any=True,
        ts_typeprobe_node_types=True,
        ts_typeprobe_exact_optional=False,
        ts_node_flags=("--experimental-transform-types",),
        expected_case_steps=(
            ("case_1_v01_ref_grammar", (1, 2)),
            ("case_2_v02_key_grammar_and_parts", (1, 2)),
            ("case_3_v03_notify_contained_fan_out", (1, 2)),
            ("case_4_v04_record_notify_and_disposal", (1, 2)),
        ),
    ),
    "081": PlanSpec(
        plan_id="081",
        lock_key="081",
        map_rel="upstream/maps/packages/skill/skill/src/index.toml",
        target_module="index",
        target_rel="packages/skill/skill/src/index.at",
        test_rel="packages/skill/skill/tests/skill.spec.at",
        upstream_filter="@deepseek-ai/dsh-skill...",
        upstream_spec_rel="packages/skill/skill/tests/skill.spec.ts",
        tsconfig_pkg_name="@deepseek-ai/dsh-skill",
        tsconfig_expected_path="./packages/skill/skill/src",
        expected_vitest_count=37,
        expected_vitest_pending=0,
        expected_vitest_total_count=37,
        expected_auto_cases=4,
        auto_pac_deps=(
            ("cosmokit", "vendor/cosmokit"),
            ("schemastery", "vendor/schemastery"),
            ("cordis", "vendor/cordis"),
            ("util_values", "packages/util/values"),
            ("dsh_timeout", "packages/util/timeout"),
            ("dsh_scope", "packages/core/scope"),
            ("dsh_skill", "packages/skill/skill"),
        ),
        forbidden_tokens=("use.rs", "extern \"C\""),
        driver_kind="probe",
        probe_rel="tools/dsh/probes/skill.ts",
        type_probe_rel="tools/dsh/probes/skill-types.ts",
        pnpm_filters=(
            "@deepseek-ai/cosmokit...",
            "@deepseek-ai/schemastery...",
            "@deepseek-ai/cordis...",
            "@deepseek-ai/dsh-util-values...",
            "@deepseek-ai/dsh-scope...",
            "@deepseek-ai/dsh-llm...",
            "@deepseek-ai/dsh-skill...",
        ),
        ts_use_rc_loader=True,
        ts_typeprobe_relaxed_any=True,
        ts_typeprobe_node_types=True,
        ts_typeprobe_exact_optional=False,
        ts_node_flags=("--experimental-transform-types",),
        expected_case_steps=(
            ("case_1_v01_name_policy_and_render", (1, 2)),
            ("case_2_v02_registry_rank_cache_and_invalidation", (1, 2)),
            ("case_3_v03_validation_and_abort", (1, 2)),
            ("case_4_v04_scoped_layers_and_recompose", (1, 2)),
        ),
    ),
    "082": PlanSpec(
        plan_id="082",
        lock_key="082",
        map_rel="upstream/maps/packages/subprocess/subprocess/src/index.toml",
        target_module="index",
        target_rel="packages/subprocess/subprocess/src/index.at",
        test_rel="packages/subprocess/subprocess/tests/subprocess.spec.at",
        upstream_filter="@deepseek-ai/dsh-subprocess...",
        upstream_spec_rel=(
            ""
            if sys.platform == "win32"
            else "packages/subprocess/subprocess/tests/service.spec.ts"
        ),
        extra_upstream_specs=(
            ()
            if sys.platform == "win32"
            else (
                "packages/subprocess/subprocess/tests/control.spec.ts",
                "packages/subprocess/subprocess/tests/egress.spec.ts",
                "packages/subprocess/subprocess/tests/error.spec.ts",
            )
        ),
        tsconfig_pkg_name="@deepseek-ai/dsh-subprocess",
        tsconfig_expected_path="./packages/subprocess/subprocess/src",
        expected_vitest_count=0 if sys.platform == "win32" else 16,
        expected_vitest_pending=0,
        expected_vitest_total_count=0 if sys.platform == "win32" else 16,
        expected_auto_cases=4,
        auto_pac_deps=(
            ("cosmokit", "vendor/cosmokit"),
            ("schemastery", "vendor/schemastery"),
            ("cordis", "vendor/cordis"),
            ("dsh_error", "packages/util/error"),
            ("dsh_http_proxy", "packages/util/http-proxy"),
            ("dsh_subprocess", "packages/subprocess/subprocess"),
        ),
        forbidden_tokens=("use.rs", "extern \"C\""),
        driver_kind="probe",
        probe_rel="tools/dsh/probes/subprocess.ts",
        type_probe_rel="tools/dsh/probes/subprocess-types.ts",
        pnpm_filters=(
            "@deepseek-ai/cosmokit...",
            "@deepseek-ai/schemastery...",
            "@deepseek-ai/cordis...",
            "@deepseek-ai/dsh-error...",
            "@deepseek-ai/dsh-http-proxy...",
            "@deepseek-ai/dsh-launch-environment...",
            "@deepseek-ai/dsh-subprocess...",
        ),
        ts_use_rc_loader=True,
        ts_typeprobe_relaxed_any=True,
        ts_typeprobe_node_types=True,
        ts_typeprobe_exact_optional=False,
        ts_node_flags=("--experimental-transform-types",),
        expected_case_steps=(
            ("case_1_v01_error_codes_and_classes", (1, 2)),
            ("case_2_v02_sensitive_env_and_scrub", (1, 2)),
            ("case_3_v03_control_channel_marker", (1, 2)),
            ("case_4_v04_service_registration_and_dup", (1, 2)),
        ),
    ),
    "083": PlanSpec(
        plan_id="083",
        lock_key="083",
        map_rel="upstream/maps/packages/shell/shell/src/index.toml",
        target_module="index",
        target_rel="packages/shell/shell/src/index.at",
        test_rel="packages/shell/shell/tests/shell.spec.at",
        upstream_filter="@deepseek-ai/dsh-shell...",
        upstream_spec_rel="packages/shell/shell/tests/service.spec.ts",
        extra_upstream_specs=(
            "packages/shell/shell/tests/render.spec.ts",
        ),
        tsconfig_pkg_name="@deepseek-ai/dsh-shell",
        tsconfig_expected_path="./packages/shell/shell/src",
        expected_vitest_count=7,
        expected_vitest_pending=0,
        expected_vitest_total_count=7,
        expected_auto_cases=4,
        auto_pac_deps=(
            ("cosmokit", "vendor/cosmokit"),
            ("schemastery", "vendor/schemastery"),
            ("cordis", "vendor/cordis"),
            ("dsh_error", "packages/util/error"),
            ("dsh_http_proxy", "packages/util/http-proxy"),
            ("dsh_subprocess", "packages/subprocess/subprocess"),
            ("dsh_shell", "packages/shell/shell"),
        ),
        forbidden_tokens=("use.rs", "extern \"C\""),
        driver_kind="probe",
        probe_rel="tools/dsh/probes/shell.ts",
        type_probe_rel="tools/dsh/probes/shell-types.ts",
        pnpm_filters=(
            "@deepseek-ai/cosmokit...",
            "@deepseek-ai/schemastery...",
            "@deepseek-ai/cordis...",
            "@deepseek-ai/dsh-error...",
            "@deepseek-ai/dsh-http-proxy...",
            "@deepseek-ai/dsh-subprocess...",
            "@deepseek-ai/dsh-sandbox...",
            "@deepseek-ai/dsh-shell...",
        ),
        ts_use_rc_loader=True,
        ts_typeprobe_relaxed_any=True,
        ts_typeprobe_node_types=True,
        ts_typeprobe_exact_optional=False,
        ts_node_flags=("--experimental-transform-types",),
        expected_case_steps=(
            ("case_1_v01_parse_exit_codes", (1, 2)),
            ("case_2_v02_parse_signal_precedence", (1, 2)),
            ("case_3_v03_executor_mount_and_resolve", (1, 2)),
            ("case_4_v04_duplicate_and_dispose", (1, 2)),
        ),
    ),
    "084": PlanSpec(
        plan_id="084",
        lock_key="084",
        map_rel="upstream/maps/packages/compaction/compaction/src/index.toml",
        target_module="index",
        target_rel="packages/compaction/compaction/src/index.at",
        test_rel="packages/compaction/compaction/tests/compaction.spec.at",
        upstream_filter="@deepseek-ai/dsh-compaction...",
        upstream_spec_rel="packages/compaction/compaction/tests/compaction.spec.ts",
        extra_upstream_specs=(
            "packages/compaction/compaction/tests/tool-pairing.spec.ts",
        ),
        tsconfig_pkg_name="@deepseek-ai/dsh-compaction",
        tsconfig_expected_path="./packages/compaction/compaction/src",
        expected_vitest_count=16,
        expected_vitest_pending=0,
        expected_vitest_total_count=16,
        expected_auto_cases=4,
        auto_pac_deps=(
            ("cosmokit", "vendor/cosmokit"),
            ("schemastery", "vendor/schemastery"),
            ("cordis", "vendor/cordis"),
            ("dsh_compaction", "packages/compaction/compaction"),
        ),
        forbidden_tokens=("use.rs", "extern \"C\""),
        driver_kind="probe",
        probe_rel="tools/dsh/probes/compaction.ts",
        type_probe_rel="tools/dsh/probes/compaction-types.ts",
        pnpm_filters=(
            "@deepseek-ai/cosmokit...",
            "@deepseek-ai/schemastery...",
            "@deepseek-ai/cordis...",
            "@deepseek-ai/dsh-brand...",
            "@deepseek-ai/dsh-commands...",
            "@deepseek-ai/dsh-llm...",
            "@deepseek-ai/dsh-session...",
            "@deepseek-ai/dsh-compaction...",
        ),
        ts_use_rc_loader=True,
        ts_typeprobe_relaxed_any=True,
        ts_typeprobe_node_types=True,
        ts_typeprobe_exact_optional=False,
        ts_node_flags=("--experimental-transform-types",),
        expected_case_steps=(
            ("case_1_v01_brand_checkpoint_and_error", (1, 2)),
            ("case_2_v02_tool_pairing_multi_and_neutral", (1, 2)),
            ("case_3_v03_cache_replace_and_corrupt", (1, 2)),
            ("case_4_v04_service_registration_and_dispose", (1, 2)),
        ),
    ),
    "085": PlanSpec(
        plan_id="085",
        lock_key="085",
        map_rel="upstream/maps/packages/compaction/compaction-image-offload/src/index.toml",
        target_module="index",
        target_rel="packages/compaction/compaction-image-offload/src/index.at",
        test_rel="packages/compaction/compaction-image-offload/tests/compaction_image_offload.spec.at",
        upstream_filter="@deepseek-ai/dsh-compaction-image-offload...",
        upstream_spec_rel="packages/compaction/compaction-image-offload/tests/image-offload.spec.ts",
        extra_upstream_specs=(
            "packages/compaction/compaction-image-offload/tests/projection.spec.ts",
        ),
        tsconfig_pkg_name="@deepseek-ai/dsh-compaction-image-offload",
        tsconfig_expected_path="./packages/compaction/compaction-image-offload/src",
        expected_vitest_count=38,
        expected_vitest_pending=0,
        expected_vitest_total_count=38,
        expected_auto_cases=4,
        auto_pac_deps=(
            ("cosmokit", "vendor/cosmokit"),
            ("schemastery", "vendor/schemastery"),
            ("cordis", "vendor/cordis"),
            ("dsh_brand", "packages/util/brand"),
            ("dsh_error", "packages/util/error"),
            ("dsh_timeout", "packages/util/timeout"),
            ("util_values", "packages/util/values"),
            ("util_crypto", "packages/util/crypto"),
            ("dsh_typert_protocol", "packages/typert/protocol"),
            ("dsh_llm", "packages/llm/llm"),
            ("dsh_compaction_image_offload", "packages/compaction/compaction-image-offload"),
        ),
        forbidden_tokens=("use.rs", "extern \"C\""),
        driver_kind="probe",
        probe_rel="tools/dsh/probes/compaction-image-offload.ts",
        type_probe_rel="tools/dsh/probes/compaction-image-offload-types.ts",
        pnpm_filters=(
            "@deepseek-ai/cosmokit...",
            "@deepseek-ai/schemastery...",
            "@deepseek-ai/cordis...",
            "@deepseek-ai/dsh-util-values...",
            "@deepseek-ai/dsh-llm...",
            "@deepseek-ai/dsh-session...",
            "@deepseek-ai/dsh-agent...",
            "@deepseek-ai/dsh-compaction...",
            "@deepseek-ai/dsh-compaction-image-offload...",
        ),
        ts_use_rc_loader=True,
        ts_typeprobe_relaxed_any=True,
        ts_typeprobe_node_types=True,
        ts_typeprobe_exact_optional=False,
        ts_node_flags=("--experimental-transform-types",),
        expected_case_steps=(
            ("case_1_v01_offload_message_images_and_errors", (1, 2)),
            ("case_2_v02_projection_validation_and_replay", (1, 2)),
            ("case_3_v03_offload_oldest_images_order_and_skip", (1, 2)),
            ("case_4_v04_plugin_apply_request_and_summary_error", (1, 2)),
        ),
    ),
    "086": PlanSpec(
        plan_id="086",
        lock_key="086",
        map_rel="upstream/maps/packages/util/output-retention/src/index.toml",
        target_module="index",
        target_rel="packages/util/output-retention/src/index.at",
        test_rel="packages/util/output-retention/tests/output_retention.spec.at",
        upstream_filter="@deepseek-ai/dsh-output-retention...",
        upstream_spec_rel="packages/util/output-retention/tests/output-retention.spec.ts",
        tsconfig_pkg_name="@deepseek-ai/dsh-output-retention",
        tsconfig_expected_path="./packages/util/output-retention/src",
        expected_vitest_count=40,
        expected_vitest_pending=0,
        expected_vitest_total_count=40,
        expected_auto_cases=4,
        auto_pac_deps=(
            ("cosmokit", "vendor/cosmokit"),
            ("schemastery", "vendor/schemastery"),
            ("cordis", "vendor/cordis"),
            ("dsh_output_retention", "packages/util/output-retention"),
        ),
        forbidden_tokens=("use.rs", "extern \"C\""),
        driver_kind="probe",
        probe_rel="tools/dsh/probes/output-retention.ts",
        type_probe_rel="tools/dsh/probes/output-retention-types.ts",
        pnpm_filters=(
            "@deepseek-ai/cosmokit...",
            "@deepseek-ai/schemastery...",
            "@deepseek-ai/cordis...",
            "@deepseek-ai/dsh-output-retention...",
        ),
        ts_use_rc_loader=True,
        ts_typeprobe_relaxed_any=True,
        ts_typeprobe_node_types=True,
        ts_typeprobe_exact_optional=False,
        ts_node_flags=("--experimental-transform-types",),
        expected_case_steps=(
            ("case_1_v01_item_retainer_and_budget", (1, 2)),
            ("case_2_v02_text_retainer_head_and_tail", (1, 2)),
            ("case_3_v03_head_tail_and_utf8_boundaries", (1, 2)),
            ("case_4_v04_notices_and_surrogate_truncation", (1, 2)),
        ),
    ),
    "087": PlanSpec(
        plan_id="087",
        lock_key="087",
        map_rel="upstream/maps/packages/mcp/mcp-resources/src/index.toml",
        target_module="index",
        target_rel="packages/mcp/mcp-resources/src/index.at",
        test_rel="packages/mcp/mcp-resources/tests/mcp_resources.spec.at",
        upstream_filter="@deepseek-ai/dsh-mcp-resources...",
        upstream_spec_rel="packages/mcp/mcp-resources/tests/resources.spec.ts",
        tsconfig_pkg_name="@deepseek-ai/dsh-mcp-resources",
        tsconfig_expected_path="./packages/mcp/mcp-resources/src",
        expected_vitest_count=18,
        expected_vitest_pending=0,
        expected_vitest_total_count=18,
        expected_auto_cases=4,
        auto_pac_deps=(
            ("cosmokit", "vendor/cosmokit"),
            ("schemastery", "vendor/schemastery"),
            ("cordis", "vendor/cordis"),
            ("dsh_brand", "packages/util/brand"),
            ("dsh_error", "packages/util/error"),
            ("dsh_timeout", "packages/util/timeout"),
            ("util_values", "packages/util/values"),
            ("util_crypto", "packages/util/crypto"),
            ("dsh_typert_protocol", "packages/typert/protocol"),
            ("dsh_llm", "packages/llm/llm"),
            ("dsh_scope", "packages/core/scope"),
            ("dsh_session", "packages/core/session"),
            ("dsh_system_prompt", "packages/core/system-prompt"),
            ("dsh_session_projection", "packages/session/session-projection"),
            ("dsh_agent", "packages/core/agent"),
            ("dsh_tools", "packages/core/tools"),
            ("dsh_mcp_resources", "packages/mcp/mcp-resources"),
        ),
        forbidden_tokens=("use.rs", "extern \"C\""),
        driver_kind="probe",
        probe_rel="tools/dsh/probes/mcp-resources.ts",
        type_probe_rel="tools/dsh/probes/mcp-resources-types.ts",
        pnpm_filters=(
            "@deepseek-ai/cosmokit...",
            "@deepseek-ai/schemastery...",
            "@deepseek-ai/cordis...",
            "@deepseek-ai/dsh-util-values...",
            "@deepseek-ai/dsh-llm...",
            "@deepseek-ai/dsh-scope...",
            "@deepseek-ai/dsh-system-prompt...",
            "@deepseek-ai/dsh-tools...",
            "@deepseek-ai/dsh-mcp-resources...",
        ),
        ts_use_rc_loader=True,
        ts_typeprobe_relaxed_any=True,
        ts_typeprobe_node_types=True,
        ts_typeprobe_exact_optional=False,
        ts_node_flags=("--experimental-transform-types",),
        expected_case_steps=(
            ("case_1_v01_render_binary_and_text", (1, 2)),
            ("case_2_v02_register_tools_and_lifecycle", (1, 2)),
            ("case_3_v03_tool_routing_and_errors", (1, 2)),
            ("case_4_v04_partial_rollback_and_parallel_safe", (1, 2)),
        ),
    ),
    "088": PlanSpec(
        plan_id="088",
        lock_key="088",
        map_rel="upstream/maps/packages/ptc-runtime/ptc-runtime/src/index.toml",
        target_module="index",
        target_rel="packages/ptc-runtime/ptc-runtime/src/index.at",
        test_rel="packages/ptc-runtime/ptc-runtime/tests/ptc_runtime.spec.at",
        upstream_filter="@deepseek-ai/dsh-ptc-runtime...",
        upstream_spec_rel="packages/ptc-runtime/ptc-runtime/tests/service.spec.ts",
        extra_upstream_specs=(
            "packages/ptc-runtime/ptc-runtime/tests/reserved.spec.ts",
        ),
        tsconfig_pkg_name="@deepseek-ai/dsh-ptc-runtime",
        tsconfig_expected_path="./packages/ptc-runtime/ptc-runtime/src",
        expected_vitest_count=9,
        expected_vitest_pending=0,
        expected_vitest_total_count=9,
        expected_auto_cases=4,
        auto_pac_deps=(
            ("cosmokit", "vendor/cosmokit"),
            ("schemastery", "vendor/schemastery"),
            ("cordis", "vendor/cordis"),
            ("dsh_ptc_runtime", "packages/ptc-runtime/ptc-runtime"),
        ),
        forbidden_tokens=("use.rs", "extern \"C\""),
        driver_kind="probe",
        probe_rel="tools/dsh/probes/ptc-runtime.ts",
        type_probe_rel="tools/dsh/probes/ptc-runtime-types.ts",
        pnpm_filters=(
            "@deepseek-ai/cosmokit...",
            "@deepseek-ai/schemastery...",
            "@deepseek-ai/cordis...",
            "@deepseek-ai/dsh-sandbox...",
            "@deepseek-ai/dsh-ptc-runtime...",
        ),
        ts_use_rc_loader=True,
        ts_typeprobe_relaxed_any=True,
        ts_typeprobe_node_types=True,
        ts_typeprobe_exact_optional=False,
        ts_node_flags=("--experimental-transform-types",),
        expected_case_steps=(
            ("case_1_v01_reserved_globals_and_error_members", (1, 2)),
            ("case_2_v02_dunder_member_regex", (1, 2)),
            ("case_3_v03_portable_reserved_words", (1, 2)),
            ("case_4_v04_service_defaults_and_dispose", (1, 2)),
        ),
    ),
    "089": PlanSpec(
        plan_id="089",
        lock_key="089",
        map_rel="upstream/maps/packages/jobs/jobs/src/index.toml",
        target_module="index",
        target_rel="packages/jobs/jobs/src/index.at",
        test_rel="packages/jobs/jobs/tests/jobs.spec.at",
        upstream_filter="@deepseek-ai/dsh-jobs...",
        upstream_spec_rel="packages/jobs/jobs/tests/service.spec.ts",
        extra_upstream_specs=(
            "packages/jobs/jobs/tests/archive-admission.spec.ts",
            "packages/jobs/jobs/tests/error.spec.ts",
        ),
        tsconfig_pkg_name="@deepseek-ai/dsh-jobs",
        tsconfig_expected_path="./packages/jobs/jobs/src",
        expected_vitest_count=15,
        expected_vitest_pending=0,
        expected_vitest_total_count=15,
        expected_auto_cases=4,
        auto_pac_deps=(
            ("cosmokit", "vendor/cosmokit"),
            ("schemastery", "vendor/schemastery"),
            ("cordis", "vendor/cordis"),
            ("dsh_error", "packages/util/error"),
            ("dsh_jobs", "packages/jobs/jobs"),
        ),
        forbidden_tokens=("use.rs", "extern \"C\""),
        driver_kind="probe",
        probe_rel="tools/dsh/probes/jobs.ts",
        type_probe_rel="tools/dsh/probes/jobs-types.ts",
        pnpm_filters=(
            "@deepseek-ai/cosmokit...",
            "@deepseek-ai/schemastery...",
            "@deepseek-ai/cordis...",
            "@deepseek-ai/dsh-brand...",
            "@deepseek-ai/dsh-error...",
            "@deepseek-ai/dsh-session...",
            "@deepseek-ai/dsh-workspace...",
            "@deepseek-ai/dsh-jobs...",
        ),
        ts_use_rc_loader=True,
        ts_typeprobe_relaxed_any=True,
        ts_typeprobe_node_types=True,
        ts_typeprobe_exact_optional=False,
        ts_node_flags=("--experimental-transform-types",),
        expected_case_steps=(
            ("case_1_v01_brand_and_job_error_codes", (1, 2)),
            ("case_2_v02_direct_seam_load_fence", (1, 2)),
            ("case_3_v03_archive_activity_filtering", (1, 2)),
            ("case_4_v04_archive_stop_kills_and_isolates_errors", (1, 2)),
        ),
    ),
    "090": PlanSpec(
        plan_id="090",
        lock_key="090",
        map_rel="upstream/maps/packages/context/file-reference/src/index.toml",
        target_module="index",
        target_rel="packages/context/file-reference/src/index.at",
        test_rel="packages/context/file-reference/tests/file_reference.spec.at",
        upstream_filter="@deepseek-ai/dsh-file-reference...",
        upstream_spec_rel="packages/context/file-reference/tests/service.spec.ts",
        tsconfig_pkg_name="@deepseek-ai/dsh-file-reference",
        tsconfig_expected_path="./packages/context/file-reference/src",
        expected_vitest_count=1,
        expected_vitest_pending=0,
        expected_vitest_total_count=1,
        expected_auto_cases=4,
        auto_pac_deps=(
            ("cosmokit", "vendor/cosmokit"),
            ("schemastery", "vendor/schemastery"),
            ("cordis", "vendor/cordis"),
            ("dsh_file_reference", "packages/context/file-reference"),
        ),
        forbidden_tokens=("use.rs", "extern \"C\""),
        driver_kind="probe",
        probe_rel="tools/dsh/probes/file-reference.ts",
        type_probe_rel="tools/dsh/probes/file-reference-types.ts",
        pnpm_filters=(
            "@deepseek-ai/cosmokit...",
            "@deepseek-ai/schemastery...",
            "@deepseek-ai/cordis...",
            "@deepseek-ai/dsh-agent...",
            "@deepseek-ai/dsh-file-reference...",
        ),
        ts_use_rc_loader=True,
        ts_typeprobe_relaxed_any=True,
        ts_typeprobe_node_types=True,
        ts_typeprobe_exact_optional=False,
        ts_node_flags=("--experimental-transform-types",),
        expected_case_steps=(
            ("case_1_v01_active_at_token_plain_and_email", (1, 2)),
            ("case_2_v02_active_at_token_quoted", (1, 2)),
            ("case_3_v03_format_file_mention_and_prompt", (1, 2)),
            ("case_4_v04_service_mount_and_dispose", (1, 2)),
        ),
    ),
    "091": PlanSpec(
        plan_id="091",
        lock_key="091",
        map_rel="upstream/maps/packages/util/workspace-path/src/index.toml",
        target_module="index",
        target_rel="packages/util/workspace-path/src/index.at",
        test_rel="packages/util/workspace-path/tests/workspace_path.spec.at",
        upstream_filter="@deepseek-ai/dsh-util-workspace-path...",
        upstream_spec_rel="packages/util/workspace-path/tests/index.spec.ts",
        extra_upstream_specs=(
            "packages/util/workspace-path/tests/file-address.spec.ts",
            "packages/util/workspace-path/tests/file-media-url.spec.ts",
        ),
        tsconfig_pkg_name="@deepseek-ai/dsh-util-workspace-path",
        tsconfig_expected_path="./packages/util/workspace-path/src/index.ts",
        expected_vitest_count=84,
        expected_vitest_pending=0,
        expected_vitest_total_count=84,
        expected_auto_cases=4,
        auto_pac_deps=(
            ("cosmokit", "vendor/cosmokit"),
            ("schemastery", "vendor/schemastery"),
            ("cordis", "vendor/cordis"),
            ("dsh_util_workspace_path", "packages/util/workspace-path"),
        ),
        forbidden_tokens=("use.rs", "extern \"C\""),
        driver_kind="probe",
        probe_rel="tools/dsh/probes/util-workspace-path.ts",
        type_probe_rel="tools/dsh/probes/util-workspace-path-types.ts",
        pnpm_filters=(
            "@deepseek-ai/cosmokit...",
            "@deepseek-ai/schemastery...",
            "@deepseek-ai/cordis...",
            "@deepseek-ai/dsh-util-workspace-path...",
        ),
        ts_use_rc_loader=True,
        ts_typeprobe_relaxed_any=True,
        ts_typeprobe_node_types=True,
        ts_typeprobe_exact_optional=False,
        ts_node_flags=("--experimental-transform-types",),
        expected_case_steps=(
            ("case_1_v01_session_and_absolute_addresses", (1, 2)),
            ("case_2_v02_parse_edge_and_reject", (1, 2)),
            ("case_3_v03_path_and_display_helpers", (1, 2)),
            ("case_4_v04_file_address_for_and_media_url", (1, 2)),
        ),
    ),
    "092": PlanSpec(
        plan_id="092",
        lock_key="092",
        map_rel="upstream/maps/packages/terminal/terminal/src/index.toml",
        target_module="index",
        target_rel="packages/terminal/terminal/src/index.at",
        test_rel="packages/terminal/terminal/tests/terminal.spec.at",
        upstream_filter="@deepseek-ai/dsh-terminal...",
        upstream_spec_rel="packages/terminal/terminal/tests/service.spec.ts",
        tsconfig_pkg_name="@deepseek-ai/dsh-terminal",
        tsconfig_expected_path="./packages/terminal/terminal/src",
        expected_vitest_count=24,
        expected_vitest_pending=0,
        expected_vitest_total_count=24,
        expected_auto_cases=4,
        auto_pac_deps=(
            ("cosmokit", "vendor/cosmokit"),
            ("schemastery", "vendor/schemastery"),
            ("cordis", "vendor/cordis"),
            ("dsh_error", "packages/util/error"),
            ("dsh_terminal", "packages/terminal/terminal"),
        ),
        forbidden_tokens=("use.rs", "extern \"C\""),
        driver_kind="probe",
        probe_rel="tools/dsh/probes/terminal.ts",
        type_probe_rel="tools/dsh/probes/terminal-types.ts",
        pnpm_filters=(
            "@deepseek-ai/cosmokit...",
            "@deepseek-ai/schemastery...",
            "@deepseek-ai/cordis...",
            "@deepseek-ai/dsh-brand...",
            "@deepseek-ai/dsh-error...",
            "@deepseek-ai/dsh-agent...",
            "@deepseek-ai/dsh-session...",
            "@deepseek-ai/dsh-session-projection...",
            "@deepseek-ai/dsh-agent-loop-testkit...",
            "@deepseek-ai/dsh-terminal...",
        ),
        ts_use_rc_loader=True,
        ts_typeprobe_relaxed_any=True,
        ts_typeprobe_node_types=True,
        ts_typeprobe_exact_optional=False,
        ts_node_flags=("--experimental-transform-types",),
        expected_case_steps=(
            ("case_1_v01_errors_and_session_id_brand", (1, 2)),
            ("case_2_v02_backend_registry_and_dispose", (1, 2)),
            ("case_3_v03_spawn_fence_and_send_lock", (1, 2)),
            ("case_4_v04_close_retry_and_dispose_cleanup", (1, 2)),
        ),
    ),
    "093": PlanSpec(
        plan_id="093",
        lock_key="093",
        map_rel="upstream/maps/packages/spill/spill/src/index.toml",
        target_module="index",
        target_rel="packages/spill/spill/src/index.at",
        test_rel="packages/spill/spill/tests/spill.spec.at",
        upstream_filter="@deepseek-ai/dsh-spill...",
        upstream_spec_rel="packages/spill/spill/tests/service.spec.ts",
        tsconfig_pkg_name="@deepseek-ai/dsh-spill",
        tsconfig_expected_path="./packages/spill/spill/src",
        expected_vitest_count=3,
        expected_vitest_pending=0,
        expected_vitest_total_count=3,
        expected_auto_cases=4,
        auto_pac_deps=(
            ("cosmokit", "vendor/cosmokit"),
            ("schemastery", "vendor/schemastery"),
            ("cordis", "vendor/cordis"),
            ("dsh_spill", "packages/spill/spill"),
        ),
        forbidden_tokens=("use.rs", "extern \"C\""),
        driver_kind="probe",
        probe_rel="tools/dsh/probes/spill.ts",
        type_probe_rel="tools/dsh/probes/spill-types.ts",
        pnpm_filters=(
            "@deepseek-ai/cosmokit...",
            "@deepseek-ai/schemastery...",
            "@deepseek-ai/cordis...",
            "@deepseek-ai/dsh-brand...",
            "@deepseek-ai/dsh-llm...",
            "@deepseek-ai/dsh-session...",
            "@deepseek-ai/dsh-spill...",
        ),
        ts_use_rc_loader=True,
        ts_typeprobe_relaxed_any=True,
        ts_typeprobe_node_types=True,
        ts_typeprobe_exact_optional=False,
        ts_node_flags=("--experimental-transform-types",),
        expected_case_steps=(
            ("case_1_v01_spill_locator_brand", (1, 2)),
            ("case_2_v02_register_and_save_text", (1, 2)),
            ("case_3_v03_reject_duplicate_service", (1, 2)),
            ("case_4_v04_dispose_releases_service", (1, 2)),
        ),
    ),
    "094": PlanSpec(
        plan_id="094",
        lock_key="094",
        map_rel="upstream/maps/packages/util/code-language/src/index.toml",
        target_module="index",
        target_rel="packages/util/code-language/src/index.at",
        test_rel="packages/util/code-language/tests/code_language.spec.at",
        upstream_filter="@deepseek-ai/dsh-util-code-language...",
        upstream_spec_rel="packages/util/code-language/tests/code-language.spec.ts",
        tsconfig_pkg_name="@deepseek-ai/dsh-util-code-language",
        tsconfig_expected_path="./packages/util/code-language/src",
        expected_vitest_count=73,
        expected_vitest_pending=0,
        expected_vitest_total_count=73,
        expected_auto_cases=4,
        auto_pac_deps=(
            ("cosmokit", "vendor/cosmokit"),
            ("dsh_util_code_language", "packages/util/code-language"),
        ),
        forbidden_tokens=("use.rs", "extern \"C\""),
        driver_kind="probe",
        probe_rel="tools/dsh/probes/util-code-language.ts",
        type_probe_rel="tools/dsh/probes/util-code-language-types.ts",
        pnpm_filters=(
            "@deepseek-ai/cordis...",
            "@deepseek-ai/dsh-util-code-language...",
        ),
        ts_use_rc_loader=True,
        ts_typeprobe_relaxed_any=True,
        ts_typeprobe_node_types=True,
        ts_typeprobe_exact_optional=False,
        ts_node_flags=("--experimental-transform-types",),
        expected_case_steps=(
            ("case_1_v01_extensions_list_and_order", (1, 2)),
            ("case_2_v02_language_for_path_matrix", (1, 2)),
            ("case_3_v03_read_lang_hint_overrides", (1, 2)),
            ("case_4_v04_table_invariants", (1, 2)),
        ),
    ),
    "095": PlanSpec(
        plan_id="095",
        lock_key="095",
        map_rel="upstream/maps/packages/core/tool-executor-native/src/index.toml",
        target_module="index",
        target_rel="packages/core/tool-executor-native/src/index.at",
        test_rel="packages/core/tool-executor-native/tests/tool_executor_native.spec.at",
        upstream_filter="@deepseek-ai/dsh-tool-executor-native...",
        upstream_spec_rel="",
        tsconfig_pkg_name="@deepseek-ai/dsh-tool-executor-native",
        tsconfig_expected_path="./packages/core/tool-executor-native/src",
        expected_vitest_count=0,
        expected_vitest_pending=0,
        expected_vitest_total_count=0,
        expected_auto_cases=4,
        auto_pac_deps=(
            ("cosmokit", "vendor/cosmokit"),
            ("schemastery", "vendor/schemastery"),
            ("cordis", "vendor/cordis"),
            ("dsh_brand", "packages/util/brand"),
            ("dsh_error", "packages/util/error"),
            ("dsh_timeout", "packages/util/timeout"),
            ("util_values", "packages/util/values"),
            ("util_crypto", "packages/util/crypto"),
            ("dsh_typert_protocol", "packages/typert/protocol"),
            ("dsh_llm", "packages/llm/llm"),
            ("dsh_scope", "packages/core/scope"),
            ("dsh_session", "packages/core/session"),
            ("dsh_session_projection", "packages/session/session-projection"),
            ("dsh_system_prompt", "packages/core/system-prompt"),
            ("dsh_agent", "packages/core/agent"),
            ("dsh_tools", "packages/core/tools"),
            ("dsh_tool_executor_native", "packages/core/tool-executor-native"),
        ),
        forbidden_tokens=("use.rs", "extern \"C\""),
        driver_kind="probe",
        probe_rel="tools/dsh/probes/tool-executor-native.ts",
        type_probe_rel="tools/dsh/probes/tool-executor-native-types.ts",
        pnpm_filters=(
            "@deepseek-ai/cosmokit...",
            "@deepseek-ai/schemastery...",
            "@deepseek-ai/cordis...",
            "@deepseek-ai/dsh-brand...",
            "@deepseek-ai/dsh-util-values...",
            "@deepseek-ai/dsh-scope...",
            "@deepseek-ai/dsh-typert-protocol...",
            "@deepseek-ai/dsh-llm...",
            "@deepseek-ai/dsh-session...",
            "@deepseek-ai/dsh-session-projection...",
            "@deepseek-ai/dsh-system-prompt...",
            "@deepseek-ai/dsh-agent...",
            "@deepseek-ai/dsh-tools...",
            "@deepseek-ai/dsh-tool-executor-native...",
        ),
        ts_use_rc_loader=True,
        ts_typeprobe_relaxed_any=True,
        ts_typeprobe_node_types=True,
        ts_typeprobe_exact_optional=False,
        ts_node_flags=("--experimental-transform-types",),
        expected_case_steps=(
            ("case_1_v01_plugin_metadata_and_apply", (1, 2)),
            ("case_2_v02_describe_projects_schemas_non_strict", (1, 2)),
            ("case_3_v03_execute_batch_default_and_custom_parallel", (1, 2)),
            ("case_4_v04_execute_batch_error_and_abort", (1, 2)),
        ),
    ),
    "096": PlanSpec(
        plan_id="096",
        lock_key="096",
        map_rel="upstream/maps/packages/interaction/permission-presets/src/index.toml",
        target_module="index",
        target_rel="packages/interaction/permission-presets/src/index.at",
        test_rel="packages/interaction/permission-presets/tests/permission_presets.spec.at",
        upstream_filter="@deepseek-ai/dsh-permission-presets...",
        upstream_spec_rel="packages/interaction/permission-presets/tests/permission-presets.spec.ts",
        extra_upstream_specs=(
            "packages/interaction/permission-presets/tests/initialization.spec.ts",
            "packages/interaction/permission-presets/tests/projection.spec.ts",
        ),
        tsconfig_pkg_name="@deepseek-ai/dsh-permission-presets",
        tsconfig_expected_path="./packages/interaction/permission-presets/src",
        expected_vitest_count=45,
        expected_vitest_pending=0,
        expected_vitest_total_count=45,
        expected_auto_cases=4,
        auto_pac_deps=(
            ("cosmokit", "vendor/cosmokit"),
            ("schemastery", "vendor/schemastery"),
            ("cordis", "vendor/cordis"),
            ("dsh_brand", "packages/util/brand"),
            ("dsh_error", "packages/util/error"),
            ("dsh_timeout", "packages/util/timeout"),
            ("util_values", "packages/util/values"),
            ("util_crypto", "packages/util/crypto"),
            ("dsh_typert_protocol", "packages/typert/protocol"),
            ("dsh_llm", "packages/llm/llm"),
            ("dsh_scope", "packages/core/scope"),
            ("dsh_session", "packages/core/session"),
            ("dsh_session_projection", "packages/session/session-projection"),
            ("dsh_system_prompt", "packages/core/system-prompt"),
            ("dsh_attachment", "packages/attachment/attachment"),
            ("dsh_sandbox", "packages/sandbox/sandbox"),
            ("dsh_sandbox_policy", "packages/sandbox/sandbox-policy"),
            ("dsh_user_approval", "packages/interaction/user-approval"),
            ("dsh_commands", "packages/interaction/commands"),
            ("dsh_permission_presets", "packages/interaction/permission-presets"),
        ),
        forbidden_tokens=("use.rs", "extern \"C\""),
        driver_kind="probe",
        probe_rel="tools/dsh/probes/permission-presets.ts",
        type_probe_rel="tools/dsh/probes/permission-presets-types.ts",
        pnpm_filters=(
            "@deepseek-ai/cosmokit...",
            "@deepseek-ai/schemastery...",
            "@deepseek-ai/cordis...",
            "@deepseek-ai/dsh-brand...",
            "@deepseek-ai/dsh-error...",
            "@deepseek-ai/dsh-util-values...",
            "@deepseek-ai/dsh-util-crypto...",
            "@deepseek-ai/dsh-typert-protocol...",
            "@deepseek-ai/dsh-llm...",
            "@deepseek-ai/dsh-scope...",
            "@deepseek-ai/dsh-session...",
            "@deepseek-ai/dsh-session-projection...",
            "@deepseek-ai/dsh-system-prompt...",
            "@deepseek-ai/dsh-agent...",
            "@deepseek-ai/dsh-agent-loop...",
            "@deepseek-ai/dsh-agent-loop-testkit...",
            "@deepseek-ai/dsh-settings...",
            "@deepseek-ai/dsh-shell...",
            "@deepseek-ai/dsh-attachment...",
            "@deepseek-ai/dsh-sandbox...",
            "@deepseek-ai/dsh-sandbox-policy...",
            "@deepseek-ai/dsh-user-approval...",
            "@deepseek-ai/dsh-commands...",
            "@deepseek-ai/dsh-permission-presets...",
        ),
        ts_use_rc_loader=True,
        ts_typeprobe_relaxed_any=True,
        ts_typeprobe_node_types=True,
        ts_typeprobe_exact_optional=False,
        ts_node_flags=("--experimental-transform-types",),
        expected_case_steps=(
            ("case_1_v01_catalog_names_and_options", (1, 2)),
            ("case_2_v02_derive_set_drift_and_auto", (1, 2)),
            ("case_3_v03_validation_guards_and_reserved_names", (1, 2)),
            ("case_4_v04_command_projection_and_listener_isolation", (1, 2)),
        ),
    ),
    "097": PlanSpec(
        plan_id="097",
        lock_key="097",
        map_rel="upstream/maps/packages/interaction/user-questions/src/index.toml",
        target_module="index",
        target_rel="packages/interaction/user-questions/src/index.at",
        test_rel="packages/interaction/user-questions/tests/user_questions.spec.at",
        upstream_filter="@deepseek-ai/dsh-user-questions...",
        upstream_spec_rel="packages/interaction/user-questions/tests/user-questions.spec.ts",
        extra_upstream_specs=(
            "packages/interaction/user-questions/tests/projection.spec.ts",
            "packages/interaction/user-questions/tests/timed-wait.spec.ts",
        ),
        tsconfig_pkg_name="@deepseek-ai/dsh-user-questions",
        tsconfig_expected_path="./packages/interaction/user-questions/src",
        expected_vitest_count=74,
        expected_vitest_pending=0,
        expected_vitest_total_count=74,
        expected_auto_cases=4,
        auto_pac_deps=(
            ("cosmokit", "vendor/cosmokit"),
            ("schemastery", "vendor/schemastery"),
            ("cordis", "vendor/cordis"),
            ("dsh_brand", "packages/util/brand"),
            ("dsh_error", "packages/util/error"),
            ("dsh_timeout", "packages/util/timeout"),
            ("util_values", "packages/util/values"),
            ("util_crypto", "packages/util/crypto"),
            ("dsh_typert_protocol", "packages/typert/protocol"),
            ("dsh_llm", "packages/llm/llm"),
            ("dsh_scope", "packages/core/scope"),
            ("dsh_session", "packages/core/session"),
            ("dsh_session_projection", "packages/session/session-projection"),
            ("dsh_user_questions", "packages/interaction/user-questions"),
        ),
        forbidden_tokens=("use.rs", "extern \"C\""),
        driver_kind="probe",
        probe_rel="tools/dsh/probes/user-questions.ts",
        type_probe_rel="tools/dsh/probes/user-questions-types.ts",
        pnpm_filters=(
            "@deepseek-ai/cosmokit...",
            "@deepseek-ai/schemastery...",
            "@deepseek-ai/cordis...",
            "@deepseek-ai/dsh-brand...",
            "@deepseek-ai/dsh-error...",
            "@deepseek-ai/dsh-timeout...",
            "@deepseek-ai/dsh-util-values...",
            "@deepseek-ai/dsh-util-crypto...",
            "@deepseek-ai/dsh-typert-protocol...",
            "@deepseek-ai/dsh-llm...",
            "@deepseek-ai/dsh-scope...",
            "@deepseek-ai/dsh-session...",
            "@deepseek-ai/dsh-session-projection...",
            "@deepseek-ai/dsh-agent...",
            "@deepseek-ai/dsh-agent-loop...",
            "@deepseek-ai/dsh-agent-loop-testkit...",
            "@deepseek-ai/dsh-session-persistence-jsonl...",
            "@deepseek-ai/dsh-tool-executor-ptc...",
            "@deepseek-ai/dsh-user-questions...",
        ),
        ts_use_rc_loader=True,
        ts_typeprobe_relaxed_any=True,
        ts_typeprobe_node_types=True,
        ts_typeprobe_exact_optional=False,
        ts_node_flags=("--experimental-transform-types",),
        expected_case_steps=(
            ("case_1_v01_ask_validation_and_provider_waterfall", (1, 2)),
            ("case_2_v02_intents_errors_and_restoration", (1, 2)),
            ("case_3_v03_projection_fold_and_ptc", (1, 2)),
            ("case_4_v04_timed_wait_and_answer_lifecycle", (1, 2)),
        ),
    ),
    "098": PlanSpec(
        plan_id="098",
        lock_key="098",
        map_rel="upstream/maps/packages/llm/token-meter/src/turn-usage.toml",
        target_module="turn_usage",
        target_rel="packages/llm/token-meter/src/turn_usage.at",
        test_rel="packages/llm/token-meter/tests/token_meter_core.spec.at",
        upstream_filter="@deepseek-ai/dsh-token-meter...",
        upstream_spec_rel="packages/llm/token-meter/tests/turn-usage.spec.ts",
        tsconfig_pkg_name="@deepseek-ai/dsh-token-meter",
        tsconfig_expected_path="./packages/llm/token-meter/src",
        expected_vitest_count=47,
        expected_vitest_pending=0,
        expected_vitest_total_count=47,
        expected_auto_cases=4,
        auto_pac_deps=(
            ("cosmokit", "vendor/cosmokit"),
            ("schemastery", "vendor/schemastery"),
            ("cordis", "vendor/cordis"),
            ("dsh_brand", "packages/util/brand"),
            ("dsh_error", "packages/util/error"),
            ("dsh_timeout", "packages/util/timeout"),
            ("util_values", "packages/util/values"),
            ("util_crypto", "packages/util/crypto"),
            ("dsh_typert_protocol", "packages/typert/protocol"),
            ("dsh_llm", "packages/llm/llm"),
            ("dsh_scope", "packages/core/scope"),
            ("dsh_session", "packages/core/session"),
            ("dsh_session_projection", "packages/session/session-projection"),
            ("dsh_token_meter", "packages/llm/token-meter"),
        ),
        forbidden_tokens=("use.rs", "extern \"C\""),
        driver_kind="probe",
        probe_rel="tools/dsh/probes/token-meter-core.ts",
        type_probe_rel="tools/dsh/probes/token-meter-core-types.ts",
        pnpm_filters=(
            "@deepseek-ai/cosmokit...",
            "@deepseek-ai/schemastery...",
            "@deepseek-ai/cordis...",
            "@deepseek-ai/dsh-util-values...",
            "@deepseek-ai/dsh-llm...",
            "@deepseek-ai/dsh-llm-retry...",
            "@deepseek-ai/dsh-session...",
            "@deepseek-ai/dsh-session-projection...",
            "@deepseek-ai/dsh-compaction...",
            "@deepseek-ai/dsh-compaction-image-offload...",
            "@deepseek-ai/dsh-token-meter...",
        ),
        ts_use_rc_loader=True,
        ts_typeprobe_relaxed_any=True,
        ts_typeprobe_node_types=True,
        ts_typeprobe_exact_optional=False,
        ts_node_flags=("--experimental-transform-types",),
        expected_case_steps=(
            ("case_1_v01_estimate_blocks_messages_and_tools", (1, 2)),
            ("case_2_v02_surface_fold_and_route_pricing", (1, 2)),
            ("case_3_v03_turn_usage_valid_and_retries", (1, 2)),
            ("case_4_v04_turn_usage_fail_closed_and_overflow", (1, 2)),
        ),
    ),
    "099": PlanSpec(
        plan_id="099",
        lock_key="099",
        map_rel="upstream/maps/packages/llm/token-meter/src/index.toml",
        target_module="index",
        target_rel="packages/llm/token-meter/src/index.at",
        test_rel="packages/llm/token-meter/tests/token_meter_index.spec.at",
        upstream_filter="@deepseek-ai/dsh-token-meter...",
        upstream_spec_rel="packages/llm/token-meter/tests/token-meter.spec.ts",
        extra_upstream_specs=(
            "packages/llm/token-meter/tests/route-pricing.spec.ts",
            "packages/llm/token-meter/tests/measurement-projection.spec.ts",
            "packages/llm/token-meter/tests/context-breakdown-projection.spec.ts",
            "packages/llm/token-meter/tests/token-usage-projection.spec.ts",
        ),
        tsconfig_pkg_name="@deepseek-ai/dsh-token-meter",
        tsconfig_expected_path="./packages/llm/token-meter/src",
        expected_vitest_count=90,
        expected_vitest_pending=0,
        expected_vitest_total_count=90,
        expected_auto_cases=4,
        auto_pac_deps=(
            ("cosmokit", "vendor/cosmokit"),
            ("schemastery", "vendor/schemastery"),
            ("cordis", "vendor/cordis"),
            ("dsh_brand", "packages/util/brand"),
            ("dsh_error", "packages/util/error"),
            ("dsh_timeout", "packages/util/timeout"),
            ("util_values", "packages/util/values"),
            ("util_crypto", "packages/util/crypto"),
            ("dsh_typert_protocol", "packages/typert/protocol"),
            ("dsh_llm", "packages/llm/llm"),
            ("dsh_scope", "packages/core/scope"),
            ("dsh_session", "packages/core/session"),
            ("dsh_session_projection", "packages/session/session-projection"),
            ("dsh_compaction_image_offload", "packages/compaction/compaction-image-offload"),
            ("dsh_token_meter", "packages/llm/token-meter"),
        ),
        forbidden_tokens=("use.rs", "extern \"C\""),
        driver_kind="probe",
        probe_rel="tools/dsh/probes/token-meter-index.ts",
        type_probe_rel="tools/dsh/probes/token-meter-index-types.ts",
        pnpm_filters=(
            "@deepseek-ai/cosmokit...",
            "@deepseek-ai/schemastery...",
            "@deepseek-ai/cordis...",
            "@deepseek-ai/dsh-util-values...",
            "@deepseek-ai/dsh-llm...",
            "@deepseek-ai/dsh-llm-retry...",
            "@deepseek-ai/dsh-session...",
            "@deepseek-ai/dsh-session-projection...",
            "@deepseek-ai/dsh-compaction...",
            "@deepseek-ai/dsh-compaction-image-offload...",
            "@deepseek-ai/dsh-token-meter...",
        ),
        ts_use_rc_loader=True,
        ts_typeprobe_relaxed_any=True,
        ts_typeprobe_node_types=True,
        ts_typeprobe_exact_optional=False,
        ts_node_flags=("--experimental-transform-types",),
        expected_case_steps=(
            ("case_1_v01_usage_and_pressure_projections", (1, 2)),
            ("case_2_v02_breakdown_and_measurement_projections", (1, 2)),
            ("case_3_v03_token_meter_measure_and_anchors", (1, 2)),
            ("case_4_v04_route_pricing_offload_and_errors", (1, 2)),
        ),
    ),
    "100": PlanSpec(
        plan_id="100",
        lock_key="100",
        map_rel="upstream/maps/packages/core/tool-executor-ptc/src/ts-types.toml",
        target_module="ts_types",
        target_rel="packages/core/tool-executor-ptc/src/ts_types.at",
        test_rel="packages/core/tool-executor-ptc/tests/tool_executor_ptc_core.spec.at",
        upstream_filter="@deepseek-ai/dsh-tool-executor-ptc...",
        upstream_spec_rel="packages/core/tool-executor-ptc/tests/ts-types.spec.ts",
        extra_upstream_specs=(
            "packages/core/tool-executor-ptc/tests/py-types.spec.ts",
        ),
        tsconfig_pkg_name="@deepseek-ai/dsh-tool-executor-ptc",
        tsconfig_expected_path="./packages/core/tool-executor-ptc/src",
        expected_vitest_count=66,
        expected_vitest_pending=0,
        expected_vitest_total_count=66,
        expected_auto_cases=4,
        auto_pac_deps=(
            ("cosmokit", "vendor/cosmokit"),
            ("schemastery", "vendor/schemastery"),
            ("cordis", "vendor/cordis"),
            ("dsh_brand", "packages/util/brand"),
            ("dsh_error", "packages/util/error"),
            ("dsh_timeout", "packages/util/timeout"),
            ("util_values", "packages/util/values"),
            ("util_crypto", "packages/util/crypto"),
            ("dsh_typert_protocol", "packages/typert/protocol"),
            ("dsh_llm", "packages/llm/llm"),
            ("dsh_scope", "packages/core/scope"),
            ("dsh_session", "packages/core/session"),
            ("dsh_tools", "packages/core/tools"),
            ("dsh_sandbox", "packages/sandbox/sandbox"),
            ("dsh_ptc_runtime", "packages/ptc-runtime/ptc-runtime"),
            ("dsh_tool_executor_ptc", "packages/core/tool-executor-ptc"),
        ),
        forbidden_tokens=("use.rs", "extern \"C\""),
        driver_kind="probe",
        probe_rel="tools/dsh/probes/tool-executor-ptc-core.ts",
        type_probe_rel="tools/dsh/probes/tool-executor-ptc-core-types.ts",
        pnpm_filters=(
            "@deepseek-ai/cosmokit...",
            "@deepseek-ai/schemastery...",
            "@deepseek-ai/cordis...",
            "@deepseek-ai/dsh-brand...",
            "@deepseek-ai/dsh-util-values...",
            "@deepseek-ai/dsh-llm...",
            "@deepseek-ai/dsh-scope...",
            "@deepseek-ai/dsh-session...",
            "@deepseek-ai/dsh-tools...",
            "@deepseek-ai/dsh-sandbox...",
            "@deepseek-ai/dsh-sandbox-policy...",
            "@deepseek-ai/dsh-ptc-runtime...",
            "@deepseek-ai/dsh-agent...",
            "@deepseek-ai/dsh-working-directory...",
            "@deepseek-ai/dsh-user-approval...",
            "@deepseek-ai/dsh-tool-executor-ptc...",
        ),
        ts_use_rc_loader=True,
        ts_typeprobe_relaxed_any=True,
        ts_typeprobe_node_types=True,
        ts_typeprobe_exact_optional=False,
        ts_node_flags=("--experimental-transform-types",),
        expected_case_steps=(
            ("case_1_v01_errors_and_config_schema", (1, 2)),
            ("case_2_v02_ts_types_schema_and_sdk", (1, 2)),
            ("case_3_v03_py_types_scalars_and_typeddict", (1, 2)),
            ("case_4_v04_py_types_unicode_and_escaping", (1, 2)),
        ),
    ),
    "101": PlanSpec(
        plan_id="101",
        lock_key="101",
        map_rel="upstream/maps/packages/core/tool-executor-ptc/src/index.toml",
        target_module="index",
        target_rel="packages/core/tool-executor-ptc/src/index.at",
        test_rel="packages/core/tool-executor-ptc/tests/tool_executor_ptc.spec.at",
        upstream_filter="@deepseek-ai/dsh-tool-executor-ptc...",
        upstream_spec_rel="packages/core/tool-executor-ptc/tests/ptc-calls.spec.ts",
        extra_upstream_specs=(
            "packages/core/tool-executor-ptc/tests/ptc.spec.ts",
        ),
        tsconfig_pkg_name="@deepseek-ai/dsh-tool-executor-ptc",
        tsconfig_expected_path="./packages/core/tool-executor-ptc/src",
        expected_vitest_count=179,
        expected_vitest_pending=0,
        expected_vitest_total_count=179,
        expected_auto_cases=4,
        auto_pac_deps=(
            ("cosmokit", "vendor/cosmokit"),
            ("schemastery", "vendor/schemastery"),
            ("cordis", "vendor/cordis"),
            ("dsh_brand", "packages/util/brand"),
            ("dsh_error", "packages/util/error"),
            ("dsh_timeout", "packages/util/timeout"),
            ("util_values", "packages/util/values"),
            ("util_crypto", "packages/util/crypto"),
            ("dsh_typert_protocol", "packages/typert/protocol"),
            ("dsh_llm", "packages/llm/llm"),
            ("dsh_scope", "packages/core/scope"),
            ("dsh_session", "packages/core/session"),
            ("dsh_session_projection", "packages/session/session-projection"),
            ("dsh_system_prompt", "packages/core/system-prompt"),
            ("dsh_tools", "packages/core/tools"),
            ("dsh_sandbox", "packages/sandbox/sandbox"),
            ("dsh_sandbox_policy", "packages/sandbox/sandbox-policy"),
            ("dsh_ptc_runtime", "packages/ptc-runtime/ptc-runtime"),
            ("dsh_tool_executor_ptc", "packages/core/tool-executor-ptc"),
        ),
        forbidden_tokens=("use.rs", "extern \"C\""),
        driver_kind="probe",
        probe_rel="tools/dsh/probes/tool-executor-ptc.ts",
        type_probe_rel="tools/dsh/probes/tool-executor-ptc-types.ts",
        pnpm_filters=(
            "@deepseek-ai/cosmokit...",
            "@deepseek-ai/schemastery...",
            "@deepseek-ai/cordis...",
            "@deepseek-ai/dsh-brand...",
            "@deepseek-ai/dsh-util-values...",
            "@deepseek-ai/dsh-llm...",
            "@deepseek-ai/dsh-scope...",
            "@deepseek-ai/dsh-session...",
            "@deepseek-ai/dsh-session-projection...",
            "@deepseek-ai/dsh-system-prompt...",
            "@deepseek-ai/dsh-tools...",
            "@deepseek-ai/dsh-sandbox...",
            "@deepseek-ai/dsh-sandbox-policy...",
            "@deepseek-ai/dsh-ptc-runtime...",
            "@deepseek-ai/dsh-agent...",
            "@deepseek-ai/dsh-working-directory...",
            "@deepseek-ai/dsh-user-approval...",
            "@deepseek-ai/dsh-tool-executor-ptc...",
        ),
        ts_use_rc_loader=True,
        ts_typeprobe_relaxed_any=True,
        ts_typeprobe_node_types=True,
        ts_typeprobe_exact_optional=False,
        ts_node_flags=("--experimental-transform-types",),
        expected_case_steps=(
            ("case_1_v01_ptc_calls_lifecycle", (1, 2)),
            ("case_2_v02_executor_sections_schema_and_direct_reject", (1, 2)),
            ("case_3_v03_run_code_bridge_scheduler_and_limit", (1, 2)),
            ("case_4_v04_escalation_abort_and_reset", (1, 2)),
        ),
    ),
    "102": PlanSpec(
        plan_id="102",
        lock_key="102",
        map_rel="upstream/maps/packages/preset/agent-preset-registry/src/composition-inventory.toml",
        target_module="composition_inventory",
        target_rel="packages/preset/agent-preset-registry/src/composition_inventory.at",
        test_rel="packages/preset/agent-preset-registry/tests/agent_preset_registry_core.spec.at",
        upstream_filter="@deepseek-ai/dsh-agent-preset-registry...",
        upstream_spec_rel="packages/preset/agent-preset-registry/tests/composition-inventory.spec.ts",
        extra_upstream_specs=(
            "packages/preset/agent-preset-registry/tests/display.spec.ts",
            "packages/preset/agent-preset-registry/tests/session.spec.ts",
        ),
        tsconfig_pkg_name="@deepseek-ai/dsh-agent-preset-registry",
        tsconfig_expected_path="./packages/preset/agent-preset-registry/src",
        expected_vitest_count=6,
        expected_vitest_pending=0,
        expected_vitest_total_count=6,
        expected_auto_cases=4,
        auto_pac_deps=(
            ("cosmokit", "vendor/cosmokit"),
            ("schemastery", "vendor/schemastery"),
            ("cordis", "vendor/cordis"),
            ("loader", "vendor/loader"),
            ("dsh_brand", "packages/util/brand"),
            ("dsh_error", "packages/util/error"),
            ("dsh_timeout", "packages/util/timeout"),
            ("util_values", "packages/util/values"),
            ("util_crypto", "packages/util/crypto"),
            ("dsh_typert_protocol", "packages/typert/protocol"),
            ("dsh_llm", "packages/llm/llm"),
            ("dsh_scope", "packages/core/scope"),
            ("dsh_session", "packages/core/session"),
            ("dsh_agent_preset_registry", "packages/preset/agent-preset-registry"),
        ),
        forbidden_tokens=("use.rs", "extern \"C\""),
        driver_kind="probe",
        probe_rel="tools/dsh/probes/agent-preset-registry-core.ts",
        type_probe_rel="tools/dsh/probes/agent-preset-registry-core-types.ts",
        pnpm_filters=(
            "@deepseek-ai/cosmokit...",
            "@deepseek-ai/schemastery...",
            "@deepseek-ai/cordis...",
            "@deepseek-ai/cordis-plugin-loader...",
            "@deepseek-ai/dsh-session...",
            "@deepseek-ai/dsh-session-projection...",
            "@deepseek-ai/dsh-agent-preset-registry...",
        ),
        ts_use_rc_loader=True,
        ts_typeprobe_relaxed_any=True,
        ts_typeprobe_node_types=True,
        ts_typeprobe_exact_optional=False,
        ts_node_flags=("--experimental-transform-types",),
        expected_case_steps=(
            ("case_1_v01_entry_list_validation", (1, 2)),
            ("case_2_v02_display_resolution", (1, 2)),
            ("case_3_v03_session_projection", (1, 2)),
            ("case_4_v04_composition_inventory", (1, 2)),
        ),
    ),
    "103": PlanSpec(
        plan_id="103",
        lock_key="103",
        map_rel="upstream/maps/packages/preset/agent-preset-registry/src/index.toml",
        target_module="index",
        target_rel="packages/preset/agent-preset-registry/src/index.at",
        test_rel="packages/preset/agent-preset-registry/tests/agent_preset_registry.spec.at",
        upstream_filter="@deepseek-ai/dsh-agent-preset-registry...",
        upstream_spec_rel="packages/preset/agent-preset-registry/tests/registry.spec.ts",
        extra_upstream_specs=(
            "packages/preset/agent-preset-registry/tests/mount.spec.ts",
            "packages/preset/agent-preset-registry/tests/tool-executors.spec.ts",
        ),
        tsconfig_pkg_name="@deepseek-ai/dsh-agent-preset-registry",
        tsconfig_expected_path="./packages/preset/agent-preset-registry/src",
        expected_vitest_count=44,
        expected_vitest_pending=0,
        expected_vitest_total_count=44,
        expected_auto_cases=4,
        auto_rt_budget=33_554_432,
        auto_pac_deps=(
            ("cosmokit", "vendor/cosmokit"),
            ("schemastery", "vendor/schemastery"),
            ("cordis", "vendor/cordis"),
            ("loader", "vendor/loader"),
            ("include", "vendor/include"),
            ("group", "vendor/group"),
            ("atomic_write", "packages/util/atomic-write"),
            ("native_command", "packages/util/native-command"),
            ("home_paths", "packages/util/home-paths"),
            ("package_manifest", "packages/util/package-manifest"),
            ("official_bundles", "packages/util/official-bundles"),
            ("launch_environment", "packages/util/launch-environment"),
            ("app_boot", "packages/boot/app-boot"),
            ("dsh_scope", "packages/core/scope"),
            ("dsh_brand", "packages/util/brand"),
            ("dsh_typert_protocol", "packages/typert/protocol"),
            ("util_values", "packages/util/values"),
            ("dsh_error", "packages/util/error"),
            ("dsh_timeout", "packages/util/timeout"),
            ("util_crypto", "packages/util/crypto"),
            ("dsh_llm", "packages/llm/llm"),
            ("dsh_session", "packages/core/session"),
            ("dsh_session_projection", "packages/session/session-projection"),
            ("dsh_agent", "packages/core/agent"),
            ("dsh_agent_preset_registry", "packages/preset/agent-preset-registry"),
        ),
        forbidden_tokens=("use.rs", "extern \"C\""),
        driver_kind="probe",
        probe_rel="tools/dsh/probes/agent-preset-registry.ts",
        type_probe_rel="tools/dsh/probes/agent-preset-registry-types.ts",
        pnpm_filters=(
            "@deepseek-ai/cosmokit...",
            "@deepseek-ai/schemastery...",
            "@deepseek-ai/cordis...",
            "@deepseek-ai/cordis-plugin-loader...",
            "@deepseek-ai/cordis-plugin-group...",
            "@deepseek-ai/cordis-plugin-include...",
            "@deepseek-ai/dsh-app-boot...",
            "@deepseek-ai/dsh-scope...",
            "@deepseek-ai/dsh-typert-protocol...",
            "@deepseek-ai/dsh-session...",
            "@deepseek-ai/dsh-session-projection...",
            "@deepseek-ai/dsh-agent...",
            "@deepseek-ai/dsh-agent-preset-registry...",
        ),
        ts_use_rc_loader=True,
        ts_typeprobe_relaxed_any=True,
        ts_typeprobe_node_types=True,
        ts_typeprobe_exact_optional=False,
        ts_node_flags=("--experimental-transform-types",),
        expected_case_steps=(
            ("case_1_v01_mount_audit_and_leaked_services", (1, 2)),
            ("case_2_v02_register_roster_and_read_document", (1, 2)),
            ("case_3_v03_retain_rebind_compose_from_and_acquire_scope", (1, 2)),
            ("case_4_v04_select_serialization_and_turn_lock", (1, 2)),
        ),
    ),
    "104": PlanSpec(
        plan_id="104",
        lock_key="104",
        map_rel="upstream/maps/packages/util/lazy-require/src/index.toml",
        target_module="index",
        target_rel="packages/util/lazy-require/src/index.at",
        test_rel="packages/util/lazy-require/tests/lazy_require.spec.at",
        upstream_filter="@deepseek-ai/dsh-lazy-require...",
        upstream_spec_rel="packages/util/lazy-require/tests/index.spec.ts",
        tsconfig_pkg_name="@deepseek-ai/dsh-lazy-require",
        tsconfig_expected_path="./packages/util/lazy-require/src",
        expected_vitest_count=2,
        expected_vitest_pending=0,
        expected_vitest_total_count=2,
        expected_auto_cases=4,
        auto_pac_deps=(
            ("cosmokit", "vendor/cosmokit"),
            ("schemastery", "vendor/schemastery"),
            ("cordis", "vendor/cordis"),
            ("dsh_lazy_require", "packages/util/lazy-require"),
        ),
        forbidden_tokens=("use.rs", "extern \"C\""),
        driver_kind="probe",
        probe_rel="tools/dsh/probes/lazy-require.ts",
        type_probe_rel="tools/dsh/probes/lazy-require-types.ts",
        pnpm_filters=(
            "@deepseek-ai/cosmokit...",
            "@deepseek-ai/cordis...",
            "@deepseek-ai/dsh-lazy-require...",
        ),
        ts_use_rc_loader=True,
        ts_typeprobe_relaxed_any=True,
        ts_typeprobe_node_types=True,
        ts_typeprobe_exact_optional=False,
        ts_node_flags=("--experimental-transform-types",),
        expected_case_steps=(
            ("case_1_v01_lazy_init_and_cache_success", (1, 2)),
            ("case_2_v02_failed_load_not_cached", (1, 2)),
            ("case_3_v03_retry_succeeds_after_failure", (1, 2)),
            ("case_4_v04_falsy_value_cached_and_url_object", (1, 2)),
        ),
    ),
    "105": PlanSpec(
        plan_id="105",
        lock_key="105",
        map_rel="upstream/maps/packages/identity/anonymous-user-id/src/index.toml",
        target_module="index",
        target_rel="packages/identity/anonymous-user-id/src/index.at",
        test_rel="packages/identity/anonymous-user-id/tests/anonymous_user_id.spec.at",
        upstream_filter="@deepseek-ai/dsh-anonymous-user-id...",
        upstream_spec_rel="packages/identity/anonymous-user-id/tests/anonymous-user-id.spec.ts",
        tsconfig_pkg_name="@deepseek-ai/dsh-anonymous-user-id",
        tsconfig_expected_path="./packages/identity/anonymous-user-id/src",
        expected_vitest_count=9,
        expected_vitest_pending=0,
        expected_vitest_total_count=9,
        expected_auto_cases=4,
        auto_pac_deps=(
            ("cosmokit", "vendor/cosmokit"),
            ("schemastery", "vendor/schemastery"),
            ("cordis", "vendor/cordis"),
            ("brand", "packages/util/brand"),
            ("home_paths", "packages/util/home-paths"),
            ("util_crypto", "packages/util/crypto"),
            ("dsh_anonymous_user_id", "packages/identity/anonymous-user-id"),
        ),
        forbidden_tokens=("use.rs", "extern \"C\"", "prop_own_value"),
        driver_kind="probe",
        probe_rel="tools/dsh/probes/anonymous-user-id.ts",
        type_probe_rel="tools/dsh/probes/anonymous-user-id-types.ts",
        pnpm_filters=(
            "@deepseek-ai/cosmokit...",
            "@deepseek-ai/cordis...",
            "@deepseek-ai/dsh-brand...",
            "@deepseek-ai/dsh-home-paths...",
            "@deepseek-ai/dsh-anonymous-user-id...",
        ),
        ts_use_rc_loader=True,
        ts_typeprobe_relaxed_any=True,
        ts_typeprobe_node_types=True,
        ts_typeprobe_exact_optional=False,
        ts_node_flags=("--experimental-transform-types",),
        expected_case_steps=(
            ("case_1_v01_create_persist_and_nested_dir", (1, 2)),
            ("case_2_v02_read_existing_and_corrupt_overwrite", (1, 2)),
            ("case_3_v03_concurrent_winner_and_blocked_home", (1, 2)),
            ("case_4_v04_memoize_and_default_env", (1, 2)),
        ),
    ),
    "106": PlanSpec(
        plan_id="106",
        lock_key="106",
        map_rel="upstream/maps/packages/core/agent-tool-presentation/src/index.toml",
        target_module="index",
        target_rel="packages/core/agent-tool-presentation/src/index.at",
        test_rel="packages/core/agent-tool-presentation/tests/agent_tool_presentation.spec.at",
        upstream_filter="@deepseek-ai/dsh-agent-tool-presentation...",
        upstream_spec_rel="packages/core/agent-tool-presentation/tests/agent-tool-presentation.spec.ts",
        tsconfig_pkg_name="@deepseek-ai/dsh-agent-tool-presentation",
        tsconfig_expected_path="./packages/core/agent-tool-presentation/src",
        expected_vitest_count=7,
        expected_vitest_pending=0,
        expected_vitest_total_count=7,
        expected_auto_cases=4,
        auto_pac_deps=(
            ("cosmokit", "vendor/cosmokit"),
            ("schemastery", "vendor/schemastery"),
            ("cordis", "vendor/cordis"),
            ("dsh_brand", "packages/util/brand"),
            ("dsh_error", "packages/util/error"),
            ("dsh_timeout", "packages/util/timeout"),
            ("util_values", "packages/util/values"),
            ("util_crypto", "packages/util/crypto"),
            ("dsh_typert_protocol", "packages/typert/protocol"),
            ("dsh_llm", "packages/llm/llm"),
            ("dsh_scope", "packages/core/scope"),
            ("dsh_session", "packages/core/session"),
            ("dsh_system_prompt", "packages/core/system-prompt"),
            ("dsh_tools", "packages/core/tools"),
            ("dsh_tool_executor_native", "packages/core/tool-executor-native"),
            ("dsh_sandbox", "packages/sandbox/sandbox"),
            ("dsh_ptc_runtime", "packages/ptc-runtime/ptc-runtime"),
            ("dsh_tool_executor_ptc", "packages/core/tool-executor-ptc"),
            ("dsh_agent_tool_presentation", "packages/core/agent-tool-presentation"),
        ),
        forbidden_tokens=("use.rs", "extern \"C\"", "prop_own_value"),
        driver_kind="probe",
        probe_rel="tools/dsh/probes/agent-tool-presentation.ts",
        type_probe_rel="tools/dsh/probes/agent-tool-presentation-types.ts",
        pnpm_filters=(
            "@deepseek-ai/cosmokit...",
            "@deepseek-ai/schemastery...",
            "@deepseek-ai/cordis...",
            "@deepseek-ai/dsh-scope...",
            "@deepseek-ai/dsh-session...",
            "@deepseek-ai/dsh-system-prompt...",
            "@deepseek-ai/dsh-ptc-runtime...",
            "@deepseek-ai/dsh-tools...",
            "@deepseek-ai/dsh-tool-executor-native...",
            "@deepseek-ai/dsh-tool-executor-ptc...",
            "@deepseek-ai/dsh-agent-tool-presentation...",
        ),
        ts_use_rc_loader=True,
        ts_typeprobe_relaxed_any=True,
        ts_typeprobe_node_types=True,
        ts_typeprobe_exact_optional=False,
        ts_node_flags=("--experimental-transform-types",),
        expected_case_steps=(
            ("case_1_v01_config_and_metadata", (1, 2)),
            ("case_2_v02_scoped_isolation_ptc_and_native", (1, 2)),
            ("case_3_v03_dispose_unloads_selected_scope", (1, 2)),
            ("case_4_v04_waits_for_runtime_and_activates", (1, 2)),
        ),
    ),
    "107": PlanSpec(
        plan_id="107",
        lock_key="107",
        map_rel="upstream/maps/vendor/hmr/src/index.toml",
        target_module="index",
        target_rel="vendor/hmr/src/index.at",
        test_rel="vendor/hmr/tests/hmr.spec.at",
        upstream_filter="@deepseek-ai/cordis-plugin-hmr...",
        upstream_spec_rel="scripts/cordis-vendor-hmr-include.spec.ts",
        tsconfig_pkg_name="@deepseek-ai/cordis-plugin-hmr",
        tsconfig_expected_path="./vendor/hmr/src",
        expected_vitest_count=1,
        expected_vitest_pending=0,
        expected_vitest_total_count=1,
        expected_auto_cases=4,
        auto_pac_deps=(
            ("cosmokit", "vendor/cosmokit"),
            ("schemastery", "vendor/schemastery"),
            ("cordis", "vendor/cordis"),
            ("loader", "vendor/loader"),
            ("timer", "vendor/timer"),
            ("include", "vendor/include"),
            ("hmr", "vendor/hmr"),
        ),
        forbidden_tokens=("use.rs", "extern \"C\"", "prop_own_value"),
        driver_kind="probe",
        probe_rel="tools/dsh/probes/hmr.ts",
        type_probe_rel="tools/dsh/probes/hmr-types.ts",
        upstream_license_rel="vendor/hmr/LICENSE",
        pnpm_filters=(
            "@deepseek-ai/cosmokit...",
            "@deepseek-ai/schemastery...",
            "@deepseek-ai/cordis...",
            "@deepseek-ai/cordis-plugin-loader...",
            "@deepseek-ai/cordis-plugin-timer...",
            "@deepseek-ai/cordis-plugin-include...",
            "@deepseek-ai/cordis-plugin-hmr...",
        ),
        ts_use_rc_loader=True,
        ts_typeprobe_relaxed_any=True,
        ts_typeprobe_node_types=True,
        ts_typeprobe_exact_optional=False,
        ts_node_flags=("--experimental-transform-types",),
        expected_case_steps=(
            ("case_1_v01_config_error_and_ctor_guard", (1, 2)),
            ("case_2_v02_include_refresh_reject_change_and_external", (1, 2)),
            ("case_3_v03_analyze_and_partial_reload_success", (1, 2)),
            ("case_4_v04_import_failure_and_reload_rollback", (1, 2)),
        ),
    ),
    "108": PlanSpec(
        plan_id="108",
        lock_key="108",
        map_rel="upstream/maps/packages/typert/registry/src/index.toml",
        target_module="index",
        target_rel="packages/typert/registry/src/index.at",
        test_rel="packages/typert/registry/tests/typert_registry.spec.at",
        upstream_filter="@deepseek-ai/dsh-typert-registry...",
        upstream_spec_rel="packages/typert/registry/tests/typert.spec.ts",
        tsconfig_pkg_name="@deepseek-ai/dsh-typert-registry",
        tsconfig_expected_path="./packages/typert/registry/src/index.ts",
        expected_vitest_count=29,
        expected_vitest_pending=0,
        expected_vitest_total_count=29,
        expected_auto_cases=4,
        auto_pac_deps=(
            ("cosmokit", "vendor/cosmokit"),
            ("schemastery", "vendor/schemastery"),
            ("cordis", "vendor/cordis"),
            ("dsh_brand", "packages/util/brand"),
            ("dsh_typert_protocol", "packages/typert/protocol"),
            ("dsh_typert_registry", "packages/typert/registry"),
        ),
        forbidden_tokens=("use.rs", "extern \"C\"", "prop_own_value"),
        driver_kind="probe",
        probe_rel="tools/dsh/probes/typert-registry.ts",
        type_probe_rel="tools/dsh/probes/typert-registry-types.ts",
        pnpm_filters=(
            "@deepseek-ai/cosmokit...",
            "@deepseek-ai/cordis...",
            "@deepseek-ai/dsh-typert-protocol...",
            "@deepseek-ai/dsh-typert-registry...",
        ),
        ts_use_rc_loader=True,
        ts_typeprobe_relaxed_any=True,
        ts_typeprobe_node_types=True,
        ts_typeprobe_exact_optional=False,
        ts_node_flags=("--experimental-transform-types",),
        expected_case_steps=(
            ("case_1_v01_schemas_packages_and_json_schema", (1, 2)),
            ("case_2_v02_local_and_remote_invocations", (1, 2)),
            ("case_3_v03_lookup_and_context_providers", (1, 2)),
            ("case_4_v04_resource_registry_and_client_entry", (1, 2)),
        ),
    ),
    "109": PlanSpec(
        plan_id="109",
        lock_key="109",
        map_rel="upstream/maps/packages/boot/hmr/src/watch-config.toml",
        target_module="watch_config",
        target_rel="packages/boot/hmr/src/watch_config.at",
        test_rel="packages/boot/hmr/tests/dsh_hmr_helpers.spec.at",
        upstream_filter="@deepseek-ai/dsh-hmr...",
        upstream_spec_rel="packages/boot/hmr/tests/watch-config.spec.ts",
        extra_upstream_specs=(
            "packages/boot/hmr/tests/error.spec.ts",
            "packages/boot/hmr/tests/module-files.spec.ts",
            "packages/boot/hmr/tests/package-manifest.spec.ts",
        ),
        tsconfig_pkg_name="@deepseek-ai/dsh-hmr",
        tsconfig_expected_path="./packages/boot/hmr/src",
        vitest_exclude_names=(
            ("continues to the enclosing scope after the manifest is deleted",)
            if sys.platform == "win32"
            else ()
        ),
        expected_vitest_count=68 if sys.platform == "win32" else 69,
        expected_vitest_pending=1 if sys.platform == "win32" else 0,
        expected_vitest_total_count=69,
        expected_auto_cases=4,
        auto_pac_deps=(
            ("cosmokit", "vendor/cosmokit"),
            ("schemastery", "vendor/schemastery"),
            ("cordis", "vendor/cordis"),
            ("loader", "vendor/loader"),
            ("timer", "vendor/timer"),
            ("include", "vendor/include"),
            ("group", "vendor/group"),
            ("atomic_write", "packages/util/atomic-write"),
            ("native_command", "packages/util/native-command"),
            ("home_paths", "packages/util/home-paths"),
            ("package_manifest", "packages/util/package-manifest"),
            ("official_bundles", "packages/util/official-bundles"),
            ("launch_environment", "packages/util/launch-environment"),
            ("app_boot", "packages/boot/app-boot"),
            ("cmdline", "packages/boot/cmdline"),
            ("dsh_hmr", "packages/boot/hmr"),
        ),
        forbidden_tokens=("use.rs", "extern \"C\"", "prop_own_value"),
        driver_kind="probe",
        probe_rel="tools/dsh/probes/dsh-hmr-helpers.ts",
        type_probe_rel="tools/dsh/probes/dsh-hmr-helpers-types.ts",
        pnpm_filters=(
            "@deepseek-ai/cosmokit...",
            "@deepseek-ai/schemastery...",
            "@deepseek-ai/cordis...",
            "@deepseek-ai/cordis-plugin-loader...",
            "@deepseek-ai/cordis-plugin-timer...",
            "@deepseek-ai/cordis-plugin-include...",
            "@deepseek-ai/dsh-atomic-write...",
            "@deepseek-ai/dsh-hmr...",
        ),
        ts_use_rc_loader=True,
        ts_typeprobe_relaxed_any=True,
        ts_typeprobe_node_types=True,
        ts_typeprobe_exact_optional=False,
        ts_node_flags=("--experimental-transform-types",),
        expected_case_steps=(
            ("case_1_v01_error_strict_guard_and_frames", (1, 2)),
            ("case_2_v02_module_files_clock_compare_observe", (1, 2)),
            ("case_3_v03_package_manifest_parse_and_scope", (1, 2)),
            ("case_4_v04_watch_config_lifecycle_and_errors", (1, 2)),
        ),
    ),
    "110": PlanSpec(
        plan_id="110",
        lock_key="110",
        map_rel="upstream/maps/packages/boot/hmr/src/index.toml",
        target_module="index",
        target_rel="packages/boot/hmr/src/index.at",
        test_rel="packages/boot/hmr/tests/dsh_hmr.spec.at",
        upstream_filter="@deepseek-ai/dsh-hmr...",
        upstream_spec_rel="packages/boot/hmr/tests/coordination.spec.ts",
        extra_upstream_specs=(
            "packages/boot/hmr/tests/modules.spec.ts",
            "packages/boot/hmr/tests/package-manifest-dispatch.spec.ts",
            "packages/boot/hmr/tests/package-reload.spec.ts",
            "packages/boot/hmr/tests/profile.spec.ts",
            "packages/boot/hmr/tests/reconciliation.spec.ts",
        ),
        tsconfig_pkg_name="@deepseek-ai/dsh-hmr",
        tsconfig_expected_path="./packages/boot/hmr/src",
        vitest_exclude_names=(
            ("finds the host module graph through a process entry given as a link path",)
            if sys.platform == "win32"
            else ()
        ),
        expected_vitest_count=167 if sys.platform == "win32" else 168,
        expected_vitest_pending=1 if sys.platform == "win32" else 0,
        expected_vitest_total_count=168,
        expected_auto_cases=4,
        auto_pac_deps=(
            ("cosmokit", "vendor/cosmokit"),
            ("schemastery", "vendor/schemastery"),
            ("cordis", "vendor/cordis"),
            ("loader", "vendor/loader"),
            ("timer", "vendor/timer"),
            ("include", "vendor/include"),
            ("group", "vendor/group"),
            ("atomic_write", "packages/util/atomic-write"),
            ("native_command", "packages/util/native-command"),
            ("home_paths", "packages/util/home-paths"),
            ("package_manifest", "packages/util/package-manifest"),
            ("official_bundles", "packages/util/official-bundles"),
            ("launch_environment", "packages/util/launch-environment"),
            ("app_boot", "packages/boot/app-boot"),
            ("cmdline", "packages/boot/cmdline"),
            ("dsh_hmr", "packages/boot/hmr"),
        ),
        forbidden_tokens=("use.rs", "extern \"C\"", "prop_own_value"),
        driver_kind="probe",
        probe_rel="tools/dsh/probes/dsh-hmr.ts",
        type_probe_rel="tools/dsh/probes/dsh-hmr-types.ts",
        pnpm_filters=(
            "@deepseek-ai/cosmokit...",
            "@deepseek-ai/schemastery...",
            "@deepseek-ai/cordis...",
            "@deepseek-ai/cordis-plugin-loader...",
            "@deepseek-ai/cordis-plugin-timer...",
            "@deepseek-ai/cordis-plugin-include...",
            "@deepseek-ai/dsh-atomic-write...",
            "@deepseek-ai/dsh-cmdline...",
            "@deepseek-ai/dsh-app-boot...",
            "@deepseek-ai/dsh-hmr...",
        ),
        ts_use_rc_loader=True,
        ts_typeprobe_relaxed_any=True,
        ts_typeprobe_node_types=True,
        ts_typeprobe_exact_optional=False,
        ts_node_flags=("--experimental-transform-types",),
        expected_case_steps=(
            ("case_1_v01_config_and_exclusive_queue", (1, 2)),
            ("case_2_v02_watch_config_and_change_dispatch", (1, 2)),
            ("case_3_v03_partial_reload_and_rollback", (1, 2)),
            ("case_4_v04_profile_reconciliation_and_pending", (1, 2)),
        ),
    ),
    "111": PlanSpec(
        plan_id="111",
        lock_key="111",
        map_rel="upstream/maps/packages/subprocess/win32-process/src/ffi.toml",
        target_module="ffi",
        target_rel="packages/subprocess/win32-process/src/ffi.at",
        test_rel="packages/subprocess/win32-process/tests/win32_process_abi.spec.at",
        upstream_filter="@deepseek-ai/dsh-win32-process...",
        upstream_spec_rel="packages/subprocess/win32-process/tests/ffi.spec.ts",
        tsconfig_pkg_name="@deepseek-ai/dsh-win32-process",
        tsconfig_expected_path="./packages/subprocess/win32-process/src",
        expected_vitest_count=4,
        expected_vitest_pending=0,
        expected_vitest_total_count=4,
        expected_auto_cases=4,
        auto_pac_deps=(
            ("cosmokit", "vendor/cosmokit"),
            ("schemastery", "vendor/schemastery"),
            ("cordis", "vendor/cordis"),
            ("dsh_error", "packages/util/error"),
            ("dsh_lazy_require", "packages/util/lazy-require"),
            ("dsh_win32_process", "packages/subprocess/win32-process"),
        ),
        forbidden_tokens=("use.rs", "extern \"C\"", "prop_own_value"),
        driver_kind="probe",
        probe_rel="tools/dsh/probes/win32-process-abi.ts",
        type_probe_rel="tools/dsh/probes/win32-process-abi-types.ts",
        pnpm_filters=(
            "@deepseek-ai/cosmokit...",
            "@deepseek-ai/cordis...",
            "@deepseek-ai/dsh-error...",
            "@deepseek-ai/dsh-lazy-require...",
            "@deepseek-ai/dsh-win32-process...",
        ),
        ts_use_rc_loader=True,
        ts_typeprobe_relaxed_any=True,
        ts_typeprobe_node_types=True,
        ts_typeprobe_exact_optional=False,
        ts_node_flags=("--experimental-transform-types",),
        expected_case_steps=(
            ("case_1_v01_abi_constants_and_struct_sizes", (1, 2)),
            ("case_2_v02_errors_and_format_message", (1, 2)),
            ("case_3_v03_ptr_slots_uint32_and_structs", (1, 2)),
            ("case_4_v04_control_stdio_and_extend_bindings", (1, 2)),
        ),
    ),
    "112": PlanSpec(
        plan_id="112",
        lock_key="112",
        map_rel="upstream/maps/packages/subprocess/win32-process/src/index.toml",
        target_module="index",
        target_rel="packages/subprocess/win32-process/src/index.at",
        test_rel="packages/subprocess/win32-process/tests/win32_process.spec.at",
        upstream_filter="@deepseek-ai/dsh-win32-process...",
        upstream_spec_rel="packages/subprocess/win32-process/tests/ordinary-process.spec.ts",
        extra_upstream_specs=(
            "packages/subprocess/win32-process/tests/quote.spec.ts",
            "packages/subprocess/win32-process/tests/process.spec.ts",
            "packages/subprocess/win32-process/tests/process-allocation-failure.spec.ts",
            "packages/subprocess/win32-process/tests/process-failure-paths.spec.ts",
        ),
        tsconfig_pkg_name="@deepseek-ai/dsh-win32-process",
        tsconfig_expected_path="./packages/subprocess/win32-process/src",
        expected_vitest_count=55,
        expected_vitest_pending=0,
        expected_vitest_total_count=55,
        expected_auto_cases=4,
        auto_pac_deps=(
            ("cosmokit", "vendor/cosmokit"),
            ("schemastery", "vendor/schemastery"),
            ("cordis", "vendor/cordis"),
            ("dsh_error", "packages/util/error"),
            ("dsh_lazy_require", "packages/util/lazy-require"),
            ("dsh_win32_process", "packages/subprocess/win32-process"),
        ),
        forbidden_tokens=("use.rs", "extern \"C\"", "prop_own_value"),
        driver_kind="probe",
        probe_rel="tools/dsh/probes/win32-process.ts",
        type_probe_rel="tools/dsh/probes/win32-process-types.ts",
        pnpm_filters=(
            "@deepseek-ai/cosmokit...",
            "@deepseek-ai/cordis...",
            "@deepseek-ai/dsh-error...",
            "@deepseek-ai/dsh-lazy-require...",
            "@deepseek-ai/dsh-win32-process...",
        ),
        ts_use_rc_loader=True,
        ts_typeprobe_relaxed_any=True,
        ts_typeprobe_node_types=True,
        ts_typeprobe_exact_optional=False,
        ts_node_flags=("--experimental-transform-types",),
        expected_case_steps=(
            ("case_1_v01_quote_and_command_line", (1, 2)),
            ("case_2_v02_piped_spawn_drain_and_wait", (1, 2)),
            ("case_3_v03_job_processes_control_and_env", (1, 2)),
            ("case_4_v04_failure_cleanup_poll_and_job_ops", (1, 2)),
        ),
    ),
    "113": PlanSpec(
        plan_id="113",
        lock_key="113",
        map_rel="upstream/maps/packages/attachment/attachment-local/src/normalization.toml",
        target_module="normalization",
        target_rel="packages/attachment/attachment-local/src/normalization.at",
        test_rel="packages/attachment/attachment-local/tests/attachment_local_pipeline.spec.at",
        upstream_filter="@deepseek-ai/dsh-attachment-local...",
        upstream_spec_rel="packages/attachment/attachment-local/tests/normalization.spec.ts",
        extra_upstream_specs=(
            "packages/attachment/attachment-local/tests/encoding.spec.ts",
            "packages/attachment/attachment-local/tests/image.spec.ts",
            "packages/attachment/attachment-local/tests/lazy-sharp-failure.spec.ts",
            "packages/attachment/attachment-local/tests/normalization-verification.spec.ts",
        ),
        tsconfig_pkg_name="@deepseek-ai/dsh-attachment-local",
        tsconfig_expected_path="./packages/attachment/attachment-local/src",
        expected_vitest_count=38,
        expected_vitest_pending=0,
        expected_vitest_total_count=38,
        expected_auto_cases=4,
        auto_pac_deps=(
            ("cosmokit", "vendor/cosmokit"),
            ("schemastery", "vendor/schemastery"),
            ("cordis", "vendor/cordis"),
            ("dsh_brand", "packages/util/brand"),
            ("dsh_error", "packages/util/error"),
            ("dsh_timeout", "packages/util/timeout"),
            ("util_values", "packages/util/values"),
            ("util_crypto", "packages/util/crypto"),
            ("dsh_typert_protocol", "packages/typert/protocol"),
            ("dsh_llm", "packages/llm/llm"),
            ("dsh_attachment", "packages/attachment/attachment"),
            ("dsh_lazy_require", "packages/util/lazy-require"),
            ("home_paths", "packages/util/home-paths"),
            ("dsh_attachment_local", "packages/attachment/attachment-local"),
        ),
        forbidden_tokens=("use.rs", "extern \"C\"", "prop_own_value"),
        driver_kind="probe",
        probe_rel="tools/dsh/probes/attachment-local-pipeline.ts",
        type_probe_rel="tools/dsh/probes/attachment-local-pipeline-types.ts",
        pnpm_filters=(
            "@deepseek-ai/cosmokit...",
            "@deepseek-ai/schemastery...",
            "@deepseek-ai/cordis...",
            "@deepseek-ai/dsh-error...",
            "@deepseek-ai/dsh-llm...",
            "@deepseek-ai/dsh-attachment...",
            "@deepseek-ai/dsh-lazy-require...",
            "@deepseek-ai/dsh-home-paths...",
            "@deepseek-ai/dsh-attachment-local...",
        ),
        ts_use_rc_loader=True,
        ts_typeprobe_relaxed_any=True,
        ts_typeprobe_node_types=True,
        ts_typeprobe_exact_optional=False,
        ts_node_flags=("--experimental-transform-types",),
        expected_case_steps=(
            ("case_1_v01_limiter_and_encoding_ladder", (1, 2)),
            ("case_2_v02_image_probe_detect_and_alpha", (1, 2)),
            ("case_3_v03_normalization_passthrough_and_resize", (1, 2)),
            ("case_4_v04_normalization_errors_and_lazy_sharp", (1, 2)),
        ),
    ),
    "114": PlanSpec(
        plan_id="114",
        lock_key="114",
        map_rel="upstream/maps/packages/attachment/attachment-local/src/index.toml",
        target_module="index",
        target_rel="packages/attachment/attachment-local/src/index.at",
        test_rel="packages/attachment/attachment-local/tests/attachment_local.spec.at",
        upstream_filter="@deepseek-ai/dsh-attachment-local...",
        upstream_spec_rel="packages/attachment/attachment-local/tests/index.spec.ts",
        extra_upstream_specs=(
            "packages/attachment/attachment-local/tests/request-image.spec.ts",
            "packages/attachment/attachment-local/tests/request-image-verification.spec.ts",
            "packages/attachment/attachment-local/tests/store.spec.ts",
            "packages/attachment/attachment-local/tests/file-store.spec.ts",
        ),
        tsconfig_pkg_name="@deepseek-ai/dsh-attachment-local",
        tsconfig_expected_path="./packages/attachment/attachment-local/src",
        expected_vitest_count=60,
        expected_vitest_pending=1,
        expected_vitest_total_count=61,
        expected_auto_cases=4,
        auto_pac_deps=(
            ("cosmokit", "vendor/cosmokit"),
            ("schemastery", "vendor/schemastery"),
            ("cordis", "vendor/cordis"),
            ("dsh_brand", "packages/util/brand"),
            ("dsh_error", "packages/util/error"),
            ("dsh_timeout", "packages/util/timeout"),
            ("util_values", "packages/util/values"),
            ("util_crypto", "packages/util/crypto"),
            ("dsh_typert_protocol", "packages/typert/protocol"),
            ("dsh_llm", "packages/llm/llm"),
            ("dsh_attachment", "packages/attachment/attachment"),
            ("dsh_lazy_require", "packages/util/lazy-require"),
            ("home_paths", "packages/util/home-paths"),
            ("dsh_attachment_local", "packages/attachment/attachment-local"),
        ),
        forbidden_tokens=("use.rs", "extern \"C\"", "prop_own_value"),
        driver_kind="probe",
        probe_rel="tools/dsh/probes/attachment-local.ts",
        type_probe_rel="tools/dsh/probes/attachment-local-types.ts",
        pnpm_filters=(
            "@deepseek-ai/cosmokit...",
            "@deepseek-ai/schemastery...",
            "@deepseek-ai/cordis...",
            "@deepseek-ai/dsh-error...",
            "@deepseek-ai/dsh-llm...",
            "@deepseek-ai/dsh-attachment...",
            "@deepseek-ai/dsh-lazy-require...",
            "@deepseek-ai/dsh-home-paths...",
            "@deepseek-ai/dsh-attachment-local...",
        ),
        ts_use_rc_loader=True,
        ts_typeprobe_relaxed_any=True,
        ts_typeprobe_node_types=True,
        ts_typeprobe_exact_optional=False,
        ts_node_flags=("--experimental-transform-types",),
        expected_case_steps=(
            ("case_1_v01_file_leaf_name_and_paths", (1, 2)),
            ("case_2_v02_variant_id_and_verbatim_files", (1, 2)),
            ("case_3_v03_image_store_and_batch_validation", (1, 2)),
            ("case_4_v04_request_image_and_shared_dedup", (1, 2)),
        ),
    ),
    "115": PlanSpec(
        plan_id="115",
        lock_key="115",
        map_rel="upstream/maps/packages/llm/llm-deepseek/src/config.toml",
        target_module="config",
        target_rel="packages/llm/llm-deepseek/src/config.at",
        test_rel="packages/llm/llm-deepseek/tests/llm_deepseek_core.spec.at",
        upstream_filter="@deepseek-ai/dsh-llm-deepseek...",
        upstream_spec_rel="packages/llm/llm-deepseek/tests/built-in-catalog.spec.ts",
        extra_upstream_specs=(
            "packages/llm/llm-deepseek/tests/credential.spec.ts",
            "packages/llm/llm-deepseek/tests/model-info.spec.ts",
            "packages/llm/llm-deepseek/tests/image-tokens.spec.ts",
            "packages/llm/llm-deepseek/tests/request-pricing.spec.ts",
        ),
        tsconfig_pkg_name="@deepseek-ai/dsh-llm-deepseek",
        tsconfig_expected_path="./packages/llm/llm-deepseek/src",
        expected_vitest_count=54,
        expected_vitest_pending=0,
        expected_vitest_total_count=54,
        expected_auto_cases=4,
        auto_pac_deps=(
            ("cosmokit", "vendor/cosmokit"),
            ("schemastery", "vendor/schemastery"),
            ("cordis", "vendor/cordis"),
            ("dsh_brand", "packages/util/brand"),
            ("dsh_error", "packages/util/error"),
            ("dsh_timeout", "packages/util/timeout"),
            ("util_values", "packages/util/values"),
            ("util_crypto", "packages/util/crypto"),
            ("atomic_write", "packages/util/atomic-write"),
            ("home_paths", "packages/util/home-paths"),
            ("dsh_anonymous_user_id", "packages/identity/anonymous-user-id"),
            ("dsh_typert_protocol", "packages/typert/protocol"),
            ("dsh_llm", "packages/llm/llm"),
            ("dsh_attachment", "packages/attachment/attachment"),
            ("dsh_launch_environment", "packages/util/launch-environment"),
            ("dsh_llm_deepseek", "packages/llm/llm-deepseek"),
        ),
        forbidden_tokens=("use.rs", "extern \"C\"", "prop_own_value"),
        driver_kind="probe",
        probe_rel="tools/dsh/probes/llm-deepseek-core.ts",
        type_probe_rel="tools/dsh/probes/llm-deepseek-core-types.ts",
        pnpm_filters=(
            "@deepseek-ai/cosmokit...",
            "@deepseek-ai/schemastery...",
            "@deepseek-ai/cordis...",
            "@deepseek-ai/dsh-error...",
            "@deepseek-ai/dsh-llm...",
            "@deepseek-ai/dsh-attachment...",
            "@deepseek-ai/dsh-launch-environment...",
            "@deepseek-ai/dsh-llm-deepseek...",
        ),
        ts_use_rc_loader=True,
        ts_typeprobe_relaxed_any=True,
        ts_typeprobe_node_types=True,
        ts_typeprobe_exact_optional=False,
        ts_node_flags=("--experimental-transform-types",),
        expected_case_steps=(
            ("case_1_v01_defaults_models_and_config", (1, 2)),
            ("case_2_v02_model_info_and_credentials", (1, 2)),
            ("case_3_v03_image_tokens_calculator", (1, 2)),
            ("case_4_v04_request_pricing_and_targets", (1, 2)),
        ),
    ),
    "116": PlanSpec(
        plan_id="116",
        lock_key="116",
        map_rel="upstream/maps/packages/llm/llm-deepseek/src/serialize.toml",
        target_module="serialize",
        target_rel="packages/llm/llm-deepseek/src/serialize.at",
        test_rel="packages/llm/llm-deepseek/tests/llm_deepseek_protocol.spec.at",
        upstream_filter="@deepseek-ai/dsh-llm-deepseek...",
        upstream_spec_rel="packages/llm/llm-deepseek/tests/serialize.spec.ts",
        extra_upstream_specs=(
            "packages/llm/llm-deepseek/tests/stream.spec.ts",
            "packages/llm/llm-deepseek/tests/extensions.spec.ts",
        ),
        tsconfig_pkg_name="@deepseek-ai/dsh-llm-deepseek",
        tsconfig_expected_path="./packages/llm/llm-deepseek/src",
        expected_vitest_count=143,
        expected_vitest_pending=0,
        expected_vitest_total_count=143,
        expected_auto_cases=4,
        auto_pac_deps=(
            ("cosmokit", "vendor/cosmokit"),
            ("schemastery", "vendor/schemastery"),
            ("cordis", "vendor/cordis"),
            ("dsh_brand", "packages/util/brand"),
            ("dsh_error", "packages/util/error"),
            ("dsh_timeout", "packages/util/timeout"),
            ("util_values", "packages/util/values"),
            ("util_crypto", "packages/util/crypto"),
            ("atomic_write", "packages/util/atomic-write"),
            ("home_paths", "packages/util/home-paths"),
            ("dsh_anonymous_user_id", "packages/identity/anonymous-user-id"),
            ("dsh_typert_protocol", "packages/typert/protocol"),
            ("dsh_llm", "packages/llm/llm"),
            ("dsh_attachment", "packages/attachment/attachment"),
            ("dsh_launch_environment", "packages/util/launch-environment"),
            ("dsh_llm_deepseek", "packages/llm/llm-deepseek"),
        ),
        forbidden_tokens=("use.rs", "extern \"C\"", "prop_own_value"),
        driver_kind="probe",
        probe_rel="tools/dsh/probes/llm-deepseek-protocol.ts",
        type_probe_rel="tools/dsh/probes/llm-deepseek-protocol-types.ts",
        pnpm_filters=(
            "@deepseek-ai/cosmokit...",
            "@deepseek-ai/schemastery...",
            "@deepseek-ai/cordis...",
            "@deepseek-ai/dsh-error...",
            "@deepseek-ai/dsh-llm...",
            "@deepseek-ai/dsh-attachment...",
            "@deepseek-ai/dsh-launch-environment...",
            "@deepseek-ai/dsh-llm-deepseek...",
        ),
        ts_use_rc_loader=True,
        ts_typeprobe_relaxed_any=True,
        ts_typeprobe_node_types=True,
        ts_typeprobe_exact_optional=False,
        ts_node_flags=("--experimental-transform-types",),
        expected_case_steps=(
            ("case_1_v01_transport_and_messages_api", (1, 2)),
            ("case_2_v02_replay_and_extensions", (1, 2)),
            ("case_3_v03_serialize_turns_and_validation", (1, 2)),
            ("case_4_v04_sse_and_translate_stream", (1, 2)),
        ),
    ),
    "117": PlanSpec(
        plan_id="117",
        lock_key="117",
        map_rel="upstream/maps/packages/llm/llm-deepseek/src/file-store.toml",
        target_module="file_store",
        target_rel="packages/llm/llm-deepseek/src/file_store.at",
        test_rel="packages/llm/llm-deepseek/tests/llm_deepseek_files.spec.at",
        upstream_filter="@deepseek-ai/dsh-llm-deepseek...",
        upstream_spec_rel="packages/llm/llm-deepseek/tests/file-store.spec.ts",
        extra_upstream_specs=(
            "packages/llm/llm-deepseek/tests/upload-index.spec.ts",
            "packages/llm/llm-deepseek/tests/files-api.spec.ts",
            "packages/llm/llm-deepseek/tests/files.spec.ts",
        ),
        tsconfig_pkg_name="@deepseek-ai/dsh-llm-deepseek",
        tsconfig_expected_path="./packages/llm/llm-deepseek/src",
        expected_vitest_count=133,
        expected_vitest_pending=0,
        expected_vitest_total_count=133,
        expected_auto_cases=4,
        auto_pac_deps=(
            ("cosmokit", "vendor/cosmokit"),
            ("schemastery", "vendor/schemastery"),
            ("cordis", "vendor/cordis"),
            ("dsh_brand", "packages/util/brand"),
            ("dsh_error", "packages/util/error"),
            ("dsh_timeout", "packages/util/timeout"),
            ("util_values", "packages/util/values"),
            ("util_crypto", "packages/util/crypto"),
            ("atomic_write", "packages/util/atomic-write"),
            ("home_paths", "packages/util/home-paths"),
            ("dsh_anonymous_user_id", "packages/identity/anonymous-user-id"),
            ("dsh_typert_protocol", "packages/typert/protocol"),
            ("dsh_llm", "packages/llm/llm"),
            ("dsh_attachment", "packages/attachment/attachment"),
            ("dsh_launch_environment", "packages/util/launch-environment"),
            ("dsh_llm_deepseek", "packages/llm/llm-deepseek"),
        ),
        forbidden_tokens=("use.rs", "extern \"C\"", "prop_own_value"),
        driver_kind="probe",
        probe_rel="tools/dsh/probes/llm-deepseek-files.ts",
        type_probe_rel="tools/dsh/probes/llm-deepseek-files-types.ts",
        pnpm_filters=(
            "@deepseek-ai/cosmokit...",
            "@deepseek-ai/schemastery...",
            "@deepseek-ai/cordis...",
            "@deepseek-ai/dsh-error...",
            "@deepseek-ai/dsh-atomic-write...",
            "@deepseek-ai/dsh-home-paths...",
            "@deepseek-ai/dsh-llm...",
            "@deepseek-ai/dsh-attachment...",
            "@deepseek-ai/dsh-launch-environment...",
            "@deepseek-ai/dsh-llm-deepseek...",
        ),
        ts_use_rc_loader=True,
        ts_typeprobe_relaxed_any=True,
        ts_typeprobe_node_types=True,
        ts_typeprobe_exact_optional=False,
        ts_node_flags=("--experimental-transform-types",),
        expected_case_steps=(
            ("case_1_v01_file_id_and_upload_index", (1, 2)),
            ("case_2_v02_files_api_client", (1, 2)),
            ("case_3_v03_file_store_reuse_quota_and_reclaim", (1, 2)),
            ("case_4_v04_images_and_request_files", (1, 2)),
        ),
    ),
    "118": PlanSpec(
        plan_id="118",
        lock_key="118",
        map_rel="upstream/maps/packages/llm/llm-deepseek/src/listing.toml",
        target_module="listing",
        target_rel="packages/llm/llm-deepseek/src/listing.at",
        test_rel="packages/llm/llm-deepseek/tests/llm_deepseek_listing.spec.at",
        upstream_filter="@deepseek-ai/dsh-llm-deepseek...",
        upstream_spec_rel="packages/llm/llm-deepseek/tests/listing.spec.ts",
        extra_upstream_specs=(
            "packages/llm/llm-deepseek/tests/listing-cache.spec.ts",
            "packages/llm/llm-deepseek/tests/listed-catalog.spec.ts",
        ),
        tsconfig_pkg_name="@deepseek-ai/dsh-llm-deepseek",
        tsconfig_expected_path="./packages/llm/llm-deepseek/src",
        expected_vitest_count=135,
        expected_vitest_pending=0,
        expected_vitest_total_count=135,
        expected_auto_cases=4,
        auto_pac_deps=(
            ("cosmokit", "vendor/cosmokit"),
            ("schemastery", "vendor/schemastery"),
            ("cordis", "vendor/cordis"),
            ("dsh_brand", "packages/util/brand"),
            ("dsh_error", "packages/util/error"),
            ("dsh_timeout", "packages/util/timeout"),
            ("util_values", "packages/util/values"),
            ("util_crypto", "packages/util/crypto"),
            ("atomic_write", "packages/util/atomic-write"),
            ("home_paths", "packages/util/home-paths"),
            ("dsh_anonymous_user_id", "packages/identity/anonymous-user-id"),
            ("dsh_typert_protocol", "packages/typert/protocol"),
            ("dsh_llm", "packages/llm/llm"),
            ("dsh_attachment", "packages/attachment/attachment"),
            ("dsh_launch_environment", "packages/util/launch-environment"),
            ("dsh_llm_deepseek", "packages/llm/llm-deepseek"),
        ),
        forbidden_tokens=("use.rs", "extern \"C\"", "prop_own_value"),
        driver_kind="probe",
        probe_rel="tools/dsh/probes/llm-deepseek-listing.ts",
        type_probe_rel="tools/dsh/probes/llm-deepseek-listing-types.ts",
        pnpm_filters=(
            "@deepseek-ai/cosmokit...",
            "@deepseek-ai/schemastery...",
            "@deepseek-ai/cordis...",
            "@deepseek-ai/dsh-error...",
            "@deepseek-ai/dsh-atomic-write...",
            "@deepseek-ai/dsh-home-paths...",
            "@deepseek-ai/dsh-llm...",
            "@deepseek-ai/dsh-attachment...",
            "@deepseek-ai/dsh-launch-environment...",
            "@deepseek-ai/dsh-llm-deepseek...",
        ),
        ts_use_rc_loader=True,
        ts_typeprobe_relaxed_any=True,
        ts_typeprobe_node_types=True,
        ts_typeprobe_exact_optional=False,
        ts_node_flags=("--experimental-transform-types",),
        expected_case_steps=(
            ("case_1_v01_listing_config_and_url", (1, 2)),
            ("case_2_v02_parse_and_request_listing", (1, 2)),
            ("case_3_v03_listing_cache", (1, 2)),
            ("case_4_v04_listed_catalog_and_refusal", (1, 2)),
        ),
    ),
    "119": PlanSpec(
        plan_id="119",
        lock_key="119",
        map_rel="upstream/maps/packages/llm/llm-deepseek/src/adapter.toml",
        target_module="adapter",
        target_rel="packages/llm/llm-deepseek/src/adapter.at",
        test_rel="packages/llm/llm-deepseek/tests/llm_deepseek_adapter.spec.at",
        upstream_filter="@deepseek-ai/dsh-llm-deepseek...",
        upstream_spec_rel="packages/llm/llm-deepseek/tests/provider-hooks.spec.ts",
        extra_upstream_specs=(
            "packages/llm/llm-deepseek/tests/prepared-call.spec.ts",
        ),
        tsconfig_pkg_name="@deepseek-ai/dsh-llm-deepseek",
        tsconfig_expected_path="./packages/llm/llm-deepseek/src",
        expected_vitest_count=6,
        expected_vitest_pending=0,
        expected_vitest_total_count=6,
        expected_auto_cases=4,
        auto_pac_deps=(
            ("cosmokit", "vendor/cosmokit"),
            ("schemastery", "vendor/schemastery"),
            ("cordis", "vendor/cordis"),
            ("dsh_brand", "packages/util/brand"),
            ("dsh_error", "packages/util/error"),
            ("dsh_timeout", "packages/util/timeout"),
            ("util_values", "packages/util/values"),
            ("util_crypto", "packages/util/crypto"),
            ("atomic_write", "packages/util/atomic-write"),
            ("home_paths", "packages/util/home-paths"),
            ("dsh_anonymous_user_id", "packages/identity/anonymous-user-id"),
            ("dsh_typert_protocol", "packages/typert/protocol"),
            ("dsh_llm", "packages/llm/llm"),
            ("dsh_attachment", "packages/attachment/attachment"),
            ("dsh_launch_environment", "packages/util/launch-environment"),
            ("dsh_llm_deepseek", "packages/llm/llm-deepseek"),
        ),
        forbidden_tokens=("use.rs", "extern \"C\"", "prop_own_value"),
        driver_kind="probe",
        probe_rel="tools/dsh/probes/llm-deepseek-adapter.ts",
        type_probe_rel="tools/dsh/probes/llm-deepseek-adapter-types.ts",
        pnpm_filters=(
            "@deepseek-ai/cosmokit...",
            "@deepseek-ai/schemastery...",
            "@deepseek-ai/cordis...",
            "@deepseek-ai/dsh-error...",
            "@deepseek-ai/dsh-llm...",
            "@deepseek-ai/dsh-attachment...",
            "@deepseek-ai/dsh-launch-environment...",
            "@deepseek-ai/dsh-anonymous-user-id...",
            "@deepseek-ai/dsh-llm-deepseek...",
            "@deepseek-ai/dsh-llm-deepseek-api-key...",
        ),
        ts_use_rc_loader=True,
        ts_typeprobe_relaxed_any=True,
        ts_typeprobe_node_types=True,
        ts_typeprobe_exact_optional=False,
        ts_node_flags=("--experimental-transform-types",),
        expected_case_steps=(
            ("case_1_v01_adapter_metadata_and_prepare_call", (1, 2)),
            ("case_2_v02_adapter_stream_headers_betas_and_errors", (1, 2)),
            ("case_3_v03_adapter_abort_idle_timeout_and_transport", (1, 2)),
            ("case_4_v04_host_wiring_dedup_and_barrel", (1, 2)),
        ),
    ),
    "120": PlanSpec(
        plan_id="120",
        lock_key="120",
        map_rel="upstream/maps/packages/llm/llm-deepseek-api-key/src/index.toml",
        target_module="index",
        target_rel="packages/llm/llm-deepseek-api-key/src/index.at",
        test_rel="packages/llm/llm-deepseek-api-key/tests/llm_deepseek_api_key.spec.at",
        upstream_filter="@deepseek-ai/dsh-llm-deepseek-api-key...",
        upstream_spec_rel="packages/llm/llm-deepseek-api-key/tests/config.spec.ts",
        extra_upstream_specs=(
            "packages/llm/llm-deepseek-api-key/tests/discovery.spec.ts",
            "packages/llm/llm-deepseek-api-key/tests/listing.spec.ts",
        ),
        tsconfig_pkg_name="@deepseek-ai/dsh-llm-deepseek-api-key",
        tsconfig_expected_path="./packages/llm/llm-deepseek-api-key/src",
        expected_vitest_count=25,
        expected_vitest_pending=0,
        expected_vitest_total_count=25,
        expected_auto_cases=4,
        auto_rt_budget=33_554_432,
        auto_pac_deps=(
            ("cosmokit", "vendor/cosmokit"),
            ("schemastery", "vendor/schemastery"),
            ("cordis", "vendor/cordis"),
            ("dsh_brand", "packages/util/brand"),
            ("dsh_error", "packages/util/error"),
            ("dsh_timeout", "packages/util/timeout"),
            ("util_values", "packages/util/values"),
            ("util_crypto", "packages/util/crypto"),
            ("atomic_write", "packages/util/atomic-write"),
            ("home_paths", "packages/util/home-paths"),
            ("dsh_anonymous_user_id", "packages/identity/anonymous-user-id"),
            ("dsh_typert_protocol", "packages/typert/protocol"),
            ("dsh_llm", "packages/llm/llm"),
            ("dsh_attachment", "packages/attachment/attachment"),
            ("dsh_launch_environment", "packages/util/launch-environment"),
            ("dsh_credentials", "packages/credentials/credentials"),
            ("dsh_llm_deepseek", "packages/llm/llm-deepseek"),
            ("dsh_llm_deepseek_api_key", "packages/llm/llm-deepseek-api-key"),
        ),
        forbidden_tokens=("use.rs", "extern \"C\"", "prop_own_value"),
        driver_kind="probe",
        probe_rel="tools/dsh/probes/llm-deepseek-api-key.ts",
        type_probe_rel="tools/dsh/probes/llm-deepseek-api-key-types.ts",
        pnpm_filters=(
            "@deepseek-ai/cosmokit...",
            "@deepseek-ai/schemastery...",
            "@deepseek-ai/cordis...",
            "@deepseek-ai/dsh-error...",
            "@deepseek-ai/dsh-llm...",
            "@deepseek-ai/dsh-attachment...",
            "@deepseek-ai/dsh-launch-environment...",
            "@deepseek-ai/dsh-credentials...",
            "@deepseek-ai/dsh-anonymous-user-id...",
            "@deepseek-ai/dsh-llm-deepseek...",
            "@deepseek-ai/dsh-llm-deepseek-api-key...",
        ),
        ts_use_rc_loader=True,
        ts_typeprobe_relaxed_any=True,
        ts_typeprobe_node_types=True,
        ts_typeprobe_exact_optional=False,
        ts_node_flags=("--experimental-transform-types",),
        expected_case_steps=(
            ("case_1_v01_config_official_listing_and_validation", (1, 2)),
            ("case_2_v02_plugin_registration_and_credential_discovery", (1, 2)),
            ("case_3_v03_official_listing_connect_and_admit", (1, 2)),
            ("case_4_v04_volatile_update_invalidation_and_reexports", (1, 2)),
        ),
    ),
    "121": PlanSpec(
        plan_id="121",
        lock_key="121",
        map_rel="upstream/maps/packages/credentials/authorization/src/index.toml",
        target_module="index",
        target_rel="packages/credentials/authorization/src/index.at",
        test_rel="packages/credentials/authorization/tests/dsh_authorization.spec.at",
        upstream_filter="@deepseek-ai/dsh-authorization...",
        upstream_spec_rel="packages/credentials/authorization/tests/authorization.spec.ts",
        tsconfig_pkg_name="@deepseek-ai/dsh-authorization",
        tsconfig_expected_path="./packages/credentials/authorization/src",
        expected_vitest_count=28,
        expected_vitest_pending=0,
        expected_vitest_total_count=28,
        expected_auto_cases=4,
        auto_pac_deps=(
            ("cosmokit", "vendor/cosmokit"),
            ("schemastery", "vendor/schemastery"),
            ("cordis", "vendor/cordis"),
            ("dsh_brand", "packages/util/brand"),
            ("dsh_error", "packages/util/error"),
            ("dsh_timeout", "packages/util/timeout"),
            ("util_values", "packages/util/values"),
            ("util_crypto", "packages/util/crypto"),
            ("dsh_typert_protocol", "packages/typert/protocol"),
            ("dsh_llm", "packages/llm/llm"),
            ("dsh_credentials", "packages/credentials/credentials"),
            ("dsh_authorization", "packages/credentials/authorization"),
        ),
        forbidden_tokens=("use.rs", "extern \"C\"", "prop_own_value"),
        driver_kind="probe",
        probe_rel="tools/dsh/probes/dsh-authorization.ts",
        type_probe_rel="tools/dsh/probes/dsh-authorization-types.ts",
        pnpm_filters=(
            "@deepseek-ai/cosmokit...",
            "@deepseek-ai/schemastery...",
            "@deepseek-ai/cordis...",
            "@deepseek-ai/dsh-error...",
            "@deepseek-ai/dsh-llm...",
            "@deepseek-ai/dsh-credentials...",
            "@deepseek-ai/dsh-authorization...",
        ),
        ts_use_rc_loader=True,
        ts_typeprobe_relaxed_any=True,
        ts_typeprobe_node_types=True,
        ts_typeprobe_exact_optional=False,
        ts_node_flags=("--experimental-transform-types",),
        expected_case_steps=(
            ("case_1_v01_register_list_describe_and_validation", (1, 2)),
            ("case_2_v02_commit_success_and_not_committed_guards", (1, 2)),
            ("case_3_v03_concurrency_cancel_decline_and_orphan", (1, 2)),
            ("case_4_v04_settled_listener_containment_and_dispose", (1, 2)),
        ),
    ),
    "122": PlanSpec(
        plan_id="122",
        lock_key="122",
        map_rel="upstream/maps/packages/host/webserver/src/index.toml",
        target_module="index",
        target_rel="packages/host/webserver/src/index.at",
        test_rel="packages/host/webserver/tests/dsh_host_webserver.spec.at",
        upstream_filter="@deepseek-ai/dsh-host-webserver...",
        upstream_spec_rel="packages/host/webserver/tests/webserver.spec.ts",
        tsconfig_pkg_name="@deepseek-ai/dsh-host-webserver",
        tsconfig_expected_path="./packages/host/webserver/src",
        expected_vitest_count=19,
        expected_vitest_pending=0,
        expected_vitest_total_count=19,
        expected_auto_cases=4,
        auto_pac_deps=(
            ("cosmokit", "vendor/cosmokit"),
            ("schemastery", "vendor/schemastery"),
            ("cordis", "vendor/cordis"),
            ("dsh_brand", "packages/util/brand"),
            ("dsh_typert_protocol", "packages/typert/protocol"),
            ("dsh_host_webserver", "packages/host/webserver"),
        ),
        forbidden_tokens=("use.rs", "extern \"C\"", "prop_own_value"),
        driver_kind="probe",
        probe_rel="tools/dsh/probes/dsh-host-webserver.ts",
        type_probe_rel="tools/dsh/probes/dsh-host-webserver-types.ts",
        pnpm_filters=(
            "@deepseek-ai/cosmokit...",
            "@deepseek-ai/schemastery...",
            "@deepseek-ai/cordis...",
            "@deepseek-ai/cordis-plugin-loader...",
            "@deepseek-ai/cordis-plugin-include...",
            "@deepseek-ai/dsh-typert-protocol...",
            "@deepseek-ai/dsh-host-webserver...",
        ),
        ts_use_rc_loader=True,
        ts_typeprobe_relaxed_any=True,
        ts_typeprobe_node_types=True,
        ts_typeprobe_exact_optional=False,
        ts_node_flags=("--experimental-transform-types",),
        expected_case_steps=(
            ("case_1_ip_predicates_and_config_schema", (1, 2)),
            ("case_2_service_origin_and_route_registrations", (1, 2)),
            ("case_3_read_resource_precedence_and_head_cancel", (1, 2)),
            ("case_4_index_injections_and_taps", (1, 2)),
        ),
    ),
    "123": PlanSpec(
        plan_id="123",
        lock_key="123",
        map_rel="upstream/maps/packages/credentials/deepseek-account/src/protocol.toml",
        target_module="protocol",
        target_rel="packages/credentials/deepseek-account/src/protocol.at",
        test_rel="packages/credentials/deepseek-account/tests/dsh_deepseek_account_core.spec.at",
        upstream_filter="@deepseek-ai/dsh-deepseek-account...",
        upstream_spec_rel="packages/credentials/deepseek-account/tests/logout.spec.ts",
        extra_upstream_specs=(
            "packages/credentials/deepseek-account/tests/client-headers.spec.ts",
            "packages/credentials/deepseek-account/tests/details.spec.ts",
            "packages/credentials/deepseek-account/tests/account-tasks.spec.ts",
        ),
        tsconfig_pkg_name="@deepseek-ai/dsh-deepseek-account",
        tsconfig_expected_path="./packages/credentials/deepseek-account/src/index.ts",
        expected_vitest_count=17,
        expected_vitest_pending=0,
        expected_vitest_total_count=17,
        expected_auto_cases=4,
        auto_pac_deps=(
            ("cosmokit", "vendor/cosmokit"),
            ("schemastery", "vendor/schemastery"),
            ("cordis", "vendor/cordis"),
            ("dsh_brand", "packages/util/brand"),
            ("dsh_error", "packages/util/error"),
            ("dsh_timeout", "packages/util/timeout"),
            ("util_values", "packages/util/values"),
            ("util_crypto", "packages/util/crypto"),
            ("atomic_write", "packages/util/atomic-write"),
            ("dsh_typert_protocol", "packages/typert/protocol"),
            ("dsh_llm", "packages/llm/llm"),
            ("dsh_credentials", "packages/credentials/credentials"),
            ("dsh_authorization", "packages/credentials/authorization"),
            ("dsh_host_webserver", "packages/host/webserver"),
            ("dsh_deepseek_account", "packages/credentials/deepseek-account"),
        ),
        forbidden_tokens=("use.rs", "extern \"C\"", "prop_own_value"),
        driver_kind="probe",
        probe_rel="tools/dsh/probes/dsh-deepseek-account-core.ts",
        type_probe_rel="tools/dsh/probes/dsh-deepseek-account-core-types.ts",
        pnpm_filters=(
            "@deepseek-ai/cosmokit...",
            "@deepseek-ai/schemastery...",
            "@deepseek-ai/cordis...",
            "@deepseek-ai/dsh-brand...",
            "@deepseek-ai/dsh-error...",
            "@deepseek-ai/dsh-util-values...",
            "@deepseek-ai/dsh-llm...",
            "@deepseek-ai/dsh-credentials...",
            "@deepseek-ai/dsh-authorization...",
            "@deepseek-ai/dsh-host-webserver...",
            "@deepseek-ai/dsh-typert-protocol...",
            "@deepseek-ai/dsh-deepseek-account...",
        ),
        ts_use_rc_loader=True,
        ts_typeprobe_relaxed_any=True,
        ts_typeprobe_node_types=True,
        ts_typeprobe_exact_optional=False,
        ts_node_flags=("--experimental-transform-types",),
        expected_case_steps=(
            ("case_1_metadata_origins_and_headers", (1, 2)),
            ("case_2_protocol_requests_errors_and_limits", (1, 2)),
            ("case_3_details_and_notifications", (1, 2)),
            ("case_4_account_tasks_and_logout_retry", (1, 2)),
        ),
    ),
    "124": PlanSpec(
        plan_id="124",
        lock_key="124",
        map_rel="upstream/maps/packages/credentials/deepseek-account/src/index.toml",
        target_module="index",
        target_rel="packages/credentials/deepseek-account/src/index.at",
        test_rel="packages/credentials/deepseek-account/tests/dsh_deepseek_account.spec.at",
        upstream_filter="@deepseek-ai/dsh-deepseek-account...",
        upstream_spec_rel="packages/credentials/deepseek-account/tests/account.spec.ts",
        extra_upstream_specs=(
            "packages/credentials/deepseek-account/tests/origins.spec.ts",
            "packages/credentials/deepseek-account/tests/notifications.spec.ts",
            "packages/credentials/deepseek-account/tests/authorization-response.spec.ts",
            "packages/credentials/deepseek-account/tests/diagnostics.spec.ts",
            "packages/credentials/deepseek-account/tests/remote.spec.ts",
        ),
        tsconfig_pkg_name="@deepseek-ai/dsh-deepseek-account",
        tsconfig_expected_path="./packages/credentials/deepseek-account/src/index.ts",
        expected_vitest_count=269,
        expected_vitest_pending=0,
        expected_vitest_total_count=269,
        expected_auto_cases=4,
        auto_pac_deps=(
            ("cosmokit", "vendor/cosmokit"),
            ("schemastery", "vendor/schemastery"),
            ("cordis", "vendor/cordis"),
            ("dsh_brand", "packages/util/brand"),
            ("dsh_error", "packages/util/error"),
            ("dsh_timeout", "packages/util/timeout"),
            ("util_values", "packages/util/values"),
            ("util_crypto", "packages/util/crypto"),
            ("atomic_write", "packages/util/atomic-write"),
            ("dsh_typert_protocol", "packages/typert/protocol"),
            ("dsh_llm", "packages/llm/llm"),
            ("dsh_credentials", "packages/credentials/credentials"),
            ("dsh_authorization", "packages/credentials/authorization"),
            ("dsh_host_webserver", "packages/host/webserver"),
            ("dsh_deepseek_account", "packages/credentials/deepseek-account"),
        ),
        forbidden_tokens=("use.rs", "extern \"C\"", "prop_own_value"),
        driver_kind="probe",
        probe_rel="tools/dsh/probes/dsh-deepseek-account.ts",
        type_probe_rel="tools/dsh/probes/dsh-deepseek-account-types.ts",
        pnpm_filters=(
            "@deepseek-ai/cosmokit...",
            "@deepseek-ai/schemastery...",
            "@deepseek-ai/cordis...",
            "@deepseek-ai/dsh-brand...",
            "@deepseek-ai/dsh-error...",
            "@deepseek-ai/dsh-util-values...",
            "@deepseek-ai/dsh-llm...",
            "@deepseek-ai/dsh-credentials...",
            "@deepseek-ai/dsh-credentials-local...",
            "@deepseek-ai/dsh-authorization...",
            "@deepseek-ai/dsh-host-webserver...",
            "@deepseek-ai/dsh-typert-protocol...",
            "@deepseek-ai/dsh-deepseek-account...",
        ),
        ts_use_rc_loader=True,
        ts_typeprobe_relaxed_any=True,
        ts_typeprobe_node_types=True,
        ts_typeprobe_exact_optional=False,
        ts_node_flags=("--experimental-transform-types",),
        vitest_extra_args=("--no-file-parallelism", "--maxWorkers=1", "--retry=2"),
        expected_case_steps=(
            ("case_1_config_init_and_state", (1, 2)),
            ("case_2_resolve_token_and_platform_session", (1, 2)),
            ("case_3_profile_balance_notifications_and_expiry", (1, 2)),
            ("case_4_signin_callback_cancel_and_signout", (1, 2)),
        ),
    ),
    "125": PlanSpec(
        plan_id="125",
        lock_key="125",
        map_rel="upstream/maps/packages/llm/llm-deepseek-account/src/index.toml",
        target_module="index",
        target_rel="packages/llm/llm-deepseek-account/src/index.at",
        test_rel="packages/llm/llm-deepseek-account/tests/llm_deepseek_account.spec.at",
        upstream_filter="@deepseek-ai/dsh-llm-deepseek-account...",
        upstream_spec_rel="packages/llm/llm-deepseek-account/tests/config.spec.ts",
        extra_upstream_specs=(
            "packages/llm/llm-deepseek-account/tests/provider.spec.ts",
            "packages/llm/llm-deepseek-account/tests/account-quota.spec.ts",
        ),
        tsconfig_pkg_name="@deepseek-ai/dsh-llm-deepseek-account",
        tsconfig_expected_path="./packages/llm/llm-deepseek-account/src",
        expected_vitest_count=27,
        expected_vitest_pending=0,
        expected_vitest_total_count=27,
        expected_auto_cases=4,
        auto_rt_budget=33_554_432,
        auto_pac_deps=(
            ("cosmokit", "vendor/cosmokit"),
            ("schemastery", "vendor/schemastery"),
            ("cordis", "vendor/cordis"),
            ("dsh_brand", "packages/util/brand"),
            ("dsh_error", "packages/util/error"),
            ("dsh_timeout", "packages/util/timeout"),
            ("util_values", "packages/util/values"),
            ("util_crypto", "packages/util/crypto"),
            ("atomic_write", "packages/util/atomic-write"),
            ("home_paths", "packages/util/home-paths"),
            ("dsh_anonymous_user_id", "packages/identity/anonymous-user-id"),
            ("dsh_typert_protocol", "packages/typert/protocol"),
            ("dsh_llm", "packages/llm/llm"),
            ("dsh_attachment", "packages/attachment/attachment"),
            ("dsh_launch_environment", "packages/util/launch-environment"),
            ("dsh_credentials", "packages/credentials/credentials"),
            ("dsh_authorization", "packages/credentials/authorization"),
            ("dsh_host_webserver", "packages/host/webserver"),
            ("dsh_deepseek_account", "packages/credentials/deepseek-account"),
            ("dsh_llm_deepseek", "packages/llm/llm-deepseek"),
            ("dsh_llm_deepseek_account", "packages/llm/llm-deepseek-account"),
        ),
        forbidden_tokens=("use.rs", "extern \"C\"", "prop_own_value"),
        driver_kind="probe",
        probe_rel="tools/dsh/probes/llm-deepseek-account.ts",
        type_probe_rel="tools/dsh/probes/llm-deepseek-account-types.ts",
        pnpm_filters=(
            "@deepseek-ai/cosmokit...",
            "@deepseek-ai/schemastery...",
            "@deepseek-ai/cordis...",
            "@deepseek-ai/dsh-error...",
            "@deepseek-ai/dsh-timeout...",
            "@deepseek-ai/dsh-llm...",
            "@deepseek-ai/dsh-attachment...",
            "@deepseek-ai/dsh-launch-environment...",
            "@deepseek-ai/dsh-credentials...",
            "@deepseek-ai/dsh-authorization...",
            "@deepseek-ai/dsh-host-webserver...",
            "@deepseek-ai/dsh-deepseek-account...",
            "@deepseek-ai/dsh-anonymous-user-id...",
            "@deepseek-ai/dsh-llm-deepseek...",
            "@deepseek-ai/dsh-llm-deepseek-api-key...",
            "@deepseek-ai/dsh-llm-deepseek-account...",
        ),
        ts_use_rc_loader=True,
        ts_typeprobe_relaxed_any=True,
        ts_typeprobe_node_types=True,
        ts_typeprobe_exact_optional=False,
        ts_node_flags=("--experimental-transform-types",),
        vitest_extra_args=("--no-file-parallelism", "--maxWorkers=1", "--retry=2"),
        expected_case_steps=(
            ("case_1_config_and_overrides", (1, 2)),
            ("case_2_discovery_badges_and_gating", (1, 2)),
            ("case_3_auth_quota_and_401", (1, 2)),
            ("case_4_apply_validation_and_fallback", (1, 2)),
        ),
    ),
    "126": PlanSpec(
        plan_id="126",
        lock_key="126",
        map_rel="upstream/maps/packages/computer-use/computer-use/src/index.toml",
        target_module="index",
        target_rel="packages/computer-use/computer-use/src/index.at",
        test_rel="packages/computer-use/computer-use/tests/dsh_computer_use.spec.at",
        upstream_filter="@deepseek-ai/dsh-computer-use...",
        upstream_spec_rel="packages/computer-use/computer-use/tests/registry.spec.ts",
        tsconfig_pkg_name="@deepseek-ai/dsh-computer-use",
        tsconfig_expected_path="./packages/computer-use/computer-use/src/index.ts",
        expected_vitest_count=2,
        expected_vitest_pending=0,
        expected_vitest_total_count=2,
        expected_auto_cases=4,
        auto_rt_budget=33_554_432,
        auto_pac_deps=(
            ("cosmokit", "vendor/cosmokit"),
            ("cordis", "vendor/cordis"),
            ("dsh_brand", "packages/util/brand"),
            ("dsh_computer_use", "packages/computer-use/computer-use"),
        ),
        forbidden_tokens=("use.rs", "extern \"C\"", "prop_own_value"),
        driver_kind="probe",
        probe_rel="tools/dsh/probes/dsh-computer-use.ts",
        type_probe_rel="tools/dsh/probes/dsh-computer-use-types.ts",
        pnpm_filters=(
            "@deepseek-ai/cosmokit...",
            "@deepseek-ai/cordis...",
            "@deepseek-ai/dsh-brand...",
            "@deepseek-ai/dsh-computer-use...",
        ),
        ts_use_rc_loader=True,
        ts_typeprobe_relaxed_any=True,
        ts_typeprobe_node_types=True,
        ts_typeprobe_exact_optional=False,
        ts_node_flags=("--experimental-transform-types",),
        expected_case_steps=(
            ("case_1_brand_and_initial_state", (1, 2)),
            ("case_2_exclusive_registration_and_conflict", (1, 2)),
            ("case_3_disposal_idempotence_and_reregister", (1, 2)),
            ("case_4_plugin_unload_releases_slot", (1, 2)),
        ),
    ),
    "127": PlanSpec(
        plan_id="127",
        lock_key="127",
        map_rel="upstream/maps/packages/browser-use/browser-use/src/index.toml",
        target_module="index",
        target_rel="packages/browser-use/browser-use/src/index.at",
        test_rel="packages/browser-use/browser-use/tests/dsh_browser_use.spec.at",
        upstream_filter="@deepseek-ai/dsh-browser-use...",
        upstream_spec_rel="packages/browser-use/browser-use/tests/registry.spec.ts",
        tsconfig_pkg_name="@deepseek-ai/dsh-browser-use",
        tsconfig_expected_path="./packages/browser-use/browser-use/src/index.ts",
        expected_vitest_count=2,
        expected_vitest_pending=0,
        expected_vitest_total_count=2,
        expected_auto_cases=4,
        auto_rt_budget=33_554_432,
        auto_pac_deps=(
            ("cosmokit", "vendor/cosmokit"),
            ("cordis", "vendor/cordis"),
            ("dsh_brand", "packages/util/brand"),
            ("dsh_browser_use", "packages/browser-use/browser-use"),
        ),
        forbidden_tokens=("use.rs", "extern \"C\"", "prop_own_value"),
        driver_kind="probe",
        probe_rel="tools/dsh/probes/dsh-browser-use.ts",
        type_probe_rel="tools/dsh/probes/dsh-browser-use-types.ts",
        pnpm_filters=(
            "@deepseek-ai/cosmokit...",
            "@deepseek-ai/cordis...",
            "@deepseek-ai/dsh-brand...",
            "@deepseek-ai/dsh-browser-use...",
        ),
        ts_use_rc_loader=True,
        ts_typeprobe_relaxed_any=True,
        ts_typeprobe_node_types=True,
        ts_typeprobe_exact_optional=False,
        ts_node_flags=("--experimental-transform-types",),
        expected_case_steps=(
            ("case_1_brand_and_initial_state", (1, 2)),
            ("case_2_exclusive_registration_and_conflict", (1, 2)),
            ("case_3_disposal_idempotence_and_reregister", (1, 2)),
            ("case_4_plugin_unload_releases_slot", (1, 2)),
        ),
    ),
    "128": PlanSpec(
        plan_id="128",
        lock_key="128",
        map_rel="upstream/maps/packages/shell/shell-env/src/index.toml",
        target_module="index",
        target_rel="packages/shell/shell-env/src/index.at",
        test_rel="packages/shell/shell-env/tests/dsh_shell_env.spec.at",
        upstream_filter="@deepseek-ai/dsh-shell-env...",
        upstream_spec_rel="packages/shell/shell-env/tests/shell-env.spec.ts",
        tsconfig_pkg_name="@deepseek-ai/dsh-shell-env",
        tsconfig_expected_path="./packages/shell/shell-env/src/index.ts",
        expected_vitest_count=13,
        expected_vitest_pending=0,
        expected_vitest_total_count=13,
        expected_auto_cases=4,
        auto_rt_budget=33_554_432,
        auto_pac_deps=(
            ("cosmokit", "vendor/cosmokit"),
            ("schemastery", "vendor/schemastery"),
            ("cordis", "vendor/cordis"),
            ("dsh_brand", "packages/util/brand"),
            ("dsh_error", "packages/util/error"),
            ("dsh_timeout", "packages/util/timeout"),
            ("util_values", "packages/util/values"),
            ("util_crypto", "packages/util/crypto"),
            ("dsh_typert_protocol", "packages/typert/protocol"),
            ("dsh_http_proxy", "packages/util/http-proxy"),
            ("dsh_subprocess", "packages/subprocess/subprocess"),
            ("dsh_shell", "packages/shell/shell"),
            ("home_paths", "packages/util/home-paths"),
            ("dsh_llm", "packages/llm/llm"),
            ("dsh_shell_env", "packages/shell/shell-env"),
        ),
        forbidden_tokens=("use.rs", "extern \"C\"", "prop_own_value"),
        driver_kind="probe",
        probe_rel="tools/dsh/probes/dsh-shell-env.ts",
        type_probe_rel="tools/dsh/probes/dsh-shell-env-types.ts",
        pnpm_filters=(
            "@deepseek-ai/cosmokit...",
            "@deepseek-ai/schemastery...",
            "@deepseek-ai/cordis...",
            "@deepseek-ai/dsh-error...",
            "@deepseek-ai/dsh-llm...",
            "@deepseek-ai/dsh-agent...",
            "@deepseek-ai/dsh-session...",
            "@deepseek-ai/dsh-tools...",
            "@deepseek-ai/dsh-app-boot...",
            "@deepseek-ai/dsh-home-paths...",
            "@deepseek-ai/dsh-shell...",
            "@deepseek-ai/dsh-shell-env...",
        ),
        ts_use_rc_loader=True,
        ts_typeprobe_relaxed_any=True,
        ts_typeprobe_node_types=True,
        ts_typeprobe_exact_optional=False,
        ts_node_flags=("--experimental-transform-types",),
        expected_case_steps=(
            ("case_1_builtins_session_profile_and_sea", (1, 2)),
            ("case_2_contributors_ordering_and_list", (1, 2)),
            ("case_3_registration_and_runtime_validation", (1, 2)),
            ("case_4_disposal_and_plugin_apply", (1, 2)),
        ),
    ),
    "129": PlanSpec(
        plan_id="129",
        lock_key="129",
        map_rel="upstream/maps/packages/web/web/src/index.toml",
        target_module="index",
        target_rel="packages/web/web/src/index.at",
        test_rel="packages/web/web/tests/dsh_web.spec.at",
        upstream_filter="@deepseek-ai/dsh-web...",
        upstream_spec_rel="packages/web/web/tests/web.spec.ts",
        tsconfig_pkg_name="@deepseek-ai/dsh-web",
        tsconfig_expected_path="./packages/web/web/src",
        expected_vitest_count=45,
        expected_vitest_pending=0,
        expected_vitest_total_count=45,
        expected_auto_cases=4,
        auto_rt_budget=33_554_432,
        auto_pac_deps=(
            ("cosmokit", "vendor/cosmokit"),
            ("schemastery", "vendor/schemastery"),
            ("cordis", "vendor/cordis"),
            ("dsh_brand", "packages/util/brand"),
            ("dsh_error", "packages/util/error"),
            ("dsh_timeout", "packages/util/timeout"),
            ("util_values", "packages/util/values"),
            ("util_crypto", "packages/util/crypto"),
            ("dsh_typert_protocol", "packages/typert/protocol"),
            ("dsh_llm", "packages/llm/llm"),
            ("dsh_web", "packages/web/web"),
        ),
        forbidden_tokens=("use.rs", "extern \"C\"", "prop_own_value"),
        driver_kind="probe",
        probe_rel="tools/dsh/probes/dsh-web.ts",
        type_probe_rel="tools/dsh/probes/dsh-web-types.ts",
        pnpm_filters=(
            "@deepseek-ai/cosmokit...",
            "@deepseek-ai/schemastery...",
            "@deepseek-ai/cordis...",
            "@deepseek-ai/dsh-package-manifest...",
            "@deepseek-ai/dsh-typert-protocol...",
            "@deepseek-ai/dsh-llm...",
            "@deepseek-ai/dsh-web...",
        ),
        ts_use_rc_loader=True,
        ts_typeprobe_relaxed_any=True,
        ts_typeprobe_node_types=True,
        ts_typeprobe_exact_optional=False,
        ts_node_flags=("--experimental-transform-types",),
        expected_case_steps=(
            ("case_1_registration_listing_events_and_hmr", (1, 2)),
            ("case_2_selection_and_route_preference", (1, 2)),
            ("case_3_max_results_and_abort_signal", (1, 2)),
            ("case_4_readiness_env_and_web_error", (1, 2)),
        ),
    ),
    "130": PlanSpec(
        plan_id="130",
        lock_key="130",
        map_rel="upstream/maps/packages/compaction/compaction-tool-result-pruner/src/index.toml",
        target_module="index",
        target_rel="packages/compaction/compaction-tool-result-pruner/src/index.at",
        test_rel="packages/compaction/compaction-tool-result-pruner/tests/dsh_compaction_tool_result_pruner.spec.at",
        upstream_filter="@deepseek-ai/dsh-compaction-tool-result-pruner...",
        upstream_spec_rel="packages/compaction/compaction-tool-result-pruner/tests/tool-result-pruner.spec.ts",
        extra_upstream_specs=(
            "packages/compaction/compaction-tool-result-pruner/tests/loader-composition.spec.ts",
        ),
        tsconfig_pkg_name="@deepseek-ai/dsh-compaction-tool-result-pruner",
        tsconfig_expected_path="./packages/compaction/compaction-tool-result-pruner/src",
        expected_vitest_count=12,
        expected_vitest_pending=0,
        expected_vitest_total_count=12,
        expected_auto_cases=4,
        auto_rt_budget=33_554_432,
        auto_pac_deps=(
            ("cosmokit", "vendor/cosmokit"),
            ("schemastery", "vendor/schemastery"),
            ("cordis", "vendor/cordis"),
            ("dsh_brand", "packages/util/brand"),
            ("dsh_error", "packages/util/error"),
            ("dsh_timeout", "packages/util/timeout"),
            ("util_values", "packages/util/values"),
            ("util_crypto", "packages/util/crypto"),
            ("dsh_typert_protocol", "packages/typert/protocol"),
            ("dsh_llm", "packages/llm/llm"),
            ("dsh_compaction_tool_result_pruner", "packages/compaction/compaction-tool-result-pruner"),
        ),
        forbidden_tokens=("use.rs", "extern \"C\"", "prop_own_value"),
        driver_kind="probe",
        probe_rel="tools/dsh/probes/compaction-tool-result-pruner.ts",
        type_probe_rel="tools/dsh/probes/compaction-tool-result-pruner-types.ts",
        pnpm_filters=(
            "@deepseek-ai/cosmokit...",
            "@deepseek-ai/schemastery...",
            "@deepseek-ai/cordis...",
            "@deepseek-ai/cordis-plugin-include...",
            "@deepseek-ai/cordis-plugin-loader...",
            "@deepseek-ai/dsh-util-values...",
            "@deepseek-ai/dsh-llm...",
            "@deepseek-ai/dsh-session...",
            "@deepseek-ai/dsh-session-projection...",
            "@deepseek-ai/dsh-compaction...",
            "@deepseek-ai/dsh-compaction-image-offload...",
            "@deepseek-ai/dsh-token-meter...",
            "@deepseek-ai/dsh-compaction-tool-result-pruner...",
        ),
        ts_use_rc_loader=True,
        ts_typeprobe_relaxed_any=True,
        ts_typeprobe_node_types=True,
        ts_typeprobe_exact_optional=False,
        ts_node_flags=("--experimental-transform-types",),
        expected_case_steps=(
            ("case_1_config_defaults_and_validation", (1, 2)),
            ("case_2_codepoints_emoji_and_rich_blocks", (1, 2)),
            ("case_3_session_prune_shadow_price_and_idempotence", (1, 2)),
            ("case_4_plugin_mount_and_config_schema", (1, 2)),
        ),
    ),
    "131": PlanSpec(
        plan_id="131",
        lock_key="131",
        map_rel="upstream/maps/packages/deliverables/tool-present/src/index.toml",
        target_module="index",
        target_rel="packages/deliverables/tool-present/src/index.at",
        test_rel="packages/deliverables/tool-present/tests/dsh_tool_present.spec.at",
        upstream_filter="@deepseek-ai/dsh-tool-present...",
        upstream_spec_rel="packages/deliverables/tool-present/tests/present.spec.ts",
        tsconfig_pkg_name="@deepseek-ai/dsh-tool-present",
        tsconfig_expected_path="./packages/deliverables/tool-present/src",
        vitest_exclude_names=(
            (
                "rejects missing, non-file, empty, and excessive inputs",
                "refuses a final symlink to an ordinary file",
            )
            if sys.platform == "win32"
            else ()
        ),
        expected_vitest_count=8 if sys.platform == "win32" else 10,
        expected_vitest_pending=2 if sys.platform == "win32" else 0,
        expected_vitest_total_count=10,
        expected_auto_cases=4,
        auto_rt_budget=33_554_432,
        auto_pac_deps=(
            ("cosmokit", "vendor/cosmokit"),
            ("schemastery", "vendor/schemastery"),
            ("cordis", "vendor/cordis"),
            ("dsh_brand", "packages/util/brand"),
            ("dsh_error", "packages/util/error"),
            ("dsh_timeout", "packages/util/timeout"),
            ("util_values", "packages/util/values"),
            ("util_crypto", "packages/util/crypto"),
            ("dsh_typert_protocol", "packages/typert/protocol"),
            ("dsh_llm", "packages/llm/llm"),
            ("dsh_fs_patch", "packages/fs/fs-patch"),
            ("dsh_sandbox", "packages/sandbox/sandbox"),
            ("dsh_fs", "packages/fs/fs"),
            ("dsh_scope", "packages/core/scope"),
            ("dsh_tools", "packages/core/tools"),
            ("dsh_tool_present", "packages/deliverables/tool-present"),
        ),
        forbidden_tokens=("use.rs", "extern \"C\"", "prop_own_value"),
        driver_kind="probe",
        probe_rel="tools/dsh/probes/dsh-tool-present.ts",
        type_probe_rel="tools/dsh/probes/dsh-tool-present-types.ts",
        pnpm_filters=(
            "@deepseek-ai/cosmokit...",
            "@deepseek-ai/schemastery...",
            "@deepseek-ai/cordis...",
            "@deepseek-ai/dsh-agent...",
            "@deepseek-ai/dsh-agent-loop-testkit...",
            "@deepseek-ai/dsh-fs...",
            "@deepseek-ai/dsh-fs-local...",
            "@deepseek-ai/dsh-llm...",
            "@deepseek-ai/dsh-scope...",
            "@deepseek-ai/dsh-session...",
            "@deepseek-ai/dsh-session-projection...",
            "@deepseek-ai/dsh-system-prompt...",
            "@deepseek-ai/dsh-tool-executor-native...",
            "@deepseek-ai/dsh-tool-testkit...",
            "@deepseek-ai/dsh-tools...",
            "@deepseek-ai/dsh-working-directory...",
            "@deepseek-ai/dsh-tool-present...",
        ),
        ts_use_rc_loader=True,
        ts_typeprobe_relaxed_any=True,
        ts_typeprobe_node_types=True,
        ts_typeprobe_exact_optional=False,
        ts_node_flags=("--experimental-transform-types",),
        expected_case_steps=(
            ("case_1_config_validation_and_render", (1, 2)),
            ("case_2_present_commit_and_error_suppression", (1, 2)),
            ("case_3_context_and_arg_rejections", (1, 2)),
            ("case_4_fs_and_abort_rejections", (1, 2)),
        ),
    ),
    "132": PlanSpec(
        plan_id="132",
        lock_key="132",
        map_rel="upstream/maps/packages/host/directory-picker/src/index.toml",
        target_module="index",
        target_rel="packages/host/directory-picker/src/index.at",
        test_rel="packages/host/directory-picker/tests/dsh_host_directory_picker.spec.at",
        upstream_filter="@deepseek-ai/dsh-host-directory-picker...",
        upstream_spec_rel="packages/host/directory-picker/tests/seam.spec.ts",
        tsconfig_pkg_name="@deepseek-ai/dsh-host-directory-picker",
        tsconfig_expected_path="./packages/host/directory-picker/src",
        expected_vitest_count=2,
        expected_vitest_pending=0,
        expected_vitest_total_count=2,
        expected_auto_cases=4,
        auto_rt_budget=33_554_432,
        auto_pac_deps=(
            ("cosmokit", "vendor/cosmokit"),
            ("schemastery", "vendor/schemastery"),
            ("cordis", "vendor/cordis"),
            ("dsh_brand", "packages/util/brand"),
            ("dsh_error", "packages/util/error"),
            ("dsh_timeout", "packages/util/timeout"),
            ("util_values", "packages/util/values"),
            ("util_crypto", "packages/util/crypto"),
            ("dsh_typert_protocol", "packages/typert/protocol"),
            ("dsh_llm", "packages/llm/llm"),
            ("dsh_host_directory_picker", "packages/host/directory-picker"),
        ),
        forbidden_tokens=("use.rs", "extern \"C\"", "prop_own_value"),
        driver_kind="probe",
        probe_rel="tools/dsh/probes/dsh-host-directory-picker.ts",
        type_probe_rel="tools/dsh/probes/dsh-host-directory-picker-types.ts",
        pnpm_filters=(
            "@deepseek-ai/cosmokit...",
            "@deepseek-ai/cordis...",
            "@deepseek-ai/dsh-host-directory-picker...",
        ),
        ts_use_rc_loader=True,
        ts_typeprobe_relaxed_any=True,
        ts_typeprobe_node_types=True,
        ts_typeprobe_exact_optional=False,
        ts_node_flags=("--experimental-transform-types",),
        expected_case_steps=(
            ("case_1_error_taxonomy_and_fields", (1, 2)),
            ("case_2_subclass_mount_and_capability", (1, 2)),
            ("case_3_fiber_disposal_and_cleanup", (1, 2)),
            ("case_4_duplicate_and_default_export", (1, 2)),
        ),
    ),
    "133": PlanSpec(
        plan_id="133",
        lock_key="133",
        map_rel="upstream/maps/packages/workflow/workflow/src/index.toml",
        target_module="index",
        target_rel="packages/workflow/workflow/src/index.at",
        test_rel="packages/workflow/workflow/tests/dsh_workflow.spec.at",
        upstream_filter="@deepseek-ai/dsh-workflow...",
        upstream_spec_rel="packages/workflow/workflow/tests/workflow.spec.ts",
        tsconfig_pkg_name="@deepseek-ai/dsh-workflow",
        tsconfig_expected_path="./packages/workflow/workflow/src",
        expected_vitest_count=9,
        expected_vitest_pending=0,
        expected_vitest_total_count=9,
        expected_auto_cases=4,
        auto_rt_budget=33_554_432,
        auto_pac_deps=(
            ("cosmokit", "vendor/cosmokit"),
            ("schemastery", "vendor/schemastery"),
            ("cordis", "vendor/cordis"),
            ("dsh_brand", "packages/util/brand"),
            ("dsh_error", "packages/util/error"),
            ("dsh_timeout", "packages/util/timeout"),
            ("util_values", "packages/util/values"),
            ("util_crypto", "packages/util/crypto"),
            ("dsh_typert_protocol", "packages/typert/protocol"),
            ("dsh_llm", "packages/llm/llm"),
            ("dsh_workflow", "packages/workflow/workflow"),
        ),
        forbidden_tokens=("use.rs", "extern \"C\"", "prop_own_value"),
        driver_kind="probe",
        probe_rel="tools/dsh/probes/dsh-workflow.ts",
        type_probe_rel="tools/dsh/probes/dsh-workflow-types.ts",
        pnpm_filters=(
            "@deepseek-ai/cosmokit...",
            "@deepseek-ai/cordis...",
            "@deepseek-ai/dsh-agent...",
            "@deepseek-ai/dsh-brand...",
            "@deepseek-ai/dsh-llm...",
            "@deepseek-ai/dsh-session...",
            "@deepseek-ai/dsh-workflow...",
        ),
        ts_use_rc_loader=True,
        ts_typeprobe_relaxed_any=True,
        ts_typeprobe_node_types=True,
        ts_typeprobe_exact_optional=False,
        ts_node_flags=("--experimental-transform-types",),
        expected_case_steps=(
            ("case_1_brand_and_workflow_error", (1, 2)),
            ("case_2_mount_dispose_and_default", (1, 2)),
            ("case_3_emit_payload_tuple", (1, 2)),
            ("case_4_listener_failure_containment", (1, 2)),
        ),
    ),
    "134": PlanSpec(
        plan_id="134",
        lock_key="134",
        map_rel="upstream/maps/packages/compaction/command-compact/src/index.toml",
        target_module="index",
        target_rel="packages/compaction/command-compact/src/index.at",
        test_rel="packages/compaction/command-compact/tests/dsh_command_compact.spec.at",
        upstream_filter="@deepseek-ai/dsh-command-compact...",
        upstream_spec_rel="packages/compaction/command-compact/tests/command-compact.spec.ts",
        extra_upstream_specs=(
            "packages/compaction/command-compact/tests/loader-composition.spec.ts",
        ),
        tsconfig_pkg_name="@deepseek-ai/dsh-command-compact",
        tsconfig_expected_path="./packages/compaction/command-compact/src",
        expected_vitest_count=12,
        expected_vitest_pending=0,
        expected_vitest_total_count=12,
        expected_auto_cases=4,
        auto_rt_budget=33_554_432,
        auto_pac_deps=(
            ("cosmokit", "vendor/cosmokit"),
            ("schemastery", "vendor/schemastery"),
            ("cordis", "vendor/cordis"),
            ("dsh_brand", "packages/util/brand"),
            ("dsh_error", "packages/util/error"),
            ("dsh_timeout", "packages/util/timeout"),
            ("util_values", "packages/util/values"),
            ("util_crypto", "packages/util/crypto"),
            ("dsh_typert_protocol", "packages/typert/protocol"),
            ("dsh_scope", "packages/core/scope"),
            ("dsh_llm", "packages/llm/llm"),
            ("dsh_session", "packages/core/session"),
            ("dsh_attachment", "packages/attachment/attachment"),
            ("dsh_commands", "packages/interaction/commands"),
            ("dsh_compaction", "packages/compaction/compaction"),
            ("dsh_command_compact", "packages/compaction/command-compact"),
        ),
        forbidden_tokens=("use.rs", "extern \"C\"", "prop_own_value"),
        driver_kind="probe",
        probe_rel="tools/dsh/probes/dsh-command-compact.ts",
        type_probe_rel="tools/dsh/probes/dsh-command-compact-types.ts",
        pnpm_filters=(
            "@deepseek-ai/cosmokit...",
            "@deepseek-ai/cordis...",
            "@deepseek-ai/cordis-plugin-include...",
            "@deepseek-ai/cordis-plugin-loader...",
            "@deepseek-ai/dsh-agent...",
            "@deepseek-ai/dsh-commands...",
            "@deepseek-ai/dsh-compaction...",
            "@deepseek-ai/dsh-llm...",
            "@deepseek-ai/dsh-session...",
            "@deepseek-ai/dsh-command-compact...",
        ),
        ts_use_rc_loader=True,
        ts_typeprobe_relaxed_any=True,
        ts_typeprobe_node_types=True,
        ts_typeprobe_exact_optional=False,
        ts_node_flags=("--experimental-transform-types",),
        expected_case_steps=(
            ("case_1_meta_args_and_null_result", (1, 2)),
            ("case_2_success_accounting", (1, 2)),
            ("case_3_error_mapping_and_rethrow", (1, 2)),
            ("case_4_lifo_dispose_and_drain", (1, 2)),
        ),
    ),
    "135": PlanSpec(
        plan_id="135",
        lock_key="135",
        map_rel="upstream/maps/packages/deliverables/deliverable-file-references/src/index.toml",
        target_module="index",
        target_rel="packages/deliverables/deliverable-file-references/src/index.at",
        test_rel="packages/deliverables/deliverable-file-references/tests/dsh_deliverable_file_references.spec.at",
        upstream_filter="@deepseek-ai/dsh-deliverable-file-references...",
        upstream_spec_rel="packages/deliverables/deliverable-file-references/tests/prompt.spec.ts",
        tsconfig_pkg_name="@deepseek-ai/dsh-deliverable-file-references",
        tsconfig_expected_path="./packages/deliverables/deliverable-file-references/src",
        expected_vitest_count=1,
        expected_vitest_pending=0,
        expected_vitest_total_count=1,
        expected_auto_cases=4,
        auto_rt_budget=33_554_432,
        auto_pac_deps=(
            ("cosmokit", "vendor/cosmokit"),
            ("schemastery", "vendor/schemastery"),
            ("cordis", "vendor/cordis"),
            ("dsh_scope", "packages/core/scope"),
            ("dsh_system_prompt", "packages/core/system-prompt"),
            ("dsh_deliverable_file_references", "packages/deliverables/deliverable-file-references"),
        ),
        forbidden_tokens=("use.rs", "extern \"C\"", "prop_own_value"),
        driver_kind="probe",
        probe_rel="tools/dsh/probes/dsh-deliverable-file-references.ts",
        type_probe_rel="tools/dsh/probes/dsh-deliverable-file-references-types.ts",
        pnpm_filters=(
            "@deepseek-ai/cosmokit...",
            "@deepseek-ai/cordis...",
            "@deepseek-ai/dsh-system-prompt...",
            "@deepseek-ai/dsh-deliverable-file-references...",
        ),
        ts_use_rc_loader=True,
        ts_typeprobe_relaxed_any=True,
        ts_typeprobe_node_types=True,
        ts_typeprobe_exact_optional=False,
        ts_node_flags=("--experimental-transform-types",),
        expected_case_steps=(
            ("case_1_metadata_and_inject", (1, 2)),
            ("case_2_mount_and_section", (1, 2)),
            ("case_3_section_ordering", (1, 2)),
            ("case_4_dispose_unmounts_section", (1, 2)),
        ),
    ),
    "136": PlanSpec(
        plan_id="136",
        lock_key="136",
        map_rel="upstream/maps/packages/preset/persona/src/index.toml",
        target_module="index",
        target_rel="packages/preset/persona/src/index.at",
        test_rel="packages/preset/persona/tests/dsh_persona.spec.at",
        upstream_filter="@deepseek-ai/dsh-persona...",
        upstream_spec_rel="packages/preset/persona/tests/persona.spec.ts",
        tsconfig_pkg_name="@deepseek-ai/dsh-persona",
        tsconfig_expected_path="./packages/preset/persona/src",
        expected_vitest_count=12,
        expected_vitest_pending=0,
        expected_vitest_total_count=12,
        expected_auto_cases=4,
        auto_rt_budget=33_554_432,
        auto_pac_deps=(
            ("cosmokit", "vendor/cosmokit"),
            ("schemastery", "vendor/schemastery"),
            ("cordis", "vendor/cordis"),
            ("dsh_scope", "packages/core/scope"),
            ("dsh_system_prompt", "packages/core/system-prompt"),
            ("dsh_persona", "packages/preset/persona"),
        ),
        forbidden_tokens=("use.rs", "extern \"C\"", "prop_own_value"),
        driver_kind="probe",
        probe_rel="tools/dsh/probes/dsh-persona.ts",
        type_probe_rel="tools/dsh/probes/dsh-persona-types.ts",
        pnpm_filters=(
            "@deepseek-ai/cosmokit...",
            "@deepseek-ai/cordis...",
            "@deepseek-ai/dsh-scope...",
            "@deepseek-ai/dsh-system-prompt...",
            "@deepseek-ai/dsh-persona...",
        ),
        ts_use_rc_loader=True,
        ts_typeprobe_relaxed_any=True,
        ts_typeprobe_node_types=True,
        ts_typeprobe_exact_optional=False,
        ts_node_flags=("--experimental-transform-types",),
        expected_case_steps=(
            ("case_1_metadata_schema_and_unscoped_reject", (1, 2)),
            ("case_2_scoped_shadow_interpolate_and_dispose", (1, 2)),
            ("case_3_complete_and_empty_shadow", (1, 2)),
            ("case_4_runtime_context_suppression_and_direct_apply", (1, 2)),
        ),
    ),
    "137": PlanSpec(
        plan_id="137",
        lock_key="137",
        map_rel="upstream/maps/packages/preset/agent-preset/src/index.toml",
        target_module="index",
        target_rel="packages/preset/agent-preset/src/index.at",
        test_rel="packages/preset/agent-preset/tests/dsh_agent_preset.spec.at",
        upstream_filter="@deepseek-ai/dsh-agent-preset...",
        upstream_spec_rel="packages/preset/agent-preset/tests/skills.spec.ts",
        tsconfig_pkg_name="@deepseek-ai/dsh-agent-preset",
        tsconfig_expected_path="./packages/preset/agent-preset/src",
        expected_vitest_count=13,
        expected_vitest_pending=1,
        expected_vitest_total_count=14,
        expected_auto_cases=4,
        auto_rt_budget=33_554_432,
        auto_pac_deps=(
            ("cosmokit", "vendor/cosmokit"),
            ("schemastery", "vendor/schemastery"),
            ("cordis", "vendor/cordis"),
            ("loader", "vendor/loader"),
            ("dsh_agent_preset", "packages/preset/agent-preset"),
        ),
        forbidden_tokens=("use.rs", "extern \"C\"", "prop_own_value"),
        driver_kind="probe",
        probe_rel="tools/dsh/probes/dsh-agent-preset.ts",
        type_probe_rel="tools/dsh/probes/dsh-agent-preset-types.ts",
        pnpm_filters=(
            "@deepseek-ai/cosmokit...",
            "@deepseek-ai/cordis...",
            "@deepseek-ai/cordis-plugin-loader...",
            "@deepseek-ai/dsh-agent-preset-registry...",
            "@deepseek-ai/dsh-agent-preset...",
        ),
        ts_use_rc_loader=True,
        ts_typeprobe_relaxed_any=True,
        ts_typeprobe_node_types=True,
        ts_typeprobe_exact_optional=False,
        ts_node_flags=("--experimental-transform-types",),
        expected_case_steps=(
            ("case_1_static_metadata_and_entry_group", (1, 2)),
            ("case_2_mount_registers_preset_and_disposes", (1, 2)),
            ("case_3_register_rejection_fails_fiber", (1, 2)),
            ("case_4_multiple_presets_independent_lifecycle", (1, 2)),
        ),
    ),
    "138": PlanSpec(
        plan_id="138",
        lock_key="138",
        map_rel="upstream/maps/packages/session/tool-working-directory/src/index.toml",
        target_module="index",
        target_rel="packages/session/tool-working-directory/src/index.at",
        test_rel="packages/session/tool-working-directory/tests/dsh_tool_working_directory.spec.at",
        upstream_filter="@deepseek-ai/dsh-tool-working-directory...",
        upstream_spec_rel="",
        tsconfig_pkg_name="@deepseek-ai/dsh-tool-working-directory",
        tsconfig_expected_path="./packages/session/tool-working-directory/src",
        expected_vitest_count=0,
        expected_vitest_pending=0,
        expected_vitest_total_count=0,
        expected_auto_cases=4,
        auto_rt_budget=33_554_432,
        auto_pac_deps=(
            ("cosmokit", "vendor/cosmokit"),
            ("schemastery", "vendor/schemastery"),
            ("cordis", "vendor/cordis"),
            ("dsh_brand", "packages/util/brand"),
            ("dsh_error", "packages/util/error"),
            ("dsh_timeout", "packages/util/timeout"),
            ("util_values", "packages/util/values"),
            ("util_crypto", "packages/util/crypto"),
            ("dsh_typert_protocol", "packages/typert/protocol"),
            ("dsh_scope", "packages/core/scope"),
            ("dsh_llm", "packages/llm/llm"),
            ("dsh_session", "packages/core/session"),
            ("dsh_session_projection", "packages/session/session-projection"),
            ("dsh_system_prompt", "packages/core/system-prompt"),
            ("dsh_agent", "packages/core/agent"),
            ("dsh_tools", "packages/core/tools"),
            ("dsh_tool_working_directory", "packages/session/tool-working-directory"),
        ),
        forbidden_tokens=("use.rs", "extern \"C\"", "prop_own_value"),
        driver_kind="probe",
        probe_rel="tools/dsh/probes/dsh-tool-working-directory.ts",
        type_probe_rel="tools/dsh/probes/dsh-tool-working-directory-types.ts",
        pnpm_filters=(
            "@deepseek-ai/cosmokit...",
            "@deepseek-ai/cordis...",
            "@deepseek-ai/dsh-tools...",
            "@deepseek-ai/dsh-working-directory...",
            "@deepseek-ai/dsh-tool-working-directory...",
        ),
        ts_use_rc_loader=True,
        ts_typeprobe_relaxed_any=True,
        ts_typeprobe_node_types=True,
        ts_typeprobe_exact_optional=False,
        ts_node_flags=("--experimental-transform-types",),
        expected_case_steps=(
            ("case_1_metadata_and_tool_schema", (1, 2)),
            ("case_2_ensure_and_set_paths", (1, 2)),
            ("case_3_missing_agent_and_empty_cd_errors", (1, 2)),
            ("case_4_dispose_unregisters_tool", (1, 2)),
        ),
    ),
    "139": PlanSpec(
        plan_id="139",
        lock_key="139",
        map_rel="upstream/maps/packages/interaction/tool-ask-user/src/index.toml",
        target_module="index",
        target_rel="packages/interaction/tool-ask-user/src/index.at",
        test_rel="packages/interaction/tool-ask-user/tests/dsh_tool_ask_user.spec.at",
        upstream_filter="@deepseek-ai/dsh-tool-ask-user...",
        upstream_spec_rel="packages/interaction/tool-ask-user/tests/tool-ask-user.spec.ts",
        tsconfig_pkg_name="@deepseek-ai/dsh-tool-ask-user",
        tsconfig_expected_path="./packages/interaction/tool-ask-user/src",
        expected_vitest_count=24,
        expected_vitest_pending=0,
        expected_vitest_total_count=24,
        expected_auto_cases=4,
        auto_rt_budget=33_554_432,
        auto_pac_deps=(
            ("cosmokit", "vendor/cosmokit"),
            ("schemastery", "vendor/schemastery"),
            ("cordis", "vendor/cordis"),
            ("dsh_brand", "packages/util/brand"),
            ("dsh_error", "packages/util/error"),
            ("dsh_timeout", "packages/util/timeout"),
            ("util_values", "packages/util/values"),
            ("util_crypto", "packages/util/crypto"),
            ("dsh_typert_protocol", "packages/typert/protocol"),
            ("dsh_llm", "packages/llm/llm"),
            ("dsh_scope", "packages/core/scope"),
            ("dsh_session", "packages/core/session"),
            ("dsh_session_projection", "packages/session/session-projection"),
            ("dsh_system_prompt", "packages/core/system-prompt"),
            ("dsh_agent", "packages/core/agent"),
            ("dsh_tools", "packages/core/tools"),
            ("dsh_user_questions", "packages/interaction/user-questions"),
            ("dsh_tool_ask_user", "packages/interaction/tool-ask-user"),
        ),
        forbidden_tokens=("use.rs", "extern \"C\"", "prop_own_value"),
        driver_kind="probe",
        probe_rel="tools/dsh/probes/dsh-tool-ask-user.ts",
        type_probe_rel="tools/dsh/probes/dsh-tool-ask-user-types.ts",
        pnpm_filters=(
            "@deepseek-ai/cosmokit...",
            "@deepseek-ai/cordis...",
            "@deepseek-ai/dsh-agent...",
            "@deepseek-ai/dsh-tools...",
            "@deepseek-ai/dsh-user-questions...",
            "@deepseek-ai/dsh-tool-ask-user...",
        ),
        ts_use_rc_loader=True,
        ts_typeprobe_relaxed_any=True,
        ts_typeprobe_node_types=True,
        ts_typeprobe_exact_optional=False,
        ts_node_flags=("--experimental-transform-types",),
        expected_case_steps=(
            ("case_1_metadata_config_and_legacy_schema", (1, 2)),
            ("case_2_legacy_execute_and_dispose", (1, 2)),
            ("case_3_timed_schema_answer_and_pending", (1, 2)),
            ("case_4_timed_indefinite_and_validation_errors", (1, 2)),
        ),
    ),
    "140": PlanSpec(
        plan_id="140",
        lock_key="140",
        map_rel="upstream/maps/packages/storage/storage-json/src/index.toml",
        target_module="index",
        target_rel="packages/storage/storage-json/src/index.at",
        test_rel="packages/storage/storage-json/tests/dsh_storage_json.spec.at",
        upstream_filter="@deepseek-ai/dsh-storage-json...",
        upstream_spec_rel="packages/storage/storage-json/tests/json-backend.spec.ts",
        extra_upstream_specs=(
            "packages/storage/storage-json/tests/per-record-batch.spec.ts",
        ),
        tsconfig_pkg_name="@deepseek-ai/dsh-storage-json",
        tsconfig_expected_path="./packages/storage/storage-json/src",
        expected_vitest_count=58,
        expected_vitest_pending=0,
        expected_vitest_total_count=58,
        expected_auto_cases=4,
        auto_rt_budget=33_554_432,
        auto_pac_deps=(
            ("cosmokit", "vendor/cosmokit"),
            ("schemastery", "vendor/schemastery"),
            ("cordis", "vendor/cordis"),
            ("dsh_storage", "packages/storage/storage"),
            ("dsh_storage_json", "packages/storage/storage-json"),
        ),
        forbidden_tokens=("use.rs", "extern \"C\"", "prop_own_value"),
        driver_kind="probe",
        probe_rel="tools/dsh/probes/dsh-storage-json.ts",
        type_probe_rel="tools/dsh/probes/dsh-storage-json-types.ts",
        pnpm_filters=(
            "@deepseek-ai/cosmokit...",
            "@deepseek-ai/cordis...",
            "@deepseek-ai/dsh-storage...",
            "@deepseek-ai/dsh-storage-json...",
        ),
        ts_use_rc_loader=True,
        ts_typeprobe_relaxed_any=True,
        ts_typeprobe_node_types=True,
        ts_typeprobe_exact_optional=False,
        ts_node_flags=("--experimental-transform-types",),
        expected_case_steps=(
            ("case_1_format_single_and_per_record", (1, 2)),
            ("case_2_single_layout_crud_reopen_and_guards", (1, 2)),
            ("case_3_per_record_layout_legacy_bootstrap_and_backup", (1, 2)),
            ("case_4_cordis_plugin_lifecycle_and_validation", (1, 2)),
        ),
    ),
    "141": PlanSpec(
        plan_id="141",
        lock_key="141",
        map_rel="upstream/maps/packages/skill/tool-skill/src/index.toml",
        target_module="index",
        target_rel="packages/skill/tool-skill/src/index.at",
        test_rel="packages/skill/tool-skill/tests/dsh_tool_skill.spec.at",
        upstream_filter="@deepseek-ai/dsh-tool-skill...",
        upstream_spec_rel="packages/skill/tool-skill/tests/tool-skill.spec.ts",
        tsconfig_pkg_name="@deepseek-ai/dsh-tool-skill",
        tsconfig_expected_path="./packages/skill/tool-skill/src",
        expected_vitest_count=34,
        expected_vitest_pending=0,
        expected_vitest_total_count=34,
        expected_auto_cases=4,
        auto_rt_budget=33_554_432,
        auto_pac_deps=(
            ("cosmokit", "vendor/cosmokit"),
            ("schemastery", "vendor/schemastery"),
            ("cordis", "vendor/cordis"),
            ("dsh_brand", "packages/util/brand"),
            ("dsh_error", "packages/util/error"),
            ("dsh_timeout", "packages/util/timeout"),
            ("util_values", "packages/util/values"),
            ("util_crypto", "packages/util/crypto"),
            ("dsh_typert_protocol", "packages/typert/protocol"),
            ("dsh_llm", "packages/llm/llm"),
            ("dsh_scope", "packages/core/scope"),
            ("dsh_session", "packages/core/session"),
            ("dsh_tools", "packages/core/tools"),
            ("dsh_skill", "packages/skill/skill"),
            ("dsh_tool_skill", "packages/skill/tool-skill"),
        ),
        forbidden_tokens=("use.rs", "extern \"C\"", "prop_own_value"),
        driver_kind="probe",
        probe_rel="tools/dsh/probes/dsh-tool-skill.ts",
        type_probe_rel="tools/dsh/probes/dsh-tool-skill-types.ts",
        pnpm_filters=(
            "@deepseek-ai/cosmokit...",
            "@deepseek-ai/cordis...",
            "@deepseek-ai/dsh-llm...",
            "@deepseek-ai/dsh-session...",
            "@deepseek-ai/dsh-agent...",
            "@deepseek-ai/dsh-tools...",
            "@deepseek-ai/dsh-skill...",
            "@deepseek-ai/dsh-tool-skill...",
        ),
        ts_use_rc_loader=True,
        ts_typeprobe_relaxed_any=True,
        ts_typeprobe_node_types=True,
        ts_typeprobe_exact_optional=False,
        ts_node_flags=("--experimental-transform-types",),
        expected_case_steps=(
            ("case_1_metadata_config_and_tool_execution", (1, 2)),
            ("case_2_user_slash_gesture_and_rejection", (1, 2)),
            ("case_3_catalog_initial_dedup_update_and_incomplete", (1, 2)),
            ("case_4_tool_visibility_shadow_and_order", (1, 2)),
        ),
    ),
    "142": PlanSpec(
        plan_id="142",
        lock_key="142",
        map_rel="upstream/maps/packages/jobs/tool-jobs/src/index.toml",
        target_module="index",
        target_rel="packages/jobs/tool-jobs/src/index.at",
        test_rel="packages/jobs/tool-jobs/tests/dsh_tool_jobs.spec.at",
        upstream_filter="@deepseek-ai/dsh-tool-jobs...",
        upstream_spec_rel="packages/jobs/tool-jobs/tests/tool-jobs.spec.ts",
        extra_upstream_specs=(
            "packages/jobs/tool-jobs/tests/steer-wait.spec.ts",
        ),
        tsconfig_pkg_name="@deepseek-ai/dsh-tool-jobs",
        tsconfig_expected_path="./packages/jobs/tool-jobs/src",
        expected_vitest_count=88,
        expected_vitest_pending=0,
        expected_vitest_total_count=88,
        expected_auto_cases=4,
        auto_rt_budget=33_554_432,
        auto_pac_deps=(
            ("cosmokit", "vendor/cosmokit"),
            ("schemastery", "vendor/schemastery"),
            ("cordis", "vendor/cordis"),
            ("dsh_brand", "packages/util/brand"),
            ("dsh_error", "packages/util/error"),
            ("dsh_timeout", "packages/util/timeout"),
            ("util_values", "packages/util/values"),
            ("util_crypto", "packages/util/crypto"),
            ("dsh_typert_protocol", "packages/typert/protocol"),
            ("dsh_llm", "packages/llm/llm"),
            ("dsh_output_retention", "packages/util/output-retention"),
            ("dsh_scope", "packages/core/scope"),
            ("dsh_tools", "packages/core/tools"),
            ("dsh_jobs", "packages/jobs/jobs"),
            ("dsh_system_prompt", "packages/core/system-prompt"),
            ("dsh_tool_jobs", "packages/jobs/tool-jobs"),
        ),
        forbidden_tokens=("use.rs", "extern \"C\"", "prop_own_value"),
        driver_kind="probe",
        probe_rel="tools/dsh/probes/dsh-tool-jobs.ts",
        type_probe_rel="tools/dsh/probes/dsh-tool-jobs-types.ts",
        pnpm_filters=(
            "@deepseek-ai/cosmokit...",
            "@deepseek-ai/cordis...",
            "@deepseek-ai/dsh-llm...",
            "@deepseek-ai/dsh-output-retention...",
            "@deepseek-ai/dsh-system-prompt...",
            "@deepseek-ai/dsh-agent...",
            "@deepseek-ai/dsh-tools...",
            "@deepseek-ai/dsh-jobs...",
            "@deepseek-ai/dsh-tool-jobs...",
        ),
        ts_use_rc_loader=True,
        ts_typeprobe_relaxed_any=True,
        ts_typeprobe_node_types=True,
        ts_typeprobe_exact_optional=False,
        ts_node_flags=("--experimental-transform-types",),
        expected_case_steps=(
            ("case_1_render_and_config_validation", (1, 2)),
            ("case_2_tools_output_list_kill_and_finalize", (1, 2)),
            ("case_3_settlement_delivery_inline_budget_and_withdraw", (1, 2)),
            ("case_4_wait_steer_release_and_suppression", (1, 2)),
        ),
    ),
    "143": PlanSpec(
        plan_id="143",
        lock_key="143",
        map_rel="upstream/maps/packages/compaction/compaction-basic/src/summarizer.toml",
        target_module="summarizer",
        target_rel="packages/compaction/compaction-basic/src/summarizer.at",
        test_rel="packages/compaction/compaction-basic/tests/dsh_compaction_basic_core.spec.at",
        upstream_filter="@deepseek-ai/dsh-compaction-basic...",
        upstream_spec_rel="packages/compaction/compaction-basic/tests/compaction-basic.spec.ts",
        tsconfig_pkg_name="@deepseek-ai/dsh-compaction-basic",
        tsconfig_expected_path="./packages/compaction/compaction-basic/src",
        expected_vitest_count=122,
        expected_vitest_pending=0,
        expected_vitest_total_count=122,
        expected_auto_cases=4,
        auto_rt_budget=33_554_432,
        auto_pac_deps=(
            ("cosmokit", "vendor/cosmokit"),
            ("schemastery", "vendor/schemastery"),
            ("cordis", "vendor/cordis"),
            ("dsh_brand", "packages/util/brand"),
            ("dsh_error", "packages/util/error"),
            ("dsh_timeout", "packages/util/timeout"),
            ("util_values", "packages/util/values"),
            ("util_crypto", "packages/util/crypto"),
            ("dsh_typert_protocol", "packages/typert/protocol"),
            ("dsh_llm", "packages/llm/llm"),
            ("dsh_compaction_basic", "packages/compaction/compaction-basic"),
        ),
        forbidden_tokens=("use.rs", "extern \"C\"", "prop_own_value"),
        driver_kind="probe",
        probe_rel="tools/dsh/probes/dsh-compaction-basic-core.ts",
        type_probe_rel="tools/dsh/probes/dsh-compaction-basic-core-types.ts",
        pnpm_filters=(
            "@deepseek-ai/cosmokit...",
            "@deepseek-ai/cordis...",
            "@deepseek-ai/dsh-util-values...",
            "@deepseek-ai/dsh-llm...",
            "@deepseek-ai/dsh-compaction-basic...",
        ),
        ts_use_rc_loader=True,
        ts_typeprobe_relaxed_any=True,
        ts_typeprobe_node_types=True,
        ts_typeprobe_exact_optional=False,
        ts_node_flags=("--experimental-transform-types",),
        expected_case_steps=(
            ("case_1_resolve_config_defaults_and_overrides", (1, 2)),
            ("case_2_resolve_config_validation_errors", (1, 2)),
            ("case_3_target_policy_and_compact_spec", (1, 2)),
            ("case_4_frame_and_summarize_with_llm", (1, 2)),
        ),
    ),
    "144": PlanSpec(
        plan_id="144",
        lock_key="144",
        map_rel="upstream/maps/packages/compaction/compaction-basic/src/index.toml",
        target_module="index",
        target_rel="packages/compaction/compaction-basic/src/index.at",
        test_rel="packages/compaction/compaction-basic/tests/dsh_compaction_basic.spec.at",
        upstream_filter="@deepseek-ai/dsh-compaction-basic...",
        upstream_spec_rel="packages/compaction/compaction-basic/tests/compaction-basic.spec.ts",
        extra_upstream_specs=(
            "packages/compaction/compaction-basic/tests/compaction-loop-repro.spec.ts",
            "packages/compaction/compaction-basic/tests/loader-composition.spec.ts",
            "packages/compaction/compaction-basic/tests/manual-compaction.spec.ts",
            "packages/compaction/compaction-basic/tests/runtime-context-admission.spec.ts",
        ),
        tsconfig_pkg_name="@deepseek-ai/dsh-compaction-basic",
        tsconfig_expected_path="./packages/compaction/compaction-basic/src",
        expected_vitest_count=169,
        expected_vitest_pending=0,
        expected_vitest_total_count=169,
        expected_auto_cases=5,
        auto_rt_budget=33_554_432,
        auto_pac_deps=(
            ("cosmokit", "vendor/cosmokit"),
            ("schemastery", "vendor/schemastery"),
            ("cordis", "vendor/cordis"),
            ("dsh_brand", "packages/util/brand"),
            ("dsh_error", "packages/util/error"),
            ("dsh_timeout", "packages/util/timeout"),
            ("util_values", "packages/util/values"),
            ("util_crypto", "packages/util/crypto"),
            ("dsh_scope", "packages/core/scope"),
            ("dsh_typert_protocol", "packages/typert/protocol"),
            ("dsh_llm", "packages/llm/llm"),
            ("dsh_session", "packages/core/session"),
            ("dsh_compaction", "packages/compaction/compaction"),
            ("dsh_compaction_basic", "packages/compaction/compaction-basic"),
        ),
        forbidden_tokens=("use.rs", "extern \"C\"", "prop_own_value"),
        driver_kind="probe",
        probe_rel="tools/dsh/probes/dsh-compaction-basic.ts",
        type_probe_rel="tools/dsh/probes/dsh-compaction-basic-types.ts",
        pnpm_filters=(
            "@deepseek-ai/cosmokit...",
            "@deepseek-ai/cordis...",
            "@deepseek-ai/dsh-util-values...",
            "@deepseek-ai/dsh-llm...",
            "@deepseek-ai/dsh-session...",
            "@deepseek-ai/dsh-compaction...",
            "@deepseek-ai/dsh-compaction-basic...",
        ),
        ts_use_rc_loader=True,
        ts_typeprobe_relaxed_any=True,
        ts_typeprobe_node_types=True,
        ts_typeprobe_exact_optional=False,
        ts_node_flags=("--experimental-transform-types",),
        expected_case_steps=(
            ("case_1_select_compactable_range", (1, 2)),
            ("case_2_compact_surface_region_and_lock", (1, 2)),
            ("case_3_auto_listeners_and_dedup", (1, 2)),
            ("case_4_compact_if_needed_and_overflow", (1, 2)),
            ("case_5_compact_now_manual_and_errors", (1, 2)),
        ),
    ),
    "145": PlanSpec(
        plan_id="145",
        lock_key="145",
        map_rel="upstream/maps/packages/jobs/jobs-local/src/index.toml",
        target_module="index",
        target_rel="packages/jobs/jobs-local/src/index.at",
        test_rel="packages/jobs/jobs-local/tests/dsh_jobs_local.spec.at",
        upstream_filter="@deepseek-ai/dsh-jobs-local...",
        upstream_spec_rel="packages/jobs/jobs-local/tests/jobs.spec.ts",
        extra_upstream_specs=(
            "packages/jobs/jobs-local/tests/events.spec.ts",
            "packages/jobs/jobs-local/tests/loader-composition.spec.ts",
            "packages/jobs/jobs-local/tests/pump.spec.ts",
            "packages/jobs/jobs-local/tests/ring.spec.ts",
        ),
        tsconfig_pkg_name="@deepseek-ai/dsh-jobs-local",
        tsconfig_expected_path="./packages/jobs/jobs-local/src",
        expected_vitest_count=109,
        expected_vitest_pending=0,
        expected_vitest_total_count=109,
        expected_auto_cases=6,
        auto_rt_budget=33_554_432,
        auto_pac_deps=(
            ("cosmokit", "vendor/cosmokit"),
            ("schemastery", "vendor/schemastery"),
            ("cordis", "vendor/cordis"),
            ("dsh_error", "packages/util/error"),
            ("util_crypto", "packages/util/crypto"),
            ("dsh_timeout", "packages/util/timeout"),
            ("dsh_output_retention", "packages/util/output-retention"),
            ("dsh_scope", "packages/core/scope"),
            ("dsh_jobs", "packages/jobs/jobs"),
            ("dsh_jobs_local", "packages/jobs/jobs-local"),
        ),
        forbidden_tokens=("use.rs", "extern \"C\"", "prop_own_value"),
        driver_kind="probe",
        probe_rel="tools/dsh/probes/dsh-jobs-local.ts",
        type_probe_rel="tools/dsh/probes/dsh-jobs-local-types.ts",
        pnpm_filters=(
            "@deepseek-ai/cosmokit...",
            "@deepseek-ai/cordis...",
            "@deepseek-ai/dsh-scope...",
            "@deepseek-ai/dsh-timeout...",
            "@deepseek-ai/dsh-jobs...",
            "@deepseek-ai/dsh-jobs-local...",
        ),
        ts_use_rc_loader=True,
        ts_typeprobe_relaxed_any=False,
        ts_typeprobe_cordis_dts=True,
        ts_typeprobe_node_types=True,
        ts_typeprobe_exact_optional=False,
        ts_node_flags=("--experimental-transform-types",),
        expected_case_steps=(
            ("case_1_output_ring_utf8_and_trim", (1, 2)),
            ("case_2_event_hub_routing_and_containment", (1, 2)),
            ("case_3_pump_drain_and_spill", (1, 2)),
            ("case_4_registry_start_isolation_and_read", (1, 2)),
            ("case_5_kill_wait_and_guard_source", (1, 2)),
            ("case_6_teardown_throwing_cancel", (1, 2)),
        ),
    ),
    "146": PlanSpec(
        plan_id="146",
        lock_key="146",
        map_rel="upstream/maps/packages/spill/spill-policy/src/index.toml",
        target_module="index",
        target_rel="packages/spill/spill-policy/src/index.at",
        test_rel="packages/spill/spill-policy/tests/dsh_spill_policy.spec.at",
        upstream_filter="@deepseek-ai/dsh-spill-policy...",
        upstream_spec_rel="packages/spill/spill-policy/tests/spill-policy.spec.ts",
        extra_upstream_specs=(
            "packages/spill/spill-policy/tests/notice.spec.ts",
            "packages/spill/spill-policy/tests/retention.spec.ts",
            "packages/spill/spill-policy/tests/multimodal.spec.ts",
            "packages/spill/spill-policy/tests/multimodal-recovery.spec.ts",
        ),
        tsconfig_pkg_name="@deepseek-ai/dsh-spill-policy",
        tsconfig_expected_path="./packages/spill/spill-policy/src",
        expected_vitest_count=54,
        expected_vitest_pending=0,
        expected_vitest_total_count=54,
        expected_auto_cases=5,
        auto_rt_budget=33_554_432,
        auto_pac_deps=(
            ("cosmokit", "vendor/cosmokit"),
            ("schemastery", "vendor/schemastery"),
            ("cordis", "vendor/cordis"),
            ("dsh_brand", "packages/util/brand"),
            ("dsh_error", "packages/util/error"),
            ("dsh_timeout", "packages/util/timeout"),
            ("util_values", "packages/util/values"),
            ("util_crypto", "packages/util/crypto"),
            ("dsh_typert_protocol", "packages/typert/protocol"),
            ("dsh_scope", "packages/core/scope"),
            ("dsh_llm", "packages/llm/llm"),
            ("dsh_session", "packages/core/session"),
            ("dsh_session_projection", "packages/session/session-projection"),
            ("dsh_output_retention", "packages/util/output-retention"),
            ("dsh_token_meter", "packages/llm/token-meter"),
            ("dsh_spill_policy", "packages/spill/spill-policy"),
        ),
        forbidden_tokens=("use.rs", "extern \"C\"", "prop_own_value"),
        driver_kind="probe",
        probe_rel="tools/dsh/probes/dsh-spill-policy.ts",
        type_probe_rel="tools/dsh/probes/dsh-spill-policy-types.ts",
        pnpm_filters=(
            "@deepseek-ai/cosmokit...",
            "@deepseek-ai/schemastery...",
            "@deepseek-ai/cordis...",
            "@deepseek-ai/dsh-llm...",
            "@deepseek-ai/dsh-output-retention...",
            "@deepseek-ai/dsh-token-meter...",
            "@deepseek-ai/dsh-spill...",
            "@deepseek-ai/dsh-tools...",
            "@deepseek-ai/dsh-spill-policy...",
        ),
        ts_use_rc_loader=True,
        ts_typeprobe_relaxed_any=False,
        ts_typeprobe_cordis_dts=True,
        ts_typeprobe_node_types=True,
        ts_typeprobe_exact_optional=False,
        ts_node_flags=("--experimental-transform-types",),
        expected_case_steps=(
            ("case_1_notice_format_and_parse", (1, 2)),
            ("case_2_retain_content_mixed_and_surrogates", (1, 2)),
            ("case_3_config_disabled_and_read_skip", (1, 2)),
            ("case_4_oversized_text_spill_and_fallbacks", (1, 2)),
            ("case_5_images_and_ptc_dispatch_log", (1, 2)),
        ),
    ),
    "147": PlanSpec(
        plan_id="147",
        lock_key="147",
        map_rel="upstream/maps/packages/spill/spill-local/src/index.toml",
        target_module="index",
        target_rel="packages/spill/spill-local/src/index.at",
        test_rel="packages/spill/spill-local/tests/dsh_spill_local.spec.at",
        upstream_filter="@deepseek-ai/dsh-spill-local...",
        upstream_spec_rel="packages/spill/spill-local/tests/spill-local.spec.ts",
        extra_upstream_specs=(
            "packages/spill/spill-local/tests/loader-composition.spec.ts",
        ),
        vitest_exclude_names=(
            (
                "skips a symlink INSIDE a session dir and non-session siblings",
                "does NOT follow a symlinked session directory (no deletion in the target)",
                "returns only real dsh-spill-* directories, excluding symlinks and non-matches",
            )
            if sys.platform == "win32"
            else ()
        ),
        tsconfig_pkg_name="@deepseek-ai/dsh-spill-local",
        tsconfig_expected_path="./packages/spill/spill-local/src",
        expected_vitest_count=39 if sys.platform == "win32" else 42,
        expected_vitest_pending=3 if sys.platform == "win32" else 0,
        expected_vitest_total_count=42,
        expected_auto_cases=5,
        auto_rt_budget=33_554_432,
        auto_pac_deps=(
            ("cosmokit", "vendor/cosmokit"),
            ("schemastery", "vendor/schemastery"),
            ("cordis", "vendor/cordis"),
            ("dsh_brand", "packages/util/brand"),
            ("dsh_error", "packages/util/error"),
            ("dsh_timeout", "packages/util/timeout"),
            ("util_values", "packages/util/values"),
            ("util_crypto", "packages/util/crypto"),
            ("atomic_write", "packages/util/atomic-write"),
            ("dsh_typert_protocol", "packages/typert/protocol"),
            ("dsh_scope", "packages/core/scope"),
            ("dsh_llm", "packages/llm/llm"),
            ("dsh_session", "packages/core/session"),
            ("dsh_output_retention", "packages/util/output-retention"),
            ("dsh_spill", "packages/spill/spill"),
            ("dsh_spill_local", "packages/spill/spill-local"),
        ),
        forbidden_tokens=("use.rs", "extern \"C\"", "prop_own_value"),
        driver_kind="probe",
        probe_rel="tools/dsh/probes/dsh-spill-local.ts",
        type_probe_rel="tools/dsh/probes/dsh-spill-local-types.ts",
        pnpm_filters=(
            "@deepseek-ai/cosmokit...",
            "@deepseek-ai/schemastery...",
            "@deepseek-ai/cordis...",
            "@deepseek-ai/dsh-spill...",
            "@deepseek-ai/dsh-spill-local...",
        ),
        ts_use_rc_loader=True,
        ts_typeprobe_relaxed_any=False,
        ts_typeprobe_cordis_dts=True,
        ts_typeprobe_node_types=True,
        ts_typeprobe_exact_optional=False,
        ts_node_flags=("--experimental-transform-types",),
        expected_case_steps=(
            ("case_1_encode_segment_and_session_dir", (1, 2)),
            ("case_2_save_text_and_is_errno", (1, 2)),
            ("case_3_sweep_expiration_and_boundaries", (1, 2)),
            ("case_4_discover_and_prune_empty_roots", (1, 2)),
            ("case_5_local_spill_store_lifecycle", (1, 2)),
        ),
    ),
    "148": PlanSpec(
        plan_id="148",
        lock_key="148",
        map_rel="upstream/maps/packages/fs/fs-observation-policy/src/index.toml",
        target_module="index",
        target_rel="packages/fs/fs-observation-policy/src/index.at",
        test_rel="packages/fs/fs-observation-policy/tests/dsh_fs_observation_policy.spec.at",
        upstream_filter="@deepseek-ai/dsh-fs-observation-policy...",
        upstream_spec_rel="packages/fs/fs-observation-policy/tests/policy.spec.ts",
        tsconfig_pkg_name="@deepseek-ai/dsh-fs-observation-policy",
        tsconfig_expected_path="./packages/fs/fs-observation-policy/src",
        expected_vitest_count=24,
        expected_vitest_pending=0,
        expected_vitest_total_count=24,
        expected_auto_cases=4,
        auto_rt_budget=33_554_432,
        auto_pac_deps=(
            ("cosmokit", "vendor/cosmokit"),
            ("schemastery", "vendor/schemastery"),
            ("cordis", "vendor/cordis"),
            ("dsh_brand", "packages/util/brand"),
            ("dsh_error", "packages/util/error"),
            ("dsh_timeout", "packages/util/timeout"),
            ("util_values", "packages/util/values"),
            ("util_crypto", "packages/util/crypto"),
            ("dsh_typert_protocol", "packages/typert/protocol"),
            ("dsh_llm", "packages/llm/llm"),
            ("dsh_fs_patch", "packages/fs/fs-patch"),
            ("dsh_sandbox", "packages/sandbox/sandbox"),
            ("dsh_fs", "packages/fs/fs"),
            ("dsh_fs_observation_policy", "packages/fs/fs-observation-policy"),
        ),
        forbidden_tokens=("use.rs", "extern \"C\"", "prop_own_value"),
        driver_kind="probe",
        probe_rel="tools/dsh/probes/dsh-fs-observation-policy.ts",
        type_probe_rel="tools/dsh/probes/dsh-fs-observation-policy-types.ts",
        pnpm_filters=(
            "@deepseek-ai/cosmokit...",
            "@deepseek-ai/cordis...",
            "@deepseek-ai/dsh-fs...",
            "@deepseek-ai/dsh-fs-observation-policy...",
        ),
        ts_use_rc_loader=True,
        ts_typeprobe_relaxed_any=False,
        ts_typeprobe_cordis_dts=True,
        ts_typeprobe_node_types=True,
        ts_typeprobe_exact_optional=False,
        ts_node_flags=("--experimental-transform-types",),
        expected_case_steps=(
            ("case_1_registration_and_teardown", (1, 2)),
            ("case_2_write_intent_decisions", (1, 2)),
            ("case_3_edit_and_delete_intent_guards", (1, 2)),
            ("case_4_owner_isolation_and_updates", (1, 2)),
        ),
    ),
    "149": PlanSpec(
        plan_id="149",
        lock_key="149",
        map_rel="upstream/maps/packages/session/session-stats/src/index.toml",
        target_module="index",
        target_rel="packages/session/session-stats/src/index.at",
        test_rel="packages/session/session-stats/tests/dsh_session_stats.spec.at",
        upstream_filter="@deepseek-ai/dsh-session-stats...",
        upstream_spec_rel="packages/session/session-stats/tests/projection.spec.ts",
        extra_upstream_specs=(
            "packages/session/session-stats/tests/loader-composition.spec.ts",
        ),
        tsconfig_pkg_name="@deepseek-ai/dsh-session-stats",
        tsconfig_expected_path="./packages/session/session-stats/src",
        expected_vitest_count=18,
        expected_vitest_pending=0,
        expected_vitest_total_count=18,
        expected_auto_cases=5,
        auto_rt_budget=33_554_432,
        auto_pac_deps=(
            ("cosmokit", "vendor/cosmokit"),
            ("schemastery", "vendor/schemastery"),
            ("cordis", "vendor/cordis"),
            ("dsh_brand", "packages/util/brand"),
            ("dsh_error", "packages/util/error"),
            ("dsh_timeout", "packages/util/timeout"),
            ("util_values", "packages/util/values"),
            ("util_crypto", "packages/util/crypto"),
            ("dsh_typert_protocol", "packages/typert/protocol"),
            ("dsh_scope", "packages/core/scope"),
            ("dsh_llm", "packages/llm/llm"),
            ("dsh_session", "packages/core/session"),
            ("dsh_session_projection", "packages/session/session-projection"),
            ("dsh_session_stats", "packages/session/session-stats"),
        ),
        forbidden_tokens=("use.rs", "extern \"C\"", "prop_own_value"),
        driver_kind="probe",
        probe_rel="tools/dsh/probes/dsh-session-stats.ts",
        type_probe_rel="tools/dsh/probes/dsh-session-stats-types.ts",
        pnpm_filters=(
            "@deepseek-ai/cosmokit...",
            "@deepseek-ai/cordis...",
            "@deepseek-ai/dsh-llm...",
            "@deepseek-ai/dsh-session...",
            "@deepseek-ai/dsh-session-projection...",
            "@deepseek-ai/dsh-session-stats...",
        ),
        ts_use_rc_loader=True,
        ts_typeprobe_relaxed_any=False,
        ts_typeprobe_cordis_dts=True,
        ts_typeprobe_node_types=True,
        ts_typeprobe_exact_optional=False,
        ts_node_flags=("--experimental-transform-types",),
        expected_case_steps=(
            ("case_1_schema_validation", (1, 2)),
            ("case_2_step_turn_retry_ttft_decode", (1, 2)),
            ("case_3_tool_pairing_and_proto_safety", (1, 2)),
            ("case_4_identity_and_edge_isolation", (1, 2)),
            ("case_5_plugin_apply_registration", (1, 2)),
        ),
    ),
    "150": PlanSpec(
        plan_id="150",
        lock_key="150",
        map_rel="upstream/maps/packages/session/session-turn-outline/src/index.toml",
        target_module="index",
        target_rel="packages/session/session-turn-outline/src/index.at",
        test_rel="packages/session/session-turn-outline/tests/dsh_session_turn_outline.spec.at",
        upstream_filter="@deepseek-ai/dsh-session-turn-outline...",
        upstream_spec_rel="packages/session/session-turn-outline/tests/projection.spec.ts",
        extra_upstream_specs=(
            "packages/session/session-turn-outline/tests/loader-composition.spec.ts",
        ),
        tsconfig_pkg_name="@deepseek-ai/dsh-session-turn-outline",
        tsconfig_expected_path="./packages/session/session-turn-outline/src",
        expected_vitest_count=16,
        expected_vitest_pending=0,
        expected_vitest_total_count=16,
        expected_auto_cases=5,
        auto_rt_budget=33_554_432,
        auto_pac_deps=(
            ("cosmokit", "vendor/cosmokit"),
            ("schemastery", "vendor/schemastery"),
            ("cordis", "vendor/cordis"),
            ("dsh_brand", "packages/util/brand"),
            ("dsh_error", "packages/util/error"),
            ("dsh_timeout", "packages/util/timeout"),
            ("util_values", "packages/util/values"),
            ("util_crypto", "packages/util/crypto"),
            ("dsh_typert_protocol", "packages/typert/protocol"),
            ("dsh_scope", "packages/core/scope"),
            ("dsh_llm", "packages/llm/llm"),
            ("dsh_output_retention", "packages/util/output-retention"),
            ("dsh_session", "packages/core/session"),
            ("dsh_session_projection", "packages/session/session-projection"),
            ("dsh_session_turn_outline", "packages/session/session-turn-outline"),
        ),
        forbidden_tokens=("use.rs", "extern \"C\"", "prop_own_value"),
        driver_kind="probe",
        probe_rel="tools/dsh/probes/dsh-session-turn-outline.ts",
        type_probe_rel="tools/dsh/probes/dsh-session-turn-outline-types.ts",
        pnpm_filters=(
            "@deepseek-ai/cosmokit...",
            "@deepseek-ai/cordis...",
            "@deepseek-ai/dsh-llm...",
            "@deepseek-ai/dsh-session...",
            "@deepseek-ai/dsh-session-projection...",
            "@deepseek-ai/dsh-session-turn-outline...",
        ),
        ts_use_rc_loader=True,
        ts_typeprobe_relaxed_any=False,
        ts_typeprobe_cordis_dts=True,
        ts_typeprobe_node_types=True,
        ts_typeprobe_exact_optional=False,
        ts_node_flags=("--experimental-transform-types",),
        expected_case_steps=(
            ("case_1_preview_clipping_and_whitespace", (1, 2)),
            ("case_2_schema_and_super_refine", (1, 2)),
            ("case_3_turn_lifecycle_and_guards", (1, 2)),
            ("case_4_identity_preservation", (1, 2)),
            ("case_5_plugin_apply_registration", (1, 2)),
        ),
    ),
    "151": PlanSpec(
        plan_id="151",
        lock_key="151",
        map_rel="upstream/maps/packages/util/file-drag/src/index.toml",
        target_module="index",
        target_rel="packages/util/file-drag/src/index.at",
        test_rel="packages/util/file-drag/tests/dsh_util_file_drag.spec.at",
        upstream_filter="@deepseek-ai/dsh-util-file-drag...",
        upstream_spec_rel="packages/util/file-drag/tests/names.spec.ts",
        tsconfig_pkg_name="@deepseek-ai/dsh-util-file-drag",
        tsconfig_expected_path="./packages/util/file-drag/src",
        expected_vitest_count=15,
        expected_vitest_pending=0,
        expected_vitest_total_count=15,
        expected_auto_cases=3,
        auto_rt_budget=33_554_432,
        auto_pac_deps=(
            ("cosmokit", "vendor/cosmokit"),
            ("schemastery", "vendor/schemastery"),
            ("cordis", "vendor/cordis"),
            ("dsh_brand", "packages/util/brand"),
            ("dsh_output_retention", "packages/util/output-retention"),
            ("dsh_util_file_drag", "packages/util/file-drag"),
        ),
        forbidden_tokens=("use.rs", "extern \"C\"", "prop_own_value"),
        driver_kind="probe",
        probe_rel="tools/dsh/probes/dsh-util-file-drag.ts",
        type_probe_rel="tools/dsh/probes/dsh-util-file-drag-types.ts",
        pnpm_filters=(
            "@deepseek-ai/dsh-brand...",
            "@deepseek-ai/dsh-util-file-drag...",
        ),
        ts_use_rc_loader=True,
        ts_typeprobe_relaxed_any=False,
        ts_typeprobe_cordis_dts=True,
        ts_typeprobe_node_types=True,
        ts_typeprobe_exact_optional=False,
        ts_node_flags=("--experimental-transform-types",),
        expected_case_steps=(
            ("case_1_mime_and_explicit_extensions", (1, 2)),
            ("case_2_sanitization_and_reserved_names", (1, 2)),
            ("case_3_utf8_byte_truncation", (1, 2)),
        ),
    ),
    "152": PlanSpec(
        plan_id="152",
        lock_key="152",
        map_rel="upstream/maps/packages/util/ripgrep/src/index.toml",
        target_module="index",
        target_rel="packages/util/ripgrep/src/index.at",
        test_rel="packages/util/ripgrep/tests/dsh_util_ripgrep.spec.at",
        upstream_filter="@deepseek-ai/dsh-util-ripgrep...",
        upstream_spec_rel="packages/util/ripgrep/tests/path.spec.ts",
        extra_upstream_specs=(
            "packages/util/ripgrep/tests/stream.spec.ts",
        ),
        tsconfig_pkg_name="@deepseek-ai/dsh-util-ripgrep",
        tsconfig_expected_path="./packages/util/ripgrep/src",
        expected_vitest_count=14,
        expected_vitest_pending=0,
        expected_vitest_total_count=14,
        expected_auto_cases=3,
        auto_rt_budget=33_554_432,
        auto_pac_deps=(
            ("cosmokit", "vendor/cosmokit"),
            ("schemastery", "vendor/schemastery"),
            ("cordis", "vendor/cordis"),
            ("dsh_error", "packages/util/error"),
            ("dsh_timeout", "packages/util/timeout"),
            ("dsh_http_proxy", "packages/util/http-proxy"),
            ("dsh_output_retention", "packages/util/output-retention"),
            ("dsh_subprocess", "packages/subprocess/subprocess"),
            ("dsh_util_ripgrep", "packages/util/ripgrep"),
        ),
        forbidden_tokens=("use.rs", "extern \"C\"", "prop_own_value"),
        driver_kind="probe",
        probe_rel="tools/dsh/probes/dsh-util-ripgrep.ts",
        type_probe_rel="tools/dsh/probes/dsh-util-ripgrep-types.ts",
        pnpm_filters=(
            "@deepseek-ai/dsh-subprocess...",
            "@deepseek-ai/dsh-util-ripgrep...",
        ),
        ts_use_rc_loader=True,
        ts_typeprobe_relaxed_any=False,
        ts_typeprobe_cordis_dts=True,
        ts_typeprobe_node_types=True,
        ts_typeprobe_exact_optional=False,
        ts_node_flags=("--experimental-transform-types",),
        expected_case_steps=(
            ("case_1_resolve_and_spawn", (1, 2)),
            ("case_2_streaming_and_early_stop", (1, 2)),
            ("case_3_error_cleanup_and_quiescence", (1, 2)),
        ),
    ),
    "153": PlanSpec(
        plan_id="153",
        lock_key="153",
        map_rel="upstream/maps/packages/util/plugin-market-index/src/index.toml",
        target_module="index",
        target_rel="packages/util/plugin-market-index/src/index.at",
        test_rel="packages/util/plugin-market-index/tests/dsh_plugin_market_index.spec.at",
        upstream_filter="@deepseek-ai/dsh-plugin-market-index...",
        upstream_spec_rel="packages/util/plugin-market-index/tests/plugin-market-index.spec.ts",
        tsconfig_pkg_name="@deepseek-ai/dsh-plugin-market-index",
        tsconfig_expected_path="./packages/util/plugin-market-index/src",
        expected_vitest_count=18,
        expected_vitest_pending=0,
        expected_vitest_total_count=18,
        expected_auto_cases=3,
        auto_rt_budget=33_554_432,
        auto_pac_deps=(
            ("cosmokit", "vendor/cosmokit"),
            ("schemastery", "vendor/schemastery"),
            ("cordis", "vendor/cordis"),
            ("dsh_output_retention", "packages/util/output-retention"),
            ("dsh_package_manifest", "packages/util/package-manifest"),
            ("dsh_plugin_market_index", "packages/util/plugin-market-index"),
        ),
        forbidden_tokens=("use.rs", "extern \"C\"", "prop_own_value"),
        driver_kind="probe",
        probe_rel="tools/dsh/probes/dsh-plugin-market-index.ts",
        type_probe_rel="tools/dsh/probes/dsh-plugin-market-index-types.ts",
        pnpm_filters=(
            "@deepseek-ai/dsh-package-manifest...",
            "@deepseek-ai/dsh-plugin-market-index...",
        ),
        ts_use_rc_loader=True,
        ts_typeprobe_relaxed_any=False,
        ts_typeprobe_cordis_dts=True,
        ts_typeprobe_node_types=True,
        ts_typeprobe_exact_optional=False,
        ts_node_flags=("--experimental-transform-types",),
        expected_case_steps=(
            ("case_1_parse_complete_and_order", (1, 2)),
            ("case_2_validation_errors", (1, 2)),
            ("case_3_install_targets_and_origins", (1, 2)),
        ),
    ),
    "154": PlanSpec(
        plan_id="154",
        lock_key="154",
        map_rel="upstream/maps/packages/util/plugin-detail/src/index.toml",
        target_module="index",
        target_rel="packages/util/plugin-detail/src/index.at",
        test_rel="packages/util/plugin-detail/tests/dsh_plugin_detail.spec.at",
        upstream_filter="@deepseek-ai/dsh-plugin-detail...",
        upstream_spec_rel="packages/util/plugin-detail/tests/document.spec.ts",
        extra_upstream_specs=(
            "packages/util/plugin-detail/tests/files.spec.ts",
        ),
        tsconfig_pkg_name="@deepseek-ai/dsh-plugin-detail",
        tsconfig_expected_path="./packages/util/plugin-detail/src",
        vitest_exclude_names=(
            ("reads package files and README names, and refuses paths whose real location leaves the package",)
            if sys.platform == "win32"
            else ()
        ),
        expected_vitest_count=12 if sys.platform == "win32" else 13,
        expected_vitest_pending=1 if sys.platform == "win32" else 0,
        expected_vitest_total_count=13,
        expected_auto_cases=3,
        auto_rt_budget=33_554_432,
        auto_pac_deps=(
            ("cosmokit", "vendor/cosmokit"),
            ("schemastery", "vendor/schemastery"),
            ("cordis", "vendor/cordis"),
            ("dsh_output_retention", "packages/util/output-retention"),
            ("dsh_plugin_detail", "packages/util/plugin-detail"),
        ),
        forbidden_tokens=("use.rs", "extern \"C\"", "prop_own_value"),
        driver_kind="probe",
        probe_rel="tools/dsh/probes/dsh-plugin-detail.ts",
        type_probe_rel="tools/dsh/probes/dsh-plugin-detail-types.ts",
        pnpm_filters=(
            "@deepseek-ai/dsh-plugin-detail...",
        ),
        ts_use_rc_loader=True,
        ts_typeprobe_relaxed_any=False,
        ts_typeprobe_cordis_dts=True,
        ts_typeprobe_node_types=True,
        ts_typeprobe_exact_optional=False,
        ts_node_flags=("--experimental-transform-types",),
        expected_case_steps=(
            ("case_1_language_markdown_and_images", (1, 2)),
            ("case_2_read_package_document", (1, 2)),
            ("case_3_readme_order_and_cdn_fetch", (1, 2)),
        ),
    ),
    "155": PlanSpec(
        plan_id="155",
        lock_key="155",
        map_rel="upstream/maps/packages/guard/timeout-policy/src/index.toml",
        target_module="index",
        target_rel="packages/guard/timeout-policy/src/index.at",
        test_rel="packages/guard/timeout-policy/tests/dsh_tool_call_timeout_policy.spec.at",
        upstream_filter="@deepseek-ai/dsh-tool-call-timeout-policy...",
        upstream_spec_rel="packages/guard/timeout-policy/tests/timeout-policy.spec.ts",
        tsconfig_pkg_name="@deepseek-ai/dsh-tool-call-timeout-policy",
        tsconfig_expected_path="./packages/guard/timeout-policy/src",
        expected_vitest_count=12,
        expected_vitest_pending=0,
        expected_vitest_total_count=12,
        expected_auto_cases=3,
        auto_rt_budget=33_554_432,
        auto_pac_deps=(
            ("cosmokit", "vendor/cosmokit"),
            ("schemastery", "vendor/schemastery"),
            ("cordis", "vendor/cordis"),
            ("dsh_timeout", "packages/util/timeout"),
            ("dsh_tool_call_timeout_policy", "packages/guard/timeout-policy"),
        ),
        forbidden_tokens=("use.rs", "extern \"C\"", "prop_own_value"),
        driver_kind="probe",
        probe_rel="tools/dsh/probes/dsh-tool-call-timeout-policy.ts",
        type_probe_rel="tools/dsh/probes/dsh-tool-call-timeout-policy-types.ts",
        pnpm_filters=(
            "@deepseek-ai/cordis...",
            "@deepseek-ai/dsh-timeout...",
            "@deepseek-ai/dsh-tool-call-timeout-policy...",
        ),
        ts_use_rc_loader=True,
        ts_typeprobe_relaxed_any=False,
        ts_typeprobe_cordis_dts=True,
        ts_typeprobe_node_types=True,
        ts_typeprobe_exact_optional=False,
        ts_node_flags=("--experimental-transform-types",),
        expected_case_steps=(
            ("case_1_metadata_and_passthrough", (1, 2)),
            ("case_2_timeout_wins_and_rejection_restore", (1, 2)),
            ("case_3_outer_deadline_and_disposal", (1, 2)),
        ),
    ),
    "156": PlanSpec(
        plan_id="156",
        lock_key="156",
        map_rel="upstream/maps/packages/guard/repeat-tool-reminder/src/index.toml",
        target_module="index",
        target_rel="packages/guard/repeat-tool-reminder/src/index.at",
        test_rel="packages/guard/repeat-tool-reminder/tests/dsh_repeat_tool_reminder.spec.at",
        upstream_filter="@deepseek-ai/dsh-repeat-tool-reminder...",
        upstream_spec_rel="packages/guard/repeat-tool-reminder/tests/repeat-tool-reminder.spec.ts",
        tsconfig_pkg_name="@deepseek-ai/dsh-repeat-tool-reminder",
        tsconfig_expected_path="./packages/guard/repeat-tool-reminder/src",
        expected_vitest_count=20,
        expected_vitest_pending=0,
        expected_vitest_total_count=20,
        expected_auto_cases=3,
        auto_rt_budget=33_554_432,
        auto_pac_deps=(
            ("cosmokit", "vendor/cosmokit"),
            ("schemastery", "vendor/schemastery"),
            ("cordis", "vendor/cordis"),
            ("dsh_brand", "packages/util/brand"),
            ("dsh_error", "packages/util/error"),
            ("dsh_timeout", "packages/util/timeout"),
            ("util_values", "packages/util/values"),
            ("util_crypto", "packages/util/crypto"),
            ("dsh_typert_protocol", "packages/typert/protocol"),
            ("dsh_output_retention", "packages/util/output-retention"),
            ("dsh_llm", "packages/llm/llm"),
            ("dsh_repeat_tool_reminder", "packages/guard/repeat-tool-reminder"),
        ),
        forbidden_tokens=("use.rs", "extern \"C\"", "prop_own_value"),
        driver_kind="probe",
        probe_rel="tools/dsh/probes/dsh-repeat-tool-reminder.ts",
        type_probe_rel="tools/dsh/probes/dsh-repeat-tool-reminder-types.ts",
        pnpm_filters=(
            "@deepseek-ai/cordis...",
            "@deepseek-ai/schemastery...",
            "@deepseek-ai/dsh-llm...",
            "@deepseek-ai/dsh-repeat-tool-reminder...",
        ),
        ts_use_rc_loader=True,
        ts_typeprobe_relaxed_any=False,
        ts_typeprobe_cordis_dts=True,
        ts_typeprobe_node_types=True,
        ts_typeprobe_exact_optional=False,
        ts_node_flags=("--experimental-transform-types",),
        expected_case_steps=(
            ("case_1_escalation_and_canonical_keys", (1, 2)),
            ("case_2_filters_isolation_and_reset", (1, 2)),
            ("case_3_config_validation_fail_loud", (1, 2)),
        ),
    ),
    "157": PlanSpec(
        plan_id="157",
        lock_key="157",
        map_rel="upstream/maps/packages/session/session-title-llm/src/index.toml",
        target_module="index",
        target_rel="packages/session/session-title-llm/src/index.at",
        test_rel="packages/session/session-title-llm/tests/dsh_session_title_llm.spec.at",
        upstream_filter="@deepseek-ai/dsh-session-title-llm...",
        upstream_spec_rel="packages/session/session-title-llm/tests/llm.spec.ts",
        tsconfig_pkg_name="@deepseek-ai/dsh-session-title-llm",
        tsconfig_expected_path="./packages/session/session-title-llm/src",
        expected_vitest_count=17,
        expected_vitest_pending=0,
        expected_vitest_total_count=17,
        expected_auto_cases=3,
        auto_rt_budget=33_554_432,
        auto_pac_deps=(
            ("cosmokit", "vendor/cosmokit"),
            ("schemastery", "vendor/schemastery"),
            ("cordis", "vendor/cordis"),
            ("dsh_brand", "packages/util/brand"),
            ("dsh_error", "packages/util/error"),
            ("dsh_timeout", "packages/util/timeout"),
            ("util_values", "packages/util/values"),
            ("util_crypto", "packages/util/crypto"),
            ("dsh_typert_protocol", "packages/typert/protocol"),
            ("dsh_output_retention", "packages/util/output-retention"),
            ("dsh_llm", "packages/llm/llm"),
            ("dsh_scope", "packages/core/scope"),
            ("dsh_session", "packages/core/session"),
            ("dsh_session_projection", "packages/session/session-projection"),
            ("dsh_agent", "packages/core/agent"),
            ("dsh_session_title", "packages/session/session-title"),
            ("dsh_session_title_llm", "packages/session/session-title-llm"),
        ),
        forbidden_tokens=("use.rs", "extern \"C\"", "prop_own_value"),
        driver_kind="probe",
        probe_rel="tools/dsh/probes/dsh-session-title-llm.ts",
        type_probe_rel="tools/dsh/probes/dsh-session-title-llm-types.ts",
        pnpm_filters=(
            "@deepseek-ai/cordis...",
            "@deepseek-ai/schemastery...",
            "@deepseek-ai/dsh-llm...",
            "@deepseek-ai/dsh-session...",
            "@deepseek-ai/dsh-session-title...",
            "@deepseek-ai/dsh-session-title-llm...",
        ),
        ts_use_rc_loader=True,
        ts_typeprobe_relaxed_any=False,
        ts_typeprobe_cordis_dts=True,
        ts_typeprobe_node_types=True,
        ts_typeprobe_exact_optional=False,
        ts_node_flags=("--experimental-transform-types",),
        expected_case_steps=(
            ("case_1_config_validation_and_freeze", (1, 2)),
            ("case_2_dispatch_logging_and_selector", (1, 2)),
            ("case_3_bounds_errors_and_abort", (1, 2)),
        ),
    ),
    "158": PlanSpec(
        plan_id="158",
        lock_key="158",
        map_rel="upstream/maps/packages/session/session-title-first-prompt-llm/src/index.toml",
        target_module="index",
        target_rel="packages/session/session-title-first-prompt-llm/src/index.at",
        test_rel="packages/session/session-title-first-prompt-llm/tests/dsh_session_title_first_prompt_llm.spec.at",
        upstream_filter="@deepseek-ai/dsh-session-title-first-prompt-llm...",
        upstream_spec_rel="packages/session/session-title-first-prompt-llm/tests/provider.spec.ts",
        extra_upstream_specs=(
            "packages/session/session-title-first-prompt-llm/tests/loader-composition.spec.ts",
        ),
        tsconfig_pkg_name="@deepseek-ai/dsh-session-title-first-prompt-llm",
        tsconfig_expected_path="./packages/session/session-title-first-prompt-llm/src",
        expected_vitest_count=16,
        expected_vitest_pending=0,
        expected_vitest_total_count=16,
        expected_auto_cases=3,
        auto_rt_budget=33_554_432,
        auto_pac_deps=(
            ("cosmokit", "vendor/cosmokit"),
            ("schemastery", "vendor/schemastery"),
            ("cordis", "vendor/cordis"),
            ("dsh_brand", "packages/util/brand"),
            ("dsh_error", "packages/util/error"),
            ("dsh_timeout", "packages/util/timeout"),
            ("util_values", "packages/util/values"),
            ("util_crypto", "packages/util/crypto"),
            ("dsh_typert_protocol", "packages/typert/protocol"),
            ("dsh_output_retention", "packages/util/output-retention"),
            ("dsh_llm", "packages/llm/llm"),
            ("dsh_scope", "packages/core/scope"),
            ("dsh_session", "packages/core/session"),
            ("dsh_session_projection", "packages/session/session-projection"),
            ("dsh_agent", "packages/core/agent"),
            ("dsh_session_title", "packages/session/session-title"),
            ("dsh_session_title_llm", "packages/session/session-title-llm"),
            ("dsh_session_title_first_prompt_llm", "packages/session/session-title-first-prompt-llm"),
        ),
        forbidden_tokens=("use.rs", "extern \"C\"", "prop_own_value"),
        driver_kind="probe",
        probe_rel="tools/dsh/probes/dsh-session-title-first-prompt-llm.ts",
        type_probe_rel="tools/dsh/probes/dsh-session-title-first-prompt-llm-types.ts",
        pnpm_filters=(
            "@deepseek-ai/cordis...",
            "@deepseek-ai/cordis-plugin-loader...",
            "@deepseek-ai/cordis-plugin-include...",
            "@deepseek-ai/schemastery...",
            "@deepseek-ai/dsh-llm...",
            "@deepseek-ai/dsh-llm-pi-ai...",
            "@deepseek-ai/dsh-session...",
            "@deepseek-ai/dsh-session-projection...",
            "@deepseek-ai/dsh-agent...",
            "@deepseek-ai/dsh-session-title...",
            "@deepseek-ai/dsh-session-title-llm...",
            "@deepseek-ai/dsh-session-title-first-prompt-llm...",
        ),
        ts_use_rc_loader=True,
        ts_typeprobe_relaxed_any=False,
        ts_typeprobe_cordis_dts=True,
        ts_typeprobe_node_types=True,
        ts_typeprobe_exact_optional=False,
        ts_node_flags=("--experimental-transform-types",),
        expected_case_steps=(
            ("case_1_registration_framing_and_floor_effort", (1, 2)),
            ("case_2_title_from_output_emphasis_cases", (1, 2)),
            ("case_3_rejections_and_validation", (1, 2)),
        ),
    ),
    "159": PlanSpec(
        plan_id="159",
        lock_key="159",
        map_rel="upstream/maps/packages/feedback/command-feedback/src/index.toml",
        target_module="index",
        target_rel="packages/feedback/command-feedback/src/index.at",
        test_rel="packages/feedback/command-feedback/tests/dsh_command_feedback.spec.at",
        upstream_filter="@deepseek-ai/dsh-command-feedback...",
        upstream_spec_rel="packages/feedback/command-feedback/tests/command-feedback.spec.ts",
        extra_upstream_specs=(
            "packages/feedback/command-feedback/tests/loader-composition.spec.ts",
        ),
        tsconfig_pkg_name="@deepseek-ai/dsh-command-feedback",
        tsconfig_expected_path="./packages/feedback/command-feedback/src",
        expected_vitest_count=16,
        expected_vitest_pending=0,
        expected_vitest_total_count=16,
        expected_auto_cases=3,
        auto_rt_budget=33_554_432,
        auto_pac_deps=(
            ("cosmokit", "vendor/cosmokit"),
            ("schemastery", "vendor/schemastery"),
            ("cordis", "vendor/cordis"),
            ("dsh_brand", "packages/util/brand"),
            ("dsh_error", "packages/util/error"),
            ("dsh_timeout", "packages/util/timeout"),
            ("util_values", "packages/util/values"),
            ("util_crypto", "packages/util/crypto"),
            ("home_paths", "packages/util/home-paths"),
            ("dsh_typert_protocol", "packages/typert/protocol"),
            ("dsh_output_retention", "packages/util/output-retention"),
            ("dsh_llm", "packages/llm/llm"),
            ("dsh_scope", "packages/core/scope"),
            ("dsh_session", "packages/core/session"),
            ("dsh_attachment", "packages/attachment/attachment"),
            ("dsh_commands", "packages/interaction/commands"),
            ("dsh_anonymous_user_id", "packages/identity/anonymous-user-id"),
            ("dsh_command_feedback", "packages/feedback/command-feedback"),
        ),
        forbidden_tokens=("use.rs", "extern \"C\"", "prop_own_value"),
        driver_kind="probe",
        probe_rel="tools/dsh/probes/dsh-command-feedback.ts",
        type_probe_rel="tools/dsh/probes/dsh-command-feedback-types.ts",
        pnpm_filters=(
            "@deepseek-ai/cordis...",
            "@deepseek-ai/cordis-plugin-loader...",
            "@deepseek-ai/cordis-plugin-include...",
            "@deepseek-ai/dsh-agent-loop-testkit...",
            "@deepseek-ai/dsh-session-projection...",
            "@deepseek-ai/dsh-agent...",
            "@deepseek-ai/dsh-session...",
            "@deepseek-ai/dsh-commands...",
            "@deepseek-ai/dsh-anonymous-user-id...",
            "@deepseek-ai/dsh-typert-protocol...",
            "@deepseek-ai/dsh-command-feedback...",
        ),
        ts_use_rc_loader=True,
        ts_typeprobe_relaxed_any=False,
        ts_typeprobe_cordis_dts=True,
        ts_typeprobe_node_types=True,
        ts_typeprobe_exact_optional=False,
        ts_node_flags=("--experimental-transform-types",),
        expected_case_steps=(
            ("case_1_categories_and_record_feedback", (1, 2)),
            ("case_2_remote_service_record", (1, 2)),
            ("case_3_apply_and_feedback_command", (1, 2)),
        ),
    ),
    "160": PlanSpec(
        plan_id="160",
        lock_key="160",
        map_rel="upstream/maps/packages/feedback/message-feedback/src/index.toml",
        target_module="index",
        target_rel="packages/feedback/message-feedback/src/index.at",
        test_rel="packages/feedback/message-feedback/tests/dsh_message_feedback.spec.at",
        upstream_filter="@deepseek-ai/dsh-message-feedback...",
        upstream_spec_rel="packages/feedback/message-feedback/tests/message-feedback.spec.ts",
        extra_upstream_specs=(
            "packages/feedback/message-feedback/tests/loader-composition.spec.ts",
        ),
        tsconfig_pkg_name="@deepseek-ai/dsh-message-feedback",
        tsconfig_expected_path="./packages/feedback/message-feedback/src",
        expected_vitest_count=35,
        expected_vitest_pending=0,
        expected_vitest_total_count=35,
        expected_auto_cases=3,
        auto_rt_budget=33_554_432,
        auto_pac_deps=(
            ("cosmokit", "vendor/cosmokit"),
            ("schemastery", "vendor/schemastery"),
            ("cordis", "vendor/cordis"),
            ("dsh_brand", "packages/util/brand"),
            ("dsh_error", "packages/util/error"),
            ("dsh_timeout", "packages/util/timeout"),
            ("util_values", "packages/util/values"),
            ("util_crypto", "packages/util/crypto"),
            ("home_paths", "packages/util/home-paths"),
            ("dsh_typert_protocol", "packages/typert/protocol"),
            ("dsh_output_retention", "packages/util/output-retention"),
            ("dsh_llm", "packages/llm/llm"),
            ("dsh_scope", "packages/core/scope"),
            ("dsh_session", "packages/core/session"),
            ("dsh_session_persistence", "packages/session/session-persistence"),
            ("dsh_attachment", "packages/attachment/attachment"),
            ("dsh_commands", "packages/interaction/commands"),
            ("dsh_anonymous_user_id", "packages/identity/anonymous-user-id"),
            ("dsh_command_feedback", "packages/feedback/command-feedback"),
            ("dsh_message_feedback", "packages/feedback/message-feedback"),
        ),
        forbidden_tokens=("use.rs", "extern \"C\"", "prop_own_value"),
        driver_kind="probe",
        probe_rel="tools/dsh/probes/dsh-message-feedback.ts",
        type_probe_rel="tools/dsh/probes/dsh-message-feedback-types.ts",
        pnpm_filters=(
            "@deepseek-ai/cordis...",
            "@deepseek-ai/cordis-plugin-loader...",
            "@deepseek-ai/cordis-plugin-include...",
            "@deepseek-ai/dsh-agent-loop-testkit...",
            "@deepseek-ai/dsh-llm...",
            "@deepseek-ai/dsh-session-projection...",
            "@deepseek-ai/dsh-agent...",
            "@deepseek-ai/dsh-session...",
            "@deepseek-ai/dsh-session-persistence...",
            "@deepseek-ai/dsh-session-persistence-jsonl...",
            "@deepseek-ai/dsh-commands...",
            "@deepseek-ai/dsh-anonymous-user-id...",
            "@deepseek-ai/dsh-typert-protocol...",
            "@deepseek-ai/dsh-command-feedback...",
            "@deepseek-ai/dsh-message-feedback...",
        ),
        ts_use_rc_loader=True,
        ts_typeprobe_relaxed_any=False,
        ts_typeprobe_cordis_dts=True,
        ts_typeprobe_node_types=True,
        ts_typeprobe_exact_optional=False,
        ts_node_flags=("--experimental-transform-types",),
        expected_case_steps=(
            ("case_1_metadata_and_validation_errors", (1, 2)),
            ("case_2_live_crud_and_conflicts", (1, 2)),
            ("case_3_cold_commit_and_malformed", (1, 2)),
        ),
    ),
    "161": PlanSpec(
        plan_id="161",
        lock_key="161",
        map_rel="upstream/maps/packages/session/session-telemetry/src/index.toml",
        target_module="index",
        target_rel="packages/session/session-telemetry/src/index.at",
        test_rel="packages/session/session-telemetry/tests/dsh_session_telemetry.spec.at",
        upstream_filter="@deepseek-ai/dsh-session-telemetry...",
        upstream_spec_rel="packages/session/session-telemetry/tests/telemetry.spec.ts",
        extra_upstream_specs=(
            "packages/session/session-telemetry/tests/redact.spec.ts",
        ),
        tsconfig_pkg_name="@deepseek-ai/dsh-session-telemetry",
        tsconfig_expected_path="./packages/session/session-telemetry/src",
        expected_vitest_count=41,
        expected_vitest_pending=0,
        expected_vitest_total_count=41,
        expected_auto_cases=3,
        auto_rt_budget=33_554_432,
        auto_pac_deps=(
            ("cosmokit", "vendor/cosmokit"),
            ("schemastery", "vendor/schemastery"),
            ("cordis", "vendor/cordis"),
            ("dsh_brand", "packages/util/brand"),
            ("dsh_error", "packages/util/error"),
            ("dsh_timeout", "packages/util/timeout"),
            ("util_values", "packages/util/values"),
            ("util_crypto", "packages/util/crypto"),
            ("home_paths", "packages/util/home-paths"),
            ("dsh_typert_protocol", "packages/typert/protocol"),
            ("dsh_output_retention", "packages/util/output-retention"),
            ("dsh_llm", "packages/llm/llm"),
            ("dsh_scope", "packages/core/scope"),
            ("dsh_session", "packages/core/session"),
            ("dsh_session_projection", "packages/session/session-projection"),
            ("dsh_agent", "packages/core/agent"),
            ("dsh_session_telemetry", "packages/session/session-telemetry"),
        ),
        forbidden_tokens=("use.rs", "extern \"C\"", "prop_own_value"),
        driver_kind="probe",
        probe_rel="tools/dsh/probes/dsh-session-telemetry.ts",
        type_probe_rel="tools/dsh/probes/dsh-session-telemetry-coordinator.ts",
        pnpm_filters=(
            "@deepseek-ai/cordis...",
            "@deepseek-ai/dsh-llm...",
            "@deepseek-ai/dsh-session-projection...",
            "@deepseek-ai/dsh-agent...",
            "@deepseek-ai/dsh-session...",
            "@deepseek-ai/dsh-session-telemetry...",
        ),
        ts_use_rc_loader=True,
        ts_typeprobe_relaxed_any=False,
        ts_typeprobe_cordis_dts=True,
        ts_typeprobe_node_types=True,
        ts_typeprobe_exact_optional=False,
        ts_node_flags=("--experimental-transform-types",),
        expected_case_steps=(
            ("case_1_live_severity_clone_and_ops", (1, 2)),
            ("case_2_on_demand_history_and_containment", (1, 2)),
            ("case_3_waterfall_redact_and_fail_closed", (1, 2)),
        ),
    ),
    "162": PlanSpec(
        plan_id="162",
        lock_key="162",
        map_rel="upstream/maps/packages/lsp/lsp/src/index.toml",
        target_module="index",
        target_rel="packages/lsp/lsp/src/index.at",
        test_rel="packages/lsp/lsp/tests/dsh_lsp.spec.at",
        upstream_filter="@deepseek-ai/dsh-lsp...",
        upstream_spec_rel="packages/lsp/lsp/tests/lsp.spec.ts",
        tsconfig_pkg_name="@deepseek-ai/dsh-lsp",
        tsconfig_expected_path="./packages/lsp/lsp/src",
        expected_vitest_count=19,
        expected_vitest_pending=0,
        expected_vitest_total_count=19,
        expected_auto_cases=3,
        auto_rt_budget=33_554_432,
        auto_pac_deps=(
            ("cosmokit", "vendor/cosmokit"),
            ("schemastery", "vendor/schemastery"),
            ("cordis", "vendor/cordis"),
            ("dsh_brand", "packages/util/brand"),
            ("dsh_error", "packages/util/error"),
            ("dsh_timeout", "packages/util/timeout"),
            ("util_values", "packages/util/values"),
            ("util_crypto", "packages/util/crypto"),
            ("home_paths", "packages/util/home-paths"),
            ("dsh_typert_protocol", "packages/typert/protocol"),
            ("dsh_output_retention", "packages/util/output-retention"),
            ("dsh_llm", "packages/llm/llm"),
            ("dsh_lsp", "packages/lsp/lsp"),
        ),
        forbidden_tokens=("use.rs", "extern \"C\"", "prop_own_value"),
        driver_kind="probe",
        probe_rel="tools/dsh/probes/dsh-lsp.ts",
        type_probe_rel="tools/dsh/probes/dsh-lsp-types.ts",
        pnpm_filters=(
            "@deepseek-ai/cordis...",
            "@deepseek-ai/dsh-llm...",
            "@deepseek-ai/dsh-lsp...",
        ),
        ts_use_rc_loader=True,
        ts_typeprobe_relaxed_any=False,
        ts_typeprobe_cordis_dts=True,
        ts_typeprobe_node_types=True,
        ts_typeprobe_exact_optional=False,
        ts_node_flags=("--experimental-transform-types",),
        expected_case_steps=(
            ("case_1_final_extension_and_error", (1, 2)),
            ("case_2_registration_validation_and_atomicity", (1, 2)),
            ("case_3_routing_signal_and_dispose", (1, 2)),
        ),
    ),
    "163": PlanSpec(
        plan_id="163",
        lock_key="163",
        map_rel="upstream/maps/packages/session/session-log-deepseek/src/index.toml",
        target_module="index",
        target_rel="packages/session/session-log-deepseek/src/index.at",
        test_rel="packages/session/session-log-deepseek/tests/dsh_session_log_deepseek.spec.at",
        upstream_filter="@deepseek-ai/dsh-session-log-deepseek...",
        upstream_spec_rel="packages/session/session-log-deepseek/tests/upload.spec.ts",
        extra_upstream_specs=(
            "packages/session/session-log-deepseek/tests/config.spec.ts",
            "packages/session/session-log-deepseek/tests/feedback-composition.spec.ts",
        ),
        tsconfig_pkg_name="@deepseek-ai/dsh-session-log-deepseek",
        tsconfig_expected_path="./packages/session/session-log-deepseek/src",
        expected_vitest_count=56,
        expected_vitest_pending=0,
        expected_vitest_total_count=56,
        expected_auto_cases=3,
        auto_rt_budget=33_554_432,
        auto_pac_deps=(
            ("cosmokit", "vendor/cosmokit"),
            ("schemastery", "vendor/schemastery"),
            ("cordis", "vendor/cordis"),
            ("dsh_brand", "packages/util/brand"),
            ("dsh_error", "packages/util/error"),
            ("dsh_timeout", "packages/util/timeout"),
            ("util_values", "packages/util/values"),
            ("util_crypto", "packages/util/crypto"),
            ("home_paths", "packages/util/home-paths"),
            ("dsh_typert_protocol", "packages/typert/protocol"),
            ("dsh_output_retention", "packages/util/output-retention"),
            ("dsh_llm", "packages/llm/llm"),
            ("dsh_scope", "packages/core/scope"),
            ("dsh_session", "packages/core/session"),
            ("dsh_deepseek_llm_api_extensions", "packages/llm/deepseek-llm-api-extensions"),
            ("dsh_session_log_deepseek", "packages/session/session-log-deepseek"),
        ),
        forbidden_tokens=("use.rs", "extern \"C\"", "prop_own_value"),
        driver_kind="probe",
        probe_rel="tools/dsh/probes/dsh-session-log-deepseek.ts",
        type_probe_rel="tools/dsh/probes/dsh-session-log-deepseek-types.ts",
        pnpm_filters=(
            "@deepseek-ai/cordis...",
            "@deepseek-ai/cordis-plugin-loader...",
            "@deepseek-ai/cordis-plugin-include...",
            "@deepseek-ai/dsh-session-format-catalog...",
            "@deepseek-ai/dsh-llm-mock-server...",
            "@deepseek-ai/dsh-llm-deepseek...",
            "@deepseek-ai/dsh-llm-deepseek-api-key...",
            "@deepseek-ai/dsh-command-feedback...",
            "@deepseek-ai/dsh-message-feedback...",
            "@deepseek-ai/dsh-session-persistence-jsonl...",
            "@deepseek-ai/dsh-session-log-deepseek...",
        ),
        ts_use_rc_loader=True,
        ts_typeprobe_relaxed_any=False,
        ts_typeprobe_cordis_dts=True,
        ts_typeprobe_dts_refs=(
            (
                "vendor/schemastery",
                "@deepseek-ai/schemastery",
                "vendor/schemastery/lib/types/index.d.ts",
            ),
            (
                "packages/llm/deepseek-llm-api-extensions",
                "@deepseek-ai/dsh-deepseek-llm-api-extensions",
                "packages/llm/deepseek-llm-api-extensions/lib/types/index.d.ts",
            ),
            (
                "packages/llm/deepseek-llm-api-extensions",
                "@deepseek-ai/dsh-deepseek-llm-api-extensions/types",
                "packages/llm/deepseek-llm-api-extensions/lib/types/types.d.ts",
            ),
        ),
        ts_typeprobe_node_types=True,
        ts_typeprobe_exact_optional=True,
        ts_node_flags=("--experimental-transform-types",),
        expected_case_steps=(
            ("case_1_metadata_config_and_incremental_upload", (1, 2)),
            ("case_2_exclusions_disabled_and_opaque", (1, 2)),
            ("case_3_max_bytes_warning_and_malformed", (1, 2)),
        ),
    ),
    "164": PlanSpec(
        plan_id="164",
        lock_key="164",
        map_rel="upstream/maps/packages/plan/plan-mode/src/index.toml",
        target_module="index",
        target_rel="packages/plan/plan-mode/src/index.at",
        test_rel="packages/plan/plan-mode/tests/dsh_plan_mode.spec.at",
        upstream_filter="@deepseek-ai/dsh-plan-mode...",
        upstream_spec_rel="packages/plan/plan-mode/tests/plan-mode.spec.ts",
        extra_upstream_specs=(
            "packages/plan/plan-mode/tests/initialization.spec.ts",
            "packages/plan/plan-mode/tests/integration.spec.ts",
            "packages/plan/plan-mode/tests/projection.spec.ts",
        ),
        tsconfig_pkg_name="@deepseek-ai/dsh-plan-mode",
        tsconfig_expected_path="./packages/plan/plan-mode/src",
        expected_vitest_count=82,
        expected_vitest_pending=0,
        expected_vitest_total_count=82,
        expected_auto_cases=3,
        auto_rt_budget=33_554_432,
        auto_pac_deps=(
            ("cosmokit", "vendor/cosmokit"),
            ("schemastery", "vendor/schemastery"),
            ("cordis", "vendor/cordis"),
            ("dsh_brand", "packages/util/brand"),
            ("dsh_error", "packages/util/error"),
            ("dsh_timeout", "packages/util/timeout"),
            ("util_values", "packages/util/values"),
            ("util_crypto", "packages/util/crypto"),
            ("home_paths", "packages/util/home-paths"),
            ("dsh_typert_protocol", "packages/typert/protocol"),
            ("dsh_output_retention", "packages/util/output-retention"),
            ("dsh_llm", "packages/llm/llm"),
            ("dsh_scope", "packages/core/scope"),
            ("dsh_session", "packages/core/session"),
            ("dsh_session_projection", "packages/session/session-projection"),
            ("dsh_system_prompt", "packages/core/system-prompt"),
            ("dsh_agent", "packages/core/agent"),
            ("dsh_tools", "packages/core/tools"),
            ("dsh_attachment", "packages/attachment/attachment"),
            ("dsh_commands", "packages/interaction/commands"),
            ("dsh_user_questions", "packages/interaction/user-questions"),
            ("dsh_plan_mode", "packages/plan/plan-mode"),
        ),
        forbidden_tokens=("use.rs", "extern \"C\"", "prop_own_value"),
        driver_kind="probe",
        probe_rel="tools/dsh/probes/dsh-plan-mode.ts",
        type_probe_rel="tools/dsh/probes/dsh-plan-mode-types.ts",
        pnpm_filters=(
            "@deepseek-ai/cordis...",
            "@deepseek-ai/dsh-agent-loop-testkit...",
            "@deepseek-ai/dsh-tool-executor-native...",
            "@deepseek-ai/dsh-tool-executor-ptc...",
            "@deepseek-ai/dsh-tool-testkit...",
            "@deepseek-ai/dsh-ptc-runtime...",
            "@deepseek-ai/dsh-user-questions...",
            "@deepseek-ai/dsh-commands...",
            "@deepseek-ai/dsh-system-prompt...",
            "@deepseek-ai/dsh-tools...",
            "@deepseek-ai/dsh-plan-mode...",
        ),
        ts_use_rc_loader=True,
        ts_typeprobe_relaxed_any=False,
        ts_typeprobe_cordis_dts=True,
        ts_typeprobe_node_types=True,
        ts_typeprobe_exact_optional=False,
        ts_node_flags=("--experimental-transform-types",),
        expected_case_steps=(
            ("case_1_config_and_projection_fold", (1, 2)),
            ("case_2_controller_between_and_open_turn", (1, 2)),
            ("case_3_plan_command_handlers", (1, 2)),
        ),
    ),
    "165": PlanSpec(
        plan_id="165",
        lock_key="165",
        map_rel="upstream/maps/packages/fs/tool-str-replace-editor/src/index.toml",
        target_module="index",
        target_rel="packages/fs/tool-str-replace-editor/src/index.at",
        test_rel="packages/fs/tool-str-replace-editor/tests/dsh_tool_str_replace_editor.spec.at",
        upstream_filter="@deepseek-ai/dsh-tool-str-replace-editor...",
        upstream_spec_rel="packages/fs/tool-str-replace-editor/tests/tools.spec.ts",
        tsconfig_pkg_name="@deepseek-ai/dsh-tool-str-replace-editor",
        tsconfig_expected_path="./packages/fs/tool-str-replace-editor/src",
        expected_vitest_count=16,
        expected_vitest_pending=0,
        expected_vitest_total_count=16,
        expected_auto_cases=3,
        auto_rt_budget=33_554_432,
        auto_pac_deps=(
            ("cosmokit", "vendor/cosmokit"),
            ("schemastery", "vendor/schemastery"),
            ("cordis", "vendor/cordis"),
            ("dsh_brand", "packages/util/brand"),
            ("dsh_error", "packages/util/error"),
            ("dsh_timeout", "packages/util/timeout"),
            ("util_values", "packages/util/values"),
            ("util_crypto", "packages/util/crypto"),
            ("home_paths", "packages/util/home-paths"),
            ("dsh_typert_protocol", "packages/typert/protocol"),
            ("dsh_output_retention", "packages/util/output-retention"),
            ("dsh_llm", "packages/llm/llm"),
            ("dsh_scope", "packages/core/scope"),
            ("dsh_session", "packages/core/session"),
            ("dsh_session_projection", "packages/session/session-projection"),
            ("dsh_system_prompt", "packages/core/system-prompt"),
            ("dsh_agent", "packages/core/agent"),
            ("dsh_tools", "packages/core/tools"),
            ("dsh_attachment", "packages/attachment/attachment"),
            ("dsh_fs_patch", "packages/fs/fs-patch"),
            ("dsh_fs", "packages/fs/fs"),
            ("dsh_sandbox", "packages/sandbox/sandbox"),
            ("dsh_tool_str_replace_editor", "packages/fs/tool-str-replace-editor"),
        ),
        forbidden_tokens=("use.rs", "extern \"C\"", "prop_own_value"),
        driver_kind="probe",
        probe_rel="tools/dsh/probes/dsh-tool-str-replace-editor.ts",
        type_probe_rel="tools/dsh/probes/dsh-tool-str-replace-editor-types.ts",
        pnpm_filters=(
            "@deepseek-ai/cordis...",
            "@deepseek-ai/dsh-agent-loop-testkit...",
            "@deepseek-ai/dsh-fs-local...",
            "@deepseek-ai/dsh-fs-observation-policy...",
            "@deepseek-ai/dsh-fs-sandbox...",
            "@deepseek-ai/dsh-tool-executor-native...",
            "@deepseek-ai/dsh-tool-testkit...",
            "@deepseek-ai/dsh-tools...",
            "@deepseek-ai/dsh-tool-str-replace-editor...",
        ),
        ts_use_rc_loader=True,
        ts_typeprobe_relaxed_any=False,
        ts_typeprobe_cordis_dts=True,
        ts_typeprobe_node_types=True,
        ts_typeprobe_exact_optional=False,
        ts_node_flags=("--experimental-transform-types",),
        expected_case_steps=(
            ("case_1_config_and_view_operations", (1, 2)),
            ("case_2_create_replace_insert_and_errors", (1, 2)),
            ("case_3_sandbox_denial_and_present_call", (1, 2)),
        ),
    ),
    "166": PlanSpec(
        plan_id="166",
        lock_key="166",
        map_rel="upstream/maps/packages/shell/pwsh-local/src/index.toml",
        target_module="index",
        target_rel="packages/shell/pwsh-local/src/index.at",
        test_rel="packages/shell/pwsh-local/tests/dsh_pwsh_local.spec.at",
        upstream_filter="@deepseek-ai/dsh-pwsh-local...",
        upstream_spec_rel="packages/shell/pwsh-local/tests/executor.spec.ts",
        extra_upstream_specs=("packages/shell/pwsh-local/tests/settings.spec.ts",),
        tsconfig_pkg_name="@deepseek-ai/dsh-pwsh-local",
        tsconfig_expected_path="./packages/shell/pwsh-local/src/index.ts",
        expected_vitest_count=46 if sys.platform == "win32" else 47,
        expected_vitest_pending=2 if sys.platform == "win32" else 1,
        expected_vitest_total_count=48,
        vitest_exclude_names=("accepts a link-shaped PATH candidate whose target cannot be stat-ed",) if sys.platform == "win32" else (),
        vitest_extra_args=("--testTimeout=30000",),
        expected_auto_cases=3,
        auto_rt_budget=33_554_432,
        auto_pac_deps=(
            ("cosmokit", "vendor/cosmokit"),
            ("schemastery", "vendor/schemastery"),
            ("cordis", "vendor/cordis"),
            ("dsh_brand", "packages/util/brand"),
            ("dsh_error", "packages/util/error"),
            ("dsh_http_proxy", "packages/util/http-proxy"),
            ("dsh_timeout", "packages/util/timeout"),
            ("util_values", "packages/util/values"),
            ("util_crypto", "packages/util/crypto"),
            ("home_paths", "packages/util/home-paths"),
            ("dsh_typert_protocol", "packages/typert/protocol"),
            ("dsh_output_retention", "packages/util/output-retention"),
            ("dsh_llm", "packages/llm/llm"),
            ("dsh_subprocess", "packages/subprocess/subprocess"),
            ("dsh_shell", "packages/shell/shell"),
            ("dsh_pwsh_local", "packages/shell/pwsh-local"),
        ),
        forbidden_tokens=("use.rs", "extern \"C\"", "prop_own_value"),
        driver_kind="probe",
        probe_rel="tools/dsh/probes/dsh-pwsh-local.ts",
        type_probe_rel="tools/dsh/probes/dsh-pwsh-local-types.ts",
        pnpm_filters=(
            "@deepseek-ai/cordis...",
            "@deepseek-ai/dsh-subprocess-local...",
            "@deepseek-ai/dsh-shell...",
            "@deepseek-ai/dsh-pwsh-local...",
        ),
        ts_use_rc_loader=True,
        ts_typeprobe_relaxed_any=False,
        ts_typeprobe_cordis_dts=True,
        ts_typeprobe_node_types=True,
        ts_typeprobe_exact_optional=False,
        ts_node_flags=("--experimental-transform-types",),
        expected_case_steps=(
            ("case_1_resolution_and_config_validation", (1, 2)),
            ("case_2_spec_resolve_and_execute_ok", (1, 2)),
            ("case_3_spawn_failure_and_kill", (1, 2)),
        ),
    ),
    "167": PlanSpec(
        plan_id="167",
        lock_key="167",
        map_rel="upstream/maps/packages/shell/tool-pwsh/src/index.toml",
        target_module="index",
        target_rel="packages/shell/tool-pwsh/src/index.at",
        test_rel="packages/shell/tool-pwsh/tests/dsh_tool_pwsh.spec.at",
        upstream_filter="@deepseek-ai/dsh-tool-pwsh...",
        upstream_spec_rel="packages/shell/tool-pwsh/tests/tools.spec.ts",
        extra_upstream_specs=(
            "packages/shell/tool-pwsh/tests/background.spec.ts",
            "packages/shell/tool-pwsh/tests/background-start.spec.ts",
            "packages/shell/tool-pwsh/tests/integration.spec.ts",
            "packages/shell/tool-pwsh/tests/loader.spec.ts",
        ),
        tsconfig_pkg_name="@deepseek-ai/dsh-tool-pwsh",
        tsconfig_expected_path="./packages/shell/tool-pwsh/src/index.ts",
        expected_vitest_count=111,
        expected_vitest_pending=0,
        expected_vitest_total_count=111,
        vitest_extra_args=("--testTimeout=30000",),
        expected_auto_cases=3,
        auto_rt_budget=33_554_432,
        auto_pac_deps=(
            ("cosmokit", "vendor/cosmokit"),
            ("schemastery", "vendor/schemastery"),
            ("cordis", "vendor/cordis"),
            ("dsh_brand", "packages/util/brand"),
            ("dsh_error", "packages/util/error"),
            ("dsh_http_proxy", "packages/util/http-proxy"),
            ("dsh_timeout", "packages/util/timeout"),
            ("util_values", "packages/util/values"),
            ("util_crypto", "packages/util/crypto"),
            ("home_paths", "packages/util/home-paths"),
            ("dsh_typert_protocol", "packages/typert/protocol"),
            ("dsh_output_retention", "packages/util/output-retention"),
            ("dsh_llm", "packages/llm/llm"),
            ("dsh_scope", "packages/core/scope"),
            ("dsh_session", "packages/core/session"),
            ("dsh_session_projection", "packages/session/session-projection"),
            ("dsh_system_prompt", "packages/core/system-prompt"),
            ("dsh_agent", "packages/core/agent"),
            ("dsh_tools", "packages/core/tools"),
            ("dsh_fs_patch", "packages/fs/fs-patch"),
            ("dsh_fs", "packages/fs/fs"),
            ("dsh_sandbox", "packages/sandbox/sandbox"),
            ("dsh_sandbox_policy", "packages/sandbox/sandbox-policy"),
            ("dsh_working_directory", "packages/session/working-directory"),
            ("dsh_user_approval", "packages/interaction/user-approval"),
            ("dsh_subprocess", "packages/subprocess/subprocess"),
            ("dsh_shell", "packages/shell/shell"),
            ("dsh_shell_env", "packages/shell/shell-env"),
            ("dsh_jobs", "packages/jobs/jobs"),
            ("dsh_tool_pwsh", "packages/shell/tool-pwsh"),
        ),
        forbidden_tokens=("use.rs", "extern \"C\"", "prop_own_value"),
        driver_kind="probe",
        probe_rel="tools/dsh/probes/dsh-tool-pwsh.ts",
        type_probe_rel="tools/dsh/probes/dsh-tool-pwsh-types.ts",
        pnpm_filters=(
            "@deepseek-ai/cordis...",
            "@deepseek-ai/dsh-tool-pwsh...",
        ),
        ts_use_rc_loader=True,
        ts_typeprobe_relaxed_any=True,
        ts_typeprobe_cordis_dts=True,
        ts_typeprobe_node_types=True,
        ts_typeprobe_exact_optional=False,
        ts_node_flags=("--experimental-transform-types",),
        expected_case_steps=(
            ("case_1_validation_render_and_present", (1, 2)),
            ("case_2_foreground_sandbox_and_errors", (1, 2)),
            ("case_3_jobs_background_and_promotion", (1, 2)),
        ),
    ),
    "168": PlanSpec(
        plan_id="168",
        lock_key="168",
        map_rel="upstream/maps/packages/shell/pwsh-sandbox/src/index.toml",
        target_module="index",
        target_rel="packages/shell/pwsh-sandbox/src/index.at",
        test_rel="packages/shell/pwsh-sandbox/tests/dsh_pwsh_sandbox.spec.at",
        upstream_filter="@deepseek-ai/dsh-pwsh-sandbox...",
        upstream_spec_rel="packages/shell/pwsh-sandbox/tests/sandbox.spec.ts",
        extra_upstream_specs=("packages/shell/pwsh-sandbox/tests/foreground-timeout.spec.ts",),
        tsconfig_pkg_name="@deepseek-ai/dsh-pwsh-sandbox",
        tsconfig_expected_path="./packages/shell/pwsh-sandbox/src",
        expected_vitest_count=29 if sys.platform == "win32" else 31,
        expected_vitest_pending=2 if sys.platform == "win32" else 0,
        expected_vitest_total_count=31,
        vitest_extra_args=("--testTimeout=30000",),
        expected_auto_cases=3,
        auto_rt_budget=33_554_432,
        auto_pac_deps=(
            ("cosmokit", "vendor/cosmokit"),
            ("schemastery", "vendor/schemastery"),
            ("cordis", "vendor/cordis"),
            ("dsh_brand", "packages/util/brand"),
            ("dsh_error", "packages/util/error"),
            ("dsh_http_proxy", "packages/util/http-proxy"),
            ("dsh_timeout", "packages/util/timeout"),
            ("util_values", "packages/util/values"),
            ("util_crypto", "packages/util/crypto"),
            ("home_paths", "packages/util/home-paths"),
            ("dsh_typert_protocol", "packages/typert/protocol"),
            ("dsh_output_retention", "packages/util/output-retention"),
            ("dsh_llm", "packages/llm/llm"),
            ("dsh_scope", "packages/core/scope"),
            ("dsh_session", "packages/core/session"),
            ("dsh_session_projection", "packages/session/session-projection"),
            ("dsh_system_prompt", "packages/core/system-prompt"),
            ("dsh_subprocess", "packages/subprocess/subprocess"),
            ("dsh_shell", "packages/shell/shell"),
            ("dsh_sandbox", "packages/sandbox/sandbox"),
            ("dsh_sandbox_policy", "packages/sandbox/sandbox-policy"),
            ("dsh_pwsh_local", "packages/shell/pwsh-local"),
            ("dsh_pwsh_sandbox", "packages/shell/pwsh-sandbox"),
        ),
        forbidden_tokens=("use.rs", "extern \"C\"", "prop_own_value"),
        driver_kind="probe",
        probe_rel="tools/dsh/probes/dsh-pwsh-sandbox.ts",
        type_probe_rel="tools/dsh/probes/dsh-pwsh-sandbox-types.ts",
        pnpm_filters=(
            "@deepseek-ai/cordis...",
            "@deepseek-ai/dsh-subprocess-local...",
            "@deepseek-ai/dsh-shell...",
            "@deepseek-ai/dsh-pwsh-local...",
            "@deepseek-ai/dsh-pwsh-sandbox...",
        ),
        ts_use_rc_loader=True,
        ts_typeprobe_relaxed_any=True,
        ts_typeprobe_cordis_dts=True,
        ts_typeprobe_node_types=True,
        ts_typeprobe_exact_optional=False,
        ts_node_flags=("--experimental-transform-types",),
        expected_case_steps=(
            ("case_1_helpers_classification", (1, 2)),
            ("case_2_resolve_and_foreground_modes", (1, 2)),
            ("case_3_background_facts_and_abort", (1, 2)),
        ),
    ),
    "169": PlanSpec(
        plan_id="169",
        lock_key="169",
        map_rel="upstream/maps/packages/shell/tool-pwsh-persistent/src/index.toml",
        target_module="index",
        target_rel="packages/shell/tool-pwsh-persistent/src/index.at",
        test_rel="packages/shell/tool-pwsh-persistent/tests/dsh_tool_pwsh_persistent.spec.at",
        upstream_filter="@deepseek-ai/dsh-tool-pwsh-persistent...",
        upstream_spec_rel="packages/shell/tool-pwsh-persistent/tests/tools.spec.ts",
        extra_upstream_specs=(
            "packages/shell/tool-pwsh-persistent/tests/readiness-timeline.spec.ts",
            "packages/shell/tool-pwsh-persistent/tests/loader-composition.spec.ts",
        ),
        tsconfig_pkg_name="@deepseek-ai/dsh-tool-pwsh-persistent",
        tsconfig_expected_path="./packages/shell/tool-pwsh-persistent/src",
        expected_vitest_count=48,
        expected_vitest_pending=0,
        expected_vitest_total_count=48,
        vitest_extra_args=("--testTimeout=30000",),
        expected_auto_cases=3,
        auto_rt_budget=33_554_432,
        auto_pac_deps=(
            ("cosmokit", "vendor/cosmokit"),
            ("schemastery", "vendor/schemastery"),
            ("cordis", "vendor/cordis"),
            ("dsh_brand", "packages/util/brand"),
            ("dsh_error", "packages/util/error"),
            ("dsh_timeout", "packages/util/timeout"),
            ("util_values", "packages/util/values"),
            ("util_crypto", "packages/util/crypto"),
            ("dsh_typert_protocol", "packages/typert/protocol"),
            ("dsh_output_retention", "packages/util/output-retention"),
            ("dsh_llm", "packages/llm/llm"),
            ("dsh_scope", "packages/core/scope"),
            ("dsh_session", "packages/core/session"),
            ("dsh_system_prompt", "packages/core/system-prompt"),
            ("dsh_agent", "packages/core/agent"),
            ("dsh_tools", "packages/core/tools"),
            ("dsh_terminal", "packages/terminal/terminal"),
            ("dsh_tool_pwsh_persistent", "packages/shell/tool-pwsh-persistent"),
        ),
        forbidden_tokens=("use.rs", "extern \"C\"", "prop_own_value"),
        driver_kind="probe",
        probe_rel="tools/dsh/probes/dsh-tool-pwsh-persistent.ts",
        type_probe_rel="tools/dsh/probes/dsh-tool-pwsh-persistent-types.ts",
        pnpm_filters=(
            "@deepseek-ai/cordis...",
            "@deepseek-ai/dsh-tool-pwsh-persistent...",
        ),
        ts_use_rc_loader=True,
        ts_typeprobe_relaxed_any=True,
        ts_typeprobe_cordis_dts=True,
        ts_typeprobe_node_types=True,
        ts_typeprobe_exact_optional=False,
        ts_node_flags=("--experimental-transform-types",),
        expected_case_steps=(
            ("case_1_config_validation_and_contract", (1, 2)),
            ("case_2_reuse_quoting_scrollback_and_stdin", (1, 2)),
            ("case_3_exit_abort_and_dispose", (1, 2)),
        ),
    ),
    "170": PlanSpec(
        plan_id="170",
        lock_key="170",
        map_rel="upstream/maps/packages/shell/tool-bash-persistent/src/index.toml",
        target_module="index",
        target_rel="packages/shell/tool-bash-persistent/src/index.at",
        test_rel="packages/shell/tool-bash-persistent/tests/dsh_tool_bash_persistent.spec.at",
        upstream_filter="@deepseek-ai/dsh-tool-bash-persistent...",
        upstream_spec_rel="packages/shell/tool-bash-persistent/tests/tools.spec.ts",
        extra_upstream_specs=("packages/shell/tool-bash-persistent/tests/loader-composition.spec.ts",),
        tsconfig_pkg_name="@deepseek-ai/dsh-tool-bash-persistent",
        tsconfig_expected_path="./packages/shell/tool-bash-persistent/src",
        expected_vitest_count=26 if sys.platform == "win32" else 27,
        expected_vitest_pending=1 if sys.platform == "win32" else 0,
        expected_vitest_total_count=27,
        vitest_extra_args=("--testTimeout=30000",),
        expected_auto_cases=3,
        auto_rt_budget=33_554_432,
        auto_pac_deps=(
            ("cosmokit", "vendor/cosmokit"),
            ("schemastery", "vendor/schemastery"),
            ("cordis", "vendor/cordis"),
            ("dsh_brand", "packages/util/brand"),
            ("dsh_error", "packages/util/error"),
            ("dsh_timeout", "packages/util/timeout"),
            ("util_values", "packages/util/values"),
            ("util_crypto", "packages/util/crypto"),
            ("dsh_typert_protocol", "packages/typert/protocol"),
            ("dsh_output_retention", "packages/util/output-retention"),
            ("dsh_llm", "packages/llm/llm"),
            ("dsh_scope", "packages/core/scope"),
            ("dsh_session", "packages/core/session"),
            ("dsh_system_prompt", "packages/core/system-prompt"),
            ("dsh_agent", "packages/core/agent"),
            ("dsh_tools", "packages/core/tools"),
            ("dsh_terminal", "packages/terminal/terminal"),
            ("dsh_tool_bash_persistent", "packages/shell/tool-bash-persistent"),
        ),
        forbidden_tokens=("use.rs", "extern \"C\"", "prop_own_value"),
        driver_kind="probe",
        probe_rel="tools/dsh/probes/dsh-tool-bash-persistent.ts",
        type_probe_rel="tools/dsh/probes/dsh-tool-bash-persistent-types.ts",
        pnpm_filters=(
            "@deepseek-ai/cordis...",
            "@deepseek-ai/dsh-tool-bash-persistent...",
        ),
        ts_use_rc_loader=True,
        ts_typeprobe_relaxed_any=True,
        ts_typeprobe_cordis_dts=True,
        ts_typeprobe_node_types=True,
        ts_typeprobe_exact_optional=False,
        ts_node_flags=("--experimental-transform-types",),
        expected_case_steps=(
            ("case_1_config_validation_and_contract", (1, 2)),
            ("case_2_init_quoting_trim_and_stdin", (1, 2)),
            ("case_3_init_rejected_exit_and_dispose", (1, 2)),
        ),
    ),
    "171": PlanSpec(
        plan_id="171",
        lock_key="171",
        map_rel="upstream/maps/packages/fs/tool-fs-search/src/search-core.toml",
        target_module="search_core",
        target_rel="packages/fs/tool-fs-search/src/search_core.at",
        test_rel="packages/fs/tool-fs-search/tests/dsh_tool_fs_search_core.spec.at",
        upstream_filter="@deepseek-ai/dsh-tool-fs-search...",
        upstream_spec_rel="packages/fs/tool-fs-search/tests/presentation.spec.ts",
        extra_upstream_specs=(
            "packages/fs/tool-fs-search/tests/rg-path.spec.ts",
            "packages/fs/tool-fs-search/tests/load-path.spec.ts",
        ),
        tsconfig_pkg_name="@deepseek-ai/dsh-tool-fs-search",
        tsconfig_expected_path="./packages/fs/tool-fs-search/src",
        expected_vitest_count=22,
        expected_vitest_pending=0,
        expected_vitest_total_count=22,
        vitest_extra_args=("--testTimeout=30000",),
        expected_auto_cases=3,
        auto_rt_budget=33_554_432,
        auto_pac_deps=(
            ("cosmokit", "vendor/cosmokit"),
            ("schemastery", "vendor/schemastery"),
            ("cordis", "vendor/cordis"),
            ("dsh_brand", "packages/util/brand"),
            ("dsh_error", "packages/util/error"),
            ("dsh_timeout", "packages/util/timeout"),
            ("util_values", "packages/util/values"),
            ("util_crypto", "packages/util/crypto"),
            ("dsh_typert_protocol", "packages/typert/protocol"),
            ("dsh_llm", "packages/llm/llm"),
            ("dsh_output_retention", "packages/util/output-retention"),
            ("dsh_spill", "packages/spill/spill"),
            ("dsh_http_proxy", "packages/util/http-proxy"),
            ("dsh_subprocess", "packages/subprocess/subprocess"),
            ("dsh_scope", "packages/core/scope"),
            ("dsh_tools", "packages/core/tools"),
            ("dsh_util_ripgrep", "packages/util/ripgrep"),
            ("dsh_tool_fs_search", "packages/fs/tool-fs-search"),
        ),
        forbidden_tokens=("use.rs", "extern \"C\"", "prop_own_value"),
        driver_kind="probe",
        probe_rel="tools/dsh/probes/dsh-tool-fs-search-core.ts",
        type_probe_rel="tools/dsh/probes/dsh-tool-fs-search-core-types.ts",
        pnpm_filters=(
            "@deepseek-ai/cordis...",
            "@deepseek-ai/dsh-tool-fs-search...",
        ),
        ts_use_rc_loader=True,
        ts_typeprobe_relaxed_any=True,
        ts_typeprobe_cordis_dts=True,
        ts_typeprobe_node_types=True,
        ts_typeprobe_exact_optional=False,
        ts_node_flags=("--experimental-transform-types",),
        expected_case_steps=(
            ("case_1_direct_call_and_constants", (1, 2)),
            ("case_2_search_core_paths_retention_and_ripgrep", (1, 2)),
            ("case_3_presentation_and_spill", (1, 2)),
        ),
    ),
    "172": PlanSpec(
        plan_id="172",
        lock_key="172",
        map_rel="upstream/maps/packages/fs/tool-fs-search/src/index.toml",
        target_module="index",
        target_rel="packages/fs/tool-fs-search/src/index.at",
        test_rel="packages/fs/tool-fs-search/tests/dsh_tool_fs_search.spec.at",
        upstream_filter="@deepseek-ai/dsh-tool-fs-search...",
        upstream_spec_rel="packages/fs/tool-fs-search/tests/tools.spec.ts",
        extra_upstream_specs=(
            "packages/fs/tool-fs-search/tests/integration.spec.ts",
        ),
        tsconfig_pkg_name="@deepseek-ai/dsh-tool-fs-search",
        tsconfig_expected_path="./packages/fs/tool-fs-search/src",
        expected_vitest_count=159,
        expected_vitest_pending=1,
        expected_vitest_total_count=160,
        vitest_extra_args=("--testTimeout=30000",),
        expected_auto_cases=3,
        auto_rt_budget=33_554_432,
        auto_pac_deps=(
            ("cosmokit", "vendor/cosmokit"),
            ("schemastery", "vendor/schemastery"),
            ("cordis", "vendor/cordis"),
            ("dsh_brand", "packages/util/brand"),
            ("dsh_error", "packages/util/error"),
            ("dsh_timeout", "packages/util/timeout"),
            ("util_values", "packages/util/values"),
            ("util_crypto", "packages/util/crypto"),
            ("dsh_typert_protocol", "packages/typert/protocol"),
            ("dsh_llm", "packages/llm/llm"),
            ("dsh_output_retention", "packages/util/output-retention"),
            ("dsh_spill", "packages/spill/spill"),
            ("dsh_http_proxy", "packages/util/http-proxy"),
            ("dsh_subprocess", "packages/subprocess/subprocess"),
            ("dsh_scope", "packages/core/scope"),
            ("dsh_tools", "packages/core/tools"),
            ("dsh_util_ripgrep", "packages/util/ripgrep"),
            ("dsh_tool_fs_search", "packages/fs/tool-fs-search"),
        ),
        forbidden_tokens=("use.rs", "extern \"C\"", "prop_own_value"),
        driver_kind="probe",
        probe_rel="tools/dsh/probes/dsh-tool-fs-search.ts",
        type_probe_rel="tools/dsh/probes/dsh-tool-fs-search-types.ts",
        pnpm_filters=(
            "@deepseek-ai/cordis...",
            "@deepseek-ai/dsh-tool-fs-search...",
        ),
        ts_use_rc_loader=True,
        ts_typeprobe_relaxed_any=True,
        ts_typeprobe_cordis_dts=True,
        ts_typeprobe_node_types=True,
        ts_typeprobe_exact_optional=False,
        ts_node_flags=("--experimental-transform-types",),
        expected_case_steps=(
            ("case_1_glob_args_cmd_and_sampling", (1, 2)),
            ("case_2_grep_args_parse_and_format", (1, 2)),
            ("case_3_plugin_apply_and_post_execute", (1, 2)),
        ),
    ),
    "173": PlanSpec(
        plan_id="173",
        lock_key="173",
        map_rel="upstream/maps/packages/lsp/tool-lsp/src/index.toml",
        target_module="index",
        target_rel="packages/lsp/tool-lsp/src/index.at",
        test_rel="packages/lsp/tool-lsp/tests/dsh_tool_lsp.spec.at",
        upstream_filter="@deepseek-ai/dsh-tool-lsp...",
        upstream_spec_rel="packages/lsp/tool-lsp/tests/render.spec.ts",
        extra_upstream_specs=(
            "packages/lsp/tool-lsp/tests/tool-lsp.spec.ts",
            "packages/lsp/tool-lsp/tests/load-path.spec.ts",
            "packages/lsp/tool-lsp/tests/integration.spec.ts",
        ),
        tsconfig_pkg_name="@deepseek-ai/dsh-tool-lsp",
        tsconfig_expected_path="./packages/lsp/tool-lsp/src",
        expected_vitest_count=51,
        expected_vitest_pending=0,
        expected_vitest_total_count=51,
        vitest_extra_args=("--testTimeout=30000",),
        expected_auto_cases=3,
        auto_rt_budget=33_554_432,
        auto_pac_deps=(
            ("cosmokit", "vendor/cosmokit"),
            ("schemastery", "vendor/schemastery"),
            ("cordis", "vendor/cordis"),
            ("dsh_brand", "packages/util/brand"),
            ("dsh_error", "packages/util/error"),
            ("dsh_timeout", "packages/util/timeout"),
            ("util_values", "packages/util/values"),
            ("util_crypto", "packages/util/crypto"),
            ("dsh_typert_protocol", "packages/typert/protocol"),
            ("dsh_llm", "packages/llm/llm"),
            ("dsh_scope", "packages/core/scope"),
            ("dsh_tools", "packages/core/tools"),
            ("dsh_lsp", "packages/lsp/lsp"),
            ("dsh_tool_lsp", "packages/lsp/tool-lsp"),
        ),
        forbidden_tokens=("use.rs", "extern \"C\"", "prop_own_value"),
        driver_kind="probe",
        probe_rel="tools/dsh/probes/dsh-tool-lsp.ts",
        type_probe_rel="tools/dsh/probes/dsh-tool-lsp-types.ts",
        pnpm_filters=(
            "@deepseek-ai/cordis...",
            "@deepseek-ai/dsh-tool-lsp...",
        ),
        ts_use_rc_loader=True,
        ts_typeprobe_relaxed_any=True,
        ts_typeprobe_cordis_dts=True,
        ts_typeprobe_node_types=True,
        ts_typeprobe_exact_optional=False,
        ts_node_flags=("--experimental-transform-types",),
        expected_case_steps=(
            ("case_1_args_and_render_uri", (1, 2)),
            ("case_2_format_and_present", (1, 2)),
            ("case_3_plugin_apply_and_execute", (1, 2)),
        ),
    ),
    "174": PlanSpec(
        plan_id="174",
        lock_key="174",
        map_rel="upstream/maps/packages/host/plugin-inventory/src/index.toml",
        target_module="index",
        target_rel="packages/host/plugin-inventory/src/index.at",
        test_rel="packages/host/plugin-inventory/tests/dsh_host_plugin_inventory.spec.at",
        upstream_filter="@deepseek-ai/dsh-host-plugin-inventory...",
        upstream_spec_rel="packages/host/plugin-inventory/tests/inventory.spec.ts",
        tsconfig_pkg_name="@deepseek-ai/dsh-host-plugin-inventory",
        tsconfig_expected_path="./packages/host/plugin-inventory/src",
        expected_vitest_count=9,
        expected_vitest_pending=0,
        expected_vitest_total_count=9,
        vitest_extra_args=("--testTimeout=30000",),
        expected_auto_cases=3,
        auto_rt_budget=33_554_432,
        auto_pac_deps=(
            ("cosmokit", "vendor/cosmokit"),
            ("schemastery", "vendor/schemastery"),
            ("cordis", "vendor/cordis"),
            ("dsh_brand", "packages/util/brand"),
            ("dsh_typert_protocol", "packages/typert/protocol"),
            ("dsh_host_plugin_inventory", "packages/host/plugin-inventory"),
        ),
        forbidden_tokens=("use.rs", "extern \"C\"", "prop_own_value"),
        driver_kind="probe",
        probe_rel="tools/dsh/probes/dsh-host-plugin-inventory.ts",
        type_probe_rel="tools/dsh/probes/dsh-host-plugin-inventory-types.ts",
        pnpm_filters=(
            "@deepseek-ai/cordis...",
            "@deepseek-ai/dsh-host-plugin-inventory...",
        ),
        ts_use_rc_loader=True,
        ts_typeprobe_relaxed_any=True,
        ts_typeprobe_cordis_dts=True,
        ts_typeprobe_node_types=True,
        ts_typeprobe_exact_optional=False,
        ts_node_flags=("--experimental-transform-types",),
        expected_case_steps=(
            ("case_1_entries_and_phases", (1, 2)),
            ("case_2_failed_diagnostics", (1, 2)),
            ("case_3_presets_and_gateway", (1, 2)),
        ),
    ),
    "175": PlanSpec(
        plan_id="175",
        lock_key="175",
        map_rel="upstream/maps/packages/goal/goal/src/fold.toml",
        target_module="fold",
        target_rel="packages/goal/goal/src/fold.at",
        test_rel="packages/goal/goal/tests/dsh_goal_core.spec.at",
        upstream_filter="@deepseek-ai/dsh-goal...",
        upstream_spec_rel="packages/goal/goal/tests/projection.spec.ts",
        tsconfig_pkg_name="@deepseek-ai/dsh-goal",
        tsconfig_expected_path="./packages/goal/goal/src",
        expected_vitest_count=8,
        expected_vitest_pending=0,
        expected_vitest_total_count=8,
        vitest_extra_args=("--testTimeout=30000",),
        expected_auto_cases=3,
        auto_rt_budget=33_554_432,
        auto_pac_deps=(
            ("cosmokit", "vendor/cosmokit"),
            ("schemastery", "vendor/schemastery"),
            ("cordis", "vendor/cordis"),
            ("dsh_brand", "packages/util/brand"),
            ("dsh_error", "packages/util/error"),
            ("dsh_timeout", "packages/util/timeout"),
            ("util_values", "packages/util/values"),
            ("util_crypto", "packages/util/crypto"),
            ("home_paths", "packages/util/home-paths"),
            ("dsh_typert_protocol", "packages/typert/protocol"),
            ("dsh_output_retention", "packages/util/output-retention"),
            ("dsh_llm", "packages/llm/llm"),
            ("dsh_session", "packages/core/session"),
            ("dsh_session_projection", "packages/session/session-projection"),
            ("dsh_scope", "packages/core/scope"),
            ("dsh_agent", "packages/core/agent"),
            ("dsh_goal", "packages/goal/goal"),
        ),
        forbidden_tokens=("use.rs", "extern \"C\"", "prop_own_value"),
        driver_kind="probe",
        probe_rel="tools/dsh/probes/dsh-goal-core.ts",
        type_probe_rel="tools/dsh/probes/dsh-goal-core-types.ts",
        pnpm_filters=(
            "@deepseek-ai/cordis...",
            "@deepseek-ai/dsh-goal...",
        ),
        ts_use_rc_loader=True,
        ts_typeprobe_relaxed_any=True,
        ts_typeprobe_cordis_dts=True,
        ts_typeprobe_node_types=True,
        ts_typeprobe_exact_optional=False,
        ts_node_flags=("--experimental-transform-types",),
        expected_case_steps=(
            ("case_1_runtime_and_decode", (1, 2)),
            ("case_2_transitions_and_rounds", (1, 2)),
            ("case_3_clear_reuse_and_fold", (1, 2)),
        ),
    ),
    "176": PlanSpec(
        plan_id="176",
        lock_key="176",
        map_rel="upstream/maps/packages/goal/goal/src/index.toml",
        target_module="index",
        target_rel="packages/goal/goal/src/index.at",
        test_rel="packages/goal/goal/tests/dsh_goal.spec.at",
        upstream_filter="@deepseek-ai/dsh-goal...",
        upstream_spec_rel="packages/goal/goal/tests/goal.spec.ts",
        tsconfig_pkg_name="@deepseek-ai/dsh-goal",
        tsconfig_expected_path="./packages/goal/goal/src",
        expected_vitest_count=36,
        expected_vitest_pending=0,
        expected_vitest_total_count=36,
        vitest_extra_args=("--testTimeout=30000",),
        expected_auto_cases=3,
        auto_rt_budget=33_554_432,
        auto_pac_deps=(
            ("cosmokit", "vendor/cosmokit"),
            ("schemastery", "vendor/schemastery"),
            ("cordis", "vendor/cordis"),
            ("dsh_brand", "packages/util/brand"),
            ("dsh_error", "packages/util/error"),
            ("dsh_timeout", "packages/util/timeout"),
            ("util_values", "packages/util/values"),
            ("util_crypto", "packages/util/crypto"),
            ("home_paths", "packages/util/home-paths"),
            ("dsh_typert_protocol", "packages/typert/protocol"),
            ("dsh_output_retention", "packages/util/output-retention"),
            ("dsh_llm", "packages/llm/llm"),
            ("dsh_session", "packages/core/session"),
            ("dsh_session_projection", "packages/session/session-projection"),
            ("dsh_scope", "packages/core/scope"),
            ("dsh_agent", "packages/core/agent"),
            ("dsh_goal", "packages/goal/goal"),
        ),
        forbidden_tokens=("use.rs", "extern \"C\"", "prop_own_value"),
        driver_kind="probe",
        probe_rel="tools/dsh/probes/dsh-goal.ts",
        type_probe_rel="tools/dsh/probes/dsh-goal-types.ts",
        pnpm_filters=(
            "@deepseek-ai/cordis...",
            "@deepseek-ai/dsh-goal...",
        ),
        ts_use_rc_loader=True,
        ts_typeprobe_relaxed_any=True,
        ts_typeprobe_cordis_dts=True,
        ts_typeprobe_node_types=True,
        ts_typeprobe_exact_optional=False,
        ts_node_flags=("--experimental-transform-types",),
        expected_case_steps=(
            ("case_1_projection_and_create", (1, 2)),
            ("case_2_cas_mutations_and_guards", (1, 2)),
            ("case_3_clear_remote_and_events", (1, 2)),
        ),
    ),
    "177": PlanSpec(
        plan_id="177",
        lock_key="177",
        map_rel="upstream/maps/packages/host/directory-picker-browse/src/index.toml",
        target_module="index",
        target_rel="packages/host/directory-picker-browse/src/index.at",
        test_rel="packages/host/directory-picker-browse/tests/dsh_host_directory_picker_browse.spec.at",
        upstream_filter="@deepseek-ai/dsh-host-directory-picker-browse...",
        upstream_spec_rel="packages/host/directory-picker-browse/tests/service.spec.ts",
        tsconfig_pkg_name="@deepseek-ai/dsh-host-directory-picker-browse",
        tsconfig_expected_path="./packages/host/directory-picker-browse/src",
        expected_vitest_count=13,
        expected_vitest_pending=0,
        expected_vitest_total_count=13,
        vitest_extra_args=("--testTimeout=30000",),
        expected_auto_cases=3,
        auto_rt_budget=33_554_432,
        auto_pac_deps=(
            ("cosmokit", "vendor/cosmokit"),
            ("schemastery", "vendor/schemastery"),
            ("cordis", "vendor/cordis"),
            ("dsh_brand", "packages/util/brand"),
            ("dsh_error", "packages/util/error"),
            ("dsh_timeout", "packages/util/timeout"),
            ("util_values", "packages/util/values"),
            ("util_crypto", "packages/util/crypto"),
            ("home_paths", "packages/util/home-paths"),
            ("dsh_typert_protocol", "packages/typert/protocol"),
            ("dsh_output_retention", "packages/util/output-retention"),
            ("dsh_llm", "packages/llm/llm"),
            ("dsh_host_directory_picker", "packages/host/directory-picker"),
            ("dsh_host_directory_picker_browse", "packages/host/directory-picker-browse"),
        ),
        forbidden_tokens=("use.rs", "extern \"C\"", "prop_own_value"),
        driver_kind="probe",
        probe_rel="tools/dsh/probes/dsh-host-directory-picker-browse.ts",
        type_probe_rel="tools/dsh/probes/dsh-host-directory-picker-browse-types.ts",
        pnpm_filters=(
            "@deepseek-ai/cordis...",
            "@deepseek-ai/dsh-host-directory-picker-browse...",
        ),
        ts_use_rc_loader=True,
        ts_typeprobe_relaxed_any=True,
        ts_typeprobe_cordis_dts=True,
        ts_typeprobe_node_types=True,
        ts_typeprobe_exact_optional=False,
        ts_node_flags=("--experimental-transform-types",),
        expected_case_steps=(
            ("case_1_pure_helpers", (1, 2)),
            ("case_2_list_and_truncation", (1, 2)),
            ("case_3_create_directory", (1, 2)),
        ),
    ),
    "178": PlanSpec(
        plan_id="178",
        lock_key="178",
        map_rel="upstream/maps/packages/skill/skill-office/src/index.toml",
        target_module="index",
        target_rel="packages/skill/skill-office/src/index.at",
        test_rel="packages/skill/skill-office/tests/dsh_skill_office.spec.at",
        upstream_filter="@deepseek-ai/dsh-skill-office...",
        upstream_spec_rel="packages/skill/skill-office/tests/skill-office.spec.ts",
        extra_upstream_specs=(
            "packages/skill/skill-office/tests/progressive-loading.spec.ts",
            "packages/skill/skill-office/tests/render-context.spec.ts",
        ),
        tsconfig_pkg_name="@deepseek-ai/dsh-skill-office",
        tsconfig_expected_path="./packages/skill/skill-office/src",
        expected_vitest_count=27,
        expected_vitest_pending=0,
        expected_vitest_total_count=27,
        vitest_extra_args=("--testTimeout=30000",),
        expected_auto_cases=3,
        auto_rt_budget=33_554_432,
        auto_pac_deps=(
            ("cosmokit", "vendor/cosmokit"),
            ("schemastery", "vendor/schemastery"),
            ("cordis", "vendor/cordis"),
            ("dsh_brand", "packages/util/brand"),
            ("dsh_error", "packages/util/error"),
            ("dsh_timeout", "packages/util/timeout"),
            ("util_values", "packages/util/values"),
            ("dsh_scope", "packages/core/scope"),
            ("dsh_skill", "packages/skill/skill"),
            ("dsh_skill_office", "packages/skill/skill-office"),
        ),
        forbidden_tokens=("use.rs", "extern \"C\"", "prop_own_value"),
        driver_kind="probe",
        probe_rel="tools/dsh/probes/dsh-skill-office.ts",
        type_probe_rel="tools/dsh/probes/dsh-skill-office-types.ts",
        pnpm_filters=(
            "@deepseek-ai/cordis...",
            "@deepseek-ai/dsh-skill-office...",
        ),
        ts_use_rc_loader=True,
        ts_typeprobe_relaxed_any=True,
        ts_typeprobe_cordis_dts=True,
        ts_typeprobe_node_types=True,
        ts_typeprobe_exact_optional=False,
        ts_node_flags=("--experimental-transform-types",),
        expected_case_steps=(
            ("case_1_metadata_and_discovery", (1, 2)),
            ("case_2_get_and_python_env", (1, 2)),
            ("case_3_failures_and_invalidation", (1, 2)),
        ),
    ),
    "179": PlanSpec(
        plan_id="179",
        lock_key="179",
        map_rel="upstream/maps/packages/web/web-fetch-http/src/index.toml",
        target_module="index",
        target_rel="packages/web/web-fetch-http/src/index.at",
        test_rel="packages/web/web-fetch-http/tests/dsh_web_fetch_http.spec.at",
        upstream_filter="@deepseek-ai/dsh-web-fetch-http...",
        upstream_spec_rel="packages/web/web-fetch-http/tests/fetch-http.spec.ts",
        extra_upstream_specs=("packages/web/web-fetch-http/tests/proxy.spec.ts",),
        tsconfig_pkg_name="@deepseek-ai/dsh-web-fetch-http",
        tsconfig_expected_path="./packages/web/web-fetch-http/src",
        expected_vitest_count=80,
        expected_vitest_pending=0,
        expected_vitest_total_count=80,
        vitest_extra_args=("--testTimeout=30000", "--no-file-parallelism", "--maxWorkers=1"),
        expected_auto_cases=3,
        auto_rt_budget=33_554_432,
        auto_pac_deps=(
            ("cosmokit", "vendor/cosmokit"),
            ("schemastery", "vendor/schemastery"),
            ("cordis", "vendor/cordis"),
            ("dsh_brand", "packages/util/brand"),
            ("dsh_error", "packages/util/error"),
            ("dsh_timeout", "packages/util/timeout"),
            ("util_values", "packages/util/values"),
            ("util_crypto", "packages/util/crypto"),
            ("dsh_typert_protocol", "packages/typert/protocol"),
            ("dsh_llm", "packages/llm/llm"),
            ("dsh_web", "packages/web/web"),
            ("dsh_web_fetch_http", "packages/web/web-fetch-http"),
        ),
        forbidden_tokens=("use.rs", "extern \"C\"", "prop_own_value"),
        driver_kind="probe",
        probe_rel="tools/dsh/probes/dsh-web-fetch-http.ts",
        type_probe_rel="tools/dsh/probes/dsh-web-fetch-http-types.ts",
        pnpm_filters=(
            "@deepseek-ai/cordis...",
            "@deepseek-ai/dsh-web-fetch-http...",
        ),
        ts_use_rc_loader=True,
        ts_typeprobe_relaxed_any=True,
        ts_typeprobe_cordis_dts=True,
        ts_typeprobe_node_types=True,
        ts_typeprobe_exact_optional=False,
        ts_node_flags=("--experimental-transform-types",),
        expected_case_steps=(
            ("case_1_policy_rules", (1, 2)),
            ("case_2_provider_fetch_and_redirects", (1, 2)),
            ("case_3_plugin_config_and_apply", (1, 2)),
        ),
    ),
    "180": PlanSpec(
        plan_id="180",
        lock_key="180",
        map_rel="upstream/maps/packages/fs/fs-local/src/fsio.toml",
        target_module="fsio",
        target_rel="packages/fs/fs-local/src/fsio.at",
        test_rel="packages/fs/fs-local/tests/dsh_fs_local_core.spec.at",
        upstream_filter="@deepseek-ai/dsh-fs-local...",
        upstream_spec_rel="packages/fs/fs-local/tests/fsio.spec.ts",
        extra_upstream_specs=("packages/fs/fs-local/tests/win32.spec.ts",),
        tsconfig_pkg_name="@deepseek-ai/dsh-fs-local",
        tsconfig_expected_path="./packages/fs/fs-local/src",
        vitest_exclude_names=(
            (
                "two paths to the same file via a symlink share one targetKey",
                "keeps the key stable across create when an ancestor is a symlink",
                "probeNoFollow reports symlinks without following them",
                "lists direct children in stable order without reading content",
                "derives child target keys from the listed parent identity",
                "translates preflight metadata IO failures into FS_IO_ERROR",
                "translates child resolution failures into structured listing errors",
                "translates child permission failures into FS_PERMISSION_DENIED",
                "classifies metadata, resolution, and read faults on a symlink loop",
            )
            if sys.platform == "win32"
            else ()
        ),
        expected_vitest_count=74 if sys.platform == "win32" else 89,
        expected_vitest_pending=15 if sys.platform == "win32" else 0,
        expected_vitest_total_count=89,
        vitest_extra_args=("--testTimeout=30000", "--no-file-parallelism", "--maxWorkers=1"),
        expected_auto_cases=3,
        auto_rt_budget=33_554_432,
        auto_pac_deps=(
            ("cosmokit", "vendor/cosmokit"),
            ("schemastery", "vendor/schemastery"),
            ("cordis", "vendor/cordis"),
            ("dsh_brand", "packages/util/brand"),
            ("dsh_error", "packages/util/error"),
            ("dsh_timeout", "packages/util/timeout"),
            ("util_values", "packages/util/values"),
            ("util_crypto", "packages/util/crypto"),
            ("dsh_typert_protocol", "packages/typert/protocol"),
            ("dsh_llm", "packages/llm/llm"),
            ("dsh_fs_patch", "packages/fs/fs-patch"),
            ("dsh_sandbox", "packages/sandbox/sandbox"),
            ("dsh_fs", "packages/fs/fs"),
            ("dsh_fs_local", "packages/fs/fs-local"),
        ),
        forbidden_tokens=("use.rs", "extern \"C\"", "prop_own_value"),
        driver_kind="probe",
        probe_rel="tools/dsh/probes/dsh-fs-local-core.ts",
        type_probe_rel="tools/dsh/probes/dsh-fs-local-core-types.ts",
        pnpm_filters=(
            "@deepseek-ai/cordis...",
            "@deepseek-ai/dsh-fs-local...",
        ),
        ts_use_rc_loader=True,
        ts_typeprobe_relaxed_any=True,
        ts_typeprobe_cordis_dts=True,
        ts_typeprobe_node_types=True,
        ts_typeprobe_exact_optional=False,
        ts_node_flags=("--experimental-transform-types",),
        expected_case_steps=(
            ("case_1_win32_and_path_resolution", (1, 2)),
            ("case_2_read_stream_and_list", (1, 2)),
            ("case_3_atomic_write_edit_and_remove", (1, 2)),
        ),
    ),
    "181": PlanSpec(
        plan_id="181",
        lock_key="181",
        map_rel="upstream/maps/packages/fs/fs-local/src/index.toml",
        target_module="index",
        target_rel="packages/fs/fs-local/src/index.at",
        test_rel="packages/fs/fs-local/tests/dsh_fs_local.spec.at",
        upstream_filter="@deepseek-ai/dsh-fs-local...",
        upstream_spec_rel="packages/fs/fs-local/tests/filesystem.spec.ts",
        extra_upstream_specs=(
            "packages/fs/fs-local/tests/patch-mutations.spec.ts",
            "packages/fs/fs-local/tests/watch.spec.ts",
        ),
        tsconfig_pkg_name="@deepseek-ai/dsh-fs-local",
        tsconfig_expected_path="./packages/fs/fs-local/src",
        vitest_exclude_names=(
            (
                "reports path metadata without following the final symlink component",
                "lists files and directories in stable name order with resolved child targets",
                "createIfAbsent rejects and preserves a dangling symbolic link",
                "two paths to the same file via a symlink share one version and write the real target",
                "a stale change is detected across both paths",
            )
            if sys.platform == "win32"
            else ()
        ),
        expected_vitest_count=117 if sys.platform == "win32" else 124,
        expected_vitest_pending=7 if sys.platform == "win32" else 0,
        expected_vitest_total_count=124,
        vitest_extra_args=("--testTimeout=30000", "--no-file-parallelism", "--maxWorkers=1"),
        expected_auto_cases=3,
        auto_rt_budget=33_554_432,
        auto_pac_deps=(
            ("cosmokit", "vendor/cosmokit"),
            ("schemastery", "vendor/schemastery"),
            ("cordis", "vendor/cordis"),
            ("dsh_brand", "packages/util/brand"),
            ("dsh_error", "packages/util/error"),
            ("dsh_timeout", "packages/util/timeout"),
            ("util_values", "packages/util/values"),
            ("util_crypto", "packages/util/crypto"),
            ("dsh_typert_protocol", "packages/typert/protocol"),
            ("dsh_llm", "packages/llm/llm"),
            ("dsh_fs_patch", "packages/fs/fs-patch"),
            ("dsh_sandbox", "packages/sandbox/sandbox"),
            ("dsh_fs", "packages/fs/fs"),
            ("dsh_fs_local", "packages/fs/fs-local"),
        ),
        forbidden_tokens=("use.rs", "extern \"C\"", "prop_own_value"),
        driver_kind="probe",
        probe_rel="tools/dsh/probes/dsh-fs-local.ts",
        type_probe_rel="tools/dsh/probes/dsh-fs-local-types.ts",
        pnpm_filters=(
            "@deepseek-ai/cordis...",
            "@deepseek-ai/dsh-fs-local...",
        ),
        ts_use_rc_loader=True,
        ts_typeprobe_relaxed_any=True,
        ts_typeprobe_cordis_dts=True,
        ts_typeprobe_node_types=True,
        ts_typeprobe_exact_optional=False,
        ts_node_flags=("--experimental-transform-types",),
        expected_case_steps=(
            ("case_1_service_config_and_paths", (1, 2)),
            ("case_2_write_edit_patch_and_locks", (1, 2)),
            ("case_3_delete_move_and_watch", (1, 2)),
        ),
    ),
    "182": PlanSpec(
        plan_id="182",
        lock_key="182",
        map_rel="upstream/maps/packages/fs/fs-sandbox/src/index.toml",
        target_module="index",
        target_rel="packages/fs/fs-sandbox/src/index.at",
        test_rel="packages/fs/fs-sandbox/tests/dsh_fs_sandbox.spec.at",
        upstream_filter="@deepseek-ai/dsh-fs-sandbox...",
        upstream_spec_rel="packages/fs/fs-sandbox/tests/fs-sandbox.spec.ts",
        extra_upstream_specs=(
            "packages/fs/fs-sandbox/tests/containment.spec.ts",
        ),
        tsconfig_pkg_name="@deepseek-ai/dsh-fs-sandbox",
        tsconfig_expected_path="./packages/fs/fs-sandbox/src",
        vitest_exclude_names=(
            (
                "recognizes an alias-equivalent root by filesystem identity for a missing target",
                "classifies an ancestor inspection fault as a filesystem error",
                "rejects an extra directory replaced by a symlink to an ungranted sibling",
                "a symlinked directory inside the workspace pointing OUT is denied (canonicalized before containment)",
                "a NEW file created under a symlinked-out directory is denied (deepest-ancestor realpath)",
            )
            if sys.platform == "win32"
            else ()
        ),
        expected_vitest_count=27 if sys.platform == "win32" else 32,
        expected_vitest_pending=5 if sys.platform == "win32" else 0,
        expected_vitest_total_count=32,
        vitest_extra_args=("--testTimeout=30000", "--no-file-parallelism", "--maxWorkers=1"),
        expected_auto_cases=3,
        auto_rt_budget=33_554_432,
        auto_pac_deps=(
            ("cosmokit", "vendor/cosmokit"),
            ("schemastery", "vendor/schemastery"),
            ("cordis", "vendor/cordis"),
            ("dsh_brand", "packages/util/brand"),
            ("dsh_error", "packages/util/error"),
            ("dsh_timeout", "packages/util/timeout"),
            ("util_values", "packages/util/values"),
            ("util_crypto", "packages/util/crypto"),
            ("dsh_typert_protocol", "packages/typert/protocol"),
            ("dsh_llm", "packages/llm/llm"),
            ("dsh_scope", "packages/core/scope"),
            ("dsh_session", "packages/core/session"),
            ("dsh_session_projection", "packages/session/session-projection"),
            ("dsh_system_prompt", "packages/core/system-prompt"),
            ("dsh_fs_patch", "packages/fs/fs-patch"),
            ("dsh_sandbox", "packages/sandbox/sandbox"),
            ("dsh_sandbox_policy", "packages/sandbox/sandbox-policy"),
            ("dsh_fs", "packages/fs/fs"),
            ("dsh_fs_local", "packages/fs/fs-local"),
            ("dsh_fs_sandbox", "packages/fs/fs-sandbox"),
        ),
        forbidden_tokens=("use.rs", "extern \"C\"", "prop_own_value"),
        driver_kind="probe",
        probe_rel="tools/dsh/probes/dsh-fs-sandbox.ts",
        type_probe_rel="tools/dsh/probes/dsh-fs-sandbox-types.ts",
        pnpm_filters=(
            "@deepseek-ai/cordis...",
            "@deepseek-ai/dsh-fs-sandbox...",
        ),
        ts_use_rc_loader=True,
        ts_typeprobe_relaxed_any=True,
        ts_typeprobe_cordis_dts=True,
        ts_typeprobe_node_types=True,
        ts_typeprobe_exact_optional=False,
        ts_node_flags=("--experimental-transform-types",),
        expected_case_steps=(
            ("case_1_containment_rules", (1, 2)),
            ("case_2_sandbox_modes_and_reads", (1, 2)),
            ("case_3_workspace_write_and_escalation", (1, 2)),
        ),
    ),
    "183": PlanSpec(
        plan_id="183",
        lock_key="183",
        map_rel="upstream/maps/packages/shell/bash-local/src/index.toml",
        target_module="index",
        target_rel="packages/shell/bash-local/src/index.at",
        test_rel="packages/shell/bash-local/tests/dsh_bash_local.spec.at",
        upstream_filter="@deepseek-ai/dsh-bash-local...",
        upstream_spec_rel=(
            ""
            if sys.platform == "win32"
            else "packages/shell/bash-local/tests/executor.spec.ts"
        ),
        extra_upstream_specs=(
            ()
            if sys.platform == "win32"
            else ("packages/shell/bash-local/tests/settings.spec.ts",)
        ),
        tsconfig_pkg_name="@deepseek-ai/dsh-bash-local",
        tsconfig_expected_path="./packages/shell/bash-local/src",
        expected_vitest_count=0 if sys.platform == "win32" else 36,
        expected_vitest_pending=0,
        expected_vitest_total_count=0 if sys.platform == "win32" else 36,
        vitest_extra_args=("--testTimeout=30000", "--no-file-parallelism", "--maxWorkers=1"),
        expected_auto_cases=3,
        auto_rt_budget=33_554_432,
        auto_pac_deps=(
            ("cosmokit", "vendor/cosmokit"),
            ("schemastery", "vendor/schemastery"),
            ("cordis", "vendor/cordis"),
            ("dsh_brand", "packages/util/brand"),
            ("dsh_error", "packages/util/error"),
            ("dsh_http_proxy", "packages/util/http-proxy"),
            ("dsh_timeout", "packages/util/timeout"),
            ("util_values", "packages/util/values"),
            ("util_crypto", "packages/util/crypto"),
            ("home_paths", "packages/util/home-paths"),
            ("dsh_typert_protocol", "packages/typert/protocol"),
            ("dsh_output_retention", "packages/util/output-retention"),
            ("dsh_llm", "packages/llm/llm"),
            ("dsh_subprocess", "packages/subprocess/subprocess"),
            ("dsh_shell", "packages/shell/shell"),
            ("dsh_bash_local", "packages/shell/bash-local"),
        ),
        forbidden_tokens=("use.rs", "extern \"C\"", "prop_own_value"),
        driver_kind="probe",
        probe_rel="tools/dsh/probes/dsh-bash-local.ts",
        type_probe_rel="tools/dsh/probes/dsh-bash-local-types.ts",
        pnpm_filters=(
            "@deepseek-ai/cordis...",
            "@deepseek-ai/dsh-bash-local...",
        ),
        ts_use_rc_loader=True,
        ts_typeprobe_relaxed_any=True,
        ts_typeprobe_cordis_dts=True,
        ts_typeprobe_node_types=True,
        ts_typeprobe_exact_optional=False,
        ts_node_flags=("--experimental-transform-types",),
        expected_case_steps=(
            ("case_1_config_validation_and_resolve", (1, 2)),
            ("case_2_execute_spawn_merge_and_kill", (1, 2)),
            ("case_3_provider_failure_and_abort", (1, 2)),
        ),
    ),
    "184": PlanSpec(
        plan_id="184",
        lock_key="184",
        map_rel="upstream/maps/packages/deliverables/workspace-changes/src/git.toml",
        target_module="git",
        target_rel="packages/deliverables/workspace-changes/src/git.at",
        test_rel="packages/deliverables/workspace-changes/tests/dsh_workspace_changes_core.spec.at",
        upstream_filter="@deepseek-ai/dsh-workspace-changes...",
        upstream_spec_rel="packages/deliverables/workspace-changes/tests/paths.spec.ts",
        extra_upstream_specs=(
            "packages/deliverables/workspace-changes/tests/numstat.spec.ts",
            "packages/deliverables/workspace-changes/tests/compare.spec.ts",
            "packages/deliverables/workspace-changes/tests/capture.spec.ts",
        ),
        tsconfig_pkg_name="@deepseek-ai/dsh-workspace-changes",
        tsconfig_expected_path="./packages/deliverables/workspace-changes/src",
        vitest_exclude_names=(
            (
                "canonicalPath resolves a missing file through the nearest existing ancestor, so its spelling is stable before and after creation",
            )
            if sys.platform == "win32"
            else ()
        ),
        expected_vitest_count=12 if sys.platform == "win32" else 13,
        expected_vitest_pending=1 if sys.platform == "win32" else 0,
        expected_vitest_total_count=13,
        vitest_extra_args=("--testTimeout=30000", "--no-file-parallelism", "--maxWorkers=1"),
        expected_auto_cases=3,
        auto_rt_budget=33_554_432,
        auto_pac_deps=(
            ("cosmokit", "vendor/cosmokit"),
            ("schemastery", "vendor/schemastery"),
            ("cordis", "vendor/cordis"),
            ("dsh_brand", "packages/util/brand"),
            ("dsh_error", "packages/util/error"),
            ("dsh_http_proxy", "packages/util/http-proxy"),
            ("dsh_timeout", "packages/util/timeout"),
            ("util_values", "packages/util/values"),
            ("util_crypto", "packages/util/crypto"),
            ("home_paths", "packages/util/home-paths"),
            ("dsh_typert_protocol", "packages/typert/protocol"),
            ("dsh_llm", "packages/llm/llm"),
            ("dsh_scope", "packages/core/scope"),
            ("dsh_session", "packages/core/session"),
            ("dsh_subprocess", "packages/subprocess/subprocess"),
            ("dsh_workspace_changes", "packages/deliverables/workspace-changes"),
        ),
        forbidden_tokens=("use.rs", "extern \"C\"", "prop_own_value"),
        driver_kind="probe",
        probe_rel="tools/dsh/probes/dsh-workspace-changes-core.ts",
        type_probe_rel="tools/dsh/probes/dsh-workspace-changes-core-types.ts",
        pnpm_filters=(
            "@deepseek-ai/cordis...",
            "@deepseek-ai/dsh-workspace-changes...",
        ),
        ts_use_rc_loader=True,
        ts_typeprobe_relaxed_any=True,
        ts_typeprobe_node_types=True,
        ts_typeprobe_exact_optional=False,
        ts_node_flags=("--experimental-transform-types",),
        expected_case_steps=(
            ("case_1_paths_and_numstat", (1, 2)),
            ("case_2_compare_and_capture", (1, 2)),
            ("case_3_git_helpers", (1, 2)),
        ),
    ),
    "185": PlanSpec(
        plan_id="185",
        lock_key="185",
        map_rel="upstream/maps/packages/deliverables/workspace-changes/src/index.toml",
        target_module="index",
        target_rel="packages/deliverables/workspace-changes/src/index.at",
        test_rel="packages/deliverables/workspace-changes/tests/dsh_workspace_changes.spec.at",
        upstream_filter="@deepseek-ai/dsh-workspace-changes...",
        upstream_spec_rel="packages/deliverables/workspace-changes/tests/plugin.spec.ts",
        extra_upstream_specs=(
            "packages/deliverables/workspace-changes/tests/current-directory.spec.ts",
            "packages/deliverables/workspace-changes/tests/apply-patch.spec.ts",
            "packages/deliverables/workspace-changes/tests/loader-composition.spec.ts",
            "packages/deliverables/workspace-changes/tests/git.spec.ts",
        ),
        tsconfig_pkg_name="@deepseek-ai/dsh-workspace-changes",
        tsconfig_expected_path="./packages/deliverables/workspace-changes/src",
        expected_vitest_count=47 if sys.platform == "win32" else 48,
        expected_vitest_pending=1 if sys.platform == "win32" else 0,
        expected_vitest_total_count=48,
        vitest_extra_args=("--testTimeout=30000", "--no-file-parallelism", "--maxWorkers=1"),
        expected_auto_cases=3,
        auto_rt_budget=33_554_432,
        auto_pac_deps=(
            ("cosmokit", "vendor/cosmokit"),
            ("schemastery", "vendor/schemastery"),
            ("cordis", "vendor/cordis"),
            ("dsh_brand", "packages/util/brand"),
            ("dsh_error", "packages/util/error"),
            ("dsh_http_proxy", "packages/util/http-proxy"),
            ("dsh_timeout", "packages/util/timeout"),
            ("util_values", "packages/util/values"),
            ("util_crypto", "packages/util/crypto"),
            ("home_paths", "packages/util/home-paths"),
            ("dsh_typert_protocol", "packages/typert/protocol"),
            ("dsh_llm", "packages/llm/llm"),
            ("dsh_scope", "packages/core/scope"),
            ("dsh_session", "packages/core/session"),
            ("dsh_subprocess", "packages/subprocess/subprocess"),
            ("dsh_workspace_changes", "packages/deliverables/workspace-changes"),
        ),
        forbidden_tokens=("use.rs", "extern \"C\"", "prop_own_value"),
        driver_kind="probe",
        probe_rel="tools/dsh/probes/dsh-workspace-changes.ts",
        type_probe_rel="tools/dsh/probes/dsh-workspace-changes-types.ts",
        pnpm_filters=(
            "@deepseek-ai/cordis...",
            "@deepseek-ai/dsh-workspace-changes...",
        ),
        ts_use_rc_loader=True,
        ts_typeprobe_relaxed_any=True,
        ts_typeprobe_cordis_dts=True,
        ts_typeprobe_node_types=True,
        ts_typeprobe_exact_optional=False,
        ts_node_flags=("--experimental-transform-types",),
        expected_case_steps=(
            ("case_1_config_and_eligibility", (1, 2)),
            ("case_2_file_tool_capture_without_git", (1, 2)),
            ("case_3_git_snapshot_and_recorder", (1, 2)),
        ),
    ),
    "186": PlanSpec(
        plan_id="186",
        lock_key="186",
        map_rel="upstream/maps/packages/shell/bash-sandbox/src/index.toml",
        target_module="index",
        target_rel="packages/shell/bash-sandbox/src/index.at",
        test_rel="packages/shell/bash-sandbox/tests/dsh_bash_sandbox.spec.at",
        upstream_filter="@deepseek-ai/dsh-bash-sandbox...",
        upstream_spec_rel=(
            ""
            if sys.platform == "win32"
            else "packages/shell/bash-sandbox/tests/sandbox.spec.ts"
        ),
        extra_upstream_specs=(
            ()
            if sys.platform == "win32"
            else (
                "packages/shell/bash-sandbox/tests/foreground-timeout.spec.ts",
                "packages/shell/bash-sandbox/tests/partial-landlock.spec.ts",
            )
        ),
        tsconfig_pkg_name="@deepseek-ai/dsh-bash-sandbox",
        tsconfig_expected_path="./packages/shell/bash-sandbox/src",
        expected_vitest_count=0 if sys.platform == "win32" else 57,
        expected_vitest_pending=0,
        expected_vitest_total_count=0 if sys.platform == "win32" else 57,
        vitest_extra_args=("--testTimeout=30000", "--no-file-parallelism", "--maxWorkers=1"),
        expected_auto_cases=3,
        auto_rt_budget=33_554_432,
        auto_pac_deps=(
            ("cosmokit", "vendor/cosmokit"),
            ("schemastery", "vendor/schemastery"),
            ("cordis", "vendor/cordis"),
            ("dsh_brand", "packages/util/brand"),
            ("dsh_error", "packages/util/error"),
            ("dsh_http_proxy", "packages/util/http-proxy"),
            ("dsh_timeout", "packages/util/timeout"),
            ("util_values", "packages/util/values"),
            ("util_crypto", "packages/util/crypto"),
            ("home_paths", "packages/util/home-paths"),
            ("dsh_typert_protocol", "packages/typert/protocol"),
            ("dsh_output_retention", "packages/util/output-retention"),
            ("dsh_llm", "packages/llm/llm"),
            ("dsh_subprocess", "packages/subprocess/subprocess"),
            ("dsh_sandbox", "packages/sandbox/sandbox"),
            ("dsh_shell", "packages/shell/shell"),
            ("dsh_bash_local", "packages/shell/bash-local"),
            ("dsh_bash_sandbox", "packages/shell/bash-sandbox"),
        ),
        forbidden_tokens=("use.rs", "extern \"C\"", "prop_own_value"),
        driver_kind="probe",
        probe_rel="tools/dsh/probes/dsh-bash-sandbox.ts",
        type_probe_rel="tools/dsh/probes/dsh-bash-sandbox-types.ts",
        pnpm_filters=(
            "@deepseek-ai/cordis...",
            "@deepseek-ai/dsh-bash-sandbox...",
        ),
        ts_use_rc_loader=True,
        ts_typeprobe_relaxed_any=True,
        ts_typeprobe_cordis_dts=True,
        ts_typeprobe_node_types=True,
        ts_typeprobe_exact_optional=False,
        ts_node_flags=("--experimental-transform-types",),
        expected_case_steps=(
            ("case_1_helpers_and_identity", (1, 2)),
            ("case_2_full_access_and_confined", (1, 2)),
            ("case_3_runner_failure_and_abort", (1, 2)),
        ),
    ),
    "187": PlanSpec(
        plan_id="187",
        lock_key="187",
        map_rel="upstream/maps/packages/terminal/terminal-bash/src/config.toml",
        target_module="config",
        target_rel="packages/terminal/terminal-bash/src/config.at",
        test_rel="packages/terminal/terminal-bash/tests/dsh_terminal_bash_core.spec.at",
        upstream_filter="@deepseek-ai/dsh-terminal-bash...",
        upstream_spec_rel=(
            ""
            if sys.platform == "win32"
            else "packages/terminal/terminal-bash/tests/config.spec.ts"
        ),
        extra_upstream_specs=(
            ()
            if sys.platform == "win32"
            else ("packages/terminal/terminal-bash/tests/sanitize.spec.ts",)
        ),
        tsconfig_pkg_name="@deepseek-ai/dsh-terminal-bash",
        tsconfig_expected_path="./packages/terminal/terminal-bash/src",
        expected_vitest_count=0 if sys.platform == "win32" else 16,
        expected_vitest_pending=0,
        expected_vitest_total_count=0 if sys.platform == "win32" else 16,
        vitest_extra_args=("--testTimeout=30000", "--no-file-parallelism", "--maxWorkers=1"),
        expected_auto_cases=3,
        auto_rt_budget=33_554_432,
        auto_pac_deps=(
            ("cosmokit", "vendor/cosmokit"),
            ("schemastery", "vendor/schemastery"),
            ("cordis", "vendor/cordis"),
            ("dsh_brand", "packages/util/brand"),
            ("dsh_error", "packages/util/error"),
            ("dsh_http_proxy", "packages/util/http-proxy"),
            ("dsh_timeout", "packages/util/timeout"),
            ("util_values", "packages/util/values"),
            ("util_crypto", "packages/util/crypto"),
            ("home_paths", "packages/util/home-paths"),
            ("dsh_typert_protocol", "packages/typert/protocol"),
            ("dsh_output_retention", "packages/util/output-retention"),
            ("dsh_llm", "packages/llm/llm"),
            ("dsh_subprocess", "packages/subprocess/subprocess"),
            ("dsh_shell", "packages/shell/shell"),
            ("dsh_pwsh_local", "packages/shell/pwsh-local"),
            ("dsh_terminal_bash", "packages/terminal/terminal-bash"),
        ),
        forbidden_tokens=("use.rs", "extern \"C\"", "prop_own_value"),
        driver_kind="probe",
        probe_rel="tools/dsh/probes/dsh-terminal-bash-core.ts",
        type_probe_rel="tools/dsh/probes/dsh-terminal-bash-core-types.ts",
        pnpm_filters=(
            "@deepseek-ai/cordis...",
            "@deepseek-ai/dsh-terminal-bash...",
        ),
        ts_use_rc_loader=True,
        ts_typeprobe_relaxed_any=True,
        ts_typeprobe_cordis_dts=True,
        ts_typeprobe_node_types=True,
        ts_typeprobe_exact_optional=False,
        ts_node_flags=("--experimental-transform-types",),
        expected_case_steps=(
            ("case_1_config_resolve_and_validate", (1, 2)),
            ("case_2_sanitizer_osc_and_csi", (1, 2)),
            ("case_3_sanitizer_overflow_and_split", (1, 2)),
        ),
    ),
    "188": PlanSpec(
        plan_id="188",
        lock_key="188",
        map_rel="upstream/maps/packages/terminal/terminal-bash/src/index.toml",
        target_module="index",
        target_rel="packages/terminal/terminal-bash/src/index.at",
        test_rel="packages/terminal/terminal-bash/tests/dsh_terminal_bash.spec.at",
        upstream_filter="@deepseek-ai/dsh-terminal-bash...",
        upstream_spec_rel=(
            ""
            if sys.platform == "win32"
            else "packages/terminal/terminal-bash/tests/index.spec.ts"
        ),
        extra_upstream_specs=(
            ()
            if sys.platform == "win32"
            else (
                "packages/terminal/terminal-bash/tests/local.spec.ts",
                "packages/terminal/terminal-bash/tests/session-buffer.spec.ts",
                "packages/terminal/terminal-bash/tests/session.spec.ts",
            )
        ),
        tsconfig_pkg_name="@deepseek-ai/dsh-terminal-bash",
        tsconfig_expected_path="./packages/terminal/terminal-bash/src",
        expected_vitest_count=0 if sys.platform == "win32" else 105,
        expected_vitest_pending=0,
        expected_vitest_total_count=0 if sys.platform == "win32" else 105,
        vitest_extra_args=("--testTimeout=30000", "--no-file-parallelism", "--maxWorkers=1"),
        expected_auto_cases=3,
        auto_rt_budget=33_554_432,
        auto_pac_deps=(
            ("cosmokit", "vendor/cosmokit"),
            ("schemastery", "vendor/schemastery"),
            ("cordis", "vendor/cordis"),
            ("dsh_brand", "packages/util/brand"),
            ("dsh_error", "packages/util/error"),
            ("dsh_http_proxy", "packages/util/http-proxy"),
            ("dsh_timeout", "packages/util/timeout"),
            ("util_values", "packages/util/values"),
            ("util_crypto", "packages/util/crypto"),
            ("home_paths", "packages/util/home-paths"),
            ("dsh_typert_protocol", "packages/typert/protocol"),
            ("dsh_output_retention", "packages/util/output-retention"),
            ("dsh_lazy_require", "packages/util/lazy-require"),
            ("dsh_llm", "packages/llm/llm"),
            ("dsh_subprocess", "packages/subprocess/subprocess"),
            ("dsh_terminal", "packages/terminal/terminal"),
            ("dsh_shell", "packages/shell/shell"),
            ("dsh_pwsh_local", "packages/shell/pwsh-local"),
            ("dsh_terminal_bash", "packages/terminal/terminal-bash"),
        ),
        forbidden_tokens=("use.rs", "extern \"C\"", "prop_own_value"),
        driver_kind="probe",
        probe_rel="tools/dsh/probes/dsh-terminal-bash.ts",
        type_probe_rel="tools/dsh/probes/dsh-terminal-bash-types.ts",
        pnpm_filters=(
            "@deepseek-ai/cordis...",
            "@deepseek-ai/dsh-terminal-bash...",
        ),
        ts_use_rc_loader=True,
        ts_typeprobe_relaxed_any=True,
        ts_typeprobe_cordis_dts=True,
        ts_typeprobe_node_types=True,
        ts_typeprobe_exact_optional=False,
        ts_node_flags=("--experimental-transform-types",),
        expected_case_steps=(
            ("case_1_plugin_meta_and_backend_errors", (1, 2)),
            ("case_2_session_read_and_truncation", (1, 2)),
            ("case_3_spawn_handshake_and_fence", (1, 2)),
        ),
    ),
    "189": PlanSpec(
        plan_id="189",
        lock_key="189",
        map_rel="upstream/maps/packages/web/tool-web/src/fetch.toml",
        target_module="fetch",
        target_rel="packages/web/tool-web/src/fetch.at",
        test_rel="packages/web/tool-web/tests/dsh_tool_web_core.spec.at",
        upstream_filter="@deepseek-ai/dsh-tool-web...",
        upstream_spec_rel="packages/web/tool-web/tests/tool-web.spec.ts",
        tsconfig_pkg_name="@deepseek-ai/dsh-tool-web",
        tsconfig_expected_path="./packages/web/tool-web/src",
        expected_vitest_count=100,
        expected_vitest_pending=0,
        expected_vitest_total_count=100,
        vitest_extra_args=("--testTimeout=30000", "--no-file-parallelism", "--maxWorkers=1"),
        expected_auto_cases=3,
        auto_rt_budget=33_554_432,
        auto_pac_deps=(
            ("cosmokit", "vendor/cosmokit"),
            ("schemastery", "vendor/schemastery"),
            ("cordis", "vendor/cordis"),
            ("dsh_brand", "packages/util/brand"),
            ("dsh_error", "packages/util/error"),
            ("dsh_timeout", "packages/util/timeout"),
            ("util_values", "packages/util/values"),
            ("util_crypto", "packages/util/crypto"),
            ("dsh_typert_protocol", "packages/typert/protocol"),
            ("dsh_output_retention", "packages/util/output-retention"),
            ("dsh_llm", "packages/llm/llm"),
            ("dsh_scope", "packages/core/scope"),
            ("dsh_tools", "packages/core/tools"),
            ("dsh_web", "packages/web/web"),
            ("dsh_tool_web", "packages/web/tool-web"),
        ),
        forbidden_tokens=("use.rs", "extern \"C\"", "prop_own_value"),
        driver_kind="probe",
        probe_rel="tools/dsh/probes/dsh-tool-web-core.ts",
        type_probe_rel="tools/dsh/probes/dsh-tool-web-core-types.ts",
        pnpm_filters=(
            "@deepseek-ai/cordis...",
            "@deepseek-ai/dsh-tool-web...",
        ),
        ts_use_rc_loader=True,
        ts_typeprobe_relaxed_any=True,
        ts_typeprobe_cordis_dts=True,
        ts_typeprobe_node_types=True,
        ts_typeprobe_exact_optional=False,
        ts_node_flags=("--experimental-transform-types",),
        expected_case_steps=(
            ("case_1_trust_args_and_presentation", (1, 2)),
            ("case_2_html_conversion_and_truncation", (1, 2)),
            ("case_3_table_and_apply_registration", (1, 2)),
        ),
    ),
    "190": PlanSpec(
        plan_id="190",
        lock_key="190",
        map_rel="upstream/maps/packages/web/tool-web/src/index.toml",
        target_module="index",
        target_rel="packages/web/tool-web/src/index.at",
        test_rel="packages/web/tool-web/tests/dsh_tool_web.spec.at",
        upstream_filter="@deepseek-ai/dsh-tool-web...",
        upstream_spec_rel="packages/web/tool-web/tests/tool-web.spec.ts",
        extra_upstream_specs=(
            "packages/web/tool-web/tests/spill.spec.ts",
            "packages/web/tool-web/tests/integration.spec.ts",
            "packages/web/tool-web/tests/load-path.spec.ts",
        ),
        tsconfig_pkg_name="@deepseek-ai/dsh-tool-web",
        tsconfig_expected_path="./packages/web/tool-web/src",
        expected_vitest_count=111,
        expected_vitest_pending=0,
        expected_vitest_total_count=111,
        vitest_extra_args=("--testTimeout=30000", "--no-file-parallelism", "--maxWorkers=1"),
        expected_auto_cases=3,
        auto_rt_budget=33_554_432,
        auto_pac_deps=(
            ("cosmokit", "vendor/cosmokit"),
            ("schemastery", "vendor/schemastery"),
            ("cordis", "vendor/cordis"),
            ("dsh_brand", "packages/util/brand"),
            ("dsh_error", "packages/util/error"),
            ("dsh_timeout", "packages/util/timeout"),
            ("util_values", "packages/util/values"),
            ("util_crypto", "packages/util/crypto"),
            ("dsh_typert_protocol", "packages/typert/protocol"),
            ("dsh_output_retention", "packages/util/output-retention"),
            ("dsh_llm", "packages/llm/llm"),
            ("dsh_scope", "packages/core/scope"),
            ("dsh_tools", "packages/core/tools"),
            ("dsh_web", "packages/web/web"),
            ("dsh_tool_web", "packages/web/tool-web"),
        ),
        forbidden_tokens=("use.rs", "extern \"C\"", "prop_own_value"),
        driver_kind="probe",
        probe_rel="tools/dsh/probes/dsh-tool-web.ts",
        type_probe_rel="tools/dsh/probes/dsh-tool-web-types.ts",
        pnpm_filters=(
            "@deepseek-ai/cordis...",
            "@deepseek-ai/dsh-tool-web...",
        ),
        ts_use_rc_loader=True,
        ts_typeprobe_relaxed_any=True,
        ts_typeprobe_cordis_dts=True,
        ts_typeprobe_node_types=True,
        ts_typeprobe_exact_optional=False,
        ts_node_flags=("--experimental-transform-types",),
        expected_case_steps=(
            ("case_1_plugin_config_and_validation", (1, 2)),
            ("case_2_search_format_and_meta", (1, 2)),
            ("case_3_apply_and_multi_query_merge", (1, 2)),
        ),
    ),
    "191": PlanSpec(
        plan_id="191",
        lock_key="191",
        map_rel="upstream/maps/packages/fs/tool-fs/src/sandbox.toml",
        target_module="sandbox",
        target_rel="packages/fs/tool-fs/src/sandbox.at",
        test_rel="packages/fs/tool-fs/tests/dsh_tool_fs_core.spec.at",
        upstream_filter="@deepseek-ai/dsh-tool-fs...",
        upstream_spec_rel="packages/fs/tool-fs/tests/error.spec.ts",
        extra_upstream_specs=("packages/fs/tool-fs/tests/diff.spec.ts",),
        tsconfig_pkg_name="@deepseek-ai/dsh-tool-fs",
        tsconfig_expected_path="./packages/fs/tool-fs/src",
        expected_vitest_count=16,
        expected_vitest_pending=0,
        expected_vitest_total_count=16,
        vitest_extra_args=("--testTimeout=30000", "--no-file-parallelism", "--maxWorkers=1"),
        expected_auto_cases=3,
        auto_rt_budget=33_554_432,
        auto_pac_deps=(
            ("cosmokit", "vendor/cosmokit"),
            ("schemastery", "vendor/schemastery"),
            ("cordis", "vendor/cordis"),
            ("dsh_brand", "packages/util/brand"),
            ("dsh_error", "packages/util/error"),
            ("dsh_timeout", "packages/util/timeout"),
            ("util_values", "packages/util/values"),
            ("util_crypto", "packages/util/crypto"),
            ("dsh_typert_protocol", "packages/typert/protocol"),
            ("dsh_llm", "packages/llm/llm"),
            ("dsh_scope", "packages/core/scope"),
            ("dsh_tools", "packages/core/tools"),
            ("dsh_fs_patch", "packages/fs/fs-patch"),
            ("dsh_sandbox", "packages/sandbox/sandbox"),
            ("dsh_fs", "packages/fs/fs"),
            ("dsh_tool_fs", "packages/fs/tool-fs"),
        ),
        forbidden_tokens=("use.rs", "extern \"C\"", "prop_own_value"),
        driver_kind="probe",
        probe_rel="tools/dsh/probes/dsh-tool-fs-core.ts",
        type_probe_rel="tools/dsh/probes/dsh-tool-fs-core-types.ts",
        pnpm_filters=(
            "@deepseek-ai/cordis...",
            "@deepseek-ai/dsh-tool-fs...",
        ),
        ts_use_rc_loader=True,
        ts_typeprobe_relaxed_any=True,
        ts_typeprobe_cordis_dts=True,
        ts_typeprobe_node_types=True,
        ts_typeprobe_exact_optional=False,
        ts_node_flags=("--experimental-transform-types",),
        expected_case_steps=(
            ("case_1_errors_and_image_error", (1, 2)),
            ("case_2_diff_and_meta_helpers", (1, 2)),
            ("case_3_target_mutation_and_sandbox", (1, 2, 3)),
        ),
    ),
    "192": PlanSpec(
        plan_id="192",
        lock_key="192",
        map_rel="upstream/maps/packages/fs/tool-fs/src/read.toml",
        target_module="read",
        target_rel="packages/fs/tool-fs/src/read.at",
        test_rel="packages/fs/tool-fs/tests/dsh_tool_fs_read.spec.at",
        upstream_filter="@deepseek-ai/dsh-tool-fs...",
        upstream_spec_rel="packages/fs/tool-fs/tests/read-render.spec.ts",
        extra_upstream_specs=("packages/fs/tool-fs/tests/read-image.spec.ts",),
        tsconfig_pkg_name="@deepseek-ai/dsh-tool-fs",
        tsconfig_expected_path="./packages/fs/tool-fs/src",
        expected_vitest_count=93,
        expected_vitest_pending=0,
        expected_vitest_total_count=93,
        vitest_extra_args=("--testTimeout=30000", "--no-file-parallelism", "--maxWorkers=1"),
        expected_auto_cases=3,
        auto_rt_budget=33_554_432,
        auto_pac_deps=(
            ("cosmokit", "vendor/cosmokit"),
            ("schemastery", "vendor/schemastery"),
            ("cordis", "vendor/cordis"),
            ("dsh_brand", "packages/util/brand"),
            ("dsh_error", "packages/util/error"),
            ("dsh_timeout", "packages/util/timeout"),
            ("util_values", "packages/util/values"),
            ("util_crypto", "packages/util/crypto"),
            ("dsh_util_code_language", "packages/util/code-language"),
            ("dsh_typert_protocol", "packages/typert/protocol"),
            ("dsh_llm", "packages/llm/llm"),
            ("dsh_attachment", "packages/attachment/attachment"),
            ("dsh_scope", "packages/core/scope"),
            ("dsh_tools", "packages/core/tools"),
            ("dsh_fs_patch", "packages/fs/fs-patch"),
            ("dsh_sandbox", "packages/sandbox/sandbox"),
            ("dsh_fs", "packages/fs/fs"),
            ("dsh_tool_fs", "packages/fs/tool-fs"),
        ),
        forbidden_tokens=("use.rs", "extern \"C\"", "prop_own_value"),
        driver_kind="probe",
        probe_rel="tools/dsh/probes/dsh-tool-fs-read.ts",
        type_probe_rel="tools/dsh/probes/dsh-tool-fs-read-types.ts",
        pnpm_filters=(
            "@deepseek-ai/cordis...",
            "@deepseek-ai/dsh-tool-fs...",
        ),
        ts_use_rc_loader=True,
        ts_typeprobe_relaxed_any=True,
        ts_typeprobe_cordis_dts=True,
        ts_typeprobe_node_types=True,
        ts_typeprobe_exact_optional=False,
        ts_node_flags=("--experimental-transform-types",),
        expected_case_steps=(
            ("case_1_read_render", (1, 2)),
            ("case_2_read_image_helpers", (1, 2)),
            ("case_3_read_and_image_tools", (1, 2)),
        ),
    ),
    "193": PlanSpec(
        plan_id="193",
        lock_key="193",
        map_rel="upstream/maps/packages/fs/tool-fs/src/apply-patch.toml",
        target_module="apply_patch",
        target_rel="packages/fs/tool-fs/src/apply_patch.at",
        test_rel="packages/fs/tool-fs/tests/dsh_tool_fs_patch.spec.at",
        upstream_filter="@deepseek-ai/dsh-tool-fs...",
        upstream_spec_rel="packages/fs/tool-fs/tests/apply-patch.spec.ts",
        extra_upstream_specs=(
            "packages/fs/tool-fs/tests/apply-patch-presentation.spec.ts",
            "packages/fs/tool-fs/tests/patch/resolution.spec.ts",
            "packages/fs/tool-fs/tests/patch/preflight.spec.ts",
            "packages/fs/tool-fs/tests/patch/commit.spec.ts",
            "packages/fs/tool-fs/tests/patch/success.spec.ts",
        ),
        tsconfig_pkg_name="@deepseek-ai/dsh-tool-fs",
        tsconfig_expected_path="./packages/fs/tool-fs/src",
        vitest_exclude_names=(
            "retains earlier writes when the provider denies a move destination outside writable roots",
        ),
        expected_vitest_count=76 if sys.platform == "win32" else 81,
        expected_vitest_pending=6 if sys.platform == "win32" else 1,
        expected_vitest_total_count=82,
        vitest_extra_args=("--testTimeout=30000", "--no-file-parallelism", "--maxWorkers=1"),
        expected_auto_cases=3,
        auto_rt_budget=33_554_432,
        auto_pac_deps=(
            ("cosmokit", "vendor/cosmokit"),
            ("schemastery", "vendor/schemastery"),
            ("cordis", "vendor/cordis"),
            ("dsh_brand", "packages/util/brand"),
            ("dsh_error", "packages/util/error"),
            ("dsh_timeout", "packages/util/timeout"),
            ("util_values", "packages/util/values"),
            ("util_crypto", "packages/util/crypto"),
            ("dsh_util_code_language", "packages/util/code-language"),
            ("dsh_typert_protocol", "packages/typert/protocol"),
            ("dsh_llm", "packages/llm/llm"),
            ("dsh_attachment", "packages/attachment/attachment"),
            ("dsh_scope", "packages/core/scope"),
            ("dsh_tools", "packages/core/tools"),
            ("dsh_fs_patch", "packages/fs/fs-patch"),
            ("dsh_sandbox", "packages/sandbox/sandbox"),
            ("dsh_fs", "packages/fs/fs"),
            ("dsh_tool_fs", "packages/fs/tool-fs"),
        ),
        forbidden_tokens=("use.rs", "extern \"C\"", "prop_own_value"),
        driver_kind="probe",
        probe_rel="tools/dsh/probes/dsh-tool-fs-patch.ts",
        type_probe_rel="tools/dsh/probes/dsh-tool-fs-patch-types.ts",
        pnpm_filters=(
            "@deepseek-ai/cordis...",
            "@deepseek-ai/dsh-tool-fs...",
        ),
        ts_use_rc_loader=True,
        ts_typeprobe_relaxed_any=True,
        ts_typeprobe_cordis_dts=True,
        ts_typeprobe_node_types=True,
        ts_typeprobe_exact_optional=False,
        ts_node_flags=("--experimental-transform-types",),
        expected_case_steps=(
            ("case_1_syntax_and_presentation", (1, 2)),
            ("case_2_preflight_refusals", (1, 2)),
            ("case_3_commit_and_tool", (1, 2)),
        ),
    ),
    "194": PlanSpec(
        plan_id="194",
        lock_key="194",
        map_rel="upstream/maps/packages/fs/tool-fs/src/index.toml",
        target_module="index",
        target_rel="packages/fs/tool-fs/src/index.at",
        test_rel="packages/fs/tool-fs/tests/dsh_tool_fs.spec.at",
        upstream_filter="@deepseek-ai/dsh-tool-fs...",
        upstream_spec_rel="packages/fs/tool-fs/tests/integration.spec.ts",
        extra_upstream_specs=("packages/fs/tool-fs/tests/tools.spec.ts",),
        tsconfig_pkg_name="@deepseek-ai/dsh-tool-fs",
        tsconfig_expected_path="./packages/fs/tool-fs/src",
        vitest_exclude_names=(
            ("reports a host metadata fault as a typed filesystem failure",)
            if sys.platform == "win32"
            else ()
        ),
        expected_vitest_count=141 if sys.platform == "win32" else 143,
        expected_vitest_pending=2 if sys.platform == "win32" else 0,
        expected_vitest_total_count=143,
        vitest_extra_args=("--testTimeout=30000", "--no-file-parallelism", "--maxWorkers=1"),
        expected_auto_cases=3,
        auto_rt_budget=33_554_432,
        auto_pac_deps=(
            ("cosmokit", "vendor/cosmokit"),
            ("schemastery", "vendor/schemastery"),
            ("cordis", "vendor/cordis"),
            ("dsh_brand", "packages/util/brand"),
            ("dsh_error", "packages/util/error"),
            ("dsh_timeout", "packages/util/timeout"),
            ("util_values", "packages/util/values"),
            ("util_crypto", "packages/util/crypto"),
            ("dsh_util_code_language", "packages/util/code-language"),
            ("dsh_typert_protocol", "packages/typert/protocol"),
            ("dsh_llm", "packages/llm/llm"),
            ("dsh_attachment", "packages/attachment/attachment"),
            ("dsh_scope", "packages/core/scope"),
            ("dsh_tools", "packages/core/tools"),
            ("dsh_fs_patch", "packages/fs/fs-patch"),
            ("dsh_sandbox", "packages/sandbox/sandbox"),
            ("dsh_fs", "packages/fs/fs"),
            ("dsh_tool_fs", "packages/fs/tool-fs"),
        ),
        forbidden_tokens=("use.rs", "extern \"C\"", "prop_own_value"),
        driver_kind="probe",
        probe_rel="tools/dsh/probes/dsh-tool-fs.ts",
        type_probe_rel="tools/dsh/probes/dsh-tool-fs-types.ts",
        pnpm_filters=(
            "@deepseek-ai/cordis...",
            "@deepseek-ai/dsh-tool-fs...",
        ),
        ts_use_rc_loader=True,
        ts_typeprobe_relaxed_any=False,
        ts_typeprobe_cordis_dts=True,
        ts_typeprobe_node_types=True,
        ts_typeprobe_exact_optional=False,
        ts_node_flags=("--experimental-transform-types",),
        expected_case_steps=(
            ("case_1_plugin_config_and_validation", (1, 2)),
            ("case_2_write_tool", (1, 2)),
            ("case_3_edit_tool", (1, 2)),
        ),
    ),
    "195": PlanSpec(
        plan_id="195",
        lock_key="195",
        map_rel="upstream/maps/packages/shell/tool-bash/src/index.toml",
        target_module="index",
        target_rel="packages/shell/tool-bash/src/index.at",
        test_rel="packages/shell/tool-bash/tests/dsh_tool_bash.spec.at",
        upstream_filter="@deepseek-ai/dsh-tool-bash...",
        upstream_spec_rel=(
            ""
            if sys.platform == "win32"
            else "packages/shell/tool-bash/tests/tools.spec.ts"
        ),
        extra_upstream_specs=(
            ()
            if sys.platform == "win32"
            else (
                "packages/shell/tool-bash/tests/background.spec.ts",
                "packages/shell/tool-bash/tests/background-start.spec.ts",
                "packages/shell/tool-bash/tests/integration.spec.ts",
            )
        ),
        tsconfig_pkg_name="@deepseek-ai/dsh-tool-bash",
        tsconfig_expected_path="./packages/shell/tool-bash/src",
        expected_vitest_count=0,
        expected_vitest_pending=0,
        expected_vitest_total_count=0,
        vitest_extra_args=("--testTimeout=30000", "--no-file-parallelism", "--maxWorkers=1"),
        expected_auto_cases=3,
        auto_rt_budget=33_554_432,
        auto_pac_deps=(
            ("cosmokit", "vendor/cosmokit"),
            ("schemastery", "vendor/schemastery"),
            ("cordis", "vendor/cordis"),
            ("dsh_brand", "packages/util/brand"),
            ("dsh_error", "packages/util/error"),
            ("dsh_http_proxy", "packages/util/http-proxy"),
            ("dsh_timeout", "packages/util/timeout"),
            ("util_values", "packages/util/values"),
            ("util_crypto", "packages/util/crypto"),
            ("home_paths", "packages/util/home-paths"),
            ("dsh_typert_protocol", "packages/typert/protocol"),
            ("dsh_output_retention", "packages/util/output-retention"),
            ("dsh_llm", "packages/llm/llm"),
            ("dsh_scope", "packages/core/scope"),
            ("dsh_session", "packages/core/session"),
            ("dsh_session_projection", "packages/session/session-projection"),
            ("dsh_system_prompt", "packages/core/system-prompt"),
            ("dsh_agent", "packages/core/agent"),
            ("dsh_tools", "packages/core/tools"),
            ("dsh_fs_patch", "packages/fs/fs-patch"),
            ("dsh_fs", "packages/fs/fs"),
            ("dsh_sandbox", "packages/sandbox/sandbox"),
            ("dsh_sandbox_policy", "packages/sandbox/sandbox-policy"),
            ("dsh_working_directory", "packages/session/working-directory"),
            ("dsh_user_approval", "packages/interaction/user-approval"),
            ("dsh_subprocess", "packages/subprocess/subprocess"),
            ("dsh_shell", "packages/shell/shell"),
            ("dsh_shell_env", "packages/shell/shell-env"),
            ("dsh_jobs", "packages/jobs/jobs"),
            ("dsh_tool_bash", "packages/shell/tool-bash"),
        ),
        forbidden_tokens=("use.rs", "extern \"C\"", "prop_own_value"),
        driver_kind="probe",
        probe_rel="tools/dsh/probes/dsh-tool-bash.ts",
        type_probe_rel="tools/dsh/probes/dsh-tool-bash-types.ts",
        pnpm_filters=(
            "@deepseek-ai/cordis...",
            "@deepseek-ai/dsh-tool-bash...",
        ),
        ts_use_rc_loader=True,
        ts_typeprobe_relaxed_any=True,
        ts_typeprobe_cordis_dts=True,
        ts_typeprobe_node_types=True,
        ts_typeprobe_exact_optional=False,
        ts_node_flags=("--experimental-transform-types",),
        expected_case_steps=(
            ("case_1_validation_render_and_present", (1, 2)),
            ("case_2_foreground_sandbox_and_errors", (1, 2)),
            ("case_3_jobs_background_and_promotion", (1, 2)),
        ),
    ),
    "196": PlanSpec(
        plan_id="196",
        lock_key="196",
        map_rel="upstream/maps/packages/sandbox/sandbox-windows-acl/src/acl.toml",
        target_module="acl",
        target_rel="packages/sandbox/sandbox-windows-acl/src/acl.at",
        test_rel="packages/sandbox/sandbox-windows-acl/tests/dsh_sandbox_windows_acl_core.spec.at",
        upstream_filter="@deepseek-ai/dsh-sandbox-windows-acl...",
        upstream_spec_rel="packages/sandbox/sandbox-windows-acl/tests/workspace-sid.spec.ts",
        extra_upstream_specs=(
            "packages/sandbox/sandbox-windows-acl/tests/path-boundary.spec.ts",
            "packages/sandbox/sandbox-windows-acl/tests/ffi.spec.ts",
            "packages/sandbox/sandbox-windows-acl/tests/token-failure-paths.spec.ts",
            "packages/sandbox/sandbox-windows-acl/tests/acl-failure-paths.spec.ts",
        ),
        tsconfig_pkg_name="@deepseek-ai/dsh-sandbox-windows-acl",
        tsconfig_expected_path="./packages/sandbox/sandbox-windows-acl/src",
        expected_vitest_count=91,
        expected_vitest_pending=0,
        expected_vitest_total_count=91,
        vitest_extra_args=("--testTimeout=30000", "--no-file-parallelism", "--maxWorkers=1"),
        expected_auto_cases=3,
        auto_rt_budget=33_554_432,
        auto_pac_deps=(
            ("cosmokit", "vendor/cosmokit"),
            ("schemastery", "vendor/schemastery"),
            ("cordis", "vendor/cordis"),
            ("dsh_brand", "packages/util/brand"),
            ("dsh_error", "packages/util/error"),
            ("dsh_timeout", "packages/util/timeout"),
            ("util_values", "packages/util/values"),
            ("util_crypto", "packages/util/crypto"),
            ("dsh_lazy_require", "packages/util/lazy-require"),
            ("home_paths", "packages/util/home-paths"),
            ("dsh_typert_protocol", "packages/typert/protocol"),
            ("dsh_llm", "packages/llm/llm"),
            ("dsh_attachment", "packages/attachment/attachment"),
            ("dsh_attachment_local", "packages/attachment/attachment-local"),
            ("dsh_win32_process", "packages/subprocess/win32-process"),
            ("dsh_sandbox_windows_acl", "packages/sandbox/sandbox-windows-acl"),
        ),
        forbidden_tokens=("use.rs", "extern \"C\"", "prop_own_value"),
        driver_kind="probe",
        probe_rel="tools/dsh/probes/dsh-sandbox-windows-acl-core.ts",
        type_probe_rel="tools/dsh/probes/dsh-sandbox-windows-acl-core-types.ts",
        pnpm_filters=(
            "@deepseek-ai/cordis...",
            "@deepseek-ai/dsh-sandbox-windows-acl...",
        ),
        ts_use_rc_loader=True,
        ts_typeprobe_relaxed_any=True,
        ts_typeprobe_cordis_dts=True,
        ts_typeprobe_node_types=True,
        ts_typeprobe_exact_optional=False,
        ts_node_flags=("--experimental-transform-types",),
        expected_case_steps=(
            ("case_1_sid_and_boundary", (1, 2)),
            ("case_2_ffi_and_token", (1, 2)),
            ("case_3_acl_grant_and_revoke", (1, 2)),
        ),
    ),
    "197": PlanSpec(
        plan_id="197",
        lock_key="197",
        map_rel="upstream/maps/packages/sandbox/sandbox-windows-acl/src/index.toml",
        target_module="index",
        target_rel="packages/sandbox/sandbox-windows-acl/src/index.at",
        test_rel="packages/sandbox/sandbox-windows-acl/tests/dsh_sandbox_windows_acl.spec.at",
        upstream_filter="@deepseek-ai/dsh-sandbox-windows-acl...",
        upstream_spec_rel="packages/sandbox/sandbox-windows-acl/tests/grant-failure-paths.spec.ts",
        extra_upstream_specs=(
            "packages/sandbox/sandbox-windows-acl/tests/index-failure-paths.spec.ts",
            "packages/sandbox/sandbox-windows-acl/tests/acl-skill.spec.ts",
        ),
        tsconfig_pkg_name="@deepseek-ai/dsh-sandbox-windows-acl",
        tsconfig_expected_path="./packages/sandbox/sandbox-windows-acl/src",
        expected_vitest_count=35,
        expected_vitest_pending=0,
        expected_vitest_total_count=35,
        vitest_extra_args=("--testTimeout=30000", "--no-file-parallelism", "--maxWorkers=1"),
        expected_auto_cases=3,
        auto_rt_budget=33_554_432,
        auto_pac_deps=(
            ("cosmokit", "vendor/cosmokit"),
            ("schemastery", "vendor/schemastery"),
            ("cordis", "vendor/cordis"),
            ("dsh_brand", "packages/util/brand"),
            ("dsh_error", "packages/util/error"),
            ("dsh_timeout", "packages/util/timeout"),
            ("util_values", "packages/util/values"),
            ("util_crypto", "packages/util/crypto"),
            ("dsh_lazy_require", "packages/util/lazy-require"),
            ("home_paths", "packages/util/home-paths"),
            ("dsh_http_proxy", "packages/util/http-proxy"),
            ("dsh_scope", "packages/core/scope"),
            ("dsh_typert_protocol", "packages/typert/protocol"),
            ("dsh_llm", "packages/llm/llm"),
            ("dsh_attachment", "packages/attachment/attachment"),
            ("dsh_attachment_local", "packages/attachment/attachment-local"),
            ("dsh_skill", "packages/skill/skill"),
            ("dsh_subprocess", "packages/subprocess/subprocess"),
            ("dsh_win32_process", "packages/subprocess/win32-process"),
            ("dsh_sandbox_windows_acl", "packages/sandbox/sandbox-windows-acl"),
        ),
        forbidden_tokens=("use.rs", "extern \"C\"", "prop_own_value"),
        driver_kind="probe",
        probe_rel="tools/dsh/probes/dsh-sandbox-windows-acl.ts",
        type_probe_rel="tools/dsh/probes/dsh-sandbox-windows-acl-types.ts",
        pnpm_filters=(
            "@deepseek-ai/cordis...",
            "@deepseek-ai/dsh-skill...",
            "@deepseek-ai/dsh-sandbox-windows-acl...",
        ),
        ts_use_rc_loader=True,
        ts_typeprobe_relaxed_any=True,
        ts_typeprobe_cordis_dts=True,
        ts_typeprobe_node_types=True,
        ts_typeprobe_exact_optional=False,
        ts_node_flags=("--experimental-transform-types",),
        expected_case_steps=(
            ("case_1_write_grant_lifecycle", (1, 2)),
            ("case_2_sandbox_and_spawn", (1, 2)),
            ("case_3_runner_and_acl_skill", (1, 2)),
        ),
    ),
    "198": PlanSpec(
        plan_id="198",
        lock_key="198",
        map_rel="upstream/maps/native/system/packages/entry/src/index.toml",
        target_module="index",
        target_rel="packages/native/node-addon-system/src/index.at",
        test_rel="packages/native/node-addon-system/tests/node_addon_system.spec.at",
        upstream_filter="@deepseek-ai/node-addon-system...",
        upstream_spec_rel="",
        tsconfig_pkg_name="@deepseek-ai/node-addon-system/landlock-run",
        tsconfig_expected_path="./native/system/packages/entry/src/index.ts",
        expected_vitest_count=0,
        expected_auto_cases=3,
        auto_rt_budget=33_554_432,
        auto_pac_deps=(
            ("cosmokit", "vendor/cosmokit"),
            ("cordis", "vendor/cordis"),
            ("node_addon_system", "packages/native/node-addon-system"),
        ),
        forbidden_tokens=("use.rs", "extern \"C\"", "prop_own_value"),
        driver_kind="probe",
        probe_rel="tools/dsh/probes/node-addon-system.ts",
        type_probe_rel="tools/dsh/probes/node-addon-system-types.ts",
        upstream_license_rel="native/system/LICENSE",
        pnpm_filters=(
            "@deepseek-ai/node-addon-system...",
        ),
        ts_use_rc_loader=True,
        ts_typeprobe_relaxed_any=True,
        ts_typeprobe_node_types=True,
        ts_typeprobe_exact_optional=False,
        ts_node_flags=("--experimental-transform-types",),
        expected_case_steps=(
            ("case_1_constants_and_grants", (1, 2)),
            ("case_2_launcher_and_probe", (1, 2)),
            ("case_3_flock_contract", (1, 2)),
        ),
    ),
    "199": PlanSpec(
        plan_id="199",
        lock_key="199",
        map_rel="upstream/maps/packages/sandbox/sandbox-local/src/index.toml",
        target_module="index",
        target_rel="packages/sandbox/sandbox-local/src/index.at",
        test_rel="packages/sandbox/sandbox-local/tests/dsh_sandbox_local.spec.at",
        upstream_filter="@deepseek-ai/dsh-sandbox-local...",
        upstream_spec_rel="",
        tsconfig_pkg_name="@deepseek-ai/dsh-sandbox-local",
        tsconfig_expected_path="./packages/sandbox/sandbox-local/src",
        expected_vitest_count=0,
        expected_auto_cases=3,
        auto_rt_budget=33_554_432,
        auto_pac_deps=(
            ("cosmokit", "vendor/cosmokit"),
            ("schemastery", "vendor/schemastery"),
            ("cordis", "vendor/cordis"),
            ("dsh_brand", "packages/util/brand"),
            ("dsh_error", "packages/util/error"),
            ("dsh_timeout", "packages/util/timeout"),
            ("util_values", "packages/util/values"),
            ("util_crypto", "packages/util/crypto"),
            ("dsh_lazy_require", "packages/util/lazy-require"),
            ("home_paths", "packages/util/home-paths"),
            ("dsh_http_proxy", "packages/util/http-proxy"),
            ("dsh_scope", "packages/core/scope"),
            ("dsh_typert_protocol", "packages/typert/protocol"),
            ("dsh_llm", "packages/llm/llm"),
            ("dsh_attachment", "packages/attachment/attachment"),
            ("dsh_attachment_local", "packages/attachment/attachment-local"),
            ("dsh_skill", "packages/skill/skill"),
            ("dsh_subprocess", "packages/subprocess/subprocess"),
            ("dsh_win32_process", "packages/subprocess/win32-process"),
            ("dsh_sandbox", "packages/sandbox/sandbox"),
            ("dsh_sandbox_windows_acl", "packages/sandbox/sandbox-windows-acl"),
            ("node_addon_system", "packages/native/node-addon-system"),
            ("dsh_sandbox_local", "packages/sandbox/sandbox-local"),
        ),
        forbidden_tokens=("use.rs", "extern \"C\"", "prop_own_value"),
        driver_kind="probe",
        probe_rel="tools/dsh/probes/dsh-sandbox-local.ts",
        type_probe_rel="tools/dsh/probes/dsh-sandbox-local-types.ts",
        pnpm_filters=(
            "@deepseek-ai/cordis...",
            "@deepseek-ai/dsh-sandbox-local...",
        ),
        ts_use_rc_loader=True,
        ts_typeprobe_relaxed_any=True,
        ts_typeprobe_cordis_dts=True,
        ts_typeprobe_node_types=True,
        ts_typeprobe_exact_optional=False,
        ts_node_flags=("--experimental-transform-types",),
        expected_case_steps=(
            ("case_1_profiles", (1, 2)),
            ("case_2_config_and_override", (1, 2)),
            ("case_3_chain_and_fail_closed", (1, 2)),
        ),
    ),
    "201": PlanSpec(
        plan_id="201",
        lock_key="201",
        map_rel="upstream/maps/packages/api/gateway/src/stream-server.toml",
        target_module="stream_server",
        target_rel="packages/api/gateway/src/stream_server.at",
        test_rel="packages/api/gateway/tests/dsh_api_gateway_core.spec.at",
        upstream_filter="@deepseek-ai/dsh-api-gateway...",
        upstream_spec_rel="packages/api/gateway/tests/stream-protocol.host.spec.ts",
        extra_upstream_specs=("packages/api/gateway/tests/stream-server.host.spec.ts",),
        tsconfig_pkg_name="@deepseek-ai/dsh-api-gateway",
        tsconfig_expected_path="./packages/api/gateway/src/index.ts",
        expected_vitest_count=54,
        expected_vitest_pending=0,
        expected_vitest_total_count=54,
        expected_auto_cases=4,
        auto_rt_budget=33_554_432,
        auto_pac_deps=(
            ("cosmokit", "vendor/cosmokit"),
            ("schemastery", "vendor/schemastery"),
            ("cordis", "vendor/cordis"),
            ("dsh_brand", "packages/util/brand"),
            ("dsh_error", "packages/util/error"),
            ("dsh_timeout", "packages/util/timeout"),
            ("dsh_typert_protocol", "packages/typert/protocol"),
            ("dsh_api_gateway", "packages/api/gateway"),
        ),
        forbidden_tokens=("use.rs", "extern \"C\"", "prop_own_value"),
        driver_kind="probe",
        probe_rel="tools/dsh/probes/dsh-api-gateway-core.ts",
        type_probe_rel="tools/dsh/probes/dsh-api-gateway-core-types.ts",
        pnpm_filters=(
            "@deepseek-ai/cordis...",
            "@deepseek-ai/dsh-typert-protocol...",
            "@deepseek-ai/dsh-api-gateway...",
        ),
        ts_use_rc_loader=True,
        ts_typeprobe_relaxed_any=False,
        ts_typeprobe_cordis_dts=True,
        ts_typeprobe_node_types=True,
        ts_typeprobe_exact_optional=False,
        ts_node_flags=("--experimental-transform-types",),
        expected_case_steps=(
            ("case_1_stream_protocol_frames_and_guards", (1, 2)),
            ("case_2_remote_event_protocol_and_projection", (1, 2)),
            ("case_3_access_call_and_event_resources", (1, 2)),
            ("case_4_stream_server_upgrade_rejections", (1,)),
        ),
    ),
    "202": PlanSpec(
        plan_id="202",
        lock_key="202",
        map_rel="upstream/maps/packages/api/gateway/src/index.toml",
        target_module="index",
        target_rel="packages/api/gateway/src/index.at",
        test_rel="packages/api/gateway/tests/dsh_api_gateway_host.spec.at",
        upstream_filter="@deepseek-ai/dsh-api-gateway...",
        upstream_spec_rel="packages/api/gateway/tests/gateway.host.spec.ts",
        extra_upstream_specs=(
            "packages/api/gateway/tests/gateway-access.host.spec.ts",
            "packages/api/gateway/tests/gateway-stream.host.spec.ts",
            "packages/api/gateway/tests/remote-event-protocol.host.spec.ts",
            "packages/api/gateway/tests/strict-source.host.spec.ts",
        ),
        tsconfig_pkg_name="@deepseek-ai/dsh-api-gateway",
        tsconfig_expected_path="./packages/api/gateway/src/index.ts",
        expected_vitest_count=171,
        expected_vitest_pending=0,
        expected_vitest_total_count=171,
        expected_auto_cases=4,
        auto_rt_budget=33_554_432,
        auto_pac_deps=(
            ("cosmokit", "vendor/cosmokit"),
            ("schemastery", "vendor/schemastery"),
            ("cordis", "vendor/cordis"),
            ("dsh_brand", "packages/util/brand"),
            ("dsh_error", "packages/util/error"),
            ("dsh_timeout", "packages/util/timeout"),
            ("util_crypto", "packages/util/crypto"),
            ("dsh_typert_protocol", "packages/typert/protocol"),
            ("dsh_api_gateway", "packages/api/gateway"),
        ),
        forbidden_tokens=("use.rs", "extern \"C\"", "prop_own_value"),
        driver_kind="probe",
        probe_rel="tools/dsh/probes/dsh-api-gateway-host.ts",
        type_probe_rel="tools/dsh/probes/dsh-api-gateway-host-types.ts",
        pnpm_filters=(
            "@deepseek-ai/cordis...",
            "@deepseek-ai/dsh-typert-protocol...",
            "@deepseek-ai/dsh-api-gateway...",
        ),
        ts_use_rc_loader=True,
        ts_typeprobe_relaxed_any=False,
        ts_typeprobe_cordis_dts=True,
        ts_typeprobe_node_types=True,
        ts_typeprobe_exact_optional=False,
        ts_node_flags=("--experimental-transform-types",),
        expected_case_steps=(
            ("case_1_gateway_error_and_config_schema", (1, 2)),
            ("case_2_strict_invoke_and_access_control", (1, 2)),
            ("case_3_rpc_encoding_and_streams", (1, 2)),
            ("case_4_remote_events_broadcast_and_waterfall", (1, 2)),
        ),
    ),
    "203": PlanSpec(
        plan_id="203",
        lock_key="203",
        map_rel="upstream/maps/packages/api/gateway/src/client/journal-stream.toml",
        target_module="journal_stream",
        target_rel="packages/api/gateway/src/client/journal_stream.at",
        test_rel="packages/api/gateway/tests/dsh_api_gateway_client_streams.spec.at",
        upstream_filter="@deepseek-ai/dsh-api-gateway...",
        upstream_spec_rel="packages/api/gateway/tests/journal-stream.client.spec.ts",
        extra_upstream_specs=("packages/api/gateway/tests/control-retry.client.spec.ts",),
        tsconfig_pkg_name="@deepseek-ai/dsh-api-gateway",
        tsconfig_expected_path="./packages/api/gateway/src/index.ts",
        expected_vitest_count=50,
        expected_vitest_pending=0,
        expected_vitest_total_count=50,
        expected_auto_cases=4,
        auto_rt_budget=33_554_432,
        auto_pac_deps=(
            ("cosmokit", "vendor/cosmokit"),
            ("schemastery", "vendor/schemastery"),
            ("cordis", "vendor/cordis"),
            ("dsh_brand", "packages/util/brand"),
            ("dsh_error", "packages/util/error"),
            ("dsh_timeout", "packages/util/timeout"),
            ("util_crypto", "packages/util/crypto"),
            ("dsh_typert_protocol", "packages/typert/protocol"),
            ("dsh_api_gateway", "packages/api/gateway"),
        ),
        forbidden_tokens=("use.rs", "extern \"C\"", "prop_own_value"),
        driver_kind="probe",
        probe_rel="tools/dsh/probes/dsh-api-gateway-client-streams.ts",
        type_probe_rel="tools/dsh/probes/dsh-api-gateway-client-streams-types.ts",
        pnpm_filters=(
            "@deepseek-ai/cordis...",
            "@deepseek-ai/dsh-typert-protocol...",
            "@deepseek-ai/dsh-api-gateway...",
        ),
        ts_use_rc_loader=True,
        ts_typeprobe_relaxed_any=False,
        ts_typeprobe_cordis_dts=True,
        ts_typeprobe_node_types=True,
        ts_typeprobe_exact_optional=False,
        ts_node_flags=("--experimental-transform-types",),
        expected_case_steps=(
            ("case_1_uplink_queue_and_mux_client", (1, 2)),
            ("case_2_remote_stream_reconnect_and_terminal", (1, 2)),
            ("case_3_snapshot_stream_protocol", (1, 2)),
            ("case_4_journal_stream_append_prepend_repair", (1, 2)),
        ),
    ),
    "204": PlanSpec(
        plan_id="204",
        lock_key="204",
        map_rel="upstream/maps/packages/api/gateway/src/client/index.toml",
        target_module="index",
        target_rel="packages/api/gateway/src/client/index.at",
        test_rel="packages/api/gateway/tests/dsh_api_gateway_client.spec.at",
        upstream_filter="@deepseek-ai/dsh-api-gateway...",
        upstream_spec_rel="packages/api/gateway/tests/gateway.client.spec.ts",
        extra_upstream_specs=("packages/api/gateway/tests/authenticated-node.client.spec.ts",),
        tsconfig_pkg_name="@deepseek-ai/dsh-api-gateway",
        tsconfig_expected_path="./packages/api/gateway/src/index.ts",
        expected_vitest_count=138,
        expected_vitest_pending=0,
        expected_vitest_total_count=138,
        expected_auto_cases=4,
        auto_rt_budget=33_554_432,
        auto_pac_deps=(
            ("cosmokit", "vendor/cosmokit"),
            ("schemastery", "vendor/schemastery"),
            ("cordis", "vendor/cordis"),
            ("dsh_brand", "packages/util/brand"),
            ("dsh_error", "packages/util/error"),
            ("dsh_timeout", "packages/util/timeout"),
            ("util_crypto", "packages/util/crypto"),
            ("dsh_typert_protocol", "packages/typert/protocol"),
            ("dsh_api_gateway", "packages/api/gateway"),
        ),
        forbidden_tokens=("use.rs", "extern \"C\"", "prop_own_value"),
        driver_kind="probe",
        probe_rel="tools/dsh/probes/dsh-api-gateway-client.ts",
        type_probe_rel="tools/dsh/probes/dsh-api-gateway-client-types.ts",
        pnpm_filters=(
            "@deepseek-ai/cordis...",
            "@deepseek-ai/dsh-typert-protocol...",
            "@deepseek-ai/dsh-api-gateway...",
        ),
        ts_use_rc_loader=True,
        ts_typeprobe_relaxed_any=False,
        ts_typeprobe_cordis_dts=True,
        ts_typeprobe_node_types=True,
        ts_typeprobe_exact_optional=False,
        ts_node_flags=("--experimental-transform-types",),
        expected_case_steps=(
            ("case_1_helpers_and_host_facts", (1, 2)),
            ("case_2_mount_invoke_and_errors", (1, 2)),
            ("case_3_stream_handle_and_normalize", (1, 2)),
            ("case_4_remote_events_emit_waterfall_cancel", (1, 2)),
        ),
    ),
    "205": PlanSpec(
        plan_id="205",
        lock_key="205",
        map_rel="upstream/maps/packages/api/remote-access/src/index.toml",
        target_module="index",
        target_rel="packages/api/remote-access/src/index.at",
        test_rel="packages/api/remote-access/tests/dsh_api_remote_access.spec.at",
        upstream_filter="@deepseek-ai/dsh-api-remote-access...",
        upstream_spec_rel="packages/api/remote-access/tests/remote-access.host.spec.ts",
        extra_upstream_specs=("packages/api/remote-access/tests/client-access.client.spec.ts",),
        tsconfig_pkg_name="@deepseek-ai/dsh-api-remote-access",
        tsconfig_expected_path="./packages/api/remote-access/src/index.ts",
        expected_vitest_count=40,
        expected_vitest_pending=0,
        expected_vitest_total_count=40,
        expected_auto_cases=4,
        auto_rt_budget=33_554_432,
        auto_pac_deps=(
            ("cosmokit", "vendor/cosmokit"),
            ("schemastery", "vendor/schemastery"),
            ("cordis", "vendor/cordis"),
            ("dsh_brand", "packages/util/brand"),
            ("dsh_error", "packages/util/error"),
            ("dsh_timeout", "packages/util/timeout"),
            ("util_crypto", "packages/util/crypto"),
            ("dsh_typert_protocol", "packages/typert/protocol"),
            ("dsh_api_gateway", "packages/api/gateway"),
            ("dsh_api_remote_access", "packages/api/remote-access"),
        ),
        forbidden_tokens=("use.rs", "extern \"C\"", "prop_own_value"),
        driver_kind="probe",
        probe_rel="tools/dsh/probes/dsh-api-remote-access.ts",
        type_probe_rel="tools/dsh/probes/dsh-api-remote-access-types.ts",
        pnpm_filters=(
            "@deepseek-ai/cordis...",
            "@deepseek-ai/dsh-typert-protocol...",
            "@deepseek-ai/dsh-api-gateway...",
            "@deepseek-ai/dsh-api-remote-access...",
        ),
        ts_use_rc_loader=True,
        ts_typeprobe_relaxed_any=False,
        ts_typeprobe_cordis_dts=True,
        ts_typeprobe_node_types=True,
        ts_typeprobe_exact_optional=False,
        ts_node_flags=("--experimental-transform-types",),
        expected_case_steps=(
            ("case_1_decide_and_allows", (1, 2)),
            ("case_2_snapshot_and_follow", (1, 2)),
            ("case_3_client_state_and_parse", (1, 2)),
            ("case_4_when_allowed_and_mount", (1, 2)),
        ),
    ),
    "206": PlanSpec(
        plan_id="206",
        lock_key="206",
        map_rel="upstream/maps/packages/api/settings-controller/src/index.toml",
        target_module="index",
        target_rel="packages/api/settings-controller/src/index.at",
        test_rel="packages/api/settings-controller/tests/dsh_api_settings_controller.spec.at",
        upstream_filter="@deepseek-ai/dsh-api-settings-controller...",
        upstream_spec_rel="packages/api/settings-controller/tests/settings-controller.host.spec.ts",
        extra_upstream_specs=("packages/api/settings-controller/tests/credentials-controller.host.spec.ts",),
        tsconfig_pkg_name="@deepseek-ai/dsh-api-settings-controller",
        tsconfig_expected_path="./packages/api/settings-controller/src/index.ts",
        expected_vitest_count=18,
        expected_vitest_pending=0,
        expected_vitest_total_count=18,
        expected_auto_cases=4,
        auto_rt_budget=33_554_432,
        auto_pac_deps=(
            ("cosmokit", "vendor/cosmokit"),
            ("schemastery", "vendor/schemastery"),
            ("cordis", "vendor/cordis"),
            ("dsh_brand", "packages/util/brand"),
            ("dsh_error", "packages/util/error"),
            ("dsh_timeout", "packages/util/timeout"),
            ("dsh_credentials", "packages/credentials/credentials"),
            ("native_command", "packages/util/native-command"),
            ("dsh_typert_protocol", "packages/typert/protocol"),
            ("dsh_api_settings_controller", "packages/api/settings-controller"),
        ),
        forbidden_tokens=("use.rs", "extern \"C\"", "prop_own_value"),
        driver_kind="probe",
        probe_rel="tools/dsh/probes/dsh-api-settings-controller.ts",
        type_probe_rel="tools/dsh/probes/dsh-api-settings-controller-types.ts",
        pnpm_filters=(
            "@deepseek-ai/cordis...",
            "@deepseek-ai/dsh-credentials...",
            "@deepseek-ai/dsh-native-command...",
            "@deepseek-ai/dsh-typert-protocol...",
            "@deepseek-ai/dsh-settings...",
            "@deepseek-ai/dsh-api-settings-controller...",
        ),
        ts_use_rc_loader=True,
        ts_typeprobe_relaxed_any=True,
        ts_typeprobe_cordis_dts=True,
        ts_typeprobe_node_types=True,
        ts_typeprobe_exact_optional=False,
        ts_node_flags=("--experimental-transform-types",),
        expected_case_steps=(
            ("case_1_credentials_binding_and_validation", (1, 2)),
            ("case_2_credentials_describe_write_and_refusal", (1, 2)),
            ("case_3_settings_binding_describe_and_writes", (1, 2)),
            ("case_4_settings_open_document", (1, 2)),
        ),
    ),
    "207": PlanSpec(
        plan_id="207",
        lock_key="207",
        map_rel="upstream/maps/packages/credentials/credentials-local/src/index.toml",
        target_module="index",
        target_rel="packages/credentials/credentials-local/src/index.at",
        test_rel="packages/credentials/credentials-local/tests/dsh_credentials_local.spec.at",
        upstream_filter="@deepseek-ai/dsh-credentials-local...",
        upstream_spec_rel="packages/credentials/credentials-local/tests/local.spec.ts",
        extra_upstream_specs=(
            "packages/credentials/credentials-local/tests/records.spec.ts",
            "packages/credentials/credentials-local/tests/migration.spec.ts",
            "packages/credentials/credentials-local/tests/review-fixes.spec.ts",
            "packages/credentials/credentials-local/tests/drain.spec.ts",
            "packages/credentials/credentials-local/tests/watcher.spec.ts",
        ),
        tsconfig_pkg_name="@deepseek-ai/dsh-credentials-local",
        tsconfig_expected_path="./packages/credentials/credentials-local/src",
        expected_vitest_count=118,
        expected_vitest_pending=1,
        expected_vitest_total_count=119,
        expected_auto_cases=4,
        auto_rt_budget=33_554_432,
        auto_pac_deps=(
            ("cosmokit", "vendor/cosmokit"),
            ("schemastery", "vendor/schemastery"),
            ("cordis", "vendor/cordis"),
            ("dsh_brand", "packages/util/brand"),
            ("dsh_error", "packages/util/error"),
            ("atomic_write", "packages/util/atomic-write"),
            ("home_paths", "packages/util/home-paths"),
            ("launch_environment", "packages/util/launch-environment"),
            ("dsh_credentials", "packages/credentials/credentials"),
            ("dsh_credentials_local", "packages/credentials/credentials-local"),
        ),
        forbidden_tokens=("use.rs", "extern \"C\"", "prop_own_value"),
        driver_kind="probe",
        probe_rel="tools/dsh/probes/dsh-credentials-local.ts",
        type_probe_rel="tools/dsh/probes/dsh-credentials-local-types.ts",
        pnpm_filters=(
            "@deepseek-ai/cosmokit...",
            "@deepseek-ai/schemastery...",
            "@deepseek-ai/cordis...",
            "@deepseek-ai/dsh-atomic-write...",
            "@deepseek-ai/dsh-home-paths...",
            "@deepseek-ai/dsh-launch-environment...",
            "@deepseek-ai/dsh-credentials...",
            "@deepseek-ai/dsh-credentials-local...",
        ),
        ts_use_rc_loader=True,
        ts_typeprobe_relaxed_any=False,
        ts_typeprobe_cordis_dts=True,
        ts_typeprobe_node_types=True,
        ts_typeprobe_exact_optional=False,
        ts_node_flags=("--experimental-transform-types",),
        expected_case_steps=(
            ("case_1_spec_parse_and_migration", (1, 2)),
            ("case_2_precedence_masking_and_refs", (1, 2)),
            ("case_3_records_validation_and_persistence", (1, 2)),
            ("case_4_reload_migration_and_disposal", (1, 2)),
        ),
    ),
    "208": PlanSpec(
        plan_id="208",
        lock_key="208",
        map_rel="upstream/maps/packages/client/store/src/index.toml",
        target_module="index",
        target_rel="packages/client/store/src/index.at",
        test_rel="packages/client/store/tests/dsh_client_store.spec.at",
        upstream_filter="@deepseek-ai/dsh-client-store...",
        upstream_spec_rel="packages/client/store/tests/store.client.spec.ts",
        tsconfig_pkg_name="@deepseek-ai/dsh-client-store",
        tsconfig_expected_path="./packages/client/store/src/index.ts",
        expected_vitest_count=20,
        expected_vitest_pending=0,
        expected_vitest_total_count=20,
        expected_auto_cases=4,
        auto_rt_budget=33_554_432,
        auto_pac_deps=(
            ("cosmokit", "vendor/cosmokit"),
            ("schemastery", "vendor/schemastery"),
            ("cordis", "vendor/cordis"),
            ("dsh_client_store", "packages/client/store"),
        ),
        forbidden_tokens=("use.rs", "extern \"C\"", "prop_own_value"),
        driver_kind="probe",
        probe_rel="tools/dsh/probes/dsh-client-store.ts",
        type_probe_rel="tools/dsh/probes/dsh-client-store-types.ts",
        pnpm_filters=(
            "@deepseek-ai/cosmokit...",
            "@deepseek-ai/schemastery...",
            "@deepseek-ai/cordis...",
            "@deepseek-ai/dsh-client-store...",
        ),
        ts_use_rc_loader=True,
        ts_typeprobe_relaxed_any=False,
        ts_typeprobe_cordis_dts=True,
        ts_typeprobe_node_types=True,
        ts_typeprobe_exact_optional=False,
        ts_node_flags=("--experimental-transform-types",),
        expected_case_steps=(
            ("case_1_snapshot_store_update_and_sync", (1, 2)),
            ("case_2_raf_batch_and_dev_freeze", (1, 2)),
            ("case_3_persistence_and_error_isolation", (1, 2)),
            ("case_4_define_store_and_shallow_equal", (1, 2)),
        ),
    ),
    "209": PlanSpec(
        plan_id="209",
        lock_key="209",
        map_rel="upstream/maps/packages/api/job-controller/src/index.toml",
        target_module="index",
        target_rel="packages/api/job-controller/src/index.at",
        test_rel="packages/api/job-controller/tests/dsh_api_job_controller.spec.at",
        upstream_filter="@deepseek-ai/dsh-api-job-controller...",
        upstream_spec_rel="packages/api/job-controller/tests/rows.host.spec.ts",
        extra_upstream_specs=(
            "packages/api/job-controller/tests/observe.host.spec.ts",
            "packages/api/job-controller/tests/kill.host.spec.ts",
            "packages/api/job-controller/tests/model.client.spec.ts",
            "packages/api/job-controller/tests/client-apply.client.spec.ts",
        ),
        tsconfig_pkg_name="@deepseek-ai/dsh-api-job-controller",
        tsconfig_expected_path="./packages/api/job-controller/src/index.ts",
        expected_vitest_count=54,
        expected_vitest_pending=0,
        expected_vitest_total_count=54,
        expected_auto_cases=4,
        auto_rt_budget=33_554_432,
        auto_pac_deps=(
            ("cosmokit", "vendor/cosmokit"),
            ("schemastery", "vendor/schemastery"),
            ("cordis", "vendor/cordis"),
            ("dsh_brand", "packages/util/brand"),
            ("dsh_error", "packages/util/error"),
            ("dsh_timeout", "packages/util/timeout"),
            ("util_crypto", "packages/util/crypto"),
            ("dsh_typert_protocol", "packages/typert/protocol"),
            ("dsh_api_gateway", "packages/api/gateway"),
            ("dsh_client_store", "packages/client/store"),
            ("dsh_jobs", "packages/jobs/jobs"),
            ("dsh_api_job_controller", "packages/api/job-controller"),
        ),
        forbidden_tokens=("use.rs", "extern \"C\"", "prop_own_value"),
        driver_kind="probe",
        probe_rel="tools/dsh/probes/dsh-api-job-controller.ts",
        type_probe_rel="tools/dsh/probes/dsh-api-job-controller-types.ts",
        pnpm_filters=(
            "@deepseek-ai/cosmokit...",
            "@deepseek-ai/schemastery...",
            "@deepseek-ai/cordis...",
            "@deepseek-ai/dsh-typert-protocol...",
            "@deepseek-ai/dsh-api-gateway...",
            "@deepseek-ai/dsh-client-store...",
            "@deepseek-ai/dsh-jobs...",
            "@deepseek-ai/dsh-api-job-controller...",
        ),
        ts_use_rc_loader=True,
        ts_typeprobe_relaxed_any=True,
        ts_typeprobe_cordis_dts=True,
        ts_typeprobe_node_types=True,
        ts_typeprobe_exact_optional=False,
        ts_node_flags=("--experimental-transform-types",),
        expected_case_steps=(
            ("case_1_wake_rows_and_kill", (1, 2)),
            ("case_2_observe_framing_lossy_and_removed", (1, 2)),
            ("case_3_client_model_state_and_tail", (1, 2)),
            ("case_4_client_service_and_apply", (1, 2)),
        ),
    ),
    "210": PlanSpec(
        plan_id="210",
        lock_key="210",
        map_rel="upstream/maps/packages/api/workspace-controller/src/index.toml",
        target_module="index",
        target_rel="packages/api/workspace-controller/src/index.at",
        test_rel="packages/api/workspace-controller/tests/dsh_api_workspace_controller.spec.at",
        upstream_filter="@deepseek-ai/dsh-api-workspace-controller...",
        upstream_spec_rel="packages/api/workspace-controller/tests/workspace-controller.host.spec.ts",
        extra_upstream_specs=(
            "packages/api/workspace-controller/tests/default-directory.host.spec.ts",
            "packages/api/workspace-controller/tests/directory-picker.host.spec.ts",
        ),
        tsconfig_pkg_name="@deepseek-ai/dsh-api-workspace-controller",
        tsconfig_expected_path="./packages/api/workspace-controller/src/index.ts",
        expected_vitest_count=35,
        expected_vitest_pending=0,
        expected_vitest_total_count=35,
        expected_auto_cases=4,
        auto_rt_budget=33_554_432,
        auto_pac_deps=(
            ("cosmokit", "vendor/cosmokit"),
            ("schemastery", "vendor/schemastery"),
            ("cordis", "vendor/cordis"),
            ("dsh_brand", "packages/util/brand"),
            ("dsh_error", "packages/util/error"),
            ("dsh_timeout", "packages/util/timeout"),
            ("util_values", "packages/util/values"),
            ("util_crypto", "packages/util/crypto"),
            ("native_command", "packages/util/native-command"),
            ("dsh_storage", "packages/storage/storage"),
            ("dsh_storage_domain", "packages/storage/storage-domain"),
            ("dsh_typert_protocol", "packages/typert/protocol"),
            ("dsh_llm", "packages/llm/llm"),
            ("dsh_host_directory_picker", "packages/host/directory-picker"),
            ("dsh_workspace", "packages/workspace/workspace"),
            ("dsh_api_gateway", "packages/api/gateway"),
            ("dsh_api_remote_access", "packages/api/remote-access"),
            ("dsh_client_store", "packages/client/store"),
            ("dsh_api_workspace_controller", "packages/api/workspace-controller"),
        ),
        forbidden_tokens=("use.rs", "extern \"C\"", "prop_own_value"),
        driver_kind="probe",
        probe_rel="tools/dsh/probes/dsh-api-workspace-controller.ts",
        type_probe_rel="tools/dsh/probes/dsh-api-workspace-controller-types.ts",
        pnpm_filters=(
            "@deepseek-ai/cosmokit...",
            "@deepseek-ai/schemastery...",
            "@deepseek-ai/cordis...",
            "@deepseek-ai/dsh-native-command...",
            "@deepseek-ai/dsh-storage-domain...",
            "@deepseek-ai/dsh-typert-protocol...",
            "@deepseek-ai/dsh-host-directory-picker...",
            "@deepseek-ai/dsh-workspace...",
            "@deepseek-ai/dsh-api-gateway...",
            "@deepseek-ai/dsh-api-remote-access...",
            "@deepseek-ai/dsh-api-workspace-controller...",
        ),
        ts_use_rc_loader=True,
        ts_typeprobe_relaxed_any=True,
        ts_typeprobe_cordis_dts=True,
        ts_typeprobe_node_types=True,
        ts_typeprobe_exact_optional=False,
        ts_node_flags=("--experimental-transform-types",),
        expected_case_steps=(
            ("case_1_default_directory_and_workspace_naming", (1, 2)),
            ("case_2_directory_picker_controller", (1, 2)),
            ("case_3_workspace_commands_and_metadata", (1, 2)),
            ("case_4_workspace_feed_and_access_filter", (1, 2)),
        ),
    ),
    "211": PlanSpec(
        plan_id="211",
        lock_key="211",
        map_rel="upstream/maps/packages/api/workspace-controller/src/client/index.toml",
        target_module="index",
        target_rel="packages/api/workspace-controller/src/client/index.at",
        test_rel="packages/api/workspace-controller/tests/dsh_api_workspace_controller_client.spec.at",
        upstream_filter="@deepseek-ai/dsh-api-workspace-controller...",
        upstream_spec_rel="packages/api/workspace-controller/tests/model.client.spec.ts",
        extra_upstream_specs=(
            "packages/api/workspace-controller/tests/transport.client.spec.ts",
        ),
        tsconfig_pkg_name="@deepseek-ai/dsh-api-workspace-controller",
        tsconfig_expected_path="./packages/api/workspace-controller/src/index.ts",
        expected_vitest_count=38,
        expected_vitest_pending=0,
        expected_vitest_total_count=38,
        expected_auto_cases=4,
        auto_rt_budget=33_554_432,
        auto_pac_deps=(
            ("cosmokit", "vendor/cosmokit"),
            ("schemastery", "vendor/schemastery"),
            ("cordis", "vendor/cordis"),
            ("dsh_brand", "packages/util/brand"),
            ("dsh_error", "packages/util/error"),
            ("dsh_timeout", "packages/util/timeout"),
            ("util_values", "packages/util/values"),
            ("util_crypto", "packages/util/crypto"),
            ("native_command", "packages/util/native-command"),
            ("dsh_storage", "packages/storage/storage"),
            ("dsh_storage_domain", "packages/storage/storage-domain"),
            ("dsh_typert_protocol", "packages/typert/protocol"),
            ("dsh_llm", "packages/llm/llm"),
            ("dsh_host_directory_picker", "packages/host/directory-picker"),
            ("dsh_workspace", "packages/workspace/workspace"),
            ("dsh_api_gateway", "packages/api/gateway"),
            ("dsh_api_remote_access", "packages/api/remote-access"),
            ("dsh_client_store", "packages/client/store"),
            ("dsh_api_workspace_controller", "packages/api/workspace-controller"),
        ),
        forbidden_tokens=("use.rs", "extern \"C\"", "prop_own_value"),
        driver_kind="probe",
        probe_rel="tools/dsh/probes/dsh-api-workspace-controller-client.ts",
        type_probe_rel="tools/dsh/probes/dsh-api-workspace-controller-client-types.ts",
        pnpm_filters=(
            "@deepseek-ai/cosmokit...",
            "@deepseek-ai/schemastery...",
            "@deepseek-ai/cordis...",
            "@deepseek-ai/dsh-client-store...",
            "@deepseek-ai/dsh-typert-protocol...",
            "@deepseek-ai/dsh-workspace...",
            "@deepseek-ai/dsh-api-gateway...",
            "@deepseek-ai/dsh-api-workspace-controller...",
        ),
        ts_use_rc_loader=True,
        ts_typeprobe_relaxed_any=True,
        ts_typeprobe_cordis_dts=True,
        ts_typeprobe_node_types=True,
        ts_typeprobe_exact_optional=False,
        ts_node_flags=("--experimental-transform-types",),
        expected_case_steps=(
            ("case_1_model_baseline_upsert_and_batching", (1, 2)),
            ("case_2_model_order_archive_pin_races", (1, 2)),
            ("case_3_client_service_facade_and_errors", (1, 2)),
            ("case_4_client_stream_and_apply", (1, 2)),
        ),
    ),
    "212": PlanSpec(
        plan_id="212",
        lock_key="212",
        map_rel="upstream/maps/packages/api/workspace-files/src/index.toml",
        target_module="index",
        target_rel="packages/api/workspace-files/src/index.at",
        test_rel="packages/api/workspace-files/tests/dsh_api_workspace_files.spec.at",
        upstream_filter="@deepseek-ai/dsh-api-workspace-files...",
        upstream_spec_rel="packages/api/workspace-files/tests/read.spec.ts",
        extra_upstream_specs=(
            "packages/api/workspace-files/tests/read-all.spec.ts",
            "packages/api/workspace-files/tests/read-bytes.spec.ts",
            "packages/api/workspace-files/tests/binary-rpc.spec.ts",
            "packages/api/workspace-files/tests/stat.spec.ts",
            "packages/api/workspace-files/tests/list.spec.ts",
            "packages/api/workspace-files/tests/scope.spec.ts",
            "packages/api/workspace-files/tests/search.spec.ts",
            "packages/api/workspace-files/tests/search-rg.spec.ts",
            "packages/api/workspace-files/tests/changes.spec.ts",
        ),
        vitest_exclude_names=(
            (
                "reports a symlink child as what it points to, and a dangling one as other",
                "rejects a related symlink rather than following it",
                "rejects a symlink that points out of the workspace — the case a prefix test cannot see",
                "rejects a symlink even when it points back inside the workspace",
                "accepts outside files and refuses symlinks, directories, missing and empty paths",
            )
            if sys.platform == "win32"
            else ()
        ),
        tsconfig_pkg_name="@deepseek-ai/dsh-api-workspace-files",
        tsconfig_expected_path="./packages/api/workspace-files/src",
        expected_vitest_count=179 if sys.platform == "win32" else 187,
        expected_vitest_pending=8 if sys.platform == "win32" else 0,
        expected_vitest_total_count=187,
        expected_auto_cases=4,
        auto_rt_budget=33_554_432,
        auto_pac_deps=(
            ("cosmokit", "vendor/cosmokit"),
            ("schemastery", "vendor/schemastery"),
            ("cordis", "vendor/cordis"),
            ("dsh_brand", "packages/util/brand"),
            ("dsh_error", "packages/util/error"),
            ("dsh_http_proxy", "packages/util/http-proxy"),
            ("dsh_output_retention", "packages/util/output-retention"),
            ("dsh_subprocess", "packages/subprocess/subprocess"),
            ("dsh_util_ripgrep", "packages/util/ripgrep"),
            ("dsh_util_workspace_path", "packages/util/workspace-path"),
            ("dsh_typert_protocol", "packages/typert/protocol"),
            ("dsh_api_workspace_files", "packages/api/workspace-files"),
        ),
        forbidden_tokens=("use.rs", "extern \"C\"", "prop_own_value"),
        driver_kind="probe",
        probe_rel="tools/dsh/probes/dsh-api-workspace-files.ts",
        type_probe_rel="tools/dsh/probes/dsh-api-workspace-files-types.ts",
        pnpm_filters=(
            "@deepseek-ai/cosmokit...",
            "@deepseek-ai/schemastery...",
            "@deepseek-ai/cordis...",
            "@deepseek-ai/dsh-deque...",
            "@deepseek-ai/dsh-typert-protocol...",
            "@deepseek-ai/dsh-fs...",
            "@deepseek-ai/dsh-fs-local...",
            "@deepseek-ai/dsh-sandbox-policy...",
            "@deepseek-ai/dsh-session...",
            "@deepseek-ai/dsh-session-persistence...",
            "@deepseek-ai/dsh-subprocess...",
            "@deepseek-ai/dsh-subprocess-local...",
            "@deepseek-ai/dsh-util-ripgrep...",
            "@deepseek-ai/dsh-api-workspace-files...",
        ),
        ts_use_rc_loader=True,
        ts_typeprobe_relaxed_any=True,
        ts_typeprobe_cordis_dts=True,
        ts_typeprobe_node_types=True,
        ts_typeprobe_exact_optional=False,
        ts_node_flags=("--experimental-transform-types",),
        expected_case_steps=(
            ("case_1_read_stat_and_errors", (1, 2)),
            ("case_2_read_bytes_and_base_file", (1, 2)),
            ("case_3_list_symlink_and_scope_lookup", (1, 2)),
            ("case_4_search_changes_and_descriptors", (1, 2)),
        ),
    ),
    "213": PlanSpec(
        plan_id="213",
        lock_key="213",
        map_rel="upstream/maps/packages/api/workspace-files/src/client/index.toml",
        target_module="index",
        target_rel="packages/api/workspace-files/src/client/index.at",
        test_rel="packages/api/workspace-files/tests/dsh_api_workspace_files_client.spec.at",
        upstream_filter="@deepseek-ai/dsh-api-workspace-files...",
        upstream_spec_rel="packages/api/workspace-files/tests/apply.client.spec.ts",
        extra_upstream_specs=(
            "packages/api/workspace-files/tests/change-feed.client.spec.ts",
            "packages/api/workspace-files/tests/host-path.client.spec.ts",
            "packages/api/workspace-files/tests/provider.client.spec.ts",
        ),
        tsconfig_pkg_name="@deepseek-ai/dsh-api-workspace-files",
        tsconfig_expected_path="./packages/api/workspace-files/src",
        expected_vitest_count=68,
        expected_vitest_pending=0,
        expected_vitest_total_count=68,
        expected_auto_cases=4,
        auto_rt_budget=33_554_432,
        auto_pac_deps=(
            ("cosmokit", "vendor/cosmokit"),
            ("schemastery", "vendor/schemastery"),
            ("cordis", "vendor/cordis"),
            ("dsh_brand", "packages/util/brand"),
            ("dsh_error", "packages/util/error"),
            ("dsh_http_proxy", "packages/util/http-proxy"),
            ("dsh_output_retention", "packages/util/output-retention"),
            ("dsh_subprocess", "packages/subprocess/subprocess"),
            ("dsh_util_ripgrep", "packages/util/ripgrep"),
            ("dsh_util_workspace_path", "packages/util/workspace-path"),
            ("dsh_typert_protocol", "packages/typert/protocol"),
            ("dsh_api_workspace_files", "packages/api/workspace-files"),
        ),
        forbidden_tokens=("use.rs", "extern \"C\"", "prop_own_value"),
        driver_kind="probe",
        probe_rel="tools/dsh/probes/dsh-api-workspace-files-client.ts",
        type_probe_rel="tools/dsh/probes/dsh-api-workspace-files-client-types.ts",
        pnpm_filters=(
            "@deepseek-ai/cosmokit...",
            "@deepseek-ai/schemastery...",
            "@deepseek-ai/cordis...",
            "@deepseek-ai/dsh-typert-protocol...",
            "@deepseek-ai/dsh-util-workspace-path...",
            "@deepseek-ai/dsh-api-gateway...",
            "@deepseek-ai/dsh-client-resources...",
            "@deepseek-ai/dsh-api-workspace-files...",
        ),
        ts_use_rc_loader=True,
        ts_typeprobe_relaxed_any=True,
        ts_typeprobe_cordis_dts=True,
        ts_typeprobe_node_types=True,
        ts_typeprobe_exact_optional=False,
        ts_node_flags=("--experimental-transform-types",),
        expected_case_steps=(
            ("case_1_change_feed_share_bind_and_refresh", (1, 2)),
            ("case_2_change_feed_preabort_openafter_and_end", (1, 2)),
            ("case_3_provider_addresses_stat_and_dedup", (1, 2)),
            ("case_4_client_inject_apply_and_settle", (1, 2)),
        ),
    ),
    "214": PlanSpec(
        plan_id="214",
        lock_key="214",
        map_rel="upstream/maps/packages/api/terminal-controller/src/retention.toml",
        target_module="retention",
        target_rel="packages/api/terminal-controller/src/retention.at",
        test_rel="packages/api/terminal-controller/tests/dsh_api_terminal_controller_core.spec.at",
        upstream_filter="@deepseek-ai/dsh-api-terminal-controller...",
        upstream_spec_rel="packages/api/terminal-controller/tests/retention.spec.ts",
        extra_upstream_specs=(
            "packages/api/terminal-controller/tests/screen.spec.ts",
            "packages/api/terminal-controller/tests/stream.spec.ts",
        ),
        tsconfig_pkg_name="@deepseek-ai/dsh-api-terminal-controller",
        tsconfig_expected_path="./packages/api/terminal-controller/src/index.ts",
        expected_vitest_count=31,
        expected_vitest_pending=0,
        expected_vitest_total_count=31,
        expected_auto_cases=4,
        auto_rt_budget=33_554_432,
        auto_pac_deps=(
            ("cosmokit", "vendor/cosmokit"),
            ("schemastery", "vendor/schemastery"),
            ("cordis", "vendor/cordis"),
            ("dsh_brand", "packages/util/brand"),
            ("dsh_error", "packages/util/error"),
            ("dsh_http_proxy", "packages/util/http-proxy"),
            ("dsh_timeout", "packages/util/timeout"),
            ("util_values", "packages/util/values"),
            ("dsh_lazy_require", "packages/util/lazy-require"),
            ("util_crypto", "packages/util/crypto"),
            ("dsh_typert_protocol", "packages/typert/protocol"),
            ("dsh_subprocess", "packages/subprocess/subprocess"),
            ("dsh_api_gateway", "packages/api/gateway"),
            ("dsh_client_store", "packages/client/store"),
            ("dsh_api_terminal_controller", "packages/api/terminal-controller"),
        ),
        forbidden_tokens=("use.rs", "extern \"C\"", "prop_own_value"),
        driver_kind="probe",
        probe_rel="tools/dsh/probes/dsh-api-terminal-controller-core.ts",
        type_probe_rel="tools/dsh/probes/dsh-api-terminal-controller-core-types.ts",
        pnpm_filters=(
            "@deepseek-ai/cosmokit...",
            "@deepseek-ai/schemastery...",
            "@deepseek-ai/cordis...",
            "@deepseek-ai/dsh-deque...",
            "@deepseek-ai/dsh-typert-protocol...",
            "@deepseek-ai/dsh-subprocess...",
            "@deepseek-ai/dsh-api-terminal-controller...",
        ),
        ts_use_rc_loader=True,
        ts_typeprobe_relaxed_any=True,
        ts_typeprobe_cordis_dts=True,
        ts_typeprobe_node_types=True,
        ts_typeprobe_exact_optional=False,
        ts_node_flags=("--experimental-transform-types",),
        expected_case_steps=(
            ("case_1_screen_render_cursor_and_paging", (1, 2)),
            ("case_2_shells_profile_find_and_discover", (1, 2)),
            ("case_3_stream_follower_buffer_drain_and_abort", (1, 2)),
            ("case_4_retention_holds_idle_retry_and_dispose", (1, 2)),
        ),
    ),
    "215": PlanSpec(
        plan_id="215",
        lock_key="215",
        map_rel="upstream/maps/packages/api/terminal-controller/src/index.toml",
        target_module="index",
        target_rel="packages/api/terminal-controller/src/index.at",
        test_rel="packages/api/terminal-controller/tests/dsh_api_terminal_controller_host.spec.at",
        upstream_filter="@deepseek-ai/dsh-api-terminal-controller...",
        upstream_spec_rel="packages/api/terminal-controller/tests/terminal.spec.ts",
        extra_upstream_specs=(
            "packages/api/terminal-controller/tests/controller.spec.ts",
        ),
        tsconfig_pkg_name="@deepseek-ai/dsh-api-terminal-controller",
        tsconfig_expected_path="./packages/api/terminal-controller/src/index.ts",
        expected_vitest_count=117,
        expected_vitest_pending=2,
        expected_vitest_total_count=119,
        expected_auto_cases=4,
        auto_rt_budget=33_554_432,
        auto_pac_deps=(
            ("cosmokit", "vendor/cosmokit"),
            ("schemastery", "vendor/schemastery"),
            ("cordis", "vendor/cordis"),
            ("dsh_brand", "packages/util/brand"),
            ("dsh_error", "packages/util/error"),
            ("dsh_http_proxy", "packages/util/http-proxy"),
            ("dsh_timeout", "packages/util/timeout"),
            ("util_values", "packages/util/values"),
            ("dsh_lazy_require", "packages/util/lazy-require"),
            ("util_crypto", "packages/util/crypto"),
            ("dsh_typert_protocol", "packages/typert/protocol"),
            ("dsh_subprocess", "packages/subprocess/subprocess"),
            ("dsh_api_gateway", "packages/api/gateway"),
            ("dsh_client_store", "packages/client/store"),
            ("dsh_api_terminal_controller", "packages/api/terminal-controller"),
        ),
        forbidden_tokens=("use.rs", "extern \"C\"", "prop_own_value"),
        driver_kind="probe",
        probe_rel="tools/dsh/probes/dsh-api-terminal-controller-host.ts",
        type_probe_rel="tools/dsh/probes/dsh-api-terminal-controller-host-types.ts",
        pnpm_filters=(
            "@deepseek-ai/cosmokit...",
            "@deepseek-ai/schemastery...",
            "@deepseek-ai/cordis...",
            "@deepseek-ai/dsh-deque...",
            "@deepseek-ai/dsh-typert-protocol...",
            "@deepseek-ai/dsh-agent...",
            "@deepseek-ai/dsh-session...",
            "@deepseek-ai/dsh-sandbox...",
            "@deepseek-ai/dsh-sandbox-policy...",
            "@deepseek-ai/dsh-subprocess...",
            "@deepseek-ai/dsh-subprocess-local...",
            "@deepseek-ai/dsh-working-directory...",
            "@deepseek-ai/dsh-remote-mock...",
            "@deepseek-ai/dsh-api-terminal-controller...",
        ),
        ts_use_rc_loader=True,
        ts_typeprobe_relaxed_any=True,
        ts_typeprobe_cordis_dts=True,
        ts_typeprobe_node_types=True,
        ts_typeprobe_exact_optional=False,
        ts_node_flags=("--experimental-transform-types",),
        expected_case_steps=(
            ("case_1_terminal_utf8_attach_and_control", (1, 2)),
            ("case_2_terminal_screen_mark_exit_and_close", (1, 2)),
            ("case_3_controller_create_rename_watch_and_limits", (1, 2)),
            ("case_4_controller_agent_open_confine_and_dispose", (1, 2)),
        ),
    ),
    "216": PlanSpec(
        plan_id="216",
        lock_key="216",
        map_rel="upstream/maps/packages/api/terminal-controller/src/client/index.toml",
        target_module="client.index",
        target_rel="packages/api/terminal-controller/src/client/index.at",
        test_rel="packages/api/terminal-controller/tests/dsh_api_terminal_controller_client.spec.at",
        upstream_filter="@deepseek-ai/dsh-api-terminal-controller...",
        upstream_spec_rel="packages/api/terminal-controller/tests/bindings.client.spec.ts",
        extra_upstream_specs=(
            "packages/api/terminal-controller/tests/inventory.client.spec.ts",
            "packages/api/terminal-controller/tests/model.client.spec.ts",
            "packages/api/terminal-controller/tests/recovery.client.spec.ts",
            "packages/api/terminal-controller/tests/retention.client.spec.ts",
            "packages/api/terminal-controller/tests/roster.client.spec.ts",
        ),
        tsconfig_pkg_name="@deepseek-ai/dsh-api-terminal-controller",
        tsconfig_expected_path="./packages/api/terminal-controller/src/index.ts",
        expected_vitest_count=116,
        expected_vitest_pending=0,
        expected_vitest_total_count=116,
        expected_auto_cases=4,
        auto_rt_budget=33_554_432,
        auto_pac_deps=(
            ("cosmokit", "vendor/cosmokit"),
            ("schemastery", "vendor/schemastery"),
            ("cordis", "vendor/cordis"),
            ("dsh_brand", "packages/util/brand"),
            ("dsh_error", "packages/util/error"),
            ("dsh_http_proxy", "packages/util/http-proxy"),
            ("dsh_timeout", "packages/util/timeout"),
            ("util_values", "packages/util/values"),
            ("dsh_lazy_require", "packages/util/lazy-require"),
            ("util_crypto", "packages/util/crypto"),
            ("dsh_typert_protocol", "packages/typert/protocol"),
            ("dsh_subprocess", "packages/subprocess/subprocess"),
            ("dsh_api_gateway", "packages/api/gateway"),
            ("dsh_client_store", "packages/client/store"),
            ("dsh_api_terminal_controller", "packages/api/terminal-controller"),
        ),
        forbidden_tokens=("use.rs", "extern \"C\"", "prop_own_value"),
        driver_kind="probe",
        probe_rel="tools/dsh/probes/dsh-api-terminal-controller-client.ts",
        type_probe_rel="tools/dsh/probes/dsh-api-terminal-controller-client-types.ts",
        pnpm_filters=(
            "@deepseek-ai/cosmokit...",
            "@deepseek-ai/schemastery...",
            "@deepseek-ai/cordis...",
            "@deepseek-ai/dsh-deque...",
            "@deepseek-ai/dsh-typert-protocol...",
            "@deepseek-ai/dsh-client-store...",
            "@deepseek-ai/dsh-client-connection...",
            "@deepseek-ai/dsh-api-gateway...",
            "@deepseek-ai/dsh-remote-mock...",
            "@deepseek-ai/dsh-api-terminal-controller...",
        ),
        ts_use_rc_loader=True,
        ts_typeprobe_relaxed_any=True,
        ts_typeprobe_cordis_dts=True,
        ts_typeprobe_node_types=True,
        ts_typeprobe_exact_optional=False,
        ts_node_flags=("--experimental-transform-types",),
        expected_case_steps=(
            ("case_1_storage_bindings_and_close_requests", (1, 2)),
            ("case_2_inventory_and_window_hold", (1, 2)),
            ("case_3_rosters_and_terminal_view", (1, 2)),
            ("case_4_client_terminals_lifecycle", (1, 2)),
        ),
    ),
    "217": PlanSpec(
        plan_id="217",
        lock_key="217",
        map_rel="upstream/maps/packages/api/session-controller/src/history.toml",
        target_module="history",
        target_rel="packages/api/session-controller/src/history.at",
        test_rel="packages/api/session-controller/tests/dsh_api_session_controller_core.spec.at",
        upstream_filter="@deepseek-ai/dsh-api-session-controller...",
        upstream_spec_rel="packages/api/session-controller/tests/archived-session-gate.host.spec.ts",
        extra_upstream_specs=(
            "packages/api/session-controller/tests/assistant-stream.host.spec.ts",
            "packages/api/session-controller/tests/continuation.host.spec.ts",
            "packages/api/session-controller/tests/control-queue.host.spec.ts",
            "packages/api/session-controller/tests/file-references.host.spec.ts",
            "packages/api/session-controller/tests/media-references.host.spec.ts",
        ),
        tsconfig_pkg_name="@deepseek-ai/dsh-api-session-controller",
        tsconfig_expected_path="./packages/api/session-controller/src/index.ts",
        vitest_exclude_names=(
            ("reads files and symlink targets outside the default cwd without a workspace registry",)
            if sys.platform == "win32"
            else ()
        ),
        expected_vitest_count=64 if sys.platform == "win32" else 66,
        expected_vitest_pending=2 if sys.platform == "win32" else 0,
        expected_vitest_total_count=66,
        expected_auto_cases=4,
        auto_rt_budget=33_554_432,
        auto_pac_deps=(
            ("cosmokit", "vendor/cosmokit"),
            ("schemastery", "vendor/schemastery"),
            ("cordis", "vendor/cordis"),
            ("dsh_brand", "packages/util/brand"),
            ("dsh_error", "packages/util/error"),
            ("dsh_timeout", "packages/util/timeout"),
            ("util_values", "packages/util/values"),
            ("util_crypto", "packages/util/crypto"),
            ("dsh_scope", "packages/core/scope"),
            ("dsh_typert_protocol", "packages/typert/protocol"),
            ("dsh_llm", "packages/llm/llm"),
            ("dsh_credentials", "packages/credentials/credentials"),
            ("dsh_session", "packages/core/session"),
            ("dsh_fs_patch", "packages/fs/fs-patch"),
            ("dsh_sandbox", "packages/sandbox/sandbox"),
            ("dsh_fs", "packages/fs/fs"),
            ("dsh_api_session_controller", "packages/api/session-controller"),
        ),
        forbidden_tokens=("use.rs", "extern \"C\"", "prop_own_value"),
        driver_kind="probe",
        probe_rel="tools/dsh/probes/dsh-api-session-controller-core.ts",
        type_probe_rel="tools/dsh/probes/dsh-api-session-controller-core-types.ts",
        ts_typeprobe_dts_refs=(
            (
                "vendor/schemastery",
                "@deepseek-ai/schemastery",
                "vendor/schemastery/lib/types/index.d.ts",
            ),
            (
                "vendor/loader",
                "@deepseek-ai/cordis-plugin-loader",
                "vendor/loader/lib/types/index.d.ts",
            ),
            (
                "vendor/include",
                "@deepseek-ai/cordis-plugin-include",
                "vendor/include/lib/types/index.d.ts",
            ),
        ),
        pnpm_filters=(
            "@deepseek-ai/cosmokit...",
            "@deepseek-ai/schemastery...",
            "@deepseek-ai/cordis...",
            "@deepseek-ai/dsh-brand...",
            "@deepseek-ai/dsh-deque...",
            "@deepseek-ai/dsh-timeout...",
            "@deepseek-ai/dsh-typert-protocol...",
            "@deepseek-ai/dsh-llm...",
            "@deepseek-ai/dsh-credentials...",
            "@deepseek-ai/dsh-session...",
            "@deepseek-ai/dsh-session-projection...",
            "@deepseek-ai/dsh-fs...",
            "@deepseek-ai/dsh-fs-local...",
            "@deepseek-ai/dsh-api-session-controller...",
        ),
        ts_use_rc_loader=True,
        ts_typeprobe_relaxed_any=True,
        ts_typeprobe_cordis_dts=True,
        ts_typeprobe_node_types=True,
        ts_typeprobe_exact_optional=True,
        ts_node_flags=("--experimental-transform-types",),
        expected_case_steps=(
            ("case_1_gate_and_assistant_stream", (1, 2)),
            ("case_2_catalog_and_continuation", (1, 2)),
            ("case_3_control_and_file_references", (1, 2)),
            ("case_4_media_references_and_history", (1, 2)),
        ),
    ),
    # --- Foundation wave (PLAN-250+) ---
    "250": PlanSpec(
        plan_id="250",
        lock_key="250",
        map_rel="upstream/maps/packages/telemetry/otel/src/index.toml",
        target_module="index",
        target_rel="packages/telemetry/otel/src/index.at",
        test_rel="packages/telemetry/otel/tests/dsh_otel.spec.at",
        upstream_filter="@deepseek-ai/dsh-otel...",
        upstream_spec_rel="packages/telemetry/otel/tests/event-log.spec.ts",
        extra_upstream_specs=("packages/telemetry/otel/tests/session-log.spec.ts",),
        tsconfig_pkg_name="@deepseek-ai/dsh-otel",
        tsconfig_expected_path="./packages/telemetry/otel/src",
        expected_vitest_count=34,
        expected_vitest_pending=0,
        expected_vitest_total_count=34,
        vitest_extra_args=("--testTimeout=30000", "--no-file-parallelism", "--maxWorkers=1"),
        expected_auto_cases=3,
        auto_rt_budget=33_554_432,
        auto_pac_deps=(
            ("cosmokit", "vendor/cosmokit"),
            ("schemastery", "vendor/schemastery"),
            ("cordis", "vendor/cordis"),
            ("dsh_otel", "packages/telemetry/otel"),
        ),
        forbidden_tokens=("use.rs", "extern \"C\"", "prop_own_value"),
        driver_kind="probe",
        probe_rel="tools/dsh/probes/dsh-otel.ts",
        type_probe_rel="tools/dsh/probes/dsh-otel-types.ts",
        pnpm_filters=(
            "@deepseek-ai/cordis...",
            "@deepseek-ai/dsh-otel...",
        ),
        ts_use_rc_loader=True,
        ts_typeprobe_relaxed_any=True,
        ts_typeprobe_cordis_dts=True,
        ts_typeprobe_node_types=True,
        ts_typeprobe_exact_optional=False,
        ts_node_flags=("--experimental-transform-types",),
        expected_case_steps=(
            ("case_1_limits_and_transport", (1, 2)),
            ("case_2_service_and_channels", (1, 2)),
            ("case_3_session_log_guards", (1, 2)),
        ),
    ),
    "251": PlanSpec(
        plan_id="251",
        lock_key="251",
        map_rel="upstream/maps/packages/sdk/protocol/src/index.toml",
        target_module="index",
        target_rel="packages/sdk/protocol/src/index.at",
        test_rel="packages/sdk/protocol/tests/dsh_sdk_protocol.spec.at",
        upstream_filter="@deepseek-ai/dsh-sdk-protocol...",
        upstream_spec_rel="packages/sdk/protocol/tests/transport.spec.ts",
        tsconfig_pkg_name="@deepseek-ai/dsh-sdk-protocol",
        tsconfig_expected_path="./packages/sdk/protocol/src",
        expected_vitest_count=19,
        expected_vitest_pending=0,
        expected_vitest_total_count=19,
        vitest_extra_args=("--testTimeout=30000", "--no-file-parallelism", "--maxWorkers=1"),
        expected_auto_cases=3,
        auto_rt_budget=33_554_432,
        auto_pac_deps=(
            ("cosmokit", "vendor/cosmokit"),
            ("schemastery", "vendor/schemastery"),
            ("cordis", "vendor/cordis"),
            ("dsh_sdk_protocol", "packages/sdk/protocol"),
        ),
        forbidden_tokens=("use.rs", "extern \"C\"", "prop_own_value"),
        driver_kind="probe",
        probe_rel="tools/dsh/probes/dsh-sdk-protocol.ts",
        type_probe_rel="tools/dsh/probes/dsh-sdk-protocol-types.ts",
        ts_typeprobe_dts_refs=(
            (
                "vendor/schemastery",
                "@deepseek-ai/schemastery",
                "vendor/schemastery/lib/types/index.d.ts",
            ),
            (
                "vendor/loader",
                "@deepseek-ai/cordis-plugin-loader",
                "vendor/loader/lib/types/index.d.ts",
            ),
            (
                "vendor/include",
                "@deepseek-ai/cordis-plugin-include",
                "vendor/include/lib/types/index.d.ts",
            ),
        ),
        pnpm_filters=(
            "@deepseek-ai/schemastery...",
            "@deepseek-ai/cordis...",
            "@deepseek-ai/dsh-sdk-protocol...",
        ),
        ts_use_rc_loader=True,
        ts_typeprobe_relaxed_any=True,
        ts_typeprobe_cordis_dts=True,
        ts_typeprobe_node_types=True,
        ts_typeprobe_exact_optional=True,
        ts_node_flags=("--experimental-transform-types",),
        expected_case_steps=(
            ("case_1_rpc_and_notify", (1, 2)),
            ("case_2_errors_and_codes", (1, 2)),
            ("case_3_abort_utf8_close", (1, 2)),
        ),
    ),
    "252": PlanSpec(
        plan_id="252",
        lock_key="252",
        map_rel="upstream/maps/packages/mcp/mcp-client/src/diagnostic.toml",
        target_module="diagnostic",
        target_rel="packages/mcp/mcp-client/src/diagnostic.at",
        test_rel="packages/mcp/mcp-client/tests/dsh_mcp_client_core.spec.at",
        upstream_filter="@deepseek-ai/dsh-mcp-client...",
        upstream_spec_rel="packages/mcp/mcp-client/tests/diagnostic.spec.ts",
        extra_upstream_specs=(
            "packages/mcp/mcp-client/tests/credentials.spec.ts",
            "packages/mcp/mcp-client/tests/server-context.spec.ts",
            "packages/mcp/mcp-client/tests/status.spec.ts",
            "packages/mcp/mcp-client/tests/generation.spec.ts",
        ),
        tsconfig_pkg_name="@deepseek-ai/dsh-mcp-client",
        tsconfig_expected_path="./packages/mcp/mcp-client/src",
        expected_vitest_count=44,
        expected_vitest_pending=0,
        expected_vitest_total_count=44,
        vitest_extra_args=("--testTimeout=30000", "--no-file-parallelism", "--maxWorkers=1"),
        expected_auto_cases=3,
        auto_rt_budget=33_554_432,
        auto_pac_deps=(
            ("cosmokit", "vendor/cosmokit"),
            ("schemastery", "vendor/schemastery"),
            ("cordis", "vendor/cordis"),
            ("dsh_error", "packages/util/error"),
            ("dsh_http_proxy", "packages/util/http-proxy"),
            ("dsh_subprocess", "packages/subprocess/subprocess"),
            ("dsh_timeout", "packages/util/timeout"),
            ("dsh_mcp_client", "packages/mcp/mcp-client"),
        ),
        forbidden_tokens=("use.rs", "extern \"C\"", "prop_own_value"),
        driver_kind="probe",
        probe_rel="tools/dsh/probes/dsh-mcp-client-core.ts",
        type_probe_rel="tools/dsh/probes/dsh-mcp-client-core-types.ts",
        ts_typeprobe_dts_refs=(
            (
                "vendor/schemastery",
                "@deepseek-ai/schemastery",
                "vendor/schemastery/lib/types/index.d.ts",
            ),
            (
                "vendor/loader",
                "@deepseek-ai/cordis-plugin-loader",
                "vendor/loader/lib/types/index.d.ts",
            ),
            (
                "vendor/include",
                "@deepseek-ai/cordis-plugin-include",
                "vendor/include/lib/types/index.d.ts",
            ),
        ),
        pnpm_filters=(
            "@deepseek-ai/schemastery...",
            "@deepseek-ai/cordis...",
            "@deepseek-ai/dsh-subprocess...",
            "@deepseek-ai/dsh-timeout...",
            "@deepseek-ai/dsh-mcp-client...",
        ),
        ts_use_rc_loader=True,
        ts_typeprobe_relaxed_any=True,
        ts_typeprobe_cordis_dts=True,
        ts_typeprobe_node_types=True,
        ts_typeprobe_exact_optional=True,
        ts_node_flags=("--experimental-transform-types",),
        expected_case_steps=(
            ("case_1_diagnostics", (1, 2)),
            ("case_2_templates", (1, 2)),
            ("case_3_status_cell", (1, 2)),
        ),
    ),
    "253": PlanSpec(
        plan_id="253",
        lock_key="253",
        map_rel="upstream/maps/packages/mcp/mcp-client/src/index.toml",
        target_module="index",
        target_rel="packages/mcp/mcp-client/src/index.at",
        test_rel="packages/mcp/mcp-client/tests/dsh_mcp_client.spec.at",
        upstream_filter="@deepseek-ai/dsh-mcp-client...",
        upstream_spec_rel="packages/mcp/mcp-client/tests/tool-definition.spec.ts",
        extra_upstream_specs=(
            "packages/mcp/mcp-client/tests/probe.spec.ts",
            "packages/mcp/mcp-client/tests/apply.spec.ts",
            "packages/mcp/mcp-client/tests/mcp-client.spec.ts",
        ),
        tsconfig_pkg_name="@deepseek-ai/dsh-mcp-client",
        tsconfig_expected_path="./packages/mcp/mcp-client/src",
        expected_vitest_count=100,
        expected_vitest_pending=0,
        expected_vitest_total_count=100,
        vitest_extra_args=("--testTimeout=30000", "--no-file-parallelism", "--maxWorkers=1"),
        expected_auto_cases=3,
        auto_rt_budget=33_554_432,
        auto_pac_deps=(
            ("cosmokit", "vendor/cosmokit"),
            ("schemastery", "vendor/schemastery"),
            ("cordis", "vendor/cordis"),
            ("dsh_brand", "packages/util/brand"),
            ("dsh_error", "packages/util/error"),
            ("util_values", "packages/util/values"),
            ("util_crypto", "packages/util/crypto"),
            ("dsh_timeout", "packages/util/timeout"),
            ("dsh_http_proxy", "packages/util/http-proxy"),
            ("dsh_typert_protocol", "packages/typert/protocol"),
            ("dsh_llm", "packages/llm/llm"),
            ("dsh_scope", "packages/core/scope"),
            ("dsh_subprocess", "packages/subprocess/subprocess"),
            ("dsh_attachment", "packages/attachment/attachment"),
            ("dsh_tools", "packages/core/tools"),
            ("dsh_mcp_client", "packages/mcp/mcp-client"),
        ),
        forbidden_tokens=("use.rs", "extern \"C\"", "prop_own_value"),
        driver_kind="probe",
        probe_rel="tools/dsh/probes/dsh-mcp-client.ts",
        type_probe_rel="tools/dsh/probes/dsh-mcp-client-types.ts",
        ts_typeprobe_dts_refs=(
            (
                "vendor/schemastery",
                "@deepseek-ai/schemastery",
                "vendor/schemastery/lib/types/index.d.ts",
            ),
            (
                "vendor/loader",
                "@deepseek-ai/cordis-plugin-loader",
                "vendor/loader/lib/types/index.d.ts",
            ),
            (
                "vendor/include",
                "@deepseek-ai/cordis-plugin-include",
                "vendor/include/lib/types/index.d.ts",
            ),
        ),
        pnpm_filters=(
            "@deepseek-ai/schemastery...",
            "@deepseek-ai/cordis...",
            "@deepseek-ai/dsh-brand...",
            "@deepseek-ai/dsh-timeout...",
            "@deepseek-ai/dsh-typert-protocol...",
            "@deepseek-ai/dsh-llm...",
            "@deepseek-ai/dsh-scope...",
            "@deepseek-ai/dsh-subprocess...",
            "@deepseek-ai/dsh-attachment...",
            "@deepseek-ai/dsh-tools...",
            "@deepseek-ai/dsh-mcp-client...",
        ),
        ts_use_rc_loader=True,
        ts_typeprobe_relaxed_any=True,
        ts_typeprobe_cordis_dts=True,
        ts_typeprobe_node_types=True,
        ts_typeprobe_exact_optional=True,
        ts_node_flags=("--experimental-transform-types",),
        expected_case_steps=(
            ("case_1_public_tool_name", (1, 2)),
            ("case_2_reconnect_policy", (1, 2)),
            ("case_3_probe_options", (1, 2)),
        ),
    ),
    "254": PlanSpec(
        plan_id="254",
        lock_key="254",
        map_rel="upstream/maps/packages/mcp/mcp-manager/src/index.toml",
        target_module="index",
        target_rel="packages/mcp/mcp-manager/src/index.at",
        test_rel="packages/mcp/mcp-manager/tests/dsh_mcp_manager.spec.at",
        upstream_filter="@deepseek-ai/dsh-mcp-manager...",
        upstream_spec_rel="packages/mcp/mcp-manager/tests/composition.spec.ts",
        extra_upstream_specs=("packages/mcp/mcp-manager/tests/manager.spec.ts",),
        tsconfig_pkg_name="@deepseek-ai/dsh-mcp-manager",
        tsconfig_expected_path="./packages/mcp/mcp-manager/src",
        expected_vitest_count=66,
        expected_vitest_pending=0,
        expected_vitest_total_count=66,
        vitest_extra_args=("--testTimeout=30000", "--no-file-parallelism", "--maxWorkers=1"),
        expected_auto_cases=3,
        auto_rt_budget=33_554_432,
        auto_pac_deps=(
            ("cosmokit", "vendor/cosmokit"),
            ("schemastery", "vendor/schemastery"),
            ("cordis", "vendor/cordis"),
            ("dsh_brand", "packages/util/brand"),
            ("dsh_error", "packages/util/error"),
            ("util_values", "packages/util/values"),
            ("util_crypto", "packages/util/crypto"),
            ("dsh_timeout", "packages/util/timeout"),
            ("dsh_http_proxy", "packages/util/http-proxy"),
            ("dsh_typert_protocol", "packages/typert/protocol"),
            ("dsh_llm", "packages/llm/llm"),
            ("dsh_scope", "packages/core/scope"),
            ("dsh_subprocess", "packages/subprocess/subprocess"),
            ("dsh_attachment", "packages/attachment/attachment"),
            ("dsh_tools", "packages/core/tools"),
            ("dsh_mcp_client", "packages/mcp/mcp-client"),
            ("dsh_mcp_manager", "packages/mcp/mcp-manager"),
        ),
        forbidden_tokens=("use.rs", "extern \"C\"", "prop_own_value"),
        driver_kind="probe",
        probe_rel="tools/dsh/probes/dsh-mcp-manager.ts",
        type_probe_rel="tools/dsh/probes/dsh-mcp-manager-types.ts",
        ts_typeprobe_dts_refs=(
            (
                "vendor/schemastery",
                "@deepseek-ai/schemastery",
                "vendor/schemastery/lib/types/index.d.ts",
            ),
            (
                "vendor/loader",
                "@deepseek-ai/cordis-plugin-loader",
                "vendor/loader/lib/types/index.d.ts",
            ),
            (
                "vendor/include",
                "@deepseek-ai/cordis-plugin-include",
                "vendor/include/lib/types/index.d.ts",
            ),
        ),
        pnpm_filters=(
            "@deepseek-ai/schemastery...",
            "@deepseek-ai/cordis...",
            "@deepseek-ai/dsh-brand...",
            "@deepseek-ai/dsh-timeout...",
            "@deepseek-ai/dsh-typert-protocol...",
            "@deepseek-ai/dsh-llm...",
            "@deepseek-ai/dsh-scope...",
            "@deepseek-ai/dsh-subprocess...",
            "@deepseek-ai/dsh-attachment...",
            "@deepseek-ai/dsh-tools...",
            "@deepseek-ai/dsh-mcp-client...",
            "@deepseek-ai/dsh-mcp-manager...",
        ),
        ts_use_rc_loader=True,
        ts_typeprobe_relaxed_any=True,
        ts_typeprobe_cordis_dts=True,
        ts_typeprobe_node_types=True,
        ts_typeprobe_exact_optional=True,
        ts_node_flags=("--experimental-transform-types",),
        expected_case_steps=(
            ("case_1_validation", (1, 2)),
            ("case_2_list_and_register", (1, 2)),
            ("case_3_restart_and_probe", (1, 2)),
        ),
    ),
    "218": PlanSpec(
        plan_id="218",
        lock_key="218",
        map_rel="upstream/maps/packages/api/session-controller/src/web/controller.toml",
        target_module="web.controller",
        target_rel="packages/api/session-controller/src/web/controller.at",
        test_rel="packages/api/session-controller/tests/dsh_api_session_controller_subcontrollers.spec.at",
        upstream_filter="@deepseek-ai/dsh-api-session-controller...",
        upstream_spec_rel="packages/api/session-controller/tests/listeners.host.spec.ts",
        extra_upstream_specs=(
            "packages/api/session-controller/tests/history-controller.host.spec.ts",
            "packages/api/session-controller/tests/state-controller.host.spec.ts",
        ),
        tsconfig_pkg_name="@deepseek-ai/dsh-api-session-controller",
        tsconfig_expected_path="./packages/api/session-controller/src/index.ts",
        expected_vitest_count=66,
        expected_vitest_pending=0,
        expected_vitest_total_count=66,
        expected_auto_cases=4,
        auto_rt_budget=33_554_432,
        auto_pac_deps=(
            ("cosmokit", "vendor/cosmokit"),
            ("schemastery", "vendor/schemastery"),
            ("cordis", "vendor/cordis"),
            ("dsh_brand", "packages/util/brand"),
            ("dsh_error", "packages/util/error"),
            ("dsh_timeout", "packages/util/timeout"),
            ("util_values", "packages/util/values"),
            ("util_crypto", "packages/util/crypto"),
            ("dsh_scope", "packages/core/scope"),
            ("dsh_typert_protocol", "packages/typert/protocol"),
            ("dsh_llm", "packages/llm/llm"),
            ("dsh_credentials", "packages/credentials/credentials"),
            ("dsh_session", "packages/core/session"),
            ("dsh_fs_patch", "packages/fs/fs-patch"),
            ("dsh_sandbox", "packages/sandbox/sandbox"),
            ("dsh_fs", "packages/fs/fs"),
            ("dsh_api_session_controller", "packages/api/session-controller"),
        ),
        forbidden_tokens=("use.rs", "extern \"C\"", "prop_own_value"),
        driver_kind="probe",
        probe_rel="tools/dsh/probes/dsh-api-session-controller-subcontrollers.ts",
        type_probe_rel="tools/dsh/probes/dsh-api-session-controller-subcontrollers-types.ts",
        ts_typeprobe_dts_refs=(
            (
                "vendor/schemastery",
                "@deepseek-ai/schemastery",
                "vendor/schemastery/lib/types/index.d.ts",
            ),
            (
                "vendor/loader",
                "@deepseek-ai/cordis-plugin-loader",
                "vendor/loader/lib/types/index.d.ts",
            ),
            (
                "vendor/include",
                "@deepseek-ai/cordis-plugin-include",
                "vendor/include/lib/types/index.d.ts",
            ),
        ),
        pnpm_filters=(
            "@deepseek-ai/cosmokit...",
            "@deepseek-ai/schemastery...",
            "@deepseek-ai/cordis...",
            "@deepseek-ai/dsh-brand...",
            "@deepseek-ai/dsh-deque...",
            "@deepseek-ai/dsh-timeout...",
            "@deepseek-ai/dsh-typert-protocol...",
            "@deepseek-ai/dsh-llm...",
            "@deepseek-ai/dsh-credentials...",
            "@deepseek-ai/dsh-session...",
            "@deepseek-ai/dsh-session-projection...",
            "@deepseek-ai/dsh-session-query...",
            "@deepseek-ai/dsh-agent-loop-testkit...",
            "@deepseek-ai/dsh-fs...",
            "@deepseek-ai/dsh-fs-local...",
            "@deepseek-ai/dsh-api-session-controller...",
        ),
        ts_use_rc_loader=True,
        ts_typeprobe_relaxed_any=True,
        ts_typeprobe_cordis_dts=True,
        ts_typeprobe_node_types=True,
        ts_typeprobe_exact_optional=True,
        ts_node_flags=("--experimental-transform-types",),
        expected_case_steps=(
            ("case_1_listener_buffer_and_event_listener", (1, 2)),
            ("case_2_assistant_streams_and_history_controller", (1, 2)),
            ("case_3_state_listener_and_state_controller", (1, 2)),
            ("case_4_web_controller_follow", (1, 2)),
        ),
    ),
    "255": PlanSpec(
        plan_id="255",
        lock_key="255",
        map_rel="upstream/maps/packages/context/agent-instructions/src/index.toml",
        target_module="index",
        target_rel="packages/context/agent-instructions/src/index.at",
        test_rel="packages/context/agent-instructions/tests/dsh_agent_instructions.spec.at",
        upstream_filter="@deepseek-ai/dsh-agent-instructions...",
        upstream_spec_rel="packages/context/agent-instructions/tests/agent-instructions.spec.ts",
        tsconfig_pkg_name="@deepseek-ai/dsh-agent-instructions",
        tsconfig_expected_path="./packages/context/agent-instructions/src",
        vitest_exclude_names=(
            (
                "follows a symlinked instruction file to its target content",
                "follows a symlinked instruction file through ctx.fs to its target content",
                "removes a previously loaded instruction file once it resolves to a directory through a symlink",
            )
            if sys.platform == "win32"
            else ()
        ),
        expected_vitest_count=202 if sys.platform == "win32" else 206,
        expected_vitest_pending=4 if sys.platform == "win32" else 0,
        expected_vitest_total_count=206,
        vitest_extra_args=("--testTimeout=60000", "--no-file-parallelism", "--maxWorkers=1"),
        expected_auto_cases=3,
        auto_rt_budget=33_554_432,
        auto_pac_deps=(
            ("cosmokit", "vendor/cosmokit"),
            ("schemastery", "vendor/schemastery"),
            ("cordis", "vendor/cordis"),
            ("dsh_brand", "packages/util/brand"),
            ("dsh_error", "packages/util/error"),
            ("util_values", "packages/util/values"),
            ("util_crypto", "packages/util/crypto"),
            ("dsh_timeout", "packages/util/timeout"),
            ("dsh_http_proxy", "packages/util/http-proxy"),
            ("dsh_typert_protocol", "packages/typert/protocol"),
            ("home_paths", "packages/util/home-paths"),
            ("dsh_llm", "packages/llm/llm"),
            ("dsh_agent_instructions", "packages/context/agent-instructions"),
        ),
        forbidden_tokens=("use.rs", "extern \"C\"", "prop_own_value"),
        driver_kind="probe",
        probe_rel="tools/dsh/probes/dsh-agent-instructions.ts",
        type_probe_rel="tools/dsh/probes/dsh-agent-instructions-types.ts",
        ts_typeprobe_dts_refs=(
            (
                "vendor/schemastery",
                "@deepseek-ai/schemastery",
                "vendor/schemastery/lib/types/index.d.ts",
            ),
            (
                "vendor/loader",
                "@deepseek-ai/cordis-plugin-loader",
                "vendor/loader/lib/types/index.d.ts",
            ),
            (
                "vendor/include",
                "@deepseek-ai/cordis-plugin-include",
                "vendor/include/lib/types/index.d.ts",
            ),
        ),
        pnpm_filters=(
            "@deepseek-ai/schemastery...",
            "@deepseek-ai/cordis...",
            "@deepseek-ai/dsh-home-paths...",
            "@deepseek-ai/dsh-util-values...",
            "@deepseek-ai/dsh-llm...",
            "@deepseek-ai/dsh-agent...",
            "@deepseek-ai/dsh-fs...",
            "@deepseek-ai/dsh-session...",
            "@deepseek-ai/dsh-tools...",
            "@deepseek-ai/dsh-working-directory...",
            "@deepseek-ai/dsh-agent-instructions...",
        ),
        ts_use_rc_loader=True,
        ts_typeprobe_relaxed_any=True,
        ts_typeprobe_cordis_dts=True,
        ts_typeprobe_node_types=True,
        ts_typeprobe_exact_optional=True,
        ts_node_flags=("--experimental-transform-types",),
        expected_case_steps=(
            ("case_1_digest_and_config", (1, 2)),
            ("case_2_scopes_and_dedup", (1, 2)),
            ("case_3_render_and_state", (1, 2)),
        ),
    ),
    "256": PlanSpec(
        plan_id="256",
        lock_key="256",
        map_rel="upstream/maps/packages/subprocess/subprocess-local/src/linux-scope-selector.toml",
        target_module="linux_scope_selector",
        target_rel="packages/subprocess/subprocess-local/src/linux_scope_selector.at",
        test_rel="packages/subprocess/subprocess-local/tests/dsh_subprocess_local_s1.spec.at",
        upstream_filter="@deepseek-ai/dsh-subprocess-local...",
        upstream_spec_rel="packages/subprocess/subprocess-local/tests/linux-scope-selector.spec.ts",
        extra_upstream_specs=(
            "packages/subprocess/subprocess-local/tests/shell-activity.spec.ts",
            "packages/subprocess/subprocess-local/tests/shell-activity-files.spec.ts",
            "packages/subprocess/subprocess-local/tests/terminal.spec.ts",
            "packages/subprocess/subprocess-local/tests/windows-inspector.spec.ts",
            "packages/subprocess/subprocess-local/tests/linux-execve.spec.ts",
        ),
        tsconfig_pkg_name="@deepseek-ai/dsh-subprocess-local",
        tsconfig_expected_path="./packages/subprocess/subprocess-local/src",
        expected_vitest_count=30 if sys.platform == "win32" else 45,
        expected_vitest_pending=15 if sys.platform == "win32" else 0,
        expected_vitest_total_count=45,
        vitest_extra_args=("--testTimeout=60000", "--no-file-parallelism", "--maxWorkers=1"),
        expected_auto_cases=3,
        auto_rt_budget=33_554_432,
        auto_pac_deps=(
            ("cosmokit", "vendor/cosmokit"),
            ("schemastery", "vendor/schemastery"),
            ("cordis", "vendor/cordis"),
            ("dsh_brand", "packages/util/brand"),
            ("dsh_error", "packages/util/error"),
            ("util_values", "packages/util/values"),
            ("util_crypto", "packages/util/crypto"),
            ("dsh_timeout", "packages/util/timeout"),
            ("dsh_http_proxy", "packages/util/http-proxy"),
            ("dsh_lazy_require", "packages/util/lazy-require"),
            ("dsh_subprocess", "packages/subprocess/subprocess"),
            ("dsh_subprocess_local", "packages/subprocess/subprocess-local"),
        ),
        forbidden_tokens=("use.rs", "extern \"C\"", "prop_own_value"),
        driver_kind="probe",
        probe_rel="tools/dsh/probes/dsh-subprocess-local-s1.ts",
        type_probe_rel="tools/dsh/probes/dsh-subprocess-local-s1-types.ts",
        ts_typeprobe_dts_refs=(
            (
                "vendor/schemastery",
                "@deepseek-ai/schemastery",
                "vendor/schemastery/lib/types/index.d.ts",
            ),
            (
                "vendor/loader",
                "@deepseek-ai/cordis-plugin-loader",
                "vendor/loader/lib/types/index.d.ts",
            ),
            (
                "vendor/include",
                "@deepseek-ai/cordis-plugin-include",
                "vendor/include/lib/types/index.d.ts",
            ),
        ),
        pnpm_filters=(
            "@deepseek-ai/schemastery...",
            "@deepseek-ai/cordis...",
            "@deepseek-ai/dsh-timeout...",
            "@deepseek-ai/dsh-lazy-require...",
            "@deepseek-ai/dsh-win32-process...",
            "@deepseek-ai/dsh-subprocess...",
            "@deepseek-ai/dsh-subprocess-local...",
        ),
        ts_use_rc_loader=True,
        ts_typeprobe_relaxed_any=True,
        ts_typeprobe_cordis_dts=True,
        ts_typeprobe_node_types=True,
        ts_typeprobe_exact_optional=True,
        ts_node_flags=("--experimental-transform-types",),
        expected_case_steps=(
            ("case_1_scope_selector", (1, 2)),
            ("case_2_control_and_protocol", (1, 2)),
            ("case_3_output_and_win_inspector", (1, 2)),
        ),
    ),
    "257": PlanSpec(
        plan_id="257",
        lock_key="257",
        map_rel="upstream/maps/packages/subprocess/subprocess-local/src/index.toml",
        target_module="index",
        target_rel="packages/subprocess/subprocess-local/src/index.at",
        test_rel="packages/subprocess/subprocess-local/tests/dsh_subprocess_local.spec.at",
        upstream_filter="@deepseek-ai/dsh-subprocess-local...",
        upstream_spec_rel="packages/subprocess/subprocess-local/tests/local.spec.ts",
        extra_upstream_specs=(
            "packages/subprocess/subprocess-local/tests/control.spec.ts",
            "packages/subprocess/subprocess-local/tests/native-windows.spec.ts",
            "packages/subprocess/subprocess-local/tests/process-exit.spec.ts",
            "packages/subprocess/subprocess-local/tests/process-inspector.spec.ts",
            "packages/subprocess/subprocess-local/tests/spawn-runner.spec.ts",
            "packages/subprocess/subprocess-local/tests/spawn.spec.ts",
            "packages/subprocess/subprocess-local/tests/windows-job.spec.ts",
            "packages/subprocess/subprocess-local/tests/linux-scope.spec.ts",
            "packages/subprocess/subprocess-local/tests/native-containment.spec.ts",
        ),
        tsconfig_pkg_name="@deepseek-ai/dsh-subprocess-local",
        tsconfig_expected_path="./packages/subprocess/subprocess-local/src",
        vitest_exclude_names=(
            (
                "contains cleanup failures and removes a substituted symlink only",
                "resolves Windows executables with target-cwd and PATH search semantics",
            )
            if sys.platform == "win32"
            else ()
        ),
        expected_vitest_count=156 if sys.platform == "win32" else 166,
        expected_vitest_pending=10 if sys.platform == "win32" else 0,
        expected_vitest_total_count=166,
        vitest_extra_args=("--testTimeout=60000", "--no-file-parallelism", "--maxWorkers=1"),
        expected_auto_cases=3,
        auto_rt_budget=33_554_432,
        auto_pac_deps=(
            ("cosmokit", "vendor/cosmokit"),
            ("schemastery", "vendor/schemastery"),
            ("cordis", "vendor/cordis"),
            ("dsh_brand", "packages/util/brand"),
            ("dsh_error", "packages/util/error"),
            ("util_values", "packages/util/values"),
            ("util_crypto", "packages/util/crypto"),
            ("dsh_timeout", "packages/util/timeout"),
            ("dsh_http_proxy", "packages/util/http-proxy"),
            ("dsh_lazy_require", "packages/util/lazy-require"),
            ("dsh_subprocess", "packages/subprocess/subprocess"),
            ("dsh_subprocess_local", "packages/subprocess/subprocess-local"),
        ),
        forbidden_tokens=("use.rs", "extern \"C\"", "prop_own_value"),
        driver_kind="probe",
        probe_rel="tools/dsh/probes/dsh-subprocess-local.ts",
        type_probe_rel="tools/dsh/probes/dsh-subprocess-local-types.ts",
        ts_typeprobe_dts_refs=(
            (
                "vendor/schemastery",
                "@deepseek-ai/schemastery",
                "vendor/schemastery/lib/types/index.d.ts",
            ),
            (
                "vendor/loader",
                "@deepseek-ai/cordis-plugin-loader",
                "vendor/loader/lib/types/index.d.ts",
            ),
            (
                "vendor/include",
                "@deepseek-ai/cordis-plugin-include",
                "vendor/include/lib/types/index.d.ts",
            ),
        ),
        pnpm_filters=(
            "@deepseek-ai/schemastery...",
            "@deepseek-ai/cordis...",
            "@deepseek-ai/dsh-timeout...",
            "@deepseek-ai/dsh-lazy-require...",
            "@deepseek-ai/dsh-win32-process...",
            "@deepseek-ai/dsh-subprocess...",
            "@deepseek-ai/dsh-subprocess-local...",
        ),
        ts_use_rc_loader=True,
        ts_typeprobe_relaxed_any=True,
        ts_typeprobe_cordis_dts=True,
        ts_typeprobe_node_types=True,
        ts_typeprobe_exact_optional=True,
        ts_node_flags=("--experimental-transform-types",),
        expected_case_steps=(
            ("case_1_proc_inspector", (1, 2)),
            ("case_2_spawn_validation", (1, 2)),
            ("case_3_runner_launch", (1, 2)),
        ),
    ),
    "258": PlanSpec(
        plan_id="258",
        lock_key="258",
        map_rel="upstream/maps/packages/typert/loader/src/index.toml",
        target_module="index",
        target_rel="packages/typert/loader/src/index.at",
        test_rel="packages/typert/loader/tests/dsh_typert_loader.spec.at",
        upstream_filter="@deepseek-ai/dsh-typert-loader...",
        upstream_spec_rel="packages/typert/loader/tests/loader.spec.ts",
        extra_upstream_specs=("packages/typert/loader/tests/lazy-info.spec.ts",),
        tsconfig_pkg_name="@deepseek-ai/dsh-typert-loader",
        tsconfig_expected_path="./packages/typert/loader/src/index.ts",
        expected_vitest_count=19,
        expected_vitest_pending=0,
        expected_vitest_total_count=19,
        vitest_extra_args=("--testTimeout=60000", "--no-file-parallelism", "--maxWorkers=1"),
        expected_auto_cases=3,
        auto_rt_budget=33_554_432,
        auto_pac_deps=(
            ("cosmokit", "vendor/cosmokit"),
            ("schemastery", "vendor/schemastery"),
            ("cordis", "vendor/cordis"),
            ("dsh_brand", "packages/util/brand"),
            ("dsh_typert_protocol", "packages/typert/protocol"),
            ("dsh_typert_registry", "packages/typert/registry"),
            ("dsh_typert_loader", "packages/typert/loader"),
        ),
        forbidden_tokens=("use.rs", "extern \"C\"", "prop_own_value"),
        driver_kind="probe",
        probe_rel="tools/dsh/probes/dsh-typert-loader.ts",
        type_probe_rel="tools/dsh/probes/dsh-typert-loader-types.ts",
        ts_typeprobe_dts_refs=(
            (
                "vendor/schemastery",
                "@deepseek-ai/schemastery",
                "vendor/schemastery/lib/types/index.d.ts",
            ),
            (
                "vendor/loader",
                "@deepseek-ai/cordis-plugin-loader",
                "vendor/loader/lib/types/index.d.ts",
            ),
            (
                "vendor/include",
                "@deepseek-ai/cordis-plugin-include",
                "vendor/include/lib/types/index.d.ts",
            ),
        ),
        pnpm_filters=(
            "@deepseek-ai/schemastery...",
            "@deepseek-ai/cordis...",
            "@deepseek-ai/cordis-plugin-loader...",
            "@deepseek-ai/dsh-app-boot...",
            "@deepseek-ai/dsh-typert-protocol...",
            "@deepseek-ai/dsh-typert-registry...",
            "@deepseek-ai/dsh-typert-loader...",
        ),
        ts_use_rc_loader=True,
        ts_typeprobe_relaxed_any=True,
        ts_typeprobe_cordis_dts=True,
        ts_typeprobe_node_types=True,
        ts_typeprobe_exact_optional=True,
        ts_node_flags=("--experimental-transform-types",),
        expected_case_steps=(
            ("case_1_manifest_validation", (1, 2)),
            ("case_2_invocation_validation", (1, 2)),
            ("case_3_exports_and_apply", (1, 2)),
        ),
    ),
    "259": PlanSpec(
        plan_id="259",
        lock_key="259",
        map_rel="upstream/maps/packages/storage/storage-sqlite/src/index.toml",
        target_module="index",
        target_rel="packages/storage/storage-sqlite/src/index.at",
        test_rel="packages/storage/storage-sqlite/tests/dsh_storage_sqlite.spec.at",
        upstream_filter="@deepseek-ai/dsh-storage-sqlite...",
        upstream_spec_rel="packages/storage/storage-sqlite/tests/sqlite-backend.spec.ts",
        tsconfig_pkg_name="@deepseek-ai/dsh-storage-sqlite",
        tsconfig_expected_path="./packages/storage/storage-sqlite/src",
        expected_vitest_count=49,
        expected_vitest_pending=0,
        expected_vitest_total_count=49,
        vitest_extra_args=("--testTimeout=90000", "--no-file-parallelism", "--maxWorkers=1"),
        expected_auto_cases=3,
        auto_rt_budget=33_554_432,
        auto_pac_deps=(
            ("cosmokit", "vendor/cosmokit"),
            ("schemastery", "vendor/schemastery"),
            ("cordis", "vendor/cordis"),
            ("dsh_storage", "packages/storage/storage"),
            ("dsh_storage_sqlite", "packages/storage/storage-sqlite"),
        ),
        forbidden_tokens=("use.rs", "extern \"C\"", "prop_own_value"),
        driver_kind="probe",
        probe_rel="tools/dsh/probes/dsh-storage-sqlite.ts",
        type_probe_rel="tools/dsh/probes/dsh-storage-sqlite-types.ts",
        ts_typeprobe_dts_refs=(
            (
                "vendor/schemastery",
                "@deepseek-ai/schemastery",
                "vendor/schemastery/lib/types/index.d.ts",
            ),
            (
                "vendor/loader",
                "@deepseek-ai/cordis-plugin-loader",
                "vendor/loader/lib/types/index.d.ts",
            ),
            (
                "vendor/include",
                "@deepseek-ai/cordis-plugin-include",
                "vendor/include/lib/types/index.d.ts",
            ),
        ),
        pnpm_filters=(
            "@deepseek-ai/schemastery...",
            "@deepseek-ai/cordis...",
            "@deepseek-ai/dsh-storage...",
            "@deepseek-ai/dsh-storage-sqlite...",
        ),
        ts_use_rc_loader=True,
        ts_typeprobe_relaxed_any=True,
        ts_typeprobe_cordis_dts=True,
        ts_typeprobe_node_types=True,
        ts_typeprobe_exact_optional=True,
        ts_node_flags=("--experimental-transform-types",),
        expected_case_steps=(
            ("case_1_constants_and_crud", (1, 2)),
            ("case_2_guards_and_errors", (1, 2)),
            ("case_3_rollback_and_malformed", (1, 2)),
        ),
    ),
    "219": PlanSpec(
        plan_id="219",
        lock_key="219",
        map_rel="upstream/maps/packages/api/session-controller/src/client/transport.toml",
        target_module="client.transport",
        target_rel="packages/api/session-controller/src/client/transport.at",
        test_rel="packages/api/session-controller/tests/dsh_api_session_controller_client_core.spec.at",
        upstream_filter="@deepseek-ai/dsh-api-session-controller...",
        upstream_spec_rel="packages/api/session-controller/tests/transport.client.spec.ts",
        extra_upstream_specs=(
            "packages/api/session-controller/tests/assistant-stream.client.spec.ts",
            "packages/api/session-controller/tests/client-contract.client.spec.ts",
            "packages/api/session-controller/tests/history-records.client.spec.ts",
            "packages/api/session-controller/tests/lineage.client.spec.ts",
            "packages/api/session-controller/tests/notifier.client.spec.ts",
            "packages/api/session-controller/tests/projection-store.client.spec.ts",
            "packages/api/session-controller/tests/scope.client.spec.ts",
            "packages/api/session-controller/tests/time-zone.client.spec.ts",
        ),
        tsconfig_pkg_name="@deepseek-ai/dsh-api-session-controller",
        tsconfig_expected_path="./packages/api/session-controller/src/index.ts",
        expected_vitest_count=309,
        expected_vitest_pending=0,
        expected_vitest_total_count=309,
        expected_auto_cases=4,
        auto_rt_budget=33_554_432,
        auto_pac_deps=(
            ("cosmokit", "vendor/cosmokit"),
            ("schemastery", "vendor/schemastery"),
            ("cordis", "vendor/cordis"),
            ("dsh_brand", "packages/util/brand"),
            ("dsh_error", "packages/util/error"),
            ("dsh_timeout", "packages/util/timeout"),
            ("util_values", "packages/util/values"),
            ("util_crypto", "packages/util/crypto"),
            ("dsh_scope", "packages/core/scope"),
            ("dsh_typert_protocol", "packages/typert/protocol"),
            ("dsh_llm", "packages/llm/llm"),
            ("dsh_credentials", "packages/credentials/credentials"),
            ("dsh_session", "packages/core/session"),
            ("dsh_fs_patch", "packages/fs/fs-patch"),
            ("dsh_sandbox", "packages/sandbox/sandbox"),
            ("dsh_fs", "packages/fs/fs"),
            ("dsh_client_store", "packages/client/store"),
            ("dsh_api_gateway", "packages/api/gateway"),
            ("dsh_api_session_controller", "packages/api/session-controller"),
        ),
        forbidden_tokens=("use.rs", "extern \"C\"", "prop_own_value"),
        driver_kind="probe",
        probe_rel="tools/dsh/probes/dsh-api-session-controller-client-core.ts",
        type_probe_rel="tools/dsh/probes/dsh-api-session-controller-client-core-types.ts",
        ts_typeprobe_dts_refs=(
            (
                "vendor/schemastery",
                "@deepseek-ai/schemastery",
                "vendor/schemastery/lib/types/index.d.ts",
            ),
            (
                "vendor/loader",
                "@deepseek-ai/cordis-plugin-loader",
                "vendor/loader/lib/types/index.d.ts",
            ),
            (
                "vendor/include",
                "@deepseek-ai/cordis-plugin-include",
                "vendor/include/lib/types/index.d.ts",
            ),
        ),
        pnpm_filters=(
            "@deepseek-ai/cosmokit...",
            "@deepseek-ai/schemastery...",
            "@deepseek-ai/cordis...",
            "@deepseek-ai/dsh-brand...",
            "@deepseek-ai/dsh-deque...",
            "@deepseek-ai/dsh-timeout...",
            "@deepseek-ai/dsh-typert-protocol...",
            "@deepseek-ai/dsh-llm...",
            "@deepseek-ai/dsh-credentials...",
            "@deepseek-ai/dsh-session...",
            "@deepseek-ai/dsh-session-projection...",
            "@deepseek-ai/dsh-client-store...",
            "@deepseek-ai/dsh-api-gateway...",
            "@deepseek-ai/dsh-remote-mock...",
            "@deepseek-ai/dsh-api-session-controller...",
        ),
        ts_use_rc_loader=True,
        ts_typeprobe_relaxed_any=True,
        ts_typeprobe_cordis_dts=True,
        ts_typeprobe_node_types=True,
        ts_typeprobe_exact_optional=True,
        ts_node_flags=("--experimental-transform-types",),
        expected_case_steps=(
            ("case_1_events_ordered_baseline_and_wire", (1, 2)),
            ("case_2_scope_history_lineage_and_notifier", (1, 2)),
            ("case_3_projection_store_and_assistant_stream", (1, 2)),
            ("case_4_transport_control_and_event_streams", (1, 2)),
        ),
    ),
    "260": PlanSpec(
        plan_id="260",
        lock_key="260",
        map_rel="upstream/maps/packages/session/session-telemetry-otel/src/index.toml",
        target_module="index",
        target_rel="packages/session/session-telemetry-otel/src/index.at",
        test_rel="packages/session/session-telemetry-otel/tests/dsh_session_telemetry_otel.spec.at",
        upstream_filter="@deepseek-ai/dsh-session-telemetry-otel...",
        upstream_spec_rel="packages/session/session-telemetry-otel/tests/otel.spec.ts",
        extra_upstream_specs=("packages/session/session-telemetry-otel/tests/egress.spec.ts",),
        tsconfig_pkg_name="@deepseek-ai/dsh-session-telemetry-otel",
        tsconfig_expected_path="./packages/session/session-telemetry-otel/src",
        expected_vitest_count=46,
        expected_vitest_pending=0,
        expected_vitest_total_count=46,
        vitest_extra_args=("--testTimeout=60000", "--no-file-parallelism", "--maxWorkers=1"),
        expected_auto_cases=3,
        auto_rt_budget=33_554_432,
        auto_pac_deps=(
            ("cosmokit", "vendor/cosmokit"),
            ("schemastery", "vendor/schemastery"),
            ("cordis", "vendor/cordis"),
            ("dsh_brand", "packages/util/brand"),
            ("util_values", "packages/util/values"),
            ("dsh_error", "packages/util/error"),
            ("dsh_timeout", "packages/util/timeout"),
            ("util_crypto", "packages/util/crypto"),
            ("home_paths", "packages/util/home-paths"),
            ("dsh_typert_protocol", "packages/typert/protocol"),
            ("dsh_llm", "packages/llm/llm"),
            ("dsh_scope", "packages/core/scope"),
            ("dsh_session", "packages/core/session"),
            ("dsh_agent", "packages/core/agent"),
            ("dsh_session_telemetry", "packages/session/session-telemetry"),
            ("dsh_anonymous_user_id", "packages/identity/anonymous-user-id"),
            ("dsh_otel", "packages/telemetry/otel"),
            ("dsh_session_telemetry_otel", "packages/session/session-telemetry-otel"),
        ),
        forbidden_tokens=("use.rs", "extern \"C\"", "prop_own_value"),
        driver_kind="probe",
        probe_rel="tools/dsh/probes/dsh-session-telemetry-otel.ts",
        type_probe_rel="tools/dsh/probes/dsh-session-telemetry-otel-types.ts",
        ts_typeprobe_dts_refs=(
            (
                "vendor/schemastery",
                "@deepseek-ai/schemastery",
                "vendor/schemastery/lib/types/index.d.ts",
            ),
            (
                "vendor/loader",
                "@deepseek-ai/cordis-plugin-loader",
                "vendor/loader/lib/types/index.d.ts",
            ),
            (
                "vendor/include",
                "@deepseek-ai/cordis-plugin-include",
                "vendor/include/lib/types/index.d.ts",
            ),
        ),
        pnpm_filters=(
            "@deepseek-ai/schemastery...",
            "@deepseek-ai/cordis...",
            "@deepseek-ai/cordis-plugin-loader...",
            "@deepseek-ai/dsh-brand...",
            "@deepseek-ai/dsh-llm...",
            "@deepseek-ai/dsh-session...",
            "@deepseek-ai/dsh-session-telemetry...",
            "@deepseek-ai/dsh-command-feedback...",
            "@deepseek-ai/dsh-message-feedback...",
            "@deepseek-ai/dsh-anonymous-user-id...",
            "@deepseek-ai/dsh-http-proxy...",
            "@deepseek-ai/dsh-otel...",
            "@deepseek-ai/dsh-session-telemetry-otel...",
        ),
        ts_use_rc_loader=True,
        ts_typeprobe_relaxed_any=True,
        ts_typeprobe_cordis_dts=True,
        ts_typeprobe_node_types=True,
        ts_typeprobe_exact_optional=True,
        ts_node_flags=("--experimental-transform-types",),
        expected_case_steps=(
            ("case_1_constants_and_modes", (1, 2)),
            ("case_2_validation_errors", (1, 2)),
            ("case_3_disabled_and_feedback_filter", (1, 2)),
        ),
    ),
    "261": PlanSpec(
        plan_id="261",
        lock_key="261",
        map_rel="upstream/maps/packages/skill/skill-filesystem/src/index.toml",
        target_module="index",
        target_rel="packages/skill/skill-filesystem/src/index.at",
        test_rel="packages/skill/skill-filesystem/tests/dsh_skill_filesystem.spec.at",
        upstream_filter="@deepseek-ai/dsh-skill-filesystem...",
        upstream_spec_rel="packages/skill/skill-filesystem/tests/skill-filesystem.spec.ts",
        extra_upstream_specs=("packages/skill/skill-filesystem/tests/skill-filesystem-watcher.spec.ts",),
        tsconfig_pkg_name="@deepseek-ai/dsh-skill-filesystem",
        tsconfig_expected_path="./packages/skill/skill-filesystem/src",
        vitest_exclude_names=(
            (
                "publishes regular-file paths for linked skills while retaining their resource roots (filesystem service: false)",
                "publishes regular-file paths for linked skills while retaining their resource roots (filesystem service: true)",
                "refreshes frontmatter through a followed skill symlink",
            )
            if sys.platform == "win32"
            else ()
        ),
        expected_vitest_count=36 if sys.platform == "win32" else 39,
        expected_vitest_pending=3 if sys.platform == "win32" else 0,
        expected_vitest_total_count=39,
        vitest_extra_args=("--testTimeout=60000", "--no-file-parallelism", "--maxWorkers=1"),
        expected_auto_cases=3,
        auto_rt_budget=33_554_432,
        auto_pac_deps=(
            ("cosmokit", "vendor/cosmokit"),
            ("schemastery", "vendor/schemastery"),
            ("cordis", "vendor/cordis"),
            ("util_values", "packages/util/values"),
            ("dsh_timeout", "packages/util/timeout"),
            ("dsh_brand", "packages/util/brand"),
            ("home_paths", "packages/util/home-paths"),
            ("dsh_scope", "packages/core/scope"),
            ("dsh_skill", "packages/skill/skill"),
            ("dsh_skill_filesystem", "packages/skill/skill-filesystem"),
        ),
        forbidden_tokens=("use.rs", "extern \"C\"", "prop_own_value"),
        driver_kind="probe",
        probe_rel="tools/dsh/probes/dsh-skill-filesystem.ts",
        type_probe_rel="tools/dsh/probes/dsh-skill-filesystem-types.ts",
        ts_typeprobe_dts_refs=(
            (
                "vendor/schemastery",
                "@deepseek-ai/schemastery",
                "vendor/schemastery/lib/types/index.d.ts",
            ),
            (
                "vendor/loader",
                "@deepseek-ai/cordis-plugin-loader",
                "vendor/loader/lib/types/index.d.ts",
            ),
            (
                "vendor/include",
                "@deepseek-ai/cordis-plugin-include",
                "vendor/include/lib/types/index.d.ts",
            ),
        ),
        pnpm_filters=(
            "@deepseek-ai/schemastery...",
            "@deepseek-ai/cordis...",
            "@deepseek-ai/dsh-home-paths...",
            "@deepseek-ai/dsh-fs...",
            "@deepseek-ai/dsh-skill...",
            "@deepseek-ai/dsh-skill-filesystem...",
        ),
        ts_use_rc_loader=True,
        ts_typeprobe_relaxed_any=True,
        ts_typeprobe_cordis_dts=True,
        ts_typeprobe_node_types=True,
        ts_typeprobe_exact_optional=True,
        ts_node_flags=("--experimental-transform-types",),
        expected_case_steps=(
            ("case_1_constants_and_config", (1, 2)),
            ("case_2_discovery_and_policy", (1, 2)),
            ("case_3_errors_and_isolation", (1, 2)),
        ),
    ),
    "220": PlanSpec(
        plan_id="220",
        lock_key="220",
        map_rel="upstream/maps/packages/api/session-controller/src/client/sessions/session.toml",
        target_module="client.sessions.session",
        target_rel="packages/api/session-controller/src/client/sessions/session.at",
        test_rel="packages/api/session-controller/tests/dsh_api_session_controller_client_session.spec.at",
        upstream_filter="@deepseek-ai/dsh-api-session-controller...",
        upstream_spec_rel="packages/api/session-controller/tests/session.client.spec.ts",
        extra_upstream_specs=(
            "packages/api/session-controller/tests/session-pending-submissions.client.spec.ts",
            "packages/api/session-controller/tests/session-remote-rejection.client.spec.ts",
        ),
        tsconfig_pkg_name="@deepseek-ai/dsh-api-session-controller",
        tsconfig_expected_path="./packages/api/session-controller/src/index.ts",
        expected_vitest_count=114,
        expected_vitest_pending=0,
        expected_vitest_total_count=114,
        expected_auto_cases=4,
        auto_rt_budget=33_554_432,
        auto_pac_deps=(
            ("cosmokit", "vendor/cosmokit"),
            ("schemastery", "vendor/schemastery"),
            ("cordis", "vendor/cordis"),
            ("dsh_brand", "packages/util/brand"),
            ("dsh_error", "packages/util/error"),
            ("dsh_timeout", "packages/util/timeout"),
            ("util_values", "packages/util/values"),
            ("util_crypto", "packages/util/crypto"),
            ("dsh_scope", "packages/core/scope"),
            ("dsh_typert_protocol", "packages/typert/protocol"),
            ("dsh_llm", "packages/llm/llm"),
            ("dsh_credentials", "packages/credentials/credentials"),
            ("dsh_session", "packages/core/session"),
            ("dsh_fs_patch", "packages/fs/fs-patch"),
            ("dsh_sandbox", "packages/sandbox/sandbox"),
            ("dsh_fs", "packages/fs/fs"),
            ("dsh_client_store", "packages/client/store"),
            ("dsh_api_gateway", "packages/api/gateway"),
            ("dsh_api_session_controller", "packages/api/session-controller"),
        ),
        forbidden_tokens=("use.rs", "extern \"C\"", "prop_own_value"),
        driver_kind="probe",
        probe_rel="tools/dsh/probes/dsh-api-session-controller-client-session.ts",
        type_probe_rel="tools/dsh/probes/dsh-api-session-controller-client-session-types.ts",
        ts_typeprobe_dts_refs=(
            (
                "vendor/schemastery",
                "@deepseek-ai/schemastery",
                "vendor/schemastery/lib/types/index.d.ts",
            ),
            (
                "vendor/loader",
                "@deepseek-ai/cordis-plugin-loader",
                "vendor/loader/lib/types/index.d.ts",
            ),
            (
                "vendor/include",
                "@deepseek-ai/cordis-plugin-include",
                "vendor/include/lib/types/index.d.ts",
            ),
        ),
        pnpm_filters=(
            "@deepseek-ai/cosmokit...",
            "@deepseek-ai/schemastery...",
            "@deepseek-ai/cordis...",
            "@deepseek-ai/dsh-brand...",
            "@deepseek-ai/dsh-deque...",
            "@deepseek-ai/dsh-timeout...",
            "@deepseek-ai/dsh-typert-protocol...",
            "@deepseek-ai/dsh-llm...",
            "@deepseek-ai/dsh-credentials...",
            "@deepseek-ai/dsh-session...",
            "@deepseek-ai/dsh-session-projection...",
            "@deepseek-ai/dsh-client-store...",
            "@deepseek-ai/dsh-api-gateway...",
            "@deepseek-ai/dsh-remote-mock...",
            "@deepseek-ai/dsh-api-session-controller...",
        ),
        ts_use_rc_loader=True,
        ts_typeprobe_relaxed_any=True,
        ts_typeprobe_cordis_dts=True,
        ts_typeprobe_node_types=True,
        ts_typeprobe_exact_optional=True,
        ts_node_flags=("--experimental-transform-types",),
        expected_case_steps=(
            ("case_1_lifecycle_verbs_and_subagent", (1, 2)),
            ("case_2_open_resync_and_error_recovery", (1, 2)),
            ("case_3_pagination_load_older_and_jump", (1, 2)),
            ("case_4_pending_submissions_assistant_stream_and_dispose", (1, 2)),
        ),
    ),
    "262": PlanSpec(
        plan_id="262",
        lock_key="262",
        map_rel="upstream/maps/packages/web/web-search-deepseek/src/index.toml",
        target_module="index",
        target_rel="packages/web/web-search-deepseek/src/index.at",
        test_rel="packages/web/web-search-deepseek/tests/dsh_web_search_deepseek.spec.at",
        upstream_filter="@deepseek-ai/dsh-web-search-deepseek...",
        upstream_spec_rel="packages/web/web-search-deepseek/tests/deepseek.spec.ts",
        extra_upstream_specs=(
            "packages/web/web-search-deepseek/tests/egress.spec.ts",
            "packages/web/web-search-deepseek/tests/redirect.spec.ts",
            "packages/web/web-search-deepseek/tests/settings.spec.ts",
        ),
        tsconfig_pkg_name="@deepseek-ai/dsh-web-search-deepseek",
        tsconfig_expected_path="./packages/web/web-search-deepseek/src",
        expected_vitest_count=97,
        expected_vitest_pending=0,
        expected_vitest_total_count=97,
        vitest_extra_args=("--testTimeout=60000", "--no-file-parallelism", "--maxWorkers=1"),
        expected_auto_cases=3,
        auto_rt_budget=33_554_432,
        auto_pac_deps=(
            ("cosmokit", "vendor/cosmokit"),
            ("schemastery", "vendor/schemastery"),
            ("cordis", "vendor/cordis"),
            ("brand", "packages/util/brand"),
            ("dsh_error", "packages/util/error"),
            ("dsh_timeout", "packages/util/timeout"),
            ("util_values", "packages/util/values"),
            ("util_crypto", "packages/util/crypto"),
            ("dsh_typert_protocol", "packages/typert/protocol"),
            ("dsh_llm", "packages/llm/llm"),
            ("dsh_web", "packages/web/web"),
            ("dsh_attachment", "packages/attachment/attachment"),
            ("launch_environment", "packages/util/launch-environment"),
            ("atomic_write", "packages/util/atomic-write"),
            ("home_paths", "packages/util/home-paths"),
            ("dsh_anonymous_user_id", "packages/identity/anonymous-user-id"),
            ("dsh_credentials", "packages/credentials/credentials"),
            ("dsh_llm_deepseek", "packages/llm/llm-deepseek"),
            ("dsh_http_proxy", "packages/util/http-proxy"),
            ("dsh_web_search_deepseek", "packages/web/web-search-deepseek"),
        ),
        forbidden_tokens=("use.rs", "extern \"C\"", "prop_own_value"),
        driver_kind="probe",
        probe_rel="tools/dsh/probes/dsh-web-search-deepseek.ts",
        type_probe_rel="tools/dsh/probes/dsh-web-search-deepseek-types.ts",
        ts_typeprobe_dts_refs=(
            (
                "vendor/schemastery",
                "@deepseek-ai/schemastery",
                "vendor/schemastery/lib/types/index.d.ts",
            ),
            (
                "vendor/loader",
                "@deepseek-ai/cordis-plugin-loader",
                "vendor/loader/lib/types/index.d.ts",
            ),
            (
                "vendor/include",
                "@deepseek-ai/cordis-plugin-include",
                "vendor/include/lib/types/index.d.ts",
            ),
        ),
        pnpm_filters=(
            "@deepseek-ai/cosmokit...",
            "@deepseek-ai/schemastery...",
            "@deepseek-ai/cordis...",
            "@deepseek-ai/dsh-credentials...",
            "@deepseek-ai/dsh-launch-environment...",
            "@deepseek-ai/dsh-llm-deepseek...",
            "@deepseek-ai/dsh-http-proxy...",
            "@deepseek-ai/dsh-web...",
            "@deepseek-ai/dsh-web-search-deepseek...",
        ),
        ts_use_rc_loader=True,
        ts_typeprobe_relaxed_any=True,
        ts_typeprobe_cordis_dts=True,
        ts_typeprobe_node_types=True,
        ts_typeprobe_exact_optional=False,
        ts_node_flags=("--experimental-transform-types",),
        expected_case_steps=(
            ("case_1_mapping_and_availability", (1,)),
            ("case_2_provider_search_and_headers", (1,)),
            ("case_3_account_401_and_plugin_apply", (1,)),
        ),
    ),
    "221": PlanSpec(
        plan_id="221",
        lock_key="221",
        map_rel="upstream/maps/packages/api/session-controller/src/client/index.toml",
        target_module="client.index",
        target_rel="packages/api/session-controller/src/client/index.at",
        test_rel="packages/api/session-controller/tests/dsh_api_session_controller_client_full.spec.at",
        upstream_filter="@deepseek-ai/dsh-api-session-controller...",
        upstream_spec_rel="packages/api/session-controller/tests/client-apply.client.spec.ts",
        extra_upstream_specs=(
            "packages/api/session-controller/tests/inbox-projection.client.spec.ts",
            "packages/api/session-controller/tests/manager.client.spec.ts",
            "packages/api/session-controller/tests/reference-ownership.client.spec.ts",
            "packages/api/session-controller/tests/sessions-service.client.spec.ts",
            "packages/api/session-controller/tests/summary-types.client.spec.ts",
        ),
        tsconfig_pkg_name="@deepseek-ai/dsh-api-session-controller",
        tsconfig_expected_path="./packages/api/session-controller/src/index.ts",
        expected_vitest_count=173,
        expected_vitest_pending=0,
        expected_vitest_total_count=173,
        expected_auto_cases=4,
        auto_rt_budget=67_108_864,
        auto_pac_deps=(
            ("cosmokit", "vendor/cosmokit"),
            ("schemastery", "vendor/schemastery"),
            ("cordis", "vendor/cordis"),
            ("dsh_brand", "packages/util/brand"),
            ("dsh_error", "packages/util/error"),
            ("dsh_timeout", "packages/util/timeout"),
            ("util_values", "packages/util/values"),
            ("util_crypto", "packages/util/crypto"),
            ("dsh_util_workspace_path", "packages/util/workspace-path"),
            ("dsh_scope", "packages/core/scope"),
            ("dsh_typert_protocol", "packages/typert/protocol"),
            ("dsh_llm", "packages/llm/llm"),
            ("dsh_credentials", "packages/credentials/credentials"),
            ("dsh_session", "packages/core/session"),
            ("dsh_fs_patch", "packages/fs/fs-patch"),
            ("dsh_sandbox", "packages/sandbox/sandbox"),
            ("dsh_fs", "packages/fs/fs"),
            ("dsh_client_store", "packages/client/store"),
            ("dsh_api_gateway", "packages/api/gateway"),
            ("dsh_api_session_controller", "packages/api/session-controller"),
        ),
        forbidden_tokens=("use.rs", "extern \"C\"", "prop_own_value"),
        driver_kind="probe",
        probe_rel="tools/dsh/probes/dsh-api-session-controller-client-full.ts",
        type_probe_rel="tools/dsh/probes/dsh-api-session-controller-client-full-types.ts",
        ts_typeprobe_dts_refs=(
            (
                "vendor/schemastery",
                "@deepseek-ai/schemastery",
                "vendor/schemastery/lib/types/index.d.ts",
            ),
            (
                "vendor/loader",
                "@deepseek-ai/cordis-plugin-loader",
                "vendor/loader/lib/types/index.d.ts",
            ),
            (
                "vendor/include",
                "@deepseek-ai/cordis-plugin-include",
                "vendor/include/lib/types/index.d.ts",
            ),
        ),
        pnpm_filters=(
            "@deepseek-ai/cosmokit...",
            "@deepseek-ai/schemastery...",
            "@deepseek-ai/cordis...",
            "@deepseek-ai/dsh-brand...",
            "@deepseek-ai/dsh-deque...",
            "@deepseek-ai/dsh-timeout...",
            "@deepseek-ai/dsh-util-workspace-path...",
            "@deepseek-ai/dsh-typert-protocol...",
            "@deepseek-ai/dsh-llm...",
            "@deepseek-ai/dsh-credentials...",
            "@deepseek-ai/dsh-session...",
            "@deepseek-ai/dsh-session-projection...",
            "@deepseek-ai/dsh-client-store...",
            "@deepseek-ai/dsh-api-gateway...",
            "@deepseek-ai/dsh-remote-mock...",
            "@deepseek-ai/dsh-api-session-controller...",
        ),
        ts_use_rc_loader=True,
        ts_typeprobe_relaxed_any=True,
        ts_typeprobe_cordis_dts=True,
        ts_typeprobe_node_types=True,
        ts_typeprobe_exact_optional=True,
        ts_node_flags=("--experimental-transform-types",),
        expected_case_steps=(
            ("case_1_manager_catalog_lineage_and_projections", (1, 2)),
            ("case_2_manager_subagent_resolution_and_dispose", (1, 2)),
            ("case_3_service_titles_errors_retain_and_fork", (1, 2)),
            ("case_4_client_apply_wiring_and_control_stream", (1, 2)),
        ),
    ),
    "263": PlanSpec(
        plan_id="263",
        lock_key="263",
        map_rel="upstream/maps/packages/web/web-deepseek-api/src/index.toml",
        target_module="index",
        target_rel="packages/web/web-deepseek-api/src/index.at",
        test_rel="packages/web/web-deepseek-api/tests/dsh_web_deepseek_api.spec.at",
        upstream_filter="@deepseek-ai/dsh-web-deepseek-api...",
        upstream_spec_rel="packages/web/web-deepseek-api/tests/composition.spec.ts",
        extra_upstream_specs=(
            "packages/web/web-deepseek-api/tests/credential-resolution.spec.ts",
            "packages/web/web-deepseek-api/tests/credentials.spec.ts",
            "packages/web/web-deepseek-api/tests/egress.spec.ts",
            "packages/web/web-deepseek-api/tests/fetch.spec.ts",
            "packages/web/web-deepseek-api/tests/redirect.spec.ts",
            "packages/web/web-deepseek-api/tests/search.spec.ts",
            "packages/web/web-deepseek-api/tests/transport.spec.ts",
        ),
        tsconfig_pkg_name="@deepseek-ai/dsh-web-deepseek-api",
        tsconfig_expected_path="./packages/web/web-deepseek-api/src",
        expected_vitest_count=274,
        expected_vitest_pending=0,
        expected_vitest_total_count=274,
        vitest_extra_args=("--testTimeout=60000", "--no-file-parallelism", "--maxWorkers=1"),
        expected_auto_cases=3,
        auto_rt_budget=33_554_432,
        auto_pac_deps=(
            ("cosmokit", "vendor/cosmokit"),
            ("schemastery", "vendor/schemastery"),
            ("cordis", "vendor/cordis"),
            ("brand", "packages/util/brand"),
            ("dsh_error", "packages/util/error"),
            ("dsh_timeout", "packages/util/timeout"),
            ("util_values", "packages/util/values"),
            ("util_crypto", "packages/util/crypto"),
            ("dsh_typert_protocol", "packages/typert/protocol"),
            ("dsh_llm", "packages/llm/llm"),
            ("dsh_web", "packages/web/web"),
            ("dsh_attachment", "packages/attachment/attachment"),
            ("launch_environment", "packages/util/launch-environment"),
            ("atomic_write", "packages/util/atomic-write"),
            ("home_paths", "packages/util/home-paths"),
            ("dsh_anonymous_user_id", "packages/identity/anonymous-user-id"),
            ("dsh_credentials", "packages/credentials/credentials"),
            ("dsh_authorization", "packages/credentials/authorization"),
            ("dsh_host_webserver", "packages/host/webserver"),
            ("dsh_deepseek_account", "packages/credentials/deepseek-account"),
            ("dsh_llm_deepseek", "packages/llm/llm-deepseek"),
            ("dsh_llm_deepseek_account", "packages/llm/llm-deepseek-account"),
            ("dsh_llm_deepseek_api_key", "packages/llm/llm-deepseek-api-key"),
            ("dsh_http_proxy", "packages/util/http-proxy"),
            ("dsh_web_deepseek_api", "packages/web/web-deepseek-api"),
        ),
        forbidden_tokens=("use.rs", "extern \"C\"", "prop_own_value"),
        driver_kind="probe",
        probe_rel="tools/dsh/probes/dsh-web-deepseek-api.ts",
        type_probe_rel="tools/dsh/probes/dsh-web-deepseek-api-types.ts",
        ts_typeprobe_dts_refs=(
            (
                "vendor/schemastery",
                "@deepseek-ai/schemastery",
                "vendor/schemastery/lib/types/index.d.ts",
            ),
            (
                "vendor/loader",
                "@deepseek-ai/cordis-plugin-loader",
                "vendor/loader/lib/types/index.d.ts",
            ),
            (
                "vendor/include",
                "@deepseek-ai/cordis-plugin-include",
                "vendor/include/lib/types/index.d.ts",
            ),
        ),
        pnpm_filters=(
            "@deepseek-ai/cosmokit...",
            "@deepseek-ai/schemastery...",
            "@deepseek-ai/cordis...",
            "@deepseek-ai/cordis-plugin-loader...",
            "@deepseek-ai/dsh-credentials...",
            "@deepseek-ai/dsh-launch-environment...",
            "@deepseek-ai/dsh-llm...",
            "@deepseek-ai/dsh-llm-deepseek...",
            "@deepseek-ai/dsh-llm-deepseek-account...",
            "@deepseek-ai/dsh-llm-deepseek-api-key...",
            "@deepseek-ai/dsh-http-proxy...",
            "@deepseek-ai/dsh-web...",
            "@deepseek-ai/dsh-web-deepseek-api...",
        ),
        ts_use_rc_loader=True,
        ts_typeprobe_relaxed_any=True,
        ts_typeprobe_cordis_dts=True,
        ts_typeprobe_node_types=True,
        ts_typeprobe_exact_optional=False,
        ts_node_flags=("--experimental-transform-types",),
        expected_case_steps=(
            ("case_1_transport_and_mapping", (1,)),
            ("case_2_search_and_fetch_providers", (1,)),
            ("case_3_account_401_and_plugin_apply", (1,)),
        ),
    ),
    "222": PlanSpec(
        plan_id="222",
        lock_key="222",
        map_rel="upstream/maps/packages/session/session-format-catalog/src/message-projections.toml",
        target_module="message_projections",
        target_rel="packages/session/session-format-catalog/src/message_projections.at",
        test_rel="packages/session/session-format-catalog/tests/dsh_session_format_catalog_message_projections.spec.at",
        upstream_filter="@deepseek-ai/dsh-session-format-catalog...",
        upstream_spec_rel="packages/session/session-format-catalog/tests/catalog.spec.ts",
        tsconfig_pkg_name="@deepseek-ai/dsh-session-format-catalog/message-projections",
        tsconfig_expected_path="./packages/session/session-format-catalog/src/message-projections.ts",
        expected_vitest_count=23,
        expected_vitest_pending=0,
        expected_vitest_total_count=23,
        expected_auto_cases=3,
        auto_rt_budget=33_554_432,
        auto_pac_deps=(
            ("cosmokit", "vendor/cosmokit"),
            ("schemastery", "vendor/schemastery"),
            ("cordis", "vendor/cordis"),
            ("dsh_brand", "packages/util/brand"),
            ("dsh_error", "packages/util/error"),
            ("dsh_timeout", "packages/util/timeout"),
            ("util_values", "packages/util/values"),
            ("util_crypto", "packages/util/crypto"),
            ("dsh_scope", "packages/core/scope"),
            ("dsh_typert_protocol", "packages/typert/protocol"),
            ("dsh_llm", "packages/llm/llm"),
            ("dsh_session", "packages/core/session"),
            ("dsh_compaction_image_offload", "packages/compaction/compaction-image-offload"),
            ("dsh_session_format_catalog", "packages/session/session-format-catalog"),
        ),
        forbidden_tokens=("use.rs", "extern \"C\"", "prop_own_value"),
        driver_kind="probe",
        probe_rel="tools/dsh/probes/dsh-session-format-catalog-message-projections.ts",
        type_probe_rel="tools/dsh/probes/dsh-session-format-catalog-message-projections-types.ts",
        ts_typeprobe_dts_refs=(
            (
                "vendor/schemastery",
                "@deepseek-ai/schemastery",
                "vendor/schemastery/lib/types/index.d.ts",
            ),
            (
                "vendor/loader",
                "@deepseek-ai/cordis-plugin-loader",
                "vendor/loader/lib/types/index.d.ts",
            ),
            (
                "vendor/include",
                "@deepseek-ai/cordis-plugin-include",
                "vendor/include/lib/types/index.d.ts",
            ),
        ),
        pnpm_filters=(
            "@deepseek-ai/cosmokit...",
            "@deepseek-ai/schemastery...",
            "@deepseek-ai/cordis...",
            "@deepseek-ai/dsh-util-values...",
            "@deepseek-ai/dsh-llm...",
            "@deepseek-ai/dsh-session...",
            "@deepseek-ai/dsh-agent...",
            "@deepseek-ai/dsh-compaction...",
            "@deepseek-ai/dsh-compaction-image-offload...",
            "@deepseek-ai/dsh-session-format-catalog...",
        ),
        ts_use_rc_loader=True,
        ts_typeprobe_relaxed_any=True,
        ts_typeprobe_cordis_dts=True,
        ts_typeprobe_node_types=True,
        ts_typeprobe_exact_optional=True,
        ts_node_flags=("--experimental-transform-types",),
        expected_case_steps=(
            ("case_1_catalog_membership_and_identity", (1,)),
            ("case_2_project_valid_user_message_image_offload", (1,)),
            ("case_3_project_rejects_missing_image_and_duplicate_target", (1,)),
        ),
    ),
    "264": PlanSpec(
        plan_id="264",
        lock_key="264",
        map_rel="upstream/maps/packages/skill/tool-workspace-dependencies/src/index.toml",
        target_module="index",
        target_rel="packages/skill/tool-workspace-dependencies/src/index.at",
        test_rel="packages/skill/tool-workspace-dependencies/tests/dsh_tool_workspace_dependencies.spec.at",
        upstream_filter="@deepseek-ai/dsh-tool-workspace-dependencies...",
        upstream_spec_rel="packages/skill/tool-workspace-dependencies/tests/tool-workspace-dependencies.spec.ts",
        extra_upstream_specs=(
            "packages/skill/tool-workspace-dependencies/tests/primary-runtime-copy.spec.ts",
        ),
        tsconfig_pkg_name="@deepseek-ai/dsh-tool-workspace-dependencies",
        tsconfig_expected_path="./packages/skill/tool-workspace-dependencies/src",
        expected_vitest_count=82 if sys.platform == "win32" else 86,
        expected_vitest_pending=4 if sys.platform == "win32" else 0,
        expected_vitest_total_count=86,
        vitest_extra_args=("--testTimeout=60000", "--no-file-parallelism", "--maxWorkers=1"),
        expected_auto_cases=3,
        auto_rt_budget=33_554_432,
        auto_pac_deps=(
            ("cosmokit", "vendor/cosmokit"),
            ("schemastery", "vendor/schemastery"),
            ("cordis", "vendor/cordis"),
            ("dsh_brand", "packages/util/brand"),
            ("dsh_error", "packages/util/error"),
            ("dsh_timeout", "packages/util/timeout"),
            ("util_values", "packages/util/values"),
            ("util_crypto", "packages/util/crypto"),
            ("dsh_typert_protocol", "packages/typert/protocol"),
            ("dsh_llm", "packages/llm/llm"),
            ("dsh_scope", "packages/core/scope"),
            ("dsh_session", "packages/core/session"),
            ("dsh_tools", "packages/core/tools"),
            ("dsh_tool_workspace_dependencies", "packages/skill/tool-workspace-dependencies"),
        ),
        forbidden_tokens=("use.rs", "extern \"C\"", "prop_own_value"),
        driver_kind="probe",
        probe_rel="tools/dsh/probes/dsh-tool-workspace-dependencies.ts",
        type_probe_rel="tools/dsh/probes/dsh-tool-workspace-dependencies-types.ts",
        ts_typeprobe_dts_refs=(
            (
                "vendor/schemastery",
                "@deepseek-ai/schemastery",
                "vendor/schemastery/lib/types/index.d.ts",
            ),
            (
                "vendor/loader",
                "@deepseek-ai/cordis-plugin-loader",
                "vendor/loader/lib/types/index.d.ts",
            ),
            (
                "vendor/include",
                "@deepseek-ai/cordis-plugin-include",
                "vendor/include/lib/types/index.d.ts",
            ),
        ),
        pnpm_filters=(
            "@deepseek-ai/cosmokit...",
            "@deepseek-ai/schemastery...",
            "@deepseek-ai/cordis...",
            "@deepseek-ai/dsh-tools...",
            "@deepseek-ai/dsh-tool-workspace-dependencies...",
        ),
        ts_use_rc_loader=True,
        ts_typeprobe_relaxed_any=True,
        ts_typeprobe_cordis_dts=True,
        ts_typeprobe_node_types=True,
        ts_typeprobe_exact_optional=False,
        ts_node_flags=("--experimental-transform-types",),
        expected_case_steps=(
            ("case_1_parse_and_normalize", (1,)),
            ("case_2_paths_win32_and_posix", (1,)),
            ("case_3_apply_and_validation", (1,)),
        ),
    ),
    "223": PlanSpec(
        plan_id="223",
        lock_key="223",
        map_rel="upstream/maps/packages/session-query/session-query/src/tracing.toml",
        target_module="tracing",
        target_rel="packages/session-query/session-query/src/tracing.at",
        test_rel="packages/session-query/session-query/tests/dsh_session_query_core.spec.at",
        upstream_filter="@deepseek-ai/dsh-session-query...",
        upstream_spec_rel="packages/session-query/session-query/tests/search-helpers.spec.ts",
        extra_upstream_specs=(
            "packages/session-query/session-query/tests/tracing.spec.ts",
        ),
        tsconfig_pkg_name="@deepseek-ai/dsh-session-query",
        tsconfig_expected_path="./packages/session-query/session-query/src",
        expected_vitest_count=29,
        expected_vitest_pending=0,
        expected_vitest_total_count=29,
        expected_auto_cases=4,
        auto_rt_budget=67_108_864,
        auto_pac_deps=(
            ("cosmokit", "vendor/cosmokit"),
            ("schemastery", "vendor/schemastery"),
            ("cordis", "vendor/cordis"),
            ("dsh_brand", "packages/util/brand"),
            ("dsh_error", "packages/util/error"),
            ("dsh_timeout", "packages/util/timeout"),
            ("util_values", "packages/util/values"),
            ("util_crypto", "packages/util/crypto"),
            ("dsh_scope", "packages/core/scope"),
            ("dsh_typert_protocol", "packages/typert/protocol"),
            ("dsh_llm", "packages/llm/llm"),
            ("dsh_session", "packages/core/session"),
            ("dsh_compaction_image_offload", "packages/compaction/compaction-image-offload"),
            ("dsh_session_format_catalog", "packages/session/session-format-catalog"),
            ("dsh_session_query", "packages/session-query/session-query"),
        ),
        forbidden_tokens=("use.rs", "extern \"C\"", "prop_own_value"),
        driver_kind="probe",
        probe_rel="tools/dsh/probes/dsh-session-query-core.ts",
        type_probe_rel="tools/dsh/probes/dsh-session-query-core-types.ts",
        ts_typeprobe_dts_refs=(
            (
                "vendor/schemastery",
                "@deepseek-ai/schemastery",
                "vendor/schemastery/lib/types/index.d.ts",
            ),
            (
                "vendor/loader",
                "@deepseek-ai/cordis-plugin-loader",
                "vendor/loader/lib/types/index.d.ts",
            ),
            (
                "vendor/include",
                "@deepseek-ai/cordis-plugin-include",
                "vendor/include/lib/types/index.d.ts",
            ),
        ),
        pnpm_filters=(
            "@deepseek-ai/cosmokit...",
            "@deepseek-ai/schemastery...",
            "@deepseek-ai/cordis...",
            "@deepseek-ai/dsh-brand...",
            "@deepseek-ai/dsh-util-values...",
            "@deepseek-ai/dsh-llm...",
            "@deepseek-ai/dsh-session...",
            "@deepseek-ai/dsh-session-title...",
            "@deepseek-ai/dsh-tool-todo...",
            "@deepseek-ai/dsh-session-persistence...",
            "@deepseek-ai/dsh-session-projection...",
            "@deepseek-ai/dsh-session-projection-cache...",
            "@deepseek-ai/dsh-session-format-catalog...",
            "@deepseek-ai/dsh-session-query...",
        ),
        ts_use_rc_loader=True,
        ts_typeprobe_relaxed_any=True,
        ts_typeprobe_cordis_dts=True,
        ts_typeprobe_node_types=True,
        ts_typeprobe_exact_optional=True,
        ts_node_flags=("--experimental-transform-types",),
        expected_case_steps=(
            ("case_1_errors_cursor_sources_and_cold_read", (1, 2)),
            ("case_2_extraction_and_documents", (1, 2)),
            ("case_3_filters_and_text_compiler", (1, 2)),
            ("case_4_tracing_events_and_lineage", (1, 2)),
        ),
    ),
    "265": PlanSpec(
        plan_id="265",
        lock_key="265",
        map_rel="upstream/maps/packages/document/office-kit/src/index.toml",
        target_module="index",
        target_rel="packages/document/office-kit/src/index.at",
        test_rel="packages/document/office-kit/tests/dsh_office_kit.spec.at",
        upstream_filter="@deepseek-ai/dsh-office-kit...",
        upstream_spec_rel="packages/document/office-kit/tests/anchors.spec.ts",
        extra_upstream_specs=(
            "packages/document/office-kit/tests/engine-package.spec.ts",
            "packages/document/office-kit/tests/engine-resolver.spec.ts",
            "packages/document/office-kit/tests/kit-lookup.spec.ts",
            "packages/document/office-kit/tests/operations.spec.ts",
            "packages/document/office-kit/tests/output.spec.ts",
            "packages/document/office-kit/tests/outputs.spec.ts",
            "packages/document/office-kit/tests/provider.spec.ts",
            "packages/document/office-kit/tests/queue.spec.ts",
            "packages/document/office-kit/tests/remote.spec.ts",
        ),
        tsconfig_pkg_name="@deepseek-ai/dsh-office-kit",
        tsconfig_expected_path="./packages/document/office-kit/src",
        expected_vitest_count=152,
        expected_vitest_pending=0,
        expected_vitest_total_count=152,
        vitest_extra_args=("--testTimeout=60000", "--no-file-parallelism", "--maxWorkers=1"),
        expected_auto_cases=3,
        auto_rt_budget=33_554_432,
        auto_pac_deps=(
            ("cosmokit", "vendor/cosmokit"),
            ("schemastery", "vendor/schemastery"),
            ("cordis", "vendor/cordis"),
            ("brand", "packages/util/brand"),
            ("home_paths", "packages/util/home-paths"),
            ("atomic_write", "packages/util/atomic-write"),
            ("dsh_typert_protocol", "packages/typert/protocol"),
            ("dsh_office_kit", "packages/document/office-kit"),
        ),
        forbidden_tokens=("use.rs", "extern \"C\"", "prop_own_value"),
        driver_kind="probe",
        probe_rel="tools/dsh/probes/dsh-office-kit.ts",
        type_probe_rel="tools/dsh/probes/dsh-office-kit-types.ts",
        ts_typeprobe_dts_refs=(
            (
                "vendor/schemastery",
                "@deepseek-ai/schemastery",
                "vendor/schemastery/lib/types/index.d.ts",
            ),
            (
                "vendor/loader",
                "@deepseek-ai/cordis-plugin-loader",
                "vendor/loader/lib/types/index.d.ts",
            ),
            (
                "vendor/include",
                "@deepseek-ai/cordis-plugin-include",
                "vendor/include/lib/types/index.d.ts",
            ),
        ),
        pnpm_filters=(
            "@deepseek-ai/cosmokit...",
            "@deepseek-ai/schemastery...",
            "@deepseek-ai/cordis...",
            "@deepseek-ai/dsh-brand...",
            "@deepseek-ai/dsh-home-paths...",
            "@deepseek-ai/dsh-typert-protocol...",
            "@deepseek-ai/dsh-api-workspace-files...",
            "@deepseek-ai/dsh-fs...",
            "@deepseek-ai/dsh-session...",
            "@deepseek-ai/dsh-office-kit...",
        ),
        ts_use_rc_loader=True,
        ts_typeprobe_relaxed_any=False,
        ts_typeprobe_cordis_dts=True,
        ts_typeprobe_node_types=True,
        ts_typeprobe_exact_optional=True,
        ts_node_flags=("--experimental-transform-types",),
        expected_case_steps=(
            ("case_1_errors_locate_and_names", (1,)),
            ("case_2_pdf_and_png_signatures", (1,)),
            ("case_3_queue_and_validation", (1,)),
        ),
    ),
    "224": PlanSpec(
        plan_id="224",
        lock_key="224",
        map_rel="upstream/maps/packages/session-query/session-query/src/index.toml",
        target_module="index",
        target_rel="packages/session-query/session-query/src/index.at",
        test_rel="packages/session-query/session-query/tests/dsh_session_query.spec.at",
        upstream_filter="@deepseek-ai/dsh-session-query...",
        upstream_spec_rel="packages/session-query/session-query/tests/observation.spec.ts",
        extra_upstream_specs=(
            "packages/session-query/session-query/tests/session-query.spec.ts",
        ),
        tsconfig_pkg_name="@deepseek-ai/dsh-session-query",
        tsconfig_expected_path="./packages/session-query/session-query/src",
        expected_vitest_count=74,
        expected_vitest_pending=0,
        expected_vitest_total_count=74,
        expected_auto_cases=4,
        auto_rt_budget=67_108_864,
        auto_pac_deps=(
            ("cosmokit", "vendor/cosmokit"),
            ("schemastery", "vendor/schemastery"),
            ("cordis", "vendor/cordis"),
            ("dsh_brand", "packages/util/brand"),
            ("dsh_error", "packages/util/error"),
            ("dsh_timeout", "packages/util/timeout"),
            ("util_values", "packages/util/values"),
            ("util_crypto", "packages/util/crypto"),
            ("dsh_scope", "packages/core/scope"),
            ("dsh_typert_protocol", "packages/typert/protocol"),
            ("dsh_llm", "packages/llm/llm"),
            ("dsh_session", "packages/core/session"),
            ("dsh_session_projection", "packages/session/session-projection"),
            ("dsh_agent", "packages/core/agent"),
            ("dsh_session_title", "packages/session/session-title"),
            ("dsh_compaction_image_offload", "packages/compaction/compaction-image-offload"),
            ("dsh_session_format_catalog", "packages/session/session-format-catalog"),
            ("dsh_session_query", "packages/session-query/session-query"),
        ),
        forbidden_tokens=("use.rs", "extern \"C\"", "prop_own_value"),
        driver_kind="probe",
        probe_rel="tools/dsh/probes/dsh-session-query.ts",
        type_probe_rel="tools/dsh/probes/dsh-session-query-types.ts",
        ts_typeprobe_dts_refs=(
            (
                "vendor/schemastery",
                "@deepseek-ai/schemastery",
                "vendor/schemastery/lib/types/index.d.ts",
            ),
            (
                "vendor/loader",
                "@deepseek-ai/cordis-plugin-loader",
                "vendor/loader/lib/types/index.d.ts",
            ),
            (
                "vendor/include",
                "@deepseek-ai/cordis-plugin-include",
                "vendor/include/lib/types/index.d.ts",
            ),
        ),
        pnpm_filters=(
            "@deepseek-ai/cosmokit...",
            "@deepseek-ai/schemastery...",
            "@deepseek-ai/cordis...",
            "@deepseek-ai/dsh-brand...",
            "@deepseek-ai/dsh-util-values...",
            "@deepseek-ai/dsh-llm...",
            "@deepseek-ai/dsh-session...",
            "@deepseek-ai/dsh-session-title...",
            "@deepseek-ai/dsh-tool-todo...",
            "@deepseek-ai/dsh-session-persistence...",
            "@deepseek-ai/dsh-session-projection...",
            "@deepseek-ai/dsh-session-projection-cache...",
            "@deepseek-ai/dsh-session-format-catalog...",
            "@deepseek-ai/dsh-session-query...",
        ),
        ts_use_rc_loader=True,
        ts_typeprobe_relaxed_any=True,
        ts_typeprobe_cordis_dts=True,
        ts_typeprobe_node_types=True,
        ts_typeprobe_exact_optional=True,
        ts_node_flags=("--experimental-transform-types",),
        expected_case_steps=(
            ("case_1_corpus_list_load_and_project_many", (1, 2)),
            ("case_2_observation_cache_leases_and_lazy_live", (1, 2)),
            ("case_3_engine_config_reads_titles_and_filters", (1, 2)),
            ("case_4_engine_traces_and_read_event_window", (1, 2)),
        ),
    ),
    "225": PlanSpec(
        plan_id="225",
        lock_key="225",
        map_rel="upstream/maps/packages/api/session-controller/src/list.toml",
        target_module="list",
        target_rel="packages/api/session-controller/src/list.at",
        test_rel="packages/api/session-controller/tests/dsh_session_controller_list_skills.spec.at",
        upstream_filter="@deepseek-ai/dsh-api-session-controller...",
        upstream_spec_rel="packages/api/session-controller/tests/session-skills.host.spec.ts",
        extra_upstream_specs=(
            "packages/api/session-controller/tests/list-scheduling.host.spec.ts",
            "packages/api/session-controller/tests/summary-list.host.spec.ts",
            "packages/api/session-controller/tests/session-list-blank.host.spec.ts",
            "packages/api/session-controller/tests/session-search.host.spec.ts",
        ),
        tsconfig_pkg_name="@deepseek-ai/dsh-api-session-controller",
        tsconfig_expected_path="./packages/api/session-controller/src/index.ts",
        expected_vitest_count=74,
        expected_vitest_pending=0,
        expected_vitest_total_count=74,
        expected_auto_cases=4,
        auto_rt_budget=67_108_864,
        auto_pac_deps=(
            ("cosmokit", "vendor/cosmokit"),
            ("schemastery", "vendor/schemastery"),
            ("cordis", "vendor/cordis"),
            ("dsh_brand", "packages/util/brand"),
            ("dsh_error", "packages/util/error"),
            ("dsh_timeout", "packages/util/timeout"),
            ("util_values", "packages/util/values"),
            ("util_crypto", "packages/util/crypto"),
            ("dsh_scope", "packages/core/scope"),
            ("dsh_typert_protocol", "packages/typert/protocol"),
            ("dsh_llm", "packages/llm/llm"),
            ("dsh_credentials", "packages/credentials/credentials"),
            ("dsh_session", "packages/core/session"),
            ("dsh_fs_patch", "packages/fs/fs-patch"),
            ("dsh_sandbox", "packages/sandbox/sandbox"),
            ("dsh_fs", "packages/fs/fs"),
            ("dsh_client_store", "packages/client/store"),
            ("dsh_api_gateway", "packages/api/gateway"),
            ("dsh_util_workspace_path", "packages/util/workspace-path"),
            ("dsh_session_projection", "packages/session/session-projection"),
            ("dsh_agent", "packages/core/agent"),
            ("dsh_session_title", "packages/session/session-title"),
            ("dsh_compaction_image_offload", "packages/compaction/compaction-image-offload"),
            ("dsh_session_format_catalog", "packages/session/session-format-catalog"),
            ("dsh_session_query", "packages/session-query/session-query"),
            ("dsh_skill", "packages/skill/skill"),
            ("dsh_api_session_controller", "packages/api/session-controller"),
        ),
        forbidden_tokens=("use.rs", "extern \"C\"", "prop_own_value"),
        driver_kind="probe",
        probe_rel="tools/dsh/probes/dsh-session-controller-list-skills.ts",
        type_probe_rel="tools/dsh/probes/dsh-session-controller-list-skills-types.ts",
        ts_typeprobe_dts_refs=(
            (
                "vendor/schemastery",
                "@deepseek-ai/schemastery",
                "vendor/schemastery/lib/types/index.d.ts",
            ),
            (
                "vendor/loader",
                "@deepseek-ai/cordis-plugin-loader",
                "vendor/loader/lib/types/index.d.ts",
            ),
            (
                "vendor/include",
                "@deepseek-ai/cordis-plugin-include",
                "vendor/include/lib/types/index.d.ts",
            ),
        ),
        pnpm_filters=(
            "@deepseek-ai/cosmokit...",
            "@deepseek-ai/schemastery...",
            "@deepseek-ai/cordis...",
            "@deepseek-ai/dsh-brand...",
            "@deepseek-ai/dsh-util-values...",
            "@deepseek-ai/dsh-scope...",
            "@deepseek-ai/dsh-typert-protocol...",
            "@deepseek-ai/dsh-llm...",
            "@deepseek-ai/dsh-session...",
            "@deepseek-ai/dsh-session-projection...",
            "@deepseek-ai/dsh-session-projection-cache...",
            "@deepseek-ai/dsh-session-query...",
            "@deepseek-ai/dsh-skill...",
            "@deepseek-ai/dsh-agent-preset-registry...",
            "@deepseek-ai/dsh-working-directory...",
            "@deepseek-ai/dsh-attachment...",
            "@deepseek-ai/dsh-api-session-controller...",
        ),
        ts_use_rc_loader=True,
        ts_typeprobe_relaxed_any=True,
        ts_typeprobe_cordis_dts=True,
        ts_typeprobe_node_types=True,
        ts_typeprobe_exact_optional=True,
        ts_node_flags=("--experimental-transform-types",),
        expected_case_steps=(
            ("case_1_skill_catalog_cold_and_live", (1, 2)),
            ("case_2_skill_catalog_errors_and_missing_registry", (1, 2)),
            ("case_3_list_metadata_truncate_and_summaries", (1, 2)),
            ("case_4_list_search_auth_retry_and_errors", (1, 2)),
        ),
    ),
    "266": PlanSpec(
        plan_id="266",
        lock_key="266",
        map_rel="upstream/maps/packages/goal/goal-round-driver/src/index.toml",
        target_module="index",
        target_rel="packages/goal/goal-round-driver/src/index.at",
        test_rel="packages/goal/goal-round-driver/tests/dsh_goal_round_driver.spec.at",
        upstream_filter="@deepseek-ai/dsh-goal-round-driver...",
        upstream_spec_rel="packages/goal/goal-round-driver/tests/goal-round-driver.spec.ts",
        tsconfig_pkg_name="@deepseek-ai/dsh-goal-round-driver",
        tsconfig_expected_path="./packages/goal/goal-round-driver/src",
        expected_vitest_count=62,
        expected_vitest_pending=0,
        expected_vitest_total_count=62,
        vitest_extra_args=("--testTimeout=60000", "--no-file-parallelism", "--maxWorkers=1"),
        expected_auto_cases=3,
        auto_rt_budget=33_554_432,
        auto_pac_deps=(
            ("cosmokit", "vendor/cosmokit"),
            ("schemastery", "vendor/schemastery"),
            ("cordis", "vendor/cordis"),
            ("dsh_brand", "packages/util/brand"),
            ("dsh_error", "packages/util/error"),
            ("dsh_timeout", "packages/util/timeout"),
            ("util_values", "packages/util/values"),
            ("util_crypto", "packages/util/crypto"),
            ("dsh_typert_protocol", "packages/typert/protocol"),
            ("dsh_llm", "packages/llm/llm"),
            ("dsh_goal_round_driver", "packages/goal/goal-round-driver"),
        ),
        forbidden_tokens=("use.rs", "extern \"C\"", "prop_own_value"),
        driver_kind="probe",
        probe_rel="tools/dsh/probes/dsh-goal-round-driver.ts",
        type_probe_rel="tools/dsh/probes/dsh-goal-round-driver-types.ts",
        ts_typeprobe_dts_refs=(
            (
                "vendor/schemastery",
                "@deepseek-ai/schemastery",
                "vendor/schemastery/lib/types/index.d.ts",
            ),
            (
                "vendor/loader",
                "@deepseek-ai/cordis-plugin-loader",
                "vendor/loader/lib/types/index.d.ts",
            ),
            (
                "vendor/include",
                "@deepseek-ai/cordis-plugin-include",
                "vendor/include/lib/types/index.d.ts",
            ),
        ),
        pnpm_filters=(
            "@deepseek-ai/cosmokit...",
            "@deepseek-ai/schemastery...",
            "@deepseek-ai/cordis...",
            "@deepseek-ai/dsh-agent...",
            "@deepseek-ai/dsh-goal...",
            "@deepseek-ai/dsh-llm...",
            "@deepseek-ai/dsh-session...",
            "@deepseek-ai/dsh-subagent...",
            "@deepseek-ai/dsh-goal-round-driver...",
        ),
        ts_use_rc_loader=True,
        ts_typeprobe_relaxed_any=False,
        ts_typeprobe_cordis_dts=True,
        ts_typeprobe_node_types=True,
        ts_typeprobe_exact_optional=True,
        ts_node_flags=("--experimental-transform-types",),
        expected_case_steps=(
            ("case_1_prompt_and_metadata", (1,)),
            ("case_2_apply_disarm_and_queue_round", (1,)),
            ("case_3_round_limit_blocks", (1,)),
        ),
    ),
    "226": PlanSpec(
        plan_id="226",
        lock_key="226",
        map_rel="upstream/maps/packages/api/session-controller/src/commands.toml",
        target_module="commands",
        target_rel="packages/api/session-controller/src/commands.at",
        test_rel="packages/api/session-controller/tests/dsh_session_controller_agent_commands.spec.at",
        upstream_filter="@deepseek-ai/dsh-api-session-controller...",
        upstream_spec_rel="packages/api/session-controller/tests/session-cold.host.spec.ts",
        extra_upstream_specs=(
            "packages/api/session-controller/tests/session-fork.host.spec.ts",
            "packages/api/session-controller/tests/session-models.host.spec.ts",
            "packages/api/session-controller/tests/session-presets.host.spec.ts",
            "packages/api/session-controller/tests/session-rename.host.spec.ts",
            "packages/api/session-controller/tests/subagent-access.host.spec.ts",
        ),
        tsconfig_pkg_name="@deepseek-ai/dsh-api-session-controller",
        tsconfig_expected_path="./packages/api/session-controller/src/index.ts",
        expected_vitest_count=112,
        expected_vitest_pending=0,
        expected_vitest_total_count=112,
        expected_auto_cases=4,
        auto_rt_budget=67_108_864,
        auto_pac_deps=(
            ("cosmokit", "vendor/cosmokit"),
            ("schemastery", "vendor/schemastery"),
            ("cordis", "vendor/cordis"),
            ("dsh_brand", "packages/util/brand"),
            ("dsh_error", "packages/util/error"),
            ("dsh_timeout", "packages/util/timeout"),
            ("util_values", "packages/util/values"),
            ("util_crypto", "packages/util/crypto"),
            ("dsh_scope", "packages/core/scope"),
            ("dsh_typert_protocol", "packages/typert/protocol"),
            ("dsh_llm", "packages/llm/llm"),
            ("dsh_credentials", "packages/credentials/credentials"),
            ("dsh_session", "packages/core/session"),
            ("dsh_fs_patch", "packages/fs/fs-patch"),
            ("dsh_sandbox", "packages/sandbox/sandbox"),
            ("dsh_fs", "packages/fs/fs"),
            ("dsh_client_store", "packages/client/store"),
            ("dsh_api_gateway", "packages/api/gateway"),
            ("dsh_util_workspace_path", "packages/util/workspace-path"),
            ("dsh_session_projection", "packages/session/session-projection"),
            ("dsh_agent", "packages/core/agent"),
            ("dsh_session_title", "packages/session/session-title"),
            ("dsh_attachment", "packages/attachment/attachment"),
            ("dsh_compaction_image_offload", "packages/compaction/compaction-image-offload"),
            ("dsh_session_format_catalog", "packages/session/session-format-catalog"),
            ("dsh_session_query", "packages/session-query/session-query"),
            ("dsh_skill", "packages/skill/skill"),
            ("dsh_api_session_controller", "packages/api/session-controller"),
        ),
        forbidden_tokens=("use.rs", "extern \"C\"", "prop_own_value"),
        driver_kind="probe",
        probe_rel="tools/dsh/probes/dsh-session-controller-agent-commands.ts",
        type_probe_rel="tools/dsh/probes/dsh-session-controller-agent-commands-types.ts",
        ts_typeprobe_dts_refs=(
            (
                "vendor/schemastery",
                "@deepseek-ai/schemastery",
                "vendor/schemastery/lib/types/index.d.ts",
            ),
            (
                "vendor/loader",
                "@deepseek-ai/cordis-plugin-loader",
                "vendor/loader/lib/types/index.d.ts",
            ),
            (
                "vendor/include",
                "@deepseek-ai/cordis-plugin-include",
                "vendor/include/lib/types/index.d.ts",
            ),
            (
                "packages/typert/registry",
                "@deepseek-ai/dsh-typert-registry",
                "packages/typert/registry/lib/types/index.d.ts",
            ),
        ),
        pnpm_filters=(
            "@deepseek-ai/cosmokit...",
            "@deepseek-ai/schemastery...",
            "@deepseek-ai/cordis...",
            "@deepseek-ai/dsh-brand...",
            "@deepseek-ai/dsh-util-values...",
            "@deepseek-ai/dsh-scope...",
            "@deepseek-ai/dsh-typert-protocol...",
            "@deepseek-ai/dsh-typert-registry...",
            "@deepseek-ai/dsh-llm...",
            "@deepseek-ai/dsh-session...",
            "@deepseek-ai/dsh-session-projection...",
            "@deepseek-ai/dsh-session-title...",
            "@deepseek-ai/dsh-agent...",
            "@deepseek-ai/dsh-agent-default-model...",
            "@deepseek-ai/dsh-agent-preset-registry...",
            "@deepseek-ai/dsh-attachment...",
            "@deepseek-ai/dsh-client-file-upload...",
            "@deepseek-ai/dsh-workspace...",
            "@deepseek-ai/dsh-session-query...",
            "@deepseek-ai/dsh-subagent...",
            "@deepseek-ai/dsh-api-session-controller...",
        ),
        ts_use_rc_loader=True,
        ts_typeprobe_relaxed_any=True,
        ts_typeprobe_cordis_dts=True,
        ts_typeprobe_node_types=True,
        ts_typeprobe_exact_optional=True,
        ts_node_flags=("--experimental-transform-types",),
        expected_case_steps=(
            ("case_1_agent_errors_resolve_and_dedup", (1, 2)),
            ("case_2_agent_create_reuse_and_conflicts", (1, 2)),
            ("case_3_commands_create_model_rename_and_fork", (1, 2)),
            ("case_4_commands_prompt_queue_attach_and_cancel", (1, 2)),
        ),
    ),
    "227": PlanSpec(
        plan_id="227",
        lock_key="227",
        map_rel="upstream/maps/packages/util/time/src/index.toml",
        target_module="index",
        target_rel="packages/util/time/src/index.at",
        test_rel="packages/util/time/tests/dsh_util_time_core.spec.at",
        upstream_filter="@deepseek-ai/dsh-util-time...",
        upstream_spec_rel="packages/util/time/tests/time.spec.ts",
        extra_upstream_specs=(
            "packages/util/time/tests/instant.spec.ts",
            "packages/util/time/tests/duration.spec.ts",
        ),
        tsconfig_pkg_name="@deepseek-ai/dsh-util-time",
        tsconfig_expected_path="./packages/util/time/src",
        expected_vitest_count=36,
        expected_vitest_pending=0,
        expected_vitest_total_count=36,
        expected_auto_cases=4,
        auto_pac_deps=(
            ("cosmokit", "vendor/cosmokit"),
            ("schemastery", "vendor/schemastery"),
            ("cordis", "vendor/cordis"),
            ("dsh_util_time", "packages/util/time"),
        ),
        forbidden_tokens=("use.rs", "extern \"C\"", "prop_own_value"),
        driver_kind="probe",
        probe_rel="tools/dsh/probes/dsh-util-time-core.ts",
        type_probe_rel="tools/dsh/probes/dsh-util-time-core-types.ts",
        pnpm_filters=(
            "@deepseek-ai/cordis...",
            "@deepseek-ai/dsh-util-time...",
        ),
        ts_use_rc_loader=True,
        ts_typeprobe_relaxed_any=True,
        ts_typeprobe_cordis_dts=True,
        ts_typeprobe_node_types=True,
        ts_typeprobe_exact_optional=True,
        ts_node_flags=("--experimental-transform-types",),
        expected_case_steps=(
            ("case_1_parse_local_and_offset", (1,)),
            ("case_2_four_digit_year_and_format", (1,)),
            ("case_3_timezone_and_resolve_local", (1,)),
            ("case_4_duration_and_recurrence", (1,)),
        ),
    ),
    "228": PlanSpec(
        plan_id="228",
        lock_key="228",
        map_rel="upstream/maps/packages/api/session-controller/src/index.toml",
        target_module="index",
        target_rel="packages/api/session-controller/src/index.at",
        test_rel="packages/api/session-controller/tests/dsh_session_controller.spec.at",
        upstream_filter="@deepseek-ai/dsh-api-session-controller...",
        upstream_spec_rel="packages/api/session-controller/tests/controller.host.spec.ts",
        extra_upstream_specs=(
            "packages/api/session-controller/tests/empty-prompt.host.spec.ts",
            "packages/api/session-controller/tests/remote-access.host.spec.ts",
            "packages/api/session-controller/tests/session-open-workspace-path.host.spec.ts",
            "packages/api/session-controller/tests/session-projections.host.spec.ts",
        ),
        tsconfig_pkg_name="@deepseek-ai/dsh-api-session-controller",
        tsconfig_expected_path="./packages/api/session-controller/src/index.ts",
        expected_vitest_count=64,
        expected_vitest_pending=0,
        expected_vitest_total_count=64,
        expected_auto_cases=4,
        auto_rt_budget=67_108_864,
        auto_pac_deps=(
            ("cosmokit", "vendor/cosmokit"),
            ("schemastery", "vendor/schemastery"),
            ("cordis", "vendor/cordis"),
            ("dsh_brand", "packages/util/brand"),
            ("dsh_error", "packages/util/error"),
            ("dsh_timeout", "packages/util/timeout"),
            ("util_values", "packages/util/values"),
            ("util_crypto", "packages/util/crypto"),
            ("native_command", "packages/util/native-command"),
            ("dsh_util_time", "packages/util/time"),
            ("dsh_scope", "packages/core/scope"),
            ("dsh_typert_protocol", "packages/typert/protocol"),
            ("dsh_llm", "packages/llm/llm"),
            ("dsh_credentials", "packages/credentials/credentials"),
            ("dsh_session", "packages/core/session"),
            ("dsh_fs_patch", "packages/fs/fs-patch"),
            ("dsh_sandbox", "packages/sandbox/sandbox"),
            ("dsh_fs", "packages/fs/fs"),
            ("dsh_client_store", "packages/client/store"),
            ("dsh_api_gateway", "packages/api/gateway"),
            ("dsh_util_workspace_path", "packages/util/workspace-path"),
            ("dsh_session_projection", "packages/session/session-projection"),
            ("dsh_agent", "packages/core/agent"),
            ("dsh_session_title", "packages/session/session-title"),
            ("dsh_attachment", "packages/attachment/attachment"),
            ("dsh_compaction_image_offload", "packages/compaction/compaction-image-offload"),
            ("dsh_session_format_catalog", "packages/session/session-format-catalog"),
            ("dsh_session_query", "packages/session-query/session-query"),
            ("dsh_skill", "packages/skill/skill"),
            ("dsh_api_session_controller", "packages/api/session-controller"),
        ),
        forbidden_tokens=("use.rs", "extern \"C\"", "prop_own_value"),
        driver_kind="probe",
        probe_rel="tools/dsh/probes/dsh-session-controller.ts",
        type_probe_rel="tools/dsh/probes/dsh-session-controller-types.ts",
        ts_typeprobe_dts_refs=(
            (
                "vendor/schemastery",
                "@deepseek-ai/schemastery",
                "vendor/schemastery/lib/types/index.d.ts",
            ),
            (
                "vendor/loader",
                "@deepseek-ai/cordis-plugin-loader",
                "vendor/loader/lib/types/index.d.ts",
            ),
            (
                "vendor/include",
                "@deepseek-ai/cordis-plugin-include",
                "vendor/include/lib/types/index.d.ts",
            ),
            (
                "packages/typert/registry",
                "@deepseek-ai/dsh-typert-registry",
                "packages/typert/registry/lib/types/index.d.ts",
            ),
        ),
        pnpm_filters=(
            "@deepseek-ai/cosmokit...",
            "@deepseek-ai/schemastery...",
            "@deepseek-ai/cordis...",
            "@deepseek-ai/dsh-brand...",
            "@deepseek-ai/dsh-util-time...",
            "@deepseek-ai/dsh-util-values...",
            "@deepseek-ai/dsh-native-command...",
            "@deepseek-ai/dsh-scope...",
            "@deepseek-ai/dsh-typert-protocol...",
            "@deepseek-ai/dsh-typert-registry...",
            "@deepseek-ai/dsh-llm...",
            "@deepseek-ai/dsh-session...",
            "@deepseek-ai/dsh-session-projection...",
            "@deepseek-ai/dsh-session-projection-cache...",
            "@deepseek-ai/dsh-session-title...",
            "@deepseek-ai/dsh-agent...",
            "@deepseek-ai/dsh-agent-default-model...",
            "@deepseek-ai/dsh-agent-preset-registry...",
            "@deepseek-ai/dsh-attachment...",
            "@deepseek-ai/dsh-client-file-upload...",
            "@deepseek-ai/dsh-fs...",
            "@deepseek-ai/dsh-workspace...",
            "@deepseek-ai/dsh-session-query...",
            "@deepseek-ai/dsh-subagent...",
            "@deepseek-ai/dsh-api-remote-access...",
            "@deepseek-ai/dsh-api-session-controller...",
        ),
        ts_use_rc_loader=True,
        ts_typeprobe_relaxed_any=True,
        ts_typeprobe_cordis_dts=True,
        ts_typeprobe_node_types=True,
        ts_typeprobe_exact_optional=True,
        ts_node_flags=("--experimental-transform-types",),
        expected_case_steps=(
            ("case_1_metadata_inject_and_resource_resolver", (1,)),
            ("case_2_list_search_and_default_model", (1,)),
            ("case_3_desktop_path_open_and_apps", (1,)),
            ("case_4_fork_prompt_and_control_filter", (1,)),
        ),
    ),
    "229": PlanSpec(
        plan_id="229",
        lock_key="229",
        map_rel="upstream/maps/packages/api/remotes/src/index.toml",
        target_module="index",
        target_rel="packages/api/remotes/src/index.at",
        test_rel="packages/api/remotes/tests/dsh_api_remotes.spec.at",
        upstream_filter="@deepseek-ai/dsh-api-remotes...",
        upstream_spec_rel="packages/api/remotes/tests/remote-events.host.spec.ts",
        tsconfig_pkg_name="@deepseek-ai/dsh-api-remotes",
        tsconfig_expected_path="./packages/api/remotes/src",
        expected_vitest_count=6,
        expected_vitest_pending=0,
        expected_vitest_total_count=6,
        expected_auto_cases=4,
        auto_pac_deps=(
            ("cosmokit", "vendor/cosmokit"),
            ("schemastery", "vendor/schemastery"),
            ("cordis", "vendor/cordis"),
            ("dsh_scope", "packages/core/scope"),
            ("util_values", "packages/util/values"),
            ("dsh_api_remotes", "packages/api/remotes"),
        ),
        forbidden_tokens=("use.rs", "extern \"C\"", "prop_own_value"),
        driver_kind="probe",
        probe_rel="tools/dsh/probes/dsh-api-remotes.ts",
        type_probe_rel="tools/dsh/probes/dsh-api-remotes-types.ts",
        ts_typeprobe_dts_refs=(
            (
                "vendor/schemastery",
                "@deepseek-ai/schemastery",
                "vendor/schemastery/lib/types/index.d.ts",
            ),
            (
                "packages/interaction/permission-presets",
                "@deepseek-ai/dsh-permission-presets/types",
                "packages/interaction/permission-presets/lib/types/types.d.ts",
            ),
            (
                "packages/web/web",
                "@deepseek-ai/dsh-web/types",
                "packages/web/web/lib/types/types.d.ts",
            ),
        ),
        pnpm_filters=(
            "@deepseek-ai/cosmokit...",
            "@deepseek-ai/cordis...",
            "@deepseek-ai/dsh-deque...",
            "@deepseek-ai/dsh-scope...",
            "@deepseek-ai/dsh-util-values...",
            "@deepseek-ai/dsh-permission-presets...",
            "@deepseek-ai/dsh-web...",
            "@deepseek-ai/dsh-api-remotes...",
        ),
        ts_use_rc_loader=True,
        ts_typeprobe_relaxed_any=True,
        ts_typeprobe_cordis_dts=True,
        ts_typeprobe_node_types=True,
        ts_typeprobe_exact_optional=True,
        ts_node_flags=("--experimental-transform-types",),
        expected_case_steps=(
            ("case_1_allowlist_and_plugin_registration", (1,)),
            ("case_2_emit_forwarding_and_json_validation", (1,)),
            ("case_3_scoped_waterfall_claim_delegate_reject", (1,)),
            ("case_4_queue_withdrawal_and_cleanup", (1,)),
        ),
    ),
    "230": PlanSpec(
        plan_id="230",
        lock_key="230",
        map_rel="upstream/maps/packages/client/connection/src/browser-auth.toml",
        target_module="browser_auth",
        target_rel="packages/client/connection/src/browser_auth.at",
        test_rel="packages/client/connection/tests/dsh_client_connection_core.spec.at",
        upstream_filter="@deepseek-ai/dsh-client-connection...",
        upstream_spec_rel="packages/client/connection/tests/browser-auth.host.spec.ts",
        extra_upstream_specs=(
            "packages/client/connection/tests/loopback-hostname.client.spec.ts",
            "packages/client/connection/tests/recovery-config.client.spec.ts",
            "packages/client/connection/tests/rpc-schema.host.spec.ts",
            "packages/client/connection/tests/api-request-trust.host.spec.ts",
        ),
        tsconfig_pkg_name="@deepseek-ai/dsh-client-connection",
        tsconfig_expected_path="./packages/client/connection/src",
        expected_vitest_count=39,
        expected_vitest_pending=0,
        expected_vitest_total_count=39,
        expected_auto_cases=4,
        auto_pac_deps=(
            ("cosmokit", "vendor/cosmokit"),
            ("schemastery", "vendor/schemastery"),
            ("cordis", "vendor/cordis"),
            ("dsh_brand", "packages/util/brand"),
            ("dsh_timeout", "packages/util/timeout"),
            ("dsh_scope", "packages/core/scope"),
            ("dsh_credentials", "packages/credentials/credentials"),
            ("dsh_client_connection", "packages/client/connection"),
        ),
        forbidden_tokens=("use.rs", "extern \"C\"", "prop_own_value"),
        driver_kind="probe",
        probe_rel="tools/dsh/probes/dsh-client-connection-core.ts",
        type_probe_rel="tools/dsh/probes/dsh-client-connection-core-types.ts",
        ts_typeprobe_dts_refs=(
            (
                "vendor/schemastery",
                "@deepseek-ai/schemastery",
                "vendor/schemastery/lib/types/index.d.ts",
            ),
        ),
        pnpm_filters=(
            "@deepseek-ai/cosmokit...",
            "@deepseek-ai/schemastery...",
            "@deepseek-ai/cordis...",
            "@deepseek-ai/dsh-brand...",
            "@deepseek-ai/dsh-scope...",
            "@deepseek-ai/dsh-credentials...",
            "@deepseek-ai/dsh-typert-protocol...",
            "@deepseek-ai/dsh-client-connection...",
        ),
        ts_use_rc_loader=True,
        ts_typeprobe_relaxed_any=True,
        ts_typeprobe_cordis_dts=True,
        ts_typeprobe_node_types=True,
        ts_typeprobe_exact_optional=True,
        ts_node_flags=("--experimental-transform-types",),
        expected_case_steps=(
            ("case_1_protocol_loopback_recovery", (1,)),
            ("case_2_rpc_schema_and_peer", (1,)),
            ("case_3_api_request_trust", (1,)),
            ("case_4_browser_auth_crypto_and_cookies", (1,)),
        ),
    ),
    "231": PlanSpec(
        plan_id="231",
        lock_key="231",
        map_rel="upstream/maps/packages/client/connection/src/index.toml",
        target_module="index",
        target_rel="packages/client/connection/src/index.at",
        test_rel="packages/client/connection/tests/dsh_client_connection_host.spec.at",
        upstream_filter="@deepseek-ai/dsh-client-connection...",
        upstream_spec_rel="packages/client/connection/tests/node-half.host.spec.ts",
        extra_upstream_specs=(
            "packages/client/connection/tests/binary-rpc.host.spec.ts",
            "packages/client/connection/tests/fetch-routes.host.spec.ts",
            "packages/client/connection/tests/http-bridge.host.spec.ts",
        ),
        tsconfig_pkg_name="@deepseek-ai/dsh-client-connection",
        tsconfig_expected_path="./packages/client/connection/src",
        expected_vitest_count=85,
        expected_vitest_pending=0,
        expected_vitest_total_count=85,
        vitest_extra_args=("--testTimeout=60000", "--no-file-parallelism", "--maxWorkers=1"),
        expected_auto_cases=4,
        auto_pac_deps=(
            ("cosmokit", "vendor/cosmokit"),
            ("schemastery", "vendor/schemastery"),
            ("cordis", "vendor/cordis"),
            ("dsh_brand", "packages/util/brand"),
            ("dsh_timeout", "packages/util/timeout"),
            ("dsh_scope", "packages/core/scope"),
            ("dsh_credentials", "packages/credentials/credentials"),
            ("dsh_client_connection", "packages/client/connection"),
        ),
        forbidden_tokens=("use.rs", "extern \"C\"", "prop_own_value"),
        driver_kind="probe",
        probe_rel="tools/dsh/probes/dsh-client-connection-host.ts",
        type_probe_rel="tools/dsh/probes/dsh-client-connection-host-types.ts",
        ts_typeprobe_dts_refs=(
            (
                "vendor/schemastery",
                "@deepseek-ai/schemastery",
                "vendor/schemastery/lib/types/index.d.ts",
            ),
        ),
        pnpm_filters=(
            "@deepseek-ai/cosmokit...",
            "@deepseek-ai/schemastery...",
            "@deepseek-ai/cordis...",
            "@deepseek-ai/dsh-brand...",
            "@deepseek-ai/dsh-scope...",
            "@deepseek-ai/dsh-credentials...",
            "@deepseek-ai/dsh-typert-protocol...",
            "@deepseek-ai/dsh-attachment...",
            "@deepseek-ai/dsh-host-webserver...",
            "@deepseek-ai/dsh-client-connection...",
        ),
        ts_use_rc_loader=True,
        ts_typeprobe_relaxed_any=True,
        ts_typeprobe_cordis_dts=True,
        ts_typeprobe_node_types=True,
        ts_typeprobe_exact_optional=True,
        ts_node_flags=("--experimental-transform-types",),
        expected_case_steps=(
            ("case_1_http_bridge_buffered_streaming_backpressure", (1,)),
            ("case_2_rpc_host_channels_interceptors_and_binary", (1,)),
            ("case_3_fetch_routes_and_peer_admission", (1,)),
            ("case_4_plugin_apply_config_and_wiring", (1,)),
        ),
    ),
    "232": PlanSpec(
        plan_id="232",
        lock_key="232",
        map_rel="upstream/maps/packages/client/connection/src/client/index.toml",
        target_module="index",
        target_rel="packages/client/connection/src/client/index.at",
        test_rel="packages/client/connection/tests/dsh_client_connection_client.spec.at",
        upstream_filter="@deepseek-ai/dsh-client-connection...",
        upstream_spec_rel="packages/client/connection/tests/connection.client.spec.ts",
        extra_upstream_specs=(
            "packages/client/connection/tests/api-helpers.client.spec.ts",
            "packages/client/connection/tests/client-apply.client.spec.ts",
            "packages/client/connection/tests/generation.client.spec.ts",
            "packages/client/connection/tests/socket.client.spec.ts",
        ),
        tsconfig_pkg_name="@deepseek-ai/dsh-client-connection",
        tsconfig_expected_path="./packages/client/connection/src",
        expected_vitest_count=64,
        expected_vitest_pending=0,
        expected_vitest_total_count=64,
        vitest_extra_args=("--testTimeout=60000", "--no-file-parallelism", "--maxWorkers=1"),
        expected_auto_cases=4,
        auto_pac_deps=(
            ("cosmokit", "vendor/cosmokit"),
            ("schemastery", "vendor/schemastery"),
            ("cordis", "vendor/cordis"),
            ("dsh_brand", "packages/util/brand"),
            ("dsh_timeout", "packages/util/timeout"),
            ("dsh_scope", "packages/core/scope"),
            ("dsh_credentials", "packages/credentials/credentials"),
            ("dsh_client_connection", "packages/client/connection"),
        ),
        forbidden_tokens=("use.rs", "extern \"C\"", "prop_own_value"),
        driver_kind="probe",
        probe_rel="tools/dsh/probes/dsh-client-connection-client.ts",
        type_probe_rel="tools/dsh/probes/dsh-client-connection-client-types.ts",
        ts_typeprobe_dts_refs=(
            (
                "vendor/schemastery",
                "@deepseek-ai/schemastery",
                "vendor/schemastery/lib/types/index.d.ts",
            ),
        ),
        pnpm_filters=(
            "@deepseek-ai/cosmokit...",
            "@deepseek-ai/schemastery...",
            "@deepseek-ai/cordis...",
            "@deepseek-ai/dsh-brand...",
            "@deepseek-ai/dsh-scope...",
            "@deepseek-ai/dsh-credentials...",
            "@deepseek-ai/dsh-typert-protocol...",
            "@deepseek-ai/dsh-attachment...",
            "@deepseek-ai/dsh-host-webserver...",
            "@deepseek-ai/dsh-client-connection...",
        ),
        ts_use_rc_loader=True,
        ts_typeprobe_relaxed_any=True,
        ts_typeprobe_cordis_dts=True,
        ts_typeprobe_node_types=True,
        ts_typeprobe_exact_optional=True,
        ts_node_flags=("--experimental-transform-types",),
        expected_case_steps=(
            ("case_1_random_uuid_api_and_socket", (1,)),
            ("case_2_client_rpc_json_binary_and_open", (1,)),
            ("case_3_connection_controller_recovery_and_timers", (1,)),
            ("case_4_install_connection_and_apply", (1,)),
        ),
    ),
    "233": PlanSpec(
        plan_id="233",
        lock_key="233",
        map_rel="upstream/maps/packages/client/file-upload/src/index.toml",
        target_module="index",
        target_rel="packages/client/file-upload/src/index.at",
        test_rel="packages/client/file-upload/tests/dsh_client_file_upload.spec.at",
        upstream_filter="@deepseek-ai/dsh-client-file-upload...",
        upstream_spec_rel="packages/client/file-upload/tests/file-upload-http.host.spec.ts",
        extra_upstream_specs=("packages/client/file-upload/tests/file-upload.client.spec.ts",),
        tsconfig_pkg_name="@deepseek-ai/dsh-client-file-upload",
        tsconfig_expected_path="./packages/client/file-upload/src",
        expected_vitest_count=20,
        expected_vitest_pending=0,
        expected_vitest_total_count=20,
        vitest_extra_args=("--testTimeout=60000", "--no-file-parallelism", "--maxWorkers=1"),
        expected_auto_cases=4,
        auto_pac_deps=(
            ("cosmokit", "vendor/cosmokit"),
            ("schemastery", "vendor/schemastery"),
            ("cordis", "vendor/cordis"),
            ("dsh_brand", "packages/util/brand"),
            ("dsh_timeout", "packages/util/timeout"),
            ("dsh_scope", "packages/core/scope"),
            ("dsh_credentials", "packages/credentials/credentials"),
            ("dsh_util_crypto", "packages/util/crypto"),
            ("dsh_typert_protocol", "packages/typert/protocol"),
            ("dsh_client_connection", "packages/client/connection"),
            ("dsh_client_file_upload", "packages/client/file-upload"),
        ),
        forbidden_tokens=("use.rs", "extern \"C\"", "prop_own_value"),
        driver_kind="probe",
        probe_rel="tools/dsh/probes/dsh-client-file-upload.ts",
        type_probe_rel="tools/dsh/probes/dsh-client-file-upload-types.ts",
        ts_typeprobe_dts_refs=(
            (
                "vendor/schemastery",
                "@deepseek-ai/schemastery",
                "vendor/schemastery/lib/types/index.d.ts",
            ),
        ),
        pnpm_filters=(
            "@deepseek-ai/cosmokit...",
            "@deepseek-ai/schemastery...",
            "@deepseek-ai/cordis...",
            "@deepseek-ai/dsh-brand...",
            "@deepseek-ai/dsh-scope...",
            "@deepseek-ai/dsh-credentials...",
            "@deepseek-ai/dsh-util-crypto...",
            "@deepseek-ai/dsh-typert-protocol...",
            "@deepseek-ai/dsh-attachment...",
            "@deepseek-ai/dsh-commands...",
            "@deepseek-ai/dsh-session...",
            "@deepseek-ai/dsh-agent...",
            "@deepseek-ai/dsh-client-connection...",
            "@deepseek-ai/dsh-client-file-upload...",
        ),
        ts_use_rc_loader=True,
        ts_typeprobe_relaxed_any=True,
        ts_typeprobe_cordis_dts=True,
        ts_typeprobe_node_types=True,
        ts_typeprobe_exact_optional=True,
        ts_node_flags=("--experimental-transform-types",),
        expected_case_steps=(
            ("case_1_protocol_and_http_route", (1,)),
            ("case_2_file_uploads_service_receipts_and_guards", (1,)),
            ("case_3_file_upload_worker_blob_and_stream", (1,)),
            ("case_4_file_upload_runtime_and_validators", (1,)),
        ),
    ),
    "267": PlanSpec(
        plan_id="267",
        lock_key="267",
        map_rel="upstream/maps/packages/goal/command-goal/src/index.toml",
        target_module="index",
        target_rel="packages/goal/command-goal/src/index.at",
        test_rel="packages/goal/command-goal/tests/dsh_command_goal.spec.at",
        upstream_filter="@deepseek-ai/dsh-command-goal...",
        upstream_spec_rel="packages/goal/command-goal/tests/command-goal.spec.ts",
        tsconfig_pkg_name="@deepseek-ai/dsh-command-goal",
        tsconfig_expected_path="./packages/goal/command-goal/src",
        expected_vitest_count=13,
        expected_vitest_pending=0,
        expected_vitest_total_count=13,
        vitest_extra_args=("--testTimeout=60000", "--no-file-parallelism", "--maxWorkers=1"),
        expected_auto_cases=3,
        auto_rt_budget=33_554_432,
        auto_pac_deps=(
            ("cosmokit", "vendor/cosmokit"),
            ("schemastery", "vendor/schemastery"),
            ("cordis", "vendor/cordis"),
            ("dsh_brand", "packages/util/brand"),
            ("dsh_error", "packages/util/error"),
            ("dsh_timeout", "packages/util/timeout"),
            ("util_values", "packages/util/values"),
            ("util_crypto", "packages/util/crypto"),
            ("dsh_typert_protocol", "packages/typert/protocol"),
            ("dsh_scope", "packages/core/scope"),
            ("dsh_llm", "packages/llm/llm"),
            ("dsh_session", "packages/core/session"),
            ("dsh_session_projection", "packages/session/session-projection"),
            ("dsh_agent", "packages/core/agent"),
            ("dsh_attachment", "packages/attachment/attachment"),
            ("dsh_commands", "packages/interaction/commands"),
            ("dsh_goal", "packages/goal/goal"),
            ("dsh_command_goal", "packages/goal/command-goal"),
        ),
        forbidden_tokens=("use.rs", "extern \"C\"", "prop_own_value"),
        driver_kind="probe",
        probe_rel="tools/dsh/probes/dsh-command-goal.ts",
        type_probe_rel="tools/dsh/probes/dsh-command-goal-types.ts",
        ts_typeprobe_dts_refs=(
            (
                "vendor/schemastery",
                "@deepseek-ai/schemastery",
                "vendor/schemastery/lib/types/index.d.ts",
            ),
            (
                "vendor/loader",
                "@deepseek-ai/cordis-plugin-loader",
                "vendor/loader/lib/types/index.d.ts",
            ),
            (
                "vendor/include",
                "@deepseek-ai/cordis-plugin-include",
                "vendor/include/lib/types/index.d.ts",
            ),
        ),
        pnpm_filters=(
            "@deepseek-ai/cosmokit...",
            "@deepseek-ai/schemastery...",
            "@deepseek-ai/cordis...",
            "@deepseek-ai/dsh-commands...",
            "@deepseek-ai/dsh-goal...",
            "@deepseek-ai/dsh-llm...",
            "@deepseek-ai/dsh-command-goal...",
        ),
        ts_use_rc_loader=True,
        ts_typeprobe_relaxed_any=False,
        ts_typeprobe_cordis_dts=True,
        ts_typeprobe_node_types=True,
        ts_typeprobe_exact_optional=True,
        ts_node_flags=("--experimental-transform-types",),
        expected_case_steps=(
            ("case_1_registration_and_show", (1,)),
            ("case_2_create_edit_pause_resume_clear", (1,)),
            ("case_3_attachments_and_missing_goal", (1,)),
        ),
    ),
    "268": PlanSpec(
        plan_id="268",
        lock_key="268",
        map_rel="upstream/maps/packages/goal/tool-goal/src/index.toml",
        target_module="index",
        target_rel="packages/goal/tool-goal/src/index.at",
        test_rel="packages/goal/tool-goal/tests/dsh_tool_goal.spec.at",
        upstream_filter="@deepseek-ai/dsh-tool-goal...",
        upstream_spec_rel="packages/goal/tool-goal/tests/tool-goal.spec.ts",
        tsconfig_pkg_name="@deepseek-ai/dsh-tool-goal",
        tsconfig_expected_path="./packages/goal/tool-goal/src",
        expected_vitest_count=30,
        expected_vitest_pending=0,
        expected_vitest_total_count=30,
        vitest_extra_args=("--testTimeout=60000", "--no-file-parallelism", "--maxWorkers=1"),
        expected_auto_cases=3,
        auto_rt_budget=33_554_432,
        auto_pac_deps=(
            ("cosmokit", "vendor/cosmokit"),
            ("schemastery", "vendor/schemastery"),
            ("cordis", "vendor/cordis"),
            ("dsh_brand", "packages/util/brand"),
            ("dsh_error", "packages/util/error"),
            ("dsh_timeout", "packages/util/timeout"),
            ("util_values", "packages/util/values"),
            ("util_crypto", "packages/util/crypto"),
            ("dsh_typert_protocol", "packages/typert/protocol"),
            ("dsh_scope", "packages/core/scope"),
            ("dsh_llm", "packages/llm/llm"),
            ("dsh_session", "packages/core/session"),
            ("dsh_session_projection", "packages/session/session-projection"),
            ("dsh_agent", "packages/core/agent"),
            ("dsh_tools", "packages/core/tools"),
            ("dsh_goal", "packages/goal/goal"),
            ("dsh_tool_goal", "packages/goal/tool-goal"),
        ),
        forbidden_tokens=("use.rs", "extern \"C\"", "prop_own_value"),
        driver_kind="probe",
        probe_rel="tools/dsh/probes/dsh-tool-goal.ts",
        type_probe_rel="tools/dsh/probes/dsh-tool-goal-types.ts",
        ts_typeprobe_dts_refs=(
            (
                "vendor/schemastery",
                "@deepseek-ai/schemastery",
                "vendor/schemastery/lib/types/index.d.ts",
            ),
            (
                "vendor/loader",
                "@deepseek-ai/cordis-plugin-loader",
                "vendor/loader/lib/types/index.d.ts",
            ),
            (
                "vendor/include",
                "@deepseek-ai/cordis-plugin-include",
                "vendor/include/lib/types/index.d.ts",
            ),
        ),
        pnpm_filters=(
            "@deepseek-ai/cosmokit...",
            "@deepseek-ai/schemastery...",
            "@deepseek-ai/cordis...",
            "@deepseek-ai/dsh-agent...",
            "@deepseek-ai/dsh-goal...",
            "@deepseek-ai/dsh-llm...",
            "@deepseek-ai/dsh-session...",
            "@deepseek-ai/dsh-system-prompt...",
            "@deepseek-ai/dsh-tools...",
            "@deepseek-ai/dsh-tool-goal...",
        ),
        ts_use_rc_loader=True,
        ts_typeprobe_relaxed_any=False,
        ts_typeprobe_cordis_dts=True,
        ts_typeprobe_node_types=True,
        ts_typeprobe_exact_optional=True,
        ts_node_flags=("--experimental-transform-types",),
        expected_case_steps=(
            ("case_1_wrapup_and_metadata", (1,)),
            ("case_2_create_and_get_goal", (1,)),
            ("case_3_goal_round_complete_and_threshold", (1,)),
        ),
    ),
    "269": PlanSpec(
        plan_id="269",
        lock_key="269",
        map_rel="upstream/maps/packages/context/file-reference-local/src/index.toml",
        target_module="index",
        target_rel="packages/context/file-reference-local/src/index.at",
        test_rel="packages/context/file-reference-local/tests/dsh_file_reference_local.spec.at",
        upstream_filter="@deepseek-ai/dsh-file-reference-local...",
        upstream_spec_rel="packages/context/file-reference-local/tests/search.spec.ts",
        extra_upstream_specs=(
            "packages/context/file-reference-local/tests/service.spec.ts",
        ),
        tsconfig_pkg_name="@deepseek-ai/dsh-file-reference-local",
        tsconfig_expected_path="./packages/context/file-reference-local/src",
        expected_vitest_count=19 if sys.platform == "win32" else 20,
        expected_vitest_pending=1 if sys.platform == "win32" else 0,
        expected_vitest_total_count=20,
        vitest_extra_args=("--testTimeout=60000", "--no-file-parallelism", "--maxWorkers=1"),
        expected_auto_cases=3,
        auto_rt_budget=33_554_432,
        auto_pac_deps=(
            ("cosmokit", "vendor/cosmokit"),
            ("schemastery", "vendor/schemastery"),
            ("cordis", "vendor/cordis"),
            ("dsh_file_reference", "packages/context/file-reference"),
            ("dsh_file_reference_local", "packages/context/file-reference-local"),
        ),
        forbidden_tokens=("use.rs", "extern \"C\"", "prop_own_value"),
        driver_kind="probe",
        probe_rel="tools/dsh/probes/dsh-file-reference-local.ts",
        type_probe_rel="tools/dsh/probes/dsh-file-reference-local-types.ts",
        ts_typeprobe_dts_refs=(
            (
                "vendor/schemastery",
                "@deepseek-ai/schemastery",
                "vendor/schemastery/lib/types/index.d.ts",
            ),
            (
                "vendor/loader",
                "@deepseek-ai/cordis-plugin-loader",
                "vendor/loader/lib/types/index.d.ts",
            ),
            (
                "vendor/include",
                "@deepseek-ai/cordis-plugin-include",
                "vendor/include/lib/types/index.d.ts",
            ),
        ),
        pnpm_filters=(
            "@deepseek-ai/cosmokit...",
            "@deepseek-ai/schemastery...",
            "@deepseek-ai/cordis...",
            "@deepseek-ai/dsh-file-reference...",
            "@deepseek-ai/dsh-working-directory...",
            "@deepseek-ai/dsh-agent...",
            "@deepseek-ai/dsh-tools...",
            "@deepseek-ai/dsh-file-reference-local...",
        ),
        ts_use_rc_loader=True,
        ts_typeprobe_relaxed_any=False,
        ts_typeprobe_cordis_dts=True,
        ts_typeprobe_node_types=True,
        ts_typeprobe_exact_optional=True,
        ts_node_flags=("--experimental-transform-types",),
        expected_case_steps=(
            ("case_1_defaults_and_prompt", (1,)),
            ("case_2_global_search_and_ranking", (1,)),
            ("case_3_directory_query_and_dispose", (1,)),
        ),
    ),
    "270": PlanSpec(
        plan_id="270",
        lock_key="270",
        map_rel="upstream/maps/packages/context/harness-dev-context/src/index.toml",
        target_module="index",
        target_rel="packages/context/harness-dev-context/src/index.at",
        test_rel="packages/context/harness-dev-context/tests/dsh_harness_dev_context.spec.at",
        upstream_filter="@deepseek-ai/dsh-harness-dev-context...",
        upstream_spec_rel="packages/context/harness-dev-context/tests/harness-dev-context.spec.ts",
        tsconfig_pkg_name="@deepseek-ai/dsh-harness-dev-context",
        tsconfig_expected_path="./packages/context/harness-dev-context/src",
        expected_vitest_count=7,
        vitest_extra_args=("--testTimeout=60000", "--no-file-parallelism", "--maxWorkers=1"),
        expected_auto_cases=3,
        auto_rt_budget=33_554_432,
        auto_pac_deps=(
            ("cosmokit", "vendor/cosmokit"),
            ("schemastery", "vendor/schemastery"),
            ("cordis", "vendor/cordis"),
            ("dsh_harness_dev_context", "packages/context/harness-dev-context"),
        ),
        forbidden_tokens=("use.rs", "extern \"C\"", "prop_own_value"),
        driver_kind="probe",
        probe_rel="tools/dsh/probes/dsh-harness-dev-context.ts",
        type_probe_rel="tools/dsh/probes/dsh-harness-dev-context-types.ts",
        ts_typeprobe_dts_refs=(
            (
                "vendor/schemastery",
                "@deepseek-ai/schemastery",
                "vendor/schemastery/lib/types/index.d.ts",
            ),
            (
                "vendor/loader",
                "@deepseek-ai/cordis-plugin-loader",
                "vendor/loader/lib/types/index.d.ts",
            ),
            (
                "vendor/include",
                "@deepseek-ai/cordis-plugin-include",
                "vendor/include/lib/types/index.d.ts",
            ),
        ),
        pnpm_filters=(
            "@deepseek-ai/cosmokit...",
            "@deepseek-ai/cordis...",
            "@deepseek-ai/dsh-agent...",
            "@deepseek-ai/dsh-session...",
            "@deepseek-ai/dsh-session-projection...",
            "@deepseek-ai/dsh-system-prompt...",
            "@deepseek-ai/dsh-web-app...",
            "@deepseek-ai/dsh-harness-dev-context...",
        ),
        ts_use_rc_loader=True,
        ts_typeprobe_relaxed_any=False,
        ts_typeprobe_cordis_dts=True,
        ts_typeprobe_node_types=True,
        ts_typeprobe_exact_optional=True,
        ts_node_flags=("--experimental-transform-types",),
        expected_case_steps=(
            ("case_1_fresh_registrations", (1,)),
            ("case_2_legacy_projection_fold", (1,)),
            ("case_3_dispose_idempotent", (1,)),
        ),
    ),
    "271": PlanSpec(
        plan_id="271",
        lock_key="271",
        map_rel="upstream/maps/packages/context/tmux-context/src/index.toml",
        target_module="index",
        target_rel="packages/context/tmux-context/src/index.at",
        test_rel="packages/context/tmux-context/tests/dsh_tmux_context.spec.at",
        upstream_filter="@deepseek-ai/dsh-tmux-context...",
        upstream_spec_rel="packages/context/tmux-context/tests/tmux-context.spec.ts",
        tsconfig_pkg_name="@deepseek-ai/dsh-tmux-context",
        tsconfig_expected_path="./packages/context/tmux-context/src",
        expected_vitest_count=21,
        vitest_extra_args=("--testTimeout=60000", "--no-file-parallelism", "--maxWorkers=1"),
        expected_auto_cases=3,
        auto_rt_budget=33_554_432,
        auto_pac_deps=(
            ("cosmokit", "vendor/cosmokit"),
            ("schemastery", "vendor/schemastery"),
            ("cordis", "vendor/cordis"),
            ("dsh_brand", "packages/util/brand"),
            ("dsh_error", "packages/util/error"),
            ("dsh_timeout", "packages/util/timeout"),
            ("util_values", "packages/util/values"),
            ("util_crypto", "packages/util/crypto"),
            ("dsh_typert_protocol", "packages/typert/protocol"),
            ("dsh_scope", "packages/core/scope"),
            ("dsh_llm", "packages/llm/llm"),
            ("dsh_tmux_context", "packages/context/tmux-context"),
        ),
        forbidden_tokens=("use.rs", "extern \"C\"", "prop_own_value"),
        driver_kind="probe",
        probe_rel="tools/dsh/probes/dsh-tmux-context.ts",
        type_probe_rel="tools/dsh/probes/dsh-tmux-context-types.ts",
        ts_typeprobe_dts_refs=(
            (
                "vendor/schemastery",
                "@deepseek-ai/schemastery",
                "vendor/schemastery/lib/types/index.d.ts",
            ),
            (
                "vendor/loader",
                "@deepseek-ai/cordis-plugin-loader",
                "vendor/loader/lib/types/index.d.ts",
            ),
            (
                "vendor/include",
                "@deepseek-ai/cordis-plugin-include",
                "vendor/include/lib/types/index.d.ts",
            ),
        ),
        pnpm_filters=(
            "@deepseek-ai/cosmokit...",
            "@deepseek-ai/schemastery...",
            "@deepseek-ai/cordis...",
            "@deepseek-ai/dsh-agent...",
            "@deepseek-ai/dsh-session...",
            "@deepseek-ai/dsh-session-projection...",
            "@deepseek-ai/dsh-shell...",
            "@deepseek-ai/dsh-llm...",
            "@deepseek-ai/dsh-tmux-context...",
        ),
        ts_use_rc_loader=True,
        ts_typeprobe_relaxed_any=False,
        ts_typeprobe_cordis_dts=True,
        ts_typeprobe_node_types=True,
        ts_typeprobe_exact_optional=True,
        ts_node_flags=("--experimental-transform-types",),
        expected_case_steps=(
            ("case_1_inject_and_dedup", (1,)),
            ("case_2_noop_paths", (1,)),
            ("case_3_config_and_resilience", (1,)),
        ),
    ),
    "272": PlanSpec(
        plan_id="272",
        lock_key="272",
        map_rel="upstream/maps/packages/host/frontend-static/src/index.toml",
        target_module="index",
        target_rel="packages/host/frontend-static/src/index.at",
        test_rel="packages/host/frontend-static/tests/dsh_host_frontend_static.spec.at",
        upstream_filter="@deepseek-ai/dsh-host-frontend-static...",
        upstream_spec_rel="packages/host/frontend-static/tests/frontend-static.spec.ts",
        tsconfig_pkg_name="@deepseek-ai/dsh-host-frontend-static",
        tsconfig_expected_path="./packages/host/frontend-static/src",
        expected_vitest_count=3,
        vitest_extra_args=("--testTimeout=60000", "--no-file-parallelism", "--maxWorkers=1"),
        expected_auto_cases=3,
        auto_rt_budget=33_554_432,
        auto_pac_deps=(
            ("cosmokit", "vendor/cosmokit"),
            ("schemastery", "vendor/schemastery"),
            ("cordis", "vendor/cordis"),
            ("dsh_host_frontend_static", "packages/host/frontend-static"),
        ),
        forbidden_tokens=("use.rs", "extern \"C\"", "prop_own_value"),
        driver_kind="probe",
        probe_rel="tools/dsh/probes/dsh-host-frontend-static.ts",
        type_probe_rel="tools/dsh/probes/dsh-host-frontend-static-types.ts",
        ts_typeprobe_dts_refs=(
            (
                "vendor/schemastery",
                "@deepseek-ai/schemastery",
                "vendor/schemastery/lib/types/index.d.ts",
            ),
            (
                "vendor/loader",
                "@deepseek-ai/cordis-plugin-loader",
                "vendor/loader/lib/types/index.d.ts",
            ),
            (
                "vendor/include",
                "@deepseek-ai/cordis-plugin-include",
                "vendor/include/lib/types/index.d.ts",
            ),
        ),
        pnpm_filters=(
            "@deepseek-ai/cosmokit...",
            "@deepseek-ai/schemastery...",
            "@deepseek-ai/cordis...",
            "@deepseek-ai/cordis-plugin-loader...",
            "@deepseek-ai/dsh-client-connection...",
            "@deepseek-ai/dsh-credentials-local...",
            "@deepseek-ai/dsh-host-webserver...",
            "@deepseek-ai/dsh-host-frontend-static...",
        ),
        ts_use_rc_loader=True,
        ts_typeprobe_relaxed_any=False,
        ts_typeprobe_cordis_dts=True,
        ts_typeprobe_node_types=True,
        ts_typeprobe_exact_optional=True,
        ts_node_flags=("--experimental-transform-types",),
        expected_case_steps=(
            ("case_1_index_and_auth", (1,)),
            ("case_2_assets_mime_and_etag", (1,)),
            ("case_3_traversal_and_miss", (1,)),
        ),
    ),
    "273": PlanSpec(
        plan_id="273",
        lock_key="273",
        map_rel="upstream/maps/packages/host/product-telemetry-otel/src/index.toml",
        target_module="index",
        target_rel="packages/host/product-telemetry-otel/src/index.at",
        test_rel="packages/host/product-telemetry-otel/tests/dsh_host_product_telemetry_otel.spec.at",
        upstream_filter="@deepseek-ai/dsh-host-product-telemetry-otel...",
        upstream_spec_rel="packages/host/product-telemetry-otel/tests/telemetry.spec.ts",
        tsconfig_pkg_name="@deepseek-ai/dsh-host-product-telemetry-otel",
        tsconfig_expected_path="./packages/host/product-telemetry-otel/src",
        expected_vitest_count=27,
        vitest_extra_args=("--testTimeout=60000", "--no-file-parallelism", "--maxWorkers=1"),
        expected_auto_cases=3,
        auto_rt_budget=33_554_432,
        auto_pac_deps=(
            ("cosmokit", "vendor/cosmokit"),
            ("schemastery", "vendor/schemastery"),
            ("cordis", "vendor/cordis"),
            ("dsh_host_product_telemetry_otel", "packages/host/product-telemetry-otel"),
        ),
        forbidden_tokens=("use.rs", "extern \"C\"", "prop_own_value"),
        driver_kind="probe",
        probe_rel="tools/dsh/probes/dsh-host-product-telemetry-otel.ts",
        type_probe_rel="tools/dsh/probes/dsh-host-product-telemetry-otel-types.ts",
        ts_typeprobe_dts_refs=(
            (
                "vendor/schemastery",
                "@deepseek-ai/schemastery",
                "vendor/schemastery/lib/types/index.d.ts",
            ),
            (
                "vendor/loader",
                "@deepseek-ai/cordis-plugin-loader",
                "vendor/loader/lib/types/index.d.ts",
            ),
            (
                "vendor/include",
                "@deepseek-ai/cordis-plugin-include",
                "vendor/include/lib/types/index.d.ts",
            ),
        ),
        pnpm_filters=(
            "@deepseek-ai/cosmokit...",
            "@deepseek-ai/schemastery...",
            "@deepseek-ai/cordis...",
            "@deepseek-ai/cordis-plugin-loader...",
            "@deepseek-ai/dsh-otel...",
            "@deepseek-ai/dsh-host-product-telemetry-otel...",
        ),
        ts_use_rc_loader=True,
        ts_typeprobe_relaxed_any=False,
        ts_typeprobe_cordis_dts=True,
        ts_typeprobe_node_types=True,
        ts_typeprobe_exact_optional=True,
        ts_node_flags=("--experimental-transform-types",),
        expected_case_steps=(
            ("case_1_reporter_config_and_emit", (1,)),
            ("case_2_compression_variants", (1,)),
            ("case_3_validation_errors", (1,)),
        ),
    ),
    "274": PlanSpec(
        plan_id="274",
        lock_key="274",
        map_rel="upstream/maps/packages/llm/plugin-package-inventory-deepseek/src/index.toml",
        target_module="index",
        target_rel="packages/llm/plugin-package-inventory-deepseek/src/index.at",
        test_rel="packages/llm/plugin-package-inventory-deepseek/tests/dsh_plugin_package_inventory_deepseek.spec.at",
        upstream_filter="@deepseek-ai/dsh-plugin-package-inventory-deepseek...",
        upstream_spec_rel="packages/llm/plugin-package-inventory-deepseek/tests/inventory.spec.ts",
        extra_upstream_specs=(
            "packages/llm/plugin-package-inventory-deepseek/tests/private-package-composition.spec.ts",
        ),
        tsconfig_pkg_name="@deepseek-ai/dsh-plugin-package-inventory-deepseek",
        tsconfig_expected_path="./packages/llm/plugin-package-inventory-deepseek/src",
        expected_vitest_count=48,
        vitest_extra_args=("--testTimeout=60000", "--no-file-parallelism", "--maxWorkers=1"),
        expected_auto_cases=3,
        auto_rt_budget=33_554_432,
        auto_pac_deps=(
            ("cosmokit", "vendor/cosmokit"),
            ("schemastery", "vendor/schemastery"),
            ("cordis", "vendor/cordis"),
            ("brand", "packages/util/brand"),
            ("dsh_plugin_package_inventory_deepseek", "packages/llm/plugin-package-inventory-deepseek"),
        ),
        forbidden_tokens=("use.rs", "extern \"C\"", "prop_own_value"),
        driver_kind="probe",
        probe_rel="tools/dsh/probes/dsh-plugin-package-inventory-deepseek.ts",
        type_probe_rel="tools/dsh/probes/dsh-plugin-package-inventory-deepseek-types.ts",
        ts_typeprobe_dts_refs=(
            (
                "vendor/schemastery",
                "@deepseek-ai/schemastery",
                "vendor/schemastery/lib/types/index.d.ts",
            ),
            (
                "vendor/loader",
                "@deepseek-ai/cordis-plugin-loader",
                "vendor/loader/lib/types/index.d.ts",
            ),
            (
                "vendor/include",
                "@deepseek-ai/cordis-plugin-include",
                "vendor/include/lib/types/index.d.ts",
            ),
            (
                "packages/llm/deepseek-llm-api-extensions",
                "@deepseek-ai/dsh-deepseek-llm-api-extensions",
                "packages/llm/deepseek-llm-api-extensions/lib/types/index.d.ts",
            ),
            (
                "packages/llm/deepseek-llm-api-extensions",
                "@deepseek-ai/dsh-deepseek-llm-api-extensions/types",
                "packages/llm/deepseek-llm-api-extensions/lib/types/types.d.ts",
            ),
        ),
        pnpm_filters=(
            "@deepseek-ai/cosmokit...",
            "@deepseek-ai/schemastery...",
            "@deepseek-ai/cordis...",
            "@deepseek-ai/cordis-plugin-loader...",
            "@deepseek-ai/cordis-plugin-include...",
            "@deepseek-ai/dsh-brand...",
            "@deepseek-ai/dsh-app-boot...",
            "@deepseek-ai/dsh-agent...",
            "@deepseek-ai/dsh-agent-preset-registry...",
            "@deepseek-ai/dsh-deepseek-llm-api-extensions...",
            "@deepseek-ai/dsh-scope...",
            "@deepseek-ai/dsh-session...",
            "@deepseek-ai/dsh-session-projection...",
            "@deepseek-ai/dsh-plugin-package-inventory-deepseek...",
        ),
        ts_use_rc_loader=True,
        ts_typeprobe_relaxed_any=False,
        ts_typeprobe_cordis_dts=True,
        ts_typeprobe_node_types=True,
        ts_typeprobe_exact_optional=True,
        ts_node_flags=("--experimental-transform-types",),
        expected_case_steps=(
            ("case_1_collect_sort_and_dedup", (1,)),
            ("case_2_disabled_skips_register", (1,)),
            ("case_3_bare_package_names", (1,)),
        ),
    ),
    "275": PlanSpec(
        plan_id="275",
        lock_key="275",
        map_rel="upstream/maps/packages/host/directory-picker-auto/src/index.toml",
        target_module="index",
        target_rel="packages/host/directory-picker-auto/src/index.at",
        test_rel="packages/host/directory-picker-auto/tests/dsh_host_directory_picker_auto.spec.at",
        upstream_filter="@deepseek-ai/dsh-host-directory-picker-auto...",
        upstream_spec_rel="packages/host/directory-picker-auto/tests/resolve.spec.ts",
        extra_upstream_specs=(
            "packages/host/directory-picker-auto/tests/loader-composition.spec.ts",
        ),
        tsconfig_pkg_name="@deepseek-ai/dsh-host-directory-picker-auto",
        tsconfig_expected_path="./packages/host/directory-picker-auto/src",
        expected_vitest_count=19,
        vitest_extra_args=("--testTimeout=60000", "--no-file-parallelism", "--maxWorkers=1"),
        expected_auto_cases=3,
        auto_rt_budget=33_554_432,
        auto_pac_deps=(
            ("cosmokit", "vendor/cosmokit"),
            ("schemastery", "vendor/schemastery"),
            ("cordis", "vendor/cordis"),
            ("brand", "packages/util/brand"),
            ("launch_environment", "packages/util/launch-environment"),
            ("dsh_typert_protocol", "packages/typert/protocol"),
            ("dsh_host_webserver", "packages/host/webserver"),
            ("dsh_host_directory_picker_auto", "packages/host/directory-picker-auto"),
        ),
        forbidden_tokens=("use.rs", "extern \"C\"", "prop_own_value"),
        driver_kind="probe",
        probe_rel="tools/dsh/probes/dsh-host-directory-picker-auto.ts",
        type_probe_rel="tools/dsh/probes/dsh-host-directory-picker-auto-types.ts",
        ts_typeprobe_dts_refs=(
            (
                "vendor/schemastery",
                "@deepseek-ai/schemastery",
                "vendor/schemastery/lib/types/index.d.ts",
            ),
            (
                "vendor/loader",
                "@deepseek-ai/cordis-plugin-loader",
                "vendor/loader/lib/types/index.d.ts",
            ),
            (
                "vendor/include",
                "@deepseek-ai/cordis-plugin-include",
                "vendor/include/lib/types/index.d.ts",
            ),
        ),
        pnpm_filters=(
            "@deepseek-ai/cosmokit...",
            "@deepseek-ai/schemastery...",
            "@deepseek-ai/cordis...",
            "@deepseek-ai/cordis-plugin-include...",
            "@deepseek-ai/cordis-plugin-loader...",
            "@deepseek-ai/dsh-launch-environment...",
            "@deepseek-ai/dsh-client-connection...",
            "@deepseek-ai/dsh-host-webserver...",
            "@deepseek-ai/dsh-host-directory-picker...",
            "@deepseek-ai/dsh-host-directory-picker-browse...",
            "@deepseek-ai/dsh-host-directory-picker-native...",
            "@deepseek-ai/dsh-client-ui-directory-picker-browse...",
            "@deepseek-ai/dsh-client-ui-directory-picker-native...",
            "@deepseek-ai/dsh-host-directory-picker-auto...",
        ),
        ts_use_rc_loader=True,
        ts_typeprobe_relaxed_any=False,
        ts_typeprobe_cordis_dts=True,
        ts_typeprobe_node_types=True,
        ts_typeprobe_exact_optional=True,
        ts_node_flags=("--experimental-transform-types",),
        expected_case_steps=(
            ("case_1_resolve_matrix", (1,)),
            ("case_2_linux_chooser_probe", (1,)),
            ("case_3_mount_and_constants", (1,)),
        ),
    ),
    "276": PlanSpec(
        plan_id="276",
        lock_key="276",
        map_rel="upstream/maps/packages/host/directory-picker-native/src/index.toml",
        target_module="index",
        target_rel="packages/host/directory-picker-native/src/index.at",
        test_rel="packages/host/directory-picker-native/tests/dsh_host_directory_picker_native.spec.at",
        upstream_filter="@deepseek-ai/dsh-host-directory-picker-native...",
        upstream_spec_rel="packages/host/directory-picker-native/tests/native-picker.spec.ts",
        extra_upstream_specs=(
            "packages/host/directory-picker-native/tests/service.spec.ts",
            "packages/host/directory-picker-native/tests/win32-dialog-bindings.spec.ts",
            "packages/host/directory-picker-native/tests/win32-dialog-logic.spec.ts",
            "packages/host/directory-picker-native/tests/win32-dialog.spec.ts",
        ),
        tsconfig_pkg_name="@deepseek-ai/dsh-host-directory-picker-native",
        tsconfig_expected_path="./packages/host/directory-picker-native/src",
        expected_vitest_count=54,
        expected_vitest_pending=1,
        expected_vitest_total_count=55,
        vitest_extra_args=("--testTimeout=60000", "--no-file-parallelism", "--maxWorkers=1"),
        expected_auto_cases=3,
        auto_rt_budget=33_554_432,
        auto_pac_deps=(
            ("cosmokit", "vendor/cosmokit"),
            ("schemastery", "vendor/schemastery"),
            ("cordis", "vendor/cordis"),
            ("dsh_brand", "packages/util/brand"),
            ("dsh_error", "packages/util/error"),
            ("dsh_timeout", "packages/util/timeout"),
            ("util_values", "packages/util/values"),
            ("util_crypto", "packages/util/crypto"),
            ("dsh_typert_protocol", "packages/typert/protocol"),
            ("dsh_scope", "packages/core/scope"),
            ("dsh_llm", "packages/llm/llm"),
            ("native_command", "packages/util/native-command"),
            ("dsh_host_directory_picker", "packages/host/directory-picker"),
            ("dsh_host_directory_picker_native", "packages/host/directory-picker-native"),
        ),
        forbidden_tokens=("use.rs", "extern \"C\"", "prop_own_value"),
        driver_kind="probe",
        probe_rel="tools/dsh/probes/dsh-host-directory-picker-native.ts",
        type_probe_rel="tools/dsh/probes/dsh-host-directory-picker-native-types.ts",
        ts_typeprobe_dts_refs=(
            (
                "vendor/schemastery",
                "@deepseek-ai/schemastery",
                "vendor/schemastery/lib/types/index.d.ts",
            ),
            (
                "vendor/loader",
                "@deepseek-ai/cordis-plugin-loader",
                "vendor/loader/lib/types/index.d.ts",
            ),
            (
                "vendor/include",
                "@deepseek-ai/cordis-plugin-include",
                "vendor/include/lib/types/index.d.ts",
            ),
        ),
        pnpm_filters=(
            "@deepseek-ai/cosmokit...",
            "@deepseek-ai/schemastery...",
            "@deepseek-ai/cordis...",
            "@deepseek-ai/dsh-native-command...",
            "@deepseek-ai/dsh-host-directory-picker...",
            "@deepseek-ai/dsh-host-directory-picker-native...",
        ),
        ts_use_rc_loader=True,
        ts_typeprobe_relaxed_any=False,
        ts_typeprobe_cordis_dts=True,
        ts_typeprobe_node_types=True,
        ts_typeprobe_exact_optional=True,
        ts_node_flags=("--experimental-transform-types",),
        expected_case_steps=(
            ("case_1_win32_dialog_logic", (1,)),
            ("case_2_win32_dialog_worker_protocol", (1,)),
            ("case_3_native_picker_linux_and_unsupported", (1,)),
        ),
    ),
    "277": PlanSpec(
        plan_id="277",
        lock_key="277",
        map_rel="upstream/maps/packages/workflow/tool-workflow/src/index.toml",
        target_module="index",
        target_rel="packages/workflow/tool-workflow/src/index.at",
        test_rel="packages/workflow/tool-workflow/tests/dsh_tool_workflow.spec.at",
        upstream_filter="@deepseek-ai/dsh-tool-workflow...",
        upstream_spec_rel="packages/workflow/tool-workflow/tests/tool-workflow.spec.ts",
        tsconfig_pkg_name="@deepseek-ai/dsh-tool-workflow",
        tsconfig_expected_path="./packages/workflow/tool-workflow/src",
        expected_vitest_count=33,
        expected_vitest_pending=0,
        expected_vitest_total_count=33,
        vitest_extra_args=("--testTimeout=60000", "--no-file-parallelism", "--maxWorkers=1"),
        expected_auto_cases=3,
        auto_rt_budget=33_554_432,
        auto_pac_deps=(
            ("cosmokit", "vendor/cosmokit"),
            ("schemastery", "vendor/schemastery"),
            ("cordis", "vendor/cordis"),
            ("dsh_brand", "packages/util/brand"),
            ("dsh_error", "packages/util/error"),
            ("dsh_timeout", "packages/util/timeout"),
            ("util_values", "packages/util/values"),
            ("util_crypto", "packages/util/crypto"),
            ("dsh_typert_protocol", "packages/typert/protocol"),
            ("dsh_llm", "packages/llm/llm"),
            ("dsh_scope", "packages/core/scope"),
            ("dsh_tools", "packages/core/tools"),
            ("dsh_jobs", "packages/jobs/jobs"),
            ("dsh_system_prompt", "packages/core/system-prompt"),
            ("dsh_workflow", "packages/workflow/workflow"),
            ("dsh_tool_workflow", "packages/workflow/tool-workflow"),
        ),
        forbidden_tokens=("use.rs", "extern \"C\"", "prop_own_value"),
        driver_kind="probe",
        probe_rel="tools/dsh/probes/dsh-tool-workflow.ts",
        type_probe_rel="tools/dsh/probes/dsh-tool-workflow-types.ts",
        ts_typeprobe_dts_refs=(
            (
                "vendor/schemastery",
                "@deepseek-ai/schemastery",
                "vendor/schemastery/lib/types/index.d.ts",
            ),
            (
                "vendor/loader",
                "@deepseek-ai/cordis-plugin-loader",
                "vendor/loader/lib/types/index.d.ts",
            ),
            (
                "vendor/include",
                "@deepseek-ai/cordis-plugin-include",
                "vendor/include/lib/types/index.d.ts",
            ),
        ),
        pnpm_filters=(
            "@deepseek-ai/cosmokit...",
            "@deepseek-ai/schemastery...",
            "@deepseek-ai/cordis...",
            "@deepseek-ai/dsh-llm...",
            "@deepseek-ai/dsh-system-prompt...",
            "@deepseek-ai/dsh-tools...",
            "@deepseek-ai/dsh-jobs...",
            "@deepseek-ai/dsh-workflow...",
            "@deepseek-ai/dsh-workflow-ptc...",
            "@deepseek-ai/dsh-tool-workflow...",
        ),
        ts_use_rc_loader=True,
        ts_typeprobe_relaxed_any=True,
        ts_typeprobe_cordis_dts=True,
        ts_typeprobe_node_types=True,
        ts_typeprobe_exact_optional=False,
        ts_node_flags=("--experimental-transform-types",),
        expected_case_steps=(
            ("case_1_foreground_recorder_and_render", (1,)),
            ("case_2_errors_and_disabled_bg", (1,)),
            ("case_3_background_mirror_and_missing_jobs", (1,)),
        ),
    ),
    "278": PlanSpec(
        plan_id="278",
        lock_key="278",
        map_rel="upstream/maps/packages/context/time-context/src/index.toml",
        target_module="index",
        target_rel="packages/context/time-context/src/index.at",
        test_rel="packages/context/time-context/tests/dsh_time_context.spec.at",
        upstream_filter="@deepseek-ai/dsh-time-context...",
        upstream_spec_rel="packages/context/time-context/tests/time-context.spec.ts",
        extra_upstream_specs=(
            "packages/context/time-context/tests/initialization.spec.ts",
            "packages/context/time-context/tests/request-zone.spec.ts",
        ),
        tsconfig_pkg_name="@deepseek-ai/dsh-time-context",
        tsconfig_expected_path="./packages/context/time-context/src",
        expected_vitest_count=34,
        expected_vitest_pending=0,
        expected_vitest_total_count=34,
        vitest_extra_args=("--testTimeout=60000", "--no-file-parallelism", "--maxWorkers=1"),
        expected_auto_cases=3,
        auto_rt_budget=33_554_432,
        auto_pac_deps=(
            ("cosmokit", "vendor/cosmokit"),
            ("schemastery", "vendor/schemastery"),
            ("cordis", "vendor/cordis"),
            ("dsh_brand", "packages/util/brand"),
            ("dsh_error", "packages/util/error"),
            ("dsh_timeout", "packages/util/timeout"),
            ("util_values", "packages/util/values"),
            ("util_crypto", "packages/util/crypto"),
            ("dsh_typert_protocol", "packages/typert/protocol"),
            ("dsh_llm", "packages/llm/llm"),
            ("dsh_util_time", "packages/util/time"),
            ("dsh_time_context", "packages/context/time-context"),
        ),
        forbidden_tokens=("use.rs", "extern \"C\"", "prop_own_value"),
        driver_kind="probe",
        probe_rel="tools/dsh/probes/dsh-time-context.ts",
        type_probe_rel="tools/dsh/probes/dsh-time-context-types.ts",
        ts_typeprobe_dts_refs=(
            (
                "vendor/schemastery",
                "@deepseek-ai/schemastery",
                "vendor/schemastery/lib/types/index.d.ts",
            ),
            (
                "vendor/loader",
                "@deepseek-ai/cordis-plugin-loader",
                "vendor/loader/lib/types/index.d.ts",
            ),
            (
                "vendor/include",
                "@deepseek-ai/cordis-plugin-include",
                "vendor/include/lib/types/index.d.ts",
            ),
        ),
        pnpm_filters=(
            "@deepseek-ai/cosmokit...",
            "@deepseek-ai/schemastery...",
            "@deepseek-ai/cordis...",
            "@deepseek-ai/dsh-util-time...",
            "@deepseek-ai/dsh-llm...",
            "@deepseek-ai/dsh-agent...",
            "@deepseek-ai/dsh-session...",
            "@deepseek-ai/dsh-session-projection...",
            "@deepseek-ai/dsh-time-context...",
        ),
        ts_use_rc_loader=True,
        ts_typeprobe_relaxed_any=True,
        ts_typeprobe_cordis_dts=True,
        ts_typeprobe_node_types=True,
        ts_typeprobe_exact_optional=False,
        ts_node_flags=("--experimental-transform-types",),
        expected_case_steps=(
            ("case_1_duration_and_zones", (1,)),
            ("case_2_projection_fold", (1,)),
            ("case_3_pre_step_injection_and_throttle", (1,)),
        ),
    ),
    "279": PlanSpec(
        plan_id="279",
        lock_key="279",
        map_rel="upstream/maps/packages/session-query/session-query-sqlite/src/index.toml",
        target_module="index",
        target_rel="packages/session-query/session-query-sqlite/src/index.at",
        test_rel="packages/session-query/session-query-sqlite/tests/dsh_session_query_sqlite.spec.at",
        upstream_filter="@deepseek-ai/dsh-session-query-sqlite...",
        upstream_spec_rel="packages/session-query/session-query-sqlite/tests/sqlite.spec.ts",
        extra_upstream_specs=(
            "packages/session-query/session-query-sqlite/tests/query.spec.ts",
        ),
        tsconfig_pkg_name="@deepseek-ai/dsh-session-query-sqlite",
        tsconfig_expected_path="./packages/session-query/session-query-sqlite/src",
        expected_vitest_count=70,
        expected_vitest_pending=0,
        expected_vitest_total_count=70,
        vitest_extra_args=("--testTimeout=60000", "--no-file-parallelism", "--maxWorkers=1"),
        expected_auto_cases=3,
        auto_rt_budget=33_554_432,
        auto_pac_deps=(
            ("cosmokit", "vendor/cosmokit"),
            ("schemastery", "vendor/schemastery"),
            ("cordis", "vendor/cordis"),
            ("dsh_brand", "packages/util/brand"),
            ("dsh_error", "packages/util/error"),
            ("dsh_timeout", "packages/util/timeout"),
            ("util_values", "packages/util/values"),
            ("util_crypto", "packages/util/crypto"),
            ("dsh_typert_protocol", "packages/typert/protocol"),
            ("dsh_llm", "packages/llm/llm"),
            ("dsh_scope", "packages/core/scope"),
            ("dsh_session", "packages/core/session"),
            ("dsh_compaction_image_offload", "packages/compaction/compaction-image-offload"),
            ("dsh_session_format_catalog", "packages/session/session-format-catalog"),
            ("dsh_session_projection", "packages/session/session-projection"),
            ("dsh_agent", "packages/core/agent"),
            ("dsh_session_title", "packages/session/session-title"),
            ("dsh_session_query", "packages/session-query/session-query"),
            ("dsh_session_query_sqlite", "packages/session-query/session-query-sqlite"),
        ),
        forbidden_tokens=("use.rs", "extern \"C\"", "prop_own_value"),
        driver_kind="probe",
        probe_rel="tools/dsh/probes/dsh-session-query-sqlite.ts",
        type_probe_rel="tools/dsh/probes/dsh-session-query-sqlite-types.ts",
        ts_typeprobe_dts_refs=(
            (
                "vendor/schemastery",
                "@deepseek-ai/schemastery",
                "vendor/schemastery/lib/types/index.d.ts",
            ),
            (
                "vendor/loader",
                "@deepseek-ai/cordis-plugin-loader",
                "vendor/loader/lib/types/index.d.ts",
            ),
            (
                "vendor/include",
                "@deepseek-ai/cordis-plugin-include",
                "vendor/include/lib/types/index.d.ts",
            ),
        ),
        pnpm_filters=(
            "@deepseek-ai/cosmokit...",
            "@deepseek-ai/schemastery...",
            "@deepseek-ai/cordis...",
            "@deepseek-ai/dsh-session...",
            "@deepseek-ai/dsh-session-persistence...",
            "@deepseek-ai/dsh-session-query...",
            "@deepseek-ai/dsh-session-query-sqlite...",
        ),
        ts_use_rc_loader=True,
        ts_typeprobe_relaxed_any=True,
        ts_typeprobe_cordis_dts=True,
        ts_typeprobe_node_types=True,
        ts_typeprobe_exact_optional=False,
        ts_node_flags=("--experimental-transform-types",),
        expected_case_steps=(
            ("case_1_query_normalization_and_where", (1,)),
            ("case_2_schema_validation_and_reset", (1,)),
            ("case_3_engine_config_never_and_bindings", (1,)),
        ),
    ),
    "280": PlanSpec(
        plan_id="280",
        lock_key="280",
        map_rel="upstream/maps/packages/host/open-in-app/src/index.toml",
        target_module="index",
        target_rel="packages/host/open-in-app/src/index.at",
        test_rel="packages/host/open-in-app/tests/dsh_host_open_in_app.spec.at",
        upstream_filter="@deepseek-ai/dsh-host-open-in-app...",
        upstream_spec_rel="packages/host/open-in-app/tests/host-routes.spec.ts",
        extra_upstream_specs=(
            "packages/host/open-in-app/tests/icons.spec.ts",
            "packages/host/open-in-app/tests/launch-detached.spec.ts",
            "packages/host/open-in-app/tests/resolver.spec.ts",
        ),
        tsconfig_pkg_name="@deepseek-ai/dsh-host-open-in-app",
        tsconfig_expected_path="./packages/host/open-in-app/src",
        expected_vitest_count=63,
        expected_vitest_pending=0,
        expected_vitest_total_count=63,
        vitest_extra_args=("--testTimeout=60000", "--no-file-parallelism", "--maxWorkers=1"),
        expected_auto_cases=3,
        auto_rt_budget=33_554_432,
        auto_pac_deps=(
            ("cosmokit", "vendor/cosmokit"),
            ("schemastery", "vendor/schemastery"),
            ("cordis", "vendor/cordis"),
            ("native_command", "packages/util/native-command"),
            ("dsh_error", "packages/util/error"),
            ("dsh_http_proxy", "packages/util/http-proxy"),
            ("dsh_subprocess", "packages/subprocess/subprocess"),
            ("brand", "packages/util/brand"),
            ("dsh_typert_protocol", "packages/typert/protocol"),
            ("dsh_host_webserver", "packages/host/webserver"),
            ("launch_environment", "packages/util/launch-environment"),
            ("dsh_host_open_in_app", "packages/host/open-in-app"),
        ),
        forbidden_tokens=("use.rs", "extern \"C\"", "prop_own_value"),
        driver_kind="probe",
        probe_rel="tools/dsh/probes/dsh-host-open-in-app.ts",
        type_probe_rel="tools/dsh/probes/dsh-host-open-in-app-types.ts",
        ts_typeprobe_dts_refs=(
            (
                "vendor/schemastery",
                "@deepseek-ai/schemastery",
                "vendor/schemastery/lib/types/index.d.ts",
            ),
            (
                "vendor/loader",
                "@deepseek-ai/cordis-plugin-loader",
                "vendor/loader/lib/types/index.d.ts",
            ),
            (
                "vendor/include",
                "@deepseek-ai/cordis-plugin-include",
                "vendor/include/lib/types/index.d.ts",
            ),
        ),
        pnpm_filters=(
            "@deepseek-ai/cosmokit...",
            "@deepseek-ai/schemastery...",
            "@deepseek-ai/cordis...",
            "@deepseek-ai/dsh-launch-environment...",
            "@deepseek-ai/dsh-native-command...",
            "@deepseek-ai/dsh-subprocess...",
            "@deepseek-ai/dsh-host-webserver...",
            "@deepseek-ai/dsh-host-open-in-app...",
        ),
        ts_use_rc_loader=True,
        ts_typeprobe_relaxed_any=True,
        ts_typeprobe_cordis_dts=True,
        ts_typeprobe_node_types=True,
        ts_typeprobe_exact_optional=False,
        ts_node_flags=("--experimental-transform-types",),
        expected_case_steps=(
            ("case_1_catalog_and_parsers", (1,)),
            ("case_2_resolution_icons_and_launch", (1,)),
            ("case_3_routes_and_trust_fence", (1,)),
        ),
    ),
}


RC_TS_LOADER_MJS = r"""import crypto from 'node:crypto'
import fs from 'node:fs'
import { createRequire } from 'node:module'
import path from 'node:path'
import { fileURLToPath, pathToFileURL } from 'node:url'

let cfg = null
let ts = null
const recorded = new Map()

function recordFile(specifier, mappedPkg, filePath) {
  const normPath = path.resolve(filePath)
  if (!normPath.startsWith(cfg.rcDir)) return
  const rel = path.relative(cfg.rcDir, normPath).replaceAll('\\', '/')
  const key = `${mappedPkg || ''}|${rel}`
  if (!recorded.has(key)) {
    const sha256 = crypto.createHash('sha256').update(fs.readFileSync(normPath)).digest('hex')
    recorded.set(key, {
      specifier,
      package: mappedPkg,
      resolved_rel: rel,
      sha256,
    })
    fs.writeFileSync(cfg.logPath, JSON.stringify(Array.from(recorded.values()), null, 2), 'utf8')
  }
}

function resolveTsFileCandidate(basePath) {
  if (fs.existsSync(basePath) && fs.statSync(basePath).isFile()) return basePath
  if (fs.existsSync(basePath + '.ts') && fs.statSync(basePath + '.ts').isFile()) return basePath + '.ts'
  if (fs.existsSync(basePath) && fs.statSync(basePath).isDirectory()) {
    const idx = path.join(basePath, 'index.ts')
    if (fs.existsSync(idx) && fs.statSync(idx).isFile()) return idx
  }
  return null
}

export async function initialize(data) {
  cfg = data
  const req = createRequire(import.meta.url)
  ts = req(cfg.tsPath)
  fs.writeFileSync(cfg.logPath, '[]', 'utf8')
}

export async function resolve(specifier, context, nextResolve) {
  if (Object.prototype.hasOwnProperty.call(cfg.paths, specifier)) {
    const targets = cfg.paths[specifier]
    if (Array.isArray(targets) && targets.length > 0) {
      const target = path.resolve(cfg.rcDir, targets[0])
      const hit = resolveTsFileCandidate(target)
      if (hit) {
        recordFile(specifier, specifier, hit)
        return { url: pathToFileURL(hit).href, shortCircuit: true }
      }
    }
  }
  if ((specifier.startsWith('./') || specifier.startsWith('../')) && context.parentURL?.startsWith('file://')) {
    const parentPath = fileURLToPath(context.parentURL)
    const candidate = path.resolve(path.dirname(parentPath), specifier)
    const hit = resolveTsFileCandidate(candidate)
    if (hit) {
      recordFile(specifier, null, hit)
      return { url: pathToFileURL(hit).href, shortCircuit: true }
    }
  }
  return nextResolve(specifier, context)
}

export async function load(url, context, nextLoad) {
  if (url.startsWith('file://') && (url.endsWith('.ts') || url.endsWith('.mts'))) {
    const filePath = fileURLToPath(url)
    const sourceText = fs.readFileSync(filePath, 'utf8')
    const out = ts.transpileModule(sourceText, {
      fileName: filePath,
      compilerOptions: {
        target: ts.ScriptTarget.ES2024,
        module: ts.ModuleKind.ESNext,
        sourceMap: false,
        verbatimModuleSyntax: false,
        esModuleInterop: true,
      },
    })
    return { format: 'module', shortCircuit: true, source: out.outputText }
  }
  return nextLoad(url, context)
}
"""


def _write_rc_ts_loader(work_tmp: pathlib.Path, rc_dir: pathlib.Path, tsconfig: dict[str, Any], log_path: pathlib.Path) -> pathlib.Path:
    raw_paths = (tsconfig.get("compilerOptions") or {}).get("paths") or {}
    exact_paths = {k: v for k, v in raw_paths.items() if "*" not in k and isinstance(v, list) and v}
    ts_js = rc_dir / "node_modules" / "typescript" / "lib" / "typescript.js"
    if not ts_js.is_file():
        raise VerifyError(f"missing RC TypeScript runtime: {ts_js}")
    loader_file = work_tmp / "rc-ts-loader.mjs"
    loader_file.write_text(RC_TS_LOADER_MJS, encoding="utf-8")
    cfg_file = work_tmp / "rc-loader-config.json"
    cfg_file.write_text(
        json.dumps(
            {
                "rcDir": str(rc_dir.resolve()),
                "paths": exact_paths,
                "tsPath": str(ts_js.resolve()),
                "logPath": str(log_path.resolve()),
            },
            indent=2,
        ),
        encoding="utf-8",
    )
    register_file = work_tmp / "rc-ts-register.mjs"
    register_file.write_text(
        "import fs from 'node:fs'\n"
        "import { register } from 'node:module'\n"
        "const cfg = JSON.parse(fs.readFileSync(new URL('./rc-loader-config.json', import.meta.url), 'utf8'))\n"
        "register(new URL('./rc-ts-loader.mjs', import.meta.url).href, { parentURL: import.meta.url, data: cfg })\n",
        encoding="utf-8",
    )
    return register_file


TS_DEQUE_DRIVER = r"""
import assert from 'node:assert/strict'
import { Deque } from './rc/packages/util/deque/src/index.ts'

function isActiveSlot(idx, head, count, cap) {
  let rel = idx - head
  if (rel < 0) rel += cap
  return rel < count
}

function makeTagger() {
  const seen = []
  return {
    tagOf(obj) {
      for (let i = 0; i < seen.length; i += 1) {
        if (seen[i] === obj) return `obj#${i}`
      }
      const id = seen.length
      seen.push(obj)
      return `obj#${id}`
    },
    findTag(obj) {
      for (let i = 0; i < seen.length; i += 1) {
        if (seen[i] === obj) return `obj#${i}`
      }
      return 'obj#?'
    },
  }
}

function stepInt(caseName, stepNum, op, ret, d) {
  const buf = d.buffer
  const head = d.head
  const count = d.count
  const cap = buf.length
  const slots = []
  for (let i = 0; i < cap; i += 1) {
    const active = isActiveSlot(i, head, count, cap)
    const v = buf[i]
    if (v === undefined) {
      slots.push(active ? 'MISSING' : '_')
    } else {
      slots.push(active ? v : `retained:${v}`)
    }
  }
  const order = []
  for (let i = 0; i < count; i += 1) {
    let src = head + i
    if (src >= cap) src -= cap
    order.push(buf[src])
  }
  console.log('TRACE|' + JSON.stringify({ case: caseName, step: stepNum, op, ret, size: count, head, cap, slots, order }))
}

function stepDyn(caseName, stepNum, op, ret, d, tagger) {
  const buf = d.buffer
  const head = d.head
  const count = d.count
  const cap = buf.length
  const slots = []
  for (let i = 0; i < cap; i += 1) {
    const active = isActiveSlot(i, head, count, cap)
    const v = buf[i]
    if (v === undefined) {
      slots.push(active ? 'MISSING' : '_')
    } else {
      const t = tagger.findTag(v)
      slots.push(active ? t : `retained:${t}`)
    }
  }
  const order = []
  for (let i = 0; i < count; i += 1) {
    let src = head + i
    if (src >= cap) src -= cap
    order.push(tagger.findTag(buf[src]))
  }
  console.log('TRACE|' + JSON.stringify({ case: caseName, step: stepNum, op, ret, size: count, head, cap, slots, order }))
}

function stepOpt(caseName, stepNum, op, ret, d) {
  const buf = d.buffer
  const head = d.head
  const count = d.count
  const cap = buf.length
  const slots = []
  for (let i = 0; i < cap; i += 1) {
    const active = isActiveSlot(i, head, count, cap)
    const v = buf[i]
    if (!active) {
      slots.push(v === undefined ? '_' : `retained:${v}`)
    } else {
      slots.push(v === undefined ? 'undef' : String(v))
    }
  }
  const order = []
  for (let i = 0; i < count; i += 1) {
    let src = head + i
    if (src >= cap) src -= cap
    const v = buf[src]
    order.push(v === undefined ? 'undef' : String(v))
  }
  console.log('TRACE|' + JSON.stringify({ case: caseName, step: stepNum, op, ret, size: count, head, cap, slots, order }))
}

// 1
{
  const d = new Deque()
  assert.equal(d.size, 0)
  const r0 = d.popFront()
  stepInt('test_01_fifo', 1, 'popFront()', r0 === undefined ? 'absent' : r0, d)
  assert.equal(r0, undefined)
  d.pushBack(1)
  stepInt('test_01_fifo', 2, 'pushBack(1)', 'ok', d)
  d.pushBack(2)
  stepInt('test_01_fifo', 3, 'pushBack(2)', 'ok', d)
  assert.equal(d.size, 2)
  const r1 = d.popFront()
  stepInt('test_01_fifo', 4, 'popFront()', r1 === undefined ? 'absent' : r1, d)
  const r2 = d.popFront()
  stepInt('test_01_fifo', 5, 'popFront()', r2 === undefined ? 'absent' : r2, d)
  assert.equal(d.size, 0)
  console.log('CASE_PASS|test_01_fifo')
}

// 2
{
  const d = new Deque()
  d.pushBack(3)
  stepInt('test_02_push_front', 1, 'pushBack(3)', 'ok', d)
  d.pushFront(2)
  stepInt('test_02_push_front', 2, 'pushFront(2)', 'ok', d)
  d.pushFront(1)
  stepInt('test_02_push_front', 3, 'pushFront(1)', 'ok', d)
  for (let i = 0; i < 3; i += 1) {
    const p = d.popFront()
    stepInt('test_02_push_front', 4 + i, 'popFront()', p === undefined ? 'absent' : p, d)
  }
  assert.equal(d.size, 0)
  console.log('CASE_PASS|test_02_push_front')
}

// 3
{
  const d = new Deque()
  let step = 1
  for (let v = 0; v < 8; v += 1) {
    d.pushBack(v)
    stepInt('test_03_wrap_without_growing', step++, 'pushBack', 'ok', d)
  }
  for (let v = 0; v < 6; v += 1) {
    const r = d.popFront()
    stepInt('test_03_wrap_without_growing', step++, 'popFront', r === undefined ? 'absent' : r, d)
  }
  for (let v = 8; v <= 16; v += 1) {
    d.pushBack(v)
    stepInt('test_03_wrap_without_growing', step++, 'pushBack', 'ok', d)
  }
  assert.equal(d.buffer.length, 16)
  for (let v = 6; v <= 16; v += 1) {
    const r = d.popFront()
    stepInt('test_03_wrap_without_growing', step++, 'popFront', r === undefined ? 'absent' : r, d)
    assert.equal(r, v)
  }
  console.log('CASE_PASS|test_03_wrap_without_growing')
}

// 4 + V-03
{
  const d = new Deque()
  let step = 1
  for (let v = 0; v < 32; v += 1) {
    d.pushBack(v)
    if (v === 0 || v === 15 || v === 16 || v === 31) {
      stepInt('test_04_wrap_grow_shrink_boundary', step++, `pushBack(${v})`, 'ok', d)
    }
  }
  for (let v = 0; v < 23; v += 1) {
    const r = d.popFront()
    if (v === 22) {
      stepInt('test_04_wrap_grow_shrink_boundary', step++, 'popFront@23', r === undefined ? 'absent' : r, d)
    }
  }
  assert.equal(d.size, 9)
  assert.equal(d.buffer.length, 32)
  const r24 = d.popFront()
  stepInt('test_04_wrap_grow_shrink_boundary', step++, 'popFront@24', r24 === undefined ? 'absent' : r24, d)
  assert.equal(d.size, 8)
  assert.equal(d.buffer.length, 16)
  for (let v = 32; v < 128; v += 1) {
    d.pushBack(v)
    if (v === 47 || v === 63 || v === 127) {
      stepInt('test_04_wrap_grow_shrink_boundary', step++, `pushBack(${v})`, 'ok', d)
    }
  }
  for (let v = 24; v < 128; v += 1) {
    const r = d.popFront()
    if (v === 24 || v === 95 || v === 96 || v === 127) {
      stepInt('test_04_wrap_grow_shrink_boundary', step++, `popFront@${v}`, r === undefined ? 'absent' : r, d)
    }
    assert.equal(r, v)
  }
  assert.equal(d.size, 0)
  assert.equal(d.buffer.length, 16)
  console.log('CASE_PASS|test_04_wrap_grow_shrink_boundary')
}

// V-03 nonzero head growth
{
  const d = new Deque()
  let step = 1
  for (let v = 0; v < 10; v += 1) d.pushBack(v)
  for (let v = 0; v < 6; v += 1) d.popFront()
  stepInt('test_v03_nonzero_head_growth', step++, 'after_6_pops', 'ok', d)
  for (let v = 10; v < 22; v += 1) d.pushBack(v)
  stepInt('test_v03_nonzero_head_growth', step++, 'full_head6', 'ok', d)
  d.pushBack(22)
  stepInt('test_v03_nonzero_head_growth', step++, 'pushBack(22)_grow', 'ok', d)
  d.pushFront(99)
  stepInt('test_v03_nonzero_head_growth', step++, 'pushFront(99)_wrap', 'ok', d)
  const first = d.popFront()
  stepInt('test_v03_nonzero_head_growth', step++, 'popFront()', first === undefined ? 'absent' : first, d)
  console.log('CASE_PASS|test_v03_nonzero_head_growth')
}

// 5 + T-02
{
  const tagger = makeTagger()
  const a = { tag: 1 }
  const b = { tag: 1 }
  tagger.tagOf(a)
  tagger.tagOf(b)
  assert.notEqual(a, b)

  const t = new Deque()
  t.pushBack(a)
  stepDyn('t02_equal_content_trace', 1, 'pushBack(A)', 'ok', t, tagger)
  t.pushFront(b)
  stepDyn('t02_equal_content_trace', 2, 'pushFront(B)', 'ok', t, tagger)
  const p1 = t.popFront()
  stepDyn('t02_equal_content_trace', 3, 'popFront()', p1 === undefined ? 'absent' : tagger.findTag(p1), t, tagger)
  assert.equal(p1, b)
  assert.equal(t.buffer.includes(b), false)
  assert.equal(t.buffer.includes(a), true)
  const p2 = t.popFront()
  stepDyn('t02_equal_content_trace', 4, 'popFront()', p2 === undefined ? 'absent' : tagger.findTag(p2), t, tagger)
  assert.equal(p2, a)
  const p3 = t.popFront()
  stepDyn('t02_equal_content_trace', 5, 'popFront()', p3 === undefined ? 'absent' : tagger.findTag(p3), t, tagger)
  assert.equal(p3, undefined)

  const d = new Deque()
  const removed = { tag: 1 }
  const kept = { tag: 1 }
  tagger.tagOf(removed)
  tagger.tagOf(kept)
  d.pushBack(removed)
  stepDyn('test_05_release_removed_ref', 1, 'pushBack(removed)', 'ok', d, tagger)
  d.pushBack(kept)
  stepDyn('test_05_release_removed_ref', 2, 'pushBack(kept)', 'ok', d, tagger)
  const popped = d.popFront()
  stepDyn('test_05_release_removed_ref', 3, 'popFront()', popped === undefined ? 'absent' : tagger.findTag(popped), d, tagger)
  assert.equal(popped, removed)
  assert.equal(d.buffer.includes(removed), false)
  assert.equal(d.buffer.length, 16)
  console.log('CASE_PASS|test_05_release_removed_ref')
}

// 6
{
  const tagger = makeTagger()
  const d = new Deque()
  const retained = { index: 0 }
  tagger.tagOf(retained)
  d.pushBack(retained)
  for (let idx = 1; idx < 64; idx += 1) {
    const elem = { index: idx }
    tagger.tagOf(elem)
    d.pushBack(elem)
  }
  const grownBuf = d.buffer
  stepDyn('test_06_clear_and_reuse', 1, 'filled_64', 'ok', d, tagger)
  d.clear()
  stepDyn('test_06_clear_and_reuse', 2, 'clear()', 'ok', d, tagger)
  assert.equal(d.size, 0)
  assert.notEqual(d.buffer, grownBuf)
  assert.equal(d.buffer.length, 16)
  const rEmpty = d.popFront()
  stepDyn('test_06_clear_and_reuse', 3, 'popFront_empty()', rEmpty === undefined ? 'absent' : tagger.findTag(rEmpty), d, tagger)
  assert.equal(rEmpty, undefined)
  const fresh = { index: 999 }
  tagger.tagOf(fresh)
  d.pushBack(fresh)
  stepDyn('test_06_clear_and_reuse', 4, 'pushBack(fresh)', 'ok', d, tagger)
  const rFresh = d.popFront()
  stepDyn('test_06_clear_and_reuse', 5, 'popFront()', rFresh === undefined ? 'absent' : tagger.findTag(rFresh), d, tagger)
  assert.equal(rFresh, fresh)
  console.log('CASE_PASS|test_06_clear_and_reuse')
}

// 7
{
  const d = new Deque()
  d.pushBack(undefined)
  stepOpt('test_07_explicit_undefined', 1, 'pushBack(undef)', 'ok', d)
  assert.equal(d.size, 1)
  const p1 = d.popFront()
  stepOpt('test_07_explicit_undefined', 2, 'popFront()', p1 === undefined ? 'undef' : String(p1), d)
  assert.equal(d.size, 0)
  const p2 = d.popFront()
  stepOpt('test_07_explicit_undefined', 3, 'popFront_empty()', p2 === undefined ? 'absent' : String(p2), d)
  assert.equal(p2, undefined)
  console.log('CASE_PASS|test_07_explicit_undefined')
}

console.log('ALL_SPEC_PASS|8')
"""


TS_ERROR_REEXPORT_MJS = r"""
export { HarnessError } from './rc/packages/util/error/src/index.ts'
"""


TS_ERROR_DRIVER = r"""
import assert from 'node:assert/strict'
import { HarnessError } from './rc/packages/util/error/src/index.ts'
import { HarnessError as ReHarnessError } from './reexport-consumer.mjs'

class SampleError extends HarnessError {}
class QuotaError extends HarnessError {}

function makeTagger() {
  const seen = []
  return {
    tagOf(obj) {
      for (let i = 0; i < seen.length; i += 1) {
        if (seen[i] === obj) return `obj#${i}`
      }
      const id = seen.length
      seen.push(obj)
      return `obj#${id}`
    },
  }
}

function routeByCode(err) {
  const code = err.code
  if (code === 'SAMPLE_FAILED') return 'route:sample'
  if (code === 'QUOTA_EXCEEDED') return 'route:quota'
  if (code === 'RATE_LIMIT') return 'route:rate_limit'
  if (code === 'FAILED') return 'route:failed'
  if (code === '') return 'route:empty'
  return 'route:other:' + code
}

function inspectAsGenericError(err) {
  return `${err instanceof Error}:${err instanceof HarnessError}:${err.name}:${err.message}`
}

function readReexportedCode(err) {
  return err.code
}

function readReexportedCause(err) {
  return err.cause
}

function encodeCause(err, tagger) {
  if (!('cause' in err)) return 'absent'
  const v = err.cause
  if (v === undefined) return 'undefined'
  if (v === null) return 'null'
  if (typeof v === 'number') return `int:${v}`
  if (typeof v === 'string') return `str:${v}`
  if (typeof v === 'boolean') return `bool:${v}`
  if (typeof v === 'object') return tagger.tagOf(v)
  return 'unknown'
}

function emitStep(caseName, stepNum, op, err, code, route, extra, tagger) {
  const errTag = tagger.tagOf(err)
  const causeRepr = encodeCause(err, tagger)
  console.log('TRACE|' + JSON.stringify({
    case: caseName,
    step: stepNum,
    op,
    tag: errTag,
    is_error: err instanceof Error,
    is_harness: err instanceof HarnessError,
    name: err.name,
    message: err.message,
    code,
    has_cause: 'cause' in err,
    cause: causeRepr,
    route,
    extra,
  }))
}

const tagger = makeTagger()

// Case 1
{
  const cause = new Error('underlying failure')
  const causeTag = tagger.tagOf(cause)
  const error = new SampleError('operation failed', 'SAMPLE_FAILED', { cause })
  assert.equal(error instanceof Error, true)
  assert.equal(error instanceof HarnessError, true)
  assert.equal(error.name, 'SampleError')
  assert.equal(error.code, 'SAMPLE_FAILED')
  assert.equal(error.message, 'operation failed')
  assert.equal(error.cause, cause)
  const genericView = inspectAsGenericError(error)
  const route = routeByCode(error)
  emitStep(
    'test_01_sample_error_identity_and_cause',
    1,
    'SampleError(operation failed, SAMPLE_FAILED, {cause})',
    error,
    error.code,
    route,
    `cause=${causeTag};view=${genericView}`,
    tagger,
  )
  console.log('CASE_PASS|test_01_sample_error_identity_and_cause')
}

// Case 2
{
  const d = new HarnessError('failed', 'FAILED')
  assert.equal(d instanceof Error, true)
  assert.equal(d instanceof HarnessError, true)
  assert.equal(d.name, 'HarnessError')
  assert.equal(d.code, 'FAILED')
  assert.equal(d.message, 'failed')
  assert.equal('cause' in d, false)
  emitStep('test_02_direct_instance_and_strings', 1, 'HarnessError(failed, FAILED)', d, d.code, routeByCode(d), 'empty_check', tagger)

  const eEmpty = new HarnessError('', '')
  assert.equal(eEmpty.name, 'HarnessError')
  assert.equal(eEmpty.message, '')
  assert.equal(eEmpty.code, '')
  emitStep('test_02_direct_instance_and_strings', 2, "HarnessError('', '')", eEmpty, eEmpty.code, routeByCode(eEmpty), 'empty_strings', tagger)

  const eCase = new HarnessError('Failed', 'rate_limit')
  assert.notEqual(eCase.message, 'failed')
  assert.notEqual(eCase.code, 'RATE_LIMIT')
  emitStep('test_02_direct_instance_and_strings', 3, 'HarnessError(Failed, rate_limit)', eCase, eCase.code, routeByCode(eCase), 'case_sensitive', tagger)
  console.log('CASE_PASS|test_02_direct_instance_and_strings')
}

// Case 3
{
  const q1 = new QuotaError('request aborted', 'QUOTA_EXCEEDED')
  const q2 = new QuotaError('request aborted', 'RATE_LIMIT')
  const q3 = new QuotaError('completely different text', 'QUOTA_EXCEEDED')
  const s1 = new SampleError('looks like RATE_LIMIT in message', 'QUOTA_EXCEEDED')
  const rq1 = routeByCode(q1)
  const rq2 = routeByCode(q2)
  const rq3 = routeByCode(q3)
  const rs1 = routeByCode(s1)
  assert.equal(rq1, 'route:quota')
  assert.equal(rq2, 'route:rate_limit')
  assert.equal(rq3, rq1)
  assert.equal(rs1, rq1)
  emitStep('test_03_second_derived_and_code_dispatch', 1, 'QuotaError(QUOTA_EXCEEDED)', q1, q1.code, rq1, inspectAsGenericError(q1), tagger)
  emitStep('test_03_second_derived_and_code_dispatch', 2, 'QuotaError(RATE_LIMIT)', q2, q2.code, rq2, inspectAsGenericError(q2), tagger)
  emitStep('test_03_second_derived_and_code_dispatch', 3, 'QuotaError(diff_msg,QUOTA_EXCEEDED)', q3, q3.code, rq3, inspectAsGenericError(q3), tagger)
  emitStep('test_03_second_derived_and_code_dispatch', 4, 'SampleError(RATE_LIMIT_in_msg,QUOTA_EXCEEDED)', s1, s1.code, rs1, inspectAsGenericError(s1), tagger)
  console.log('CASE_PASS|test_03_second_derived_and_code_dispatch')
}

// Case 4
{
  const eOmitted = new HarnessError('m0', 'C0')
  emitStep('test_04_all_cause_states_and_chain', 1, 'omitted_options', eOmitted, eOmitted.code, '', '', tagger)

  const eEmptyOpt = new HarnessError('m1', 'C1', {})
  emitStep('test_04_all_cause_states_and_chain', 2, 'empty_options', eEmptyOpt, eEmptyOpt.code, '', '', tagger)

  const eUndef = new HarnessError('m2', 'C2', { cause: undefined })
  emitStep('test_04_all_cause_states_and_chain', 3, 'cause_undefined', eUndef, eUndef.code, '', '', tagger)

  const eNull = new HarnessError('m3', 'C3', { cause: null })
  emitStep('test_04_all_cause_states_and_chain', 4, 'cause_null', eNull, eNull.code, '', '', tagger)

  const eZero = new HarnessError('m4', 'C4', { cause: 0 })
  emitStep('test_04_all_cause_states_and_chain', 5, 'cause_zero', eZero, eZero.code, '', '', tagger)

  const shared = { tag: 1 }
  const other = { tag: 1 }
  const sharedTag = tagger.tagOf(shared)
  const otherTag = tagger.tagOf(other)
  assert.notEqual(shared, other)
  assert.notEqual(sharedTag, otherTag)
  const eObj = new HarnessError('m5', 'C5', { cause: shared })
  const reread1 = tagger.tagOf(eObj.cause)
  const reread2 = tagger.tagOf(readReexportedCause(eObj))
  assert.equal(reread1, sharedTag)
  assert.equal(reread2, sharedTag)
  emitStep('test_04_all_cause_states_and_chain', 6, 'cause_shared_object', eObj, eObj.code, '', `reread=${reread1},reexp=${reread2},other=${otherTag}`, tagger)

  const root = new Error('root failure')
  const inner = new HarnessError('inner failure', 'INNER_ERR', { cause: root })
  const outer = new SampleError('outer failure', 'OUTER_ERR', { cause: inner })
  const rootTag = tagger.tagOf(root)
  const innerTag = tagger.tagOf(inner)
  const outerTag = tagger.tagOf(outer)
  assert.equal(outer.cause, inner)
  const walkedInnerTag = tagger.tagOf(outer.cause)
  assert.equal(outer.cause.cause, root)
  const walkedRootTag = tagger.tagOf(outer.cause.cause)
  assert.equal(outer.cause.code, 'INNER_ERR')
  assert.equal(outer.cause.cause.message, 'root failure')
  emitStep(
    'test_04_all_cause_states_and_chain',
    7,
    'chain_outer_to_inner_to_root',
    outer,
    outer.code,
    routeByCode(outer),
    `outer=${outerTag},inner=${walkedInnerTag},root=${walkedRootTag},inner_code=${outer.cause.code},root_msg=${outer.cause.cause.message}`,
    tagger,
  )
  console.log('CASE_PASS|test_04_all_cause_states_and_chain')
}

// Case 5
{
  const shared = { origin: 'reexport' }
  const direct = new HarnessError('cross module', 'RATE_LIMIT', { cause: shared })
  assert.equal(direct instanceof ReHarnessError, true)
  const reCode = readReexportedCode(direct)
  assert.equal(reCode, 'RATE_LIMIT')
  assert.equal(direct.code, 'RATE_LIMIT')
  assert.equal(readReexportedCause(direct), direct.cause)
  const hTag = tagger.tagOf(direct)
  const cTag = tagger.tagOf(readReexportedCause(direct))
  emitStep(
    'test_05_cross_module_reexport_and_readonly_read',
    1,
    'reexport_identity_and_readonly_code',
    direct,
    reCode,
    routeByCode(direct),
    `handle=${hTag},cause=${cTag},direct_code=${direct.code}`,
    tagger,
  )
  console.log('CASE_PASS|test_05_cross_module_reexport_and_readonly_read')
}

console.log('ALL_SPEC_PASS|5')
"""


def sha256_bytes(data: bytes) -> str:
    return hashlib.sha256(data).hexdigest()


def sha256_file(path: pathlib.Path) -> str:
    h = hashlib.sha256()
    with path.open("rb") as fh:
        for chunk in iter(lambda: fh.read(1 << 20), b""):
            h.update(chunk)
    return h.hexdigest()


def run_cmd(
    cmd: list[str],
    cwd: pathlib.Path | None = None,
    env: dict[str, str] | None = None,
    text: bool = True,
) -> subprocess.CompletedProcess[Any]:
    exe = shutil.which(cmd[0])
    if exe is None and pathlib.Path(cmd[0]).is_file():
        exe = cmd[0]
    if exe is None:
        raise VerifyError(f"missing tool or executable `{cmd[0]}`")
    try:
        return subprocess.run(
            [exe, *cmd[1:]],
            cwd=str(cwd) if cwd else None,
            env=env,
            capture_output=True,
            text=text,
            encoding="utf-8" if text else None,
            errors="replace" if text else None,
        )
    except (FileNotFoundError, OSError) as exc:
        raise VerifyError(f"failed to execute `{cmd[0]}`: {exc}") from exc


def git_out(repo: pathlib.Path, args: list[str]) -> str:
    proc = run_cmd(["git", "-C", str(repo), *args])
    if proc.returncode != 0:
        raise VerifyError(f"git command failed ({args}): {proc.stderr.strip()}")
    return proc.stdout


def git_blob_hash(repo: pathlib.Path, commit: str, rel_path: str) -> str:
    proc = run_cmd(["git", "-C", str(repo), "rev-parse", "--verify", f"{commit}:{rel_path}"])
    if proc.returncode != 0:
        raise VerifyError(f"missing git object {commit}:{rel_path}: {proc.stderr.strip()}")
    return proc.stdout.strip()


def git_blob_bytes(repo: pathlib.Path, commit: str, rel_path: str) -> bytes:
    proc = run_cmd(["git", "-C", str(repo), "show", f"{commit}:{rel_path}"], text=False)
    if proc.returncode != 0:
        err = proc.stderr.decode("utf-8", errors="replace").strip()
        raise VerifyError(f"cannot read {commit}:{rel_path}: {err}")
    return proc.stdout


def parse_workspace_patterns(yaml_text: str) -> list[str]:
    patterns: list[str] = []
    in_packages = False
    for raw in yaml_text.splitlines():
        line = raw.split("#", 1)[0].rstrip()
        if not line.strip():
            continue
        if re.match(r"^packages\s*:\s*$", line):
            in_packages = True
            continue
        if in_packages:
            if not line.startswith((" ", "\t", "-")):
                break
            m = re.match(r"^\s*-\s+(.+?)\s*$", line)
            if m:
                pat = m.group(1).strip().strip("'\"")
                if pat and not pat.startswith("!"):
                    patterns.append(pat.rstrip("/"))
    return patterns


def glob_to_regex(pattern: str) -> re.Pattern[str]:
    parts = [re.escape(part).replace(r"\*", r"[^/]+") for part in pattern.split("/")]
    return re.compile("^" + "/".join(parts) + "$")


def classify_manifest_edges(pkg_json: dict[str, Any]) -> dict[str, list[dict[str, str]]]:
    edges: dict[str, list[dict[str, str]]] = {
        "runtime": [],
        "type": [],
        "peer_or_dev": [],
        "config": [],
        "unknown": [],
    }
    for name, ver in sorted((pkg_json.get("dependencies") or {}).items()):
        edges["runtime"].append({"package": name, "spec": str(ver)})
    for field in ("peerDependencies", "devDependencies"):
        for name, ver in sorted((pkg_json.get(field) or {}).items()):
            edges["peer_or_dev"].append({"package": name, "spec": str(ver), "field": field})
    if pkg_json.get("types") or pkg_json.get("typings"):
        edges["type"].append({"target": str(pkg_json.get("types") or pkg_json.get("typings"))})
    for field in ("scripts", "publishConfig", "exports"):
        if field in pkg_json:
            edges["config"].append({"field": field})
    for key in sorted(pkg_json.keys()):
        if key.endswith("Dependencies") and key not in ("dependencies", "peerDependencies", "devDependencies", "optionalDependencies"):
            for name, ver in sorted((pkg_json.get(key) or {}).items()):
                edges["unknown"].append({"package": name, "spec": str(ver), "field": key})
        elif key == "optionalDependencies":
            for name, ver in sorted((pkg_json.get(key) or {}).items()):
                edges["runtime"].append({"package": name, "spec": str(ver), "field": key})
    return edges


def scan_ts_imports(source_text: str) -> list[dict[str, str]]:
    imports: list[dict[str, str]] = []
    # Strip line/block comments outside quoted strings using loads_jsonc comment scanner pattern.
    stripped_chars: list[str] = []
    i = 0
    n = len(source_text)
    quote: str | None = None
    while i < n:
        ch = source_text[i]
        if quote is not None:
            stripped_chars.append(ch)
            if ch == "\\" and i + 1 < n:
                stripped_chars.append(source_text[i + 1])
                i += 2
                continue
            if ch == quote:
                quote = None
            i += 1
        elif ch in ("'", '"', "`"):
            quote = ch
            stripped_chars.append(ch)
            i += 1
        elif ch == "/" and i + 1 < n and source_text[i + 1] == "/":
            i += 2
            while i < n and source_text[i] not in "\r\n":
                i += 1
        elif ch == "/" and i + 1 < n and source_text[i + 1] == "*":
            i += 2
            while i + 1 < n and not (source_text[i] == "*" and source_text[i + 1] == "/"):
                i += 1
            i += 2
        else:
            stripped_chars.append(ch)
            i += 1
    clean_src = "".join(stripped_chars)

    def _classify_clause(kw: str, clause: str) -> str:
        c = clause.strip()
        if re.match(r"^type\b", c):
            return "type"
        m_braces = re.fullmatch(r"\{([\s\S]*)\}", c)
        if kw == "import" and m_braces:
            items = [item.strip() for item in m_braces.group(1).split(",") if item.strip()]
            if items and all(re.match(r"^type\s+[A-Za-z_$]", item) for item in items):
                return "type"
        return "runtime"

    stmt_re = re.compile(
        r"(?:^|[\n;])\s*(?:(import|export)\s+([\s\S]*?)\s+from\s+['\"]([^'\"]+)['\"]|import\s+['\"]([^'\"]+)['\"])",
        re.MULTILINE,
    )
    for m in stmt_re.finditer(clean_src):
        if m.group(4) is not None:
            imports.append({"kind": "runtime", "specifier": m.group(4)})
        else:
            kw, clause, spec_str = m.group(1), m.group(2), m.group(3)
            imports.append({"kind": _classify_clause(kw, clause), "specifier": spec_str})
    return imports


def _build_workspace_entry_resolver(
    repo: pathlib.Path,
    commit: str,
    manifests: list[str],
    all_files_set: set[str],
) -> dict[str, str]:
    """Map workspace package names to pinned repo source entry files."""
    pkg_dirs: dict[str, str] = {}
    for man_rel in manifests:
        pkg_json = json.loads(git_blob_bytes(repo, commit, man_rel).decode("utf-8"))
        name = pkg_json.get("name")
        if isinstance(name, str) and name:
            pkg_dirs[name] = man_rel[: -len("/package.json")]

    def _resolve_target(rel_hint: str) -> str | None:
        norm = rel_hint.strip()
        if norm.startswith("./"):
            norm = norm[2:]
        norm = norm.rstrip("/")
        candidates = (
            [norm]
            if norm.endswith((".ts", ".tsx", ".mts", ".cts", ".js", ".mjs"))
            else [f"{norm}/index.ts", f"{norm}.ts", f"{norm}/index.mts", f"{norm}/src/index.ts"]
        )
        for cand in candidates:
            if cand in all_files_set:
                return cand
        return None

    resolved: dict[str, str] = {}
    if "tsconfig.base.json" in all_files_set:
        ts_base = loads_jsonc(git_blob_bytes(repo, commit, "tsconfig.base.json").decode("utf-8"))
        paths_cfg = ts_base.get("compilerOptions", {}).get("paths", {})
        for alias, targets in paths_cfg.items():
            if "*" in alias or not isinstance(targets, list) or not targets:
                continue
            hit = _resolve_target(str(targets[0]))
            if hit:
                resolved[alias] = hit
    for pkg_name, pkg_dir in pkg_dirs.items():
        if pkg_name not in resolved:
            hit = _resolve_target(f"{pkg_dir}/src/index.ts") or _resolve_target(f"{pkg_dir}/src")
            if hit:
                resolved[pkg_name] = hit
    return resolved


def _resolve_repo_import(src_rel: str, spec_imp: str, ws_entries: Mapping[str, str]) -> str | None:
    if spec_imp.startswith((".", "/")):
        src_parent = "/".join(src_rel.split("/")[:-1])
        resolved_parts: list[str] = []
        for part in (f"{src_parent}/{spec_imp}" if src_parent else spec_imp).split("/"):
            if not part or part == ".":
                continue
            if part == "..":
                if resolved_parts:
                    resolved_parts.pop()
            else:
                resolved_parts.append(part)
        return "/".join(resolved_parts)
    if spec_imp in ws_entries:
        return ws_entries[spec_imp]
    return None


def _entry_applies_to_plan(entry: dict[str, Any], plan_id: str) -> bool:
    if "plan" in entry:
        return str(entry["plan"]) == plan_id
    if "plans" in entry:
        return plan_id in [str(x) for x in entry["plans"]]
    return True


def _strip_auto_line_comments(src: str) -> str:
    return "\n".join(line.split("//", 1)[0] for line in src.splitlines())


def verify_barrel_reexports(
    spec: PlanSpec,
    sym_map: dict[str, Any],
    ts_source: str,
    auto_source: str,
    root: pathlib.Path,
    repo: pathlib.Path,
    commit: str,
    leaf_cfg: dict[str, Any],
    lock: dict[str, Any],
) -> list[str]:
    clean_auto = _strip_auto_line_comments(auto_source)
    if re.search(r"^\s*pub\s+(fn|type|const|spec|enum)\b", clean_auto, re.MULTILINE):
        raise VerifyError(f"barrel module `{spec.target_rel}` must not define local pub symbols")

    reexport_bindings: dict[str, tuple[str, str, int]] = {}
    for m in re.finditer(
        r"^\s*pub\s+use\s+([A-Za-z_][A-Za-z0-9_]*)\.([A-Za-z_][A-Za-z0-9_]*)(?:\s+as\s+([A-Za-z_][A-Za-z0-9_]*))?\s*$",
        clean_auto,
        re.MULTILINE,
    ):
        mod_name, src_sym, alias_name = m.group(1), m.group(2), m.group(3)
        export_name = alias_name or src_sym
        if export_name in reexport_bindings:
            raise VerifyError(f"duplicate barrel binding `{export_name}` in `{spec.target_rel}`")
        reexport_bindings[export_name] = (mod_name, src_sym, m.start())

    expected_imps = leaf_cfg.get("expected_static_imports", [])
    clean_ts = "\n".join(re.sub(r"//.*", "", ln) for ln in ts_source.splitlines())
    for imp_spec in expected_imps:
        if not re.search(rf"""^export\s+\*\s+from\s+['"]{re.escape(imp_spec)}['"]""", clean_ts, re.MULTILINE):
            raise VerifyError(f"upstream barrel `{spec.map_rel}` missing `export * from '{imp_spec}'`")

    child_ts_cache: dict[str, str] = {}
    child_at_cache: dict[str, str] = {}
    child_blob_cache: dict[str, str] = {}
    child_map_cache: dict[str, dict[str, Any]] = {}
    pkg_src_dir = pathlib.PurePosixPath(leaf_cfg["source"]).parent.as_posix()

    def _find_child_entry(src_plan: str, child_ts_rel: str) -> dict[str, Any] | None:
        lock_leaf = lock.get("leaves", {}).get(src_plan)
        if not lock_leaf:
            return None
        if lock_leaf.get("source") == child_ts_rel:
            return lock_leaf
        for peer in list(lock_leaf.get("scc_peer_sources") or []):
            if peer.get("source") == child_ts_rel:
                return peer
        return None

    def verify_child_provenance(mod_name: str, src_plan: str, src_blob: str) -> tuple[str, str, dict[str, Any]]:
        child_ts_rel = f"{pkg_src_dir}/{mod_name}.ts"
        child_at_rel = f"{pkg_src_dir}/{mod_name}.at"
        child_entry = _find_child_entry(src_plan, child_ts_rel)
        if not child_entry or child_entry.get("source_blob") != src_blob:
            raise VerifyError(f"barrel map child mismatch for `{mod_name}` (plan {src_plan})")
        if child_ts_rel not in child_blob_cache:
            child_blob_cache[child_ts_rel] = git_blob_hash(repo, commit, child_ts_rel)
        actual_blob = child_blob_cache[child_ts_rel]
        if actual_blob != src_blob:
            raise VerifyError(f"barrel child blob mismatch `{child_ts_rel}`: {actual_blob} != {src_blob}")
        if mod_name not in child_ts_cache:
            child_at_path = root / child_at_rel
            if not child_at_path.is_file():
                raise VerifyError(f"missing barrel child Auto source `{child_at_path}`")
            child_ts_cache[mod_name] = git_blob_bytes(repo, commit, child_ts_rel).decode("utf-8")
            child_at_cache[mod_name] = _strip_auto_line_comments(child_at_path.read_text(encoding="utf-8"))
        map_rel = child_entry.get("map", "")
        if map_rel not in child_map_cache:
            child_map_path = root / map_rel
            if not child_map_path.is_file():
                raise VerifyError(f"missing child symbol map `{child_map_path}` for plan {src_plan}")
            child_map_cache[map_rel] = tomllib.loads(child_map_path.read_text(encoding="utf-8"))
        return child_ts_cache[mod_name], child_at_cache[mod_name], child_map_cache[map_rel]

    def _child_defines_or_reexports(child_at: str, src_target: str) -> bool:
        if re.search(rf"\bpub\s+(?:fn|type|const|spec|enum)\s+{re.escape(src_target)}\b", child_at):
            return True
        if re.search(
            rf"^\s*pub\s+use\s+[A-Za-z_][A-Za-z0-9_]*\.(?:{re.escape(src_target)}|[A-Za-z_][A-Za-z0-9_]*\s+as\s+{re.escape(src_target)})\s*$",
            child_at,
            re.MULTILINE,
        ):
            return True
        return False

    def _child_map_owns_symbol(child_map: dict[str, Any], src_plan: str, up_full: str, up_leaf: str) -> bool:
        ns_prefix = f"{up_leaf}."
        for cs in child_map.get("symbols", []):
            if not _entry_applies_to_plan(cs, src_plan):
                continue
            cs_up = cs.get("upstream", "")
            cs_leaf = cs_up.split(".")[-1]
            if cs_up == up_full or cs_leaf == up_leaf or cs_up.startswith(ns_prefix):
                return True
        return False

    checked: list[str] = []
    runtime_count = 0
    for entry in sym_map.get("symbols", []):
        if not _entry_applies_to_plan(entry, spec.plan_id):
            continue
        up_full = entry["upstream"]
        tgt_full = entry["target"]
        up_leaf = up_full.split(".")[-1]
        tgt_leaf = tgt_full.split(".")[-1]
        src_mod = entry["source_module"]
        src_plan = str(entry["source_plan"])
        src_blob = entry["source_blob"]
        src_target = entry.get("source_target", tgt_leaf)
        child_ts, child_at, child_map = verify_child_provenance(src_mod, src_plan, src_blob)
        if not _child_map_owns_symbol(child_map, src_plan, up_full, up_leaf):
            raise VerifyError(
                f"barrel symbol `{up_full}` claims source_plan `{src_plan}` on `{src_mod}`, "
                f"but child map does not bind `{up_full}` under plan `{src_plan}`"
            )
        if not re.search(rf"\bexport\b[\s\S]{{0,80}}\b{re.escape(up_leaf)}\b", child_ts):
            raise VerifyError(f"upstream export `{up_full}` not found in `{pkg_src_dir}/{src_mod}.ts`")
        bound = reexport_bindings.get(tgt_leaf)
        if not bound or bound[0] != src_mod or bound[1] != src_target:
            raise VerifyError(
                f"barrel re-export `{tgt_leaf}` expected `{src_mod}.{src_target}` in `{spec.target_rel}`, got {bound}"
            )
        if not _child_defines_or_reexports(child_at, src_target):
            raise VerifyError(
                f"barrel target `{src_mod}.{src_target}` not defined as `pub` in `{pkg_src_dir}/{src_mod}.at`"
            )
        if entry.get("kind") == "reexport":
            runtime_count += 1
        checked.append(f"{up_full} -> {src_mod}.{tgt_leaf}")

    expected_rt = sym_map.get("expected_runtime_export_count")
    if expected_rt is not None and runtime_count != int(expected_rt):
        raise VerifyError(f"barrel runtime export count mismatch: got {runtime_count}, expected {expected_rt}")

    for entry in sym_map.get("type_exports", []):
        src_mod = entry["source_module"]
        tgt_leaf = entry["target"]
        src_target = entry.get("source_target", tgt_leaf)
        src_plan = str(entry["source_plan"])
        src_blob = entry["source_blob"]
        _, child_at, _ = verify_child_provenance(src_mod, src_plan, src_blob)
        bound = reexport_bindings.get(tgt_leaf)
        if not bound or bound[0] != src_mod or bound[1] != src_target:
            raise VerifyError(f"barrel type/helper re-export `{src_mod}.{src_target}` (as `{tgt_leaf}`) missing in `{spec.target_rel}`")
        if not _child_defines_or_reexports(child_at, src_target):
            raise VerifyError(f"barrel type/helper target `{src_mod}.{src_target}` missing in `{pkg_src_dir}/{src_mod}.at`")

    return checked


def verify_symbol_presence(
    spec: PlanSpec,
    sym_map: dict[str, Any],
    ts_source: str,
    auto_source: str,
    auto_test: str,
    ts_test: str,
    root: pathlib.Path | None = None,
    repo: pathlib.Path | None = None,
    commit: str | None = None,
    leaf_cfg: dict[str, Any] | None = None,
    lock: dict[str, Any] | None = None,
) -> list[str]:
    if sym_map.get("barrel") and root and repo and commit and leaf_cfg is not None and lock is not None:
        checked = verify_barrel_reexports(spec, sym_map, ts_source, auto_source, root, repo, commit, leaf_cfg, lock)
    else:
        checked = []
        for entry in sym_map.get("symbols", []):
            if not _entry_applies_to_plan(entry, spec.plan_id):
                continue
            up_full = entry["upstream"]
            tgt_full = entry["target"]
            up_leaf = up_full.split(".")[-1]
            tgt_leaf = tgt_full.split(".")[-1]
            if entry.get("kind") != "static-constructor":
                lead_b = r"\b" if (up_leaf and (up_leaf[0].isalnum() or up_leaf[0] == "_")) else ""
                tail_b = r"\b" if (up_leaf and (up_leaf[-1].isalnum() or up_leaf[-1] == "_")) else ""
                if not re.search(rf"{lead_b}{re.escape(up_leaf)}{tail_b}", ts_source):
                    raise VerifyError(f"upstream symbol `{up_full}` not found in pinned `{spec.map_rel}` source")
            sym_kind = entry.get("kind", "")
            if sym_kind in ("fn", "function", "static_fn", "method"):
                tgt_pat = rf"\b(?:pub\s+)?(?:static\s+)?fn\s+{re.escape(tgt_leaf)}\b"
            elif sym_kind == "type":
                tgt_pat = rf"\b(?:pub\s+)?(?:type|spec|enum|fn)\s+{re.escape(tgt_leaf)}\b"
            elif sym_kind == "global":
                tgt_pat = rf"\bvar\s+{re.escape(tgt_leaf)}\b"
            elif sym_kind == "const":
                tgt_pat = rf"\b(?:pub\s+)?const\s+{re.escape(tgt_leaf)}\b"
            else:
                tgt_pat = rf"\b{re.escape(tgt_leaf)}\b"
            reexport_pat = rf"\bpub\s+use\s+[A-Za-z0-9_.]+\.{re.escape(tgt_leaf)}\b"
            if not (re.search(tgt_pat, auto_source) or re.search(reexport_pat, auto_source)):
                auto_map_target = sym_map.get("target_path", spec.target_rel)
                raise VerifyError(f"mapped target symbol `{tgt_full}` missing in `{auto_map_target}`")
            checked.append(f"{up_full} -> {tgt_full}")

    for entry in sym_map.get("tests", []):
        if not _entry_applies_to_plan(entry, spec.plan_id):
            continue
        up_name = entry["upstream"]
        tgt_name = entry["target"]
        if up_name not in ts_test:
            raise VerifyError(f"upstream test case `{up_name}` missing in pinned upstream spec")
        if not re.search(rf"\bfn\s+{re.escape(tgt_name)}\b", auto_test):
            raise VerifyError(f"mapped Auto test function `{tgt_name}` missing in `{spec.test_rel}`")
    return checked


def check_source(
    plan_id: str,
    repo: pathlib.Path,
    root: pathlib.Path,
    out_dir: pathlib.Path,
    commit_override: str | None = None,
) -> dict[str, Any]:
    if plan_id not in PLAN_SPECS:
        raise VerifyError(f"unsupported plan id `{plan_id}`")
    spec = PLAN_SPECS[plan_id]
    if not repo.is_dir():
        raise VerifyError(f"upstream repo path does not exist: {repo}")

    lock_path = root / "upstream" / "dsh.lock"
    if not lock_path.is_file():
        raise VerifyError(f"missing lock file: {lock_path}")
    lock = tomllib.loads(lock_path.read_text(encoding="utf-8"))

    up_cfg = lock.get("upstream", {})
    ws_cfg = lock.get("workspace", {})
    pinned_commit = up_cfg.get("commit", "")
    if not pinned_commit:
        raise VerifyError("upstream.commit missing in upstream/dsh.lock")
    if commit_override is not None:
        resolved_override = git_out(repo, ["rev-parse", "--verify", f"{commit_override}^{{commit}}"]).strip()
        if resolved_override != pinned_commit:
            raise VerifyError(
                f"wrong upstream commit `{commit_override}` (resolved {resolved_override}); expected pinned RC commit `{pinned_commit}`"
            )
    commit = pinned_commit
    resolved_commit = git_out(repo, ["rev-parse", "--verify", f"{commit}^{{commit}}"]).strip()
    if resolved_commit != pinned_commit:
        raise VerifyError(f"resolved commit `{resolved_commit}` != pinned `{pinned_commit}`")

    # Verify license file & blob.
    license_rel = up_cfg["license_path"]
    license_file = root / license_rel
    if not license_file.is_file():
        raise VerifyError(f"missing license file: {license_file}")
    actual_lic_blob = git_blob_hash(repo, commit, "LICENSE")
    if actual_lic_blob != up_cfg["license_blob"]:
        raise VerifyError(f"LICENSE blob mismatch: got {actual_lic_blob}, expected {up_cfg['license_blob']}")
    if license_file.read_bytes().replace(b"\r\n", b"\n") != git_blob_bytes(repo, commit, "LICENSE").replace(b"\r\n", b"\n"):
        raise VerifyError(f"local license copy `{license_rel}` diverges from {commit}:LICENSE")

    # Verify pnpm-workspace.yaml & pnpm-lock.yaml blobs.
    ws_yaml_blob = git_blob_hash(repo, commit, ws_cfg["workspace_yaml"])
    if ws_yaml_blob != ws_cfg["workspace_yaml_blob"]:
        raise VerifyError(
            f"pnpm-workspace.yaml blob mismatch: got {ws_yaml_blob}, expected {ws_cfg['workspace_yaml_blob']}"
        )
    lock_yaml_blob = git_blob_hash(repo, commit, ws_cfg["pnpm_lock"])
    if lock_yaml_blob != ws_cfg["pnpm_lock_blob"]:
        raise VerifyError(
            f"pnpm-lock.yaml blob mismatch: got {lock_yaml_blob}, expected {ws_cfg['pnpm_lock_blob']}"
        )

    # Enumerate workspace manifests using single-segment matching.
    ws_yaml_text = git_blob_bytes(repo, commit, ws_cfg["workspace_yaml"]).decode("utf-8")
    patterns = parse_workspace_patterns(ws_yaml_text)
    regexes = [glob_to_regex(pat) for pat in patterns]
    all_files = git_out(repo, ["ls-tree", "-r", "--name-only", commit]).splitlines()
    manifests: list[str] = []
    excluded_pkg_jsons: list[str] = []
    for path in all_files:
        if path == "package.json":
            excluded_pkg_jsons.append(path)
            continue
        if not path.endswith("/package.json"):
            continue
        pkg_dir = path[: -len("/package.json")]
        if any(rx.match(pkg_dir) for rx in regexes):
            manifests.append(path)
        else:
            excluded_pkg_jsons.append(path)

    by_prefix: dict[str, int] = {}
    for m in manifests:
        top = m.split("/", 1)[0]
        by_prefix[top] = by_prefix.get(top, 0) + 1

    expected_total = int(ws_cfg["expected_total_manifests"])
    expected_vendor = int(ws_cfg["expected_vendor_manifests"])
    if len(manifests) != expected_total:
        raise VerifyError(f"workspace manifest count mismatch: got {len(manifests)}, expected {expected_total}")
    if by_prefix.get("vendor", 0) != expected_vendor:
        raise VerifyError(
            f"vendor manifest count mismatch: got {by_prefix.get('vendor', 0)}, expected {expected_vendor}"
        )

    all_files_set = set(all_files)
    ws_entries = _build_workspace_entry_resolver(repo, commit, manifests, all_files_set)

    # Verify all leaves in lock exist at exact blob hashes and inspect static/workspace imports.
    leaves_report: dict[str, Any] = {}
    unique_sources: dict[str, list[str]] = {}
    covered_sources: dict[str, list[str]] = {}
    for leaf_id, leaf_cfg in sorted((lock.get("leaves") or {}).items()):
        src_rel = leaf_cfg["source"]
        unique_sources.setdefault(src_rel, []).append(leaf_id)
        covered_sources.setdefault(src_rel, []).append(leaf_id)
        src_blob = git_blob_hash(repo, commit, src_rel)
        if src_blob != leaf_cfg["source_blob"]:
            raise VerifyError(
                f"leaf {leaf_id} source blob mismatch for `{src_rel}`: got {src_blob}, expected {leaf_cfg['source_blob']}"
            )
        src_text = git_blob_bytes(repo, commit, src_rel).decode("utf-8")
        static_imports = scan_ts_imports(src_text)
        runtime_imports = [imp["specifier"] for imp in static_imports if imp.get("kind") == "runtime"]
        type_imports = [imp["specifier"] for imp in static_imports if imp.get("kind") == "type"]
        if "expected_static_imports" in leaf_cfg:
            expected_imps = list(leaf_cfg["expected_static_imports"])
            if runtime_imports != expected_imps:
                raise VerifyError(
                    f"leaf {leaf_id} runtime imports mismatch for `{src_rel}`: "
                    f"got {runtime_imports}, expected {expected_imps}"
                )
        if "expected_type_imports" in leaf_cfg:
            expected_type_imps = list(leaf_cfg["expected_type_imports"])
            if type_imports != expected_type_imps:
                raise VerifyError(
                    f"leaf {leaf_id} type imports mismatch for `{src_rel}`: "
                    f"got {type_imports}, expected {expected_type_imps}"
                )
        resolved_runtime_edges: list[str] = []
        for spec_imp in runtime_imports:
            resolved = _resolve_repo_import(src_rel, spec_imp, ws_entries)
            if resolved is not None and resolved not in resolved_runtime_edges:
                resolved_runtime_edges.append(resolved)
        peer_cfgs = list(leaf_cfg.get("scc_peer_sources") or [])
        peer_sources = [p["source"] for p in peer_cfgs]
        deferred_sources = list(leaf_cfg.get("scc_deferred_sources") or [])
        if "depends_on" in leaf_cfg:
            all_leaves = lock.get("leaves") or {}
            dep_sources: list[str] = []
            for dep_id in leaf_cfg["depends_on"]:
                if dep_id not in all_leaves:
                    raise VerifyError(f"leaf {leaf_id} depends on unknown lock leaf `{dep_id}`")
                dep_leaf = all_leaves[dep_id]
                dep_sources.append(dep_leaf["source"])
                for dp in (dep_leaf.get("scc_peer_sources") or []):
                    dep_sources.append(dp["source"])
            allowed_runtime_targets = set(dep_sources)
            if peer_cfgs or deferred_sources:
                allowed_runtime_targets.add(src_rel)
                allowed_runtime_targets.update(peer_sources)
                allowed_runtime_targets.update(deferred_sources)
            for resolved in resolved_runtime_edges:
                if resolved not in allowed_runtime_targets:
                    raise VerifyError(
                        f"leaf {leaf_id} runtime import resolved to `{resolved}`, "
                        f"missing from declared depends_on sources {sorted(allowed_runtime_targets)}"
                    )
        elif resolved_runtime_edges:
            raise VerifyError(
                f"leaf {leaf_id} has repo runtime imports {resolved_runtime_edges} but declares no `depends_on`"
            )

        scc_peers_report: list[dict[str, Any]] = []
        for peer in peer_cfgs:
            p_src = peer["source"]
            covered_sources.setdefault(p_src, []).append(f"{leaf_id}:{p_src}")
            p_blob = git_blob_hash(repo, commit, p_src)
            if p_blob != peer["source_blob"]:
                raise VerifyError(
                    f"leaf {leaf_id} scc peer source blob mismatch for `{p_src}`: "
                    f"got {p_blob}, expected {peer['source_blob']}"
                )
            p_text = git_blob_bytes(repo, commit, p_src).decode("utf-8")
            p_static = scan_ts_imports(p_text)
            p_rt_imps = [imp["specifier"] for imp in p_static if imp.get("kind") == "runtime"]
            p_ty_imps = [imp["specifier"] for imp in p_static if imp.get("kind") == "type"]
            if "expected_static_imports" in peer:
                if p_rt_imps != list(peer["expected_static_imports"]):
                    raise VerifyError(
                        f"leaf {leaf_id} scc peer `{p_src}` runtime imports mismatch: "
                        f"got {p_rt_imps}, expected {list(peer['expected_static_imports'])}"
                    )
            if "expected_type_imports" in peer:
                if p_ty_imps != list(peer["expected_type_imports"]):
                    raise VerifyError(
                        f"leaf {leaf_id} scc peer `{p_src}` type imports mismatch: "
                        f"got {p_ty_imps}, expected {list(peer['expected_type_imports'])}"
                    )
            p_resolved_edges: list[str] = []
            for spec_imp in p_rt_imps:
                resolved = _resolve_repo_import(p_src, spec_imp, ws_entries)
                if resolved is not None and resolved not in p_resolved_edges:
                    p_resolved_edges.append(resolved)
            allowed_peer_targets = set(dep_sources if "depends_on" in leaf_cfg else [])
            allowed_peer_targets.add(src_rel)
            allowed_peer_targets.update(peer_sources)
            allowed_peer_targets.update(deferred_sources)
            for resolved in p_resolved_edges:
                if resolved not in allowed_peer_targets:
                    raise VerifyError(
                        f"leaf {leaf_id} scc peer `{p_src}` import resolved to `{resolved}`, "
                        f"missing from declared SCC/depends_on sources {sorted(allowed_peer_targets)}"
                    )
            scc_peers_report.append({
                "source": p_src,
                "source_blob": p_blob,
                "runtime_imports": p_rt_imps,
                "type_imports": p_ty_imps,
                "resolved_runtime_edges": p_resolved_edges,
            })
        pkg_dir = src_rel.split("/src/", 1)[0] if "/src/" in src_rel else ""
        manifest_rel = f"{pkg_dir}/package.json" if pkg_dir else ""
        manifest_edges: dict[str, Any] = {}
        if manifest_rel and manifest_rel in manifests:
            pkg_json = json.loads(git_blob_bytes(repo, commit, manifest_rel).decode("utf-8"))
            manifest_edges = classify_manifest_edges(pkg_json)
        if "package_json_blob" in leaf_cfg:
            actual_pkg_blob = git_blob_hash(repo, commit, leaf_cfg["package_json"])
            if actual_pkg_blob != leaf_cfg["package_json_blob"]:
                raise VerifyError(
                    f"leaf {leaf_id} package.json blob mismatch: got {actual_pkg_blob}, expected {leaf_cfg['package_json_blob']}"
                )
        if "test_blob" in leaf_cfg:
            actual_test_blob = git_blob_hash(repo, commit, leaf_cfg["test"])
            if actual_test_blob != leaf_cfg["test_blob"]:
                raise VerifyError(
                    f"leaf {leaf_id} test blob mismatch for `{leaf_cfg['test']}`: got {actual_test_blob}, expected {leaf_cfg['test_blob']}"
                )
        leaves_report[leaf_id] = {
            "source": src_rel,
            "source_blob": src_blob,
            "static_imports": static_imports,
            "runtime_imports": runtime_imports,
            "type_imports": type_imports,
            "resolved_runtime_edges": resolved_runtime_edges,
            "manifest_edges": manifest_edges,
            "scc_peers": scc_peers_report,
            "scc_deferred_sources": deferred_sources,
        }

    # Verify map file and symbol correspondence for requested plan.
    map_path = root / spec.map_rel
    if not map_path.is_file():
        raise VerifyError(f"missing symbol map `{map_path}`")
    sym_map = tomllib.loads(map_path.read_text(encoding="utf-8"))
    leaf_cfg = lock["leaves"][spec.lock_key]
    if spec.upstream_license_rel:
        if "license_path" not in leaf_cfg or "license_blob" not in leaf_cfg:
            raise VerifyError(f"leaf {spec.lock_key} missing license_path/license_blob in lock")
        leaf_lic_file = root / leaf_cfg["license_path"]
        if not leaf_lic_file.is_file():
            raise VerifyError(f"missing package license file: {leaf_lic_file}")
        actual_leaf_lic_blob = git_blob_hash(repo, commit, spec.upstream_license_rel)
        if actual_leaf_lic_blob != leaf_cfg["license_blob"]:
            raise VerifyError(
                f"package license blob mismatch for `{spec.upstream_license_rel}`: "
                f"got {actual_leaf_lic_blob}, expected {leaf_cfg['license_blob']}"
            )
        if leaf_lic_file.read_bytes().replace(b"\r\n", b"\n") != git_blob_bytes(
            repo, commit, spec.upstream_license_rel
        ).replace(b"\r\n", b"\n"):
            raise VerifyError(
                f"local package license `{leaf_cfg['license_path']}` diverges from {commit}:{spec.upstream_license_rel}"
            )
        if sym_map.get("license_path") != leaf_cfg["license_path"]:
            raise VerifyError(
                f"map license_path mismatch: {sym_map.get('license_path')} != {leaf_cfg['license_path']}"
            )

    if sym_map.get("upstream_commit") != commit:
        raise VerifyError(f"map upstream_commit mismatch: {sym_map.get('upstream_commit')} != {commit}")
    if sym_map.get("source_blob") != leaf_cfg["source_blob"]:
        raise VerifyError(f"map source_blob mismatch: {sym_map.get('source_blob')} != {leaf_cfg['source_blob']}")

    plan_map_cfg = sym_map.get("plans", {}).get(spec.plan_id, sym_map)
    probe_sha256: str | None = None
    test_blob: str | None = leaf_cfg.get("test_blob")
    test_parts: list[str] = []
    if test_blob is not None:
        map_test_blob = plan_map_cfg.get("test_blob", sym_map.get("test_blob"))
        map_test_path = plan_map_cfg.get("test_path", sym_map.get("test_path"))
        if map_test_blob != test_blob:
            raise VerifyError(f"map test_blob mismatch: {map_test_blob} != {test_blob}")
        test_parts.append(git_blob_bytes(repo, commit, map_test_path).decode("utf-8"))
    if spec.probe_rel:
        probe_rel = leaf_cfg.get("probe")
        if not probe_rel or probe_rel != spec.probe_rel:
            raise VerifyError(f"leaf {spec.lock_key} missing matching probe path: {probe_rel} != {spec.probe_rel}")
        map_probe_path = plan_map_cfg.get("probe_path", sym_map.get("probe_path"))
        if map_probe_path != probe_rel:
            raise VerifyError(f"map probe_path mismatch: {map_probe_path} != {probe_rel}")
        probe_file = root / probe_rel
        if not probe_file.is_file():
            raise VerifyError(f"missing local TS probe `{probe_file}`")
        test_parts.append(probe_file.read_text(encoding="utf-8"))
        probe_sha256 = sha256_file(probe_file)
    if not test_parts:
        raise VerifyError(f"plan {spec.plan_id} has neither upstream test_blob nor local probe")
    ts_test = "\n".join(test_parts)

    auto_src_path = root / spec.target_rel
    auto_test_path = root / spec.test_rel
    if not auto_src_path.is_file():
        raise VerifyError(f"missing Auto target module `{auto_src_path}`")
    if not auto_test_path.is_file():
        raise VerifyError(f"missing Auto test spec `{auto_test_path}`")

    ts_source = git_blob_bytes(repo, commit, sym_map["source_path"]).decode("utf-8")
    auto_source = auto_src_path.read_text(encoding="utf-8")
    auto_test = auto_test_path.read_text(encoding="utf-8")
    for tok in spec.forbidden_tokens:
        if tok in auto_source:
            raise VerifyError(f"forbidden token `{tok}` found in `{spec.target_rel}`")
        if tok in auto_test:
            raise VerifyError(f"forbidden token `{tok}` found in `{spec.test_rel}`")
    if pkg_imp := sym_map.get("package_imports"):
        pac_file = root / pkg_imp["pac_path"]
        if not pac_file.is_file():
            raise VerifyError(f"missing package manifest `{pac_file}`")
        pac_txt = _strip_auto_line_comments(pac_file.read_text(encoding="utf-8"))
        dep_name = pkg_imp["dep_name"]
        dep_path = pkg_imp["dep_path"]
        dep_pat = rf"""dep\s+["']{re.escape(dep_name)}["']\s*\{{[^}}]*path\s*:\s*["']{re.escape(dep_path)}["']"""
        if not re.search(dep_pat, pac_txt, re.DOTALL):
            raise VerifyError(
                f"package manifest `{pkg_imp['pac_path']}` must declare `dep \"{dep_name}\" {{ path: \"{dep_path}\" }}`"
            )
        barrel_prefix = pkg_imp["barrel_prefix"]
        clean_src = _strip_auto_line_comments(auto_source)
        used_from_dep = re.findall(rf"^\s*use\s+({re.escape(dep_name)}\.[A-Za-z0-9_.]+)", clean_src, re.MULTILINE)
        has_scc_shared = bool(list(leaf_cfg.get("scc_shared_targets") or []))
        if not used_from_dep and not has_scc_shared:
            raise VerifyError(f"`{spec.target_rel}` must import runtime helpers via `{barrel_prefix}.*`")
        bad_imports = [u for u in used_from_dep if not u.startswith(f"{barrel_prefix}.")]
        if bad_imports:
            raise VerifyError(
                f"`{spec.target_rel}` bypassed barrel `{barrel_prefix}` via {bad_imports}"
            )
    checked_symbols = verify_symbol_presence(
        spec,
        sym_map,
        ts_source,
        auto_source,
        auto_test,
        ts_test,
        root=root,
        repo=repo,
        commit=commit,
        leaf_cfg=leaf_cfg,
        lock=lock,
    )

    peer_checks: list[dict[str, Any]] = []
    for peer in list(leaf_cfg.get("scc_peer_sources") or []):
        p_map_rel = peer["map"]
        p_map_path = root / p_map_rel
        if not p_map_path.is_file():
            raise VerifyError(f"missing SCC peer symbol map `{p_map_path}`")
        p_map = tomllib.loads(p_map_path.read_text(encoding="utf-8"))
        if p_map.get("upstream_commit") != commit:
            raise VerifyError(f"peer map `{p_map_rel}` upstream_commit mismatch: {p_map.get('upstream_commit')} != {commit}")
        if p_map.get("source_blob") != peer["source_blob"]:
            raise VerifyError(f"peer map `{p_map_rel}` source_blob mismatch: {p_map.get('source_blob')} != {peer['source_blob']}")
        if p_map.get("source_path") != peer["source"]:
            raise VerifyError(f"peer map `{p_map_rel}` source_path mismatch: {p_map.get('source_path')} != {peer['source']}")
        if p_map.get("target_path") != peer["target"]:
            raise VerifyError(f"peer map `{p_map_rel}` target_path mismatch: {p_map.get('target_path')} != {peer['target']}")
        if spec.upstream_license_rel and p_map.get("license_path") != leaf_cfg.get("license_path"):
            raise VerifyError(f"peer map `{p_map_rel}` license_path mismatch: {p_map.get('license_path')} != {leaf_cfg.get('license_path')}")
        if spec.probe_rel and p_map.get("probe_path") != leaf_cfg.get("probe"):
            raise VerifyError(f"peer map `{p_map_rel}` probe_path mismatch: {p_map.get('probe_path')} != {leaf_cfg.get('probe')}")
        p_auto_path = root / peer["target"]
        if not p_auto_path.is_file():
            raise VerifyError(f"missing SCC peer Auto module `{p_auto_path}`")
        p_auto_src = p_auto_path.read_text(encoding="utf-8")
        for tok in spec.forbidden_tokens:
            if tok in p_auto_src:
                raise VerifyError(f"forbidden token `{tok}` found in `{peer['target']}`")
        if p_pkg_imp := p_map.get("package_imports"):
            p_dep = p_pkg_imp["dep_name"]
            p_barrel = p_pkg_imp["barrel_prefix"]
            clean_p_src = _strip_auto_line_comments(p_auto_src)
            p_used = re.findall(rf"^\s*use\s+({re.escape(p_dep)}\.[A-Za-z0-9_.]+)", clean_p_src, re.MULTILINE)
            if not p_used:
                raise VerifyError(f"`{peer['target']}` must import runtime helpers via `{p_barrel}.*`")
            p_bad = [u for u in p_used if not u.startswith(f"{p_barrel}.")]
            if p_bad:
                raise VerifyError(f"`{peer['target']}` bypassed barrel `{p_barrel}` via {p_bad}")
        p_ts_src = git_blob_bytes(repo, commit, peer["source"]).decode("utf-8")
        p_checked = verify_symbol_presence(
            spec,
            p_map,
            p_ts_src,
            p_auto_src,
            auto_test,
            ts_test,
            root=root,
            repo=repo,
            commit=commit,
            leaf_cfg=leaf_cfg,
            lock=lock,
        )
        checked_symbols.extend(p_checked)
        peer_checks.append({
            "source": peer["source"],
            "source_blob": peer["source_blob"],
            "target": peer["target"],
            "target_sha256": sha256_file(p_auto_path),
            "map": p_map_rel,
            "checked_symbols": p_checked,
        })

    shared_targets_report: list[dict[str, Any]] = []
    for shared_rel in list(leaf_cfg.get("scc_shared_targets") or []):
        shared_path = root / shared_rel
        if not shared_path.is_file():
            raise VerifyError(f"missing SCC shared Auto kernel `{shared_path}`")
        shared_src = shared_path.read_text(encoding="utf-8")
        for tok in spec.forbidden_tokens:
            if tok in shared_src:
                raise VerifyError(f"forbidden token `{tok}` found in `{shared_rel}`")
        if pkg_imp := sym_map.get("package_imports"):
            dep_name = pkg_imp["dep_name"]
            barrel_prefix = pkg_imp["barrel_prefix"]
            clean_shared = _strip_auto_line_comments(shared_src)
            shared_used = re.findall(rf"^\s*use\s+({re.escape(dep_name)}\.[A-Za-z0-9_.]+)", clean_shared, re.MULTILINE)
            if not shared_used:
                raise VerifyError(f"`{shared_rel}` must import runtime helpers via `{barrel_prefix}.*`")
            bad_shared = [u for u in shared_used if not u.startswith(f"{barrel_prefix}.")]
            if bad_shared:
                raise VerifyError(f"`{shared_rel}` bypassed barrel `{barrel_prefix}` via {bad_shared}")
        shared_targets_report.append({
            "target": shared_rel,
            "target_sha256": sha256_file(shared_path),
        })

    out_dir.mkdir(parents=True, exist_ok=True)
    graph_payload = {
        "upstream_commit": commit,
        "workspace_patterns": patterns,
        "total_manifests": len(manifests),
        "counts_by_prefix": by_prefix,
        "excluded_package_jsons": excluded_pkg_jsons,
        "unique_source_count": len(unique_sources),
        "unique_sources": unique_sources,
        "covered_source_count": len(covered_sources),
        "covered_sources": covered_sources,
        "leaves": leaves_report,
    }
    graph_path = out_dir / "workspace-graph.json"
    graph_path.write_text(json.dumps(graph_payload, indent=2), encoding="utf-8")

    check_payload = {
        "plan_id": spec.plan_id,
        "commit": commit,
        "source_blob": leaf_cfg["source_blob"],
        "test_blob": test_blob,
        "probe_sha256": probe_sha256,
        "total_manifests": len(manifests),
        "vendor_manifests": by_prefix.get("vendor", 0),
        "checked_symbols": checked_symbols,
        "target_sha256": sha256_file(auto_src_path),
        "target_test_sha256": sha256_file(auto_test_path),
        "peer_checks": peer_checks,
        "shared_targets": shared_targets_report,
        "unique_source_count": len(unique_sources),
        "covered_source_count": len(covered_sources),
        "workspace_graph_path": str(graph_path),
    }
    (out_dir / "source-check.json").write_text(json.dumps(check_payload, indent=2), encoding="utf-8")
    return check_payload


def extract_git_archive(repo: pathlib.Path, commit: str, dest: pathlib.Path) -> None:
    proc = run_cmd(["git", "-C", str(repo), "archive", "--format=tar", commit], text=False)
    if proc.returncode != 0:
        raise VerifyError(f"git archive failed for `{commit}`: {proc.stderr.decode('utf-8', errors='replace')}")
    dest.mkdir(parents=True, exist_ok=True)
    with tarfile.open(fileobj=io.BytesIO(proc.stdout), mode="r:") as tf:
        for member in tf.getmembers():
            if member.issym() or member.islnk():
                # Windows non-admin checkouts cannot create arbitrary symlinks cleanly;
                # skip symlink entries (never create junctions/symlinks) while extracting all real files.
                continue
            target = (dest / member.name).resolve()
            if not str(target).startswith(str(dest.resolve())):
                raise VerifyError(f"unsafe tar entry path: {member.name}")
            if member.isdir():
                target.mkdir(parents=True, exist_ok=True)
            elif member.isfile():
                target.parent.mkdir(parents=True, exist_ok=True)
                extracted = tf.extractfile(member)
                if extracted is None:
                    raise VerifyError(f"cannot read tar member `{member.name}`")
                target.write_bytes(extracted.read())


def _reject_dup_json_keys(pairs: list[tuple[str, Any]]) -> dict[str, Any]:
    out: dict[str, Any] = {}
    for key, val in pairs:
        if key in out:
            raise VerifyError(f"duplicate JSON key `{key}` in trace payload")
        out[key] = val
    return out


def _reject_nonstandard_json_constant(token: str) -> Any:
    raise VerifyError(f"non-standard JSON constant `{token}` in trace payload")


def _strict_json_loads(raw_json: str) -> Any:
    try:
        return json.loads(
            raw_json,
            object_pairs_hook=_reject_dup_json_keys,
            parse_constant=_reject_nonstandard_json_constant,
        )
    except VerifyError:
        raise
    except json.JSONDecodeError as exc:
        raise VerifyError(f"invalid JSON in trace payload: {exc}") from exc


def parse_trace_output(
    stdout: str,
    expected_cases: int,
    *,
    expected_case_names: Sequence[str] | None = None,
    expected_case_steps: Mapping[str, Sequence[int]] | Sequence[tuple[str, Sequence[int]]] | None = None,
    allowed_aux_trace_cases: Sequence[str] | None = None,
    required_payload_keys: Sequence[str] | None = None,
) -> tuple[list[dict[str, Any]], list[str]]:
    traces: list[dict[str, Any]] = []
    passed_cases: list[str] = []
    passed_set: set[str] = set()
    steps_by_case: dict[str, list[int]] = {}
    all_pass_count: int | None = None
    for raw in stdout.splitlines():
        line = raw.strip()
        if not line:
            continue
        if line.startswith("TRACE|"):
            if all_pass_count is not None:
                raise VerifyError("unexpected TRACE| after ALL_SPEC_PASS|")
            obj = _strict_json_loads(line[len("TRACE|") :])
            if not isinstance(obj, dict):
                raise VerifyError("TRACE| payload must be a JSON object")
            case_name = obj.get("case")
            if not isinstance(case_name, str) or not case_name:
                raise VerifyError(f"TRACE| missing non-empty string `case`: {obj}")
            step = obj.get("step")
            if isinstance(step, bool) or not isinstance(step, int) or step < 1:
                raise VerifyError(f"TRACE| invalid positive integer `step` for `{case_name}`: {step!r}")
            extra_keys = set(obj.keys()) - {"case", "step"}
            if not extra_keys:
                raise VerifyError(
                    f"TRACE| missing payload fields beyond `case`/`step` in `{case_name}` step {step}"
                )
            if required_payload_keys:
                missing_keys = [rk for rk in required_payload_keys if rk not in obj]
                if missing_keys:
                    raise VerifyError(
                        f"TRACE| `{case_name}` step {step} missing required payload key(s): {missing_keys}"
                    )
            if case_name in passed_set:
                raise VerifyError(f"unexpected TRACE| after CASE_PASS|{case_name}")
            prev_steps = steps_by_case.setdefault(case_name, [])
            if step in prev_steps:
                raise VerifyError(f"duplicate trace step {step} for `{case_name}`")
            if prev_steps and step <= prev_steps[-1]:
                raise VerifyError(f"out-of-order trace step {step} after {prev_steps[-1]} for `{case_name}`")
            prev_steps.append(step)
            traces.append(obj)
        elif line.startswith("CASE_PASS|"):
            if all_pass_count is not None:
                raise VerifyError("unexpected CASE_PASS| after ALL_SPEC_PASS|")
            case_name = line[len("CASE_PASS|") :]
            if not case_name:
                raise VerifyError("empty case name in CASE_PASS|")
            if case_name in passed_set:
                raise VerifyError(f"duplicate CASE_PASS|{case_name}")
            if not steps_by_case.get(case_name):
                raise VerifyError(f"CASE_PASS|{case_name} emitted with zero TRACE| rows")
            passed_set.add(case_name)
            passed_cases.append(case_name)
        elif line.startswith("ALL_SPEC_PASS|"):
            if all_pass_count is not None:
                raise VerifyError("duplicate ALL_SPEC_PASS| marker")
            raw_cnt = line.split("|", 1)[1]
            try:
                all_pass_count = int(raw_cnt)
            except ValueError as exc:
                raise VerifyError(f"invalid ALL_SPEC_PASS| count `{raw_cnt}`") from exc
        elif line.startswith("LIFECYCLE_METRICS|"):
            metrics = _strict_json_loads(line[len("LIFECYCLE_METRICS|") :])
            if not isinstance(metrics, dict):
                raise VerifyError("LIFECYCLE_METRICS| payload must be a JSON object")
    if not traces:
        raise VerifyError("trace output was empty")
    if all_pass_count != expected_cases or len(passed_cases) != expected_cases:
        raise VerifyError(
            f"spec cases incomplete: passed={len(passed_cases)}, marker={all_pass_count}, expected={expected_cases}"
        )
    aux_set = set(allowed_aux_trace_cases or ())
    unclosed = [c for c in steps_by_case if c not in passed_set and c not in aux_set]
    if unclosed:
        raise VerifyError(f"trace case(s) without matching CASE_PASS|: {unclosed}")
    missing_aux = [c for c in (allowed_aux_trace_cases or ()) if c not in steps_by_case]
    if missing_aux:
        raise VerifyError(f"missing expected auxiliary trace case(s): {missing_aux}")
    if expected_case_names is not None and passed_cases != list(expected_case_names):
        raise VerifyError(
            f"case list/order mismatch: got {passed_cases}, expected {list(expected_case_names)}"
        )
    if expected_case_steps is not None:
        exp_map = (
            {str(k): list(v) for k, v in expected_case_steps.items()}
            if isinstance(expected_case_steps, Mapping)
            else {str(k): list(v) for k, v in expected_case_steps}
        )
        if set(steps_by_case.keys()) != set(exp_map.keys()):
            raise VerifyError(
                f"trace case set mismatch: got {sorted(steps_by_case.keys())}, expected {sorted(exp_map.keys())}"
            )
        for cname, exp_steps in exp_map.items():
            if steps_by_case.get(cname) != exp_steps:
                raise VerifyError(
                    f"step sequence mismatch for `{cname}`: got {steps_by_case.get(cname)}, expected {exp_steps}"
                )
    return traces, passed_cases


def _json_kind(val: Any) -> str:
    if val is None:
        return "null"
    if isinstance(val, bool):
        return "boolean"
    if isinstance(val, (int, float)):
        return "number"
    if isinstance(val, str):
        return "string"
    if isinstance(val, list):
        return "array"
    if isinstance(val, dict):
        return "object"
    return type(val).__name__


def _first_json_value_diff(ts_val: Any, auto_val: Any, path: str) -> dict[str, Any] | None:
    ts_kind = _json_kind(ts_val)
    auto_kind = _json_kind(auto_val)
    if ts_kind != auto_kind:
        return {
            "path": path,
            "reason": "type mismatch",
            "ts_type": ts_kind,
            "auto_type": auto_kind,
            "ts_value": ts_val,
            "auto_value": auto_val,
        }
    if ts_kind == "number":
        if not (math.isfinite(ts_val) and math.isfinite(auto_val)):
            return {
                "path": path,
                "reason": "non-finite number",
                "ts_type": ts_kind,
                "auto_type": auto_kind,
                "ts_value": ts_val,
                "auto_value": auto_val,
            }
        equal = (
            ts_val == auto_val
            if (isinstance(ts_val, int) and isinstance(auto_val, int))
            else float(ts_val) == float(auto_val)
        )
        if not equal:
            return {
                "path": path,
                "reason": "value mismatch",
                "ts_type": ts_kind,
                "auto_type": auto_kind,
                "ts_value": ts_val,
                "auto_value": auto_val,
            }
        return None
    if ts_kind in ("null", "boolean", "string"):
        if ts_val != auto_val:
            return {
                "path": path,
                "reason": "value mismatch",
                "ts_type": ts_kind,
                "auto_type": auto_kind,
                "ts_value": ts_val,
                "auto_value": auto_val,
            }
        return None
    if ts_kind == "array":
        for idx in range(min(len(ts_val), len(auto_val))):
            sub = _first_json_value_diff(ts_val[idx], auto_val[idx], f"{path}[{idx}]")
            if sub is not None:
                return sub
        if len(ts_val) != len(auto_val):
            return {
                "path": path,
                "reason": "array length mismatch",
                "ts_type": "array",
                "auto_type": "array",
                "ts_value": len(ts_val),
                "auto_value": len(auto_val),
            }
        return None
    if ts_kind == "object":
        keys_order = list(ts_val.keys())
        if path == "$":
            head = [k for k in ("case", "step") if k in ts_val]
            keys_order = head + [k for k in keys_order if k not in head]
        for key in keys_order:
            sub_path = f"{path}.{key}"
            if key not in auto_val:
                return {
                    "path": sub_path,
                    "reason": "missing key in auto",
                    "ts_type": _json_kind(ts_val[key]),
                    "auto_type": "missing",
                    "ts_value": ts_val[key],
                    "auto_value": None,
                }
            sub = _first_json_value_diff(ts_val[key], auto_val[key], sub_path)
            if sub is not None:
                return sub
        for key in auto_val.keys():
            if key not in ts_val:
                return {
                    "path": f"{path}.{key}",
                    "reason": "extra key in auto",
                    "ts_type": "missing",
                    "auto_type": _json_kind(auto_val[key]),
                    "ts_value": None,
                    "auto_value": auto_val[key],
                }
        return None
    if ts_val != auto_val:
        return {
            "path": path,
            "reason": "value mismatch",
            "ts_type": ts_kind,
            "auto_type": auto_kind,
            "ts_value": ts_val,
            "auto_value": auto_val,
        }
    return None


def first_trace_diff(ts_traces: list[dict[str, Any]], auto_traces: list[dict[str, Any]]) -> dict[str, Any] | None:
    limit = min(len(ts_traces), len(auto_traces))
    for idx in range(limit):
        val_diff = _first_json_value_diff(ts_traces[idx], auto_traces[idx], "$")
        if val_diff is not None:
            return {
                "trace_index": idx,
                "case": ts_traces[idx].get("case") or auto_traces[idx].get("case"),
                "step": ts_traces[idx].get("step"),
                **val_diff,
                "ts": ts_traces[idx],
                "auto": auto_traces[idx],
            }
    if len(ts_traces) != len(auto_traces):
        return {
            "trace_index": limit,
            "path": "$",
            "reason": "trace count mismatch",
            "ts_type": "array",
            "auto_type": "array",
            "ts_value": len(ts_traces),
            "auto_value": len(auto_traces),
            "ts_count": len(ts_traces),
            "auto_count": len(auto_traces),
        }
    return None


def tool_version(cmd: list[str]) -> str:
    proc = run_cmd(cmd)
    if proc.returncode != 0:
        raise VerifyError(f"tool `{cmd[0]}` failed version check (exit {proc.returncode}): {proc.stderr.strip()}")
    return (proc.stdout or proc.stderr).strip().splitlines()[0]


def loads_jsonc(text: str) -> Any:
    """Parse JSONC (with line/block comments outside string literals)."""
    out: list[str] = []
    i = 0
    n = len(text)
    in_str = False
    while i < n:
        ch = text[i]
        if in_str:
            out.append(ch)
            if ch == "\\" and i + 1 < n:
                out.append(text[i + 1])
                i += 2
                continue
            if ch == '"':
                in_str = False
            i += 1
        else:
            if ch == '"':
                in_str = True
                out.append(ch)
                i += 1
            elif ch == "/" and i + 1 < n and text[i + 1] == "/":
                i += 2
                while i < n and text[i] not in "\r\n":
                    i += 1
            elif ch == "/" and i + 1 < n and text[i + 1] == "*":
                i += 2
                while i + 1 < n and not (text[i] == "*" and text[i + 1] == "/"):
                    i += 1
                i += 2
            else:
                out.append(ch)
                i += 1
    return json.loads("".join(out))


def compare(
    plan_id: str,
    repo: pathlib.Path,
    root: pathlib.Path,
    out_dir: pathlib.Path,
    auto_bin: pathlib.Path,
    commit_override: str | None = None,
    keep_rc: bool = False,
) -> dict[str, Any]:
    spec = PLAN_SPECS[plan_id]
    source_check = check_source(plan_id, repo, root, out_dir, commit_override=commit_override)
    commit = source_check["commit"]

    if not auto_bin.is_file():
        raise VerifyError(f"missing auto compiler binary: {auto_bin}")
    versions = {
        "auto": tool_version([str(auto_bin), "--version"]),
        "rustc": tool_version(["rustc", "--version"]),
        "node": tool_version(["node", "--version"]),
        "pnpm": tool_version(["pnpm", "--version"]),
    }

    work_tmp = pathlib.Path(tempfile.mkdtemp(prefix=f"dsh-cmp-{plan_id}-"))
    try:
        rc_dir = work_tmp / "rc"
        extract_git_archive(repo, commit, rc_dir)

        # Verify RC tsconfig maps target package directly to RC source (not prebuilt lib).
        tsconfig = loads_jsonc((rc_dir / "tsconfig.base.json").read_text(encoding="utf-8"))
        paths = (tsconfig.get("compilerOptions") or {}).get("paths") or {}
        if paths.get(spec.tsconfig_pkg_name) != [spec.tsconfig_expected_path]:
            raise VerifyError(
                f"unexpected tsconfig path mapping for `{spec.tsconfig_pkg_name}`: {paths.get(spec.tsconfig_pkg_name)}"
            )

        pnpm_env = dict(os.environ)
        pnpm_env["pnpm_config_manage_package_manager_versions"] = "false"

        filters = spec.pnpm_filters if spec.pnpm_filters else (spec.upstream_filter,)
        install_cmd = [
            "pnpm",
            "install",
            "--frozen-lockfile",
            "--ignore-scripts",
        ]
        for flt in filters:
            install_cmd.extend(["--filter", flt])
        install_proc = run_cmd(install_cmd, cwd=rc_dir, env=pnpm_env)
        if install_proc.returncode != 0:
            raise VerifyError(
                f"pnpm install failed (exit {install_proc.returncode}):\n{install_proc.stdout}\n{install_proc.stderr}"
            )

        vitest_cmd: list[str] = []
        vitest_exit: int | None = None
        vitest_cases: list[dict[str, str]] = []
        vitest_pending_count = 0
        vitest_total_count = 0
        if spec.upstream_spec_rel:
            patterns_to_run: tuple[str, ...] = (
                spec.vitest_name_patterns
                if spec.vitest_name_patterns
                else ((spec.vitest_name_pattern,) if spec.vitest_name_pattern else ("",))
            )
            if spec.vitest_name_patterns:
                vitest_cmd = []
                vitest_cases = []
                vitest_total_count = 0
                for idx, pat in enumerate(patterns_to_run):
                    vitest_json = out_dir / f"vitest-report-{idx}.json"
                    one_cmd = [
                        "pnpm",
                        "exec",
                        "vitest",
                        "run",
                        spec.upstream_spec_rel,
                        "--reporter=json",
                        f"--outputFile={vitest_json}",
                        "-t",
                        pat,
                        *spec.vitest_extra_args,
                    ]
                    vitest_cmd.extend(one_cmd)
                    vitest_proc = run_cmd(one_cmd, cwd=rc_dir, env=pnpm_env)
                    vitest_exit = vitest_proc.returncode
                    if vitest_proc.returncode != 0 or not vitest_json.is_file():
                        raise VerifyError(
                            f"vitest failed for pattern `{pat}` (exit {vitest_proc.returncode}):\n{vitest_proc.stdout}\n{vitest_proc.stderr}"
                        )
                    vitest_report = json.loads(vitest_json.read_text(encoding="utf-8"))
                    if not vitest_report.get("success") or vitest_report.get("numFailedTests") != 0:
                        raise VerifyError(f"vitest reported failures for `{pat}`: {vitest_report}")
                    run_total = int(vitest_report.get("numTotalTests", 0))
                    if spec.expected_vitest_total_count is not None and run_total != spec.expected_vitest_total_count:
                        raise VerifyError(
                            f"vitest total test count mismatch: got {run_total}, expected {spec.expected_vitest_total_count}"
                        )
                    vitest_total_count = run_total
                    if vitest_report.get("numPassedTests") != 1:
                        raise VerifyError(
                            f"vitest pattern `{pat}` expected 1 passed test, got {vitest_report.get('numPassedTests')}"
                        )
                    all_assertions = [
                        {"fullName": a["fullName"], "status": a["status"]}
                        for suite in vitest_report.get("testResults", [])
                        for a in suite.get("assertionResults", [])
                    ]
                    matched = [a for a in all_assertions if a["status"] == "passed" and pat in a["fullName"]]
                    if len(matched) != 1:
                        raise VerifyError(
                            f"vitest pattern `{pat}` did not uniquely match passed assertion: {all_assertions}"
                        )
                    vitest_cases.extend(matched)
                vitest_pending_count = max(0, vitest_total_count - len(vitest_cases))
                if len(vitest_cases) != spec.expected_vitest_count:
                    raise VerifyError(
                        f"vitest passed count mismatch: passed {len(vitest_cases)}, expected {spec.expected_vitest_count}"
                    )
            else:
                vitest_json = out_dir / "vitest-report.json"
                vitest_cmd = [
                    "pnpm",
                    "exec",
                    "vitest",
                    "run",
                    spec.upstream_spec_rel,
                    *spec.extra_upstream_specs,
                    "--reporter=json",
                    f"--outputFile={vitest_json}",
                ]
                if spec.vitest_name_pattern and spec.vitest_exclude_names:
                    raise VerifyError("vitest_name_pattern and vitest_exclude_names are mutually exclusive")
                if spec.vitest_name_pattern:
                    vitest_cmd.extend(["-t", spec.vitest_name_pattern])
                elif spec.vitest_exclude_names:
                    excl_pattern = "^(?!.*(?:" + "|".join(re.escape(n) for n in spec.vitest_exclude_names) + ")).*$"
                    vitest_cmd.extend(["-t", excl_pattern])
                if spec.vitest_extra_args:
                    vitest_cmd.extend(spec.vitest_extra_args)
                vitest_proc = run_cmd(vitest_cmd, cwd=rc_dir, env=pnpm_env)
                vitest_exit = vitest_proc.returncode
                if vitest_proc.returncode != 0 or not vitest_json.is_file():
                    raise VerifyError(
                        f"vitest failed (exit {vitest_proc.returncode}):\n{vitest_proc.stdout}\n{vitest_proc.stderr}"
                    )
                vitest_report = json.loads(vitest_json.read_text(encoding="utf-8"))
                if not vitest_report.get("success") or vitest_report.get("numFailedTests") != 0:
                    raise VerifyError(f"vitest reported failures: {vitest_report}")
                vitest_pending_count = int(vitest_report.get("numPendingTests", 0))
                vitest_total_count = int(vitest_report.get("numTotalTests", 0))
                if not spec.vitest_name_pattern and vitest_pending_count != spec.expected_vitest_pending:
                    raise VerifyError(
                        f"vitest pending count mismatch (got {vitest_pending_count}, expected {spec.expected_vitest_pending}): {vitest_report}"
                    )
                if spec.expected_vitest_total_count is not None and vitest_total_count != spec.expected_vitest_total_count:
                    raise VerifyError(
                        f"vitest total test count mismatch: got {vitest_total_count}, expected {spec.expected_vitest_total_count}"
                    )
                if vitest_report.get("numPassedTests") != spec.expected_vitest_count:
                    raise VerifyError(
                        f"vitest test count mismatch: passed {vitest_report.get('numPassedTests')}, expected {spec.expected_vitest_count}"
                    )
                all_assertions = [
                    {"fullName": a["fullName"], "status": a["status"]}
                    for suite in vitest_report.get("testResults", [])
                    for a in suite.get("assertionResults", [])
                ]
                for excl in spec.vitest_exclude_names:
                    if not any(excl in a["fullName"] and a["status"] in ("skipped", "pending") for a in all_assertions):
                        raise VerifyError(
                            f"vitest_exclude_names entry `{excl}` did not match a pending assertion: {all_assertions}"
                        )
                if spec.vitest_name_pattern:
                    vitest_cases = [a for a in all_assertions if a["status"] == "passed"]
                    if not any(spec.vitest_name_pattern in a["fullName"] for a in vitest_cases):
                        raise VerifyError(
                            f"vitest filtered run did not match pattern `{spec.vitest_name_pattern}`: {vitest_cases}"
                        )
                elif spec.expected_vitest_pending > 0:
                    vitest_cases = [a for a in all_assertions if a["status"] == "passed"]
                else:
                    vitest_cases = all_assertions

        for extra_ts_name, extra_ts_rel in spec.extra_ts_probe_files:
            extra_ts_src = root / extra_ts_rel
            if not extra_ts_src.is_file():
                raise VerifyError(f"missing extra TS probe `{extra_ts_src}`")
            (work_tmp / extra_ts_name).write_bytes(extra_ts_src.read_bytes())

        type_probe_cmd: list[str] = []
        type_probe_exit: int | None = None
        if spec.type_probe_rel:
            type_probe_src = root / spec.type_probe_rel
            if not type_probe_src.is_file():
                raise VerifyError(f"missing TS type probe `{type_probe_src}`")
            type_probe_dst = work_tmp / "ts-type-probe.ts"
            type_probe_dst.write_bytes(type_probe_src.read_bytes())
            tsc_js = rc_dir / "node_modules" / "typescript" / "bin" / "tsc"
            if not tsc_js.is_file():
                tsc_js = repo / "node_modules" / "typescript" / "bin" / "tsc"
            if not tsc_js.is_file():
                raise VerifyError(f"missing TypeScript compiler in RC or repo install: {tsc_js}")
            if spec.ts_use_rc_loader:
                raw_paths = (tsconfig.get("compilerOptions") or {}).get("paths") or {}
                mapped_paths: dict[str, list[str]] = {}
                for alias, targets in raw_paths.items():
                    if isinstance(targets, list):
                        resolved_targets: list[str] = []
                        for t in targets:
                            clean_t = str(t).removeprefix("./")
                            cand_dir = rc_dir / clean_t
                            if "*" not in alias and cand_dir.is_dir() and (cand_dir / "index.ts").is_file():
                                resolved_targets.append(f"./rc/{clean_t}/index.ts")
                            else:
                                resolved_targets.append(f"./rc/{clean_t}")
                        mapped_paths[alias] = resolved_targets
                if spec.ts_typeprobe_cordis_dts:
                    cordis_b = run_cmd(["node", str(tsc_js), "-b", str(rc_dir / "vendor" / "cordis")], cwd=rc_dir)
                    if cordis_b.returncode != 0:
                        raise VerifyError(
                            f"cordis declaration build failed (exit {cordis_b.returncode}):\n{cordis_b.stdout}\n{cordis_b.stderr}"
                        )
                    mapped_paths["@deepseek-ai/cordis"] = ["./rc/vendor/cordis/lib/types/index.d.ts"]
                if spec.ts_typeprobe_dts_refs:
                    built_dts_dirs: set[str] = set()
                    for tsconfig_dir_rel, path_alias, dts_rel in spec.ts_typeprobe_dts_refs:
                        if tsconfig_dir_rel not in built_dts_dirs:
                            ref_b = run_cmd(["node", str(tsc_js), "-b", str(rc_dir / tsconfig_dir_rel)], cwd=rc_dir)
                            if ref_b.returncode != 0:
                                raise VerifyError(
                                    f"declaration build failed for {tsconfig_dir_rel} (exit {ref_b.returncode}):\n{ref_b.stdout}\n{ref_b.stderr}"
                                )
                            built_dts_dirs.add(tsconfig_dir_rel)
                        mapped_paths[path_alias] = [f"./rc/{dts_rel}"]
                if spec.ts_typeprobe_node_types:
                    types_root = (
                        rc_dir / "node_modules" / "@types"
                        if (rc_dir / "node_modules" / "@types" / "node").is_dir()
                        else repo / "node_modules" / "@types"
                    )
                    if not (types_root / "node").is_dir():
                        raise VerifyError(f"missing @types/node in RC or repo install: {types_root / 'node'}")
                    tp_types: list[str] = ["node"]
                    tp_type_roots: list[str] | None = [str(types_root)]
                else:
                    tp_types = []
                    tp_type_roots = None
                tp_compiler_opts: dict[str, Any] = {
                    "noEmit": True,
                    "strict": True,
                    **({"noImplicitAny": False, "noImplicitThis": False, "strictFunctionTypes": False} if spec.ts_typeprobe_relaxed_any else {}),
                    "composite": False,
                    "incremental": False,
                    "noUncheckedIndexedAccess": False,
                    "exactOptionalPropertyTypes": spec.ts_typeprobe_exact_optional,
                    "noImplicitOverride": False,
                    "noUnusedLocals": False,
                    "noUnusedParameters": False,
                    "types": tp_types,
                    "paths": mapped_paths,
                }
                if tp_type_roots is not None:
                    tp_compiler_opts["typeRoots"] = tp_type_roots
                tp_cfg = {
                    "extends": "./rc/tsconfig.base.json",
                    "compilerOptions": tp_compiler_opts,
                    "files": ["./ts-type-probe.ts"],
                }
                tp_cfg_path = work_tmp / "tsconfig.typeprobe.json"
                tp_cfg_path.write_text(json.dumps(tp_cfg, indent=2), encoding="utf-8")
                type_probe_cmd = ["node", str(tsc_js), "-p", str(tp_cfg_path)]
            else:
                type_probe_cmd = [
                    "node",
                    str(tsc_js),
                    "--noEmit",
                    "--strict",
                    "--target",
                    "ES2022",
                    "--module",
                    "ESNext",
                    "--moduleResolution",
                    "bundler",
                    "--allowImportingTsExtensions",
                    "--skipLibCheck",
                    str(type_probe_dst),
                ]
            type_probe_proc = run_cmd(type_probe_cmd, cwd=work_tmp)
            type_probe_exit = type_probe_proc.returncode
            if type_probe_proc.returncode != 0:
                raise VerifyError(
                    f"TS type probe failed (exit {type_probe_proc.returncode}):\n{type_probe_proc.stdout}\n{type_probe_proc.stderr}"
                )

        # Run TS trace driver against untouched RC source.
        if spec.driver_kind == "deque":
            ts_driver = work_tmp / "ts-driver.mjs"
            ts_driver.write_text(TS_DEQUE_DRIVER, encoding="utf-8")
        elif spec.driver_kind == "error":
            ts_driver = work_tmp / "ts-driver.mjs"
            (work_tmp / "reexport-consumer.mjs").write_text(TS_ERROR_REEXPORT_MJS, encoding="utf-8")
            ts_driver.write_text(TS_ERROR_DRIVER, encoding="utf-8")
        elif spec.probe_rel:
            probe_src = root / spec.probe_rel
            if not probe_src.is_file():
                raise VerifyError(f"missing TS runtime probe `{probe_src}`")
            ts_driver = work_tmp / "ts-driver.ts"
            ts_driver.write_bytes(probe_src.read_bytes())
        else:
            raise VerifyError(f"unknown TS driver kind `{spec.driver_kind}` for plan {spec.plan_id}")
        use_probe_runner = spec.driver_kind not in ("deque", "error")
        ts_resolved_imports: list[dict[str, Any]] = []
        if spec.ts_use_rc_loader:
            ts_imports_log = out_dir / "ts-resolved-imports.json"
            register_file = _write_rc_ts_loader(work_tmp, rc_dir, tsconfig, ts_imports_log)
            ts_cmd = ["node", f"--import={register_file.as_uri()}", *spec.ts_node_flags, str(ts_driver)]
        else:
            ts_imports_log = None
            ts_cmd = (
                ["node", *spec.ts_node_flags, str(ts_driver)]
                if use_probe_runner
                else ["node", str(ts_driver)]
            )
        ts_proc = run_cmd(ts_cmd, cwd=work_tmp if use_probe_runner else rc_dir)
        if ts_proc.returncode != 0:
            raise VerifyError(f"TS trace driver failed (exit {ts_proc.returncode}):\n{ts_proc.stdout}\n{ts_proc.stderr}")
        if ts_imports_log is not None and ts_imports_log.is_file():
            ts_resolved_imports = json.loads(ts_imports_log.read_text(encoding="utf-8"))
        expected_case_names = (
            [name for name, _ in spec.expected_case_steps if name not in spec.expected_aux_trace_cases]
            if spec.expected_case_steps
            else None
        )
        ts_traces, ts_cases = parse_trace_output(
            ts_proc.stdout,
            spec.expected_auto_cases,
            expected_case_names=expected_case_names,
            expected_case_steps=spec.expected_case_steps or None,
            allowed_aux_trace_cases=spec.expected_aux_trace_cases or None,
            required_payload_keys=spec.required_trace_keys or None,
        )

        # Build isolated Auto package importing verbatim repo module & spec.
        auto_pkg = work_tmp / "auto-pkg"
        (auto_pkg / "src").mkdir(parents=True, exist_ok=True)

        src_bytes = (root / spec.target_rel).read_bytes()
        test_bytes = (root / spec.test_rel).read_bytes()
        for tok in spec.forbidden_tokens:
            if tok.encode("utf-8") in src_bytes:
                raise VerifyError(f"{spec.target_rel} must not contain `{tok}`")
        auto_consumed_files: list[dict[str, str]] = []
        if spec.auto_pac_deps:
            dep_lines: list[str] = []
            use_rel_layout = any(pkg_rel.count("/") > 1 for _, pkg_rel in spec.auto_pac_deps)
            for pkg_name, pkg_rel in spec.auto_pac_deps:
                pkg_src_dir = root / pkg_rel
                pkg_sub = pkg_rel if use_rel_layout else pkg_name
                pkg_dst_dir = work_tmp / "pkgs" / pkg_sub
                if not (pkg_src_dir / "pac.at").is_file():
                    raise VerifyError(f"missing package manifest `{pkg_src_dir / 'pac.at'}`")
                (pkg_dst_dir / "src").mkdir(parents=True, exist_ok=True)
                for fn_path in [pkg_src_dir / "pac.at", *sorted((pkg_src_dir / "src").rglob("*.at"))]:
                    rel_in_pkg = fn_path.relative_to(pkg_src_dir)
                    dst_file = pkg_dst_dir / rel_in_pkg
                    dst_file.parent.mkdir(parents=True, exist_ok=True)
                    raw_b = fn_path.read_bytes()
                    dst_file.write_bytes(raw_b)
                    auto_consumed_files.append(
                        {
                            "package": pkg_name,
                            "path": fn_path.relative_to(root).as_posix(),
                            "sha256": sha256_bytes(raw_b),
                        }
                    )
                dep_lines.append(f'dep "{pkg_name}" {{\n    path: "../pkgs/{pkg_sub}"\n}}')
            pac_body = f'name: "dsh-{spec.target_module}-verify"\nversion: "0.1.0"\napi: "rust"\n\n' + "\n\n".join(dep_lines) + "\n"
            (auto_pkg / "pac.at").write_text(pac_body, encoding="utf-8")
            (auto_pkg / "src" / "main.at").write_bytes(test_bytes)
            auto_consumed_files.append(
                {
                    "package": "app",
                    "path": spec.test_rel,
                    "sha256": sha256_bytes(test_bytes),
                }
            )
            for mod_name, mod_rel in spec.extra_auto_modules:
                raw_b = (root / mod_rel).read_bytes()
                (auto_pkg / "src" / mod_name).write_bytes(raw_b)
                auto_consumed_files.append(
                    {
                        "package": "app",
                        "path": mod_rel,
                        "sha256": sha256_bytes(raw_b),
                    }
                )
        else:
            (auto_pkg / "pac.at").write_text(f'name: "dsh-{spec.target_module}-verify"\nversion: "0.1.0"\napi: "rust"\n', encoding="utf-8")
            (auto_pkg / "src" / f"{spec.target_module}.at").write_bytes(src_bytes)
            (auto_pkg / "src" / "main.at").write_bytes(test_bytes)
            for mod_name, mod_rel in spec.extra_auto_modules:
                (auto_pkg / "src" / mod_name).write_bytes((root / mod_rel).read_bytes())

        proof_path = out_dir / "a2r-proof.json"
        if proof_path.exists():
            proof_path.unlink()
        auto_env = dict(os.environ)
        auto_env["AUTO_ACE_RUST"] = "ace"
        auto_env["AUTO_ACE_RUST_PROOF"] = str(proof_path)
        auto_env.pop("AUTO_ACE_CANDIDATE", None)
        auto_env.pop("AUTO_ACE_SCRIPT_SYS", None)

        auto_cmd = [str(auto_bin), "rust", "src/main.at"]
        auto_proc = run_cmd(auto_cmd, cwd=auto_pkg, env=auto_env)
        if auto_proc.returncode != 0 or not proof_path.is_file():
            raise VerifyError(
                f"Auto codegen failed (exit {auto_proc.returncode}):\n{auto_proc.stdout}\n{auto_proc.stderr}"
            )
        proof = json.loads(proof_path.read_text(encoding="utf-8"))
        if proof.get("engine") != "a2r" or int(proof.get("a2r_dispatches", 0)) < 1 or proof.get("legacy_dispatches") != 0:
            raise VerifyError(f"invalid A2R proof: {proof}")

        gen_files = sorted(p.name for p in (auto_pkg / "rust" / "src").glob("*.rs"))
        generated_rs = (auto_pkg / "rust" / "src" / "generated.rs").read_text(encoding="utf-8")
        if "VecDeque" in generated_rs:
            raise VerifyError("generated.rs unexpectedly references VecDeque")

        exe_name = f"{spec.target_module}-verify.exe" if os.name == "nt" else f"{spec.target_module}-verify"
        exe_path = auto_pkg / exe_name
        rustc_cmd = ["rustc", "--edition", "2021", "-A", "warnings", "rust/src/main.rs", "-o", str(exe_path)]
        rustc_proc = run_cmd(rustc_cmd, cwd=auto_pkg)
        if rustc_proc.returncode != 0 or not exe_path.is_file():
            raise VerifyError(
                f"rustc compile failed (exit {rustc_proc.returncode}):\n{rustc_proc.stdout}\n{rustc_proc.stderr}"
            )
        bin_sha256 = sha256_file(exe_path)

        run_env = dict(os.environ)
        if spec.auto_rt_budget is not None:
            run_env["A2X_RT_BUDGET"] = str(spec.auto_rt_budget)
        run_proc = run_cmd([str(exe_path)], cwd=auto_pkg, env=run_env)
        auto_ret = None
        for raw_line in run_proc.stdout.splitlines():
            m_val = re.match(r"^value:(-?\d+)$", raw_line.strip())
            if m_val:
                auto_ret = int(m_val.group(1))
        if run_proc.returncode != 0 or (auto_ret is not None and auto_ret != 0):
            raise VerifyError(
                f"Auto verify binary failed (exit={run_proc.returncode}, value={auto_ret}):\n"
                f"{run_proc.stdout}\n{run_proc.stderr}"
            )
        auto_traces, auto_cases = parse_trace_output(
            run_proc.stdout,
            spec.expected_auto_cases,
            expected_case_names=expected_case_names,
            expected_case_steps=spec.expected_case_steps or None,
            allowed_aux_trace_cases=spec.expected_aux_trace_cases or None,
            required_payload_keys=spec.required_trace_keys or None,
        )

        diff = first_trace_diff(ts_traces, auto_traces)
        receipt = {
            "plan_id": spec.plan_id,
            "commit": commit,
            "tool_versions": versions,
            "commands": {
                "pnpm_install": install_cmd,
                "vitest": vitest_cmd,
                "type_probe": type_probe_cmd,
                "ts_driver": ts_cmd,
                "auto_codegen": auto_cmd,
                "rustc": rustc_cmd,
            },
            "ts_node_flags": list(spec.ts_node_flags),
            "exits": {
                "pnpm_install": install_proc.returncode,
                "vitest": vitest_exit,
                "type_probe": type_probe_exit,
                "ts_driver": ts_proc.returncode,
                "auto_codegen": auto_proc.returncode,
                "rustc": rustc_proc.returncode,
                "auto_run": run_proc.returncode,
                "compare": 0 if diff is None and ts_cases == auto_cases else 1,
            },
            "proof": proof,
            "generated_files": gen_files,
            "binary_sha256": bin_sha256,
            "auto_rt_budget": spec.auto_rt_budget,
            "source_hashes": {
                "target_sha256": sha256_bytes(src_bytes),
                "target_test_sha256": sha256_bytes(test_bytes),
                "upstream_source_blob": source_check["source_blob"],
                "upstream_test_blob": source_check["test_blob"],
                "probe_sha256": source_check.get("probe_sha256"),
            },
            "vitest_cases": vitest_cases,
            "vitest_pending_count": vitest_pending_count,
            "vitest_total_count": vitest_total_count,
            "vitest_exclude_names": list(spec.vitest_exclude_names),
            "ts_cases": ts_cases,
            "auto_cases": auto_cases,
            "ts_resolved_imports": ts_resolved_imports,
            "auto_consumed_files": auto_consumed_files,
            "trace_steps_compared": len(ts_traces),
            "first_diff": diff,
        }
        (out_dir / "compare-receipt.json").write_text(json.dumps(receipt, indent=2), encoding="utf-8")
        (out_dir / "ts-traces.jsonl").write_text(ts_proc.stdout, encoding="utf-8")
        (out_dir / "auto-traces.jsonl").write_text(run_proc.stdout, encoding="utf-8")

        if ts_cases != auto_cases:
            raise VerifyError(f"case list mismatch: TS={ts_cases} vs Auto={auto_cases}")
        if diff is not None:
            raise VerifyError(f"TS vs Auto divergence at step {diff.get('trace_index')}: {json.dumps(diff)}")
        return receipt
    finally:
        if not keep_rc:
            shutil.rmtree(work_tmp, ignore_errors=True)


def main(argv: list[str] | None = None) -> int:
    parser = argparse.ArgumentParser(description="Verify DSH upstream parity and Auto native execution.")
    sub = parser.add_subparsers(dest="cmd", required=True)

    for cmd_name in ("check-source", "compare"):
        p = sub.add_parser(cmd_name)
        p.add_argument("plan", help="3-digit plan id (e.g. 001)")
        p.add_argument("--repo", required=True, type=pathlib.Path, help="Path to local D:/github/deepseek-harness")
        p.add_argument("--commit", default=None, help="Optional upstream commit override check")
        p.add_argument("--root", default=REPO_ROOT, type=pathlib.Path, help="Auto Musk root (or isolated copy)")
        p.add_argument("--out-dir", default=None, type=pathlib.Path, help="Output directory outside worktree")
        if cmd_name == "compare":
            p.add_argument("--auto-bin", default=DEFAULT_AUTO_BIN, type=pathlib.Path, help="Path to auto.exe")
            p.add_argument("--keep-rc", action="store_true", help="Keep isolated RC and build directory")

    args = parser.parse_args(argv)
    out_dir = args.out_dir or pathlib.Path(tempfile.mkdtemp(prefix=f"auto-musk-dsh-{args.plan}-"))
    try:
        if args.cmd == "check-source":
            res = check_source(args.plan, args.repo, args.root.resolve(), out_dir.resolve(), commit_override=args.commit)
            print(
                f"check-source PASS plan={res['plan_id']} commit={res['commit'][:12]} "
                f"manifests={res['total_manifests']} vendor={res['vendor_manifests']} "
                f"symbols={len(res['checked_symbols'])} out={out_dir.resolve()}"
            )
            return 0
        res = compare(
            args.plan,
            args.repo,
            args.root.resolve(),
            out_dir.resolve(),
            args.auto_bin,
            commit_override=args.commit,
            keep_rc=args.keep_rc,
        )
        spec = PLAN_SPECS[args.plan]
        vitest_str = (
            f"{len(res['vitest_cases'])}/{spec.expected_vitest_count}"
            if spec.upstream_spec_rel
            else "skip(probe)"
        )
        print(
            f"compare PASS plan={res['plan_id']} vitest={vitest_str} "
            f"auto_cases={len(res['auto_cases'])} traces={res['trace_steps_compared']} "
            f"bin_sha256={res['binary_sha256'][:16]} out={out_dir.resolve()}"
        )
        return 0
    except VerifyError as exc:
        print(f"ERROR: {exc}", file=sys.stderr)
        return 1


if __name__ == "__main__":
    raise SystemExit(main())

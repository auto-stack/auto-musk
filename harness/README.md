# M0 · Windows 原生 Harness 验证原型

本目录和 `musk-next` 保存旧 PLAN-108～111 的技术验证。新一代的产品规格和实施顺序见[设计 014](../docs/designs/014-native-harness.md)与[移植路线](../docs/roadmaps/native-harness.md)。新移植模块使用与上游对应的目录。

| 旧成果 | 保留用途 |
|---|---|
| [启动](../docs/specs/modules/harness-host.md) | A2R 多模块构建和原生进程回收 |
| [循环](../docs/specs/modules/harness-run-loop.md) | SSE 分片、取消与进程测试 |
| [会话](../docs/specs/modules/harness-session-store.md) | 崩溃停点与写入顺序验证 |
| [APE](../docs/specs/modules/harness-ape-tools.md) | 公开执行路径与工具计数验证 |

在专用工作树根运行 `python harness/prepare.py` 构建原型，独立 APE 探针另按[探针说明](probes/ape-public/README.md)准备。旧版五套测试及资源口径见[交付报告](../docs/reports/111-native-harness-ape-tools.md)。这些数据只描述原型，原型日志及 profile 使用独立目录。

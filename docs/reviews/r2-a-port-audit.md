# R2-A · PLAN-005～010 源码等价与派工复核

2026-12-14 · 本地 `main` 的 `6da9c46`，DSH `dsh-v0.2.2-rc.5` 的 `9c2670d3bce5275e0d1610272958121af87787bb`。依据[设计 014](../designs/014-native-harness.md)复查 r1 合同、提交、探针和调用者。原终审结论继续绑定当时的提交，本次新增的差异由[后续计划](../roadmaps/native-harness.md#r2-next)签收。

**结论。** 六份计划足以推动主路径实现，现有差分用例无法证明源码一比一等价。新增双端抽样得到七处不同结果。另有复杂度、类型、所有权和验证器问题。当前版本可以继续做有边界的移植试验，完整兼容仍待补差和再次复验。

## 1. 已交付范围与计划审查

| 原计划、实现、终审 | 足够精确的部分 | 仍需增加的判据 | 后续 |
|---|---|---|---|
| [005](../plans/archived/005-dsh-cosmokit-array.md) · `b114df7` · [pass](005-dsh-cosmokit-array.md) | SameValueZero、严格相等与空槽有区分性样本 | 第 5 节要求保留原复杂度，V-01～04 未统计查找工作量。跨入 Volatile 后还要检查槽位存在性 | 012 |
| [006](../plans/archived/006-dsh-cosmokit-string.md) · `bffd980` · [pass](006-dsh-cosmokit-string.md) | 分词状态、运行时别名与字面量类型已分列 | 函数身份要由绑定实测。数字属性键需覆盖非整数，TS 类型结果要有对应 Auto 消费约束 | 013 |
| [007](../plans/archived/007-dsh-cosmokit-time.md) · `43023fe` · [pass](007-dsh-cosmokit-time.md) | 日界、单位阈值和时间注入明确 | 增加小数毫秒、无效日期的传播、真实时区与区域观测 | 014 |
| [008](../plans/archived/008-dsh-cosmokit-binary.md) · `9c4dd37` · [pass](008-dsh-cosmokit-binary.md) | 视图、身份和两套环境有分支样例 | 需要按解码语法覆盖 URL 安全字符、符号、前导空白和无效输入，分别核对容器类型及异常 | 015 |
| [009](../plans/archived/009-dsh-cosmokit-clone-equality.md) · `d77669a` · [pass](009-dsh-cosmokit-clone-equality.md) | 引用图、环、日期、URL、稀疏数组与原测归属明确 | 用真实可调用访问器、非 ASCII 域名及 IPv6、缓存比较次数、真实 Config 补验 | 016、022 |
| [010](../plans/archived/010-dsh-cosmokit-index.md) · `047aa94` · [pass](010-dsh-cosmokit-index.md) | 有独立消费者、槽位数和故意留存的控制组 | 需要绑定来源逐条校验、真实类型导出、全部根跨轮身份及工作集数据 | 011、017 |

六份 r1 均指定 T-02 和 T-04 可交给 Flash，T-01、T-03 归核心负责人。原计划的 T-03 往往将语言适配、生产实现和验证接线合在一起，缺少小任务的具体交接物。原报告中的 [72/72 测试与 compare 001～010](../reports/010-dsh-cosmokit-index.md#验收判据与复审结果) 表示既有验收通过。本轮在专用工作树逐号执行了 `python -B tools/dsh/verify.py check-source NNN --repo D:/github/deepseek-harness`。005～010 均通过，依次核对 7、14、17、14、2、41 项符号，六次均返回 manifests=397、vendor=9。来源验证与行为等价分开计。本轮未重跑历史 72 项全套回归。

## 2. 七项双端实测

Win64，TS 端用 `git show 9c2670d3:vendor/cosmokit/src/<文件>.ts` 取出 time、types、misc、volatile、string，通过 `node --experimental-transform-types` 在独立临时目录载入原模块。Auto 端从相同路径取同名 .at 文件，临时包调用产品函数。使用 auto-man 的 auto.exe（`0.1.0+v0.6-pre-1277-legacy-retire-41-g9e60b40-dirty`），`AUTO_ACE_RUST=ace`，执行 `auto rust src/main.at` 再 `rustc --edition 2021 -A warnings rust/src/main.rs -o parity.exe`。实际证明 `engine=a2r`，A2R 1 次，legacy 0 次。

| 同输入的操作 | 冻结 RC | Auto 原生输出 | 定位 |
|---|---|---|---|
| `Time.format(1.5)` | `1.5ms` | `1ms` | [time.at](../../vendor/cosmokit/src/time.at#L729) 转 i64 |
| 无效日期的 `template('yyyy-MM',date)` | `NaN-NaN` | `yyyy-MM` | [time.at](../../vendor/cosmokit/src/time.at#L763) 提前返回 |
| 无效日期的 `getDateNumber(date,0)` | `NaN` | `0` | [time.at](../../vendor/cosmokit/src/time.at#L216) 读取无效日期的零载荷 |
| `toHex(fromBase64('-_8='))`，有 Buffer | `fbff` | 空字符串 | [types.at](../../vendor/cosmokit/src/types.at#L117) |
| `toHex(fromHex(' a-1+f'))`，无 Buffer | `0aff0f` | `000000` | [types.at](../../vendor/cosmokit/src/types.at#L306) |
| 比较 `https://[0:0:0:0:0:0:0:1]/` 与 `https://[::1]/` 构造的 URL，strict=true | true | false | [misc.at](../../vendor/cosmokit/src/misc.at#L409) |
| `createVolatile([,1]).get()` 第 0 槽是否存在 | false | true | [volatile.at](../../vendor/cosmokit/src/volatile.at#L150) 对每个位置都 push |

复现时 TS 用 `new Date(NaN)`，Auto 用 `JsDate.invalid()` 及显式偏移开关 true。无 Buffer 组临时将进程内 `globalThis.Buffer` 设为 undefined，Auto 调 `Binary.from_hex_with_env(" a-1+f", false)`。稀疏数组用 `JsVal.of_sparse_array(2)` 后只设置索引 1，分别读取 `0 in snapshot` 与 `arr_has_slot(0)`。直接比输出，避免 NaN 经 JSON 转成 null 或空槽读值掩盖属性差异。

## 3. 验收机制和源码差异

**验证器。** 实测当前 `first_trace_diff([dict(value=True)],[dict(value=1)])` 返回 None。将 `TRACE|{}`、两行 `CASE_PASS|a` 和 `ALL_SPEC_PASS|2` 拼成四行交给 `parse_trace_output(...,2)`，仍返回一个空对象与两个重复案名。原始用例必须具有独立的案名和步骤清单。[解析与比较](../../tools/dsh/verify.py#L1450)

**来源与计数。** `load_child` 只在首次遇到模块名时核对来源。008 和 009 共享 types，第二项仍需独立检查。010 单测还把编号固定为 001～010，并把 ≥003 的所有新包都计入 CosmoKit，登记 Schemastery 会误判。[来源检查](../../tools/dsh/verify.py#L1044) · [清单测试](../../tests/test_dsh_010_cosmokit_index.py#L159)

**成本与身份。** `set_push_unique` 对输出反复线性扫描，全异 n 项产生 n(n−1)/2 次候选比较。clone 对普通对象的 refs 也线性查找。006 用返回值相同代替函数引用相同；007 把小数时长截断并把区域标志置真；009 的 getter_calls 从 0 开始，未接到实际访问器。这些是源码检查结果。[array.at](../../vendor/cosmokit/src/array.at#L44) · [types.at](../../vendor/cosmokit/src/types.at#L454) · [字符串测试](../../vendor/cosmokit/tests/string.spec.at#L156) · [时间探针](../../tools/dsh/probes/cosmokit-time.ts#L137) · [时间测试](../../vendor/cosmokit/tests/time.spec.at#L231) · [克隆测试](../../vendor/cosmokit/tests/clone-equality.spec.at#L81)

**包入口与回收。** 原终审已指出 Promisify 等缺项。010 的 TS 端将 flat_live 和 slots_reused 写成常量。Auto 的正对照只携带 r0，之后复用原 roots，retained_ok 在正对照前计算。报告累计 17534 次分配减去 17528 次回收等于 6，和此前 7 个活容器的基线需要在同一时点复核。该数字不足以判断具体对象是否丢失。须补正常入口、全部活根、回收后重用检查和进程工作集。[包探针](../../tools/dsh/probes/cosmokit-index.ts#L217) · [根切换](../../vendor/cosmokit/tests/index.spec.at#L277) · [010 复审](010-dsh-cosmokit-index.md#5-发现列表)

## 4. 移交与模型分工

- 可交 DeepSeek Flash 的工作包括固定样例、局部确定性分支、映射、回归及首差异整理。每次交接给出冻结输入、调用入口、期望、写入文件和反例。T-02 先交用例，T-04 只接受已明确的小分支。
- 核心负责人处理 T-01、T-03、T-05 的语言能力、类型与身份、算法成本、回收所有权以及失败分类。T-06 由独立复审者复验，T-07 由合入负责人执行。分工依据为任务复杂度和可独立验证程度，尚无本轮 Flash 实施成功率数据。
- [011～017](../roadmaps/native-harness.md#r2-next) 承接差异。018～022 分段移植 Schemastery；023 用真实 settings 模块签收。历史 17 项中第 121、133 行有直接对照，第 99 行跑过 TS 原测与 Auto 比较器，实际 Config 构造仍需联验，其余 14 项在上层接回。

## 5. 下一批的上游样本

规划时在同一 RC 上单独运行了以下输入。它们用于冻结 019～023 的部分预期，Auto 端尚待实施。

| 上游操作 | 实际观测 |
|---|---|
| number 的 min=0.1、step=0.2，输入 0.3 | 接受并返回 0.3 |
| bitset 定义 a=1、b=2，resolve 输入 ['a','x'] | 返回 [1,['a','x']]，保留第二项 |
| object 的 n 字段转换时加上本次调用序号，从 1 起，输入 {n:3} | 返回 {n:4}，原对象变为 {n:5}，回调两次 |
| Config({}) 及其简化 | title 为 hello，optional 为 undefined，nested.count 为 1，简化为 null |
| 同一个 volatile 子节点先用于 left，再用于 right 下的数组 | 报错路径为 $.right.* |
| 含 secret 角色的 Schema 经 JSON 往返再投影合成样本 | 输出只保留公开字段，标记 set 为 true |

## 附录 · 七个反例的最小复现

从 `6da9c46` 的 `vendor/cosmokit/src/` 取 misc、time、types、volatile、string 五份 .at，按第 2 节取对应 RC 的五份 .ts，一并复制到独立临时包的 `src/`。临时包根的 `pac.at` 写入以下内容。

```text
name: "musk-review"
version: "0.1.0"
api: "rust"
```

`src/rc.mjs` 用一次性进程运行。首行输出对应表中前三项。

```js
import {Time} from './time.ts'
import {Binary, deepEqual} from './types.ts'
import {createVolatile} from './volatile.ts'
const bad=new Date(NaN)
console.log(Time.format(1.5),Time.template('yyyy-MM',bad),Time.getDateNumber(bad,0))
console.log(Binary.toHex(Binary.fromBase64('-_8=')))
const orig=globalThis.Buffer
globalThis.Buffer=undefined
console.log(Binary.toHex(Binary.fromHex(' a-1+f')))
globalThis.Buffer=orig
console.log(deepEqual(new URL('https://[0:0:0:0:0:0:0:1]/'),new URL('https://[::1]/'),true))
console.log(0 in createVolatile([,1]).get())
```

`src/main.at` 逐项输出。第四行为空串时须保留空行。

```text
use time.JsDate
use time.get_date_number
use time.format
use time.template
use types.Binary
use types.deep_equal
use misc.JsVal
use volatile.create_volatile
use volatile.volatile_get
fn main() int {
    print(format(1.5d))
    print(template("yyyy-MM", JsDate.invalid()))
    print(get_date_number(JsDate.invalid(), true, 0))
    print(Binary.to_hex(Binary.from_base64("-_8=")))
    print(Binary.to_hex(Binary.from_hex_with_env(" a-1+f", false)))
    print(deep_equal(JsVal.of_url("https://[0:0:0:0:0:0:0:1]/"),JsVal.of_url("https://[::1]/"),true))
    var arr = JsVal.of_sparse_array(2)
    arr.arr_set(1, JsVal.of_int(1))
    var snap = volatile_get(create_volatile(arr))
    print(snap.arr_has_slot(0))
    return 0
}
```

在临时包根执行。每条命令必须成功退出。检查 proof.json 中的 engine、a2r_dispatches 与 legacy_dispatches。

```powershell
node --experimental-transform-types src/rc.mjs
$env:AUTO_ACE_RUST = 'ace'
$env:AUTO_ACE_RUST_PROOF = Join-Path $PWD 'proof.json'
& 'D:/autostack/auto-man/target/debug/auto.exe' rust src/main.at
rustc --edition 2021 -A warnings rust/src/main.rs -o parity.exe
./parity.exe
Get-Content -Raw proof.json
```

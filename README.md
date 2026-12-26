# PE Feedback Control · 电力电子反馈控制插件

[English](#english) · [中文说明](#中文说明) · [安装](#安装) · [权限与隐私](#权限与隐私) · [许可证](#许可证)

## English

**PE Feedback Control** is a [DeepSeek Harness](https://github.com/deepseek-ai/deepseek-harness) (DSH) plugin for designing and discretizing feedback compensators in power electronics. It adds a dedicated sidebar workbench with a live open-loop Bode plot and registers the `design_pe_compensator` agent tool.

- **Manual pole/zero design**: 0–4 zeros and 0–4 poles, each a real root or a complex-conjugate pair, with a signed low-frequency gain `K0` and a proper transfer function check.
- **Filter synthesis**: a second-order resonant peak filter and a finite-depth notch filter, defined by center frequency, Q factor, gain and notch depth.
- **Digital implementation**: six discretization methods (`tustin`, `tustin_prewarp`, `backward_euler`, `forward_euler`, `zoh`, `matched`) produce normalized difference-equation coefficients `a` (with `a[0] = 1`) and `b` in `x = z^-1`, together with discrete poles/zeros, spectral radius, stability status and numerical warnings.
- **Open-loop Bode panel**: continuous-time and discrete-time responses (computed directly from the generated A/B coefficients) on a shared logarithmic frequency axis, with an interactive probe and automatic axis scaling.
- **Agent tool**: `design_pe_compensator` exposes the same calculation core to DSH agents and returns structured continuous, discrete and reduction results or stable error codes.
- **Bilingual UI**: Simplified Chinese and English.

**Install from npm**

```powershell
dsh plugin --profile web add pe-feedback-control
```

Replace `web` with the profile you use (for example `desktop`). If a freshly published version is not visible yet, pin it explicitly: `dsh plugin --profile web add pe-feedback-control@1.0.0`.

**Install from GitHub source**

```powershell
dsh plugin --profile web add github:4get-U/pe-feedback-control
```

**Requirements**: a DSH release that supports `dsh.bundle` plugins and the web client module loader. The plugin declares `dsh.bundle` (patch `./cordis.patch.yml`) and `dsh.client` with `platform: web`, and injects the official layout and sidebar client services. Built and tested on DSH `0.1.5-rc.1`, Windows, Node.js `24.16.0`. There are no runtime npm dependencies.

**Permissions and privacy**: the plugin registers one agent tool and one sidebar panel. All calculations run locally in-process; it makes no network requests, does not read or write user files, and collects no telemetry. The panel stores only its language preference in browser `localStorage`. See [权限与隐私](#权限与隐私).

**License**: [Apache-2.0](LICENSE).

本项目授权 [DSH Plugin](https://dsh-plugin.org/) 收录本仓库，并在该站展示插件信息。

## 中文说明

面向开关电源、逆变器和运动控制等电力电子反馈环路的零极点设计与离散化工具。可选择 **通用零极点**（零点、极点各 0–4）、**二阶峰值滤波器**或**有限深度陷波滤波器**，输入特征频率、0 点增益/滤波器增益和采样频率，自动生成可直接用于数字控制的归一化分母系数 **A** 与分子系数 **B**，并实时绘制开环伯德图。

## 功能

- **零点 0–4、极点 0–4 各自独立可选**；实根占 1 个根，共轭复根对（复频率行）占 2 个根。选择共轭对时占 2 根，因此总根数始终不超过 4。
- 显式输入 **0 点增益 K₀**（可为负）。它既是低频归一化因子的比例系数，也随设计写入 A/B 系数。
- **三种设计模式**（面板顶部切换；手动模式与滤波器模式互不覆盖，切回时保留各自参数）：

  - **通用零极点**：零点与极点各 0–4 个根，实根或共轭复根对可选，K₀ 可为正或负。
  - **峰值滤波器（二阶谐振带通）**：输入中心频率 `f₀`、品质因数 `Q` 和峰值增益 `Gₚ`（dB）；自动生成 1 个原点零点与 1 对极点，并合成为核心可用的 `K₀`、零点行和极点行。`A = 10^(Gₚ/20)`，`ω₀ = 2πf₀`：

    `Gₚ(s) = A·(s/(Qω₀)) / [1 + s/(Qω₀) + (s/ω₀)²] = K₀·s / [1 + 2ζp(s/ω₀) + (s/ω₀)²]`

    其中 `ζp = 1/(2Q)`、`K₀ = A/(Qω₀)`。`|Gₚ(jω₀)| = A`、中心相位 `0°`，`−3 dB` 带宽为 `f₀/Q`。`Q < 1/2`（`ζp > 1`）时极点自动转换为两个不等实根；`Q = 1/2` 时为重实根。
  - **有限深度陷波滤波器**：输入中心频率 `f₀`、品质因数 `Q`、通带增益 `Gpass`（dB）和陷波深度 `D`（dB）；自动生成一对零点与一对极点。`A = 10^(Gpass/20)`、`ζp = 1/(2Q)`、`ζz = ζp·10^(−D/20)`：

    `Gn(s) = A·[1 + 2ζz(s/ω₀) + (s/ω₀)²] / [1 + 2ζp(s/ω₀) + (s/ω₀)²]`

    核心 `K₀ = A`。`f₀` 处响应相对通带衰减 `D dB`，即 `Gpass − D dB`；`D > 0` 使 `ζz > 0`，因此有限深度陷波的幅值和相位在虚轴上处处有限、伯德曲线连续。`Q < 1/2` 时极点为两个实根，`Q` 更小到使零点阻尼 `ζz ≥ 1` 时零点也自动转换为实根。

  峰值/陷波增益范围均为 `−120 … +120 dB`，陷波深度范围为 `0 < D ≤ 120 dB`。各参数非法时会显示明确的本地化错误信息并暂停生成 A/B 表；修正后自动恢复。
- 连续域因子采用低频归一化形式：
  - 实零点/极点：`1 + s / ω`，`ω = 2πf`。
  - 共轭复根：`1 + 2ζ(s/ωn) + (s/ωn)²`。
  - 频率为 0 的实零点/极点提供因子 `s`（微分器/积分器）。
- 连续传递函数（互约后的最简形式）：

  `G(s) = K₀ · Π零点因子 / Π极点因子`

  无有效原点零点或极点时，`G(0) = K₀`；约分后若保留原点极点（积分器），`|G(0)| → ∞`；若保留原点零点（微分器），`G(0) = 0`。`K₀` 是低频归一化形式中的比例系数，不一定是多项式最高次项的系数。

- 真分式或有理真分式：零点总根数不得大于极点总根数。
- 六种可选离散化方式，输出 `x = z⁻¹` 表示的归一化差分方程：

  `Gd(z) = (b[0] + b[1]x + … + b[n]x^n) / (1 + a[1]x + … + a[n]x^n)`

  `y[k] = Σ b[i]u[k-i] − Σ a[i]y[k-i]`（分母从 `i=1` 开始）

- 同时报告离散极点/零点、谱半径、稳定性、连续极点、约分情况、增益匹配信息与数值警告。
- **开环伯德图与 0 点增益**：在任意设计模式下，零极点、K₀、峰值/陷波参数、采样频率或离散化方式发生变化后，面板立即重算并重绘连续域开环响应与当前 A/B 系数实现的离散域响应；同时显示 `G(0)`、其 dB 值以及有限增益时的相位；自动选择对数频率范围和纵轴刻度，并对近 Nyquist 的极深衰减采用有限增益量程与图框裁切。

## 界面与 Agent 工具

插件名称：`pe-feedback-control`。安装后侧栏会出现“反馈控制 / Feedback control”入口（工作台标题为“反馈控制工作台 / Feedback Control Workbench”）。

- **图形面板**：在 DSH 侧栏打开“反馈控制 / Feedback control”。顶部“设计模式”可选择“通用零极点 / 峰值滤波器 / 陷波滤波器”。手动模式下，在零点、极点两组各用 **0 / 1 / 2 / 3 / 4** 按钮选择总根数；每行的“实根 / 复根对”可切换，复根对占 2 根。选择零点个数时若超过当前极点数，会自动把极点数补到相同数量；极点数不得低于零点数，以保持真分式或有理真分式。峰值/陷波模式分别显示对应参数卡、自动生成的连续域根与核心 `K₀`，并提供中英文界面。输入 0 点增益 K₀ 或滤波器参数，选择离散化方式，调整采样频率/预畸变频率，复制 A 与 B 数组。所有输入变化时系数、差分方程和开环伯德图自动重算。
- **Agent 工具**：`design_pe_compensator`。输入示例：

```json
{
  "sampling_frequency_hz": 10000,
  "gain": 1,
  "method": "tustin",
  "prewarp_frequency_hz": 500,
  "zeros": [
    { "type": "real", "frequency_hz": 50 },
    { "type": "complex", "frequency_hz": 400, "damping_ratio": 0.4 }
  ],
  "poles": [
    { "type": "real", "frequency_hz": 0 },
    { "type": "complex", "frequency_hz": 100, "damping_ratio": 0.8 },
    { "type": "real", "frequency_hz": 500 }
  ]
}
```

返回 `ok: true`、`continuous`、`reduction`、`discrete`、`warnings` 与 `summary`。校验失败返回 `ok: false`、稳定的错误码 `error`、中文 `message` 及可选上下文字段。

上述输入的真实输出（由 `pe-control-core.js` 直接计算，节选）：

```json
{
  "ok": true,
  "method": "tustin",
  "order": 4,
  "status": "marginal",
  "spectral_radius": 0.9999999999995908,
  "a": [1, -3.6291044250637015, 4.918052737091865, -2.947772576652587, 0.6588242646244238],
  "b": [0.000029129848427831457, -0.000050463832372136076, -0.000005934335517481057, 0.000050514813489137954, -0.00002314453179334852],
  "warnings": ["marginal_discrete_poles"]
}
```

这里 `status: "marginal"` 是预期结果：输入含一个位于原点的实极点（积分器），Tustin 把它映射到单位圆上的 `z = 1`，因此谱半径为 1，并给出 `marginal_discrete_poles` 提示。若需要严格稳定，可把该极点改为非零频率的实极点，或按实际控制需求自行评估积分器的边际稳定特性。

### 参数说明

| 字段 | 说明 |
|---|---|
| `sampling_frequency_hz` / `fs` | 采样频率，必须为有限正数（Hz）。奈奎斯特频率为 `fs / 2`。 |
| `gain` / `K₀` | 连续域 0 点增益 / 低频归一化比例系数，非零有限数，可为负。无有效原点根时 `G(0) = K₀`。 |
| `zeros`、`poles` | 根行数组，每类可选 0–4 个根（复根对计 2），实际根总数不超过 4；建议每类最多 4 行。默认空数组为 0 个根。 |
| `type: "real"` | `frequency_hz ≥ 0`。`0` 表示原点根；`damping_ratio` 被忽略。 |
| `type: "complex"` | `frequency_hz > 0` 为无阻尼自然频率 `fn`（Hz）；`damping_ratio` 为 `ζ`，要求 `0 ≤ ζ < 1`，缺省 0.5。一次表示一对共轭根。 |
| `method` | `tustin`、`tustin_prewarp`、`backward_euler`、`forward_euler`、`zoh`、`matched`。 |
| `prewarp_frequency_hz` | 仅 `tustin_prewarp` 使用：`0 < fw < fs/2`，省略时取 `fs/10`；其他方法忽略该字段。 |

界面中的“频率 (Hz)”输入框对应连续域频率；复根的 `ζ` 为阻尼比。采样频率与工具字段 `sampling_frequency_hz` 均使用 Hz。

## 开环伯德图

### 峰值与陷波滤波器

- 峰值滤波器的连续伯德曲线在 `f₀` 处取得设定峰值 `Gₚ dB`，低频和高频都衰减；原点零点使 `G(0) = 0`（面板显示 `−∞ dB`），`Q < 1/2` 时极点变为实根，但 `f₀` 处增益设定仍成立。
- 陷波滤波器的连续伯德曲线在 `f₀` 处形成 `Gpass − D dB` 的有限凹口，低频与高频趋近通带增益 `Gpass`；图上的虚线是实际离散系数对 `e^(jωT)` 的响应，因此默认 Tustin 下凹口位置和深度会因频率畸变偏离连续域设计。
- 如需让离散域的特征频率（峰值/凹口中心）对齐 `f₀`，请选择**预畸变双线性（Tustin prewarp）**并把预畸变频率设为 `f₀`；此时 `f₀` 处连续与离散响应相同，且离散极点仍在单位圆内（`Q`、`D` 合法时）。预畸变默认仅能对齐一个频率，其他频率仍存在残余畸变。

### 通用说明

- **连续域曲线（实线）**：绘制 `L(jω) = K₀ · Π(1 + jω/ωz) · Π(1 + 2ζz·jω/ωnz + (jω/ωnz)²) / [Π(1 + jω/ωp) · Π(1 + 2ζp·jω/ωnp + (jω/ωnp)²)]`，与核心共用互约后的最简根。频率为 0 的实根因子为 `jω`（零点）或 `1/(jω)`（极点）；负 K₀ 带 180° 相位。无原点根时低频幅值趋近 `|K₀|`。
- **0 点增益读数**：显示 `G(0)` 的线性值和 dB；K₀ 为正时相位 `0°`，为负时 `180°`。存在有效原点极点时显示 `+∞ dB`，存在有效原点零点时显示 `−∞ dB`，相位用 `—` 表示；相互抵消的原点零极点不触发奇点。
- **离散域曲线（虚线）**：直接用当前生成的归一化 **A / B** 系数在单位圆上求值，`x = z⁻¹ = e^(−jωT)`，因而反映所选离散化方式和实际系数（包括预畸变、ZOH/MPZ 延迟或可能的不稳定映射），而不是另一条理想连续曲线。频率高于 Nyquist 频率 `fs/2` 时离散曲线断开并显示 `—`。
- **实时探针**：移动鼠标或在图上拖动/轻触可读取最近频率采样点的连续和离散增益（dB）与相位（°）；用 `Tab` 聚焦后，`←/→` 移动一点，`PageUp/PageDown` 移动十点，`Home/End` 跳到两端，`Esc` 回到默认探针。默认探针位于连续零极点特征频率的几何中点附近。
- **自适应坐标**：频率范围由最低特征频率/奈奎斯特频率附近延伸至最高特征频率的 20 倍，在对数坐标上取 321 个基础点，并在连续特征频率、阻尼谐振峰、离散模态角频率和 Nyquist 附近补充采样点。相位按全部有限数据自动取整刻度；增益轴在有限数据跨度不超过 140 dB 时覆盖全部有限数据，超过时以最大值向下保留 140 dB 的相对量程后取整刻度并裁切超出图框的曲线（严格真分式 Tustin 低通在 z→−1 时常见数百 dB 的极深衰减）。原始响应数组、探针读数以及保存的连续/离散数值不裁切；若离散实现不稳定，其大增益仍可能显著拉宽增益轴，可切换离散化方式比较。
- 相位沿升序频率连续解卷绕；孤立奇点或不可计算值不会跨段连线。该图是零极点模型的**开环频率响应**，不自动包含功率级寄生参数、采样延迟或闭环稳定裕度标注。

## 离散化方法

| ID | 方法 | 约定摘要 |
|---|---|---|
| `tustin` | 双线性 / Tustin | `s = (2/T)(1−x)/(1+x)`；将连续域左半平面的稳定极点映射到单位圆内。 |
| `tustin_prewarp` | 预畸变双线性 | `s = c(1−x)/(1+x)`，`c = 2πfw / tan(πfw/fs)`，使预畸变频率处的连续与离散频率响应一致。 |
| `backward_euler` | 后向欧拉 | `s = (1−x)/T`；积分器 `Gd = KT/(1−x)`。 |
| `forward_euler` | 前向欧拉 | 使用 `s = (1−x)/(Tx)` 的延迟形式；积分器 `Gd = KT·x/(1−x)`。可能把稳定连续极点映射到单位圆外，此时报告 `unstable`。 |
| `zoh` | 零阶保持等价 | 对连续状态空间作精确 ZOH 离散化；对严格真分式加入一步延迟（`b[0]=0`）。 |
| `matched` | 匹配零极点法（MPZ） | 非原点根按 `z=e^{sT}` 映射；相对阶 `r=n−m≥1` 时加入 `r−1` 个 `z=−1` 零点及一个采样周期延迟；按 `s→0` 的低频系数匹配增益。 |

对于双线性及欧拉方法，分子和分母先以多项式直接代换，再归一化；ZOH 使用模态/部分分式形式避免一般状态空间矩阵求逆带来的病态。共轭复根以实系数二阶因子处理。

Tustin、Tustin 预畸变、后向欧拉和 ZOH 通常保持左半平面稳定极点位于单位圆内；前向欧拉和匹配法各有其适用条件，请以 `discrete.status`、`discrete.spectral_radius` 与警告为准。

## 数值输出

- `discrete.a` 与 `discrete.b` 均已归一化，`a[0] = 1`；两者补零到同一长度 `n + 1`（`n` 为约分后的极点阶数），从索引 0 到 `n` 依次对应 `z^0` 到 `z^-n` 的系数。
- `discrete.direct_feedthrough = b[0]`。对于严格真分式，ZOH 与 matched 的该值为 0。
- `discrete.spectral_radius` 是分母多项式在 z 平面根的最大模；状态 `stable` 表示小于 1（容差内），`marginal` 表示等于 1（如积分器的 `z=1` 极点），`unstable` 表示大于 1。
- `warnings` 可能包含：`frequency_above_nyquist`、`unstable_discrete_poles`、`marginal_discrete_poles`、`forward_euler_sensitivity`。这些提示不阻止生成系数。
- 设计频率高于 `fs/2` 不自动“修复”；工具会给出混叠提示，需自行检查采样率或改用预畸变等方案。

## 安装

**环境要求**：需要支持 `dsh.bundle` 与 Web 客户端模块加载的 DeepSeek Harness。插件声明了 `dsh.bundle.patch`（`./cordis.patch.yml`）与 `dsh.client`（`platform: web`），会注入官方布局与侧栏服务。构建与自动化测试环境为 DSH `0.1.5-rc.1`、Windows、Node.js `24.16.0`。已发布的 npm 包自带构建好的 `client.js`，运行时不依赖任何 npm 包。

### 从 npm 安装（推荐）

```powershell
# `web` 为 profile 名称，可替换为实际使用的 profile（例如 desktop）
dsh plugin --profile web add pe-feedback-control
```

刚发布的版本可能需要一段时间才能被解析；固定确切版本最稳妥：

```powershell
dsh plugin --profile web add pe-feedback-control@1.0.0
```

也可以在 DSH 桌面端的插件管理中添加 `pe-feedback-control`。安装并启用后，在侧栏打开“反馈控制 / Feedback control”面板，或在对话中让 Agent 调用 `design_pe_compensator`。

### 从 GitHub 源码安装

```powershell
dsh plugin --profile web add github:4get-U/pe-feedback-control
```

从源码安装时，DSH 可能需要在本地执行构建流程并要求确认允许构建；如果只是安装使用，优先选择自带预构建产物的 npm 包。

### 本地开发

该目录是完整的 DSH bundle，`cordis.patch.yml` 将其挂载为插件，入口为 `index.js`，浏览器面板源码为 `src/client.js`，构建产物为 `client.js`。在 DSH 的插件管理中添加本目录即可加载本地副本。

首次构建前安装开发依赖（只需要 `esbuild`）：

```powershell
npm install
```

然后在本目录运行：

```powershell
# 重新打包侧栏面板（依赖工作区已有的 esbuild）
node scripts/build.mjs

# 全部核心、伯德图及峰值/陷波回归测试（零外部依赖）
npm test
# 等价于 node tests/verify.mjs && node tests/verify-filters.mjs

# 可选：需要 Python、NumPy、SciPy、mpmath
python tests/verify_scipy.py
python tests/verify_high_precision.py
```

`verify_scipy.py` 对 45 组设计 × 6 种方法生成的 270 个组合中的 267 个对照 SciPy / 独立参考实现；其余 3 个极端直通系数组合由 `verify_high_precision.py` 用 90 位 mpmath 检查。正常运行时 SciPy 对少数病态随机样例可能打印 `LinAlgWarning`，最终误差阈值检查仍会执行并给出结论。

## 权限与隐私

- **注册内容**：1 个 Agent 工具 `design_pe_compensator`；1 个侧栏面板（DSH 客户端注入 `@deepseek-ai/dsh-client-ui-layout` 与 `@deepseek-ai/dsh-client-ui-sidebar`）。
- **本地计算**：零极点建模、峰值/陷波综合、六种离散化、伯德图数据与系数格式化全部在当前进程内完成。
- **无外部访问**：不发起网络请求，不读写业务文件，不访问环境变量或凭据，不收集、不上传任何遥测或设计数据。
- **本地存储**：面板仅使用浏览器 `localStorage` 保存界面语言偏好（键 `pe-feedback-control.lang`）；存储不可用时自动回退到默认语言。
- **无运行时依赖**：已发布包不包含第三方运行时库（客户端仅注入上述 DSH 官方模块）。

## 许可证

本项目以 [Apache License 2.0](LICENSE) 开源，版权声明见 [LICENSE](LICENSE)。你可以按许可证条款使用、修改和再分发；软件按“现状”提供，不附带任何明示或暗示的担保。本插件是独立社区项目，与 DeepSeek 官方无隶属关系。

## 文件结构

| 文件 | 作用 |
|---|---|
| `pe-control-core.js` | 独立纯计算的 ESM 核心（校验、零极点模型、六种离散化、特征根、格式化）。 |
| `index.js` | DSH 服务端入口：注册 `design_pe_compensator` 工具及结果 schema。 |
| `src/filter-model.js` | 峰值滤波器与有限深度陷波滤波器综合：参数校验、二阶因子转根行、生成供核心使用的 `gain/zeros/poles`。 |
| `src/bode-model.js` | 纯函数伯德图模型：自适应频点、连续/离散频率响应、自动坐标、SVG 路径与工程单位格式化。 |
| `src/root-state.js` | 根数选择与根类型切换纯函数：0–4 根裁剪/补行、复根计 2、4 根时共轭对切换的槽位管理。 |
| `src/client.js`、`src/dictionary.js`、`src/styles.js` | 侧栏面板源码（含实时交互式伯德图 `BodeCard`）。 |
| `client.js` | 打包后的浏览器客户端；修改面板源码后需重建。 |
| `cordis.patch.yml` | DSH bundle 挂载配置。 |
| `scripts/build.mjs` | 使用 esbuild 将 `src/client.js` 打包为 DSH 模块。 |
| `tests/verify.mjs`、`tests/verify-filters.mjs` | 手动零极点/伯德图回归（25 项）与峰值/陷波核心、离散化、Bode 模型、错误码、双语字典校验（11 项）。 |
| `tests/verify_scipy.py`、`tests/verify_high_precision.py` | 可选的 SciPy 与 90 位高精度参考校验。 |

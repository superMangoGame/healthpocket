<div align="center">

# 健康口袋 HealthPocket

**本地优先的 Obsidian 体检报告管理插件**

把历年体检 PDF 拖进来，看指标趋势、异常结论和 3D 人体图谱。数据只存在你自己的电脑上。

[![Release](https://img.shields.io/github/v/release/superMangoGame/healthpocket?label=release)](https://github.com/superMangoGame/healthpocket/releases/latest)
[![CI](https://github.com/superMangoGame/healthpocket/actions/workflows/ci.yml/badge.svg)](https://github.com/superMangoGame/healthpocket/actions/workflows/ci.yml)
[![License: MIT](https://img.shields.io/badge/license-MIT-green.svg)](LICENSE)
![Obsidian Desktop](https://img.shields.io/badge/Obsidian-desktop%20only-7c3aed)



https://github.com/user-attachments/assets/5c824726-e207-4e2b-a884-dd4253660710



[English](#english) · [安装](#安装) · [功能](#功能) · [开发](#开发) · [隐私](#隐私)

</div>

## 功能

- 📄 **批量导入体检 PDF**：一次最多 50 份，本机解析。支持爱康、美年等常见模板，其他机构走通用解析。
- 🗂️ **病历、影像、化验单**：门诊病历、出院小结、CT 等影像图片、化验单（PDF 或 JPG/PNG/WebP）按日期和类别归档，和体检报告排在同一条时间线上，健康总览按年归档，风险图谱按每次检查分别展示。有文字层的 PDF 在本机解析；照片和扫描件可交给你配置的视觉模型识别（会发送原图，上传时可关闭）。识别出的指标和诊断进入指标趋势、风险图谱和 AI 分析。
- 📈 **指标趋势**：血压、血常规、血脂等指标按检查日期绘制曲线，同年、同月甚至同日的多次检查都可单独查看，每个数字都能追溯到原始记录。
- 🫀 **3D 人体图谱**：基于 BodyParts3D 的 2,234 个中文标注结构，异常器官直接在身上标红。
- 👨‍👩‍👧 **家庭档案**：每个家庭成员独立管理。
- 🤖 **AI 洞察（可选，默认关闭）**：供应商和模型列表来自开源的 [Models.dev](https://models.dev) 目录，常用的有 DeepSeek、硅基流动、阿里云百炼、Moonshot（Kimi）、智谱、OpenRouter、OpenAI、Claude、Gemini，也可接本地 Ollama 或任意 OpenAI 兼容接口。进入「AI 洞察」即可提问，「AI 综合建议」默认折叠。点「历史会话」可继续或删除对话，点「新对话」可另起话题。
- ⌚ **Garmin 同步（实验性，默认关闭）**：同步睡眠、心率、HRV、压力、步数和运动记录。

> [!NOTE]
> 本项目只用于整理和回顾报告，不提供诊断或医疗建议（见 [免责声明](#免责声明)）。目前只支持桌面版 Obsidian，扫描件 PDF 需要先做文字识别（OCR）。

## 安装

1. 从 [Releases](https://github.com/superMangoGame/healthpocket/releases/latest) 下载 `healthpocket-x.y.z.zip`。
2. 解压，把 `healthpocket` 文件夹放进 vault 的 `.obsidian/plugins/` 目录。
3. 在 Obsidian **设置 → 第三方插件** 中启用 HealthPocket。
4. 点击左侧的心电图图标，或运行命令「HealthPocket: 打开主界面」。

不需要另外安装 Node.js、Python 或 SQLite，所有依赖都打包在 `main.js` 里。人体模型较大，所以 `main.js` 约 50 MB。

## 开发

需要 Node.js 22.19+。建议直接把仓库克隆到一个测试 vault 的插件目录，改完代码在 Obsidian 里重新加载即可。

```sh
cd <你的测试 vault>/.obsidian/plugins
git clone https://github.com/superMangoGame/healthpocket.git healthpocket
cd healthpocket
npm ci && npm ci --prefix web
npm run build              # 构建界面（web/ → lib/app）并生成 main.js
```

| 命令 | 作用 |
| --- | --- |
| `npm run build` | 完整构建：界面 + 插件 |
| `npm run build:obsidian` | 只改了 `src/` 或 `obsidian/` 时用，复用已构建的界面，速度快 |
| `npm test` | 类型检查和运行时回归测试 |
| `npm run test:standalone` | 只用三个发布文件启动插件做冒烟测试 |
| `npm run package` | 构建、测试并打包到 `dist/` 和 `healthpocket-x.y.z.zip` |
| `npm run release` | 把打包产物发布为 GitHub Release（需要 `GITHUB_TOKEN`） |
| `node scripts/garmin-diagnose.mjs` | 诊断 Garmin 登录链路，加 `--live` 用真实账号测试 |

**调试技巧**

- 重新构建后，在 Obsidian 中关闭再开启插件，或按 `Cmd/Ctrl + R` 重新加载。
- 按 `Cmd + Option + I`（Windows 为 `Ctrl + Shift + I`）打开开发者工具，查看日志和网络请求。
- 用 `HEALTHPOCKET_DATA_DIR=/tmp/hp-dev` 启动 Obsidian，可以让开发数据和真实数据分开。

**目录结构**

```text
obsidian/   插件入口、设置页、更新检查
src/        本地服务：PDF 解析、SQLite、接口、Garmin、AI
web/        界面（Next.js 静态导出，内嵌到 main.js）
scripts/    构建、测试、打包和发布脚本
tests/      运行时回归测试
```

## AI 洞察

配置模型后，可以从「AI 洞察」或「日常健康」的问答抽屉进入同一份会话。重新打开插件时会恢复该档案最近更新的对话。

- 试着问「画出最近 30 天的睡眠和 HRV 趋势」，用图表左上角的菜单切换指标。也可以问「上个月做了哪些运动」，按运动类型查看时长和次数。
- 问「画出空腹血糖趋势」时，图表只使用档案里同一单位的数值。只有一个有效值时会直接显示数值。
- 常见问题会在回答前自动查询本地记录。支持工具调用的模型还可补查具体日期、恢复基线和运动明细。Garmin 需要先开启并同步，提问不会触发联网同步。

## 隐私

- **全部在本机处理**：PDF 解析、数据库和人体模型都在本地运行，没有广告和遥测。
- **数据目录**：`~/.healthpocket/`，放在 vault 之外，不会被 Obsidian Sync 同步，卸载插件也不会删除。可以用 `HEALTHPOCKET_DATA_DIR` 换成别的目录。
- **会联网的情况**：只有你主动启用 AI 洞察或 Garmin 同步之后才会联网。打开 AI 设置时会从 Models.dev 读取公开的模型目录，不附带任何个人数据；读不到时改用插件内置的目录。API Key 和 Garmin 令牌保存在 Obsidian SecretStorage 中，Garmin 密码登录后立即丢弃。
- **AI 会话**保存在当前健康档案的本地数据库中，包括问题、附件文本、回答和图表快照。发送问题时，插件会向所选模型提供近期对话内容、健康档案证据，以及已启用的 Garmin 概览和按需查询结果。请避免在提问和附件中包含身份信息。删除会话会清除本地会话记录，不影响原始健康记录。清空全部健康数据也会清空会话。
- **本地服务**：界面通过只绑定 `127.0.0.1` 的本地服务展示，每次加载插件都会生成随机访问令牌。

> [!WARNING]
> Garmin 没有面向个人的公开 API。本插件模拟 Garmin Connect 手机 App 的接口，不是官方产品，可能违反 Garmin 服务条款，也可能随时失效。请自行评估后使用。

## English

HealthPocket is a local-first, desktop-only Obsidian plugin for organizing health-checkup PDF reports. It parses text-based PDFs on your machine, tracks lab metrics across years, and highlights findings on a Chinese-labeled 3D anatomy model. The UI is in Simplified Chinese, and the parsers target common Chinese checkup report templates. AI insights and Garmin sync are optional and off by default. No ads, no telemetry, and no medical advice.

## 免责声明

- 健康口袋是个人健康资料的整理工具，不是医疗器械，不提供诊断、治疗或用药建议，也不能代替医生的专业判断。
- PDF 解析和 AI 洞察都可能出错或遗漏，AI 生成的内容尤其可能不准确。请以原始报告和医生的意见为准，身体不适时请及时就医。
- Garmin 同步使用非官方接口，由此导致的账号限制或服务条款问题由使用者自行承担。
- 本软件按原样提供，不附带任何担保。作者不对使用本软件造成的任何直接或间接损失负责，详见 [MIT License](LICENSE)。

## 许可

代码采用 [MIT License](LICENSE)。人体模型来自 BodyParts3D 4.0（CC BY 4.0），经 Human Atlas 优化并加上中文名称，详见 [署名说明](web/public/licenses/HUMAN_ATLAS_ATTRIBUTION.md)。PDF.js、sql.js、fflate 等依赖保留各自的许可证。

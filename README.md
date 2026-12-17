# clash-ai-failover

面向 **Clash Verge Rev / Mihomo** 的全局扩展脚本（Global Extended Script）：自动为 **Gemini / AI Studio**、**Antigravity**、**OpenAI / Codex / ChatGPT** 以及 **Trae** 构建**全量动态故障转移（Failover）节点池**与高优先级防漏分流规则，同时保持 **QQ、微信等国内软件直连**与**浏览器正常上网**不受影响。

## 为什么需要这个项目？

日常使用 AI 工具时，Clash 默认订阅经常遇到以下问题：
1. **单节点失效导致 AI 全面断连**：手动固定的节点一旦超时或被风控，Gemini、Antigravity、Codex 直接报错。
2. **备用节点过少且硬编码**：订阅更新或换机场后，写死的节点名失效，只能反复手动改配置。
3. **后端域名分流分裂**：例如只分流了 `gemini.google.com`，却漏了 `geminiweb-pa.clients6.google.com`、`aistudio.google.com` 或 Antigravity 的 `daily-cloudcode-pa.googleapis.com`，导致多地区出口混用触发风控或加载失败。
4. **全局代理误伤国内软件**：为救 AI 切到全局模式后，QQ、微信、国内网站变慢甚至断网。

**`clash-ai-failover` 的解法**：
- **零硬编码、适配任意订阅**：每次订阅更新或切换机场时自动扫描全部节点，动态重建备用池。
- **全量可用节点兜底**：自动过滤信息节点、下载/低倍率节点，以及香港/澳门/中国/俄罗斯等 AI 受限地区，将其余**全部可用节点 + 订阅自带区域组**按优先级排入 `fallback` 故障转移池。
- **独立健康检查与自动切换**：每 `120s` 针对各自真实端点自动巡检（超时 `3.5s` 自动切换下一个健康节点），无需手动干预。
- **保护国内软件与日常浏览**：内置 QQ / 微信等国内常用通信域名 `DIRECT` 保护，其余所有流量原样交回订阅规则处理，国内软件和浏览器上网零干扰。

## 工作原理

```mermaid
flowchart LR
    A[任意 Clash 订阅节点] --> B[过滤信息/下载/受限地区节点]
    B --> C{按地区与线路质量分级}
    C -->|US优先 → JP → SG → 其他| D[OpenAI 自动备用 / Trae 自动备用]
    C -->|JP AWS优先 → US → SG → 其他| E[Gemini 自动备用 / Antigravity 自动备用]
    D --> F[每120s端点巡检 · 故障自动切换]
    E --> F
    G[QQ / 微信 / 国内应用] --> H[DIRECT 直连]
    I[普通网页浏览] --> J[保留原订阅规则]
```

## 内置策略组与健康检查端点

| 策略组 | 覆盖服务 | 健康检查 URL | 期望状态码 | 节点优先级 |
| :--- | :--- | :--- | :--- | :--- |
| `OpenAI 自动备用` | OpenAI / Codex / ChatGPT / Sora | `https://chatgpt.com/api/auth/session` | `200` | 美国(三网/推荐/其他) → 日本(AWS/推荐) → 新加坡(AWS/推荐) → 其他支持地区 → 区域兜底组 |
| `Gemini 自动备用` | Gemini / AI Studio / NotebookLM | `https://gemini.google.com/app` | `200` | 日本(AWS/推荐) → 美国(三网/推荐) → 新加坡(AWS/推荐) → 其他支持地区 → 区域兜底组 |
| `Antigravity 自动备用` | Antigravity (`cloudcode-pa` / Google Auth) | `https://daily-cloudcode-pa.googleapis.com/` | `404` | 同 Gemini 池 |
| `Trae 自动备用` | Trae / MarsCode（可关闭） | `https://www.trae.ai` | `200/301/302/307/308` | 同 OpenAI 池 |

## 快速开始

### 方式一：一键安装脚本（推荐）

**Windows (PowerShell)**：
```powershell
.\scripts\install-clash-verge.ps1
```
*(自动定位 Clash Verge Rev 的 `profiles` 目录，备份原有 `Script.js` 后写入新脚本；支持 `-DryRun` 预览)*

**macOS / Linux**：
```bash
chmod +x ./scripts/install-clash-verge.sh
./scripts/install-clash-verge.sh
```

### 方式二：在 Clash Verge Rev 中手动粘贴

1. 打开 **Clash Verge Rev** → 左侧进入 **订阅（Profiles）**。
2. 右键点击顶部的 **全局扩展脚本（Global Extended Script）** → **编辑文件**。
3. 将本项目中的 [`clash-ai-failover.js`](./clash-ai-failover.js) 全部内容复制粘贴进去并保存。
4. 刷新或重新点击你当前使用的订阅，使脚本重新编译生效。

### 推荐的 Clash Verge 基础设置

为保证终端工具（如 Codex CLI / Antigravity）、国内软件（QQ/微信）和浏览器全部正常：
- **代理模式**：选择 **规则（Rule）**（不要选全局）。
- **系统代理（System Proxy）**：开启。
- **TUN 模式（虚拟网卡）**：建议开启（确保不走系统代理的 CLI / 客户端也能被规则接管）。
- **默认代理组（如 `🚀节点选择`）**：建议选 `自动选择`（`url-test`），避免手动固定到单个失效节点导致浏览器打不开网页。

## 连通性验证

安装并重载配置后，可运行内置脚本一键测试 AI 服务、QQ/微信直连及浏览器常用站点（默认代理端口 `127.0.0.1:7897`）：

```powershell
.\scripts\verify-connectivity.ps1
```

如果你的 Clash 端口不是 `7897`，可指定端口：
```powershell
.\scripts\verify-connectivity.ps1 -ProxyUrl "http://127.0.0.1:7890"
```

## 自定义配置

打开 [`clash-ai-failover.js`](./clash-ai-failover.js) 顶部的 `USER_CONFIG` 即可按需调整：

```javascript
var USER_CONFIG = {
  interval: 120,             // 健康检查间隔（秒）
  timeout: 3500,             // 单节点测速超时（毫秒）
  lazy: false,               // false 表示后台保持备用池热备
  enableTrae: true,          // 是否启用 Trae 自动备用
  protectDomesticApps: true, // 是否强制保护 QQ / 微信等国内域名直连
  customDomains: {
    openai: [],
    trae: [],
    gemini: [],              // 例如添加自定义端点: ["DOMAIN,my-worker.example.workers.dev"]
    antigravity: []
  }
};
```

## 运行单元测试

项目自带零依赖的 Node.js 测试套件，用于验证节点过滤、优先级排序、幂等性（重复执行不重复插入）和自定义选项：

```bash
node tests/test-script.js
```

## 项目结构

```text
clash-ai-failover/
├── clash-ai-failover.js            # 核心 Clash Verge Rev / Mihomo 全局扩展脚本
├── scripts/
│   ├── install-clash-verge.ps1     # Windows 一键安装与自动备份脚本
│   ├── install-clash-verge.sh      # macOS / Linux 一键安装脚本
│   └── verify-connectivity.ps1     # Windows 一键连通性验收脚本
├── tests/
│   └── test-script.js              # 零依赖 Node.js 单元测试
├── .gitignore
├── LICENSE                         # MIT License
└── README.md
```

## 免责声明

本项目仅提供 Clash Verge Rev / Mihomo 的规则分流与节点故障转移脚本，**不包含任何代理节点、订阅链接或个人配置**。请遵守当地法律法规使用网络工具。

## License

[MIT](./LICENSE)

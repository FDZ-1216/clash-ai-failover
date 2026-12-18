# clash-ai-failover

面向 **Clash Verge Rev / Mihomo** 的全局扩展脚本（Global Extended Script）与 Windows 防“送中”自动守护工具集：自动为 **Gemini / AI Studio**、**Antigravity**、**OpenAI / Codex / ChatGPT** 以及 **Trae** 构建**全量动态故障转移（Failover）节点池**与高优先级防漏分流规则，支持 **Antigravity 地区拦截自动切节点 + 断旧长连接**，同时保持 **QQ、微信等国内软件直连**与**浏览器正常上网**不受影响。

## 为什么需要这个项目？

日常使用 AI 工具时，Clash 默认订阅经常遇到以下问题：
1. **单节点失效导致 AI 全面断连**：手动固定的节点一旦超时或被风控，Gemini、Antigravity、Codex 直接报错。
2. **备用节点过少且硬编码**：订阅更新或换机场后，写死的节点名失效，只能反复手动改配置。
3. **节点“被送中”（`Detected location: CN` / `User location is not supported`）**：节点本身没断网，普通状态码健康检查无法发现它被 Google 判定为受限地区，且已建立的长连接不会自动断开。
4. **后端域名分流分裂**：例如只分流了 `gemini.google.com`，却漏了 `geminiweb-pa.clients6.google.com`、`aistudio.google.com` 或 Antigravity 的 `cloudcode-pa` / `cloudaicompanion.googleapis.com`，导致多地区出口混用触发风控。
5. **全局代理误伤国内软件**：为救 AI 切到全局模式后，QQ、微信、国内网站变慢甚至断网。

**`clash-ai-failover` 的解法**：
- **零硬编码、适配任意订阅**：每次订阅更新或切换机场时自动扫描全部节点，动态重建备用池。
- **全量可用节点兜底**：自动过滤信息节点、下载/低倍率节点，以及香港/澳门/中国/俄罗斯等 AI 受限地区，将其余**全部可用节点 + 订阅自带区域组**按优先级排入 `fallback` 故障转移池。
- **防“送中”优化**：
  - `Gemini / Antigravity` 节点池优先使用 **日本 AWS → 新加坡 AWS → 日本/新加坡推荐 → 美国**，避开容易触发 Google 地区拦截的路线；
  - `Antigravity 自动备用` 改用 `https://gemini.google.com/app`（期望 `200`）做真实可用性巡检，而非仅看 404 端点；
  - 外层包裹可编程切换的 `select` 策略组 **`Antigravity 节点`**，配合 Windows 一键切换脚本和后台静默守护脚本（实时盯 `language_server.log`），一旦触发地区拦截**自动切到下一个节点并仅断开 Google/Antigravity 旧长连接**。
- **保护国内软件与日常浏览**：内置 QQ / 微信等国内常用通信域名 `DIRECT` 保护，其余所有流量原样交回订阅规则处理，国内软件和浏览器上网零干扰。

## 工作原理

```mermaid
flowchart LR
    A[任意 Clash 订阅节点] --> B[过滤信息/下载/受限地区节点]
    B --> C{按地区与线路质量分级}
    C -->|US优先 → JP → SG → 其他| D[OpenAI 自动备用 / Trae 自动备用]
    C -->|JP AWS → SG AWS → JP/SG推荐 → US| E[Gemini 自动备用 / Antigravity 自动备用]
    E --> F[Antigravity 节点 select 包装组]
    W[Windows 防送中自动守护] -->|检测到地区拦截| F
    W -->|仅断开 Google/Antigravity 旧长连接| F
    G[QQ / 微信 / 国内应用] --> H[DIRECT 直连]
    I[普通网页浏览] --> J[保留原订阅规则]
```

## 内置策略组与健康检查端点

| 策略组 | 类型 | 覆盖服务 | 健康检查 URL | 期望状态码 | 节点优先级 |
| :--- | :--- | :--- | :--- | :--- | :--- |
| `OpenAI 自动备用` | `fallback` | OpenAI / Codex / ChatGPT / Sora | `https://chatgpt.com/api/auth/session` | `200` | 美国(三网/推荐/其他) → 日本(AWS/推荐) → 新加坡(AWS/推荐) → 其他支持地区 → 区域兜底组 |
| `Gemini 自动备用` | `fallback` | Gemini / AI Studio / NotebookLM | `https://gemini.google.com/app` | `200` | 日本 AWS → 新加坡 AWS → 日本/新加坡推荐 → 美国推荐/三网 → 其他支持地区 → 区域兜底组 |
| `Antigravity 自动备用` | `fallback` | Antigravity 自动故障转移底座 | `https://gemini.google.com/app` | `200` | 同 Gemini 池 |
| `Antigravity 节点` | `select` | Antigravity 实际分流入口（默认选中 `Antigravity 自动备用`，支持脚本切节点） | — | — | `Antigravity 自动备用` + 全部 Google 池节点 |
| `Trae 自动备用` | `fallback` | Trae / MarsCode（可关闭） | `https://www.trae.ai` | `200/301/302/307/308` | 同 OpenAI 池 |

## 快速开始

### 1. 安装核心 Clash 全局扩展脚本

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

**手动粘贴方式**：
1. 打开 **Clash Verge Rev** → 左侧进入 **订阅（Profiles）**。
2. 右键点击顶部的 **全局扩展脚本（Global Extended Script）** → **编辑文件**。
3. 将 [`clash-ai-failover.js`](./clash-ai-failover.js) 全部内容复制粘贴进去并保存。
4. 刷新或重新点击当前订阅使其生效。

### 2. （可选，Windows）启用 Antigravity 防“送中”一键切换与后台自动守护

以下脚本通过 Clash Verge Rev 自带的本地命名管道（`\\.\pipe\verge-mihomo-*`）直接通信，**无需额外开放外部控制端口**：

- **查看当前 Antigravity 实际出口节点**：
  ```powershell
  .\scripts\switch-antigravity-node.ps1 -Status
  ```
- **手动一键切换到下一个节点（并仅断开 Google / Antigravity 旧长连接）**：
  ```powershell
  .\scripts\switch-antigravity-node.ps1
  ```
- **切回自动故障转移模式（`Antigravity 自动备用`）**：
  ```powershell
  .\scripts\switch-antigravity-node.ps1 -ResetAuto
  ```
- **一键创建桌面快捷方式 + 开机后台静默自动守护**：
  ```powershell
  .\scripts\install-autostart.ps1 -StartNow
  ```
  *(支持 `-DryRun` 预览，或 `-Uninstall` 一键移除快捷方式；后台守护会自动监控 `%APPDATA%\Antigravity\logs\language_server.log`，出现 `User location is not supported` / `LOCATION_NOT_ELIGIBLE` 时自动切换节点并断开旧长连接，带单实例防重锁和 15 秒冷却)*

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

项目自带零依赖的 Node.js 测试套件，用于验证节点过滤、优先级排序、`Antigravity 节点` 包装组、幂等性和自定义选项：

```bash
node tests/test-script.js
```

## 项目结构

```text
clash-ai-failover/
├── clash-ai-failover.js               # 核心 Clash Verge Rev / Mihomo 全局扩展脚本
├── scripts/
│   ├── install-clash-verge.ps1        # Windows 一键安装与自动备份脚本
│   ├── install-clash-verge.sh         # macOS / Linux 一键安装脚本
│   ├── switch-antigravity-node.ps1    # Windows 一键切换 Antigravity 节点并断旧连接
│   ├── auto-fix-antigravity.ps1       # Windows 防“送中”日志监控自动守护脚本
│   ├── start-auto-fix-hidden.vbs      # Windows 后台静默启动守护封装
│   ├── install-autostart.ps1          # 一键创建桌面切换快捷方式与开机自启守护
│   └── verify-connectivity.ps1        # Windows 一键连通性验收脚本
├── tests/
│   └── test-script.js                 # 零依赖 Node.js 单元测试
├── .gitignore
├── LICENSE                            # MIT License
└── README.md
```

## 免责声明

本项目仅提供 Clash Verge Rev / Mihomo 的规则分流、节点故障转移与本地节点切换脚本，**不包含任何代理节点、订阅链接或个人配置**。请遵守当地法律法规使用网络工具。

## License

[MIT](./LICENSE)

# 话前 · AI 沟通预演器

“话前”是一个在发送消息之前使用的沟通预演工具。它不是简单润色文字，而是把一段草稿拆成四个部分：

1. **可能的误解信号**：找出最容易抢走注意力的措辞。
2. **三层听见方式**：从事实、情绪和未说出口的期待三个视角模拟可能的理解偏差。
3. **三种表达策略**：比较清晰、柔和和有边界的说法，并给出预测反应。
4. **第一轮后续回复**：为对方可能出现的回避、反问或拒绝准备回应。

## 在线 Demo

公网体验地址：https://huayan-ai-demo.onrender.com

公网版本使用 DeepSeek 大模型模式。Render 免费实例在长时间无人访问后会休眠，首次打开可能需要等待约 50 秒。

## 快速启动

项目只依赖 Node.js 自带模块，无需安装第三方包。

```powershell
cd C:\Users\86198\Documents\Codex\2026-12-08\1-ai-ai-ai-2-1
npm start
```

浏览器打开：

```text
http://127.0.0.1:4173
```

默认使用**本地演示引擎**，因此没有 API 密钥也能完整走通所有交互。

## 开启真实 AI 分析

复制环境变量模板：

```powershell
Copy-Item .env.example .env
```

编辑 `.env`，至少填写 `OPENAI_API_KEY`：

```dotenv
OPENAI_API_KEY=你的密钥
OPENAI_BASE_URL=https://api.openai.com/v1
OPENAI_MODEL=gpt-4.1-mini
```

重新启动服务后，页面右上角会显示“AI 模型已就绪”。服务端使用 OpenAI-compatible Chat Completions 接口，也可将 `OPENAI_BASE_URL` 和 `OPENAI_MODEL` 指向其他兼容服务。

模型不可用时会自动回退到本地引擎，前端仍可完成演示。

## 公网部署

项目包含 `render.yaml` 和 `Dockerfile`。推荐使用 Render 创建长期在线 Demo：

1. 把代码推送到 GitHub 仓库。
2. 在 Render 中新建 Blueprint，并连接该仓库。
3. Render 会读取 `render.yaml` 创建 Web Service。
4. 在 Render 的 Environment 页面填写 `OPENAI_API_KEY`。该值只保存在云平台，不进入 Git 仓库。
5. 部署完成后访问 Render 提供的 `onrender.com` 地址。

云环境必须使用 `HOST=0.0.0.0`。`render.yaml` 已自动设置该值，并把模型接口配置为 DeepSeek：

```dotenv
OPENAI_BASE_URL=https://api.deepseek.com/v1
OPENAI_MODEL=deepseek-chat
```

公网版本默认限制同一来源在 15 分钟内最多发起 15 次 AI 预演，避免共享 API 密钥被异常消耗。限流使用进程内存，服务重启后自动清空。

## 测试

```powershell
npm test
```

当前测试覆盖：

- 完整结果的数据结构。
- 绝对化、命令式措辞的风险识别。
- 无明显风险消息的兜底分析。
- 用户输入长度限制。

## 目录结构

```text
.
├─ public/
│  ├─ index.html       # 页面结构
│  ├─ styles.css       # 响应式视觉系统
│  └─ app.js           # 表单、加载、结果渲染与交互
├─ lib/
│  ├─ demo-engine.mjs  # 本地可解释预演引擎
│  └─ ai-service.mjs   # 模型调用、提示词与结果校验
├─ tests/
│  └─ demo-engine.test.mjs
├─ server.mjs          # 零依赖 Web 服务与 API
├─ .env.example
└─ package.json
```

## 设计原则

- **不假装读心**：结果使用“可能”表达，并明确是视角模拟。
- **不优化操纵**：目标是把需求说清楚，而不是让对方进入预设陷阱。
- **不替用户做决定**：提供多条表达岔路和权衡，让用户保留选择。
- **隐私优先**：服务端不保存用户输入；默认本地运行。
- **可解释**：每个风险信号都有原句、原因和修改理由。

## API

### `GET /api/health`

返回当前运行模式：

```json
{ "ok": true, "mode": "demo" }
```

### `POST /api/analyze`

请求示例：

```json
{
  "relationship": "coworker",
  "counterpart": "小林",
  "goal": "希望今天确认接口文档的交付时间",
  "draft": "你怎么每次都拖到最后才说？项目都被你卡住了。",
  "background": "项目周四需要联调。",
  "tone": "warm"
}
```

返回包括 `readiness`、`signals`、`heardAs`、`strategies`、`followUps` 和 `coachTips` 等结构化字段。

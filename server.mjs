import http from "node:http";
import { existsSync, readFileSync } from "node:fs";
import { readFile, stat } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { buildDemoAnalysis } from "./lib/demo-engine.mjs";
import { analyzeWithModel } from "./lib/ai-service.mjs";

const root = path.dirname(fileURLToPath(import.meta.url));

function loadLocalEnv() {
  const envPath = path.join(root, ".env");
  if (!existsSync(envPath)) return;
  for (const line of readFileSync(envPath, "utf8").split(/\r?\n/)) {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith("#")) continue;
    const separator = trimmed.indexOf("=");
    if (separator < 1) continue;
    const key = trimmed.slice(0, separator).trim();
    const value = trimmed
      .slice(separator + 1)
      .trim()
      .replace(/^(['"])(.*)\1$/, "$2");
    if (!(key in process.env)) process.env[key] = value;
  }
}

loadLocalEnv();

const publicDir = path.join(root, "public");
const port = Number(process.env.PORT || 4173);
const host = process.env.HOST || "127.0.0.1";
const aiRateWindowMs = Math.max(
  60_000,
  Number(process.env.AI_RATE_WINDOW_MINUTES || 15) * 60_000
);
const aiRateLimit = Math.max(1, Number(process.env.AI_RATE_LIMIT || 15));
const aiRequestBuckets = new Map();

const mimeTypes = {
  ".html": "text/html; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".js": "text/javascript; charset=utf-8",
  ".json": "application/json; charset=utf-8",
  ".svg": "image/svg+xml",
  ".png": "image/png",
  ".jpg": "image/jpeg",
  ".webp": "image/webp",
  ".ico": "image/x-icon"
};

function sendJson(response, statusCode, body, extraHeaders = {}) {
  response.writeHead(statusCode, {
    "Content-Type": "application/json; charset=utf-8",
    "Cache-Control": "no-store",
    "X-Content-Type-Options": "nosniff",
    ...extraHeaders
  });
  response.end(JSON.stringify(body));
}

function getClientId(request) {
  const forwarded = request.headers["x-forwarded-for"];
  if (typeof forwarded === "string" && forwarded.trim()) {
    return forwarded.split(",")[0].trim();
  }
  return request.socket.remoteAddress || "unknown";
}

function checkAiRateLimit(request) {
  const now = Date.now();
  const clientId = getClientId(request);
  const bucket = aiRequestBuckets.get(clientId);

  if (!bucket || now - bucket.startedAt >= aiRateWindowMs) {
    aiRequestBuckets.set(clientId, { startedAt: now, count: 1 });
    return null;
  }

  if (bucket.count >= aiRateLimit) {
    return Math.max(1, Math.ceil((aiRateWindowMs - (now - bucket.startedAt)) / 1000));
  }

  bucket.count += 1;
  return null;
}

async function readJsonBody(request) {
  let raw = "";
  for await (const chunk of request) {
    raw += chunk;
    if (raw.length > 120_000) {
      const error = new Error("请求内容过长");
      error.statusCode = 413;
      throw error;
    }
  }

  try {
    return JSON.parse(raw || "{}");
  } catch {
    const error = new Error("请求格式无效");
    error.statusCode = 400;
    throw error;
  }
}

function validatePayload(payload) {
  if (!payload || typeof payload !== "object") {
    return "缺少对话信息";
  }
  if (typeof payload.draft !== "string" || payload.draft.trim().length < 2) {
    return "请写下你准备发送的消息";
  }
  if (typeof payload.goal !== "string" || payload.goal.trim().length < 2) {
    return "请说明这次对话最想达成什么";
  }
  if (payload.draft.length > 1200 || payload.goal.length > 300) {
    return "输入内容过长，请先精简";
  }
  return null;
}

async function handleAnalyze(request, response) {
  const retryAfter = checkAiRateLimit(request);
  if (retryAfter) {
    sendJson(
      response,
      429,
      { error: "请求太频繁，请稍后再试。" },
      { "Retry-After": String(retryAfter) }
    );
    return;
  }

  const payload = await readJsonBody(request);
  const validationError = validatePayload(payload);
  if (validationError) {
    sendJson(response, 400, { error: validationError });
    return;
  }

  const apiKey = process.env.OPENAI_API_KEY?.trim();
  if (!apiKey) {
    const analysis = buildDemoAnalysis(payload, {
      mode: "demo",
      provider: "本地预演引擎",
      notice: "当前为演示模式。配置 OPENAI_API_KEY 后，将由大模型进行更细致的语义分析。"
    });
    sendJson(response, 200, analysis);
    return;
  }

  try {
    const analysis = await analyzeWithModel(payload, {
      apiKey,
      baseUrl: process.env.OPENAI_BASE_URL || "https://api.openai.com/v1",
      model: process.env.OPENAI_MODEL || "gpt-4.1-mini"
    });
    sendJson(response, 200, analysis);
  } catch (error) {
    console.error("AI analysis failed:", error.message);
    const analysis = buildDemoAnalysis(payload, {
      mode: "fallback",
      provider: "本地预演引擎",
      notice: "AI 服务暂时未响应，已切换到本地预演。你仍可完整体验流程。"
    });
    sendJson(response, 200, analysis);
  }
}

async function serveStatic(request, response) {
  const requestUrl = new URL(request.url, `http://${request.headers.host || "localhost"}`);
  let pathname = decodeURIComponent(requestUrl.pathname);
  if (pathname === "/") pathname = "/index.html";

  const resolvedPath = path.resolve(publicDir, `.${pathname}`);
  if (!resolvedPath.startsWith(`${publicDir}${path.sep}`)) {
    response.writeHead(403, { "Content-Type": "text/plain; charset=utf-8" });
    response.end("Forbidden");
    return;
  }

  try {
    const fileStat = await stat(resolvedPath);
    if (!fileStat.isFile()) throw new Error("Not a file");
    const content = await readFile(resolvedPath);
    const extension = path.extname(resolvedPath).toLowerCase();
    response.writeHead(200, {
      "Content-Type": mimeTypes[extension] || "application/octet-stream",
      "Cache-Control": "no-cache",
      "X-Content-Type-Options": "nosniff",
      "Referrer-Policy": "no-referrer",
      "X-Frame-Options": "DENY"
    });
    response.end(content);
  } catch {
    response.writeHead(404, { "Content-Type": "text/plain; charset=utf-8" });
    response.end("Not found");
  }
}

const server = http.createServer(async (request, response) => {
  try {
    const url = new URL(request.url, `http://${request.headers.host || "localhost"}`);
    if (request.method === "POST" && url.pathname === "/api/analyze") {
      await handleAnalyze(request, response);
      return;
    }
    if (request.method === "GET" && url.pathname === "/api/health") {
      sendJson(response, 200, {
        ok: true,
        mode: process.env.OPENAI_API_KEY ? "model" : "demo"
      });
      return;
    }
    if (request.method === "GET" || request.method === "HEAD") {
      await serveStatic(request, response);
      return;
    }
    sendJson(response, 405, { error: "Method not allowed" });
  } catch (error) {
    console.error(error);
    sendJson(response, error.statusCode || 500, {
      error: error.statusCode ? error.message : "服务暂时不可用"
    });
  }
});

server.listen(port, host, () => {
  const mode = process.env.OPENAI_API_KEY ? "AI 模型模式" : "本地演示模式";
  console.log(`话前已启动：http://${host}:${port}  (${mode})`);
});

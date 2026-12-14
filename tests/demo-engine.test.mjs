import test from "node:test";
import assert from "node:assert/strict";
import { buildDemoAnalysis } from "../lib/demo-engine.mjs";

const basePayload = {
  relationship: "coworker",
  counterpart: "小林",
  goal: "希望今天确认接口文档的交付时间",
  draft: "你怎么每次都拖到最后才说？项目都被你卡住了，赶紧给我一个时间。",
  background: "接口文档晚了两天，项目周四需要联调。",
  tone: "direct"
};

test("buildDemoAnalysis returns a complete analysis object", () => {
  const result = buildDemoAnalysis(basePayload);
  assert.equal(typeof result.title, "string");
  assert.equal(result.strategies.length, 3);
  assert.equal(result.heardAs.length, 3);
  assert.ok(result.followUps.length >= 3);
  assert.ok(result.readiness.readiness >= 0 && result.readiness.readiness <= 100);
  assert.equal(result.recommendedStrategyId, "clear");
});

test("risk signals detect absolute and pressuring language", () => {
  const result = buildDemoAnalysis(basePayload);
  const ids = result.signals.map((signal) => signal.id);
  assert.ok(ids.includes("absolute"));
  assert.ok(ids.includes("pressure"));
});

test("a neutral message receives the fallback fine-tune signal", () => {
  const result = buildDemoAnalysis({
    ...basePayload,
    draft: "我想和你确认一下，今天下班前能不能发我文档？这样我明天可以开始联调。谢谢。",
    goal: "确认文档时间",
    tone: "warm"
  });
  assert.equal(result.signals[0].id, "fine-tune");
  assert.ok(result.readiness.readiness > 60);
});

test("input strings are bounded in generated content", () => {
  const result = buildDemoAnalysis({
    ...basePayload,
    counterpart: "很久很久很久很久很久很久很久很久很久很久很久很久很久很久很久的对方",
    background: "背景".repeat(800)
  });
  assert.ok(result.title.length < 100);
  assert.ok(result.strategies[0].text.length <= 1200);
});

const RELATION_LABELS = {
  family: "家人",
  partner: "伴侣",
  coworker: "同事",
  friend: "朋友",
  client: "客户",
  other: "对方"
};

const TONE_LABELS = {
  warm: "温和坚定",
  direct: "清楚直接",
  boundary: "守住边界"
};

function clamp(value, min = 0, max = 100) {
  return Math.max(min, Math.min(max, Math.round(value)));
}

function cleanText(value, fallback = "", maxLength = 1600) {
  return String(value ?? fallback)
    .replace(/\u0000/g, "")
    .replace(/\r\n/g, "\n")
    .trim()
    .slice(0, maxLength);
}

function sentence(text) {
  const value = cleanText(text).replace(/[。！？!?；;，,]+$/g, "");
  return value || "把这件事说清楚";
}

function findSignals(draft) {
  const signals = [];
  const add = (id, label, quote, detail, weight, level = "medium") => {
    if (!signals.some((signal) => signal.id === id)) {
      signals.push({ id, label, quote, detail, weight, level });
    }
  };

  const absolutes = draft.match(/你(?:总是|从来|每次|根本|永远)|总是|从来都不|每次都/g);
  if (absolutes) {
    add(
      "absolute",
      "绝对化归因",
      absolutes[0],
      "“总是、每次、从来”会把一次事件扩大成人格判断，对方更容易先自卫。",
      15,
      "high"
    );
  }

  const pressure = draft.match(/必须|赶紧|立刻|别再|凭什么|少来|你应该|你给我|懂不懂/g);
  if (pressure) {
    add(
      "pressure",
      "压迫感偏高",
      pressure[0],
      "命令式词语压缩了对方的选择空间，原本的请求容易被听成要求。",
      13,
      "high"
    );
  }

  const vague = draft.match(/随便|看着办|你懂的|都行|再说吧|算了|你心里没数|自己想想/g);
  if (vague) {
    add(
      "vague",
      "真实需求被藏起来",
      vague[0],
      "这句话把决定权推给对方，却没有提供判断标准，容易形成新的猜测。",
      10
    );
  }

  const escalation = draft.match(/受够了|忍不了|受不了|失望透顶|没救了|烦死/g);
  if (escalation) {
    add(
      "escalation",
      "情绪先行",
      escalation[0],
      "强烈情绪是真实信号，但如果放在开头，对方可能只处理情绪，听不到后面的需求。",
      12,
      "high"
    );
  }

  const accusation = draft.match(/你怎么|为什么不|你能不能有点|都怪你|又这样/g);
  if (accusation) {
    add(
      "accusation",
      "提问带有责备",
      accusation[0],
      "“为什么”听起来常常不是询问原因，而是在要求对方为结果负责。",
      10
    );
  }

  const overApology = (draft.match(/抱歉|不好意思|对不起|打扰了/g) || []).length;
  if (overApology >= 2 || /都是我的问题|都怪我/g.test(draft)) {
    add(
      "over-apology",
      "姿态过度收缩",
      "抱歉 / 不好意思",
      "过多道歉会削弱正当需求，让对方不确定你到底是在请求，还是只是在退让。",
      8
    );
  }

  if (draft.length > 180) {
    add(
      "length",
      "信息负荷偏大",
      `${draft.length} 字`,
      "一条消息承载了太多内容，对方可能只回应最显眼的情绪，而忽略关键请求。",
      7
    );
  }

  const hasRequest = /希望|想请|能不能|可以|愿意|我们|一起|请|建议|商量|确认/.test(draft);
  if (!hasRequest) {
    add(
      "implicit-request",
      "请求仍然是隐含的",
      "未出现明确行动词",
      "对方能感受到你不满或着急，但可能不知道下一步具体要做什么。",
      11
    );
  }

  const questions = (draft.match(/[？?]/g) || []).length;
  if (questions >= 2) {
    add(
      "question-stack",
      "连续追问",
      `${questions} 个问句`,
      "多个问题同时抛出，会形成审问感；先说明你真正需要的答案，通常更容易被回应。",
      7
    );
  }

  return signals;
}

function buildScores(draft, goal, tone, signals) {
  const highRisk = signals.filter((signal) => signal.level === "high").length;
  const totalRisk = signals.reduce((sum, signal) => sum + signal.weight, 0);
  const hasStructure = /因为|所以|目前|现在|希望|我们可以|我的想法|对你来说/.test(draft);
  const hasWarmth = /理解|明白|辛苦|谢谢|担心|在意|感受|尊重/.test(draft);
  const hasBoundary = /我需要|我不能|我的底线|我决定|我很难接受|我可以/.test(draft);
  const concise = draft.length <= 140 ? 7 : draft.length > 220 ? -10 : 0;

  const clarity = clamp(78 - totalRisk * 0.65 + (hasStructure ? 10 : 0) + concise);
  const warmth = clamp(76 - highRisk * 12 + (hasWarmth ? 12 : 0) - (signals.some((s) => s.id === "pressure") ? 8 : 0));
  const boundary = clamp(
    72 +
      (hasBoundary ? 15 : 0) +
      (goal.includes("拒绝") || goal.includes("边界") ? 4 : 0) -
      (signals.some((s) => s.id === "over-apology") ? 14 : 0) -
      (signals.some((s) => s.id === "vague") ? 8 : 0)
  );
  const readiness = clamp((clarity * 0.42 + warmth * 0.33 + boundary * 0.25) - highRisk * 2);
  const risk = clamp(100 - readiness);

  let level = "可以发送前再校准";
  if (readiness >= 82) level = "表达已经比较稳妥";
  else if (readiness >= 70) level = "方向清楚，再做一处调整";
  else if (readiness >= 55) level = "有被误解的风险";
  else level = "建议先换一种说法";

  return {
    readiness,
    risk,
    clarity,
    warmth,
    boundary,
    level,
    tone: TONE_LABELS[tone] || TONE_LABELS.warm
  };
}

function uniqueTopSignals(signals) {
  if (signals.length) return signals.slice(0, 3);
  return [
    {
      id: "fine-tune",
      label: "重点还可以更聚焦",
      quote: "整体表达较克制",
      detail: "当前措辞没有明显冲突信号，但可以进一步说明你希望对方接下来做什么。",
      weight: 4,
      level: "low"
    }
  ];
}

function buildStrategies(context) {
  const { recipient, goal, background, relationship } = context;
  const goalSentence = sentence(goal);
  const backgroundLine = background
    ? `现在的具体情况是：${sentence(background)}。`
    : "这件事已经影响到接下来的安排，所以我不想让它继续含糊过去。";

  const relationOpenings = {
    family: "我想认真和你说说，不是要跟你争输赢。",
    partner: "我不是想翻旧账，也不想让你觉得我在否定你。",
    coworker: "我想以解决问题为主，把信息对齐。",
    friend: "我很在意我们的关系，所以不想用含糊的方式处理。",
    client: "我理解你希望尽快得到明确答复，我也想坦诚说明目前的情况。",
    other: "我想把真实想法说清楚，也愿意听你的感受。"
  };
  const opener = relationOpenings[relationship] || relationOpenings.other;

  return [
    {
      id: "clear",
      badge: "推荐",
      name: "事实 · 影响 · 请求",
      tagline: "先降低防御，再把真正的请求说具体。",
      text:
        `${recipient}，${opener}关于“${goalSentence}”，${backgroundLine}` +
        "这件事对我/我们的影响是，我需要一个更确定的安排，而不是继续猜。我的请求是：我们先说说各自能做到什么，再定一个双方都认可的下一步。你愿意先从你的角度说说吗？",
      why: [
        "先说明对话意图，让对方知道你不是来追责的。",
        "把背景和影响分开说，减少“你总是”式的人身归因。",
        "结尾给出明确而可回应的邀请，不只留下情绪。"
      ],
      predictedReply: `“可以，我先说说我的顾虑。${recipient}可能会先解释自己的处境，而不是立刻答应。”`,
      bestFor: "既想推动结果，也不希望关系升级为争吵。",
      scores: { clarity: 92, warmth: 82, boundary: 78 }
    },
    {
      id: "warm",
      badge: "更柔和",
      name: "先看见，再商量",
      tagline: "把对方的处境放进画面，但依然保留你的需求。",
      text:
        `${recipient}，我能理解你这边可能也有自己的难处。关于“${goalSentence}”，我不是来证明谁对谁错，而是有点担心现在的状态继续下去，我们都会更累。${backgroundLine}` +
        "我愿意听听你真正卡在哪里，也想把我的感受说明白。我们能不能一起找一个不用谁委屈、但能够往前走的办法？",
      why: [
        "先承认对方可能有难处，降低“被审判”的感觉。",
        "用“我们都会更累”替代单方面指责。",
        "“不用谁委屈”让协商不等于让你无限退让。"
      ],
      predictedReply: "“我没想到你是这样想的。我们可以聊聊，但我需要一点时间。”",
      bestFor: "关系本身重要，且对方在被指责时容易沉默或回避。",
      scores: { clarity: 78, warmth: 93, boundary: 69 }
    },
    {
      id: "boundary",
      badge: "更有边界",
      name: "理解 · 边界 · 选择",
      tagline: "不靠发火施压，也不把自己的正当需求藏起来。",
      text:
        `${recipient}，我理解你有自己的考虑，但关于“${goalSentence}”，我需要把自己的边界说清楚：我可以继续沟通，也愿意调整能做到的部分；但我不接受用含糊、拖延或反问来代替明确答复。${backgroundLine}` +
        "我希望我们在下一次沟通前，至少确认一件具体的事。如果你现在还没答案，也可以直接告诉我什么时候能给。",
      why: [
        "区分“愿意做什么”和“不接受什么”，避免边界变成威胁。",
        "不要求对方立刻同意，只要求一个清楚的回应时间。",
        "保留选择空间，同时不让问题无限悬置。"
      ],
      predictedReply: "“好，我今晚想一下，明天给你明确答复。”也可能出现短暂停顿。",
      bestFor: "对方长期回避、拖延，或你已经多次让步。",
      scores: { clarity: 89, warmth: 64, boundary: 95 }
    }
  ];
}

function chooseSummary(signals, goal, score) {
  const issueText = signals
    .slice(0, 2)
    .map((signal) => `“${signal.label}”`)
    .join("和");

  if (score.readiness >= 82) {
    return `你的表达已经比较清楚，核心目标是“${sentence(goal)}”。现在最值得补上的，是一个更容易让对方回应的具体下一步。`;
  }
  return `你想推进的是“${sentence(goal)}”，但草稿里的${issueText}可能先占据对方的注意力。对方未必听不见你的需求，只是会先回应被指责或被催促的感觉。`;
}

function buildHeardAs(draft, recipient, signals) {
  const hasAccusation = signals.some((signal) =>
    ["absolute", "accusation", "pressure", "escalation"].includes(signal.id)
  );
  return [
    {
      layer: "事实层",
      title: "对方先听见了什么",
      text: hasAccusation
        ? `“${recipient}觉得你在说：问题主要出在我身上，而且现在就要我认错或改变。”`
        : `“${recipient}能听见你在意这件事，但还不确定你最希望先解决哪一部分。”`,
      note: "第一层通常不是你的完整意思，而是对方最敏感的那一句。"
    },
    {
      layer: "情绪层",
      title: "对方可能怎样保护自己",
      text: hasAccusation
        ? "对方可能先解释、反驳，或者用沉默避免冲突。这不一定代表拒绝，而是防御系统先启动了。"
        : "对方可能愿意继续听，但如果对话太长，注意力会从问题本身转向“我要怎么回应才不出错”。",
      note: "防御并不等于不在乎，它常常意味着对方感到自己被评价了。"
    },
    {
      layer: "未说层",
      title: "对方最需要确认的事",
      text: `“你到底希望我现在做什么？如果我做不到，我们的关系会怎样？”`
    }
  ];
}

function buildFollowUps(recipient, goal) {
  return [
    {
      prompt: `${recipient}说：“我没觉得有这么严重。”`,
      reply:
        "我不需要你现在同意我的判断。我们可以先各自说一件具体发生过的事，确认是不是对影响程度理解不同。",
      tactic: "不争夺事实解释权"
    },
    {
      prompt: `${recipient}说：“我现在不想聊。”`,
      reply:
        "可以，我尊重你现在不想聊。为了不让这件事一直悬着，你愿意告诉我一个能继续谈的具体时间吗？",
      tactic: "暂停但不放弃"
    },
    {
      prompt: `${recipient}只回复：“哦。”`,
      reply:
        "我感觉你可能有不同想法。为了避免我猜错，你能告诉我你是需要时间，还是更希望我换一种方式说吗？",
      tactic: "把模糊回应变成信息"
    },
    {
      prompt: `${recipient}反问：“那你想让我怎么做？”`,
      reply: `关于“${sentence(goal)}”，我期待的不是你立刻给出完美方案，而是我们先确认一个能执行的小步骤。比如你可以先说你能做到什么。`,
      tactic: "把抽象的期待落成行动"
    }
  ];
}

export function buildDemoAnalysis(payload, options = {}) {
  const relationship = String(payload.relationship || "other");
  const recipient = cleanText(payload.counterpart, "对方", 40) || RELATION_LABELS[relationship] || "对方";
  const goal = cleanText(payload.goal, "把这件事说清楚", 300);
  const draft = cleanText(payload.draft, "", 1200);
  const tone = String(payload.tone || "warm");
  const background = cleanText(payload.background, "", 500);
  const rawSignals = findSignals(draft);
  const signals = uniqueTopSignals(rawSignals);
  const scores = buildScores(draft, goal, tone, rawSignals);
  const strategies = buildStrategies({ recipient, goal, background, relationship });

  return {
    meta: {
      mode: options.mode || "demo",
      provider: options.provider || "本地预演引擎",
      notice:
        options.notice ||
        "这是演示模式的结构化预演结果。真实对话仍取决于语境，请把它当作表达参考。",
      generatedAt: new Date().toISOString()
    },
    title: `和${recipient}谈“${sentence(goal).slice(0, 22)}”`,
    summary: chooseSummary(signals, goal, scores),
    readiness: scores,
    signals,
    heardAs: buildHeardAs(draft, recipient, rawSignals),
    strategies,
    recommendedStrategyId: "clear",
    followUps: buildFollowUps(recipient, goal),
    coachTips: [
      "发送前问自己：我希望对方在这条消息后做出什么具体回应？",
      "如果对话开始升温，可以先确认事实，不必马上说服对方。",
      "预演用于减少误解，不用于预测或操纵真实的人。"
    ]
  };
}

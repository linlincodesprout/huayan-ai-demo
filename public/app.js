const examples = {
  work: {
    relationship: "coworker",
    counterpart: "王经理",
    goal: "希望把演示文稿交付时间延到周五下午",
    draft:
      "我这边真的做不完了，需求一直改，时间又这么紧。你当初说不会再加东西的，现在这样我没办法保证质量。",
    background:
      "演示初稿原定周四交付，周二又新增了三个业务模块。我是主要制作人，目前还有两页没有完成。",
    tone: "warm"
  },
  roommate: {
    relationship: "friend",
    counterpart: "室友阿澜",
    goal: "希望晚上十二点后戴耳机",
    draft:
      "你每天晚上都那么吵，我真的受不了了。能不能有点公德心？大家第二天都要上班，不是只有你一个人想干嘛就干嘛。",
    background: "我已经连续几天没有睡好，明天还有重要汇报。对方可能没有意识到声音会传到我房间。",
    tone: "direct"
  },
  friend: {
    relationship: "friend",
    counterpart: "老同学",
    goal: "拒绝借钱，但希望保留这段友谊",
    draft:
      "不是我不想帮你，但我也没有钱啊。你找别人吧，这种事我真的没办法。",
    background:
      "对方临时开口借一笔较大的钱，我不想借，也不希望用模糊理由让对方继续抱有期待。",
    tone: "boundary"
  }
};

const state = {
  payload: null,
  result: null,
  selectedStrategyId: null,
  lastFocus: null,
  healthMode: "demo"
};

const relationshipLabels = {
  coworker: "同事",
  family: "家人",
  partner: "伴侣",
  friend: "朋友",
  client: "客户",
  other: "对方"
};

const elements = {
  landingView: document.querySelector("#landingView"),
  loadingView: document.querySelector("#loadingView"),
  resultsView: document.querySelector("#resultsView"),
  previewStrip: document.querySelector(".preview-strip"),
  briefForm: document.querySelector("#briefForm"),
  submitButton: document.querySelector("#submitButton"),
  relationshipChips: [...document.querySelectorAll(".relationship-chip")],
  counterpartInput: document.querySelector("#counterpartInput"),
  goalInput: document.querySelector("#goalInput"),
  draftInput: document.querySelector("#draftInput"),
  backgroundInput: document.querySelector("#backgroundInput"),
  draftCounter: document.querySelector("#draftCounter"),
  messageField: document.querySelector(".message-field"),
  modePill: document.querySelector("#modePill"),
  guideButton: document.querySelector("#guideButton"),
  guideDialog: document.querySelector("#guideDialog"),
  guideCloseButton: document.querySelector("#guideCloseButton"),
  backButton: document.querySelector("#backButton"),
  newRoundButton: document.querySelector("#newRoundButton"),
  restartButton: document.querySelector("#restartButton"),
  loadingTitle: document.querySelector("#loadingTitle"),
  loadingDetail: document.querySelector("#loadingDetail"),
  loadingBar: document.querySelector("#loadingBar"),
  toast: document.querySelector("#toast")
};

function escapeHtml(value) {
  return String(value ?? "")
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#039;");
}

function delay(milliseconds) {
  return new Promise((resolve) => setTimeout(resolve, milliseconds));
}

function getRelationship() {
  return (
    elements.relationshipChips.find((chip) => chip.classList.contains("is-active"))?.dataset
      .relationship || "other"
  );
}

function getTone() {
  return document.querySelector('input[name="tone"]:checked')?.value || "warm";
}

function setPayload(payload) {
  elements.counterpartInput.value = payload.counterpart || "";
  elements.goalInput.value = payload.goal || "";
  elements.draftInput.value = payload.draft || "";
  elements.backgroundInput.value = payload.background || "";
  elements.relationshipChips.forEach((chip) => {
    chip.classList.toggle("is-active", chip.dataset.relationship === payload.relationship);
  });
  const tone = document.querySelector(`input[name="tone"][value="${payload.tone || "warm"}"]`);
  if (tone) tone.checked = true;
  updateDraftCounter();
}

function readForm() {
  return {
    relationship: getRelationship(),
    counterpart: elements.counterpartInput.value.trim(),
    goal: elements.goalInput.value.trim(),
    draft: elements.draftInput.value.trim(),
    background: elements.backgroundInput.value.trim(),
    tone: getTone()
  };
}

function updateDraftCounter() {
  elements.draftCounter.textContent = `${elements.draftInput.value.length} / 1200`;
  elements.messageField.classList.remove("is-invalid");
}

function showToast(message) {
  elements.toast.textContent = message;
  elements.toast.classList.add("is-visible");
  clearTimeout(showToast.timeout);
  showToast.timeout = setTimeout(() => elements.toast.classList.remove("is-visible"), 2200);
}

function showOnly(viewName) {
  const showLanding = viewName === "landing";
  elements.landingView.hidden = !showLanding;
  elements.previewStrip.hidden = !showLanding;
  elements.loadingView.hidden = viewName !== "loading";
  elements.resultsView.hidden = viewName !== "results";
  document.querySelector(".site-footer").hidden = viewName === "loading";
}

function scrollToTop() {
  window.scrollTo({ top: 0, behavior: "smooth" });
}

function setLoadingStep(index, steps) {
  const step = steps[Math.min(index, steps.length - 1)];
  elements.loadingTitle.textContent = step.title;
  elements.loadingDetail.textContent = step.detail;
  elements.loadingBar.style.width = `${Math.min(88, 10 + index * 24)}%`;
}

async function submitBrief(event) {
  event.preventDefault();
  const payload = readForm();

  if (!payload.goal) {
    elements.goalInput.focus();
    showToast("先写下这次对话最想达成什么");
    return;
  }
  if (!payload.draft) {
    elements.messageField.classList.add("is-invalid");
    elements.draftInput.focus();
    showToast("把还没发送的消息写进草稿");
    return;
  }

  state.payload = payload;
  state.lastFocus = document.activeElement;
  elements.submitButton.disabled = true;
  showOnly("loading");
  scrollToTop();

  const steps = [
    { title: "先听见字面意思", detail: "识别消息中的确定事实、隐含请求和情绪温度。" },
    { title: "模拟可能的偏差", detail: "寻找最容易触发防御的措辞，而不是判断谁对谁错。" },
    { title: "试走三条表达岔路", detail: "分别校准清晰度、关系温度和你的真实边界。" },
    { title: "整理第一轮回应", detail: "为几种常见回复准备可说出口的下一句话。" }
  ];
  let stepIndex = 0;
  setLoadingStep(0, steps);
  const stepTimer = setInterval(() => {
    stepIndex += 1;
    setLoadingStep(stepIndex, steps);
  }, 480);

  try {
    const [response] = await Promise.all([
      fetch("/api/analyze", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload)
      }),
      delay(1900)
    ]);
    clearInterval(stepTimer);
    if (!response.ok) {
      const body = await response.json().catch(() => ({}));
      throw new Error(body.error || "预演没有完成");
    }

    state.result = await response.json();
    const strategyIds = new Set((state.result.strategies || []).map((strategy) => strategy.id));
    state.selectedStrategyId = strategyIds.has(state.result.recommendedStrategyId)
      ? state.result.recommendedStrategyId
      : state.result.strategies?.[0]?.id || "clear";
    elements.loadingBar.style.width = "100%";
    await delay(260);
    renderResults();
    showOnly("results");
    scrollToTop();
  } catch (error) {
    clearInterval(stepTimer);
    showOnly("landing");
    showToast(error.message || "暂时无法完成预演，请稍后再试");
  } finally {
    elements.submitButton.disabled = false;
  }
}

function metricMarkup(label, score) {
  return `
    <div class="metric" style="--score:${Number(score) || 0}">
      <div class="metric-head"><span>${escapeHtml(label)}</span><strong>${Number(score) || 0}</strong></div>
      <div class="metric-track"><span></span></div>
    </div>
  `;
}

function heardCardMarkup(item, index) {
  return `
    <article class="heard-card">
      <div class="heard-layer">
        <span>${escapeHtml(item.layer)}</span>
        <i aria-hidden="true"></i>
      </div>
      <div class="heard-content">
        <h3>${String(index + 1).padStart(2, "0")} · ${escapeHtml(item.title)}</h3>
        <p>${escapeHtml(item.text)}</p>
        ${item.note ? `<small>${escapeHtml(item.note)}</small>` : ""}
      </div>
    </article>
  `;
}

function signalMarkup(item, index) {
  const level = ["high", "medium", "low"].includes(item.level) ? item.level : "medium";
  return `
    <article class="signal-card level-${level}">
      <span class="signal-index">${String(index + 1).padStart(2, "0")}</span>
      <div class="signal-main">
        <h3>${escapeHtml(item.label)}</h3>
        <p>${escapeHtml(item.detail)}</p>
      </div>
      <q class="signal-quote">${escapeHtml(item.quote)}</q>
    </article>
  `;
}

function strategyTabsMarkup(strategies) {
  return strategies
    .map(
      (strategy) => `
        <button
          class="strategy-tab ${strategy.id === state.selectedStrategyId ? "is-active" : ""}"
          type="button"
          role="tab"
          aria-selected="${strategy.id === state.selectedStrategyId}"
          data-strategy="${escapeHtml(strategy.id)}"
        >
          <small>${escapeHtml(strategy.badge)}</small>
          <strong>${escapeHtml(strategy.name)}</strong>
        </button>
      `
    )
    .join("");
}

function strategyPanelMarkup(strategy) {
  const why = (strategy.why || []).map((item) => `<li>${escapeHtml(item)}</li>`).join("");
  return `
    <div class="strategy-panel">
      <div class="strategy-panel-head">
        <div>
          <h3>${escapeHtml(strategy.name)}</h3>
          <p>${escapeHtml(strategy.tagline)}</p>
        </div>
        <div class="mini-scores" aria-label="策略评分">
          <span class="mini-score">清晰 <strong>${strategy.scores.clarity}</strong></span>
          <span class="mini-score">温度 <strong>${strategy.scores.warmth}</strong></span>
          <span class="mini-score">边界 <strong>${strategy.scores.boundary}</strong></span>
        </div>
      </div>

      <div class="message-draft">
        <span>可以直接修改后发送</span>
        <p id="strategyMessageText">${escapeHtml(strategy.text)}</p>
      </div>
      <div class="draft-actions">
        <p>这是一份表达草稿，不是对对方反应的保证</p>
        <button class="copy-button" type="button" data-copy-strategy="${escapeHtml(strategy.id)}">
          <svg viewBox="0 0 16 16" fill="none" aria-hidden="true">
            <rect x="5" y="3" width="8" height="9" rx="1.3" stroke="currentColor"/>
            <path d="M10.5 12.5V13H3.5C2.94772 13 2.5 12.5523 2.5 12V5.5H3" stroke="currentColor"/>
          </svg>
          复制这段
        </button>
      </div>

      <div class="strategy-details">
        <div>
          <span class="field-label">为什么这样改</span>
          <ol class="why-list">${why}</ol>
        </div>
        <div>
          <div class="prediction-card">
            <span>对方可能的第一反应</span>
            <p>${escapeHtml(strategy.predictedReply)}</p>
          </div>
          <p class="best-for"><strong>更适合：</strong>${escapeHtml(strategy.bestFor)}</p>
        </div>
      </div>
    </div>
  `;
}

function followUpMarkup(item, index) {
  return `
    <details class="followup-card" ${index === 0 ? "open" : ""}>
      <summary>
        <span class="reply-prompt">${escapeHtml(item.prompt)}</span>
        <span class="summary-foot">${escapeHtml(item.tactic)}</span>
      </summary>
      <div class="followup-reply">
        <p>你可以说：${escapeHtml(item.reply)}</p>
      </div>
    </details>
  `;
}

function renderStrategy() {
  const strategies = state.result.strategies || [];
  const active =
    strategies.find((strategy) => strategy.id === state.selectedStrategyId) || strategies[0];
  document.querySelector("#strategyTabs").innerHTML = strategyTabsMarkup(strategies);
  document.querySelector("#strategyPanel").innerHTML = strategyPanelMarkup(active);
}

function renderResults() {
  const result = state.result;
  const payload = state.payload;
  const relationshipLabel = relationshipLabels[payload.relationship] || "对方";

  document.title = `${result.title} · 话前`;
  document.querySelector("#resultTitle").textContent = result.title;
  document.querySelector("#briefRelation").textContent = relationshipLabel;
  document.querySelector("#briefGoal").textContent = payload.goal;
  document.querySelector("#briefDraft").textContent = payload.draft;
  document.querySelector("#readinessLevel").textContent = result.readiness.level;
  document.querySelector("#readinessSummary").textContent = result.summary;
  document.querySelector("#readinessScore").textContent = result.readiness.readiness;
  document.querySelector("#resultDate").textContent = new Intl.DateTimeFormat("zh-CN", {
    month: "long",
    day: "numeric",
    hour: "2-digit",
    minute: "2-digit"
  }).format(new Date());
  document.querySelector("#resultMode").textContent =
    result.meta?.mode === "model" ? "AI 深度预演" : "本地智能预演";
  document.querySelector("#noticeText").textContent = result.meta?.notice || "";

  const progress = (Number(result.readiness.readiness) / 100) * 345.58;
  requestAnimationFrame(() => {
    document.querySelector("#scoreCircle").style.strokeDashoffset = String(345.58 - progress);
  });

  document.querySelector("#scoreMetrics").innerHTML = [
    metricMarkup("清晰度", result.readiness.clarity),
    metricMarkup("关系温度", result.readiness.warmth),
    metricMarkup("边界感", result.readiness.boundary)
  ].join("");

  document.querySelector("#heardCards").innerHTML = result.heardAs
    .map(heardCardMarkup)
    .join("");
  document.querySelector("#signalList").innerHTML = result.signals.map(signalMarkup).join("");
  document.querySelector("#followupList").innerHTML = result.followUps
    .map(followUpMarkup)
    .join("");
  document.querySelector("#coachTips").innerHTML = result.coachTips
    .map((tip) => `<li>${escapeHtml(tip)}</li>`)
    .join("");
  renderStrategy();
  bindResultEvents();
}

function bindResultEvents() {
  document.querySelector("#strategyTabs").onclick = (event) => {
    const button = event.target.closest("[data-strategy]");
    if (!button) return;
    state.selectedStrategyId = button.dataset.strategy;
    renderStrategy();
    bindResultEvents();
  };

  document.querySelector("[data-copy-strategy]")?.addEventListener("click", async () => {
    const strategy = state.result.strategies.find(
      (item) => item.id === state.selectedStrategyId
    );
    if (!strategy) return;
    try {
      await copyText(strategy.text);
      showToast("定稿已复制，可以先停一下再发送");
    } catch {
      showToast("复制失败，请手动选择消息文本");
    }
  });
}

async function copyText(text) {
  if (navigator.clipboard?.writeText) {
    await navigator.clipboard.writeText(text);
    return;
  }
  const textarea = document.createElement("textarea");
  textarea.value = text;
  textarea.style.position = "fixed";
  textarea.style.opacity = "0";
  document.body.appendChild(textarea);
  textarea.select();
  const successful = document.execCommand("copy");
  textarea.remove();
  if (!successful) throw new Error("Copy failed");
}

function resetToLanding() {
  state.result = null;
  document.title = "话前 · AI 沟通预演器";
  showOnly("landing");
  scrollToTop();
  setTimeout(() => elements.draftInput.focus({ preventScroll: true }), 350);
}

async function checkHealth() {
  try {
    const response = await fetch("/api/health");
    const data = await response.json();
    state.healthMode = data.mode;
    elements.modePill.classList.add("is-ready");
    elements.modePill.querySelector("span").textContent =
      data.mode === "model" ? "AI 模型已就绪" : "本地演示模式";
  } catch {
    elements.modePill.querySelector("span").textContent = "预演引擎未连接";
  }
}

function bindGlobalEvents() {
  elements.briefForm.addEventListener("submit", submitBrief);
  elements.draftInput.addEventListener("input", updateDraftCounter);
  elements.relationshipChips.forEach((chip) => {
    chip.addEventListener("click", () => {
      elements.relationshipChips.forEach((item) => item.classList.remove("is-active"));
      chip.classList.add("is-active");
    });
  });

  document.querySelectorAll("[data-example]").forEach((button) => {
    button.addEventListener("click", () => {
      const example = examples[button.dataset.example];
      if (!example) return;
      setPayload(example);
      button.animate(
        [
          { transform: "scale(1)" },
          { transform: "scale(0.94)" },
          { transform: "scale(1)" }
        ],
        { duration: 220, easing: "ease-out" }
      );
      showToast("示例已填入，可以直接开始预演");
    });
  });

  elements.backButton.addEventListener("click", resetToLanding);
  elements.newRoundButton.addEventListener("click", resetToLanding);
  elements.restartButton.addEventListener("click", resetToLanding);

  elements.guideButton.addEventListener("click", () => {
    if (typeof elements.guideDialog.showModal === "function") {
      elements.guideDialog.showModal();
    } else {
      showToast("写下草稿，查看风险，比较策略，准备回应");
    }
  });
  elements.guideCloseButton.addEventListener("click", () => elements.guideDialog.close());
  elements.guideDialog.addEventListener("click", (event) => {
    if (event.target === elements.guideDialog) elements.guideDialog.close();
  });
}

updateDraftCounter();
bindGlobalEvents();
checkHealth();

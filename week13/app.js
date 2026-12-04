const lessons = {
  and: {
    kicker: "UNIT 01 · 命題邏輯",
    title: "且的交換律",
    intro: "學會拆解合取證據，再把證明的兩個部分交換順序。這是認識 Lean 結構化證明的好起點。",
    tag: "邏輯",
    explanation: "「P 且 Q」代表 P 和 Q 都成立，因此要證明它，可以分別拿出 P 的證明與 Q 的證明。交換順序後，兩份證據仍然都在。",
    goal: "P ∧ Q ↔ Q ∧ P",
    code: `import Mathlib

theorem and_commute (P Q : Prop) : P ∧ Q ↔ Q ∧ P := by
  constructor
  · intro h
    exact ⟨h.2, h.1⟩
  · intro h
    exact ⟨h.2, h.1⟩`,
    hint: "↔ 要證明兩個方向：先用 constructor 分別證明。假設 h : P ∧ Q 時，h.1 是 P，h.2 是 Q。",
    question: "已知 h : P ∧ Q，要建立 Q ∧ P，哪個答案正確？",
    options: [
      { text: "exact ⟨h.2, h.1⟩", correct: true },
      { text: "exact ⟨h.1, h.2⟩", correct: false },
      { text: "exact h.1", correct: false }
    ]
  },
  or: {
    kicker: "UNIT 02 · 命題邏輯",
    title: "或的交換律",
    intro: "用 cases 拆開「P 或 Q」的兩種可能，再分別建構交換後的結果。",
    tag: "邏輯",
    explanation: "「P 或 Q」只需要其中一邊成立。Lean 用 Or.inl 與 Or.inr 表示左、右分支；cases 會要求你各自處理這兩種情況。",
    goal: "P ∨ Q ↔ Q ∨ P",
    code: `import Mathlib

theorem or_commute (P Q : Prop) : P ∨ Q ↔ Q ∨ P := by
  constructor
  · intro h
    cases h with
    | inl hp => exact Or.inr hp
    | inr hq => exact Or.inl hq
  · intro h
    cases h with
    | inl hq => exact Or.inr hq
    | inr hp => exact Or.inl hp`,
    hint: "先想 h 是從左邊來（inl）還是右邊來（inr）。交換之後，原本左邊的證據要放到新的右邊。",
    question: "在證明 P ∨ Q → Q ∨ P 時，若 h 是 Or.inl hp，應回傳什麼？",
    options: [
      { text: "exact Or.inr hp", correct: true },
      { text: "exact Or.inl hp", correct: false },
      { text: "exact Or.inr h", correct: false }
    ]
  },
  contra: {
    kicker: "UNIT 03 · 命題邏輯",
    title: "逆否命題",
    intro: "把「P 推出 Q」改寫為「非 Q 推出非 P」，練習將反證思路寫成 Lean 證明。",
    tag: "邏輯",
    explanation: "若已知 P → Q，假設 ¬Q 且 P，就能由 Q 推出矛盾。反方向則用經典邏輯的 by_contra：假設 Q 不成立，套用逆否命題得到矛盾。",
    goal: "(P → Q) ↔ (¬ Q → ¬ P)",
    code: `import Mathlib

theorem imp_iff_not (P Q : Prop) :
    (P → Q) ↔ (¬ Q → ¬ P) := by
  classical
  constructor
  · intro hpq hnq hp
    exact hnq (hpq hp)
  · intro hcontr hp
    by_contra hnq
    exact hcontr hnq hp`,
    hint: "正向：把 hp 放進 hpq 得到 Q，再交給 hnq。反向：假設 ¬Q，利用 hcontr 得到 ¬P，這會和 hp 矛盾。",
    question: "已知 hpq : P → Q、hnq : ¬Q、hp : P，怎麼得到 False？",
    options: [
      { text: "exact hnq (hpq hp)", correct: true },
      { text: "exact hpq hnq", correct: false },
      { text: "exact hp (hpq hp)", correct: false }
    ]
  },
  induction: {
    kicker: "UNIT 04 · 自然數",
    title: "自然數歸納法",
    intro: "對自然數證明命題時，先證明 0 的情況，再證明 n 成立會使 n + 1 也成立。",
    tag: "歸納法",
    explanation: "induction n 會產生基礎情況 zero，以及歸納步驟 succ n。歸納步驟中的 ih（induction hypothesis）就是「0 + n = n」的已知證明。",
    goal: "∀ n : Nat, 0 + n = n",
    code: `import Mathlib

theorem zero_add_by_induction (n : Nat) :
    0 + n = n := by
  induction n with
  | zero => rfl
  | succ n ih =>
    simpa [Nat.add_succ] using congrArg Nat.succ ih`,
    hint: "歸納步驟先對 ih 的等式兩邊套上 Nat.succ（使用 congrArg），再用 Nat.add_succ 把目標改寫成同一個等式。",
    question: "歸納步驟中的 ih 代表什麼？",
    options: [
      { text: "已知 0 + n = n 的歸納假設", correct: true },
      { text: "要求證的 0 + n = n", correct: false },
      { text: "Lean 自動猜出的任意定理", correct: false }
    ]
  }
};

const storageKey = "lean-proof-lab-progress-v1";
const lessonOrder = Object.keys(lessons);
let completed = loadProgress();
let activeLesson = "and";
let selectedOption = null;
let toastTimer;

const $ = (selector) => document.querySelector(selector);
const codeElement = $("#lesson-code");

function loadProgress() {
  try {
    const saved = JSON.parse(localStorage.getItem(storageKey) || "[]");
    return new Set(Array.isArray(saved) ? saved.filter((id) => lessonOrder.includes(id)) : []);
  } catch (error) {
    console.warn("無法讀取學習進度，會先以空進度繼續。", error);
    return new Set();
  }
}

function saveProgress() {
  try {
    localStorage.setItem(storageKey, JSON.stringify([...completed]));
  } catch (error) {
    showToast("無法儲存進度；此瀏覽器可能停用了本機儲存。");
    console.error("無法儲存學習進度。", error);
  }
}

function renderLesson(id) {
  const lesson = lessons[id];
  if (!lesson) return;
  activeLesson = id;
  selectedOption = null;
  $("#lesson-kicker").textContent = lesson.kicker;
  $("#lesson-title").textContent = lesson.title;
  $("#breadcrumb-current").textContent = lesson.title;
  $("#lesson-intro").textContent = lesson.intro;
  $("#lesson-tag").textContent = lesson.tag;
  $("#lesson-explanation").textContent = lesson.explanation;
  $("#lesson-goal").textContent = lesson.goal;
  codeElement.textContent = lesson.code;
  $("#tutor-hint").textContent = lesson.hint;
  $("#exercise-question").textContent = lesson.question;
  $("#exercise-feedback").textContent = "";
  $("#exercise-feedback").className = "exercise-feedback";
  $("#answer-options").replaceChildren(...lesson.options.map((option, index) => {
    const button = document.createElement("button");
    button.type = "button";
    button.className = "answer-option";
    button.dataset.option = String(index);
    button.setAttribute("aria-pressed", "false");
    const code = document.createElement("code");
    code.textContent = option.text;
    button.append(code);
    button.addEventListener("click", () => selectOption(index));
    return button;
  }));
  $("#complete-lesson").classList.toggle("done", completed.has(id));
  $("#complete-lesson").innerHTML = completed.has(id)
    ? '已完成本單元 <span aria-hidden="true">✓</span>'
    : '完成本單元 <span aria-hidden="true">✓</span>';
  document.querySelectorAll(".lesson-link").forEach((button) => {
    const active = button.dataset.lesson === id;
    button.classList.toggle("active", active);
    button.classList.toggle("completed", completed.has(button.dataset.lesson));
    if (active) button.setAttribute("aria-current", "page");
    else button.removeAttribute("aria-current");
  });
  updateProgress();
}

function updateProgress() {
  $("#progress-count").textContent = `${completed.size} / ${lessonOrder.length}`;
  $("#progress-fill").style.width = `${(completed.size / lessonOrder.length) * 100}%`;
}

function selectOption(index) {
  selectedOption = index;
  document.querySelectorAll(".answer-option").forEach((button) => {
    const selected = Number(button.dataset.option) === index;
    button.classList.toggle("selected", selected);
    button.setAttribute("aria-pressed", String(selected));
  });
  $("#exercise-feedback").textContent = "";
  $("#exercise-feedback").className = "exercise-feedback";
}

function checkAnswer() {
  const feedback = $("#exercise-feedback");
  if (selectedOption === null) {
    feedback.textContent = "先選一個答案，再來檢查。";
    feedback.classList.add("error");
    return;
  }
  const correct = lessons[activeLesson].options[selectedOption].correct;
  feedback.textContent = correct
    ? "答對了！你抓到這個證明的關鍵。"
    : "還差一點，再看一下每個假設提供了什麼資訊。";
  feedback.classList.toggle("error", !correct);
  document.querySelectorAll(".answer-option").forEach((button) => {
    const index = Number(button.dataset.option);
    button.classList.toggle("correct", correct && index === selectedOption);
    button.classList.toggle("incorrect", !correct && index === selectedOption);
  });
}

function toggleComplete() {
  if (completed.has(activeLesson)) completed.delete(activeLesson);
  else completed.add(activeLesson);
  saveProgress();
  renderLesson(activeLesson);
  showToast(completed.has(activeLesson) ? "進度已儲存，做得好！" : "已更新單元進度。");
}

function showToast(message) {
  const toast = $("#toast");
  toast.textContent = message;
  toast.classList.add("visible");
  window.clearTimeout(toastTimer);
  toastTimer = window.setTimeout(() => toast.classList.remove("visible"), 2300);
}

async function copyText(text, successMessage) {
  try {
    if (navigator.clipboard && window.isSecureContext) {
      await navigator.clipboard.writeText(text);
    } else {
      const textarea = document.createElement("textarea");
      textarea.value = text;
      textarea.setAttribute("readonly", "");
      textarea.style.position = "fixed";
      textarea.style.opacity = "0";
      document.body.append(textarea);
      textarea.select();
      const copied = document.execCommand("copy");
      textarea.remove();
      if (!copied) throw new Error("瀏覽器拒絕複製剪貼簿內容。");
    }
    showToast(successMessage);
  } catch (error) {
    console.error("複製到剪貼簿失敗。", error);
    showToast("複製失敗，請改用 HTTPS 或 localhost 開啟。");
  }
}

document.querySelectorAll(".lesson-link").forEach((button) => {
  button.addEventListener("click", () => renderLesson(button.dataset.lesson));
});
$("#check-answer").addEventListener("click", checkAnswer);
$("#show-hint").addEventListener("click", () => showToast(lessons[activeLesson].hint));
$("#complete-lesson").addEventListener("click", toggleComplete);
$("#next-lesson").addEventListener("click", () => {
  const nextIndex = (lessonOrder.indexOf(activeLesson) + 1) % lessonOrder.length;
  renderLesson(lessonOrder[nextIndex]);
  window.scrollTo({ top: 0, behavior: "smooth" });
});
$("#copy-code").addEventListener("click", () => copyText(lessons[activeLesson].code, "Lean 程式碼已複製。"));
$("#copy-prompt").addEventListener("click", () => {
  const lesson = lessons[activeLesson];
  const prompt = `我正在學習 Lean 4 與 Mathlib 的「${lesson.title}」。請用繁體中文當我的蘇格拉底式助教，根據以下教材先給一個小提示，不要直接給完整答案；一次只問我一個問題，等我回答後再逐步引導。\n\n概念：${lesson.explanation}\n目標：${lesson.goal}\n教材證明：\n${lesson.code}`;
  copyText(prompt, "AI 提問脈絡已複製，貼到你使用的 AI 助手即可。");
});

renderLesson(activeLesson);

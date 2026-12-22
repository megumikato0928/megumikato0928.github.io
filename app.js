(function () {
  "use strict";

  const bank = window.QUESTION_BANK;
  const FAVORITES_KEY = "military-theory-quiz:favorites:v1";
  const PAGE_SIZE = 10;
  const TYPES = ["全部", "判断题", "单选题", "多选题"];
  const TYPE_CLASS = { 判断题: "judge", 单选题: "single", 多选题: "multi" };
  const ID_QUERY_RE = /^#\s*\d+$/;
  const PAGE_QUERY_RE = /^(?:页|page|p)\s*[:：]?\s*\d+$/i;

  const els = {
    topbar: document.getElementById("top"),
    brandHome: document.getElementById("brandHome"),
    searchBox: document.getElementById("searchBox"),
    searchInput: document.getElementById("searchInput"),
    clearSearch: document.getElementById("clearSearch"),
    randomBtn: document.getElementById("randomBtn"),
    answersToggle: document.getElementById("answersToggle"),
    typeTabs: document.getElementById("typeTabs"),
    favoriteFilter: document.getElementById("favoriteFilter"),
    favCount: document.getElementById("favCount"),
    sortSelect: document.getElementById("sortSelect"),
    resultBar: document.getElementById("resultBar"),
    resultSummary: document.getElementById("resultSummary"),
    clearFilters: document.getElementById("clearFilters"),
    results: document.getElementById("results"),
    pagination: document.getElementById("pagination"),
    randomDialog: document.getElementById("randomDialog"),
    randomContent: document.getElementById("randomContent"),
    randomAgain: document.getElementById("randomAgain"),
    randomReveal: document.getElementById("randomReveal"),
    toast: document.getElementById("toast")
  };

  if (!bank || !Array.isArray(bank.questions)) {
    els.results.innerHTML =
      '<div class="empty-state"><h2>题库数据未能加载</h2><p>请刷新页面重试。</p></div>';
    return;
  }

  const questions = bank.questions;
  const byId = new Map(questions.map((q) => [q.id, q]));

  const state = {
    query: "",
    type: "全部",
    favoritesOnly: false,
    sort: "id-asc",
    page: 1,
    favorites: loadFavorites(),
    revealed: new Set()
  };

  let filtered = [];
  let randomCurrent = null;
  let randomRevealed = false;
  let composing = false;
  let toastTimer = null;

  const ICONS = {
    star: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linejoin="round" aria-hidden="true"><path d="m12 3 2.8 5.7 6.2.9-4.5 4.4 1.1 6.2-5.6-3-5.6 3 1.1-6.2L3 9.6l6.2-.9L12 3Z"></path></svg>',
    copy: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="9" y="9" width="11" height="12" rx="2"></rect><path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1"></path></svg>',
    chevron: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="m6 9 6 6 6-6"></path></svg>'
  };

  function escapeHtml(value) {
    return String(value)
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;")
      .replace(/'/g, "&#39;");
  }

  function escapeRegExp(value) {
    return value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  }

  function normalize(value) {
    return String(value).toLowerCase();
  }

  function padId(id) {
    return String(id).padStart(3, "0");
  }

  function loadFavorites() {
    try {
      const stored = JSON.parse(localStorage.getItem(FAVORITES_KEY) || "[]");
      if (!Array.isArray(stored)) return new Set();
      return new Set(
        stored.filter((id) => Number.isInteger(id) && byId.has(id))
      );
    } catch (error) {
      return new Set();
    }
  }

  function saveFavorites() {
    try {
      localStorage.setItem(FAVORITES_KEY, JSON.stringify(Array.from(state.favorites)));
    } catch (error) {
      /* Storage can be unavailable in private mode; favorites still work in memory. */
    }
  }

  function getHighlightTerms(query) {
    const trimmed = query.trim();
    if (!trimmed || ID_QUERY_RE.test(trimmed) || PAGE_QUERY_RE.test(trimmed)) {
      return [];
    }
    return trimmed
      .split(/\s+/)
      .map((term) => term.toLowerCase())
      .filter((term) => term && !/^#\d+$/.test(term) && !PAGE_QUERY_RE.test(term));
  }

  function highlight(text, terms) {
    if (!terms.length) return escapeHtml(text);
    const pattern = terms
      .slice()
      .sort((a, b) => b.length - a.length)
      .map(escapeRegExp)
      .join("|");
    if (!pattern) return escapeHtml(text);
    const regex = new RegExp("(" + pattern + ")", "gi");
    return String(text)
      .split(regex)
      .map((part, index) => (index % 2 === 1 ? "<mark>" + escapeHtml(part) + "</mark>" : escapeHtml(part)))
      .join("");
  }

  function matchesQuery(q, rawQuery) {
    const query = rawQuery.trim();
    if (!query) return true;

    if (ID_QUERY_RE.test(query)) {
      return q.id === Number(query.replace(/\D/g, ""));
    }
    if (PAGE_QUERY_RE.test(query)) {
      return q.pdfPage === Number(query.replace(/\D/g, ""));
    }

    const tokens = normalize(query).split(/\s+/).filter(Boolean);
    const haystack = normalize(q.prompt + " " + q.options.join(" "));

    return tokens.every((token) => {
      if (/^#\d+$/.test(token)) {
        return q.id === Number(token.slice(1));
      }
      if (/^\d+$/.test(token) && Number(token) === q.id) {
        return true;
      }
      return haystack.includes(token);
    });
  }

  function computeFiltered() {
    const result = questions.filter((q) => {
      if (state.type !== "全部" && q.type !== state.type) return false;
      if (state.favoritesOnly && !state.favorites.has(q.id)) return false;
      return matchesQuery(q, state.query);
    });

    if (state.sort === "id-desc") {
      result.sort((a, b) => b.id - a.id);
    } else if (state.sort === "page") {
      result.sort((a, b) => a.pdfPage - b.pdfPage || a.id - b.id);
    } else {
      result.sort((a, b) => a.id - b.id);
    }
    return result;
  }

  function answerDetailHtml(q) {
    if (q.type === "判断题") {
      return '<span class="answer-detail">该说法' + (q.answer === "对" ? "正确" : "错误") + "</span>";
    }
    return q.answer
      .split("")
      .map((letter) => {
        const index = letter.charCodeAt(0) - 65;
        return "<span>" + letter + ". " + escapeHtml(q.options[index]) + "</span>";
      })
      .join('<span class="answer-sep">；</span>');
  }

  function answerDetailText(q) {
    if (q.type === "判断题") {
      return "该说法" + (q.answer === "对" ? "正确" : "错误");
    }
    return q.answer
      .split("")
      .map((letter) => {
        const index = letter.charCodeAt(0) - 65;
        return letter + ". " + q.options[index];
      })
      .join("；");
  }

  function renderOptions(q, revealed, terms) {
    if (!q.options.length) return "";
    const items = q.options
      .map((option, index) => {
        const letter = String.fromCharCode(65 + index);
        const correct = revealed && q.answer.includes(letter);
        return (
          '<div class="option' + (correct ? " is-correct" : "") + '" role="listitem">' +
            '<span class="opt-letter">' + letter + "</span>" +
            '<span class="opt-text">' + highlight(option, terms) + "</span>" +
            '<span class="opt-check" aria-hidden="true">✓</span>' +
          "</div>"
        );
      })
      .join("");
    return '<div class="options" role="list">' + items + "</div>";
  }

  function renderAnswerPanel(q, revealed, panelId) {
    const idAttr = panelId ? ' id="' + panelId + '"' : "";
    return (
      '<div class="answer-panel"' + idAttr + (revealed ? "" : " hidden") + ">" +
        '<span class="answer-mark" aria-hidden="true">✓</span>' +
        '<div class="answer-body">' +
          '<span class="answer-label">正确答案</span>' +
          '<span class="answer-key">' + escapeHtml(q.answer) + "</span>" +
          answerDetailHtml(q) +
        "</div>" +
      "</div>"
    );
  }

  function renderCard(q, terms) {
    const revealed = state.revealed.has(q.id);
    const isFavorite = state.favorites.has(q.id);
    const favoriteLabel = isFavorite ? "取消收藏" : "收藏";
    const panelId = "answer-" + q.id;

    return (
      '<article class="question-card" data-id="' + q.id + '">' +
        '<header class="card-head">' +
          '<div class="card-meta">' +
            '<span class="qid">#' + padId(q.id) + "</span>" +
            '<span class="type-badge type-' + TYPE_CLASS[q.type] + '">' + q.type + "</span>" +
            '<span class="page-badge" title="原 PDF 第 ' + q.pdfPage + ' 页">PDF 第 ' + q.pdfPage + " 页</span>" +
          "</div>" +
          '<div class="card-tools">' +
            '<button class="icon-btn fav-btn' + (isFavorite ? " is-active" : "") + '" type="button" aria-pressed="' + isFavorite + '" aria-label="' + favoriteLabel + "第 " + q.id + ' 题" title="' + favoriteLabel + '">' +
              ICONS.star +
            "</button>" +
            '<button class="icon-btn copy-btn" type="button" aria-label="复制第 ' + q.id + ' 题及答案" title="复制题目与答案">' +
              ICONS.copy +
            "</button>" +
          "</div>" +
        "</header>" +
        '<p class="prompt">' + highlight(q.prompt, terms) + "</p>" +
        renderOptions(q, revealed, terms) +
        '<div class="answer-row">' +
          '<button class="answer-toggle" type="button" aria-expanded="' + revealed + '" aria-controls="' + panelId + '">' +
            '<span class="answer-toggle-label">' + (revealed ? "收起答案" : "查看答案") + "</span>" +
            ICONS.chevron +
          "</button>" +
          renderAnswerPanel(q, revealed, panelId) +
        "</div>" +
      "</article>"
    );
  }

  function emptyStateHtml() {
    let title = "没有找到匹配的题目";
    let description = "换一个关键词，或调整题型、收藏筛选试试。";
    let actionLabel = "清空全部筛选";

    if (state.favoritesOnly && state.favorites.size === 0) {
      title = "还没有收藏题目";
      description = "点击题目右上角的星标即可收藏，收藏会保存在本机浏览器。";
      actionLabel = "查看全部题目";
    } else if (state.favoritesOnly) {
      title = "收藏中没有匹配的题目";
      description = "可以清空搜索词或取消「只看收藏」，查看完整题库。";
      actionLabel = "清空全部筛选";
    }

    return (
      '<div class="empty-state">' +
        '<div class="empty-icon" aria-hidden="true">' +
          '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"><circle cx="11" cy="11" r="7"></circle><path d="m20 20-3.6-3.6"></path></svg>' +
        "</div>" +
        "<h2>" + title + "</h2>" +
        "<p>" + description + "</p>" +
        '<button class="btn btn-primary" type="button" data-action="clear-filters">' + actionLabel + "</button>" +
      "</div>"
    );
  }

  function renderCards() {
    if (!filtered.length) {
      els.results.innerHTML = emptyStateHtml();
      return;
    }
    const terms = getHighlightTerms(state.query);
    const start = (state.page - 1) * PAGE_SIZE;
    const pageItems = filtered.slice(start, start + PAGE_SIZE);
    els.results.innerHTML = pageItems.map((q) => renderCard(q, terms)).join("");
  }

  function pageItemsFor(current, total) {
    const pages = new Set([1, total]);
    for (let i = current - 1; i <= current + 1; i += 1) {
      if (i >= 1 && i <= total) pages.add(i);
    }
    if (current <= 3) {
      [2, 3, 4].forEach((i) => i <= total && pages.add(i));
    }
    if (current >= total - 2) {
      [total - 1, total - 2, total - 3].forEach((i) => i >= 1 && pages.add(i));
    }
    const sorted = Array.from(pages).sort((a, b) => a - b);
    const items = [];
    sorted.forEach((page, index) => {
      if (index > 0 && page - sorted[index - 1] > 1) {
        items.push({ type: "ellipsis" });
      }
      items.push({ type: "page", page });
    });
    return items;
  }

  function renderPagination() {
    const totalPages = Math.max(1, Math.ceil(filtered.length / PAGE_SIZE));
    if (filtered.length <= PAGE_SIZE) {
      els.pagination.innerHTML = "";
      return;
    }

    const items = pageItemsFor(state.page, totalPages);
    const buttons = items
      .map((item) => {
        if (item.type === "ellipsis") {
          return '<span class="page-ellipsis" aria-hidden="true">…</span>';
        }
        const active = item.page === state.page;
        return (
          '<button class="page-btn' + (active ? " is-active" : "") + '" type="button" data-page="' + item.page + '"' +
          (active ? ' aria-current="page"' : "") + ">" + item.page + "</button>"
        );
      })
      .join("");

    els.pagination.innerHTML =
      '<button class="page-btn" type="button" data-page="' + (state.page - 1) + '"' + (state.page <= 1 ? " disabled" : "") + ' aria-label="上一页">‹<span class="page-nav-label">上一页</span></button>' +
      buttons +
      '<button class="page-btn" type="button" data-page="' + (state.page + 1) + '"' + (state.page >= totalPages ? " disabled" : "") + ' aria-label="下一页"><span class="page-nav-label">下一页</span>›</button>' +
      '<p class="page-status">第 ' + state.page + " / " + totalPages + " 页 · 每页 " + PAGE_SIZE + " 题</p>";
  }

  function updateFilterUI() {
    els.typeTabs.querySelectorAll(".type-tab").forEach((button) => {
      const active = button.dataset.type === state.type;
      button.classList.toggle("is-active", active);
      button.setAttribute("aria-pressed", String(active));
    });

    els.favCount.textContent = String(state.favorites.size);
    els.favoriteFilter.classList.toggle("is-active", state.favoritesOnly);
    els.favoriteFilter.setAttribute("aria-pressed", String(state.favoritesOnly));

    const trimmedQuery = state.query.trim();
    let summary = "共 <strong>" + filtered.length + "</strong> 道题";
    if (trimmedQuery || state.type !== "全部" || state.favoritesOnly) {
      const parts = [];
      if (trimmedQuery) parts.push("“" + escapeHtml(trimmedQuery) + "”");
      if (state.type !== "全部") parts.push(state.type);
      if (state.favoritesOnly) parts.push("仅收藏");
      summary =
        "找到 <strong>" + filtered.length + "</strong> 道题" +
        '<span class="summary-filter">· ' + parts.join(" · ") + "</span>";
    }
    els.resultSummary.innerHTML = summary;

    const hasFilters =
      Boolean(state.query.trim()) || state.type !== "全部" || state.favoritesOnly;
    els.clearFilters.hidden = !hasFilters;

    const hasValue = state.query.length > 0;
    els.searchBox.classList.toggle("has-value", hasValue);
    els.clearSearch.hidden = !hasValue;
  }

  function updateAnswersToggle() {
    const count = filtered.length;
    const allRevealed =
      count > 0 && filtered.every((q) => state.revealed.has(q.id));
    els.answersToggle.classList.toggle("is-active", allRevealed);
    els.answersToggle.setAttribute("aria-pressed", String(allRevealed));
    els.answersToggle.querySelector(".btn-label").textContent = allRevealed
      ? "隐藏答案"
      : "显示答案";
    els.answersToggle.disabled = count === 0;
  }

  function syncUrl() {
    const params = new URLSearchParams();
    if (state.query.trim()) params.set("q", state.query.trim());
    if (state.type !== "全部") params.set("type", state.type);
    if (state.favoritesOnly) params.set("fav", "1");
    if (state.sort !== "id-asc") params.set("sort", state.sort);
    if (state.page > 1) params.set("page", String(state.page));
    const queryString = params.toString();
    const nextUrl =
      location.pathname + (queryString ? "?" + queryString : "") + location.hash;
    try {
      history.replaceState(null, "", nextUrl);
    } catch (error) {
      /* Ignore URL sync errors on restricted file:// contexts. */
    }
  }

  function applyFilters(options) {
    const opts = options || {};
    filtered = computeFiltered();
    if (opts.resetPage) state.page = 1;
    const totalPages = Math.max(1, Math.ceil(filtered.length / PAGE_SIZE));
    if (state.page > totalPages) state.page = totalPages;
    if (state.page < 1) state.page = 1;

    updateFilterUI();
    renderCards();
    renderPagination();
    updateAnswersToggle();
    syncUrl();
  }

  function syncCardReveal(card, q, revealed) {
    card.querySelectorAll(".option").forEach((optionEl, index) => {
      const letter = String.fromCharCode(65 + index);
      optionEl.classList.toggle("is-correct", revealed && q.answer.includes(letter));
    });
    const panel = card.querySelector(".answer-panel");
    if (panel) panel.hidden = !revealed;
    const button = card.querySelector(".answer-toggle");
    if (button) {
      button.setAttribute("aria-expanded", String(revealed));
      const label = button.querySelector(".answer-toggle-label");
      if (label) label.textContent = revealed ? "收起答案" : "查看答案";
    }
  }

  function toggleReveal(id) {
    const q = byId.get(id);
    const card = els.results.querySelector('.question-card[data-id="' + id + '"]');
    if (!q) return;
    const revealed = !state.revealed.has(id);
    if (revealed) state.revealed.add(id);
    else state.revealed.delete(id);
    if (card) syncCardReveal(card, q, revealed);
    updateAnswersToggle();
  }

  function toggleAllAnswers() {
    if (!filtered.length) return;
    const allRevealed = filtered.every((q) => state.revealed.has(q.id));
    filtered.forEach((q) => {
      if (allRevealed) state.revealed.delete(q.id);
      else state.revealed.add(q.id);
    });
    renderCards();
    updateAnswersToggle();
  }

  function toggleFavorite(id) {
    const q = byId.get(id);
    if (!q) return;
    const wasFavorite = state.favorites.has(id);
    if (wasFavorite) state.favorites.delete(id);
    else state.favorites.add(id);
    saveFavorites();

    if (state.favoritesOnly) {
      applyFilters({ resetPage: false });
    } else {
      const card = els.results.querySelector('.question-card[data-id="' + id + '"]');
      if (card) {
        const button = card.querySelector(".fav-btn");
        if (button) {
          const label = wasFavorite ? "收藏" : "取消收藏";
          button.classList.toggle("is-active", !wasFavorite);
          button.setAttribute("aria-pressed", String(!wasFavorite));
          button.setAttribute("aria-label", label + "第 " + id + " 题");
          button.title = label;
        }
      }
      updateFilterUI();
    }

    showToast(
      (wasFavorite ? "已取消收藏 #" : "已收藏 #") + padId(id)
    );
  }

  function formatQuestionText(q) {
    const lines = [
      "#" + padId(q.id) + "｜" + q.type + "｜PDF 第 " + q.pdfPage + " 页",
      q.prompt
    ];
    q.options.forEach((option, index) => {
      lines.push(String.fromCharCode(65 + index) + ". " + option);
    });
    lines.push("【答案】" + q.answer + "（" + answerDetailText(q) + "）");
    return lines.join("\n");
  }

  function fallbackCopy(text) {
    const textarea = document.createElement("textarea");
    textarea.value = text;
    textarea.setAttribute("readonly", "");
    textarea.style.position = "fixed";
    textarea.style.top = "-9999px";
    textarea.style.opacity = "0";
    document.body.appendChild(textarea);
    textarea.select();
    textarea.setSelectionRange(0, textarea.value.length);
    const succeeded = document.execCommand("copy");
    document.body.removeChild(textarea);
    if (!succeeded) throw new Error("copy failed");
  }

  async function copyQuestion(q) {
    if (!q) return;
    const text = formatQuestionText(q);
    try {
      if (navigator.clipboard && window.isSecureContext) {
        await navigator.clipboard.writeText(text);
      } else {
        fallbackCopy(text);
      }
      showToast("已复制题目与答案");
    } catch (error) {
      try {
        fallbackCopy(text);
        showToast("已复制题目与答案");
      } catch (fallbackError) {
        showToast("复制失败，请长按选择文本复制");
      }
    }
  }

  function renderRandom() {
    if (!randomCurrent) return;
    const q = randomCurrent;
    els.randomContent.innerHTML =
      '<div class="random-meta">' +
        '<span class="qid">#' + padId(q.id) + "</span>" +
        '<span class="type-badge type-' + TYPE_CLASS[q.type] + '">' + q.type + "</span>" +
        '<span class="page-badge">PDF 第 ' + q.pdfPage + " 页</span>" +
      "</div>" +
      '<p class="prompt modal-prompt">' + escapeHtml(q.prompt) + "</p>" +
      renderOptions(q, randomRevealed, []) +
      renderAnswerPanel(q, randomRevealed);
    els.randomReveal.textContent = randomRevealed ? "收起答案" : "查看答案";
  }

  function pickRandom() {
    if (!filtered.length) {
      showToast("当前筛选下没有可抽取的题目");
      return false;
    }
    let next = filtered[Math.floor(Math.random() * filtered.length)];
    if (filtered.length > 1 && randomCurrent && next.id === randomCurrent.id) {
      const index = filtered.indexOf(next);
      next = filtered[(index + 1) % filtered.length];
    }
    randomCurrent = next;
    randomRevealed = false;
    renderRandom();
    return true;
  }

  function openRandom() {
    if (!pickRandom()) return;
    if (typeof els.randomDialog.showModal === "function") {
      if (!els.randomDialog.open) els.randomDialog.showModal();
    } else {
      els.randomDialog.setAttribute("open", "");
    }
  }

  function closeRandom() {
    if (typeof els.randomDialog.close === "function") {
      if (els.randomDialog.open) els.randomDialog.close();
    } else {
      els.randomDialog.removeAttribute("open");
    }
  }

  function clearFilters() {
    state.query = "";
    state.type = "全部";
    state.favoritesOnly = false;
    state.page = 1;
    els.searchInput.value = "";
    applyFilters({ resetPage: true });
  }

  function showToast(message) {
    els.toast.textContent = message;
    els.toast.classList.add("is-show");
    window.clearTimeout(toastTimer);
    toastTimer = window.setTimeout(() => {
      els.toast.classList.remove("is-show");
    }, 1900);
  }

  function scrollToResults() {
    const reduceMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    els.resultBar.scrollIntoView({
      behavior: reduceMotion ? "auto" : "smooth",
      block: "start"
    });
  }

  function handleSearchInput() {
    state.query = els.searchInput.value;
    applyFilters({ resetPage: true });
  }

  function parseInitialState() {
    const params = new URLSearchParams(location.search);
    state.query = params.get("q") || "";
    const type = params.get("type");
    if (type && TYPES.includes(type)) state.type = type;
    state.favoritesOnly = params.get("fav") === "1";
    const sort = params.get("sort");
    if (["id-asc", "id-desc", "page"].includes(sort)) state.sort = sort;
    const page = Number.parseInt(params.get("page") || "1", 10);
    if (Number.isInteger(page) && page >= 1) state.page = page;
    els.searchInput.value = state.query;
    els.sortSelect.value = state.sort;
  }

  function bindEvents() {
    els.brandHome.addEventListener("click", (event) => {
      event.preventDefault();
      const reduceMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
      window.scrollTo({ top: 0, behavior: reduceMotion ? "auto" : "smooth" });
    });

    els.searchInput.addEventListener("compositionstart", () => {
      composing = true;
    });
    els.searchInput.addEventListener("compositionend", () => {
      composing = false;
      handleSearchInput();
    });
    els.searchInput.addEventListener("input", () => {
      if (!composing) handleSearchInput();
    });
    els.searchInput.addEventListener("keydown", (event) => {
      if (event.key === "Escape" && els.searchInput.value) {
        event.preventDefault();
        els.searchInput.value = "";
        handleSearchInput();
      }
    });

    els.clearSearch.addEventListener("click", () => {
      els.searchInput.value = "";
      handleSearchInput();
      els.searchInput.focus();
    });

    document.querySelectorAll(".quick-chip").forEach((button) => {
      button.addEventListener("click", () => {
        els.searchInput.value = button.dataset.query || "";
        handleSearchInput();
        scrollToResults();
      });
    });

    els.typeTabs.addEventListener("click", (event) => {
      const button = event.target.closest(".type-tab");
      if (!button) return;
      const type = button.dataset.type;
      if (!type || type === state.type) return;
      state.type = type;
      applyFilters({ resetPage: true });
      scrollToResults();
    });

    els.favoriteFilter.addEventListener("click", () => {
      state.favoritesOnly = !state.favoritesOnly;
      applyFilters({ resetPage: true });
    });

    els.sortSelect.addEventListener("change", () => {
      state.sort = els.sortSelect.value;
      applyFilters({ resetPage: true });
    });

    els.clearFilters.addEventListener("click", clearFilters);

    els.answersToggle.addEventListener("click", toggleAllAnswers);

    els.randomBtn.addEventListener("click", openRandom);

    els.results.addEventListener("click", (event) => {
      const clearButton = event.target.closest('[data-action="clear-filters"]');
      if (clearButton) {
        clearFilters();
        return;
      }
      const card = event.target.closest(".question-card");
      if (!card) return;
      const id = Number(card.dataset.id);
      if (event.target.closest(".fav-btn")) {
        toggleFavorite(id);
      } else if (event.target.closest(".copy-btn")) {
        copyQuestion(byId.get(id));
      } else if (event.target.closest(".answer-toggle")) {
        toggleReveal(id);
      }
    });

    els.pagination.addEventListener("click", (event) => {
      const button = event.target.closest("[data-page]");
      if (!button || button.disabled) return;
      const page = Number(button.dataset.page);
      const totalPages = Math.max(1, Math.ceil(filtered.length / PAGE_SIZE));
      if (!Number.isInteger(page) || page < 1 || page > totalPages || page === state.page) {
        return;
      }
      state.page = page;
      renderCards();
      renderPagination();
      updateAnswersToggle();
      syncUrl();
      scrollToResults();
    });

    els.randomAgain.addEventListener("click", pickRandom);
    els.randomReveal.addEventListener("click", () => {
      randomRevealed = !randomRevealed;
      renderRandom();
    });
    els.randomDialog.querySelector("[data-close-dialog]").addEventListener("click", closeRandom);
    els.randomDialog.addEventListener("click", (event) => {
      if (event.target === els.randomDialog) closeRandom();
    });
    els.randomDialog.addEventListener("close", () => {
      randomCurrent = null;
      randomRevealed = false;
    });

    document.addEventListener("keydown", (event) => {
      if (event.key === "Escape" && els.randomDialog.open) {
        event.preventDefault();
        closeRandom();
        return;
      }
      if (
        event.key === "/" &&
        !event.metaKey &&
        !event.ctrlKey &&
        !event.altKey &&
        !event.isComposing &&
        !els.randomDialog.open
      ) {
        const target = event.target;
        const tag = target && target.tagName;
        if (
          tag === "INPUT" ||
          tag === "TEXTAREA" ||
          tag === "SELECT" ||
          (target && target.isContentEditable)
        ) {
          return;
        }
        event.preventDefault();
        els.searchInput.focus();
        els.searchInput.select();
      }
    });
  }

  function init() {
    parseInitialState();
    bindEvents();
    applyFilters({ resetPage: false });
  }

  init();
})();

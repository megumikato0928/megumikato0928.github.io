(function () {
  "use strict";

  const bank = window.QUESTION_BANK;
  const PAGE_SIZE = 20;
  const TYPES = ["全部", "判断题", "单选题", "多选题"];
  const ID_QUERY_RE = /^#\s*\d+$/;
  const PAGE_QUERY_RE = /^(?:页|page|p)\s*[:：]?\s*\d+$/i;

  const els = {
    searchBox: document.getElementById("searchBox"),
    searchInput: document.getElementById("searchInput"),
    clearSearch: document.getElementById("clearSearch"),
    typeTabs: document.getElementById("typeTabs"),
    resultSummary: document.getElementById("resultSummary"),
    clearFilters: document.getElementById("clearFilters"),
    results: document.getElementById("results"),
    pagination: document.getElementById("pagination")
  };

  if (!bank || !Array.isArray(bank.questions)) {
    els.results.innerHTML = '<div class="empty"><h2>题库数据未能加载</h2><p>请刷新页面重试。</p></div>';
    return;
  }

  const questions = bank.questions;
  const state = {
    query: "",
    type: "全部",
    page: 1
  };

  let filtered = [];
  let composing = false;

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
    return questions
      .filter((q) => {
        if (state.type !== "全部" && q.type !== state.type) return false;
        return matchesQuery(q, state.query);
      })
      .sort((a, b) => a.id - b.id);
  }

  function renderOptions(q, terms) {
    if (!q.options.length) return "";
    const items = q.options
      .map((option, index) => {
        const letter = String.fromCharCode(65 + index);
        const correct = q.answer.includes(letter);
        return (
          '<div class="q-option' + (correct ? " correct" : "") + '">' +
            '<span class="letter">' + letter + "</span>" +
            '<span class="text">' + highlight(option, terms) + "</span>" +
          "</div>"
        );
      })
      .join("");
    return '<div class="q-options">' + items + "</div>";
  }

  function renderCard(q, terms) {
    return (
      '<article class="q-card" data-id="' + q.id + '">' +
        '<div class="q-top">' +
          '<div class="q-meta">' +
            '<span class="q-no">#' + padId(q.id) + "</span>" +
            '<span class="q-type">' + q.type + "</span>" +
            '<span class="q-page" title="原 PDF 第 ' + q.pdfPage + ' 页">P.' + q.pdfPage + "</span>" +
          "</div>" +
          '<span class="q-answer">答案 <strong>' + escapeHtml(q.answer) + "</strong></span>" +
        "</div>" +
        '<p class="q-prompt">' + highlight(q.prompt, terms) + "</p>" +
        renderOptions(q, terms) +
      "</article>"
    );
  }

  function emptyStateHtml() {
    return (
      '<div class="empty">' +
        "<h2>没有找到匹配的题目</h2>" +
        "<p>换一个关键词，或调整题型筛选试试。</p>" +
        '<button class="btn" type="button" data-action="clear-filters">清空筛选</button>' +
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
    els.results.innerHTML = filtered
      .slice(start, start + PAGE_SIZE)
      .map((q) => renderCard(q, terms))
      .join("");
  }

  function renderPagination() {
    const totalPages = Math.max(1, Math.ceil(filtered.length / PAGE_SIZE));
    if (filtered.length <= PAGE_SIZE) {
      els.pagination.innerHTML = "";
      return;
    }
    els.pagination.innerHTML =
      '<button class="page-btn" type="button" data-page="' + (state.page - 1) + '"' + (state.page <= 1 ? " disabled" : "") + ">上一页</button>" +
      '<span class="page-status">第 ' + state.page + " / " + totalPages + " 页</span>" +
      '<button class="page-btn" type="button" data-page="' + (state.page + 1) + '"' + (state.page >= totalPages ? " disabled" : "") + ">下一页</button>";
  }

  function updateUI() {
    els.typeTabs.querySelectorAll(".tab").forEach((button) => {
      const active = button.dataset.type === state.type;
      button.classList.toggle("is-active", active);
      button.setAttribute("aria-pressed", String(active));
    });

    const trimmedQuery = state.query.trim();
    let summary = "共 <strong>" + filtered.length + "</strong> 题";
    if (trimmedQuery || state.type !== "全部") {
      const parts = [];
      if (trimmedQuery) parts.push("“" + escapeHtml(trimmedQuery) + "”");
      if (state.type !== "全部") parts.push(state.type);
      summary = "找到 <strong>" + filtered.length + "</strong> 题 · " + parts.join(" · ");
    }
    els.resultSummary.innerHTML = summary;

    const hasFilters = Boolean(trimmedQuery) || state.type !== "全部";
    els.clearFilters.hidden = !hasFilters;

    const hasValue = state.query.length > 0;
    els.searchBox.classList.toggle("has-value", hasValue);
    els.clearSearch.hidden = !hasValue;
  }

  function syncUrl() {
    const params = new URLSearchParams();
    if (state.query.trim()) params.set("q", state.query.trim());
    if (state.type !== "全部") params.set("type", state.type);
    if (state.page > 1) params.set("page", String(state.page));
    const queryString = params.toString();
    try {
      history.replaceState(null, "", location.pathname + (queryString ? "?" + queryString : ""));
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
    updateUI();
    renderCards();
    renderPagination();
    syncUrl();
  }

  function clearFilters() {
    state.query = "";
    state.type = "全部";
    state.page = 1;
    els.searchInput.value = "";
    applyFilters({ resetPage: true });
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
    const page = Number.parseInt(params.get("page") || "1", 10);
    if (Number.isInteger(page) && page >= 1) state.page = page;
    els.searchInput.value = state.query;
  }

  function bindEvents() {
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

    els.typeTabs.addEventListener("click", (event) => {
      const button = event.target.closest(".tab");
      if (!button) return;
      const type = button.dataset.type;
      if (!type || type === state.type) return;
      state.type = type;
      applyFilters({ resetPage: true });
    });

    els.clearFilters.addEventListener("click", clearFilters);

    els.results.addEventListener("click", (event) => {
      if (event.target.closest('[data-action="clear-filters"]')) clearFilters();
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
      syncUrl();
      window.scrollTo({ top: 0, behavior: "smooth" });
    });

    document.addEventListener("keydown", (event) => {
      if (event.key === "/" && !event.metaKey && !event.ctrlKey && !event.altKey && !event.isComposing) {
        const target = event.target;
        const tag = target && target.tagName;
        if (tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT" || (target && target.isContentEditable)) {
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

/*!
 * 口算练习卷生成器 · 界面逻辑
 * 只负责：读取设置 → 调 MathDrill.buildPaper → 渲染预览 → 打印。
 */
(function () {
  "use strict";

  var MD = window.MathDrill;
  var $ = function (id) { return document.getElementById(id); };
  var STORAGE_KEY = "mathdrill.settings.v1";
  var COUNT_OPTIONS = [20, 30, 50, 100];

  var paper = null;

  function escapeHtml(text) {
    return String(text).replace(/[&<>\"]/g, function (c) {
      return { "&": "&amp;", "<": "&lt;", ">": "&gt;", "\"": "&quot;" }[c];
    });
  }

  // ---------- 设置读写 ----------

  function loadInitialConfig() {
    var cfg = {};
    Object.keys(MD.DEFAULT_CONFIG).forEach(function (k) { cfg[k] = MD.DEFAULT_CONFIG[k]; });
    var hasSaved = false;
    try {
      var saved = JSON.parse(localStorage.getItem(STORAGE_KEY) || "null");
      if (saved && typeof saved === "object") {
        hasSaved = true;
        Object.keys(saved).forEach(function (k) { if (k in cfg) cfg[k] = saved[k]; });
      }
    } catch (e) { /* 隐私模式或 file:// 下可能不可用 */ }

    var hasHash = (location.hash || "").length > 1;
    try {
      var params = new URLSearchParams((location.hash || "").replace(/^#/, ""));
      if (params.has("seed")) {
        var parsed = MD.parseSeed(params.get("seed"));
        if (parsed !== null) cfg.seed = parsed;
      }
      if (params.has("ops")) cfg.ops = params.get("ops").split(",").filter(Boolean);
      if (params.has("max")) cfg.max = Number(params.get("max"));
      if (params.has("count")) cfg.count = Number(params.get("count"));
      if (params.has("columns")) cfg.columns = Number(params.get("columns"));
      if (params.has("answer")) cfg.showAnswer = params.get("answer") !== "0";
      if (params.has("title")) cfg.title = params.get("title");
    } catch (e) { /* 忽略非法 hash */ }

    // 第一次打开、且没带参数时，直接给一套“新卷子”
    if (!hasSaved && !hasHash) cfg.seed = MD.newSeed();

    return MD.normalizeConfig(cfg);
  }

  function saveConfig(cfg) {
    try { localStorage.setItem(STORAGE_KEY, JSON.stringify(cfg)); } catch (e) { /* ignore */ }
  }

  function updateHash(cfg) {
    var params = new URLSearchParams();
    params.set("seed", MD.formatSeed(cfg.seed));
    params.set("ops", cfg.ops.join(","));
    params.set("max", String(cfg.max));
    params.set("count", String(cfg.count));
    params.set("columns", String(cfg.columns));
    params.set("answer", cfg.showAnswer ? "1" : "0");
    if (cfg.title && cfg.title !== MD.DEFAULT_CONFIG.title) params.set("title", cfg.title);
    try {
      history.replaceState(null, "", "#" + params.toString());
    } catch (e) {
      location.hash = params.toString();
    }
  }

  // ---------- 控件 ----------

  function buildControls() {
    var opsBox = $("ops");
    opsBox.innerHTML = "";
    MD.OPS.forEach(function (op) {
      var label = document.createElement("label");
      label.className = "chip";
      var input = document.createElement("input");
      input.type = "checkbox";
      input.value = op.id;
      input.name = "op";
      var span = document.createElement("span");
      span.textContent = op.label;
      label.appendChild(input);
      label.appendChild(span);
      opsBox.appendChild(label);
    });

    var maxSel = $("max");
    maxSel.innerHTML = "";
    MD.RANGES.forEach(function (r) {
      var opt = document.createElement("option");
      opt.value = String(r);
      opt.textContent = r + " 以内";
      maxSel.appendChild(opt);
    });

    var countSel = $("count");
    countSel.innerHTML = "";
    COUNT_OPTIONS.forEach(function (n) {
      var opt = document.createElement("option");
      opt.value = String(n);
      opt.textContent = n + " 题";
      countSel.appendChild(opt);
    });

    var colSel = $("columns");
    colSel.innerHTML = "";
    MD.COLUMNS.forEach(function (c) {
      var opt = document.createElement("option");
      opt.value = String(c);
      opt.textContent = c + " 列";
      colSel.appendChild(opt);
    });
  }

  function fillControls(cfg) {
    $("title").value = cfg.title;
    var checks = document.querySelectorAll('#ops input[type="checkbox"]');
    for (var i = 0; i < checks.length; i++) {
      checks[i].checked = cfg.ops.indexOf(checks[i].value) !== -1;
    }
    $("max").value = String(cfg.max);
    $("count").value = String(cfg.count);
    $("columns").value = String(cfg.columns);
    $("showAnswer").checked = cfg.showAnswer;
  }

  function readControls() {
    var ops = [];
    var checks = document.querySelectorAll('#ops input[type="checkbox"]');
    for (var i = 0; i < checks.length; i++) {
      if (checks[i].checked) ops.push(checks[i].value);
    }
    return {
      title: $("title").value,
      ops: ops,
      max: Number($("max").value),
      count: Number($("count").value),
      columns: Number($("columns").value),
      showAnswer: $("showAnswer").checked,
      seed: paper ? paper.config.seed : MD.DEFAULT_CONFIG.seed
    };
  }

  // ---------- 渲染 ----------

  function renderPaper() {
    var cfg = paper.config;
    var qs = paper.questions;
    var cols = cfg.columns;
    var dense = qs.length / cols > 20 ? " dense" : "";
    var num = MD.formatSeed(cfg.seed);

    var head =
      '<div class="paper-head">' +
      '<h1>' + escapeHtml(cfg.title) + "</h1>" +
      '<div class="meta">' +
      "<span>姓名：____________</span>" +
      "<span>班级：__________</span>" +
      "<span>日期：__________</span>" +
      "<span>用时：______ 分</span>" +
      "<span>正确率：______</span>" +
      "</div></div>";

    var rows = qs.map(function (q) {
      var tail = q.type === "fill"
        ? ""
        : ' <span class="eq">=</span><span class="blank"></span>';
      return '<div class="q"><span class="no">' + q.id + ".</span> " +
        escapeHtml(q.text) + tail + "</div>";
    }).join("");

    $("paper").innerHTML = head +
      '<div class="questions' + dense + '" style="--cols:' + cols + '">' + rows + "</div>" +
      '<div class="paper-foot">试卷编号 ' + num + " · 共 " + qs.length + " 题 · 口算练习卷生成器（离线）</div>";

    var ansEl = $("answerPaper");
    if (!cfg.showAnswer) {
      ansEl.style.display = "none";
      ansEl.innerHTML = "";
      return;
    }
    var ansRows = qs.map(function (q) {
      return '<div class="q"><span class="no">' + q.id + '.</span> ' + escapeHtml(q.answer) + "</div>";
    }).join("");
    ansEl.style.display = "";
    ansEl.innerHTML =
      '<div class="paper-head"><h1>参考答案</h1>' +
      '<div class="meta"><span>' + escapeHtml(cfg.title) + "</span><span>试卷编号 " + num +
      "</span><span>共 " + qs.length + " 题</span></div></div>" +
      '<div class="questions answers' + dense + '" style="--cols:' + cols + '">' + ansRows + "</div>";
  }

  function regenerate(roll) {
    var cfg = readControls();
    if (roll) cfg.seed = MD.newSeed();
    cfg = MD.normalizeConfig(cfg);
    paper = MD.buildPaper(cfg);
    $("seedLabel").textContent = MD.formatSeed(paper.config.seed);
    renderPaper();
    saveConfig(paper.config);
    updateHash(paper.config);
  }

  // ---------- 事件 ----------

  function bindEvents() {
    ["max", "count", "columns", "showAnswer"].forEach(function (id) {
      $(id).addEventListener("change", function () { regenerate(false); });
    });
    $("ops").addEventListener("change", function () {
      var ops = readControls().ops;
      if (!ops.length) {
        // 至少保留一种运算：把刚才取消的那个勾回去
        regenerate(false);
        $("ops").querySelectorAll("input").forEach(function (cb) {
          cb.checked = paper.config.ops.indexOf(cb.value) !== -1;
        });
        return;
      }
      regenerate(false);
    });
    $("title").addEventListener("input", function () {
      clearTimeout(bindEvents._t);
      bindEvents._t = setTimeout(function () { regenerate(false); }, 250);
    });
    $("regen").addEventListener("click", function () { regenerate(true); });
    $("print").addEventListener("click", function () { window.print(); });
    $("copyLink").addEventListener("click", function () {
      var btn = $("copyLink");
      var text = location.href;
      var done = function () {
        var old = "复制试卷链接";
        btn.textContent = "已复制";
        setTimeout(function () { btn.textContent = old; }, 1600);
      };
      if (navigator.clipboard && navigator.clipboard.writeText) {
        navigator.clipboard.writeText(text).then(done, function () { window.prompt("复制这个链接：", text); });
      } else {
        window.prompt("复制这个链接：", text);
      }
    });
  }

  function init() {
    buildControls();
    var cfg = loadInitialConfig();
    fillControls(cfg);
    paper = MD.buildPaper(cfg);
    $("seedLabel").textContent = MD.formatSeed(paper.config.seed);
    renderPaper();
    bindEvents();
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", init);
  } else {
    init();
  }
})();
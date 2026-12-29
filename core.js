/*!
 * 口算练习卷生成器 · 核心出题逻辑（零依赖、纯函数、可复现）
 * 浏览器里挂到 window.MathDrill，Node 里 module.exports。
 */
(function (root, factory) {
  if (typeof module === "object" && module.exports) {
    module.exports = factory();
  } else {
    root.MathDrill = factory();
  }
})(typeof globalThis !== "undefined" ? globalThis : this, function () {
  "use strict";

  var OPS = [
    { id: "add", label: "加法" },
    { id: "sub", label: "减法" },
    { id: "mul", label: "乘法" },
    { id: "div", label: "除法" },
    { id: "fill", label: "填空（求未知数）" },
    { id: "mix", label: "混合运算" }
  ];
  var RANGES = [10, 20, 50, 100, 200];
  var COLUMNS = [2, 3, 4];
  var DEFAULT_CONFIG = {
    title: "口算练习",
    ops: ["add", "sub"],
    max: 20,
    count: 30,
    columns: 3,
    showAnswer: true,
    seed: 1
  };

  /** 32 位种子 PRNG（mulberry32），同一 seed 永远得到同一套题。 */
  function mulberry32(seed) {
    var a = seed >>> 0;
    return function () {
      a |= 0;
      a = (a + 0x6d2b79f5) | 0;
      var t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  function randInt(rng, lo, hi) {
    if (hi < lo) hi = lo;
    return lo + Math.floor(rng() * (hi - lo + 1));
  }

  function genAdd(rng, max) {
    var a = randInt(rng, 1, Math.max(1, max - 1));
    var b = randInt(rng, 1, Math.max(1, max - a));
    return { type: "add", text: a + " + " + b, answer: a + b };
  }

  function genSub(rng, max) {
    var a = randInt(rng, 2, Math.max(2, max));
    var b = randInt(rng, 1, a);
    return { type: "sub", text: a + " − " + b, answer: a - b };
  }

  function genMul(rng) {
    var a = randInt(rng, 2, 9);
    var b = randInt(rng, 2, 9);
    return { type: "mul", text: a + " × " + b, answer: a * b };
  }

  function genDiv(rng) {
    var b = randInt(rng, 2, 9);
    var q = randInt(rng, 2, 9);
    return { type: "div", text: b * q + " ÷ " + b, answer: q };
  }

  function genFill(rng, max) {
    var hi = Math.max(10, max);
    if (rng() < 0.5) {
      var c = randInt(rng, 3, hi);
      var a = randInt(rng, 1, c - 1);
      return { type: "fill", text: a + " + (　) = " + c, answer: c - a };
    }
    var x = randInt(rng, 3, hi);
    var y = randInt(rng, 1, x - 1);
    return { type: "fill", text: x + " − (　) = " + (x - y), answer: y };
  }

  function genMix(rng) {
    var a = randInt(rng, 1, 9);
    var b = randInt(rng, 1, 9);
    var c = randInt(rng, 2, 9);
    var d = randInt(rng, 2, 9);
    switch (randInt(rng, 0, 3)) {
      case 0:
        return { type: "mix", text: a + " + " + b + " × " + c, answer: a + b * c };
      case 1:
        return { type: "mix", text: a + " × " + b + " + " + c, answer: a * b + c };
      case 2: {
        var p = a * b;
        var e = randInt(rng, 1, p);
        return { type: "mix", text: a + " × " + b + " − " + e, answer: p - e };
      }
      default:
        return { type: "mix", text: "(" + a + " + " + b + ") × " + c, answer: (a + b) * c };
    }
  }

  var GENERATORS = {
    add: genAdd,
    sub: genSub,
    mul: genMul,
    div: genDiv,
    fill: genFill,
    mix: genMix
  };

  /** 把用户输入整理成合法配置（缺省值、越界钳制）。 */
  function normalizeConfig(raw) {
    var c = {};
    var key;
    var src = raw || {};
    for (key in DEFAULT_CONFIG) {
      c[key] = src[key] === undefined ? DEFAULT_CONFIG[key] : src[key];
    }
    var validOps = OPS.map(function (o) { return o.id; });
    var ops = Array.isArray(c.ops) ? c.ops.filter(function (op) { return validOps.indexOf(op) !== -1; }) : [];
    c.ops = ops.length ? ops : ["add"];

    var max = Number(c.max);
    c.max = RANGES.indexOf(max) !== -1 ? max : DEFAULT_CONFIG.max;

    var count = parseInt(c.count, 10);
    c.count = isFinite(count) ? Math.min(200, Math.max(1, count)) : DEFAULT_CONFIG.count;

    var columns = Number(c.columns);
    c.columns = COLUMNS.indexOf(columns) !== -1 ? columns : DEFAULT_CONFIG.columns;

    c.showAnswer = c.showAnswer !== false;

    var seed = Number(c.seed);
    c.seed = isFinite(seed) ? (Math.floor(Math.abs(seed)) >>> 0) : 1;

    var title = String(c.title == null ? "" : c.title).trim();
    c.title = title.slice(0, 40) || DEFAULT_CONFIG.title;
    return c;
  }

  /** 生成整套试卷：{ config, questions: [{ id, type, text, answer }] }。 */
  function buildPaper(rawConfig) {
    var config = normalizeConfig(rawConfig);
    var rng = mulberry32(config.seed);

    // 先按“每个已选运算尽量平均出现”装袋，再用同一个 rng 洗牌
    var bag = [];
    for (var m = 0; m < config.count; m++) {
      bag.push(config.ops[m % config.ops.length]);
    }
    for (var i = bag.length - 1; i > 0; i--) {
      var j = Math.floor(rng() * (i + 1));
      var tmp = bag[i];
      bag[i] = bag[j];
      bag[j] = tmp;
    }

    var questions = [];
    for (var n = 0; n < config.count; n++) {
      var type = bag[n];
      var gen = GENERATORS[type];
      var q = type === "add" || type === "sub" || type === "fill"
        ? gen(rng, config.max)
        : gen(rng);
      questions.push({ id: n + 1, type: q.type, text: q.text, answer: q.answer });
    }
    return { config: config, questions: questions };
  }

  /** 种子 ↔ 短编号（36 进制，便于写在卷子角落和链接里）。 */
  function formatSeed(seed) {
    return (Number(seed) >>> 0).toString(36).toUpperCase();
  }

  function parseSeed(text) {
    var s = String(text == null ? "" : text).trim().toUpperCase();
    if (!s) return null;
    if (!/^[0-9A-Z]+$/.test(s)) return null;
    var n = parseInt(s, 36);
    if (!isFinite(n) || n < 0 || n > 0xffffffff) return null;
    return n >>> 0;
  }

  /** 根据当前时间生成一个新种子（仅 UI 用，不参与可复现的出题逻辑）。 */
  function newSeed() {
    return ((Date.now() & 0xffffffff) ^ Math.floor(Math.random() * 0xffffffff)) >>> 0;
  }

  return {
    OPS: OPS,
    RANGES: RANGES,
    COLUMNS: COLUMNS,
    DEFAULT_CONFIG: DEFAULT_CONFIG,
    mulberry32: mulberry32,
    normalizeConfig: normalizeConfig,
    buildPaper: buildPaper,
    formatSeed: formatSeed,
    parseSeed: parseSeed,
    newSeed: newSeed
  };
});
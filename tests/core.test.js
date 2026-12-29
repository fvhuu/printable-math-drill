"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");

const MD = require("../core.js");
const ROOT = path.join(__dirname, "..");

function evalExpr(text) {
  const js = text
    .replace(/×/g, "*")
    .replace(/÷/g, "/")
    .replace(/−/g, "-")
    .replace(/（/g, "(")
    .replace(/）/g, ")");
  assert.match(js, /^[0-9+\-*/(). ]+$/, "表达式只能包含数字和运算符: " + text);
  // eslint-disable-next-line no-new-func
  return Function('"use strict"; return (' + js + ");")();
}

test("同一配置与种子生成完全相同的试卷", () => {
  const cfg = { ops: ["add", "sub", "mul"], max: 50, count: 40, columns: 3, seed: 20261230 };
  const a = MD.buildPaper(cfg);
  const b = MD.buildPaper(cfg);
  assert.deepEqual(a.questions, b.questions);
  assert.equal(a.questions.length, 40);
  assert.deepEqual(a.questions.map((q) => q.id), Array.from({ length: 40 }, (_, i) => i + 1));

  const c = MD.buildPaper(Object.assign({}, cfg, { seed: 20261231 }));
  assert.notDeepEqual(a.questions, c.questions);
});

test("题量、列数、范围等配置被正确钳制", () => {
  const c = MD.normalizeConfig({ ops: [], max: 999, count: 9999, columns: 9, seed: -3, title: "  " });
  assert.deepEqual(c.ops, ["add"]);
  assert.equal(c.max, 20);
  assert.equal(c.count, 200);
  assert.equal(c.columns, 3);
  assert.equal(c.seed, 3);
  assert.equal(c.title, "口算练习");

  const c2 = MD.normalizeConfig({ ops: ["add", "bogus", "div"], max: 100, count: 0, columns: 4 });
  assert.deepEqual(c2.ops, ["add", "div"]);
  assert.equal(c2.max, 100);
  assert.equal(c2.count, 1);
  assert.equal(c2.columns, 4);
  assert.equal(c2.showAnswer, true);
});

test("加法：两个加数均为正整数，和不超过范围", () => {
  for (const max of MD.RANGES) {
    for (let seed = 1; seed <= 8; seed++) {
      const paper = MD.buildPaper({ ops: ["add"], max, count: 30, seed });
      for (const q of paper.questions) {
        const m = q.text.match(/^(\d+) \+ (\d+)$/);
        assert.ok(m, q.text);
        const a = Number(m[1]);
        const b = Number(m[2]);
        assert.ok(a >= 1 && b >= 1);
        assert.ok(a + b <= max, `${q.text} 超过 ${max}`);
        assert.equal(q.answer, a + b);
        assert.equal(q.type, "add");
      }
    }
  }
});

test("减法：结果不为负，被减数不超过范围", () => {
  for (const max of MD.RANGES) {
    const paper = MD.buildPaper({ ops: ["sub"], max, count: 30, seed: 7 });
    for (const q of paper.questions) {
      const m = q.text.match(/^(\d+) − (\d+)$/);
      assert.ok(m, q.text);
      const a = Number(m[1]);
      const b = Number(m[2]);
      assert.ok(a <= max, `${q.text} 超过 ${max}`);
      assert.ok(b >= 1 && b <= a);
      assert.equal(q.answer, a - b);
      assert.ok(q.answer >= 0);
    }
  }
});

test("乘除法：表内乘除，除法必须整除", () => {
  const paper = MD.buildPaper({ ops: ["mul", "div"], max: 100, count: 60, seed: 42 });
  for (const q of paper.questions) {
    if (q.type === "mul") {
      const m = q.text.match(/^(\d+) × (\d+)$/);
      assert.ok(m, q.text);
      const [a, b] = [Number(m[1]), Number(m[2])];
      assert.ok(a >= 2 && a <= 9 && b >= 2 && b <= 9);
      assert.equal(q.answer, a * b);
    } else {
      const m = q.text.match(/^(\d+) ÷ (\d+)$/);
      assert.ok(m, q.text);
      const [a, b] = [Number(m[1]), Number(m[2])];
      assert.ok(b >= 2 && b <= 9);
      assert.equal(a % b, 0, `${q.text} 不能整除`);
      assert.equal(q.answer, a / b);
      assert.ok(q.answer >= 2 && q.answer <= 9);
    }
  }
});

test("填空：求未知数，答案代回等式成立", () => {
  for (const max of MD.RANGES) {
    const paper = MD.buildPaper({ ops: ["fill"], max, count: 40, seed: 11 });
    for (const q of paper.questions) {
      let m = q.text.match(/^(\d+) \+ \(　\) = (\d+)$/);
      if (m) {
        const a = Number(m[1]);
        const c = Number(m[2]);
        assert.ok(a >= 1 && a < c && c <= Math.max(10, max), q.text);
        assert.equal(q.answer, c - a);
        continue;
      }
      m = q.text.match(/^(\d+) − \(　\) = (\d+)$/);
      assert.ok(m, q.text);
      const a = Number(m[1]);
      const c = Number(m[2]);
      assert.ok(a >= 3 && a <= Math.max(10, max), q.text);
      assert.ok(c >= 1 && c < a, q.text);
      assert.equal(a - q.answer, c);
    }
  }
});

test("混合运算：按四则运算顺序计算，答案正确且非负", () => {
  const paper = MD.buildPaper({ ops: ["mix"], max: 100, count: 80, seed: 5 });
  for (const q of paper.questions) {
    assert.equal(q.type, "mix");
    assert.ok(q.answer >= 0, q.text);
    assert.equal(evalExpr(q.text), q.answer, q.text);
  }
});

test("多种运算混排时每种都出现且数量均衡", () => {
  const ops = MD.OPS.map((o) => o.id);
  const paper = MD.buildPaper({ ops, max: 100, count: 30, seed: 99 });
  const counts = {};
  for (const q of paper.questions) counts[q.type] = (counts[q.type] || 0) + 1;
  for (const id of ops) {
    assert.ok(counts[id] >= 1, id + " 没有出现");
    assert.ok(counts[id] <= 6, id + " 出现过多: " + counts[id]);
  }
  const total = Object.values(counts).reduce((a, b) => a + b, 0);
  assert.equal(total, 30);
});

test("大字号/高题量也能稳定生成", () => {
  for (const count of [20, 30, 50, 100]) {
    const paper = MD.buildPaper({ ops: ["add", "sub"], max: 20, count, seed: count });
    assert.equal(paper.questions.length, count);
    for (const q of paper.questions) assert.ok(q.answer >= 0);
  }
});

test("种子短编号可往返解析", () => {
  for (const seed of [0, 1, 35, 36, 20261230, 4294967295]) {
    const label = MD.formatSeed(seed);
    assert.match(label, /^[0-9A-Z]+$/);
    assert.equal(MD.parseSeed(label), seed);
  }
  assert.equal(MD.parseSeed("abc"), 13368);
  assert.equal(MD.parseSeed("!!"), null);
  assert.equal(MD.parseSeed(""), null);
  assert.equal(MD.parseSeed("  "), null);
});

test("mulberry32 是确定性的", () => {
  const r1 = MD.mulberry32(123);
  const r2 = MD.mulberry32(123);
  for (let i = 0; i < 50; i++) {
    const x = r1();
    assert.equal(x, r2());
    assert.ok(x >= 0 && x < 1);
  }
});

test("index.html 里包含 app.js 用到的全部元素 id", () => {
  const html = fs.readFileSync(path.join(ROOT, "index.html"), "utf8");
  const app = fs.readFileSync(path.join(ROOT, "app.js"), "utf8");
  const used = new Set([...app.matchAll(/\$\("([A-Za-z0-9_-]+)"\)/g)].map((m) => m[1]));
  assert.ok(used.size >= 8);
  for (const id of used) {
    assert.ok(html.includes('id="' + id + '"'), "index.html 缺少 id: " + id);
  }
  assert.ok(html.includes('<script src="core.js"></script>'));
  assert.ok(html.includes('<script src="app.js"></script>'));
  assert.ok(html.includes("@media print"));
});
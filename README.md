# printable-math-drill

[![CI](https://github.com/fvhuu/printable-math-drill/actions/workflows/ci.yml/badge.svg)](https://github.com/fvhuu/printable-math-drill/actions/workflows/ci.yml)
[![License: MIT](https://img.shields.io/badge/License-MIT-green.svg)](LICENSE)
[![No dependencies](https://img.shields.io/badge/dependencies-0-brightgreen.svg)](package.json)

**完全离线的口算练习卷生成器**：打开一个 HTML 页面，选好运算类型、数值范围、题量和列数，一键打印 A4 试卷和独立答案页。

- **零依赖、零构建、零网络**：三个静态文件（`index.html` + `core.js` + `app.js`），双击页面就能用，也可以放到任意静态托管 / 班级电脑 / U 盘里
- **六种题型**：加法、减法、乘法（表内）、除法（整除）、填空（求未知数）、混合运算（含括号）
- **可复现**：每套卷子有短编号（36 进制种子），同一编号 + 同一设置永远生成同一套题；设置会写进链接，发到群里就能复现
- **A4 打印排版**：标题、姓名/班级/日期/用时/正确率栏，2/3/4 列自适应，100 题 4 列也能一页放下；答案页自动分页
- **无账号、无广告、不上传任何数据**：所有出题与渲染都在浏览器本地完成

## 使用

```bash
# 方式一：直接双击 index.html（file:// 即可运行）

# 方式二：起一个本地静态服务
python3 -m http.server 8080   # 然后访问 http://localhost:8080
```

1. 选运算类型（可多选）、数值范围（10 / 20 / 50 / 100 / 200 以内）、题量（20 / 30 / 50 / 100）、每行列数（2 / 3 / 4）
2. 需要的话修改卷子标题、关闭答案页
3. 点「换一套题」换新种子
4. 点「打印 / 存 PDF」，在浏览器打印对话框把目标打印机选为「另存为 PDF」（或直接连打印机打印）

### 试卷链接参数

页面状态会写到 URL hash 里，复制链接即可分享同一套卷子：

| 参数 | 含义 | 示例 |
|---|---|---|
| `seed` | 试卷编号（36 进制） | `seed=K2P1Q` |
| `ops` | 运算类型，逗号分隔：`add` `sub` `mul` `div` `fill` `mix` | `ops=add,sub` |
| `max` | 数值范围：10 / 20 / 50 / 100 / 200 | `max=20` |
| `count` | 题量 1–200 | `count=30` |
| `columns` | 每行列数 2 / 3 / 4 | `columns=3` |
| `answer` | 是否带答案页：`1` / `0` | `answer=1` |
| `title` | 卷子标题（可选） | `title=一年级口算` |

例如：`index.html#seed=K2P1Q&ops=add,sub,mul&max=50&count=50&columns=4&answer=1`

## 出题规则

| 题型 | 规则 |
|---|---|
| 加法 `add` | 两个加数都是正整数，和不超过所选范围 |
| 减法 `sub` | 被减数不超过范围，减数不大于被减数，结果非负 |
| 乘法 `mul` | 两个因数都在 2–9（表内乘法） |
| 除法 `div` | 被除数 = 除数 × 商，除数、商都在 2–9，必定整除 |
| 填空 `fill` | `a + (　) = c` 或 `a − (　) = c`，答案代回等式成立 |
| 混合 `mix` | `a + b × c`、`a × b + c`、`a × b − c`、`(a + b) × c` 四种形式，按四则运算顺序计算 |

- 出题使用固定种子的 [mulberry32](https://github.com/bryc/code/blob/master/j4b/README.md) 伪随机数，**不消费 `Math.random`**，保证跨浏览器、跨设备可复现
- 多选运算时先用「循环装袋 + 洗牌」保证每种题型数量均衡
- 设置保存在 `localStorage`，下次打开还是上次的配置

## 项目结构

```
printable-math-drill/
├── index.html         # 页面 + 样式（含 @media print 打印样式）
├── core.js            # 纯函数出题核心（浏览器/Node 通用，UMD）
├── app.js             # 控件、渲染、URL hash、localStorage
├── tests/core.test.js # 12 项测试（node:test，无第三方依赖）
└── .github/workflows/ci.yml
```

## 开发与测试

需要 Node.js 18+（仅测试用，页面本身不需要 Node）。

```bash
npm test        # 等价于 node --test tests/*.test.js
```

测试覆盖：同种子可复现、配置钳制、六种题型的数值约束与答案正确性、多题型均衡、种子编号往返解析、以及 `app.js` 用到的元素 id 在 `index.html` 中都存在。

## 已知限制

- 只有横式口算，不生成竖式 / 脱式计算
- 乘除法固定表内 2–9（不随数值范围放大）
- 不提供在线托管版，请自行保存 `index.html` 或部署到 GitHub Pages 等静态托管

## License

[MIT](LICENSE)
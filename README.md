# 军事理论复习题库 · 快速检索

根据《复习资料（已加页码）.pdf》中的 **685 道题**（100 页）制作的静态检索网站，可快速按题干、选项、题号或 PDF 页码查找题目并查看答案。

- 在线访问：<https://megumikato0928.github.io/military-theory-lookup/>
- GitHub 仓库：<https://github.com/megumikato0928/military-theory-lookup>
- 题库统计：判断题 231 道、单选题 213 道、多选题 241 道，全部含答案
- 数据来源：[`source/复习资料（已加页码）.pdf`](source/复习资料（已加页码）.pdf)

## 功能

- **即时搜索**：支持题干与选项关键词，多个关键词用空格分隔（需同时命中）
- **题号定位**：输入 `#123` 直接定位第 123 题
- **页码定位**：输入 `页:25` 列出原 PDF 第 25 页的全部题目
- **题型筛选**：全部 / 判断题 / 单选题 / 多选题
- **答案控制**：单题展开收起、一键显示/隐藏当前筛选结果的全部答案
- **收藏**：星标收藏保存在浏览器本地，可只看收藏
- **随机抽题**：按当前筛选范围随机抽一道题
- **复制**：一键复制题目、选项与答案
- **分享链接**：搜索词、题型、收藏筛选、排序与页码会同步到 URL
- **适配手机**：响应式布局，支持 iOS / Android 浏览器

## 本地使用

这是一个纯静态网站，无需构建或后端服务：

```bash
python3 -m http.server 4173
# 打开 http://localhost:4173/
```

也可以直接打开 `index.html`。

## 目录结构

```text
.
├── index.html                    # 页面
├── styles.css                    # 样式
├── app.js                        # 搜索、筛选、收藏、随机抽题等交互
├── assets/favicon.svg            # 站点图标
├── data/
│   ├── questions.json            # 685 道结构化题库
│   └── questions.js              # 供静态页面直接加载的题库数据
├── scripts/parse_pdf.py          # 从 PDF 重新生成题库的脚本
├── source/复习资料（已加页码）.pdf  # 原卷
└── README.md
```

## 重新生成题库

需要 Python 3 与 `pypdf`：

```bash
pip install pypdf
python3 scripts/parse_pdf.py
```

脚本会读取 `source/复习资料（已加页码）.pdf`，校验题量、选项与答案格式，并更新 `data/questions.json` 与 `data/questions.js`。也可以传入其他 PDF 路径：

```bash
python3 scripts/parse_pdf.py path/to/other.pdf
```

## 部署

仓库根目录即为网站根目录，已启用 GitHub Pages；推送到 `main` 分支后会自动更新。

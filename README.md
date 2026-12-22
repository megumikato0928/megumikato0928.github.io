# 军事理论题库 · 685题答案解析

根据《复习资料（已加页码）.pdf》中的 **685 道题**（100 页）制作的极简静态检索网站。打开即可看到答案，支持题干、选项、题号与 PDF 页码查找。

- 在线访问：<https://megumikato0928.github.io/>
- GitHub 仓库：<https://github.com/megumikato0928/megumikato0928.github.io>
- 题库统计：判断题 231 道、单选题 213 道、多选题 241 道
- 数据来源：[`source/复习资料（已加页码）.pdf`](source/复习资料（已加页码）.pdf)

## 功能

- **搜索**：匹配题干与选项，多个关键词用空格分隔（需同时命中）
- **题号查找**：输入 `#123` 直接定位第 123 题
- **页码查找**：输入 `页:25` 列出原 PDF 第 25 页的全部题目
- **题型筛选**：全部 / 判断题 / 单选题 / 多选题
- **答案直接显示**：每题右上角显示答案，正确选项同时高亮
- **简单分页**：每页 20 题，只保留上一页 / 下一页
- **适配手机**：响应式布局，支持 iOS / Android 浏览器

## 本地使用

纯静态网站，无需构建或后端服务：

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
├── app.js                        # 搜索、筛选与分页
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

仓库根目录即为网站根目录，已启用 GitHub Pages（用户主页站点）；推送到 `main` 分支后会自动更新。

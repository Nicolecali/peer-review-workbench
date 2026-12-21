# Peer Review Workbench（科研审稿人工作台）

专为 **Nature / Science（多文件包裹：Word 正文 + 补充材料 + Excel + 独立 PDF）** 以及 **Cell Press（单一合并 PDF：含封面信、Rebuttal、行号正文、STAR Methods、主图、附图、附表下载页）** 打造的**零配置审稿工作台**。

**立即在线使用（无需安装，打开即用）：**
👉 **https://nicolecali.github.io/peer-review-workbench/**

> **隐私安全保证**：所有 Word、Excel、PDF 均**仅在你自己的浏览器本地解析**，**不会上传到任何服务器**，绝不泄露未发表稿件；批注也只保存在你的本地浏览器中。

---

## 三步上手

1. **打开网页**：点击上方链接进入工作台（首次打开会看到一份虚构示例，方便先体验界面）。
2. **拖入稿件**：直接把收到的**审稿文件夹**拖进网页，或点击顶部的 **`Select folder`** / **`Select files`** 选中你的 `.docx`、`Supplementary Tables.xlsx`、`Figure 1–N.pdf`、`Supplementary Figures.pdf`。
3. **开始审稿并导出**：
   - 点正文里的 `Fig. 1`、`Fig. S1`、`Table S1` 或上标参考文献，右侧自动定位对应图表或表格；
   - 支持 **Zoom 缩放**、**Compare 双图并排对比**、补充表格 **`P < 0.05` 一键筛选**、全局 **`⌘K` / `Ctrl+K` 搜索**；
   - 点任意段落旁的 **`+ Note`** 或图表工具栏 **`+ Cite figure`** 写意见，最后点右上角 **`Export review`** 一键复制或下载 `.md` 审稿报告。

---

## 常见疑问

- **一定要拉代码到本地吗？**
  **不需要。** 直接打开上方网址即可使用，文件同样只在你电脑本地解析，不经过任何后端服务器。
- **文件名不规范没自动识别怎么办？**
  点右上角 **`Load submission`（或 `Manage files`）**，手动把对应文件改成“Main manuscript / Supplementary / Figure / Tables”即可。

---

## 离线 / 断网本地运行（可选）

如果你需要在**完全断网环境**或内网电脑使用，只需下载源码并在目录里起一个本地网页服务即可（不要直接双击 `index.html`）：

```bash
git clone https://github.com/Nicolecali/peer-review-workbench.git
cd peer-review-workbench
python3 -m http.server 8080
```

然后浏览器打开 `http://localhost:8080` 即可离线使用。

---

## English Quick Start

A **100% browser-local academic peer-review workbench** for multi-file submissions (`.docx` manuscript, `.docx` supplement, `.xlsx`/`.csv` tables, and separate figure `.pdf`s).

- **Live App (Zero Install):** https://nicolecali.github.io/peer-review-workbench/
- **Privacy:** Everything runs strictly inside browser memory. Zero files are ever uploaded.
- **Usage:** Open the link -> drag & drop your submission folder -> click inline `Fig. 1` / `Table S1` links -> zoom/compare figures, filter tables, anchor review notes to paragraphs, and export your Markdown report.
- **Offline / Self-host:** Clone this repo and run `python3 -m http.server 8080` (or deploy to Vercel / GitHub Pages with zero build step).

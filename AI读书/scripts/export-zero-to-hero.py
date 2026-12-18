#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""把 nn-zero-to-hero-notes 导出为「纸间」书稿: books/zero-to-hero/

用法:
    python3 scripts/export-zero-to-hero.py [--source <nn-zero-to-hero-notes 路径>] [--dry-run]

做什么:
  1. notebook: markdown cell -> 正文, code cell -> ```python 代码块 (输出不带走)
  2. markdown 笔记: 直接清洗
  3. HTML (<br>, <b>/<i>, <img>, <center>, <a>) -> 纯 Markdown; 图片复制进 assets/
  4. 去掉原 Table of Contents, 按 ## / ### 切成 block, 重写为「## NN · 标题」
  5. 生成 frontmatter + 写 notes/*.md; 00-overview.md 由本脚本写 (双语)

可重复运行: 图片按章节前缀命名, 不会撞名; notes 会被覆盖重写。
"""

import argparse
import base64
import hashlib
import json
import re
import shutil
import urllib.request
import urllib.parse
from pathlib import Path

HERE = Path(__file__).resolve().parent
BOOK_DIR = HERE.parent / "books" / "zero-to-hero"
NOTES_DIR = BOOK_DIR / "notes"
ASSETS_DIR = BOOK_DIR / "assets"
BOOK_ID = "zero-to-hero"
TODAY = "2026-12-17"

DEFAULT_SOURCE = Path("/Users/billson/Documents/nn-zero-to-hero-notes")

# slug, note id, title, label, display_title, summary, status, kind,
# reading_boundary, intro, source
CHAPTERS = [
    dict(
        slug="n001", id="zth-n001-micrograd", kind="lecture",
        src="N001 - Building Micrograd/N001 - Micrograd.ipynb",
        title="N001 · 手写 Micrograd：从导数到自动微分",
        label="N001 · Micrograd",
        display_title="手推反向传播\nN001 · Building Micrograd",
        summary="自动微分引擎 · 150 段中英对照 · 链式法则逐节点推演",
        status="双语对照 · 英文原文 + 中文译文",
        boundary="依据双语 notebook 整理：英文原文一字未改，中文译文以引用块跟在每段之后；代码注释同步双语，图解与代码保持原貌。",
        intro="来源：N001 - Micrograd.ipynb（Neural Networks: Zero to Hero 第 1 讲，Andrej Karpathy）。",
    ),
    dict(
        slug="n002", id="zth-n002-makemore", kind="lecture",
        src="N002 - Makemore 1/N002 - Makemore.ipynb",
        title="N002 · Makemore 1：从双字模型开始",
        label="N002 · Makemore 1",
        display_title="从双字模型开始\nN002 · Building Makemore",
        summary="bigram 计数模型 · 136 段中英对照 · 训练与采样",
        status="双语对照 · 英文原文 + 中文译文",
        boundary="依据双语 notebook 整理：英文原文一字未改，中文译文以引用块跟在每段之后；代码注释同步双语，图解与代码保持原貌。",
        intro="来源：N002 - Makemore.ipynb（第 2 讲）。",
    ),
    dict(
        slug="n003", id="zth-n003-makemore-mlp", kind="lecture",
        src="N003 - Makemore 2 - MLP/N003 - Makemore_2.ipynb",
        title="N003 · Makemore 2：多层感知机（MLP）",
        label="N003 · Makemore 2",
        display_title="多层感知机的第一步\nN003 · Makemore 2 · MLP",
        summary="嵌入层 · 隐藏层 · 130 段中英对照 · 从 Bengio 2003 到大词表训练",
        status="双语对照 · 英文原文 + 中文译文",
        boundary="依据双语 notebook 整理：英文原文一字未改，中文译文以引用块跟在每段之后；代码注释同步双语，图解与代码保持原貌。",
        intro="来源：N003 - Makemore_2.ipynb（第 3 讲）。",
    ),
    dict(
        slug="n004", id="zth-n004-activations-batchnorm", kind="lecture",
        src="N004 - Makemore 3 - Activations, BatchNorm/N004 - Makemore_3.ipynb",
        title="N004 · Makemore 3：激活函数、梯度诊断与 BatchNorm",
        label="N004 · Makemore 3",
        display_title="让网络真正训得动\nN004 · Activations & BatchNorm",
        summary="tanh 饱和 · 初始损失诊断 · 权重缩放 · 208 段中英对照 · BatchNorm",
        status="双语对照 · 英文原文 + 中文译文",
        boundary="依据双语 notebook 整理：英文原文一字未改，中文译文以引用块跟在每段之后；代码注释同步双语，图解与代码保持原貌。",
        intro="来源：N004 - Makemore_3.ipynb（第 4 讲）。",
    ),
    dict(
        slug="n005", id="zth-n005-backprop-ninja", kind="lecture",
        src="N005 - Makemore 4 - Backprop Ninja/N005 - Makemore_4.ipynb",
        title="N005 · Makemore 4：成为反向传播忍者",
        label="N005 · Makemore 4",
        display_title="成为反向传播忍者\nN005 · Backprop Ninja",
        summary="手工推导每一层梯度 · 链式法则逐行拆解 · 172 段中英对照 · BatchNorm 反向",
        status="双语对照 · 英文原文 + 中文译文",
        boundary="依据双语 notebook 整理：英文原文一字未改，中文译文以引用块跟在每段之后；代码注释同步双语，推导公式与图解保持原貌。",
        intro="来源：N005 - Makemore_4.ipynb（第 5 讲）。",
    ),
    dict(
        slug="n006", id="zth-n006-wavenet", kind="lecture",
        src="N006 - Makemore 5 - WaveNet/N006 - Makemore_5.ipynb",
        title="N006 · Makemore 5：构建 WaveNet",
        label="N006 · Makemore 5",
        display_title="把网络做深\nN006 · WaveNet",
        summary="层次化合并 · 膨胀因果卷积 · FlattenConsecutive · 118 段中英对照",
        status="双语对照 · 英文原文 + 中文译文",
        boundary="依据双语 notebook 整理：英文原文一字未改，中文译文以引用块跟在每段之后；代码注释同步双语，图解与代码保持原貌。",
        intro="来源：N006 - Makemore_5.ipynb（第 6 讲）。",
    ),
    dict(
        slug="n007", id="zth-n007-gpt-from-scratch", kind="lecture",
        src="N007 - GPT From Scratch/N007 - GPT.ipynb",
        title="N007 · 从零构建 GPT：代码逐行讲透",
        label="N007 · GPT From Scratch",
        display_title="从零手写 GPT\nN007 · GPT From Scratch",
        summary="bigram 基线 · 自注意力 · 位置编码 · 172 段中英对照",
        status="双语对照 · 英文原文 + 中文译文",
        boundary="依据双语 notebook 整理：英文原文一字未改，中文译文以引用块跟在每段之后；代码注释同步双语，推导公式与图解保持原貌。",
        intro="来源：N007 - GPT.ipynb（第 7 讲）。",
    ),
    dict(
        slug="n008", id="zth-n008-tokenizer", kind="lecture",
        src="N008 - GPT Tokenizer/N008 - Tokenization.ipynb",
        title="N008 · GPT 分词器：BPE 与它的坑",
        label="N008 · GPT Tokenizer",
        display_title="分词器的门道\nN008 · GPT Tokenizer",
        summary="字节对编码 · tiktoken · 词表大小 · 114 段中英对照",
        status="双语对照 · 英文原文 + 中文译文",
        boundary="依据双语 notebook 整理：英文原文一字未改，中文译文以引用块跟在每段之后；代码注释同步双语，图解与代码保持原貌。",
        intro="来源：N008 - Tokenization.ipynb（第 8 讲）。",
    ),
    dict(
        slug="n009", id="zth-n009-reproducing-gpt2", kind="lecture",
        src="N009 - Reproducing GPT-2/N009 - Reproducing_GPT-2.ipynb",
        title="N009 · 复现 GPT-2（124M）",
        label="N009 · Reproducing GPT-2",
        display_title="复现 GPT-2\nN009 · Reproducing GPT-2 (124M)",
        summary="架构对齐 · 权重初始化 · 优化器 · 多 GPU 与数据规模 · 365 段中英对照",
        status="双语对照 · 英文原文 + 中文译文",
        boundary="依据双语 notebook 整理：英文原文一字未改，中文译文以引用块跟在每段之后；代码注释同步双语，图解与输出保持原貌。",
        intro="来源：N009 - Reproducing_GPT-2.ipynb（第 9 讲）。",
    ),
    dict(
        slug="g001", id="zth-g001-deep-dive-llms", kind="topic",
        src="G001 - Deep Dive into LLMs/G001 - Deep Dive into LLMs.md",
        title="G001 · 深入理解 LLM（像 ChatGPT 这样的大模型）",
        label="G001 · Deep Dive into LLMs",
        display_title="一堂课看懂大模型\nG001 · Deep Dive into LLMs",
        summary="预训练数据 · 分词 · 幻觉 · 强化学习 · 推理模型 · 270 段中英对照",
        status="双语对照 · 英文原文 + 中文译文",
        boundary="依据双语 Markdown 笔记整理：英文原文一字未改，中文译文以引用块跟在每段之后；图解与链接保持原貌。",
        intro="来源：G001 - Deep Dive into LLMs.md（通识长视频，约 3.5 小时）。",
    ),
    dict(
        slug="g002", id="zth-g002-how-i-use-llms", kind="topic",
        src="G002 - How I Use LLMs/G002 - How I Use LLMs.md",
        title="G002 · 我如何使用 LLM",
        label="G002 · How I Use LLMs",
        display_title="我日常怎么用大模型\nG002 · How I Use LLMs",
        summary="模型选择与定价 · 推理模型 · 工具调用 · 多模态工作流 · 129 段中英对照",
        status="双语对照 · 英文原文 + 中文译文",
        boundary="依据双语 Markdown 笔记整理：英文原文一字未改，中文译文以引用块跟在每段之后；图解与链接保持原貌。",
        intro="来源：G002 - How I Use LLMs.md（通识视频）。",
    ),
    dict(
        slug="t001", id="zth-t001-state-of-gpt", kind="talk",
        src="T001 - State of GPT/T001 - State_of_GPT - Notes.md",
        title="T001 · GPT 的现状：从预训练到 RLHF",
        label="T001 · State of GPT",
        display_title="训练一个 GPT 助手\nT001 · State of GPT",
        summary="预训练 · SFT · 奖励模型 · 强化学习 · 怎样用好它 · 71 段中英对照",
        status="双语对照 · 英文原文 + 中文译文",
        boundary="依据双语 Markdown 笔记整理：英文原文一字未改，中文译文以引用块跟在每段之后；图解与链接保持原貌。",
        intro="来源：T001 - State_of_GPT - Notes.md（Microsoft Build 2023 演讲）。",
    ),
    dict(
        slug="t002", id="zth-t002-intro-to-llms", kind="talk",
        src="T002 - Intro to LLMs - Director's Cut/T002 - Intro_to_LLMs - Director's_Cut - Notes.md",
        title="T002 · 大语言模型入门（导演剪辑版）",
        label="T002 · Intro to LLMs",
        display_title="大模型入门一小时\nT002 · Intro to LLMs",
        summary="推理与训练 · 网络交互 · 规模扩展 · 工具使用 · 学术视角 · 67 段中英对照",
        status="双语对照 · 英文原文 + 中文译文",
        boundary="依据双语 Markdown 笔记整理：英文原文一字未改，中文译文以引用块跟在每段之后；图解与链接保持原貌。",
        intro="来源：T002 - Intro_to_LLMs - Director's_Cut - Notes.md（演讲，导演剪辑版）。",
    ),
    dict(
        slug="t003", id="zth-t003-software-era-ai", kind="talk",
        src="T003 - Software in the era of AI/T003 - Software_in_the_era_of_AI - Notes.md",
        title="T003 · AI 时代的软件：软件 3.0",
        label="T003 · Software in the era of AI",
        display_title="AI 时代的软件\nT003 · Software in the era of AI",
        summary="软件 1.0 / 2.0 / 3.0 · 提示词作为新代码 · 人机协作 · 72 段中英对照",
        status="双语对照 · 英文原文 + 中文译文",
        boundary="依据双语 Markdown 笔记整理：英文原文一字未改，中文译文以引用块跟在每段之后；图解与链接保持原貌。",
        intro="来源：T003 - Software_in_the_era_of_AI - Notes.md（YC AI Startup School 演讲）。",
    ),
]


# ---------------------------------------------------------------- helpers

def slugify(text, maxlen=48):
    s = re.sub(r"[^a-zA-Z0-9]+", "-", text.lower()).strip("-")
    return (s[:maxlen].strip("-") or "section")


class ImageStore:
    """把章节引用到的图片复制/下载到 assets/, 返回 ../assets/<name> 相对路径。"""

    def __init__(self, slug, base_dir):
        self.slug = slug
        self.base_dir = base_dir
        self.used = {}

    def resolve(self, src):
        if src.startswith("data:"):
            return src
        if re.match(r"^https?://", src):
            return self._download(src)
        local = (self.base_dir / urllib.parse.unquote(src)).resolve()
        if local.exists() and local.is_file():
            safe = re.sub(r"\s+", "-", local.name)
            name = f"{self.slug}-{safe}"
            target = ASSETS_DIR / name
            if not target.exists() or target.stat().st_size != local.stat().st_size:
                shutil.copyfile(local, target)
            self.used[name] = True
            return f"../assets/{name}"
        print(f"  [warn] 本地图片不存在: {src}")
        return src

    def _download(self, url):
        ext = Path(urllib.parse.urlparse(url).path).suffix.lower()
        if ext not in (".png", ".jpg", ".jpeg", ".gif", ".webp", ".svg"):
            ext = ".png"
        name = f"{self.slug}-ext-{hashlib.sha1(url.encode()).hexdigest()[:10]}{ext}"
        target = ASSETS_DIR / name
        if not target.exists():
            try:
                req = urllib.request.Request(url, headers={"User-Agent": "Mozilla/5.0"})
                with urllib.request.urlopen(req, timeout=20) as r, open(target, "wb") as f:
                    f.write(r.read())
            except Exception as e:  # 下载失败就保留远程地址
                print(f"  [warn] 外链图片下载失败, 保留原地址: {url[:80]} ({e})")
                if target.exists():
                    target.unlink()
                return url
        self.used[name] = True
        return f"../assets/{name}"


def html_to_md(text, store):
    """把笔记里用到的几种 HTML 转成 Markdown。只处理已知标签, 不懂 <|endoftext|> 这类伪标签。"""
    t = text

    # <img ...> -> ![alt](url)
    def img_repl(m):
        tag = m.group(0)
        src_m = re.search(r'src="([^"]+)"', tag)
        if not src_m:
            return ""
        alt_m = re.search(r'alt="([^"]*)"', tag)
        alt = (alt_m.group(1).strip() if alt_m else "")
        if not alt:
            stem = Path(urllib.parse.unquote(src_m.group(1))).stem
            alt = re.sub(r"[-_]+", " ", stem)
        return f"![{alt}]({store.resolve(src_m.group(1))})"

    t = re.sub(r"<img\b[^>]*>", img_repl, t)
    t = re.sub(r"[ \t]*<br\s*/?>[ \t]*(?:\n)?", "  \n", t)
    t = re.sub(r"<b>(.*?)</b>", r"**\1**", t, flags=re.S)
    t = re.sub(r"<strong>(.*?)</strong>", r"**\1**", t, flags=re.S)
    t = re.sub(r"<i>(.*?)</i>", r"*\1*", t, flags=re.S)
    t = re.sub(r"<em>(.*?)</em>", r"*\1*", t, flags=re.S)
    t = re.sub(r"<code>(.*?)</code>", r"`\1`", t, flags=re.S)
    t = re.sub(r"<a\s+[^>]*?href=\"([^\"]+)\"[^>]*>(.*?)</a>", r"[\2](\1)", t, flags=re.S)
    t = re.sub(r"<a\s+[^>]*?href=([^\s\">]+)[^>]*>(.*?)</a>", r"[\2](\1)", t, flags=re.S)
    t = re.sub(r"</?(?:center|div|span|p|small|sup|sub|u|font|section|br)\b[^>]*>", "", t)

    # Markdown 图片 ![...](./img/xx.png) -> 本地 assets 相对路径
    def md_img(m):
        alt, url = m.group(1), m.group(2)
        if url.startswith(("http://", "https://", "data:", "../assets/")):
            return m.group(0)
        return f"![{alt}]({store.resolve(url)})"

    t = re.sub(r"!\[([^\]]*)\]\(([^)\s]+)\)", md_img, t)

    # 原笔记里 <center> 包裹的图片常带 Tab 缩进, 会被 Markdown 当成代码块, 去掉之
    t = re.sub(r"(?m)^[ \t]+(!\[[^\]]*\]\([^)]+\))[ \t]*$", r"\1", t)
    t = re.sub(r"(?m)^[ \t]+Image: (\S+)[ \t]*$", r"Image: \1", t)
    return t


def convert_markdown(text, store):
    """对代码围栏之外的文本做 HTML 清理, 返回 Markdown。"""
    parts = re.split(r"(```[\s\S]*?```)", text)
    out = []
    for p in parts:
        out.append(p if p.startswith("```") else html_to_md(p, store))
    return "".join(out)


def strip_toc(text):
    """去掉原笔记自带的 Table of Contents 区段。"""
    lines = text.split("\n")
    out, i, n = [], 0, len(lines)
    toc_start = re.compile(r"^\s*(?:#{1,6}\s*)?\*{0,2}Table of Contents\*{0,2}:?\s*\*{0,2}\s*$", re.I)
    while i < n:
        if toc_start.match(lines[i]):
            j = i + 1
            seen_list = False
            while j < n:
                ln = lines[j]
                if re.match(r"^\s*- \[", ln):
                    seen_list = True
                    j += 1
                elif ln.strip() == "" or ln.strip() == "---" or ln.strip().startswith("<!--"):
                    j += 1
                elif (not seen_list) and ln.lstrip().startswith(">"):
                    j += 1  # 双语版 ToC 标题下的中文引用行
                else:
                    break
            i = j
            continue
        out.append(lines[i])
        i += 1
    return "\n".join(out)


def normalize(text):
    text = text.replace("\r\n", "\n").replace("\r", "\n")
    text = re.sub(r"[ \t]+\n", lambda m: "  \n" if m.group(0).startswith("  ") else "\n", text)
    text = re.sub(r"\n{3,}", "\n\n", text)
    return text.strip() + "\n"


def notebook_to_markdown(nb_path, store):
    nb = json.loads(Path(nb_path).read_text(encoding="utf-8"))
    pieces = []
    for cell in nb["cells"]:
        src = "".join(cell["source"]) if isinstance(cell["source"], list) else cell["source"]
        if cell["cell_type"] == "markdown":
            # notebook 内嵌附件图片 (attachment:xxx.png) 落到 assets/
            for name, val in (cell.get("attachments") or {}).items():
                raw = base64.b64decode(next(iter(val.values())))
                fname = f"{store.slug}-att-{name}"
                (ASSETS_DIR / fname).write_bytes(raw)
                store.used[fname] = True
                src = src.replace(f"attachment:{name}", f"../assets/{fname}")
            pieces.append(convert_markdown(src, store))
        elif cell["cell_type"] == "code":
            lines = [ln for ln in src.rstrip().split("\n") if not ln.strip().startswith("%")]
            code = "\n".join(lines).rstrip()
            if not code.strip():
                continue
            pieces.append("```python\n" + code + "\n```")
    return "\n\n".join(pieces)


def split_sections(text):
    """按 ## / ### 切块, 返回 (preamble, [{heading, body, level}])。"""
    lines = text.split("\n")
    in_fence = False
    preamble, sections, cur = [], [], None
    for ln in lines:
        if ln.strip().startswith("```"):
            in_fence = not in_fence
        if not in_fence:
            m = re.match(r"^(#{2,4})\s+(.+?)\s*$", ln)
            if m:
                if cur:
                    sections.append(cur)
                cur = {"heading": m.group(2).strip(), "level": len(m.group(1)), "body": []}
                continue
        if cur is None:
            preamble.append(ln)
        else:
            cur["body"].append(ln)
    if cur:
        sections.append(cur)
    return "\n".join(preamble), sections


def demote_subheadings(body):
    """block 标题已用 ## , 正文里的 #### / ##### 上移一级。"""
    out = []
    in_fence = False
    for ln in body.split("\n"):
        if ln.strip().startswith("```"):
            in_fence = not in_fence
        if not in_fence:
            if ln.startswith("###### "):
                ln = "##### " + ln[7:]
            elif ln.startswith("##### "):
                ln = "#### " + ln[6:]
        out.append(ln)
    return "\n".join(out)


def clean_preamble(preamble):
    """去掉 H1 标题、引用行, 保留资料链接。"""
    out = []
    for ln in preamble.split("\n"):
        if re.match(r"^#\s+", ln):
            continue
        if ln.strip().startswith(">"):
            continue
        out.append(ln)
    return "\n".join(out).strip()


def build_note(ch, source_dir):
    slug = ch["slug"]
    src_path = source_dir / ch["src"]
    store = ImageStore(slug, src_path.parent)

    if src_path.suffix == ".ipynb":
        raw = notebook_to_markdown(src_path, store)
    else:
        raw = convert_markdown(src_path.read_text(encoding="utf-8"), store)

    raw = strip_toc(raw)
    raw = normalize(raw)
    preamble, sections = split_sections(raw)

    parts = []
    pre = clean_preamble(preamble)
    if pre and re.search(r"\[.+\]\(.+\)", pre):
        parts.append(("00", "课程视频与资料", pre, 1))

    idx = 1
    for sec in sections:
        body = demote_subheadings("\n".join(sec["body"])).strip()
        parts.append((f"{idx:02d}", sec["heading"], body, sec["level"]))
        idx += 1

    lines = [
        "---",
        f"id: {ch['id']}",
        f"book_id: {BOOK_ID}",
        f"title: {ch['title']}",
        f"kind: {ch['kind']}",
        f"status: {ch['status']}",
        "version: 1",
        f"updated: {TODAY}",
        "---",
        "",
        f"# {ch['title']}",
        "",
        f"> {ch['intro']}",
        "",
    ]
    for num, heading, body, level in parts:
        lines.append(f"<!-- block: {slug}-{num} -->")
        lines.append(f"## {num} · {heading}")
        lines.append("")
        if body:
            lines.append(body)
            lines.append("")
    out = "\n".join(lines)
    out = re.sub(r"\n{3,}", "\n\n", out).rstrip() + "\n"

    NOTES_DIR.mkdir(parents=True, exist_ok=True)
    (NOTES_DIR / f"{ch['number']}-{slug}.md").write_text(out, encoding="utf-8")

    return {
        "id": ch["id"],
        "file": f"notes/{ch['number']}-{slug}.md",
        "title": ch["title"],
        "label": ch["label"],
        "display_title": ch["display_title"],
        "summary": ch["summary"],
        "status": ch["status"],
        "version": 1,
        "reading_boundary": ch["boundary"],
    }


OVERVIEW = r"""---
id: zth-overview
book_id: zero-to-hero
title: 全书概览：从零到英雄的神经网络之路
kind: overview
status: 课程总览与阅读地图
version: 1
updated: 2026-12-18
---

# 从零到英雄：神经网络之路

> 全书概览：这门课从一条导数公式开始，一步步搭出自动微分引擎、多层感知机，直到从零复现 GPT-2。本页是阅读地图与双语约定。

<!-- block: zth-overview-01 -->
## 01 · 这门课是什么

**Neural Networks: Zero to Hero** 是 Andrej Karpathy 的系列课程：不调用现成框架，一行一行从零写出神经网络，再把它训练起来。九个课时连成一条完整的路径——从手写自动微分引擎（micrograd），到用字符级语言模型搭出 MLP、BatchNorm、WaveNet，再到从零实现 GPT、分词器和 GPT-2（124M）。

**这是一门"动手写"的课。** 几乎每个概念都会落成代码，而每段代码都尽量用最少的抽象来写，方便你逐行看懂。

> **English**: *Neural Networks: Zero to Hero* is Andrej Karpathy's series that builds neural networks from scratch — starting from a tiny autograd engine (micrograd), moving through MLPs, BatchNorm and WaveNet, and ending with a from-scratch GPT, tokenizer, and GPT-2 (124M).

<!-- block: zth-overview-02 -->
## 02 · 阅读地图

全书共 15 篇：1 篇总览 + 9 节课 + 2 篇通识 + 3 场演讲。前九篇是"从零到英雄"的主线，建议按顺序读。

| 篇目 | 主题 | 对照状态 |
| --- | --- | --- |
| [N001 · 手写 Micrograd](#/read/zth-n001-micrograd) | 导数、链式法则、自动微分引擎 | 双语 |
| [N002 · Makemore 1](#/read/zth-n002-makemore) | 双字模型、交叉熵损失、采样 | 双语 |
| [N003 · Makemore 2 · MLP](#/read/zth-n003-makemore-mlp) | 嵌入层、隐藏层、大词表训练 | 双语 |
| [N004 · Makemore 3](#/read/zth-n004-activations-batchnorm) | 激活函数、梯度诊断、BatchNorm | 双语 |
| [N005 · Makemore 4](#/read/zth-n005-backprop-ninja) | 手工反向传播每一层 | 双语 |
| [N006 · Makemore 5](#/read/zth-n006-wavenet) | 分层合并、膨胀因果卷积、FlattenConsecutive | 双语 |
| [N007 · GPT From Scratch](#/read/zth-n007-gpt-from-scratch) | 自注意力、位置编码、生成文本 | 双语 |
| [N008 · GPT Tokenizer](#/read/zth-n008-tokenizer) | BPE 分词器与它的坑 | 双语 |
| [N009 · Reproducing GPT-2](#/read/zth-n009-reproducing-gpt2) | 复现 124M 参数的 GPT-2 | 双语 |
| [G001 · Deep Dive into LLMs](#/read/zth-g001-deep-dive-llms) | 预训练、后训练、推理模型全景 | 双语 |
| [G002 · How I Use LLMs](#/read/zth-g002-how-i-use-llms) | 日常使用大模型的方法与工作流 | 双语 |
| [T001 · State of GPT](#/read/zth-t001-state-of-gpt) | 预训练 → SFT → RM → RL 全流程 | 双语 |
| [T002 · Intro to LLMs](#/read/zth-t002-intro-to-llms) | 大语言模型入门一小时 | 双语 |
| [T003 · Software in the era of AI](#/read/zth-t003-software-era-ai) | 软件 3.0 与提示词编程 | 双语 |

<!-- block: zth-overview-03 -->
## 03 · 怎么读这本对照笔记

**先读英文，再看中文。** 已双语的章节中，英文原文一字未改，中文译文以引用块（左侧竖线）紧跟在对应段落后面。遇到卡住的长句再对照中文，效果远好于直接读译文。

**代码注释同样双语。** 独占整行的英文注释下方会跟一行中文；写在代码行末尾的注释保持英文原样，不破坏代码排版。代码块可以直接复制到 Jupyter 里运行。

**术语先查术语表。** 这份双语笔记配套一份术语表 `GLOSSARY.md`（在 nn-zero-to-hero-notes 仓库内），包含微积分、自动微分、神经网络、训练、工程五类术语，以及从原文摘出的地道英文表达。

> **English**: Read the English first, then check the Chinese translation block below it. Code comments are bilingual for stand-alone comment lines; inline end-of-line comments stay in English.

<!-- block: zth-overview-04 -->
## 04 · 学习路线建议

1. **N001 → N002 → N003**：先把自动微分引擎吃透，再搭出第一个语言模型和 MLP。
2. **N004 → N005**：这两讲回答"为什么网络训不起来"和"反向传播到底怎么手算"，是理解训练的关键。
3. **N006 → N007**：从 WaveNet 过渡到 Transformer，N007 是全书的转折点。
4. **N008 → N009**：分词器与 GPT-2 复现，把前面的组件组装成一个真实的大模型。

> 时间不够的话，先把 N001、N004、N005 和 N007 读通；G001 和 T001 适合作为概念全景。
"""


def write_overview():
    (NOTES_DIR / "00-overview.md").write_text(OVERVIEW.strip() + "\n", encoding="utf-8")
    return {
        "id": "zth-overview",
        "file": "notes/00-overview.md",
        "title": "全书概览：从零到英雄的神经网络之路",
        "label": "全书概览",
        "display_title": "从零到英雄\n课程总览与阅读地图",
        "summary": "九课主线 · 两篇通识 · 三场演讲 · 中英对照阅读路线",
        "status": "课程总览与阅读地图",
        "version": 1,
        "reading_boundary": "基于课程目录与各章笔记整理：说明这本书的阅读顺序、双语约定与学习路线。",
    }


def write_book_json(notes):
    parts = []
    for ch in CHAPTERS:
        parts.append({
            "title": ch["title"],
            "note_id": ch["id"],
            "status": ch["status"],
        })
    meta = {
        "id": BOOK_ID,
        "title": "神经网络：从零到英雄",
        "author": "Andrej Karpathy",
        "category": "深度学习 / 课程笔记",
        "description": "从一条导数公式出发，手写自动微分引擎、多层感知机，直到从零复现 GPT-2。\n中英对照笔记，把这门课读透，也把英语练起来。",
        "cover_asset": "cover.svg",
        "cover_title": "从零到\n英雄",
        "cover_alt": "课程笔记封面示意",
        "reading_progress": "全 14 章均已双语对照",
        "parts": parts,
        "notes": notes,
    }
    (BOOK_DIR / "book.json").write_text(json.dumps(meta, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--source", default=str(DEFAULT_SOURCE))
    ap.add_argument("--dry-run", action="store_true")
    args = ap.parse_args()
    source_dir = Path(args.source)

    if not source_dir.exists():
        raise SystemExit(f"源目录不存在: {source_dir}")

    NOTES_DIR.mkdir(parents=True, exist_ok=True)
    ASSETS_DIR.mkdir(parents=True, exist_ok=True)
    # 清掉上次生成的章节笔记（保留 cover.svg 与概览）
    for f in NOTES_DIR.glob("*.md"):
        f.unlink()

    notes = [write_overview()]
    for i, ch in enumerate(CHAPTERS, start=1):
        ch["number"] = f"{i:02d}"
        print(f"[{ch['number']}] {ch['slug']} <- {ch['src']}")
        notes.append(build_note(ch, source_dir))

    write_book_json(notes)
    print(f"\n完成: {BOOK_DIR}")
    print(f"  notes: {len(notes)} 篇")
    print(f"  assets: {len(list(ASSETS_DIR.glob('*')))} 个文件")


if __name__ == "__main__":
    main()

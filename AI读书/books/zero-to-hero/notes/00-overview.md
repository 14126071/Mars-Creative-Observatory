---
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
| [G001 · Deep Dive into LLMs](#/read/zth-g001-deep-dive-llms) | 预训练、后训练、推理模型全景 | 英文原稿 |
| [G002 · How I Use LLMs](#/read/zth-g002-how-i-use-llms) | 日常使用大模型的方法与工作流 | 英文原稿 |
| [T001 · State of GPT](#/read/zth-t001-state-of-gpt) | 预训练 → SFT → RM → RL 全流程 | 英文原稿 |
| [T002 · Intro to LLMs](#/read/zth-t002-intro-to-llms) | 大语言模型入门一小时 | 英文原稿 |
| [T003 · Software in the era of AI](#/read/zth-t003-software-era-ai) | 软件 3.0 与提示词编程 | 英文原稿 |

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

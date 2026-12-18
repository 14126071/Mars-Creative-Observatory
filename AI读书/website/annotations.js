// 阅读划线批注
// 数据保存在 localStorage；在本地预览服务下还会同步写入 AI读书/website/annotations.json，
// 这样重新构建并发布到 GitHub Pages 之后，划线与评论依然保留。

const KEY = 'paper.annotations.v1';
export const COLORS = [
  { id: 'yellow', label: '暖黄' },
  { id: 'green', label: '青绿' },
  { id: 'blue', label: '湖蓝' },
  { id: 'pink', label: '绯粉' },
];

let data = readLocal(); // { [noteId]: [annotation, ...] } | null（null 表示本地还没有任何记录）
let readyPromise = null;
let currentNote = null;
let currentBook = null;
let currentCtx = null;
let pendingSelection = null;
let activeId = null;
let abortController = null;
let toolbar, popover, drawer, backdrop, fab;
let pageState = null;

const uid = () => 'a' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
const fmtDate = (iso) => {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '';
  return `${d.getFullYear()}.${String(d.getMonth() + 1).padStart(2, '0')}.${String(d.getDate()).padStart(2, '0')}`;
};
const escAttr = (v) => String(v).replace(/["\\]/g, '\\$&');
const plain = (s) => String(s == null ? '' : s);

function normalize(obj) {
  const out = {};
  if (!obj || typeof obj !== 'object') return out;
  for (const [nid, list] of Object.entries(obj)) {
    if (!Array.isArray(list)) continue;
    const arr = [];
    for (const a of list) {
      if (!a || typeof a !== 'object' || typeof a.id !== 'string' || !Array.isArray(a.segments)) continue;
      const segs = a.segments
        .filter((s) => s && typeof s.block === 'string' && Number.isFinite(Number(s.start)) && Number.isFinite(Number(s.end)) && Number(s.end) > Number(s.start))
        .map((s) => ({ block: s.block, start: Math.max(0, Math.floor(Number(s.start))), end: Math.floor(Number(s.end)), quote: plain(s.quote) }));
      if (!segs.length) continue;
      arr.push({
        id: a.id,
        color: COLORS.some((c) => c.id === a.color) ? a.color : 'yellow',
        comment: typeof a.comment === 'string' ? a.comment : '',
        createdAt: a.createdAt || new Date().toISOString(),
        updatedAt: a.updatedAt || a.createdAt || new Date().toISOString(),
        segments: segs,
      });
    }
    if (arr.length) out[nid] = arr;
  }
  return out;
}

function readLocal() {
  try {
    const raw = localStorage.getItem(KEY);
    if (raw == null) return null;
    return normalize(JSON.parse(raw));
  } catch {
    return null;
  }
}

function writeLocal() {
  try {
    localStorage.setItem(KEY, JSON.stringify(data || {}));
  } catch { /* 隐私模式或存储已满时忽略 */ }
}

async function loadSeed() {
  let seed = null;
  try {
    const r = await fetch('./annotations.json', { cache: 'no-store' });
    if (r.ok) {
      const j = await r.json();
      seed = normalize(j && j.annotations ? j.annotations : j);
    }
  } catch { /* 无种子文件也可以正常使用 */ }
  if (data === null) {
    data = seed || {};
    if (seed) writeLocal();
    return;
  }
  if (seed) {
    let changed = false;
    for (const [nid, arr] of Object.entries(seed)) {
      const list = data[nid] || (data[nid] = []);
      for (const ann of arr) {
        if (!list.some((x) => x.id === ann.id)) {
          list.push(ann);
          changed = true;
        }
      }
    }
    if (changed) writeLocal();
  }
}

export function ready() {
  if (!readyPromise) readyPromise = loadSeed().then(() => { if (!data) data = {}; });
  return readyPromise;
}

function persist() {
  if (!data) data = {};
  writeLocal();
  // 本地预览服务实现了这个写入接口；静态站点上返回 404/405，忽略即可。
  fetch('/api/paper-annotations', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ annotations: data }),
  }).catch(() => {});
}

function noteMarks(noteId) {
  return (data && Array.isArray(data[noteId]) && data[noteId]) || [];
}

function findAnn(id, noteId = currentNote && currentNote.id) {
  return noteMarks(noteId).find((a) => a.id === id) || null;
}

function sortedMarks(note) {
  const order = new Map((note.blocks || []).map((b, i) => [b.id, i]));
  const pos = (ann) => {
    const seg = ann.segments[0] || { block: '', start: 0 };
    return [order.has(seg.block) ? order.get(seg.block) : 9999, seg.start || 0];
  };
  return noteMarks(note.id).slice().sort((a, b) => {
    const pa = pos(a), pb = pos(b);
    return pa[0] - pb[0] || pa[1] - pb[1] || String(a.createdAt).localeCompare(String(b.createdAt));
  });
}

/* ------------------------------------------------ 文本偏移与高亮渲染 */

function visibleTextNodes(block) {
  const nodes = [];
  if (!block) return nodes;
  const walker = document.createTreeWalker(block, NodeFilter.SHOW_TEXT, {
    acceptNode(node) {
      const p = node.parentElement;
      if (!p) return NodeFilter.FILTER_REJECT;
      if (p.closest('.katex-mathml')) return NodeFilter.FILTER_REJECT;
      if (p.closest('script,style,noscript,textarea')) return NodeFilter.FILTER_REJECT;
      return NodeFilter.FILTER_ACCEPT;
    },
  });
  while (walker.nextNode()) nodes.push(walker.currentNode);
  return nodes;
}

function blockText(block) {
  return visibleTextNodes(block).map((n) => n.nodeValue).join('');
}

function offsetAt(block, node, offset) {
  const nodes = visibleTextNodes(block);
  if (node.nodeType === Node.TEXT_NODE) {
    let acc = 0;
    for (const tn of nodes) {
      if (tn === node) return acc + Math.min(offset, tn.nodeValue.length);
      acc += tn.nodeValue.length;
    }
    return null;
  }
  let br;
  try {
    br = document.createRange();
    br.setStart(node, offset);
    br.collapse(true);
  } catch {
    return null;
  }
  let acc = 0;
  for (const tn of nodes) {
    let pos = 1;
    try {
      pos = br.comparePoint(tn, tn.nodeValue.length);
    } catch { pos = 1; }
    if (pos <= 0) acc += tn.nodeValue.length;
    else break;
  }
  return acc;
}

function selectionToSegments(range, article) {
  const segs = [];
  for (const sec of article.querySelectorAll('[data-block]')) {
    if (!range.intersectsNode(sec)) continue;
    const txt = blockText(sec);
    if (!txt) continue;
    let s = sec.contains(range.startContainer) ? offsetAt(sec, range.startContainer, range.startOffset) : 0;
    let e = sec.contains(range.endContainer) ? offsetAt(sec, range.endContainer, range.endOffset) : txt.length;
    if (s == null) s = 0;
    if (e == null) e = txt.length;
    s = Math.max(0, Math.min(s, txt.length));
    e = Math.max(0, Math.min(e, txt.length));
    if (e <= s) continue;
    const quote = txt.slice(s, e).replace(/\s+/g, ' ').trim();
    if (!quote) continue;
    segs.push({ block: sec.dataset.block, start: s, end: e, quote });
  }
  return segs;
}

function unwrapHighlights(article) {
  article.querySelectorAll('mark.hl').forEach((m) => {
    const parent = m.parentNode;
    if (!parent) return;
    while (m.firstChild) parent.insertBefore(m.firstChild, m);
    parent.removeChild(m);
  });
  article.normalize();
}

function wrapSegment(block, start, end, ann) {
  let acc = 0;
  for (const tn of visibleTextNodes(block)) {
    const len = tn.nodeValue.length;
    const nStart = acc;
    const nEnd = acc + len;
    acc = nEnd;
    const s = Math.max(start, nStart);
    const e = Math.min(end, nEnd);
    if (e <= s) continue;
    let node = tn;
    const localS = s - nStart;
    const localE = e - nStart;
    if (localS > 0) node = node.splitText(localS);
    const segLen = localE - localS;
    if (segLen < node.nodeValue.length) node.splitText(segLen);
    const mark = document.createElement('mark');
    mark.className = 'hl hl-' + ann.color;
    mark.dataset.ann = ann.id;
    mark.title = '点击查看划线批注';
    mark.tabIndex = 0;
    node.parentNode.insertBefore(mark, node);
    mark.appendChild(node);
  }
}

function applyHighlights() {
  const article = document.querySelector('.article');
  if (!article || !currentNote) return;
  unwrapHighlights(article);
  const byBlock = new Map();
  for (const ann of noteMarks(currentNote.id)) {
    for (const seg of ann.segments) {
      if (!byBlock.has(seg.block)) byBlock.set(seg.block, []);
      byBlock.get(seg.block).push({ ann, seg });
    }
  }
  for (const [blockId, items] of byBlock) {
    const block = article.querySelector(`[data-block="${escAttr(blockId)}"]`);
    if (!block) continue;
    items.sort((a, b) => a.seg.start - b.seg.start || a.seg.end - b.seg.end);
    for (const { ann, seg } of items) wrapSegment(block, seg.start, seg.end, ann);
  }
}

/* ------------------------------------------------ UI 组件 */

function marksInArticle(id) {
  return [...document.querySelectorAll(`.article mark.hl[data-ann="${escAttr(id)}"]`)].map((m) => m);
}

function ensureUi() {
  if (toolbar) return;
  toolbar = document.createElement('div');
  toolbar.id = 'hl-toolbar';
  toolbar.className = 'hl-toolbar';
  toolbar.hidden = true;
  toolbar.setAttribute('role', 'toolbar');
  toolbar.setAttribute('aria-label', '划线批注');
  toolbar.innerHTML =
    `<div class="hl-swatches">${COLORS.map((c) => `<button type="button" class="hl-swatch hl-${c.id}" data-color="${c.id}" title="${c.label}划线" aria-label="${c.label}划线"></button>`).join('')}</div>` +
    `<span class="hl-tool-sep"></span><button type="button" class="hl-comment-trigger" data-action="comment">✎ 写心得</button>`;
  document.body.appendChild(toolbar);

  popover = document.createElement('div');
  popover.id = 'hl-popover';
  popover.className = 'hl-popover';
  popover.hidden = true;
  popover.setAttribute('role', 'dialog');
  popover.setAttribute('aria-label', '划线批注');
  popover.innerHTML =
    `<div class="hl-pop-head"><span class="hl-pop-title">划线批注</span><button type="button" class="hl-pop-close" aria-label="关闭">×</button></div>` +
    `<blockquote class="hl-quote"></blockquote>` +
    `<textarea class="hl-comment" rows="3" placeholder="写下此刻的理解与心得…"></textarea>` +
    `<div class="hl-pop-foot"><div class="hl-pop-colors">${COLORS.map((c) => `<button type="button" class="hl-swatch hl-${c.id}" data-color="${c.id}" title="${c.label}" aria-label="${c.label}"></button>`).join('')}</div>` +
    `<div class="hl-pop-actions"><button type="button" class="hl-delete">删除</button><button type="button" class="hl-save">保存</button></div></div>`;
  document.body.appendChild(popover);

  backdrop = document.createElement('div');
  backdrop.className = 'marks-backdrop';
  backdrop.hidden = true;
  document.body.appendChild(backdrop);

  drawer = document.createElement('aside');
  drawer.id = 'marks-drawer';
  drawer.className = 'marks-drawer';
  drawer.hidden = true;
  drawer.setAttribute('aria-label', '本篇划线批注');
  document.body.appendChild(drawer);

  fab = document.createElement('button');
  fab.id = 'marks-fab';
  fab.type = 'button';
  fab.className = 'marks-fab';
  fab.hidden = true;
  fab.setAttribute('aria-label', '打开本篇划线批注');
  fab.innerHTML = `<span class="marks-fab-icon" aria-hidden="true">✎</span><span>批注</span><b data-marks-count>0</b>`;
  document.body.appendChild(fab);

  toolbar.addEventListener('mousedown', (e) => e.preventDefault());
  toolbar.addEventListener('click', (e) => {
    const btn = e.target.closest('[data-color],[data-action]');
    if (!btn) return;
    createFromSelection(btn.dataset.color || 'yellow');
  });

  popover.querySelector('.hl-pop-close').addEventListener('click', () => closePopover(true));
  popover.querySelector('.hl-save').addEventListener('click', () => saveActive());
  popover.querySelector('.hl-delete').addEventListener('click', () => deleteActive());
  popover.querySelectorAll('.hl-swatch').forEach((btn) => btn.addEventListener('click', () => setActiveColor(btn.dataset.color)));

  fab.addEventListener('click', () => toggleDrawer());
  backdrop.addEventListener('click', () => toggleDrawer(false));

  drawer.addEventListener('click', (e) => {
    if (e.target.closest('.marks-drawer-close')) { toggleDrawer(false); return; }
    const item = e.target.closest('.mark-item');
    if (!item) return;
    const id = item.dataset.id;
    if (e.target.closest('[data-del]')) { deleteAnn(id); return; }
    if (e.target.closest('[data-edit]')) { toggleDrawer(false); openPopover(id); return; }
    if (e.target.closest('[data-goto]') || !e.target.closest('button')) {
      toggleDrawer(false);
      focusAnnotation(id);
    }
  });
}

function updateCounts() {
  const count = currentNote ? noteMarks(currentNote.id).length : 0;
  document.querySelectorAll('[data-marks-count]').forEach((el) => { el.textContent = String(count); });
}

function showToolbar(rect) {
  toolbar.hidden = false;
  const tb = toolbar.getBoundingClientRect();
  const margin = 8;
  const vw = innerWidth, vh = innerHeight;
  let left = Math.min(Math.max(margin, rect.left + rect.width / 2 - tb.width / 2), vw - tb.width - margin);
  let top = rect.top - tb.height - 10;
  if (top < margin) top = rect.bottom + 10;
  top = Math.min(Math.max(margin, top), Math.max(margin, vh - tb.height - margin));
  toolbar.style.left = Math.max(margin, left) + 'px';
  toolbar.style.top = top + 'px';
}

function hideToolbar() {
  if (toolbar) toolbar.hidden = true;
  pendingSelection = null;
}

function positionPopover(mark) {
  if (!popover || popover.hidden) return;
  let rect;
  if (mark && mark.getBoundingClientRect) rect = mark.getBoundingClientRect();
  else {
    const first = marksInArticle(activeId)[0];
    if (first) rect = first.getBoundingClientRect();
  }
  if (!rect) return;
  const pr = popover.getBoundingClientRect();
  const margin = 10;
  const vw = innerWidth, vh = innerHeight;
  const left = Math.min(Math.max(margin, rect.left), Math.max(margin, vw - pr.width - margin));
  let top = rect.bottom + 10;
  if (top + pr.height > vh - margin) {
    const above = rect.top - pr.height - 10;
    top = above > margin ? above : Math.max(margin, vh - pr.height - margin);
  }
  top = Math.min(Math.max(margin, top), Math.max(margin, vh - pr.height - margin));
  popover.style.left = left + 'px';
  popover.style.top = top + 'px';
}

function clearActiveMarks() {
  document.querySelectorAll('.article mark.hl.active').forEach((m) => m.classList.remove('active'));
}

function openPopover(id, mark) {
  const ann = findAnn(id);
  if (!ann) return;
  activeId = id;
  popover.querySelector('.hl-quote').textContent = ann.segments.map((s) => s.quote).filter(Boolean).join(' … ');
  const ta = popover.querySelector('.hl-comment');
  ta.value = ann.comment || '';
  popover.querySelectorAll('.hl-pop-colors .hl-swatch').forEach((b) => b.classList.toggle('selected', b.dataset.color === ann.color));
  popover.hidden = false;
  clearActiveMarks();
  marksInArticle(id).forEach((m) => m.classList.add('active'));
  positionPopover(mark);
  ta.focus({ preventScroll: true });
  ta.setSelectionRange(ta.value.length, ta.value.length);
}

function closePopover(saveIfChanged = true) {
  if (!popover || popover.hidden) return;
  const ann = activeId ? findAnn(activeId) : null;
  if (ann && saveIfChanged) {
    const v = popover.querySelector('.hl-comment').value.trim();
    if (v !== ann.comment) {
      ann.comment = v;
      ann.updatedAt = new Date().toISOString();
      persist();
      renderDrawer();
    }
  }
  popover.hidden = true;
  clearActiveMarks();
  activeId = null;
}

function saveActive() {
  const ann = activeId ? findAnn(activeId) : null;
  if (!ann) return;
  const v = popover.querySelector('.hl-comment').value.trim();
  ann.comment = v;
  ann.updatedAt = new Date().toISOString();
  persist();
  renderDrawer();
  updateCounts();
  closePopover(false);
  if (currentCtx) currentCtx.notify(v ? '批注已保存' : '划线已保存');
}

function setActiveColor(color) {
  const ann = activeId ? findAnn(activeId) : null;
  if (!ann || !COLORS.some((c) => c.id === color)) return;
  ann.color = color;
  ann.updatedAt = new Date().toISOString();
  persist();
  applyHighlights();
  popover.querySelectorAll('.hl-pop-colors .hl-swatch').forEach((b) => b.classList.toggle('selected', b.dataset.color === color));
  clearActiveMarks();
  marksInArticle(ann.id).forEach((m) => m.classList.add('active'));
  positionPopover();
  renderDrawer();
}

function deleteActive() {
  if (activeId) deleteAnn(activeId);
}

function deleteAnn(id) {
  if (!currentNote) return;
  data[currentNote.id] = noteMarks(currentNote.id).filter((a) => a.id !== id);
  if (!data[currentNote.id].length) delete data[currentNote.id];
  persist();
  if (activeId === id) {
    popover.hidden = true;
    clearActiveMarks();
    activeId = null;
  }
  applyHighlights();
  renderDrawer();
  updateCounts();
  if (currentCtx) currentCtx.notify('已删除划线批注');
}

function createFromSelection(color) {
  if (!pendingSelection || !pendingSelection.segments.length || !currentNote) return;
  const now = new Date().toISOString();
  const ann = {
    id: uid(),
    color: COLORS.some((c) => c.id === color) ? color : 'yellow',
    comment: '',
    createdAt: now,
    updatedAt: now,
    segments: pendingSelection.segments,
  };
  if (!data) data = {};
  if (!data[currentNote.id]) data[currentNote.id] = [];
  data[currentNote.id].push(ann);
  pendingSelection = null;
  hideToolbar();
  try { window.getSelection()?.removeAllRanges(); } catch {}
  persist();
  applyHighlights();
  updateCounts();
  renderDrawer();
  openPopover(ann.id);
  if (currentCtx) currentCtx.notify('已划线，写下此刻的心得吧');
}

function flash(id) {
  marksInArticle(id).forEach((m) => {
    m.classList.add('flash');
    setTimeout(() => m.classList.remove('flash'), 1600);
  });
}

export function focusAnnotation(id) {
  const ann = findAnn(id);
  if (!ann) return;
  const seg = ann.segments[0];
  const mark = marksInArticle(id)[0];
  if (mark) {
    mark.scrollIntoView({ block: 'center' });
  } else if (seg) {
    const block = document.querySelector(`.article [data-block="${escAttr(seg.block)}"]`);
    block?.scrollIntoView({ block: 'start' });
  }
  flash(id);
  openPopover(id, mark);
}

/* ------------------------------------------------ 批注侧栏 */

function markItemHtml(ann, note, esc) {
  const where = (() => {
    const seg = ann.segments[0];
    const b = seg && (note.blocks || []).find((x) => x.id === seg.block);
    return b ? b.title.replace(/^\d+ · /, '') : (seg ? seg.block : '');
  })();
  const comment = ann.comment
    ? esc(ann.comment).replace(/\n/g, '<br>')
    : '<span class="mark-muted">（只划了线，还没有写评论）</span>';
  const quote = ann.segments.map((s) => s.quote).filter(Boolean).join(' … ');
  return `<article class="mark-item" data-id="${esc(ann.id)}">
    <div class="mark-item-head"><span class="mark-dot hl-${ann.color}"></span><span class="mark-where">${esc(where)}</span><time>${esc(fmtDate(ann.createdAt))}</time></div>
    <blockquote class="mark-quote">${esc(quote.length > 130 ? quote.slice(0, 130) + '…' : quote)}</blockquote>
    <p class="mark-comment">${comment}</p>
    <div class="mark-item-foot"><button type="button" data-goto>回到原文 ↗</button><button type="button" data-edit>编辑</button><button type="button" data-del>删除</button></div>
  </article>`;
}

function renderDrawer() {
  if (!drawer) return;
  updateCounts();
  if (drawer.hidden || !currentNote) return;
  const esc = currentCtx ? currentCtx.esc : (s) => String(s);
  const list = sortedMarks(currentNote);
  drawer.innerHTML =
    `<div class="marks-drawer-head"><div><p class="nav-label">MARKS &amp; NOTES</p><h2>本篇划线批注 <small>${list.length} 条</small></h2></div><button type="button" class="marks-drawer-close" aria-label="关闭批注栏">×</button></div>` +
    `<div class="marks-drawer-list">${list.length ? list.map((ann) => markItemHtml(ann, currentNote, esc)).join('') : '<div class="marks-empty"><strong>还没有划线。</strong><br>在正文里选中一句话，给它划线，再写下此刻的心得。</div>'}</div>`;
}

export function toggleDrawer(force) {
  if (!drawer) return;
  const open = force === undefined ? drawer.hidden : force;
  drawer.hidden = !open;
  backdrop.hidden = !open;
  if (fab) {
    fab.classList.toggle('open', open);
    fab.setAttribute('aria-expanded', String(open));
  }
  if (open) renderDrawer();
}

/* ------------------------------------------------ 阅读器挂载 */

function captureSelection() {
  if (!currentNote) return;
  const sel = window.getSelection();
  if (!sel || sel.isCollapsed || !sel.rangeCount) { hideToolbar(); return; }
  const range = sel.getRangeAt(0);
  const article = document.querySelector('.article');
  if (!article || !article.contains(range.commonAncestorContainer)) { hideToolbar(); return; }
  const segments = selectionToSegments(range, article);
  if (!segments.length) { hideToolbar(); return; }
  pendingSelection = { segments };
  showToolbar(range.getBoundingClientRect());
}

export function mount({ note, book, esc, notify }) {
  unmount();
  ensureUi();
  currentNote = note;
  currentBook = book || null;
  currentCtx = { note, book, esc, notify };
  fab.hidden = false;
  fab.setAttribute('aria-expanded', 'false');
  abortController = new AbortController();
  const { signal } = abortController;
  applyHighlights();
  updateCounts();

  document.addEventListener('mouseup', (e) => {
    if (e.target.closest && e.target.closest('#hl-toolbar,#hl-popover,#marks-drawer,#marks-fab')) return;
    setTimeout(captureSelection, 0);
  }, { signal });
  document.addEventListener('touchend', (e) => {
    if (e.target.closest && e.target.closest('#hl-toolbar,#hl-popover,#marks-drawer,#marks-fab')) return;
    setTimeout(captureSelection, 60);
  }, { signal });
  document.addEventListener('mousedown', (e) => {
    const t = e.target;
    if (popover && !popover.hidden && !(t.closest && (t.closest('#hl-popover') || t.closest('mark.hl')))) closePopover(true);
    if (toolbar && !toolbar.hidden && !(t.closest && t.closest('#hl-toolbar'))) hideToolbar();
    if (drawer && !drawer.hidden && !(t.closest && (t.closest('#marks-drawer') || t.closest('#marks-fab') || t.closest('#marks-button')))) toggleDrawer(false);
  }, { signal });
  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') {
      if (popover && !popover.hidden) { closePopover(true); e.stopPropagation(); }
      else if (drawer && !drawer.hidden) toggleDrawer(false);
      else if (toolbar && !toolbar.hidden) hideToolbar();
    }
  }, { capture: true, signal });
  window.addEventListener('scroll', () => { if (toolbar && !toolbar.hidden) hideToolbar(); }, { passive: true, signal });

  const article = document.querySelector('.article');
  if (article) {
    article.addEventListener('click', (e) => {
      const mark = e.target.closest('mark.hl');
      if (!mark) return;
      e.preventDefault();
      e.stopPropagation();
      openPopover(mark.dataset.ann, mark);
    }, { signal });
    article.addEventListener('keydown', (e) => {
      if (e.key !== 'Enter' && e.key !== ' ') return;
      const mark = e.target.closest && e.target.closest('mark.hl');
      if (!mark) return;
      e.preventDefault();
      openPopover(mark.dataset.ann, mark);
    }, { signal });
  }
}

export function unmount() {
  if (abortController) {
    abortController.abort();
    abortController = null;
  }
  if (popover && !popover.hidden) closePopover(false);
  if (toolbar) toolbar.hidden = true;
  if (drawer) drawer.hidden = true;
  if (backdrop) backdrop.hidden = true;
  if (fab) { fab.hidden = true; fab.classList.remove('open'); }
  clearActiveMarks();
  pendingSelection = null;
  activeId = null;
  currentNote = null;
  currentBook = null;
  currentCtx = null;
}

/* ------------------------------------------------ 我的批注页 */

function download(name, text) {
  const blob = new Blob([text], { type: 'application/json;charset=utf-8' });
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = name;
  document.body.appendChild(a);
  a.click();
  setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 500);
}

function mergeImported(obj) {
  const incoming = normalize(obj && obj.annotations ? obj.annotations : obj);
  if (!data) data = {};
  for (const [nid, arr] of Object.entries(incoming)) {
    const list = data[nid] || (data[nid] = []);
    for (const ann of arr) {
      const idx = list.findIndex((x) => x.id === ann.id);
      if (idx >= 0) {
        if (String(ann.updatedAt) >= String(list[idx].updatedAt)) list[idx] = ann;
      } else list.push(ann);
    }
  }
  persist();
}

export function renderPage(main, opts) {
  const { entries, route, top, footer, esc } = opts;
  pageState = { main, opts };
  const groups = [];
  for (const { book, note } of entries) {
    const arr = sortedMarks(note);
    if (arr.length) groups.push({ book, note, arr });
  }
  const total = groups.reduce((n, g) => n + g.arr.length, 0);
  const groupsHtml = groups.map(({ book, note, arr }) => {
    const header = `<div class="marks-group-head"><small>${esc(book.title)}</small><h3><a href="${route(note)}">${esc((note.display_title || note.title).split('\n')[0])} ↗</a></h3></div>`;
    const items = arr.map((ann) => {
      const seg = ann.segments[0] || { block: '', quote: '' };
      const href = `${route(note, seg.block)}?ann=${encodeURIComponent(ann.id)}`;
      const quote = ann.segments.map((s) => s.quote).filter(Boolean).join(' … ');
      const comment = ann.comment
        ? esc(ann.comment).replace(/\n/g, '<br>')
        : '<span class="mark-muted">（只划了线，还没有写评论）</span>';
      const where = (() => {
        const b = (note.blocks || []).find((x) => x.id === seg.block);
        return b ? b.title.replace(/^\d+ · /, '') : '';
      })();
      return `<article class="mark-item mark-page-item" data-id="${esc(ann.id)}">
        <div class="mark-item-head"><span class="mark-dot hl-${ann.color}"></span><span class="mark-where">${esc(where)}</span><time>${esc(fmtDate(ann.createdAt))}</time></div>
        <a class="mark-jump" href="${href}">
          <blockquote class="mark-quote">${esc(quote.length > 160 ? quote.slice(0, 160) + '…' : quote)}</blockquote>
          <p class="mark-comment">${comment}</p>
          <span class="mark-return">点击回到原文 ↗</span>
        </a>
        <button type="button" class="mark-del" data-del="${esc(ann.id)}" aria-label="删除这条划线批注">删除</button>
      </article>`;
    }).join('');
    return `<section class="marks-group">${header}${items}</section>`;
  }).join('');

  main.innerHTML = `${top('我的批注')}<div class="simple-page marks-page">
    <p class="eyebrow">MARKS &amp; MARGINALIA</p>
    <h1>划下的句子，留下的心得。</h1>
    <p class="marks-intro">阅读时选中一句话即可划线并写批注。批注保存在浏览器本地；在本地预览服务里写入的批注还会同步到仓库的 <code>annotations.json</code>，发布后继续显示。</p>
    <div class="marks-tools-bar"><span>共 ${total} 条划线 · ${groups.length} 篇有批注</span><span class="marks-tool-buttons"><button type="button" id="marks-export">导出批注</button><button type="button" id="marks-import">导入批注</button><input type="file" id="marks-import-input" accept="application/json,.json" hidden></span></div>
    ${total ? groupsHtml : '<div class="empty">还没有划线批注。<small>打开任意一篇笔记，选中一句话，就能开始划线并写下心得。</small></div>'}
  </div>${footer()}`;

  main.querySelector('#marks-export').onclick = () => {
    download(`纸间-批注-${new Date().toISOString().slice(0, 10)}.json`, JSON.stringify({ version: 1, exportedAt: new Date().toISOString(), annotations: data || {} }, null, 2));
    opts.notify('已导出批注 JSON');
  };
  const input = main.querySelector('#marks-import-input');
  main.querySelector('#marks-import').onclick = () => input.click();
  input.onchange = async () => {
    const file = input.files && input.files[0];
    if (!file) return;
    try {
      const parsed = JSON.parse(await file.text());
      mergeImported(parsed);
      opts.notify('批注已导入');
      renderPage(main, opts);
    } catch {
      opts.notify('文件格式不正确，导入失败');
    }
  };
  main.querySelectorAll('[data-del]').forEach((btn) => {
    btn.onclick = () => {
      const id = btn.dataset.del;
      for (const nid of Object.keys(data || {})) {
        data[nid] = data[nid].filter((a) => a.id !== id);
        if (!data[nid].length) delete data[nid];
      }
      persist();
      opts.notify('已删除划线批注');
      renderPage(main, opts);
    };
  });
}

export function pageMarksCount() {
  return Object.values(data || {}).reduce((n, arr) => n + (Array.isArray(arr) ? arr.length : 0), 0);
}

import {loadLedger} from './ledger.js';
import {profiles} from './profiles.js';

const loadStatus = document.querySelector('#load-status');
const template = document.querySelector('#round-template');
const roundList = document.querySelector('#rounds');
const sealClock = new Intl.DateTimeFormat('zh-CN', {
  timeZone: 'Asia/Shanghai', year: 'numeric', month: 'long', day: 'numeric',
  hour: '2-digit', minute: '2-digit', second: '2-digit', hourCycle: 'h23'
});

function fromBase64(value) {
  return Uint8Array.from(atob(value), character => character.charCodeAt(0));
}

async function decrypt(envelope, keyText) {
  const keyBytes = fromBase64(keyText.replace(/[\s\u200B-\u200D\uFEFF]/g, ''));
  if (keyBytes.length !== 32) throw new Error('Invalid key length');
  const key = await crypto.subtle.importKey('raw', keyBytes, 'AES-GCM', false, ['decrypt']);
  const payload = fromBase64(envelope.payload);
  const plaintext = await crypto.subtle.decrypt(
    { name: 'AES-GCM', iv: payload.slice(0, 12) }, key, payload.slice(12)
  );
  return new TextDecoder('utf-8', { fatal: true }).decode(plaintext);
}

function renderQuotes(section, quotes) {
  if (!quotes?.length) return;
  const panel = section.querySelector('.quotes');
  const list = panel.querySelector('ul');
  for (const quote of quotes) {
    const row = document.createElement('li');
    const price = document.createElement('strong');
    price.textContent = `${quote.symbol} · ${quote.price} ${quote.currency}`;
    const stamp = document.createElement('time');
    stamp.dateTime = quote.asOf;
    stamp.textContent = quote.asOf.includes('T')
      ? sealClock.format(new Date(quote.asOf)) + '（北京时间）'
      : quote.asOf;
    const source = document.createElement('a');
    source.href = quote.url;
    source.textContent = quote.source;
    row.append(price, ' · ', stamp, ' ' + quote.kind + ' · ', source);
    list.append(row);
  }
  panel.hidden = false;
}

function renderRound(round, profile) {
  const section = template.content.firstElementChild.cloneNode(true);
  section.id = round.id;
  section.querySelector('h3').textContent = round.title;
  section.querySelector('.human-title').textContent = `${profile.name} 的决策`;
  section.querySelector('.watchlist').textContent = 'Codex 观察标的 · ' + round.watchlist.join('、');
  const humanRecord = section.querySelector('.human-decision');
  humanRecord.textContent = round.humanDecision ?? '等待在比赛对话中提交决策和理由。';
  if (round.humanExecution) {
    const execution = section.querySelector('.human-execution');
    execution.textContent = '模拟指令 · ' + round.humanExecution;
    execution.hidden = false;
  }
  const codexDecision = section.querySelector('.codex-decision');
  const sealedTime = section.querySelector('.decision-time time');
  sealedTime.dateTime = round.sealedAt;
  sealedTime.textContent = sealClock.format(new Date(round.sealedAt));
  renderQuotes(section, round.quotes);
  codexDecision.textContent = round.revealed
    ? '本轮已揭晓，可用比赛对话中的密钥解密。'
    : '双方锁定后，在比赛对话中领取密钥。';
  section.querySelector('.ciphertext').textContent = round.envelope.payload;
  section.querySelector('.fingerprint').textContent = round.envelope.sha256;

  const envelopeDetails = section.querySelector('.envelope');
  envelopeDetails.querySelector('summary').textContent = `${round.title}的密文与 SHA-256 指纹`;
  envelopeDetails.querySelector('.key-label').textContent = `${round.title}的揭晓密钥`;
  if (round.revealed && round.codexPlaintext) {
    showPlaintext(round.codexPlaintext);
    return section;
  }
  // Preserve already-unlocked Billson records while isolating new users' caches.
  const storageKey = profile.legacy
    ? `zhijian:decision:${round.id}:${round.envelope.sha256}`
    : `zhijian:decision:${profile.id}:${round.id}:${round.envelope.sha256}`;
  function showPlaintext(plaintext) {
    codexDecision.textContent = plaintext;
    envelopeDetails.hidden = true;
  }

  try {
    const plaintext = localStorage.getItem(storageKey);
    if (plaintext !== null) {
      showPlaintext(plaintext);
      return section;
    }
  } catch {
    // A browser can block local storage. Decryption still works for this visit.
  }

  const form = section.querySelector('form');
  const status = section.querySelector('.decrypt-status');
  const button = form.querySelector('button');
  form.addEventListener('submit', async event => {
    event.preventDefault();
    if (!globalThis.crypto?.subtle) {
      status.textContent = '请通过 HTTPS 或本机预览地址打开指间。';
      return;
    }
    button.disabled = true;
    status.textContent = '';
    try {
      const plaintext = await decrypt(round.envelope, form.elements.key.value);
      form.reset();
      try {
        localStorage.setItem(storageKey, plaintext);
      } catch {
        // Keep the verified plaintext visible even when it cannot be saved.
      }
      showPlaintext(plaintext);
    } catch {
      status.textContent = `解密失败。请粘贴对话中「${round.title}」对应的密钥，每轮使用自己的密钥。`;
    } finally {
      button.disabled = false;
    }
  });
  return section;
}

async function loadRounds(profile, signal) {
  try {
    const response = await fetch(new URL(profile.rounds, import.meta.url), { cache: 'no-cache', signal });
    if (!response.ok) throw new Error('Round history unavailable');
    const rounds = await response.json();
    if (signal.aborted) return;
    rounds.sort((left, right) => Date.parse(right.sealedAt) - Date.parse(left.sealedAt));
    roundList.replaceChildren(...rounds.map(round => renderRound(round, profile)));
    loadStatus.textContent = rounds.length ? '' : '暂无决策记录，等待第一轮模拟决策。';
    loadStatus.hidden = Boolean(rounds.length);
    const requestedRound = document.getElementById(location.hash.slice(1));
    if (requestedRound?.parentElement === roundList) {
      const details = requestedRound.querySelector('.envelope');
      if (!details.hidden) details.open = true;
      requestedRound.scrollIntoView();
    }
  } catch {
    if (!signal.aborted) loadStatus.textContent = '决策记录读取失败，请通过网站或本机预览地址重新打开。';
  }
}

const picker = document.querySelector('#profile-picker');
const workspace = document.querySelector('#player-workspace');
const activeProfile = document.querySelector('#active-profile');
const ledgerStatus = document.querySelector('#ledger-status');
let activeRequest;

function clearWorkspace() {
  roundList.replaceChildren();
  document.querySelector('#operation-rows').replaceChildren();
  document.querySelector('#ledger-funding').textContent = '';
  for (const element of document.querySelectorAll('.positions')) element.replaceChildren();
  for (const element of document.querySelectorAll('.cash, .realized')) element.textContent = '';
  document.querySelector('#ledger-content').hidden = true;
  ledgerStatus.hidden = false;
  ledgerStatus.textContent = '正在读取模拟账户…';
  loadStatus.hidden = false;
  loadStatus.textContent = '正在读取决策记录…';
}

function selectProfile(profile) {
  activeRequest?.abort();
  activeRequest = new AbortController();
  const {signal} = activeRequest;
  clearWorkspace();
  activeProfile.textContent = profile.name;
  document.querySelector('#human-account-title').textContent = `${profile.name} 的模拟仓`;
  document.querySelector('#funding-rule').textContent = profile.fundingRule;
  document.querySelector('#legacy-first-round').hidden = !profile.legacy;
  picker.hidden = true;
  workspace.hidden = false;
  activeProfile.focus({preventScroll: true});
  loadRounds(profile, signal);
  loadLedger(profile, signal).catch(() => {
    if (!signal.aborted) ledgerStatus.textContent = '模拟账户读取失败，请稍后刷新。';
  });
}

for (const button of picker.querySelectorAll('[data-profile]')) {
  button.addEventListener('click', () => selectProfile(profiles[button.dataset.profile]));
}

document.querySelector('#switch-profile').addEventListener('click', () => {
  activeRequest?.abort();
  workspace.hidden = true;
  clearWorkspace();
  if (location.hash) history.replaceState(null, '', location.pathname + location.search);
  picker.hidden = false;
  document.querySelector('#profile-title').focus();
});

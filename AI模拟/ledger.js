const players = {human: '用户', codex: 'Codex'};
const sides = {buy: '买入', sell: '卖出', watch: '观望'};
const states = {pending: '待成交核验', filled: '已成交', recorded: '无委托', canceled: '未成交'};
const yuan = new Intl.NumberFormat('zh-CN', {style: 'currency', currency: 'CNY'});

function asYuan(fen) {
  return yuan.format(fen / 100);
}

function settleSale(account, trade, lots, net) {
  const sellable = lots.filter(lot => trade.symbol.endsWith('.HK') || lot.date < trade.date);
  if (sellable.reduce((shares, lot) => shares + lot.shares, 0) < trade.shares) {
    throw new Error('Insufficient sellable shares: ' + trade.id);
  }

  let remaining = trade.shares;
  let cost = 0;
  for (const lot of sellable) {
    if (!remaining) break;
    const shares = Math.min(remaining, lot.shares);
    const basis = Math.round(lot.cost * shares / lot.shares);
    lot.shares -= shares;
    lot.cost -= basis;
    remaining -= shares;
    cost += basis;
  }
  const realized = net - cost;
  account.cash += net;
  account.realized += realized;
  return realized;
}

export function calculateLedger({funding, operations}) {
  const principal = funding.reduce((sum, entry) => sum + entry.amountFen, 0);
  const accounts = Object.fromEntries(Object.keys(players).map(player => [
    player, {cash: principal, realized: 0, positions: new Map()}
  ]));
  const settlements = new Map();
  // The source lists operations in order. Intraday fills are applied in execution-time order.
  const fills = operations.filter(op => op.status === 'filled')
    .sort((left, right) => Date.parse(left.filledAt) - Date.parse(right.filledAt));

  for (const trade of fills) {
    const {player, symbol, name, side, shares, grossFen, feeFen, filledAt} = trade;
    const account = accounts[player];
    if (!account || !['buy', 'sell'].includes(side) || !Number.isInteger(shares) || shares <= 0 ||
        !Number.isSafeInteger(grossFen) || grossFen <= 0 || !Number.isSafeInteger(feeFen) ||
        feeFen < 0 || feeFen > grossFen || !Number.isFinite(Date.parse(filledAt)) ||
        !/^\d{4}-\d{2}-\d{2}$/.test(trade.date) || settlements.has(trade.id)) {
      throw new Error('Invalid fill: ' + trade.id);
    }
    const net = grossFen + (side === 'buy' ? feeFen : -feeFen);
    const position = account.positions.get(symbol) ?? {name, lots: []};
    let realized = null;
    if (side === 'buy') {
      if (account.cash < net) throw new Error('Insufficient cash: ' + trade.id);
      account.cash -= net;
      position.lots.push({shares, cost: net, date: trade.date});
    } else {
      realized = settleSale(account, trade, position.lots, net);
    }
    account.positions.set(symbol, position);
    settlements.set(trade.id, {net, realized});
  }

  return {accounts, settlements};
}

function appendRow(body, values) {
  const row = body.insertRow();
  for (const value of values) {
    const cell = row.insertCell();
    if (value instanceof Node) cell.append(value);
    else cell.textContent = value;
  }
}

function renderAccount(panel, account, marks) {
  panel.querySelector('.cash').textContent = asYuan(account.cash);
  panel.querySelector('.realized').textContent = asYuan(account.realized);
  const list = panel.querySelector('.positions');
  for (const [symbol, {name, lots}] of account.positions) {
    const shares = lots.reduce((sum, lot) => sum + lot.shares, 0);
    const cost = lots.reduce((sum, lot) => sum + lot.cost, 0);
    if (!shares) continue;
    const row = document.createElement('li');
    const mark = marks.get(symbol);
    const unrealized = mark && mark.date >= lots.at(-1).date
      ? `${asYuan(Math.round(mark.priceCny * shares * 100) - cost)}（${mark.date}）`
      : '待估值';
    row.textContent = `${name} ${symbol} · ${shares} 股 · 总成本 ${asYuan(cost)} · 均价 ${asYuan(cost / shares)} · 浮动盈亏 ${unrealized}`;
    list.append(row);
  }
  panel.querySelector('.no-positions').hidden = list.children.length > 0;
}

function describeOperation(op) {
  const cell = document.createElement('span');
  cell.textContent = states[op.status] ?? op.status;
  if (op.note) {
    const note = document.createElement('small');
    note.textContent = op.note;
    cell.append(note);
  }
  if (op.price) {
    const price = document.createElement('small');
    price.textContent = `${op.price} ${op.currency}` + (op.fxRate ? ` · 汇率 ${op.fxRate}` : '');
    cell.append(price);
  }
  if (op.sourceUrl) {
    const source = document.createElement('a');
    source.href = op.sourceUrl;
    source.textContent = '行情来源';
    cell.append(' ', source);
  }
  return cell;
}

export async function loadLedger(profile, signal) {
  const response = await fetch(new URL(profile.ledger, import.meta.url), {cache: 'no-cache', signal});
  if (!response.ok) throw new Error('Ledger unavailable');
  const ledger = await response.json();
  if (signal.aborted) return;
  const {accounts, settlements} = calculateLedger(ledger);
  const marks = new Map((ledger.marks ?? []).map(mark => [mark.symbol, mark]));
  for (const [player, account] of Object.entries(accounts)) {
    renderAccount(document.querySelector(`[data-account="${player}"]`), account, marks);
  }
  const journal = document.querySelector('#operation-rows');
  for (const op of [...ledger.operations].reverse()) {
    const result = settlements.get(op.id);
    const stock = document.createElement('a');
    stock.href = '#' + op.round;
    stock.textContent = `${op.name} ${op.symbol}`;
    appendRow(journal, [
      op.date, op.player === 'human' ? profile.name : players[op.player], stock, sides[op.side], op.shares ?? '—', describeOperation(op),
      result ? asYuan(op.side === 'buy' ? -result.net : result.net) : '—',
      result?.realized != null ? asYuan(result.realized) : '—'
    ]);
  }
  document.querySelector('#operation-empty').hidden = Boolean(ledger.operations.length);
  document.querySelector('#operation-table').hidden = !ledger.operations.length;
  document.querySelector('#ledger-funding').textContent = ledger.funding.map(entry => entry.note).join(' · ');
  document.querySelector('#ledger-content').hidden = false;
  document.querySelector('#ledger-status').hidden = true;
}

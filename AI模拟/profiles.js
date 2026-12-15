// Keep each user's contest (including their Codex opponent) in its own data files.
// Billson retains the original filenames so existing record-writing workflows still work.
export const profiles = {
  billson: {
    id: 'billson',
    name: 'Billson',
    ledger: './ledger.json',
    rounds: './rounds.json',
    fundingRule: '从第三轮起，双方各补记 ¥90,000 模拟现金，总本金统一为每人 ¥100,000。前两轮已锁定的指令按原约定处理，期末收益率以 ¥100,000 为基数。',
    legacy: true,
  },
  'iced-americano': {
    id: 'iced-americano',
    name: '冰美式',
    ledger: './users/iced-americano/ledger.json',
    rounds: './users/iced-americano/rounds.json',
    fundingRule: '双方各以 ¥100,000 模拟现金开始。期末收益率以各自的初始本金为基数。',
    legacy: false,
  },
};

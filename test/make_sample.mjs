import fs from 'node:fs';
import { parseBanlist } from '../scripts/scrape_banlist.mjs';
const out = process.argv[2];
const cards = [];
const mk = (o) => cards.push({ series_id: '618001', series_title: 'Heroic Beginnings [ST01]', series_order: 7, rarity: 'C', parallel: '', block: '1', level: '-', cost: '-', color: '-', terrain: '-', traits: '-', link: '-', ap: '-', hp: '-', source_title: '機動戰士高達', get_info: 'Heroic Beginnings [ST01]', effect: '', image_url: `https://www.gundam-gcg.com/jp/images/cards/card/${o.uid}.webp`, card_no: o.uid.replace(/_p\d+$/, ''), ...o });
const colors = ['Blue', 'White', 'Green', 'Red'];
for (let i = 1; i <= 20; i++) {
  const n = String(i).padStart(3, '0');
  mk({ uid: `ST01-${n}`, name: `機體${i}`, type: i % 5 === 0 ? 'PILOT' : i % 7 === 0 ? 'COMMAND' : 'UNIT', level: String((i % 6) + 1), cost: String((i % 4) + 1), color: colors[i % 4], ap: '3', hp: '3', traits: '〔地球聯邦〕 〔WB隊〕', effect: i % 3 ? '《阻擋者》（說明）\n【爆發】配置此卡牌。' : '【搭乘時】抽 1 張。' });
}
mk({ uid: 'ST01-001_p1', name: '機體1', type: 'UNIT', level: '2', cost: '2', color: 'White', ap: '3', hp: '3', parallel: '+', rarity: 'LR' });
mk({ uid: 'GD01-020', name: '安克夏', type: 'UNIT', level: '4', cost: '3', color: 'Blue', series_id: '618101', series_title: 'Newtype Rising [GD01]', series_order: 0, get_info: 'Newtype Rising [GD01]' });
mk({ uid: 'ST02-016', name: '科西嘉基地', type: 'BASE', level: '3', cost: '3', color: 'Blue', hp: '5', series_id: '618002', series_title: 'Wings of Advance [ST02]', series_order: 8 });
mk({ uid: 'R-001', name: '能源', type: 'RESOURCE' });
mk({ uid: 'T-001', name: '高達', type: 'UNIT TOKEN', ap: '3', hp: '3' });
fs.writeFileSync(`${out}/all_cards.json`, JSON.stringify(cards));
fs.writeFileSync(`${out}/banlist.json`, JSON.stringify({ source: 'https://www.gundam-gcg.com/zh-tw/news/01_279.html', rules_pdf: 'https://www.gundam-gcg.com/zh-tw/pdf/comprehensiverules_zh-tw.pdf?261016', ...parseBanlist(fs.readFileSync(new URL('fx_ban.html', import.meta.url), 'utf-8')) }));
fs.writeFileSync(`${out}/qa.json`, JSON.stringify({ items: [{ id: 'Q1', card_no: 'ST01-002', card_nos: ['ST01-002'], q: '此卡與 ST01-003 一起時？', a: '會發動。', updated_at: '2026.10.16', url: 'https://x' }] }));

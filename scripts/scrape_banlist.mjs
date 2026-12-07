// 禁用＆限制卡表爬蟲 → banlist.json
//
// 官網結構（2026-12 確認）：
// - 規則頁 https://www.gundam-gcg.com/zh-tw/rules/ 有「禁止・限制卡牌一覽」連結（目前 ../news/01_279.html）
//   與綜合規則 PDF 連結（../pdf/comprehensiverules_zh-tw.pdf?<版本>），每次都從這裡取最新網址。
// - 禁限頁以 <h4> 分段：禁用卡 / 限制卡〈N〉 / 禁用組合，每段內 <p> 為「卡號 卡名」；
//   禁用組合段以單獨的 <p>A</p> / <p>B</p> 標記配對，配對之後沒有標記的卡片為「同組僅限 1 種」群組，
//   最後一段說明文字放在 group_rule。
import fs from 'node:fs';
import * as cheerio from 'cheerio';
import { BASE, fetchText, cleanText } from './http.mjs';

const OUT = process.env.OUT || 'banlist.json';
const RULES_URL = `${BASE}/zh-tw/rules/`;
const FALLBACK_BANLIST = `${BASE}/zh-tw/news/01_279.html`;
const CODE_RE = /^([A-Z]+\d*-\d{3})\s*(.*)$/;

export function parseRulesLinks(html) {
  const $ = cheerio.load(html);
  let banlist = '';
  let rulesPdf = '';
  $('a[href]').each((_, a) => {
    const href = $(a).attr('href');
    const text = cleanText($(a).text());
    if (!banlist && /禁止|禁用/.test(text) && /news/.test(href)) banlist = new URL(href, RULES_URL).toString();
    if (!rulesPdf && /comprehensiverules/i.test(href)) rulesPdf = new URL(href, RULES_URL).toString();
  });
  return { banlist, rulesPdf };
}

export function parseBanlist(html) {
  const $ = cheerio.load(html);
  const result = { banned: [], limited: [], pairs: [], group: [], group_rule: '', published: '' };
  result.published = cleanText($('time').first().text()) || cleanText($('.date').first().text());

  // 依文件順序走訪 h4 與 p
  let section = '';
  let limitQty = 2;
  let pair = null;
  let pairSide = '';
  let afterPairs = false;

  $('h4, p').each((_, el) => {
    const tag = el.tagName.toLowerCase();
    const text = cleanText($(el).text());
    if (!text) return;
    if (tag === 'h4') {
      if (/禁用組合/.test(text)) section = 'combo';
      else if (/限制/.test(text)) {
        section = 'limited';
        const m = text.match(/[〈<（(](\d+)[〉>）)]/);
        limitQty = m ? Number(m[1]) : 2;
      } else if (/禁用/.test(text)) section = 'banned';
      else section = '';
      return;
    }
    if (!section) return;
    if (section === 'combo' && (text === 'A' || text === 'B')) {
      if (text === 'A') {
        pair = { a: [], b: [] };
        result.pairs.push(pair);
      }
      pairSide = text.toLowerCase();
      afterPairs = false;
      return;
    }
    const m = text.match(CODE_RE);
    if (!m) {
      if (section === 'combo' && result.group.length > 0 && !result.group_rule) result.group_rule = text;
      return;
    }
    const entry = { card_no: m[1], name: m[2] };
    if (section === 'banned') result.banned.push(entry);
    else if (section === 'limited') result.limited.push({ ...entry, max: limitQty });
    else if (section === 'combo') {
      if (pair && pairSide === 'a' && !afterPairs) {
        pair.a.push(entry);
      } else if (pair && pairSide === 'b' && !afterPairs) {
        pair.b.push(entry);
        afterPairs = true; // B 之後再出現沒有標記的卡，就是群組名單
      } else {
        result.group.push(entry);
      }
    }
  });
  return result;
}

async function main() {
  let links = { banlist: '', rulesPdf: '' };
  try {
    links = parseRulesLinks(await fetchText(RULES_URL));
  } catch (err) {
    console.warn('規則頁讀取失敗，改用預設禁限頁：', err.message);
  }
  const url = links.banlist || FALLBACK_BANLIST;
  const data = parseBanlist(await fetchText(url));
  if (data.banned.length + data.limited.length + data.pairs.length + data.group.length === 0) {
    throw new Error('禁限頁沒有解析到任何卡片，官網結構可能已變更');
  }
  const out = { source: url, rules_pdf: links.rulesPdf, ...data };
  fs.writeFileSync(OUT, JSON.stringify(out, null, 1) + '\n', 'utf-8');
  console.log(
    `已寫入 ${OUT}：禁用 ${data.banned.length}、限制 ${data.limited.length}、禁用組合 ${data.pairs.length} 組 + 群組 ${data.group.length} 張`
  );
}

if (import.meta.url === `file://${process.argv[1]}`) {
  main().catch((err) => {
    console.error(err);
    process.exit(1);
  });
}

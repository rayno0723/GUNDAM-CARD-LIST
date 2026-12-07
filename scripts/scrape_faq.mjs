// 鋼彈卡牌繁中官網 FAQ 爬蟲 → qa.json
//
// 官網結構（2026-12 確認）：
// - FAQ 首頁 https://www.gundam-gcg.com/zh-tw/rules/faqs/ 只列出分類連結，不直接列出內容
//   ./list.php?sub_category=<分類>、./list.php?series=<GD01…>、./list.php?date=<日期>
// - list.php 一次回傳該條件全部結果（無分頁），沒有條件時回傳 0 筆
//   每筆 li.faqResult_listItem：.faqResult_number（Q489）、.faqResult_title（卡號 卡名 或 分類名）、
//   time[datetime]、.faqResult_question .faqResult_text（問題）、.faqResult_answer（回答）
// 因此抓所有分類 / 系列 / 日期清單後依 Q 編號去重。
//
// 首頁的日期連結就是官方 FAQ 的更新日期：最新日期跟上次相同時直接跳過（只花 1 個請求），
// 設定 FORCE=1 時不論日期都完整更新。GitHub Actions 中會輸出 new_date=true/false 給後續步驟。
import fs from 'node:fs';
import * as cheerio from 'cheerio';
import { BASE, fetchText, mapLimit, cleanText, htmlToText } from './http.mjs';

const OUT = process.env.OUT || 'qa.json';
const FAQ_URL = `${BASE}/zh-tw/rules/faqs/`;
const CARD_CODE_RE = /\b(?:GD|ST|EB|SC|PR|LB|R|T|EXB|EXR|EXBP|RP|EXRP)\d{0,2}-\d{3}\b/g;

export function parseFaqIndexLinks(html) {
  const $ = cheerio.load(html);
  const links = new Set();
  $('a[href]').each((_, a) => {
    const href = $(a).attr('href');
    if (/^\.?\/?list\.php\?/.test(href)) links.add(new URL(href, FAQ_URL).toString());
  });
  return [...links];
}

export function parseFaqList(html) {
  const $ = cheerio.load(html);
  const items = [];
  $('li.faqResult_listItem').each((_, li) => {
    const $li = $(li);
    const id = cleanText($li.find('.faqResult_number').first().text());
    if (!id) return;
    const title = cleanText($li.find('.faqResult_title').first().text());
    const date = cleanText($li.find('.faqResult_date time').first().text());
    const q = htmlToText($li.find('.faqResult_question > .faqResult_text').first().html() || '');
    const a = htmlToText(
      $li.find('.faqResult_answer').first().find('.faqResult_text').map((_, p) => $(p).html()).get().join('<br>') ||
        $li.find('.faqResult_answer').first().html() || ''
    );
    const titleCodes = title.match(CARD_CODE_RE) || [];
    items.push({ id, title, updated_at: date, q, a, card_nos: [...new Set(titleCodes)] });
  });
  return items;
}

function tagOf(url) {
  const u = new URL(url);
  if (u.searchParams.has('series')) return { kind: 'series', value: u.searchParams.get('series') };
  if (u.searchParams.has('sub_category')) return { kind: 'category', value: u.searchParams.get('sub_category') };
  return { kind: 'date', value: u.searchParams.get('date') || '' };
}

// 從日期連結（list.php?date=2026/10/16）取出最新的更新日期，格式 2026-10-16
export function latestFaqDate(links) {
  const dates = links
    .map((u) => new URL(u).searchParams.get('date'))
    .filter(Boolean)
    .map((d) => {
      const [y, m, day] = d.split(/[\/\-.]/).map((x) => x.padStart(2, '0'));
      return `${y}-${m}-${day}`;
    })
    .sort();
  return dates.at(-1) || '';
}

function setOutput(key, value) {
  if (process.env.GITHUB_OUTPUT) fs.appendFileSync(process.env.GITHUB_OUTPUT, `${key}=${value}\n`);
}

async function main() {
  let prev = null;
  try { prev = JSON.parse(fs.readFileSync(OUT, 'utf-8')); } catch {}

  const links = parseFaqIndexLinks(await fetchText(FAQ_URL));
  if (links.length === 0) throw new Error('找不到 FAQ 分類連結，官網結構可能已變更');
  const latest = latestFaqDate(links);
  const prevLatest = prev?.latest_faq_date || '';
  const isNewDate = Boolean(latest && prevLatest && latest !== prevLatest);
  setOutput('new_date', isNewDate ? 'true' : 'false');
  console.log(`官方 FAQ 最新更新日期 ${latest || '未知'}（上次 ${prevLatest || '無'}）`);

  if (process.env.FORCE !== '1' && prev && latest && latest === prevLatest) {
    console.log('FAQ 沒有新的更新日期，跳過。');
    return;
  }
  console.log(`FAQ 清單頁 ${links.length} 個`);

  const byId = new Map();
  await mapLimit(links, 3, async (url) => {
    const tag = tagOf(url);
    const list = parseFaqList(await fetchText(url));
    for (const it of list) {
      if (!byId.has(it.id)) byId.set(it.id, { ...it, series: [], categories: [], url });
      const rec = byId.get(it.id);
      if (tag.kind === 'series' && !rec.series.includes(tag.value)) rec.series.push(tag.value);
      if (tag.kind === 'category' && !rec.categories.includes(tag.value)) rec.categories.push(tag.value);
      // 原文連結優先用卡片系列或分類頁（比日期頁更穩定）
      if (tag.kind !== 'date' && new URL(rec.url).searchParams.has('date')) rec.url = url;
    }
  });

  const items = [...byId.values()]
    .map((it) => ({
      id: it.id,
      card_no: it.card_nos[0] || '',
      card_nos: it.card_nos,
      title: it.title,
      series: it.series.join(' / '),
      categories: it.categories,
      updated_at: it.updated_at,
      q: it.q,
      a: it.a,
      url: it.url,
    }))
    .sort((x, y) => parseInt(y.id.slice(1), 10) - parseInt(x.id.slice(1), 10));

  const prevTotal = prev?.items?.length || 0;
  if (prevTotal > 0 && items.length < prevTotal * 0.7) {
    throw new Error(`本次只抓到 ${items.length} 筆（上次 ${prevTotal} 筆），疑似官網異常，不覆寫資料`);
  }

  // 內容沒變就保留舊的 updated_at，避免無意義的 commit
  const sameContent = prev && JSON.stringify(prev.items) === JSON.stringify(items);
  const out = {
    updated_at: sameContent ? prev.updated_at : new Date().toISOString().replace(/\.\d+Z$/, 'Z'),
    latest_faq_date: latest,
    source: FAQ_URL,
    total: items.length,
    items,
  };
  fs.writeFileSync(OUT, JSON.stringify(out, null, 1) + '\n', 'utf-8');
  console.log(`已寫入 ${OUT}：${items.length} 筆`);
}

if (import.meta.url === `file://${process.argv[1]}`) {
  main().catch((err) => {
    console.error(err);
    process.exit(1);
  });
}

// 鋼彈卡牌（GUNDAM CARD GAME）繁中官網卡表爬蟲 → all_cards.json
//
// 官網結構（2026-12 確認）：
// - 卡表 https://www.gundam-gcg.com/zh-tw/cards/index.php
//   收錄彈數下拉 = .js-selectBtn-package[data-val]（例如 618105 = GD05）
//   以 GET ?search=true&package=<id> 一次回傳該彈全部卡片（無分頁）；package 為空時不回傳任何卡
//   每張卡 li.cardItem > a[data-src="detail.php?detailSearch=<uid>"]
// - 詳細頁 detail.php?detailSearch=<uid>：.cardNo / .rarity / .blockIcon / .cardName /
//   .cardImage img / dl.dataBox(dt,dd) / .overview .dataTxt（效果文字）
//
// 預設只抓新出現的卡片詳細頁（沿用上次資料）。設定 FULL_REFRESH=1 時全部重抓以同步官方勘誤：
// FAQ workflow 偵測到官方 FAQ 有新的更新日期時會自動觸發，也可在 Actions 手動勾選。
import fs from 'node:fs';
import * as cheerio from 'cheerio';
import { BASE, fetchText, mapLimit, cleanText, htmlToText } from './http.mjs';

const OUT = process.env.OUT || 'all_cards.json';
const LIST_URL = `${BASE}/zh-tw/cards/index.php`;
const DETAIL_URL = `${BASE}/zh-tw/cards/detail.php?detailSearch=`;
const FULL = process.env.FULL_REFRESH === '1';

const FIELD_MAP = {
  'Lv.': 'level',
  COST: 'cost',
  顏色: 'color',
  卡牌類型: 'type',
  地形: 'terrain',
  特徵: 'traits',
  共鳴: 'link',
  AP: 'ap',
  HP: 'hp',
  來源作品: 'source_title',
  獲取方式: 'get_info',
};

export function parsePackages(html) {
  const $ = cheerio.load(html);
  const seen = new Map();
  $('.js-selectBtn-package[data-val]').each((_, el) => {
    const id = String($(el).attr('data-val') || '').trim();
    if (!id || seen.has(id)) return;
    seen.set(id, cleanText($(el).text()));
  });
  return [...seen.entries()].map(([id, title], order) => ({ id, title, order }));
}

export function parseListUids(html) {
  const $ = cheerio.load(html);
  const uids = [];
  $('li.cardItem a[data-src]').each((_, el) => {
    const m = String($(el).attr('data-src')).match(/detailSearch=([^&"]+)/);
    if (m) uids.push(decodeURIComponent(m[1]));
  });
  return [...new Set(uids)];
}

export function parseDetail(html, uid) {
  const $ = cheerio.load(html);
  const cardNo = cleanText($('.cardNo').first().text());
  const name = cleanText($('.cardName').first().text());
  if (!cardNo || !name) return null;

  const rarityParts = cleanText($('.rarity').first().text()).split(' ').filter(Boolean);
  const card = {
    uid,
    card_no: cardNo,
    name,
    rarity: rarityParts[0] || '',
    parallel: rarityParts.slice(1).join(' '),
    block: cleanText($('.blockIcon').first().text()),
  };
  for (const v of Object.values(FIELD_MAP)) card[v] = '';

  $('dl.dataBox').each((_, dl) => {
    const key = cleanText($(dl).find('dt').first().text());
    const field = FIELD_MAP[key];
    if (field) card[field] = cleanText($(dl).find('dd').first().text());
  });

  const effect = htmlToText($('.cardDataRow.overview .dataTxt').first().html() || '');
  card.effect = effect === '-' ? '' : effect;

  const src = $('.cardImage img').first().attr('src') || `../../jp/images/cards/card/${uid}.webp`;
  const img = new URL(src, `${BASE}/zh-tw/cards/detail.php`);
  img.search = '';
  card.image_url = img.toString();
  return card;
}

async function main() {
  let prev = [];
  try { prev = JSON.parse(fs.readFileSync(OUT, 'utf-8')); } catch {}
  const prevByUid = new Map(prev.map((c) => [c.uid, c]));

  const packages = parsePackages(await fetchText(LIST_URL));
  if (packages.length === 0) throw new Error('找不到收錄彈數清單，官網結構可能已變更');
  console.log(`收錄彈數 ${packages.length} 個`);

  // 依收錄彈抓卡片清單
  const entries = []; // { uid, pkg }
  const seen = new Set();
  for (const pkg of packages) {
    const html = await fetchText(`${LIST_URL}?search=true&package=${encodeURIComponent(pkg.id)}`);
    const uids = parseListUids(html);
    console.log(`  ${pkg.title}: ${uids.length} 張`);
    for (const uid of uids) {
      if (seen.has(uid)) continue;
      seen.add(uid);
      entries.push({ uid, pkg });
    }
  }

  if (prev.length > 0 && entries.length < prev.length * 0.7) {
    throw new Error(`本次只抓到 ${entries.length} 張（上次 ${prev.length} 張），疑似官網異常，不覆寫資料`);
  }

  const targets = entries.filter((e) => FULL || !prevByUid.has(e.uid));
  console.log(`共 ${entries.length} 張；需抓取詳細頁 ${targets.length} 張（${FULL ? '完整更新' : '只抓新卡'}）`);

  const fresh = new Map();
  let failed = 0;
  await mapLimit(targets, 4, async ({ uid }) => {
    try {
      const card = parseDetail(await fetchText(DETAIL_URL + encodeURIComponent(uid)), uid);
      if (card) fresh.set(uid, card);
      else failed++;
    } catch (err) {
      failed++;
      console.warn(`  ! ${uid} 詳細頁讀取失敗：${err.message}`);
    }
  });

  const cards = [];
  for (const { uid, pkg } of entries) {
    const base = fresh.get(uid) || prevByUid.get(uid);
    if (!base) continue;
    cards.push({
      series_id: pkg.id,
      series_title: pkg.title,
      series_order: pkg.order,
      ...Object.fromEntries(Object.entries(base).filter(([k]) => !k.startsWith('series_'))),
    });
  }

  if (failed > targets.length * 0.2 && targets.length > 20) {
    throw new Error(`詳細頁失敗 ${failed}/${targets.length}，不覆寫資料`);
  }

  fs.writeFileSync(OUT, JSON.stringify(cards, null, 1) + '\n', 'utf-8');
  console.log(`已寫入 ${OUT}：${cards.length} 張（失敗 ${failed}）`);
}

if (import.meta.url === `file://${process.argv[1]}`) {
  main().catch((err) => {
    console.error(err);
    process.exit(1);
  });
}

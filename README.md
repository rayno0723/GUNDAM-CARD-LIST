# GUNDAM-CARD-LIST

鋼彈卡牌遊戲（GUNDAM CARD GAME）繁中卡表、官方 FAQ、禁限卡表查詢與組牌器，可安裝成 PWA 離線使用。

網站：https://rayno0723.github.io/GUNDAM-CARD-LIST/

## 資料來源與更新

| 檔案 | 來源 | 腳本 | 排程（台灣時間） |
| --- | --- | --- | --- |
| `all_cards.json` | [官網卡表](https://www.gundam-gcg.com/zh-tw/cards/index.php) | `scripts/scrape_cards.mjs` | 每天 06:00（週一完整重抓） |
| `banlist.json` | [禁用＆限制卡一覽](https://www.gundam-gcg.com/zh-tw/news/01_279.html)（從規則頁自動找最新網址） | `scripts/scrape_banlist.mjs` | 每天 06:00 |
| `qa.json` | [官方 FAQ](https://www.gundam-gcg.com/zh-tw/rules/faqs/) | `scripts/scrape_faq.mjs` | 每天 04:30 |
| `version.json` | 三個資料檔的內容雜湊 | `scripts/gen_version.mjs` | 隨資料更新 |

手動更新：到 Actions 頁籤選 workflow 按 **Run workflow**（卡表可勾選「完整重抓」）。

本機執行：

```bash
npm install
node scripts/scrape_cards.mjs     # FULL_REFRESH=1 可完整重抓
node scripts/scrape_banlist.mjs
node scripts/scrape_faq.mjs
node scripts/gen_version.mjs
```

## 組牌規則（依官方綜合規則）

- 主牌組 50 張（機體 / 機師 / 指令 / 基地），同卡號最多 4 張，最多 2 種顏色
- 資源牌組 10 張 RESOURCE
- 禁用卡不可加入；限制卡依張數上限；禁用組合會在牌組區顯示警告

本站為玩家自製的非官方工具，與 BANDAI 及版權方無關，所有卡牌資料著作權屬各權利人所有。

import fs from 'node:fs';
import crypto from 'node:crypto';

const RULES_PATH = './rules.json';
const data = JSON.parse(fs.readFileSync(RULES_PATH, 'utf8'));

// 取得香港時間字串
const hktNow = new Intl.DateTimeFormat('sv-SE', {
  timeZone: 'Asia/Hong_Kong',
  year: 'numeric',
  month: '2-digit',
  day: '2-digit',
  hour: '2-digit',
  minute: '2-digit',
}).format(new Date()) + ' HKT';

// 清理網頁雜訊（script/style/多餘空白），只比對純文字內容
function extractCleanText(html) {
  return html
    .replace(/<script[\s\S]*?<\/script>/gi, '')
    .replace(/<style[\s\S]*?<\/style>/gi, '')
    .replace(/<[^>]+>/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

for (const src of data.sources) {
  try {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 15000);
    const res = await fetch(src.url, {
      signal: controller.signal,
      headers: {
        'User-Agent': 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15',
        'Accept-Language': 'zh-HK,zh;q=0.9,en;q=0.8',
      },
    });
    clearTimeout(timer);

    if (!res.ok) {
      src.status = 'fetch_failed';
      continue;
    }

    const html = await res.text();
    const cleanText = extractCleanText(html);
    const newHash = crypto.createHash('sha256').update(cleanText).digest('hex');

    if (src.hash && src.hash !== newHash) {
      src.status = 'changed';
      src.lastChanged = hktNow;
    } else if (src.status !== 'changed') {
      src.status = 'ok';
    }
    src.hash = newHash;
  } catch {
    src.status = 'fetch_failed';
  }
}

data.lastChecked = hktNow;
fs.writeFileSync(RULES_PATH, JSON.stringify(data, null, 2) + '\n', 'utf8');
console.log('Done checking at', hktNow);

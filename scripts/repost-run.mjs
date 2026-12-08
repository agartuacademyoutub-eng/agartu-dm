// GitHub Actions-та пробный қайта салу (Supabase Edge-те ffmpeg жоқ): api/cron/repost қадамын минут сайын қайталаймыз.
// GitHub schedule сенімсіз (2026-11-24-тен бері күніне 1–2 рет қана), сондықтан бір run Алматы 09–23 бойы жұмыс істейді:
// ертерек басталса 09:00-ді күтеді, ~5 сағ 45 мин өткенде (job шегі 6 сағ) күн біткен жоқ болса келесі run-ды өзі бастайды
// (GITHUB_TOKEN workflow_dispatch жасай алады). Бәрінде күндік лимит/кезек бос/түн болса — тоқтаймыз.
import { GET } from '../api/cron/repost.js';
import { cfg } from '../lib/config.js';

const step = async () =>
  (await GET(new Request('http://local/api/cron/repost?all=1', { headers: { authorization: `Bearer ${cfg.cronSecret}` } }))).json();
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const almatyHour = () => new Date(Date.now() + 5 * 3600e3).getUTCHours();
const DONE = ['daily_limit', 'off_hours', 'queue_empty', 'api_down'];

const end = Date.now() + Number(process.env.RUN_MAX_MIN || 345) * 60e3;
let finished = false;
while (Date.now() < end) {
  const { report = [] } = await step();
  console.log(new Date().toISOString(), JSON.stringify(report));
  if (report.every((r) => DONE.includes(r.action))) {
    // Таңертең ерте басталса — 09:00-ді күтеміз; кешке немесе бәрі бітсе — бүгінге болды
    if (report.some((r) => r.action === 'off_hours') && almatyHour() < 9) {
      await sleep(5 * 60e3);
      continue;
    }
    finished = true;
    break;
  }
  await sleep(60e3);
}

// Уақыт шегі бітті, ал күн әлі бітпеді — келесі run-ды өзіміз бастаймыз
if (!finished && almatyHour() < 23 && process.env.GITHUB_TOKEN && process.env.GITHUB_REPOSITORY) {
  const res = await fetch(`https://api.github.com/repos/${process.env.GITHUB_REPOSITORY}/actions/workflows/repost.yml/dispatches`, {
    method: 'POST',
    headers: { Authorization: `Bearer ${process.env.GITHUB_TOKEN}`, Accept: 'application/vnd.github+json' },
    body: JSON.stringify({ ref: process.env.GITHUB_REF_NAME || 'main' }),
  });
  console.log('next run dispatched:', res.status);
}

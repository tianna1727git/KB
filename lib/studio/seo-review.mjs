import {day, plus, actionable} from './schedule-dates.mjs';
import {official} from './site-review.mjs';
import {key} from './campaign.mjs';

const periods = [30, 60, 90];
const metrics = ['rank','clicks','uv','pv','conversions'];
const present = value => value != null && value !== '';
const object = value => value !== null && typeof value === 'object' && !Array.isArray(value);
const article = work => work.article || work;
const links = work => article(work).strategy?.links || work.links || [];

export function hasReviewData(work) {
  return present(work.uv) || present(work.pv) ||
    Object.values(work.reviews || {}).some(row => Object.values(row).some(present));
}

// A single URL is credited for a term. A primary keyword takes precedence
// over incidental mentions on other pages, irrespective of publication order.
/** @param {any[]} items @param {any[]} rows */
export function reviewTargets(items, rows) {
  const keys = items.map(work => [...new Set((article(work).keywords || '').split(/[、,，\n]/).map(k => k.trim()).filter(Boolean))]);
  const owner = new Map();
  for (const first of [true, false]) keys.forEach((words,i) => {
    if (article(items[i]).included === false) return;
    for (const word of first ? words.slice(0,1) : words) if (!owner.has(key(word))) owner.set(key(word),i);
  });
  const byTerm = new Map(rows.filter(r => r.selected && r.planningEligible!==false).map(r => [key(r.keyword),r]));
  return keys.map((words, i) => {
    const primary = words[0] || '';
    const included = article(items[i]).included !== false;
    const focus = included && owner.get(key(primary)) === i ? byTerm.get(key(primary)) : null;
    const all = [...new Set(words.map(key))];
    const unique = included ? all.filter(k => owner.get(k) === i) : [];
    const terms = unique.map(k => byTerm.get(k)).filter(Boolean);
    const months = [...new Set(terms.map(row=>row.entry?.period).filter(Boolean))];
    const sum = metric => {
      if(months.length>1)return null;
      const values = terms.map(row => row[metric]).filter(Number.isFinite);
      return values.length ? values.reduce((total,value) => total + value,0) : null;
    };
    const measured = terms.filter(t => Number.isFinite(t.forecastUV)).length;
    const category = focus && terms.every(t => t.category === focus.category) ? focus.category : null;
    return {primary, months, target:focus?.target || '', rank:focus?.rank ?? null, category, uvRate:category ? focus.uv : null,
      targetUV:sum('targetUV'), forecastUV:sum('forecastUV'), forecastClicks:sum('forecastClicks'),
      gain:sum('gain'), shared:included ? all.length - unique.length : 0,
      matched:terms.length, measured, missing:unique.length - measured};
  });
}

// Periods are adjacent complete 30-day windows (including release day).
// Day 60 is days 31–60, not cumulative, so changes are comparable.
export function reviewWindows(work, today) {
  if (!actionable(work) || article(work).geo || !day(work.published) || work.published > today) return [];
  return periods.map(period => {
    const due = plus(work.published, period);
    const row = work.reviews?.[period] || {};
    const values = period === 30 ? {uv:work.uv || '', pv:work.pv || '', ...row} : row;
    const ready = due <= today;
    const completed = ready && /^\d{1,9}$/.test(values.uv || '');
    return {period, date:due, start:plus(due,-30), end:plus(due,-1), values, ready, completed,
      status:completed ? '已复盘' : !ready ? '待统计' : due < today ? '已逾期' : '待复盘'};
  });
}

export function reviewIssue(work,today) {
  const reviews = work.reviews;
  if (reviews === undefined) return '';
  if (!object(reviews)) return '请检查复盘数据格式';
  for (const [id, row] of Object.entries(reviews)) {
    if (!object(row) || !['30','60','90','links'].includes(id)) return '请检查复盘周期';
    if (Object.keys(row).length && (!actionable(work) || article(work).geo || !work.live ||
        !day(work.published) || work.published > today)) return '请先登记实际上线日期和链接';
    if (id === 'links') {
      for (const [index, value] of Object.entries(row)) {
        if (!/^\d{1,3}$/.test(index) || !links(work)[index]?.reverse || value !== '1') return '请核对需要补充的内链';
      }
      continue;
    }
    if (Object.keys(row).length && plus(work.published,Number(id)) > today) return '请在第' + id + '天统计完成后再复盘';
    for (const [name, value] of Object.entries(row)) {
      if (!metrics.includes(name) || typeof value !== 'string') return '请检查复盘指标';
      if (value === '') continue;
      if (name === 'rank') {
        if (!/^[1-9]\d{0,4}(?:\.\d{1,2})?$/.test(value)) return '平均排名应不小于1，最多两位小数';
      } else if (!/^\d{1,9}$/.test(value)) return '复盘数据应为非负整数';
    }
    if (present(row.pv) && present(row.uv) && Number(row.uv) > Number(row.pv)) return 'UV不能大于PV';
  }
  return '';
}

// Resolve planned targets only after publication. A backlink on an existing
// page needs no second release; future pages must have their own live URL.
/** @returns {{index:number,url:string,title:string,completed:boolean,date:string}[]} */
export function backlinkTasks(work,items,retained = {}) {
  if (!day(work.published)) return [];
  return links(work).flatMap((link,index) => {
    if (!link.reverse) return [];
    const target = link.targetId ? items.find(v => article(v).id === link.targetId) : null;
    const url = official((day(target?.published) && target?.live) || target?.url || retained?.[link.targetId] || link.url);
    const from = target && !target.url && day(target.published) && target.published > work.published
      ? target.published : work.published;
    return [{index, url, title:target && article(target).title || (url ? new URL(url).pathname : '目标文章'),
      completed:!!url && work.reviews?.links?.[index] === '1',
      date:url ? plus(from,1) : ''}];
  });
}

export function parseReviewId(value) {
  const match = typeof value === 'string' && /^@seo-review:(0|30|60|90):(.+)$/.exec(value);
  return match ? {period:Number(match[1]), id:match[2]} : null;
}

// Lightweight projection of saved work: no cron or duplicate task inserts.
// Exclude these entries from publication conflicts, publication totals and drag.
/** @returns {{id:string,board:string,keyword:string,date:string,mode:string,title:string,status:string,updated:string,audience?:string,locked:true,taskType:'SEO',completed:boolean,overdue:boolean}[]} */
export function reviewEvents(board,today) {
  if (!board.confirmed || board.taskType === 'GEO') return [];
  const items = board.items || board.events || [];
  return items.flatMap(work => {
    const windows = reviewWindows(work,today);
    if (!windows.length) return [];
    const event = (period,date,status,completed) => ({
      board:board.id, keyword:board.keyword, taskType:/** @type {const} */ ('SEO'),
      id:'@seo-review:' + period + ':' + article(work).id, locked:true,
      mode:period ? '复盘' : '内链',
      title:(period ? period + '天复盘' : '补充内链') + ' · ' + article(work).title,
      date,status,completed,overdue:!completed && date < today,updated:board.updated || work.updated, audience:work.audience || board.audience || ''
    });
    const entries = windows.map(w => event(w.period,w.date,w.status,w.completed));
    const pending = backlinkTasks(work,items,board.retained).filter(link => link.url && !link.completed);
    if (pending.length) {
      const due = pending.map(link => link.date).sort()[0];
      entries.unshift(event(0,due,(due < today ? '已逾期 · ' : '') + '待补' + pending.length + '条',false));
    }
    return entries;
  });
}

// Never infer missing measurements from rank, volume or other traffic sources.
export function reviewOutcome(target, values) {
  const n = field => present(values[field]) && Number.isFinite(+values[field]) ? +values[field] : null;
  const uv = n('uv'), rank = n('rank'), clicks = n('clicks'), conversions = n('conversions');
  const threshold = target.target === '1–3' ? 3 : target.target === '4–10' ? 10 : null;
  const ratio = (a,b) => a != null && b > 0 ? Math.round(1000 * a / b) / 10 : null;
  const delta = !target.missing && uv != null && target.forecastUV != null ? uv - target.forecastUV : null;
  const rankMet = rank != null && threshold ? rank <= threshold : null;
  const completion = target.missing ? null : ratio(uv, target.targetUV);
  const conversion = ratio(conversions,uv);
  const visitors = ratio(uv,clicks);
  const advice = rankMet === false ? '核对主词搜索结果，优先补足页面缺失的答案和内链。' :
    uv > 0 && conversions === 0 ? '已有访问，尚无转化。检查转化埋点和产品入口。' :
    delta < 0 && !target.missing ? 'UV低于预估，先核对搜索量、排名和标题点击表现。' :
    visitors != null ? '对照同类页面的UV/点击，复核预测参数。' : '';
  return {delta, rankMet, completion, conversion, visitors, advice};
}

// Weighted by tracked page clicks. Different categories and partial coverage
// must never set the same SEO forecast parameter. Leave the baseline intact.
export function reviewCalibration(items,targets,today) {
  const cohorts = new Map();
  items.forEach((work,i) => {
    const target = targets[i];
    if (!target?.category || target.months?.length>1 || target.missing || target.shared || !Number.isFinite(target.uvRate)) return;
    const ready = reviewWindows(work,today).filter(r=>r.completed && Number(r.values.clicks)>0);
    if (!ready.length || reviewIssue(work,today)) return;
    if (!cohorts.has(target.category)) cohorts.set(target.category,
      {category:target.category,expected:target.uvRate,clicks:0,visitors:0,count:0,pages:0});
    const c = cohorts.get(target.category);
    c.pages++;
    for (const {values} of ready) {
      c.clicks+=Number(values.clicks);
      c.visitors+=Number(values.uv);
      c.count++;
    }
  });
  return Array.from(cohorts.values()).map(c=>({...c,rate:Math.round(1000*c.visitors/c.clicks)/10}));
}

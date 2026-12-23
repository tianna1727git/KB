// State Council holiday notices: https://www.gov.cn/zhengce/zhengceku/202511/content_7047091.htm
// https://www.gov.cn/zhengce/content/202611/content_7085101.htm
// Only skip the announced closure windows, not ordinary weekends.
import {plus} from './schedule-dates.mjs';
const windows=[
 ['2026-01-01',3],['2026-02-15',9],['2026-04-04',3],['2026-05-01',5],['2026-06-19',3],['2026-09-25',3],['2026-10-01',7],
 ['2027-01-01',3],['2027-02-05',9],['2027-04-03',3],['2027-05-01',5],['2027-06-09',1],['2027-09-15',1],['2027-10-01',7]
];
export const holidays=windows.flatMap(([date,count])=>Array.from({length:Number(count)},(_,i)=>plus(String(date),i)));
export const knownYear=date=>windows.some(([d])=>String(d).slice(0,4)===date.slice(0,4));

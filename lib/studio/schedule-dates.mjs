// Dates are calendar days, not local timestamps. Validate and advance in UTC.
/** @param {string} s */
export function day(s){
  return typeof s==='string'&&/^20\d\d-\d\d-\d\d$/.test(s)&&Number.isFinite(Date.parse(s))&&new Date(s).toISOString().slice(0,10)===s;
}
/** @param {string} s @param {number} n */
export const plus=(s,n)=>new Date(Date.parse(s)+86400000*n).toISOString().slice(0,10);
/** @param {{mode:string}} w */
export const actionable=w=>w.mode==='优化'||w.mode==='新增';

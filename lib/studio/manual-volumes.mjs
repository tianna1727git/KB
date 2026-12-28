import {normalizedKeyword} from './seo-keywords.mjs';

const wordColumn=/^(?:关键词|keyword|keyword_original)$/;
const volumeColumn=/^(?:(?:百度)?月(?:平?均)?搜索量(?:\(次(?:\/月)?\)|次\/月)?|search_volume)$/;
const heading=s=>normalizedKeyword(s).replace(/[\s↑↓↕⇅▲▼△▽?]/g,'');
const matchMode=/^(?:智能|精确|精准|短语|广泛)匹配$/;
const formatHint='请粘贴「关键词」和「月均搜索量」两列，或包含表头的百度结果表。';

function volumeOf(input){
  const text=input.normalize('NFKC').trim();
  if(/^(?:\/|—|-|暂无数据)?$/.test(text))return null;
  if(/^<\s*5$/.test(text))return '<5';
  if(!/^(?:\d+|\d{1,3}(?:,\d{3})+)$/.test(text))return;
  const n=Number(text.replaceAll(',',''));
  if(n<=1e12)return n;
}

// Handle quoted thousands and quoted Excel cells without interpreting formulas.
function splitLine(line,separator){
  if(!separator)return line.trim().replace(/<\s+5$/,'<5').split(/\s+/);
  const cells=[];
  let field='',quoted=false;
  for(let i=0;i<line.length;i++){
    const c=line[i];
    if(c==='"'){
      if(quoted&&line[i+1]==='"'){field+='"';i++;}
      else if(!quoted&&field.trim()||quoted&&line[i+1]&&line[i+1]!==separator)return [];
      else quoted=!quoted;
    }else if(c===separator&&!quoted){cells.push(field.trim());field='';}
    else field+=c;
  }
  if(quoted)return [];
  cells.push(field.trim());
  return cells;
}

function pair(cells,header,plain){
  if(header){
    if(cells.length===header.width)return [cells[header.word],cells[header.volume]];
    if(plain&&header.width===2&&header.word===0&&cells.length>2)
      return [cells.slice(0,-1).join(' '),cells.at(-1)];
    return;
  }
  if(cells.length===2)return cells;
  // Without a header only accept Baidu's recognizable traffic-query layout.
  // Never take the last number (often the desktop count) or a numeric bid.
  const mode=cells.findIndex(c=>matchMode.test(c));
  if(mode>=0){
    if(![2,3].includes(mode)||(plain&&mode===3)||
       !/^[¥￥]?\d+(?:\.\d+)?$/.test(cells[mode-1])||
       ![mode+3,mode+4].includes(cells.length)||!/^(?:低|中|高)$/.test(cells[mode+2]))return;
    return [cells[0],cells[mode+1]];
  }
  if(plain&&cells.length>2)return [cells.slice(0,-1).join(' '),cells.at(-1)];
}

/**
 * @param {string} text
 * @param {string[]} words Canonical, user-confirmed keywords (not expansion seeds).
 * @returns {{entries:{keyword:string,volume:number|'<5'}[],missing:string[],unknown:string[],errors:string[],duplicates:number}}
 */
export function parseManualVolumes(text,words){
  const known=new Map(),measures=new Map(),unknown=new Map(),conflicts=new Set();
  for(const word of words){
    const key=normalizedKeyword(word);
    if(key&&!known.has(key))known.set(key,word);
  }
  const errors=[];
  let duplicates=0,header;
  if(typeof text!=='string'||text.length>500000)errors.push('粘贴内容过大，请只复制关键词和月均搜索量两列。');
  const lines=errors.length?[]:text.replace(/^\uFEFF/,'').replace(/\r\n?/g,'\n')
    .replace(/((?:智能|精确|精准|短语|广泛)匹配) *\n *\1(?=\t)/g,'$1').split('\n');
  if(lines.length>2001)errors.push('每次最多粘贴2000行。');
  for(let i=0;lines.length<=2001&&i<lines.length;i++){
    const line=lines[i].replaceAll('，',','),prefix='第'+(i+1)+'行：';
    if(!line.trim())continue;
    if(line.length>4096){errors.push(prefix+'单行过长，请检查换行。');continue;}
    const csv=line.includes(',')&&!/^[^,]+\s\d{1,3}(?:,\d{3})+\s*$/.test(line);
    const separator=line.includes('\t')?'\t':csv?',':'';
    if(!header&&separator===','&&/^\s*\d{1,3}(?:,\d{3})+\s*$/.test(line)){
      errors.push(prefix+formatHint);continue;
    }
    const cells=splitLine(line,separator);
    const labels=cells.map(heading);
    if(labels.some(c=>wordColumn.test(c)||volumeColumn.test(c))){
      if(!labels[0])labels.shift();
      const names=labels.filter(c=>wordColumn.test(c)),volumes=labels.filter(c=>volumeColumn.test(c));
      if(names.length!==1||volumes.length!==1){
        errors.push(prefix+'表头必须包含唯一的「关键词」和「月均搜索量」列。');
        break;
      }
      header={word:labels.indexOf(names[0]),volume:labels.indexOf(volumes[0]),width:labels.length};
      continue;
    }
    // The checkbox is sometimes copied as an extra blank column. Preserve a
    // missing first metric in a reordered table whose width already matches.
    if(!cells[0]&&cells.length>(header?.width??2))cells.shift();
    const row=pair(cells,header,!separator);
    if(!row?.[0]||row[0].length>80){errors.push(prefix+formatHint);continue;}
    const [word,raw]=row,key=normalizedKeyword(word);
    const volume=volumeOf(raw);
    if(volume===undefined){errors.push(prefix+'月均搜索量请填非负整数、<5或/。');continue;}
    if(!known.has(key)){unknown.set(key,word);continue;}
    if(volume===null||conflicts.has(key))continue;
    if(!measures.has(key))measures.set(key,volume);
    else if(measures.get(key)===volume)duplicates++;
    else{
      errors.push(prefix+'「'+known.get(key)+'」有不同的月均搜索量，请核对。');
      conflicts.add(key);
      measures.delete(key);
    }
  }
  const entries=[],missing=[];
  for(const [key,keyword] of known){
    if(measures.has(key))entries.push({keyword,volume:measures.get(key)});
    else missing.push(keyword);
  }
  return {entries,missing,unknown:[...unknown.values()],errors,duplicates};
}

import {unzipSync,zipSync,strToU8,strFromU8} from 'fflate';
import {XMLParser,XMLValidator} from 'fast-xml-parser';
import {normalizedKeyword} from './seo-keywords.mjs';
import {opportunityRows,categoryLabels,normalizeOpportunities} from './seo-opportunities.mjs';

const limit=2_000_000;
const fields=['关键词','月均搜索量','数据月份','数据来源','月自然点击','当前月UV','平均排名','设备','分类','PC快照排名','官网页面','目标排名','预估月UV','新增UV机会','是否纳入'];
const protectedCell=value=>/^\s*[=+\-@]/.test(String(value))?"'"+value:value;
const xmlText=value=>String(value).replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f]/g,'').replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;');

export function opportunitySheet(rows,format='csv'){
  // Columns populated by Baidu are read-only reference data. Keep the PC
  // template editable without converting automatic values into overrides.
  const snapshots=rows.some(r=>r.metrics?.baiduMarketing);
  const browser=rows.some(r=>r.metrics?.baiduMarketing?.transport==='browser');
  const header=browser?[...fields,'百度月均搜索量（自动）','百度记录时间（UTC）','自动数据来源']:
    snapshots?[...fields,'百度月均搜索量（智能匹配·全部设备）','百度查询时间（UTC）']:fields;
  const data=[header,...rows.map(r=>[
    r.displayKeyword||r.keyword,r.entry.volume,r.entry.period,r.entry.source,r.clicks,r.entry.currentUV,r.averageRank,'PC',
    r.researchCategory??categoryLabels[r.category],r.rank??(r.state==='outside'?'未进前50':''),r.url,r.target,
    r.forecastUV,r.gain,r.selected?'是':'否',
    ...(snapshots?[r.metrics?.baiduMarketing?.volume,r.metrics?.baiduMarketing?.queriedAt]:[]),
    ...(browser?[!r.metrics?.baiduMarketing?'':r.metrics.baiduMarketing.transport==='browser'?'百度关键词规划师·浏览器':'百度营销API·智能匹配·全部设备']:[])
  ])];
  if(format==='csv'){
    const quote=v=>'"'+String(protectedCell(v??'')).replaceAll('"','""')+'"';
    return strToU8('\uFEFF'+data.map(row=>row.map(quote).join(',')).join('\r\n'));
  }
  const ns='http://schemas.openxmlformats.org';
  const sheets=ns+'/spreadsheetml/2006/main';
  const rels=ns+'/officeDocument/2006/relationships';
  const file=(content)=>strToU8('<?xml version="1.0" encoding="UTF-8" standalone="yes"?>'+content);
  const relationship=(type,path)=>file('<Relationships xmlns="'+ns+'/package/2006/relationships"><Relationship Id="rId1" Type="'+rels+'/'+type+'" Target="'+path+'"/></Relationships>');
  const cells=data.map((row,i)=>'<row r="'+(i+1)+'">'+row.map((v,j)=>{
    const ref=String.fromCharCode(65+j)+(i+1);
    return typeof v==='number'?'<c r="'+ref+'"><v>'+v+'</v></c>':
      '<c r="'+ref+'" t="inlineStr"><is><t>'+xmlText(v??'')+'</t></is></c>';
  }).join('')+'</row>').join('');
  return zipSync({
    '[Content_Types].xml':file('<Types xmlns="'+ns+'/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/><Override PartName="/xl/worksheets/sheet1.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/></Types>'),
    '_rels/.rels':relationship('officeDocument','xl/workbook.xml'),
    'xl/workbook.xml':file('<workbook xmlns="'+sheets+'" xmlns:r="'+rels+'"><sheets><sheet name="关键词机会" sheetId="1" r:id="rId1"/></sheets></workbook>'),
    'xl/_rels/workbook.xml.rels':relationship('worksheet','worksheets/sheet1.xml'),
    'xl/worksheets/sheet1.xml':file('<worksheet xmlns="'+sheets+'"><cols><col min="1" max="1" width="40" customWidth="1"/><col min="2" max="15" width="18" customWidth="1"/>'+(snapshots?'<col min="16" max="'+header.length+'" width="36" customWidth="1"/>':'')+'</cols><sheetData>'+cells+'</sheetData></worksheet>')
  });
}

function csv(text){
  const data=[];
  let row=[],value='',quoted=false;
  for(let i=0;i<text.length;i++){
    const c=text[i];
    if(c==='"'){
      if(quoted&&text[i+1]==='"'){value+='"';i++;}
      else if(!quoted&&value||quoted&&text[i+1]&&!/[\r\n,]/.test(text[i+1]))throw Error('CSV 引号格式错误');
      else quoted=!quoted;
    }else if(!quoted&&(c===','||c==='\n')){
      row.push(value.trim());
      if(row.length>256||data.length>10000)throw Error('表格超过 256 列或 10000 行');
      value='';
      if(c==='\n'){data.push(row);row=[];}
    }else if(c!=='\r'||quoted)value+=c;
  }
  if(quoted)throw Error('CSV 引号未闭合');
  if(value||row.length)data.push([...row,value.trim()]);
  return data;
}

const list=v=>Array.isArray(v)?v:v?[v]:[];
function excel(bytes){
  let expanded=0,count=0;
  const z=unzipSync(bytes,{filter:e=>{
    if(++count>1000||(expanded+=e.originalSize)>12_000_000)throw Error('Excel 解压后过大，请拆分后导入');
    return /^xl\/(?:sharedStrings|worksheets\/sheet1)\.xml$/.test(e.name);
  }});
  const parser=new XMLParser({ignoreAttributes:false,removeNSPrefix:true,parseTagValue:false,htmlEntities:false});
  const read=path=>{
    if(!z[path])throw Error('请将关键词表放在 Excel 的首个工作表');
    const xml=strFromU8(z[path]);
    if(/<!DOCTYPE|<!ENTITY/i.test(xml)||XMLValidator.validate(xml)!==true)throw Error('Excel 工作表无效');
    return parser.parse(xml);
  };
  const text=v=>String(v?.t?.['#text']??v?.t??list(v?.r).map(r=>r.t?.['#text']??r.t??'').join(''));
  const strings=z['xl/sharedStrings.xml']?list(read('xl/sharedStrings.xml').sst?.si).map(text):[];
  const sheet=read('xl/worksheets/sheet1.xml').worksheet?.sheetData;
  return list(sheet?.row).map(row=>{
    const cells=[];
    for(const cell of list(row.c)){
      const letters=/^([A-Z]{1,2})\d+$/.exec(cell['@_r']);
      if(!letters||cell.f!==undefined)throw Error('请仅导入普通单元格，公式需先粘贴为值');
      const col=[...letters[1]].reduce((n,c)=>26*n+c.charCodeAt(0)-64,0)-1;
      if(col>255)throw Error('表格超过 256 列');
      const value=cell['@_t']==='s'?strings[Number(cell.v)]:cell['@_t']==='inlineStr'?text(cell.is):cell.v;
      cells[col]=String(value??'').trim();
    }
    return cells;
  });
}

function month(value){
  const date=/^(\d{4})[-/年](\d\d?)(?:[-/月]\d\d?日?|月)?$/.exec(value);
  if(date)return date[1]+'-'+date[2].padStart(2,'0');
  if(/^\d{5}$/.test(value))return new Date((Number(value)-25569)*86400000).toISOString().slice(0,7);
  return value;
}
function number(text,label,line){
  if(!text||text==='/'||text==='—')return null;
  if(!/^(?:\d+|\d{1,3}(?:,\d{3})+)(?:\.\d+)?$/.test(text))throw Error('第 '+line+' 行：'+label+' 应为数字或留空');
  return Number(text.replaceAll(',',''));
}

// Import measurements for existing terms only. Selection, targets and scraped
// position are never overwritten by values from a previously exported sheet.
export async function parseOpportunityImport(file,report){
  if(file.size>limit)throw Error('文件不能超过 2 MB');
  const bytes=new Uint8Array(await file.arrayBuffer());
  let table;
  if(/\.xlsx$/i.test(file.name))table=excel(bytes);
  else if(/\.csv$/i.test(file.name))table=csv(new TextDecoder('utf-8',{fatal:true}).decode(bytes));
  else throw Error('请上传 UTF-8 CSV 或 XLSX 文件');
  const [header,...rows]=table.filter(row=>row.some(Boolean));
  if(!header||!rows.length||rows.length>10000)throw Error('请上传 1–10000 行关键词数据');
  const labels=header.filter(Boolean);
  if(new Set(labels).size!==labels.length)throw Error('请删除重复的列名');
  const locate=(...names)=>header.findIndex(h=>names.includes(h));
  const word=locate('关键词','keyword','keyword_original');
  const volume=locate('百度月均搜索量','月均搜索量','月搜索量','search_volume');
  const date=locate('数据月份','数据日期','月份','period');
  const provider=locate('数据来源','来源','provider');
  const device=locate('设备','设备口径','device');
  const engine=locate('搜索引擎','search_engine'),market=locate('目标市场','market');
  const clicks=locate('月自然点击','自然点击量','点击量','clicks'),uv=locate('当前月UV','月UV','currentUV');
  const rank=locate('平均排名','PC平均排名','averageRank');
  if(word<0||[volume,clicks,uv,rank].every(i=>i<0))throw Error('需含「关键词」和至少一项月度数据，请先导出模板');
  const known=new Map(opportunityRows(report).filter(r=>!report.campaign?.clusters||!r.filtered).map(r=>[normalizedKeyword(r.keyword),r]));
  const merged=new Map((report.opportunities?.entries||[]).map(e=>[normalizedKeyword(e.keyword),e]));
  const seen=new Set();
  let matched=0,skipped=0,replaced=0;
  rows.forEach((line,i)=>{
    const id=normalizedKeyword(line[word]?.replace(/^'(?=[=+@-])/,''));
    if(!known.has(id)){skipped++;return;}
    if(seen.has(id))throw Error('第 '+(i+2)+' 行：关键词重复，请先合并');
    seen.add(id);
    const current=known.get(id);
    const record={
      volume:line[volume]==='<5'?'<5':number(line[volume],'月均搜索量',i+2),currentUV:number(line[uv],'当前月 UV',i+2),
      averageRank:number(line[rank],'平均排名',i+2),clicks:number(line[clicks],'月自然点击',i+2)
    };
    if(Object.values(record).every(v=>v==null))return;
    if(line[device]&&!/^(PC|电脑|桌面|desktop|计算机)$/i.test(line[device])||
       line[engine]&&!/^(百度|baidu)$/i.test(line[engine])||
       line[market]&&!/^(中国大陆|CN)$/i.test(line[market]))
      throw Error('第 '+(i+2)+' 行：请使用中国大陆百度 PC 数据');
    const period=month(line[date]||'');
    const source=line[provider]||file.name.slice(0,100);
    const old=merged.get(id)||{};
    const entry={keyword:current.keyword,category:old.category,selected:old.selected,source,period};
    if(old.period===period&&old.source===source){
      for(const field of Object.keys(record))entry[field]=record[field]??old[field];
    }else Object.assign(entry,record);
    if(old.period)replaced++;
    merged.set(id,entry);
    matched++;
  });
  if(!matched)throw Error('未匹配到带月度数据的关键词，请核对词表');
  const {entries}=normalizeOpportunities({entries:[...merged.values()]},report);
  return {entries,matched,skipped,replaced};
}

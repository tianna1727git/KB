// Runs only in the planner document, including the cross-origin frame inside
// qingge. Never use generic form submission or any ad-management controls.
(() => {
  const {key,read}=globalThis.payoResults;
  const sleep=ms=>new Promise(resolve=>setTimeout(resolve,ms));
  const visible=e=>e.getClientRects().length>0&&getComputedStyle(e).visibility!=='hidden';
  const all=(selector,scope=document)=>[...scope.querySelectorAll(selector)].filter(visible);
  const label=e=>(e.innerText||e.textContent||'').replace(/\s/g,'');
  const changed='未识别到规划师的查询控件，请刷新规划师后重试或在Payo切换查询方式。';
  const occupied='规划师中已有输入或待添加的关键词，请使用单独的空白规划师页面。';
  const stale='未能确认百度已返回本次结果，请检查网络和登录状态后重试。';
  let lastSeed='',active,noticeTimer;
  const pane=document.createElement('div');
  const shadow=pane.attachShadow({mode:'closed'});
  const style=document.createElement('style');
  style.textContent=`
    :host{all:initial;position:fixed;top:14px;right:20px;z-index:2147483646;}
    div{display:flex;align-items:center;gap:14px;padding:10px 14px;background:#fff;
      border:1px solid #e5e5e5;border-radius:10px;box-shadow:0 4px 18px #0001;
      color:#202020;font:14px/1.6 system-ui,sans-serif;max-width:min(420px,80vw)}
    b{font-size:13px}button{border:0;border-radius:6px;padding:6px 12px;
      font:inherit;white-space:nowrap;background:#161616;color:white;cursor:pointer}
    button:hover{background:#333}button:focus-visible{outline:2px solid #585a4a;outline-offset:2px}
  `;
  const card=document.createElement('div'),brand=document.createElement('b');
  brand.textContent='Payo';
  const text=document.createElement('span'),stop=document.createElement('button');
  text.setAttribute('role','status');
  stop.type='button';stop.textContent='停止';
  stop.onclick=()=>active?.abort(Error('已停止浏览器查询。'));
  card.append(brand,text,stop);shadow.append(style,card);
  function show(message,running=false){
    clearTimeout(noticeTimer);
    text.textContent=message;stop.hidden=!running;
    if(!pane.isConnected)document.body.append(pane);
    if(!running)noticeTimer=setTimeout(()=>pane.remove(),3200);
  }
  function one(list){
    if (list.length!==1)throw Error(changed);
    return list[0];
  }
  function nav(){
    if(location.origin!=='https://fengchao.baidu.com'||!location.pathname.startsWith('/fc/toolscenter/orientation/kr/'))throw Error(changed);
    if(all('input[type="password"],input[placeholder*="验证码"],iframe[src*="captcha"]').length)
      throw Error('请在百度完成登录或验证后重试。');
    const group=one(all('.one-access-tabs-nav').filter(n=>label(n).includes('流量查询')));
    const tabs=all('.one-access-tabs-tab-item',group);
    return {expand:one(tabs.filter(t=>label(t)==='关键词')),volume:one(tabs.filter(t=>label(t)==='流量查询'))};
  }
  function input(mode){
    return mode==='expand'?one(all('.kr-search-box-seed input[placeholder*="种子词"]')):
      one(all('.kr-flow-textline textarea[placeholder*="每行一个词"]'));
  }
  function current(){
    const tabs=nav();
    return Object.keys(tabs).find(k=>tabs[k].classList.contains('one-access-tabs-tab-item-is-active'));
  }
  function checkDraft(){
    if(all('.kr-search-box-seed input,.kr-flow-textline textarea,.kr-common-buffer-container input.one-access-ui-pro-text-table-input-line').some(e=>e.value.trim()))throw Error(occupied);
    const chips=all('.kr-search-box-seed .one-access-ui-pro-multiLabel-label');
    if(chips.length && (chips.length!==1||!lastSeed||key(chips[0].innerText)!==key(lastSeed)))throw Error(occupied);
    if(document.querySelector('.one-access-table-body input[type="checkbox"]:checked'))throw Error(occupied);
  }
  chrome.runtime.onMessage.addListener((message,sender,reply)=>{
    if(sender.id!==chrome.runtime.id)return;
    try{
      const mode=current();
      if(message.type==='probe'){
        if(mode)input(mode);
        reply({ready:true,mode});
      }else if(message.type==='paired'){
        show('已连接，请返回Payo开始研究。');
        reply({ready:true});
      }else if(message.type==='select'){
        if(active||!['expand','volume'].includes(message.mode))throw Error(changed);
        checkDraft();
        const target=nav()[message.mode];
        reply({ready:true});
        if(mode!==message.mode)target.click();
      }
    }catch(e){reply({ready:false,error:e.message})}
  });

  async function until(test,signal,timeout=8000,message=changed){
    const end=Date.now()+timeout;
    do{
      signal.throwIfAborted();
      const result=test();
      if(result)return result;
      await sleep(80);
    }while(Date.now()<end);
    throw Error(message);
  }
  const container=mode=>mode==='expand'?'.kr-common-page-container':'.krflow-page-container';
  function body(mode){
    return one(all(container(mode)+' .one-access-table-main .one-access-table-body'));
  }
  const empty=e=>/^(?:未找到任何关键词|暂无数据|暂无相关关键词)/.test(label(e));
  const loading=e=>!!e.closest('.one-access-table-loading-backdrop')||label(e).startsWith('加载中');
  function snapshot(e){
    return e.querySelectorAll('tr').length+':'+[...e.querySelectorAll('tr')].map(r=>r.cells[1]?.textContent||'').join('|');
  }
  async function runSearch(mode,words,signal){
    if(current()!==mode)throw Error(changed);
    checkDraft();
    const chip=all('.kr-search-box-seed .one-access-ui-pro-multiLabel-label')[0];
    if(mode==='expand'&&chip){
      // Only remove a chip previously submitted by this document's own job.
      one(all('button.one-access-ui-pro-multiLabel-label-del',chip)).click();
      await until(()=>!chip.isConnected,signal);
      lastSeed='';
    }
    const field=input(mode);
    if(field.value||field.disabled||field.readOnly)throw Error(occupied);
    const value=words.join('\n');
    const proto=mode==='expand'?HTMLInputElement.prototype:HTMLTextAreaElement.prototype;
    Object.getOwnPropertyDescriptor(proto,'value').set.call(field,value);
    field.dispatchEvent(new Event('input',{bubbles:true}));
    const action=await until(()=>{
      const buttons=mode==='expand'?all('.kr-search-box-seed > button'):all('.kr-flow-textline button.krflow-search-button');
      const button=one(buttons.filter(b=>label(b)===(mode==='expand'?'开始拓词':'立即查询')));
      return !button.disabled&&!button.className.includes('disabled')&&button;
    },signal,3500);
    if(field.value!==value||!field.isConnected||current()!==mode)throw Error(occupied);
    const before=body(mode);
    if(loading(before))throw Error('规划师有其他查询正在进行，请稍后再试。');
    const prior=snapshot(before);
    let refreshed=false;
    const observer=new MutationObserver(records=>{
      if(records.some(record=>record.oldValue?.includes('one-access-table-loading-backdrop') ||
           [...record.addedNodes].some(n=>n.textContent?.includes('加载中'))))refreshed=true;
    });
    observer.observe(before.closest('.one-access-table')||before,{subtree:true,childList:true,attributes:true,attributeOldValue:true,attributeFilter:['class']});
    try{
      signal.throwIfAborted();
      action.click();
      if(mode==='expand')lastSeed=value;
      await until(()=>{
        if(current()!==mode)throw Error(changed);
        const el=all(container(mode)+' .one-access-table-main .one-access-table-body')[0];
        if(!el)return false;
        if(loading(el)){refreshed=true;return false}
        if(!refreshed&&snapshot(el)===prior)return false;
        return empty(el)||[...el.querySelectorAll('tr td:nth-child(2)')].some(cell=>cell.textContent.trim());
      },signal,24000,stale);
    }finally{observer.disconnect()}
    if(mode==='expand'){
      const tags=all('.kr-search-box-seed .one-access-ui-pro-multiLabel-label');
      if(tags.length!==1||key(tags[0].innerText)!==key(value))throw Error(stale);
    }
    return collect(mode,words,signal);
  }

  // Only rows intersecting the scrollport have a keyword in Baidu's table.
  // Re-read overlapping viewports; values never inherit a different row's key.
  async function collect(mode,words,signal){
    const viewport=body(mode);
    if(empty(viewport))return [];
    if (!viewport.clientHeight)throw Error('请展开百度规划师窗口后重试。');
    const byWord=new Map(),requested=new Map(words.map(w=>[key(w),w]));
    const limit=mode==='expand'?50:words.length;
    const advance=Math.max(40,Math.floor(viewport.clientHeight*0.75));
    for(let i=0;i<70;i++){
      signal.throwIfAborted();
      const offset=Math.min(i*advance,Math.max(0,viewport.scrollHeight-viewport.clientHeight));
      viewport.scrollTop=offset;
      await sleep(230);
      signal.throwIfAborted();
      if(!viewport.isConnected||current()!==mode||loading(viewport))throw Error(stale);
      for(const row of read(mode)){
        const id=key(row.keyword);
        if(mode==='volume'){
          if(!requested.has(id))throw Error(stale);
          if(byWord.has(id)&&byWord.get(id).volume!==row.volume)throw Error(stale);
          row.keyword=requested.get(id);
        }
        byWord.set(id,row);
        if(byWord.size>=limit)break;
      }
      if(byWord.size>=limit||offset+viewport.clientHeight>=viewport.scrollHeight-1)break;
    }
    viewport.scrollTop=0;
    if(!byWord.size)throw Error(stale);
    return [...byWord.values()];
  }

  chrome.runtime.onConnect.addListener(port=>{
    if(port.name!=='payo-query-v1'||port.sender?.id!==chrome.runtime.id)return;
    const task=new AbortController();
    port.onDisconnect.addListener(()=>task.abort(Error('已停止浏览器查询。')));
    port.onMessage.addListener(async ({mode,words,label})=>{
      if(active)return port.postMessage({error:'正在处理另一项查询，请稍后重试。'});
      active=task;
      show(label,true);
      const heartbeat=setInterval(()=>{
        if(!task.signal.aborted)port.postMessage({working:true});
      },10000);
      try{
        const rows=await runSearch(mode,words,task.signal);
        port.postMessage({rows});
      }catch(error){
        try{port.postMessage({error:error.message})}catch{/* Payo closed the job. */}
      }finally{
        clearInterval(heartbeat);
        active=undefined;
        pane.remove();
      }
    });
  });
})();

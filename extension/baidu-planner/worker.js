// Only a user click on the planner can pair a tab. Keep the tab ID in session
// memory, and never transfer the account URL, page markup or login state.
const planner = /^https:\/\/(?:qingge\.baidu\.com\/ad\/toolsCenter\/kr|fengchao\.baidu\.com\/fc\/toolscenter\/orientation\/kr)(?:[/?#]|$)/i;
const reconnect = '请打开百度关键词规划师，刷新页面后点击插件图标重新连接。';
const abort = '查询已停止。';
const pause = ms => new Promise(resolve => setTimeout(resolve, ms));
let running;

async function badge(tabId, text, title) {
  await chrome.action.setBadgeBackgroundColor({tabId, color: '#161616'});
  await chrome.action.setBadgeText({tabId, text});
  await chrome.action.setTitle({tabId, title});
}
async function probe(tabId) {
  if (!Number.isInteger(tabId)) return false;
  try {
    const status = await chrome.tabs.sendMessage(tabId, {type:'probe'});
    return status?.ready === true;
  } catch { return false; }
}
chrome.action.onClicked.addListener(async tab => {
  if (running) return;
  const tabId = tab.id;
  if (!planner.test(tab.url) || !await probe(tabId)) {
    await badge(tabId,'!',reconnect);
    return;
  }
  const {paired} = await chrome.storage.session.get('paired');
  if (paired && paired !== tabId) await chrome.action.setBadgeText({tabId:paired,text:''}).catch(()=>{});
  await chrome.storage.session.set({paired:tabId});
  await badge(tabId,'OK','已连接，请返回Payo选择关键词');
  await chrome.tabs.sendMessage(tabId,{type:'paired'}).catch(()=>{});
});
chrome.tabs.onRemoved.addListener(async id => {
  const {paired} = await chrome.storage.session.get('paired');
  if (id === paired) await chrome.storage.session.remove('paired');
});

function checked(words, limit) {
  if (!Array.isArray(words) || !words.length || words.length > limit ||
      words.some(w => typeof w !== 'string' || !w.trim() || w.length > 80 || /[\p{Cc};；]/u.test(w)))
    throw Error('请检查关键词的数量、长度及分隔符。');
  return words;
}

// Switching planner tabs may remount Baidu's cross-origin frame. Only begin a
// query after a fresh probe of the requested tab; never replay a submitted job.
async function select(tabId, mode, signal) {
  signal.throwIfAborted();
  const first = await probe(tabId);
  if (!first) throw Error(reconnect);
  const current = await chrome.tabs.sendMessage(tabId,{type:'select',mode}).catch(()=>null);
  if (current?.error) throw Error(current.error);
  for (let i=0;i<50;i++) {
    signal.throwIfAborted();
    const state = await chrome.tabs.sendMessage(tabId,{type:'probe'}).catch(()=>null);
    if (state?.ready && state.mode===mode) return;
    await pause(300);
  }
  throw Error('无法打开规划师的查询页，请确认登录状态和页面是否加载完成。');
}
function query(tabId, mode, words, signal, label) {
  signal.throwIfAborted();
  return new Promise((resolve,reject)=>{
    const channel=chrome.tabs.connect(tabId,{name:'payo-query-v1'});
    const cancel=()=>end(abort);
    const timer=setTimeout(()=>end('百度查询超时，请确认规划师页面后重试。'),55000);
    function end(error, rows) {
      clearTimeout(timer);
      signal.removeEventListener('abort',cancel);
      channel.disconnect();
      if (error) reject(Error(error)); else resolve(rows);
    }
    signal.addEventListener('abort',cancel,{once:true});
    channel.onDisconnect.addListener(()=>{void chrome.runtime.lastError; end(reconnect)});
    channel.onMessage.addListener(reply=>{
      if (reply.working) return;
      if (reply.error) end(reply.error);
      else if (Array.isArray(reply.rows)) end(null,reply.rows);
      else end('未收到有效的百度查询结果。');
    });
    channel.postMessage({mode,words,label});
  });
}

chrome.runtime.onConnectExternal.addListener(port=>{
  const sender=port.sender;
  if (port.name!=='payo-planner-v1' || sender?.origin!=='https://stage.tianna.net.cn' ||
      sender.frameId!==0 || !sender.tab?.id || sender.id) return port.disconnect();
  const task=new AbortController();
  const {signal}=task;
  let tabId, phase='start';
  const send=message=>{if(!signal.aborted)port.postMessage(message)};
  async function end() {
    if (signal.aborted) return;
    task.abort(Error(abort));
    if (running!==task) return;
    running=undefined;
    if (!tabId) return;
    const tab=await chrome.tabs.get(tabId).catch(()=>null);
    if (tab?.active && !running) await chrome.tabs.update(sender.tab.id,{active:true}).catch(()=>{});
  }
  port.onDisconnect.addListener(end);
  port.onMessage.addListener(async msg=>{
    try {
      if (msg?.type==='probe' && phase==='start') {
        const {paired}=await chrome.storage.session.get('paired');
        return send({type:'status',ready:await probe(paired)});
      }
      const expanding=msg?.type==='expand';
      if (!(expanding || msg?.type==='volume') ||
          !(phase==='start'||phase==='expanded'&&!expanding)) throw Error('查询顺序无效，请重新开始。');
      const words=checked(msg.words,expanding?12:1000);
      if (running && running!==task) throw Error('已有研究正在使用规划师，请等它完成后再试。');
      running=task;
      phase='busy';
      if (!tabId) {
        tabId=(await chrome.storage.session.get('paired')).paired;
        if (!await probe(tabId)) throw Error(reconnect);
        signal.throwIfAborted();
        await chrome.tabs.update(tabId,{active:true});
      }
      await select(tabId,msg.type,signal);
      const result=[];
      const size=expanding?1:20;
      for (let i=0;i<words.length;i+=size) {
        const batch=words.slice(i,i+size);
        const label=expanding?'正在拓词（'+(i+1)+'/'+words.length+'）':
          '正在查询月均搜索量（'+(i+batch.length)+'/'+words.length+'）';
        send({type:'progress',message:label});
        const rows=await query(tabId,msg.type,batch,signal,label);
        if (expanding) result.push({seed:batch[0],keywords:rows.map(r=>r.keyword).slice(0,50)});
        else result.push(...rows);
      }
      phase=expanding?'expanded':'done';
      send(expanding?{type:'expanded',expansions:result}:{type:'measured',volumes:result});
    } catch (e) {
      send({type:'error',message:e instanceof Error && /[\u4e00-\u9fff]/.test(e.message)?e.message:reconnect});
      await end();
    }
  });
});

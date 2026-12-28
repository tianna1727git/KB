import {browserPlan} from '../lib/studio/browser-candidates.mjs';
import {baiduWordLength} from '../lib/studio/seo-keywords.mjs';

// Stable public ID of the unpacked MV3 distribution. No window message relay.
const extensionId='lbmhamcgegokcpejecahfeeakhnhphaj';
type Expansion={seed:string;keywords:string[]};
type Volume={keyword:string;volume:number|'<5'};
export type BrowserResearch={expansions:Expansion[];volumes:Volume[]};
type Reply={type:string;message?:string;ready?:boolean;expansions?:Expansion[];volumes?:Volume[]};
type Port={
  onMessage:{addListener(cb:(reply:Reply)=>void):void};
  onDisconnect:{addListener(cb:()=>void):void};
  postMessage(data:object):void;
  disconnect():void;
};
type Runtime={connect:(id:string,options:{name:string})=>Port;lastError?:unknown};
type Progress=(label:string)=>void;
function runtime(){
  return (window as Window & {chrome?:{runtime?:Runtime}}).chrome?.runtime;
}
function connect(){
  return runtime()?.connect?.(extensionId,{name:'payo-planner-v1'});
}

export function plannerStatus():Promise<'ready'|'disconnected'|'missing'>{
  return new Promise(resolve=>{
    let port:Port|undefined;
    const timer=setTimeout(()=>done('missing'),3500);
    function done(status:'ready'|'disconnected'|'missing'){
      clearTimeout(timer);resolve(status);port?.disconnect();
    }
    try{
      port=connect();
      if(!port)return done('missing');
      port.onDisconnect.addListener(()=>{void runtime()?.lastError;done('missing')});
      port.onMessage.addListener(reply=>done(reply.ready?'ready':'disconnected'));
      port.postMessage({type:'probe'});
    }catch{done('missing')}
  });
}

type ResearchInput={topic:string;clusters:object[];brand?:object;expand?:string;previous?:object;signal:AbortSignal;onProgress:Progress};
export function runPlanner(input:ResearchInput){
  const {seeds}=browserPlan(input);
  return research(seeds,expansions=>browserPlan({...input,expansions}).words,input.signal,input.onProgress);
}

export function queryPlannerVolumes(words:string[],signal:AbortSignal,onProgress:Progress){
  return research([],()=>words.filter(word=>baiduWordLength(word)<=40),signal,onProgress);
}

function research(seeds:string[],shortlist:(rows:Expansion[])=>string[],signal:AbortSignal,onProgress:Progress):Promise<BrowserResearch>{
  return new Promise((resolve,reject)=>{
    const lost='插件连接中断，请重新连接百度关键词规划师后重试。';
    let port:Port|undefined;
    let timer:ReturnType<typeof setTimeout>;
    let finished=false;
    let expansions:Expansion[]=[];
    let phase=seeds.length?'expand':'volume';
    function finish(error?:unknown,volumes:Volume[]=[]){
      if(finished)return;
      finished=true;
      clearTimeout(timer);
      signal.removeEventListener('abort',cancel);
      port?.disconnect();
      if(error)reject(error);
      else resolve({expansions,volumes});
    }
    function timeout(){
      clearTimeout(timer);
      timer=setTimeout(()=>finish(Error('规划师未响应，请查看百度页面后重试。')),75000);
    }
    function cancel(){finish(new DOMException('已停止查询','AbortError'))}
    function measure(){
      phase='volume';
      const words=shortlist(expansions);
      if(!words.length){
        if(!expansions.length)throw Error('没有可查量的关键词，请检查关键词长度。');
        finish();return;
      }
      onProgress('正在查询'+words.length+'个关键词的月均搜索量…');
      port!.postMessage({type:phase,words});
    }
    if(signal.aborted)return cancel();
    signal.addEventListener('abort',cancel,{once:true});
    try{
      port=connect();
      if(!port)return finish(Error(lost));
      port.onDisconnect.addListener(()=>{void runtime()?.lastError;finish(Error(lost))});
      port.onMessage.addListener(reply=>{
        if(finished)return;
        timeout();
        try{
          if(reply.type==='progress'&&reply.message)return onProgress(reply.message);
          if(reply.type==='error')throw Error(reply.message||lost);
          if(phase==='expand'&&reply.type==='expanded'&&Array.isArray(reply.expansions)){
            expansions=reply.expansions;
            measure();return;
          }
          if(phase==='volume'&&reply.type==='measured'&&Array.isArray(reply.volumes)){
            finish(undefined,reply.volumes);return;
          }
          throw Error(lost);
        }catch(error){finish(error)}
      });
      timeout();
      if(seeds.length)port.postMessage({type:'expand',words:seeds});
      else measure();
    }catch(error){finish(error)}
  });
}

import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {runInNewContext} from 'node:vm';

const source=readFileSync('extension/baidu-planner/planner.js','utf8');

// Baidu clears the seed input's placeholder once the first tag is present.
function planner({tagged=true}={}){
  let receive,mode='expand';
  const visible={getClientRects:()=>[{}]};
  const tab=(id,innerText)=>({...visible,innerText,classList:{contains:()=>mode===id},click:()=>{mode=id;}});
  const tabs=[tab('expand','关键词'),tab('volume','流量查询')];
  const seed={...visible,value:'',placeholder:''};
  const elements={
    '.one-access-tabs-nav':{...visible,innerText:'关键词 流量查询',querySelectorAll:()=>tabs},
    '.kr-search-box-seed input':seed,
    '.kr-search-box-seed .one-access-ui-pro-multiLabel-label':tagged&&{...visible,innerText:'AI订阅'},
    '.kr-flow-textline textarea':{...visible,value:'',placeholder:''},
  };
  const document={
    createElement:()=>({attachShadow(){return this;},append(){},setAttribute(){}}),
    querySelectorAll:selector=>selector.split(',').map(s=>elements[s.trim()]).filter(Boolean),
    querySelector:()=>null,
  };
  const runtime={id:'test',onMessage:{addListener(fn){receive=fn;}},onConnect:{addListener(){}}};
  runInNewContext(source,{document,chrome:{runtime},payoResults:{key:s=>s},
    location:new URL('https://fengchao.baidu.com/fc/toolscenter/orientation/kr/'),
    getComputedStyle:()=>({visibility:'visible'})});
  return {seed,send(message){
    let result;
    receive(message,{id:runtime.id},reply=>{result={...reply};});
    return result;
  }};
}

test('planner recognizes an empty placeholder but preserves a user-owned seed tag',()=>{
  const {send}=planner();
  assert.deepEqual(send({type:'probe'}),{ready:true,mode:'expand',canQuery:true});
  assert.equal(send({type:'select',mode:'volume'}).ready,false);
  assert.equal(send({type:'probe'}).mode,'expand');
});

test('switching to volume cannot discard an unfinished seed draft',()=>{
  const {send,seed}=planner({tagged:false});
  seed.value='尚未提交的关键词';
  assert.equal(send({type:'probe'}).ready,true);
  assert.equal(send({type:'select',mode:'volume'}).ready,false);
  assert.equal(seed.value,'尚未提交的关键词');
  assert.equal(send({type:'probe'}).mode,'expand');
});

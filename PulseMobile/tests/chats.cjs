const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const path = require('node:path');
const ts = require('typescript');
const { QueryClient } = require('@tanstack/react-query');
function load(file, imports = {}, globals = {}) {
  const exports = {};
  const code = ts.transpileModule(fs.readFileSync(path.join(__dirname,'..',file),'utf8'), {
    compilerOptions:{ module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022,jsx:ts.JsxEmit.React,esModuleInterop:true },
  }).outputText;
  vm.runInNewContext(code,{ exports,require:name => imports[name] ?? require(name),console,setTimeout,clearTimeout,setInterval,clearInterval,AbortController,FormData,Response,...globals });
  return exports;
}
const model = load('src/chat/model.ts');
const tick = () => new Promise(resolve => setImmediate(resolve));
const json = value => JSON.parse(JSON.stringify(value));
const message = (id,sequence,version='1',extra={}) => ({ Id:id,ChatId:'a',Sequence:sequence,Version:version,ClientMessageId:id,Author:{ AdminId:7,DisplayName:'Сотрудник' },Text:id,Attachments:[],CreatedAt:'2026-11-01T10:00:00Z',...extra });
function hooks() {
  const slots=[]; const effects=[]; let cursor=0; let dirty=true; let value;
  const api = {
    createContext:() => ({ Provider:'Provider' }),createElement:(type,props,...children) => ({ type,props:{...props,children} }),
    useRef(initial) { const index=cursor++; return slots[index] ??= { current:initial }; },
    useState(initial) { const index=cursor++; if (!(index in slots)) slots[index]=typeof initial==='function' ? initial() : initial;
      return [slots[index],next => { next=typeof next==='function' ? next(slots[index]) : next; if (!Object.is(slots[index],next)) { slots[index]=next; dirty=true; } }]; },
    useEffect(callback,deps) { const index=cursor++; const prior=slots[index]; if (!prior || deps.some((v,i)=>!Object.is(v,prior.deps[i]))) effects.push(()=> { prior?.cleanup?.(); slots[index]={ deps,cleanup:callback() }; }); },
  };
  return { api,render(fn) { let count=0; do { assert.ok(count++<30,'render loop'); dirty=false;cursor=0;value=fn(); while(effects.length) effects.shift()(); } while(dirty);return value; },unmount() { slots.forEach(slot=>slot?.cleanup?.()); } };
}
function providerFixture() {
  const lifecycle=hooks(); let epoch=1; let event; let send=async (_id,body)=>message('saved','1','1',{ ClientMessageId:body.clientMessageId,Text:body.text }); let read=async (_id,sequence)=>({ LastReadSequence:sequence,UnreadCount:0 });
  let uuid=0; const requests=[]; const receipts=[];
  const client=new QueryClient({ defaultOptions:{ queries:{ retry:false,gcTime:0 } } });
  class ApiError extends Error { constructor(text,status) { super(text);this.status=status; } }
  const navigation={ activeChatId:'a',hasChatOverlay:()=>false };
  const { ChatProvider }=load('src/chat/ChatProvider.tsx',{
    react:lifecycle.api,'@tanstack/react-query':{ useQueryClient:()=>client },'expo-crypto':{ randomUUID:()=>`uuid-${++uuid}` },
    '../api/client':{ getSessionEpoch:()=>epoch,ApiError },
    '../api/chats':{ chatsApi:{ send:async (...args)=>{ requests.push(json(args));return send(...args); },read:async (...args)=>{ receipts.push(args);return read(...args); } } },
    './model':model,'./bridge':{ subscribeChatEvents:fn=>{ event=fn; return ()=>{}; } },
    './files':{ clearChatFiles:()=>{},allowChatFiles:()=>{},cleanPreviousChatFiles:()=>{} },'./navigation':navigation,'react-native':{ AppState:{ currentState:'active' } },
  });
  const render=()=>lifecycle.render(()=>ChatProvider({ children:null })).props.value;
  return { render,client,requests,receipts,navigation,ApiError,unmount:()=>{ lifecycle.unmount();client.clear(); },
    setSend:fn=>{send=fn;},changeSession:()=>{epoch++;},emit:(name,payload)=>event(name,payload) };
}
test('HTTP normalizes nested chat DTOs, preserves decimal strings and uses JWT adminId',async()=>{
  const published=[];const calls=[];
  const client=load('src/api/client.ts',{'../config':{ API_BASE_URL:'https://fixture' },'../data/changes':{ publishDataChange:x=>published.push(x) }},{fetch:async(url,options)=>{ calls.push([url,options]);return new Response(JSON.stringify({ id:'a',revision:'9007199254740993',author:{ adminId:71 },sequence:'9007199254740995',version:'2' }),{headers:{'content-type':'application/json'}}); }});
  const payload=Buffer.from(JSON.stringify({ adminId:'71',exp:9999999999 })).toString('base64url');
  client.setAuthSession({ accessToken:`header.${payload}.signature`,refreshToken:'refresh' });
  assert.equal(client.tokenAdminId(client.getAccessToken()),71);assert.equal(client.tokenAdminId('bad'),null);
  const api=load('src/api/chats.ts',{'./client':client}).chatsApi;
  const result=await api.send('a',{clientMessageId:'u',text:'Hello',replyToMessageId:null,attachmentIds:[]});
  assert.equal(result.Author.AdminId,71); assert.equal(result.Sequence,'9007199254740995');assert.equal(result.Revision,'9007199254740993');
  assert.equal(calls[0][1].headers.Authorization,`Bearer header.${payload}.signature`);assert.deepEqual(published,[]);
});
test('large sequences sort exactly, newer tombstone wins, Unicode limit counts scalars',()=>{
  assert.equal(model.compareSequence('9007199254740993','9007199254740992'),1);
  const merged=model.mergeMessages([message('b','9007199254740993'),message('a','9007199254740992'),message('b','9007199254740993','2',{DeletedAt:'now'}),message('b','9007199254740993')]);
  assert.deepEqual(json(merged.map(m=>m.Id)),['a','b']);assert.equal(merged[1].DeletedAt,'now');
  assert.equal(model.textLength('😀'.repeat(4096)),4096);
});
test('recovery traverses a message burst back to the loaded anchor and re-reads deletions',async()=>{
  const calls=[]; const pages={ latest:{Items:[message('n','150')],HasOlder:true,OldestSequence:'150'},150:{Items:[message('m','100')],HasOlder:true,OldestSequence:'100'},100:{Items:[message('o','50','2',{DeletedAt:'now'})],HasOlder:false,OldestSequence:'50'} };
  const result=await model.fetchRange(async before=>{calls.push(before);return pages[before??'latest'];},'50');
  assert.deepEqual(calls,[undefined,'150','100']);assert.equal(result.messages[0].DeletedAt,'now');assert.equal(result.hasOlder,false);
});
test('failed send retries immutable body and id, never duplicates after lost response history confirmation',async()=>{
  const f=providerFixture(); let state=f.render();
  f.setSend(async()=>{throw new Error('lost response');});
  state.draft('a','First'); await f.render().send('a');state=f.render();
  assert.equal(f.requests.length,1);assert.equal(state.rooms.a.pending[0].state,'failed');
  state.draft('a','Next draft');const failed=f.render().rooms.a.pending[0];
  await f.render().send('a',failed);
  assert.deepEqual(f.requests[0],f.requests[1]);assert.equal(f.render().rooms.a.draft,'Next draft');
  f.client.setQueryData(model.chatKeys.history('a'),{messages:[message('saved','1','1',{ClientMessageId:failed.request.clientMessageId})],hasOlder:false,oldest:'1'});
  assert.equal(f.render().rooms.a.pending.length,0);f.unmount();
});
test('drafts are per chat; previous session completion cannot populate cache or new state',async()=>{
  const f=providerFixture();let finish;
  f.setSend(()=>new Promise(resolve=>{finish=resolve;}));
  f.render().draft('a','A');f.render().draft('b','B');
  const promise=f.render().send('a'); f.changeSession(); finish(message('late','2'));await promise;
  assert.equal(f.client.getQueryData(model.chatKeys.history('a')),undefined);
  const next=providerFixture();assert.deepEqual(json(next.render().rooms),{});next.unmount();f.unmount();
});
test('chat events invalidate only chat keys; read changes leave history untouched; revoke purges drafts and history',async()=>{
  const f=providerFixture();f.render();
  const keys=[model.chatKeys.lists,model.chatKeys.detail('a'),model.chatKeys.history('a'),['experiences','detail',42]];
  keys.forEach(key=>f.client.setQueryData(key,{messages:[]}));
  f.client.setQueryData(keys[0],{pages:[{Items:[{Id:'a'}],NextCursor:null}],pageParams:[undefined]});
  f.emit('ChatReadChanged',{chatId:'a'});
  assert.equal(f.client.getQueryState(keys[0]).isInvalidated,true);assert.equal(f.client.getQueryState(keys[2]).isInvalidated,false);assert.equal(f.client.getQueryState(keys[3]).isInvalidated,false);
  f.render().draft('a','secret');f.emit('ChatAccessChanged',{chatId:'a',hasAccess:false});
  assert.equal(f.render().denied.has('a'),true);assert.equal(f.render().rooms.a.draft,'');assert.equal(f.client.getQueryData(keys[2]),undefined);f.unmount();
});
test('read coalescing uses highest visible sequence and cancels a queued receipt behind an overlay',async()=>{
  const f=providerFixture();f.render();
  f.render().read('a','9007199254740992'); f.render().read('a','9007199254740993');
  await new Promise(resolve=>setTimeout(resolve,450));assert.equal(f.receipts.length,1);assert.equal(f.receipts[0][1],'9007199254740993');
  f.render().read('a','9007199254740993');await new Promise(resolve=>setTimeout(resolve,450));assert.equal(f.receipts.length,1);
  f.navigation.hasChatOverlay=()=>true;f.render().read('a','9007199254740994');await new Promise(resolve=>setTimeout(resolve,450));assert.equal(f.receipts.length,1);f.unmount();
});
test('push navigation flushes all local forms before closing; failed storage never closes a form',async()=>{
  const nav=load('src/chat/navigation.ts');const actions=[];
  const stop=nav.registerChatWindow({prepare:async()=>{actions.push('save latest');},close:()=>actions.push('close')});
  assert.equal(await nav.prepareChatNavigation(()=>true),true);assert.deepEqual(actions,['save latest','close']);stop();
  nav.registerChatWindow({prepare:async()=>{throw new Error('disk full');},close:()=>actions.push('bad close')});
  await assert.rejects(nav.prepareChatNavigation(()=>true),/disk full/);assert.equal(actions.includes('bad close'),false);
});
test('push navigation waits for native picker return and abandons previous session',async()=>{
  const nav=load('src/chat/navigation.ts');const end=nav.beginNativeOperation();let closed=false;
  nav.registerChatWindow({prepare:async()=>{},close:()=>{closed=true;}});
  let current=true;const transition=nav.prepareChatNavigation(()=>current);await tick();assert.equal(closed,false);current=false;end();
  assert.equal(await transition,false);assert.equal(closed,false);
});

function pushFixture({ granted=true }={}) {
  const lifecycle=hooks();let epoch=1;let tokenListener;let responseListener;let endSession;let networkListener;
  let permission=granted;let token='fcm-first';let requests=0;let unregistered=0;let cleared=0;let nextResponse=null;let deviceJob=async()=>{};
  const storage=new Map();const devices=[];const legacy=[];const routes=[];const errors=[];
  const notifications={
    getPermissionsAsync:async()=>({granted:permission}),requestPermissionsAsync:async()=>{requests++;return {granted:permission};},
    getDevicePushTokenAsync:async()=>{tokenListener?.({data:token});return {data:token};},
    addPushTokenListener:fn=>{tokenListener=fn;return {remove(){tokenListener=null;}};},
    addNotificationResponseReceivedListener:fn=>{responseListener=fn;return {remove(){responseListener=null;}};},
    getLastNotificationResponse:()=>nextResponse,clearLastNotificationResponse:()=>{cleared++;nextResponse=null;},
    unregisterForNotificationsAsync:async()=>{unregistered++;},
  };
  const { PushProvider }=load('src/chat/PushProvider.tsx',{
    react:lifecycle.api,'react-native':{ AppState:{ currentState:'active',addEventListener:()=>({remove(){}}) },Platform:{OS:'android'},Alert:{alert(){}} },
    '@react-native-async-storage/async-storage':{getItem:async key=>storage.get(key)??null,setItem:async(key,value)=>{storage.set(key,value);}},
    'expo-crypto':{randomUUID:()=> 'installation'},'expo-router':{usePathname:()=>'/chats',useRootNavigationState:()=>({key:'ready'}),useRouter:()=>({push:value=>routes.push(value)})},
    '@tanstack/react-query':{onlineManager:{subscribe:fn=>{networkListener=fn;return ()=>{};}}},
    '../api/chats':{chatsApi:{device:async(id,value)=>{devices.push([id,value]);await deviceJob();},revokeDevice:async id=>devices.push(['revoke',id]),detail:async()=>({Id:'a'})}},
    '../api/client':{getSessionEpoch:()=>epoch,onSessionEnding:fn=>{endSession=fn;return ()=>{};}},
    '../api/workers':{workersApi:{updateFcmToken:async(id,value)=>legacy.push([id,value])}},
    '../store/auth':{useAuth:()=>({worker:{Id:99},status:'signedIn',sessionId:1})},
    '../utils/notifications':{getNotificationsModule:()=>notifications,setupNotificationChannels:async()=>{}},
    './navigation':{prepareChatNavigation:async valid=>valid()},'../components/ToastProvider':{useToast:()=>({error:(...value)=>errors.push(value)})},
  });
  const render=()=>lifecycle.render(()=>PushProvider({children:null})).props.value;
  const response=id=>({notification:{request:{identifier:id,content:{data:{chatId:'11111111-1111-4111-8111-111111111111',eventId:id}}}}});
  return {render,devices,legacy,routes,errors,storage,get requests(){return requests;},get unregistered(){return unregistered;},get cleared(){return cleared;},
    async settle(){render();await tick();render();await tick();return render();},
    token(value){token=value;tokenListener?.({data:value});},tap(id){responseListener?.(response(id));},network(){networkListener(true);},
    logout:()=>endSession(),changeSession:()=>{epoch++;},setDevice:fn=>{deviceJob=fn;},unmount:()=>lifecycle.unmount(),
  };
}
test('native token callback and initial token fetch share registration, update legacy worker, rotate and revoke',async()=>{
  const f=pushFixture();await f.settle();
  assert.deepEqual(f.devices,[['installation','fcm-first']]);assert.deepEqual(f.legacy,[[99,'fcm-first']]);assert.equal(f.requests,0);
  f.token('fcm-second');await f.settle();assert.deepEqual(f.devices[1],['installation','fcm-second']);assert.equal(f.legacy.length,2);
  await f.logout();assert.deepEqual(f.devices.at(-1),['revoke','installation']);assert.equal(f.unregistered,1);f.unmount();
});
test('permission refusal does not register and startup never requests system permission',async()=>{
  const f=pushFixture({granted:false});await f.settle();assert.equal(f.requests,0);assert.equal(f.devices.length,0);
  await f.render().enable();assert.equal(f.requests,1);assert.equal(f.devices.length,0);f.unmount();
});
test('notification tap is checked once, cleared and cannot create duplicate chat screens',async()=>{
  const f=pushFixture();await f.settle();f.tap('event');await f.settle();assert.equal(f.routes.length,1);assert.ok(f.cleared>0);
  f.tap('event');await f.settle();assert.equal(f.routes.length,1);f.unmount();
});
test('late device registration cannot update the legacy token of another session; reconnect retries failed registration',async()=>{
  const f=pushFixture();let finish;f.setDevice(()=>new Promise(resolve=>{finish=resolve;}));f.render();await tick();
  f.changeSession();finish();await f.settle();assert.equal(f.legacy.length,0);f.unmount();
  const retry=pushFixture();let fail=true;retry.setDevice(async()=>{if(fail)throw new Error('chat API disabled');});await retry.settle();assert.ok(retry.legacy.length>0,'legacy notifications work even with disabled chat API');
  fail=false;retry.network();await retry.settle();assert.equal(retry.render().enabled,true);retry.unmount();
});

test('report push flush saves text before debounce and propagates failure without sending a report',async()=>{
  const lifecycle=hooks();let prepare;let saved;let fail=false;let queued=0;let closed=false;
  const component=name=>({[name]:name});
  const {ReportFormSheet}=load('src/components/ReportFormSheet.tsx',{
    react:lifecycle.api,'expo-image-picker':{},'react-native':{ StyleSheet:{create:x=>x,absoluteFill:{}},Platform:{OS:'android'},Alert:{alert(){}} },
    'react-native-safe-area-context':component('SafeAreaView'),'@expo/vector-icons':component('MaterialCommunityIcons'),
    './AppText':component('AppText'),'./FormInput':component('FormInput'),'./MediaThumb':component('MediaThumb'),'./DraftConflictSheet':component('DraftConflictSheet'),
    './ToastProvider':{useToast:()=>({error(){},info(){}})},'../contexts/ReportQueueContext':{useReportQueue:()=>({enqueueReport:async()=>{queued++;}})},
    '../store/reportDrafts':{getReportDraft:async()=>null,hasDraftMeaningfulChanges:()=>false,saveReportDraft:async draft=>{if(fail)throw new Error('disk full');saved=draft;}},
    '../theme/tokens':{colors:{},radius:{},spacing:{},touchTargetMin:48},'../utils/date':{formatTimeHM:x=>x},
    '../chat/useChatWindow':{useChatWindow:(_visible,_close,flush)=>{prepare=flush;}},'../chat/navigation':{beginNativeOperation:()=>()=>{}},
  });
  const render=()=>lifecycle.render(()=>ReportFormSheet({visible:true,experienceId:42,workerId:7,report:null,onClose:()=>{closed=true;},onSaved(){}}));
  render();await tick();let tree=render();
  const find=node=>{if(!node || typeof node!=='object')return null;if(node.type==='FormInput' && node.props.label==='Выполненные работы')return node;for(const child of (node.props?.children??[]).flat(Infinity)){const found=find(child);if(found)return found;}return null;};
  find(tree).props.onChangeText('Только что введено');render();
  assert.equal(saved,undefined);await prepare();assert.equal(saved.doneWork,'Только что введено');assert.equal(queued,0);assert.equal(closed,false);
  fail=true;await assert.rejects(prepare(),/disk full/);assert.equal(closed,false);lifecycle.unmount();
});

test('attachments use fresh bearer and a temporary session file; a late download after logout never opens',async()=>{
  let epoch=1;let finish;let opened=0;let deleted=0;const requests=[];
  class Directory { constructor(...parts){this.uri=parts.map(p=>p.uri??p).join('/');this.exists=true;} create(){} delete(){this.exists=false;} list(){return [];} }
  const byUri=new Map();
  class File { constructor(dir,name){this.uri=dir.uri+'/'+name;this.exists=false;byUri.set(this.uri,this);} delete(){this.exists=false;deleted++;} }
  const files=load('src/chat/files.ts',{
    'expo-file-system':{Directory,File,Paths:{cache:'cache'}},'expo-file-system/legacy':{getContentUriAsync:async uri=>'content:'+uri,downloadAsync:async(url,uri,options)=>{requests.push({url,options});await new Promise(resolve=>{finish=resolve;});byUri.get(uri).exists=true;return {status:200};}},
    'expo-intent-launcher':{startActivityAsync:async()=>{opened++;}},'expo-sharing':{isAvailableAsync:async()=>true,shareAsync:async()=>{opened++;}},
    'expo-crypto':{randomUUID:()=> 'uuid'},'../config':{API_BASE_URL:'https://fixture'},
    '../api/client':{getSessionEpoch:()=>epoch,getValidAccessToken:async()=> 'fresh-token'},'./navigation':{beginNativeOperation:()=>()=>{}},
  });
  const attachment={Id:'file',FileName:'Акт.pdf',ContentType:'application/pdf'};
  const late=files.openChatAttachment('chat',attachment);await tick();
  assert.equal(requests[0].options.headers.Authorization,'Bearer fresh-token');assert.equal(requests[0].url,'https://fixture/chats/chat/attachments/file/content');
  epoch=2;finish();await assert.rejects(late,/Доступ/);assert.equal(opened,0);assert.equal(deleted,1);
  const fresh=files.openChatAttachment('chat',attachment);await tick();finish();await fresh;assert.equal(opened,1);
});

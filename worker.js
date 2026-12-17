importScripts('directory.js');
const active = new Set();
const local = chrome.storage.local;
let rulesReady;
function configure() {
  const rules = ['pximg.net','hdslb.com'].map((domain,i)=>({
    id:i+1, priority:1,
    action:{type:'modifyHeaders',requestHeaders:[{header:'referer',operation:'set',value:i?'https://www.bilibili.com/':'https://www.pixiv.net/'}]},
    condition:{initiatorDomains:[chrome.runtime.id],requestDomains:[domain],resourceTypes:['xmlhttprequest']}
  }));
  return chrome.declarativeNetRequest.updateSessionRules({removeRuleIds:[1,2],addRules:rules});
}
function verify(msg, sender) {
  const page = new URL(sender.url), u = new URL(msg.url);
  if (!sender.tab || page.protocol !== 'https:' || u.protocol !== 'https:' || u.username || u.password || u.port) throw Error('不支持的地址');
  const h = u.hostname, p = u.pathname;
  const valid = {
    bili: /^(t|www|space)\.bilibili\.com$/.test(page.hostname) && /^i\d+\.hdslb\.com$/.test(h) && /^\/bfs\/(album|article|new_dyn)\//.test(p),
    pixiv: page.hostname==='www.pixiv.net' && /^i\d*\.pximg\.net$/.test(h) && p.startsWith('/img-original/'),
    x: /^(www\.)?(x|twitter)\.com$/.test(page.hostname) && h==='pbs.twimg.com' && /^\/media\/[\w-]+$/.test(p),
    danbooru: page.hostname==='danbooru.donmai.us' && /^(cdn|danbooru)\.donmai\.us$/.test(h) && p.startsWith('/')
  };
  if (!/^(bili|pixiv|x|danbooru)_[0-9_]{0,48}$/.test(msg.prefix) || !valid[msg.prefix.split('_')[0]]) throw Error('图片来源不匹配');
  return u;
}
async function save(msg,sender) {
  const u=verify(msg,sender);
  const key='src:'+msg.prefix.split('_')[0]+':'+u.pathname;
  if (active.has(key)) return false;
  active.add(key);
  let marker;
  try {
    const dir=await selectedFolder();
    if (!msg.force && (await local.get(key))[key]) return false;
    rulesReady ??= configure().catch(e=>{rulesReady=null;throw e;});
    await rulesReady;
    const r=await fetch(u.href,{credentials:'omit',redirect:'error',signal:AbortSignal.timeout(45000)});
    if (!r.ok) throw Error(`图片请求失败 HTTP ${r.status}`);
    const blob=await r.blob();
    if (!blob.size || !/^image\/(jpeg|jpg|png|webp|gif|avif|bmp)$/i.test(blob.type)) throw Error('未返回有效图片');
    const digest=await fingerprint(blob);
    const hash='sha256:'+digest;
    if (!msg.force) {
      if ((await local.get(hash))[hash] || active.has(hash)) return false;
      marker=hash; active.add(hash);
    }
    const stem=u.pathname.split('/').pop().replace(/\.[^.]+$/, '').replace(/[^a-zA-Z0-9_-]/g,'_');
    await storeImage(dir,blob,(msg.prefix+stem).slice(0,160),blob.type.split('/')[1].replace('jpeg','jpg'),digest);
    await local.set({[key]:true,[hash]:true});
    return true;
  } finally {
    active.delete(key);
    if (marker) active.delete(marker);
  }
}
chrome.runtime.onMessage.addListener((msg,sender,reply)=>{
  if (sender.id!==chrome.runtime.id || msg.type!=='save') return;
  save(msg,sender).then(saved=>reply({saved}),e=>reply({error:e.message}));
  return true;
});

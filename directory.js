// Only a directory explicitly selected on the extension settings page may be used.
async function directory(value) {
  const db = await new Promise((resolve,reject)=>{
    const req=indexedDB.open('gallery-location',1);
    req.onupgradeneeded=()=>req.result.createObjectStore('handles');
    req.onsuccess=()=>resolve(req.result);
    req.onerror=()=>reject(req.error);
  });
  try {
    return await new Promise((resolve,reject)=>{
      const tx=db.transaction('handles',value?'readwrite':'readonly');
      const store=tx.objectStore('handles');
      const req=value?store.put(value,'folder'):store.get('folder');
      tx.oncomplete=()=>resolve(value || req.result);
      tx.onabort=()=>reject(tx.error);
    });
  } finally { db.close(); }
}
async function selectedFolder() {
  const dir=await directory();
  if (!dir || dir.name!=='原图收藏' || await dir.queryPermission({mode:'readwrite'})!=='granted') throw Error('请点击扩展图标，授权「原图收藏」文件夹');
  return dir;
}
async function fingerprint(blob) {
  const hash=await crypto.subtle.digest('SHA-256',await blob.arrayBuffer());
  return Array.from(new Uint8Array(hash), n=>n.toString(16).padStart(2,'0')).join('');
}
async function storeImage(dir,blob,base,ext,hash) {
  if (!/^[\w-]{1,160}$/.test(base) || !/^(jpg|png|webp|gif|avif|bmp)$/.test(ext)) throw Error('无效文件名');
  return navigator.locks.request('gallery:'+base+'.'+ext,async()=>{
    for (let i=0;i<10000;i++) {
      const name=base+(i?` (${i})`:'')+'.'+ext;
      try { await dir.getFileHandle(name); continue; }
      catch (e) { if(e.name!=='NotFoundError') throw e; }
      const file=await dir.getFileHandle(name,{create:true});
      const writer=await file.createWritable();
      try { await writer.write(blob); await writer.close(); }
      catch(e) { await writer.abort().catch(()=>{}); throw e; }
      const saved=await file.getFile();
      if (saved.size!==blob.size || await fingerprint(saved)!==hash) throw Error('文件写入校验失败');
      await chrome.storage.local.set({recent:name});
      return name;
    }
    throw Error('重名过多');
  });
}

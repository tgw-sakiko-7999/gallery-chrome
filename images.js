// 在扩展页面创建 Blob URL，下载完成后由后台通知释放。
async function prepare(url) {
  const r = await fetch(url, {credentials:'omit', redirect:'error', signal:AbortSignal.timeout(45000)});
  if (!r.ok) throw Error(`图片请求失败 HTTP ${r.status}`);
  const blob = await r.blob();
  if (!blob.size || !/^image\/(jpeg|jpg|png|webp|gif|avif|bmp)$/i.test(blob.type)) throw Error('未返回有效图片');
  const bytes = await crypto.subtle.digest('SHA-256', await blob.arrayBuffer());
  const hash = Array.from(new Uint8Array(bytes), n => n.toString(16).padStart(2,'0')).join('');
  const object = URL.createObjectURL(blob);
  setTimeout(() => URL.revokeObjectURL(object), 300000);
  return { object, hash, ext:blob.type.split('/')[1].replace('jpeg','jpg') };
}
chrome.runtime.onMessage.addListener((msg,sender,reply) => {
  if (sender.id !== chrome.runtime.id || sender.tab || msg.to !== 'images') return;
  if (msg.release) { URL.revokeObjectURL(msg.release); reply(true); return; }
  prepare(msg.url).then(reply, e => reply({error:e.message}));
  return true;
});

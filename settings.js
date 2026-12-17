const line=document.querySelector('#status'), renew=document.querySelector('#renew');
let previous;
directory().then(handle=>{previous=handle;renew.hidden=!handle;});
async function authorize(reuse){
  try {
    const handle=reuse?previous:await showDirectoryPicker({id:'gallery',mode:'readwrite',startIn:'downloads'});
    if(handle.name!=='原图收藏') throw Error('请选择名为「原图收藏」的子目录。');
    if(await handle.requestPermission({mode:'readwrite'})!=='granted') throw Error('未获得读写权限。');
    await directory(handle);previous=handle;renew.hidden=false;
    line.textContent='已授权。现在可关闭此页，刷新图片页面后下载。';
  } catch(e){line.textContent=e.name==='AbortError'?'已取消选择。':e.message;}
}
document.querySelector('#pick').onclick=()=>authorize(false);
renew.onclick=()=>authorize(true);

const line=document.querySelector('#status'), test=document.querySelector('#test');
document.querySelector('#setup').onclick=()=>chrome.runtime.openOptionsPage();
async function render(){
  try {
    await selectedFolder();
    const {recent}=await chrome.storage.local.get('recent');
    line.textContent=recent?'最近写入：'+recent:'已授权，可直接保存。';
  } catch(e){line.textContent=e.message;}
}
test.onclick=async()=>{
  test.disabled=true;
  try {
    const dir=await selectedFolder();
    const canvas=document.createElement('canvas');canvas.width=320;canvas.height=120;
    const ctx=canvas.getContext('2d');ctx.fillStyle='#006e79';ctx.fillRect(0,0,320,120);ctx.fillStyle='white';ctx.font='bold 22px sans-serif';ctx.fillText('原图收藏 · 直写测试',42,68);
    const blob=await new Promise(r=>canvas.toBlob(r));
    const name=await storeImage(dir,blob,'test_gallery','png',await fingerprint(blob));
    line.textContent='已写入并核对：原图收藏/'+name;
  } catch(e){line.textContent=e.message;} finally{test.disabled=false;}
};
render();

(() => {
  'use strict';
  const group = '.bili-dyn-draw,.bili-dyn-gallery,.opus-module-content,.opus-module-top__album,.bili-dyn-item';
  const tile = '.bili-dyn-draw__item,.bili-dyn-gallery__item,.opus-para-pic,.b-img';
  const isX = /^(?:www\.)?(?:x|twitter)\.com$/.test(location.hostname);
  function xOriginal(raw) {
    const u = new URL(raw, location.href);
    if (u.origin !== 'https://pbs.twimg.com') return;
    const m = u.pathname.match(/^\/media\/([\w-]+)(?:\.(jpg|jpeg|png|webp|gif))?(?::[\w-]+)?$/i);
    if (!m) return;
    const fmt = (m[2] || u.searchParams.get('format') || 'jpg').toLowerCase();
    if (!/^(jpe?g|png|webp|gif)$/.test(fmt)) return;
    return `https://pbs.twimg.com/media/${m[1]}?format=${fmt.replace('jpeg','jpg')}&name=orig`;
  }
  const photoLink = 'a[href*="/status/"][href*="/photo/"]';
  const postId = el => el.closest(photoLink)?.pathname.match(/\/status\/(\d+)\/photo\//)?.[1];
  function xTarget(el) {
    const box = el.closest(`[data-testid="tweetPhoto"], ${photoLink}`);
    const anchor = box || el;
    const url = image(el) || (box && (image(box) || collect(box)[0]));
    if (!url) return;
    const id = postId(el) || postId(anchor.querySelector(photoLink) || anchor);
    const root = id && el.closest('article, [data-testid="tweet"]');
    return { anchor, url, id, root };
  }
  function original(raw) {
    if (!raw) return;
    try {
      if (isX) return xOriginal(raw);
      const u = new URL(raw, location.href);
      if (!/^https?:$/.test(u.protocol) || !/^i\d+\.hdslb\.com$/i.test(u.hostname) || u.port || u.username || u.password) return;
      // 去掉 @ 后的缩放、裁剪和转码参数。
      const m = u.pathname.match(/^\/bfs\/(?:new_dyn|album|article)\/[\w./-]+?\.(?:jpe?g|png|gif|webp|avif|bmp)(?=@|%40|$)/i);
      if (m) return `https://${u.hostname}${m[0]}${u.search}`;
    } catch { /* 无效占位符 */ }
  }
  function image(el) {
    const bg = el.style?.backgroundImage?.match(/url\(["']?([^"')]+)/)?.[1];
    for (const raw of [el.dataset?.original, el.dataset?.src, el.currentSrc, el.src, bg, el.srcset?.split(/[ ,]/)[0]]) {
      const url = original(raw);
      if (url) return url;
    }
  }
  const key = url => new URL(url).pathname;
  function collect(root, id) {
    const seen = new Map();
    for (const el of root.querySelectorAll('img,source,[data-src],[data-original],[style*="background"]')) {
      if (isX && id && postId(el) !== id) continue;
      const url = image(el);
      if (url && !seen.has(key(url))) seen.set(key(url), url);
    }
    return [...seen.values()];
  }
  const pixiv = location.hostname === 'www.pixiv.net';
  const dan = location.hostname === 'danbooru.donmai.us';
  function artTarget(el) {
    const link = el.closest(pixiv ? 'a[href*="/artworks/"]' : 'a[href*="/posts/"]');
    const anchor = el.closest('img') || link?.querySelector('img');
    if (!anchor) return;
    if (pixiv) {
      const src = anchor.currentSrc || anchor.src || '';
      const match = src.match(/\/(\d+)_p(\d+)(?:[_.])/);
      const id = match?.[1] || link?.pathname.match(/\/artworks\/(\d+)/)?.[1];
      if (id) return { anchor, id, page: Number(match?.[2] || 0), url: `https://www.pixiv.net/artworks/${id}` };
    } else {
      const path = link?.pathname || (anchor.closest('#image-container, #image, .media-asset-container') && location.pathname);
      const id = path && path.match(/^\/posts\/(\d+)/)?.[1];
      if (id) return { anchor, id, url: `https://danbooru.donmai.us/posts/${id}` };
    }
  }
  async function resolveArt(item, all) {
    const path = pixiv ? `/ajax/illust/${item.id}/pages` : `/posts/${item.id}.json`;
    const response = await fetch(path, { credentials: 'same-origin', signal: AbortSignal.timeout(20000) });
    if (!response.ok) throw Error('无法读取作品');
    const data = await response.json();
    const urls = pixiv ? data.body.map(p => p.urls.original) : [data.file_url];
    const chosen = pixiv && !all ? [urls[item.page]] : urls;
    if (!chosen.length) throw Error('无原图');
    return chosen.map(raw => {
      const u = new URL(raw);
      const valid = pixiv ? /^i\d*\.pximg\.net$/.test(u.hostname) && u.pathname.startsWith('/img-original/')
        : /^(?:cdn|danbooru)\.donmai\.us$/.test(u.hostname);
      if (!valid || u.protocol !== 'https:' || u.port || u.username || u.password || !/\.(?:jpe?g|png|gif|webp|bmp|avif)$/i.test(u.pathname)) throw Error('原图不可用');
      return u.href;
    });
  }
  function target(el) {
    if (isX) return xTarget(el);
    if (pixiv || dan) return artTarget(el);
    const box = el.closest(tile);
    const url = image(el) || (box && collect(box)[0]);
    if (!url) return;
    const root = el.closest(group);
    if (!root && location.hostname === 'space.bilibili.com' && !location.pathname.includes('/dynamic')) return;
    return { url, root, anchor: box || el };
  }
  const bar = document.createElement('div');
  const note = document.createElement('div');
  const base = 'position:fixed;z-index:2147483647;padding:5px;border-radius:9px;background:#182331ed;color:white;font:14px/1.5 sans-serif;box-shadow:0 2px 12px #0003;display:none;';
  bar.style.cssText = base + 'gap:4px';
  note.style.cssText = base + 'bottom:28px;left:50%;transform:translateX(-50%);padding:9px 16px;max-height:35vh;overflow:auto';
  note.setAttribute('role','status');
  document.body.append(bar, note);
  let timer;
  function show(text, failed = []) {
    clearTimeout(timer);
    note.textContent = text;
    note.style.display = 'block';
    failed.forEach((url, i) => {
      const a = document.createElement('a');
      a.href = url;
      a.target = '_blank';
      a.rel = 'noopener noreferrer';
      a.style.color = '#8fe2ff';
      a.textContent = ` 打开失败图 ${i+1} `;
      note.append(a);
    });
    if (!pending) timer = setTimeout(() => note.style.display = 'none', failed.length ? 30000 : 3500);
  }
  let warning = '';
  async function save(url, prefix, force) {
    const result = await chrome.runtime.sendMessage({type:'save', url, prefix, force});
    if (result.error) { warning = result.error; throw Error(warning); }
    return result.saved;
  }
  let pending = 0, total = 0, skipped = 0;
  const failed = [];
  function progress() {
    const sent = total - pending - failed.length - skipped;
    show(`已存入原图收藏 ${sent} 张` + (pending ? `，下载中 ${pending} 张` : '') +
      (skipped ? `，跳过重复 ${skipped} 张` : '') +
      (failed.length ? `，失败 ${failed.length} 张，${warning || '请检查图片来源或网络'}` : ''), failed);
  }
  async function download(item, all, force = false) {
    if (!pending) {
      warning = ''; total = skipped = 0;
      failed.length = 0;
    }
    let urls;
    if (pixiv || dan) {
      pending++;
      total++;
      progress();
      try {
        urls = await resolveArt(item, all);
      } catch {
        pending--;
        failed.push(item.url);
        progress();
        return;
      }
      pending--;
      total--;
    } else {
      urls = all && item.root ? collect(item.root, item.id) : [item.url];
      if (!urls.some(u => key(u) === key(item.url))) urls = [item.url];
    }
    total += urls.length;
    pending += urls.length;
    progress();
    const stamp = Date.now();
    // 各图片独立发起请求，完成即保存，不等待同组或其他批次。
    urls.forEach((url, i) => {
      const prefix = isX ? (item.id ? `x_${item.id}_` : 'x_') :
        pixiv ? 'pixiv_' : dan ? `danbooru_${item.id}_` :
        urls.length > 1 ? `bili_${stamp}_${String(i+1).padStart(2,'0')}_` : 'bili_';
      void save(url, prefix, force).then(sent => {
        if (!sent) skipped++;
      }, () => failed.push(url)).finally(() => {
        pending--;
        progress();
      });
    });
  }
  let current;
  function button(label, all) {
    const b = document.createElement('button');
    b.textContent = label;
    b.style.cssText = 'cursor:pointer;background:#007fa6;color:white;border:0;border-radius:6px;padding:5px 9px;font:600 13px/1.5 sans-serif';
    b.title = '按住 Ctrl 点击可强制重新下载';
    b.onclick = e => { if (e.isTrusted && current) download(current, all, e.ctrlKey); };
    bar.append(b);
    return b;
  }
  button('↓ 原图', false);
  const batch = button('整组', true);
  function hide() { current = null; bar.style.display = 'none'; }
  document.addEventListener('pointerover', e => {
    if (bar.contains(e.target)) return;
    const item = target(e.target);
    if (!item) return hide();
    current = item;
    const r = item.anchor.getBoundingClientRect();
    batch.style.display = pixiv || item.root ? '' : 'none';
    bar.style.display = 'flex';
    bar.style.left = Math.max(0, Math.min(r.right - bar.offsetWidth - 5, innerWidth - bar.offsetWidth)) + 'px';
    bar.style.top = Math.max(5, Math.min(Math.max(r.top + 5, e.clientY - 55), innerHeight - bar.offsetHeight)) + 'px';
  }, true);
  document.addEventListener('click', e => {
    if (!e.isTrusted || !e.altKey || e.button !== 0 || bar.contains(e.target)) return;
    const item = target(e.target);
    if (!item) return;
    e.preventDefault();
    e.stopImmediatePropagation();
    download(item, e.shiftKey);
  }, true);
  window.addEventListener('scroll', hide, true);
  window.addEventListener('resize', hide);
})();
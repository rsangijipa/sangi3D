const scope = self.registration.scope;
const prefix = `atelie:${scope}:`;
const cacheName = `${prefix}a87d0812fe2a`;
const shell = new URL('index.html', scope).href;
const precache = ["assets/artesao-0Ekkw2Fb.webp","assets/dona-cida-DeY0oU0j.webp","assets/dona-zefa-C1mAE749.webp","assets/helena-DERVfkTw.webp","assets/index-B3_FGFJ3.css","assets/index-qW6_pfhG.js","assets/jardineira-CsfUrpCz.webp","assets/julio-D5Z0sUdW.webp","assets/lia-BV0LC5RF.webp","assets/marina-fA4K2ns0.webp","assets/r01-CPhGy_uq.webp","assets/r02-CqQKjrD4.webp","assets/r03-BR2Yh-eZ.webp","assets/r04-DBX5L1wi.webp","assets/r05-S49HEQkf.webp","assets/r06-Bweo8p07.webp","assets/r07-uS998zcS.webp","assets/r08-C9ja-UpG.webp","assets/r09-Be9yTK0r.webp","assets/r10-CTTZBZUz.webp","assets/r11-D-mhsI9R.webp","assets/r12-7KSPFOSJ.webp","assets/r13-SDStXCsy.webp","assets/r14-CE_w-pna.webp","assets/r15-D-khsTrM.webp","assets/r16-BpCjbLYM.webp","assets/r17-pBtKpTkN.webp","assets/r18-Bm_L28gg.webp","assets/r19-bZsGq0si.webp","assets/r20-CI1cxfLg.webp","assets/r21-HeuDYvsN.webp","assets/r22-CWmMkd86.webp","assets/r23-DaYL-asd.webp","assets/r24-BphvycW3.webp","assets/r25-Dew5-aL2.webp","assets/r26-CL_-VTpx.webp","assets/r27-HhyJtr5c.webp","assets/r28-uDW2SN2s.webp","assets/r29-B-ze9CQ9.webp","assets/r30-Z5fZy3BB.webp","assets/r31-53bHXjfT.webp","assets/r32-CKwNpI_z.webp","assets/r33-s-gri60l.webp","assets/r34-DdYgvWfR.webp","assets/r35-DRyKifWF.webp","assets/r36-CoSXVuAG.webp","assets/r37-yZKO3ueO.webp","assets/r38-BnnWfWfs.webp","assets/r39-fQTvtpBF.webp","assets/r40-Dj2ss9xD.webp","assets/rafael-Cu6UBTEd.webp","assets/rapier-CmnDU9Yz.js","assets/seu-benedito-a1rtcsFO.webp","assets/three-B7uwxtQa.js","icon.svg","index.html","manifest.webmanifest"];

self.addEventListener('install', event => {
  event.waitUntil(caches.open(cacheName).then(cache => cache.addAll(precache.map(path => new URL(path, scope).href))));
});

self.addEventListener('activate', event => {
  event.waitUntil(caches.keys().then(names => Promise.all(names
    .filter(name => name.startsWith(prefix) && name !== cacheName)
    .map(name => caches.delete(name)))).then(() => self.clients.claim()));
});

self.addEventListener('fetch', event => {
  const request = event.request;
  if (request.method !== 'GET' || !request.url.startsWith(scope)) return;

  if (request.mode === 'navigate') {
    event.respondWith(caches.open(cacheName).then(cache => cache.match(shell)).then(response => response ?? fetch(request)));
    return;
  }

  event.respondWith(caches.open(cacheName).then(cache => cache.match(request)).then(response => response ?? fetch(request)));
});

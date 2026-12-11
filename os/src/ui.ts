// Server-rendered pages. Phone first. No framework.
export const esc = (s: unknown) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]!));
export const gbp = (n: number) => `£${Math.round(n || 0).toLocaleString('en-GB')}`;

const CSS = `
:root{color-scheme:light dark;--bg:light-dark(#fbfaf7,#121210);--card:light-dark(#fff,#1c1c19);--ink:light-dark(#141412,#efeee9);--mut:light-dark(#6b6a63,#a3a29a);
--line:light-dark(#e6e3da,#2e2e29);--or:light-dark(#e8590c,#ff8a3d);--ot:light-dark(#fff1e8,#2f1d10);--gr:light-dark(#0f8a4f,#3ccf86);--gt:light-dark(#e9f8f0,#12291d);
--bl:light-dark(#2459d6,#7aa2ff);--bt:light-dark(#eaf0ff,#151d33);--rd:light-dark(#c9283a,#ff6b78);--rt:light-dark(#fdecee,#2e1418);--am:light-dark(#b86e00,#ffb547)}
*{box-sizing:border-box}body{margin:0;background:var(--bg);color:var(--ink);font:15px/1.5 system-ui,-apple-system,"Segoe UI",sans-serif}
a{color:inherit}header{display:flex;gap:14px;align-items:center;padding:10px 16px;border-bottom:1px solid var(--line);overflow-x:auto;white-space:nowrap;position:sticky;top:0;background:var(--bg);z-index:2}
header b{color:var(--or);font-size:17px;margin-right:6px}header a{text-decoration:none;color:var(--mut);font-weight:600}header a.on{color:var(--ink)}
main{max-width:860px;margin:0 auto;padding:16px}h1{font-size:24px;margin:6px 0 4px}h2{font-size:16px;margin:26px 0 8px;text-transform:uppercase;letter-spacing:.06em;color:var(--mut)}
.card{background:var(--card);border:1px solid var(--line);border-radius:12px;padding:14px 16px;margin:10px 0}
.next{border:2px solid var(--or);background:var(--ot)}.next .k{color:var(--or);font-weight:700;font-size:12px;letter-spacing:.08em}
.row{display:flex;gap:10px;align-items:center;flex-wrap:wrap}.sp{flex:1}.mut{color:var(--mut);font-size:13px}
.bar{height:10px;border-radius:9px;background:var(--line);overflow:hidden;margin:8px 0}.bar i{display:block;height:100%;background:var(--gr)}
button,.btn{font:600 14px system-ui;border-radius:9px;border:1px solid var(--line);background:var(--card);color:var(--ink);padding:9px 14px;cursor:pointer;text-decoration:none;display:inline-block}
.go{background:var(--gr);border-color:var(--gr);color:#fff}.no{color:var(--rd)}.pri{background:var(--or);border-color:var(--or);color:#fff}
pre{white-space:pre-wrap;font:14px/1.5 system-ui;margin:8px 0;padding:10px;background:var(--bg);border-radius:8px;border:1px solid var(--line)}
textarea,input,select{font:14px system-ui;width:100%;padding:9px;border-radius:8px;border:1px solid var(--line);background:var(--card);color:var(--ink)}
textarea{min-height:140px}label{display:block;font-weight:600;font-size:13px;margin:8px 0 3px}
.pill{display:inline-block;font-size:12px;font-weight:700;padding:1px 8px;border-radius:99px;background:var(--bt);color:var(--bl);margin:2px 3px 2px 0}
.p-ok{background:var(--gt);color:var(--gr)}.p-or{background:var(--ot);color:var(--or)}.p-rd{background:var(--rt);color:var(--rd)}
table{width:100%;border-collapse:collapse;font-size:14px}td,th{text-align:left;padding:8px 6px;border-bottom:1px solid var(--line);vertical-align:top}
.grid{display:grid;grid-template-columns:repeat(auto-fit,minmax(150px,1fr));gap:10px}.stat b{display:block;font-size:24px}
details summary{cursor:pointer;font-weight:600}.flash{background:var(--gt);border-color:var(--gr)}.err{background:var(--rt);border-color:var(--rd)}
`;

const NAV = [['/', 'Today'], ['/record', 'Record'], ['/money', 'Money'], ['/ideas', 'Ideas'], ['/agents', 'Agents'], ['/trust', 'Trust'], ['/journal', 'Journal'], ['/keys', 'Keys'], ['/bots', 'Bots']];

export function page(title: string, path: string, body: string, flash?: string): Response {
  const nav = NAV.map(([h, l]) => `<a href="${h}" class="${h === path ? 'on' : ''}">${l}</a>`).join('');
  const f = flash ? `<div class="card ${flash.startsWith('!') ? 'err' : 'flash'}">${esc(flash.replace(/^!/, ''))}</div>` : '';
  return new Response(`<!DOCTYPE html><html lang="en-GB"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>${esc(title)} · Clementine</title><style>${CSS}</style></head><body><header><b>Clementine</b>${nav}<span class="sp"></span><form method="post" action="/logout" style="margin:0"><button>Sign out</button></form></header>
<main>${f}${body}</main></body></html>`, { headers: { 'content-type': 'text/html; charset=utf-8', 'cache-control': 'no-store' } });
}

export function bare(title: string, body: string, status = 200): Response {
  return new Response(`<!DOCTYPE html><html lang="en-GB"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${esc(title)}</title><style>${CSS}</style></head>
<body><main style="max-width:420px;margin-top:10vh"><h1 style="color:var(--or)">Clementine</h1>${body}</main></body></html>`, { status, headers: { 'content-type': 'text/html; charset=utf-8', 'cache-control': 'no-store' } });
}

export const form = (action: string, inner: string, cls = '') => `<form method="post" action="${action}" class="${cls}">${inner}</form>`;
export const hidden = (n: string, v: unknown) => `<input type="hidden" name="${n}" value="${esc(v)}">`;

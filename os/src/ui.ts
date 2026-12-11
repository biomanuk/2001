// Server-rendered pages. Phone first. No framework.
export const esc = (s: unknown) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]!));
export const gbp = (n: number) => `£${Math.round(n || 0).toLocaleString('en-GB')}`;

const CSS = `
:root{color-scheme:light dark;
--chalk:light-dark(#f1f3ef,#121512);--card:light-dark(#ffffff,#1a1e1a);--ink:light-dark(#1b211c,#e9eee8);--mut:light-dark(#5f6a61,#9aa69c);
--line:light-dark(#dde2dc,#2a312b);--cl:light-dark(#ee6416,#ff8840);--rind:light-dark(#ffe6d4,#3a2414);--pith:light-dark(#fff6ef,#21180f);
--leaf:light-dark(#23764a,#4fcf88);--leaft:light-dark(#e3f3ea,#14281c);--sky:light-dark(#2f55c9,#86a6ff);--skyt:light-dark(#e8eeff,#161d33);
--rd:light-dark(#b8283a,#ff7a86);--rdt:light-dark(#fbe9eb,#2e161a);--r:14px}
*{box-sizing:border-box}html{-webkit-text-size-adjust:100%}
body{margin:0;background:var(--chalk);color:var(--ink);font:16px/1.55 "Hanken Grotesk",system-ui,sans-serif;padding-bottom:84px}
a{color:inherit;text-underline-offset:3px}a:focus-visible,button:focus-visible,input:focus-visible,textarea:focus-visible,select:focus-visible{outline:3px solid var(--cl);outline-offset:2px}
h1,h2,.brand,.big{font-family:"Bricolage Grotesque","Hanken Grotesk",system-ui,sans-serif;letter-spacing:-.02em}
header{display:flex;align-items:center;gap:12px;padding:14px 20px;max-width:900px;margin:0 auto}
.brand{font-weight:800;font-size:20px;color:var(--ink);text-decoration:none;display:flex;align-items:center;gap:8px}
.brand i{width:18px;height:18px;border-radius:50%;background:var(--cl);display:inline-block;box-shadow:inset -3px -3px 0 rgba(0,0,0,.12)}
nav.tabs{position:fixed;left:0;right:0;bottom:0;z-index:5;display:flex;justify-content:space-around;background:var(--card);border-top:1px solid var(--line);padding:6px 4px calc(6px + env(safe-area-inset-bottom))}
nav.tabs a{text-decoration:none;color:var(--mut);font-size:12px;font-weight:600;padding:6px 8px;border-radius:10px;text-align:center;flex:1}
nav.tabs a.on{color:var(--cl);background:var(--pith)}
nav.more{display:flex;gap:16px;flex-wrap:wrap;font-size:14px;color:var(--mut)}nav.more a{text-decoration:none}nav.more a.on{color:var(--ink);font-weight:700}
@media (min-width:900px){body{padding-bottom:0}nav.tabs{position:static;justify-content:flex-start;gap:4px;background:none;border:0;padding:0;margin-left:12px}nav.tabs a{flex:0;font-size:14px;padding:6px 12px}}
main{max-width:900px;margin:0 auto;padding:4px 20px 40px}
h1{font-size:clamp(26px,5vw,34px);line-height:1.1;margin:8px 0 6px;font-weight:700}
h2{font-size:20px;font-weight:700;margin:36px 0 10px;display:flex;align-items:baseline;gap:10px}h2 small{font:600 14px "Hanken Grotesk",sans-serif;color:var(--mut);letter-spacing:0}
p{max-width:68ch}.mut{color:var(--mut);font-size:14px}
.card{background:var(--card);border:1px solid var(--line);border-radius:var(--r);padding:16px 18px;margin:10px 0}
.row{display:flex;gap:10px;align-items:center;flex-wrap:wrap}.sp{flex:1}
/* the one bold thing: the month as clementine segments */
.month{background:var(--card);border-radius:22px;padding:22px 22px 18px;border:1px solid var(--line)}
.month .big{font-size:clamp(40px,9vw,58px);font-weight:800;line-height:1}
.month .of{font-size:17px;color:var(--mut);margin-left:6px}
.segs{display:grid;grid-template-columns:repeat(10,1fr);gap:5px;margin:16px 0 12px}
.segs span{height:30px;background:var(--rind);border-radius:16px 16px 6px 6px}
.segs span.full{background:var(--cl)}.segs span.part{background:linear-gradient(90deg,var(--cl) var(--p),var(--rind) var(--p))}
.facts{display:flex;gap:18px;flex-wrap:wrap;font-size:14px;color:var(--mut)}.facts b{color:var(--ink)}
.next{margin-top:14px;background:var(--cl);color:#fff;border:0;border-radius:22px;padding:22px}
.next .lab{font-weight:700;opacity:.85;font-size:14px}.next h1{color:#fff;margin:6px 0}.next .mut{color:#fff;opacity:.85}
.next .btn{background:#fff;color:var(--cl);border-color:#fff}
button,.btn{font:700 15px "Hanken Grotesk",system-ui;border-radius:12px;border:1.5px solid var(--line);background:var(--card);color:var(--ink);padding:10px 16px;min-height:44px;cursor:pointer;text-decoration:none;display:inline-flex;align-items:center;gap:6px}
.go{background:var(--leaf);border-color:var(--leaf);color:#fff;padding-inline:26px}.no{color:var(--rd);border-color:var(--rdt)}.pri{background:var(--cl);border-color:var(--cl);color:#fff}
textarea,input,select{font:15px/1.5 "Hanken Grotesk",system-ui;width:100%;padding:11px 12px;border-radius:12px;border:1.5px solid var(--line);background:var(--chalk);color:var(--ink)}
textarea{min-height:150px;resize:vertical}label{display:block;font-weight:700;font-size:14px;margin:12px 0 5px}
.go-card{border-left:5px solid var(--cl)}.go-card .subj{font:700 18px "Bricolage Grotesque",sans-serif;margin:8px 0 4px}
.why{display:flex;gap:6px;flex-wrap:wrap;margin-top:6px}
.chip{display:inline-flex;font-size:13px;font-weight:700;padding:3px 10px;border-radius:99px;background:var(--skyt);color:var(--sky)}
.c-ok{background:var(--leaft);color:var(--leaf)}.c-cl{background:var(--rind);color:var(--cl)}.c-rd{background:var(--rdt);color:var(--rd)}
.pill{display:inline-flex;font-size:13px;font-weight:700;padding:2px 10px;border-radius:99px;background:var(--skyt);color:var(--sky);margin:2px 4px 2px 0}
.p-ok{background:var(--leaft);color:var(--leaf)}.p-or{background:var(--rind);color:var(--cl)}.p-rd{background:var(--rdt);color:var(--rd)}
.list{background:var(--card);border:1px solid var(--line);border-radius:var(--r);overflow:hidden}
.list>div,.list>a{display:flex;gap:12px;align-items:center;padding:14px 18px;border-bottom:1px solid var(--line);text-decoration:none}.list>*:last-child{border-bottom:0}
.list .t{flex:1;min-width:0}.list .t b{display:block}.list .v{font:700 16px "Bricolage Grotesque",sans-serif;white-space:nowrap}
table{width:100%;border-collapse:collapse;font-size:15px}td,th{text-align:left;padding:10px 8px;border-bottom:1px solid var(--line);vertical-align:top}th{font-size:13px;color:var(--mut)}
.grid{display:grid;grid-template-columns:repeat(auto-fit,minmax(160px,1fr));gap:10px}.stat .big{display:block;font-size:28px;font-weight:800}
pre{white-space:pre-wrap;word-break:break-all;font:14px ui-monospace,monospace;padding:10px;background:var(--chalk);border-radius:10px}
.flash{background:var(--leaft);border-color:var(--leaf)}.err{background:var(--rdt);border-color:var(--rd)}
.empty{padding:18px;border:1.5px dashed var(--line);border-radius:var(--r);color:var(--mut)}
details>summary{cursor:pointer;list-style:none}details>summary::-webkit-details-marker{display:none}
.more-list>summary{display:inline-flex;align-items:center;gap:6px;margin:10px 0;padding:8px 14px;border-radius:99px;background:var(--card);border:1px solid var(--line);font-weight:600;font-size:14px}
.more-list>summary::after{content:"+";color:var(--cl);font-weight:800}.more-list[open]>summary::after{content:"−"}
.group>summary{display:flex;flex-direction:column;gap:2px}.group>summary b::after{content:" +";color:var(--cl)}.group[open]>summary b::after{content:" −"}.group .list{margin-top:12px}
.jr{padding:10px 0;border-bottom:1px solid var(--line)}
@media (prefers-reduced-motion:no-preference){.segs span.full{animation:fill .5s ease-out both}@keyframes fill{from{transform:scaleY(.3);opacity:.3}}}
`;

const NAV = [['/', 'Today'], ['/record', 'Record'], ['/money', 'Money'], ['/ideas', 'Ideas'], ['/agents', 'Agents']];
const MORE = [['/trust', 'Trust'], ['/journal', 'Journal'], ['/keys', 'Keys'], ['/bots', 'Bots']];

export function page(title: string, path: string, body: string, flash?: string): Response {
  const nav = NAV.map(([h, l]) => `<a href="${h}" class="${h === path ? 'on' : ''}">${l}</a>`).join('');
  const more = MORE.map(([h, l]) => `<a href="${h}" class="${h === path ? 'on' : ''}">${l}</a>`).join('');
  const f = flash ? `<div class="card ${flash.startsWith('!') ? 'err' : 'flash'}" role="status">${esc(flash.replace(/^!/, ''))}</div>` : '';
  return new Response(`<!DOCTYPE html><html lang="en-GB"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1,viewport-fit=cover">
<meta name="theme-color" content="#ee6416"><title>${esc(title)} · Clementine</title>${FONTS}<style>${CSS}</style></head><body>
<header><a class="brand" href="/"><i></i>Clementine</a><nav class="tabs" aria-label="Main">${nav}</nav><span class="sp"></span><form method="post" action="/logout" style="margin:0"><button>Sign out</button></form></header>
<main>${f}${body}<nav class="more" aria-label="More" style="margin-top:44px">${more}</nav></main></body></html>`, { headers: { 'content-type': 'text/html; charset=utf-8', 'cache-control': 'no-store' } });
}

export function bare(title: string, body: string, status = 200): Response {
  return new Response(`<!DOCTYPE html><html lang="en-GB"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${esc(title)}</title>${FONTS}<style>${CSS}</style></head>
<body style="padding:0"><main style="max-width:420px;margin-top:12vh"><div class="brand" style="font-size:28px"><i></i>Clementine</div>${body}</main></body></html>`, { status, headers: { 'content-type': 'text/html; charset=utf-8', 'cache-control': 'no-store' } });
}

const FONTS = '<link rel="preconnect" href="https://fonts.googleapis.com"><link rel="preconnect" href="https://fonts.gstatic.com" crossorigin><link href="https://fonts.googleapis.com/css2?family=Bricolage+Grotesque:opsz,wght@12..96,600..800&family=Hanken+Grotesk:wght@400;600;700&display=swap" rel="stylesheet">';

export const form = (action: string, inner: string, cls = '') => `<form method="post" action="${action}" class="${cls}">${inner}</form>`;
export const hidden = (n: string, v: unknown) => `<input type="hidden" name="${n}" value="${esc(v)}">`;

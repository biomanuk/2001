// James's one page: what's live, what's waiting on him, what happened.

const esc = (s: unknown) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]!));
const ago = (d: string | null) => {
  if (!d) return 'never';
  const days = Math.floor((Date.now() - new Date(d).getTime()) / 86400000);
  return days === 0 ? 'today' : days === 1 ? 'yesterday' : `${days} days ago`;
};

const STAGES: [string, string][] = [
  ['live', 'Live customers'], ['tester', 'Testers'], ['good_to_test', 'Good to test'],
  ['lead', 'Leads'], ['our_project', 'Our projects'], ['finished', 'Finished'],
];

export function livePage(d: any): string {
  const t = d.today ?? {};
  const group = (stage: string) => d.records.filter((r: any) => r.stage === stage);
  const waitingCount = d.emails.length + d.asks.length;
  return `<!doctype html><html lang="en-GB"><head><meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1"><title>Clementine Live</title>
<style>
:root{--paper:#FBFAF6;--ink:#1B1A17;--amber:#F5A623;--mute:#6B675E;--line:#E6E1D6;--bad:#B4442E}
*{box-sizing:border-box}body{margin:0;background:var(--paper);color:var(--ink);font:16px/1.45 system-ui,-apple-system,Segoe UI,sans-serif}
main{max-width:860px;margin:0 auto;padding:20px 16px 60px}
h1{font:700 28px Georgia,serif;margin:0 0 4px}h1 b{color:var(--amber)}h2{font:700 19px Georgia,serif;margin:28px 0 8px;border-bottom:1px solid var(--ink);padding-bottom:4px}
.nums{display:flex;gap:10px;margin:16px 0}.n{flex:1;background:#fff;border:1px solid var(--line);padding:10px 12px}.n b{display:block;font-size:28px}.n span{color:var(--mute);font-size:13px}
.n.hot{border-color:var(--amber);background:#FFF6E5}
.row{background:#fff;border:1px solid var(--line);padding:10px 12px;margin:6px 0}.row small{color:var(--mute)}
.wait .row{border-left:4px solid var(--amber)}
pre{white-space:pre-wrap;font:14px/1.4 inherit;margin:8px 0;color:#333;max-height:160px;overflow:auto}
button{font:inherit;padding:8px 16px;border:1px solid var(--ink);background:#fff;cursor:pointer;margin-right:6px}button.yes{background:var(--amber);border-color:var(--amber)}
.quiet{color:var(--bad)}.empty{color:var(--mute)}ul{padding-left:18px}
</style></head><body><main>
<h1>Clementine <b>Live</b></h1><small>${esc(new Date().toLocaleString('en-GB', { timeZone: 'Europe/London' }))}</small>
<div class="nums">
 <div class="n"><b>${esc(t.sent_today ?? 0)}</b><span>sent today</span></div>
 <div class="n ${waitingCount ? 'hot' : ''}"><b>${waitingCount}</b><span>waiting on you</span></div>
 <div class="n"><b>${esc(t.blocked_today ?? 0)}</b><span>blocked today</span></div>
</div>
<h2>Waiting on you</h2><div class="wait">
${d.emails.map((e: any) => `<div class="row"><b>${esc(e.subject)}</b> <small>${esc(e.record_id)} · ${esc(e.id)}</small>
<div><small>${esc((e.reasons ?? []).join(' '))}</small></div>
<button class="yes" onclick="decide('${esc(e.id)}','yes')">Send it</button><button onclick="decide('${esc(e.id)}','no')">No</button></div>`).join('')}
${d.asks.map((a: any) => `<div class="row"><pre>${esc(a.question)}</pre><small>ask ${esc(a.id)}${a.record_id ? ` · ${esc(a.record_id)}` : ''}</small></div>`).join('')}
${waitingCount ? '' : '<p class="empty">Nothing. Go and sell.</p>'}</div>
${STAGES.map(([s, title]) => {
  const rows = group(s);
  if (!rows.length) return '';
  return `<h2>${title} (${rows.length})</h2>${rows.map((r: any) => {
    const quiet = (s === 'live' || s === 'tester') && (!r.last_sent_at || Date.now() - new Date(r.last_sent_at).getTime() > 7 * 86400000);
    return `<div class="row"><b>${esc(r.name)}</b> <small>${esc(r.summary)}</small><br>
<small>${esc(r.open_projects)} open · ${esc(r.finished_projects)} finished · last heard from us <span class="${quiet ? 'quiet' : ''}">${ago(r.last_sent_at)}</span></small></div>`;
  }).join('')}`;
}).join('')}
<h2>Ideas we're trying (${d.ideas.length})</h2>
${d.ideas.length ? d.ideas.map((i: any) => `<div class="row"><b>${esc(i.title)}</b> <small>${esc(i.status)} · ends ${esc(String(i.ends_on).slice(0, 10))}</small></div>`).join('') : '<p class="empty">None running.</p>'}
<h2>What happened</h2><ul>
${d.recent.map((e: any) => `<li><small>${esc(new Date(e.at).toLocaleString('en-GB', { timeZone: 'Europe/London' }))}</small> ${esc(e.actor)}: ${esc(e.what)}${e.record_id ? ` (${esc(e.record_id)})` : ''}</li>`).join('')}
</ul></main>
<script>
const k=new URLSearchParams(location.search).get('k');
async function decide(id,words){
  const r=await fetch('/api/decide?k='+encodeURIComponent(k),{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({id,words,channel:'Live page'})});
  if(r.ok) setTimeout(()=>location.reload(),800); else alert('Did not go through: '+r.status);
}
</script></body></html>`;
}

// Shared helpers of the screenshot scripts: talk to the dev hub through its MCP endpoint.
import { B } from '../../tests/e2e/bh.mjs'
const H = { 'content-type': 'application/json', accept: 'application/json, text/event-stream', authorization: 'Bearer devtoken' }
export const mcp = async (name, args) => {
  const r = await fetch(`${B}/mcp`, { method: 'POST', headers: H, body: JSON.stringify({ jsonrpc: '2.0', id: 1, method: 'tools/call', params: { name, arguments: args } }) })
  const t = await r.text(); const res = JSON.parse(t.match(/data: (.*)/)[1]).result
  if (res.isError) throw new Error(res.content[0].text)
  return JSON.parse(res.content[0].text)
}
export const makeChecker = () => { const checks = []; return { ok: (n, c, x = '') => { checks.push(!!c); console.log(c ? 'OK  ' : 'FAIL', n, c ? '' : x) }, done: (name) => console.log(checks.every(Boolean) ? `${name}: all ${checks.length} passed` : `${name}: FAILURES`) } }
/** A page with a headline and enough text to scroll. */
export const longPage = (title, extra = '') => `<!doctype html><html><head><meta charset="utf-8"><style>body{margin:0;font:16px/1.5 system-ui,sans-serif;color:#1e1e1e}header{padding:28px 32px;background:#1e1e1e;color:#fff}h1{margin:0;font-size:28px}main{padding:24px 32px}.card{border:1px solid #e1e1e1;border-radius:12px;padding:16px;margin:0 0 16px;height:160px}button{padding:10px 16px;border-radius:8px;border:0;background:#0d6fd6;color:#fff;font:inherit}</style></head><body><header><h1>${title}</h1></header><main><p>Intro paragraph that explains what this page is for.${extra}</p>${Array.from({ length: 12 }, (_, i) => `<div class="card"><b>Card ${i + 1}</b><p>Body text of card ${i + 1}.</p></div>`).join('')}<button>Save</button></main></body></html>`

// Usage: node scripts/crawl.mjs <paths.tsv> <results.tsv> [base] [concurrency]
// paths.tsv: type \t subtype \t path. Appends "status \t location \t type/subtype \t path" and skips paths already done.
import fs from 'fs'
const [, , input, output, base = 'http://localhost:3000', conc = '10'] = process.argv
const done = new Set(fs.existsSync(output) ? fs.readFileSync(output, 'utf8').split('\n').map((l) => l.split('\t')[3]).filter(Boolean) : [])
const items = fs.readFileSync(input, 'utf8').split('\n').filter(Boolean).map((l) => l.split('\t')).filter((x) => !done.has(x[2]))
const out = fs.createWriteStream(output, { flags: 'a' })
const stop = Date.now() + Number(process.env.BUDGET_MS || 520000)
let i = 0, n = 0
const enc = (p) => '/' + p.replace(/^\/+/, '').split('/').map(encodeURIComponent).join('/')
const worker = async () => {
  while (i < items.length && Date.now() < stop) {
    const [type, sub, p] = items[i++]
    let status = 0, loc = ''
    try { const r = await fetch(base + enc(p), { redirect: 'manual', signal: AbortSignal.timeout(60000) }); status = r.status; loc = r.headers.get('location') || ''; await r.arrayBuffer() } catch (e) { status = -1; loc = String(e.message).slice(0, 80) }
    out.write(`${status}\t${loc}\t${type}/${sub}\t${p}\n`); n++
  }
}
await Promise.all(Array.from({ length: Number(conc) }, worker))
out.end(); console.log(`crawled ${n}, remaining ${items.length - i}`)

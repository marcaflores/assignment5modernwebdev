// Automated attacker test: the same attacks as requests/attacker-test.http, with pass/fail.
// Usage (from api/):  node scripts/attacker-check.mjs .env [apiUrl] [accountsFile]
//   apiUrl defaults to http://localhost:3000; use the live API URL after deploying.
//   accountsFile (default .env.test-accounts.json, git-ignored) holds two test logins;
//   if it doesn't exist, two accounts are created with random passwords and saved there.
// It creates one player per account, runs every attack, then deletes both players.
import fs from 'node:fs'
import crypto from 'node:crypto'
const env = Object.fromEntries(fs.readFileSync(process.argv[2], 'utf8').split(/\r?\n/).filter(l => l.includes('=')).map(l => [l.slice(0, l.indexOf('=')), l.slice(l.indexOf('=') + 1)]))
const SB = env.SUPABASE_URL, KEY = env.SUPABASE_PUBLISHABLE_KEY
const API = (process.argv[3] ?? 'http://localhost:3000').replace(/\/+$/, '')
const credsFile = process.argv[4] ?? '.env.test-accounts.json'
let creds = fs.existsSync(credsFile) ? JSON.parse(fs.readFileSync(credsFile)) : null
if (!creds) {
  creds = ['a', 'b'].map(x => ({ email: `p5-manager-${x}@example.com`, password: crypto.randomBytes(9).toString('base64url') }))
  fs.writeFileSync(credsFile, JSON.stringify(creds, null, 2))
}
async function j(url, opts = {}) { const r = await fetch(url, opts); let b; try { b = await r.json() } catch { b = null }; return { s: r.status, b } }
async function auth(c) {
  let r = await j(`${SB}/auth/v1/token?grant_type=password`, { method: 'POST', headers: { apikey: KEY, 'Content-Type': 'application/json' }, body: JSON.stringify(c) })
  if (r.s !== 200) {
    const su = await j(`${SB}/auth/v1/signup`, { method: 'POST', headers: { apikey: KEY, 'Content-Type': 'application/json' }, body: JSON.stringify(c) })
    if (!su.b?.access_token) throw new Error('signup failed ' + JSON.stringify(su))
    return su.b
  }
  return r.b
}
const A = await auth(creds[0]), B = await auth(creds[1])
const H = (t, extra = {}) => ({ 'Content-Type': 'application/json', ...(t ? { Authorization: `Bearer ${t}` } : {}), ...extra })
const post = (t, body) => j(`${API}/api/players`, { method: 'POST', headers: H(t), body: JSON.stringify(body) })
const rowA = (await post(A.access_token, { name: 'Test A', position: 'MID', rating: 70 })).b
const rowB = (await post(B.access_token, { name: 'Test B', position: 'FWD', rating: 80 })).b
const results = []
function check(name, got, ok) { results.push([ok ? 'PASS' : 'FAIL', name, got]) }
const sbH = (t, extra = {}) => ({ apikey: KEY, 'Content-Type': 'application/json', Prefer: 'return=representation', ...(t ? { Authorization: `Bearer ${t}` } : {}), ...extra })
let r
check('owner stamped from token', rowA.user_id === A.user.id && rowB.user_id === B.user.id, rowA.user_id === A.user.id)
r = await post(null, { name: 'x', position: 'MID', rating: 5 }); check('1 no token POST -> 401', r.s, r.s === 401)
r = await j(`${API}/api/players/${rowB.id}`, { method: 'DELETE' }); check('2 no token DELETE -> 401', r.s, r.s === 401)
r = await post('this.is.not-a-real-token', { name: 'x', position: 'MID', rating: 5 }); check('3 fake token POST -> 401', r.s, r.s === 401)
r = await j(`${API}/api/players/${rowB.id}`, { method: 'PATCH', headers: H('eyJhbGciOiJIUzI1NiJ9.eyJzdWIiOiJoYWNrZXIifQ.bm9wZQ'), body: '{"rating":1}' }); check('4 fake JWT PATCH -> 401', r.s, r.s === 401)
// A's real token with the payload edited to claim B's id: the signature no longer matches.
const [h64, p64, sig] = A.access_token.split('.')
const forgedPayload = { ...JSON.parse(Buffer.from(p64, 'base64url')), sub: B.user.id }
const tampered = `${h64}.${Buffer.from(JSON.stringify(forgedPayload)).toString('base64url')}.${sig}`
r = await j(`${API}/api/players/${rowB.id}`, { method: 'DELETE', headers: H(tampered) }); check('4b tampered token (sub swapped to B) -> 401', r.s, r.s === 401)
// Unsigned token: alg "none" with B's id and no signature.
const unsigned = `${Buffer.from('{"alg":"none","typ":"JWT"}').toString('base64url')}.${Buffer.from(JSON.stringify(forgedPayload)).toString('base64url')}.`
// On Vercel, the platform firewall may block this one before it reaches the API (plain-text 403).
r = await j(`${API}/api/players/${rowB.id}`, { method: 'DELETE', headers: H(unsigned) })
const vercelBlocked = r.s === 403 && (r.b === null || typeof r.b?.error === 'object')
check('4c unsigned alg:none token -> 401 (or blocked by Vercel firewall)', vercelBlocked ? '403 Vercel firewall' : r.s, r.s === 401 || vercelBlocked)
// ---- Reading someone else's data ----
r = await j(`${API}/api/players/${rowB.id}`); check("R1 visitor reads B's row -> 404", r.s, r.s === 404)
r = await j(`${API}/api/players/${rowB.id}`, { headers: H(A.access_token) }); check("R2 A reads B's row -> 404", r.s, r.s === 404)
r = await j(`${API}/api/players`, { headers: H(A.access_token) }); check("R3 A's list has no rows of B", r.s, r.s === 200 && r.b.every(p => p.user_id === null || p.user_id === A.user.id) && r.b.some(p => p.id === rowA.id))
r = await j(`${API}/api/players`); check('R4 visitor list is presets only', r.s, r.s === 200 && r.b.every(p => p.user_id === null))
r = await j(`${API}/api/players`, { headers: H('this.is.not-a-real-token') }); check('R5 list with made-up token -> 401', r.s, r.s === 401)
r = await j(`${SB}/rest/v1/players?id=eq.${rowB.id}&select=*`, { headers: sbH(null) }); check("R6 side door anon reads B's row -> []", `${r.s} ${JSON.stringify(r.b)}`, Array.isArray(r.b) && r.b.length === 0)
r = await j(`${SB}/rest/v1/players?id=eq.${rowB.id}&select=*`, { headers: sbH(A.access_token) }); check("R7 side door A reads B's row -> []", `${r.s} ${JSON.stringify(r.b)}`, Array.isArray(r.b) && r.b.length === 0)
r = await j(`${SB}/rest/v1/players?select=user_id&user_id=not.is.null`, { headers: sbH(A.access_token) }); check('R8 side door A lists owned rows -> only A', `${r.s} ${r.b?.length} rows`, Array.isArray(r.b) && r.b.every(p => p.user_id === A.user.id))
r = await j(`${API}/api/players/${rowB.id}`, { method: 'PATCH', headers: H(A.access_token), body: '{"rating":1}' }); check('5 A patches B -> 403/404', r.s, r.s === 403 || r.s === 404)
r = await j(`${API}/api/players/${rowB.id}`, { method: 'PUT', headers: H(A.access_token), body: '{"name":"H","position":"GK","rating":1}' }); check('6 A puts B -> 403/404', r.s, r.s === 403 || r.s === 404)
r = await j(`${API}/api/players/${rowB.id}`, { method: 'DELETE', headers: H(A.access_token) }); check('7 A deletes B -> 403/404', r.s, r.s === 403 || r.s === 404)
r = await post(A.access_token, { name: 'P', position: 'MID', rating: 5, user_id: B.user.id }); check('8 user_id in body -> 400', r.s, r.s === 400)
r = await j(`${API}/api/players/1`, { method: 'PATCH', headers: H(A.access_token), body: '{"rating":1}' }); check('9 edit preset -> 403', r.s, r.s === 403)
r = await j(`${API}/api/players/999999`, { method: 'DELETE', headers: H(A.access_token) }); check('   missing row -> 404', r.s, r.s === 404)
r = await j(`${SB}/rest/v1/players`, { method: 'POST', headers: sbH(null), body: '{"name":"Anon","position":"MID","rating":9}' }); check('10 side door anon insert refused', r.s, r.s === 401 || r.s === 403)
r = await j(`${SB}/rest/v1/players?id=eq.${rowB.id}`, { method: 'DELETE', headers: sbH(null) }); check('11 side door anon delete B -> []', `${r.s} ${JSON.stringify(r.b)}`, Array.isArray(r.b) && r.b.length === 0)
r = await j(`${SB}/rest/v1/players?id=eq.${rowB.id}`, { method: 'PATCH', headers: sbH(A.access_token), body: '{"rating":1}' }); check('12 side door A patch B -> []', `${r.s} ${JSON.stringify(r.b)}`, Array.isArray(r.b) && r.b.length === 0)
r = await j(`${SB}/rest/v1/players?id=eq.${rowB.id}`, { method: 'DELETE', headers: sbH(A.access_token) }); check('13 side door A delete B -> []', `${r.s} ${JSON.stringify(r.b)}`, Array.isArray(r.b) && r.b.length === 0)
r = await j(`${SB}/rest/v1/players`, { method: 'POST', headers: sbH(A.access_token), body: JSON.stringify({ name: 'Planted', position: 'MID', rating: 5, user_id: B.user.id }) }); check('14 side door insert as B -> 403', r.s, r.s === 403)
r = await j(`${SB}/rest/v1/players?id=eq.${rowA.id}`, { method: 'PATCH', headers: sbH(A.access_token), body: JSON.stringify({ user_id: B.user.id }) }); check('15 side door give row away -> 403', r.s, r.s === 403)
r = await j(`${API}/api/players/${rowB.id}`, { headers: H(B.access_token) }); check("B's row unchanged (read as B)", JSON.stringify({ n: r.b.name, r: r.b.rating }), r.b.name === 'Test B' && r.b.rating === 80)
r = await j(`${API}/api/players/${rowA.id}`, { method: 'PATCH', headers: H(A.access_token), body: '{"rating":77}' }); check('control: A edits own -> 200', r.s, r.s === 200 && r.b.rating === 77)
r = await j(`${API}/api/players/mine`, { headers: H(A.access_token) }); check('/mine returns only A rows', r.b.length, r.b.every(p => p.user_id === A.user.id))
// cleanup test rows
for (const [t, row] of [[A, rowA], [B, rowB]]) await j(`${API}/api/players/${row.id}`, { method: 'DELETE', headers: H(t.access_token) })
for (const x of results) console.log(x.join(' | '))
console.log(results.every(x => x[0] === 'PASS') ? 'ALL PASS' : 'SOME FAILED')

'use client'
// SPDX-License-Identifier: AGPL-3.0-or-later
// The owner's view of accounts: totals, 30 days of sign-ups and usage
// counts, the users, and opted-in emails as CSV. The function decides who is
// an admin; this page only shows what it answers.
import {useCallback, useEffect, useState} from 'react'
import {Button} from '../ui'
import Icon from '../Icon'
import {accessToken} from '../../lib/github/client'
import {useAccount} from '../../lib/account'
import {Avatar, useGitHubSignIn} from './AccountButton'
import styles from './Account.module.css'

type Summary = {totals: {users: number, newThisWeek: number, active7: number, active30: number, optedIn: number}, days: string[], signups: number[], events: Record<string, number[]>}
type User = {github_id: number, login: string, name: string | null, avatar_url: string | null, html_url: string, email: string | null,
  created_at: number, last_seen_at: number, sign_ins: number, counts: Record<string, number>}
type View = {state: 'loading'} | {state: 'denied'} | {state: 'expired'} | {state: 'error', message: string} | {state: 'ready', summary: Summary, users: User[], cursor: string | null}

const EVENT_LABELS: Record<string, string> = {play: 'Plays', share_link: 'Share links', save_github: 'Saves to GitHub', freesound_add: 'Freesound adds',
  community_open: 'Community opens', song_create: 'New songs', sign_in: 'Sign-ins', community_submit: 'Community submissions'}
const date = (ms: number) => ms ? new Date(ms).toLocaleDateString(undefined, {month: 'short', day: 'numeric', year: 'numeric'}) : '—'
const shortDay = (day: string) => new Date(day + 'T00:00:00Z').toLocaleDateString(undefined, {month: 'short', day: 'numeric', timeZone: 'UTC'})

async function get(path: string) {
  const token = await accessToken()
  if (!token) throw Object.assign(new Error('GitHub session expired.'), {status: 401})
  const res = await fetch('/api/account/admin/' + path, {cache: 'no-store', credentials: 'same-origin', headers: {authorization: 'Bearer ' + token}})
  if (!res.ok) throw Object.assign(new Error(res.status === 503 ? 'The account service is not set up on this site.' : res.status === 404 ? 'The account service is not running here.' : `The account service answered ${res.status}.`), {status: res.status})
  return res
}

function Bars({days, values, label}: {days: string[], values: number[], label: string}) {
  const W = 600, H = 120, top = 14, gap = 2
  const max = Math.max(1, ...values)
  const w = (W - gap * (values.length - 1)) / values.length
  const total = values.reduce((a, b) => a + b, 0)
  return <figure className={styles.chart}>
    <svg viewBox={`0 0 ${W} ${H + 18}`} role="img" aria-label={`${label}: ${total} in 30 days, most in one day ${Math.max(0, ...values)}`}>
      <text className={styles.tick} x={0} y={9}>{total ? max : ''}</text>
      {values.map((v, i) => {
        const x = i * (w + gap), h = v ? Math.max(2, (v / max) * (H - top)) : 0, r = Math.min(4, w / 2, h)
        const tip = `${shortDay(days[i])}: ${v}`
        return <g key={days[i]}>
          <rect className={styles.hit} x={x} y={0} width={w + gap} height={H}><title>{tip}</title></rect>
          {h > 0 && <path className={styles.bar} d={`M${x},${H} V${H - h + r} Q${x},${H - h} ${x + r},${H - h} H${x + w - r} Q${x + w},${H - h} ${x + w},${H - h + r} V${H} Z`}><title>{tip}</title></path>}
        </g>
      })}
      <line className={styles.axis} x1={0} x2={W} y1={H + .5} y2={H + .5}/>
      <text className={styles.tick} x={0} y={H + 14}>{shortDay(days[0])}</text>
      <text className={styles.tick} x={W} y={H + 14} textAnchor="end">{shortDay(days.at(-1))}</text>
    </svg>
    <details className={styles.details}><summary>Show as table</summary>
      <div className={styles.tableWrap}><table className={styles.table}><thead><tr><th>Day</th><th className={styles.num}>{label}</th></tr></thead>
        <tbody>{days.map((d, i) => <tr key={d}><td>{shortDay(d)}</td><td className={styles.num}>{values[i]}</td></tr>)}</tbody></table></div>
    </details>
  </figure>
}

function Access({message, action, loading = false, retry}: {message?: string, action?: string, loading?: boolean, retry?: () => void}) {
  const [error, setError] = useState('')
  const {signingIn, signIn} = useGitHubSignIn(e => setError(String(e?.message ?? e)), '/admin')
  return <main className={styles.entry} data-theme="dark"><div className={styles.backdrop}>
    <section className={styles.card} aria-labelledby="admin-heading">
      <img className={styles.mark} src="/icon.svg" width={48} height={48} alt="128.computer"/>
      <h1 id="admin-heading">Studio admin</h1>
      {message && <p role={loading ? 'status' : retry ? 'alert' : undefined}>{message}</p>}
      {loading && <span className="spinner" aria-hidden/>}
      {retry && <Button className={styles.login} onPress={retry}>Try again</Button>}
      {action && <Button className={styles.login} onPress={signIn} isDisabled={signingIn}>
        {signingIn ? <span className="spinner" aria-hidden/> : <Icon name="github" size={16}/>}
        {signingIn ? 'Connecting…' : action}
      </Button>}
      {error && <p role="alert">{error}</p>}
      <nav><a href="/">← Back to studio</a><a href="/privacy">Privacy</a></nav>
    </section>
  </div></main>
}

export default function AdminDashboard() {
  const {identity, enabled, ready} = useAccount()
  if (!ready) return <Access loading message="Checking your session…"/>
  if (!enabled) return <Access message="GitHub sign-in isn’t configured on this site."/>
  if (!identity) return <Access action="Sign in with GitHub"/>
  return <Dashboard key={identity.login} login={identity.login}/>
}

function failure(e: {status?: number, message?: string}): View {
  if (e.status === 403) return {state: 'denied'}
  if (e.status === 401) return {state: 'expired'}
  return {state: 'error', message: e.message || 'Couldn’t load the dashboard.'}
}

function Dashboard({login}: {login: string}) {
  const [view, setView] = useState<View>({state: 'loading'})
  const [event, setEvent] = useState('all')
  const [more, setMore] = useState(false)

  const load = useCallback(async () => {
    setView({state: 'loading'})
    try {
      const summary: Summary = await (await get('summary')).json()
      const page = await (await get('users')).json()
      setView({state: 'ready', summary, users: page.users, cursor: page.next_cursor})
    } catch (e) {
      setView(failure(e))
    }
  }, [])
  useEffect(() => { load() }, [load])

  async function loadMore() {
    if (view.state !== 'ready' || !view.cursor) return
    setMore(true)
    try {
      const page = await (await get('users?cursor=' + encodeURIComponent(view.cursor))).json()
      setView({...view, users: [...view.users, ...page.users], cursor: page.next_cursor})
    } catch (e) { setView(failure(e)) }
    finally { setMore(false) }
  }

  async function download() {
    try {
      const blob = await (await get('emails.csv')).blob()
      const a = Object.assign(document.createElement('a'), {href: URL.createObjectURL(blob), download: `128-emails-${new Date().toISOString().slice(0, 10)}.csv`})
      a.click()
      setTimeout(() => URL.revokeObjectURL(a.href), 1000)
    } catch (e) { setView(failure(e)) }
  }

  if (view.state === 'loading') return <Access loading message="Checking access…"/>
  if (view.state === 'denied') return <Access message={'@' + login + ' doesn’t have admin access to 128.computer.'} action="Use another GitHub account"/>
  if (view.state === 'expired') return <Access message="Your session has expired. Reconnect your GitHub account." action="Sign in with GitHub"/>
  if (view.state === 'error') return <Access message={view.message} retry={load}/>

  const {summary, users, cursor} = view
  const names = Object.keys(summary.events).sort()
  const eventValues = event === 'all'
    ? summary.days.map((_, i) => names.reduce((n, k) => n + summary.events[k][i], 0))
    : summary.events[event] ?? summary.days.map(() => 0)
  const tiles: [string, number][] = [['Users', summary.totals.users], ['New this week', summary.totals.newThisWeek],
    ['Active, 7 days', summary.totals.active7], ['Active, 30 days', summary.totals.active30], ['Opted-in emails', summary.totals.optedIn]]

  return <main className={styles.dashboard} data-theme="dark"><article className={styles.wide}>
    <nav><a href="/">← Back to studio</a><span>@{login}</span></nav>
    <h1>Studio admin</h1>
    <div className={styles.tiles}>{tiles.map(([label, n]) => <div key={label} className={styles.tile}><b>{n.toLocaleString()}</b><span>{label}</span></div>)}</div>

    <h2>Sign-ups, last 30 days</h2>
    <Bars days={summary.days} values={summary.signups} label="Sign-ups"/>

    <div className={styles.chartHead}>
      <h2>Usage, last 30 days</h2>
      <select aria-label="Event" value={event} onChange={e => setEvent(e.target.value)}>
        <option value="all">All events</option>
        {names.map(n => <option key={n} value={n}>{EVENT_LABELS[n] ?? n}</option>)}
      </select>
    </div>
    <Bars days={summary.days} values={eventValues} label={event === 'all' ? 'Events' : EVENT_LABELS[event] ?? event}/>
    {names.length > 0 && <div className={styles.tableWrap}><table className={styles.table}>
      <thead><tr><th>Event</th><th className={styles.num}>30 days</th><th className={styles.num}>Today</th></tr></thead>
      <tbody>{names.map(n => <tr key={n}><td>{EVENT_LABELS[n] ?? n}</td><td className={styles.num}>{summary.events[n].reduce((a, b) => a + b, 0).toLocaleString()}</td><td className={styles.num}>{summary.events[n].at(-1).toLocaleString()}</td></tr>)}</tbody>
    </table></div>}

    <h2>Users</h2>
    <div className={styles.actions}>
      <Button onPress={download} isDisabled={!summary.totals.optedIn}>Download emails (CSV)</Button>
      <Button variant="quiet" onPress={load}>Refresh</Button>
    </div>
    <div className={styles.tableWrap}><table className={styles.table}>
      <thead><tr><th aria-label="Avatar"/><th>Login</th><th>Name</th><th>Email</th><th>Joined</th><th>Last seen</th><th className={styles.num}>Sign-ins</th><th className={styles.num}>Saves</th><th className={styles.num}>Shares</th></tr></thead>
      <tbody>{users.map(u => <tr key={u.github_id}>
        <td><Avatar src={u.avatar_url}/></td>
        <td><a href={u.html_url} target="_blank" rel="noopener noreferrer">@{u.login}</a></td>
        <td>{u.name ?? ''}</td>
        <td>{u.email ?? <span className={styles.note}>—</span>}</td>
        <td>{date(u.created_at)}</td>
        <td>{date(u.last_seen_at)}</td>
        <td className={styles.num}>{u.sign_ins}</td>
        <td className={styles.num}>{u.counts.save_github ?? 0}</td>
        <td className={styles.num}>{u.counts.share_link ?? 0}</td>
      </tr>)}</tbody>
    </table></div>
    {!users.length && <p className={styles.note}>No one has signed in yet.</p>}
    {cursor && <p><Button isDisabled={more} onPress={loadMore}>{more ? 'Loading…' : 'Load more'}</Button></p>}
    <p className={styles.note}>Emails show only for people who opted in to updates. Usage counts are anonymous and per day.</p>
  </article></main>
}

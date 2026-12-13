// SPDX-License-Identifier: GPL-3.0-or-later
import AdminDashboard from '../../components/account/AdminDashboard'
import {pageMeta} from '../../lib/site'
import styles from '../../components/account/Account.module.css'

export const metadata = {...pageMeta({title: 'Admin', path: '/admin'}), robots: {index: false, follow: false}}

export default function Admin() {
  return <main className="about">
    <header className="aboutBand">
      <nav className="aboutNav"><a href="/" className="aboutBack">← Songs</a><a href="/privacy" className="aboutBack">Privacy</a></nav>
      <h1>ADMIN</h1>
      <div className="aboutBandRow"><span>ACCOUNTS AND USAGE</span><span>OWNER ONLY</span></div>
    </header>
    <article className={'aboutBody ' + styles.wide}><AdminDashboard/></article>
  </main>
}

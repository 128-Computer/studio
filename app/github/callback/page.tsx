// SPDX-License-Identifier: AGPL-3.0-or-later
import GitHubCallback from '../../../components/github/GitHubCallback'
import {pageMeta} from '../../../lib/site'

export const metadata = {...pageMeta({title: 'Connecting GitHub', path: '/github/callback'}), robots: {index: false, follow: false}}

export default function Callback() {
  return <main className="about"><article className="aboutBody"><GitHubCallback/></article></main>
}

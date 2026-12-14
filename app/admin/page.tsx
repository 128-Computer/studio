// SPDX-License-Identifier: AGPL-3.0-or-later
import AdminDashboard from '../../components/account/AdminDashboard'
import {pageMeta} from '../../lib/site'

export const metadata = {...pageMeta({title: 'Admin', path: '/admin'}), robots: {index: false, follow: false}}

export default function Admin() {
  return <AdminDashboard/>
}

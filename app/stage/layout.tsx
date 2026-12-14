// SPDX-License-Identifier: AGPL-3.0-or-later
import {pageMeta} from '../../lib/site'

export const metadata = {...pageMeta({title: 'Visuals', path: '/stage'}), robots: {index: false}}

export default function Layout({children}: {children: React.ReactNode}) { return children }

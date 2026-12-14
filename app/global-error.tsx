'use client'
// SPDX-License-Identifier: AGPL-3.0-or-later
import './globals.css'
import ErrorPoster from '../components/brand/ErrorPoster'

export default function GlobalError({error, reset, unstable_retry, retry}: {
  error: Error & {digest?: string}, reset?: () => void, unstable_retry?: () => void, retry?: () => void,
}) {
  return <html lang="en"><body><ErrorPoster error={error} retry={unstable_retry ?? reset ?? retry}/></body></html>
}

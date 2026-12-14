'use client'
// SPDX-License-Identifier: AGPL-3.0-or-later
import ErrorPoster from '../components/brand/ErrorPoster'

export default function Error({error, reset, unstable_retry, retry}: {
  error: Error & {digest?: string}, reset?: () => void, unstable_retry?: () => void, retry?: () => void,
}) {
  return <ErrorPoster error={error} retry={unstable_retry ?? reset ?? retry}/>
}

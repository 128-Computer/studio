'use client'
// SPDX-License-Identifier: GPL-3.0-or-later
import './globals.css'
import ErrorPoster from '../components/brand/ErrorPoster'

export default function GlobalError({error, retry}) {
  return <html lang="en"><body><ErrorPoster error={error} retry={retry}/></body></html>
}

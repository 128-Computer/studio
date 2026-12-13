'use client'
// SPDX-License-Identifier: GPL-3.0-or-later
import ErrorPoster from '../components/brand/ErrorPoster'

export default function Error({error, retry}) {
  return <ErrorPoster error={error} retry={retry}/>
}

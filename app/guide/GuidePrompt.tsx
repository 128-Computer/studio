'use client'
// SPDX-License-Identifier: AGPL-3.0-or-later
import {useState} from 'react'
import {Button} from '../../components/ui'

export default function GuidePrompt({children, label = 'Copy prompt'}: {children: string, label?: string}) {
  const [status, setStatus] = useState('')
  return <div className="guideCopy">
    <p>{children}</p>
    <Button small onPress={async () => {
      try {
        await navigator.clipboard.writeText(children)
        setStatus('Copied')
      } catch { setStatus('Select the text above to copy it.') }
    }}>{label}</Button>
    <span role="status">{status}</span>
  </div>
}

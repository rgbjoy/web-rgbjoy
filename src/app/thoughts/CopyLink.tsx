'use client'

import { useState } from 'react'
import { Check, Copy } from 'lucide-react'

export default function CopyLink() {
  const [copied, setCopied] = useState(false)
  async function copy() {
    const url = window.location.origin + window.location.pathname
    try {
      await navigator.clipboard.writeText(url)
      setCopied(true)
      window.setTimeout(() => setCopied(false), 2500)
    } catch {
      window.prompt('Copy the link to this thought', url)
    }
  }
  return <button type="button" onClick={copy} aria-live="polite">
    {copied ? <Check size={14} aria-hidden /> : <Copy size={14} aria-hidden />}
    {copied ? 'Copied' : 'Copy link'}
  </button>
}

'use client'
import { useId } from 'react'
import { LexicalComposer } from '@lexical/react/LexicalComposer'
import { RichTextPlugin } from '@lexical/react/LexicalRichTextPlugin'
import { ContentEditable } from '@lexical/react/LexicalContentEditable'
import { HistoryPlugin } from '@lexical/react/LexicalHistoryPlugin'
import { OnChangePlugin } from '@lexical/react/LexicalOnChangePlugin'
import { LinkPlugin } from '@lexical/react/LexicalLinkPlugin'
import { LexicalErrorBoundary } from '@lexical/react/LexicalErrorBoundary'
import { useLexicalComposerContext } from '@lexical/react/LexicalComposerContext'
import { LinkNode, TOGGLE_LINK_COMMAND } from '@lexical/link'
import { FORMAT_TEXT_COMMAND, UNDO_COMMAND, REDO_COMMAND } from 'lexical'
import { safeInfoUrl } from '../data/info-document'
import styles from './dashboard.module.css'

function Toolbar({ label }: { label: string }) {
  const [editor] = useLexicalComposerContext()
  function link() {
    const url = window.prompt('Link URL (https://… or mailto:…). Leave empty to remove.')
    if (url === null) return
    if (url && (!safeInfoUrl(url) || (label !== 'Bio' && url === '#contact'))) { window.alert('Use https, http, or mailto.'); return }
    editor.dispatchCommand(TOGGLE_LINK_COMMAND, url || null)
  }
  return <div className={styles.richToolbar} role="toolbar" aria-label={label + ' formatting'}>
    <button type="button" onClick={() => editor.dispatchCommand(FORMAT_TEXT_COMMAND, 'bold')}><strong>Bold</strong></button>
    <button type="button" onClick={() => editor.dispatchCommand(FORMAT_TEXT_COMMAND, 'italic')}><em>Italic</em></button>
    <button type="button" onClick={link}>Link</button>
    {label === 'Bio' && <button type="button" onClick={() => editor.dispatchCommand(TOGGLE_LINK_COMMAND, '#contact')}>Contact link</button>}
    <button type="button" aria-label="Undo" onClick={() => editor.dispatchCommand(UNDO_COMMAND, undefined)}>Undo</button>
    <button type="button" aria-label="Redo" onClick={() => editor.dispatchCommand(REDO_COMMAND, undefined)}>Redo</button>
  </div>
}

export default function RichEditor({ label, value, onChange }: {
  label: 'Bio' | 'Body'
  value: string
  onChange: (value: string) => void
}) {
  const id = useId()
  return (
    <LexicalComposer initialConfig={{ namespace: label, nodes: [LinkNode], editorState: value, theme: { text: { bold: styles.bold, italic: styles.italic } }, onError: error => { throw error } }}>
      <label id={id}>{label}</label>
      <Toolbar label={label} />
      <RichTextPlugin contentEditable={<ContentEditable className={styles.richEditor} aria-labelledby={id} />} ErrorBoundary={LexicalErrorBoundary} />
      <HistoryPlugin /><LinkPlugin validateUrl={safeInfoUrl} />
      <OnChangePlugin ignoreSelectionChange onChange={state => onChange(JSON.stringify(state.toJSON()))} />
    </LexicalComposer>
  )
}

'use client'
import { useEffect, useRef, useState } from 'react'
import { IMAGE_VARIANTS, mediaUrl, portraitUrl, type MediaKind, type SiteMedia } from '../data/media'
import styles from './dashboard.module.css'

const labels = {
  icon: { name: 'Site icon', choose: 'icon', hint: 'Upload a square image. Favicon and Apple-touch sizes are created automatically.', style: styles.iconPreview },
  social: { name: 'Social card', choose: 'social image', hint: 'Used when a page is shared. Preview the center crop before saving.', style: styles.socialPreview },
  portrait: { name: 'Portrait', choose: 'portrait', hint: 'PNG, JPEG, or WebP up to 10 MB. Preview the center crop before saving.', style: styles.portraitPreview },
}

async function resize(file: File, kind: MediaKind) {
  if (!['image/png', 'image/jpeg', 'image/webp'].includes(file.type) || file.size > 10 * 1024 * 1024) throw new Error('Choose a PNG, JPEG, or WebP under 10 MB.')
  const image = await createImageBitmap(file)
  try {
    if (image.width * image.height > 40_000_000) throw new Error('Choose an image smaller than 40 megapixels.')
    if (kind === 'icon' && image.width !== image.height) throw new Error('Choose a square icon, ideally 512×512.')
    const data = new FormData()
    let preview: Blob | undefined
    for (const variant of IMAGE_VARIANTS[kind]) {
      const canvas = document.createElement('canvas')
      canvas.width = variant.width; canvas.height = variant.height
      const context = canvas.getContext('2d')
      if (!context) throw new Error('Your browser could not process this image.')
      const scale = Math.max(variant.width / image.width, variant.height / image.height)
      context.imageSmoothingQuality = 'high'
      context.drawImage(image, (variant.width - image.width * scale) / 2, (variant.height - image.height * scale) / 2, image.width * scale, image.height * scale)
      const blob = await new Promise<Blob>((resolve, reject) => canvas.toBlob(value => value ? resolve(value) : reject(new Error('Could not resize image.')), 'image/png'))
      if (!preview) preview = blob
      data.set(variant.file, blob, variant.file)
    }
    return { data, preview: preview! }
  } finally { image.close() }
}
export default function ImageUpload({ kind, current, onChange, onBusy }: { kind: MediaKind; current?: SiteMedia; onChange: (data: FormData | undefined) => void; onBusy: (busy: boolean) => void }) {
  const [pending, setPending] = useState<{ data: FormData; preview: string } | null>(null)
  const [busy, setBusy] = useState(false)
  const [message, setMessage] = useState('')
  const selection = useRef(0)
  useEffect(() => () => { if (pending) URL.revokeObjectURL(pending.preview) }, [pending])
  const { name, choose: fileLabel, hint, style } = labels[kind]
  const variant = IMAGE_VARIANTS[kind][0]
  const currentUrl = kind === 'portrait' ? portraitUrl(current?.version ?? null)
    : current ? mediaUrl(current.version, variant.file) : kind === 'icon' ? '/default-icon.png' : undefined
  async function choose(file?: File) {
    if (!file) return
    const token = ++selection.current
    setBusy(true); onBusy(true); onChange(undefined); setMessage(''); setPending(null)
    try {
      const result = await resize(file, kind)
      if (selection.current === token) { setPending({ data: result.data, preview: URL.createObjectURL(result.preview) }); onChange(result.data) }
    } catch (error) { setMessage(error instanceof Error ? error.message : 'Could not process image.') }
    finally { if (selection.current === token) { setBusy(false); onBusy(false) } }
  }
  const src = pending?.preview || currentUrl
  return <section className={styles.imageUpload}>
    <h3>{name} · {variant.width}×{variant.height}</h3>
    <p>{hint}</p>
    {src && <img className={style} src={src} alt={name + ' preview'} /> /* eslint-disable-line @next/next/no-img-element */}
    <label>Choose {fileLabel}<input type="file" accept="image/png,image/jpeg,image/webp" disabled={busy} onChange={event => { void choose(event.target.files?.[0]); event.target.value = '' }} /></label>
    {pending && <button type="button" onClick={() => { setPending(null); onChange(undefined) }}>Undo selection</button>}

    {(busy || message) && <p role="status">{busy ? 'Processing image…' : message}</p>}
  </section>
}

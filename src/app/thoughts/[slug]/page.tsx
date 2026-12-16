import Link from 'next/link'
import { notFound } from 'next/navigation'
import { SITE } from '../../data/site'
import { thoughtDate } from '../../data/thoughts'
import { getThought } from '../../server/thoughts'
import { InfoBody } from '../../utilities/InfoBody'
import CopyLink from '../CopyLink'
import styles from '../thoughts.module.css'

type Props = { params: Promise<{ slug: string }> }

export const dynamic = 'force-dynamic'

export async function generateMetadata({ params }: Props) {
  const post = await getThought((await params).slug)
  if (!post) notFound()
  return { alternates: { canonical: '/thoughts/' + post.slug } }
}

export default async function Thought({ params }: Props) {
  const post = await getThought((await params).slug)
  if (!post) notFound()
  return <main className={styles.page}>
    <article>
      <header className={styles.heading}>
        <Link className={styles.archive} href="/thoughts">← All thoughts</Link>
        <h1>{post.title}</h1>
        <div className={styles.meta}>
          <Link href="/">{SITE.author}</Link>
          <time dateTime={new Date(post.publishedAt).toISOString()}>{thoughtDate(post.publishedAt)}</time>
        </div>
      </header>
      <div className={styles.body}><InfoBody node={JSON.parse(post.body).root} /></div>
    </article>
    <footer className={styles.footer}>
      <Link href="/">← Back to rgbjoy.com</Link>
      <CopyLink />
    </footer>
  </main>
}

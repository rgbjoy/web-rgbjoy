import Link from 'next/link'
import { notFound } from 'next/navigation'
import { SITE } from '../data/site'
import { thoughtDate } from '../data/thoughts'
import { hasPublishedThoughts } from '../server/content'
import { getThoughts } from '../server/thoughts'
import styles from './thoughts.module.css'

export const dynamic = 'force-dynamic'

export async function generateMetadata() {
  if (!await hasPublishedThoughts()) notFound()
  return { alternates: { canonical: '/thoughts' } }
}

export default async function Thoughts() {
  const posts = await getThoughts()
  if (!posts.length) notFound()
  return <main className={styles.page}>
    <header className={styles.heading}>
      <h1>Thoughts</h1>
      <p className={styles.meta}>By <Link href="/">{SITE.author}</Link></p>
    </header>
    <ol className={styles.list}>
      {posts.map(post => <li key={post.slug}>
        <Link href={'/thoughts/' + post.slug} prefetch={false}>
          <time dateTime={new Date(post.publishedAt).toISOString()}>{thoughtDate(post.publishedAt)}</time>
          <div>
            <h2>{post.title}</h2>
            <p>{post.excerpt}</p>
          </div>
        </Link>
      </li>)}
    </ol>
    <footer className={styles.footer}><Link href="/">← Back to rgbjoy.com</Link></footer>
  </main>
}

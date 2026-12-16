import Link from 'next/link'
import styles from './dashboard.module.css'

const sections = [
  { name: 'Info', href: '/dashboard' },
  { name: 'Studio', href: '/dashboard/studio' },
  { name: 'Projects', href: '/dashboard/projects' },
  { name: 'Thoughts', href: '/dashboard/thoughts' },
  { name: 'SEO', href: '/dashboard/seo' },
] as const

export function sectionFor(path: string) {
  return sections.find(item => item.href === path.replace(/\/$/, ''))?.name
}

export function DashboardTabs({ current }: { current: (typeof sections)[number]['name'] }) {
  return <>
    <nav className={styles.tabs} aria-label="Dashboard sections">
      {sections.map(({ name, href }) =>
        <Link href={href} key={href} aria-current={current === name ? 'page' : undefined}>{name}</Link>
      )}
    </nav>
    <h2>{current}</h2>
  </>
}

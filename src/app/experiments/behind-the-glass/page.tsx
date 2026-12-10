'use client'

import dynamic from 'next/dynamic'

import styles from './page.module.css'

// Three.js glTF loader requires browser APIs during initialization.
const Scene = dynamic(() => import('./Scene'), {
  ssr: false,
  loading: () => <main className={styles.main} />,
})

export default function Page() {
  return <Scene />
}

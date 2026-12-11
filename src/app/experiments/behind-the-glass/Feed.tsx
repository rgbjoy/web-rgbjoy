'use client'

import { type CSSProperties, type ReactNode, useCallback, useState } from 'react'

import {
  AvatarIcon,
  BookmarkIcon,
  CommentIcon,
  HeartIcon,
  MoreIcon,
  RepostIcon,
  SendIcon,
  VerifiedIcon,
} from './FeedIcons'
import styles from './page.module.css'
import { type FeedPost, POSTS } from './posts'

const fullCount = new Intl.NumberFormat('en-US')
const compactCount = new Intl.NumberFormat('en-US', {
  notation: 'compact',
  maximumFractionDigits: 1,
})
/** Inline counts read "1,077" up to four digits, then "48.2K" / "2.9M". */
const shortCount = (value: number) =>
  value < 10_000 ? fullCount.format(value) : compactCount.format(value)

/** Captions longer than this clamp to two lines behind a "more" toggle. */
const CAPTION_CLAMP_CHARS = 95

type StatProps = { count: number; noun: string; children: ReactNode }

/** An action icon (or icon button) with its inline count; the count carries the accessible label. */
function Stat({ count, noun, children }: StatProps) {
  return (
    <span className={styles.stat}>
      {children}
      <span aria-hidden="true">{shortCount(count)}</span>
      <span className={styles.visuallyHidden}>
        {fullCount.format(count)} {noun}
      </span>
    </span>
  )
}

type PostState = { liked: boolean; saved: boolean; followed: boolean; expanded: boolean }
type PostAction = keyof PostState

/**
 * Hands a pressed control to the hand behind the glass. `commit` applies the change and runs
 * once the fingertip presses the control (or straight away when there is no hand to show).
 */
export type TapHandler = (target: HTMLElement, commit: () => void) => void

const commitNow: TapHandler = (_, commit) => commit()

type PostProps = PostState & {
  post: FeedPost
  index: number
  onToggle: (action: PostAction, index: number) => void
  onTap: TapHandler
  /** The looping copy stays clickable but out of the tab order and the accessibility tree. */
  focusable: boolean
}

function Post({
  post,
  index,
  liked,
  saved,
  followed,
  expanded,
  onToggle,
  onTap,
  focusable,
}: PostProps) {
  const tabIndex = focusable ? undefined : -1
  const likes = post.likes + (liked ? 1 : 0)
  const clampCaption = post.caption.length > CAPTION_CLAMP_CHARS
  const photoStyle = {
    aspectRatio: post.aspect,
    '--tone-angle': `${post.tone.angle}deg`,
    '--tone-from': post.tone.from,
    '--tone-to': post.tone.to,
  } as CSSProperties

  return (
    <article
      className={styles.post}
      style={{ '--enter-index': Math.min(index, 3) } as CSSProperties}
      aria-label={focusable ? `Post by ${post.username}` : undefined}
    >
      <header className={styles.postHeader}>
        <AvatarIcon className={styles.avatar} px={32} />
        <div className={styles.who}>
          <p className={styles.whoLine}>
            <span className={styles.handle}>{post.username}</span>
            {post.verified ? (
              <>
                <VerifiedIcon className={styles.verified} />
                <span className={styles.visuallyHidden}>Verified</span>
              </>
            ) : null}
            <span className={styles.when}>
              <span aria-hidden="true">•</span> {post.ago}
            </span>
          </p>
          {post.subtitle ? <p className={styles.subtitle}>{post.subtitle}</p> : null}
        </div>
        {post.following ? null : (
          <button
            type="button"
            className={styles.follow}
            tabIndex={tabIndex}
            aria-pressed={followed}
            onClick={(event) => onTap(event.currentTarget, () => onToggle('followed', index))}
          >
            {followed ? 'Following' : 'Follow'}
          </button>
        )}
        <MoreIcon className={styles.more} />
      </header>

      <div
        className={styles.photo}
        style={photoStyle}
        role="img"
        aria-label={`Photo by ${post.username}${post.slides ? `, 1 of ${post.slides}` : ''}`}
      />
      {post.slides ? (
        <div className={styles.slides} aria-hidden="true">
          {Array.from({ length: post.slides }, (_, slide) => (
            <span key={slide} data-active={slide === 0} />
          ))}
        </div>
      ) : null}

      <div className={styles.actions}>
        <Stat count={likes} noun="likes">
          <button
            type="button"
            className={styles.action}
            tabIndex={tabIndex}
            aria-pressed={liked}
            aria-label="Like"
            onClick={(event) => onTap(event.currentTarget, () => onToggle('liked', index))}
          >
            <HeartIcon filled={liked} />
          </button>
        </Stat>
        <Stat count={post.comments} noun="comments">
          <span className={styles.action} aria-hidden="true">
            <CommentIcon />
          </span>
        </Stat>
        <Stat count={post.reposts} noun="reposts">
          <span className={styles.action} aria-hidden="true">
            <RepostIcon />
          </span>
        </Stat>
        <Stat count={post.shares} noun="shares">
          <span className={styles.action} aria-hidden="true">
            <SendIcon />
          </span>
        </Stat>
        <button
          type="button"
          className={`${styles.action} ${styles.save}`}
          tabIndex={tabIndex}
          aria-pressed={saved}
          aria-label="Save"
          onClick={(event) => onTap(event.currentTarget, () => onToggle('saved', index))}
        >
          <BookmarkIcon filled={saved} />
        </button>
      </div>

      <div className={styles.meta}>
        <p className={styles.likedBy}>
          <AvatarIcon className={styles.likedByAvatar} px={18} />
          <span>
            Liked by <strong>{post.likedBy}</strong> and{' '}
            <strong>{fullCount.format(likes - 1)} others</strong>
          </span>
        </p>
        <p
          className={styles.caption}
          data-clamped={clampCaption && !expanded}
          id={focusable ? `behind-glass-caption-${index}` : undefined}
        >
          <strong>{post.username}</strong> {post.caption}
        </p>
        {clampCaption ? (
          <button
            type="button"
            className={styles.captionMore}
            tabIndex={tabIndex}
            aria-expanded={expanded}
            aria-controls={focusable ? `behind-glass-caption-${index}` : undefined}
            onClick={() => onToggle('expanded', index)}
          >
            {expanded ? 'less' : 'more'}
          </button>
        ) : null}
      </div>
    </article>
  )
}

const EMPTY_STATE: Record<PostAction, ReadonlySet<number>> = {
  liked: new Set(),
  saved: new Set(),
  followed: new Set(),
  expanded: new Set(),
}

/**
 * The mirrored feed plus exactly one viewport of duplicate posts. The duplicate makes
 * Lenis's infinite scroll limit equal one feed height, so both ends meet without a seam.
 * Post state is shared, so a post looks the same on either side of the seam.
 * Follow, like, and save go through `onTap` so the hand can press them first.
 */
export function Feed({ onTap = commitNow }: { onTap?: TapHandler }) {
  const [state, setState] = useState(EMPTY_STATE)
  const onToggle = useCallback((action: PostAction, index: number) => {
    setState((current) => {
      const next = new Set(current[action])
      if (next.has(index)) next.delete(index)
      else next.add(index)
      return { ...current, [action]: next }
    })
  }, [])

  const renderPosts = (focusable: boolean) =>
    POSTS.map((post, index) => (
      <Post
        key={post.username}
        post={post}
        index={index}
        liked={state.liked.has(index)}
        saved={state.saved.has(index)}
        followed={state.followed.has(index)}
        expanded={state.expanded.has(index)}
        onToggle={onToggle}
        onTap={onTap}
        focusable={focusable}
      />
    ))

  return (
    <>
      <div className={styles.feed}>{renderPosts(true)}</div>
      <div className={styles.loopTail} aria-hidden="true">
        <div className={styles.feed}>{renderPosts(false)}</div>
      </div>
    </>
  )
}

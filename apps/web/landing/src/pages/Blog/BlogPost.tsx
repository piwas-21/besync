import { useParams, Link, Navigate } from 'react-router-dom'
import { useTranslation } from 'react-i18next'
import { getPostBySlug } from '../../content/blogPosts'
import postStyles from './BlogPost.module.css'
import contentStyles from './BlogPostContent.module.css'

// Simple markdown-to-React converter for blog content
function renderContent(content: string): React.ReactNode[] {
  const lines = content.trim().split('\n')
  const elements: React.ReactNode[] = []
  let listItems: { id: number; text: string }[] = []
  let key = 0

  // Process bold markdown syntax
  const processBold = (text: string): string => {
    return text.replace(/\*\*(.+?)\*\*/g, '<strong>$1</strong>')
  }

  const flushList = () => {
    if (listItems.length > 0) {
      elements.push(
        <ul key={key++}>
          {listItems.map(({ id, text }) => (
            <li key={id} dangerouslySetInnerHTML={{ __html: processBold(text) }} />
          ))}
        </ul>
      )
      listItems = []
    }
  }

  lines.forEach((line, lineNumber) => {
    const trimmed = line.trim()

    // Skip the H1 title (already in header)
    if (trimmed.startsWith('# ') && !trimmed.startsWith('## ')) {
      flushList()
      return
    }

    // H2
    if (trimmed.startsWith('## ')) {
      flushList()
      elements.push(<h2 key={key++}>{trimmed.slice(3)}</h2>)
      return
    }

    // H3
    if (trimmed.startsWith('### ')) {
      flushList()
      elements.push(<h3 key={key++}>{trimmed.slice(4)}</h3>)
      return
    }

    // Horizontal rule
    if (trimmed === '---') {
      flushList()
      elements.push(<hr key={key++} />)
      return
    }

    // List item
    if (trimmed.startsWith('- ') || trimmed.startsWith('* ')) {
      listItems = [...listItems, { id: lineNumber, text: trimmed.slice(2) }]
      return
    }

    // Numbered list
    if (/^\d+\.\s/.test(trimmed)) {
      listItems = [...listItems, { id: lineNumber, text: trimmed.replace(/^\d+\.\s/, '') }]
      return
    }

    // Italic (standalone line)
    if (trimmed.startsWith('*') && trimmed.endsWith('*') && !trimmed.startsWith('**')) {
      flushList()
      elements.push(<p key={key++}><em>{trimmed.slice(1, -1)}</em></p>)
      return
    }

    // Empty line
    if (trimmed === '') {
      flushList()
      return
    }

    // Regular paragraph
    flushList()
    // Simple bold handling
    const processedLine = trimmed.replace(/\*\*(.+?)\*\*/g, '<strong>$1</strong>')
    elements.push(
      <p key={key++} dangerouslySetInnerHTML={{ __html: processedLine }} />
    )
  })

  flushList()
  return elements
}

export default function BlogPost() {
  const { slug } = useParams<{ slug: string }>()
  const { t } = useTranslation()
  const post = slug ? getPostBySlug(slug) : undefined

  // 404 handling
  if (!post) {
    return <Navigate to="/blog" replace />
  }

  return (
    <div className={postStyles.postPage}>
      {/* Post Header */}
      <header className={postStyles.postHeader}>
        <div className={postStyles.postHeaderContent}>
          <Link to="/blog" className={postStyles.backLink}>
            ← Back to Blog
          </Link>
          <span className={postStyles.postCategory}>{post.category}</span>
          <h1 className={postStyles.postTitle}>{post.title}</h1>
          <div className={postStyles.postMeta}>
            <span>📅 {new Date(post.date).toLocaleDateString('en-US', { 
              year: 'numeric', 
              month: 'long', 
              day: 'numeric' 
            })}</span>
            <span>⏱️ {post.readingTime}</span>
            <span>✍️ {post.author}</span>
          </div>
        </div>
      </header>

      {/* Post Content */}
      <article className={contentStyles.postContent}>
        {renderContent(post.content)}
      </article>

      {/* CTA */}
      <div className={postStyles.postCta}>
        <h3>{t('blog.cta.title', 'Ready to try something different?')}</h3>
        <p>{t('blog.cta.description', 'Join thousands who are waiting for dating done right.')}</p>
        <a href="/#waitlist" className="btn btn-primary">
          {t('blog.cta.button', 'Join the Waitlist')}
        </a>
      </div>
    </div>
  )
}

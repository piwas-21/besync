import { Link } from 'react-router-dom'
import { useTranslation } from 'react-i18next'
import { blogPosts, getFeaturedPosts, type BlogPost } from '../../content/blogPosts'
import styles from './Blog.module.css'

// Blog Card Component
const BlogCard = ({ post, featured = false }: { post: BlogPost; featured?: boolean }) => (
  <article className={styles.card}>
    <Link to={`/blog/${post.slug}`} className={styles.cardLink}>
      <div className={styles.cardContent}>
        <div className={styles.cardMeta}>
          <span className={styles.category}>{post.category}</span>
          <span>{post.readingTime}</span>
        </div>
        <h2 className={styles.cardTitle}>{post.title}</h2>
        <p className={styles.cardExcerpt}>{post.excerpt}</p>
        <div className={styles.cardFooter}>
          <span className={styles.readMore}>Read Article</span>
          {featured && <span className={styles.featuredBadge}>Featured</span>}
        </div>
      </div>
    </Link>
  </article>
)

// Main Blog Page Component
export default function Blog() {
  const { t } = useTranslation()
  const featuredPosts = getFeaturedPosts()
  const allPosts = blogPosts

  return (
    <div className={styles.blogPage}>
      {/* Hero */}
      <header className={styles.hero}>
        <h1 className={styles.heroTitle}>
          {t('blog.title', 'BeSync Blog')}
        </h1>
        <p className={styles.heroDescription}>
          {t('blog.description', 'Thoughts on ethical dating, transparency in tech, and building products that put people first.')}
        </p>
      </header>

      {/* Main Content */}
      <main className={styles.main}>
        {/* Featured Posts */}
        {featuredPosts.length > 0 && (
          <section className={styles.featuredSection}>
            <h2 className={styles.sectionTitle}>
              {t('blog.featured', 'Featured Articles')}
            </h2>
            <div className={styles.postsGrid}>
              {featuredPosts.map((post) => (
                <BlogCard key={post.slug} post={post} featured />
              ))}
            </div>
          </section>
        )}

        {/* All Posts */}
        <section>
          <h2 className={styles.sectionTitle}>
            {t('blog.allPosts', 'All Articles')}
          </h2>
          <div className={styles.postsGrid}>
            {allPosts.map((post) => (
              <BlogCard key={post.slug} post={post} />
            ))}
          </div>
        </section>
      </main>
    </div>
  )
}

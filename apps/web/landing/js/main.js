/**
 * BeSync Landing Page - Social Synchronization Protocol
 * High-Frequency, cutting-edge interactions
 */

import { initializeApp } from "https://www.gstatic.com/firebasejs/11.1.0/firebase-app.js";
import { getFirestore, collection, addDoc, serverTimestamp } from "https://www.gstatic.com/firebasejs/11.1.0/firebase-firestore.js";
import { firebaseConfig } from "./firebase-config.js";

// Initialize Firebase
const app = initializeApp(firebaseConfig);
const db = getFirestore(app);

document.addEventListener('DOMContentLoaded', () => {
    initServiceWorker();
    initCursorGlow();
    initNavScroll();
    initScrollAnimations();
    initForms();
    initCounterAnimation();
    initParallaxCards();
    initFAQ();
    initTypingEffect();
});

// ============================================
// Service Worker Registration
// ============================================
function initServiceWorker() {
    if ('serviceWorker' in navigator) {
        navigator.serviceWorker.register('/sw.js')
            .then((registration) => {
                console.log('BeSync SW registered:', registration.scope);
            })
            .catch((error) => {
                console.log('BeSync SW registration failed:', error);
            });
    }
}

// ============================================
// FAQ Accordion
// ============================================
function initFAQ() {
    const faqItems = document.querySelectorAll('.faq-item');
    
    faqItems.forEach(item => {
        const question = item.querySelector('.faq-question');
        
        question.addEventListener('click', () => {
            const isActive = item.classList.contains('active');
            
            // Close all other items
            faqItems.forEach(otherItem => {
                if (otherItem !== item) {
                    otherItem.classList.remove('active');
                }
            });
            
            // Toggle current item
            item.classList.toggle('active', !isActive);
        });
    });
}


// ============================================
// Cursor Glow Effect
// ============================================
function initCursorGlow() {
    const cursorGlow = document.getElementById('cursor-glow');
    if (!cursorGlow) return;
    
    let mouseX = 0;
    let mouseY = 0;
    let currentX = 0;
    let currentY = 0;
    
    // Smooth cursor following
    document.addEventListener('mousemove', (e) => {
        mouseX = e.clientX;
        mouseY = e.clientY;
    });
    
    function animate() {
        // Lerp for smooth following
        currentX += (mouseX - currentX) * 0.1;
        currentY += (mouseY - currentY) * 0.1;
        
        cursorGlow.style.left = currentX + 'px';
        cursorGlow.style.top = currentY + 'px';
        
        requestAnimationFrame(animate);
    }
    
    animate();
    
    // Hide when mouse leaves
    document.addEventListener('mouseleave', () => {
        cursorGlow.style.opacity = '0';
    });
    
    document.addEventListener('mouseenter', () => {
        cursorGlow.style.opacity = '0.3';
    });
}

// ============================================
// Navigation Scroll Effect
// ============================================
function initNavScroll() {
    const nav = document.querySelector('.nav');
    if (!nav) return;
    
    let lastScroll = 0;
    
    window.addEventListener('scroll', () => {
        const currentScroll = window.scrollY;
        
        // Add scrolled class
        if (currentScroll > 50) {
            nav.classList.add('scrolled');
        } else {
            nav.classList.remove('scrolled');
        }
        
        // Hide/show on scroll direction
        if (currentScroll > lastScroll && currentScroll > 500) {
            nav.style.transform = 'translateY(-100%)';
        } else {
            nav.style.transform = 'translateY(0)';
        }
        
        lastScroll = currentScroll;
    });
}

// ============================================
// Scroll Animations
// ============================================
function initScrollAnimations() {
    // Add data-animate to elements
    const animateElements = [
        '.manifesto-card',
        '.bento-item',
        '.price-card',
        '.comparison-col',
        '.section-number',
        '.manifesto-statement'
    ];
    
    animateElements.forEach(selector => {
        document.querySelectorAll(selector).forEach((el, index) => {
            el.setAttribute('data-animate', '');
            el.style.transitionDelay = `${index * 0.1}s`;
        });
    });
    
    // Intersection Observer
    const observer = new IntersectionObserver((entries) => {
        entries.forEach(entry => {
            if (entry.isIntersecting) {
                entry.target.classList.add('visible');
            }
        });
    }, {
        threshold: 0.1,
        rootMargin: '0px 0px -50px 0px'
    });
    
    document.querySelectorAll('[data-animate]').forEach(el => {
        observer.observe(el);
    });
}

// ============================================
// Form Handling
// ============================================
function initForms() {
    const forms = document.querySelectorAll('#hero-form, #cta-form');
    const toast = document.getElementById('toast');
    
    forms.forEach(form => {
        form.addEventListener('submit', async (e) => {
            e.preventDefault();
            
            const email = form.querySelector('input[type="email"]').value;
            const button = form.querySelector('button');
            const originalHtml = button.innerHTML;
            
            // Loading state
            button.innerHTML = '<span>Joining...</span>';
            button.disabled = true;
            
            try {
                // Save to Firebase Firestore
                await addDoc(collection(db, "waitlist"), {
                    email: email,
                    timestamp: serverTimestamp(),
                    source: form.id === 'hero-form' ? 'hero' : 'footer_cta',
                    userAgent: navigator.userAgent
                });

                // Show toast
                if (toast) {
                    toast.classList.add('show');
                    setTimeout(() => toast.classList.remove('show'), 4000);
                }
                
                // Update counter
                updateCounter();
                
                // Reset form
                form.reset();
                
                // Log for analytics
                console.log('Signup success:', email);

            } catch (error) {
                console.error("Error adding document: ", error);
                
                // Show generic error (don't expose details)
                if (toast) {
                    const originalText = toast.querySelector('.toast-text').innerText;
                    toast.querySelector('.toast-text').innerText = "Something went wrong. Try again.";
                    toast.classList.add('show');
                    setTimeout(() => {
                        toast.classList.remove('show');
                        toast.querySelector('.toast-text').innerText = originalText;
                    }, 4000);
                }
                
                alert("Could not join waitlist. Please check console for details (likely missing API keys).");
            } finally {
                 button.innerHTML = originalHtml;
                 button.disabled = false;
            }
        });
    });
}

// ============================================
// Counter Animation
// ============================================
function initCounterAnimation() {
    const counter = document.getElementById('count');
    if (!counter) return;
    
    const target = 3247;
    
    const observer = new IntersectionObserver((entries) => {
        entries.forEach(entry => {
            if (entry.isIntersecting) {
                animateCounter(counter, target);
                observer.unobserve(entry.target);
            }
        });
    });
    
    observer.observe(counter);
}

function animateCounter(element, target) {
    const duration = 2500;
    const start = performance.now();
    
    function update(currentTime) {
        const elapsed = currentTime - start;
        const progress = Math.min(elapsed / duration, 1);
        
        // Ease out cubic
        const easeOut = 1 - Math.pow(1 - progress, 3);
        const current = Math.floor(target * easeOut);
        
        element.textContent = current.toLocaleString();
        
        if (progress < 1) {
            requestAnimationFrame(update);
        } else {
            // Animation complete - trigger pulse
            element.classList.add('count-pulse');
            setTimeout(() => element.classList.remove('count-pulse'), 500);
        }
    }
    
    requestAnimationFrame(update);
}

function updateCounter() {
    const counter = document.getElementById('count');
    if (!counter) return;
    
    const current = parseInt(counter.textContent.replace(/,/g, ''));
    counter.textContent = (current + 1).toLocaleString();
    
    // Pulse effect using CSS class
    counter.classList.remove('count-pulse'); // Reset if active
    void counter.offsetWidth; // Trigger reflow
    counter.classList.add('count-pulse');
    
    setTimeout(() => counter.classList.remove('count-pulse'), 500);
}

// ============================================
// Parallax Floating Cards
// ============================================
function initParallaxCards() {
    const cards = document.querySelectorAll('.float-card');
    if (!cards.length) return;
    
    document.addEventListener('mousemove', (e) => {
        const x = (e.clientX / window.innerWidth - 0.5) * 2;
        const y = (e.clientY / window.innerHeight - 0.5) * 2;
        
        cards.forEach((card, index) => {
            const factor = (index + 1) * 10;
            const rotateX = y * 5;
            const rotateY = x * 5;
            const translateX = x * factor;
            const translateY = y * factor;
            
            card.style.transform = `
                translate(${translateX}px, ${translateY}px)
                rotateX(${-rotateX}deg)
                rotateY(${rotateY}deg)
            `;
        });
    });
}

// ============================================
// Smooth Scroll
// ============================================
document.querySelectorAll('a[href^="#"]').forEach(anchor => {
    anchor.addEventListener('click', function(e) {
        e.preventDefault();
        
        const targetId = this.getAttribute('href');
        if (targetId === '#') return;
        
        const target = document.querySelector(targetId);
        if (!target) return;
        
        const navHeight = 80;
        const targetPosition = target.getBoundingClientRect().top + window.scrollY - navHeight - 20;
        
        window.scrollTo({
            top: targetPosition,
            behavior: 'smooth'
        });
    });
});

// ============================================
// Easter Egg
// ============================================
console.log(`
%c💜 BeSync
%cDon't just match. Be Sync.

No Ads. No Auto-Renewal. Just True Connections.

Built with love in the Netherlands 🇳🇱
`,
'color: #A855F7; font-size: 24px; font-weight: bold;',
'color: #888; font-size: 14px;'
);

// ============================================
// Typing Effect
// ============================================
function initTypingEffect() {
    const element = document.getElementById('typing-text');
    if (!element) return;

    // Words to cycle through using the "Dating, ..." format
    // The static part "Dating," is in the HTML, we only change the span
    const words = ["Reimagined.", "Transparent.", "Fair.", "Respectful."];
    let wordIndex = 0;
    let charIndex = words[0].length;
    let isDeleting = false; 

    // Timings
    const typeSpeed = 150;
    const deleteSpeed = 50;
    const pauseTime = 2000;
    const switchTime = 500;

    function type() {
        const currentWord = words[wordIndex];

        if (isDeleting) {
            charIndex--;
            element.textContent = currentWord.substring(0, charIndex);
        } else {
            charIndex++;
            element.textContent = currentWord.substring(0, charIndex);
        }

        let typeDelay = isDeleting ? deleteSpeed : typeSpeed;

        if (!isDeleting && charIndex === currentWord.length) {
            // Finished typing word
            typeDelay = pauseTime;
            isDeleting = true;
        } else if (isDeleting && charIndex === 0) {
            // Finished deleting word
            isDeleting = false;
            wordIndex = (wordIndex + 1) % words.length;
            typeDelay = switchTime;
        }

        setTimeout(type, typeDelay);
    }
    
    // Initial delay before starting to delete the first word
    setTimeout(() => {
        isDeleting = true; // Start by deleting 'Reimagined.'
        type();
    }, pauseTime);
}

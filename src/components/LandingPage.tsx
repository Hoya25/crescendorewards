import { useEffect, useRef } from "react";
import { useLocation } from "react-router-dom";
import { SEO } from "./SEO";
import { LandingHeader } from "./landing/LandingHeader";
import { Section1Hero } from "./landing/Section1Hero";
import { Section2StatusOpens } from "./landing/Section2StatusOpens";
import { Section3HowItWorks } from "./landing/Section3HowItWorks";
import { Section4Band } from "./landing/Section4Band";
import { Section5Engines } from "./landing/Section5Engines";
import { Section6ForBrands } from "./landing/Section6ForBrands";
import { Section7Close } from "./landing/Section7Close";
import { LandingFooter } from "./landing/LandingFooter";


const barlow = "'Barlow Condensed', sans-serif";

function ScrollReveal({ children, className = "" }: { children: React.ReactNode; className?: string }) {
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const el = ref.current;
    if (!el) return;

    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
      el.classList.add("editorial-visible");
      el.style.transition = "none";
      return;
    }

    const observer = new IntersectionObserver(
      ([entry]) => {
        if (entry.isIntersecting) {
          el.classList.add("editorial-visible");
          observer.unobserve(el);
        }
      },
      { threshold: 0.12 }
    );

    observer.observe(el);
    return () => observer.disconnect();
  }, []);

  return (
    <div
      ref={ref}
      className={`editorial-hidden ${className}`}
      style={{ willChange: 'opacity, transform' }}
    >
      {children}
    </div>
  );
}

export function LandingPage() {
  const { hash } = useLocation();

  useEffect(() => {
    if (hash !== '#how-it-works') return;
    const frame = requestAnimationFrame(() => {
      document.getElementById('how-it-works')?.scrollIntoView({
        behavior: window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth',
        block: 'start',
      });
    });
    return () => cancelAnimationFrame(frame);
  }, [hash]);

  return (
    <div className="min-h-screen w-full overflow-x-hidden" style={{ backgroundColor: 'var(--landing-paper)', fontFamily: "'DM Sans', sans-serif" }}>
      <SEO 
        title="Status in the NCTR Alliance"
        description="Crescendo is where NCTR Alliance members hold status. Commit NCTR through 360LOCK and rise from Bronze to Diamond. Earn today at NCTR Merch; earning on alliance brands is coming soon."
      />

      {/* Beta Banner removed — single banner lives in AppLayout/BetaBanner */}

      <LandingHeader />

      <Section1Hero />

      <ScrollReveal>
        <Section2StatusOpens />
      </ScrollReveal>

      <ScrollReveal>
        <Section3HowItWorks />
      </ScrollReveal>

      <ScrollReveal>
        <Section4Band />
      </ScrollReveal>

      <ScrollReveal>
        <Section5Engines />
      </ScrollReveal>

      <ScrollReveal>
        <Section6ForBrands />
      </ScrollReveal>

      <ScrollReveal>
        <Section7Close />
      </ScrollReveal>

      <LandingFooter />
    </div>
  );
}

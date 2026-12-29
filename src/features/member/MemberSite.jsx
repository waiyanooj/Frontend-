import { useEffect, useRef, useState } from 'react';
import Icon from '../../components/ui/Icon';
import { useQuery } from '@tanstack/react-query';
import formatCurrency from '../../utils/formatCurrency';
import formatDateTime from '../../utils/formatDateTime';
import { classTime, getPublicCatalog, offerBenefit, offerTargets } from './publicCatalog';
import LogoutButton from '../auth/components/LogoutButton';
import { programmes } from './memberContent';
import { memberHome, memberSections } from './memberRoutes';
import heroVideo from '../../assets/member-barbell-hero.mp4';
import plansVideo from '../../assets/member-boxing-plans.mp4';
import plansPoster from '../../assets/member-boxing-plans.jpg';
import './memberSite.css';

const heroPoster = `${import.meta.env.BASE_URL}images/member-strength-hero.jpg`;
const locationLabel = 'Yangon, Myanmar';
const cityMap = `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(locationLabel)}`;

function Brand() {
  return (
    <a className="member-brand" href={'#' + memberHome} aria-label="IronPulse home">
      <span className="member-brand-mark"><Icon name="trainers" size={23} /></span>
      <span>IRON<span>PULSE</span></span>
    </a>
  );
}

function BackgroundVideo({ src, poster, className, label = 'background video' }) {
  const videoRef = useRef(null);
  const requestedPlayback = useRef(null);
  const [playing, setPlaying] = useState(false);
  const [unavailable, setUnavailable] = useState(false);

  useEffect(() => {
    const video = videoRef.current;
    const motion = matchMedia('(prefers-reduced-motion: reduce)');
    let visible = false;

    function syncPlayback() {
      if (visible && (requestedPlayback.current ?? !motion.matches)) {
        video.play().catch(() => {});
      } else {
        video.pause();
      }
    }

    const observer = new IntersectionObserver(([entry]) => {
      visible = entry.isIntersecting && entry.intersectionRatio >= 0.15;
      syncPlayback();
    }, { threshold: 0.15 });

    function onMotionChange() {
      requestedPlayback.current = null;
      syncPlayback();
    }

    observer.observe(video);
    motion.addEventListener('change', onMotionChange);
    return () => {
      observer.disconnect();
      motion.removeEventListener('change', onMotionChange);
    };
  }, []);

  function togglePlayback() {
    const video = videoRef.current;
    requestedPlayback.current = video.paused;

    if (video.paused) {
      video.play().catch(() => setPlaying(false));
    } else {
      video.pause();
    }
  }

  return (
    <>
      <video
        ref={videoRef}
        className={className}
        src={src}
        poster={poster}
        muted
        loop
        playsInline
        preload="none"
        aria-hidden="true"
        onPlaying={() => setPlaying(true)}
        onPause={() => setPlaying(false)}
        onError={() => setUnavailable(true)}
      />
      {!unavailable && (
        <button type="button" className="member-video-toggle" onClick={togglePlayback}>
          {playing ? 'Pause' : 'Play'} {label}
        </button>
      )}
    </>
  );
}

function Home() {
  return (
    <>
      <section className="member-hero" aria-labelledby="member-hero-heading">
        <BackgroundVideo className="member-hero-video" src={heroVideo} poster={heroPoster} />
        <div className="member-container member-hero-content">
          <div className="member-hero-copy">
            <a className="member-hero-location" href="#member-location">
              <Icon name="location" size={16} /> Yangon, Myanmar
            </a>
            <h1 id="member-hero-heading">MAKE YOUR<br />NEXT MOVE<br /><em>STRONGER.</em></h1>
            <p>Find your rhythm in strength training, cardio, or yoga at IronPulse Fitness.</p>
            <a className="button primary member-action" href="#member-plans">
              Explore Plans <Icon name="chevron" size={18} />
            </a>
          </div>
        </div>
      </section>
      <section className="member-programmes" aria-labelledby="member-programme-heading">
        <div className="member-container">
          <h2 id="member-programme-heading">Our <em>Programmes</em></h2>
          <div className="member-grid">
            {programmes.map(({ title, icon, image, description }) => (
              <article className="member-programme" key={title}>
                <div className="member-programme-image">
                  <img src={`${import.meta.env.BASE_URL}images/${image}`} alt="" loading="lazy" decoding="async" width="960" height="540" />
                  <span className="member-programme-icon"><Icon name={icon} size={22} /></span>
                </div>
                <div className="member-programme-copy">
                  <h3>{title}</h3>
                  <p>{description}</p>
                </div>
              </article>
            ))}
          </div>
        </div>
      </section>
    </>
  );
}

function MemberSection({ id, title, background, children }) {
  return (
    <section className="member-container member-section" id={id} aria-labelledby={id + '-heading'} tabIndex={-1}>
      {background}
      <div className="member-section-heading">
        <h2 id={id + '-heading'}>{title}</h2>
      </div>
      {children}
    </section>
  );
}

function CatalogList({ section, label, children, className = 'member-grid' }) {
  const { data, isPending, isError, refetch } = useQuery({
    queryKey: ['public-catalog', section],
    queryFn: ({ signal }) => getPublicCatalog(section, signal),
    networkMode: 'always',
    refetchInterval: section === 'classes' ? 60_000 : false,
  });
  if (isPending) return <p role="status">Loading {label}…</p>;
  if (isError) {
    return (
      <p role="status">Unable to load {label}.
        <button type="button" className="member-retry" onClick={() => refetch()}>Try again</button>
      </p>
    );
  }
  if (!data.length) return <p>No {label} available right now.</p>;
  return <div className={className}>{data.map(item => children(item))}</div>;
}

function PlanCard({ plan, daily = false }) {
  return (
    <article className="member-card member-plan">
      <span className="member-kicker">{plan.tier}</span>
      <h3>{daily ? 'Daily pass' : plan.name}</h3>
      <div className="member-plan-rate">
        <p className="member-price">{formatCurrency(plan.price)}</p>
        <p>{daily ? '1 day' : plan.duration_months + (Number(plan.duration_months) === 1 ? ' month' : ' months')}</p>
      </div>
      {plan.facilities?.length > 0 && (
        <ul>{plan.facilities.map((facility, index) => <li key={index}>{facility}</li>)}</ul>
      )}
    </article>
  );
}

function Plans() {
  return (
    <MemberSection
      id="member-plans"
      title={<>Membership <em>Plans</em></>}
      background={<BackgroundVideo className="member-plans-video" src={plansVideo} poster={plansPoster} label="boxing video" />}
    >
      <CatalogList section="plans" label="membership plans">
        {plan => <PlanCard key={plan.id} plan={plan} />}
      </CatalogList>
      <h2 className="member-catalog-title">Daily passes</h2>
      <CatalogList section="passes" label="daily passes">
        {plan => <PlanCard key={plan.id} plan={plan} daily />}
      </CatalogList>
      <a className="button primary member-action" href="#member-location">Visit the Gym <Icon name="chevron" size={18} /></a>
    </MemberSection>
  );
}

function Promotion() {
  return (
    <MemberSection id="member-promotion" title={<>Gym <em>Offers</em></>}>
      <CatalogList section="promotions" label="active offers" className="member-offers">
        {offer => (
          <article className="member-offer" key={offer.id}>
            <div className="member-offer-value">
              <Icon name="promotions" size={25} />
              <p>{offerBenefit(offer)}</p>
            </div>
            <div className="member-offer-info">
              <h3>{offer.title}</h3>
              <p>{offerTargets[offer.applicable_to]}</p>
              {offer.description?.map((line, index) => <p key={index}>{line}</p>)}
              {offer.end_date && <p>Valid through {formatDateTime(offer.end_date)}.</p>}
              {offer.code && <p className="member-offer-code">Show this code at the gym <strong>{offer.code}</strong></p>}
            </div>
          </article>
        )}
      </CatalogList>
      <a className="button primary member-action" href="#member-plans">View Plans <Icon name="chevron" size={18} /></a>
    </MemberSection>
  );
}

function Classes() {
  return (
    <MemberSection id="member-classes" title={<>Upcoming <em>Classes</em></>}>
      <CatalogList section="classes" label="upcoming classes">
        {session => (
          <article className="member-card member-plan" key={session.id}>
            <span className="member-kicker">{classTime(session)} MMT</span>
            <h3>{session.name}</h3>
            <p>With {session.trainer.name}</p>
            {session.location && <p>{session.location}</p>}
            <p>{session.available_seats > 0
              ? session.available_seats + ' of ' + session.capacity + ' seats available'
              : 'Fully booked'}</p>
          </article>
        )}
      </CatalogList>
    </MemberSection>
  );
}

function Trainers() {
  return (
    <MemberSection id="member-trainers" title={<>Our <em>Trainers</em></>}>
      <CatalogList section="trainers" label="trainers">
        {trainer => (
          <article className="member-card member-plan" key={trainer.id}>
            {trainer.specialty && <span className="member-kicker">{trainer.specialty}</span>}
            <h3>{trainer.name}</h3>
            {trainer.bio && <p>{trainer.bio}</p>}
            <p>{formatCurrency(trainer.session_rate)} per session</p>
          </article>
        )}
      </CatalogList>
    </MemberSection>
  );
}

function Location() {
  return (
    <MemberSection id="member-location" title={<>Our <em>Location</em></>}>
      <div className="member-location">
        <div className="member-location-copy">
          <h3>IronPulse Fitness</h3>
          <p>The exact gym address and opening hours are pending confirmation.</p>
          <a className="button primary member-action" href={cityMap} target="_blank" rel="noreferrer">
            View Yangon on Maps <Icon name="chevron" size={18} />
          </a>
        </div>
        <div className="member-location-city">
          <Icon name="location" size={30} />
          <span>Yangon</span>
          <small>Myanmar</small>
        </div>
      </div>
    </MemberSection>
  );
}

export default function MemberSite({ route, onExit }) {
  const requestedId = route.replace(/^member\//, 'member-');
  const targetId = memberSections.find(section => section.id === requestedId)?.id ?? memberHome;
  const [visibleId, setVisibleId] = useState(targetId);
  const headerRef = useRef(null);

  useEffect(() => {
    const hash = '#' + targetId;
    if (location.hash !== hash) {
      location.replace(hash);
    }
    document.getElementById(targetId)?.scrollIntoView();
  }, [route, targetId]);

  useEffect(() => {
    const header = headerRef.current;
    const sections = memberSections.map(({ id }) => document.getElementById(id));
    const page = document.documentElement;
    let frame = null;

    function updateVisibleSection() {
      frame = null;
      const atBottom = window.scrollY > 0 &&
        window.scrollY + page.clientHeight >= page.scrollHeight - 2;
      const activationLine = header.getBoundingClientRect().bottom + 48;
      const visibleSection = atBottom ? sections.at(-1) :
        sections.findLast(section => section.getBoundingClientRect().top <= activationLine);

      setVisibleId(visibleSection?.id ?? memberHome);
    }

    function scheduleUpdate() {
      if (frame === null) frame = requestAnimationFrame(updateVisibleSection);
    }

    const observer = new ResizeObserver(scheduleUpdate);
    observer.observe(header);
    sections.forEach(section => observer.observe(section));
    window.addEventListener('scroll', scheduleUpdate, { passive: true });
    window.addEventListener('resize', scheduleUpdate);
    scheduleUpdate();

    return () => {
      observer.disconnect();
      window.removeEventListener('scroll', scheduleUpdate);
      window.removeEventListener('resize', scheduleUpdate);
      if (frame !== null) cancelAnimationFrame(frame);
    };
  }, []);

  useEffect(() => {
    const originalTitle = document.title;
    document.title = 'IronPulse Fitness';
    return () => { document.title = originalTitle; };
  }, []);

  return (
    <div className="member-site" id={memberHome}>
      <a className="member-skip" href="#member-content" onClick={event => {
        event.preventDefault();
        document.getElementById('member-content').focus();
      }}>Skip to content</a>
      <header className="member-header" ref={headerRef}>
        <div className="member-container member-header-inner">
          <Brand />
          <nav className="member-nav" aria-label="Member site">
            {memberSections.map(({ id, label }) => (
              <a key={id} href={'#' + id} aria-current={id === visibleId ? 'location' : undefined}>{label}</a>
            ))}
          </nav>
          {onExit ? (
            <button type="button" className="auth-logout-button" aria-label="Sign out" onClick={onExit}>
              <Icon name="logout" size={18} /><span>Sign out</span>
            </button>
          ) : <LogoutButton />}
        </div>
      </header>
      <main className="member-main" id="member-content" tabIndex={-1}>
        <Home />
        <Promotion />
        <Plans />
        <Classes />
        <Trainers />
        <Location />
      </main>
      <footer className="member-footer">
        <div className="member-container">
          <Brand />
          <a href="#member-location">{locationLabel}</a>
        </div>
      </footer>
    </div>
  );
}

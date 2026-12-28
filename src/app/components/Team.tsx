import Image from 'next/image';
import Link from 'next/link';
import Reveal from './Reveal';
import RevealText from './RevealText';

function InstagramIcon() {
  return (
    <svg
      aria-hidden
      viewBox="0 0 24 24"
      className="h-5 w-5"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      <rect x="3" y="3" width="18" height="18" rx="5" />
      <circle cx="12" cy="12" r="4" />
      <circle cx="17.5" cy="6.5" r="0.6" fill="currentColor" stroke="none" />
    </svg>
  );
}

function EmailIcon() {
  return (
    <svg
      aria-hidden
      viewBox="0 0 24 24"
      className="h-5 w-5"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      <rect x="3" y="5" width="18" height="14" rx="2" />
      <path d="m3 7 9 6 9-6" />
    </svg>
  );
}

// Each inner array is one row of portraits.
const TEAM_ROWS = [
  [
    { name: 'Vishnu Somisetty', photo: '/profilepic/Vishnu.jpg' },
    { name: 'Likhil Gudipati', photo: '/profilepic/Likhil.jpg' },
  ],
  [{ name: 'Rishan Kundharaju', photo: '/profilepic/Rishan.png' }],
];

// --- TEMPORARY CREDIT: delete this block and the <Reveal> that renders
// SUPPORTING_CREDITS below to remove it. Nothing else references either. ---
const SUPPORTING_CREDITS = [
  { name: 'Rishikesh Venkateshwararaja', role: 'Social Media Manager' },
];

export default function Team() {
  return (
    <section id="about" className="scroll-mt-16 bg-ink py-24">
      <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
        <Reveal className="mb-3 text-center">
          <p className="text-sm font-semibold uppercase tracking-[0.35em] text-orchid">
            About
          </p>
        </Reveal>
        <RevealText
          as="h2"
          text="Meet RVR Media"
          className="mb-14 text-center font-display text-4xl font-normal text-cream md:text-6xl"
        />

        <div className="mb-10 flex flex-col items-center gap-12">
          {TEAM_ROWS.map((row, rowIndex) => (
            <div
              key={rowIndex}
              className="flex flex-col items-center justify-center gap-12 md:flex-row md:gap-20"
            >
              {row.map((member, colIndex) => {
                const index =
                  TEAM_ROWS.slice(0, rowIndex).flat().length + colIndex;
                return (
                  <Reveal
                    key={member.name}
                    delay={index * 140}
                    className="flex flex-col items-center"
                  >
                    <div className="group mb-5 h-36 w-36 overflow-hidden rounded-full border border-orchid/40 p-1 transition-all duration-500 hover:border-orchid md:h-48 md:w-48">
                      <Image
                        src={member.photo}
                        alt={member.name}
                        width={192}
                        height={192}
                        className="h-full w-full rounded-full object-cover transition-transform duration-700 group-hover:scale-[1.06]"
                      />
                    </div>
                    <RevealText
                      as="h3"
                      text={member.name}
                      delay={index * 140}
                      className="font-display text-2xl font-normal text-cream md:text-3xl"
                    />
                  </Reveal>
                );
              })}
            </div>
          ))}
        </div>

        {/* TEMPORARY CREDIT — see SUPPORTING_CREDITS above. */}
        <Reveal delay={280} className="mb-20 text-center">
          {SUPPORTING_CREDITS.map((person) => (
            <p key={person.name} className="text-sm text-cream/55">
              <span className="text-cream/80">{person.name}</span>
              <span className="mx-2 text-cream/25">&middot;</span>
              {person.role}
            </p>
          ))}
        </Reveal>

        <Reveal>
          <div
            id="contact"
            className="scroll-mt-24 rounded-xl border border-plum/20 bg-surface/45 px-6 py-14 text-center"
          >
            <p className="text-sm font-semibold uppercase tracking-[0.35em] text-orchid/80">
              Contact
            </p>
            <RevealText
              as="h3"
              text="Let's plan your shoot"
              className="mt-3 font-display text-3xl font-normal text-cream/90 md:text-5xl"
            />
            <div className="mt-8 flex flex-col items-center justify-center gap-3 sm:flex-row">
              <Link
                href="/booking"
                className="inline-flex rounded-full bg-violet px-6 py-3 text-sm font-semibold text-cream transition-colors hover:bg-violet-dark focus:outline-none focus-visible:ring-4 focus-visible:ring-orchid/40"
              >
                Book a shoot
              </Link>
              <a
                href="mailto:rvr.mediaco@gmail.com"
                aria-label="Email RVR Media at rvr.mediaco@gmail.com"
                className="inline-flex items-center gap-2 rounded-full bg-[linear-gradient(45deg,#0b57d0_0%,#1a73e8_50%,#4c8df6_100%)] px-6 py-3 text-sm font-semibold text-white shadow-[0_8px_24px_rgba(26,115,232,0.35)] transition-transform duration-300 hover:-translate-y-0.5 hover:scale-[1.03] focus:outline-none focus-visible:ring-4 focus-visible:ring-orchid/50"
              >
                <EmailIcon />
                rvr.mediaco@gmail.com
              </a>
              <a
                href="https://www.instagram.com/rvr_mediaco/profilecard"
                target="_blank"
                rel="noopener noreferrer"
                aria-label="Follow RVR Media on Instagram, @rvr_mediaco"
                className="inline-flex items-center gap-2 rounded-full bg-[linear-gradient(45deg,#f58529_0%,#dd2a7b_45%,#8134af_75%,#515bd4_100%)] px-6 py-3 text-sm font-semibold text-white shadow-[0_8px_24px_rgba(221,42,123,0.35)] transition-transform duration-300 hover:-translate-y-0.5 hover:scale-[1.03] focus:outline-none focus-visible:ring-4 focus-visible:ring-orchid/50"
              >
                <InstagramIcon />
                @rvr_mediaco
              </a>
            </div>
          </div>
        </Reveal>
      </div>
    </section>
  );
}

import FilmStrip from './components/FilmStrip';
import Hero from './components/Hero';
import Reveal from './components/Reveal';
import Services from './components/Services';
import Team from './components/Team';
import { closeTheLoop, spreadOutShoots } from '@/lib/gallery';
import { getPortfolioItems } from '@/lib/portfolio';

// The strip draws every photo four times, so a growing portfolio is capped.
const STRIP_PHOTOS = 40;

export default async function Home() {
  // The strip's frames are landscape (3:2), so vertical sports shots would be
  // cropped there; they still show in full on the portfolio page.
  const stripItems = (await getPortfolioItems()).filter(
    (item) =>
      !(
        item.category === 'sports' &&
        item.width &&
        item.height &&
        item.height > item.width
      ),
  );

  // Mix the shoots so the strip does not run six photos from one event in a row.
  const items = closeTheLoop(
    spreadOutShoots(stripItems).slice(0, STRIP_PHOTOS),
  );

  return (
    <>
      <Hero />
      <Reveal>
        <FilmStrip items={items} />
      </Reveal>
      <Services />
      <Team />
    </>
  );
}

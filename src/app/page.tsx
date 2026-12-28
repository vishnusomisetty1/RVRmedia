import FilmStrip from './components/FilmStrip';
import Hero from './components/Hero';
import Reveal from './components/Reveal';
import Services from './components/Services';
import Team from './components/Team';
import { closeTheLoop, getGalleryItems, spreadOutShoots } from '@/lib/gallery';

export default function Home() {
  // The strip's frames are landscape (3:2), so vertical sports shots would be
  // cropped there; they still show in full on the portfolio page.
  const stripItems = getGalleryItems().filter(
    (item) =>
      !(
        item.category === 'sports' &&
        item.width &&
        item.height &&
        item.height > item.width
      ),
  );

  // Mix the shoots so the strip does not run six photos from one event in a row.
  const items = closeTheLoop(spreadOutShoots(stripItems));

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

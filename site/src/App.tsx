import Nav from './components/Nav';
import Hero from './components/Hero';
import StackMarquee from './components/StackMarquee';
import FeatureGrid from './components/FeatureGrid';
import HowItWorks from './components/HowItWorks';
import McpSpotlight from './components/McpSpotlight';
import Screenshots from './components/Screenshots';
import Install from './components/Install';
import Contribute from './components/Contribute';
import Footer from './components/Footer';

export default function App() {
  return (
    <>
      {/* Atmosphere layers */}
      <div className="atlas-bg" aria-hidden="true" />
      <div className="atlas-grid" aria-hidden="true" />
      <div className="atlas-grain" aria-hidden="true" />

      <div className="relative z-10">
        <Nav />
        <main>
          <Hero />
          <StackMarquee />
          <FeatureGrid />
          <HowItWorks />
          <McpSpotlight />
          <Screenshots />
          <Install />
          <Contribute />
        </main>
        <Footer />
      </div>
    </>
  );
}

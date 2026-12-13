import { Navbar } from "@/components/Navbar";
import { HeroSection } from "@/components/HeroSection";

export default function HomePage() {
  return (
    <div className="relative min-h-screen bg-[#120d16] text-white">
      <Navbar overlay />
      <HeroSection />
    </div>
  );
}

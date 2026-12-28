import { Hero } from "@/components/home/Hero";
import { HowItWorks } from "@/components/home/HowItWorks";
import { LostPhone, MoreThanOne } from "@/components/home/Questions";
import { BuiltOnStellar, Closing, Pillars, Proof, WhoCanDoWhat } from "@/components/home/Trust";
import { RevealOnScroll } from "@/components/home/RevealOnScroll";
import { TryIt } from "@/components/home/TryIt";

export default function Home() {
  return (
    <>
      <Hero />
      <Proof />
      <Pillars />
      <HowItWorks />
      <TryIt />
      <MoreThanOne />
      <WhoCanDoWhat />
      <LostPhone />
      <BuiltOnStellar />
      <Closing />
      <RevealOnScroll />
    </>
  );
}

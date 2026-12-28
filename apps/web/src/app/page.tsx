import { GoQuiet } from "@/components/home/GoQuiet";
import { BuiltOnStellar, Closing, Questions, WhoCanDoWhat } from "@/components/home/Sections";
import { Story } from "@/components/home/Story";
import { TryIt } from "@/components/home/TryIt";

export default function Home() {
  return (
    <>
      <Story />
      <div className="after-story">
        <GoQuiet />
        <WhoCanDoWhat />
        <TryIt />
        <Questions />
        <BuiltOnStellar />
        <Closing />
      </div>
    </>
  );
}

import { Text } from "../ui/text";
import PaperSearchInput from "../shared/paper-search-input";

const HeroSection = () => {
  return (
    <section className="md:w-3/5 w-full mx-auto mt-3 mb-7 md:my-6 space-y-6 px-4 motion-safe:animate-in motion-safe:slide-in-from-bottom-2 motion-safe:duration-300 motion-safe:ease-out">
      <Text
        weight="bold"
        as="h1"
        className="text-center leading-6 text-3xl font-semibold"
      >
        EXPLORE ACADEMIC PAPERS ACROSS DISCIPLINES
      </Text>
      <PaperSearchInput />
    </section>
  );
};

export default HeroSection;

import PaperSearchInput from "@/components/shared/paper-search-input";
import { Text } from "@/components/ui/text";
import React from "react";

const Loading = () => {
  return (
    <div className="items-center justify-items-center min-h-screen">
      <main className="flex flex-col gap-14 items-center py-10 px-4 w-full">
        <PaperSearchInput className="lg:w-3/5 md:w-4/5 w-full" />
        <div className="flex flex-col gap-2 lg:w-3/5 md:w-4/5 w-full mx-auto">
          <Text as="p" size={'sm'} className="text-center w-full">
            Loading...
          </Text>
        </div>
      </main>
    </div>
  );
};

export default Loading;

import Link from "next/link";
import { Button } from "@/components/ui/button";
import { Text } from "@/components/ui/text";

export default function PageMessage({ title }: { title: string }) {
  return (
    <main className="flex flex-col items-center gap-6 py-20 text-center">
      <Text as="h1" size="2xl" weight="bold">
        {title}
      </Text>
      <Button asChild variant="outline">
        <Link href="/">Back to home</Link>
      </Button>
    </main>
  );
}

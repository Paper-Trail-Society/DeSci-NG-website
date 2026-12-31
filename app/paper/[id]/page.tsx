import PageMessage from "@/components/shared/page-message";
import PaperSearchInput from "@/components/shared/paper-search-input";
import ViewPaperContent from "@/domains/paper/components/view-paper-content";
import { paperMetadata } from "@/domains/paper/metadata";
import { Paper } from "@/domains/paper/types";
import { paperKeys } from "@/lib/react-query/query-keys";
import {
  HydrationBoundary,
  QueryClient,
  dehydrate,
} from "@tanstack/react-query";
import { Metadata } from "next";
import { cookies } from "next/headers";
import { notFound } from "next/navigation";
import { cache } from "react";

type Props = {
  params: Promise<{ id: string }>;
};

const getPaper = cache(async (id: string): Promise<Paper | null> => {
  const cookie = (await cookies())
    .getAll()
    .map(({ name, value }) => `${name}=${value}`)
    .join("; ");
  const response = await fetch(`${process.env.NEXT_PUBLIC_API_URL}/papers/${id}`, {
    headers: cookie ? { cookie } : {},
    cache: "no-store",
  }).catch(() => null);

  if (response?.status === 404) notFound();
  if (!response?.ok) return null;

  return response.json().catch(() => null);
});

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const paper = await getPaper((await params).id);
  if (!paper) {
    return {
      title: "Paper | Nubian Research",
      description: "View research papers published on Nubian Research.",
    };
  }

  return paperMetadata(paper);
}

const Page = async ({ params }: Props) => {
  const { id } = await params;
  const paper = await getPaper(id);

  if (!paper) return <PageMessage title="Paper unavailable" />;

  const queryClient = new QueryClient();
  queryClient.setQueryData(paperKeys.detail(id), paper);

  return (
    <HydrationBoundary state={dehydrate(queryClient)}>
      <div className="mx-auto flex w-full flex-col gap-7 pt-4 pb-10 md:w-4/5 md:gap-14 md:px-6 md:pt-20 lg:w-3/5">
        <PaperSearchInput
          className="w-full"
          placeholder="Search by topic, author or institution"
        />
        <ViewPaperContent paperId={id} />
      </div>
    </HydrationBoundary>
  );
};

export default Page;

import PaperSearchInput from "@/components/shared/paper-search-input";
import ViewPaperContent from "@/domains/paper/components/view-paper-content";
import { Paper } from "@/domains/paper/types";
import { paperKeys } from "@/lib/react-query/query-keys";
import {
  HydrationBoundary,
  QueryClient,
  dehydrate,
} from "@tanstack/react-query";
import { Metadata, ResolvingMetadata } from "next";
import { cookies } from "next/headers";

type Props = {
  params: Promise<{ id: string }>;
  searchParams: { [key: string]: string | string[] | undefined };
};

export async function generateMetadata(
  { params, searchParams }: Props,
  parent: ResolvingMetadata,
): Promise<Metadata> {
  const paperId = (await params).id;

  const cookieStore = cookies();
  const cookieHeader = (await cookieStore)
    .getAll()
    .map(({ name, value }) => `${name}=${value}`)
    .join("; ");

  const headers: Record<string, string> = {};
  if (cookieHeader) {
    headers["cookie"] = cookieHeader;
  }

  try {
    const response = await fetch(
      `${process.env.NEXT_PUBLIC_API_URL}/papers/${paperId}`,
      {
        headers,
        cache: "no-store",
      },
    );

    if (!response.ok) {
      return {
        title: "Paper | Nubian Research",
        description: "View research papers published on Nubian Research.",
      };
    }

    const paper = (await response.json()) as Paper;

    return {
      title: paper.title,
      description: paper.abstract,
    };
  } catch {
    return {
      title: "Paper | Nubian Research",
      description: "View research papers published on Nubian Research.",
    };
  }
}

const Page = async ({ params }: { params: Promise<{ id: string }> }) => {
  const { id } = await params;
  const queryClient = new QueryClient();

  await queryClient.ensureQueryData({
    queryKey: paperKeys.detail(id),
    queryFn: async () => {
      const cookieStore = cookies();
      const cookieHeader = (await cookieStore).getAll()
        .map(({ name, value }) => `${name}=${value}`)
        .join("; ");

      const headers: Record<string, string> = {};
      if (cookieHeader) {
        headers["cookie"] = cookieHeader;
      }

      const res = await fetch(
        `${process.env.NEXT_PUBLIC_API_URL}/papers/${id}`,
        {
          headers,
          cache: "no-store",
        },
      );
      let paper = null;

      if (res.ok) {
        paper = (await res.json()) as Paper;
      }

      return paper;
    },
  });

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

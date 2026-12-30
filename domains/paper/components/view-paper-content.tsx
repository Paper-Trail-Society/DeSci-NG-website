"use client";
import PageMessage from "@/components/shared/page-message";
import { Text } from "@/components/ui/text";
import { FileTextIcon } from "lucide-react";
import { useEffect, useRef } from "react";
import useGetPaper from "../hooks/use-get-paper";
import Link from "next/link";
import { format } from "date-fns";
import { Button } from "@/components/ui/button";
import { observeAbstract } from "@/lib/analytics/abstract";
import {
  recordAbstractProgress,
  recordAuthorProfileClick,
  recordPaperPdfClick,
} from "@/lib/analytics/events";
import { useAuthContext } from "@/lib/contexts/auth-context";
import { Avatar, AvatarFallback } from "@/components/ui/avatar";
import PaperComments from "./paper-comments";
import type { Paper } from "../types";

const PaperByline = ({
  id,
  user: author,
  status,
  createdAt,
}: Pick<Paper, "id" | "user" | "status" | "createdAt">) => (
  <div className="flex min-w-0 items-center gap-2">
    <Avatar size="sm" className="hidden sm:flex">
      <AvatarFallback className="text-xs h-6 w-6 rounded-full font-medium uppercase text-foreground/80">
        {author.name.charAt(0)}
      </AvatarFallback>
    </Avatar>
    <div className="min-w-0 text-muted-foreground">
      <Link
        href={`/profile/${author.id}`}
        onClick={() => recordAuthorProfileClick({ id, status })}
        className="block break-words text-sm underline underline-offset-4"
      >
        {author.name}
      </Link>
      {createdAt && (
        <Text size="xs" className="mt-1">
          {status === "published" ? "Published on" : "Uploaded on"}{" "}
          <time dateTime={createdAt}>{format(createdAt, "PP")}</time>
        </Text>
      )}
    </div>
  </div>
);

const PaperHeader = ({ paper }: { paper: Paper }) => {
  const { user, isAuthenticated } = useAuthContext();
  const { id, title, user: author, createdAt, status } = paper;

  return (
    <header className="flex flex-col gap-4 sm:gap-3">
      <div className="flex flex-col md:flex-row md:items-start md:justify-between gap-3">
        <Text
          as="h1"
          size="xl"
          weight="semibold"
          className="min-w-0 break-words text-left text-pretty sm:text-2xl"
        >
          {title}
        </Text>

        {isAuthenticated && user.id === author.id && (
          <Button asChild variant="outline" size="sm" className="self-start px-4">
            <Link href={`/paper/${id}/edit`}>Edit</Link>
          </Button>
        )}
      </div>

      <PaperByline id={id} user={author} createdAt={createdAt} status={status} />
      <PaperKeywords keywords={paper.keywords} />
    </header>
  );
};

const PaperKeywords = ({ keywords }: Pick<Paper, "keywords">) => {
  if (!keywords?.length) return null;

  return (
    <section className="break-words text-xs leading-5">
      <Text as="h2" size="xs" weight="medium" className="inline">
        Keywords:
      </Text>{" "}
      <ul className="inline text-muted-foreground sm:text-[13px] sm:leading-[22px]">
        {keywords.map((keyword, index) => (
          <li key={keyword.id ?? keyword.name} className="inline">
            {keyword.name}
            {index < keywords.length - 1 && ", "}
          </li>
        ))}
      </ul>
    </section>
  );
};

const AbstractText = ({ id, status, abstract }: Pick<Paper, "id" | "status" | "abstract">) => {
  const ref = useRef<HTMLDivElement>(null);
  const hasText = Boolean(abstract?.trim());

  useEffect(() => {
    const element = ref.current;
    if (!element || !hasText || status !== "published") return;

    return observeAbstract(element, progress => recordAbstractProgress({ id, status }, progress));
  }, [id, status, hasText]);

  return (
    <div ref={ref}>
      <Text as="p" size="sm" className="leading-relaxed text-foreground/90">
        {abstract}
      </Text>
    </div>
  );
};

const PaperAbstract = ({ paper }: { paper: Paper }) => (
  <section className="border-t pt-1.5">
    <div className="flex min-h-11 items-center justify-between gap-3">
      <Text as="h2" size="md" weight="semibold">
        Abstract
      </Text>
      {paper.ipfsCid && (
        <Button
          asChild
          variant="link"
          size="none"
          className="min-h-11 gap-1.5 hover:underline"
        >
          <a
            href={`/api/ipfs/${paper.ipfsCid}`}
            onClick={() => recordPaperPdfClick(paper)}
          >
            <FileTextIcon className="size-4" aria-hidden="true" />
            View PDF
          </a>
        </Button>
      )}
    </div>
    <AbstractText id={paper.id} status={paper.status} abstract={paper.abstract} />
  </section>
);

const ViewPaperContent = ({ paperId }: { paperId: string }) => {
  const { data: paper, isPending } = useGetPaper({ id: paperId });

  if (isPending) {
    return (
      <Text as="p" size="md" className="text-center text-muted-foreground">
        Loading paper...
      </Text>
    );
  }

  if (!paper) return <PageMessage title="Paper unavailable" />;

  return (
    <article className="flex flex-col gap-7">
      <PaperHeader paper={paper} />

      <PaperAbstract paper={paper} />

      <section className="flex flex-col gap-2">
        <Text as="h2" size="md" weight="semibold">
          Notes
        </Text>

        {paper.notes ? (
          <Text as="p" size={"sm"} className="leading-relaxed text-sm">
            {paper.notes}
          </Text>
        ) : (
          <Text
            as="p"
            size={"sm"}
            className="leading-relaxed text-sm text-muted-foreground"
          >
            No notes added yet.
          </Text>
        )}
      </section>

      <PaperComments id={paper.id} status={paper.status} />
    </article>
  );
};

export default ViewPaperContent;

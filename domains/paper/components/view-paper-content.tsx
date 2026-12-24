"use client";
import { Text } from "@/components/ui/text";
import { FileTextIcon } from "lucide-react";
import useGetPaper from "../hooks/use-get-paper";
import Link from "next/link";
import { format } from "date-fns";
import { Button } from "@/components/ui/button";
import { useAuthContext } from "@/lib/contexts/auth-context";
import { Avatar, AvatarFallback } from "@/components/ui/avatar";
import PaperComments from "./paper-comments";
import type { Paper } from "../types";

const PaperByline = ({
  user: author,
  status,
  createdAt,
}: Pick<Paper, "user" | "status" | "createdAt">) => (
  <div className="flex min-w-0 items-center gap-2">
    <Avatar size="sm" className="hidden sm:flex">
      <AvatarFallback className="text-xs h-6 w-6 rounded-full font-medium uppercase text-foreground/80">
        {author.name.charAt(0)}
      </AvatarFallback>
    </Avatar>
    <div className="min-w-0 text-muted-foreground">
      <Link
        href={`/profile/${author.id}`}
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

      <PaperByline user={author} createdAt={createdAt} status={status} />
      <PaperKeywords keywords={paper.keywords} />
    </header>
  );
};

const PaperKeywords = ({ keywords }: Pick<Paper, "keywords">) => {
  if (!keywords?.length) return null;

  return (
    <section className="break-words text-xs leading-5 sm:flex sm:items-baseline sm:gap-2">
      <Text as="h2" size="xs" weight="medium" className="inline sm:block">
        Keywords<span className="sm:hidden">: </span>
      </Text>
      <ul className="inline text-muted-foreground sm:flex sm:min-w-0 sm:flex-wrap sm:gap-1.5 sm:leading-4">
        {keywords.map((keyword, index) => (
          <li
            key={keyword.id ?? keyword.name}
            className="inline max-w-full sm:rounded-full sm:border sm:px-2 sm:py-0.5"
          >
            {keyword.name}
            {index < keywords.length - 1 && <span className="sm:hidden">, </span>}
          </li>
        ))}
      </ul>
    </section>
  );
};

const PaperAbstract = ({
  abstract,
  ipfsCid,
}: Pick<Paper, "abstract" | "ipfsCid">) => (
  <section className="border-t pt-1.5">
    <div className="flex min-h-11 items-center justify-between gap-3">
      <Text as="h2" size="md" weight="semibold">
        Abstract
      </Text>
      {ipfsCid && (
        <Button
          asChild
          variant="link"
          size="none"
          className="min-h-11 gap-1.5 hover:underline"
        >
          <a href={`/api/ipfs/${ipfsCid}`}>
            <FileTextIcon className="size-4" aria-hidden="true" />
            View PDF
          </a>
        </Button>
      )}
    </div>
    <Text as="p" size="sm" className="leading-relaxed text-foreground/90">
      {abstract}
    </Text>
  </section>
);

const ViewPaperContent = ({ paperId }: { paperId: string }) => {
  const { data: paper, isPending } = useGetPaper({ id: paperId });

  if (!paper) {
    return (
      <Text as="p" size="md" className="text-center text-muted-foreground">
        {isPending ? "Loading paper..." : "Paper not found"}
      </Text>
    );
  }

  return (
    <article className="flex flex-col gap-7">
      <PaperHeader paper={paper} />

      <PaperAbstract abstract={paper.abstract} ipfsCid={paper.ipfsCid} />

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

      <PaperComments paperId={paper.id} />
    </article>
  );
};

export default ViewPaperContent;

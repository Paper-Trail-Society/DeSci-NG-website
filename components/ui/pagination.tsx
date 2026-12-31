import React from "react";
import { ChevronLeftIcon, ChevronRightIcon } from "lucide-react";
import Link from "next/link";
import { Button } from "./button";
import { Text } from "./text";

type PageNavigation =
  | { getPageHref: (page: number) => string; onPageChange?: never }
  | { onPageChange: (page: number) => void; getPageHref?: never };

type PaginationProps = PageNavigation & {
  currentPage: number;
  totalPages: number;
};

function PageControl({
  page,
  navigation,
  className,
  children,
}: {
  page: number;
  navigation: PaginationProps;
  className: string;
  children: React.ReactNode;
}) {
  const { currentPage, totalPages, getPageHref, onPageChange } = navigation;
  const disabled = page < 1 || page > totalPages;
  const current = page === currentPage ? "page" : undefined;

  if (getPageHref && !disabled) {
    return (
      <Button asChild variant="outline" className={className}>
        <Link href={getPageHref(page)} prefetch={false} aria-current={current}>
          {children}
        </Link>
      </Button>
    );
  }

  return (
    <Button
      variant="outline"
      className={className}
      disabled={disabled}
      aria-current={current}
      onClick={() => onPageChange?.(page)}
    >
      {children}
    </Button>
  );
}

function getPageNumbers(currentPage: number, totalPages: number) {
  const delta = 1; // how many pages to show around current
  const pages: (number | string)[] = [];

  // Always include first page
  pages.push(1);

  // Add left ellipsis if needed
  if (currentPage - delta > 2) {
    pages.push("…");
  }

  // Pages around the current page
  for (
    let i = Math.max(2, currentPage - delta);
    i <= Math.min(totalPages - 1, currentPage + delta);
    i++
  ) {
    pages.push(i);
  }

  // Add right ellipsis if needed
  if (currentPage + delta < totalPages - 1) {
    pages.push("…");
  }

  // Always include last page
  if (totalPages > 1) {
    pages.push(totalPages);
  }

  return pages;
}

export default function Pagination(props: PaginationProps) {
  const { currentPage, totalPages } = props;
  if (totalPages <= 1) return null;

  const pages = getPageNumbers(currentPage, totalPages);

  return (
    <nav aria-label="Pagination" className="mt-6 flex flex-wrap items-center justify-center gap-2 sm:flex-nowrap sm:space-x-2">
      <PageControl
        navigation={props}
        page={currentPage - 1}
        className="flex items-center gap-1 rounded-lg border px-3 py-1 text-sm font-medium
                   disabled:opacity-50 disabled:cursor-not-allowed hover:bg-gray-100"
      >
        <ChevronLeftIcon className="h-4 w-4" />
        Prev
      </PageControl>

      <div className="flex max-w-full items-center gap-1 overflow-x-auto scrollbar-hide">
        {pages.map((page, idx) =>
          typeof page === "string" ? (
            <span key={idx} className="px-3 py-1 text-gray-500">
              …
            </span>
          ) : (
            <PageControl
              navigation={props}
              key={idx}
              page={page}
              className={`px-3 py-1 rounded-lg border text-sm font-medium
                ${
                  currentPage === page
                    ? "bg-[#B52221] text-white border-[#F3E7E780]"
                    : "hover:bg-gray-100"
                }`}
            >
              {page}
            </PageControl>
          )
        )}
      </div>

      <PageControl
        navigation={props}
        page={currentPage + 1}
        className="flex items-center gap-1 rounded-lg border px-3 py-1 text-sm font-medium
                   disabled:opacity-50 disabled:cursor-not-allowed hover:bg-gray-100"
      >
        <Text className="sr-only">Next</Text>
        <ChevronRightIcon className="h-4 w-4" />
      </PageControl>
    </nav>
  );
}

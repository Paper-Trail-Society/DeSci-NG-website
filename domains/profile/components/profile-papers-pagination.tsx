"use client";

import Pagination from "@/components/ui/pagination";
import { pageHref } from "@/lib/utils/page-href";
import { usePathname, useSearchParams } from "next/navigation";

interface ProfilePapersPaginationProps {
  currentPage: number;
  totalPages: number;
}

const ProfilePapersPagination = ({
  currentPage,
  totalPages,
}: ProfilePapersPaginationProps) => {
  const pathname = usePathname();
  const searchParams = useSearchParams();

  return (
    <Pagination
      currentPage={currentPage}
      totalPages={totalPages}
      getPageHref={(page) => pageHref(pathname, searchParams, page)}
    />
  );
};

export default ProfilePapersPagination;

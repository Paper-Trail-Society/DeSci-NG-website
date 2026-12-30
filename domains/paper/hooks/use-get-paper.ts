import { $http } from "@/lib/http";
import { useQuery } from "@tanstack/react-query";
import { isAxiosError } from "axios";
import { notFound } from "next/navigation";
import { Paper } from "../types";
import { paperKeys } from "@/lib/react-query/query-keys";

const isMissingPaper = (error: unknown) =>
  isAxiosError(error) && error.response?.status === 404;

const useGetPaper = ({ id }: { id: string }) => {
  const query = useQuery({
    queryKey: paperKeys.detail(id),
    queryFn: async () => {
      const res = await $http.get<Paper>(`/papers/${id}`);
      return res.data;
    },
    staleTime: 60 * 1000,
    retry: (count, error) => !isMissingPaper(error) && count < 3,
  });

  if (!query.data && isMissingPaper(query.error)) notFound();
  return query;
};

export default useGetPaper;

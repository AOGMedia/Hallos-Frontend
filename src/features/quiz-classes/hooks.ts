"use client";

import { useQuery } from "@tanstack/react-query";
import { quizApi, quizKeys } from "./api";

/**
 * Whether the signed-in person can host quiz classes (the feature is on, or
 * they are staff). Fails quietly: any error just means "no", so menus that use
 * it never break.
 */
export function useCanHostQuizClasses(): boolean {
  const { data } = useQuery({
    queryKey: quizKeys.config(),
    queryFn: quizApi.config,
    staleTime: 5 * 60_000,
    retry: false,
    refetchOnWindowFocus: false,
  });
  return Boolean(data?.canHost);
}

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { apiRequest } from "@/lib/api-client";
import type { SharedSecretItem } from "../types";

export const SECRETS_QUERY_KEY = ["secrets"] as const;

export const useSecrets = (enabled: boolean) => {
  const queryClient = useQueryClient();

  const secretsQuery = useQuery({
    queryKey: SECRETS_QUERY_KEY,
    enabled,
    queryFn: async () => {
      const res = await apiRequest<{ secrets: SharedSecretItem[] }>("/v1/secrets");

      return res.secrets;
    },
  });

  const refresh = async () => {
    await queryClient.invalidateQueries({ queryKey: SECRETS_QUERY_KEY });
  };

  const setSecret = useMutation({
    mutationFn: (input: { name: string; value: string }) =>
      apiRequest(`/v1/secrets/${encodeURIComponent(input.name)}`, {
        method: "PUT",
        body: { value: input.value },
      }),
    onSuccess: refresh,
  });

  const deleteSecret = useMutation({
    mutationFn: (name: string) =>
      apiRequest(`/v1/secrets/${encodeURIComponent(name)}`, { method: "DELETE" }),
    onSuccess: refresh,
  });

  return {
    secrets: secretsQuery.data ?? [],
    isLoading: secretsQuery.isPending && enabled,
    isReady: secretsQuery.isSuccess,
    error: secretsQuery.error,
    setSecret,
    deleteSecret,
  };
};

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { apiRequest } from "@/lib/api-client";
import type {
  CreateEndpointInput,
  EndpointItem,
  EndpointToolBinding,
  UpdateEndpointInput,
} from "../types";

export const ENDPOINTS_QUERY_KEY = ["endpoints"] as const;

const BULK_CONCURRENCY = 6;

export const useEndpoints = (selectedEndpointId: string | null) => {
  const queryClient = useQueryClient();

  const endpointsQuery = useQuery({
    queryKey: ENDPOINTS_QUERY_KEY,
    queryFn: async () => {
      const res = await apiRequest<{ endpoints: EndpointItem[] }>("/v1/endpoints");

      return res.endpoints;
    },
  });

  const bindingsQuery = useQuery({
    queryKey: ["endpoint-tools", selectedEndpointId],
    enabled: selectedEndpointId !== null,
    queryFn: async () => {
      const res = await apiRequest<{ tools: EndpointToolBinding[] }>(
        `/v1/endpoints/${selectedEndpointId}/tools`,
      );

      return res.tools;
    },
  });

  const createEndpoint = useMutation({
    mutationFn: (input: CreateEndpointInput) =>
      apiRequest<{ endpoint: EndpointItem }>("/v1/endpoints", { method: "POST", body: input }),
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: ENDPOINTS_QUERY_KEY });
    },
  });

  const updateEndpoint = useMutation({
    mutationFn: ({ id, ...body }: UpdateEndpointInput) =>
      apiRequest<{ endpoint: EndpointItem }>(`/v1/endpoints/${id}`, {
        method: "PATCH",
        body,
      }),
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: ENDPOINTS_QUERY_KEY });
    },
  });

  const deleteEndpoint = useMutation({
    mutationFn: (id: string) => apiRequest(`/v1/endpoints/${id}`, { method: "DELETE" }),
    onSuccess: async () => {
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ENDPOINTS_QUERY_KEY }),
        queryClient.invalidateQueries({ queryKey: ["api-keys"] }),
      ]);
    },
  });

  const attachTool = useMutation({
    mutationFn: (input: { endpointId: string; toolId: string }) =>
      apiRequest(`/v1/endpoints/${input.endpointId}/tools/${input.toolId}`, {
        method: "PUT",
        body: { enabled: true },
      }),
    onSuccess: async (_data, vars) => {
      await queryClient.invalidateQueries({ queryKey: ["endpoint-tools", vars.endpointId] });
    },
  });

  const detachTool = useMutation({
    mutationFn: (input: { endpointId: string; toolId: string }) =>
      apiRequest(`/v1/endpoints/${input.endpointId}/tools/${input.toolId}`, {
        method: "DELETE",
      }),
    onSuccess: async (_data, vars) => {
      await queryClient.invalidateQueries({ queryKey: ["endpoint-tools", vars.endpointId] });
    },
  });

  const setToolsAttached = useMutation({
    mutationFn: async (input: { endpointId: string; toolIds: string[]; attach: boolean }) => {
      const queue = [...input.toolIds];
      let failed = 0;

      const worker = async () => {
        for (let toolId = queue.shift(); toolId !== undefined; toolId = queue.shift()) {
          try {
            await apiRequest(
              `/v1/endpoints/${input.endpointId}/tools/${toolId}`,
              input.attach ? { method: "PUT", body: { enabled: true } } : { method: "DELETE" },
            );
          } catch {
            failed += 1;
          }
        }
      };

      await Promise.all(Array.from({ length: Math.min(BULK_CONCURRENCY, queue.length) }, worker));

      if (failed > 0) {
        throw new Error(
          `${failed} of ${input.toolIds.length} tools could not be ${input.attach ? "attached" : "detached"}.`,
        );
      }

      return { changed: input.toolIds.length };
    },
    onSettled: async (_data, _error, vars) => {
      await queryClient.invalidateQueries({ queryKey: ["endpoint-tools", vars.endpointId] });
    },
  });

  return {
    endpoints: endpointsQuery.data ?? [],
    isLoading: endpointsQuery.isPending,
    error: endpointsQuery.error,
    bindings: bindingsQuery.data ?? [],
    isLoadingBindings: bindingsQuery.isPending,
    bindingsError: bindingsQuery.error,
    createEndpoint,
    updateEndpoint,
    deleteEndpoint,
    attachTool,
    detachTool,
    setToolsAttached,
  };
};

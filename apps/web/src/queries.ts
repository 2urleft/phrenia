import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { z } from "zod";
import { ConfigDto, MeDto, ProjectDto, type CreateProject, type UpdateProject } from "@phrenia/shared";
import { ApiError, api } from "./api";

export const useConfig = () => useQuery({ queryKey: ["config"], queryFn: () => api("/api/v1/config", ConfigDto), staleTime: Infinity });

export const useMe = () =>
  useQuery({
    queryKey: ["me"],
    retry: false,
    queryFn: async () => {
      try { return await api("/api/v1/me", MeDto); }
      catch (e) { if (e instanceof ApiError && e.status === 401) return null; throw e; }
    },
  });

export const useProjects = (enabled: boolean) =>
  useQuery({ queryKey: ["projects"], enabled, queryFn: () => api("/api/v1/projects", z.array(ProjectDto)) });

export function useCreateProject() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (input: CreateProject) => api("/api/v1/projects", ProjectDto, { method: "POST", json: input }),
    onSuccess: () => qc.invalidateQueries({ queryKey: ["projects"] }),
  });
}

export function useUpdateProject(id: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (v: { patch: UpdateProject; version: number }) => api(`/api/v1/projects/${id}`, ProjectDto, { method: "PATCH", json: v.patch, ifMatch: v.version }),
    onSettled: () => qc.invalidateQueries({ queryKey: ["projects"] }),
  });
}

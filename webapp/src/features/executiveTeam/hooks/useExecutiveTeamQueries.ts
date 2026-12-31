import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { memberKeys } from "@/features/members/hooks/useMemberQueries";
import {
  changeExecutiveTeamRole,
  fetchExecutiveTeam,
  removeExecutiveTeamMember,
  type ExecutiveTeamRole,
} from "../api/executiveTeamApi";

export const executiveTeamKeys = {
  all: ["executive-team"] as const,
  bySemester: (semesterId: string) => [...executiveTeamKeys.all, semesterId] as const,
};

export function useExecutiveTeam(semesterId: string | undefined, enabled: boolean) {
  return useQuery({
    queryKey: executiveTeamKeys.bySemester(semesterId ?? ""),
    queryFn: () => fetchExecutiveTeam(semesterId!),
    enabled: Boolean(semesterId && enabled),
    retry: false,
  });
}

export function useChangeExecutiveTeamRole() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ semesterId, username, role }: { semesterId: string; username: string; role: ExecutiveTeamRole }) =>
      changeExecutiveTeamRole(semesterId, username, { role }),
    onSuccess: (_data, { semesterId }) => {
      queryClient.invalidateQueries({ queryKey: executiveTeamKeys.bySemester(semesterId) });
    },
  });
}

export function useRemoveExecutiveTeamMember() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ semesterId, username }: { semesterId: string; username: string }) =>
      removeExecutiveTeamMember(semesterId, username),
    onSuccess: (_data, { semesterId }) => {
      queryClient.invalidateQueries({ queryKey: executiveTeamKeys.bySemester(semesterId) });
      queryClient.invalidateQueries({ queryKey: memberKeys.bySemester(semesterId) });
    },
  });
}

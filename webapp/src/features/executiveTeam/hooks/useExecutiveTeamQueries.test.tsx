/** @jest-environment jsdom */
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { renderHook, waitFor } from "@testing-library/react";
import { createElement, type ReactNode } from "react";
import { memberKeys } from "@/features/members/hooks/useMemberQueries";
import { changeExecutiveTeamRole, removeExecutiveTeamMember } from "../api/executiveTeamApi";
import { executiveTeamKeys, useChangeExecutiveTeamRole, useRemoveExecutiveTeamMember } from "./useExecutiveTeamQueries";

jest.mock("../api/executiveTeamApi", () => ({
  changeExecutiveTeamRole: jest.fn().mockResolvedValue(undefined),
  fetchExecutiveTeam: jest.fn(),
  removeExecutiveTeamMember: jest.fn().mockResolvedValue(undefined),
}));
jest.mock("@/features/members/hooks/useMemberQueries", () => ({
  memberKeys: {
    bySemester: (semesterId: string) => ["members", semesterId],
  },
}));

describe("executive team action cache updates", () => {
  let queryClient: QueryClient;
  const semesterId = "selected-semester";

  const wrapper = ({ children }: { children: ReactNode }) =>
    createElement(QueryClientProvider, { client: queryClient }, children);

  beforeEach(() => {
    jest.clearAllMocks();
    queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    queryClient.setQueryData(executiveTeamKeys.bySemester(semesterId), { members: [] });
    queryClient.setQueryData(executiveTeamKeys.bySemester("other-semester"), { members: [] });
    queryClient.setQueryData(memberKeys.bySemester(semesterId), { data: [], total: 0 });
    queryClient.setQueryData(memberKeys.bySemester("other-semester"), { data: [], total: 0 });
  });

  it("changes role and invalidates only the selected roster", async () => {
    const { result } = renderHook(() => useChangeExecutiveTeamRole(), { wrapper });
    await result.current.mutateAsync({ semesterId, username: "ExactUser", role: "tournament_director" });
    expect(changeExecutiveTeamRole).toHaveBeenCalledWith(semesterId, "ExactUser", { role: "tournament_director" });
    await waitFor(() =>
      expect(queryClient.getQueryState(executiveTeamKeys.bySemester(semesterId))?.isInvalidated).toBe(true),
    );
    expect(queryClient.getQueryState(executiveTeamKeys.bySemester("other-semester"))?.isInvalidated).toBe(false);
    expect(queryClient.getQueryState(memberKeys.bySemester(semesterId))?.isInvalidated).toBe(false);
  });

  it("removes the selected-semester member and invalidates only its roster and Members keys", async () => {
    const { result } = renderHook(() => useRemoveExecutiveTeamMember(), { wrapper });
    await result.current.mutateAsync({ semesterId, username: "ExactUser" });
    expect(removeExecutiveTeamMember).toHaveBeenCalledWith(semesterId, "ExactUser");
    await waitFor(() => {
      expect(queryClient.getQueryState(executiveTeamKeys.bySemester(semesterId))?.isInvalidated).toBe(true);
      expect(queryClient.getQueryState(memberKeys.bySemester(semesterId))?.isInvalidated).toBe(true);
    });
    expect(queryClient.getQueryState(executiveTeamKeys.bySemester("other-semester"))?.isInvalidated).toBe(false);
    expect(queryClient.getQueryState(memberKeys.bySemester("other-semester"))?.isInvalidated).toBe(false);
  });
});

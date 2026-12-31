import { apiClient } from "@/lib/apiClient";
import { changeExecutiveTeamRole, removeExecutiveTeamMember } from "./executiveTeamApi";

jest.mock("@/lib/apiClient", () => ({ apiClient: jest.fn() }));

describe("executive team action API", () => {
  beforeEach(() => jest.clearAllMocks());

  it("patches the selected semester role using an encoded exact username", async () => {
    await changeExecutiveTeamRole("semester-1", "person/name", { role: "tournament_director" });
    expect(apiClient).toHaveBeenCalledWith("v2/semesters/semester-1/executive-team/person%2Fname", {
      method: "PATCH",
      body: { role: "tournament_director" },
    });
  });

  it("deletes executive membership for the selected semester and encoded username", async () => {
    await removeExecutiveTeamMember("semester-2", "exact username");
    expect(apiClient).toHaveBeenCalledWith("v2/semesters/semester-2/executive-team/exact%20username", {
      method: "DELETE",
    });
  });
});

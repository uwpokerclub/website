import { SEMESTER } from "../seed";

const firstSemester = {
  id: SEMESTER.id,
  name: "Spring 2026",
  meta: "",
  startDate: "2026-01-01T00:00:00Z",
  endDate: "2099-12-31T00:00:00Z",
  startingBudget: 100,
  currentBudget: 100,
  membershipFee: 10,
  membershipDiscountFee: 7,
  rebuyFee: 2,
  freeTrialLimit: 4,
};
const secondSemester = {
  ...firstSemester,
  id: "df4c1c55-738e-4caf-9f54-81e439290e15",
  name: "Spring 2025",
};

const rosterMembers = [
  {
    memberId: 701,
    firstName: "Active",
    lastName: "Member",
    questId: "activemember",
    username: "activemember",
    role: "executive",
    accountStatus: "active",
    activationOutstanding: false,
    hasLogin: true,
    hasExecutiveMembership: true,
  },
  {
    memberId: 702,
    firstName: "Pending",
    lastName: "Member",
    questId: "pendingmember",
    username: "pendingmember",
    role: "tournament_director",
    accountStatus: "pending_activation",
    activationOutstanding: true,
    hasLogin: true,
    hasExecutiveMembership: true,
  },
  {
    memberId: 703,
    firstName: "Disabled",
    lastName: "Member",
    questId: "disabledmember",
    username: "disabledmember",
    role: "executive",
    accountStatus: "disabled",
    activationOutstanding: false,
    hasLogin: true,
    hasExecutiveMembership: true,
  },
  {
    memberId: 704,
    firstName: "No",
    lastName: "Login",
    questId: "nologin",
    username: null,
    role: null,
    accountStatus: null,
    activationOutstanding: false,
    hasLogin: false,
    hasExecutiveMembership: true,
  },
  {
    memberId: 705,
    firstName: "Protected",
    lastName: "Officer",
    questId: "protectedofficer",
    username: "protectedofficer",
    role: "president",
    accountStatus: "pending_activation",
    activationOutstanding: true,
    hasLogin: true,
    hasExecutiveMembership: true,
  },
];

describe("Executive team roster", () => {
  beforeEach(() => {
    Cypress.session.clearAllSavedSessions();
    cy.resetDatabase();
    cy.login("test_president", "password");
  });

  it("lists an executive member added through the API and generates a replacement activation link", () => {
    const newMember = {
      id: 97000417,
      firstName: "Roster",
      lastName: "Member",
      email: "roster.member@example.com",
      faculty: "Math",
      questId: "roster417",
    };

    cy.request({ method: "POST", url: "/api/v2/members", body: newMember, log: false })
      .its("status")
      .should("eq", 201);
    cy.request({
      method: "POST",
      url: `/api/v2/semesters/${SEMESTER.id}/executive-team`,
      body: { questId: newMember.questId, role: "executive" },
      log: false,
    }).its("status").should("eq", 201);

    cy.intercept("GET", "/api/v2/semesters", {
      log: false,
      body: { data: [firstSemester], total: 1 },
    }).as("rosterSemesters");
    cy.intercept("GET", `/api/v2/semesters/${SEMESTER.id}/executive-team`).as("executiveRoster");
    cy.visit("/admin/executive");
    cy.wait("@rosterSemesters");
    cy.wait("@executiveRoster");
    cy.getByData(`executive-team-row-${newMember.id}`).should("contain", "Roster Member").and("contain", "Pending activation");
    cy.getByData(`executive-team-generate-link-${newMember.id}`).click();
    cy.getByData(`executive-team-activation-link-${newMember.id}`)
      .invoke({ log: false }, "val")
      .should((value) => expect(value).to.match(new RegExp(`^${Cypress.config().baseUrl}/activate#token=`)));
  });

  it("adds a new executive, copies the activation link, activates the account, and shows the active roster", () => {
    const semester = { ...firstSemester, endDate: "2099-12-31T00:00:00Z" };
    cy.intercept("GET", "/api/v2/semesters", { log: false, body: { data: [semester], total: 1 } }).as("addFlowSemester");
    cy.intercept("GET", `/api/v2/semesters/${SEMESTER.id}/executive-team`).as("addFlowRoster");

    const activationClipboardWrite = cy.stub().as("activationClipboardWrite");
    cy.visit("/admin/executive", {
      onBeforeLoad(window) {
        Object.defineProperty(window.navigator, "clipboard", {
          configurable: true,
          value: { writeText: activationClipboardWrite },
        });
      },
    });
    cy.wait("@addFlowSemester");
    cy.wait("@addFlowRoster");
    cy.getByData("executive-team-add-member").click();
    cy.getByData("executive-add-create-mode").click();
    cy.getByData("input-studentId").type("99000418");
    cy.getByData("input-questId").type(" Issue418Flow ");
    cy.getByData("input-firstName").type("Issue");
    cy.getByData("input-lastName").type("Flow");
    cy.getByData("input-email").type("issue418.flow@example.com");
    cy.getByData("select-faculty").select("Math");
    cy.getByData("executive-add-role").select("executive");
    cy.getByData("executive-add-review").click();
    cy.getByData("executive-add-confirmation").should("contain", "Issue Flow").and("contain", "issue418flow").and("contain", semester.name);
    cy.getByData("executive-add-confirm").click();

    cy.getByData("executive-add-activation-link").invoke({ log: false }, "val").should((value) => {
      expect(String(value)).to.match(new RegExp(`^${Cypress.config().baseUrl}/activate#token=`));
    });
    cy.getByData("executive-add-copy-link").click();
    cy.get("@activationClipboardWrite").should("have.been.calledOnce");
    cy.getByData("executive-add-activation-link").invoke({ log: false }, "val").then((link) => {
      cy.visit(String(link), { log: false });
    });

    cy.getByData("activation-heading").should("contain", "Set your password");
    cy.getByData("activation-password").type("correct horse");
    cy.getByData("activation-confirm-password").type("correct horse");
    cy.getByData("activation-submit").click();
    cy.location("pathname").should("eq", "/admin/dashboard");
    cy.login("test_president", "password");
    cy.visit("/admin/executive");
    cy.getByData("executive-team-roster").should("contain", "Issue Flow").and("contain", "Active");
  });

  it("changes roster with the global semester selector and never keeps the previous rows", () => {
    cy.intercept("GET", "/api/v2/semesters", {
      log: false,
      body: { data: [firstSemester, secondSemester], total: 2 },
    }).as("rosterSemesters");
    cy.intercept("GET", `/api/v2/semesters/${firstSemester.id}/executive-team`, {
      log: false,
      body: { members: [rosterMembers[0]] },
    }).as("firstRoster");
    cy.intercept("GET", `/api/v2/semesters/${secondSemester.id}/executive-team`, {
      log: false,
      body: { members: [{ ...rosterMembers[0], memberId: 801, firstName: "Second", lastName: "Semester" }] },
    }).as("secondRoster");

    cy.visit("/admin/executive");
    cy.wait("@rosterSemesters");
    cy.wait("@firstRoster");
    cy.getByData("executive-team-roster").should("contain", "Active Member");

    cy.getByData("semester-dropdown").click();
    cy.getByData(`semester-option-${secondSemester.id}`).click();
    cy.wait("@secondRoster");
    cy.getByData("executive-team-row-801").should("contain", "Second Semester");
    cy.getByData("executive-team-row-701").should("not.exist");
  });

  it("shows every returned account state and keeps protected or missing-account rows action-free", () => {
    cy.intercept("GET", "/api/v2/semesters", {
      log: false,
      body: { data: [firstSemester], total: 1 },
    }).as("rosterSemesters");
    cy.intercept("GET", `/api/v2/semesters/${firstSemester.id}/executive-team`, {
      log: false,
      body: { members: rosterMembers },
    }).as("executiveRoster");

    cy.visit("/admin/executive");
    cy.wait("@rosterSemesters");
    cy.wait("@executiveRoster");
    cy.getByData("executive-team-row-701").should("contain", "Active");
    cy.getByData("executive-team-row-702").should("contain", "Pending activation");
    cy.getByData("executive-team-row-703").should("contain", "Disabled");
    cy.getByData("executive-team-row-704").should("contain", "No account").and("contain", "Not assigned (no account)");
    cy.getByData("executive-team-row-705").should("contain", "Managed through officer transition.");
    cy.getByData("executive-team-generate-link-702").should("exist");
    cy.getByData("executive-team-generate-link-705").should("not.exist");
    cy.getByData("executive-team-generate-link-704").should("not.exist");
    cy.getByData("executive-team-role-select-703").should("exist");
    cy.getByData("executive-team-remove-703").should("exist");
    cy.getByData("executive-team-role-select-702").should("exist");
    cy.getByData("executive-team-remove-702").should("exist");
    cy.getByData("executive-team-role-select-705").should("not.exist");
    cy.getByData("executive-team-remove-705").should("not.exist");
    cy.getByData("executive-team-role-select-704").should("not.exist");
    cy.getByData("executive-team-remove-704").should("not.exist");
  });

  it("removes a real member, revokes a previously valid session, and clears executive membership", () => {
    let targetCookie = "";
    cy.request({
      method: "POST",
      url: `/api/v2/semesters/${SEMESTER.id}/executive-team`,
      body: { questId: "hdrust0", role: "executive" },
      log: false,
    }).its("status").should("eq", 201);

    cy.request({ method: "POST", url: "/api/v2/session", body: { username: "hdrust0", password: "password" }, log: false })
      .then((response) => {
        const setCookie = response.headers["set-cookie"];
        const cookie = Array.isArray(setCookie) ? setCookie[0] : setCookie;
        expect(cookie).to.be.a("string");
        targetCookie = String(cookie).split(";")[0];
        cy.request({ url: "/api/v2/session", headers: { Cookie: targetCookie }, log: false })
          .its("body.username")
          .should("eq", "hdrust0");
      });

    cy.login("test_president", "password");
    cy.intercept("GET", "/api/v2/semesters", { log: false, body: { data: [firstSemester], total: 1 } }).as("actionSemesters");
    cy.intercept("GET", `/api/v2/semesters/${SEMESTER.id}/executive-team`).as("actionRoster");
    cy.intercept("DELETE", `/api/v2/semesters/${SEMESTER.id}/executive-team/hdrust0`).as("removeExecutive");
    cy.visit("/admin/executive");
    cy.wait("@actionSemesters");
    cy.wait("@actionRoster");
    cy.getByData("executive-team-row-62958169").should("contain", "Heinrik Drust");

    cy.getByData("executive-team-remove-62958169").click();
    cy.getByData("executive-team-remove-confirmation")
      .should("contain", "Heinrik Drust")
      .and("contain", firstSemester.name)
      .and("contain", "disabled")
      .and("contain", "Unpaid")
      .and("contain", "free-trial limits");
    cy.getByData("executive-team-action-confirm").click();
    cy.wait("@removeExecutive").its("response.statusCode").should("eq", 204);
    cy.getByData("executive-team-row-62958169").should("not.exist");

    cy.clearCookies();
    cy.request({
      url: "/api/v2/session",
      headers: { Cookie: targetCookie },
      failOnStatusCode: false,
      log: false,
    }).its("status").should("eq", 401);

    cy.login("test_president", "password");
    cy.visit("/admin/members");
    cy.getByData("member-status-5d312426-ad56-4231-bb12-241acbfb91e2").should("contain", "Unpaid");
  });

  it("keeps the generated link available for manual copy after clipboard failure", () => {
    cy.intercept("GET", "/api/v2/semesters", {
      log: false,
      body: { data: [firstSemester], total: 1 },
    }).as("rosterSemesters");
    cy.intercept("GET", `/api/v2/semesters/${firstSemester.id}/executive-team`, {
      log: false,
      body: { members: [rosterMembers[1]] },
    }).as("executiveRoster");
    cy.intercept("POST", `/api/v2/semesters/${firstSemester.id}/executive-team/pendingmember/activation-link`, {
      log: false,
      statusCode: 201,
      body: { activationToken: "test-replacement-token" },
    }).as("replaceActivationLink");

    cy.visit("/admin/executive", {
      onBeforeLoad(window) {
        Object.defineProperty(window.navigator, "clipboard", {
          configurable: true,
          value: { writeText: () => Promise.reject(new Error("clipboard denied")) },
        });
      },
    });
    cy.wait("@rosterSemesters");
    cy.wait("@executiveRoster");
    cy.getByData("executive-team-generate-link-702").click();
    cy.wait("@replaceActivationLink");
    cy.getByData("executive-team-activation-link-702").should(
      "have.value",
      `${Cypress.config().baseUrl}/activate#token=test-replacement-token`,
    );
    cy.getByData("executive-team-row-702").contains("Copy link").click();
    cy.getByData("executive-team-row-702").find('[role="alert"]').should("contain", "Select and copy the link manually");
    cy.getByData("executive-team-activation-link-702").should(
      "have.value",
      `${Cypress.config().baseUrl}/activate#token=test-replacement-token`,
    );
    cy.get("@replaceActivationLink.all").should("have.length", 1);
  });

  it("does not offer activation actions for past or malformed semesters", () => {
    const pastSemester = { ...firstSemester, startDate: "2019-01-01T00:00:00Z", endDate: "2020-04-30T00:00:00Z" };
    const malformedSemester = { ...firstSemester, endDate: "not-a-date" };
    cy.intercept("GET", "/api/v2/semesters", { log: false, body: { data: [pastSemester], total: 1 } }).as("pastSemesters");
    cy.intercept("GET", `/api/v2/semesters/${firstSemester.id}/executive-team`, {
      log: false,
      body: { members: [rosterMembers[1]] },
    }).as("executiveRoster");

    cy.visit("/admin/executive");
    cy.wait("@pastSemesters");
    cy.wait("@executiveRoster");
    cy.getByData("executive-team-roster").should("contain", "Past semester");
    cy.getByData("executive-team-generate-link-702").should("not.exist");

    cy.intercept("GET", "/api/v2/semesters", { log: false, body: { data: [malformedSemester], total: 1 } }).as("malformedSemesters");
    cy.reload();
    cy.wait("@malformedSemesters");
    cy.wait("@executiveRoster");
    cy.getByData("executive-team-roster").should("contain", "dates are unavailable or invalid");
    cy.getByData("executive-team-generate-link-702").should("not.exist");
  });
});

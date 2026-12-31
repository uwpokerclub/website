/** @jest-environment jsdom */
import type { ButtonHTMLAttributes, ReactNode, SelectHTMLAttributes } from "react";
import { act, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import "@testing-library/jest-dom";
import { ExecutiveTeamRoster } from "./ExecutiveTeamRoster";

jest.mock("@/hooks", () => ({
  useAuth: jest.fn(),
  useCurrentSemester: jest.fn(),
}));
jest.mock("@/features/semesters/hooks/useSemesterQueries", () => ({ useSemesters: jest.fn() }));
jest.mock("../api/executiveTeamApi", () => ({ createExecutiveTeamActivationLink: jest.fn() }));
jest.mock("../hooks/useExecutiveTeamQueries", () => ({
  useExecutiveTeam: jest.fn(),
  useChangeExecutiveTeamRole: jest.fn(),
  useRemoveExecutiveTeamMember: jest.fn(),
}));
jest.mock("@/lib/apiClient", () => ({
  apiClient: jest.fn(),
  ApiError: class ApiError extends Error {
    constructor(
      public status: number,
      _type: string,
      message: string,
    ) {
      super(message);
    }
  },
}));
jest.mock("@/components", () => ({
  QueryErrorState: ({
    title,
    message,
    onRetry,
    "data-qa": dataQa,
    retryDataQa,
  }: {
    title: string;
    message: string;
    onRetry: () => void;
    "data-qa"?: string;
    retryDataQa?: string;
  }) => (
    <div data-qa={dataQa}>
      <h3>{title}</h3>
      <p>{message}</p>
      <button data-qa={retryDataQa} onClick={onRetry}>
        Retry
      </button>
    </div>
  ),
}));
jest.mock("@uwpokerclub/components", () => ({
  Table: jest.requireActual("@uwpokerclub/components").Table,
  Button: ({
    children,
    onClick,
    disabled,
    loading,
    iconBefore,
    title,
    "aria-label": ariaLabel,
    "data-qa": dataQa,
  }: ButtonHTMLAttributes<HTMLButtonElement> & {
    "data-qa"?: string;
    iconBefore?: ReactNode;
    loading?: boolean;
  }) => (
    <button
      onClick={onClick}
      disabled={disabled || loading}
      aria-busy={loading || undefined}
      title={title}
      aria-label={ariaLabel}
      data-qa={dataQa}
    >
      {iconBefore}
      {children}
    </button>
  ),
  Modal: ({
    children,
    title,
    footer,
    "data-qa": dataQa,
  }: {
    children: ReactNode;
    title: string;
    footer: ReactNode;
    "data-qa"?: string;
  }) => (
    <section aria-label={title} data-qa={dataQa}>
      {children}
      {footer}
    </section>
  ),
  Select: ({
    options,
    fullWidth,
    ...props
  }: SelectHTMLAttributes<HTMLSelectElement> & {
    options: Array<{ value: string; label: string }>;
    fullWidth?: boolean;
  }) => (
    <select {...props} data-full-width={fullWidth}>
      {options.map((option) => (
        <option key={option.value} value={option.value}>
          {option.label}
        </option>
      ))}
    </select>
  ),
  useToast: () => ({ showToast: jest.fn() }),
}));

import { useAuth, useCurrentSemester } from "@/hooks";
import { ApiError } from "@/lib/apiClient";
import { useSemesters } from "@/features/semesters/hooks/useSemesterQueries";
import { createExecutiveTeamActivationLink } from "../api/executiveTeamApi";
import {
  useChangeExecutiveTeamRole,
  useExecutiveTeam,
  useRemoveExecutiveTeamMember,
} from "../hooks/useExecutiveTeamQueries";
import type { ExecutiveTeamMember } from "../types";

const semester = {
  id: "semester-1",
  name: "Fall 2026",
  startDate: "2026-09-01T00:00:00Z",
  endDate: "2099-12-31T00:00:00Z",
  meta: "",
  startingBudget: 0,
  currentBudget: 0,
  membershipFee: 0,
  membershipDiscountFee: 0,
  rebuyFee: 0,
  freeTrialLimit: 0,
};

function member(overrides: Partial<ExecutiveTeamMember> = {}): ExecutiveTeamMember {
  return {
    memberId: 1,
    firstName: "Ada",
    lastName: "Lovelace",
    questId: "adalovelace",
    username: "adalovelace",
    role: "executive",
    accountStatus: "active",
    activationOutstanding: false,
    hasLogin: true,
    hasExecutiveMembership: true,
    ...overrides,
  };
}

function queryResult(overrides: Partial<ReturnType<typeof useExecutiveTeam>> = {}) {
  return {
    data: { members: [] },
    isPending: false,
    isError: false,
    error: null,
    refetch: jest.fn(),
    ...overrides,
  } as ReturnType<typeof useExecutiveTeam>;
}

function setup(
  overrides: {
    semesterValue?: typeof semester | null;
    canView?: boolean;
    query?: Partial<ReturnType<typeof useExecutiveTeam>>;
    semesterLoading?: boolean;
    semestersError?: boolean;
  } = {},
) {
  (useAuth as jest.Mock).mockReturnValue({ hasPermission: () => overrides.canView ?? true });
  (useCurrentSemester as jest.Mock).mockReturnValue({
    currentSemester: overrides.semesterValue === undefined ? semester : overrides.semesterValue,
    loading: overrides.semesterLoading ?? false,
  });
  (useSemesters as jest.Mock).mockReturnValue({
    isLoading: false,
    isError: overrides.semestersError ?? false,
    refetch: jest.fn(),
  });
  (useExecutiveTeam as jest.Mock).mockReturnValue(queryResult(overrides.query));
  (useChangeExecutiveTeamRole as jest.Mock).mockReturnValue({
    mutateAsync: jest.fn().mockResolvedValue(undefined),
    isPending: false,
  });
  (useRemoveExecutiveTeamMember as jest.Mock).mockReturnValue({
    mutateAsync: jest.fn().mockResolvedValue(undefined),
    isPending: false,
  });
}

describe("ExecutiveTeamRoster", () => {
  beforeEach(() => {
    jest.clearAllMocks();
    setup();
  });

  it("renders account states, missing login, and protected-role guidance clearly", () => {
    (useExecutiveTeam as jest.Mock).mockReturnValue(
      queryResult({
        data: {
          members: [
            member({ memberId: 1, accountStatus: "active" }),
            member({
              memberId: 2,
              firstName: "Grace",
              lastName: "Hopper",
              role: "tournament_director",
              accountStatus: "pending_activation",
              activationOutstanding: true,
            }),
            member({
              memberId: 3,
              firstName: "Katherine",
              lastName: "Johnson",
              role: "president",
              accountStatus: "pending_activation",
              activationOutstanding: true,
            }),
            member({
              memberId: 4,
              firstName: "No",
              lastName: "Login",
              questId: "nologin",
              username: null,
              role: null,
              accountStatus: null,
              hasLogin: false,
            }),
            member({ memberId: 5, firstName: "Disabled", lastName: "Account", accountStatus: "disabled" }),
          ],
        },
      }),
    );

    const { container } = render(<ExecutiveTeamRoster />);

    expect(screen.getByText("Active")).toBeInTheDocument();
    expect(screen.getAllByText("Pending activation")).toHaveLength(2);
    expect(screen.getByText("Disabled")).toBeInTheDocument();
    expect(screen.getByText("No account")).toBeInTheDocument();
    expect(screen.getByText("Not assigned (no account)")).toBeInTheDocument();
    expect(screen.getByText("Managed through officer transition.")).toBeInTheDocument();
    expect(screen.getByText("No Login")).toBeInTheDocument();
    expect(screen.getByText("nologin")).toBeInTheDocument();
    expect(screen.getByText("No account").closest("tr")).toHaveTextContent("No Login");
    expect(screen.getByRole("button", { name: "Generate replacement link for Grace Hopper" })).toBeInTheDocument();
    const generateLink = screen.getByRole("button", { name: "Generate replacement link for Grace Hopper" });
    expect(generateLink).toHaveAttribute("title", "Generate replacement link for Grace Hopper");
    expect(generateLink).toHaveTextContent(/^$/);
    expect(container.querySelector('[data-qa="executive-team-row-3"]')).not.toHaveTextContent(
      "Generate replacement link",
    );
  });

  it.each([
    ["past", { startDate: "2020-01-01", endDate: "2020-12-31" }],
    ["unknown", { startDate: "2026-09-01", endDate: "invalid" }],
    ["reversed", { startDate: "2026-12-01", endDate: "2026-09-01" }],
  ])("does not offer activation actions for %s semester dates", (_label, dates) => {
    (useCurrentSemester as jest.Mock).mockReturnValue({
      currentSemester: { ...semester, ...dates },
      loading: false,
    });
    (useExecutiveTeam as jest.Mock).mockReturnValue(
      queryResult({
        data: { members: [member({ accountStatus: "pending_activation", activationOutstanding: true })] },
      }),
    );

    render(<ExecutiveTeamRoster />);

    expect(screen.getByText(/read-only/i, { selector: '[data-qa="executive-team-read-only"]' })).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: /generate replacement link/i })).not.toBeInTheDocument();
    expect(createExecutiveTeamActivationLink).not.toHaveBeenCalled();
  });

  it("generates a replacement link on request and keeps it available if clipboard copy fails", async () => {
    const user = userEvent.setup();
    (useExecutiveTeam as jest.Mock).mockReturnValue(
      queryResult({
        data: { members: [member({ accountStatus: "pending_activation", activationOutstanding: true })] },
      }),
    );
    (createExecutiveTeamActivationLink as jest.Mock).mockResolvedValue({ activationToken: "one-time-token" });
    Object.defineProperty(navigator, "clipboard", {
      configurable: true,
      value: { writeText: jest.fn().mockRejectedValue(new Error("clipboard denied")) },
    });

    render(<ExecutiveTeamRoster />);
    await user.click(screen.getByRole("button", { name: "Generate replacement link for Ada Lovelace" }));

    const link = await screen.findByLabelText("Replacement activation link for Ada Lovelace");
    expect(link).toHaveValue("http://localhost/activate#token=one-time-token");
    await user.click(screen.getByRole("button", { name: "Copy link" }));

    expect(await screen.findByRole("alert")).toHaveTextContent("Select and copy the link manually.");
    expect(link).toHaveValue("http://localhost/activate#token=one-time-token");
    expect(createExecutiveTeamActivationLink).toHaveBeenCalledTimes(1);
  });

  it("announces replacement link generation while the icon button is busy", async () => {
    const user = userEvent.setup();
    let resolveActivation!: (value: { activationToken: string }) => void;
    (useExecutiveTeam as jest.Mock).mockReturnValue(
      queryResult({
        data: { members: [member({ accountStatus: "pending_activation", activationOutstanding: true })] },
      }),
    );
    (createExecutiveTeamActivationLink as jest.Mock).mockImplementation(
      () =>
        new Promise((resolve) => {
          resolveActivation = resolve;
        }),
    );

    render(<ExecutiveTeamRoster />);
    const generateLink = screen.getByRole("button", { name: "Generate replacement link for Ada Lovelace" });
    await user.click(generateLink);
    expect(generateLink).toBeDisabled();
    expect(generateLink).toHaveAttribute("aria-busy", "true");
    expect(screen.getByRole("status")).toHaveTextContent("Generating replacement link for Ada Lovelace…");

    await act(async () => resolveActivation({ activationToken: "one-time-token" }));
    expect(await screen.findByLabelText("Replacement activation link for Ada Lovelace")).toBeInTheDocument();
  });

  it("shows generation errors without a link and retries roster loading", async () => {
    const user = userEvent.setup();
    const refetch = jest.fn();
    (useExecutiveTeam as jest.Mock).mockReturnValue(
      queryResult({ isError: true, error: new Error("service unavailable"), refetch }),
    );

    const { rerender } = render(<ExecutiveTeamRoster />);
    expect(screen.getByText("service unavailable")).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "Retry" }));
    expect(refetch).toHaveBeenCalledTimes(1);

    (useExecutiveTeam as jest.Mock).mockReturnValue(
      queryResult({ data: { members: [member({ accountStatus: "pending_activation" })] } }),
    );
    (createExecutiveTeamActivationLink as jest.Mock).mockRejectedValue(new Error("replacement unavailable"));
    rerender(<ExecutiveTeamRoster />);
    await user.click(screen.getByRole("button", { name: "Generate replacement link for Ada Lovelace" }));
    expect(await screen.findByRole("alert")).toHaveTextContent("replacement unavailable");
    expect(screen.queryByLabelText(/replacement activation link/i)).not.toBeInTheDocument();
  });

  it("shows loading, no-semester, and permission states without roster data", () => {
    (useExecutiveTeam as jest.Mock).mockReturnValue(queryResult({ isPending: true }));
    const { rerender } = render(<ExecutiveTeamRoster />);
    expect(screen.getByRole("status")).toHaveTextContent("Loading executive roster");

    (useCurrentSemester as jest.Mock).mockReturnValue({ currentSemester: null, loading: false });
    rerender(<ExecutiveTeamRoster />);
    expect(screen.getByText(/please select a semester/i)).toBeInTheDocument();

    (useAuth as jest.Mock).mockReturnValue({ hasPermission: () => false });
    rerender(<ExecutiveTeamRoster />);
    expect(screen.getByText(/do not have permission/i)).toBeInTheDocument();
  });

  it("keeps the roster query disabled without executive-team GET permission", () => {
    setup({ canView: false });

    render(<ExecutiveTeamRoster />);

    expect(useExecutiveTeam).toHaveBeenCalledWith(semester.id, false);
    expect(screen.getByText(/do not have permission/i)).toBeInTheDocument();
  });

  it("offers add only when create permission is present and semester dates are writable", () => {
    (useAuth as jest.Mock).mockReturnValue({
      hasPermission: (action: string) => action === "get" || action === "create",
    });
    const currentView = render(<ExecutiveTeamRoster />);
    expect(screen.getByRole("button", { name: "Add team member" })).toBeInTheDocument();
    currentView.unmount();

    (useCurrentSemester as jest.Mock).mockReturnValue({
      currentSemester: { ...semester, endDate: "2020-01-01" },
      loading: false,
    });
    const pastView = render(<ExecutiveTeamRoster />);
    expect(screen.queryByRole("button", { name: "Add team member" })).not.toBeInTheDocument();
    pastView.unmount();

    (useAuth as jest.Mock).mockReturnValue({ hasPermission: (action: string) => action === "get" });
    (useCurrentSemester as jest.Mock).mockReturnValue({ currentSemester: semester, loading: false });
    render(<ExecutiveTeamRoster />);
    expect(screen.queryByRole("button", { name: "Add team member" })).not.toBeInTheDocument();
  });

  it("offers an inline role choice, confirms a different role, and resets canceled choices", async () => {
    const user = userEvent.setup();
    const mutateAsync = jest.fn().mockResolvedValue(undefined);
    (useChangeExecutiveTeamRole as jest.Mock).mockReturnValue({ mutateAsync, isPending: false });
    (useExecutiveTeam as jest.Mock).mockReturnValue(queryResult({ data: { members: [member()] } }));

    render(<ExecutiveTeamRoster />);
    const roleSelect = screen.getByLabelText("Role for Ada Lovelace");
    expect(roleSelect).toHaveValue("executive");
    await user.selectOptions(roleSelect, "executive");
    expect(document.querySelector('[data-qa="executive-team-role-confirmation"]')).not.toBeInTheDocument();
    expect(mutateAsync).not.toHaveBeenCalled();

    await user.selectOptions(roleSelect, "tournament_director");
    expect(screen.getByText(/Change Ada Lovelace’s role to Tournament Director for Fall 2026/)).toBeInTheDocument();
    expect(screen.getByText(/signed out and must sign back in/)).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "Cancel" }));
    expect(screen.getByLabelText("Role for Ada Lovelace")).toHaveValue("executive");
    expect(mutateAsync).not.toHaveBeenCalled();

    await user.selectOptions(screen.getByLabelText("Role for Ada Lovelace"), "tournament_director");
    await user.click(screen.getByRole("button", { name: "Confirm role change" }));
    expect(mutateAsync).toHaveBeenCalledWith({
      semesterId: semester.id,
      username: "adalovelace",
      role: "tournament_director",
    });
  });

  it("offers actions for disabled executive accounts, hides protected or missing accounts, and confirms selected-semester removal", async () => {
    const user = userEvent.setup();
    const mutateAsync = jest.fn().mockResolvedValue(undefined);
    (useRemoveExecutiveTeamMember as jest.Mock).mockReturnValue({ mutateAsync, isPending: false });
    (useExecutiveTeam as jest.Mock).mockReturnValue(
      queryResult({
        data: {
          members: [
            member({ accountStatus: "disabled" }),
            member({ memberId: 2, role: "president" }),
            member({ memberId: 3, username: null, role: null, hasLogin: false, accountStatus: null }),
            member({ memberId: 4, accountStatus: "pending_activation", activationOutstanding: true }),
          ],
        },
      }),
    );

    render(<ExecutiveTeamRoster />);
    expect(screen.getAllByRole("button", { name: /Remove .* from executive team/ })).toHaveLength(2);
    const removeAda = document.querySelector('[data-qa="executive-team-remove-1"]');
    expect(removeAda).toHaveAccessibleName("Remove Ada Lovelace from executive team");
    expect(removeAda).toHaveAttribute("title", "Remove Ada Lovelace from executive team");
    expect(removeAda).toHaveTextContent(/^$/);
    expect(document.querySelector('[data-qa="executive-team-role-select-4"]')).toBeInTheDocument();
    expect(document.querySelector('[data-qa="executive-team-remove-4"]')).toBeInTheDocument();
    expect(document.querySelector('[data-qa="executive-team-role-select-2"]')).not.toBeInTheDocument();
    expect(document.querySelector('[data-qa="executive-team-remove-3"]')).not.toBeInTheDocument();
    await user.click(document.querySelector('[data-qa="executive-team-remove-1"]')!);
    expect(screen.getByText(/Remove Ada Lovelace from the executive team for Fall 2026/)).toBeInTheDocument();
    expect(screen.getByText(/account will be disabled and they will be signed out immediately/)).toBeInTheDocument();
    expect(
      screen.getByText(/become Unpaid, and be subject to free-trial limits for the rest of the term/),
    ).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "Cancel" }));
    expect(mutateAsync).not.toHaveBeenCalled();
  });

  it("does not submit a confirmation after the selected semester changes", async () => {
    const user = userEvent.setup();
    const mutateAsync = jest.fn().mockResolvedValue(undefined);
    (useRemoveExecutiveTeamMember as jest.Mock).mockReturnValue({ mutateAsync, isPending: false });
    (useExecutiveTeam as jest.Mock).mockReturnValue(queryResult({ data: { members: [member()] } }));
    const view = render(<ExecutiveTeamRoster />);
    await user.click(screen.getByRole("button", { name: "Remove Ada Lovelace from executive team" }));

    (useCurrentSemester as jest.Mock).mockReturnValue({
      currentSemester: { ...semester, id: "semester-2", name: "Winter 2027" },
      loading: false,
    });
    view.rerender(<ExecutiveTeamRoster />);
    expect(document.querySelector('[data-qa="executive-team-remove-confirmation"]')).not.toBeInTheDocument();
    expect(mutateAsync).not.toHaveBeenCalled();
  });

  it("gates role and removal actions on their matching permissions", () => {
    (useAuth as jest.Mock).mockReturnValue({
      hasPermission: (action: string) => action === "get",
    });
    (useExecutiveTeam as jest.Mock).mockReturnValue(queryResult({ data: { members: [member()] } }));
    render(<ExecutiveTeamRoster />);
    expect(document.querySelector('[data-qa="executive-team-role-select-1"]')).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: /Remove .* from executive team/ })).not.toBeInTheDocument();
  });

  it("explains staged officer transition conflicts from the existing API error", async () => {
    const user = userEvent.setup();
    const mutateAsync = jest.fn().mockRejectedValue(new ApiError(409, "conflict", "conflict"));
    (useRemoveExecutiveTeamMember as jest.Mock).mockReturnValue({ mutateAsync, isPending: false });
    (useExecutiveTeam as jest.Mock).mockReturnValue(queryResult({ data: { members: [member()] } }));
    render(<ExecutiveTeamRoster />);
    await user.click(screen.getByRole("button", { name: "Remove Ada Lovelace from executive team" }));
    await user.click(screen.getByRole("button", { name: "Remove team member" }));
    expect(await screen.findByRole("alert")).toHaveTextContent("Manage it through the officer transition flow");
  });
});

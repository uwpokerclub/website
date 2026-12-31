import { useEffect, useState } from "react";
import { Button, Modal, Select, Table, type TableColumn, useToast } from "@uwpokerclub/components";
import { FaLink, FaTrash } from "react-icons/fa";
import { QueryErrorState } from "@/components";
import { useAuth, useCurrentSemester } from "@/hooks";
import { ApiError } from "@/lib/apiClient";
import { useSemesters } from "@/features/semesters/hooks/useSemesterQueries";
import { createExecutiveTeamActivationLink, type ExecutiveTeamRole } from "../api/executiveTeamApi";
import { AddExecutiveMemberModal } from "./AddExecutiveMemberModal";
import {
  useChangeExecutiveTeamRole,
  useExecutiveTeam,
  useRemoveExecutiveTeamMember,
} from "../hooks/useExecutiveTeamQueries";
import type { ExecutiveTeamMember } from "../types";
import { semesterRosterStatus } from "../utils/semesterRosterStatus";
import styles from "./ExecutiveTeamRoster.module.css";

const protectedRoles = new Set(["president", "vice_president", "secretary", "treasurer", "webmaster", "bot"]);

const roleLabels: Record<string, string> = {
  executive: "Executive",
  tournament_director: "Tournament Director",
  president: "President",
  vice_president: "Vice President",
  secretary: "Secretary",
  treasurer: "Treasurer",
  webmaster: "Webmaster",
  bot: "Bot",
};

const accountStatusLabels = {
  active: "Active",
  pending_activation: "Pending activation",
  disabled: "Disabled",
} as const;

type RosterAction =
  | { type: "role"; semesterId: string; semesterName: string; member: ExecutiveTeamMember; role: ExecutiveTeamRole }
  | { type: "remove"; semesterId: string; semesterName: string; member: ExecutiveTeamMember };

function actionErrorMessage(error: unknown): string {
  if (error instanceof ApiError && error.status === 409) {
    return "This account is part of a pending officer transition. Manage it through the officer transition flow, then refresh the roster.";
  }
  return error instanceof Error ? error.message : "Unable to update this executive team member.";
}

function statusFor(member: ExecutiveTeamMember): string {
  if (!member.hasLogin) return "No account";
  return member.accountStatus ? (accountStatusLabels[member.accountStatus] ?? "Unknown") : "Unknown";
}

function isExecutiveRole(role: string | null): role is ExecutiveTeamRole {
  return role === "executive" || role === "tournament_director";
}

function isManageableExecutiveMember(member: ExecutiveTeamMember, isReadOnly: boolean): boolean {
  return (
    !isReadOnly && member.hasExecutiveMembership && member.hasLogin && !!member.username && isExecutiveRole(member.role)
  );
}

function ActivationLinkAction({ semesterId, member }: { semesterId: string; member: ExecutiveTeamMember }) {
  const { showToast } = useToast();
  const [isGenerating, setIsGenerating] = useState(false);
  const [generatedLink, setGeneratedLink] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const generate = async () => {
    if (!member.username || isGenerating) return;
    setIsGenerating(true);
    setError(null);
    try {
      const { activationToken } = await createExecutiveTeamActivationLink(semesterId, member.username);
      setGeneratedLink(`${window.location.origin}/activate#token=${encodeURIComponent(activationToken)}`);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Unable to generate an activation link.");
    } finally {
      setIsGenerating(false);
    }
  };

  const copy = async () => {
    if (!generatedLink) return;
    try {
      await navigator.clipboard.writeText(generatedLink);
      showToast({ message: "Activation link copied.", variant: "success", duration: 3000 });
    } catch {
      setError("Copy failed. Select and copy the link manually.");
    }
  };

  return (
    <div className={`${styles.activationAction} ${generatedLink ? styles.activationActionWithLink : ""}`}>
      {generatedLink ? (
        <>
          <label className={styles.visuallyHidden} htmlFor={`activation-link-${member.memberId}`}>
            Replacement activation link for {member.firstName} {member.lastName}
          </label>
          <input
            id={`activation-link-${member.memberId}`}
            className={styles.activationLink}
            value={generatedLink}
            readOnly
            onFocus={(event) => event.currentTarget.select()}
            data-qa={`executive-team-activation-link-${member.memberId}`}
          />
          <Button variant="secondary" size="small" onClick={() => void copy()}>
            Copy link
          </Button>
        </>
      ) : (
        <>
          <Button
            variant="secondary"
            size="small"
            iconBefore={<FaLink aria-hidden="true" />}
            aria-label={`Generate replacement link for ${member.firstName} ${member.lastName}`}
            title={`Generate replacement link for ${member.firstName} ${member.lastName}`}
            loading={isGenerating}
            loadingText={`Generating replacement link for ${member.firstName} ${member.lastName}`}
            onClick={() => void generate()}
            disabled={isGenerating}
            data-qa={`executive-team-generate-link-${member.memberId}`}
          />
          {isGenerating && (
            <span className={styles.visuallyHidden} role="status" aria-live="polite">
              Generating replacement link for {member.firstName} {member.lastName}…
            </span>
          )}
        </>
      )}
      {error && (
        <p className={styles.actionError} role="alert">
          {error}
        </p>
      )}
    </div>
  );
}

export function ExecutiveTeamRoster() {
  const [isAddModalOpen, setIsAddModalOpen] = useState(false);
  const [addModalSemesterId, setAddModalSemesterId] = useState<string | null>(null);
  const [rosterAction, setRosterAction] = useState<RosterAction | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);
  const { currentSemester, loading: semesterLoading } = useCurrentSemester();
  const { showToast } = useToast();
  const semesters = useSemesters();
  const { hasPermission } = useAuth();
  const canView = hasPermission("get", "executive-team");
  const canCreate = hasPermission("create", "executive-team");
  const canUpdate = hasPermission("update", "executive-team");
  const canDelete = hasPermission("delete", "executive-team");
  const roster = useExecutiveTeam(currentSemester?.id, canView);
  const changeRole = useChangeExecutiveTeamRole();
  const removeMember = useRemoveExecutiveTeamMember();
  const today = new Date();

  useEffect(() => {
    if (isAddModalOpen && currentSemester?.id !== addModalSemesterId) {
      setIsAddModalOpen(false);
      setAddModalSemesterId(null);
    }
  }, [addModalSemesterId, currentSemester?.id, isAddModalOpen]);

  useEffect(() => {
    if (rosterAction && currentSemester?.id !== rosterAction.semesterId) {
      setRosterAction(null);
      setActionError(null);
    }
  }, [currentSemester?.id, rosterAction]);

  const closeRosterAction = () => {
    if (changeRole.isPending || removeMember.isPending) return;
    setRosterAction(null);
    setActionError(null);
  };

  const submitRosterAction = async () => {
    if (!rosterAction || currentSemester?.id !== rosterAction.semesterId) {
      setRosterAction(null);
      setActionError(null);
      return;
    }
    if (rosterAction.type === "role" && rosterAction.role === rosterAction.member.role) return;
    const action = rosterAction;
    if (!action.member.username) return;
    setActionError(null);
    try {
      if (action.type === "role") {
        await changeRole.mutateAsync({
          semesterId: action.semesterId,
          username: action.member.username,
          role: action.role,
        });
        showToast({
          message: `Role updated for ${action.member.firstName} ${action.member.lastName}.`,
          variant: "success",
          duration: 3000,
        });
      } else {
        await removeMember.mutateAsync({ semesterId: action.semesterId, username: action.member.username });
        showToast({
          message: `${action.member.firstName} ${action.member.lastName} was removed from the executive team.`,
          variant: "success",
          duration: 3000,
        });
      }
      if (currentSemester?.id === action.semesterId) setRosterAction(null);
    } catch (error) {
      if (currentSemester?.id === action.semesterId) setActionError(actionErrorMessage(error));
    }
  };

  if (semesterLoading || semesters.isLoading || (canView && currentSemester && roster.isPending)) {
    return (
      <p className={styles.message} role="status" aria-live="polite">
        Loading executive roster…
      </p>
    );
  }

  if (!canView) {
    return (
      <p className={styles.message} role="status">
        You do not have permission to view this roster.
      </p>
    );
  }

  if (!currentSemester) {
    if (semesters.isError) {
      return (
        <QueryErrorState
          data-qa="executive-team-semester-error"
          retryDataQa="executive-team-semester-retry"
          title="Failed to load semesters"
          message={semesters.error.message}
          onRetry={() => void semesters.refetch()}
        />
      );
    }
    return (
      <p className={styles.message} data-qa="executive-team-no-semester">
        Please select a semester to view its roster.
      </p>
    );
  }

  if (roster.isError) {
    return (
      <QueryErrorState
        data-qa="executive-team-error"
        retryDataQa="executive-team-retry"
        title="Failed to load executive roster"
        message={roster.error.message}
        onRetry={() => void roster.refetch()}
      />
    );
  }

  const dateStatus = semesterRosterStatus(currentSemester, today);
  const isReadOnly = dateStatus === "past" || dateStatus === "unknown";
  const members = roster.data?.members ?? [];
  const columns: TableColumn<ExecutiveTeamMember>[] = [
    {
      key: "name",
      header: "Name",
      accessor: (member) => `${member.firstName} ${member.lastName}`.trim() || "Name unavailable",
      cellProps: (member) =>
        ({
          scope: "row",
          "data-qa": `executive-team-name-${member.memberId}`,
        }) as React.TdHTMLAttributes<HTMLTableCellElement>,
    },
    {
      key: "questId",
      header: "Quest ID",
      accessor: (member) => member.questId || "Quest ID unavailable",
      cellProps: (member) =>
        ({ "data-qa": `executive-team-quest-id-${member.memberId}` }) as React.TdHTMLAttributes<HTMLTableCellElement>,
    },
    {
      key: "role",
      header: "Role",
      accessor: (member) => member.role ?? "",
      render: (_role, member) => {
        const protectedRole = member.role ? protectedRoles.has(member.role) : false;
        const canManageMember = isManageableExecutiveMember(member, isReadOnly);
        if (canManageMember && canUpdate && isExecutiveRole(member.role)) {
          const displayedRole =
            rosterAction?.type === "role" &&
            rosterAction.semesterId === currentSemester.id &&
            rosterAction.member.memberId === member.memberId
              ? rosterAction.role
              : member.role;
          return (
            <div className={styles.inlineRole}>
              <label className={styles.visuallyHidden} htmlFor={`executive-team-role-${member.memberId}`}>
                Role for {member.firstName} {member.lastName}
              </label>
              <Select
                id={`executive-team-role-${member.memberId}`}
                data-qa={`executive-team-role-select-${member.memberId}`}
                value={displayedRole}
                onChange={(event) => {
                  const role = event.target.value as ExecutiveTeamRole;
                  if (role === member.role) {
                    if (rosterAction?.type === "role" && rosterAction.member.memberId === member.memberId) {
                      setRosterAction(null);
                      setActionError(null);
                    }
                    return;
                  }
                  setActionError(null);
                  setRosterAction({
                    type: "role",
                    semesterId: currentSemester.id,
                    semesterName: currentSemester.name,
                    member,
                    role,
                  });
                }}
                options={[
                  { value: "executive", label: "Executive" },
                  { value: "tournament_director", label: "Tournament Director" },
                ]}
                fullWidth
              />
            </div>
          );
        }
        return (
          <>
            {member.role ? (roleLabels[member.role] ?? "Unknown role") : "Not assigned (no account)"}
            {protectedRole && <span className={styles.guidance}>Managed through officer transition.</span>}
          </>
        );
      },
      cellProps: (member) =>
        ({ "data-qa": `executive-team-role-${member.memberId}` }) as React.TdHTMLAttributes<HTMLTableCellElement>,
    },
    {
      key: "accountStatus",
      header: "Account status",
      accessor: (member) => statusFor(member),
      render: (_status, member) => (
        <span
          className={`${styles.status} ${member.hasLogin ? styles[member.accountStatus ?? "unknown"] : styles.noAccount}`}
        >
          {statusFor(member)}
        </span>
      ),
      cellProps: (member) =>
        ({ "data-qa": `executive-team-status-${member.memberId}` }) as React.TdHTMLAttributes<HTMLTableCellElement>,
    },
    {
      key: "actions",
      header: "Actions",
      accessor: () => "",
      sortable: false,
      render: (_value, member) => {
        const canManageMember = isManageableExecutiveMember(member, isReadOnly);
        const canGenerateLink = canManageMember && member.accountStatus === "pending_activation";
        const memberName = `${member.firstName} ${member.lastName}`.trim() || "this member";
        const removeLabel = `Remove ${memberName} from executive team`;
        const removeButton = canManageMember && canDelete && (
          <Button
            variant="destructive"
            size="small"
            iconBefore={<FaTrash aria-hidden="true" />}
            aria-label={removeLabel}
            title={removeLabel}
            data-qa={`executive-team-remove-${member.memberId}`}
            onClick={() => {
              setActionError(null);
              setRosterAction({
                type: "remove",
                semesterId: currentSemester.id,
                semesterName: currentSemester.name,
                member,
              });
            }}
          />
        );
        if (canGenerateLink) {
          return (
            <div className={styles.rowActions}>
              <ActivationLinkAction
                key={`${currentSemester.id}:${member.username}`}
                semesterId={currentSemester.id}
                member={member}
              />
              {removeButton}
            </div>
          );
        }
        if (member.accountStatus === "pending_activation") {
          const protectedRole = member.role ? protectedRoles.has(member.role) : false;
          return (
            <span>
              {isReadOnly
                ? "Unavailable for read-only semester"
                : protectedRole
                  ? "Use officer transition to replace this link"
                  : "No activation action is available for this account"}
            </span>
          );
        }
        if (removeButton) {
          return <div className={styles.rowActions}>{removeButton}</div>;
        }
        if (canManageMember && (canUpdate || canDelete)) return null;
        return <span>—</span>;
      },
      cellProps: (member) =>
        ({ "data-qa": `executive-team-actions-${member.memberId}` }) as React.TdHTMLAttributes<HTMLTableCellElement>,
    },
  ];

  return (
    <div className={styles.roster} data-qa="executive-team-roster">
      {canCreate && !isReadOnly && (
        <div className={styles.rosterActions}>
          <Button
            size="small"
            onClick={() => {
              setAddModalSemesterId(currentSemester.id);
              setIsAddModalOpen(true);
            }}
            data-qa="executive-team-add-member"
          >
            Add team member
          </Button>
        </div>
      )}
      {dateStatus === "past" && (
        <p className={styles.readOnlyNotice} data-qa="executive-team-read-only">
          Past semester — this roster is read-only.
        </p>
      )}
      {dateStatus === "unknown" && (
        <p className={styles.readOnlyNotice} data-qa="executive-team-read-only">
          Semester dates are unavailable or invalid — this roster is read-only.
        </p>
      )}
      {members.length === 0 ? (
        <p className={styles.message} data-qa="executive-team-empty">
          No executive members are recorded for this semester.
        </p>
      ) : (
        <div className={styles.tableWrapper}>
          <Table
            aria-label={`${currentSemester.name} executive roster`}
            data-qa="executive-team-table"
            variant="striped"
            headerVariant="primary"
            data={members}
            columns={columns}
            getRowKey={(member) => member.memberId}
            rowProps={(member) =>
              ({ "data-qa": `executive-team-row-${member.memberId}` }) as React.HTMLAttributes<HTMLTableRowElement>
            }
            emptyState={<p className={styles.message}>No executive members are recorded for this semester.</p>}
          />
        </div>
      )}
      {canCreate && !isReadOnly && isAddModalOpen && (
        <AddExecutiveMemberModal
          isOpen={isAddModalOpen}
          semester={currentSemester}
          onClose={() => {
            setIsAddModalOpen(false);
            setAddModalSemesterId(null);
          }}
        />
      )}
      {rosterAction && (
        <Modal
          isOpen
          onClose={closeRosterAction}
          title={rosterAction.type === "role" ? "Confirm executive role change" : "Confirm executive team removal"}
          size="md"
          data-qa={`executive-team-${rosterAction.type}-confirmation`}
          footer={
            <div className={styles.confirmationActions}>
              <Button
                variant="tertiary"
                onClick={closeRosterAction}
                disabled={changeRole.isPending || removeMember.isPending}
                data-qa="executive-team-action-cancel"
              >
                Cancel
              </Button>
              <Button
                variant={rosterAction.type === "remove" ? "destructive" : "primary"}
                onClick={() => void submitRosterAction()}
                disabled={
                  currentSemester?.id !== rosterAction.semesterId ||
                  changeRole.isPending ||
                  removeMember.isPending ||
                  (rosterAction.type === "role" && rosterAction.role === rosterAction.member.role)
                }
                data-qa="executive-team-action-confirm"
              >
                {changeRole.isPending || removeMember.isPending
                  ? "Saving…"
                  : rosterAction.type === "role"
                    ? "Confirm role change"
                    : "Remove team member"}
              </Button>
            </div>
          }
        >
          {actionError && (
            <p className={styles.actionError} role="alert" data-qa="executive-team-action-error">
              {actionError}
            </p>
          )}
          {rosterAction.type === "role" ? (
            <>
              <p>
                Change {rosterAction.member.firstName} {rosterAction.member.lastName}’s role to{" "}
                {roleLabels[rosterAction.role]} for {rosterAction.semesterName}?
              </p>
              <p>They will be signed out and must sign back in for the role to apply.</p>
            </>
          ) : (
            <>
              <p>
                Remove {rosterAction.member.firstName} {rosterAction.member.lastName} from the executive team for{" "}
                {rosterAction.semesterName}?
              </p>
              <p>Their account will be disabled and they will be signed out immediately.</p>
              <p>
                They will lose executive membership, become Unpaid, and be subject to free-trial limits for the rest of
                the term.
              </p>
            </>
          )}
        </Modal>
      )}
    </div>
  );
}

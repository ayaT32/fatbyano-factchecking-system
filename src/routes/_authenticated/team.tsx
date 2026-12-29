import { createFileRoute, Link } from "@tanstack/react-router";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { Loader2, ScanSearch, ShieldCheck } from "lucide-react";
import { Button } from "@/components/ui/button";
import { DataState, useCopy } from "@/components/desk-ui";
import { PageHeader } from "@/components/page-header";
import { useClaims, useMe, useProfiles } from "@/lib/session";
import { useI18n } from "@/lib/i18n";
import { employeeId, hasManagementRole, isManagementRole, roleNames } from "@/lib/auth";
import { requireAdmin } from "@/lib/route-auth";
import { pageMeta } from "@/lib/desk";
import { supabase } from "@/integrations/supabase/client";
import { TeamAssistant } from "@/components/team-assistant";

export const Route = createFileRoute("/_authenticated/team")({
  beforeLoad: requireAdmin,
  head: () =>
    pageMeta("Team activity", "Review published fact-checks and manage Fatabyyano staff access."),
  component: TeamPage,
});

function TeamPage() {
  const { t } = useI18n();
  const c = useCopy();
  const { data: currentUser } = useMe();
  const claimsQuery = useClaims();
  const profilesQuery = useProfiles();
  const queryClient = useQueryClient();
  const [changingUser, setChangingUser] = useState<string | null>(null);
  const [error, setError] = useState("");
  const rolesQuery = useQuery({
    queryKey: ["team-roles"],
    queryFn: async () => {
      const { data, error: queryError } = await supabase
        .from("user_roles")
        .select("id,user_id,role");
      if (queryError) throw queryError;
      return data;
    },
  });

  const profiles = profilesQuery.data ?? [];
  const roles = rolesQuery.data ?? [];
  const profileById = new Map(profiles.map((profile) => [profile.id, profile]));
  const allClaims = claimsQuery.data ?? [];
  // People (not rows) with a management role; an account can hold both roles
  const adminCount = new Set(
    roles.filter((role) => isManagementRole(role.role)).map((role) => role.user_id),
  ).size;

  async function changeRole(userId: string) {
    if (changingUser) return;
    const userRoles = roles.filter((role) => role.user_id === userId);
    if (!userRoles.length) return;
    const isManager = hasManagementRole(userRoles);
    if (isManager && adminCount <= 1) {
      setError(c("لا يمكن إزالة صلاحية آخر مدير.", "The last administrator cannot be demoted."));
      return;
    }
    const names = roleNames(roles);

    setChangingUser(userId);
    setError("");
    try {
      const managerRows = userRoles.filter((role) => isManagementRole(role.role));
      const staffRows = userRoles.filter((role) => !isManagementRole(role.role));
      // Role names differ between databases, so they are plain strings here
      const roleTable = supabase.from("user_roles") as unknown as {
        update: (v: { role: string }) => { eq: (k: string, v: string) => PromiseLike<{ error: unknown }> };
        delete: () => { in: (k: string, v: string[]) => PromiseLike<{ error: unknown }> };
      };
      let result: { error: unknown };
      if (isManager) {
        // Demote: drop the management row(s), or rename the only row to the staff role
        result = staffRows.length
          ? await roleTable.delete().in("id", managerRows.map((r) => r.id))
          : await roleTable.update({ role: names.staff }).eq("id", managerRows[0]!.id);
      } else {
        result = await roleTable.update({ role: names.manager }).eq("id", staffRows[0]!.id);
      }
      if (result.error) throw result.error;
      await queryClient.invalidateQueries({ queryKey: ["team-roles"] });
      await queryClient.invalidateQueries({ queryKey: ["me"] });
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : String(reason));
    } finally {
      setChangingUser(null);
    }
  }

  const loadError = claimsQuery.error || profilesQuery.error || rolesQuery.error;
  const isLoading = claimsQuery.isLoading || profilesQuery.isLoading || rolesQuery.isLoading;

  return (
    <div>
      <PageHeader
        eyebrow={c("بوابة الإدارة", "MANAGEMENT PORTAL")}
        title={c("نشاط الفريق", "Team activity")}
        actions={
          <Button asChild>
            <Link to="/check">
              <ScanSearch />
              {c("فحص كإدارة", "Check as management")}
            </Link>
          </Button>
        }
      />
      {loadError || isLoading ? (
        <DataState
          loading={isLoading}
          error={loadError}
          retry={() => {
            void claimsQuery.refetch();
            void profilesQuery.refetch();
            void rolesQuery.refetch();
          }}
        />
      ) : (
        <>
          <section className="mb-10">
            <h2 className="mb-4 text-lg font-bold text-ink">{c("صلاحيات الفريق", "Team access")}</h2>
            <div className="overflow-x-auto rounded-2xl border border-border bg-card">
              <table className="w-full min-w-[620px] text-start text-sm">
                <thead className="border-b bg-muted/50 text-xs text-muted-foreground">
                  <tr>
                    <th className="px-4 py-3 text-start font-medium">{c("الموظف", "Employee")}</th>
                    <th className="px-4 py-3 text-start font-medium">{t("internalId")}</th>
                    <th className="px-4 py-3 text-start font-medium">{c("الدور", "Role")}</th>
                    <th className="px-4 py-3 text-end font-medium">{c("إجراء", "Action")}</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border">
                  {profiles.map((profile, index) => {
                    const userRoles = roles.filter((item) => item.user_id === profile.id);
                    const role = userRoles[0];
                    const isManager = hasManagementRole(userRoles);
                    return (
                      <tr key={profile.id} className={index % 2 ? "bg-white" : "bg-card"}>
                        <td className="px-4 py-3">
                          <div className="flex items-center gap-3">
                            <span className="grid size-9 place-items-center rounded-full bg-primary/10 font-bold text-primary">
                              {(profile.full_name || profile.email || "?")
                                .slice(0, 1)
                                .toLocaleUpperCase()}
                            </span>
                            <span className="min-w-0">
                              <span className="block truncate font-semibold text-ink">
                                {profile.full_name || profile.email}
                              </span>
                              <span className="block truncate text-xs text-muted-foreground">
                                {profile.email}
                              </span>
                            </span>
                          </div>
                        </td>
                        <td className="whitespace-nowrap px-4 py-3 font-mono text-xs text-muted-foreground">
                          {employeeId(profile.id)}
                        </td>
                        <td className="px-4 py-3">
                          {isManager
                            ? c("الإدارة", "Management")
                            : c("مدقق", "Fact-checker")}
                        </td>
                        <td className="px-4 py-3 text-end">
                          <Button
                            type="button"
                            variant="outline"
                            size="sm"
                            disabled={
                              !role ||
                              changingUser !== null ||
                              currentUser?.user.id === profile.id ||
                              (isManager && adminCount <= 1)
                            }
                            onClick={() => void changeRole(profile.id)}
                          >
                            {changingUser === profile.id ? (
                              <Loader2 className="animate-spin" />
                            ) : (
                              <ShieldCheck />
                            )}
                            {isManager
                              ? c("تحويل لمدقق", "Make fact-checker")
                              : c("ترقية للإدارة", "Make management")}
                          </Button>
                        </td>
                      </tr>
                    );
                  })}
                  {!profiles.length && (
                    <tr>
                      <td colSpan={4} className="px-4 py-8 text-center text-muted-foreground">
                        {c("لا يوجد أعضاء بعد.", "No team members yet.")}
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
            {error && (
              <p role="alert" className="mt-3 text-sm text-destructive">
                {error}
              </p>
            )}
          </section>

          <section className="mb-10">
            <TeamAssistant
              claims={claimsQuery.data ?? []}
              profiles={profiles}
              me={currentUser?.user.id}
              ready={!!claimsQuery.data && !!profilesQuery.data}
            />
          </section>

          <p className="rounded-2xl border border-dashed border-border bg-card px-6 py-8 text-center text-sm text-muted-foreground">
            {c(
              "سجل الادعاءات والتقارير والبحث فيها انتقل إلى صفحة الإدارة.",
              "The claims and reports log, with search, is now on the Management page.",
            )}{" "}
            <Link to="/management" className="font-semibold text-ink underline">
              {c("افتح الإدارة", "Open Management")}
            </Link>
          </p>
        </>
      )}

    </div>
  );
}

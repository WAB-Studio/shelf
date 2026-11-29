"use client";

import { EllipsisVertical, Plus } from "lucide-react";
import { useFormatter, useTranslations } from "next-intl";
import { useAction } from "next-safe-action/hooks";
import { useSearchParams } from "next/navigation";
import { useState } from "react";
import { toast } from "sonner";

import {
  archiveAccountAction,
  deleteAccountAction,
  handAccountToGroupAction,
  restoreAccountAction,
} from "@/app/actions/accounts";
import { AccountFormDialog } from "@/components/accounts/account-form-dialog";
import {
  BilledAmountDialog,
  ForeignEstimates,
  type BilledTarget,
} from "@/components/accounts/foreign-estimates";
import { OwedToMeSection } from "@/components/accounts/owed-to-me-section";
import { CardLimitDialog } from "@/components/planning/card-limit-dialog";
import { ReconcileDialog } from "@/components/accounts/reconcile-dialog";
import { AccountDetail, AccountsTable, FreePartWarning, isCupoMissing, MissingCupoLine, PaidByLine, PocketShortfall, StaleCountLine } from "@/components/accounts/accounts-table";
import {
  Box,
  Button,
  ButtonLink,
  Card,
  ConfirmDialog,
  DropdownMenu,
  EmptyState,
  FilterBar,
  FilterSelect,
  Flex,
  IconButton,
  Money,
  ScreenHeader,
  SegmentedControl,
  Separator,
  StatTiles,
  Text,
} from "@/components/ui";
import type { AccountRow } from "@/db/queries/accounts";
import type { AccountPendingSettlement } from "@/db/queries/debt-statements";
import type { OwedCurrency } from "@/lib/owed-to-me";
import { usePathname, useRouter } from "@/i18n/navigation";
import { freePartToShow } from "@/lib/account-detail";
import { civilDateToDate } from "@/lib/dates";
import { useActionErrorToast } from "@/lib/use-action-toast";
import { BASE_CURRENCY, isOfferedCurrency, type CurrencyCode } from "@/lib/currency";
import type { ACCOUNT_SUBTYPES } from "@/lib/validation/account";

// A Radix Select item may not carry an empty value, so "any" rides this
// sentinel and maps back to no query param the moment it is picked.
const ANY = "all";

// The subject of a menu action, not a dialog's own field state: closing any
// of the dialogs below clears this, and reopening one always names an account.
type RowAction =
  | { kind: "archive"; account: AccountRow }
  | { kind: "restore"; account: AccountRow }
  | { kind: "delete"; account: AccountRow }
  | { kind: "handOver"; account: AccountRow };

type Figure = { currency: CurrencyCode; cents: number };

type Section = {
  key: "accounts" | "receivables" | "cards" | "loans";
  label: string;
  // Whether the section adds up what is owed: its figures then carry the debt with its minus, as its rows do.
  owes: boolean;
  rows: AccountRow[];
  figures: Figure[];
};

// A figure per currency, never one sum across currencies (RF-124), always in the
// same alphabetical order so every tile and band reads alike. Each row's
// `balances` is its own free part, so a pocket and its parent add up once.
function sumByCurrency(rows: AccountRow[]): Figure[] {
  const totals = new Map<CurrencyCode, number>();
  for (const row of rows) {
    for (const balance of row.balances) {
      totals.set(balance.currency, (totals.get(balance.currency) ?? 0) + balance.balanceCents);
    }
  }
  return [...totals]
    .map(([currency, cents]) => ({ currency, cents }))
    .sort((a, b) => a.currency.localeCompare(b.currency));
}

function mergeFigures(parts: { figures: Figure[]; sign: 1 | -1 }[]): Figure[] {
  const totals = new Map<CurrencyCode, number>();
  for (const { figures, sign } of parts) {
    for (const { currency, cents } of figures) {
      totals.set(currency, (totals.get(currency) ?? 0) + sign * cents);
    }
  }
  return [...totals]
    .map(([currency, cents]) => ({ currency, cents }))
    .sort((a, b) => a.currency.localeCompare(b.currency));
}

// A debt reads with its minus, in a band as in its rows, and a card in the person's favour without one (RF-114, RF-318).
function Figures({ figures }: { figures: Figure[] }) {
  // A kind with nothing in it still reads as zero, never a blank tile.
  const shown = figures.length > 0 ? figures : [{ currency: BASE_CURRENCY, cents: 0 }];
  return (
    <Flex direction="column" gap="1" align="start">
      {shown.map(({ currency, cents }) => (
        <Money key={currency} minor={cents} currency={currency} tone="plain" size="inherit" />
      ))}
    </Flex>
  );
}

export function AccountsScreen({
  accounts,
  groupName,
  pendingSettlements,
  archived,
  newSubtype,
  members,
  owed,
  staleIds,
}: {
  accounts: AccountRow[];
  groupName: string | null;
  // Foreign estimates still unbilled on the asset accounts, every account's together.
  pendingSettlements: AccountPendingSettlement[];
  archived: boolean;
  // The class a caller arrived asking to open, already validated by the page.
  newSubtype?: (typeof ACCOUNT_SUBTYPES)[number] | null;
  // The fund members a fund account can be held by (RF-181).
  members: { id: string; name: string }[];
  // What other people owe the person, per currency (decision 2 of 2026-11-17): the «Te deben» section.
  owed: OwedCurrency[];
  // The accounts not counted for over a month (RF-262), each with a quiet «Cuádrala».
  staleIds: string[];
}) {
  const t = useTranslations("accounts");
  const tKey = useTranslations();
  const stale = new Set(staleIds);
  const pathname = usePathname();
  const router = useRouter();
  const searchParams = useSearchParams();
  const onActionError = useActionErrorToast();

  // The desktop table's own narrowing (RF-89): the tab already scopes the rows
  // Postgres returns, these two only narrow the array already in hand.
  const ownerFilter = searchParams.get("owner") ?? ANY;
  const institutionFilter = searchParams.get("institution") ?? ANY;
  const holderFilter = searchParams.get("holder") ?? ANY;

  // "new" and a row share one dialog instance; its own key resets the form. A
  // named class opens it on arrival, so the tile that asked for it lands on the
  // form rather than on the list.
  const [formTarget, setFormTarget] = useState<AccountRow | "new" | null>(
    newSubtype ? "new" : null,
  );
  const [reconcileTarget, setReconcileTarget] = useState<AccountRow | null>(null);
  const [limitTarget, setLimitTarget] = useState<AccountRow | null>(null);
  const [rowAction, setRowAction] = useState<RowAction | null>(null);
  const [billedTarget, setBilledTarget] = useState<BilledTarget | null>(null);

  const archiveState = useAction(archiveAccountAction, {
    onSuccess() {
      toast.success(t("archived"));
      setRowAction(null);
    },
    onError: onActionError,
  });

  const restoreState = useAction(restoreAccountAction, {
    onSuccess() {
      toast.success(t("restored"));
      setRowAction(null);
    },
    onError: onActionError,
  });

  const deleteState = useAction(deleteAccountAction, {
    onSuccess() {
      toast.success(t("deleted"));
      setRowAction(null);
    },
    onError: onActionError,
  });

  const handOverState = useAction(handAccountToGroupAction, {
    onSuccess() {
      toast.success(t("handedOver"));
      setRowAction(null);
    },
    onError: onActionError,
  });

  // Rewrites the query string instead of holding a filter in state, so a
  // reload or a shared link lands on the same view. `new` only ever opens the
  // dialog on arrival, so it never survives a filter change.
  function patchQuery(patch: Record<string, string | null>) {
    const query = new URLSearchParams(searchParams.toString());
    query.delete("new");
    // The Tipo filter is gone; a shared link that still carries it is ignored and cleared.
    query.delete("type");
    for (const [key, value] of Object.entries(patch)) {
      if (value === null) query.delete(key);
      else query.set(key, value);
    }
    router.push(
      { pathname, query: Object.fromEntries(query) },
      { scroll: false },
    );
  }

  function onTabChange(value: string) {
    patchQuery({ tab: value === "archived" ? "archived" : null });
  }

  // The desktop table's own rows: the tab already scoped what Postgres
  // returned, these two filters only narrow the array further, in memory.
  const filteredAccounts = accounts.filter((account) => {
    if (ownerFilter !== ANY) {
      const placement = account.ownerUserId ? "personal" : "group";
      if (placement !== ownerFilter) return false;
    }
    if (institutionFilter !== ANY && account.institution !== institutionFilter) {
      return false;
    }
    if (holderFilter !== ANY && account.holderMemberId !== holderFilter) return false;
    return true;
  });

  // The holders present in this tab's accounts (RF-181); the filter appears only when one exists.
  const holderOptions = Array.from(
    new Map(
      accounts.flatMap((account) =>
        account.holderMemberId && account.holderName ? [[account.holderMemberId, account.holderName] as const] : [],
      ),
    ),
    ([value, label]) => ({ value, label }),
  ).sort((a, b) => a.label.localeCompare(b.label));

  // A filter that cannot narrow anything is not drawn (RF-240): «Propietario» needs both placements in the tab.
  const hasBothPlacements = accounts.some((a) => a.ownerUserId) && accounts.some((a) => !a.ownerUserId);

  // The entities present in this tab's accounts, named once each, sorted.
  const institutionOptions = Array.from(
    new Set(
      accounts
        .map((account) => account.institution)
        .filter((institution): institution is string => Boolean(institution)),
    ),
  ).sort((a, b) => a.localeCompare(b));

  // One section per type: what is held, the cards owed, the loans owed; an empty
  // one is left out. Built once per list, and the tiles read their figures from it.
  function sectionsOf(list: AccountRow[]): Section[] {
    const types: { key: Section["key"]; label: string; owes: boolean; has: (a: AccountRow) => boolean }[] = [
      { key: "accounts", label: t("sectionAccounts"), owes: false, has: (a) => a.kind === "asset" && a.subtype !== "receivable" },
      { key: "receivables", label: t("sectionReceivables"), owes: false, has: (a) => a.subtype === "receivable" },
      { key: "cards", label: t("sectionCards"), owes: true, has: (a) => a.kind === "liability" && a.subtype === "card" },
      { key: "loans", label: t("sectionLoans"), owes: true, has: (a) => a.kind === "liability" && a.subtype === "loan" },
    ];
    return types
      .map(({ has, ...type }) => ({ ...type, rows: list.filter(has) }))
      .filter((section) => section.rows.length > 0)
      .map((section) => ({ ...section, figures: sumByCurrency(section.rows) }));
  }

  // Inside a type the personal accounts and the fund's stay apart, as RF-60 had
  // them; a type that holds only one placement needs no split.
  function splitByPlacement(section: Section) {
    const personal = section.rows.filter((a) => a.ownerUserId);
    const group = section.rows.filter((a) => !a.ownerUserId);
    // Personal is what a list says nothing about; a list that is the fund's alone names the fund (RF-240).
    if (personal.length === 0) {
      return [{ key: section.key, label: groupName ?? tKey("common.fund"), rows: section.rows }];
    }
    if (group.length === 0) {
      return [{ key: section.key, label: "", rows: section.rows }];
    }
    return [
      { key: `${section.key}:personal`, label: t("ownerPersonal"), rows: personal },
      { key: `${section.key}:group`, label: groupName ?? tKey("common.fund"), rows: group },
    ];
  }

  // «Lo que tengo» is the sum of the asset rows on screen, nothing hidden. What other people owe the person is the
  // «Te deben» section below (a payer's credit and a friend «se le cobra» alike, RF-293): its own tile, so the net
  // reads what is had, less what is owed, plus what is owed to the person, as the screen shows each.
  function totalsOf(list: Section[]) {
    const owedToMe = owed.map((group) => ({ currency: group.currency as CurrencyCode, cents: group.totalCents }));
    const have = list.filter((x) => !x.owes).map((x) => ({ figures: x.figures, sign: 1 as const }));
    // The sections carry a debt with its minus; the «Lo que debo» tile states what is owed, so it reads the magnitude.
    const owe = list.filter((x) => x.owes).map((x) => ({ figures: x.figures, sign: -1 as const }));
    return (
      <StatTiles
        tiles={[
          { key: "have", label: t("kindAsset"), value: <Figures figures={mergeFigures(have)} /> },
          { key: "owe", label: t("kindLiability"), value: <Figures figures={mergeFigures(owe)} /> },
          ...(owedToMe.length === 0
            ? []
            : [{ key: "owed", label: tKey("owedToMe.title"), value: <Figures figures={owedToMe} /> }]),
          {
            key: "net",
            label: t("netLabel"),
            value: (
              <Figures
                figures={mergeFigures([
                  ...have,
                  { figures: owedToMe, sign: 1 as const },
                  ...owe.map((x) => ({ ...x, sign: 1 as const })),
                ])}
              />
            ),
          },
        ]}
      />
    );
  }

  const deskSections = sectionsOf(filteredAccounts);
  const phoneSections = sectionsOf(accounts);
  const names = new Map(accounts.map((account) => [account.id, account.name]));

  // The opening date is said on the first card that has it; a later card of the same date says only its figure.
  const openingDated = new Set<string>();
  const seenOn = new Set<string>();
  for (const section of phoneSections) {
    for (const part of splitByPlacement(section)) {
      for (const account of part.rows) {
        if (seenOn.has(account.initialBalanceOn)) continue;
        seenOn.add(account.initialBalanceOn);
        openingDated.add(account.id);
      }
    }
  }

  const pendingFor = (account: AccountRow) =>
    pendingSettlements.filter((movement) => movement.accountId === account.id);
  const withPending = filteredAccounts.filter(
    (account) => pendingFor(account).length > 0,
  );

  const addButton = (
    <Button type="button" onClick={() => setFormTarget("new")}>
      <Plus size={16} />
      {t("add")}
    </Button>
  );

  // One screen to count every account at once; offered where there is something to count.
  const reconcileAllLink = (
    <ButtonLink href="/settings/accounts/reconcile" variant="surface" color="gray">
      {t("reconcileAllOpen")}
    </ButtonLink>
  );

  // Add would create an active account, so the archived tab offers none, in
  // the header or in the empty state.
  const emptyState = archived ? (
    <EmptyState title={t("archivedEmpty")} />
  ) : (
    <EmptyState
      title={t("emptyTitle")}
      description={t("emptyDescription")}
      action={addButton}
    />
  );

  return (
    <Flex direction="column" gap="4">
      {/* The laptop's band, filters and table, and the phone's header, tabs and
          cards: exactly one set is displayed at any width. */}
      <Box display={{ initial: "none", lg: "block" }}>
        <Flex direction="column" gap="4">
          <ScreenHeader
            title={t("title")}
            meta={t("listMeta", { count: filteredAccounts.length })}
            actions={
              !archived && (
                <>
                  {accounts.length > 0 && reconcileAllLink}
                  <Button
                    type="button"
                    variant="surface"
                    color="gray"
                    onClick={() => setFormTarget("new")}
                  >
                    <Plus size={15} />
                    {t("add")}
                  </Button>
                </>
              )
            }
          />

          <FilterBar>
            <FilterSelect
              label={t("statusLabel")}
              value={archived ? "archived" : "active"}
              onValueChange={onTabChange}
              items={[
                { value: "active", label: t("activeTab") },
                { value: "archived", label: t("archivedTab") },
              ]}
              width={140}
            />
            {hasBothPlacements && (
              <FilterSelect
                label={t("ownerLabel")}
                value={ownerFilter}
                onValueChange={(value) =>
                  patchQuery({ owner: value === ANY ? null : value })
                }
                items={[
                  { value: ANY, label: t("allOwners") },
                  { value: "personal", label: t("ownerPersonal") },
                  { value: "group", label: t("ownerFund") },
                ]}
                width={170}
              />
            )}
            {institutionOptions.length > 1 && (
              <FilterSelect
                label={t("institutionLabel")}
                value={institutionFilter}
                onValueChange={(value) =>
                  patchQuery({ institution: value === ANY ? null : value })
                }
                items={[
                  { value: ANY, label: t("allInstitutions") },
                  ...institutionOptions.map((institution) => ({
                    value: institution,
                    label: institution,
                  })),
                ]}
                width={190}
              />
            )}
            {holderOptions.length > 0 && (
              <FilterSelect
                label={t("holderFilter")}
                value={holderFilter}
                onValueChange={(value) => patchQuery({ holder: value === ANY ? null : value })}
                items={[{ value: ANY, label: t("holderAny") }, ...holderOptions]}
                width={190}
              />
            )}
          </FilterBar>

          {!archived && deskSections.length > 0 && totalsOf(deskSections)}

          <AccountsTable
            stale={stale}
            names={names}
            sections={deskSections.flatMap((section) => {
              const parts = splitByPlacement(section);
              return parts.map((part) => ({
                key: part.key,
                label: part.label ? `${section.label} · ${part.label}` : section.label,
                rows: part.rows,
                aside: (
                  <Figures
                    figures={
                      parts.length === 1
                        ? section.figures
                        : sumByCurrency(part.rows)
                    }
                  />
                ),
              }));
            })}
            archived={archived}
            empty={
              accounts.length === 0 ? (
                emptyState
              ) : filteredAccounts.length === 0 ? (
                <EmptyState
                  title={t("filteredEmptyTitle")}
                  description={t("filteredEmptyDescription")}
                  action={
                    <Button
                      type="button"
                      mt="2"
                      onClick={() =>
                        patchQuery({ owner: null, institution: null, type: null })
                      }
                    >
                      {t("clearFilters")}
                    </Button>
                  }
                />
              ) : undefined
            }
            hasGroup={groupName !== null}
            onEdit={(account) => setFormTarget(account)}
            onReconcile={(account) => setReconcileTarget(account)}
            onChangeLimit={setLimitTarget}
            onArchive={(account) => setRowAction({ kind: "archive", account })}
            onRestore={(account) => setRowAction({ kind: "restore", account })}
            onDelete={(account) => setRowAction({ kind: "delete", account })}
            onHandOver={(account) => setRowAction({ kind: "handOver", account })}
          />

          {/* The table has no room for a purchase list, so each account that has
              one gets the card's own section beneath it. */}
          {withPending.map((account) => (
            <Card key={account.id}>
              <Flex direction="column" gap="3">
                <Text weight="medium">{account.name}</Text>
                <ForeignEstimates
                  account={account}
                  pending={pendingFor(account)}
                  onConfirm={setBilledTarget}
                />
              </Flex>
            </Card>
          ))}
        </Flex>
      </Box>

      <Box display={{ initial: "block", lg: "none" }}>
        <Flex direction="column" gap="4">
          <ScreenHeader
            title={t("title")}
            actions={
              !archived ? (
                <>
                  {accounts.length > 0 && reconcileAllLink}
                  {addButton}
                </>
              ) : undefined
            }
          />
          <SegmentedControl.Root
            value={archived ? "archived" : "active"}
            onValueChange={onTabChange}
          >
            <SegmentedControl.Item value="active">
              {t("activeTab")}
            </SegmentedControl.Item>
            <SegmentedControl.Item value="archived">
              {t("archivedTab")}
            </SegmentedControl.Item>
          </SegmentedControl.Root>

          {accounts.length === 0 ? (
            emptyState
          ) : (
            <>
              {!archived && totalsOf(phoneSections)}
              <Flex direction="column" gap="5">
                {phoneSections.map((section) => (
                  <Flex key={section.key} direction="column" gap="3">
                    <Flex justify="between" align="start" gap="3">
                      <Text size="2" weight="bold" color="gray">
                        {section.label}
                      </Text>
                      <Figures figures={section.figures} />
                    </Flex>
                    {splitByPlacement(section).map((part) => (
                      <Flex key={part.key} direction="column" gap="2">
                        {part.label && (
                          <Text size="1" weight="medium" color="gray">
                            {part.label}
                          </Text>
                        )}
                      {part.rows.map((account) => (
                        // A pocket reads under its parent, set in from it (RF-173).
                        <Box key={account.id} ml={account.parentAccountId ? "5" : "0"}>
                          <AccountCard
                            account={account}
                            stale={stale.has(account.id)}
                            names={names}
                            showOpeningDate={openingDated.has(account.id)}
                            archived={archived}
                            pending={pendingFor(account)}
                            onConfirm={setBilledTarget}
                            onEdit={() => setFormTarget(account)}
                            onReconcile={() => setReconcileTarget(account)}
                            onChangeLimit={() => setLimitTarget(account)}
                            onArchive={() => setRowAction({ kind: "archive", account })}
                            onRestore={() => setRowAction({ kind: "restore", account })}
                            onDelete={() => setRowAction({ kind: "delete", account })}
                            // Only a personal, live account of a caller who has a
                            // group has anywhere to go (RF-60, RF-61).
                            onHandOver={
                              groupName !== null &&
                              account.ownerUserId !== null &&
                              account.parentAccountId === null &&
                              !archived
                                ? () => setRowAction({ kind: "handOver", account })
                                : null
                            }
                          />
                        </Box>
                      ))}
                      </Flex>
                    ))}
                  </Flex>
                ))}
              </Flex>
            </>
          )}
        </Flex>
      </Box>

      {!archived && <OwedToMeSection owed={owed} />}

      <AccountFormDialog
        hasGroup={groupName !== null}
        open={formTarget !== null}
        onOpenChange={(open) => {
          if (!open) setFormTarget(null);
        }}
        account={formTarget === "new" ? undefined : (formTarget ?? undefined)}
        defaultSubtype={newSubtype ?? undefined}
        parentCandidates={accounts}
        members={members}
      />

      {billedTarget !== null && (
        <BilledAmountDialog
          target={billedTarget}
          onClose={() => setBilledTarget(null)}
        />
      )}

      {reconcileTarget !== null && (
        <ReconcileDialog
          account={reconcileTarget}
          open
          onOpenChange={(open) => {
            if (!open) setReconcileTarget(null);
          }}
        />
      )}

      {limitTarget !== null && (
        <CardLimitDialog
          open
          onOpenChange={(open) => {
            if (!open) setLimitTarget(null);
          }}
          card={{
            accountId: limitTarget.id,
            name: limitTarget.name,
            currency: isOfferedCurrency(limitTarget.settlementCurrency) ? limitTarget.settlementCurrency : BASE_CURRENCY,
            creditLimitCents: limitTarget.creditLimitCents ?? null,
          }}
        />
      )}

      {rowAction?.kind === "archive" && (
        <ConfirmDialog
          open
          onOpenChange={(open) => !open && setRowAction(null)}
          title={t("archiveTitle")}
          description={t("archiveDescription")}
          confirmLabel={tKey("common.archive")}
          cancelLabel={tKey("common.cancel")}
          tone="neutral"
          pending={archiveState.isPending}
          onConfirm={() =>
            archiveState.execute({ accountId: rowAction.account.id })
          }
        />
      )}

      {rowAction?.kind === "restore" && (
        <ConfirmDialog
          open
          onOpenChange={(open) => !open && setRowAction(null)}
          title={t("restoreTitle")}
          description={t("restoreDescription")}
          confirmLabel={tKey("common.restore")}
          cancelLabel={tKey("common.cancel")}
          tone="neutral"
          pending={restoreState.isPending}
          onConfirm={() =>
            restoreState.execute({ accountId: rowAction.account.id })
          }
        />
      )}

      {rowAction?.kind === "handOver" && (
        <ConfirmDialog
          open
          onOpenChange={(open) => !open && setRowAction(null)}
          title={t("handOverTitle")}
          description={t("handOverDescription")}
          confirmLabel={t("handOver")}
          cancelLabel={tKey("common.cancel")}
          tone="neutral"
          pending={handOverState.isPending}
          onConfirm={() =>
            handOverState.execute({ accountId: rowAction.account.id })
          }
        />
      )}

      {rowAction?.kind === "delete" && (
        <ConfirmDialog
          open
          onOpenChange={(open) => !open && setRowAction(null)}
          title={t("deleteTitle")}
          description={t("deleteDescription")}
          confirmLabel={tKey("common.delete")}
          cancelLabel={tKey("common.cancel")}
          pending={deleteState.isPending}
          onConfirm={() =>
            deleteState.execute({ accountId: rowAction.account.id })
          }
        />
      )}
    </Flex>
  );
}

function AccountCard({
  account,
  stale,
  names,
  showOpeningDate,
  archived,
  pending,
  onConfirm,
  onEdit,
  onReconcile,
  onChangeLimit,
  onArchive,
  onRestore,
  onDelete,
  onHandOver,
}: {
  account: AccountRow;
  stale: boolean;
  names: ReadonlyMap<string, string>;
  // Whether the opening line carries its date: it does not repeat on every card.
  showOpeningDate: boolean;
  archived: boolean;
  pending: AccountPendingSettlement[];
  onConfirm: (target: BilledTarget) => void;
  onEdit: () => void;
  onReconcile: () => void;
  onChangeLimit: () => void;
  onArchive: () => void;
  onRestore: () => void;
  onDelete: () => void;
  onHandOver: (() => void) | null;
}) {
  const t = useTranslations("accounts");
  const tKey = useTranslations();
  const format = useFormatter();

  // The query orders the settlement currency first (RF-121), so the lead figure
  // is the first entry and every other currency the account holds follows it.
  // A parent leads with the total of itself and its pockets and names its own part under it (RF-173).
  const [settlement, ...others] = account.totalBalances ?? account.balances;
  const freePart = freePartToShow(account.balances, account.totalBalances);

  return (
    <Card>
      <Flex direction="column" gap="3">
      <Flex justify="between" align="start" gap="3">
        <Flex direction="column" gap="1" flexGrow="1" minWidth="0">
          <Text weight="medium">
            {account.name}
          </Text>
          <AccountDetail account={account} />
          <PaidByLine account={account} />
          <FreePartWarning account={account} />
          <PocketShortfall
            account={account}
            parentName={account.parentAccountId ? (names.get(account.parentAccountId) ?? null) : null}
          />
          <MissingCupoLine
            missing={isCupoMissing(account, archived)}
            canWrite={account.canWrite}
            onOpen={onChangeLimit}
          />
          <StaleCountLine stale={stale} onReconcile={onReconcile} />
          {/* The settlement currency is the figure the card leads with, and each
              other currency the account holds sits under it naming itself: no
              line here is the sum of two currencies (RF-124).

              Signed: the section states the kind, but a balance below zero is
              an overdraft on an asset and what is owed on a liability (RF-114),
              and drawn as a magnitude it reads as money there is. */}
          <Flex direction="column" gap="1">
            {settlement && (
              <Flex align="center" gap="1" wrap="wrap">
                <Text size="2" color="gray">
                  {t("balanceLabel")}
                </Text>
                <Money
                  minor={settlement.balanceCents}
                  currency={settlement.currency}
                  tone="plain"
                />
              </Flex>
            )}
            {freePart && (
              <Flex align="center" gap="1" wrap="wrap">
                <Text size="2" color="gray">
                  {t("freePart")}
                </Text>
                <Money minor={freePart.balanceCents} currency={freePart.currency} tone="plain" />
              </Flex>
            )}
            {others.map((balance) => (
              <Text key={balance.currency} size="2" color="gray">
                {t.rich("balanceInCurrency", {
                  amount: () => (
                    <Money
                      minor={balance.balanceCents}
                      currency={balance.currency}
                      tone="plain"
                      size="inherit"
                    />
                  ),
                  currency: balance.currency,
                })}
              </Text>
            ))}
          </Flex>
          <Flex align="center" gap="1" wrap="wrap">
            <Text size="2" color="gray">
              {t("openingBalanceLabel")}
            </Text>
            <Text size="2" color="gray">
              {t.rich(showOpeningDate ? "openingBalanceRow" : "openingBalanceBare", {
                amount: () => (
                  <Money
                    minor={account.initialBalanceCents}
                    currency={account.settlementCurrency}
                    tone="plain"
                    size="inherit"
                    signed={false}
                  />
                ),
                date: format.dateTime(civilDateToDate(account.initialBalanceOn)),
              })}
            </Text>
          </Flex>
        </Flex>
        {/* Nothing here acts on another member's personal account. */}
        {!account.foreignOwner && (
          <DropdownMenu.Root>
            <DropdownMenu.Trigger>
              <IconButton
                type="button"
                variant="ghost"
                color="gray"
                size="3"
                aria-label={tKey("common.actionsFor", { name: account.name })}
              >
                <EllipsisVertical size={16} />
              </IconButton>
            </DropdownMenu.Trigger>
            <DropdownMenu.Content>
              {/* An archived account is read-only: the way back is all it offers,
                  and a mistake is corrected by restoring it first. */}
              {archived ? (
                <DropdownMenu.Item onSelect={onRestore}>
                  {tKey("common.restore")}
                </DropdownMenu.Item>
              ) : (
                <>
                  <DropdownMenu.Item onSelect={onEdit}>
                    {tKey("common.edit")}
                  </DropdownMenu.Item>
                  {account.canWrite && (
                    <DropdownMenu.Item onSelect={onReconcile}>
                      {t("reconcile")}
                    </DropdownMenu.Item>
                  )}
                  <DropdownMenu.Item onSelect={onArchive}>
                    {tKey("common.archive")}
                  </DropdownMenu.Item>
                  {onHandOver && (
                    <DropdownMenu.Item onSelect={onHandOver}>
                      {t("handOver")}
                    </DropdownMenu.Item>
                  )}
                </>
              )}
              <DropdownMenu.Item color="red" onSelect={onDelete}>
                {tKey("common.delete")}
              </DropdownMenu.Item>
            </DropdownMenu.Content>
          </DropdownMenu.Root>
        )}
      </Flex>
      {pending.length > 0 && (
        <>
          <Separator size="4" />
          <ForeignEstimates
            account={account}
            pending={pending}
            onConfirm={onConfirm}
          />
        </>
      )}
      </Flex>
    </Card>
  );
}

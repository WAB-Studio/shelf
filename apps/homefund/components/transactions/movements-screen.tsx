"use client";

import {
  createColumnHelper,
  createPaginatedRowModel,
  rowPaginationFeature,
  tableFeatures,
  useTable,
} from "@tanstack/react-table";
import {
  ArrowRightLeft,
  ChevronLeft,
  ChevronRight,
  Download,
  Plus,
  Search,
  SlidersHorizontal,
} from "lucide-react";
import { useFormatter, useLocale, useTranslations } from "next-intl";
import { useAction } from "next-safe-action/hooks";
import { toast } from "sonner";
import { Fragment, useState, type ReactNode } from "react";

import { markMovementReviewedAction } from "@/app/actions/recurring-rules";
import { deleteTransactionAction } from "@/app/actions/transactions";
import { useOwnerLabel } from "@/components/fund/owner-mark";
import {
  MovementForm,
  movementFormDialogWidth,
} from "@/components/transactions/movement-form";
import {
  MovementsFilterBar,
  type MovementsFilters,
  type MovementType,
} from "@/components/transactions/movements-filter-bar";
import {
  MovementsTable,
  type MovementTableRow,
} from "@/components/transactions/movements-table";
import { useMovementEntry } from "@/components/transactions/movement-entry-provider";
import {
  Box,
  Button,
  Card,
  PlainLink,
  Separator,
  CategoryTile,
  ColorSwatch,
  ConfirmDialog,
  Dialog,
  EmptyState,
  FilterField,
  FilterSearch,
  Flex,
  IconButton,
  Money,
  MovementRow,
  ScreenHeader,
  Select,
  StackedSegmentedControl,
  Text,
  VisuallyHidden,
  DateInput,
} from "@/components/ui";
import type { TransactionFormOptions } from "@/db/queries/transaction-form";
import type { TransactionListRow } from "@/db/queries/transactions";
import { usePathname, useRouter } from "@/i18n/navigation";
import { BASE_CURRENCY, type CurrencyCode } from "@/lib/currency";
import { addCivilDays, civilDateToDate, todayInBogota } from "@/lib/dates";
import {
  narrateTransfers,
  transferSidesById,
  type TransferNarration,
} from "@/lib/transactions/transfer-words";
import { accountNamesById, touchesForeignAccount } from "@/lib/fund/account-names";
import { categoryNamesById } from "@/lib/fund/category-names";
import { dayNet } from "@/lib/fund/glance";
import { useDraftTarget, useKeptFold } from "@/lib/kept-ui";
import { useActionErrorToast } from "@/lib/use-action-toast";
import { HOUSEHOLD_MAKER, MOVEMENT_SEARCH_MAX, NO_PERSON } from "@/lib/validation/transaction";

// A Radix Select item may not carry an empty value, so the "any" option rides
// this sentinel and maps back to null the moment it is picked.
const ANY = "all";
const PAGE_SIZE = 20;

// Paging is the only client model the list needs; every filter runs in Postgres,
// so no sorting or filtering feature is registered here.
const features = tableFeatures({
  rowPaginationFeature,
  paginatedRowModel: createPaginatedRowModel(),
});
const columnHelper = createColumnHelper<typeof features, TransactionListRow>();
const columns = columnHelper.columns([columnHelper.accessor("id", {})]);

// A run of rows that share one calendar day, under a Hoy/Ayer/explicit-date head.
type DayGroup = { key: string; label: string; rows: TransactionListRow[] };

/**
 * The filterable ledger: the filter row and the type chips rewrite the URL query
 * so a year of data is narrowed in Postgres and the view stays shareable (RNF-09,
 * RF-23, RF-89). The returned rows page through TanStack Table on the client,
 * then render as the dense table of the desktop design on a laptop and as day-grouped cards
 * on a phone. A filter combination with no match offers to clear them; a ledger
 * with nothing in it at all invites recording the first movement instead.
 * Money stays integer cents; the sign and the format are display only.
 */
export function MovementsScreen({
  rows,
  netNets,
  netMonthStart,
  options,
  filters,
  ruleName,
}: {
  rows: TransactionListRow[];
  // The headline net is over the screen's period, which is not the whole list:
  // the filtered dates, or the month `netMonthStart` opens when none is set.
  netNets: { currency: CurrencyCode; netCents: number }[];
  netMonthStart: string | null;
  options: TransactionFormOptions;
  filters: MovementsFilters;
  ruleName: string | null;
}) {
  const t = useTranslations("transactions");
  const tc = useTranslations("categories");
  const tKey = useTranslations();
  const format = useFormatter();
  const locale = useLocale();
  const pathname = usePathname();
  const router = useRouter();
  const onActionError = useActionErrorToast();
  const { openForm } = useMovementEntry();

  // A person is whom a movement was for (RF-242); the label filter offers the tags alone.
  const tagLabels = options.labels.filter((label) => label.kind === "tag");
  const personLabels = options.labels.filter((label) => label.kind === "person");

  const [showFilters, setShowFilters] = useKeptFold("movements.filters");
  // The row a menu opened a dialog over; the ledger holds it, so both dialogs
  // are mounted once for the whole page (RF-24).
  const [editingId, setEditingId] = useDraftTarget<string>(
    "movement-edit",
    null,
    { save: (id) => id, load: (id) => (rows.some((row) => row.id === id) ? id : null) },
  );
  const [removingId, setRemovingId] = useState<string | null>(null);

  const confirm = useAction(markMovementReviewedAction, {
    onSuccess: () => toast.success(t("confirmedToast")),
    onError: onActionError,
  });

  const remove = useAction(deleteTransactionAction, {
    onSuccess: () => setRemovingId(null),
    onError: onActionError,
  });

  const table = useTable(
    {
      features,
      data: rows,
      columns,
      initialState: { pagination: { pageIndex: 0, pageSize: PAGE_SIZE } },
    },
    (state) => ({ pagination: state.pagination }),
  );

  // A name and colour per account and per category id — children included — so a
  // row reads its title, subtitle and tile without a second lookup.
  const ownerLabel = useOwnerLabel();
  const accountNames = accountNamesById(
    options.accountDirectory,
    ownerLabel,
    (account, owner) => tKey("ownership.accountOf", { account, owner }),
  );
  const categoryNames = categoryNamesById(options.categories, (name) =>
    tc("scopedName", { name }),
  );
  // A transfer into a debt, or out of a payer's hidden account, reads as what happened (RF-272).
  const transfers = narrateTransfers(
    rows,
    transferSidesById(options.accountDirectory),
    accountNames,
    t,
  );
  const categoryColors = new Map<string, string | null>();
  for (const category of options.categories) {
    categoryColors.set(category.id, category.color);
    for (const child of category.children) {
      categoryColors.set(child.id, child.color);
    }
  }

  const today = todayInBogota();
  const shortDate = (value: string) =>
    format.dateTime(civilDateToDate(value), { day: "numeric", month: "short" });
  const otherFilters = Boolean(
    filters.type !== "all" ||
      filters.unreviewed ||
      filters.member ||
      filters.madeBy ||
      filters.account ||
      filters.category ||
      filters.label ||
      filters.person ||
      filters.rule ||
      filters.q,
  );
  const periodTitle = netMonthStart
    ? t("headlineNetMonth", {
        month: format.dateTime(civilDateToDate(netMonthStart), { month: "long", year: "numeric" }),
      })
    : filters.from && filters.to
      ? t("headlineNetRange", { from: shortDate(filters.from), to: shortDate(filters.to) })
      : filters.from
        ? t("headlineNetFrom", { from: shortDate(filters.from) })
        : t("headlineNetTo", { to: shortDate(filters.to ?? today) });
  // The figure follows every filter, so a narrowed list says so instead of passing for the month's net.
  const netTitle = otherFilters ? t("headlineFiltered", { title: periodTitle }) : periodTitle;
  const yesterday = addCivilDays(today, -1);

  function dayLabel(occurredAt: string): string {
    if (occurredAt === today) return t("today");
    if (occurredAt === yesterday) return t("yesterday");
    // The year only appears for a day outside the current one.
    return format.dateTime(civilDateToDate(occurredAt), {
      day: "numeric",
      month: "long",
      ...(occurredAt.slice(0, 4) === today.slice(0, 4) ? {} : { year: "numeric" }),
    });
  }

  // The rows arrive ordered by day descending, so one pass opens a new group on
  // each day change and keeps that order.
  const pageRows = table.getPaginatedRowModel().rows.map((row) => row.original);
  const groups: DayGroup[] = [];
  for (const row of pageRows) {
    const current = groups.at(-1);
    if (current && current.key === row.occurredAt) {
      current.rows.push(row);
    } else {
      groups.push({
        key: row.occurredAt,
        label: dayLabel(row.occurredAt),
        rows: [row],
      });
    }
  }

  // The description a person wrote wins the ledger's widest column; without one
  // the row falls back to what names it (RF-69).
  const tableRows: MovementTableRow[] = pageRows.map((row) => ({
    id: row.id,
    occurredAt: row.occurredAt,
    title: row.description || rowTitle(row, categoryNames, t, transfers),
    category: rowCategory(row, categoryNames, categoryColors),
    account: rowSubtitle(row, accountNames, t, transfers) ?? "",
    labels: row.labels.map((label) => label.name),
    amountMinor:
      row.reconciliationId !== null && row.toAccountId === null
        ? -row.amountCents
        : row.amountCents,
    currency: row.currency,
    tone: rowTone(row),
    adjustment: row.reconciliationId !== null,
    foreign: touchesForeignAccount(row, options.accountDirectory),
    auto: row.recurringRuleId !== null,
    unconfirmed: row.recurringRuleId !== null && row.reviewedAt === null,
  }));

  // A transfer moves money between the caller's own accounts, so it moves the net
  // by nothing (RF-19). One net per currency, and no figure that adds two of them
  // (RF-124); each spans the screen's period (`netNets`), not just this page.
  const netByCurrency = new Map<CurrencyCode, number>(
    netNets.map(({ currency, netCents }) => [currency, netCents]),
  );
  const nets: [CurrencyCode, number][] =
    netByCurrency.size === 0
      ? [[BASE_CURRENCY, 0]]
      : [...netByCurrency].sort(([a], [b]) => a.localeCompare(b));

  const filtersActive =
    filters.type !== "all" ||
    filters.unreviewed ||
    Boolean(
      filters.from ||
      filters.to ||
      filters.member ||
      filters.madeBy ||
      filters.account ||
      filters.category ||
      filters.label ||
      filters.person ||
      filters.rule ||
      filters.q,
    );

  // Only the well-formed values ride the query; a cleared field drops its key so
  // the URL never carries an empty parameter.
  function toQuery(next: MovementsFilters): Record<string, string> {
    const query: Record<string, string> = {};
    if (next.type !== "all") query.type = next.type;
    if (next.from) query.from = next.from;
    if (next.to) query.to = next.to;
    if (next.member) query.member = next.member;
    if (next.madeBy) query.madeBy = next.madeBy;
    if (next.account) query.account = next.account;
    if (next.category) query.category = next.category;
    if (next.label) query.label = next.label;
    if (next.person) query.person = next.person;
    if (next.unreviewed) query.unreviewed = "1";
    if (next.rule) query.rule = next.rule;
    if (next.q) query.q = next.q;
    return query;
  }

  function updateFilters(next: MovementsFilters) {
    // Search text rewrites the entry it came from, so a typed word never fills the back button.
    const href = { pathname, query: toQuery(next) };
    if (next.q !== filters.q) router.replace(href, { scroll: false });
    else router.push(href, { scroll: false });
  }

  function patchFilters(patch: Partial<MovementsFilters>) {
    updateFilters({ ...filters, ...patch });
  }

  function clearFilters() {
    router.push({ pathname, query: {} }, { scroll: false });
  }

  // The download route parses the same schema this screen writes to the URL, so
  // the sheet holds exactly the rows the table is showing (RF-118, RF-142).
  const exportQuery = new URLSearchParams(toQuery(filters));
  exportQuery.set("entities", "transactions");
  const exportHref = `/${locale}/settings/data/export?${exportQuery.toString()}`;

  // `framed` is the table's slot: its frame spaces it, so only the phone's copy carries its own.
  function emptyState(framed: boolean) {
    if (filtersActive) {
      return (
        <EmptyState
          variant={framed ? undefined : "filtered"}
          icon={<Search size={40} strokeWidth={1.6} />}
          title={t("filteredEmptyTitle")}
          description={t("filteredEmptyDescription")}
          action={
            <Button type="button" mt="2" onClick={clearFilters}>
              {t("clearFilters")}
            </Button>
          }
        />
      );
    }

    // Nothing is filtered, so nothing here names a filter: the ledger is empty
    // because no movement has been recorded yet (FLOWS §9).
    return (
      <EmptyState
        icon={<ArrowRightLeft size={40} strokeWidth={1.6} />}
        title={t("emptyTitle")}
        action={
          <Button type="button" size="3" mt="2" onClick={openForm}>
            <Plus size={18} strokeWidth={2.2} />
            {t("quickTitle")}
          </Button>
        }
      />
    );
  }

  const removingPayment =
    rows.find((row) => row.id === removingId)?.settledPlannedPayment ?? null;
  const editing = rows.find((row) => row.id === editingId) ?? null;

  // The picker's candidates for the row under edit (RF-132): the caller's recent
  // movements, with the row's own cause named too when the filters that built
  // this page already hold it — no read of its own either way.
  const editingCauseOptions = causeOptionsFor(
    editing,
    rows,
    options.recentMovements,
  );

  return (
    <Flex direction="column" gap="4">
      {/* The laptop's band, filter row and table, and the phone's header, chips
          and panel: exactly one set is displayed at any width. */}
      <Box display={{ initial: "none", lg: "block" }}>
        <ScreenHeader
          title={t("listTitle")}
          figure={
            filters.type === "adjustment" || nets.length === 0 ? undefined : (
              <>
                {netTitle}{" "}
                {nets.map(([currency, net], index) => (
                  <span key={currency}>
                    {index > 0 && " · "}
                    <Money
                      minor={net}
                      currency={currency}
                      tone={net < 0 ? "expense" : "income"}
                      size="inherit"
                    />
                  </span>
                ))}
              </>
            )
          }
          actions={
            rows.length > 0 && (
              <Button asChild variant="surface" color="gray">
                <a href={exportHref}>
                  <Download size={15} />
                  {t("export")}
                </a>
              </Button>
            )
          }
        />
      </Box>

      <Box display={{ initial: "none", lg: "block" }}>
        <MovementsFilterBar
          filters={filters}
          options={options}
          ruleName={ruleName}
          onChange={updateFilters}
        />
      </Box>

      <Box display={{ initial: "block", lg: "none" }}>
        <Flex direction="column" gap="4">
          <ScreenHeader
            title={t("listTitle")}
            figure={
              filters.type === "adjustment" || nets.length === 0 ? undefined : (
                <>
                  {netTitle}{" "}
                  {nets.map(([currency, net], index) => (
                    <span key={currency}>
                      {index > 0 && " · "}
                      <Money
                        minor={net}
                        currency={currency}
                        tone={net < 0 ? "expense" : "income"}
                        size="inherit"
                      />
                    </span>
                  ))}
                </>
              )
            }
            actions={
              <IconButton
                type="button"
                variant={showFilters || filtersActive ? "soft" : "ghost"}
                color="gray"
                size="3"
                aria-label={t("filtersLabel")}
                aria-expanded={showFilters}
                onClick={() => setShowFilters(!showFilters)}
              >
                <SlidersHorizontal size={18} />
              </IconButton>
            }
          />

          <FilterSearch
            label={t("searchLabel")}
            placeholder={t("searchPlaceholder")}
            value={filters.q ?? ""}
            onValueChange={(value) => patchFilters({ q: value || null })}
            maxLength={MOVEMENT_SEARCH_MAX}
          />

          {/* Five kinds do not fit one line on a phone, and Radix's own root
              refuses to shrink under them: stacked, each kind is a row of its
              own until the pane is wide enough to hold the five side by side. */}
          <StackedSegmentedControl.Root
            wrap
            value={filters.type}
            onValueChange={(value) =>
              patchFilters({ type: value as MovementType })
            }
          >
            <StackedSegmentedControl.Item value="all">
              {t("filterAll")}
            </StackedSegmentedControl.Item>
            <StackedSegmentedControl.Item value="expense">
              {t("filterExpenses")}
            </StackedSegmentedControl.Item>
            <StackedSegmentedControl.Item value="income">
              {t("filterIncome")}
            </StackedSegmentedControl.Item>
            <StackedSegmentedControl.Item value="transfer">
              {t("filterTransfers")}
            </StackedSegmentedControl.Item>
            <StackedSegmentedControl.Item value="adjustment">
              {t("filterAdjustments")}
            </StackedSegmentedControl.Item>
          </StackedSegmentedControl.Root>

          {showFilters && (
            <Card>
              <Flex direction="column" gap="3">
                <Flex gap="3" wrap="wrap">
                  <FilterField caps label={t("rangeFrom")}>
                    {(id) => (
                      <DateInput
                        filter
                        id={id}
                        value={filters.from ?? ""}
                        onChange={(event) =>
                          patchFilters({ from: event.target.value || null })
                        }
                      />
                    )}
                  </FilterField>
                  <FilterField caps label={t("rangeTo")}>
                    {(id) => (
                      <DateInput
                        filter
                        id={id}
                        value={filters.to ?? ""}
                        onChange={(event) =>
                          patchFilters({ to: event.target.value || null })
                        }
                      />
                    )}
                  </FilterField>
                </Flex>

                <FilterField caps label={t("accountLabel")}>
                  {(id) => (
                    <Select.Root
                      value={filters.account ?? ANY}
                      onValueChange={(value) =>
                        patchFilters({ account: value === ANY ? null : value })
                      }
                    >
                      <Select.Trigger id={id} />
                      <Select.Content position="popper">
                        <Select.Item value={ANY}>
                          {t("allAccounts")}
                        </Select.Item>
                        {options.accounts.map((account) => (
                          <Select.Item key={account.id} value={account.id}>
                            {account.name}
                          </Select.Item>
                        ))}
                      </Select.Content>
                    </Select.Root>
                  )}
                </FilterField>

                <FilterField caps label={t("categoryLabel")}>
                  {(controlId) => (
                    <Select.Root
                      value={filters.category ?? ANY}
                      onValueChange={(value) =>
                        patchFilters({ category: value === ANY ? null : value })
                      }
                    >
                      <Select.Trigger id={controlId} />
                      <Select.Content position="popper">
                        <Select.Item value={ANY}>
                          {t("allCategories")}
                        </Select.Item>
                        {[...categoryNames].map(([id, name]) => (
                          <Select.Item key={id} value={id}>
                            {name}
                          </Select.Item>
                        ))}
                      </Select.Content>
                    </Select.Root>
                  )}
                </FilterField>

                {/* The ledger spans both scopes, so the read filter offers every
                    label — unlike the write pickers, which narrow to one (RF-89). */}
                {tagLabels.length > 0 && (
                  <FilterField caps label={t("labelFilterLabel")}>
                    {(id) => (
                      <Select.Root
                        value={filters.label ?? ANY}
                        onValueChange={(value) =>
                          patchFilters({ label: value === ANY ? null : value })
                        }
                      >
                        <Select.Trigger id={id} />
                        <Select.Content position="popper">
                          <Select.Item value={ANY}>
                            {t("allLabels")}
                          </Select.Item>
                          {tagLabels.map((label) => (
                            <Select.Item key={label.id} value={label.id}>
                              <Flex as="span" align="center" gap="2">
                                {/* `color` is a nullable column; a label stored
                                    without one keeps its name. */}
                                {label.color && (
                                  <ColorSwatch color={label.color} />
                                )}
                                {label.name}
                              </Flex>
                            </Select.Item>
                          ))}
                        </Select.Content>
                      </Select.Root>
                    )}
                  </FilterField>
                )}

                {personLabels.length > 0 && (
                  <FilterField caps label={t("forPersonLabel")}>
                    {(id) => (
                      <Select.Root
                        value={filters.person ?? ANY}
                        onValueChange={(value) =>
                          patchFilters({ person: value === ANY ? null : value })
                        }
                      >
                        <Select.Trigger id={id} />
                        <Select.Content position="popper">
                          <Select.Item value={ANY}>{t("allPersons")}</Select.Item>
                          <Select.Item value={NO_PERSON}>{t("forPersonNone")}</Select.Item>
                          {personLabels.map((person) => (
                            <Select.Item key={person.id} value={person.id}>
                              {person.name}
                            </Select.Item>
                          ))}
                        </Select.Content>
                      </Select.Root>
                    )}
                  </FilterField>
                )}

                {options.members.length > 0 && (
                  <FilterField caps label={t("createdBy")}>
                    {(id) => (
                      <Select.Root
                        value={filters.member ?? ANY}
                        onValueChange={(value) =>
                          patchFilters({ member: value === ANY ? null : value })
                        }
                      >
                        <Select.Trigger id={id} />
                        <Select.Content position="popper">
                          <Select.Item value={ANY}>
                            {t("allMembers")}
                          </Select.Item>
                          {options.members.map((member) => (
                            <Select.Item
                              key={member.userId}
                              value={member.userId}
                            >
                              {member.name}
                            </Select.Item>
                          ))}
                        </Select.Content>
                      </Select.Root>
                    )}
                  </FilterField>
                )}

                {options.fundMembers.length > 0 && (
                  <FilterField caps label={t("madeByLabel")}>
                    {(id) => (
                      <Select.Root
                        value={filters.madeBy ?? ANY}
                        onValueChange={(value) =>
                          patchFilters({ madeBy: value === ANY ? null : value })
                        }
                      >
                        <Select.Trigger id={id} />
                        <Select.Content position="popper">
                          <Select.Item value={ANY}>{t("allMembers")}</Select.Item>
                          <Select.Item value={HOUSEHOLD_MAKER}>{t("madeByNone")}</Select.Item>
                          {[...options.fundMembers, ...options.formerMembers].map((member) => (
                            <Select.Item key={member.id} value={member.id}>
                              {member.name}
                            </Select.Item>
                          ))}
                        </Select.Content>
                      </Select.Root>
                    )}
                  </FilterField>
                )}

                {filtersActive && (
                  <Button
                    type="button"
                    variant="soft"
                    color="gray"
                    onClick={clearFilters}
                  >
                    {t("clearFilters")}
                  </Button>
                )}
              </Flex>
            </Card>
          )}
        </Flex>
      </Box>

      {/* Both shapes stay mounted and one is displayed: the laptop keeps the
          ledger's frame and headers with the empty state inside them, the phone
          drops straight to the state. */}
      <Box display={{ initial: "none", lg: "block" }}>
        <MovementsTable
          rows={tableRows}
          page={table.state.pagination.pageIndex + 1}
          pageSize={PAGE_SIZE}
          total={rows.length}
          empty={emptyState(true)}
          onPrev={() => table.previousPage()}
          onNext={() => table.nextPage()}
          onEdit={setEditingId}
          onDelete={setRemovingId}
          onConfirm={(id) => confirm.execute({ transactionId: id })}
        />
      </Box>

      <Box display={{ initial: "block", lg: "none" }}>
        {rows.length === 0 ? (
          emptyState(false)
        ) : (
          <Flex direction="column" gap="5">
            {groups.map((group) => (
              <Card key={group.key}>
                <Flex direction="column" gap="3">
                  <Flex justify="between" align="baseline" gap="3">
                    <Text size="1" weight="bold" color="gray">
                      {group.label.toUpperCase()}
                    </Text>
                    <Text size="2" color="gray">
                      {dayNet(group.rows).map(([currency, net], index) => (
                        <span key={currency}>
                          {index > 0 && " · "}
                          <Money
                            minor={net}
                            currency={currency as CurrencyCode}
                            tone="plain"
                            signed="always"
                            size="inherit"
                          />
                        </span>
                      ))}
                    </Text>
                  </Flex>
                  {group.rows.map((row) => (
                    <Fragment key={row.id}>
                      <Separator size="4" />
                      <MovementCard
                        row={row}
                        title={row.description || rowTitle(row, categoryNames, t, transfers)}
                        subtitle={
                          row.description
                            ? [
                                rowTitle(row, categoryNames, t, transfers),
                                rowSubtitle(row, accountNames, t, transfers),
                              ]
                                .filter(Boolean)
                                .join(" · ")
                            : rowSubtitle(row, accountNames, t, transfers)
                        }
                        color={rowColor(row, categoryColors)}
                        categoryName={rowTitle(row, categoryNames, t, transfers)}
                        amount={
                          row.reconciliationId !== null ? (
                            <Money
                              minor={
                                row.toAccountId !== null
                                  ? row.amountCents
                                  : -row.amountCents
                              }
                              currency={row.currency}
                              tone="transfer"
                              signed="always"
                              size="inherit"
                            />
                          ) : (
                            <Money
                              minor={row.amountCents}
                              currency={row.currency}
                              tone={rowTone(row)}
                              size="inherit"
                            />
                          )
                        }
                        badge={
                          row.pocketCover
                            ? t("pocketCoverBadge")
                            : row.recurringRuleId !== null
                              ? t("autoBadge")
                              : undefined
                        }
                        caused={
                          row.causedByTransactionId !== null && !row.pocketCover
                            ? t("causedBadge")
                            : undefined
                        }
                      />
                    </Fragment>
                  ))}
                </Flex>
              </Card>
            ))}

            {table.getPageCount() > 1 && (
              <Flex justify="between" align="center" gap="3">
                <Button
                  type="button"
                  variant="soft"
                  color="gray"
                  disabled={!table.getCanPreviousPage()}
                  onClick={() => table.previousPage()}
                >
                  <ChevronLeft size={16} />
                  {t("previousPage")}
                </Button>
                <Text size="2" color="gray">
                  {t("pageStatus", {
                    page: table.state.pagination.pageIndex + 1,
                    pages: table.getPageCount(),
                  })}
                </Text>
                <Button
                  type="button"
                  variant="soft"
                  color="gray"
                  disabled={!table.getCanNextPage()}
                  onClick={() => table.nextPage()}
                >
                  {t("nextPage")}
                  <ChevronRight size={16} />
                </Button>
              </Flex>
            )}
          </Flex>
        )}
      </Box>

      <Dialog.Root
        open={editing !== null}
        onOpenChange={(open) => !open && setEditingId(null)}
      >
        <Dialog.Content maxWidth={movementFormDialogWidth}>
          {/* The form carries its own heading; the title stays for the a11y tree. */}
          <VisuallyHidden>
            <Dialog.Title>{t("editTitle")}</Dialog.Title>
          </VisuallyHidden>
          {/* Closing unmounts the content, so the form reseeds on each open. */}
          {editing && (
            <MovementForm
              mode="edit"
              options={options}
              movement={editing}
              causedByTransactionId={editing.causedByTransactionId}
              causeOptions={editingCauseOptions}
              keepAs="movement-edit"
              onDone={() => setEditingId(null)}
            />
          )}
        </Dialog.Content>
      </Dialog.Root>

      <ConfirmDialog
        open={removingId !== null}
        onOpenChange={(open) => !open && setRemovingId(null)}
        title={t("deleteTitle")}
        description={
          removingPayment
            ? removingPayment.description
              ? t("deleteSettlesPayment", { name: removingPayment.description })
              : t("deleteSettlesPaymentUnnamed")
            : t("deleteDescription")
        }
        confirmLabel={t("delete")}
        cancelLabel={tKey("common.cancel")}
        pending={remove.isPending}
        onConfirm={() =>
          removingId && remove.execute({ transactionId: removingId })
        }
      />
    </Flex>
  );
}

// The cause picker's candidates for the row under edit (RF-132): the caller's
// recent movements, with the row's own cause named too when the current filters
// already hold it — the picker would otherwise show the id and no words for it.
function causeOptionsFor(
  editing: TransactionListRow | null,
  rows: TransactionListRow[],
  recentMovements: TransactionListRow[],
): TransactionListRow[] {
  const causeId = editing?.causedByTransactionId ?? null;
  if (causeId === null || recentMovements.some((row) => row.id === causeId)) {
    return recentMovements;
  }
  const known = rows.find((row) => row.id === causeId);
  return known ? [known, ...recentMovements] : recentMovements;
}

// A transfer names no category, so its title is the fixed kind word; an income or
// expense reads its first split's category (RF-19).
function rowTitle(
  row: TransactionListRow,
  categoryNames: Map<string, string>,
  t: ReturnType<typeof useTranslations>,
  transfers: Map<string, TransferNarration>,
): string {
  if (row.reconciliationId !== null) return t("kindAdjustment");
  if (row.kind === "transfer") return transfers.get(row.id)?.title ?? t("kindTransfer");
  const first = row.splits[0]?.categoryId;
  const fallback = row.kind === "income" ? t("kindIncome") : t("kindExpense");
  return (first && categoryNames.get(first)) || fallback;
}

// A transfer reads "origin → destination"; an income names its destination, an
// expense its source.
function rowSubtitle(
  row: TransactionListRow,
  accountNames: Map<string, string>,
  t: ReturnType<typeof useTranslations<"transactions">>,
  transfers: Map<string, TransferNarration>,
): string | undefined {
  const account = accountOfRow(row, accountNames, transfers);
  // Who made it comes first: it is what a person scans a household ledger for (RF-182).
  const parts = [
    row.madeByName,
    account,
    row.splits.length > 1 ? t("linesCount", { count: row.splits.length }) : null,
    // A quiet tag, never part of the description (RF-242).
    row.forPerson ? t(row.kind === "income" ? "fromPersonTag" : "forPersonTag", { name: row.forPerson.name }) : null,
  ].filter(Boolean);
  return parts.length > 0 ? parts.join(" · ") : undefined;
}

function accountOfRow(
  row: TransactionListRow,
  accountNames: Map<string, string>,
  transfers: Map<string, TransferNarration>,
): string | undefined {
  if (row.reconciliationId !== null) {
    const accountId = row.toAccountId ?? row.fromAccountId;
    return (accountId && accountNames.get(accountId)) ?? undefined;
  }
  if (row.kind === "transfer") {
    const narrated = transfers.get(row.id);
    if (narrated) return narrated.account;
    const from =
      (row.fromAccountId && accountNames.get(row.fromAccountId)) ?? "";
    const to = (row.toAccountId && accountNames.get(row.toAccountId)) ?? "";
    return `${from} → ${to}`;
  }
  const accountId = row.kind === "income" ? row.toAccountId : row.fromAccountId;
  return (accountId && accountNames.get(accountId)) ?? undefined;
}

function rowColor(
  row: TransactionListRow,
  categoryColors: Map<string, string | null>,
): string | null {
  if (row.reconciliationId !== null || row.kind === "transfer") return null;
  const first = row.splits[0]?.categoryId;
  return (first && categoryColors.get(first)) ?? null;
}

// The table's own category cell: the name and the dot beside it, or nothing at
// all for a transfer, which carries no split to read one from (RF-69).
function rowCategory(
  row: TransactionListRow,
  categoryNames: Map<string, string>,
  categoryColors: Map<string, string | null>,
): { name: string; color: string | null } | null {
  if (row.reconciliationId !== null || row.kind === "transfer") return null;
  const first = row.splits[0]?.categoryId;
  const name = first && categoryNames.get(first);
  return name ? { name, color: categoryColors.get(first) ?? null } : null;
}

// The union both `Money` and `MovementRow` accept, so the phone's card and the
// table's row read one derivation of the kind (RF-18).
function rowTone(row: TransactionListRow): "income" | "transfer" | "expense" {
  if (row.reconciliationId !== null) return "transfer";
  if (row.kind === "income") return "income";
  if (row.kind === "transfer") return "transfer";
  return "expense";
}

function MovementCard({
  row,
  title,
  subtitle,
  color,
  categoryName,
  amount,
  badge,
  caused,
}: {
  row: TransactionListRow;
  title: string;
  subtitle?: string;
  color: string | null;
  categoryName: string;
  amount: ReactNode;
  badge?: string;
  caused?: string;
}) {
  return (
    <PlainLink href={`/movements/${row.id}`}>
      <MovementRow
        tile={
          <CategoryTile
            color={color}
            name={categoryName}
            transfer={row.kind === "transfer" || row.reconciliationId !== null}
          />
        }
        title={title}
        subtitle={subtitle}
        amount={amount}
        tone={rowTone(row)}
        badge={badge}
        caused={caused}
      />
    </PlainLink>
  );
}

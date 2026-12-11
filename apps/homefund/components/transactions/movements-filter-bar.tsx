"use client";

import { useId } from "react";
import { useFormatter, useTranslations } from "next-intl";

import { useOwnerLabel } from "@/components/fund/owner-mark";
import { useKeptFold } from "@/lib/kept-ui";
import { accountNamesById } from "@/lib/fund/account-names";
import {
  Button,
  FilterBar,
  FilterChip,
  FilterDate,
  FilterSearch,
  FilterSelect,
} from "@/components/ui";
import type { TransactionFormOptions } from "@/db/queries/transaction-form";
import { civilDateToDate } from "@/lib/dates";
import { categoryNamesById } from "@/lib/fund/category-names";
import {
  HOUSEHOLD_MAKER,
  MOVEMENT_SEARCH_MAX,
  NO_PERSON,
  type MovementTypeValue,
} from "@/lib/validation/transaction";

// The type filter's value, mirrored one-to-one onto the `?type=` query and, on
// the server, onto the movement's generated kind (RF-19, RF-23).
export type MovementType = MovementTypeValue;

export type MovementsFilters = {
  type: MovementType;
  from: string | null;
  to: string | null;
  member: string | null;
  // «Lo hizo» (RF-182): a fund member id.
  madeBy: string | null;
  account: string | null;
  category: string | null;
  label: string | null;
  // «Para quién» (RF-242): a person's id, or `nobody`.
  person: string | null;
  // The deep-link flag: kept through any other change so the filtered view stays
  // put until the user clears it (RF-31).
  unreviewed: boolean;
  // The recurring rule that generated a row, entered by link from that rule's
  // own menu (RF-127).
  rule: string | null;
  // Text matched against the description, and the amount when it is a figure (RF-199).
  q: string | null;
};

// A Radix Select item may not carry an empty value, so the "any" option rides
// this sentinel and maps back to null the moment it is picked.
const ANY = "all";

// One narrowing already applied, named by the value it holds and paired with the
// patch that drops it.
type ActiveChip = {
  key: string;
  label: string;
  clear: Partial<MovementsFilters>;
};

/**
 * The laptop's filter row (RF-23, RF-89, RF-31): the search and a «Filtros · N»
 * button that opens a labelled control per filter, then a chip per narrowing
 * already applied. The controls start folded (redesign board); the chips stay. Nothing is stored here — the caller
 * receives a whole new filter set and writes it to the URL, so a filtered view
 * stays shareable and the rows are narrowed in Postgres.
 */
export function MovementsFilterBar({
  filters,
  options,
  ruleName,
  onChange,
}: {
  filters: MovementsFilters;
  options: TransactionFormOptions;
  ruleName: string | null;
  onChange: (next: MovementsFilters) => void;
}) {
  const t = useTranslations("transactions");
  const tc = useTranslations("categories");
  const tKey = useTranslations();
  const format = useFormatter();

  const [open, setOpen] = useKeptFold("movements.filterBar");
  const panelId = useId();

  function set(patch: Partial<MovementsFilters>) {
    onChange({ ...filters, ...patch });
  }

  // A subcategory rides beside its parent, so one flat list serves both the
  // select and the chip that names the pick.
  const categories = [
    ...categoryNamesById(options.categories, (name) =>
      tc("scopedName", { name }),
    ),
  ].map(([id, name]) => ({ id, name }));

  // Fund first, then the person's own; the select puts each under a heading when both
  // scopes hold categories, so two that share a name read apart.
  const itemsOf = (scope: "group" | "personal") =>
    options.categories
      .filter((node) => node.scope === scope)
      .flatMap((node) => [node, ...node.children])
      .map((one) => ({ value: one.id, label: one.name }));

  const ownerLabel = useOwnerLabel();
  const accountNames = accountNamesById(
    options.accountDirectory,
    ownerLabel,
    (account, owner) => tKey("ownership.accountOf", { account, owner }),
  );

  const types: { value: MovementType; label: string }[] = [
    { value: "all", label: t("filterAll") },
    { value: "expense", label: t("filterExpenses") },
    { value: "income", label: t("filterIncome") },
    { value: "transfer", label: t("filterTransfers") },
    { value: "adjustment", label: t("filterAdjustments") },
  ];

  function chipDate(value: string, key: "chipFrom" | "chipTo"): string {
    return t(key, {
      date: format.dateTime(civilDateToDate(value), {
        day: "numeric",
        month: "short",
        year: "numeric",
      }),
    });
  }

  const tags = options.labels.filter((label) => label.kind === "tag");
  const persons = options.labels.filter((label) => label.kind === "person");

  const named = (list: { id: string; name: string }[], id: string) =>
    list.find((one) => one.id === id)?.name ?? id;

  const chips: ActiveChip[] = [];
  if (filters.type !== "all") {
    chips.push({
      key: "type",
      label:
        types.find((one) => one.value === filters.type)?.label ?? filters.type,
      clear: { type: "all" },
    });
  }
  if (filters.account) {
    chips.push({
      key: "account",
      label: accountNames.get(filters.account) ?? filters.account,
      clear: { account: null },
    });
  }
  if (filters.category) {
    chips.push({
      key: "category",
      label: named(categories, filters.category),
      clear: { category: null },
    });
  }
  if (filters.label) {
    chips.push({
      key: "label",
      label: named(options.labels, filters.label),
      clear: { label: null },
    });
  }
  if (filters.person) {
    chips.push({
      key: "person",
      label: `${t("forPersonLabel")}: ${
        filters.person === NO_PERSON ? t("forPersonNone") : named(options.labels, filters.person)
      }`,
      clear: { person: null },
    });
  }
  if (filters.member) {
    const member = options.members.find((one) => one.userId === filters.member);
    chips.push({
      key: "member",
      label: member?.name ?? filters.member,
      clear: { member: null },
    });
  }
  if (filters.madeBy) {
    const maker = [...options.fundMembers, ...options.formerMembers].find((one) => one.id === filters.madeBy);
    chips.push({
      key: "madeBy",
      label: `${t("madeByLabel")}: ${
        filters.madeBy === HOUSEHOLD_MAKER ? t("madeByNone") : (maker?.name ?? t("madeByUnknown"))
      }`,
      clear: { madeBy: null },
    });
  }
  if (filters.from) {
    chips.push({
      key: "from",
      label: chipDate(filters.from, "chipFrom"),
      clear: { from: null },
    });
  }
  if (filters.to) {
    chips.push({
      key: "to",
      label: chipDate(filters.to, "chipTo"),
      clear: { to: null },
    });
  }
  // The dashboard's deep link is the only way this one is ever set, so the chip
  // is also the only way back out of it (RF-31).
  if (filters.unreviewed) {
    chips.push({
      key: "unreviewed",
      label: t("unreviewedFilter"),
      clear: { unreviewed: false },
    });
  }
  // A rule's own row is the only way in, so the chip is the only way out — no
  // selector lists every rule, which would cost a round trip on every load.
  if (filters.rule) {
    chips.push({
      key: "rule",
      label: ruleName ?? t("ruleFilter"),
      clear: { rule: null },
    });
  }

  return (
    <>
      <FilterBar
        chips={
          chips.length > 0 &&
          chips.map((chip) => (
            <FilterChip key={chip.key} label={chip.label} active onRemove={() => set(chip.clear)} />
          ))
        }
      >
        <FilterSearch
          label={t("searchLabel")}
          placeholder={t("searchPlaceholder")}
          value={filters.q ?? ""}
          onValueChange={(value) => set({ q: value || null })}
          maxLength={MOVEMENT_SEARCH_MAX}
          width={380}
        />
        <Button
          type="button"
          variant={open || chips.length > 0 ? "soft" : "surface"}
          color="gray"
          aria-expanded={open}
          aria-controls={panelId}
          onClick={() => setOpen(!open)}
        >
          {t("filtersCount", { count: chips.length })}
        </Button>
      </FilterBar>

      <div id={panelId} hidden={!open}>
        <FilterBar grid>
          <FilterSelect
            label={t("typeLabel")}
            value={filters.type}
            onValueChange={(value) => set({ type: value as MovementType })}
            items={types}
          />

          <FilterSelect
            label={t("accountLabel")}
            value={filters.account ?? ANY}
            onValueChange={(value) =>
              set({ account: value === ANY ? null : value })
            }
            items={[
              { value: ANY, label: t("allAccounts") },
              ...options.accounts.map((account) => ({
                value: account.id,
                label: accountNames.get(account.id) ?? account.name,
              })),
            ]}
          />

          <FilterSelect
            label={t("categoryLabel")}
            value={filters.category ?? ANY}
            onValueChange={(value) =>
              set({ category: value === ANY ? null : value })
            }
            items={[
              { value: ANY, label: t("allCategories") },
            ]}
            scoped={{
              fund: itemsOf("group"),
              personal: itemsOf("personal"),
              fundHeading: tc("selectFundHeading"),
              personalHeading: tc("selectPersonalHeading"),
            }}
          />

          {/* The ledger spans both scopes, so the read filter offers every label —
              unlike the write pickers, which narrow to one (RF-89). */}
          {tags.length > 0 && (
            <FilterSelect
              label={t("labelFilterLabel")}
              value={filters.label ?? ANY}
              onValueChange={(value) =>
                set({ label: value === ANY ? null : value })
              }
              items={[
                { value: ANY, label: t("allLabels") },
                ...tags.map((label) => ({
                  value: label.id,
                  label: label.name,
                })),
              ]}
            />
          )}

          {persons.length > 0 && (
            <FilterSelect
              label={t("forPersonLabel")}
              value={filters.person ?? ANY}
              onValueChange={(value) => set({ person: value === ANY ? null : value })}
              items={[
                { value: ANY, label: t("allPersons") },
                { value: NO_PERSON, label: t("forPersonNone") },
                ...persons.map((person) => ({ value: person.id, label: person.name })),
              ]}
            />
          )}

          {options.members.length > 0 && (
            <FilterSelect
              label={t("createdBy")}
              value={filters.member ?? ANY}
              onValueChange={(value) =>
                set({ member: value === ANY ? null : value })
              }
              items={[
                { value: ANY, label: t("allMembers") },
                ...options.members.map((member) => ({
                  value: member.userId,
                  label: member.name,
                })),
              ]}
            />
          )}

          {options.fundMembers.length > 0 && (
            <FilterSelect
              label={t("madeByLabel")}
              value={filters.madeBy ?? ANY}
              onValueChange={(value) => set({ madeBy: value === ANY ? null : value })}
              items={[
                { value: ANY, label: t("allMembers") },
                { value: HOUSEHOLD_MAKER, label: t("madeByNone") },
                ...[...options.fundMembers, ...options.formerMembers].map((member) => ({
                  value: member.id,
                  label: member.name,
                })),
              ]}
            />
          )}

          <FilterDate
            label={t("rangeFrom")}
            value={filters.from ?? ""}
            onValueChange={(value) => set({ from: value || null })}
          />

          <FilterDate
            label={t("rangeTo")}
            value={filters.to ?? ""}
            onValueChange={(value) => set({ to: value || null })}
          />

        </FilterBar>
      </div>
    </>
  );
}

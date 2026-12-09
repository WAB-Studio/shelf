"use client";

import { useState, type ReactNode } from "react";
import { useTranslations } from "next-intl";
import { useAction } from "next-safe-action/hooks";
import { toast } from "sonner";

import { createTransactionAction } from "@/app/actions/transactions";

import { useOwnerLabel } from "@/components/fund/owner-mark";
import { ThirdPartyBreakdownDialog } from "@/components/planning/third-party-breakdown";
import {
  Button,
  DataTable,
  Flex,
  Money,
  PlainLink,
  RowMenu,
  Text,
  type DataColumn,
} from "@/components/ui";
import type { AccountRow } from "@/db/queries/accounts";
import { freePartToShow, nameCarriesHolder } from "@/lib/account-detail";
import { todayInBogota } from "@/lib/dates";
import { pocketCover } from "@/lib/fund/home-lines";
import { centsToDecimal } from "@/lib/money";
import { useActionErrorToast } from "@/lib/use-action-toast";

// The tracks of the Cuentas artboard, in order.
export const WIDTHS = {
  name: "minmax(0, 1fr)",
  balance: "168px",
  menu: "36px",
} as const;

/**
 * «Lo paga <persona> · le falta $X» under a credit somebody else pays (RF-216): the one place its hidden «Me debe»
 * shows, as a figure on the credit and never as an account. The figure opens its breakdown (RF-267): what the payer
 * owed when the credit was followed, each payment of theirs and what is left. Nothing for any other account.
 */
export function PaidByLine({ account }: { account: AccountRow }) {
  const t = useTranslations("accounts");
  const tCredit = useTranslations("thirdPartyCredit");
  const [open, setOpen] = useState(false);
  const credit = account.thirdParty;
  if (!credit) return null;

  return (
    <Text size="2" color="gray">
      {credit.personOwesCents > 0
        ? t.rich("paidBy", {
            person: credit.personName,
            amount: () => (
              <Button
                type="button"
                variant="ghost"
                color="gray"
                highContrast
                inline
                aria-label={tCredit("breakdownOpen", { person: credit.personName })}
                onClick={() => setOpen(true)}
              >
                <Money
                  minor={credit.personOwesCents}
                  currency={account.settlementCurrency}
                  tone="plain"
                  size="inherit"
                  signed={false}
                />
              </Button>
            ),
          })
        : t("paidByNothingOwed", { person: credit.personName })}
      {open && (
        <ThirdPartyBreakdownDialog
          open
          onOpenChange={setOpen}
          liabilityAccountId={account.id}
          person={credit.personName}
          currency={account.settlementCurrency}
        />
      )}
    </Text>
  );
}

/**
 * The asset's own part below zero, as a warning on its row (RF-249): the database covers a shortfall from the
 * account's pockets when they hold it, so what stays negative is money that left with nothing to cover it.
 */
export function FreePartWarning({ account }: { account: AccountRow }) {
  const t = useTranslations("accounts");
  const own = account.balances[0];
  // A pocket below zero has its own line, with the way to cover it.
  if (account.kind !== "asset" || account.parentAccountId || !own || own.balanceCents >= 0) return null;

  return (
    <Text size="2" color="red">
      {t("freePartNegative")}
    </Text>
    );
}

/**
 * A pocket below zero: «gastó $X más de lo que tenía» and a one-tap «Pasar $X desde <cuenta>» that moves what it lacks
 * from its account, as an ordinary transfer. Nothing for an account that is no pocket or has no balance below zero;
 * the button only for a pocket the caller writes.
 */
export function PocketShortfall({ account, parentName }: { account: AccountRow; parentName: string | null }) {
  const t = useTranslations("accounts");
  const onActionError = useActionErrorToast();
  const own = account.balances[0];
  const cover = own ? pocketCover({ balanceCents: own.balanceCents, parentAccountId: account.parentAccountId }) : null;
  const move = useAction(createTransactionAction, {
    onSuccess() {
      toast.success(t("pocketCovered", { pocket: account.name }));
    },
    onError: onActionError,
  });
  if (!own || !cover) return null;

  const amount = () => <Money minor={cover.cents} currency={own.currency} tone="plain" size="inherit" signed={false} />;

  return (
    <Flex direction="column" gap="1" align="start">
      <Text size="2" color="red">
        {t.rich("pocketShort", { amount })}
      </Text>
      {account.canWrite && parentName && (
        <Button
          type="button"
          variant="soft"
          size="1"
          loading={move.isPending}
          onClick={() =>
            move.execute({
              fromAccountId: cover.parentId,
              toAccountId: account.id,
              amount: centsToDecimal(cover.cents),
              occurredAt: todayInBogota(),
              description: t("pocketCoverDescription", { pocket: account.name }),
              splits: [],
              labelIds: [],
              requestRef: crypto.randomUUID(),
            })
          }
        >
          {t.rich("pocketCover", { amount, account: parentName })}
        </Button>
      )}
    </Flex>
  );
}

/**
 * The quiet «Cuádrala» under an account not counted for over a month (RF-262): a text button that opens the account's
 * own «Cuadrar». Nothing for an account counted lately, or one the caller only reads.
 */
export function StaleCountLine({ stale, onReconcile }: { stale: boolean; onReconcile: () => void }) {
  const t = useTranslations("accounts");
  if (!stale) return null;

  return (
    <Flex>
      <Button type="button" variant="ghost" color="gray" size="1" tap onClick={onReconcile}>
        {t("reconcileNudge")}
      </Button>
    </Flex>
  );
}

/**
 * «Falta el cupo» under a card with no cupo saved (RF-324): a button that opens «Cambiar cupo» for a caller who can
 * write the card, gray text for one who only reads it. Nothing when the cupo is there.
 */
export function MissingCupoLine({
  missing,
  canWrite,
  onOpen,
}: {
  missing: boolean;
  canWrite: boolean;
  onOpen: () => void;
}) {
  const t = useTranslations("accounts");
  if (!missing) return null;

  return (
    <Flex>
      {canWrite ? (
        <Button type="button" variant="ghost" color="gray" size="1" tap onClick={onOpen}>
          {t("cupoMissing")}
        </Button>
      ) : (
        <Text size="1" color="gray">
          {t("cupoMissing")}
        </Text>
      )}
    </Flex>
  );
}

/** A live card with no cupo saved; an archived one is left alone. */
export function isCupoMissing(row: AccountRow, archived: boolean): boolean {
  return !archived && row.kind === "liability" && row.subtype === "card" && row.creditLimitCents == null;
}

/** The account's name, which opens what moved in it: Movimientos narrowed to that account. */
export function AccountName({ account }: { account: AccountRow }) {
  return (
    <PlainLink href={{ pathname: "/movements", query: { account: account.id } }}>
      <Text size="2" weight="medium" truncate>
        {account.name}
      </Text>
    </PlainLink>
  );
}

/**
 * The one gray line under an account's name, with what it has and nothing else (RF-240): its entity, the end of its
 * number, its holder when the name does not already say it, and the owner of another member's account. Nothing
 * for an account with none of them.
 */
export function AccountDetail({ account }: { account: AccountRow }) {
  const t = useTranslations("accounts");
  const ownerOf = useOwnerLabel();
  const parts = [
    account.institution,
    account.lastFour ? t("lastFourDetail", { digits: account.lastFour }) : null,
    account.holderName && !nameCarriesHolder(account.name, account.holderName)
      ? t("holderOf", { name: account.holderName })
      : null,
    account.foreignOwner ? ownerOf(account.ownerName) : null,
  ].filter((part): part is string => Boolean(part));
  if (parts.length === 0) return null;

  return (
    <Text size="2" color="gray" truncate>
      {parts.join(" · ")}
    </Text>
  );
}

/**
 * The dense Cuentas of the desktop design (RF-114): every
 * account's balance arrives already derived from `account_balances` and only
 * reads through `Money` here — no figure is computed on the client, and a
 * liability's own negative cents carries the minus through. `archived` decides
 * whether a row offers to archive or to restore it, mirroring the phone's card.
 */
export function AccountsTable({
  sections,
  archived,
  hasGroup,
  empty,
  stale,
  names,
  onEdit,
  onReconcile,
  onChangeLimit,
  onArchive,
  onRestore,
  onDelete,
  onHandOver,
}: {
  // One band per type, each with the figure it adds up to; the caller drops the empty ones.
  sections: { key: string; label: string; aside?: ReactNode; rows: AccountRow[] }[];
  archived: boolean;
  // Only a personal, live account of a caller who has a group has anywhere to
  // go (RF-60, RF-61), mirroring the phone's card.
  hasGroup: boolean;
  empty?: ReactNode;
  // The accounts not counted for over a month (RF-262).
  stale: ReadonlySet<string>;
  // Each account's name by id, so a pocket can name the account it covers from.
  names: ReadonlyMap<string, string>;
  onEdit: (row: AccountRow) => void;
  onReconcile: (row: AccountRow) => void;
  onChangeLimit: (row: AccountRow) => void;
  onArchive: (row: AccountRow) => void;
  onRestore: (row: AccountRow) => void;
  onDelete: (row: AccountRow) => void;
  onHandOver: (row: AccountRow) => void;
}) {
  const t = useTranslations("accounts");
  const tKey = useTranslations();

  const columns: DataColumn<AccountRow>[] = [
    {
      key: "name",
      header: t("nameLabel"),
      width: WIDTHS.name,
      cell: (row) => (
        <Flex direction="column" gap="1" minWidth="0" pl={row.parentAccountId ? "5" : "0"}>
          <AccountName account={row} />
          <AccountDetail account={row} />
          <PaidByLine account={row} />
          <FreePartWarning account={row} />
          <PocketShortfall account={row} parentName={row.parentAccountId ? (names.get(row.parentAccountId) ?? null) : null} />
          <MissingCupoLine
            missing={isCupoMissing(row, archived)}
            canWrite={row.canWrite}
            onOpen={() => onChangeLimit(row)}
          />
          <StaleCountLine stale={stale.has(row.id)} onReconcile={() => onReconcile(row)} />
        </Flex>
      ),
    },
    {
      key: "balance",
      header: t("balanceLabel"),
      width: WIDTHS.balance,
      align: "end",
      numeric: true,
      // The query already derived these from movements, never a stored column
      // (RF-114), and ordered the settlement currency first (RF-121). The cell
      // leads with it and names every other currency the account holds under it,
      // the same cut the phone's card makes; no cell here adds two currencies
      // together (RF-124). The figure carries its own minus, so no expense tone
      // is borrowed to draw one.
      cell: (row) => {
        // A parent leads with the total of itself and its pockets and names its own part under it only when
        // that part is not the whole (RF-173, RF-240).
        const [settlement, ...others] = row.totalBalances ?? row.balances;
        const free = freePartToShow(row.balances, row.totalBalances);

        return (
          <Flex direction="column" gap="1" align="end">
            {settlement && (
              <Money
                minor={settlement.balanceCents}
                currency={settlement.currency}
                tone="plain"
              />
            )}
            {free && (
              <Text size="1" color="gray">
                {t.rich("freeOfTotal", {
                  amount: () => (
                    <Money minor={free.balanceCents} currency={free.currency} tone="plain" size="inherit" />
                  ),
                })}
              </Text>
            )}
            {others.map((balance) => (
              <Text key={balance.currency} size="1" color="gray">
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
        );
      },
    },
    {
      key: "menu",
      header: "",
      width: WIDTHS.menu,
      align: "end",
      // Nothing here acts on another member's personal account.
      cell: (row) => row.foreignOwner ? null : (
        <RowMenu
          rowName={row.name}
          items={[
            // An archived row is read-only: the way back is all it offers.
            ...(archived
              ? [
                  {
                    key: "restore",
                    label: tKey("common.restore"),
                    onSelect: () => onRestore(row),
                  },
                ]
              : [
                  {
                    key: "edit",
                    label: tKey("common.edit"),
                    onSelect: () => onEdit(row),
                  },
                  ...(row.canWrite
                    ? [
                        {
                          key: "reconcile",
                          label: t("reconcile"),
                          onSelect: () => onReconcile(row),
                        },
                      ]
                    : []),
                  {
                    key: "archive",
                    label: tKey("common.archive"),
                    onSelect: () => onArchive(row),
                  },
                  ...(hasGroup && row.ownerUserId !== null && row.parentAccountId === null
                    ? [
                        {
                          key: "handOver",
                          label: t("handOver"),
                          onSelect: () => onHandOver(row),
                        },
                      ]
                    : []),
                ]),
            {
              key: "delete",
              label: tKey("common.delete"),
              tone: "danger" as const,
              onSelect: () => onDelete(row),
            },
          ]}
        />
      ),
    },
  ];

  return (
    <DataTable
      label={t("title")}
      columns={columns}
      sections={sections}
      rowKey={(row) => row.id}
      empty={empty}
      asideInset={WIDTHS.menu}
    />
  );
}

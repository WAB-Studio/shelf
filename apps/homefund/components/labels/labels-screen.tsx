"use client";

import { EllipsisVertical, Plus } from "lucide-react";
import { useTranslations } from "next-intl";
import { useAction } from "next-safe-action/hooks";
import { useState } from "react";
import { toast } from "sonner";

import { deleteLabelAction } from "@/app/actions/labels";
import {
  LabelFormDialog,
  type LabelPlacement,
} from "@/components/labels/label-form-dialog";
import { LabelsTable, type LabelTableRow } from "@/components/labels/labels-table";
import {
  Badge,
  Box,
  Button,
  Card,
  ColorSwatch,
  ConfirmDialog,
  DropdownMenu,
  EmptyState,
  Flex,
  ScreenHeader,
  IconButton,
  PlainLink,
  Text,
  type DataSection,
} from "@/components/ui";
import type { LabelManagementRow } from "@/db/queries/labels";
import { jsonTarget, useDraftTarget } from "@/lib/kept-ui";
import { useActionErrorToast } from "@/lib/use-action-toast";

// A desktop row carries its own placement: the table hands the exact row
// object back to `onEdit`/`onDelete`, so the handler reads it off the row
// instead of re-deriving it from the section it sat in.
type ManagedLabelRow = LabelTableRow & { placement: LabelPlacement };

// What the form dialog opens for: a blank label in one scope, or an existing
// label to edit. The placement travels either way, since the row itself never
// carries the scope it was read for.
type FormTarget = {
  placement: LabelPlacement;
  kind: "tag" | "person";
  label?: EditableLabel;
};

type EditableLabel = Pick<LabelManagementRow, "id" | "name" | "color" | "kind" | "chargeDefault" | "alreadyOwed">;

// The confirmation names how many movements let go of the label.
type DeleteTarget = { id: string; movementCount: number };

export function LabelsScreen({
  personal,
  group,
  groupName,
  canManageGroup,
  usedColors,
}: {
  personal: LabelManagementRow[];
  group: LabelManagementRow[];
  groupName: string | null;
  canManageGroup: boolean;
  usedColors: { personal: string[]; group: string[] };
}) {
  const t = useTranslations("labels");
  // Root-scoped: `common`'s labels are full catalogue paths.
  const tKey = useTranslations();

  const [formTarget, setFormTarget] = useDraftTarget("label-form", null, jsonTarget<FormTarget>());
  const [deleteTarget, setDeleteTarget] = useState<DeleteTarget | null>(null);

  const onActionError = useActionErrorToast();

  const deleteAction = useAction(deleteLabelAction, {
    onSuccess() {
      toast.success(t("deleted"));
      setDeleteTarget(null);
    },
    onError: onActionError,
  });

  // A person is whom a movement was for (RF-242): its own button, the same form.
  function addButton(placement: LabelPlacement) {
    return (
      <Flex gap="2" wrap="wrap">
        <Button type="button" onClick={() => setFormTarget({ placement, kind: "tag" })}>
          <Plus size={16} />
          {t("add")}
        </Button>
        <Button
          type="button"
          variant="soft"
          onClick={() => setFormTarget({ placement, kind: "person" })}
        >
          <Plus size={16} />
          {t("addPerson")}
        </Button>
      </Flex>
    );
  }

  const hasGroup = groupName !== null;

  // The table's rows, tagged with the placement `onEdit`/`onDelete` need and
  // the section they belong to — the same personal/group split the cards draw,
  // reshaped once instead of read twice.
  const personalRows: ManagedLabelRow[] = personal.map((row) => ({
    ...row,
    placement: "personal",
    canManage: true,
  }));
  const groupRows: ManagedLabelRow[] = group.map((row) => ({
    ...row,
    placement: "group",
    canManage: canManageGroup,
  }));
  const sections: DataSection<ManagedLabelRow>[] = [
    // Alone, the caller's own set needs no band to say whose it is.
    { key: "personal", label: hasGroup ? t("personalSection") : "", rows: personalRows },
    ...(groupName !== null
      ? [{ key: "group", label: groupName, rows: groupRows }]
      : []),
  ];

  function onEditRow(row: ManagedLabelRow) {
    setFormTarget({ placement: row.placement, kind: row.kind, label: row });
  }

  function onDeleteRow(row: ManagedLabelRow) {
    setDeleteTarget({ id: row.id, movementCount: row.movementCount });
  }

  return (
    <Flex direction="column" gap="5">
      {/* One entry point for both scopes: the dialog itself offers the placement
          choice a leader has and locks it for anyone else. */}
      <ScreenHeader title={t("title")} actions={addButton("personal")} />

      {/* The laptop's dense table and the phone's cards: exactly one of the
          two is displayed at any width. */}
      <Box display={{ initial: "block", lg: "none" }}>
        {/* Each scope keeps its own heading and add button even while empty, so a
            leader with no label anywhere still reaches the group's create path. */}
        <Flex direction="column" gap="5">
          <LabelSection
            title={hasGroup ? t("personalSection") : undefined}
            rows={personal}
            // A member who does not lead their group still governs their own
            // set, and their personal movements carry only personal labels.
            manageable
            note={personal.length === 0 ? t("emptyDescription") : undefined}
            onEdit={(label) => setFormTarget({ placement: "personal", kind: label.kind, label })}
            onDelete={setDeleteTarget}
          />
          {hasGroup && (
            <LabelSection
              title={groupName}
              rows={group}
              manageable={canManageGroup}
              note={canManageGroup ? undefined : t("leaderOnly")}
              onEdit={(label) => setFormTarget({ placement: "group", kind: label.kind, label })}
              onDelete={setDeleteTarget}
            />
          )}
        </Flex>
      </Box>

      <Box display={{ initial: "none", lg: "block" }}>
        <Flex direction="column" gap="3">
          <LabelsTable
            sections={sections}
            empty={
              <EmptyState
                title={t("emptyTitle")}
                description={t("emptyDescription")}
              />
            }
            onEdit={onEditRow}
            onDelete={onDeleteRow}
          />
        </Flex>
      </Box>

      {/* Below Dialog.Content the form keys itself on the subject; closing unmounts it. */}
      <LabelFormDialog
        keepAs="label-form"
        open={formTarget !== null}
        onOpenChange={(open) => {
          if (!open) setFormTarget(null);
        }}
        label={
          formTarget?.label && {
            ...formTarget.label,
            placement: formTarget.placement,
          }
        }
        defaultPlacement={formTarget?.placement ?? "personal"}
        defaultKind={formTarget?.kind ?? "tag"}
        hasGroup={hasGroup}
        canManageGroup={canManageGroup}
        usedColors={usedColors}
      />

      {deleteTarget && (
        <ConfirmDialog
          open
          onOpenChange={(open) => {
            if (!open) setDeleteTarget(null);
          }}
          title={t("deleteTitle")}
          description={
            deleteTarget.movementCount > 0
              ? t("deleteWithUsageDescription", {
                  count: deleteTarget.movementCount,
                })
              : t("deleteDescription")
          }
          confirmLabel={tKey("common.delete")}
          cancelLabel={tKey("common.cancel")}
          pending={deleteAction.isPending}
          onConfirm={() => deleteAction.execute({ labelId: deleteTarget.id })}
        />
      )}
    </Flex>
  );
}

function LabelSection({
  title,
  rows,
  manageable,
  note,
  onEdit,
  onDelete,
}: {
  title?: string;
  rows: LabelManagementRow[];
  manageable: boolean;
  note?: string;
  onEdit: (label: EditableLabel) => void;
  onDelete: (target: DeleteTarget) => void;
}) {
  return (
    <Flex direction="column" gap="3">
      {title && (
        <Text size="2" weight="bold" color="gray">
          {title}
        </Text>
      )}
      {note && (
        <Text size="2" color="gray">
          {note}
        </Text>
      )}
      <Flex direction="column" gap="2">
        {rows.map((row) => (
          <LabelCard
            key={row.id}
            row={row}
            manageable={manageable}
            onEdit={() => onEdit(row)}
            onDelete={() =>
              onDelete({ id: row.id, movementCount: row.movementCount })
            }
          />
        ))}
      </Flex>
    </Flex>
  );
}

function LabelCard({
  row,
  manageable,
  onEdit,
  onDelete,
}: {
  row: LabelManagementRow;
  manageable: boolean;
  onEdit: () => void;
  onDelete: () => void;
}) {
  const t = useTranslations("labels");
  const tKey = useTranslations();

  return (
    <Card size="3">
      <Flex justify="between" align="center" gap="3">
        <Flex align="center" gap="2" minWidth="0">
          {/* `color` is a nullable column; a row stored without one keeps its
              name and loses only the swatch. */}
          {row.color && <ColorSwatch color={row.color} label={row.name} />}
          <Flex direction="column" minWidth="0">
            <Flex align="center" gap="2" minWidth="0">
              {row.kind === "person" ? (
                <PlainLink href={`/settings/labels/${row.id}`} aria-label={t("personOpen", { name: row.name })}>
                  <Text weight="medium" truncate>
                    {row.name}
                  </Text>
                </PlainLink>
              ) : (
                <Text weight="medium" truncate>
                  {row.name}
                </Text>
              )}
              {row.kind === "person" && (
                <Badge color={row.chargeDefault ? "amber" : "gray"} variant="soft">
                  {t(row.chargeDefault ? "personCharged" : "personNotCharged")}
                </Badge>
              )}
            </Flex>
            <Flex gap="2" wrap="wrap">
              <Text size="2" color="gray">
                {t("usageCount", { count: row.movementCount })}
              </Text>
              <Text size="2" color="gray">
                {t("budgetCount", { count: row.budgetCount })}
              </Text>
            </Flex>
          </Flex>
        </Flex>
        {manageable && (
          <DropdownMenu.Root>
            <DropdownMenu.Trigger>
              <IconButton
                type="button"
                variant="ghost"
                color="gray"
                size="3"
                aria-label={tKey("common.actionsFor", { name: row.name })}
              >
                <EllipsisVertical size={16} />
              </IconButton>
            </DropdownMenu.Trigger>
            <DropdownMenu.Content>
              <DropdownMenu.Item onSelect={onEdit}>
                {tKey("common.edit")}
              </DropdownMenu.Item>
              <DropdownMenu.Separator />
              <DropdownMenu.Item color="red" onSelect={onDelete}>
                {tKey("common.delete")}
              </DropdownMenu.Item>
            </DropdownMenu.Content>
          </DropdownMenu.Root>
        )}
      </Flex>
    </Card>
  );
}

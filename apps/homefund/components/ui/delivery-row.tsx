import type { ReactNode } from "react";

import styles from "./delivery-row.module.css";

/** A group of Bandeja deliveries: its title, the actions beside it and the rows as a list. */
export function DeliveryGroup({
  titleId,
  title,
  actions,
  children,
}: {
  titleId: string;
  title: string;
  actions?: ReactNode;
  children: ReactNode;
}) {
  return (
    <section aria-labelledby={titleId} className={styles.group}>
      <div className={styles.groupHead}>
        <h2 id={titleId} className={styles.groupTitle}>
          {title}
        </h2>
        {actions}
      </div>
      <ul className={styles.list}>{children}</ul>
    </section>
  );
}

/** A field the message did give, as a chip. */
export function DeliveryChip({ children }: { children: ReactNode }) {
  return <span className={styles.chip}>{children}</span>;
}

/** A field the message did not give: amber, dashed, and it opens the prefilled form. */
export function DeliveryAsk({ label, onClick }: { label: string; onClick: () => void }) {
  return (
    <button type="button" aria-haspopup="dialog" className={styles.ask} onClick={onClick}>
      {label}
    </button>
  );
}

export function DeliveryAmount({ children }: { children: ReactNode }) {
  return <span className={styles.amount}>{children}</span>;
}

/**
 * One delivery as a card row: the checkbox slot, the merchant with its chips and
 * message line, the figure column, the state and the menu. Folded, the message
 * shows on one line; open, it shows in full under the line.
 */
export function DeliveryRow({
  check,
  name,
  chips,
  text,
  via,
  open,
  onToggle,
  toggleLabel,
  figure,
  state,
  menu,
}: {
  check: ReactNode;
  name: string;
  chips: ReactNode;
  text: string;
  via: string;
  open: boolean;
  onToggle: () => void;
  toggleLabel: string;
  figure: ReactNode;
  state: ReactNode;
  menu: ReactNode;
}) {
  return (
    <li>
      <div className={styles.row}>
        <div className={styles.check}>{check}</div>

        <div className={styles.body}>
          <span className={styles.merchant}>{name}</span>
          <div className={styles.chips}>{chips}</div>
          <div className={styles.messageLine}>
            {!open && (
              <>
                <span className={styles.oneLine}>{text}</span>
                {via && <span aria-hidden>·</span>}
              </>
            )}
            {via && <span className={styles.via}>{via}</span>}
            <button type="button" aria-expanded={open} className={styles.toggle} onClick={onToggle}>
              {toggleLabel}
            </button>
          </div>
          {open && <div className={styles.raw}>{text}</div>}
        </div>

        <div className={styles.figure}>{figure}</div>

        {state}

        <div className={styles.menu}>{menu}</div>
      </div>
    </li>
  );
}

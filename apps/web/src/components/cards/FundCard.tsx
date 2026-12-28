import type { ReactNode } from "react";
import { FUNDS, type Metal } from "./funds";
import styles from "./FundCard.module.css";

type Props = { metal: Metal; name: ReactNode; amount: ReactNode; children?: ReactNode };

/** A fund as a metal card, drawn with CSS. Only spans, so it can sit inside a button. */
export function FundCard({ metal, name, amount, children }: Props) {
  return (
    <span className={styles.card} data-metal={metal}>
      <span className={styles.line}><strong>{name}</strong> <span className={styles.amount}>{amount}</span></span>
      {children}
    </span>
  );
}

/** The four example funds, fanned out. Decoration for pages without the 3D scene. */
export function CardFan() {
  return (
    <div className={styles.fan} aria-hidden="true">
      {[FUNDS[3], FUNDS[0], FUNDS[1], FUNDS[2]].map(({ name, amount, metal }) => <FundCard key={name} metal={metal} name={name} amount={amount} />)}
    </div>
  );
}

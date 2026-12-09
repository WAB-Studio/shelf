import { AsyncLocalStorage } from "node:async_hooks";

type Savepointing<Tx> = { transaction<T>(fn: (tx: Tx) => Promise<T>): Promise<T> };

type Held<Tx> = { tx: Tx; who: string; queue: Promise<unknown> };

/**
 * One transaction a whole tool call runs in, so its writes and the command it answers commit together.
 * Every door to the database the call opens inside `hold` joins it as a savepoint instead of opening its
 * own transaction: a door that throws still undoes only its own work (a dry run that rolls itself back,
 * a 23505 a write recovers from), as it did alone. The doors of one level take turns: two savepoints
 * open at once on one connection would release each other. A door opened as someone else (`who`) opens its own.
 */
export function heldTransactions<Tx extends Savepointing<Tx>>() {
  const store = new AsyncLocalStorage<Held<Tx>>();
  return {
    hold<T>(tx: Tx, who: string, fn: () => Promise<T>): Promise<T> {
      return store.run({ tx, who, queue: Promise.resolve() }, fn);
    },
    /** `undefined` outside `hold`: the caller opens its own transaction as before. */
    join<T>(who: string | undefined, fn: (tx: Tx) => Promise<T>): Promise<T> | undefined {
      const held = store.getStore();
      if (!held || held.who !== who) return undefined;
      const turn = held.queue.then(() =>
        held.tx.transaction((savepoint: Tx) => store.run({ tx: savepoint, who: held.who, queue: Promise.resolve() }, () => fn(savepoint))),
      );
      held.queue = turn.catch(() => undefined);
      return turn;
    },
  };
}

import { FeathersPanel } from "@/components/review/feathers-panel";
import { ReviewSession } from "@/components/review/review-session";
import { Page } from "@/components/ui";

import styles from "./page.module.css";

// RL-68: the review reads the record and its cards off the device alone, so the server draws the shell.
// The title is the session's own: it shares its line with the progress.
export default function ReviewPage() {
  return (
    <Page measure="sessionAside">
      <div className={styles.layout}>
        <div className={styles.main}>
          <ReviewSession />
        </div>
        <aside className={styles.side}>
          <FeathersPanel />
        </aside>
      </div>
    </Page>
  );
}

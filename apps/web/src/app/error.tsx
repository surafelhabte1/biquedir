"use client";
import { PublicFrame } from "../features/shell/public-frame";
import { Button } from "../components/ui";

export default function ErrorPage({ reset }: { reset: () => void }) {
  return (
    <PublicFrame>
      <section className="card">
        <h1>Service unavailable</h1>
        <p className="ui-muted" role="alert">
          We couldn't load this page. Please try again in a moment.
        </p>
        <div className="ui-dialog-footer">
          <Button onClick={reset}>Try again</Button>
        </div>
      </section>
    </PublicFrame>
  );
}

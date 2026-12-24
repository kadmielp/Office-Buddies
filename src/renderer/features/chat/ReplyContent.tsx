import { useState } from "react";
import Markdown from "react-markdown";

import { splitSteps, StepStatus } from "../../../shared/computer-use";

// A computer-use reply streams its steps before the answer. Show one step at a
// time (the current one) while the buddy works, a one-line summary once it is
// over, and the full list on click.

export const CONTINUE_PROMPT =
  "Continue from where you stopped. First check what is already done, and don't do it again.";

const STATUS_NOTES: Partial<Record<StepStatus, string>> = {
  failed: "didn't work",
  denied: "not allowed",
  stopped: "stopped",
};

export const markdownComponents = {
  a: ({ node: _node, ...props }: any) => (
    <a target="_blank" rel="noopener noreferrer" {...props} />
  ),
  // Never loaded by itself: a web page the buddy read could make it "show" an
  // image whose address carries what is on your screen.
  img: ({ src, alt }: any) => (
    <a target="_blank" rel="noopener noreferrer" href={src}>
      {alt || "image"}
    </a>
  ),
};

export function ReplyContent({
  content,
  live = false,
  onContinue,
}: {
  content: string;
  // Still streaming: the last step is the one in progress.
  live?: boolean;
  // Offered when the task ended before it was done.
  onContinue?: () => void;
}) {
  const [expanded, setExpanded] = useState(false);
  const { steps, outcome, answer } = splitSteps(content);

  if (steps.length === 0 && !outcome) {
    return <Markdown components={markdownComponents}>{content}</Markdown>;
  }

  if (steps.length === 0) {
    return <p>Stopped.</p>;
  }

  const last = steps[steps.length - 1];
  const working = live && !answer && !outcome;
  const stopped = outcome === "stopped" || (!outcome && !answer);
  const count = `${steps.length} step${steps.length === 1 ? "" : "s"}`;
  const summary = working
    ? last.status === "running"
      ? last.text
      : "Working out the next step"
    : stopped
      ? `■ Stopped after ${count}`
      : outcome === "unfinished"
        ? `✗ Not finished · ${count}`
        : `✓ ${count}`;
  // After a "no", going on is the user's to ask for.
  const canContinue =
    onContinue && !working && !!outcome && last?.status !== "denied";

  return (
    <>
      <div className={`reply-steps${working ? " is-working" : ""}`}>
        <button
          type="button"
          className="reply-steps-toggle"
          aria-expanded={expanded}
          title={expanded ? "Hide steps" : "Show all steps"}
          onClick={() => setExpanded((value) => !value)}
        >
          <span className="reply-steps-chevron" aria-hidden="true">
            {expanded ? "▾" : "▸"}
          </span>
          <span className="reply-steps-summary">{summary}</span>
          {working && <span className="reply-steps-dots" aria-hidden="true" />}
          {working && steps.length > 1 && (
            <span className="reply-steps-count"> · step {steps.length}</span>
          )}
        </button>
        {expanded && (
          <ol className="reply-steps-list">
            {steps.map((step, index) => (
              <li
                key={index}
                className={step.status === "running" ? "is-current" : ""}
              >
                {step.text}
                {STATUS_NOTES[step.status] && (
                  <strong> ({STATUS_NOTES[step.status]})</strong>
                )}
              </li>
            ))}
          </ol>
        )}
      </div>
      {answer && <Markdown components={markdownComponents}>{answer}</Markdown>}
      {canContinue && (
        <div className="chat-message-actions">
          <button
            type="button"
            className="chat-message-action"
            onClick={onContinue}
          >
            <span className="chat-message-action-dot" />
            Continue
          </button>
        </div>
      )}
    </>
  );
}

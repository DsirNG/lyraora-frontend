import { render, screen, cleanup } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import AgentConversationTimeline from "./AgentConversationTimeline";

vi.mock("./AgentResultCard", () => ({ default: () => <section data-testid="ppt-delivery">PPT delivery</section> }));
afterEach(cleanup);
const deck = { id: "a".repeat(32), deck: { title: "Product", slides: [{}] }, status: "completed" };
const result = { id: 2, kind: "tool_result", type: "trace", tool: "get_presentation", result: deck };
const answer = { id: 3, kind: "answer", type: "answer", role: "assistant", content: "Finished", createdAt: "2026-11-16T04:20:00Z" };
const props = { chatScrollRef: { current: null }, stickToBottomRef: { current: true }, chatEndRef: { current: null }, steps: [], messages: [], timeline: [], approvals: [], historicalImageUrls: [], liveImageUrls: [], t: key => key };

describe("PPT reply ownership", () => {
 it.each(["restored", "live"])("renders %s delivery in its reply, before message actions", async mode => {
  const entries = [{ id: 1, role: "user", type: "user", content: "Create" }, result, answer];
  render(<AgentConversationTimeline {...props} {...(mode === "restored" ? { timeline: entries, messages: entries } : { steps: entries })} />);
  const card = screen.getByTestId("ppt-delivery");
  const reply = (await screen.findByText("Finished")).closest(".w-full.min-w-0");
  expect(reply).toContainElement(card);
  const copy = reply.querySelector("button");
  expect(card.compareDocumentPosition(copy) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
  expect(screen.getAllByTestId("ppt-delivery")).toHaveLength(1);
 });
 it("does not mount a delivery while the agent is still running", () => {
  render(<AgentConversationTimeline {...props} steps={[result, answer]} isActive running />);
  expect(screen.queryByTestId("ppt-delivery")).not.toBeInTheDocument();
 });
});

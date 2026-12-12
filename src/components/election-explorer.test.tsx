// @vitest-environment jsdom

import "@testing-library/jest-dom/vitest";
import { fireEvent, render, screen, within } from "@testing-library/react";
import { expect, it } from "vitest";
import { ElectionExplorer } from "./election-explorer";
import { messages } from "@/lib/messages";

it("recalculates the scenario and restores the default weights", () => {
  render(
    <ElectionExplorer
      locale="en"
      basisLabel={messages.en.homePolling.average}
      pollDate="2026-11-29"
      lists={[
        { id: "list-a", name: "List A", share: 60, macroarea: "left" },
        { id: "list-b", name: "List B", share: 40, macroarea: "centre" },
      ]}
      text={messages.en}
    />,
  );
  fireEvent.click(screen.getByText("Adjust vote weights"));
  const field = screen.getByRole("spinbutton", { name: "List A" });
  const table = within(screen.getByRole("table"));
  fireEvent.change(field, { target: { value: "40" } });
  expect(table.getAllByRole("cell", { name: "200" })).toHaveLength(2);
  fireEvent.click(screen.getByRole("button", { name: "Senate" }));
  expect(table.getAllByRole("cell", { name: "100" })).toHaveLength(2);
  fireEvent.click(screen.getByRole("button", { name: "Reset votes" }));
  expect(field).toHaveValue(60);
  expect(table.getByRole("cell", { name: "120" })).toBeInTheDocument();
});

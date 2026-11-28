import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";

import { Pagination } from "./pagination";

describe("Pagination", () => {
  it("renders item range and page controls", () => {
    render(
      <Pagination
        page={1}
        pageSize={10}
        total={48}
        totalPages={5}
        onPageChange={vi.fn()}
      />,
    );

    expect(screen.getByText(/Showing/i)).toHaveTextContent(
      "Showing 1–10 of 48",
    );
    expect(screen.getByText("Page 1 of 5")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Previous" })).toBeDisabled();
    expect(screen.getByRole("button", { name: "Next" })).toBeEnabled();
  });

  it("handles out-of-range pages cleanly without impossible ranges", async () => {
    const user = userEvent.setup();
    const onPageChange = vi.fn();
    render(
      <Pagination
        page={99}
        pageSize={10}
        total={48}
        totalPages={5}
        onPageChange={onPageChange}
      />,
    );

    expect(screen.getByText(/Showing/i)).toHaveTextContent("Showing 0 of 48");
    expect(screen.getByText("Page 99 of 5")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Next" })).toBeDisabled();

    await user.click(screen.getByRole("button", { name: "Previous" }));
    expect(onPageChange).toHaveBeenCalledWith(5);
  });
});

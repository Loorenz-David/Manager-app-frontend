import "@testing-library/jest-dom/vitest";
import { cleanup, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { useState } from "react";
import { afterEach, describe, expect, it, vi } from "vitest";

import { ShopifyMetafieldDecimalListInput } from "./ShopifyMetafieldDecimalListInput";

function Harness({ initial, onChange }: { initial: string; onChange: (value: string) => void }) {
  const [value, setValue] = useState(initial);
  return (
    <ShopifyMetafieldDecimalListInput
      id="extensions"
      value={value}
      unitLabel="cm"
      onChange={(next) => {
        setValue(next);
        onChange(next);
      }}
    />
  );
}

describe("ShopifyMetafieldDecimalListInput", () => {
  afterEach(cleanup);

  it("shows one row per leaf from the stored value", () => {
    render(<Harness initial='["50","45.5"]' onChange={vi.fn()} />);
    expect(screen.getByTestId("shopify-metafield-decimal-list-item-0")).toHaveValue("50");
    expect(screen.getByTestId("shopify-metafield-decimal-list-item-1")).toHaveValue("45.5");
  });

  it("adds a row, keeps it while empty, and emits only filled rows", async () => {
    const onChange = vi.fn();
    const user = userEvent.setup();
    render(<Harness initial='["50"]' onChange={onChange} />);

    await user.click(screen.getByTestId("shopify-metafield-decimal-list-add"));
    expect(screen.getByTestId("shopify-metafield-decimal-list-item-1")).toHaveValue("");
    expect(onChange).not.toHaveBeenCalled();

    await user.type(screen.getByTestId("shopify-metafield-decimal-list-item-1"), "41.5");
    expect(onChange).toHaveBeenLastCalledWith('["50","41.5"]');
  });

  it("removes a row", async () => {
    const onChange = vi.fn();
    const user = userEvent.setup();
    render(<Harness initial='["50","45"]' onChange={onChange} />);

    await user.click(screen.getByTestId("shopify-metafield-decimal-list-remove-0"));
    expect(onChange).toHaveBeenLastCalledWith('["45"]');
    expect(screen.getByTestId("shopify-metafield-decimal-list-item-0")).toHaveValue("45");
  });
});

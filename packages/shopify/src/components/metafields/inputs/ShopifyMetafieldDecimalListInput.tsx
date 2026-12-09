import { Plus, X } from "lucide-react";
import { useEffect, useState } from "react";

import {
  parseDecimalListValue,
  stringifyDecimalListValue,
} from "../../../lib/shopify-decimal-value";
import { ShopifyMetafieldDecimalInput } from "./ShopifyMetafieldDecimalInput";

/**
 * A list of decimals, one row per entry (e.g. one row per table extension
 * leaf, left to right). Rows being typed stay on screen while empty; only
 * filled rows are part of the value.
 */
export function ShopifyMetafieldDecimalListInput({
  id,
  value,
  onChange,
  unitLabel,
  addLabel = "Add",
  disabled,
}: {
  id: string;
  value: string;
  onChange: (value: string) => void;
  unitLabel?: string;
  addLabel?: string;
  disabled?: boolean;
}): React.JSX.Element {
  const [rows, setRows] = useState<string[]>(() => parseDecimalListValue(value) ?? []);

  // Follow outside changes (prefill, reset) without dropping empty rows.
  useEffect(() => {
    const incoming = stringifyDecimalListValue(parseDecimalListValue(value) ?? []);
    setRows((current) =>
      stringifyDecimalListValue(current.filter(Boolean)) === incoming
        ? current
        : (parseDecimalListValue(value) ?? []),
    );
  }, [value]);

  const update = (next: string[]) => {
    setRows(next);
    onChange(stringifyDecimalListValue(next.filter(Boolean)));
  };

  return (
    <div id={id} className="flex flex-col gap-2" data-testid="shopify-metafield-decimal-list-input">
      {rows.map((row, index) => (
        <div key={index} className="flex items-center gap-2">
          <span className="w-6 shrink-0 text-right text-sm text-muted-foreground">
            {index + 1}.
          </span>
          <div className="min-w-0 flex-1">
            <ShopifyMetafieldDecimalInput
              value={row}
              unitLabel={unitLabel}
              disabled={disabled}
              inputTestId={`shopify-metafield-decimal-list-item-${index}`}
              onChange={(nextRow) =>
                update(rows.map((current, i) => (i === index ? nextRow : current)))
              }
            />
          </div>
          <button
            type="button"
            className="inline-flex size-10 shrink-0 items-center justify-center rounded-full text-muted-foreground hover:bg-muted disabled:opacity-50"
            onClick={() => update(rows.filter((_, i) => i !== index))}
            disabled={disabled}
            aria-label={`Remove ${index + 1}`}
            data-testid={`shopify-metafield-decimal-list-remove-${index}`}
          >
            <X aria-hidden="true" className="size-4" />
          </button>
        </div>
      ))}
      <button
        type="button"
        className="inline-flex w-fit items-center gap-1 rounded-full border border-border px-3 py-2 text-sm disabled:opacity-50"
        onClick={() => setRows([...rows, ""])}
        disabled={disabled}
        data-testid="shopify-metafield-decimal-list-add"
      >
        <Plus aria-hidden="true" className="size-4" />
        {addLabel}
      </button>
    </div>
  );
}

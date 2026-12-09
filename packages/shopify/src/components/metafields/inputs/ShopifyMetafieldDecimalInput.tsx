import { NumberInput } from "@beyo/ui";

export function ShopifyMetafieldDecimalInput({
  id,
  value,
  onChange,
  unitLabel,
  allowDecimal = true,
  disabled,
  inputTestId = "shopify-metafield-decimal-input",
}: {
  id?: string;
  value: string;
  onChange: (value: string) => void;
  unitLabel?: string;
  /** false for number_integer fields: whole numbers only. */
  allowDecimal?: boolean;
  disabled?: boolean;
  inputTestId?: string;
}): React.JSX.Element {
  const numericValue = value.trim() === "" ? null : Number(value);

  return (
    <NumberInput
      id={id}
      value={numericValue !== null && Number.isFinite(numericValue) ? numericValue : null}
      step={1}
      min={0}
      allowDecimal={allowDecimal}
      unitLabel={unitLabel}
      onValueChange={(nextValue) =>
        onChange(nextValue === null ? "" : String(nextValue))
      }
      disabled={disabled}
      inputTestId={inputTestId}
    />
  );
}

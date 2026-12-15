import { Minus, Plus } from "lucide-react";
import { CODE, DEFAULT_SIZES } from "../theme/sizes";
import { useTextSize } from "./TextSize";
import "./TextSize.css";

/** The size of the code between a smaller and a larger one; a press on it goes back to the default. */
export function ZoomControl() {
  const { code, step } = useTextSize();
  return (
    // biome-ignore lint/a11y/useSemanticElements: a fieldset would not lie on the status line.
    <span className="mc-zoom" role="group" aria-label="Code size">
      <button
        type="button"
        aria-label="Smaller code"
        title="Smaller code (Ctrl+−)"
        disabled={code <= CODE.min}
        onClick={() => step("code", -1)}
      >
        <Minus aria-hidden="true" />
      </button>
      <button
        type="button"
        className="mc-zoom-size"
        aria-label={`Code size ${code} px, back to ${DEFAULT_SIZES.code} px`}
        title={`Back to ${DEFAULT_SIZES.code} px (Ctrl+0)`}
        onClick={() => step("code", 0)}
      >
        {code} px
      </button>
      <button
        type="button"
        aria-label="Larger code"
        title="Larger code (Ctrl++)"
        disabled={code >= CODE.max}
        onClick={() => step("code", 1)}
      >
        <Plus aria-hidden="true" />
      </button>
    </span>
  );
}

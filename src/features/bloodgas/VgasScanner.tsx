import type { BloodGasFormValues } from "./types";
export type VgasScannerProps = { isDa: boolean; form: BloodGasFormValues; onConfirm: (values: Partial<BloodGasFormValues>) => void; onReviewState: (pending: boolean) => void };
/** Native builds retain manual entry until a native scanner has been validated. */
export function VgasScanner(_props: VgasScannerProps) { return null; }

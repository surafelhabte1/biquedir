"use client";

import { useState } from "react";
import type { EligiblePosition } from "../../../../../packages/contracts/src/equb/index";
import { Button, Field, Input, Notice, Select } from "../../components/ui";
import { Dialog } from "../../components/ui/dialog";

interface SellForIncomeDialogProps {
  eligiblePositions: EligiblePosition[];
  potAmount: string;
  currency: string;
  pending: boolean;
  onCancel: () => void;
  onSubmit: (data: { buyerPositionNumber: number; buyerMemberId: string; amount: number; notes?: string }) => Promise<void>;
}

export function SellForIncomeDialog({ eligiblePositions, potAmount, currency, pending, onCancel, onSubmit }: SellForIncomeDialogProps) {
  const eligible = eligiblePositions.filter(p => p.isEligible);
  const [positionNumber, setPositionNumber] = useState("");
  const [amount, setAmount] = useState("");
  const [notes, setNotes] = useState("");
  const [error, setError] = useState("");

  async function submit() {
    const buyer = eligible.find(p => String(p.positionNumber) === positionNumber);
    if (!buyer) { setError("Select the member who is buying this round."); return; }
    if (!(Number(amount) > 0)) { setError("Enter the sale price paid to the equb."); return; }
    setError("");
    await onSubmit({ buyerPositionNumber: buyer.positionNumber, buyerMemberId: buyer.memberId, amount: Number(amount), notes: notes.trim() || undefined });
  }

  return (
    <Dialog title="Sell this round for equb income" busy={pending} onClose={onCancel}>
      {error && <Notice tone="error">{error}</Notice>}
      <p className="ui-help">The chosen member wins this round and receives the full pot ({new Intl.NumberFormat("en-ET", { style: "currency", currency }).format(Number(potAmount))}). The sale price they pay is recorded as equb income, and they are removed from future draws.</p>
      {eligible.length === 0 ? (
        <Notice tone="info">No eligible members remain to buy this round.</Notice>
      ) : (
        <form noValidate onSubmit={e => { e.preventDefault(); void submit(); }}>
          <Field id="sfi-buyer" label="Buyer (member taking this round)">
            <Select value={positionNumber} disabled={pending} onChange={e => setPositionNumber(e.target.value)}>
              <option value="">Select a member</option>
              {eligible.map(p => <option key={p.positionNumber} value={p.positionNumber}>#{p.positionNumber}  -  {p.memberName}</option>)}
            </Select>
          </Field>
          <Field id="sfi-amount" label={`Sale price paid to the equb (${currency})`}>
            <Input name="amount" type="number" min={0.01} step={0.01} inputMode="decimal" value={amount} disabled={pending} onChange={e => setAmount(e.target.value)} />
          </Field>
          <Field id="sfi-notes" label="Notes" optional>
            <Input name="notes" maxLength={1000} value={notes} disabled={pending} onChange={e => setNotes(e.target.value)} />
          </Field>
          <div className="ui-dialog-footer">
            <Button type="button" variant="secondary" disabled={pending} onClick={onCancel}>Cancel</Button>
            <Button type="submit" disabled={pending}>{pending ? "Recording..." : "Record sale"}</Button>
          </div>
        </form>
      )}
    </Dialog>
  );
}

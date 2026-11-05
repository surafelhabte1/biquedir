"use client";
import { useState } from "react";
import { Dialog } from "../../components/ui/dialog";
import { Button, Field, Input, Select, Notice } from "../../components/ui";
import { equbRequest } from "./request";

interface TurnTransferRequestProps {
  cycleId: string;
  workspaceId: string;
  tenantId: string;
  availableTurns: any[];
  participants: Array<{ participationId: string; participationNo: number; personName: string }>;
  cycleAmount: number;
  onSuccess: () => void;
  onCancel: () => void;
}

export function TurnTransferRequest({
  cycleId,
  workspaceId,
  tenantId,
  participants,
  cycleAmount,
  onSuccess,
  onCancel,
}: TurnTransferRequestProps) {
  const [buyerId, setBuyerId] = useState(participants[0]?.participationId || "");
  const [salePrice, setSalePrice] = useState(String(cycleAmount));
  const [turnNo, setTurnNo] = useState("1");
  const [notes, setNotes] = useState("");
  const [pending, setPending] = useState(false);
  const [error, setError] = useState("");

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setPending(true);
    setError("");
    try {
      await equbRequest(
        `/api/equb/tenants/${encodeURIComponent(tenantId)}/workspaces/${encodeURIComponent(workspaceId)}/cycles/${encodeURIComponent(cycleId)}/turn-transfers/request`,
        {
          cycleId,
          buyerParticipationId: buyerId,
          salePrice: Number(salePrice),
          turnNo: Number(turnNo),
          requestNotes: notes,
        },
        "POST"
      );
      onSuccess();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to request turn transfer");
    } finally {
      setPending(false);
    }
  };

  return (
    <Dialog title="Request to Sell / Transfer Turn" description="Initiate a turn transfer to another cycle participant" onClose={onCancel}>
      <form onSubmit={handleSubmit} className="space-y-4">
        {error && <Notice tone="error">{error}</Notice>}
        <Field id="turn-no" label="Turn Number">
          <Input id="turn-no" type="number" min="1" value={turnNo} onChange={(e) => setTurnNo(e.target.value)} required />
        </Field>
        <Field id="buyer-select" label="Transfer to Participant">
          <Select id="buyer-select" value={buyerId} onChange={(e) => setBuyerId(e.target.value)}>
            {participants.map((p) => (
              <option key={p.participationId} value={p.participationId}>
                #{p.participationNo} - {p.personName}
              </option>
            ))}
          </Select>
        </Field>
        <Field id="sale-price" label="Agreed Transfer Price (ETB)">
          <Input id="sale-price" type="number" step="0.01" min="1" value={salePrice} onChange={(e) => setSalePrice(e.target.value)} required />
        </Field>
        <Field id="transfer-notes" label="Notes (Optional)">
          <Input id="transfer-notes" value={notes} onChange={(e) => setNotes(e.target.value)} placeholder="Reason for transfer or payment arrangement" />
        </Field>
        <div className="ui-dialog-footer" style={{ display: "flex", gap: "0.5rem", justifyContent: "flex-end" }}>
          <Button type="button" variant="secondary" onClick={onCancel}>Cancel</Button>
          <Button type="submit" disabled={pending}>{pending ? "Submitting..." : "Submit Transfer Request"}</Button>
        </div>
      </form>
    </Dialog>
  );
}


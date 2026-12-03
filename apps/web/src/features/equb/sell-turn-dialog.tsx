"use client"; import { useT } from "../../i18n/client";

import { useEffect, useState } from "react";
import { Button, Field, Input, Notice, Select } from "../../components/ui";
import { Dialog } from "../../components/ui/dialog";
import { equbRequest } from "./request";

interface Position {
  positionNumber: number;
  personName: string;
  coMemberNames?: string[];
}

interface AvailablePositions {
  seller?: { positionNumber: number; personName: string };
  positions: Position[];
}

interface SellTurnDialogProps {
  tenantId: string;
  workspaceId: string;
  cycleId: string;
  round: number;
  currency: string;
  onCancel: () => void;
  pending: boolean;
  onSubmit: (data: { targetPosition: number; buyAmount: number }) => Promise<void>;
}

export function SellTurnDialog({ tenantId, workspaceId, cycleId, round, currency, onCancel, pending, onSubmit }: SellTurnDialogProps) { const t = useT();
  const [available, setAvailable] = useState<AvailablePositions>({ positions: [] });
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [selectedPosition, setSelectedPosition] = useState("");
  const [buyAmount, setBuyAmount] = useState("");
  const busy = pending || saving;

  useEffect(() => {
    const url = `/api/equb/tenants/${encodeURIComponent(tenantId)}/workspaces/${encodeURIComponent(workspaceId)}/cycles/${encodeURIComponent(cycleId)}/payouts/available-positions?round=${round}`;
    equbRequest<AvailablePositions>(url)
      .then(data => setAvailable({ seller: data.seller, positions: data.positions || [] }))
      .catch(err => setError(err instanceof Error ? err.message : t("Failed to load positions")))
      .finally(() => setLoading(false));
  }, [tenantId, workspaceId, cycleId, round]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedPosition) { setError(t("Select who is buying the turn.")); return; }
    const amount = Number(buyAmount);
    if (isNaN(amount) || amount <= 0) { setError(t("Enter the sale amount.")); return; }
    setError("");
    setSaving(true);
    try {
      await onSubmit({ targetPosition: Number(selectedPosition), buyAmount: amount });
    } catch (err) {
      setError(err instanceof Error ? err.message : t("Failed to sell turn"));
    } finally {
      setSaving(false);
    }
  };

  return (
    <Dialog title={t("Sell turn · Round {round}", { round })} onClose={onCancel} busy={busy || loading}>
      {error && <Notice tone="error">{error}</Notice>}

      {loading ? (
        <p className="ui-muted" style={{ fontSize: "0.85rem", margin: "1rem 0" }}>{t("Loading…")}</p>
      ) : !available.seller ? (
        <Notice>{t("Confirm the round's winner before selling the turn.")}</Notice>
      ) : available.positions.length === 0 ? (
        <Notice>{t("No position has paid this round and is still waiting for a turn.")}</Notice>
      ) : (
        <form onSubmit={handleSubmit} style={{ display: "flex", flexDirection: "column", gap: "1rem" }}>
          <Field id="st-seller" label={t("From (winner)")}>
            <Input id="st-seller" readOnly value={`#${available.seller.positionNumber} · ${available.seller.personName}`} />
          </Field>

          <Field id="st-buyer" label={t("To (buyer)")}>
            <Select id="st-buyer" value={selectedPosition} onChange={e => setSelectedPosition(e.target.value)} disabled={busy}>
              <option value="">{t("Select buyer…")}</option>
              {available.positions.map(pos => (
                <option key={pos.positionNumber} value={pos.positionNumber}>
                  #{pos.positionNumber} · {[pos.personName, ...(pos.coMemberNames ?? [])].join(", ")}
                </option>
              ))}
            </Select>
          </Field>

          <Field id="st-amount" label={t("Sale amount ({currency})", { currency })}>
            <Input id="st-amount" type="number" value={buyAmount} onChange={e => setBuyAmount(e.target.value)} min="0.01" step="0.01" disabled={busy} />
          </Field>

          <div className="ui-dialog-footer">
            <Button type="button" variant="secondary" onClick={onCancel} disabled={busy}>{t("Cancel")}</Button>
            <Button type="submit" disabled={busy}>{busy ? t("Processing…") : t("Confirm sale")}</Button>
          </div>
        </form>
      )}
    </Dialog>
  );
}

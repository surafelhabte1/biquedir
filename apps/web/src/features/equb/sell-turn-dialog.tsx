"use client";

import { useEffect, useState } from "react";
import { Button, Field, Input, Notice, Select } from "../../components/ui";
import { Dialog } from "../../components/ui/dialog";
import { equbRequest } from "./request";

interface Position {
  positionNumber: number;
  personName: string;
}

interface SellTurnDialogProps {
  tenantId: string;
  workspaceId: string;
  cycleId: string;
  onSuccess: () => void;
  onCancel: () => void;
  pending: boolean;
  onSubmit: (data: { targetPosition: number; buyAmount: number }) => Promise<void>;
}

export function SellTurnDialog({
  tenantId,
  workspaceId,
  cycleId,
  onSuccess,
  onCancel,
  pending,
  onSubmit,
}: SellTurnDialogProps) {
  const [positions, setPositions] = useState<Position[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [selectedPosition, setSelectedPosition] = useState("");
  const [buyAmount, setBuyAmount] = useState("");

  useEffect(() => {
    const fetchPositions = async () => {
      try {
        const url = `/api/equb/tenants/${encodeURIComponent(tenantId)}/workspaces/${encodeURIComponent(workspaceId)}/cycles/${encodeURIComponent(cycleId)}/payouts/available-positions`;
        const data = await equbRequest<{ positions: Position[] }>(url);
        setPositions(data.positions || []);
      } catch (err) {
        setError(err instanceof Error ? err.message : "Failed to load positions");
      } finally {
        setLoading(false);
      }
    };

    void fetchPositions();
  }, [tenantId, workspaceId, cycleId]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();

    if (!selectedPosition) {
      setError("Please select a target position.");
      return;
    }

    const amount = Number(buyAmount);
    if (isNaN(amount) || amount <= 0) {
      setError("Please enter a valid buy amount greater than zero.");
      return;
    }

    try {
      await onSubmit({
        targetPosition: Number(selectedPosition),
        buyAmount: amount,
      });
      onSuccess();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to sell turn");
    }
  };

  return (
    <Dialog
      title="Sell Turn"
      onClose={onCancel}
      busy={pending || loading}
    >
      <form onSubmit={handleSubmit} style={{ display: "flex", flexDirection: "column", gap: "1rem" }}>
        {error && <Notice tone="error">{error}</Notice>}

        {loading ? (
          <p className="ui-muted" style={{ margin: "1rem 0" }}>Loading eligible positions...</p>
        ) : positions.length === 0 ? (
          <Notice tone="error">No available active positions eligible to purchase the turn.</Notice>
        ) : (
          <>
            <Field id="targetPosition" label="Target Position Number">
              <Select
                id="targetPosition"
                value={selectedPosition}
                onChange={(e) => setSelectedPosition(e.target.value)}
                required
                disabled={pending}
              >
                <option value="">Choose target position...</option>
                {positions.map((pos) => (
                  <option key={pos.positionNumber} value={pos.positionNumber}>
                    Position #{pos.positionNumber} - {pos.personName}
                  </option>
                ))}
              </Select>
            </Field>

            <Field id="buyAmount" label="Amount to Buy (ETB)">
              <Input
                id="buyAmount"
                type="number"
                value={buyAmount}
                onChange={(e) => setBuyAmount(e.target.value)}
                placeholder="0.00"
                required
                min="0.01"
                step="0.01"
                disabled={pending}
              />
            </Field>
          </>
        )}

        <div className="ui-dialog-footer" style={{ display: "flex", gap: "0.75rem", justifyContent: "flex-end", marginTop: "1rem" }}>
          <Button type="button" variant="secondary" onClick={onCancel} disabled={pending}>
            Cancel
          </Button>
          <Button type="submit" disabled={pending || loading || positions.length === 0}>
            {pending ? "Processing..." : "Save and Approve"}
          </Button>
        </div>
      </form>
    </Dialog>
  );
}

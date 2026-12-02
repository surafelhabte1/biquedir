"use client"; import { useT } from "../../i18n/client";

import { useState, useEffect, useMemo, useCallback } from "react";
import type { EligiblePosition } from "../../../../../packages/contracts/src/equb/index";
import { Button, Field, Input, Notice, Select } from "../../components/ui";
import { Dialog } from "../../components/ui/dialog";
import { equbRequest } from "./request";
import { formatEthiopian } from "../../i18n/ethiopian.ts";

interface BuyRequest {
  buyRequestId: string;
  roundNo: number;
  requesterUserId: string;
  requesterPosition: number;
  requesterName: string;
  status: string;
  registeredAt: string;
}

type Method = "order" | "spin" | "manual";

interface SellForIncomeDialogProps {
  tenantId: string;
  workspaceId: string;
  cycleId: string;
  round: number;
  /** The price to buy a round from the cycle settings; asked for here only when it is not set. */
  price?: string;
  currency: string;
  /** The buyer the wheel landed on, when the sale was decided by a spin. */
  pickedBuyer?: EligiblePosition | null;
  pending: boolean;
  onCancel: () => void;
  onSpin: (entries: EligiblePosition[]) => void;
  onSubmit: (data: { buyerPositionNumber: number; buyerMemberId: string; amount?: string; notes?: string }) => Promise<void>;
}

const BLOCKED: Record<string, string> = {
  UNPAID: "not paid",
  NOT_BILLED: "no saving record",
  ALREADY_WON: "already won",
  SHARES_INCOMPLETE: "shares incomplete",
};

function holders(position: EligiblePosition) {
  return [position.memberName, ...position.coMemberNames].join(", ");
}

export function SellForIncomeDialog({ tenantId, workspaceId, cycleId, round, price, currency, pickedBuyer, pending, onCancel, onSpin, onSubmit }: SellForIncomeDialogProps) { const t = useT();
  const base = `/api/equb/tenants/${encodeURIComponent(tenantId)}/workspaces/${encodeURIComponent(workspaceId)}/cycles/${encodeURIComponent(cycleId)}`;

  const [standings, setStandings] = useState<EligiblePosition[]>([]);
  const [buyRequests, setBuyRequests] = useState<BuyRequest[]>([]);
  const [loading, setLoading] = useState(true);
  const [method, setMethod] = useState<Method>(pickedBuyer ? "spin" : "order");
  const [manualPosition, setManualPosition] = useState("");
  const [amount, setAmount] = useState("");
  const [notes, setNotes] = useState("");
  const [error, setError] = useState("");
  const [registerPosition, setRegisterPosition] = useState("");
  const [registering, setRegistering] = useState(false);

  const load = useCallback(async () => {
    const [positions, requests] = await Promise.all([
      equbRequest<EligiblePosition[]>(`${base}/payouts/eligible-positions?round=${round}`),
      equbRequest<BuyRequest[]>(`${base}/payouts/buy-requests?round=${round}`),
    ]);
    setStandings(positions);
    setBuyRequests(requests);
  }, [base, round]);

  useEffect(() => {
    let active = true;
    setLoading(true);
    load()
      .catch(err => { if (active) setError(err instanceof Error ? err.message : t("Failed to load buyers")); })
      .finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, [load]);

  const byPosition = useMemo(() => new Map(standings.map(p => [p.positionNumber, p])), [standings]);
  // Registered buyers in the order they registered, each with where its position stands for this round.
  const registered = useMemo(
    () => buyRequests.map(request => ({ request, position: byPosition.get(request.requesterPosition) })),
    [buyRequests, byPosition],
  );
  const ready = useMemo(
    () => registered.filter(row => row.position?.isEligible).map(row => row.position as EligiblePosition),
    [registered],
  );
  // A request can be made before the round is paid, so only a past win or an unfinished share keeps a position out.
  const canRegister = useMemo(
    () => standings.filter(p => p.reason !== "ALREADY_WON" && p.reason !== "SHARES_INCOMPLETE"
      && !buyRequests.some(r => r.requesterPosition === p.positionNumber)),
    [standings, buyRequests],
  );
  const eligible = useMemo(() => standings.filter(p => p.isEligible), [standings]);

  const buyer: EligiblePosition | undefined =
    method === "order" ? ready[0]
      : method === "spin" ? (pickedBuyer ?? undefined)
        : eligible.find(p => String(p.positionNumber) === manualPosition);

  async function registerMember() {
    const position = canRegister.find(p => String(p.positionNumber) === registerPosition);
    if (!position) return;
    setRegistering(true);
    setError("");
    try {
      await equbRequest(`${base}/payouts/buy-requests`, {
        roundNo: round,
        positionNumber: position.positionNumber,
        memberId: position.memberId,
      });
      await load();
      setRegisterPosition("");
    } catch (err) {
      setError(err instanceof Error ? err.message : t("Failed to register"));
    } finally {
      setRegistering(false);
    }
  }

  async function submit() {
    if (!buyer) { setError(t("Select a buyer first.")); return; }
    if (!price && !(Number(amount) > 0)) { setError(t("Enter the sale price.")); return; }
    setError("");
    await onSubmit({
      buyerPositionNumber: buyer.positionNumber,
      buyerMemberId: buyer.memberId,
      ...(price ? {} : { amount: amount.trim() }),
      notes: notes.trim() || undefined,
    });
  }

  const money = (value: string) => new Intl.NumberFormat("en-ET", { style: "currency", currency }).format(Number(value));

  return (
    <Dialog title={t("Sell round {round}", { round })} busy={pending} onClose={onCancel}>
      {error && <Notice tone="error">{error}</Notice>}

      <div className="sell-buyers-section">
        <strong className="sell-section-label">{t("Registered buyers")}</strong>
        {loading ? (
          <p className="ui-muted" style={{ fontSize: "0.85rem" }}>{t("Loading…")}</p>
        ) : registered.length === 0 ? (
          <p className="ui-muted" style={{ fontSize: "0.85rem" }}>{t("None yet")}</p>
        ) : (
          <div className="sell-buyers-list">
            {registered.map(({ request, position }, i) => (
              <div key={request.buyRequestId} className="sell-buyer-row">
                <span className="sell-buyer-order">{i + 1}</span>
                <span className="sell-buyer-name">#{request.requesterPosition} · {position ? holders(position) : request.requesterName}</span>
                <span className="sell-buyer-date">
                  {position && !position.isEligible
                    ? t(BLOCKED[position.reason ?? ""] ?? "not eligible")
                    : formatEthiopian(request.registeredAt, t.locale, "monthDay")}
                </span>
              </div>
            ))}
          </div>
        )}

        <div className="sell-register-row">
          <Select value={registerPosition} onChange={e => setRegisterPosition(e.target.value)} disabled={registering || loading}>
            <option value="">{t("Register a buyer…")}</option>
            {canRegister.map(p => (
              <option key={p.positionNumber} value={p.positionNumber}>#{p.positionNumber} · {holders(p)}</option>
            ))}
          </Select>
          <Button type="button" variant="secondary" disabled={!registerPosition || registering} onClick={() => void registerMember()}>
            {registering ? "…" : t("Add")}
          </Button>
        </div>
      </div>

      <Field id="sfi-method" label={t("Buyer chosen by")}>
        <Select value={method} onChange={e => setMethod(e.target.value as Method)} disabled={pending}>
          <option value="order">{t("Registration order")}</option>
          <option value="spin">{t("Spin among registered buyers")}</option>
          <option value="manual">{t("Manual pick")}</option>
        </Select>
      </Field>

      {method === "manual" && (
        <Field id="sfi-manual" label={t("Buyer")}>
          <Select value={manualPosition} onChange={e => setManualPosition(e.target.value)} disabled={pending}>
            <option value="">{t("Select a position")}</option>
            {eligible.map(p => <option key={p.positionNumber} value={p.positionNumber}>#{p.positionNumber} · {holders(p)}</option>)}
          </Select>
        </Field>
      )}

      {method !== "manual" && buyer && (
        <Notice tone="info">Buyer: #{buyer.positionNumber} · {holders(buyer)}</Notice>
      )}
      {method === "order" && !loading && !buyer && (
        <Notice tone="info">{t("No registered buyer has paid this round yet.")}</Notice>
      )}
      {method === "spin" && !loading && !buyer && ready.length < 2 && (
        <Notice tone="info">{t("A spin needs at least two registered buyers who have paid this round.")}</Notice>
      )}

      {price ? (
        <Field id="sfi-price" label={t("Sale price")}>
          <Input id="sfi-price" readOnly value={money(price)} />
        </Field>
      ) : (
        <Field id="sfi-amount" label={t("Sale price ({currency})", { currency })}>
          <Input name="amount" type="number" min={0.01} step={0.01} inputMode="decimal" value={amount} disabled={pending} onChange={e => setAmount(e.target.value)} />
        </Field>
      )}
      <Field id="sfi-notes" label={t("Notes")} optional>
        <Input name="notes" maxLength={1000} value={notes} disabled={pending} onChange={e => setNotes(e.target.value)} />
      </Field>

      <div className="ui-dialog-footer">
        <Button type="button" variant="secondary" disabled={pending} onClick={onCancel}>{t("Cancel")}</Button>
        {method === "spin" && (
          <Button type="button" variant={buyer ? "secondary" : undefined} disabled={pending || ready.length < 2} onClick={() => onSpin(ready)}>
            {buyer ? t("Spin again") : t("Spin for buyer")}
          </Button>
        )}
        {(method !== "spin" || buyer) && (
          <Button type="button" disabled={pending || !buyer} onClick={() => void submit()}>
            {pending ? t("Recording…") : t("Confirm sale")}
          </Button>
        )}
      </div>
    </Dialog>
  );
}

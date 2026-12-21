import assert from "node:assert/strict";
import { test } from "node:test";
import { memberOverviewSummary } from "../src/components/edir/dashboard/member-overview-model.ts";

const empty = () => ({
  product: "EDIR",
  personName: "Member",
  memberName: "Member",
  memberships: [],
  contributionSummary: [],
  contributions: [],
  upcomingMeetings: [],
  otherObligationSummary: { openCount: 0, outstandingAmount: "0" },
});

test("empty member account has zero totals and no invented due date", () => {
  const result = memberOverviewSummary(empty());
  assert.equal(result.financialDataAvailable, true);
  assert.equal(result.activeMemberships, 0);
  assert.equal(result.hasContributions, false);
  assert.equal(result.outstanding, 0);
  assert.equal(result.nextDueDate, undefined);
  assert.deepEqual(result.cases, []);
});

test("uses aggregate balances across memberships rather than the limited recent records", () => {
  const dashboard = empty();
  dashboard.memberships = [
    {
      status: "ACTIVE",
      familyCount: 4,
      aliveFamilyCount: 3,
      deceasedFamilyCount: 1,
      openBenefitCases: 1,
      workspaceName: "A",
      benefitCases: [{ caseId: "case-1" }],
    },
    {
      status: "INACTIVE",
      familyCount: 2,
      aliveFamilyCount: 2,
      deceasedFamilyCount: 0,
      openBenefitCases: 0,
      workspaceName: "B",
      benefitCases: [],
    },
  ];
  dashboard.contributionSummary = [
    {
      openCount: 2,
      scheduledAmount: "1000",
      paidAmount: "400",
      outstandingAmount: "600",
      nextDueDate: "2027-02-01",
    },
    {
      openCount: 1,
      scheduledAmount: "500",
      paidAmount: "300",
      outstandingAmount: "200",
      nextDueDate: "2027-01-01",
    },
  ];
  dashboard.otherObligationSummary = { openCount: 1, outstandingAmount: "50" };
  dashboard.contributions = [
    { obligationType: "REGULAR_CONTRIBUTION", amount: "10" },
  ];
  const result = memberOverviewSummary(dashboard);
  assert.equal(result.activeMemberships, 1);
  assert.equal(result.householdMembers, 6);
  assert.equal(result.aliveMembers, 5);
  assert.equal(result.deceasedMembers, 1);
  assert.equal(result.outstanding, 800);
  assert.equal(result.paid, 700);
  assert.equal(result.scheduled, 1500);
  assert.equal(result.unpaidCount, 3);
  assert.equal(result.nextDueDate, "2027-01-01");
  assert.equal(result.penaltyBalance, "50");
  assert.equal(result.cases[0].workspaceName, "A");
});

test("old API responses do not mix penalty fees with regular contributions", () => {
  const dashboard = empty();
  delete dashboard.otherObligationSummary;
  dashboard.contributionSummary = [{ openCount: 3, outstandingAmount: "900" }];
  dashboard.memberships = [
    {
      status: "ACTIVE",
      familyCount: 0,
      aliveFamilyCount: 0,
      deceasedFamilyCount: 0,
      openBenefitCases: 1,
    },
  ];
  const result = memberOverviewSummary(dashboard);
  assert.equal(result.financialDataAvailable, false);
  assert.equal(result.hasContributions, false);
  assert.equal(result.caseDetailsAvailable, false);
  assert.deepEqual(result.recentFees, []);
  dashboard.otherObligationSummary = { openCount: 1, outstandingAmount: "10" };
  dashboard.contributions = [{ amount: "10" }];
  assert.equal(memberOverviewSummary(dashboard).financialDataAvailable, false);
});

test("recent fees exclude regular contributions and show the newest five without mutating input", () => {
  const dashboard = empty();
  dashboard.contributions = Array.from({ length: 7 }, (_, index) => ({
    obligationType: index === 6 ? "REGULAR_CONTRIBUTION" : "PENALTY",
    createdAt: `2026-12-${String(index + 10).padStart(2, "0")}`,
    amount: "25",
  }));
  const before = structuredClone(dashboard);
  const result = memberOverviewSummary(dashboard);
  assert.equal(result.recentFees.length, 5);
  assert.equal(result.recentFees[0].createdAt, "2026-12-15");
  assert.equal(result.recentFees.at(-1).createdAt, "2026-12-11");
  assert.deepEqual(dashboard, before);
});

import assert from "node:assert/strict";
import { parseRulesCsv, RULES_CSV_TEMPLATE } from "../src/features/edir/rules-csv.ts";

assert.equal(RULES_CSV_TEMPLATE, "\uFEFFRule Number,Name,Description,Rule or setting details\r\n");
assert.deepEqual(
  parseRulesCsv("Name,Rule Number,Rule or setting details\r\nMembership,12,Pay monthly\r\n").rules,
  [{ sequenceNo: "12", name: "Membership", description: "", value: "Pay monthly" }],
);
assert.deepEqual(
  parseRulesCsv("Rule Number,Name,Rule or setting details\r\na-1,Bylaws,Follow them\r\n").rules,
  [{ sequenceNo: "A-1", name: "Bylaws", description: "", value: "Follow them" }],
);
assert.match(
  parseRulesCsv("Name,Rule or setting details\r\nMembership,Pay monthly\r\n").error,
  /Rule Number/,
);
assert.match(
  parseRulesCsv("Rule Number,Name,Rule or setting details\r\n4,First,Content\r\n4,Second,Content\r\n").error,
  /rule number "4" appears more than once/,
);
assert.match(
  parseRulesCsv("Rule Number,Name,Rule or setting details\r\nR/1,First,Content\r\n").error,
  /letters, numbers, and optional hyphens/,
);

console.log("[PASS] Rules CSV imports require valid, unique, manually supplied alphanumeric rule numbers.");

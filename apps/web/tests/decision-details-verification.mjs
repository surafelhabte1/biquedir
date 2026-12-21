import assert from "node:assert/strict";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { DecisionDetails } from "../src/features/edir/decision-details.ts";

const render = text => renderToStaticMarkup(createElement(DecisionDetails, { text }));

const formatted = render("<p><b>Approved</b> <i>today</i> <u>by members</u></p><ol><li>Collect fees</li></ol>");
assert.match(formatted, /<b>Approved<\/b>/);
assert.match(formatted, /<i>today<\/i>/);
assert.match(formatted, /<u>by members<\/u>/);
assert.match(formatted, /<ol><li>Collect fees<\/li><\/ol>/);
const wrappedFormatted = render("<html><ol><li>First</li><li>Second</li></ol><p>This is <b><u><i>formatted</i></u></b>.</p></html>");
assert.match(wrappedFormatted, /<ol><li>First<\/li><li>Second<\/li><\/ol>/);
assert.match(wrappedFormatted, /<b><u><i>formatted<\/i><\/u><\/b>/);
assert.doesNotMatch(wrappedFormatted, /&lt;html&gt;/);
assert.match(render("Amount < 10 & > 2\nNext line"), /Amount &lt; 10 &amp; &gt; 2\nNext line/);
assert.match(render("<p>&lt;script&gt;literal&lt;/script&gt;</p>"), /&lt;script&gt;literal&lt;\/script&gt;/);

const untrusted = render('<p onclick="alert(1)" style="color:red">Approved<script>alert(1)</script><img src=x onerror="alert(1)"><iframe srcdoc="bad"></iframe><a href="javascript:alert(1)">details</a><svg><script>alert(1)</script></svg></p>');
assert.match(untrusted, /Approved/);
assert.match(untrusted, /details/);
assert.doesNotMatch(untrusted, /onclick|onerror|javascript:|srcdoc|<script|<img|<iframe|<svg|style=/);

const malformed = render('<p><math><mtext><table><mglyph><style><!--</style><img title="--><img src=x onerror=alert(1)>"></table></mtext></math>Done</p>');
assert.doesNotMatch(malformed, /<img|<math|<style|<table/);
assert.doesNotThrow(() => render("<div>".repeat(100) + "Text" + "</div>".repeat(100)));

console.log("[PASS] Decision formatting, legacy text and untrusted HTML rendering.");

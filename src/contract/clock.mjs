// SPDX-License-Identifier: AGPL-3.0-only
/**
 * Preloaded into the contract's Adminium (`node --import`): the server's clock
 * starts at `CONTRACT_NOW` (epoch ms) and runs on from there.
 *
 * The contract adds the sample at the moment the demo's practice is pinned to
 * — 09:20 on Tuesday 28 July 2026 in London — so the rows Adminium writes are
 * the rows the demo resolves, on every engine. Only JavaScript's clock moves;
 * the server reads its "now" from it. The contract may set it again while the
 * server runs (`Server.setClock`): a SIGUSR2, the new "now" (epoch ms) in
 * `CONTRACT_CLOCK_FILE`, and it runs on from there — the morning a review
 * e-mail is due, without a second boot.
 */
import { readFileSync } from "node:fs";

const target = Number(process.env.CONTRACT_NOW);
if (Number.isFinite(target)) {
  const RealDate = Date;
  let offset = target - RealDate.now();
  const file = process.env.CONTRACT_CLOCK_FILE;
  if (file) {
    process.on("SIGUSR2", () => {
      const next = Number(readFileSync(file, "utf8").trim());
      if (Number.isFinite(next)) offset = next - RealDate.now();
    });
  }
  class ContractDate extends RealDate {
    constructor(...args) {
      if (args.length === 0) super(RealDate.now() + offset);
      else super(...args);
    }
    static now() {
      return RealDate.now() + offset;
    }
  }
  globalThis.Date = ContractDate;
}

import { describe, expect, it } from "vitest";
import { makeContribution } from "../../../test/factories";
import { countToEdit, countTodayContributions, formatQueueCount } from "../dailyProgress";

// 4 November 2026, 12:00 in Almaty (UTC+5).
const now = new Date("2026-11-04T07:00:00Z");

describe("countTodayContributions", () => {
  it("uses the Asia/Almaty day, not the UTC day", () => {
    const contributions = [
      makeContribution(1, ["2026-11-03T18:59:59Z"]), // 3 November, 23:59:59
      makeContribution(2, ["2026-11-03T19:00:00Z"]), // 4 November, 00:00
      makeContribution(3, ["2026-11-04T18:59:59Z"]), // 4 November, 23:59:59
      makeContribution(4, ["2026-11-04T19:00:00Z"]), // 5 November, 00:00
    ];
    expect(countTodayContributions(contributions, now)).toBe(2);
  });

  it("does not count a new version of an old contribution", () => {
    const old = makeContribution(
      1,
      ["2026-11-01T07:00:00Z", "needs_edit"],
      ["2026-11-04T06:00:00Z"]
    );
    expect(countTodayContributions([old], now)).toBe(0);
  });

  it("counts a contribution once when it was edited on the same day", () => {
    const edited = makeContribution(
      1,
      ["2026-11-04T05:00:00Z", "needs_edit"],
      ["2026-11-04T06:00:00Z"]
    );
    expect(countTodayContributions([edited], now)).toBe(1);
  });

  it("counts more than ten answers", () => {
    const many = Array.from({ length: 12 }, (_, index) =>
      makeContribution(index + 1, ["2026-11-04T06:00:00Z"])
    );
    expect(countTodayContributions(many, now)).toBe(12);
  });
});

describe("menu counters", () => {
  it("counts only contributions whose latest version needs an edit", () => {
    const date = "2026-11-01T07:00:00Z";
    const resent = makeContribution(2, [date, "needs_edit"], [date, "submitted"]);
    const again = makeContribution(3, [date, "submitted"], [date, "needs_edit"]);
    const unordered = { ...again, versions: [...again.versions].reverse() };
    expect(countToEdit([makeContribution(1, [date, "needs_edit"]), resent, unordered])).toBe(2);
  });

  it("shows 20+ when the queue may be longer than one response", () => {
    expect(formatQueueCount(19)).toBe("19");
    expect(formatQueueCount(20)).toBe("20+");
  });
});

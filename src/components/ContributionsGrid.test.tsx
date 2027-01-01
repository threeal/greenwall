import { expect, test } from "vitest";
import { render } from "vitest-browser-react";
import { userEvent } from "vitest/browser";
import type { ContributionDay } from "../types.ts";
import styles from "./ContributionsGrid.module.css";
import ContributionsGrid, { buildGrid } from "./ContributionsGrid.tsx";

const TODAY = new Date(2026, 7, 24); // Monday, Aug 24 2026

test("buildGrid returns 53 weeks ending today, all level 0 when there is no data", () => {
  const { weeks, monthLabels } = buildGrid([], TODAY);

  expect(weeks).toHaveLength(53);
  expect(weeks.map((week) => week.length)).toEqual([
    ...Array.from({ length: 52 }, () => 7),
    2,
  ]);
  expect(weeks.at(-1)?.at(-1)?.date).toBe("2026-08-24");
  for (const week of weeks) {
    for (const cell of week) {
      expect(cell.level).toBe(0);
    }
  }
  expect(monthLabels.some((label) => label.text === "Aug")).toBe(true);
});

test("buildGrid maps contribution levels onto matching dates and leaves out dates after today", () => {
  const contributions: ContributionDay[] = [
    { date: "2026-08-20", count: 2, level: 2 },
    { date: "2026-08-24", count: 5, level: 3 },
    { date: "2026-08-26", count: 9, level: 4 }, // after TODAY, must not apply
  ];

  const { weeks } = buildGrid(contributions, TODAY);
  const byDate = new Map(weeks.flat().map((cell) => [cell.date, cell.level]));

  expect(byDate.get("2026-08-20")).toBe(2);
  expect(byDate.get("2026-08-24")).toBe(3);
  expect(byDate.get("2026-08-21")).toBe(0);
  expect(byDate.has("2026-08-26")).toBe(false);
});

test("buildGrid totals the contributions on the grid's days only", () => {
  const contributions: ContributionDay[] = [
    { date: "2025-08-23", count: 100, level: 4 }, // before the grid's first day, must not count
    { date: "2025-08-24", count: 3, level: 1 },
    { date: "2026-08-24", count: 5, level: 3 },
    { date: "2026-08-25", count: 100, level: 4 }, // after TODAY, must not count
  ];

  expect(buildGrid(contributions, TODAY).total).toBe(8);
});

test("buildGrid leaves out the month label for a first of the month after today", () => {
  const { monthLabels } = buildGrid([], new Date(2026, 7, 31)); // Monday, Aug 31 2026, the day before Tuesday, Sep 1

  expect(monthLabels.at(-1)?.text).toBe("Aug");
});

test("buildGrid describes each day up to today in a tooltip", () => {
  const contributions: ContributionDay[] = [
    { date: "2026-08-01", count: 1, level: 1 },
    { date: "2026-08-22", count: 7, level: 3 },
  ];

  const { weeks } = buildGrid(contributions, TODAY);
  const byDate = new Map(weeks.flat().map((cell) => [cell.date, cell.tooltip]));

  expect(byDate.get("2026-08-01")).toBe("1 contribution on August 1st.");
  expect(byDate.get("2026-08-02")).toBe("No contributions on August 2nd.");
  expect(byDate.get("2026-08-03")).toBe("No contributions on August 3rd.");
  expect(byDate.get("2026-08-12")).toBe("No contributions on August 12th.");
  expect(byDate.get("2026-08-22")).toBe("7 contributions on August 22nd.");
  expect(byDate.has("2026-08-25")).toBe(false);
});

test("renders an empty grid with month and day labels when there is no data", async () => {
  const screen = await render(
    <ContributionsGrid contributions={[]} today={TODAY} />,
  );
  await expect.element(screen.getByText("Mon", { exact: true })).toBeVisible();
  await expect.element(screen.getByText("Wed", { exact: true })).toBeVisible();
  await expect.element(screen.getByText("Fri", { exact: true })).toBeVisible();
  await expect.element(screen.getByText("Aug", { exact: true })).toBeVisible();
  await expect.element(screen.getByText("Less")).toBeVisible();
  await expect.element(screen.getByText("More")).toBeVisible();
  expect(document.querySelectorAll(`.${styles.cell}`)).toHaveLength(
    52 * 7 + 2 + 5,
  );
  expect(document.querySelectorAll(`.${styles.level0}`)).toHaveLength(
    52 * 7 + 2 + 1,
  );
});

test("colors a cell according to the contribution level for its date", async () => {
  const contributions: ContributionDay[] = [
    { date: "2026-08-24", count: 10, level: 3 },
  ];
  const screen = await render(
    <ContributionsGrid contributions={contributions} today={TODAY} />,
  );
  await expect.element(screen.getByText("Aug", { exact: true })).toBeVisible();
  expect(document.querySelectorAll(`.${styles.level3}`)).toHaveLength(2);
});

test("shows the total contributions on the grid when asked to", async () => {
  const contributions: ContributionDay[] = [
    { date: "2026-08-20", count: 1234, level: 4 },
    { date: "2026-08-24", count: 1, level: 1 },
  ];
  const screen = await render(
    <ContributionsGrid contributions={contributions} today={TODAY} showTotal />,
  );
  await expect
    .element(screen.getByText("1,235 contributions in the last year"))
    .toBeVisible();
});

test("shows a single contribution in the total as singular", async () => {
  const contributions: ContributionDay[] = [
    { date: "2026-08-24", count: 1, level: 1 },
  ];
  const screen = await render(
    <ContributionsGrid contributions={contributions} today={TODAY} showTotal />,
  );
  await expect
    .element(screen.getByText("1 contribution in the last year"))
    .toBeVisible();
});

test("hides the total contributions by default", async () => {
  const screen = await render(
    <ContributionsGrid contributions={[]} today={TODAY} />,
  );
  await expect.element(screen.getByText("Less")).toBeVisible();
  await expect
    .element(screen.getByText(/in the last year/))
    .not.toBeInTheDocument();
});

test("attaches a tooltip describing the day to a cell", async () => {
  const contributions: ContributionDay[] = [
    { date: "2026-08-24", count: 10, level: 3 },
  ];
  const screen = await render(
    <ContributionsGrid contributions={contributions} today={TODAY} />,
  );
  await expect.element(screen.getByText("Aug", { exact: true })).toBeVisible();
  expect(
    document.querySelector('[data-tooltip="10 contributions on August 24th."]'),
  ).not.toBeNull();
});

/**
 * Gets the tooltip shown over the grid.
 * @returns The tooltip element, or null when none is shown.
 */
function shownTooltip() {
  return document.querySelector<HTMLElement>(`.${styles.tooltip}`);
}

test("shows a cell's tooltip while it is hovered", async () => {
  const contributions: ContributionDay[] = [
    { date: "2026-08-24", count: 10, level: 3 },
  ];
  const screen = await render(
    <ContributionsGrid contributions={contributions} today={TODAY} />,
  );
  const cell = screen.getByRole("gridcell", {
    name: "10 contributions on August 24th.",
  });

  await cell.hover();
  await expect
    .poll(() => shownTooltip()?.textContent)
    .toBe("10 contributions on August 24th.");

  await cell.unhover();
  await expect.poll(shownTooltip).toBeNull();
});

test("shows a cell's tooltip while it has focus", async () => {
  await render(<ContributionsGrid contributions={[]} today={TODAY} />);

  await userEvent.keyboard("{Tab}");
  await expect
    .poll(() => shownTooltip()?.textContent)
    .toBe("No contributions on August 24th.");

  await userEvent.keyboard("{ArrowLeft}");
  await expect
    .poll(() => shownTooltip()?.textContent)
    .toBe("No contributions on August 17th.");

  await userEvent.keyboard("{Tab}");
  await expect.poll(shownTooltip).toBeNull();
});

test("keeps a tooltip within the screen for a cell at its edge", async () => {
  const contributions: ContributionDay[] = [
    { date: "2025-08-24", count: 1, level: 1 }, // the grid's first day
    { date: "2026-08-24", count: 5, level: 3 },
  ];
  const screen = await render(
    <ContributionsGrid contributions={contributions} today={TODAY} />,
  );
  const tooltipRect = async (name: string) => {
    await screen.getByRole("gridcell", { name }).hover();
    await expect.poll(() => shownTooltip()?.textContent).toBe(name);
    return shownTooltip()?.getBoundingClientRect();
  };

  const last = await tooltipRect("5 contributions on August 24th.");
  expect(last?.right).toBeLessThanOrEqual(window.innerWidth - 8);

  const first = await tooltipRect("1 contribution on August 24th.");
  expect(first?.left).toBeGreaterThanOrEqual(8);
});

test("moves a tooltip along with its cell as the grid scrolls", async () => {
  const screen = await render(
    <ContributionsGrid contributions={[]} today={TODAY} />,
  );
  // Keeps the pointer off the grid, or scrolling would hover whichever cell moves under it.
  await screen.getByText("Less").hover();
  const tooltipLeft = () => shownTooltip()?.getBoundingClientRect().left;

  // Focuses a cell away from the screen's sides, where the tooltip would stop moving to stay inside.
  await userEvent.keyboard(`{Tab}${"{ArrowLeft}".repeat(15)}`);
  await expect
    .poll(() => shownTooltip()?.textContent)
    .toBe("No contributions on May 11th.");
  const before = tooltipLeft() ?? NaN;

  document.querySelector(`.${styles.scroller}`)?.scrollBy(-50, 0);
  await expect.poll(tooltipLeft).toBe(before + 50);
});

test("opens a tooltip below its cell when there is no room above it", async () => {
  const screen = await render(
    <ContributionsGrid contributions={[]} today={TODAY} />,
  );
  const rects = async (name: string) => {
    const cell = screen.getByRole("gridcell", { name });
    await cell.hover();
    await expect.poll(() => shownTooltip()?.textContent).toBe(name);
    return {
      cell: cell.element().getBoundingClientRect(),
      tooltip: shownTooltip()?.getBoundingClientRect(),
    };
  };

  // The grid sits at the top of the frame, leaving no room above its first row.
  const top = await rects("No contributions on August 23rd.");
  expect(top.tooltip?.top).toBeGreaterThan(top.cell.bottom);

  const bottom = await rects("No contributions on August 22nd.");
  expect(bottom.tooltip?.bottom).toBeLessThan(bottom.cell.top);
});

test("exposes the grid to screen readers by weekday, with each cell named after its tooltip", async () => {
  const contributions: ContributionDay[] = [
    { date: "2026-08-24", count: 10, level: 3 },
  ];
  const screen = await render(
    <ContributionsGrid contributions={contributions} today={TODAY} />,
  );
  await expect
    .element(screen.getByRole("grid", { name: "Contributions" }))
    .toBeVisible();
  expect(screen.getByRole("row").elements()).toHaveLength(7);
  await expect
    .element(screen.getByRole("rowheader", { name: "Tuesday" }))
    .toBeInTheDocument();
  await expect
    .element(
      screen.getByRole("gridcell", {
        name: "10 contributions on August 24th.",
      }),
    )
    .toBeVisible();
});

test("moves the focus between cells with the arrow keys", async () => {
  const contributions: ContributionDay[] = [
    { date: "2025-08-24", count: 1, level: 1 }, // the grid's first day
    { date: "2026-08-24", count: 5, level: 3 },
  ];
  const screen = await render(
    <ContributionsGrid contributions={contributions} today={TODAY} />,
  );
  const cell = (name: string) => screen.getByRole("gridcell", { name });

  await userEvent.keyboard("{Tab}");
  await expect.element(cell("5 contributions on August 24th.")).toHaveFocus();

  await userEvent.keyboard("a{ArrowDown}{ArrowRight}");
  await expect.element(cell("5 contributions on August 24th.")).toHaveFocus();

  await userEvent.keyboard("{ArrowLeft}");
  await expect.element(cell("No contributions on August 17th.")).toHaveFocus();

  await userEvent.keyboard("{ArrowUp}{ArrowUp}");
  await expect.element(cell("No contributions on August 16th.")).toHaveFocus();

  await cell("1 contribution on August 24th.").click();
  await userEvent.keyboard("{ArrowLeft}");
  await expect.element(cell("1 contribution on August 24th.")).toHaveFocus();

  await userEvent.keyboard("{ArrowRight}");
  await expect.element(cell("No contributions on August 31st.")).toHaveFocus();
});

test("leaves only one cell reachable with the Tab key", async () => {
  const screen = await render(
    <ContributionsGrid contributions={[]} today={TODAY} />,
  );
  await expect.element(screen.getByRole("grid")).toBeVisible();
  expect(document.querySelectorAll('td[tabindex="0"]')).toHaveLength(1);
});

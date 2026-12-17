import { test, expect } from "@playwright/test";
import { cardConcepts } from "../src/modules/media/card-concepts";
import { cardTemplates } from "../src/modules/media/catalog";
import { createDesign } from "../src/modules/design/contracts";
import { foldCard, textPanel } from "../src/modules/design/folded-card";

test("the launch catalog retains 101 concepts, with only the 35 lettering designs available", () => {
  expect(cardConcepts).toHaveLength(101);
  const available = new Set<string>(cardTemplates.map(template => template.id));
  expect(cardConcepts.filter(item => available.has(item.template_id))).toHaveLength(35);
  for (const item of cardConcepts) {
    expect(available.has(item.template_id), item.id).toBe(!item.needs_art);
    if (item.needs_art) continue;
    const card = foldCard(createDesign("card", item.occasion, item.template_id));
    expect(card.blocks.find(block => textPanel(block) === "front")?.text).toBe(item.front);
    expect(card.blocks.find(block => block.id === "punchline")?.text).toBe(item.inside_right);
    expect(card.blocks.find(block => block.id === "message")?.text).toBe("");
    expect(card.blocks.find(block => block.id === "signature")?.text).toBe(item.signoff);
  }
});

test("card template hooks and payoffs are distinct and fit the copy budgets", () => {
  const hooks = new Set<string>();
  for (const template of cardTemplates) {
    if (template.id === "blank") continue;
    const card = foldCard(createDesign("card", template.category, template.id));
    const hook = card.blocks.find(block => textPanel(block) === "front")?.text.trim() || "";
    const payoff = card.blocks.find(block => block.id === "punchline")?.text.trim() || "";
    expect(hook, template.id).toBeTruthy();
    expect(payoff, template.id).toBeTruthy();
    expect(payoff, template.id).not.toBe(hook);
    expect(hooks.has(hook.toLowerCase()), template.id).toBe(false);
    hooks.add(hook.toLowerCase());
    expect(hook.split(/\s+/).length, template.id).toBeLessThanOrEqual(15);
    expect(payoff.split(/\s+/).length, template.id).toBeLessThanOrEqual(25);
    if (/remembrance|sympathy/i.test(template.category)) expect(hook + " " + payoff).not.toMatch(/\b(celebrate|party|wish|laughter|congratulations)\b/i);
  }
});

test("seasonal features and holiday visibility use calendar dates", async () => {
  const { seasonalHolidays } = await import("../src/modules/media/holidays");
  const january = seasonalHolidays(new Date(2027, 0, 20));
  expect(january.featured?.name).toBe("Valentine's Day");
  expect(january.upcoming.some(holiday => holiday.name === "Lunar New Year")).toBe(true);
  const march = seasonalHolidays(new Date(2027, 2, 10));
  expect(march.featured?.name).toBe("Easter");
  expect(march.featured?.day.toISOString().slice(0, 10)).toBe("2027-03-28");
});

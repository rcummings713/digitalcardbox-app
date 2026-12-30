import { test, expect } from "@playwright/test";
import { cardConcepts } from "../src/modules/media/card-concepts";
import { cardTemplates } from "../src/modules/media/catalog";
import { createDesign, designPhotos, photoLibrary, validateDesign } from "../src/modules/design/contracts";
import { cardCategory } from "../src/modules/media/card-occasions";
import { contrastRatio } from "../src/modules/design/contrast";
import { letteringPresets, readableFoil } from "../src/modules/design/lettering";
import { foldCard, paperFinishes, textPanel } from "../src/modules/design/folded-card";

test("the launch catalog retains 125 concepts, with 59 original lettering designs available", () => {
  expect(cardConcepts).toHaveLength(125);
  const available = new Set<string>(cardTemplates.map(template => template.id));
  expect(cardConcepts.filter(item => available.has(item.template_id))).toHaveLength(59);
  for (const item of cardConcepts) {
    expect(available.has(item.template_id), item.id).toBe(!item.needs_art);
    if (item.needs_art) continue;
    const card = foldCard(createDesign("card", item.occasion, item.template_id));
    expect(card.blocks.filter(block => textPanel(block) === "front").map(block => block.text).join(" ").replace(/ ,/g, ",").replace(/ \./g, ".")).toBe(item.front);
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
    const hook = card.blocks.filter(block => textPanel(block) === "front").map(block => block.text).join(" ").replace(/ ,/g, ",").replace(/ \./g, ".").trim() || "";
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

test("new card templates use their catalog occasion and have no printed inside-left copy", () => {
  for (const template of cardTemplates) {
    if (template.id === "blank") continue;
    const card = createDesign("card", template.category, template.id);
    expect(card.occasion, template.id).toBe(cardCategory(template.category));
    expect(card.blocks.filter(block => textPanel(block) === "insideLeft"), template.id).toEqual([]);
    expect(validateDesign(card, "card")?.occasion).toBe(card.occasion);
    if (["Sympathy", "Get well"].includes(card.occasion))
      expect(card.envelope).toMatchObject({ liner: "plain", seal: "none", stamp: "none" });
  }
  expect(createDesign("card", "Wedding", "card-xm-04-v1").envelope).toMatchObject({ liner: "christmas", stamp: "snowflake" });
});

test("version 1 folds the original stock note and preserves version 2 stored copy", () => {
  const legacy = {
    version: 1, kind: "card", occasion: "Wedding", template: "botanical", palette: "ivory", font: "serif",
    blocks: [{ id: "message", label: "Message", text: "Our original note.", x: 12, y: 50, width: 76, height: 31, size: 18, align: "center" }],
  } as const;
  const folded = foldCard({ ...legacy, blocks: [...legacy.blocks] });
  expect(folded.blocks).toEqual([
    { ...legacy.blocks[0], panel: "insideRight", x: 10, y: 22, width: 80, height: 53 },
    { id: "signature", label: "Signature", text: "", panel: "insideRight", x: 12, y: 79, width: 76, height: 14, size: 20, align: "center", font: "script" },
    { id: "inside-sentiment", label: "Printed sentiment", text: "To a lifetime of little joys, together.", panel: "insideLeft",
      x: 12, y: 36, width: 76, height: 31, size: 27, align: "center", font: "serif" },
  ]);
  expect(folded.envelope).toEqual({ liner: "botanical", seal: "wax", stamp: "botanical" });
  expect(foldCard(folded)).toEqual(folded);
});

test("lettering palettes provide readable foil stops and distinct adjacent layouts", () => {
  const finishes = ["gold", "rose-gold", "silver", "copper", "red", "green", "blue"];
  const papers = ["#f9eeea", "#fff9ed", "#edf0e7", "#263b50", "#223e34", "#492a45", "#f0e7f3", "#e7eef1", "#757575"];
  for (const paper of papers)
    for (const finish of finishes)
      for (const stop of readableFoil(finish, paper)) expect(contrastRatio(stop, paper), finish + " on " + paper).toBeGreaterThanOrEqual(4.5);
  const presets = Object.values(letteringPresets);
  expect(new Set(presets.map(preset => preset.layout)).size).toBeGreaterThanOrEqual(4);
  expect(new Set(presets.map(preset => preset.font)).size).toBeGreaterThanOrEqual(3);
  for (const [index, preset] of presets.entries()) {
    expect(presets.filter(other => preset.accent && other.accent === preset.accent).length).toBeLessThanOrEqual(4);
    if (index) expect([preset.layout, preset.accent]).not.toEqual([presets[index - 1].layout, presets[index - 1].accent]);
  }
  const birthday = createDesign("card", "Birthday", "card-bd-06-v1");
  const size = birthday.blocks.find(block => block.text === "30,")!.size;
  expect(size).toBeGreaterThanOrEqual(2 * Math.max(...birthday.blocks.filter(block => block.panel === "front" && block.text !== "30,").map(block => block.size)));
  expect(letteringPresets["XM-04"].layout).toBe("list");
  expect(letteringPresets["NY-02"].accent).toBe("clock");
});

test("paper finishes round-trip through the shared validator without altering other faces", () => {
  const card = foldCard(createDesign("card", "Wedding", "studio-black-tie-v1"));
  for (const paper of Object.keys(paperFinishes) as (keyof typeof paperFinishes)[]) {
    const updated = { ...card, pages: { ...card.pages, front: { ...card.pages.front, paper } } };
    expect(validateDesign(updated, "card")?.pages).toEqual(updated.pages);
  }
});

test("saved throwback photos keep their original artwork outside the current library", () => {
  const card = createDesign("card", "Wedding", "blank");
  for (const [source, file] of [
    ["summer2006", "summer"], ["gradePicnic", "picnic"], ["birthday1996", "birthday"],
  ] as const) {
    const image = { id: "image-studio", source, alt: "", x: 6, y: 9, width: 88, height: 49, fit: "cover" };
    expect(validateDesign({ ...card, images: [image] }, "card").images?.[0].source).toBe(source);
    expect(designPhotos[source].url).toBe(`/images/studio/throwback-${file}.png`);
    expect(Object.values(photoLibrary).filter(photo => photo.label === designPhotos[source].label))
      .toMatchObject([{ url: `/images/studio/throwback-${file}.webp` }]);
  }
});

test("template controls round trip only bounded formatting and native graphics", () => {
  const design = createDesign("invitation", "Wedding", "blank");
  const style = { align: "justify", tracking: .05, leading: 1.3, rotation: -10, effect: "lift" as const, opacity: .75, strike: true, uppercase: true };
  Object.assign(design.blocks[0], style);
  design.elements = [{ id: "foil-1", style: "circle", x: 4, y: 10, width: 30, height: 20,
    stroke: 1, color: "#afbdda", rotation: 5, opacity: .9, locked: false }];
  design.images = [{ id: "image-photo", alt: "", x: 0, y: 0, width: 40, height: 50, source: "bridalFlowers",
    fit: "cover", flipX: true, flipY: true, opacity: .5, saturation: -100, brightness: 10, contrast: 12, filter: "Mono" }];
  const saved = validateDesign(JSON.parse(JSON.stringify(design)), "invitation");
  expect(saved.blocks[0]).toMatchObject(style);
  expect(saved.elements).toEqual(design.elements);
  expect(saved.images).toEqual(design.images);
  for (const patch of [{ opacity: -1 }, { leading: NaN }, { tracking: 1 }, { rotation: 181 }, { strike: 1 },
    { uppercase: "true" }, { effect: "url(other)" }]) {
    expect(() => validateDesign({ ...design, blocks: [{ ...design.blocks[0], ...patch }] })).toThrow();
  }
  for (const patch of [{ filter: "url(external)" }, { brightness: 101 }, { contrast: "1" }, { saturation: -101 }, { flipY: 1 }, { opacity: 1.1 }, { flipX: "no" }]) {
    expect(() => validateDesign({ ...design, images: [{ ...design.images![0], ...patch }] })).toThrow();
  }
  expect(() => validateDesign({ ...design, elements: Array(41).fill(design.elements[0]) })).toThrow();
  expect(() => validateDesign({ ...design, elements: [{ ...design.elements[0], style: "unknown" }] })).toThrow();
  expect(() => validateDesign({ ...createDesign("card"), elements: design.elements })).toThrow();
});

test("Studio matches lettering from the source and respects ink and typeface overrides", async ({ page }) => {
  await page.goto("/cards");
  const result = await page.evaluate(async () => {
    const modulePath = "/src/ui/artist/lettering.ts";
    const { samplePrint, fitLettering, loadTypefaces } = await import(modulePath);
    const fonts = await loadTypefaces();
    const sheet = { x:0,y:0,width:100,height:100 };
    const canvas = document.createElement("canvas");
    canvas.width = 800;
    canvas.height = 1120;
    const ctx = canvas.getContext("2d")!;
    ctx.fillStyle = "#610618";
    ctx.fillRect(0,0,800,1120);
    const box = {x:10,y:84,width:55,height:6};
    const empty = samplePrint(canvas,box);
    const text = "FROM THE FAMILY";
    ctx.font = '700 24px "Montserrat"';
    ctx.fillStyle = "#da9659";
    ctx.letterSpacing = "4px";
    ctx.fillText(text,100,990);
    const auto = fitLettering(canvas,box,sheet,text,fonts);
    const custom = fitLettering(canvas,box,sheet,text,fonts,[{font:"nunito"}],"#aabbcc","left");
    return { empty,auto,custom };
  });
  expect(result.empty).toBeUndefined();
  expect(result.auto).toMatchObject({color:"#da9659",uppercase:true,font:"montserrat",bold:true});
  expect(result.auto.tracking).toBeGreaterThan(.08);
  expect(result.custom).toMatchObject({color:"#aabbcc",font:"nunito",align:"left"});
});

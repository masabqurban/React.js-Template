import AxeBuilder from "@axe-core/playwright";
import { expect, test, type Page } from "@playwright/test";

import { signIn } from "./helpers";

async function seriousViolations(page: Page, include?: string) {
  let builder = new AxeBuilder({ page })
    .withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa"])
    // Dev tools are not part of the shipped UI.
    .exclude(".tsqd-parent-container");
  if (include) {
    builder = builder.include(include);
  }
  const results = await builder.analyze();
  return results.violations
    .filter((v) => v.impact === "serious" || v.impact === "critical")
    .map(({ id, help, nodes }) => ({
      id,
      help,
      targets: nodes.map((n) => n.target),
    }));
}

const screens = [
  { path: "/", heading: "Dashboard" },
  { path: "/users", heading: "Users" },
  { path: "/users/usr_0001", heading: "Demo Admin" },
  { path: "/settings", heading: "Settings" },
];

// The theme can be light, dark or follow the OS, so contrast is checked in both.
for (const colorScheme of ["light", "dark"] as const) {
  test.describe(`${colorScheme} mode`, () => {
    test.use({ colorScheme });

    test("sign-in page has no serious violations", async ({ page }) => {
      await page.goto("/login");
      await expect(
        page.getByRole("heading", { name: "Sign in" }),
      ).toBeVisible();
      expect(await seriousViolations(page)).toEqual([]);
    });

    test("signed-in screens have no serious violations", async ({ page }) => {
      await signIn(page);
      for (const { path, heading } of screens) {
        await page.goto(path);
        await expect(
          page.getByRole("heading", { level: 1, name: heading }),
        ).toBeVisible();
        expect(await seriousViolations(page), path).toEqual([]);
      }
    });

    test("open menus, dialogs and mobile drawer have no serious violations", async ({
      page,
    }) => {
      await signIn(page, "/users");

      const accountMenu = page.getByRole("button", {
        name: "Demo Admin account menu",
      });
      await accountMenu.click();
      await expect(page.getByRole("menu")).toBeVisible();
      expect(
        await seriousViolations(page, '[role="menu"]'),
        "account menu",
      ).toEqual([]);
      await page.keyboard.press("Escape");
      await expect(page.getByRole("menu")).toBeHidden();

      await page.getByRole("button", { name: "Add user" }).click();
      const addDialog = page.getByRole("dialog", { name: "Add user" });
      await expect(addDialog).toBeVisible();
      expect(
        await seriousViolations(page, '[role="dialog"]'),
        "add user dialog",
      ).toEqual([]);
      await addDialog.getByRole("button", { name: "Close" }).click();
      await expect(addDialog).toBeHidden();

      await page
        .getByRole("button", { name: /^Actions for (?!Demo Admin)/ })
        .first()
        .click();
      await expect(page.getByRole("menu")).toBeVisible();
      expect(
        await seriousViolations(page, '[role="menu"]'),
        "row actions menu",
      ).toEqual([]);

      await page.getByRole("menuitem", { name: "Delete" }).click();
      const deleteDialog = page.getByRole("alertdialog", {
        name: "Delete user?",
      });
      await expect(deleteDialog).toBeVisible();
      expect(
        await seriousViolations(page, '[role="alertdialog"]'),
        "delete user alertdialog",
      ).toEqual([]);
      await deleteDialog.getByRole("button", { name: "Cancel" }).click();
      await expect(deleteDialog).toBeHidden();

      const openMenu = page.getByRole("button", { name: "Open menu" });
      if (await openMenu.isVisible()) {
        await openMenu.click();
        const drawer = page.getByRole("dialog", { name: "Menu" });
        await expect(drawer).toBeVisible();
        expect(
          await seriousViolations(page, '[role="dialog"]'),
          "mobile drawer",
        ).toEqual([]);
        await drawer.getByRole("button", { name: "Close navigation" }).click();
        await expect(drawer).toBeHidden();
      }
    });
  });
}

test.describe("mobile navigation drawer", () => {
  test.use({ viewport: { width: 320, height: 568 } });

  test("opens, fits on 320px viewports, closes via button, and navigates", async ({
    page,
  }) => {
    await signIn(page);
    await expect(
      page.getByRole("button", { name: "Demo Admin account menu" }),
    ).toBeVisible();

    const openMenu = page.getByRole("button", { name: "Open menu" });
    await expect(openMenu).toBeVisible();
    await openMenu.click();

    const drawer = page.getByRole("dialog", { name: "Menu" });
    await expect(drawer).toBeVisible();

    const box = await drawer.boundingBox();
    expect(box).not.toBeNull();
    expect(box!.x).toBeGreaterThanOrEqual(0);
    expect(box!.width).toBeLessThanOrEqual(272);

    expect(
      await seriousViolations(page, '[role="dialog"]'),
      "320px mobile drawer",
    ).toEqual([]);

    await drawer.getByRole("button", { name: "Close navigation" }).click();
    await expect(drawer).toBeHidden();

    await openMenu.click();
    await expect(drawer).toBeVisible();
    await drawer
      .getByRole("navigation", { name: "Mobile" })
      .getByRole("link", { name: "Users", exact: true })
      .click();
    await expect(drawer).toBeHidden();
    await expect(page).toHaveURL(/\/users$/);
  });
});

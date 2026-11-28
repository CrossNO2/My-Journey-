import { expect, test } from '@playwright/test';

test.describe('Four-Island Career Map E2E Redesign', () => {
  test.beforeEach(async ({ page }) => {
    await page.addInitScript(() => {
      window.localStorage.clear();
    });
  });

  test('desktop landing opens directly to Four-Island World Map with all 4 islands, Graduation Beacon, and deterministic traveler state', async ({
    page,
  }) => {
    await page.setViewportSize({ width: 1280, height: 800 });
    await page.goto('/');

    // No stat-card dashboard before the map
    await expect(page.getByText('Milestones Completed')).toHaveCount(0);
    await expect(page.getByText('One journey. Four islands. A future to build.')).toBeVisible();

    const worldMap = page.getByLabel('Four-Island Career World Map');
    await expect(worldMap).toBeVisible();
    await expect(worldMap).toHaveAttribute('data-current-island', 'foundation');

    // All 4 islands + PTIT Graduation Beacon are accessible buttons
    await expect(worldMap.getByRole('button', { name: /Foundation Island/i })).toBeVisible();
    await expect(worldMap.getByRole('button', { name: /The Grand Arena/i })).toBeVisible();
    await expect(worldMap.getByRole('button', { name: /Cloud Kingdom/i })).toBeVisible();
    await expect(worldMap.getByRole('button', { name: /AI Frontier/i })).toBeVisible();
    await expect(
      worldMap.getByRole('button', { name: /PTIT Graduation Beacon/i }),
    ).toBeVisible();
    await expect(worldMap.getByTestId('you-are-here-beacon')).toBeVisible();

    // Clicking Graduation Beacon opens MilestoneDetailPanel for ptit-graduation-2029
    await worldMap.getByRole('button', { name: /PTIT Graduation Beacon/i }).click();
    await expect(page.getByRole('dialog')).toBeVisible();
    await expect(page.getByText(/PTIT Graduation — September 15, 2029/i)).toBeVisible();
    await page.getByRole('button', { name: /Close milestone details/i }).click();
  });

  test('exploring islands, adding pre-bound milestone, and advancing/reverting traveler state', async ({
    page,
  }) => {
    await page.setViewportSize({ width: 1280, height: 800 });
    await page.goto('/');

    const worldMap = page.getByLabel('Four-Island Career World Map');

    // Enter Cloud Kingdom
    await worldMap.getByRole('button', { name: /Cloud Kingdom/i }).click();
    await expect(page.getByRole('heading', { name: 'Cloud Kingdom' })).toBeVisible();
    await expect(page.getByText('Cloud Engineering')).toBeVisible();
    await expect(page.getByText('DevOps Engineering')).toBeVisible();

    // Complete a Cloud Kingdom milestone and verify traveler advances to cloud
    await page
      .getByRole('button', { name: /Phase 2: AWS Cloud Engineering/i })
      .click();
    await expect(page.getByRole('dialog')).toBeVisible();
    await page.getByRole('button', { name: 'Completed', exact: true }).click();
    await page.getByRole('button', { name: /Close milestone details/i }).click();

    await page.getByRole('button', { name: /Return to World Map/i }).click();
    await expect(worldMap).toHaveAttribute('data-current-island', 'cloud');
    await expect(
      worldMap.locator('[data-route-id="foundation-cloud"]'),
    ).toHaveAttribute('data-route-state', 'completed');

    // Reopen milestone back to Upcoming and verify traveler moves back to foundation
    await worldMap.getByRole('button', { name: /Cloud Kingdom/i }).click();
    await page
      .getByRole('button', { name: /Phase 2: AWS Cloud Engineering/i })
      .click();
    await page.getByRole('button', { name: 'Upcoming', exact: true }).click();
    await page.getByRole('button', { name: /Close milestone details/i }).click();

    // Add milestone inside Cloud Kingdom pre-bound to cloud island
    await page.getByRole('button', { name: /^Add Milestone$/i }).last().click();
    const formDialog = page.getByRole('dialog');
    await expect(formDialog.getByLabel(/Career Island/i)).toHaveValue('cloud');
    await formDialog.getByLabel(/Title \*/i).fill('EKS Blue-Green Lab');
    await formDialog.getByRole('button', { name: /Create Milestone/i }).click();

    await expect(page.getByText('EKS Blue-Green Lab')).toBeVisible();

    // Clicking World Map in Header resets back to WorldMap
    await page.getByRole('button', { name: /World Map/i }).click();
    await expect(worldMap).toBeVisible();
    await expect(worldMap).toHaveAttribute('data-current-island', 'foundation');
  });

  test('Grand Arena displays 3 annual trails and AI Frontier climbs to Graduation', async ({
    page,
  }) => {
    await page.setViewportSize({ width: 1280, height: 800 });
    await page.goto('/');

    const worldMap = page.getByLabel('Four-Island Career World Map');
    await worldMap.getByRole('button', { name: /The Grand Arena/i }).click();
    await expect(page.getByText('Viettel · Mar')).toBeVisible();
    await expect(page.getByText('ICPC · Aug–Sep')).toBeVisible();
    await expect(page.getByText('OLP AI · Aug–Sep')).toBeVisible();

    await page.getByRole('button', { name: /Return to World Map/i }).click();
    await worldMap.getByRole('button', { name: /AI Frontier/i }).click();
    await expect(page.getByText(/PTIT Graduation · Sep 15, 2029/i)).toBeVisible();
    await expect(
      page.getByRole('button', { name: /AI Infrastructure & MLOps Specialization/i }),
    ).toBeVisible();
  });

  test('mobile 390x844 vertical world map and island explorer have zero horizontal overflow', async ({
    page,
  }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto('/');

    const mobileMap = page.getByLabel('Mobile Four-Island Career World Map');
    await expect(mobileMap).toBeVisible();
    await expect(mobileMap.getByTestId('mobile-you-are-here-beacon')).toBeVisible();

    const overflowWorld = await page.evaluate(
      () => document.documentElement.scrollWidth <= document.documentElement.clientWidth,
    );
    expect(overflowWorld).toBe(true);

    await mobileMap.getByRole('button', { name: /Foundation Island/i }).click();
    await expect(page.getByRole('button', { name: /Return to World Map/i })).toBeVisible();

    const overflowIsland = await page.evaluate(
      () => document.documentElement.scrollWidth <= document.documentElement.clientWidth,
    );
    expect(overflowIsland).toBe(true);
  });
});
